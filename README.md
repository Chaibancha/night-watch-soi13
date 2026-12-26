# กะดึก: กล้องผีซอย 13 (NIGHT WATCH: SOI 13 — Public Demo v0.8)

Playable HTML5 **Full-Screen Theater CRT & 360° Guard Booth** Thai CCTV anomaly-spotting horror game (PC & Mobile touch ready). Features **Kritsana-style Spatial Point-and-Hold** anomaly reporting directly on the surveillance feed, **2-Axis 360° + Ceiling Look-Up (`มุมเงย`)** photorealistic guard booth, diegetic Wall Rules Poster, 3D spatial ghost door whispers, real spoken Buddhist prayer survival, and gender-specific death screams/roars.

## Controls (PC & Mobile)
- **ปัดนิ้ว / ลากเมาส์ / `A`, `D`, `W`, `S`** — หมุนมองรอบป้อมยาม **360° + ก้ม-เงยดูเพดาน** (`0°` โต๊ะมอนิเตอร์, `เงยเพดาน +38°` ดูผ้ายันต์แดง & ช่องเพดาน, `82°` หน้าต่างซอย 13, `180°` หิ้งพระ, `224°` ใบกฎเหล็กบนกำแพง, `278°` ประตูป้อมยาม)
- **หมุนลูกกลิ้งเมาส์ / ถ่าง 2 นิ้วซูม / แถบ `มุมกล้อง` (`[`, `]`, `0`)** — ปรับซูมความกว้าง-แคบของมุมกล้องในป้อมยาม (**`50°` ซูมใกล้ – `105°` มุมกว้างพิเศษ**) พร้อมโหมด **`ลดเวียนหัว ✓`** (ล็อกกล้องนิ่ง ลดภาพยืดขอบจอ)
- **แตะจอมอนิเตอร์ / `E`** — ซูมเข้าส่องกล้องวงจรปิดเต็มจอ (`A / D` หรือ `1–6` สลับกล้อง `CAM 01` – `CAM 06`, `Esc` / `S` ถอยกลับป้อม)
- **คลิกซ้ายค้าง / แตะค้างตรงจุดผิดปกติบนภาพ (`1.45s`)** — **แจ้งเหตุแบบชี้จุด (Spatial Point & Hold)** ปล่อยมือก่อนวงแหวนเต็ม = ยกเลิกฟรีไม่เสียแต้ม; ชี้ถูกจุด = ล้างอาถรรพ์พร้อมลดแต้มพลาดคืน 1 แต้ม
- **`Tab` (กดค้าง)** — เปิดแฟ้มภาพต้นกะ (`00:00`) เทียบหาของที่หายไป แล้วกดค้างตรงจุดเดิม
- **`G` / แตะใบกฎเหล็กบนกำแพง** — ซูมอ่าน **"กฎเหล็ก รปภ. กะดึก ซอย 13"**
- **กดค้างหน้าหิ้งพระ (`180°`) / `Space` / ปุ่มสวดมนต์** — **พนมมือสวดมนต์เสียงจริง** (*"นะโม ตัสสะ..."*) ขับไล่ผีบุกป้อม (มีเทียนคุ้มภัย 2 เล่มต่อคืน)
- **`N`** — โหมด **IR Night Vision** • **`F`** — โหลดเพลงไทย Google Flow Music • **`M`** — ปิด/เปิดเสียง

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
Output package: `dist/night_watch_soi13_itch_v0.8.zip`
