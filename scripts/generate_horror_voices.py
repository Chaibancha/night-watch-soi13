"""
Generate v0.6 Thai voice & horror vocal audio for Night Watch: Soi 13 (`กะดึก: กล้องผีซอย 13`):
  1. `prayer_chant.mp3`        — Reverent spoken Thai Buddhist protective mantra (`Charon`)
  2. `door_ghost_1.mp3`        — Female ghost outside booth door begging to open (`Aoede` / `Kore`)
  3. `door_ghost_2.mp3`        — Male dark spirit outside booth door (`Charon`, pitched down)
  4. `door_ghost_3.mp3`        — Taunting female ghost whisper outside frosted glass (`Kore`)
  5. `death_female_scream.mp3` — Visceral female banshee horror scream (`Kore` + harmonic shriek DSP)
  6. `death_male_roar.mp3`     — Ferocious male demonic beast roar (`Fenrir` + sub-beast growl DSP)

Uses Gemini Native TTS (`gemini-2.5-flash-preview-tts`, fallback `gemini-3.8-flash-tts`)
and bundled `imageio_ffmpeg` + `numpy`. Never logs API keys.
"""

from __future__ import annotations

import argparse
import base64
import math
import os
import re
import subprocess
import tempfile
import time
import wave
from pathlib import Path
from typing import Tuple

import imageio_ffmpeg
import numpy as np
import requests

PROJECT_ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = PROJECT_ROOT / "static" / "assets" / "audio"

TTS_MODEL = "gemini-2.5-flash-preview-tts"
TTS_FALLBACK_MODEL = "gemini-3.8-flash-tts"
TTS_URL = "https://generativelanguage.googleapis.com/v1beta/models"
RETRY_STATUSES = {429, 500, 502, 503}


def _get_api_key() -> str:
    key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
    if not key:
        raise RuntimeError("GEMINI_API_KEY / GOOGLE_API_KEY is not set in environment.")
    return key


def _parse_sample_rate(mime_type: str, default: int = 24000) -> int:
    m = re.search(r"rate=(\d+)", str(mime_type or ""))
    return int(m.group(1)) if m else default


def _request_tts(
    api_key: str,
    text: str,
    acting_style: str,
    voice_name: str,
) -> Tuple[bytes, int, str]:
    prompt = f"Read only the following Thai text aloud in a {acting_style} voice:\n{text}"
    backoffs = (2.0, 4.0, 8.0)
    last_err = ""
    for model in (TTS_MODEL, TTS_FALLBACK_MODEL):
        url = f"{TTS_URL}/{model}:generateContent"
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}
                },
            },
        }
        for attempt in range(len(backoffs) + 1):
            resp = requests.post(url, params={"key": api_key}, json=payload, timeout=50)
            if resp.status_code == 200:
                data = resp.json()
                cands = data.get("candidates") or []
                parts = ((cands[0].get("content") or {}).get("parts")) if cands else []
                for pt in parts or []:
                    inline = pt.get("inlineData")
                    if inline and inline.get("data"):
                        sr = _parse_sample_rate(inline.get("mimeType", ""), 24000)
                        pcm = base64.b64decode(inline["data"])
                        if len(pcm) > 512:
                            return pcm, sr, model
                last_err = f"{model} ({voice_name}) returned empty audio"
                break
            last_err = f"{model} ({voice_name}) HTTP {resp.status_code}: {resp.text[:180]}"
            if resp.status_code in RETRY_STATUSES and attempt < len(backoffs):
                time.sleep(backoffs[attempt])
                continue
            break
    raise RuntimeError(f"TTS failed: {last_err}")


def _write_wav_bytes(pcm: bytes, out_wav: Path, sample_rate: int) -> None:
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm)


def _write_float_wav(samples: np.ndarray, out_wav: Path, sample_rate: int = 44100) -> None:
    clipped = np.clip(samples, -0.98, 0.98)
    pcm16 = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm16.tobytes())


def _run_ffmpeg(cmd: list[str], label: str) -> None:
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed ({label}):\n{proc.stderr[-1200:]}")


def _synth_female_banshee_layer(sr: int = 44100, dur: float = 1.65) -> np.ndarray:
    """Visceral multi-formant female horror shriek layer to reinforce TTS scream."""
    n = int(sr * dur)
    t = np.linspace(0.0, dur, n, endpoint=False)
    rng = np.random.default_rng(1306)

    # Pitch contour: sharp intake surge -> piercing sustained high shriek -> ragged drop
    f0 = (
        740.0
        + 360.0 * np.sin(np.clip(t / 0.24, 0, 1) * (math.pi / 2))
        - 240.0 * np.power(np.clip((t - 0.55) / 1.1, 0, 1), 1.6)
        + 26.0 * np.sin(2 * math.pi * 13.5 * t)
        + 14.0 * np.sin(2 * math.pi * 31.0 * t)
    )
    phase = 2 * math.pi * np.cumsum(f0) / sr

    # Rich glottal harmonics + vocal cordfry turbulence
    raw = (
        0.55 * np.sin(phase)
        + 0.42 * np.sin(2.0 * phase + 0.3)
        + 0.34 * np.sin(3.01 * phase + 0.7)
        + 0.24 * np.sin(4.02 * phase + 1.1)
        + 0.16 * np.sin(5.03 * phase)
    )
    # Breathy throat noise modulated by glottal pulses
    noise = rng.normal(0.0, 1.0, n)
    # Simple resonant bandpass approximation via FFT filtering around scream formants (1.1kHz, 2.6kHz, 3.7kHz)
    freqs = np.fft.rfftfreq(n, d=1.0 / sr)
    spec = np.fft.rfft(raw * 0.72 + noise * (0.35 + 0.25 * np.sin(phase)))
    formant_env = (
        1.15 * np.exp(-0.5 * ((freqs - 1080.0) / 240.0) ** 2)
        + 1.45 * np.exp(-0.5 * ((freqs - 2620.0) / 340.0) ** 2)
        + 0.85 * np.exp(-0.5 * ((freqs - 3680.0) / 420.0) ** 2)
    )
    voiced = np.fft.irfft(spec * formant_env, n=n)
    voiced = np.tanh(voiced * 2.1)

    # Amplitude envelope
    attack = np.clip(t / 0.025, 0.0, 1.0)
    decay = np.exp(-np.clip(t - 0.85, 0.0, 2.0) * 3.1)
    shudder = 0.88 + 0.12 * np.sin(2 * math.pi * 17.0 * t)
    out = voiced * attack * decay * shudder
    peak = float(np.max(np.abs(out)) or 1.0)
    return (out / peak) * 0.82


def _synth_male_demon_roar_layer(sr: int = 44100, dur: float = 1.75) -> np.ndarray:
    """Guttural male demon/Pret beast roar + sub-bass chest slam to reinforce TTS roar."""
    n = int(sr * dur)
    t = np.linspace(0.0, dur, n, endpoint=False)
    rng = np.random.default_rng(1313)

    # Deep sub-vocal growl fundamental + subharmonic (false vocal cords)
    f0 = (
        128.0
        + 36.0 * np.exp(-((t - 0.18) / 0.16) ** 2)
        - 46.0 * np.clip(t / dur, 0.0, 1.0)
        + 6.5 * np.sin(2 * math.pi * 19.0 * t)
    )
    phase = 2 * math.pi * np.cumsum(f0) / sr
    glottal = (
        0.65 * np.sin(phase)
        + 0.48 * np.sin(0.5 * phase + 0.4)  # Undertone beast growl
        + 0.45 * np.sin(2.0 * phase)
        + 0.35 * np.sin(3.0 * phase + 0.6)
        + 0.25 * np.sin(4.0 * phase + 1.2)
        + 0.18 * np.sin(5.0 * phase)
        + 0.14 * np.sin(6.0 * phase)
    )
    throat_noise = rng.normal(0.0, 1.0, n) * (0.45 + 0.40 * np.maximum(0.0, np.sin(phase)))

    freqs = np.fft.rfftfreq(n, d=1.0 / sr)
    spec = np.fft.rfft(glottal + throat_noise)
    # Deep open-jaw monster roar formants (160Hz chest, 520Hz throat, 1180Hz snarl)
    formant_env = (
        1.35 * np.exp(-0.5 * ((freqs - 155.0) / 95.0) ** 2)
        + 1.30 * np.exp(-0.5 * ((freqs - 520.0) / 170.0) ** 2)
        + 0.92 * np.exp(-0.5 * ((freqs - 1180.0) / 260.0) ** 2)
        + 0.38 * np.exp(-0.5 * ((freqs - 2350.0) / 380.0) ** 2)
    )
    roar = np.fft.irfft(spec * formant_env, n=n)
    roar = np.tanh(roar * 2.4)

    # Heavy chest impact slam at 0.0s
    slam = np.sin(2 * math.pi * (88.0 * np.exp(-t * 2.4)) * t) * np.exp(-t * 4.5) * 0.75

    attack = np.clip(t / 0.03, 0.0, 1.0)
    decay = np.exp(-np.clip(t - 0.95, 0.0, 2.0) * 2.8)
    out = roar * attack * decay + slam
    peak = float(np.max(np.abs(out)) or 1.0)
    return (out / peak) * 0.88


def build_prayer_chant(api_key: str, ffmpeg_exe: str, tmp_dir: Path, force: bool) -> Path:
    out_mp3 = AUDIO_DIR / "prayer_chant.mp3"
    if out_mp3.exists() and out_mp3.stat().st_size > 12_000 and not force:
        print(f"  [CACHED] {out_mp3.name} ({out_mp3.stat().st_size / 1024:.1f} KB)")
        return out_mp3

    text = (
        "นะโม ตัสสะ ภะคะวะโต อะระหะโต สัมมาสัมพุทธัสสะ... "
        "นะโม ตัสสะ ภะคะวะโต อะระหะโต สัมมาสัมพุทธัสสะ... "
        "พุทธัง รักษา ธัมมัง รักษา สังฆัง รักษา"
    )
    style = (
        "solemn, rhythmic, urgent yet focused Thai man praying a sacred Buddhist protective "
        "mantra aloud with clasped hands in a quiet shrine"
    )
    pcm, sr, model = _request_tts(api_key, text, style, "Charon")
    raw_wav = tmp_dir / "prayer_raw.wav"
    _write_wav_bytes(pcm, raw_wav, sr)

    af = (
        "silenceremove=start_periods=1:start_threshold=-42dB,"
        "highpass=f=95,lowpass=f=7200,"
        "aecho=0.82:0.86:68:0.20,"
        "acompressor=threshold=-19dB:ratio=3:attack=12:release=140,"
        "loudnorm=I=-15:TP=-1.5:LRA=7"
    )
    _run_ffmpeg(
        [
            ffmpeg_exe, "-y", "-i", str(raw_wav),
            "-af", af, "-ar", "44100", "-ac", "1",
            "-c:a", "libmp3lame", "-b:a", "96k", str(out_mp3),
        ],
        "prayer_chant",
    )
    print(f"  [OK] {out_mp3.name} ({out_mp3.stat().st_size / 1024:.1f} KB via {model})")
    return out_mp3


def build_door_ghosts(api_key: str, ffmpeg_exe: str, tmp_dir: Path, force: bool) -> None:
    specs = [
        (
            "door_ghost_1",
            "Aoede",
            "พี่ยามคะ... ข้างนอกฝนตกหนาวจัง... เปิดประตูให้หนูเข้าไปหน่อยสิคะ...",
            "eerie, trembling, soft-spoken creepy Thai woman whispering pleadingly from behind a closed door at 3 AM",
            1.0,
        ),
        (
            "door_ghost_2",
            "Charon",
            "รู้นะว่าแอบอยู่ข้างใน... เปิดประตูเดี๋ยวนี้... เปิดสิ...",
            "menacing, cold, hushed Thai male spirit whispering darkly right outside a locked metal door",
            0.91,
        ),
        (
            "door_ghost_3",
            "Kore",
            "อย่ามัวแต่มองจอนะคะพี่ยาม... ลองหันมาดูที่กระจกประตูหน่อยสิ...",
            "haunting, uncanny, quiet Thai female ghost whispering playfully yet terrifyingly outside frosted glass",
            0.96,
        ),
    ]
    for idx, (stem, voice, text, style, pitch_rate) in enumerate(specs):
        out_mp3 = AUDIO_DIR / f"{stem}.mp3"
        if out_mp3.exists() and out_mp3.stat().st_size > 10_000 and not force:
            print(f"  [CACHED] {out_mp3.name} ({out_mp3.stat().st_size / 1024:.1f} KB)")
            continue
        if idx > 0:
            time.sleep(0.8)
        try:
            pcm, sr, model = _request_tts(api_key, text, style, voice)
        except Exception:
            fallback_voice = "Kore" if voice == "Aoede" else voice
            pcm, sr, model = _request_tts(api_key, text, "creepy hushed Thai whisper", fallback_voice)

        raw_wav = tmp_dir / f"{stem}_raw.wav"
        _write_wav_bytes(pcm, raw_wav, sr)

        # Muffled behind heavy metal & frosted glass door + rainy alley reflection
        pitched_sr = int(sr * pitch_rate)
        af = (
            "silenceremove=start_periods=1:start_threshold=-42dB,"
            f"asetrate={pitched_sr},aresample=44100,"
            "highpass=f=230,lowpass=f=2150,"
            "aecho=0.8:0.84:88|145:0.26|0.16,"
            "acompressor=threshold=-20dB:ratio=3.5:attack=10:release=130,"
            "loudnorm=I=-15.5:TP=-1.5:LRA=7"
        )
        _run_ffmpeg(
            [
                ffmpeg_exe, "-y", "-i", str(raw_wav),
                "-af", af, "-ar", "44100", "-ac", "1",
                "-c:a", "libmp3lame", "-b:a", "80k", str(out_mp3),
            ],
            stem,
        )
        print(f"  [OK] {out_mp3.name} ({out_mp3.stat().st_size / 1024:.1f} KB via {model}/{voice})")


def build_death_screams(api_key: str, ffmpeg_exe: str, tmp_dir: Path, force: bool) -> None:
    # 1. Female Ghost Scream (`death_female_scream.mp3`)
    f_out = AUDIO_DIR / "death_female_scream.mp3"
    if not (f_out.exists() and f_out.stat().st_size > 10_000 and not force):
        time.sleep(0.8)
        f_synth_wav = tmp_dir / "female_banshee_synth.wav"
        _write_float_wav(_synth_female_banshee_layer(44100, 1.65), f_synth_wav, 44100)

        f_tts_wav = tmp_dir / "female_tts.wav"
        has_f_tts = False
        for txt, sty in [
            (
                "กรี๊ดดดดดดด!! อ๊าาาาาาาา!!",
                "terrified, raw, high-pitched blood-curdling horror shriek",
            ),
            (
                "อ๊าาาาาา!! หนีไม่พ้นหรอก!!",
                "furious, piercing, high-pitched vengeful female ghost shriek",
            ),
        ]:
            try:
                pcm, sr, _ = _request_tts(api_key, txt, sty, "Kore")
                _write_wav_bytes(pcm, f_tts_wav, sr)
                has_f_tts = True
                break
            except Exception:
                continue

        if has_f_tts:
            # Layer high-pitched TTS voice + pitch-doubled banshee harmonic + visceral formant shriek
            fc = (
                "[0:a]silenceremove=start_periods=1:start_threshold=-38dB,"
                "atrim=0:1.55,asetpts=PTS-STARTPTS,aresample=44100,"
                "highpass=f=320,acompressor=threshold=-16dB:ratio=5,volume=1.35[v1];"
                "[v1]asplit=2[va][vb];"
                "[vb]asetrate=44100*1.22,aresample=44100,atempo=0.82,volume=0.65[vhi];"
                "[1:a]volume=0.68[syn];"
                "[va][vhi][syn]amix=inputs=3:duration=longest:dropout_transition=0.1,"
                "aecho=0.8:0.85:55:0.24,"
                "afade=t=out:st=1.28:d=0.36,"
                "alimiter=limit=0.95[out]"
            )
            _run_ffmpeg(
                [
                    ffmpeg_exe, "-y",
                    "-i", str(f_tts_wav),
                    "-i", str(f_synth_wav),
                    "-filter_complex", fc,
                    "-map", "[out]", "-t", "1.65",
                    "-ar", "44100", "-ac", "1",
                    "-c:a", "libmp3lame", "-b:a", "96k", str(f_out),
                ],
                "death_female_scream",
            )
        else:
            _run_ffmpeg(
                [
                    ffmpeg_exe, "-y", "-i", str(f_synth_wav),
                    "-af", "aecho=0.8:0.85:55:0.24,alimiter=limit=0.95",
                    "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "96k", str(f_out),
                ],
                "death_female_scream_synth",
            )
        print(f"  [OK] {f_out.name} ({f_out.stat().st_size / 1024:.1f} KB)")
    else:
        print(f"  [CACHED] {f_out.name} ({f_out.stat().st_size / 1024:.1f} KB)")

    # 2. Male Demonic Roar (`death_male_roar.mp3`)
    m_out = AUDIO_DIR / "death_male_roar.mp3"
    if not (m_out.exists() and m_out.stat().st_size > 10_000 and not force):
        time.sleep(0.8)
        m_synth_wav = tmp_dir / "male_roar_synth.wav"
        _write_float_wav(_synth_male_demon_roar_layer(44100, 1.75), m_synth_wav, 44100)

        m_tts_wav = tmp_dir / "male_tts.wav"
        has_m_tts = False
        for txt, sty in [
            (
                "โฮกกกกกกก!! กรรรรรซ์!!",
                "ferocious, guttural, deep-voiced furious male demon roaring violently",
            ),
            (
                "โฮกกกกก!! มึงหนีกูไม่พ้น!!",
                "furious, terrifying, deep guttural male monster roaring",
            ),
        ]:
            try:
                pcm, sr, _ = _request_tts(api_key, txt, sty, "Fenrir")
                _write_wav_bytes(pcm, m_tts_wav, sr)
                has_m_tts = True
                break
            except Exception:
                continue

        if has_m_tts:
            # Pitch down Fenrir into sub-demon register (0.78x) + mix with guttural beast roar & sub slam
            fc = (
                "[0:a]silenceremove=start_periods=1:start_threshold=-38dB,"
                "atrim=0:1.55,asetpts=PTS-STARTPTS,aresample=44100,"
                "asetrate=44100*0.78,aresample=44100,atempo=1.12,"
                "lowpass=f=3600,acompressor=threshold=-16dB:ratio=5,volume=1.45[vlow];"
                "[1:a]volume=0.82[syn];"
                "[vlow][syn]amix=inputs=2:duration=longest:dropout_transition=0.1,"
                "aecho=0.8:0.86:65:0.25,"
                "afade=t=out:st=1.35:d=0.38,"
                "alimiter=limit=0.95[out]"
            )
            _run_ffmpeg(
                [
                    ffmpeg_exe, "-y",
                    "-i", str(m_tts_wav),
                    "-i", str(m_synth_wav),
                    "-filter_complex", fc,
                    "-map", "[out]", "-t", "1.75",
                    "-ar", "44100", "-ac", "1",
                    "-c:a", "libmp3lame", "-b:a", "96k", str(m_out),
                ],
                "death_male_roar",
            )
        else:
            _run_ffmpeg(
                [
                    ffmpeg_exe, "-y", "-i", str(m_synth_wav),
                    "-af", "aecho=0.8:0.86:65:0.25,alimiter=limit=0.95",
                    "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "96k", str(m_out),
                ],
                "death_male_roar_synth",
            )
        print(f"  [OK] {m_out.name} ({m_out.stat().st_size / 1024:.1f} KB)")
    else:
        print(f"  [CACHED] {m_out.name} ({m_out.stat().st_size / 1024:.1f} KB)")


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Night Watch v0.6 Thai horror & prayer voices.")
    parser.add_argument("--force", action="store_true", help="Regenerate even if cached MP3s exist.")
    args = parser.parse_args()

    api_key = _get_api_key()
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="nw_v06_vo_") as tmp:
        tmp_dir = Path(tmp)
        build_prayer_chant(api_key, ffmpeg_exe, tmp_dir, args.force)
        build_door_ghosts(api_key, ffmpeg_exe, tmp_dir, args.force)
        build_death_screams(api_key, ffmpeg_exe, tmp_dir, args.force)

    print("All 6 v0.6 voice & scream MP3s ready in static/assets/audio/")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
