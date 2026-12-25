"""
Bake the diegetic Thai "กฎเหล็ก รปภ. กะดึก ซอย 13" yellowed A4 paper notice
onto the 360° cylindrical guard-booth panoramas (`pano_booth_base.jpg` & `pano_booth_threat.jpg`)
at `yaw = 224°` (flat concrete wall between the Buddha Altar and Guard Booth Door, above the Sai Sin cord).

Uses Headless Chrome so Thai floating vowels & tone marks render crisply (bypassing Pillow RAQM=False),
backs up clean panoramas to `data/raw_pano/` first for idempotent re-runs, and updates `static/assets/manifest.json`.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

PROJECT_ROOT = Path(__file__).resolve().parent.parent
STATIC_DIR = PROJECT_ROOT / "static"
BOOTH_DIR = STATIC_DIR / "assets" / "booth"
MANIFEST_PATH = STATIC_DIR / "assets" / "manifest.json"
RAW_PANO_DIR = PROJECT_ROOT / "data" / "raw_pano"

CHROME_CANDIDATES = [
    Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
    Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
    Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
]

POSTER_YAW_DEG = 224.0
POSTER_Y_TOP = 146
POSTER_W = 124
POSTER_H = 160


def _find_browser() -> Path:
    for p in CHROME_CANDIDATES:
        if p.exists():
            return p
    raise RuntimeError("Headless Chrome/Edge not found for Thai typography rendering.")


def _render_poster_rgba(tmp_dir: Path) -> Image.Image:
    browser = _find_browser()
    html_path = tmp_dir / "poster.html"
    png_path = tmp_dir / "poster.png"

    html = """<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 380px;
    height: 490px;
    background: transparent;
    overflow: hidden;
    font-family: "Tahoma", "Leelawadee UI", sans-serif;
  }
  .wrap {
    position: relative;
    width: 340px;
    height: 444px;
    margin: 24px auto 0;
    transform: rotate(-1.4deg);
  }
  .paper {
    width: 100%;
    height: 100%;
    padding: 26px 22px 20px;
    background:
      radial-gradient(circle at 82% 86%, rgba(112, 78, 36, 0.28), transparent 38%),
      radial-gradient(circle at 16% 24%, rgba(130, 96, 48, 0.18), transparent 42%),
      linear-gradient(168deg, #dfd0a8 0%, #cbb889 54%, #b69f6e 100%);
    border: 1px solid rgba(72, 56, 34, 0.65);
    border-radius: 2px;
    color: #231d15;
    box-shadow: 3px 6px 14px rgba(0, 0, 0, 0.58);
  }
  .tape {
    position: absolute;
    width: 82px;
    height: 24px;
    background: rgba(168, 54, 42, 0.84);
    border: 1px solid rgba(90, 24, 18, 0.45);
    box-shadow: 0 2px 4px rgba(0,0,0,0.35);
    z-index: 3;
  }
  .tape.tl { top: -8px; left: -12px; transform: rotate(-24deg); }
  .tape.tr { top: -7px; right: -12px; transform: rotate(21deg); }
  .hdr {
    text-align: center;
    border-bottom: 2.5px solid #2b2117;
    padding-bottom: 7px;
    margin-bottom: 11px;
  }
  .hdr-tag {
    font-size: 13px;
    font-weight: 700;
    color: #7c1d18;
    letter-spacing: 0.5px;
  }
  .hdr-title {
    font-size: 22px;
    font-weight: 800;
    color: #1c1610;
    line-height: 1.2;
  }
  ol {
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 14.5px;
    font-weight: 700;
    line-height: 1.32;
    color: #251e16;
  }
  li strong { color: #7e1915; }
  .scrawl {
    margin-top: 13px;
    padding-top: 8px;
    border-top: 1px dashed rgba(55, 42, 26, 0.55);
    color: #8f1410;
    font-size: 16.5px;
    font-weight: 800;
    line-height: 1.25;
    transform: rotate(-1.8deg);
  }
  .sig {
    margin-top: 4px;
    text-align: right;
    font-size: 13px;
    color: #4b3825;
    font-weight: 700;
  }
</style>
</head>
<body>
  <div class="wrap">
    <div class="tape tl"></div>
    <div class="tape tr"></div>
    <div class="paper">
      <div class="hdr">
        <div class="hdr-tag">ประกาศหอพักศรีสุข ซอย 13</div>
        <div class="hdr-title">กฎเหล็ก รปภ. กะดึก</div>
      </div>
      <ol>
        <li>ตรวจจอกล้อง 1–6 ห้ามปล่อยเหตุผิดปกติค้างเกิน <strong>4 จุด</strong></li>
        <li>ไม่แน่ใจสภาพห้อง ให้เปิด <strong>แฟ้มภาพต้นกะ</strong> เทียบ</li>
        <li>หลังตีสาม ได้ยินเสียงเรียกหน้าป้อม <strong>ห้ามเปิดประตูเด็ดขาด!</strong></li>
        <li>ถ้านางรำหรือเปรตขยับ รีบแจ้งเหตุภายใน <strong>20 วินาที</strong></li>
        <li>ถ้าผีบุกป้อม รีบหันไป <strong>หิ้งพระ 180°</strong> พนมมือสวดมนต์</li>
      </ol>
      <div class="scrawl">⚠ อย่าขานรับเสียงผู้หญิงหน้าประตู!!</div>
      <div class="sig">— ลุงสมหมาย (หัวหน้าเวร)</div>
    </div>
  </div>
</body>
</html>
"""
    html_path.write_text(html, encoding="utf-8")
    cmd = [
        str(browser),
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--default-background-color=00000000",
        "--window-size=380,490",
        f"--screenshot={png_path}",
        html_path.as_uri(),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0 or not png_path.exists():
        raise RuntimeError(f"Headless browser poster render failed:\n{proc.stderr[-800:]}")

    im = Image.open(png_path).convert("RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    return im.resize((POSTER_W, POSTER_H), Image.Resampling.LANCZOS)


def _composite_on_wall(pano_img: Image.Image, poster_rgba: Image.Image, x_center: int, y_top: int) -> Image.Image:
    base = pano_img.convert("RGBA")
    pw, ph = poster_rgba.size
    x_left = int(x_center - pw // 2)

    # Sample local concrete wall luminance & tint so paper matches dim guardhouse tungsten falloff
    wall_patch = np.asarray(pano_img.crop((x_left, y_top, x_left + pw, y_top + ph)), dtype=np.float32)
    mean_rgb = wall_patch.mean(axis=(0, 1))  # e.g., [128, 123, 112]
    # Compute subtle spatial lighting gradient matching the wall behind it
    wall_gray = wall_patch.mean(axis=2, keepdims=True)
    shade_map = np.clip(wall_gray / max(1.0, float(wall_gray.mean())), 0.76, 1.18)

    poster_np = np.asarray(poster_rgba, dtype=np.float32).copy()
    # Dim & warm-grade paper to sit naturally in dark 2004 guard booth (no glowing bright white!)
    ambient_scale = np.clip(mean_rgb / 172.0, 0.56, 0.86)
    poster_np[:, :, 0] *= ambient_scale[0] * 1.04
    poster_np[:, :, 1] *= ambient_scale[1] * 1.01
    poster_np[:, :, 2] *= ambient_scale[2] * 0.94
    poster_np[:, :, :3] *= shade_map

    # Add subtle concrete/paper sensor noise grain
    rng = np.random.default_rng(200413)
    grain = rng.normal(0.0, 4.2, size=(ph, pw, 1)).astype(np.float32)
    poster_np[:, :, :3] = np.clip(poster_np[:, :, :3] + grain, 0, 255)

    lit_poster = Image.fromarray(poster_np.astype(np.uint8), mode="RGBA")

    # Soft contact shadow slightly down-left (away from overhead bulb at x=1253, y=55)
    alpha = lit_poster.split()[3]
    shadow = Image.new("RGBA", (pw + 12, ph + 12), (0, 0, 0, 0))
    shadow_mask = alpha.point(lambda a: int(a * 0.46))
    shadow.paste((8, 6, 4, 255), (4, 6), shadow_mask)
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=3.2))

    base.alpha_composite(shadow, (x_left - 6, y_top - 2))
    base.alpha_composite(lit_poster, (x_left, y_top))
    return base.convert("RGB")


def main() -> int:
    RAW_PANO_DIR.mkdir(parents=True, exist_ok=True)
    base_target = BOOTH_DIR / "pano_booth_base.jpg"
    threat_target = BOOTH_DIR / "pano_booth_threat.jpg"

    clean_base = RAW_PANO_DIR / "pano_clean_base.jpg"
    clean_threat = RAW_PANO_DIR / "pano_clean_threat.jpg"

    if not clean_base.exists():
        shutil.copy2(base_target, clean_base)
        print(f"Backed up clean panorama -> {clean_base}")
    if not clean_threat.exists():
        shutil.copy2(threat_target, clean_threat)
        print(f"Backed up clean threat panorama -> {clean_threat}")

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    pano_meta = manifest.get("booth_pano", {})
    zero_u = float(pano_meta.get("zero_yaw_u", 0.499))

    with Image.open(clean_base) as im_b:
        pano_w, pano_h = im_b.size
        u_norm = ((POSTER_YAW_DEG / 360.0) + zero_u) % 1.0
        x_center = int(round(u_norm * pano_w))

        with tempfile.TemporaryDirectory(prefix="nw_poster_") as tmp:
            poster_rgba = _render_poster_rgba(Path(tmp))

        out_base = _composite_on_wall(im_b, poster_rgba, x_center, POSTER_Y_TOP)
        out_base.save(base_target, format="JPEG", quality=91, optimize=True)

    with Image.open(clean_threat) as im_t:
        out_threat = _composite_on_wall(im_t, poster_rgba, x_center, POSTER_Y_TOP)
        out_threat.save(threat_target, format="JPEG", quality=91, optimize=True)

    # Update manifest with v0.6 poster & animated prop angular landmarks
    manifest["version"] = "0.6"
    pano_meta["poster_yaw_deg"] = POSTER_YAW_DEG
    pano_meta["poster_y"] = POSTER_Y_TOP
    pano_meta["poster_w"] = POSTER_W
    pano_meta["poster_h"] = POSTER_H
    pano_meta["fan_yaw_deg"] = 24.4
    pano_meta["fan_y"] = 383
    pano_meta["fan_r"] = 44
    pano_meta["radio_yaw_deg"] = 338.3
    pano_meta["radio_led_y"] = 434
    manifest["booth_pano"] = pano_meta
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(
        f"Baked wall rules poster onto panoramas at yaw={POSTER_YAW_DEG}° "
        f"(x_center={x_center}/{pano_w}, y={POSTER_Y_TOP}, size={POSTER_W}x{POSTER_H})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
