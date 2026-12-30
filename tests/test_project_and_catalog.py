"""Unit tests for Night Watch: Soi 13 prototype server, health contract, and catalog coverage."""

from __future__ import annotations

import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

import server  # noqa: E402


class TestNightWatchPrototype(unittest.TestCase):
    def test_health_payload_and_write_health_only(self) -> None:
        payload = server.build_health_payload(port=8091)
        self.assertEqual(payload["schema_version"], "1.0")
        self.assertEqual(payload["project_id"], "11_night_watch_soi13")
        self.assertEqual(payload["status"], "healthy")
        self.assertEqual(payload["port"], 8091)
        self.assertEqual(payload["cameras"], 6)
        self.assertEqual(payload["anomalies"], 27)
        self.assertIn("maniac_shift", payload["modes"])

        proc = subprocess.run(
            [sys.executable, str(PROJECT_ROOT / "server.py"), "--write-health-only"],
            capture_output=True,
            text=True,
            check=True,
        )
        self.assertIn("health.json", proc.stdout)
        health_file = PROJECT_ROOT / "data" / "health.json"
        self.assertTrue(health_file.exists())
        disk = json.loads(health_file.read_text(encoding="utf-8"))
        self.assertEqual(disk["project_id"], "11_night_watch_soi13")

    def test_catalog_structure_and_renderer_implements_every_anomaly(self) -> None:
        catalog_text = (PROJECT_ROOT / "static" / "js" / "catalog.js").read_text(encoding="utf-8")
        renderer_text = (PROJECT_ROOT / "static" / "js" / "renderer.js").read_text(encoding="utf-8")

        cam_ids = re.findall(r'id:\s*"(cam0[1-6])"', catalog_text)
        self.assertEqual(sorted(set(cam_ids)), [f"cam0{i}" for i in range(1, 7)])

        cat_section = catalog_text.split("export const CATEGORIES", 1)[1].split("export const CAMERAS", 1)[0]
        cat_ids = re.findall(r'id:\s*"([a-z]+)"', cat_section)
        self.assertEqual(len(cat_ids), 5)

        anom_ids = re.findall(r'id:\s*"(c[1-6]_[a-z0-9_]+)"', catalog_text)
        self.assertEqual(len(anom_ids), 27)
        self.assertEqual(len(set(anom_ids)), 27)

        boss_count = len(re.findall(r"isBoss:\s*true", catalog_text))
        self.assertEqual(boss_count, 3)

        ir_only_count = len(re.findall(r"irOnly:\s*true", catalog_text))
        self.assertEqual(ir_only_count, 3, "Expected 3 dedicated IR-Only spectral anomalies in v1.0")

        lore_th = re.findall(r'loreTh:\s*"', catalog_text)
        lore_en = re.findall(r'loreEn:\s*"', catalog_text)
        self.assertEqual(len(lore_th), 27, "Every anomaly must include Thai compendium lore")
        self.assertEqual(len(lore_en), 27, "Every anomaly must include English compendium lore")

        genders = re.findall(r'killerGender:\s*"(female|male)"', catalog_text)
        self.assertEqual(len(genders), 27, "Every anomaly must specify killerGender")
        self.assertIn("female", genders)
        self.assertIn("male", genders)

        hitzones = re.findall(r"hitZones:\s*\[", catalog_text)
        self.assertEqual(len(hitzones), 27, "Every anomaly must define spatial hitZones")

        missing = [aid for aid in anom_ids if f'"{aid}"' not in renderer_text]
        self.assertEqual(missing, [], f"Anomalies missing from renderer.js: {missing}")

    def test_photorealistic_cctv_assets_complete(self) -> None:
        from PIL import Image

        manifest_path = PROJECT_ROOT / "static" / "assets" / "manifest.json"
        self.assertTrue(manifest_path.exists(), "static/assets/manifest.json missing")
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        self.assertEqual(len(manifest.get("cameras", {})), 6)
        self.assertEqual(len(manifest.get("anomalies", {})), 21)
        self.assertEqual(len(manifest.get("booth", {})), 6)
        pano = manifest.get("booth_pano", {})
        self.assertIn("poster_yaw_deg", pano)
        self.assertEqual(pano.get("ceil_pad"), 320)
        for k in ("base", "threat"):
            p = PROJECT_ROOT / "static" / pano[k]
            self.assertTrue(p.exists(), f"Missing pano {k}")
            self.assertGreater(p.stat().st_size, 150_000, f"Pano too small: {k}")
            with Image.open(p) as im:
                self.assertEqual(im.size, (2512, 1160), f"Unexpected tall pano size: {im.size}")

        all_paths = (
            list(manifest["cameras"].values())
            + list(manifest["anomalies"].values())
            + list(manifest["booth"].values())
        )
        for rel in all_paths:
            p = PROJECT_ROOT / "static" / rel
            self.assertTrue(p.exists(), f"Missing asset {rel}")
            self.assertGreater(p.stat().st_size, 25_000, f"Asset too small: {rel}")
            with Image.open(p) as im:
                self.assertEqual(im.size, (1280, 720), f"Unexpected size for {rel}: {im.size}")

    def test_radio_clips_and_itch_zip_build(self) -> None:
        import zipfile
        from scripts import build_itch_zip

        audio_dir = PROJECT_ROOT / "static" / "assets" / "audio"
        for key in ("intro", "03am", "boss", "dawn"):
            mp3 = audio_dir / f"radio_{key}.mp3"
            self.assertTrue(mp3.exists(), f"Missing {mp3.name}")
            self.assertGreater(mp3.stat().st_size, 15_000, f"Radio clip too small: {mp3.name}")

        for bgm_name in ("bgm_title.mp3", "bgm_ambient_thai.mp3", "bgm_boss_piphat.mp3"):
            bgm = audio_dir / bgm_name
            self.assertTrue(bgm.exists(), f"Missing {bgm_name}")
            self.assertGreater(bgm.stat().st_size, 100_000, f"BGM clip too small: {bgm_name}")

        for v06_vo in (
            "prayer_chant.mp3",
            "door_ghost_1.mp3",
            "door_ghost_2.mp3",
            "door_ghost_3.mp3",
            "death_female_scream.mp3",
            "death_male_roar.mp3",
        ):
            vo_file = audio_dir / v06_vo
            self.assertTrue(vo_file.exists(), f"Missing v0.6 voice clip {v06_vo}")
            self.assertGreater(vo_file.stat().st_size, 10_000, f"Voice clip too small: {v06_vo}")

        zip_path = build_itch_zip.build_zip()
        self.assertTrue(zip_path.exists())
        self.assertEqual(zip_path.name, "night_watch_soi13_itch_v1.3.zip")
        tracks = json.loads((audio_dir / "tracks.json").read_text(encoding="utf-8"))
        self.assertEqual(tracks["bgm"]["title"], "assets/audio/bgm_title.mp3")
        self.assertEqual(tracks["bgm"]["ambient"], "assets/audio/bgm_ambient_thai.mp3")
        self.assertEqual(tracks["bgm"]["boss"], "assets/audio/bgm_boss_piphat.mp3")
        self.assertEqual(tracks["prayer"], "assets/audio/prayer_chant.mp3")
        self.assertEqual(len(tracks["door_ghost"]), 3)
        self.assertEqual(tracks["death"]["female"], "assets/audio/death_female_scream.mp3")
        self.assertEqual(tracks["death"]["male"], "assets/audio/death_male_roar.mp3")

        with zipfile.ZipFile(zip_path, "r") as zf:
            names = set(zf.namelist())
            for req in (
                "index.html",
                "styles.css",
                "js/main.js",
                "js/audio.js",
                "js/renderer.js",
                "js/catalog.js",
                "assets/manifest.json",
                "assets/audio/tracks.json",
                "assets/audio/radio_intro.mp3",
                "assets/audio/prayer_chant.mp3",
                "assets/audio/door_ghost_1.mp3",
                "assets/audio/door_ghost_2.mp3",
                "assets/audio/door_ghost_3.mp3",
                "assets/audio/death_female_scream.mp3",
                "assets/audio/death_male_roar.mp3",
                "assets/audio/bgm_title.mp3",
                "assets/audio/bgm_ambient_thai.mp3",
                "assets/audio/bgm_boss_piphat.mp3",
                "assets/cams/cam01.jpg",
                "assets/anomalies/c5_nangram_boss.jpg",
                "assets/booth/north_desk.jpg",
                "assets/booth/south_altar.jpg",
                "assets/booth/east_window_ghost.jpg",
                "assets/booth/pano_booth_base.jpg",
                "assets/booth/pano_booth_threat.jpg",
                "assets/videos/story_intro.mp4",
                "assets/videos/death_female.mp4",
                "assets/videos/death_male.mp4",
                "assets/videos/anom_nangram_dance.mp4",
                "assets/videos/anom_corridor_walk.mp4",
                "assets/videos/anom_lobby_intruder.mp4",
                "assets/videos/anom_courtyard_pret.mp4",
                "assets/videos/anom_laundry_ghost.mp4",
                "assets/videos/anom_stairs_door.mp4",
            ):
                self.assertIn(req, names, f"ZIP missing {req}")

    def test_static_files_and_v06_mobile_rules_hooks_exist(self) -> None:
        for rel in (
            "static/index.html",
            "static/styles.css",
            "static/js/catalog.js",
            "static/js/audio.js",
            "static/js/renderer.js",
            "static/js/main.js",
        ):
            p = PROJECT_ROOT / rel
            self.assertTrue(p.exists(), f"Missing {rel}")
            self.assertGreater(p.stat().st_size, 500)

        index_html = (PROJECT_ROOT / "static" / "index.html").read_text(encoding="utf-8")
        # Quick-teleport compass buttons MUST be removed per v1.1 manual WASD/Arrow control requirement
        self.assertNotIn('id="booth-compass"', index_html, "booth-compass teleport bar should be removed in v1.1")
        for needle in (
            "touch-action-btn",
            "overlay-loading",
            "overlay-story-video",
            "jumpscare-video-layer",
            "btn-corner-settings",
            "booth-manual-hint",
            "title-last-death",
            "overlay-rules",
            "overlay-intro",
            "overlay-compendium",
            "overlay-settings",
            "end-twist-box",
            "btn-home-play",
            "home-menu-main",
            "home-menu-modes",
            "home-quad-canvas",
            "btn-quit-to-home",
            "btn-start-maniac",
            "input-shift-seed",
            "door-toast",
            "user-scalable=no",
        ):
            self.assertIn(needle, index_html, f"Missing hook {needle} in index.html")

        audio_js = (PROJECT_ROOT / "static" / "js" / "audio.js").read_text(encoding="utf-8")
        for sfx_fn in (
            "playSpatialWindowTap",
            "playSpatialDoorKnock",
            "playSpatialWhisper",
            "playSpatialCeilingSteps",
            "playBootTick",
        ):
            self.assertIn(sfx_fn, audio_js, f"Missing 360 spatial SFX method {sfx_fn} in audio.js")


if __name__ == "__main__":
    unittest.main()
