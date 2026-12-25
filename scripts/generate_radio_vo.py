"""
Generate gritty Thai head-guard ("ลุงสมหมาย") walkie-talkie radio clips for Night Watch: Soi 13.

Uses Google Gemini Native TTS (`gemini-2.5-flash-preview-tts`, voice `Charon`)
and filters through bundled `imageio_ffmpeg` into authentic analog walkie-talkie MP3s
(`static/assets/audio/radio_*.mp3`), then writes `static/assets/audio/tracks.json`.
"""

from __future__ import annotations

import base64
import json
import os
import re
import subprocess
import tempfile
import time
import wave
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import imageio_ffmpeg
import requests

PROJECT_ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = PROJECT_ROOT / "static" / "assets" / "audio"
TRACKS_JSON = AUDIO_DIR / "tracks.json"

TTS_MODEL = "gemini-2.5-flash-preview-tts"
TTS_FALLBACK_MODEL = "gemini-3.8-flash-tts"
TTS_URL = "https://generativelanguage.googleapis.com/v1beta/models"
VOICE_NAME = "Charon"
RETRY_STATUSES = {429, 500, 502, 503}

RADIO_CLIPS: List[Tuple[str, str, str]] = [
    (
        "radio_intro",
        "วอสองทราบ... คืนนี้เฝ้ากล้องตึกซอยสิบสามดี ๆ นะไอ้น้อง เห็นอะไรผิดปกติรีบกดแจ้ง อย่ารอให้มันถึงป้อมล่ะ",
        "gritty, serious older Thai night security supervisor speaking calmly over a walkie-talkie",
    ),
    (
        "radio_03am",
        "ไอ้น้อง... ตีสามแล้ว ได้ยินเสียงเคาะกระจกป้อมใช่ไหม อย่าเปิดประตูเด็ดขาด จับตาดูกล้องหกไว้!",
        "tense, hushed, urgent older Thai guard warning quietly over a radio",
    ),
    (
        "radio_boss",
        "เฮ้ย! สัญญาณอาถรรพ์พุ่งแรงมาก ถ้าแจ้งเหตุไม่ทัน รีบกดเปิดเทปบทสวดเดี๋ยวนี้เลยโว้ย!",
        "panicked, urgent older Thai security supervisor shouting a warning over a walkie-talkie",
    ),
    (
        "radio_dawn",
        "หกโมงเช้าแล้วไอ้น้อง... เอ็งรอดคืนนี้ไปได้ เดี๋ยวลุงเดินเข้าไปเปลี่ยนกะ!",
        "relieved, warm older Thai security guard speaking at sunrise over radio",
    ),
]


def _get_api_key() -> str:
    key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
    if not key:
        raise RuntimeError("GEMINI_API_KEY / GOOGLE_API_KEY is not set in environment.")
    return key


def _parse_sample_rate(mime_type: str, default: int = 24000) -> int:
    m = re.search(r"rate=(\d+)", str(mime_type or ""))
    return int(m.group(1)) if m else default


def _request_tts(api_key: str, text: str, acting_style: str) -> Tuple[bytes, int, str]:
    prompt = f"Read only the following Thai dialogue aloud. Speak in a {acting_style} style:\n{text}"
    backoffs = (2.0, 4.0, 8.0)
    last_err = ""
    for model in (TTS_MODEL, TTS_FALLBACK_MODEL):
        url = f"{TTS_URL}/{model}:generateContent"
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE_NAME}}
                },
            },
        }
        for attempt in range(len(backoffs) + 1):
            resp = requests.post(url, params={"key": api_key}, json=payload, timeout=45)
            if resp.status_code == 200:
                data = resp.json()
                cands = data.get("candidates") or []
                parts = ((cands[0].get("content") or {}).get("parts")) if cands else []
                for pt in parts:
                    inline = pt.get("inlineData")
                    if inline and inline.get("data"):
                        sr = _parse_sample_rate(inline.get("mimeType", ""), 24000)
                        pcm = base64.b64decode(inline["data"])
                        if len(pcm) > 256:
                            return pcm, sr, model
                last_err = f"{model} returned no audio inlineData"
                break
            last_err = f"{model} HTTP {resp.status_code}: {resp.text[:220]}"
            if resp.status_code in RETRY_STATUSES and attempt < len(backoffs):
                time.sleep(backoffs[attempt])
                continue
            break
    raise RuntimeError(f"TTS failed for all models: {last_err}")


def _write_wav(pcm: bytes, out_wav: Path, sample_rate: int) -> None:
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm)


def _apply_radio_filter(ffmpeg_exe: str, src_wav: Path, dst_mp3: Path) -> None:
    af = (
        "silenceremove=start_periods=1:start_threshold=-40dB,"
        "highpass=f=380,lowpass=f=2850,"
        "acompressor=threshold=-18dB:ratio=4:attack=8:release=110,"
        "volume=1.8,alimiter=limit=0.92"
    )
    cmd = [
        ffmpeg_exe,
        "-y",
        "-i", str(src_wav),
        "-af", af,
        "-ar", "44100",
        "-ac", "1",
        "-c:a", "libmp3lame",
        "-b:a", "64k",
        str(dst_mp3),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg radio filter failed on {dst_mp3.name}:\n{proc.stderr[-1000:]}")


def sync_tracks_json() -> Path:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    bgm_slots: Dict[str, Optional[str]] = {}
    candidates = {
        "title": "bgm_title",
        "ambient": "bgm_ambient_thai",
        "boss": "bgm_boss_piphat",
    }
    for slot, stem in candidates.items():
        found = None
        for ext in (".mp3", ".wav", ".ogg", ".m4a"):
            p = AUDIO_DIR / f"{stem}{ext}"
            if p.exists() and p.stat().st_size > 1000:
                found = f"assets/audio/{p.name}"
                break
        bgm_slots[slot] = found

    radio_map: Dict[str, str] = {}
    for clip_id, _, _ in RADIO_CLIPS:
        p = AUDIO_DIR / f"{clip_id}.mp3"
        if p.exists() and p.stat().st_size > 1000:
            short_key = clip_id.replace("radio_", "", 1)
            radio_map[short_key] = f"assets/audio/{p.name}"

    payload = {
        "version": "0.3",
        "bgm": bgm_slots,
        "radio": radio_map,
    }
    TRACKS_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return TRACKS_JSON


def main() -> int:
    api_key = _get_api_key()
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="nw_radio_") as tmp:
        tmp_dir = Path(tmp)
        for idx, (clip_id, text, style) in enumerate(RADIO_CLIPS):
            out_mp3 = AUDIO_DIR / f"{clip_id}.mp3"
            if out_mp3.exists() and out_mp3.stat().st_size > 4000:
                print(f"  [CACHED] {out_mp3.name} ({out_mp3.stat().st_size / 1024:.1f} KB)")
                continue
            if idx > 0:
                time.sleep(0.7)
            pcm, sr, used_model = _request_tts(api_key, text, style)
            est_sec = len(pcm) / float(sr * 2)
            if est_sec > max(14.0, len(text) * 0.24):
                # Guard: retry bare text if model read the English prompt aloud
                pcm, sr, used_model = _request_tts(api_key, text, "natural Thai")
            raw_wav = tmp_dir / f"{clip_id}.wav"
            _write_wav(pcm, raw_wav, sr)
            _apply_radio_filter(ffmpeg_exe, raw_wav, out_mp3)
            print(f"  [RADIO OK] {out_mp3.name} ({out_mp3.stat().st_size / 1024:.1f} KB, via {used_model})")

    t_path = sync_tracks_json()
    print(f"Wrote {t_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
