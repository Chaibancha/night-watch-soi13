"""
Package `static/` into an itch.io-ready HTML5 ZIP archive (`dist/night_watch_soi13_itch_v0.3.zip`).
Automatically syncs `static/assets/audio/tracks.json` with any Music Flow BGM tracks present.
"""

from __future__ import annotations

import json
import sys
import zipfile
from pathlib import Path
from typing import Dict, Optional

PROJECT_ROOT = Path(__file__).resolve().parent.parent
STATIC_DIR = PROJECT_ROOT / "static"
AUDIO_DIR = STATIC_DIR / "assets" / "audio"
TRACKS_JSON = AUDIO_DIR / "tracks.json"
DIST_DIR = PROJECT_ROOT / "dist"
ZIP_NAME = "night_watch_soi13_itch_v1.0.zip"


def sync_tracks_manifest() -> Path:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    bgm_slots: Dict[str, Optional[str]] = {}
    stems = {
        "title": "bgm_title",
        "ambient": "bgm_ambient_thai",
        "boss": "bgm_boss_piphat",
    }
    for slot, stem in stems.items():
        found = None
        for ext in (".mp3", ".wav", ".ogg", ".m4a"):
            cand = AUDIO_DIR / f"{stem}{ext}"
            if cand.exists() and cand.stat().st_size > 1000:
                found = f"assets/audio/{cand.name}"
                break
        bgm_slots[slot] = found

    radio_map: Dict[str, str] = {}
    for key in ("intro", "03am", "boss", "dawn"):
        cand = AUDIO_DIR / f"radio_{key}.mp3"
        if cand.exists() and cand.stat().st_size > 1000:
            radio_map[key] = f"assets/audio/{cand.name}"

    prayer_path: Optional[str] = None
    prayer_cand = AUDIO_DIR / "prayer_chant.mp3"
    if prayer_cand.exists() and prayer_cand.stat().st_size > 1000:
        prayer_path = f"assets/audio/{prayer_cand.name}"

    door_ghost_list = []
    for idx in (1, 2, 3):
        cand = AUDIO_DIR / f"door_ghost_{idx}.mp3"
        if cand.exists() and cand.stat().st_size > 1000:
            door_ghost_list.append(f"assets/audio/{cand.name}")

    death_map: Dict[str, str] = {}
    for gender, stem in (("female", "death_female_scream"), ("male", "death_male_roar")):
        cand = AUDIO_DIR / f"{stem}.mp3"
        if cand.exists() and cand.stat().st_size > 1000:
            death_map[gender] = f"assets/audio/{cand.name}"

    payload = {
        "version": "1.0",
        "bgm": bgm_slots,
        "radio": radio_map,
        "prayer": prayer_path,
        "door_ghost": door_ghost_list,
        "death": death_map,
    }
    TRACKS_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return TRACKS_JSON


def build_zip(out_path: Optional[Path] = None) -> Path:
    sync_tracks_manifest()
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    target = Path(out_path) if out_path else (DIST_DIR / ZIP_NAME)
    target.parent.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for file_path in sorted(STATIC_DIR.rglob("*")):
            if not file_path.is_file():
                continue
            rel = file_path.relative_to(STATIC_DIR).as_posix()
            zf.write(file_path, arcname=rel)

    # Quick integrity check
    with zipfile.ZipFile(target, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"ZIP integrity check failed on {bad}")
        names = set(zf.namelist())
        if "index.html" not in names:
            raise RuntimeError("index.html missing from ZIP root!")
    return target


def main() -> int:
    zip_path = build_zip()
    size_mb = zip_path.stat().st_size / (1024 * 1024)
    print(f"Built itch.io package: {zip_path} ({size_mb:.2f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
