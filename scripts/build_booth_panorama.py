"""
Seamless 360° Cylindrical Panorama Builder for Night Watch: Soi 13 (v0.5).

Pipeline:
  1. Generate Front 212° Cylindrical Strip A (`1584x672` 21:9 -> `1696x720`):
     EMPTY Thai guard booth at 2 AM — Left (270° Door), Center (0° CRT Desk), Right (90° Window).
  2. Roll a `2880x720` ring by 180° and build a guided outpaint bridge (`1696x720`) with Strip A's
     left/right edges flanking a smooth interpolated back-wall gap.
  3. Generate Back-Wall Seam-Bridge Strip B (`img2img` 21:9) containing the Buddha Altar (Hing Phra)
     centered at 180° seamlessly joining both edges.
  4. Blend Strip A + Strip B using per-channel overlap gain matching, DP minimum-energy seam carving,
     and 4-level periodic (`mode='wrap'`) Laplacian pyramid multi-band blending -> `pano_booth_base.jpg`.
  5. Generate localized feathered threat edits on the 90° window crop and 270° door crop, then
     composite back via interior Gaussian feather mask -> `pano_booth_threat.jpg`.
  6. Update `static/assets/manifest.json` with `"booth_pano"`.
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import os
import time
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import requests
from PIL import Image
from scipy.ndimage import gaussian_filter

PROJECT_ROOT = Path(__file__).resolve().parent.parent
BOOTH_DIR = PROJECT_ROOT / "static" / "assets" / "booth"
RAW_DIR = PROJECT_ROOT / "data" / "raw_pano"
MANIFEST_PATH = PROJECT_ROOT / "static" / "assets" / "manifest.json"

PRIMARY_MODEL = "gemini-3.1-flash-image"
FALLBACK_MODEL = "gemini-2.5-flash-image"
BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
RETRY_STATUSES = {429, 500, 502, 503}

PANO_W = 2512  # Exact ring circumference = 2 * (STRIP_W - BRIDGE_EDGE) = 2 * (1696 - 440)
PANO_H = 720
STRIP_W = 1696
BRIDGE_EDGE = 440  # Exact Strip A overlap pixels placed on each side of Strip B guide
JPEG_QUALITY = 86

STRIP_A_PROMPT = (
    "Equirectangular 360-degree cylindrical interior panorama strip of a completely EMPTY small "
    "cramped early-2000s Thai concrete security guard booth at 2 AM, seated eye-level first-person "
    "POV looking straight ahead. STRICTLY NO people, NO guard, NO human figure, NO person sitting "
    "anywhere in the room. Continuous smooth horizontal ceiling and dirty concrete floor lines "
    "running edge-to-edge across the entire image, natural low-light tungsten bulb overhead and "
    "moody night shadows: "
    "LEFT section has a closed heavy weathered grey painted metal guard door with a frosted "
    "translucent upper glass window pane, slide bolt, and dark folded raincoat hanging beside it. "
    "CENTER section has a worn grey steel desk against the wall holding ONE bulky dark-grey CRT "
    "CCTV surveillance monitor dead-center on the desk (curved screen faintly glowing dark dim grey "
    "static, NO text), a black walkie-talkie on the left of the desk, open paper logbook, and small "
    "vintage dusty desk fan on the right. "
    "RIGHT section has a closed dusty glass jalousie louver security window with rusted horizontal "
    "iron bars looking out into a pitch-black rain-streaked Bangkok alley lit by one distant orange "
    "streetlamp, with a small faded yellow marigold garland hanging on the latch. "
    "Photorealistic analog grain, NO text overlays, NO timestamps, NO watermarks."
)

STRIP_B_PROMPT = (
    "Seamlessly complete the blurred center wall gap of this cylindrical 360-degree interior "
    "panorama of an EMPTY old early-2000s Thai concrete security guard booth at 2 AM. "
    "Keep the EXACT left 25% wall edge and right 25% wall edge, ceiling height, concrete floor "
    "height, wall texture, and dim moody tungsten lighting completely unchanged so both outer edges "
    "join invisibly in a 360-degree loop. "
    "In the newly painted CENTER concrete back wall, mount a traditional dark red-and-teak wooden "
    "Thai wall Buddha altar shelf (Hing Phra) at chest-to-eye level holding a small serene golden "
    "Buddha statue, two small lotus vases, a brass incense pot with unlit sticks, and white sacred "
    "Sai Sin cotton thread tied outward cleanly across the wall. Leave flat clear shelf spaces on "
    "the left and right of the Buddha for candles. STRICTLY NO people, NO doors, NO windows in the "
    "center section, NO text, NO watermarks."
)

WINDOW_GHOST_PROMPT = (
    "Edit this exact Thai guard booth window photograph. Keep the interior concrete walls, window "
    "frame, horizontal iron bars, marigold garland, ceiling, floor, and lighting 100% identical. "
    "ONLY outside pressed flat against the rain-streaked glass jalousie window louvers, add a "
    "terrifying photorealistic pale Thai ghost woman's face with long wet black hair, two pale "
    "hands pressed against the outside glass, and eerie glowing eyes staring inside."
)

WINDOW_GHOST_SOFT = (
    "Edit this exact Thai guard booth window photograph. Keep the frame, walls, and lighting "
    "identical. ONLY outside behind the rain-streaked glass window, add an eerie pale ghostly "
    "woman's face with dark wet hair and two shadowed hands pressed flat on the glass looking in."
)

DOOR_BREACH_PROMPT = (
    "Edit this exact interior Thai guard booth door photograph. Keep the concrete walls, door "
    "frame, handle, raincoat, lighting, and borders 100% identical. ONLY behind the frosted "
    "translucent upper glass pane of the door, press two dark shadowy human hands flat against "
    "the glass from outside along with a dark looming head silhouette and faint glowing eyes "
    "peering ominously through the frosted glass."
)


def _get_api_key() -> str:
    key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
    if not key:
        raise RuntimeError("GEMINI_API_KEY / GOOGLE_API_KEY missing from environment.")
    return key


def _image_to_jpeg_bytes(img: Image.Image, quality: int = 92) -> bytes:
    buf = io.BytesIO()
    img.convert("RGB").save(buf, format="JPEG", quality=quality)
    return buf.getvalue()


def _call_image_api(
    api_key: str,
    prompt_text: str,
    aspect_ratio: str = "21:9",
    src_jpeg_bytes: Optional[bytes] = None,
    timeout: int = 85,
) -> Tuple[bytes, str]:
    parts: List[dict] = []
    if src_jpeg_bytes is not None:
        parts.append(
            {
                "inlineData": {
                    "mimeType": "image/jpeg",
                    "data": base64.b64encode(src_jpeg_bytes).decode("ascii"),
                }
            }
        )
    parts.append({"text": prompt_text})

    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": {"aspectRatio": aspect_ratio},
        },
    }
    backoffs = (3.0, 6.0, 12.0)
    last_err = ""
    for model in (PRIMARY_MODEL, FALLBACK_MODEL):
        url = f"{BASE_URL}/{model}:generateContent"
        for attempt in range(len(backoffs) + 1):
            resp = requests.post(url, params={"key": api_key}, json=payload, timeout=timeout)
            if resp.status_code == 200:
                cands = resp.json().get("candidates") or []
                if cands:
                    c_parts = (cands[0].get("content") or {}).get("parts") or []
                    for pt in c_parts:
                        inline = pt.get("inlineData")
                        if inline and inline.get("data"):
                            return base64.b64decode(inline["data"]), model
                    raise ValueError(f"{model} returned no inlineData")
                raise ValueError(f"{model} returned empty candidates")
            last_err = f"{model} HTTP {resp.status_code}: {resp.text[:240]}"
            if resp.status_code in RETRY_STATUSES and attempt < len(backoffs):
                time.sleep(backoffs[attempt])
                continue
            break
    raise RuntimeError(f"Image API failed: {last_err}")


def _build_bridge_guide(strip_a: np.ndarray) -> Image.Image:
    """Place exact right edge of Strip A on left and left edge on right, interpolated smoothly across center."""
    h, w, _ = strip_a.shape
    guide = np.zeros((h, STRIP_W, 3), dtype=np.float32)

    # Left side of Strip B continues from the RIGHT edge of Strip A (90° -> 135°)
    guide[:, :BRIDGE_EDGE, :] = strip_a[:, w - BRIDGE_EDGE :, :]
    # Right side of Strip B continues into the LEFT edge of Strip A (225° -> 270°)
    guide[:, STRIP_W - BRIDGE_EDGE :, :] = strip_a[:, :BRIDGE_EDGE, :]

    gap_w = STRIP_W - 2 * BRIDGE_EDGE
    col_l = strip_a[:, w - 1 : w, :]  # (H, 1, 3)
    col_r = strip_a[:, 0:1, :]
    t = np.linspace(0.0, 1.0, gap_w, dtype=np.float32)[None, :, None]
    interp = col_l * (1.0 - t) + col_r * t
    # Subtle grain so the guide looks like weathered dim wall rather than flat gradient
    rng = np.random.default_rng(77)
    noise = rng.normal(0.0, 5.5, size=interp.shape).astype(np.float32)
    guide[:, BRIDGE_EDGE : STRIP_W - BRIDGE_EDGE, :] = np.clip(interp + noise, 0, 255)
    return Image.fromarray(guide.astype(np.uint8), mode="RGB")


def _dp_vertical_seam(diff_energy: np.ndarray) -> np.ndarray:
    """Find minimum-energy vertical seam column index for each row y in [0..H-1]."""
    h, w = diff_energy.shape
    cost = diff_energy.astype(np.float64).copy()
    back = np.zeros((h, w), dtype=np.int32)

    for y in range(1, h):
        prev = cost[y - 1]
        for x in range(w):
            best_col = x
            best_val = prev[x]
            if x > 0 and prev[x - 1] < best_val:
                best_val = prev[x - 1]
                best_col = x - 1
            if x < w - 1 and prev[x + 1] < best_val:
                best_val = prev[x + 1]
                best_col = x + 1
            cost[y, x] += best_val
            back[y, x] = best_col

    seam = np.zeros(h, dtype=np.int32)
    seam[h - 1] = int(np.argmin(cost[h - 1]))
    for y in range(h - 2, -1, -1):
        seam[y] = back[y + 1, seam[y + 1]]
    return seam


def _laplacian_blend_periodic(
    img_a: np.ndarray,
    img_b: np.ndarray,
    mask_b: np.ndarray,
    sigmas: Tuple[float, ...] = (2.0, 6.0, 18.0, 48.0),
) -> np.ndarray:
    """Multi-band periodic (horizontal wrap) Laplacian pyramid blend over full 360° ring."""
    def _blur_ring(arr: np.ndarray, s: float) -> np.ndarray:
        if arr.ndim == 2:
            return gaussian_filter(arr, sigma=(s, s), mode=("nearest", "wrap"))
        out = np.empty_like(arr)
        for c in range(arr.shape[2]):
            out[:, :, c] = gaussian_filter(arr[:, :, c], sigma=(s, s), mode=("nearest", "wrap"))
        return out

    a = img_a.astype(np.float32)
    b = img_b.astype(np.float32)
    m = mask_b.astype(np.float32)

    g_a = [a]
    g_b = [b]
    g_m = [m]
    for s in sigmas:
        g_a.append(_blur_ring(a, s))
        g_b.append(_blur_ring(b, s))
        g_m.append(_blur_ring(m, s))

    blended = np.zeros_like(a)
    for i in range(len(sigmas)):
        lap_a = g_a[i] - g_a[i + 1]
        lap_b = g_b[i] - g_b[i + 1]
        wm = g_m[i][:, :, None]
        blended += lap_a * (1.0 - wm) + lap_b * wm

    wm_base = g_m[-1][:, :, None]
    blended += g_a[-1] * (1.0 - wm_base) + g_b[-1] * wm_base
    return np.clip(blended, 0, 255).astype(np.uint8)


def _stitch_360_ring(strip_a: np.ndarray, strip_b: np.ndarray) -> np.ndarray:
    """
    Exact pixel-aligned 360° ring of width PANO_W = 2 * (STRIP_W - BRIDGE_EDGE) = 2512:
      - Strip A spans x = 408..2104 (center 0° Desk = x 1256)
      - Strip B starts at x = 1664 and wraps seamlessly through 2512 -> 0..848
      - Both 440px overlaps match pixel-for-pixel:
          Overlap 1 (Window): x = 1664..2104
          Overlap 2 (Door):   x = 408..848
    """
    h = PANO_H
    a_start = (PANO_W - STRIP_W) // 2  # 408
    b_start = a_start + STRIP_W - BRIDGE_EDGE  # 1664

    ring_a = np.zeros((h, PANO_W, 3), dtype=np.float32)
    ring_a[:, a_start : a_start + STRIP_W, :] = strip_a

    ring_b = np.zeros((h, PANO_W, 3), dtype=np.float32)
    for dx in range(STRIP_W):
        ring_b[:, (b_start + dx) % PANO_W, :] = strip_b[:, dx, :]

    ov1_x0 = b_start  # 1664 (Window overlap)
    ov2_x0 = a_start  # 408  (Door overlap)

    # Smooth per-channel exposure/color gain match from Strip A onto Strip B
    ov1_a = ring_a[:, ov1_x0 : ov1_x0 + BRIDGE_EDGE, :]
    ov1_b = ring_b[:, ov1_x0 : ov1_x0 + BRIDGE_EDGE, :]
    ov2_a = ring_a[:, ov2_x0 : ov2_x0 + BRIDGE_EDGE, :]
    ov2_b = ring_b[:, ov2_x0 : ov2_x0 + BRIDGE_EDGE, :]

    mean_a = np.concatenate([ov1_a, ov2_a], axis=1).mean(axis=(0, 1))
    mean_b = np.concatenate([ov1_b, ov2_b], axis=1).mean(axis=(0, 1)) + 1e-6
    gain = np.clip(mean_a / mean_b, 0.85, 1.18)
    ring_b = np.clip(ring_b * gain[None, None, :], 0, 255)

    # DP vertical minimum-error seams inside inner band of each 440px overlap
    band_off = 90
    band_w = 260
    e1 = np.sum((ring_a[:, ov1_x0 + band_off : ov1_x0 + band_off + band_w, :] -
                 ring_b[:, ov1_x0 + band_off : ov1_x0 + band_off + band_w, :]) ** 2, axis=2)
    e2 = np.sum((ring_a[:, ov2_x0 + band_off : ov2_x0 + band_off + band_w, :] -
                 ring_b[:, ov2_x0 + band_off : ov2_x0 + band_off + band_w, :]) ** 2, axis=2)

    seam1 = ov1_x0 + band_off + _dp_vertical_seam(e1)
    seam2 = ov2_x0 + band_off + _dp_vertical_seam(e2)

    mask_b = np.zeros((h, PANO_W), dtype=np.float32)
    for y in range(h):
        mask_b[y, seam1[y] :] = 1.0
        mask_b[y, : seam2[y]] = 1.0

    # Fill non-overlapping halves so periodic Laplacian filter never sees zeros
    ring_a_filled = ring_a.copy()
    ring_b_filled = ring_b.copy()
    ring_a_filled[:, :a_start, :] = ring_b[:, :a_start, :]
    ring_a_filled[:, a_start + STRIP_W :, :] = ring_b[:, a_start + STRIP_W :, :]
    ring_b_filled[:, a_start + BRIDGE_EDGE : b_start, :] = ring_a[:, a_start + BRIDGE_EDGE : b_start, :]

    return _laplacian_blend_periodic(ring_a_filled, ring_b_filled, mask_b)


def _apply_feathered_patch(
    base_pano: np.ndarray,
    patch_x0: int,
    edited_patch: np.ndarray,
) -> np.ndarray:
    """Blend an edited 1280x720 patch back into base_pano with zero edge seam."""
    out = base_pano.astype(np.float32).copy()
    ph, pw, _ = edited_patch.shape
    mask = np.zeros((ph, pw), dtype=np.float32)
    # Interior region keeps strong weight; outer 130px tapers cleanly to zero
    mask[70 : ph - 70, 140 : pw - 140] = 1.0
    mask = gaussian_filter(mask, sigma=(28, 36))
    mask = np.clip(mask, 0.0, 1.0)[:, :, None]

    # Match outer rim luminance to base_pano so transition is invisible
    xs = (np.arange(pw) + patch_x0) % PANO_W
    orig_patch = out[:, xs, :]
    rim = (mask[:, :, 0] < 0.25) & (mask[:, :, 0] > 0.02)
    if np.any(rim):
        gain = np.clip(
            (orig_patch[rim].mean(axis=0) + 1.0) / (edited_patch[rim].mean(axis=0) + 1.0),
            0.85,
            1.18,
        )
        edited_patch = np.clip(edited_patch.astype(np.float32) * gain[None, None, :], 0, 255)
    else:
        edited_patch = edited_patch.astype(np.float32)

    blended = orig_patch * (1.0 - mask) + edited_patch * mask
    out[:, xs, :] = np.clip(blended, 0, 255)
    return out.astype(np.uint8)


def _update_manifest() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8")) if MANIFEST_PATH.exists() else {}
    manifest["version"] = "0.5"
    manifest["booth_pano"] = {
        "base": "assets/booth/pano_booth_base.jpg",
        "threat": "assets/booth/pano_booth_threat.jpg",
        "size": [PANO_W, PANO_H],
        "zero_yaw_u": 0.5,
        "window_yaw_deg": 90,
        "altar_yaw_deg": 180,
        "door_yaw_deg": 270,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build seamless 360° Thai guard-booth panorama")
    parser.add_argument("--force", action="store_true", help="Regenerate raw strips from Gemini API")
    args = parser.parse_args()

    api_key = _get_api_key()
    BOOTH_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    strip_a_path = RAW_DIR / "strip_a_front_212.jpg"
    strip_b_path = RAW_DIR / "strip_b_back_bridge.jpg"

    # 1) Front 212° strip (Door -> Desk/CRT -> Window)
    if strip_a_path.exists() and not args.force:
        print(f"  [CACHED] {strip_a_path.name}", flush=True)
        strip_a_img = Image.open(strip_a_path).convert("RGB").resize((STRIP_W, PANO_H), Image.Resampling.LANCZOS)
    else:
        print("Step 1/4: Generating Front 212° empty guard-booth panorama strip...", flush=True)
        raw_a, m = _call_image_api(api_key, STRIP_A_PROMPT, aspect_ratio="21:9")
        strip_a_raw = Image.open(io.BytesIO(raw_a)).convert("RGB")
        strip_a_raw.save(strip_a_path, format="JPEG", quality=92)
        strip_a_img = strip_a_raw.resize((STRIP_W, PANO_H), Image.Resampling.LANCZOS)
        print(f"  [STRIP A OK] {strip_a_raw.size} via {m}", flush=True)

    strip_a_arr = np.asarray(strip_a_img, dtype=np.float32)

    # 2) Back-wall guided bridge strip (Buddha altar centered at 180°)
    guide_img = _build_bridge_guide(strip_a_arr)
    guide_img.save(RAW_DIR / "bridge_guide_debug.jpg", format="JPEG", quality=90)
    if strip_b_path.exists() and not args.force:
        print(f"  [CACHED] {strip_b_path.name}", flush=True)
        strip_b_img = Image.open(strip_b_path).convert("RGB").resize((STRIP_W, PANO_H), Image.Resampling.LANCZOS)
    else:
        print("Step 2/4: Generating Back-Wall Buddha Altar bridge strip (img2img 21:9)...", flush=True)
        guide_bytes = _image_to_jpeg_bytes(guide_img.resize((1584, 672), Image.Resampling.LANCZOS), quality=92)
        raw_b, m = _call_image_api(api_key, STRIP_B_PROMPT, aspect_ratio="21:9", src_jpeg_bytes=guide_bytes)
        strip_b_raw = Image.open(io.BytesIO(raw_b)).convert("RGB")
        strip_b_raw.save(strip_b_path, format="JPEG", quality=92)
        strip_b_img = strip_b_raw.resize((STRIP_W, PANO_H), Image.Resampling.LANCZOS)
        print(f"  [STRIP B OK] {strip_b_raw.size} via {m}", flush=True)

    strip_b_arr = np.asarray(strip_b_img, dtype=np.float32)

    # 3) DP Seam Carving + Periodic Multi-Band Laplacian Stitch -> pano_booth_base.jpg
    print("Step 3/4: Stitching full 360° ring (DP seam + 4-band periodic Laplacian blend)...", flush=True)
    pano_base = _stitch_360_ring(strip_a_arr, strip_b_arr)
    base_out = BOOTH_DIR / "pano_booth_base.jpg"
    Image.fromarray(pano_base, mode="RGB").save(base_out, format="JPEG", quality=JPEG_QUALITY, optimize=True)
    print(f"  [PANO BASE OK] {base_out.name} ({base_out.stat().st_size / 1024:.1f} KB, {PANO_W}x{PANO_H})", flush=True)

    # 4) Localized feathered threat patches centered on Window (x≈1820) and Door (x≈690)
    print("Step 4/4: Generating feathered window-ghost & door-breach threat panorama...", flush=True)
    # In exact 2512 ring: 0° Desk = 1256, Window ≈ 1820 (center +81°), Door ≈ 690 (center -81° / 279°)
    win_x0 = (1820 - 640) % PANO_W
    door_x0 = (690 - 640) % PANO_W

    win_xs = (np.arange(1280) + win_x0) % PANO_W
    win_crop_img = Image.fromarray(pano_base[:, win_xs, :], mode="RGB")
    win_raw_path = RAW_DIR / "threat_window_patch.jpg"
    if win_raw_path.exists() and not args.force:
        win_edit = np.asarray(Image.open(win_raw_path).convert("RGB").resize((1280, PANO_H)), dtype=np.uint8)
    else:
        win_bytes = _image_to_jpeg_bytes(win_crop_img, quality=92)
        try:
            raw_w, m = _call_image_api(api_key, WINDOW_GHOST_PROMPT, aspect_ratio="16:9", src_jpeg_bytes=win_bytes)
        except ValueError:
            raw_w, m = _call_image_api(api_key, WINDOW_GHOST_SOFT, aspect_ratio="16:9", src_jpeg_bytes=win_bytes)
        w_img = Image.open(io.BytesIO(raw_w)).convert("RGB").resize((1280, PANO_H), Image.Resampling.LANCZOS)
        w_img.save(win_raw_path, format="JPEG", quality=92)
        win_edit = np.asarray(w_img, dtype=np.uint8)
        print(f"  [WINDOW THREAT OK] via {m}", flush=True)

    door_xs = (np.arange(1280) + door_x0) % PANO_W
    door_crop_img = Image.fromarray(pano_base[:, door_xs, :], mode="RGB")
    door_raw_path = RAW_DIR / "threat_door_patch.jpg"
    if door_raw_path.exists() and not args.force:
        door_edit = np.asarray(Image.open(door_raw_path).convert("RGB").resize((1280, PANO_H)), dtype=np.uint8)
    else:
        door_bytes = _image_to_jpeg_bytes(door_crop_img, quality=92)
        raw_d, m = _call_image_api(api_key, DOOR_BREACH_PROMPT, aspect_ratio="16:9", src_jpeg_bytes=door_bytes)
        d_img = Image.open(io.BytesIO(raw_d)).convert("RGB").resize((1280, PANO_H), Image.Resampling.LANCZOS)
        d_img.save(door_raw_path, format="JPEG", quality=92)
        door_edit = np.asarray(d_img, dtype=np.uint8)
        print(f"  [DOOR THREAT OK] via {m}", flush=True)

    pano_threat = _apply_feathered_patch(pano_base, win_x0, win_edit)
    pano_threat = _apply_feathered_patch(pano_threat, door_x0, door_edit)

    threat_out = BOOTH_DIR / "pano_booth_threat.jpg"
    Image.fromarray(pano_threat, mode="RGB").save(threat_out, format="JPEG", quality=JPEG_QUALITY, optimize=True)
    print(f"  [PANO THREAT OK] {threat_out.name} ({threat_out.stat().st_size / 1024:.1f} KB, {PANO_W}x{PANO_H})", flush=True)

    _update_manifest()
    print(f"Updated {MANIFEST_PATH} with booth_pano metadata.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
