"""
Generate 6 photorealistic 360° guard-booth interior photos for Night Watch: Soi 13 (v0.4).

Uses Google Gemini Flash Image (`gemini-3.1-flash-image`, fallback `gemini-2.5-flash-image`):
  - 4 base wall views framed on far-left/right edges with dark concrete corner pillars
    for seamless cylindrical stitching:
      0°   north_desk.jpg   (CRT monitor desk, DVR, walkie-talkie, oscillating fan)
      90°  east_window.jpg  (Rainy jalousie window looking into dark Soi 13)
      180° south_altar.jpg  (Thai Buddha altar Hing Phra + Sai Sin + incense)
      270° west_door.jpg    (Inside heavy metal booth door w/ frosted glass)
  - 2 image-to-image threat variants:
      east_window_ghost.jpg (pale ghost face & hands pressed against window glass)
      west_door_breach.jpg  (shadow hands & face pounding behind frosted door glass)

Updates `static/assets/manifest.json` with the `"booth"` map.
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import requests
from PIL import Image

PROJECT_ROOT = Path(__file__).resolve().parent.parent
BOOTH_DIR = PROJECT_ROOT / "static" / "assets" / "booth"
MANIFEST_PATH = PROJECT_ROOT / "static" / "assets" / "manifest.json"

PRIMARY_MODEL = "gemini-3.1-flash-image"
FALLBACK_MODEL = "gemini-2.5-flash-image"
BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
RETRY_STATUSES = {429, 500, 502, 503}

TARGET_SIZE = (1280, 720)
JPEG_QUALITY = 84

WALL_PREFIX = (
    "Photorealistic first-person eye-level interior photograph taken from the seated center "
    "of a cramped old early-2000s Thai concrete security guard booth at 2 AM, dim moody tungsten "
    "and cold night shadows, realistic weathered painted concrete walls, slight film grain. "
    "Framed symmetrically on the far-left 10% edge and far-right 10% edge by dark shadowed "
    "vertical concrete corner pillars for seamless panoramic stitching. "
    "NO text overlays, NO timestamps, NO watermarks, NO UI borders. "
)

BASE_WALL_PROMPTS: Dict[str, str] = {
    "north_desk": (
        WALL_PREFIX
        + "Facing the FRONT wall: a worn steel-and-wood guard desk sits centered against the wall. "
        "Centered on the desk stands a bulky dark-grey analog CRT surveillance monitor (its curved "
        "screen glows softly with dark dim blank static, no text). Directly underneath sits a black "
        "DVR recorder box with tiny faint amber LEDs. On the left side of the desk rests a black "
        "walkie-talkie radio upright; on the right sits a small dusty vintage metal desk fan."
    ),
    "east_window": (
        WALL_PREFIX
        + "Facing the RIGHT wall: a wide dusty glass jalousie louver security window with thin "
        "rusted horizontal iron bars occupies the center of the wall, looking straight out into "
        "a pitch-black rain-streaked Bangkok alley lit by one distant dim orange sodium streetlamp "
        "and wet concrete shadows. A small faded yellow marigold garland hangs from the window latch. "
        "Empty concrete wall below the sill."
    ),
    "south_altar": (
        WALL_PREFIX
        + "Facing the BACK wall: mounted centered at chest-to-eye level is a traditional dark red "
        "and teak wooden Thai wall altar shelf (Hing Phra). On the altar sits a serene small golden "
        "Buddha statue flanked by two tiny ceramic lotus vases, a brass incense pot with thin unlit "
        "incense sticks, and a white sacred cotton Sai Sin thread tied gently outward from the altar "
        "to the wall. Leave clear dark-lit spaces on the left and right edges of the wooden shelf "
        "for candles."
    ),
    "west_door": (
        WALL_PREFIX
        + "Facing the LEFT wall from INSIDE the booth: a heavy weathered grey painted metal-and-wood "
        "guard booth door sits centered with a frosted translucent square upper glass window pane, "
        "a round worn brass interior doorknob, and a steel slide deadbolt lock. Beside the door on "
        "a rusted wall hook hangs a dark folded raincoat and an old paper wall calendar."
    ),
}

EDIT_PREFIX = (
    "Edit this exact interior Thai guard booth photograph. Keep the exact camera angle, concrete "
    "corner pillars, wall stains, lighting, and every unmentioned object 100% identical. "
    "Do not add any text overlays or timestamps. ONLY apply this single terrifying change: "
)

THREAT_SPECS: List[Tuple[str, str, str, Optional[str]]] = [
    (
        "east_window_ghost",
        "east_window",
        "Outside pressed directly against the rain-streaked glass jalousie window louvers, add a "
        "terrifying photorealistic pale Thai ghost woman's face with long wet black hair, two pale "
        "shadowy hands pressed flat against the glass, and faint glowing eyes staring straight inside "
        "at the camera.",
        "Outside behind the rain-streaked glass jalousie window, add an eerie pale ghostly face with "
        "wet dark hair and two shadowed hands pressed against the outside glass looking in.",
    ),
    (
        "west_door_breach",
        "west_door",
        "Behind the frosted translucent glass upper window pane of the grey guard booth door, press "
        "two dark shadowy human hands flat against the glass from outside along with a looming dark "
        "head silhouette and faint glowing eyes peering ominously through the frosted glass.",
        "Behind the frosted upper glass window of the grey door, add two shadowed hands pressed against "
        "the glass and a dark silhouette peering through from outside.",
    ),
]


def _get_api_key() -> str:
    key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
    if not key:
        raise RuntimeError("GEMINI_API_KEY / GOOGLE_API_KEY is missing from environment.")
    return key


def _call_image_api(
    api_key: str,
    prompt_text: str,
    base_jpeg_bytes: Optional[bytes] = None,
    timeout: int = 75,
) -> Tuple[bytes, str]:
    parts: List[dict] = []
    if base_jpeg_bytes is not None:
        parts.append(
            {
                "inlineData": {
                    "mimeType": "image/jpeg",
                    "data": base64.b64encode(base_jpeg_bytes).decode("ascii"),
                }
            }
        )
    parts.append({"text": prompt_text})

    payload = {
        "contents": [{"parts": parts}],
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
            last_err = f"{model} HTTP {resp.status_code}: {resp.text[:220]}"
            if resp.status_code in RETRY_STATUSES and attempt < len(backoffs):
                time.sleep(backoffs[attempt])
                continue
            break
    raise RuntimeError(f"All image models failed: {last_err}")


def _save_jpeg(raw_bytes: bytes, out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(io.BytesIO(raw_bytes)) as img:
        img = img.convert("RGB")
        if img.size != TARGET_SIZE:
            img = img.resize(TARGET_SIZE, Image.Resampling.LANCZOS)
        img.save(out_path, format="JPEG", quality=JPEG_QUALITY, optimize=True)


def _update_manifest() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8")) if MANIFEST_PATH.exists() else {}
    booth_map = {}
    for key in list(BASE_WALL_PROMPTS) + [s[0] for s in THREAT_SPECS]:
        p = BOOTH_DIR / f"{key}.jpg"
        if p.exists():
            booth_map[key] = f"assets/booth/{p.name}"
    manifest["version"] = "0.4"
    manifest["booth"] = booth_map
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate 360 guard booth wall assets")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()

    api_key = _get_api_key()
    BOOTH_DIR.mkdir(parents=True, exist_ok=True)

    print("Phase 1/2: Generating 4 base guard-booth interior walls...", flush=True)
    raw_map: Dict[str, bytes] = {}
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = {}
        for key, prompt in BASE_WALL_PROMPTS.items():
            out = BOOTH_DIR / f"{key}.jpg"
            if out.exists() and out.stat().st_size > 20_000 and not args.force:
                raw_map[key] = out.read_bytes()
                print(f"  [CACHED] {out.name}", flush=True)
            else:
                futs[pool.submit(_call_image_api, api_key, prompt)] = key
        for fut in as_completed(futs):
            key = futs[fut]
            raw, model = fut.result()
            raw_map[key] = raw
            out = BOOTH_DIR / f"{key}.jpg"
            _save_jpeg(raw, out)
            print(f"  [BOOTH OK] {out.name} ({out.stat().st_size / 1024:.1f} KB, via {model})", flush=True)

    print("\nPhase 2/2: Generating 2 img2img breach threat booth walls...", flush=True)
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = {}
        for key, parent_key, prompt, soft_fb in THREAT_SPECS:
            out = BOOTH_DIR / f"{key}.jpg"
            if out.exists() and out.stat().st_size > 20_000 and not args.force:
                print(f"  [CACHED] {out.name}", flush=True)
            else:
                def _run(p_txt: str, fb_txt: Optional[str], base_b: bytes) -> Tuple[bytes, str]:
                    try:
                        return _call_image_api(api_key, EDIT_PREFIX + p_txt, base_jpeg_bytes=base_b)
                    except ValueError:
                        if fb_txt:
                            return _call_image_api(api_key, EDIT_PREFIX + fb_txt, base_jpeg_bytes=base_b)
                        raise
                futs[pool.submit(_run, prompt, soft_fb, raw_map[parent_key])] = key
        for fut in as_completed(futs):
            key = futs[fut]
            raw, model = fut.result()
            out = BOOTH_DIR / f"{key}.jpg"
            _save_jpeg(raw, out)
            print(f"  [THREAT OK] {out.name} ({out.stat().st_size / 1024:.1f} KB, via {model})", flush=True)

    _update_manifest()
    print(f"\nUpdated {MANIFEST_PATH} with 6 guard-booth panoramic views.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
