# กะดึก: กล้องผีซอย 13 (NIGHT WATCH: SOI 13 — Public Demo v1.0)

Playable HTML5 **Steam-Ready Vertical Slice** of a Thai **360° Guard Booth & Full-Screen Theater CRT** CCTV anomaly-spotting horror game (PC & Mobile touch ready).

🌐 **Play Live in Browser (GitHub Pages):** https://chaibancha.github.io/night-watch-soi13/

## Key Features in Public Demo v1.0
- **27 Unique Thai Folklore & Dormitory Anomalies (`CAM 01` – `CAM 06`):** Includes **3 Lethal Boss Threats** (Courtyard *Pret*, Shattered Cabinet *Nang Ram*, Booth Door Breach), **3 IR-Only Spectral Entities** hidden from normal color optics with eerie camera-mic weeping/whispers/giggles, and **Live Surveillance Micro-Animations** (eye glints, doll twitches, crimson incense smoke, and residual mimic echoes).
- **`แฟ้มคดีผีซอย 13` (Persistent Anomaly Compendium & Lore Dossier):** Unlock all 27 CCTV evidence snapshots and bilingual Thai/English case backstories tying Room 303, the 2541 Nang Ram cabinet, and Srisuk Dormitory together.
- **Cold-Open Shift Handover & `06:00 AM` Cliffhanger Twist Ending:** Uncover the truth behind Head Guard **Uncle Sommai (`ลุงสมหมาย`)** and the battery-less walkie-talkie on your desk.
- **1-Life Maniac Mode (`โหมดกะนรก`) & Challenge Shift Seeds (`รหัสกะ`):** One false report or missed breach ends the shift — share a Shift Seed code so streamers and friends face the exact same anomaly sequence.
- **2-Axis 360° Guard Booth + Ceiling Look-Up + Comfort Optics:** Look up at the red *Pha Yant* ceiling talisman, adjust **Panini low-distortion FOV (`50°–105°`)**, toggle **Comfort Mode (`ลดเวียนหัว ✓`)**, and tune the **4-Channel Audio Mixer** (Master, Thai 7-TET BGM, Ghosts/SFX, Walkie-Talkie).

## Controls (PC & Mobile)
- **ปัดนิ้ว / ลากเมาส์ / `A`, `D`, `W`, `S`** — หมุนมองรอบป้อมยาม **360° + ก้ม-เงยดูเพดาน** (`0°` โต๊ะมอนิเตอร์, `เงยเพดาน +38°` ดูผ้ายันต์แดง & ช่องเพดาน, `82°` หน้าต่างซอย 13, `180°` หิ้งพระ, `224°` ใบกฎเหล็กบนกำแพง, `278°` ประตูป้อมยาม)
- **หมุนลูกกลิ้งเมาส์ / ถ่าง 2 นิ้วซูม / แถบ `มุมกล้อง` (`[`, `]`, `0`)** — ปรับซูมความกว้าง-แคบของมุมกล้องในป้อมยาม (**`50°` – `105°`**) พร้อมโหมด **`ลดเวียนหัว ✓`**
- **แตะจอมอนิเตอร์ / `E`** — ซูมเข้าส่องกล้องวงจรปิดเต็มจอ (`A / D` หรือ `1–6` สลับกล้อง `CAM 01` – `CAM 06`, `Esc` / `S` ถอยกลับป้อม)
- **คลิกซ้ายค้าง / แตะค้างตรงจุดผิดปกติบนภาพ (`1.45s`)** — **แจ้งเหตุแบบชี้จุด (Spatial Point & Hold)** ปล่อยมือก่อนวงแหวนเต็ม = ยกเลิกฟรี; ชี้ถูกจุด = ล้างอาถรรพ์พร้อมลดแต้มพลาดคืน 1 แต้ม
- **`N`** — เปิด/ปิดโหมด **IR Night Vision** (จำเป็นต้องเปิดเมื่อไมค์กล้องจับเสียงสะอื้น/เสียงกระซิบเพื่อเผยร่างผีซ่อน!)
- **`Tab` (กดค้าง)** — เปิดแฟ้มภาพต้นกะ (`00:00`) เทียบหาของที่หายไป
- **`C`** — เปิด **แฟ้มคดีผีซอย 13 (0/27)** • **`O`** — เมนูตั้งค่าเสียงแยก 4 หมวด • **`G`** — อ่านกฎเหล็กบนกำแพง
- **กดค้างหน้าหิ้งพระ (`180°`) / `Space` / ปุ่มสวดมนต์** — **พนมมือสวดมนต์เสียงจริง** (*"นะโม ตัสสะ..."*) ขับไล่ผีบุกป้อม

## Run Locally
```bash
python server.py
```
Then open `http://127.0.0.1:8091`.

Health check (PSIC Project Health Contract v1.0):
- `GET http://127.0.0.1:8091/api/health`
- `python server.py --write-health-only` (updates `data/health.json`)

## Build itch.io Package & Run Tests
```bash
python scripts/build_itch_zip.py
python -m unittest discover -s tests -v
```
Output package: `dist/night_watch_soi13_itch_v1.0.zip`
