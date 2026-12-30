# กะดึก: กล้องผีซอย 13 (NIGHT WATCH: SOI 13 — Public Demo v1.3)

Playable HTML5 **Steam-Ready Vertical Slice** of a Thai **360° Guard Booth & Full-Screen Theater CRT** CCTV anomaly-spotting horror game (PC & Mobile touch ready).

🌐 **Play Live in Browser (GitHub Pages):** https://chaibancha.github.io/night-watch-soi13/

## What's New in Public Demo v1.3
- **Dedicated Full-Screen Horror Main Menu (`หน้าหลักของเกม`):** Steam-grade main menu isolated cleanly from gameplay HUD, featuring a monsoon-rain video backdrop, career survivor badges, a Shift Mode Deployment drawer, mid-shift `ออกเวร — กลับสู่หน้าหลัก`, and a live **DVR-04 4-Channel Quad Multiplexer** that glitches periodically with ghost apparitions.
- **Exact Baseline-Matched Google Flow Veo 3.1 Videos Across ALL 6 Cameras & Guard Booth (`$0` API Cost):**
  - Every live CCTV video feed (`CAM 01` – `CAM 06`) and both Guard Booth Jumpscare videos (`death_female.mp4` & `death_male.mp4`) were generated using the **exact `00:00` baseline camera photos & 1:1 guard booth views as Start Frames (`Frames to Video`)** — 100% pixel-identical rooms where doors/cabinets swing open and ghosts dance or walk inside the exact room!
  - **Cinematic Story Intro Video (`story_intro.mp4`):** Walking through midnight monsoon rain in Soi 13 into Srisuk Dormitory's guard booth.
  - **Full-Motion Horror Jumpscare Loss Videos (`death_female.mp4` & `death_male.mp4`):** Terrifying crowned Nang Ram shattering the CRT monitor glass, or demon bursting through the frosted security door — followed by returning cleanly to the Main Menu (`หน้าแรก`).
  - **4 Live-Motion CCTV Ghost Video Feeds:** Watch the **Nang Ram ghost actively dancing** in `CAM 05`, a **soaked long-haired spirit limping down the corridor** in `CAM 01`, a **wet-raincoat intruder walking across the lobby** in `CAM 03`, and a **towering figure stalking behind the Spirit Shrine in heavy rain** in `CAM 02` — plus live ambient motion across all 6 cameras!
- **True 1:1 Un-Stretched 360° Booth Camera + Manual WASD / Arrow-Key Look:** Fixed isotropic panorama aspect ratio (`1.00:1` square pixels — circular fan, authentic 4:3 CRT glass, zero horizontal stretching!) and removed quick-teleport buttons so turning manually with **Arrow Keys (`◄ ▲ ▼ ►`) or `W A S D`** builds genuine dread.
- **True 360° Spatial 3D Guard Booth SFX:** Real-time `StereoPannerNode` + head-shadow lowpass filtering for **window glass knuckle taps (`82°` right)**, **heavy guard-door knocks & latch jiggles (`278°` left)**, **ghostly whispers creeping behind your neck**, and **wet barefoot steps overhead**.
- **DVR-04 Boot Loading Screen & Unified Corner Settings Gear (`⚙`):** Preloads all photos & videos cleanly on launch and consolidates all audio/camera/language/display controls into a single top-right `⚙ ตั้งค่า` button (`[O]`).

## Controls (PC & Mobile)
- **ปุ่มลูกศร `◄ ▲ ▼ ►` / `W A S D` / ลากหน้าจอ** — หันมองรอบป้อมยาม **360° + ก้ม-เงยดูเพดาน** ด้วยตัวเอง
- **แตะจอมอนิเตอร์ / `E`** — ซูมเข้าส่องกล้องวงจรปิดเต็มจอ (`A / D` หรือ `◄ ►` หรือ `1–6` สลับกล้อง `CAM 01` – `CAM 06`, `Esc` / `S` ถอยกลับป้อม)
- **คลิกซ้ายค้าง / แตะค้างตรงจุดผิดปกติหรือร่างผีที่กำลังขยับ (`1.45s`)** — **แจ้งเหตุแบบชี้จุด (Spatial Point & Hold)**
- **`N`** — เปิด/ปิดโหมด **IR Night Vision** ส่องผีที่ซ่อนอยู่ในความมืดเมื่อไมค์กล้องจับเสียงสะอื้น/เสียงกระซิบ
- **`Tab` (กดค้าง)** — เปิดแฟ้มภาพต้นกะ (`00:00`) เทียบหาของที่หายไป
- **หันหลังไปที่หิ้งพระ (`180°`) แล้วกด `Space` ค้าง** — **พนมมือสวดมนต์เสียงจริง** ขับไล่ผีบุกป้อม
- **มุมขวาบน `⚙ ตั้งค่า` (`O`)** — ปรับเสียง 4 หมวด, ซูมป้อมยาม, โหมดลดเวียนหัว, ภาษา และเต็มจอ • **`C`** — เปิด **แฟ้มคดีผีซอย 13 (0/27)**

## Run Locally & Build Package
```bash
python server.py
python scripts/build_itch_zip.py
python -m unittest discover -s tests -v
```
Output package: `dist/night_watch_soi13_itch_v1.3.zip`
