"""
Photorealistic CCTV asset generator for Night Watch: Soi 13 (v0.2).

Uses Google Gemini Flash Image (`gemini-3.1-flash-image`, fallback `gemini-2.5-flash-image`):
  - Phase 1: 6 clean 16:9 base room photos (`static/assets/cams/cam01.jpg`..`cam06.jpg`)
  - Phase 2: 21 image-to-image anomaly edits (`static/assets/anomalies/<id>.jpg`)
             preserving exact camera framing, lighting, and unmentioned objects.
  - Note: c3_curse_osd, c4_negative_split, c6_glitch_666 are real-time Canvas signal glitches.

Usage:
    python scripts/generate_cctv_assets.py
    python scripts/generate_cctv_assets.py --force
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import requests
from PIL import Image

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CAMS_DIR = PROJECT_ROOT / "static" / "assets" / "cams"
ANOMALIES_DIR = PROJECT_ROOT / "static" / "assets" / "anomalies"
MANIFEST_PATH = PROJECT_ROOT / "static" / "assets" / "manifest.json"

PRIMARY_MODEL = "gemini-3.1-flash-image"
FALLBACK_MODEL = "gemini-2.5-flash-image"
BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
RETRY_STATUSES = {429, 500, 502, 503}

TARGET_SIZE = (1280, 720)
JPEG_QUALITY = 84

CAM_PREFIX = (
    "Photorealistic raw footage frame captured from a high-corner wide-angle 24mm "
    "analog security CCTV camera at 2 AM inside an old early-2000s Thai dormitory. "
    "Slightly grainy low-light surveillance camera sensor texture, natural grimy "
    "concrete and tile weathering, realistic dim fluorescent or sodium shadows. "
    "NO text overlays, NO timestamps, NO watermarks, NO HUD borders. "
)

BASE_CAM_PROMPTS: Dict[str, str] = {
    "cam01": (
        CAM_PREFIX
        + "Scene: empty long 3rd-floor Thai apartment corridor, cracked beige concrete walls, "
        "closed dark brown wooden doors along both left and right sides, pairs of casual rubber "
        "flip-flops neatly parked outside the doors, a red metal fire extinguisher mounted on the "
        "right foreground wall, worn terrazzo floor, dim overhead fluorescent tube light, and a "
        "steel-barred window at the far end looking out into a pitch-black rainy night."
    ),
    "cam02": (
        CAM_PREFIX
        + "Scene: empty damp concrete courtyard outside an old Thai dormitory at night. In the center "
        "stands a traditional ornate Thai spirit house (San Phra Phum) on a weathered concrete pedestal "
        "with a bottle of red soda with a straw, two yellow marigold garlands, and a small unlit incense "
        "pot on the offering tray. Just to the right of the pedestal stand two small striped ceramic "
        "votive zebra figurines facing the shrine. Behind is a rusted black iron fence with dark banyan "
        "tree branches. A single dim orange sodium streetlamp casts warm shadows from the left."
    ),
    "cam03": (
        CAM_PREFIX
        + "Scene: empty ground-floor reception lobby of an old Thai dormitory at night. An empty dark "
        "teak wooden reception counter sits in the middle foreground with an open paper logbook resting "
        "on it. Mounted high on the back concrete wall behind the counter is a traditional wooden Thai "
        "altar shelf (Hing Phra) holding a small golden Buddha statue and a small traditional Kumarn "
        "figurine. To the right of the altar hang a round white analog wall clock and a vintage Thai "
        "paper wall calendar. On the left are glass double doors looking out to a dark rainy alley."
    ),
    "cam04": (
        CAM_PREFIX
        + "Scene: cramped, slightly damp Thai dormitory coin laundry room at night. A row of three "
        "slightly worn white front-load coin-operated washing machines stands against the pale tiled "
        "back wall with all three round glass doors firmly closed. Two empty plastic laundry baskets "
        "(one blue, one beige) rest on the wet tiled floor in front of the machines. On the left wall "
        "is a concrete utility sink with a large rectangular wall mirror directly above it reflecting "
        "only empty tiles. Lit by a cold overhead fluorescent tube."
    ),
    "cam05": (
        CAM_PREFIX
        + "Scene: dusty old Thai dormitory storage room at night. Center-right stands a vintage dark "
        "teak wooden display cabinet with closed clear glass doors containing two upright traditional "
        "Thai classical dancer dolls (Tukata Nang Ram) wearing antique golden Chada spire crowns on "
        "the middle wooden shelf. On the left side are neat stacks of worn brown cardboard boxes on "
        "the concrete floor. On the far right stands an unplugged vintage metal pedestal fan with "
        "completely stationary blades. Lit by a single dim bare overhead bulb casting long shadows."
    ),
    "cam06": (
        CAM_PREFIX
        + "Scene: dim concrete fire stairwell landing and exterior door of a Thai security guard booth "
        "at night. On the left side, raw concrete stairs descend into shadow with a straight rusted "
        "metal pipe handrail. On the right side is a heavy weathered grey metal-and-wood booth door "
        "with a frosted translucent upper glass window pane, a round brass doorknob, and a small plain "
        "white rectangular sign plate mounted below the glass. Lit by a dim amber bulkhead wall bulb "
        "above the door."
    ),
}

EDIT_PREFIX = (
    "Edit this exact CCTV security camera photograph. Keep the exact camera angle, framing, "
    "walls, floor, perspective, lighting, and all unmentioned objects 100% identical so it works "
    "as a spot-the-difference surveillance game frame. Do not add any text overlays, timestamps, "
    "or watermarks. ONLY apply this single change: "
)

# 21 image-to-image anomalies: (anomaly_id, parent_cam_id, primary_edit_prompt, optional_soft_fallback)
ANOMALY_SPECS: List[Tuple[str, str, str, Optional[str]]] = [
    # CAM 01
    (
        "c1_door303_intruder",
        "cam01",
        "Crack open the second wooden door on the left wall by about 20 centimeters into pitch darkness, "
        "revealing a pale shadowy person's face and eyes peering silently out through the narrow gap toward "
        "the security camera, with faint pale fingers gripping the wooden door edge.",
        "Open the second wooden door on the left wall slightly into darkness, showing a shadowed silhouette "
        "standing just inside the doorway peering toward the camera.",
    ),
    (
        "c1_kasue_window",
        "cam01",
        "Outside the steel-barred window at the far end of the dark corridor, add an eerie photorealistic "
        "Thai floating ghost woman's head with long wet black hair and faint glowing red-green wispy tendrils "
        "hovering just behind the iron bars staring straight down the hallway.",
        "Outside the steel-barred window at the far end of the dark corridor, add an eerie pale ghostly woman's "
        "face with long black hair and a soft dim green-red eerie glow floating behind the iron bars.",
    ),
    (
        "c1_shoes_circle",
        "cam01",
        "Completely remove the red fire extinguisher from the right foreground wall (leaving blank concrete wall "
        "with a small faint bracket shadow), and move all the rubber flip-flops from beside the doors into the "
        "center of the terrazzo hallway floor arranged tightly in an eerie neat circle.",
        None,
    ),
    (
        "c1_wet_footprints",
        "cam01",
        "Add a clear realistic trail of dark wet muddy bare human footprints stepping one after another straight "
        "down the center of the terrazzo hallway floor from the far window toward the security camera.",
        None,
    ),
    # CAM 02
    (
        "c2_shrine_inverted",
        "cam02",
        "Tilt and flip the wooden Thai spirit house structure upside-down on top of its concrete pedestal, "
        "remove the intact red soda bottle from the tray, and spill glossy dark red soda liquid heavily down "
        "the concrete pillar and pooling around the base.",
        "Tilt the wooden Thai spirit house steeply upside-down on top of its concrete pedestal and spill dark "
        "red syrup/soda down the concrete pillar onto the base.",
    ),
    (
        "c2_zebra_stare",
        "cam02",
        "Scale up one of the striped ceramic votive zebra statues on the right so it is unnaturally huge "
        "(nearly as tall as the spirit house), and turn its head directly toward the security camera lens with "
        "eerie faintly glowing white-amber reflective eyes.",
        None,
    ),
    (
        "c2_pret_boss",
        "cam02",
        "In the dark courtyard directly behind the Thai spirit house and iron fence, add a terrifyingly tall, "
        "gaunt 3.5-meter Thai Pret ghost silhouette with impossibly long thin arms hanging down to the ground, "
        "towering nearly to the top of the frame with faint glowing pinprick eyes staring down at the camera.",
        "In the dark courtyard directly behind the Thai spirit house, add an unnaturally tall, extremely thin "
        "dark shadowy figure stretching near the top edge of the frame with faint pale eyes peering down.",
    ),
    (
        "c2_black_garland",
        "cam02",
        "Turn the yellow marigold garlands hanging on the Thai spirit house completely pitch-black and withered, "
        "and ignite the incense sticks in the pot so they glow bright ember red and billow thick dark smoke "
        "curling upward.",
        None,
    ),
    # CAM 03
    (
        "c3_kumarn_desk",
        "cam03",
        "Completely remove the small Kumarn figurine from the high wooden wall altar shelf, and place a larger "
        "eerie vintage Thai Kumarn statue standing right on top of the dark wooden reception desk counter in the "
        "foreground staring directly up into the security camera lens.",
        None,
    ),
    (
        "c3_clock_reverse",
        "cam03",
        "Strongly motion-blur the spinning hands of the round white analog wall clock, and warp the vintage "
        "paper wall calendar photo beside it into an eerie pale hollow screaming face silhouette.",
        "Strongly motion-blur the hands of the round white wall clock and distort the paper wall calendar next "
        "to it into a blurred uncanny shadowy face.",
    ),
    (
        "c3_raincoat_man",
        "cam03",
        "Add a tall motionless human figure wearing a dark soaked hooded raincoat standing silently in the deep "
        "shadowed corner behind the reception counter facing completely away into the wall corner.",
        None,
    ),
    # CAM 04
    (
        "c4_washer_face",
        "cam04",
        "Inside the closed round glass porthole door of the middle washing machine, fill the drum with dark "
        "churning crimson-red water and show a pale eerie ghostly face pressed flat against the inside of the "
        "glass staring out at the camera.",
        "Inside the closed round glass door of the middle washing machine, fill it with dark murky water and "
        "show a pale eerie shadowy face pressed against the inside of the glass looking out.",
    ),
    (
        "c4_mirror_student",
        "cam04",
        "Keep the physical laundry room floor and sink area completely empty with nobody standing in the room, "
        "and ONLY inside the rectangular wall mirror reflection above the left sink show an eerie pale young "
        "woman with long wet black hair in a white shirt standing and staring straight back out of the mirror.",
        None,
    ),
    (
        "c4_baskets_open",
        "cam04",
        "Completely remove both plastic laundry baskets from the wet tiled floor in front of the machines, "
        "and swing all three round glass front-load washing machine doors wide open exposing the dark hollow drums.",
        None,
    ),
    # CAM 05
    (
        "c5_nangram_neck",
        "cam05",
        "Inside the closed glass display cabinet, twist and bend the left Thai classical dancer doll's neck "
        "and golden Chada crown sideways at an unnatural crisp 90-degree angle with eerily crooked raised arms.",
        "Inside the closed glass display cabinet, tilt the left Thai dancer doll's head and golden crown "
        "sharply sideways at an unnatural 90-degree angle.",
    ),
    (
        "c5_nangram_boss",
        "cam05",
        "Swing open the cracked glass doors of the wooden display cabinet leaving the left shelf spot empty, "
        "and place a terrifying life-sized pale Thai classical dancer ghost wearing an antique golden Chada "
        "spire crown right in the immediate center foreground lunging very close to the CCTV camera lens with "
        "hollow dark staring eyes.",
        "Swing open the glass cabinet doors leaving one doll missing, and add a pale eerie Thai classical "
        "dancer figure in a golden Chada crown standing very close in the center foreground staring intensely "
        "into the camera lens.",
    ),
    (
        "c5_fan_levitate",
        "cam05",
        "Make the blades of the unplugged vintage standing pedestal fan on the right spin rapidly with heavy "
        "circular motion blur, and levitate two of the brown cardboard boxes from the left stack half a meter "
        "suspended mid-air.",
        None,
    ),
    (
        "c5_box_croucher",
        "cam05",
        "Add a pale-faced shadowy intruder crouching low behind the stacked brown cardboard boxes on the left "
        "with wide eerie reflective eyes and messy dark hair peeking over the box edge straight at the camera.",
        None,
    ),
    # CAM 06
    (
        "c6_door_hands_boss",
        "cam06",
        "Behind the frosted translucent glass upper window pane of the guard booth door on the right, press "
        "two pale shadowy human hands flat against the glass from outside with a dark looming head silhouette "
        "and faint glowing eyes peering through the frosted glass.",
        None,
    ),
    (
        "c6_sign_open",
        "cam06",
        "Dramatically bend and warp the straight rusted metal pipe stairwell handrail on the left into a "
        "crooked melted wave, and stain the plain white rectangular sign plate on the right door dark ominous red.",
        None,
    ),
    (
        "c6_sabai_stairs",
        "cam06",
        "Halfway up the concrete stairwell on the left, add an eerie motionless pale woman wearing an antique "
        "Thai sabai shoulder shawl standing in the shadows with her head tilted unnaturally backward staring "
        "toward the security camera.",
        "Halfway up the concrete stairwell on the left, add a ghostly pale woman wearing a vintage Thai sabai "
        "shawl standing motionless in the dim light staring toward the security camera.",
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
    models: Tuple[str, ...] = (PRIMARY_MODEL, FALLBACK_MODEL),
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

    last_err = ""
    backoffs = (3.0, 6.0, 12.0, 18.0)

    for model in models:
        url = f"{BASE_URL}/{model}:generateContent"
        for attempt in range(len(backoffs) + 1):
            resp = requests.post(url, params={"key": api_key}, json=payload, timeout=timeout)
            if resp.status_code == 200:
                data = resp.json()
                candidates = data.get("candidates") or []
                if candidates:
                    c_parts = (candidates[0].get("content") or {}).get("parts") or []
                    for pt in c_parts:
                        inline = pt.get("inlineData")
                        if inline and inline.get("data"):
                            raw = base64.b64decode(inline["data"])
                            return raw, model
                    finish = candidates[0].get("finishReason", "NO_IMAGE")
                    last_err = f"{model} returned no inlineData (finishReason={finish})"
                    # Safety/content refusal: let caller try fallback softened prompt
                    raise ValueError(last_err)
                last_err = f"{model} returned empty candidates"
                raise ValueError(last_err)

            last_err = f"{model} HTTP {resp.status_code}: {resp.text[:240]}"
            if resp.status_code in RETRY_STATUSES and attempt < len(backoffs):
                time.sleep(backoffs[attempt])
                continue
            break

    raise RuntimeError(f"All image models failed: {last_err}")


def _save_normalized_jpeg(raw_bytes: bytes, out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(io.BytesIO(raw_bytes)) as img:
        img = img.convert("RGB")
        if img.size != TARGET_SIZE:
            img = img.resize(TARGET_SIZE, Image.Resampling.LANCZOS)
        img.save(out_path, format="JPEG", quality=JPEG_QUALITY, optimize=True)


def _generate_one_cam(api_key: str, cam_id: str, prompt: str, force: bool) -> Tuple[str, bytes, str]:
    out_path = CAMS_DIR / f"{cam_id}.jpg"
    if out_path.exists() and out_path.stat().st_size > 20_000 and not force:
        return cam_id, out_path.read_bytes(), "cached"
    raw, model = _call_image_api(api_key, prompt)
    _save_normalized_jpeg(raw, out_path)
    return cam_id, raw, model


def _generate_one_anomaly(
    api_key: str,
    anom_id: str,
    cam_id: str,
    base_bytes: bytes,
    edit_desc: str,
    soft_fallback: Optional[str],
    force: bool,
) -> Tuple[str, str]:
    out_path = ANOMALIES_DIR / f"{anom_id}.jpg"
    if out_path.exists() and out_path.stat().st_size > 20_000 and not force:
        return anom_id, "cached"

    try:
        raw, model = _call_image_api(api_key, EDIT_PREFIX + edit_desc, base_jpeg_bytes=base_bytes)
    except ValueError as exc:
        if soft_fallback:
            print(f"  [SOFT RETRY] {anom_id} ({exc})", flush=True)
            raw, model = _call_image_api(api_key, EDIT_PREFIX + soft_fallback, base_jpeg_bytes=base_bytes)
        else:
            raise
    _save_normalized_jpeg(raw, out_path)
    return anom_id, model


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Generate photorealistic Thai CCTV assets for Night Watch: Soi 13")
    parser.add_argument("--force", action="store_true", help="Regenerate images even if cached on disk")
    parser.add_argument("--workers", type=int, default=2, help="Parallel worker count (default 2)")
    args = parser.parse_args(argv)

    api_key = _get_api_key()
    CAMS_DIR.mkdir(parents=True, exist_ok=True)
    ANOMALIES_DIR.mkdir(parents=True, exist_ok=True)

    print(f"Phase 1/2: Generating {len(BASE_CAM_PROMPTS)} clean base Thai CCTV rooms...", flush=True)
    base_raw_map: Dict[str, bytes] = {}
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = {
            pool.submit(_generate_one_cam, api_key, cam_id, prompt, args.force): cam_id
            for cam_id, prompt in BASE_CAM_PROMPTS.items()
        }
        for fut in as_completed(futs):
            cam_id, raw_bytes, used = fut.result()
            base_raw_map[cam_id] = raw_bytes
            size_kb = (CAMS_DIR / f"{cam_id}.jpg").stat().st_size / 1024.0
            print(f"  [CAM OK] {cam_id}.jpg ({size_kb:.1f} KB, via {used})", flush=True)

    print(f"\nPhase 2/2: Generating {len(ANOMALY_SPECS)} img2img photorealistic anomalies...", flush=True)
    failed: List[Tuple[str, str]] = []
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = {
            pool.submit(
                _generate_one_anomaly,
                api_key,
                anom_id,
                cam_id,
                base_raw_map[cam_id],
                edit_desc,
                soft_fb,
                args.force,
            ): anom_id
            for anom_id, cam_id, edit_desc, soft_fb in ANOMALY_SPECS
        }
        for fut in as_completed(futs):
            anom_id = futs[fut]
            try:
                _, used = fut.result()
                size_kb = (ANOMALIES_DIR / f"{anom_id}.jpg").stat().st_size / 1024.0
                print(f"  [ANOM OK] {anom_id}.jpg ({size_kb:.1f} KB, via {used})", flush=True)
            except Exception as exc:
                failed.append((anom_id, str(exc)))
                print(f"  [ANOM FAIL] {anom_id}: {exc}", flush=True)

    manifest = {
        "version": "0.2",
        "size": list(TARGET_SIZE),
        "cameras": {cam_id: f"assets/cams/{cam_id}.jpg" for cam_id in sorted(BASE_CAM_PROMPTS)},
        "anomalies": {
            anom_id: f"assets/anomalies/{anom_id}.jpg"
            for anom_id, _, _, _ in ANOMALY_SPECS
            if (ANOMALIES_DIR / f"{anom_id}.jpg").exists()
        },
        "signal_anomalies_live": ["c3_curse_osd", "c4_negative_split", "c6_glitch_666"],
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(
        f"\nWrote {MANIFEST_PATH} — {len(manifest['cameras'])} cams, "
        f"{len(manifest['anomalies'])}/21 anomaly images ready.",
        flush=True,
    )
    if failed:
        print("FAILED ITEMS:", failed, flush=True)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
