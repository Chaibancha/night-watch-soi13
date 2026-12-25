# คู่มือสร้างเพลงดนตรีไทยสยองขวัญใน Google Flow Music (Lyria)

เกม **กะดึก: กล้องผีซอย 13 (Public Demo v0.3)** มีระบบเสียงดนตรีไทย **7-TET (`ซออู้` + `ฉิ่ง` + `ระนาดเอก/ตะโพน`)** ทำงานในตัวทันทีอยู่แล้ว **แต่ถ้าอยากได้เพลงคุณภาพระดับสตูดิโอจาก Google Flow Music** มาสวมทับ สามารถสร้าง 3 แทร็กด้านล่างแล้วหย่อนใส่เกมได้เลยครับ!

---

## 3 แทร็กที่ควรสร้าง (Prompt พร้อมคัดลอกวาง)

### 1. เพลงหน้าเริ่มเกม — ชื่อไฟล์: `bgm_title.mp3`
- **ฟีล:** ซออู้โหยหวน + ขิมเสียงใสแต่เย็นยะเยือก + เสียงฝนและจิ้งหรีดเบา ๆ
```text
Instrumental traditional Thai horror soundtrack, eerie slow weeping Saw U bowed fiddle melody in authentic Thai 7-tone scale, sparse haunting Khim hammered dulcimer notes, distant soft rain ambience and subtle low temple gong drone at the intro, atmospheric analog tape warmth, dark mysterious abandoned dormitory at 2 AM, NO drums, NO vocals, NO modern synth beat, seamless 90-second loop
```

### 2. เพลงบรรยากาศตอนเฝ้ากล้อง — ชื่อไฟล์: `bgm_ambient_thai.mp3`
- **ฟีล:** วังเวง ลอย ๆ แว่วเหมือนเปิดวิทยุจากห้องข้าง ๆ เพื่อไม่ให้กลบเสียงเคาะกระจก/วิทยุ รปภ.
```text
Minimalist dark Thai ambient horror underscore, very sparse distant Khlui bamboo flute sighs and muffled Saw U long bow notes fading in and out, occasional single metallic Ching cymbal ring echoing in an empty concrete hallway, deep quiet vinyl hiss, slow 55 BPM feel, strictly NO percussion, NO vocals, NO loud jumpscares, designed to loop quietly under security camera gameplay
```

### 3. เพลงปี่พาทย์ตอนบอสบุก (เปรต / นางรำ / มือเขย่าประตู) — ชื่อไฟล์: `bgm_boss_piphat.mp3`
- **ฟีล:** เร่งจังหวะระทึก! ปี่ใน/นางหงส์ + ตะโพน/กลองทัด + ระนาดเอกรัว + ฆ้องวง
```text
Intense traditional Thai Piphat Nang Hong horror chase cue, urgent screaming Pi Nai oboe motif, rapid frantic Ranat Ek wooden xylophone ostinato, heavy pounding Taphon and Glong That war drums building panic, clashing Khong Wong Yai gongs, dark ritualistic tension at 132 BPM, strictly NO vocals, NO electric guitars, seamless high-energy loop for a lethal ghost boss countdown
```

---

## ทริกพิเศษใน Google Flow Music
1. **ใช้ฟีเจอร์ Image-to-Music:** อัปโหลดภาพฉากจริงในเกมให้ Flow Music อ่านอารมณ์ได้เลย!
   - สำหรับ `bgm_title` / `bgm_ambient_thai`: อัปโหลด [cam02.jpg](file:///D:/PSIC/projects/11_night_watch_soi13/static/assets/cams/cam02.jpg) (ลานศาลพระภูมิกลางคืน)
   - สำหรับ `bgm_boss_piphat`: อัปโหลด [c5_nangram_boss.jpg](file:///D:/PSIC/projects/11_night_watch_soi13/static/assets/anomalies/c5_nangram_boss.jpg) (นางรำพุ่งเข้ากล้อง)
2. **คำสั่งแก้ผ่านแชท Producer (ถ้าเพลงยังไม่ตรงใจ):**
   - *"Remove all vocals and singing, keep strictly instrumental."*
   - *"Make the drums softer / drop the modern bass, keep only traditional Thai wooden and bowed instruments."*
   - *"Make the ending fade smoothly so it loops seamlessly in a game."*
   - *"Use stem isolation to mute any vocal stem."*

---

## วิธีเอาเพลงที่ Export มาใส่ในเกม (2 วิธีง่าย ๆ)

### วิธี A: ทดลองฟังสดในเกมทันที (ไม่ต้องแก้ไฟล์)
1. เปิดเกม http://127.0.0.1:8091
2. กดปุ่ม **`เพลงไทย / Music Flow`** (หรือกดคีย์ **`F`** ระหว่างเล่น)
3. เลือกไฟล์ `.mp3` / `.wav` ที่ Export มาใส่ในช่อง 1, 2, 3 แล้วกด **`ลองฟัง`** ได้เลย

### วิธี B: ฝังถาวรในเกม & แพ็กขึ้น itch.io
1. เปลี่ยนชื่อไฟล์เป็น:
   - `bgm_title.mp3`
   - `bgm_ambient_thai.mp3`
   - `bgm_boss_piphat.mp3`
2. วางไว้ที่โฟลเดอร์: `D:\PSIC\projects\11_night_watch_soi13\static\assets\audio\`
3. รันคำสั่งแพ็กใหม่ (สคริปต์จะอัปเดต `tracks.json` ให้อัตโนมัติ!):
   ```cmd
   cmd /c "cd /d D:\PSIC\projects\11_night_watch_soi13 && python scripts/build_itch_zip.py"
   ```

---

## Prompt ภาษาไทยฉบับอัปเดต (กัน Flow Music หลุดเป็นเพลงรำวง/ฮิปฮอป)

> **บทเรียนจากรอบแรก:** Google Flow Music มักตีความคำว่า `"132 BPM + ปี่พาทย์"` เป็นเพลงลูกทุ่ง/รำวงแซกโซโฟนสนุก ๆ และใส่บีทแทร็ปช่วงกลางเพลง `bgm_title` — ดังนั้นถ้าจะสร้างใหม่ ให้เน้นคำห้ามชัดเจนด้านล่างครับ!

### 1. เพลงหน้าเริ่มเกม (`bgm_title.mp3`) — แบบไม่มีบีทกลองทั้งเพลง
```text
เพลงบรรเลงดนตรีไทยสยองขวัญลึกลับ เสียงซออู้สีช้า ๆ โหยหวนเย็นยะเยือก คู่กับเสียงฝนตกหนัก ฟ้าร้องไกล ๆ และเสียงฆ้องต่ำกังวาน ช้า 58 BPM ห้ามมีกลองทุกชนิด ห้ามมีบีทฮิปฮอป/แทร็ป ห้ามมีเปียโนป๊อป ห้ามมีเสียงร้อง วนลูปได้เนียน
```

### 2. เพลงบรรยากาศตอนเฝ้ากล้อง (`bgm_ambient_thai.mp3`)
```text
เพลงบรรเลงบรรยากาศสยองขวัญไทยแบบมืดวังเวง เสียงขลุ่ยไม้ไผ่และซออู้ลากยาวแผ่ว ๆ ดังแว่วในโถงปูนร้าง มีเสียงฉิ่งตีช้า ๆ ห่าง ๆ และเสียงซ่าเทปเก่า ช้า 52 BPM ห้ามมีกลอง ห้ามมีเสียงร้อง ห้ามทำทำนองหวานหรืออบอุ่น เน้นอารมณ์น่ากลัวเย็นหลัง
```

### 3. เพลงตอนผีบอสบุก (`bgm_boss_piphat.mp3`) — **Anti-Ramwong**
```text
ดนตรีประกอบภาพยนตร์สยองขวัญไทยแท้ ฉากผีไล่ล่าตอนกลางคืน (ไม่ใช่งานวัด ไม่ใช่เพลงเต้น) ใช้เฉพาะเสียงกลองทัดทุ้มหนักชวนขนลุก รัวระนาดเอกโทนเสียงแปร่งหลอน ๆ เสียงปี่ชวาแหลมกดดัน และเสียงฆ้องดังก้องน่าสะพรึงกลัว บรรยากาศมืดดำพิธีกรรมโบราณ 128 BPM ห้ามมีแซกโซโฟน ห้ามมีเครื่องเป่าทองเหลือง ห้ามมีเบสไฟฟ้า ห้ามเป็นแนวลูกทุ่งหรือรำวง ห้ามมีกลองชุดป๊อปร็อก ห้ามมีเสียงร้อง
```
