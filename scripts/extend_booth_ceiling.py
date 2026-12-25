"""
Extend the 360° cylindrical guard-booth panoramas (`pano_booth_base.jpg` & `pano_booth_threat.jpg`)
vertically from `2512x720` to `2512x1160` (`CEIL_PAD = 320` overhead concrete ceiling + `FLOOR_PAD = 120` floor)
with photorealistic `gemini-3.1-flash-image` feathered ceiling details for genuine 3D Look-Up (`มุมเงย`).
"""

from __future__ import annotations

import base64
import io
import json
import os
import time
from pathlib import Path
from typing import Optional, Tuple

import numpy as np
import requests
from PIL import Image
from scipy.ndimage import gaussian_filter

PROJECT_ROOT = Path(__file__).resolve().parent.parent
STATIC_DIR = PROJECT_ROOT / "static"
BOOTH_DIR = STATIC_DIR / "assets" / "booth"
MANIFEST_PATH = STATIC_DIR / "assets" / "manifest.json"
RAW_PANO_DIR = PROJECT_ROOT / "data" / "raw_pano"

PANO_W = 2512
ORIG_H = 720
CEIL_PAD = 320
FLOOR_PAD = 120
TALL_H = CEIL_PAD + ORIG_H + FLOOR_PAD  # 1160

PRIMARY_MODEL = "gemini-3.1-flash-image"
FALLBACK_MODEL = "gemini-2.5-flash-image"
BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
RETRY_STATUSES = {429, 500, 502, 503}

CEIL_BASE_PROMPT = (
    "Edit ONLY the upper concrete ceiling region of this early-2000s Thai security guard booth interior "
    "photograph. Keep the lower half (glowing hanging lightbulb, walls, door top, window top, lighting, "
    "and colors) 100% identical. Across the upper grimy grey concrete ceiling slab above the bulb, paint "
    "photorealistic weathered Thai concrete plaster with damp monsoon stains, rusty thin steel electrical "
    "conduit pipes leading from an old metal junction box down to the bulb, one weathered faded dark-red "
    "Thai cloth talisman (Pha Yant) pasted flat on the left concrete ceiling, a small closed dark wooden "
    "ceiling attic access hatch on the upper right, and a tiny realistic house gecko resting on the ceiling. "
    "Photorealistic low-light analog grain, NO text overlays, NO watermarks."
)

CEIL_THREAT_PROMPT = (
    "Edit ONLY the upper concrete ceiling region of this dark Thai security guard booth photograph. "
    "Keep the lower half (glowing bulb, walls, door, window, lighting) and overall ceiling layout 100% "
    "identical. On the concrete ceiling above the bulb, add a trail of wet black barefoot human footprints "
    "walking upside-down across the ceiling plaster, and slide the small upper-right wooden ceiling attic "
    "hatch slightly open into pitch darkness with a terrifying photorealistic pale Thai ghost woman's face, "
    "long wet black hair, and pale fingers gripping the hatch edge peering straight down from the dark gap. "
    "Photorealistic horror lighting, NO text, NO watermarks."
)


def _get_api_key() -> Optional[str]:
    key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
    return key or None


def _call_img2img(api_key: str, src_img: Image.Image, prompt: str) -> Image.Image:
    buf = io.BytesIO()
    src_img.resize((1280, 720), Image.Resampling.LANCZOS).convert("RGB").save(buf, format="JPEG", quality=92)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    payload = {
        "contents": [
            {
                "parts": [
                    {"inlineData": {"mimeType": "image/jpeg", "data": b64}},
                    {"text": prompt},
                ]
            }
        ],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": {"aspectRatio": "16:9"},
        },
    }
    backoffs = (3.0, 6.0, 12.0)
    last_err = ""
    for model in (PRIMARY_MODEL, FALLBACK_MODEL):
        url = f"{BASE_URL}/{model}:generateContent"
        for attempt in range(len(backoffs) + 1):
            resp = requests.post(url, params={"key": api_key}, json=payload, timeout=85)
            if resp.status_code == 200:
                cands = resp.json().get("candidates") or []
                parts = ((cands[0].get("content") or {}).get("parts")) if cands else []
                for pt in parts or []:
                    inline = pt.get("inlineData")
                    if inline and inline.get("data"):
                        raw = base64.b64decode(inline["data"])
                        return Image.open(io.BytesIO(raw)).convert("RGB")
                last_err = f"{model} returned no image"
                break
            last_err = f"{model} HTTP {resp.status_code}: {resp.text[:200]}"
            if resp.status_code in RETRY_STATUSES and attempt < len(backoffs):
                time.sleep(backoffs[attempt])
                continue
            break
    raise RuntimeError(f"Ceiling img2img failed: {last_err}")


def _periodic_noise(h: int, w: int, sigma_y: float, sigma_x: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    raw = rng.normal(0.0, 1.0, size=(h, w)).astype(np.float32)
    blurred = gaussian_filter(raw, sigma=(sigma_y, sigma_x), mode=("nearest", "wrap"))
    std = float(blurred.std()) or 1.0
    return blurred / std


def _synthesize_ceiling_and_floor(src_720: np.ndarray) -> np.ndarray:
    out = np.zeros((TALL_H, PANO_W, 3), dtype=np.float32)
    out[CEIL_PAD : CEIL_PAD + ORIG_H, :, :] = src_720

    top_anchor = src_720[4:22, :, :].mean(axis=0).copy()
    bulb_mask = np.exp(-0.5 * ((np.arange(PANO_W) - 1254.0) / 34.0) ** 2)[:, None]
    neighbor_col = 0.5 * (
        src_720[8:20, 1175:1195, :].mean(axis=(0, 1))
        + src_720[8:20, 1315:1335, :].mean(axis=(0, 1))
    )
    top_anchor = top_anchor * (1.0 - bulb_mask) + neighbor_col[None, :] * bulb_mask
    top_anchor_smooth = np.stack(
        [gaussian_filter(top_anchor[:, c], sigma=22.0, mode="wrap") for c in range(3)],
        axis=1,
    )

    zenith_rgb = np.array([58.0, 55.0, 48.0], dtype=np.float32)
    ys = np.linspace(0.0, 1.0, CEIL_PAD, endpoint=False, dtype=np.float32)[:, None, None]
    blend_t = np.power(ys, 1.35)
    ceil = zenith_rgb[None, None, :] * (1.0 - blend_t) + top_anchor_smooth[None, :, :] * blend_t

    xx = np.arange(PANO_W, dtype=np.float32)[None, :]
    yy = np.arange(CEIL_PAD, dtype=np.float32)[:, None]
    dx = ((xx - 1254.0 + PANO_W / 2) % PANO_W) - PANO_W / 2
    dy = (CEIL_PAD + 34.0) - yy
    dist = np.sqrt((dx * 0.72) ** 2 + dy ** 2)
    ceil += np.exp(-dist / 230.0)[:, :, None] * np.array([46.0, 39.0, 26.0], dtype=np.float32)

    seam_taper = np.clip((1.0 - ys[:, :, 0]) * 3.2, 0.0, 1.0)[:, :, None]
    n_coarse = _periodic_noise(CEIL_PAD, PANO_W, 26.0, 44.0, 9101)[:, :, None]
    n_mid = _periodic_noise(CEIL_PAD, PANO_W, 8.0, 13.0, 9102)[:, :, None]
    n_fine = _periodic_noise(CEIL_PAD, PANO_W, 1.4, 1.8, 9103)[:, :, None]
    stain = np.clip(_periodic_noise(CEIL_PAD, PANO_W, 18.0, 30.0, 9104) - 0.85, 0.0, 2.5)[:, :, None]

    ceil += (n_coarse * 8.5 + n_mid * 4.5 + n_fine * 3.2) * seam_taper
    ceil -= stain * np.array([13.0, 14.0, 16.0], dtype=np.float32) * seam_taper

    exact_top = src_720[0:1, :, :]
    for r in range(26):
        y_idx = CEIL_PAD - 26 + r
        alpha = (r + 1) / 27.0
        ceil[y_idx] = ceil[y_idx] * (1.0 - alpha * 0.85) + exact_top[0] * (alpha * 0.85)

    out[:CEIL_PAD, :, :] = np.clip(ceil, 0, 255)

    bot_anchor = src_720[ORIG_H - 16 : ORIG_H - 2, :, :].mean(axis=0)
    bot_smooth = np.stack(
        [gaussian_filter(bot_anchor[:, c], sigma=18.0, mode="wrap") for c in range(3)],
        axis=1,
    )
    nadir_rgb = np.array([26.0, 25.0, 22.0], dtype=np.float32)
    f_ys = np.linspace(0.0, 1.0, FLOOR_PAD, dtype=np.float32)[:, None, None]
    floor = bot_smooth[None, :, :] * (1.0 - np.power(f_ys, 0.9)) + nadir_rgb[None, None, :] * np.power(f_ys, 0.9)
    f_mid = _periodic_noise(FLOOR_PAD, PANO_W, 6.0, 12.0, 9201)[:, :, None]
    f_fine = _periodic_noise(FLOOR_PAD, PANO_W, 1.3, 1.6, 9202)[:, :, None]
    floor += (f_mid * 5.0 + f_fine * 3.5) * np.clip(f_ys[:, :, 0] * 4.0, 0.0, 1.0)[:, :, None]

    exact_bot = src_720[ORIG_H - 1 : ORIG_H, :, :]
    for r in range(18):
        alpha = 1.0 - (r / 18.0)
        floor[r] = floor[r] * (1.0 - alpha * 0.85) + exact_bot[0] * (alpha * 0.85)

    out[CEIL_PAD + ORIG_H :, :, :] = np.clip(floor, 0, 255)
    return np.clip(out, 0, 255).astype(np.uint8)


def _blend_ceiling_patch(tall_pano: np.ndarray, patch_img: Image.Image, x0: int, patch_w: int, patch_h: int) -> np.ndarray:
    """Feather photorealistic img2img ceiling patch strictly inside upper ceiling rows (y=18..CEIL_PAD-18)."""
    out = tall_pano.astype(np.float32).copy()
    resized = np.asarray(patch_img.resize((patch_w, patch_h), Image.Resampling.LANCZOS), dtype=np.float32)

    mask = np.zeros((patch_h, patch_w), dtype=np.float32)
    # Keep blend strictly inside ceiling slab above CEIL_PAD (320) so original bulb & walls never shift!
    mask[28 : CEIL_PAD - 24, 130 : patch_w - 130] = 1.0
    mask = gaussian_filter(mask, sigma=(22, 42))
    mask = np.clip(mask, 0.0, 1.0)[:, :, None]

    orig_crop = out[:patch_h, x0 : x0 + patch_w, :]
    rim = (mask[:, :, 0] < 0.25) & (mask[:, :, 0] > 0.02)
    if np.any(rim):
        gain = np.clip((orig_crop[rim].mean(axis=0) + 1.0) / (resized[rim].mean(axis=0) + 1.0), 0.84, 1.18)
        resized = np.clip(resized * gain[None, None, :], 0, 255)

    out[:patch_h, x0 : x0 + patch_w, :] = np.clip(orig_crop * (1.0 - mask) + resized * mask, 0, 255)
    return out.astype(np.uint8)


def main() -> int:
    RAW_PANO_DIR.mkdir(parents=True, exist_ok=True)
    base_path = BOOTH_DIR / "pano_booth_base.jpg"
    threat_path = BOOTH_DIR / "pano_booth_threat.jpg"

    with Image.open(base_path) as im_b:
        if im_b.size == (PANO_W, TALL_H):
            src_base_720 = np.asarray(im_b.convert("RGB").crop((0, CEIL_PAD, PANO_W, CEIL_PAD + ORIG_H)), dtype=np.float32)
        else:
            src_base_720 = np.asarray(im_b.convert("RGB"), dtype=np.float32)

    with Image.open(threat_path) as im_t:
        if im_t.size == (PANO_W, TALL_H):
            src_threat_720 = np.asarray(im_t.convert("RGB").crop((0, CEIL_PAD, PANO_W, CEIL_PAD + ORIG_H)), dtype=np.float32)
        else:
            src_threat_720 = np.asarray(im_t.convert("RGB"), dtype=np.float32)

    tall_base = _synthesize_ceiling_and_floor(src_base_720)
    tall_threat = _synthesize_ceiling_and_floor(src_threat_720)

    # Photorealistic 16:9 ceiling crop spanning x=534..1974 (width 1440, height 810 -> 16:9!) centered on 0° bulb (x=1254)
    patch_w, patch_h = 1440, 810
    patch_x0 = 1254 - patch_w // 2  # 534 (covers Door ceiling 681 -> Bulb 1254 -> Window ceiling 1820!)

    ceil_base_cache = RAW_PANO_DIR / "ceiling_photo_base.jpg"
    ceil_threat_cache = RAW_PANO_DIR / "ceiling_photo_threat.jpg"
    api_key = _get_api_key()

    if ceil_base_cache.exists():
        patch_base_img = Image.open(ceil_base_cache).convert("RGB")
        print(f"  [CACHED] {ceil_base_cache.name}")
    elif api_key:
        guide_base = Image.fromarray(tall_base[:patch_h, patch_x0 : patch_x0 + patch_w, :], mode="RGB")
        patch_base_img = _call_img2img(api_key, guide_base, CEIL_BASE_PROMPT)
        patch_base_img.save(ceil_base_cache, format="JPEG", quality=92)
        print(f"  [OK] Generated photorealistic ceiling base -> {ceil_base_cache.name}")
    else:
        patch_base_img = None

    if patch_base_img is not None:
        tall_base = _blend_ceiling_patch(tall_base, patch_base_img, patch_x0, patch_w, patch_h)

        if ceil_threat_cache.exists():
            patch_threat_img = Image.open(ceil_threat_cache).convert("RGB")
            print(f"  [CACHED] {ceil_threat_cache.name}")
        elif api_key:
            time.sleep(1.0)
            guide_threat = Image.fromarray(tall_base[:patch_h, patch_x0 : patch_x0 + patch_w, :], mode="RGB")
            patch_threat_img = _call_img2img(api_key, guide_threat, CEIL_THREAT_PROMPT)
            patch_threat_img.save(ceil_threat_cache, format="JPEG", quality=92)
            print(f"  [OK] Generated photorealistic haunted ceiling -> {ceil_threat_cache.name}")
        else:
            patch_threat_img = patch_base_img

        tall_threat = _blend_ceiling_patch(tall_threat, patch_threat_img, patch_x0, patch_w, patch_h)

    Image.fromarray(tall_base, mode="RGB").save(base_path, format="JPEG", quality=89, optimize=True)
    Image.fromarray(tall_threat, mode="RGB").save(threat_path, format="JPEG", quality=89, optimize=True)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    manifest["version"] = "0.7"
    pano_meta = manifest.get("booth_pano", {})
    pano_meta["size"] = [PANO_W, TALL_H]
    pano_meta["orig_h"] = ORIG_H
    pano_meta["ceil_pad"] = CEIL_PAD
    pano_meta["floor_pad"] = FLOOR_PAD
    pano_meta["horizon_v"] = CEIL_PAD + (ORIG_H // 2)
    manifest["booth_pano"] = pano_meta
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved photorealistic 2512x1160 ceiling panoramas ({base_path.stat().st_size // 1024}KB / {threat_path.stat().st_size // 1024}KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
