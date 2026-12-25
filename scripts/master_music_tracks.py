"""
Master & integrate Thai horror BGM tracks for Night Watch: Soi 13 (v0.3).

Archives raw Google Flow Music uploads under `data/raw_music_flow/` (gitignored) and writes:
  - `static/assets/audio/bgm_title.mp3`:
      Pure rain + thunder + weeping Saw U seamless loop (~53s, 128k MP3, -16 LUFS)
      by crossfading the drumless intro (0:00-0:40.5) into the rain outro (2:33-2:47.5).
  - `static/assets/audio/bgm_ambient_thai.mp3`:
      Haunted slowed-cassette Khlui + Saw U loop (~75.8s, 96k MP3, -19 LUFS)
      pitched down -2.4 semitones (0.87x rate) with analog tape lowpass & corridor echo.
  - `static/assets/audio/bgm_boss_piphat.mp3`:
      Terrifying ritual Thai Piphat horror chase (~28s, 128k MP3, -15 LUFS)
      synthesized via NumPy DSP (Klong That booms, Taphon slaps, frantic 7-TET Ranat Ek,
      screaming Pi Nai reed bends, dissonant Khong Wong gongs) to replace the festive
      Ramwong sax raw track.
"""

from __future__ import annotations

import shutil
import subprocess
import tempfile
import wave
from pathlib import Path
from typing import Tuple

import imageio_ffmpeg
import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = PROJECT_ROOT / "static" / "assets" / "audio"
RAW_DIR = PROJECT_ROOT / "data" / "raw_music_flow"

UPLOAD_DIR = Path(
    r"C:\Users\sknon\.gemini\antigravity\brain\4479e2a3-5b6f-40b1-862c-1ef76a05994c\.user_uploaded"
)
RAW_SOURCES = {
    "track_01_title_raw.m4a": UPLOAD_DIR / "uploaded_media_0_1798166356279.m4a",
    "track_02_ambient_raw.m4a": UPLOAD_DIR / "uploaded_media_1_1798166356279.m4a",
    "track_03_ramwong_unused.m4a": UPLOAD_DIR / "uploaded_media_2_1798166356279.m4a",
}

SR = 44100


def _run_ffmpeg(ffmpeg_exe: str, args: list[str], label: str) -> None:
    proc = subprocess.run(
        [ffmpeg_exe, "-y", *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if proc.returncode != 0:
        raise RuntimeError(f"FFmpeg failed ({label}):\n{proc.stderr[-1600:]}")


def _thai_7tet(step: float, root_hz: float) -> float:
    return root_hz * (2.0 ** (step / 7.0))


def _pan_gains(pan: float) -> Tuple[float, float]:
    angle = (np.clip(pan, -1.0, 1.0) + 1.0) * (np.pi / 4.0)
    return float(np.cos(angle)), float(np.sin(angle))


def _add_mono(buf: np.ndarray, start_idx: int, sig: np.ndarray, gain: float = 1.0, pan: float = 0.0) -> None:
    if start_idx >= buf.shape[0] or sig.size == 0:
        return
    if start_idx < 0:
        sig = sig[-start_idx:]
        start_idx = 0
    end_idx = min(buf.shape[0], start_idx + sig.size)
    length = end_idx - start_idx
    if length <= 0:
        return
    lg, rg = _pan_gains(pan)
    seg = sig[:length] * gain
    buf[start_idx:end_idx, 0] += seg * lg
    buf[start_idx:end_idx, 1] += seg * rg


def _klong_that_boom(rng: np.random.Generator, dur: float = 0.72) -> np.ndarray:
    """Deep ritual Thai war drum boom (68 -> 36 Hz membrane drop + mallet thump)."""
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float32) / float(SR)
    freq = 36.0 + 32.0 * np.exp(-t / 0.09)
    phase = 2.0 * np.pi * np.cumsum(freq) / float(SR)
    body = np.sin(phase) * np.minimum(1.0, t / 0.004) * np.exp(-t / 0.28)
    harm = 0.28 * np.sin(phase * 1.92) * np.exp(-t / 0.14)
    # Mallet transient noise burst
    noise = rng.standard_normal(n).astype(np.float32)
    mallet = noise * np.exp(-t / 0.014) * 0.42
    return (body + harm + mallet).astype(np.float32)


def _taphon_slap(rng: np.random.Generator, high: bool = False) -> np.ndarray:
    """Tight syncopated Taphon slap."""
    dur = 0.19
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float32) / float(SR)
    f0 = 240.0 if high else 155.0
    freq = f0 * (0.72 + 0.28 * np.exp(-t / 0.03))
    phase = 2.0 * np.pi * np.cumsum(freq) / float(SR)
    tone = np.sin(phase) * np.exp(-t / (0.045 if high else 0.068))
    snap = np.diff(rng.standard_normal(n + 1).astype(np.float32))
    snap = snap / (np.max(np.abs(snap)) + 1e-6)
    snap *= np.exp(-t / 0.012) * (0.55 if high else 0.28)
    return (tone + snap).astype(np.float32)


def _ranat_ek_hit(freq: float, dur: float = 0.21) -> np.ndarray:
    """Frantic hardwood Thai Ranat Ek xylophone mallet strike."""
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float32) / float(SR)
    attack = np.minimum(1.0, t / 0.002)
    sig = (
        np.sin(2.0 * np.pi * freq * t) * np.exp(-t / 0.085)
        + 0.34 * np.sin(2.0 * np.pi * freq * 2.98 * t) * np.exp(-t / 0.032)
        + 0.14 * np.sin(2.0 * np.pi * freq * 5.2 * t) * np.exp(-t / 0.014)
    ) * attack
    return sig.astype(np.float32)


def _khong_wong_gong(freq: float, dur: float = 2.4) -> np.ndarray:
    """Dark resonant bronze gong crash with beating dissonant overtones."""
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float32) / float(SR)
    attack = np.minimum(1.0, t / 0.009)
    partials = [
        (1.0, 1.0, 1.45),
        (1.016, 0.55, 1.2),   # metallic dark beating
        (1.47, 0.42, 0.92),
        (2.04, 0.28, 0.65),
        (2.89, 0.16, 0.42),
    ]
    sig = np.zeros(n, dtype=np.float32)
    for ratio, amp, dec in partials:
        sig += amp * np.sin(2.0 * np.pi * freq * ratio * t) * np.exp(-t / dec)
    return (sig * attack).astype(np.float32)


def _pi_nai_phrase(start_step: float, target_step: float, dur: float, root_hz: float = 329.63) -> np.ndarray:
    """Screaming nasal Thai Pi Nai double-reed shawm glide with wild 6.8 Hz vibrato."""
    n = int(round(dur * SR))
    t = np.arange(n, dtype=np.float32) / float(SR)
    f1 = _thai_7tet(start_step, root_hz)
    f2 = _thai_7tet(target_step, root_hz)
    glide = f1 + (f2 - f1) * np.clip(t / max(0.08, dur * 0.55), 0.0, 1.0)
    vib = 1.0 + 0.024 * np.sin(2.0 * np.pi * 6.8 * t) * np.minimum(1.0, t / 0.18)
    phase = 2.0 * np.pi * np.cumsum(glide * vib) / float(SR)

    # Nasal double-reed odd+even harmonic blend mimicking 900-2400 Hz formant peak
    sig = (
        0.38 * np.sin(phase)
        + 0.46 * np.sin(2.0 * phase)
        + 0.62 * np.sin(3.0 * phase)
        + 0.44 * np.sin(4.0 * phase)
        + 0.26 * np.sin(5.0 * phase)
        + 0.16 * np.sin(6.0 * phase)
    )
    env = np.minimum(1.0, t / 0.055) * np.clip((dur - t) / 0.14, 0.0, 1.0)
    return (sig * env * 0.34).astype(np.float32)


def _synthesize_boss_piphat_wav(out_wav: Path, duration_sec: float = 28.0, bpm: float = 134.0) -> None:
    rng = np.random.default_rng(1313)
    n_samples = int(round(duration_sec * SR))
    buf = np.zeros((n_samples, 2), dtype=np.float32)

    beat_sec = 60.0 / bpm
    sixteenth_sec = beat_sec / 4.0
    total_beats = int(duration_sec / beat_sec)

    # Dark sub-bass dread rumble bed
    t_all = np.arange(n_samples, dtype=np.float32) / float(SR)
    sub_drone = (
        0.13 * np.sin(2.0 * np.pi * 49.0 * t_all)
        + 0.08 * np.sin(2.0 * np.pi * 51.8 * t_all)  # eerie beating dread
    ) * (0.72 + 0.28 * np.sin(2.0 * np.pi * 0.25 * t_all))
    buf[:, 0] += sub_drone
    buf[:, 1] += sub_drone

    # 1) Pounding Klong That ritual double-booms & syncopated Taphon slaps
    boom_sig = _klong_that_boom(rng)
    taph_hi = _taphon_slap(rng, high=True)
    taph_lo = _taphon_slap(rng, high=False)

    for b in range(total_beats):
        pos = int(round(b * beat_sec * SR))
        in_bar = b % 4
        if in_bar == 0:
            _add_mono(buf, pos, boom_sig, gain=0.68, pan=-0.06)
            _add_mono(buf, pos + int(round(beat_sec * 0.5 * SR)), boom_sig, gain=0.45, pan=0.06)
        elif in_bar == 2:
            _add_mono(buf, pos, boom_sig, gain=0.62, pan=0.05)
        elif in_bar == 3:
            _add_mono(buf, pos + int(round(beat_sec * 0.75 * SR)), boom_sig, gain=0.40, pan=-0.05)

        # Taphon syncopation
        _add_mono(buf, pos + int(round(beat_sec * 0.5 * SR)), taph_hi if in_bar % 2 == 0 else taph_lo, gain=0.34, pan=0.22)
        if in_bar in (1, 3):
            _add_mono(buf, pos, taph_lo, gain=0.38, pan=-0.22)
            _add_mono(buf, pos + int(round(beat_sec * 0.75 * SR)), taph_hi, gain=0.28, pan=0.28)

    # 2) Frantic 16th-note Ranat Ek 7-TET hardwood tremolos & dissonant runs
    ranat_pattern = [0, 3, 4, 6, 7, 6, 4, 3, 0, 1, 4, 7, 8, 7, 4, 1]
    total_16ths = int(duration_sec / sixteenth_sec)
    for idx in range(total_16ths):
        # Leave brief terrifying breath gap every 32 steps
        if (idx % 32) in (30, 31):
            continue
        bar = idx // 16
        step = ranat_pattern[idx % len(ranat_pattern)]
        if bar % 2 == 1:
            step += 1  # tense upward modal shift
        freq = _thai_7tet(step, 392.0)
        accent = 0.25 if idx % 4 == 0 else 0.14
        if (idx % 16) in (12, 13, 14, 15):
            accent *= 1.18
        hit = _ranat_ek_hit(freq)
        pan = -0.35 + 0.7 * ((idx % 8) / 7.0)
        _add_mono(buf, int(round(idx * sixteenth_sec * SR)), hit, gain=accent, pan=pan)

    # 3) Dark bronze Khong Wong gong crashes every 2 bars (8 beats)
    gong_roots = [146.83, 162.1, 138.0, 146.83]
    for idx, b in enumerate(range(0, total_beats, 8)):
        gf = gong_roots[idx % len(gong_roots)]
        gong = _khong_wong_gong(gf, dur=2.6)
        _add_mono(buf, int(round(b * beat_sec * SR)), gong, gain=0.32, pan=-0.15 if idx % 2 == 0 else 0.15)
        # Sharp high dissonant gong accent 4 beats later
        if b + 4 < total_beats:
            g2 = _khong_wong_gong(gf * 2.12, dur=1.2)
            _add_mono(buf, int(round((b + 4) * beat_sec * SR)), g2, gain=0.14, pan=0.28)

    # 4) Screaming Pi Nai double-reed horror motif weaving over top
    pi_events = [
        (2.0, 0, 1, 2.2),
        (5.0, 3, 4, 2.6),
        (10.0, 4, 6, 2.0),
        (13.0, 7, 3, 2.5),
        (18.0, 1, 0, 2.2),
        (21.0, 4, 7, 2.8),
        (26.0, 6, 4, 2.1),
        (29.0, 3, 0, 2.7),
        (34.0, 0, 4, 2.0),
        (37.0, 4, 8, 2.6),
        (42.0, 7, 6, 2.2),
        (45.0, 4, 1, 2.9),
        (50.0, 3, 4, 2.0),
        (53.0, 7, 0, 3.1),
    ]
    for b_start, s0, s1, dur_b in pi_events:
        if b_start >= total_beats:
            break
        ph = _pi_nai_phrase(s0, s1, dur_b * beat_sec, root_hz=329.63)
        _add_mono(buf, int(round(b_start * beat_sec * SR)), ph, gain=0.52, pan=0.04)

    # Gentle loop-edge crossfade taper (0.18s)
    fade = int(round(0.18 * SR))
    buf[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)[:, None]
    buf[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)[:, None]

    # Soft normalize before FFmpeg mastering
    peak = float(np.max(np.abs(buf)) + 1e-9)
    buf = np.clip(buf * (0.86 / peak), -0.96, 0.96)
    pcm16 = (buf * 32767.0).astype("<i2")
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm16.tobytes())


def main() -> int:
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)

    # Archive uploaded raw files if present
    for dst_name, src_path in RAW_SOURCES.items():
        dst_path = RAW_DIR / dst_name
        if src_path.exists():
            shutil.copy2(src_path, dst_path)
            print(f"  [ARCHIVED] {dst_path.name} ({dst_path.stat().st_size / 1024:.1f} KB)")

    raw_title = RAW_DIR / "track_01_title_raw.m4a"
    raw_ambient = RAW_DIR / "track_02_ambient_raw.m4a"
    if not raw_title.exists() or not raw_ambient.exists():
        raise FileNotFoundError("Missing archived raw Music Flow files in data/raw_music_flow/")

    # 1) Master bgm_title.mp3 (drumless rain + thunder + weeping Saw U, ~53s loop)
    out_title = AUDIO_DIR / "bgm_title.mp3"
    _run_ffmpeg(
        ffmpeg_exe,
        [
            "-i", str(raw_title),
            "-filter_complex",
            "[0:a]atrim=0:40.5,asetpts=PTS-STARTPTS[a];"
            "[0:a]atrim=153:167.5,asetpts=PTS-STARTPTS[b];"
            "[a][b]acrossfade=d=2.0:c1=tri:c2=tri,"
            "highpass=f=55,lowpass=f=9500,"
            "afade=t=in:st=0:d=1.0,afade=t=out:st=51.0:d=2.0,"
            "loudnorm=I=-16:TP=-1.5:LRA=9[out]",
            "-map", "[out]",
            "-ar", "44100",
            "-ac", "2",
            "-c:a", "libmp3lame",
            "-b:a", "128k",
            str(out_title),
        ],
        "bgm_title.mp3",
    )
    print(f"  [MASTERED] {out_title.name} ({out_title.stat().st_size / 1024:.1f} KB)")

    # 2) Master bgm_ambient_thai.mp3 (haunted slowed-cassette Khlui + Saw U, -2.4 semitones)
    out_ambient = AUDIO_DIR / "bgm_ambient_thai.mp3"
    _run_ffmpeg(
        ffmpeg_exe,
        [
            "-i", str(raw_ambient),
            "-af",
            "atrim=0:66,asetpts=PTS-STARTPTS,"
            "aresample=44100,asetrate=44100*0.87,aresample=44100,"
            "highpass=f=75,lowpass=f=3100,"
            "aecho=0.8:0.86:120:0.22,"
            "afade=t=in:st=0:d=1.8,afade=t=out:st=73.0:d=2.5,"
            "loudnorm=I=-19:TP=-2.0:LRA=8",
            "-ar", "44100",
            "-ac", "2",
            "-c:a", "libmp3lame",
            "-b:a", "96k",
            str(out_ambient),
        ],
        "bgm_ambient_thai.mp3",
    )
    print(f"  [MASTERED] {out_ambient.name} ({out_ambient.stat().st_size / 1024:.1f} KB)")

    # 3) Synthesize & master bgm_boss_piphat.mp3 (terrifying ritual Piphat horror chase)
    out_boss = AUDIO_DIR / "bgm_boss_piphat.mp3"
    with tempfile.TemporaryDirectory(prefix="nw_boss_") as tmp:
        raw_wav = Path(tmp) / "boss_piphat.wav"
        _synthesize_boss_piphat_wav(raw_wav, duration_sec=28.0, bpm=134.0)
        _run_ffmpeg(
            ffmpeg_exe,
            [
                "-i", str(raw_wav),
                "-af", "aecho=0.85:0.82:65:0.18,loudnorm=I=-15:TP=-1.5:LRA=7",
                "-ar", "44100",
                "-ac", "2",
                "-c:a", "libmp3lame",
                "-b:a", "128k",
                str(out_boss),
            ],
            "bgm_boss_piphat.mp3",
        )
    print(f"  [MASTERED] {out_boss.name} ({out_boss.stat().st_size / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
