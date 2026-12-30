/**
 * Night Watch: Soi 13 (กะดึก: กล้องผีซอย 13) — Public Demo v1.1
 * - True 1:1 Un-Stretched 360° Guard Booth Optics + Manual Arrow Keys / WASD Pan & Tilt
 * - Corner Settings Gear (⚙) consolidating 4-Channel Audio, Booth Zoom, Comfort, Lang & Fullscreen
 * - DVR-04 Hardware Boot & Asset Preloader Screen
 * - Google Flow Veo 3.1 Story Intro Video, Gender-Matched Jumpscare Loss Videos & 4 Live CCTV Ghost Feeds
 * - True 360° Spatial 3D Booth SFX (Window Glass Taps 82°, Door Knocks 278°, Whispers Behind Neck, Ceiling Steps)
 * - Defeat returns directly to Main Menu (zero lingering modal behind Compendium)
 */

import { HorrorAudio } from "./audio.js";
import { ANOMALIES, ANOMALY_BY_ID, CAMERAS, CAMERA_BY_ID, CATEGORY_BY_ID } from "./catalog.js";
import { CCTVRenderer } from "./renderer.js";

const SHIFT_MINUTES = 360; // 00:00 -> 06:00
const MAX_ACTIVE_THREATS = 4;
const SPOT_HOLD_SEC = 1.45;
const BOSS_BREACH_SEC = 20;
const BINDER_BATTERY_MAX_SEC = 12;
const JUMPSCARE_VIDEO_MAX_SEC = 6.2;
const CRISIS_DURATION_SEC = 7.2;
const PRAYER_CHANNEL_SEC = 3.2;
const MONITOR_ZOOM_SEC = 0.27;
const POSTER_YAW = 224;
const DOOR_YAW = 278;
const WINDOW_YAW = 82;

// 1:1 Isotropic (Un-Stretched) Booth FOV bounds (132° = 100% natural scale on 2512×1160 panorama)
const FOV_MIN = 108;
const FOV_MAX = 152;
const FOV_DEFAULT = 132;

const STORAGE_FOV_KEY = "nw_soi13_booth_fov_v2";
const STORAGE_COMFORT_KEY = "nw_soi13_comfort";
const STORAGE_COMPENDIUM_KEY = "nw_soi13_compendium_v1";

function loadSavedFov() {
  try {
    const raw = Number(localStorage.getItem(STORAGE_FOV_KEY));
    if (Number.isFinite(raw) && raw >= FOV_MIN && raw <= FOV_MAX) return Math.round(raw);
  } catch {
    // Ignore storage block
  }
  return FOV_DEFAULT;
}

function loadSavedComfort() {
  try {
    const raw = localStorage.getItem(STORAGE_COMFORT_KEY);
    if (raw === "0") return false;
    if (raw === "1") return true;
  } catch {
    // Ignore storage block
  }
  return true;
}

function loadCompendium() {
  const base = { counts: {}, shiftsWon: 0, maniacWon: 0 };
  try {
    const raw = localStorage.getItem(STORAGE_COMPENDIUM_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.counts === "object" && parsed.counts) {
      base.counts = { ...parsed.counts };
    }
    base.shiftsWon = Number(parsed?.shiftsWon) || 0;
    base.maniacWon = Number(parsed?.maniacWon) || 0;
  } catch {
    // Ignore storage block
  }
  return base;
}

function saveCompendium(data) {
  try {
    localStorage.setItem(STORAGE_COMPENDIUM_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage block
  }
}

function hashSeedString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seedStr) {
  if (!seedStr) return () => Math.random();
  let a = hashSeedString(seedStr) || 131313;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MODES = {
  quick: { durationSec: 180, safeWindowSec: 15, spawnMinSec: 11, spawnMaxSec: 15.5, maxMistakes: 3, candles: 2 },
  standard: { durationSec: 360, safeWindowSec: 21, spawnMinSec: 14.5, spawnMaxSec: 21, maxMistakes: 3, candles: 2 },
  maniac: { durationSec: 240, safeWindowSec: 12, spawnMinSec: 9.0, spawnMaxSec: 13.5, maxMistakes: 1, candles: 1 },
};

const DEATH_VIDEOS = {
  female: "assets/videos/death_female.mp4",
  male: "assets/videos/death_male.mp4",
};

const I18N = {
  th: {
    brandTitle: "กะดึก: กล้องผีซอย 13",
    titleSub: "NIGHT WATCH: SOI 13 — วิดีโอผีตรงฉากต้นกะครบ 6 กล้อง & เสียงหลอน 360°",
    homeLocStamp: "หอพักศรีสุข ซอย 13 • ระบบรักษาความปลอดภัยกะดึก พ.ศ. 2547",
    homeKicker: "แฟ้มเวรยาม 00:00 – 06:00 น. • PUBLIC DEMO v1.3",
    navPlayTitle: "เข้าประจำป้อม (เริ่มเกม)",
    navPlaySub: "เลือกรูปแบบกะดึก โหมดไว เต็มกะ หรือโหมดกะนรก",
    navCompSub: "สมุดสะสมภาพหลักฐาน CCTV และตำนานอาถรรพ์หอพัก",
    navStorySub: "ชมฉากเดินลุยฝนซอย 13 ก่อนมารับช่วงต่อป้อมยาม",
    navHowtoTitle: "กฎเหล็ก รปภ. & วิธีเล่น",
    navHowtoSub: "อ่านใบประกาศข้อห้ามตอนตีสามและปุ่มบังคับ",
    navSettingsTitle: "ตั้งค่าระบบ & เสียง 360°",
    navSettingsSub: "มิกเซอร์เสียง 4 หมวด ซูมมุมมองป้อมยาม และเพลงไทย",
    backHomeBtn: "← หน้าหลัก",
    selectModeHeading: "เลือกรูปแบบกะเข้าเวร",
    homeDvrTitle: "DVR-04 • สัญญาณสดจากหอพักศรีสุข",
    homeDvrHint: "CH 01 • CH 02 • CH 05 • CH 06 — แตะจอเพื่อเช็กคลื่นสัญญาณ",
    quitToHomeBtn: "ออกเวร — กลับสู่หน้าหลัก",
    careerChipsHtml: (wins, maniacWins, unl, tot) =>
      `<span class="career-chip">รอดชีวิตสะสม <strong>${wins}</strong> คืน</span>` +
      `<span class="career-chip">พิชิตกะนรก <strong>${maniacWins}</strong></span>` +
      `<span class="career-chip">แฟ้มคดีผี <strong>${unl}/${tot}</strong></span>`,
    loadingSub: "กำลังซิงก์สัญญาณกล้องวงจรปิด 6 จุด วิดีโออาถรรพ์ และระบบเสียงรอบทิศ 360°...",
    loadingDetail: (loaded, total) => `กำลังโหลดข้อมูลป้อมยามและฟุตเทจ (${loaded}/${total})...`,
    loadingReady: "ระบบ DVR-04 พร้อมเข้าเวร!",
    maniacBadge: "โหมดกะนรก",
    cornerSettings: "ตั้งค่า",
    comfortOn: "ลดเวียนหัว ✓",
    comfortOff: "ลดเวียนหัว",
    chantBtn: "สวดมนต์ [Space]",
    candlesHud: (n, maxN) => `เทียน ${n}/${maxN}`,
    wrongHud: (n, maxM) => `พลาด ${n}/${maxM}`,
    compendiumHud: (n, tot) => `แฟ้มผี ${n}/${tot}`,
    exitMonitor: "← ถอยกลับป้อม [Esc]",
    monitorHint: "A / D หรือ ◄ ► สลับกล้อง • กดค้างที่จุดผิดปกติเพื่อแจ้งเหตุ • N เปิด IR ส่องผีซ่อน",
    manualBoothHint:
      "กดปุ่มลูกศร ◄ ▲ ▼ ► หรือ W A S D (หรือลากหน้าจอ) หันมองรอบป้อม 360° ด้วยตัวเอง • E ส่องจอกล้อง/อ่านกฎ • หันไปหิ้งพระกด Space ค้างสวดมนต์",
    irLabel: "IR [N]",
    refLabel: (pct) => `ต้นกะ [Tab] ${pct}%`,
    rulesBtnLabel: "กฎ [G]",
    muteStateOn: "เสียง: เปิดอยู่ [M]",
    muteStateOff: "เสียง: ปิดอยู่ [M]",
    langStateBtn: "ภาษา: ไทย (สลับเป็น EN)",
    fullEnter: "โหมดเต็มจอ (Fullscreen)",
    fullExit: "ออกจากโหมดเต็มจอ",
    resetFovBtn: "รีเซ็ตระยะซูม 100%",
    touchMonitor: "แตะเพื่อส่องกล้อง CCTV",
    touchPray: "กดค้าง พนมมือสวดมนต์",
    touchPrayHolding: "กำลังสวดมนต์... อย่าเพิ่งปล่อยมือ!",
    touchRules: "แตะอ่านกฎเหล็กบนกำแพง",
    turnToAltarHint: "หันหลังไปที่หิ้งพระ (180°) ด้วยปุ่มลูกศร ◄ ► หรือ A / D ก่อนกดสวดมนต์!",
    radioSpeaker: "วิทยุ ลุงสมหมาย",
    radioIntro: "วอสองทราบ... เห็นผีหรือจุดผิดปกติให้กดค้างตรงนั้นเลยนะไอ้น้อง ถ้าได้ยินเสียงเคาะกระจกหรือเสียงในไมค์ ระวังหลังและเปิดโหมด IR ด้วย!",
    radio03am: "ไอ้น้อง... ตีสามแล้ว ได้ยินเสียงคนเรียกหน้าประตูป้อมใช่ไหม อย่าเปิดประตูเด็ดขาด จับตาดูกล้อง 6 ไว้!",
    radioBoss: "เฮ้ย! สัญญาณอาถรรพ์พุ่งแรงมาก ถ้าแจ้งไม่ทัน รีบถอยจากจอหันไปหิ้งพระสวดมนต์เลยโว้ย!",
    radioDawn: "หกโมงเช้าแล้วไอ้น้อง... เอ็งรอดคืนนี้ไปได้ เดี๋ยวลุงเดินเข้าไปเปลี่ยนกะ!",
    doorSpeaker: "เสียงกระซิบจากนอกประตูป้อม (278°)",
    doorGhostLines: [
      "“พี่ยามขา... ข้างนอกฝนตกหนาวจัง... เปิดประตูให้หนูเข้าไปหน่อยสิคะ...”",
      "“รู้นะว่าแอบอยู่ข้างใน... เปิดประตูเดี๋ยวนี้... เปิดสิ...”",
      "“อย่ามัวแต่มองจอนะคะพี่ยาม... ลองหันมาดูที่กระจกประตูหน่อยสิ...”",
    ],
    storyKicker: "หอพักศรีสุข ซอย 13 • เวลา 23:55 น.",
    storyCaptions: [
      "คืนฝนตกหนักในซอย 13... รปภ. กะดึกคนก่อนทิ้งกุญแจป้อมวิ่งหนีไปตั้งแต่ตีสามของเมื่อวาน",
      "คุณถูกเรียกตัวมาเข้าเวรแทนกะทันหัน ท่ามกลางจอกล้องวงจรปิด 6 ตัว และวิทยุเก่าบนโต๊ะ",
      "หลังโต๊ะทำงานมีเพียงหิ้งพระและเทียนปลุกเสก 2 เล่ม... จงเฝ้าจอให้รอดจนถึง 06:00 น.",
    ],
    storySkipShift: "อ่านใบส่งมอบเวร / เข้าประจำป้อม [Space]",
    storySkipMenu: "กลับสู่หน้าแรก [Space / Esc]",
    watchStoryBtn: "ดูวิดีโอเปิดเรื่อง",
    introKicker: "ใบบันทึกส่งมอบเวรกะดึก • หอพักศรีสุข ซอย 13 • 13 ส.ค. 2547 (23:58 น.)",
    introHeading: "ถึง ยามกะดึกคนใหม่ที่มาแทนคืนนี้",
    introParagraphs: [
      "ผมวางกุญแจป้อมทิ้งไว้บนโต๊ะแล้วนะพี่ ผมอยู่ต่อไม่ไหวจริง ๆ เมื่อคืนตอนตีสามสิบสามนาที จอกล้องดับเองแล้วมีเสียงผู้หญิงมายืนร้องไห้เกาะกระจกประตูป้อมเรียกให้เปิด...",
      "บนโต๊ะมี<strong>จอมอนิเตอร์ 6 กล้อง</strong> กับ<strong>วิทยุสื่อสารของลุงสมหมาย</strong>แกจะคอยวอมาช่วยดูต้นทางให้ ส่วนด้านหลังป้อมมี<strong>หิ้งพระกับเทียนปลุกเสก</strong>เหลืออยู่ ถ้าผีบุกถึงตัวให้รีบกดลูกศรหรือ A/D หันหลังไปพนมมือสวดมนต์นะพี่",
    ],
    introWarn: "⚠ ปล. คืนนี้ผีบางตัวขยับเดินและออกมารำหน้ากล้องได้! และถ้าไมค์จับเสียงสะอื้นแต่ห้องดูว่างเปล่า ให้กด IR [N] ทันที!",
    introSig: "— บอย (อดีต รปภ. กะดึก — ลาออกด่วน)",
    introBeginBtn: "รับทราบ — เข้าประจำป้อมทันที [Space / แตะ]",
    wallRulesKicker: "ประกาศฝ่ายรักษาความปลอดภัย • หอพักศรีสุข ซอย 13",
    wallRulesHeading: "กฎเหล็ก รปภ. กะดึก (00:00 – 06:00 น.)",
    wallRulesItems: [
      "ใช้ปุ่ม <strong>ลูกศร (◄ ▲ ▼ ►)</strong> หรือ <strong>W A S D</strong> หันมองรอบป้อมยาม 360° ด้วยตัวเอง แล้วกด <strong>E / คลิกจอมอนิเตอร์</strong> เพื่อตรวจกล้องทั้ง 6 จุด",
      "หากเห็นผีนางรำฟ้อนรำ คนเดินในความมืด ของขยับ หรือของหาย ให้<strong>คลิก/แตะค้างตรงจุดนั้นบนภาพ</strong> เพื่อแจ้งเหตุ (ปล่อยก่อนวงเต็ม = ยกเลิกฟรี)",
      "หากไมค์กล้องจับเสียงสะอื้น/เสียงกระซิบแต่ห้องดูว่างเปล่า ให้กดเปิด <strong>โหมดอินฟราเรด IR [N]</strong> เพื่อเผยร่างวิญญาณก่อนกดค้างแจ้งเหตุ",
      "ฟังเสียงรอบทิศ 360° ให้ดี — ทั้ง <strong>เสียงเคาะกระจกหน้าต่าง (ขวา 82°)</strong>, <strong>เสียงเคาะประตูป้อม (ซ้าย 278°)</strong> และเสียงฝีเท้าบนเพดานป้อม",
      "หากแจ้งพลาดครบโควตา หรืออาถรรพ์ค้างครบ <strong>4 จุด</strong> ผีจะบุกป้อม! ให้รีบหันหลังด้วยตัวเองไปที่ <strong>หิ้งพระ (180°)</strong> กดค้างพนมมือสวด <em>“นะโม ตัสสะ”</em> จนจบ",
    ],
    wallRulesScrawl: "⚠ อย่าขานรับเสียงผู้หญิงตอนตีสาม! และถ้าเห็นรอยเท้าดำเดินอยู่บนเพดานป้อม... รีบส่องกล้องเคลียร์เหตุให้ไว!",
    wallRulesSig: "— ลุงสมหมาย (หัวหน้าเวรกะดึก)",
    wallRulesClose: "จำขึ้นใจแล้ว — กลับเข้าเวร [G / Esc]",
    patrolTip: "ช่วงตรวจตราต้นกะ: จำสภาพปกติของทั้ง 6 กล้องไว้ให้แม่น",
    rules: [
      "ใช้ปุ่ม <strong>ลูกศร ◄ ▲ ▼ ►</strong> หรือ <strong>W A S D</strong> (หรือปัดหน้าจอ) หันมองรอบป้อมยาม <strong>360° + เงยเพดาน</strong> ด้วยตัวเอง และกดมุมขวาบน <strong>⚙ ตั้งค่า</strong> เพื่อปรับเสียง/มุมกล้อง",
      "<strong>ชี้จุดผีขยับ &amp; โหมด IR:</strong> คลิก/แตะค้างตรงร่างผีที่กำลังรำหรือเดินในกล้องจนวงแหวนเต็ม — หากมีเสียงในไมค์แต่ห้องว่างเปล่า ให้กด <strong>IR [N]</strong> ส่องหาเงาผี!",
      "<strong>ฟังเสียง 360° &amp; สวดมนต์เอาตัวรอด:</strong> ระวังเสียงเคาะกระจก/เคาะประตูรอบทิศ หากผีบุกป้อมให้รีบหันหลังไปที่ <strong>หิ้งพระ (180°)</strong> กดค้างสวดมนต์",
    ],
    startQuick: "เริ่มเข้าเวร — โหมดไว (~3 นาที)",
    startStd: "เข้าเวรเต็มกะ (~6 นาที)",
    startManiac: "โหมดกะนรก (พลาดเดียวจบ!)",
    openCompendiumBtn: (n, tot) => `แฟ้มคดีผีซอย 13 (${n}/${tot})`,
    seedLabel: "รหัสกะท้าดวล (Shift Seed):",
    seedPlaceholder: "เว้นว่างเพื่อสุ่ม (เช่น SOI13)",
    endHomeBtn: "กลับสู่หน้าแรก",
    replayQuick: "เข้าเวรใหม่ (โหมดไว)",
    replayManiac: "ท้าโหมดกะนรก!",
    endOpenCompendium: "เปิดแฟ้มคดีผี",
    foot: "กดปุ่มลูกศรหรือ WASD หันมองรอบป้อม 360° • ฟังเสียงเคาะประตู/เคาะกระจกรอบทิศ • กดมุมขวาบน ⚙ เพื่อตั้งค่า",
    compTitle: "แฟ้มคดีอาถรรพ์ซอย 13",
    compProgress: (n, tot, wins) => `บันทึกภาพหลักฐานแล้ว ${n} / ${tot} คดี • รอดพ้นกะดึกสะสม ${wins} คืน`,
    compAllFilter: (tot) => `ทั้งหมด (${tot})`,
    compLockedBadge: "??? • ยังไม่เคยบันทึกหลักฐาน",
    compLockedName: "แฟ้มคดียังไม่ถูกเปิดเผย",
    compLockedLore: (camCode, isIr) =>
      isIr
        ? `มีรายงานเสียงผิดปกติในไมค์ของ ${camCode}... ลองเปิดโหมด IR [N] ส่องตรวจความมืดเมื่อได้ยินเสียงลี้ลับ`
        : `ยังไม่มีภาพบันทึกจาก ${camCode} — เข้าเวรตรวจตราและกดค้างแจ้งเหตุเมื่อพบความผิดปกติเพื่อปลดล็อกประวัติอาถรรพ์นี้`,
    compClearedCount: (c) => `ล้างอาถรรพ์สำเร็จสะสม: ${c} ครั้ง`,
    compLockedCount: "สถานะ: ยังไม่เคยล้างอาถรรพ์ตัวนี้",
    settingsTitle: "ตั้งค่าระบบ เสียง 360° & มุมมองป้อมยาม",
    settingsSub: "รวมการตั้งค่าเสียง 4 หมวด ระยะซูมป้อมยาม ภาษา และโหมดเต็มจอ (บันทึกอัตโนมัติ)",
    volMaster: "เสียงรวม (Master)",
    volBgm: "เพลงดนตรีไทย (Thai BGM)",
    volSfx: "เสียงผี & เอฟเฟกต์ 360° (SFX)",
    volRadio: "เสียงวิทยุลุงสมหมาย (Radio)",
    settingsFov: "ระยะซูมมุมกล้องป้อมยาม (1:1 ไม่ยืดภาพ)",
    settingsMusicBtn: "เพลงไทย Music Flow [F]",
    settingsDoneBtn: "บันทึกและกลับเข้าเกม [O / Esc]",
    closeTxt: "ปิด [Esc]",
    winBadge: "รอดชีวิตจนเช้า",
    winHeading: "06:00 น. — สิ้นสุดเวรยาม",
    loseBannerTitle: (reasonTxt, unl, tot) => `ป้อมยามถูกบุกรุกเมื่อสักครู่: ${reasonTxt} • สะสมแฟ้มคดีผีแล้ว ${unl}/${tot}`,
    loseThreatReason: "แรงอาถรรพ์สะสมครบ 4 จุด และสวดมนต์ไม่ทันเวลา",
    loseMistakeReason: "แจ้งจุดผิดพลาดเกินโควตาจนอาถรรพ์ย้อนเข้าป้อมยาม",
    loseBossReason: (name) => `อาถรรพ์ระดับบอสบุกถึงตัวคุณ (${name})`,
    twistKicker: "หลักฐานในลิ้นชักโต๊ะ รปภ. • สำเนาบันทึกชันสูตร สน.ซอย 13",
    twistBody:
      "คุณเปิดลิ้นชักโต๊ะเพื่อเซ็นสมุดออกเวร แต่กลับพบแฟ้มข่าวตัดแปะเหลืองกรอบ: “13 ส.ค. 2546 (1 ปีก่อน) — พบร่าง นายสมหมาย หัวหน้า รปภ. หอพักศรีสุข เสียชีวิตคาป้อมยามเวลา 03:13 น.” ...เมื่อคุณก้มมองวิทยุสื่อสารบนโต๊ะ จึงเพิ่งสังเกตเห็นว่าช่องใส่ถ่านด้านหลังเปิดโล่ง ไม่มีแบตเตอรี่ใส่ไว้เลยตั้งแต่ต้นกะ",
    twistTeaser: "โปรดติดตามต่อในตัวเต็ม — คืนที่ 2: โกดังร้างท้ายซอย 13 & ศาลตายาย (Full Version Coming Soon)",
    unlockBannerNew: (newly, total, maxTot) => `ปลดล็อกแฟ้มคดีผีใหม่ ${newly} คดีในกะนี้! (สะสมรวม ${total}/${maxTot})`,
    unlockBannerStatus: (total, maxTot) => `ความคืบหน้าแฟ้มคดีผีซอย 13: ${total}/${maxTot} คดี`,
    flashOk: (cat) => `ลบอาถรรพ์สำเร็จ (${cat})`,
    flashMimicEcho: "สัญญาณอาถรรพ์ดีดกลับชั่ววูบ... ล้างสำเร็จแล้ว!",
    flashNeedIR: "มองตาเปล่าไม่เห็น! กดเปิดโหมด IR [N] เพื่อล็อกเป้าวิญญาณ!",
    flashFail: "ไม่พบความผิดปกติตรงจุดนี้!",
    flashPraySave: (n) => `พุทธคุณขับไล่อาถรรพ์ ${n} จุด!`,
    rankManiac: "ผู้พิชิตกะนรกซอย 13",
    rankTop: "ยามเทพสายสิญจน์",
    rankMid: "ยามมืออาชีพ",
    rankLow: "ยามรอดหวุดหวิด",
    endLogTitle: "แฟ้มสรุปเหตุการณ์ทั้งคืน",
    statCleared: "แก้เหตุสำเร็จ",
    statMistakes: "แจ้งพลาดสะสม",
    statChants: "สวดมนต์รอด",
  },
  en: {
    brandTitle: "Night Watch: Soi 13",
    titleSub: "Srisuk Dormitory Guard Booth • Exact Baseline-Matched Video Ghosts & 360° Spatial SFX",
    homeLocStamp: "SRISUK DORMITORY SOI 13 • NIGHT SECURITY SYSTEM (2004)",
    homeKicker: "NIGHT SHIFT 00:00 – 06:00 AM • PUBLIC DEMO v1.3",
    navPlayTitle: "Enter Guard Booth (Play)",
    navPlaySub: "Choose Quick Shift, Standard Shift, or 1-Life Maniac Mode",
    navCompSub: "Collected CCTV evidence photos & dormitory ghost lore",
    navStorySub: "Watch the midnight monsoon arrival short film",
    navHowtoTitle: "Guard Rules & How to Play",
    navHowtoSub: "Read the 3 AM survival rules & control bindings",
    navSettingsTitle: "System & 360° Audio Settings",
    navSettingsSub: "4-channel mixer, un-stretched booth zoom & display",
    backHomeBtn: "← Main Menu",
    selectModeHeading: "Select Night Shift Mode",
    homeDvrTitle: "DVR-04 • LIVE SRISUK DORM MULTIPLEXER",
    homeDvrHint: "CH 01 • CH 02 • CH 05 • CH 06 — Tap feed to test signal",
    quitToHomeBtn: "Abandon Shift — Return to Main Menu",
    careerChipsHtml: (wins, maniacWins, unl, tot) =>
      `<span class="career-chip">Shifts Survived <strong>${wins}</strong></span>` +
      `<span class="career-chip">Maniac Clears <strong>${maniacWins}</strong></span>` +
      `<span class="career-chip">Case Files <strong>${unl}/${tot}</strong></span>`,
    loadingSub: "Syncing 6 CCTV channels, horror video feeds, and 360° spatial audio...",
    loadingDetail: (loaded, total) => `Loading guard booth panoramas & surveillance feeds (${loaded}/${total})...`,
    loadingReady: "DVR-04 Ready for Night Shift!",
    maniacBadge: "MANIAC",
    cornerSettings: "Settings",
    comfortOn: "Comfort ✓",
    comfortOff: "Comfort",
    chantBtn: "Pray [Space]",
    candlesHud: (n, maxN) => `Candles ${n}/${maxN}`,
    wrongHud: (n, maxM) => `Wrong ${n}/${maxM}`,
    compendiumHud: (n, tot) => `Files ${n}/${tot}`,
    exitMonitor: "← Booth [Esc]",
    monitorHint: "A / D or ◄ ► Switch Cam • Hold on anomaly to banish • N Toggle IR",
    manualBoothHint:
      "Use Arrow Keys ◄ ▲ ▼ ► or W A S D (or drag) to look around 360° • E View Monitor/Rules • Face Altar & hold Space to Pray",
    irLabel: "IR [N]",
    refLabel: (pct) => `Ref [Tab] ${pct}%`,
    rulesBtnLabel: "Rules [G]",
    muteStateOn: "Audio: ON [M]",
    muteStateOff: "Audio: MUTED [M]",
    langStateBtn: "Language: EN (Switch to ไทย)",
    fullEnter: "Enter Fullscreen",
    fullExit: "Exit Fullscreen",
    resetFovBtn: "Reset Zoom 100%",
    touchMonitor: "Tap to View CCTV",
    touchPray: "Hold to Pray at Altar",
    touchPrayHolding: "Chanting... keep holding!",
    touchRules: "Tap to Read Wall Rules",
    turnToAltarHint: "Turn around to the Buddha Altar (180°) with Arrow Keys / A / D before praying!",
    radioSpeaker: "Radio: Uncle Sommai",
    radioIntro: "Copy that... Hold directly on anything wrong on screen. Listen closely for glass taps or whispers around your booth, and use IR Night Vision!",
    radio03am: "Kid... it's 3 AM. Hear someone calling outside the booth door? DO NOT open it — check CAM 06!",
    radioBoss: "Hey! Signal spike! If you can't report in time, back out and turn to the altar to pray!",
    radioDawn: "6 AM, kid... you survived the shift. I'm walking over to relieve you!",
    doorSpeaker: "Whisper Outside Booth Door (278°)",
    doorGhostLines: [
      "“Mister guard... it's freezing out here in the rain... please open the door for me...”",
      "“I know you're hiding inside... open this door right now... open it...”",
      "“Stop staring at that monitor, mister guard... turn around and look at the door glass...”",
    ],
    storyKicker: "SRISUK DORMITORY SOI 13 • 23:55 PM",
    storyCaptions: [
      "Midnight monsoon in Soi 13... Yesterday's night guard dropped his keys and fled at 3:13 AM.",
      "You were called in as a last-minute replacement, left alone with 6 aging CCTV feeds and an old radio.",
      "Behind your desk sit two blessed candles on a small Buddha altar... Survive until 06:00 AM.",
    ],
    storySkipShift: "Read Handover Note / Enter Booth [Space]",
    storySkipMenu: "Return to Main Menu [Space / Esc]",
    watchStoryBtn: "Watch Story Intro",
    introKicker: "NIGHT SHIFT HANDOVER LOG • SRISUK DORM SOI 13 • 13 AUG 2547 (23:58)",
    introHeading: "To the new night-shift replacement",
    introParagraphs: [
      "I left the booth keys on the desk. I can't do another night here. At 3:13 AM yesterday the CRT flickered dead and a woman stood outside the frosted door glass crying my name...",
      "Watch all <strong>6 CCTV cameras</strong> on the desk monitor. Head guard <strong>Uncle Sommai</strong> will radio in. If ghosts breach the booth, manually turn <strong>180° to the Buddha Altar</strong> using Arrow Keys or A/D and hold prayer.",
    ],
    introWarn: "⚠ P.S. Some spirits dance or walk right across the live feeds! And if a mic picks up crying in an empty room, hit IR [N] fast!",
    introSig: "— Boy (Former Night Guard — Quit Effective Immediately)",
    introBeginBtn: "Understood — Begin Night Watch [Space / Tap]",
    wallRulesKicker: "SECURITY NOTICE • SRISUK DORMITORY SOI 13",
    wallRulesHeading: "Night Shift Guard Rules (00:00 – 06:00 AM)",
    wallRulesItems: [
      "Use <strong>Arrow Keys (◄ ▲ ▼ ►)</strong> or <strong>W A S D</strong> to manually pan 360° & tilt up inside your booth. Press <strong>E / click monitor</strong> to inspect cams 1–6.",
      "When you spot a dancing ghost, walking intruder, or missing prop, <strong>press & hold directly on it</strong> until the ring fills (release early to cancel free).",
      "If a camera mic detects weeping or whispers in an empty room, toggle <strong>IR Night Vision [N]</strong> to expose invisible spirits.",
      "Listen in 360° stereo for <strong>window glass taps (right 82°)</strong>, <strong>booth door knocks (left 278°)</strong>, and footsteps overhead.",
      "Exceeding your mistake limit or <strong>4 active anomalies</strong> triggers a breach! Turn manually to the <strong>Buddha Altar (180°)</strong> and hold prayer.",
    ],
    wallRulesScrawl: "⚠ NEVER answer the 3 AM voice! And if wet footprints appear upside-down on your ceiling... clear the cameras fast!",
    wallRulesSig: "— Uncle Sommai (Head Night Guard)",
    wallRulesClose: "Understood — Return to Shift [G / Esc]",
    patrolTip: "Opening patrol: memorize the normal state of all 6 cameras",
    rules: [
      "Use <strong>Arrow Keys ◄ ▲ ▼ ►</strong> or <strong>W A S D</strong> (or swipe) to manually look <strong>360° + UP at the ceiling</strong>. Click the top-right <strong>⚙ Settings</strong> button anytime.",
      "<strong>Live Moving Ghosts &amp; IR:</strong> Hold directly on dancing/walking spirits to banish them — if a mic detects crying in an empty room, press <strong>IR [N]</strong>!",
      "<strong>360° Spatial Audio &amp; Altar Survival:</strong> Listen for knocks on your window and door. If breached, turn <strong>180°</strong> to the Buddha Altar and hold prayer.",
    ],
    startQuick: "Start Shift — Quick (~3 min)",
    startStd: "Standard Shift (~6 min)",
    startManiac: "Maniac Shift (1 Mistake Kills!)",
    openCompendiumBtn: (n, tot) => `Soi 13 Case Files (${n}/${tot})`,
    seedLabel: "Challenge Shift Seed:",
    seedPlaceholder: "Leave blank for random (e.g. SOI13)",
    endHomeBtn: "Main Menu",
    replayQuick: "Replay Quick Shift",
    replayManiac: "Try Maniac Shift!",
    endOpenCompendium: "Open Case Files",
    foot: "Arrow Keys / WASD manual 360° look • 360° directional window/door knocks & whispers • Top-right ⚙ Settings",
    compTitle: "Soi 13 Paranormal Case Files",
    compProgress: (n, tot, wins) => `Evidence Recorded: ${n} / ${tot} Cases • Shifts Survived: ${wins}`,
    compAllFilter: (tot) => `ALL (${tot})`,
    compLockedBadge: "??? • UNRECORDED ANOMALY",
    compLockedName: "Unclassified Phenomenon",
    compLockedLore: (camCode, isIr) =>
      isIr
        ? `Abnormal microphone audio reported on ${camCode}... Try toggling IR Night Vision [N] when you hear disembodied sounds.`
        : `No CCTV evidence captured on ${camCode} yet. Spot and banish this anomaly during a night shift to unlock its backstory.`,
    compClearedCount: (c) => `Total Times Banished: ${c}`,
    compLockedCount: "Status: Undiscovered",
    settingsTitle: "System, 360° Audio & Booth Camera",
    settingsSub: "4-channel mixer, un-stretched booth zoom, language & display (auto-saved)",
    volMaster: "Master Volume",
    volBgm: "Thai Classical BGM",
    volSfx: "360° Ghosts & Horror SFX",
    volRadio: "Walkie-Talkie Radio",
    settingsFov: "Booth Camera Zoom (1:1 Un-Stretched)",
    settingsMusicBtn: "Music Flow Track Loader [F]",
    settingsDoneBtn: "Save & Resume [O / Esc]",
    closeTxt: "Close [Esc]",
    winBadge: "Shift Survived",
    winHeading: "06:00 AM — Dawn Breaks",
    loseBannerTitle: (reasonTxt, unl, tot) => `Last Shift Breached: ${reasonTxt} • Case Files Collected: ${unl}/${tot}`,
    loseThreatReason: "Four anomalies piled up and you couldn't finish praying in time.",
    loseMistakeReason: "False reports overloaded the booth protections.",
    loseBossReason: (name) => `Lethal boss threat reached you (${name})`,
    twistKicker: "DESK DRAWER EVIDENCE • SOI 13 POLICE CORONER CLIPPING",
    twistBody:
      "Opening the desk drawer to sign the morning logbook, you uncover a yellowed clipping: “13 AUG 2546 (1 Year Ago) — Head Night Guard Mr. Sommai found deceased inside Srisuk Dormitory guard booth at 03:13 AM.” ...Glancing down at the walkie-talkie on your desk, you realize its rear battery compartment has been empty all night.",
    twistTeaser: "TO BE CONTINUED — Night 2: Abandoned Canal Warehouse & Spirit Shrine (Full Steam Version Coming Soon)",
    unlockBannerNew: (newly, total, maxTot) => `Unlocked ${newly} new Case File(s) this shift! (${total}/${maxTot} collected)`,
    unlockBannerStatus: (total, maxTot) => `Soi 13 Case Files Progress: ${total}/${maxTot}`,
    flashOk: (cat) => `Anomaly Cleared (${cat})`,
    flashMimicEcho: "Residual spectral backlash... Anomaly banished!",
    flashNeedIR: "Invisible to normal lens! Toggle IR [N] to lock onto spirit!",
    flashFail: "Nothing unusual at this spot!",
    flashPraySave: (n) => `Sacred chant banished ${n} anomaly(s)!`,
    rankManiac: "Soi 13 Maniac Survivor",
    rankTop: "Sai-Sin Master",
    rankMid: "Sharp Night Guard",
    rankLow: "Barely Survived",
    endLogTitle: "Full Shift Anomaly Log",
    statCleared: "Resolved",
    statMistakes: "Total Mistakes",
    statChants: "Prayers Used",
  },
};

const el = (id) => document.getElementById(id);
const canvas = el("cctv-canvas");
const renderer = new CCTVRenderer(canvas);
const audio = new HorrorAudio();

const state = {
  lang: "th",
  phase: "loading", // loading | title | story | intro | playing | jumpscare | ended
  viewMode: "booth", // booth | monitor
  modeKey: "quick",
  pendingModeAfterStory: null,
  storyPlayedOnce: false,
  bootStartMs: performance.now(),
  bootLastStepLit: -1,
  homeModesOpen: false,
  homeQuadLastRenderMs: 0,
  homeQuadGlitchSlot: -1,
  homeQuadGlitchTimer: 0,

  shiftSeed: "",
  rng: () => Math.random(),
  maxMistakes: 3,
  maxCandles: 2,

  yaw: 0,
  pitch: 0,
  fov: loadSavedFov(),
  targetFov: loadSavedFov(),
  comfortMode: loadSavedComfort(),
  targetYaw: null,
  targetPitch: null,
  monitorZoom: 0,
  zoomTransition: null,

  compendium: loadCompendium(),
  compendiumFilter: "all",
  compendiumSelectedId: ANOMALIES[0].id,
  compendiumDemoPreview: false,
  newlyUnlockedThisShift: 0,

  keysHeld: new Set(),
  activeTouches: new Map(),
  pinchStartDist: 0,
  pinchStartFov: FOV_DEFAULT,
  mouseNormX: 0.5,
  mouseNormY: 0.5,
  lastPointerType: "mouse",
  pointerOverCanvas: false,
  isDragging: false,
  dragPointerId: null,
  dragMoved: false,
  dragStartX: 0,
  dragStartY: 0,
  dragStartYaw: 0,
  dragStartPitch: 0,
  prayButtonHeld: false,

  spotHold: null,
  spotResultFlash: null,
  rgbClearBurst: 0,
  residualFlash: null,
  mimicEchoUsed: false,
  wrongRecoveredTimer: 0,

  currentCamId: "cam01",
  cameraViewSec: 0,
  irMode: false,
  elapsedSec: 0,
  staticBurst: 0,
  chantFlash: 0,
  powerFlicker: 0,
  doorRattle: 0,
  nextSpawnTimer: 15,
  nextSpatialSfxTimer: 9.5,
  spatialCycleIdx: 0,
  activeByCam: {},
  history: [],
  resolvedCount: 0,
  mistakeCount: 0,
  totalMistakes: 0,
  prayerCharges: 2,
  chantsUsed: 0,
  isPraying: false,
  prayerProgress: 0,
  crisis: null,
  binderBatterySec: BINDER_BATTERY_MAX_SEC,
  referenceHeld: false,
  feedbackTimer: 0,
  radioToastTimer: 0,
  doorToastTimer: 0,
  knockTriggered: false,
  threeThreatWarned: false,
  bossRadioPlayed: false,
  jumpscare: null,
  lastFrameMs: performance.now(),
  tSec: 0,
};

function normYaw(deg) {
  return ((deg % 360) + 360) % 360;
}

function clampPitch(deg) {
  return Math.max(-20, Math.min(45, deg));
}

function clampFov(deg) {
  return Math.max(FOV_MIN, Math.min(FOV_MAX, deg));
}

function fovToZoomPct(fovVal) {
  return Math.round((FOV_DEFAULT / clampFov(fovVal)) * 100);
}

function getUnlockedCount() {
  if (state.compendiumDemoPreview) return ANOMALIES.length;
  return ANOMALIES.filter((a) => (state.compendium.counts[a.id] || 0) > 0).length;
}

function isAnomalyUnlocked(anomId) {
  if (state.compendiumDemoPreview) return true;
  return (state.compendium.counts[anomId] || 0) > 0;
}

function recordCompendiumClear(anomId) {
  const prev = state.compendium.counts[anomId] || 0;
  if (prev === 0) state.newlyUnlockedThisShift += 1;
  state.compendium.counts[anomId] = prev + 1;
  saveCompendium(state.compendium);
}

function setBoothFov(nextFov, instant = false) {
  const clamped = clampFov(nextFov);
  state.targetFov = clamped;
  if (instant) state.fov = clamped;
  try {
    localStorage.setItem(STORAGE_FOV_KEY, String(Math.round(clamped)));
  } catch {
    // Ignore storage block
  }
  syncFovUI();
}

function toggleComfortMode() {
  state.comfortMode = !state.comfortMode;
  try {
    localStorage.setItem(STORAGE_COMFORT_KEY, state.comfortMode ? "1" : "0");
  } catch {
    // Ignore storage block
  }
  syncFovUI();
}

function syncFovUI() {
  const dict = I18N[state.lang];
  const rounded = Math.round(state.targetFov);
  const settingsFov = el("settings-fov-slider");
  // Slider right = zoom closer (smaller FOV), slider left = wider FOV -> map slider [108..152] inverted so dragging right increases %!
  const sliderVal = FOV_MIN + FOV_MAX - rounded;
  if (settingsFov && Number(settingsFov.value) !== sliderVal) {
    settingsFov.value = String(sliderVal);
  }
  const settingsFovVal = el("val-settings-fov");
  if (settingsFovVal) settingsFovVal.textContent = `${fovToZoomPct(rounded)}%`;

  const comfortNode = el("btn-settings-comfort");
  if (comfortNode) {
    comfortNode.textContent = state.comfortMode ? dict.comfortOn : dict.comfortOff;
    comfortNode.classList.toggle("active", state.comfortMode);
  }
}

function syncAudioSlidersUI() {
  const vols = audio.getVolumes();
  ["master", "bgm", "sfx", "radio"].forEach((ch) => {
    const pct = Math.round((vols[ch] ?? 0.85) * 100);
    const input = el(`vol-${ch}`);
    const valNode = el(`val-vol-${ch}`);
    if (input) input.value = String(pct);
    if (valNode) valNode.textContent = `${pct}%`;
  });
}

function angleDiff(a, b) {
  return ((a - b + 540) % 360) - 180;
}

function isReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function formatShiftClock(elapsedSec, modeKey) {
  const dur = MODES[modeKey].durationSec;
  const ratio = Math.min(1, Math.max(0, elapsedSec / dur));
  const totalMin = ratio * SHIFT_MINUTES;
  const hh = Math.floor(totalMin / 60);
  const mm = Math.floor(totalMin % 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function formatClockWithSec(elapsedSec, modeKey) {
  const dur = MODES[modeKey].durationSec;
  const ratio = Math.min(1, Math.max(0, elapsedSec / dur));
  const totalSec = ratio * SHIFT_MINUTES * 60;
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = Math.floor(totalSec % 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

function showFeedback(text, kind) {
  const box = el("feedback-flash");
  box.textContent = text;
  box.className = `feedback-flash ${kind}`;
  state.feedbackTimer = 1.95;
}

function showRadioCall(key) {
  const dict = I18N[state.lang];
  const map = {
    intro: dict.radioIntro,
    "03am": dict.radio03am,
    boss: dict.radioBoss,
    dawn: dict.radioDawn,
  };
  const msg = map[key];
  if (!msg) return;
  el("radio-speaker").textContent = dict.radioSpeaker;
  el("radio-text").textContent = msg;
  el("radio-toast").classList.remove("hidden");
  state.radioToastTimer = 6.4;
  audio.playRadio(key, () => {
    if (state.radioToastTimer > 1.0) state.radioToastTimer = 1.0;
  });
}

function triggerDoorGhost(variantIdx = 0, rattleSec = 1.8) {
  if (state.phase !== "playing") return;
  const dict = I18N[state.lang];
  const lines = dict.doorGhostLines;
  const idx = Math.abs(variantIdx) % lines.length;
  el("door-speaker").textContent = dict.doorSpeaker;
  el("door-text").textContent = lines[idx];
  el("door-toast").classList.remove("hidden");
  state.doorToastTimer = 6.2;
  state.doorRattle = Math.max(state.doorRattle, rattleSec);
  audio.playDoorGhostVoice(idx, state.yaw, () => {
    if (state.doorToastTimer > 0.9) state.doorToastTimer = 0.9;
  });
}

// Periodic 360° Spatial Booth Horror SFX (Window Taps 82°, Door Knocks 278°, Whispers Behind Neck, Ceiling Steps)
function fireAmbient360SpatialSfx() {
  if (state.phase !== "playing" || state.crisis || isAnyOverlayPauseOpen()) return;
  const activeCount = Object.keys(state.activeByCam).length;
  const kind = state.spatialCycleIdx % 4;
  state.spatialCycleIdx += 1;

  if (kind === 0 && typeof audio.playSpatialWindowTap === "function") {
    audio.playSpatialWindowTap(WINDOW_YAW);
  } else if (kind === 1 && typeof audio.playSpatialWhisper === "function") {
    // Whisper creeps behind whichever shoulder is behind the player!
    const behindAzimuth = normYaw(state.yaw + (state.rng() < 0.5 ? 135 : 225));
    audio.playSpatialWhisper(behindAzimuth);
  } else if (kind === 2 && typeof audio.playSpatialDoorKnock === "function") {
    audio.playSpatialDoorKnock(DOOR_YAW);
    state.doorRattle = Math.max(state.doorRattle, 0.9);
  } else if (activeCount >= 1 && typeof audio.playSpatialCeilingSteps === "function") {
    audio.playSpatialCeilingSteps(normYaw(state.yaw + 35));
  } else if (typeof audio.playSpatialWindowTap === "function") {
    audio.playSpatialWindowTap(WINDOW_YAW);
  }
}

function syncCameraMicAudio() {
  if (
    state.phase === "playing" &&
    state.viewMode === "monitor" &&
    !state.crisis &&
    !isAnyOverlayPauseOpen()
  ) {
    const active = state.activeByCam[state.currentCamId];
    const anom = active ? ANOMALY_BY_ID[active.anomalyId] : null;
    audio.setCameraMicCue(anom && anom.audioCue ? anom.audioCue : null);
  } else {
    audio.setCameraMicCue(null);
  }
}

function cancelSpotHold() {
  if (!state.spotHold) return;
  state.spotHold = null;
  audio.stopSpotHold();
}

function isRulesModalOpen() {
  return !el("overlay-rules").classList.contains("hidden");
}

function isSettingsModalOpen() {
  return !el("overlay-settings").classList.contains("hidden");
}

function isCompendiumModalOpen() {
  return !el("overlay-compendium").classList.contains("hidden");
}

function isStoryModalOpen() {
  return !el("overlay-story-video").classList.contains("hidden");
}

function isAnyOverlayPauseOpen() {
  return isRulesModalOpen() || isSettingsModalOpen() || isCompendiumModalOpen() || isStoryModalOpen();
}

function openRulesModal() {
  audio.unlock();
  stopPrayer();
  cancelSpotHold();
  audio.playPaperRustle(true);
  el("overlay-rules").classList.remove("hidden");
  syncCameraMicAudio();
}

function closeRulesModal() {
  if (!isRulesModalOpen()) return;
  audio.playPaperRustle(false);
  el("overlay-rules").classList.add("hidden");
  syncCameraMicAudio();
}

function toggleRulesModal() {
  if (isRulesModalOpen()) closeRulesModal();
  else openRulesModal();
}

function openSettingsModal() {
  audio.unlock();
  stopPrayer();
  cancelSpotHold();
  syncAudioSlidersUI();
  syncFovUI();
  syncFullscreenButton();
  el("overlay-settings").classList.remove("hidden");
  syncCameraMicAudio();
}

function closeSettingsModal() {
  if (!isSettingsModalOpen()) return;
  el("overlay-settings").classList.add("hidden");
  syncCameraMicAudio();
}

function toggleSettingsModal() {
  if (isSettingsModalOpen()) closeSettingsModal();
  else openSettingsModal();
}

function showHomeShiftSelector(open) {
  state.homeModesOpen = Boolean(open);
  el("home-menu-main").classList.toggle("hidden", state.homeModesOpen);
  el("home-menu-modes").classList.toggle("hidden", !state.homeModesOpen);
}

function syncHomeBackgroundMedia(active) {
  const bgVid = el("home-bg-video");
  if (!bgVid) return;
  if (active) {
    if (bgVid.paused) bgVid.play().catch(() => {});
  } else if (!bgVid.paused) {
    bgVid.pause();
  }
}

// Return cleanly to Title / Main Menu ("หน้าหลักของเกม") — clearing any end/jumpscare modals!
function returnToMainMenu(deathBannerText = "") {
  stopPrayer(false);
  cancelSpotHold();
  closeRulesModal();
  closeSettingsModal();
  closeCompendiumModal();
  stopJumpscareVideoLayer();
  stopStoryVideoOverlay(false);

  state.phase = "title";
  state.viewMode = "booth";
  state.crisis = null;
  state.jumpscare = null;
  state.activeByCam = {};
  showHomeShiftSelector(false);
  audio.setCameraMicCue(null);
  audio.setBossHeartbeat(false);
  if (audio.unlocked) audio.setMusicState("title");

  el("overlay-end").classList.add("hidden");
  el("overlay-intro").classList.add("hidden");
  el("overlay-loading").classList.add("hidden");

  const banner = el("title-last-death");
  if (deathBannerText) {
    banner.textContent = deathBannerText;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
  el("overlay-title").classList.remove("hidden");
  syncHomeBackgroundMedia(true);
  syncCompendiumCountsUI();
  syncHUD();
}

// ============================================================================
// GOOGLE FLOW CINEMATIC STORY INTRO VIDEO
// ============================================================================
function openStoryVideoOverlay(nextModeKey = null) {
  audio.unlock();
  state.pendingModeAfterStory = nextModeKey;
  state.phase = "story";
  state.storyPlayedOnce = true;

  el("overlay-title").classList.add("hidden");
  el("overlay-end").classList.add("hidden");
  el("overlay-story-video").classList.remove("hidden");

  const dict = I18N[state.lang];
  el("story-caption-kicker").textContent = dict.storyKicker;
  el("story-caption-text").textContent = dict.storyCaptions[0];
  el("btn-skip-story-video").textContent = nextModeKey ? dict.storySkipShift : dict.storySkipMenu;

  const vid = el("story-video-el");
  vid.currentTime = 0;
  vid.muted = audio.muted;
  vid.volume = Math.min(1, Math.max(0, 0.88 * (audio.getVolumes().master ?? 0.85)));
  vid.play().catch(() => {});
  audio.setMusicState("title");
}

function stopStoryVideoOverlay(proceedNext = true) {
  const vid = el("story-video-el");
  if (vid) vid.pause();
  el("overlay-story-video").classList.add("hidden");
  const nextMode = state.pendingModeAfterStory;
  state.pendingModeAfterStory = null;
  if (!proceedNext) return;
  if (nextMode) {
    prepareShiftIntro(nextMode, true);
  } else {
    returnToMainMenu();
  }
}

el("story-video-el").addEventListener("timeupdate", () => {
  const vid = el("story-video-el");
  const captions = I18N[state.lang].storyCaptions;
  const dur = vid.duration || 8;
  const idx = Math.min(captions.length - 1, Math.floor((vid.currentTime / dur) * captions.length));
  el("story-caption-text").textContent = captions[idx];
});

el("story-video-el").addEventListener("ended", () => {
  if (state.phase === "story") stopStoryVideoOverlay(true);
});

// ============================================================================
// ANOMALY COMPENDIUM ("แฟ้มคดีผีซอย 13")
// ============================================================================
function renderCompendiumUI() {
  const dict = I18N[state.lang];
  const unlockedTotal = getUnlockedCount();
  el("compendium-title").textContent = dict.compTitle;
  el("compendium-progress").textContent = dict.compProgress(
    unlockedTotal,
    ANOMALIES.length,
    state.compendium.shiftsWon
  );
  el("btn-close-compendium").textContent = dict.closeTxt;

  const filterWrap = el("compendium-filters");
  filterWrap.innerHTML = "";
  const tabs = [
    { id: "all", label: dict.compAllFilter(ANOMALIES.length) },
    ...CAMERAS.map((c) => {
      const camAnoms = ANOMALIES.filter((a) => a.cameraId === c.id);
      const camUnlocked = camAnoms.filter((a) => isAnomalyUnlocked(a.id)).length;
      return { id: c.id, label: `${c.code} (${camUnlocked}/${camAnoms.length})` };
    }),
  ];
  tabs.forEach((tab) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `comp-filter-btn${state.compendiumFilter === tab.id ? " active" : ""}`;
    b.textContent = tab.label;
    b.addEventListener("click", () => {
      state.compendiumFilter = tab.id;
      const filtered = ANOMALIES.filter((a) => tab.id === "all" || a.cameraId === tab.id);
      if (filtered.length && !filtered.some((a) => a.id === state.compendiumSelectedId)) {
        state.compendiumSelectedId = filtered[0].id;
      }
      renderCompendiumUI();
    });
    filterWrap.appendChild(b);
  });

  const filteredList = ANOMALIES.filter(
    (a) => state.compendiumFilter === "all" || a.cameraId === state.compendiumFilter
  );
  const grid = el("compendium-grid");
  grid.innerHTML = "";

  filteredList.forEach((anom) => {
    const unlocked = isAnomalyUnlocked(anom.id);
    const cam = CAMERA_BY_ID[anom.cameraId];
    const card = document.createElement("button");
    card.type = "button";
    card.className = `comp-item${unlocked ? "" : " locked"}${anom.id === state.compendiumSelectedId ? " selected" : ""}`;

    const thumbWrap = document.createElement("div");
    thumbWrap.className = "comp-thumb-wrap";
    if (unlocked) {
      const cnv = document.createElement("canvas");
      cnv.width = 240;
      cnv.height = 135;
      renderer.renderAnomalyEvidenceToCanvas(cnv, anom, state.lang);
      thumbWrap.appendChild(cnv);
    } else {
      const mask = document.createElement("div");
      mask.className = "comp-thumb-locked";
      mask.innerHTML = `<span>???</span><span>${cam.code}</span>`;
      thumbWrap.appendChild(mask);
    }

    const tagRow = document.createElement("div");
    tagRow.className = "comp-tag-row";
    const badgeHtml = anom.isBoss
      ? `<span class="comp-pill-boss">BOSS</span>`
      : anom.irOnly
        ? `<span class="comp-pill-ir">IR [N]</span>`
        : `<span>${CATEGORY_BY_ID[anom.category]?.[state.lang] || anom.category}</span>`;
    tagRow.innerHTML = `<span>${cam.code}</span>${badgeHtml}`;

    const titleDiv = document.createElement("div");
    titleDiv.className = "comp-item-title";
    titleDiv.textContent = unlocked
      ? (state.lang === "en" ? anom.en : anom.th)
      : dict.compLockedName;

    card.appendChild(thumbWrap);
    card.appendChild(tagRow);
    card.appendChild(titleDiv);
    card.addEventListener("click", () => {
      state.compendiumSelectedId = anom.id;
      renderCompendiumUI();
    });
    grid.appendChild(card);
  });

  const sel = ANOMALY_BY_ID[state.compendiumSelectedId] || filteredList[0] || ANOMALIES[0];
  const selUnlocked = isAnomalyUnlocked(sel.id);
  const selCam = CAMERA_BY_ID[sel.cameraId];
  const selCat = CATEGORY_BY_ID[sel.category];
  const previewCanvas = el("compendium-preview-canvas");
  const lockedMask = el("compendium-locked-mask");

  if (selUnlocked) {
    lockedMask.classList.add("hidden");
    renderer.renderAnomalyEvidenceToCanvas(previewCanvas, sel, state.lang);
    el("compendium-detail-meta").textContent =
      `${selCam.code} • ${state.lang === "en" ? selCam.en : selCam.th} • ${selCat ? (state.lang === "en" ? selCat.en : selCat.th) : ""}`;
    el("compendium-detail-name").textContent = state.lang === "en" ? sel.en : sel.th;
    el("compendium-detail-lore").textContent = state.lang === "en" ? sel.loreEn : sel.loreTh;
    const clearN = state.compendiumDemoPreview ? Math.max(1, state.compendium.counts[sel.id] || 1) : (state.compendium.counts[sel.id] || 1);
    el("compendium-detail-count").textContent = dict.compClearedCount(clearN);
  } else {
    const pctx = previewCanvas.getContext("2d");
    pctx.fillStyle = "#080b0a";
    pctx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
    el("compendium-locked-badge").textContent = dict.compLockedBadge;
    lockedMask.classList.remove("hidden");
    el("compendium-detail-meta").textContent = `${selCam.code} • ${state.lang === "en" ? selCam.en : selCam.th}`;
    el("compendium-detail-name").textContent = dict.compLockedName;
    el("compendium-detail-lore").textContent = dict.compLockedLore(selCam.code, Boolean(sel.irOnly));
    el("compendium-detail-count").textContent = dict.compLockedCount;
  }
}

function openCompendiumModal(fromEndScreen = false) {
  audio.unlock();
  stopPrayer();
  cancelSpotHold();
  // Ensure #overlay-end NEVER lingers stuck behind #overlay-compendium!
  if (fromEndScreen || !el("overlay-end").classList.contains("hidden")) {
    el("overlay-end").classList.add("hidden");
    state.phase = "title";
    el("overlay-title").classList.remove("hidden");
  }
  audio.playPaperRustle(true);
  if (!isAnomalyUnlocked(state.compendiumSelectedId)) {
    const firstUnl = ANOMALIES.find((a) => isAnomalyUnlocked(a.id));
    if (firstUnl) state.compendiumSelectedId = firstUnl.id;
  }
  renderCompendiumUI();
  el("overlay-compendium").classList.remove("hidden");
  syncCameraMicAudio();
}

function closeCompendiumModal() {
  if (!isCompendiumModalOpen()) return;
  audio.playPaperRustle(false);
  el("overlay-compendium").classList.add("hidden");
  syncCameraMicAudio();
}

function toggleCompendiumModal() {
  if (isCompendiumModalOpen()) closeCompendiumModal();
  else openCompendiumModal();
}

function toggleFullscreen() {
  const doc = document;
  const root = doc.documentElement;
  if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
    const req = root.requestFullscreen || root.webkitRequestFullscreen;
    if (req) req.call(root).catch(() => {});
  } else {
    const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
    if (exit) exit.call(doc).catch(() => {});
  }
}

function syncFullscreenButton() {
  const btn = el("btn-fullscreen");
  if (!btn) return;
  const supported = Boolean(
    document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen
  );
  if (!supported) {
    btn.classList.add("hidden");
    return;
  }
  const isFull = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  btn.textContent = isFull ? I18N[state.lang].fullExit : I18N[state.lang].fullEnter;
  btn.classList.toggle("active", isFull);
}

function updateMusicStatusUI() {
  const status = audio.getTrackStatus();
  const isEn = state.lang === "en";
  const defaults = {
    title: isEn ? "Using built-in Thai Saw U / Ching synth" : "ใช้เสียงซออู้/ฉิ่งในตัว",
    ambient: isEn ? "Using built-in Thai Saw U / Ching synth" : "ใช้เสียงซออู้/ฉิ่งในตัว",
    boss: isEn ? "Using built-in Ranat Ek / Taphon synth" : "ใช้เสียงระนาดเอก/ตะโพนในตัว",
  };
  ["title", "ambient", "boss"].forEach((slot) => {
    const label = status[slot];
    const node = el(`status-slot-${slot}`);
    if (!node) return;
    if (label) {
      node.textContent = isEn ? `Custom: ${label}` : `ไฟล์ Music Flow: ${label}`;
      node.style.color = "#e6b85c";
    } else {
      node.textContent = defaults[slot];
      node.style.color = "";
    }
  });
}

function openMusicModal() {
  audio.unlock();
  cancelSpotHold();
  updateMusicStatusUI();
  el("overlay-music").classList.remove("hidden");
}

function closeMusicModal() {
  el("overlay-music").classList.add("hidden");
  if (state.phase === "title" || state.phase === "intro" || state.phase === "story") audio.setMusicState("title");
  else if (state.phase === "playing") audio.setMusicState(audio.bossActive || state.crisis ? "boss" : "ambient");
  else audio.setMusicState("stop");
}

function buildStaticControls() {
  const strip = el("cam-strip");
  strip.innerHTML = "";
  CAMERAS.forEach((cam) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cam-btn";
    btn.dataset.camId = cam.id;
    btn.innerHTML = `
      <span class="cam-btn-top"><span>${cam.code}</span><span class="hw-led"></span></span>
      <span class="cam-btn-sub">${state.lang === "en" ? cam.en : cam.th}</span>
    `;
    btn.addEventListener("click", () => switchCamera(cam.id));
    strip.appendChild(btn);
  });
}

function syncCompendiumCountsUI() {
  const dict = I18N[state.lang];
  const unl = getUnlockedCount();
  const tot = ANOMALIES.length;
  const navComp = el("lbl-nav-comp");
  if (navComp) navComp.textContent = dict.openCompendiumBtn(unl, tot);
  el("btn-compendium-hud").textContent = dict.compendiumHud(unl, tot);
  const careerStrip = el("home-career-strip");
  if (careerStrip) {
    careerStrip.innerHTML = dict.careerChipsHtml(
      state.compendium.shiftsWon,
      state.compendium.maniacWon,
      unl,
      tot
    );
  }
}

function applyLanguage() {
  const dict = I18N[state.lang];
  el("loading-title").textContent = dict.brandTitle;
  el("loading-sub").textContent = dict.loadingSub;
  el("title-heading").textContent = dict.brandTitle;
  el("title-sub").textContent = dict.titleSub;
  el("home-loc-stamp").textContent = dict.homeLocStamp;
  el("home-kicker").textContent = dict.homeKicker;
  el("lbl-nav-play").textContent = dict.navPlayTitle;
  el("sub-nav-play").textContent = dict.navPlaySub;
  el("sub-nav-comp").textContent = dict.navCompSub;
  el("lbl-nav-story").textContent = dict.watchStoryBtn;
  el("sub-nav-story").textContent = dict.navStorySub;
  el("lbl-nav-howto").textContent = dict.navHowtoTitle;
  el("sub-nav-howto").textContent = dict.navHowtoSub;
  el("lbl-nav-settings").textContent = dict.navSettingsTitle;
  el("sub-nav-settings").textContent = dict.navSettingsSub;
  el("btn-back-home-menu").textContent = dict.backHomeBtn;
  el("lbl-select-mode-heading").textContent = dict.selectModeHeading;
  el("lbl-home-dvr").textContent = dict.homeDvrTitle;
  el("lbl-home-dvr-hint").textContent = dict.homeDvrHint;
  el("btn-quit-to-home").textContent = dict.quitToHomeBtn;

  el("hud-mode-badge").textContent = dict.maniacBadge;
  el("lbl-corner-settings").textContent = dict.cornerSettings;
  el("lbl-title-settings").textContent = dict.cornerSettings;
  el("lbl-chant-title").textContent = dict.chantBtn;
  el("btn-exit-monitor").textContent = dict.exitMonitor;
  el("monitor-hint").textContent = dict.monitorHint;
  el("lbl-manual-move").textContent = dict.manualBoothHint;
  el("lbl-ir").textContent = dict.irLabel;
  el("lbl-rules").textContent = dict.rulesBtnLabel;

  el("briefing-rules").innerHTML = dict.rules.map((r) => `<li>${r}</li>`).join("");
  el("btn-start-quick").textContent = dict.startQuick;
  el("btn-start-std").textContent = dict.startStd;
  el("btn-start-maniac").textContent = dict.startManiac;
  el("lbl-shift-seed").textContent = dict.seedLabel;
  el("input-shift-seed").placeholder = dict.seedPlaceholder;

  el("btn-end-home").textContent = dict.endHomeBtn;
  el("btn-replay-quick").textContent = dict.replayQuick;
  el("btn-replay-maniac").textContent = dict.replayManiac;
  el("btn-end-compendium").textContent = dict.endOpenCompendium;
  el("title-foot").textContent = dict.foot;
  el("end-log-title").textContent = dict.endLogTitle;
  el("patrol-toast").textContent = dict.patrolTip;

  el("intro-kicker").textContent = dict.introKicker;
  el("intro-heading").textContent = dict.introHeading;
  el("intro-body").innerHTML = dict.introParagraphs.map((p) => `<p>${p}</p>`).join("");
  el("intro-note-warn").textContent = dict.introWarn;
  el("intro-sig").textContent = dict.introSig;
  el("btn-begin-shift").textContent = dict.introBeginBtn;

  el("wall-rules-kicker").textContent = dict.wallRulesKicker;
  el("wall-rules-heading").textContent = dict.wallRulesHeading;
  el("wall-rules-list").innerHTML = dict.wallRulesItems.map((item) => `<li>${item}</li>`).join("");
  el("wall-rules-scrawl").textContent = dict.wallRulesScrawl;
  el("wall-rules-sig").textContent = dict.wallRulesSig;
  el("btn-close-rules").textContent = dict.wallRulesClose;

  el("settings-title").textContent = dict.settingsTitle;
  el("settings-sub").textContent = dict.settingsSub;
  el("lbl-vol-master").textContent = dict.volMaster;
  el("lbl-vol-bgm").textContent = dict.volBgm;
  el("lbl-vol-sfx").textContent = dict.volSfx;
  el("lbl-vol-radio").textContent = dict.volRadio;
  el("lbl-settings-fov").textContent = dict.settingsFov;
  el("btn-settings-music").textContent = dict.settingsMusicBtn;
  el("btn-settings-reset-fov").textContent = dict.resetFovBtn;
  el("btn-close-settings").textContent = dict.settingsDoneBtn;
  el("btn-close-settings-top").textContent = dict.closeTxt;
  el("btn-lang").textContent = dict.langStateBtn;
  el("btn-mute").textContent = audio.muted ? dict.muteStateOff : dict.muteStateOn;
  el("btn-mute").classList.toggle("active", !audio.muted);
  el("btn-lang-modal").textContent = state.lang === "th" ? "EN" : "ไทย";

  syncCompendiumCountsUI();
  if (isCompendiumModalOpen()) renderCompendiumUI();
  buildStaticControls();
  updateMusicStatusUI();
  syncFullscreenButton();
  syncHUD();
}

function toggleLanguage() {
  state.lang = state.lang === "th" ? "en" : "th";
  applyLanguage();
}

function enterMonitor() {
  if (state.phase !== "playing" || state.crisis || state.viewMode === "monitor") return;
  if (state.zoomTransition === "entering") return;
  audio.unlock();
  stopPrayer();
  cancelSpotHold();
  closeRulesModal();
  state.cameraViewSec = 0;
  if (isReducedMotion()) {
    state.viewMode = "monitor";
    state.monitorZoom = 0;
    state.zoomTransition = null;
    state.pitch = 0;
    state.staticBurst = 0.22;
    audio.playCamSwitch();
    syncCameraMicAudio();
    syncHUD();
    return;
  }
  state.zoomTransition = "entering";
  state.targetYaw = 0;
  state.targetPitch = 0;
  audio.playMonitorZoom(true);
  syncHUD();
}

function exitMonitor() {
  if (state.viewMode === "booth" && state.zoomTransition !== "entering") return;
  cancelSpotHold();
  state.viewMode = "booth";
  state.referenceHeld = false;
  audio.setCameraMicCue(null);
  if (isReducedMotion()) {
    state.monitorZoom = 0;
    state.zoomTransition = null;
  } else {
    state.monitorZoom = 1.0;
    state.zoomTransition = "exiting";
  }
  audio.playMonitorZoom(false);
  syncHUD();
}

function switchCamera(camId) {
  audio.unlock();
  if (state.viewMode !== "monitor") return;
  if (state.currentCamId === camId && state.staticBurst <= 0) return;
  cancelSpotHold();
  state.currentCamId = camId;
  state.cameraViewSec = 0;
  state.staticBurst = 0.24;
  audio.playCamSwitch();
  syncCameraMicAudio();
  syncHUD();
}

function cycleCamera(delta) {
  if (state.viewMode !== "monitor") return;
  const idx = CAMERAS.findIndex((c) => c.id === state.currentCamId);
  const nextIdx = (idx + delta + CAMERAS.length) % CAMERAS.length;
  switchCamera(CAMERAS[nextIdx].id);
}

function toggleIR() {
  audio.unlock();
  state.irMode = !state.irMode;
  audio.playIRToggle(state.irMode);
  syncHUD();
}

function toggleMute() {
  audio.unlock();
  audio.toggleMute();
  if (audio.muted) {
    audio.stopPrayerChant(false);
    audio.stopSpotHold();
    audio.setCameraMicCue(null);
  } else {
    syncCameraMicAudio();
  }
  const dict = I18N[state.lang];
  el("btn-mute").textContent = audio.muted ? dict.muteStateOff : dict.muteStateOn;
  el("btn-mute").classList.toggle("active", !audio.muted);
  syncHUD();
}

function startPrayer() {
  if (state.phase !== "playing" || state.viewMode !== "booth" || state.zoomTransition) return;
  if (state.prayerCharges <= 0) return;
  if (Math.abs(angleDiff(state.yaw, 180)) > 36) {
    showFeedback(I18N[state.lang].turnToAltarHint, "err");
    return;
  }
  if (state.isPraying) return;
  audio.unlock();
  state.targetPitch = 0;
  state.isPraying = true;
  audio.startPrayerChant();
  updateTouchActionUI();
}

function stopPrayer(completed = false) {
  if (!state.isPraying) return;
  state.isPraying = false;
  state.prayerProgress = 0;
  audio.stopPrayerChant(completed);
  updateTouchActionUI();
}

function completePrayer() {
  stopPrayer(true);
  state.prayButtonHeld = false;
  state.prayerCharges = Math.max(0, state.prayerCharges - 1);
  state.chantsUsed += 1;
  state.chantFlash = 1.0;
  if (state.crisis && state.crisis.reason === "mistake") {
    state.mistakeCount = Math.max(0, state.maxMistakes - 1);
  }
  state.crisis = null;
  state.doorRattle = 0;
  audio.playSacredChant();
  if (el("overlay-music").classList.contains("hidden")) {
    const anyBossLeft = Object.values(state.activeByCam).some((e) => ANOMALY_BY_ID[e.anomalyId]?.isBoss);
    audio.setMusicState(anyBossLeft ? "boss" : "ambient");
  }

  const camIds = Object.keys(state.activeByCam);
  const bossIds = camIds.filter((cid) => ANOMALY_BY_ID[state.activeByCam[cid].anomalyId].isBoss);
  const otherIds = camIds.filter((cid) => !bossIds.includes(cid));
  let cleared = 0;
  [...bossIds, ...otherIds.slice(0, 2)].forEach((cid) => {
    const aid = state.activeByCam[cid].anomalyId;
    markHistoryCleared(aid);
    recordCompendiumClear(aid);
    delete state.activeByCam[cid];
    state.resolvedCount += 1;
    cleared += 1;
  });
  syncCompendiumCountsUI();

  if (Object.keys(state.activeByCam).length < 3) {
    state.threeThreatWarned = false;
  }

  state.nextSpawnTimer = Math.max(state.nextSpawnTimer, 9.5);
  if (cleared > 0) showFeedback(I18N[state.lang].flashPraySave(cleared), "ok");
  syncHUD();
}

function triggerBreachCrisis(reason, bossAnomaly = null) {
  if (state.crisis || state.phase !== "playing") return;
  cancelSpotHold();
  audio.setCameraMicCue(null);
  if (state.prayerCharges <= 0) {
    endShift(false, reason, bossAnomaly);
    return;
  }
  closeRulesModal();
  closeSettingsModal();
  closeCompendiumModal();
  state.viewMode = "booth";
  state.monitorZoom = 0;
  state.zoomTransition = null;
  state.pitch = Math.min(state.pitch, 12);
  state.referenceHeld = false;
  state.crisis = {
    remainingSec: CRISIS_DURATION_SEC,
    reason,
    bossAnomaly,
  };
  state.powerFlicker = 0.72;
  state.doorRattle = 2.4;
  audio.playCrisisAlarm();
  if (typeof audio.playSpatialDoorKnock === "function") audio.playSpatialDoorKnock(DOOR_YAW);
  audio.setMusicState("boss");
  setTimeout(() => {
    if (state.phase === "playing" && state.crisis && !audio.radioPlaying) {
      const ghostVariant = bossAnomaly && bossAnomaly.killerGender === "male" ? 1 : 2;
      triggerDoorGhost(ghostVariant, 2.2);
    }
  }, 950);
  syncHUD();
}

function requestShiftStart(modeKey) {
  audio.unlock();
  el("title-last-death").classList.add("hidden");
  if (!state.storyPlayedOnce) {
    openStoryVideoOverlay(modeKey);
    return;
  }
  prepareShiftIntro(modeKey, true);
}

function prepareShiftIntro(modeKey, skipStory = false) {
  audio.unlock();
  if (!skipStory && !state.storyPlayedOnce) {
    openStoryVideoOverlay(modeKey);
    return;
  }
  stopPrayer(false);
  cancelSpotHold();
  closeRulesModal();
  closeSettingsModal();
  closeCompendiumModal();
  stopJumpscareVideoLayer();

  const cfg = MODES[modeKey] || MODES.quick;
  const rawSeed = (el("input-shift-seed")?.value || "").trim().toUpperCase();
  state.shiftSeed = rawSeed;
  state.rng = createSeededRng(rawSeed);
  state.modeKey = modeKey;
  state.maxMistakes = cfg.maxMistakes;
  state.maxCandles = cfg.candles;

  state.phase = "intro";
  state.viewMode = "booth";
  state.yaw = 0;
  state.pitch = 0;
  state.targetYaw = null;
  state.targetPitch = null;
  state.monitorZoom = 0;
  state.zoomTransition = null;
  state.prayButtonHeld = false;
  state.spotResultFlash = null;
  state.rgbClearBurst = 0;
  state.residualFlash = null;
  state.mimicEchoUsed = false;
  state.newlyUnlockedThisShift = 0;
  state.wrongRecoveredTimer = 0;
  state.currentCamId = "cam01";
  state.cameraViewSec = 0;
  state.irMode = false;
  state.elapsedSec = 0;
  state.staticBurst = 0.2;
  state.chantFlash = 0;
  state.powerFlicker = 0;
  state.doorRattle = 0;
  state.nextSpawnTimer = cfg.safeWindowSec;
  state.nextSpatialSfxTimer = 9.0;
  state.activeByCam = {};
  state.history = [];
  state.resolvedCount = 0;
  state.mistakeCount = 0;
  state.totalMistakes = 0;
  state.prayerCharges = cfg.candles;
  state.chantsUsed = 0;
  state.prayerProgress = 0;
  state.crisis = null;
  state.binderBatterySec = BINDER_BATTERY_MAX_SEC;
  state.referenceHeld = false;
  state.knockTriggered = false;
  state.threeThreatWarned = false;
  state.bossRadioPlayed = false;
  state.jumpscare = null;
  state.radioToastTimer = 0;
  state.doorToastTimer = 0;

  el("overlay-loading").classList.add("hidden");
  el("overlay-title").classList.add("hidden");
  syncHomeBackgroundMedia(false);
  el("overlay-story-video").classList.add("hidden");
  el("overlay-end").classList.add("hidden");
  el("overlay-music").classList.add("hidden");
  el("feedback-flash").classList.add("hidden");
  el("radio-toast").classList.add("hidden");
  el("door-toast").classList.add("hidden");
  el("overlay-intro").classList.remove("hidden");

  audio.setCameraMicCue(null);
  audio.setBossHeartbeat(false);
  audio.playPaperRustle(true);
  syncHUD();
}

function beginActiveShiftFromIntro() {
  if (state.phase !== "intro") return;
  audio.unlock();
  audio.playPaperRustle(false);
  el("overlay-intro").classList.add("hidden");
  state.phase = "playing";
  audio.setMusicState("ambient");
  audio.playCamSwitch();
  setTimeout(() => {
    if (state.phase === "playing") showRadioCall("intro");
  }, 850);
  syncHUD();
}

function pickNextAnomaly() {
  const freeCams = CAMERAS.map((c) => c.id).filter((id) => !state.activeByCam[id]);
  if (!freeCams.length) return null;
  const progress = state.elapsedSec / MODES[state.modeKey].durationSec;
  const allowBoss = progress >= 0.20;
  const pool = ANOMALIES.filter((a) => freeCams.includes(a.cameraId) && (allowBoss || !a.isBoss));
  if (!pool.length) return null;
  return pool[Math.floor(state.rng() * pool.length)];
}

function spawnAnomaly(forceNonBoss = false) {
  let chosen = pickNextAnomaly();
  if (forceNonBoss && chosen && chosen.isBoss) {
    const freeCams = CAMERAS.map((c) => c.id).filter((id) => !state.activeByCam[id]);
    const safePool = ANOMALIES.filter((a) => freeCams.includes(a.cameraId) && !a.isBoss);
    if (safePool.length) chosen = safePool[Math.floor(state.rng() * safePool.length)];
  }
  if (!chosen) return;

  state.activeByCam[chosen.cameraId] = {
    anomalyId: chosen.id,
    spawnedAtSec: state.elapsedSec,
    bossRemaining: chosen.isBoss ? BOSS_BREACH_SEC : 0,
  };
  state.history.push({
    anomalyId: chosen.id,
    camId: chosen.cameraId,
    status: "active",
    timeLabel: formatShiftClock(state.elapsedSec, state.modeKey),
  });

  if (state.viewMode === "monitor" && chosen.cameraId === state.currentCamId) {
    state.staticBurst = 0.2;
    state.cameraViewSec = 0;
    syncCameraMicAudio();
  }
  if (chosen.isBoss && !state.bossRadioPlayed) {
    state.bossRadioPlayed = true;
    showRadioCall("boss");
  }

  const activeCount = Object.keys(state.activeByCam).length;
  if (chosen.cameraId === "cam06" && chosen.id !== "c6_glitch_666") {
    if (typeof audio.playSpatialDoorKnock === "function") audio.playSpatialDoorKnock(DOOR_YAW);
    else audio.playDoorKnock();
    const vIdx = chosen.killerGender === "female" ? 0 : 1;
    if (!audio.radioPlaying) triggerDoorGhost(vIdx, 2.0);
  } else if (chosen.cameraId === "cam02" && typeof audio.playSpatialWindowTap === "function") {
    audio.playSpatialWindowTap(WINDOW_YAW);
  } else if (activeCount === 3 && !state.threeThreatWarned) {
    state.threeThreatWarned = true;
    if (!audio.radioPlaying) triggerDoorGhost(2, 1.5);
  }

  if (activeCount >= MAX_ACTIVE_THREATS) {
    triggerBreachCrisis("threat");
  }
  syncHUD();
}

function markHistoryCleared(anomalyId) {
  for (let i = state.history.length - 1; i >= 0; i -= 1) {
    if (state.history[i].anomalyId === anomalyId && state.history[i].status === "active") {
      state.history[i].status = "cleared";
      break;
    }
  }
}

function isSpotInsideAnomaly(anom, normX, normY) {
  if (!anom) return false;
  if (anom.anySpot) return true;
  if (!Array.isArray(anom.hitZones) || anom.hitZones.length === 0) return false;
  return anom.hitZones.some((z) => {
    const dx = (normX - z.x) / Math.max(0.06, z.rx);
    const dy = (normY - z.y) / Math.max(0.06, z.ry);
    return (dx * dx + dy * dy) <= 1.22 || (Math.abs(dx) <= 1.05 && Math.abs(dy) <= 1.05);
  });
}

function completeSpotReport(normX, normY) {
  cancelSpotHold();
  if (state.phase !== "playing" || state.viewMode !== "monitor" || state.crisis) return;

  const active = state.activeByCam[state.currentCamId];
  const anom = active ? ANOMALY_BY_ID[active.anomalyId] : null;
  const dict = I18N[state.lang];

  if (anom && anom.irOnly && !state.irMode && isSpotInsideAnomaly(anom, normX, normY)) {
    state.spotResultFlash = { normX, normY, ok: false, timer: 0.45 };
    audio.playIRToggle(true);
    showFeedback(dict.flashNeedIR, "err");
    return;
  }

  if (anom && isSpotInsideAnomaly(anom, normX, normY)) {
    delete state.activeByCam[state.currentCamId];
    markHistoryCleared(anom.id);
    recordCompendiumClear(anom.id);
    syncCompendiumCountsUI();

    state.resolvedCount += 1;
    state.rgbClearBurst = 0.42;
    state.staticBurst = 0.28;
    state.spotResultFlash = { normX, normY, ok: true, timer: 0.55 };

    if (state.mistakeCount > 0) {
      state.mistakeCount -= 1;
      state.wrongRecoveredTimer = 1.4;
    }
    if (Object.keys(state.activeByCam).length < 3) {
      state.threeThreatWarned = false;
    }

    syncCameraMicAudio();
    audio.playReportSuccess();

    if (
      !state.mimicEchoUsed &&
      !isReducedMotion() &&
      state.resolvedCount >= 2 &&
      !anom.isBoss &&
      (anom.category === "ghost" || anom.category === "intruder")
    ) {
      state.mimicEchoUsed = true;
      setTimeout(() => {
        if (state.phase === "playing" && state.viewMode === "monitor") {
          state.residualFlash = { anomalyId: anom.id, timer: 0.28 };
          audio.playResidualMimicSting();
          showFeedback(dict.flashMimicEcho, "ok");
        }
      }, 240);
    } else {
      const cat = CATEGORY_BY_ID[anom.category];
      const catName = cat ? (state.lang === "en" ? cat.en : cat.th) : anom.category;
      showFeedback(dict.flashOk(catName), "ok");
    }
    syncHUD();
    return;
  }

  state.mistakeCount += 1;
  state.totalMistakes += 1;
  state.spotResultFlash = { normX, normY, ok: false, timer: 0.55 };
  audio.playReportFail();
  showFeedback(dict.flashFail, "err");
  syncHUD();

  if (state.mistakeCount >= state.maxMistakes) {
    triggerBreachCrisis("mistake");
  }
}

function _selectKillerEntity(bossAnomaly) {
  if (bossAnomaly && bossAnomaly.id) {
    return {
      scareId: bossAnomaly.id,
      gender: bossAnomaly.killerGender || "female",
    };
  }
  const activeAnoms = Object.values(state.activeByCam)
    .map((e) => ANOMALY_BY_ID[e.anomalyId])
    .filter(Boolean);

  const entityPick =
    activeAnoms.find((a) => a.isBoss) ||
    activeAnoms.find((a) => a.category === "ghost" && !a.irOnly && a.id !== "c1_wet_footprints") ||
    activeAnoms.find((a) => a.category === "intruder") ||
    activeAnoms.find((a) => a.id === "c5_nangram_neck" || a.id === "c3_kumarn_desk");

  if (entityPick) {
    return {
      scareId: entityPick.id,
      gender: entityPick.killerGender || "female",
    };
  }

  const firstGender = activeAnoms[0]?.killerGender || (state.rng() < 0.5 ? "female" : "male");
  return {
    scareId: firstGender === "male" ? "c2_pret_boss" : "c5_nangram_boss",
    gender: firstGender,
  };
}

function startJumpscareVideoLayer(gender) {
  const layer = el("jumpscare-video-layer");
  const vid = el("jumpscare-video");
  if (!layer || !vid) return;
  const src = gender === "male" ? DEATH_VIDEOS.male : DEATH_VIDEOS.female;
  if (!vid.src.endsWith(src)) vid.src = src;
  vid.muted = audio.muted;
  const vols = audio.getVolumes();
  vid.volume = Math.min(1, Math.max(0, 0.96 * (vols.master ?? 0.85) * (vols.sfx ?? 0.9)));
  layer.classList.remove("hidden");
  vid.playbackRate = 1.18;
  vid.play()
    .then(() => {
      try {
        if (vid.duration > 2.5 && vid.currentTime < 0.8) vid.currentTime = 1.05;
      } catch {
        // Ignore seek race
      }
    })
    .catch(() => {});
}

function stopJumpscareVideoLayer() {
  const layer = el("jumpscare-video-layer");
  const vid = el("jumpscare-video");
  if (vid) vid.pause();
  if (layer) layer.classList.add("hidden");
}

function finishLossAndReturnHome() {
  if (state.phase !== "jumpscare" || !state.jumpscare) return;
  const { reason, bossAnomaly } = state.jumpscare;
  const dict = I18N[state.lang];
  const reasonTxt =
    reason === "boss" && bossAnomaly
      ? dict.loseBossReason(state.lang === "en" ? bossAnomaly.en : bossAnomaly.th)
      : reason === "mistake"
        ? dict.loseMistakeReason
        : dict.loseThreatReason;
  const bannerTxt = dict.loseBannerTitle(reasonTxt, getUnlockedCount(), ANOMALIES.length);
  returnToMainMenu(bannerTxt);
}

el("jumpscare-video").addEventListener("ended", () => {
  if (state.phase === "jumpscare") finishLossAndReturnHome();
});

function endShift(won, reason = "victory", bossAnomaly = null) {
  if (state.phase === "ended" || (!won && state.phase === "jumpscare")) return;
  stopPrayer(false);
  cancelSpotHold();
  closeRulesModal();
  closeSettingsModal();
  closeCompendiumModal();
  audio.setCameraMicCue(null);
  state.prayButtonHeld = false;
  state.crisis = null;
  state.zoomTransition = null;
  state.monitorZoom = 0;
  el("radio-toast").classList.add("hidden");
  el("door-toast").classList.add("hidden");
  audio.setBossHeartbeat(false);

  if (!won) {
    const { scareId, gender } = _selectKillerEntity(bossAnomaly);
    state.phase = "jumpscare";
    state.jumpscare = { anomalyId: scareId, gender, elapsedSec: 0, reason, bossAnomaly };
    audio.setMusicState("stop");
    audio.playJumpscare(gender);
    startJumpscareVideoLayer(gender);
    syncHUD();
    return;
  }

  _showVictoryModal();
}

function _showVictoryModal() {
  state.phase = "ended";
  state.jumpscare = null;
  const dict = I18N[state.lang];
  const card = el("end-card");
  card.className = "end-card victory";

  state.compendium.shiftsWon += 1;
  if (state.modeKey === "maniac") state.compendium.maniacWon += 1;
  saveCompendium(state.compendium);
  syncCompendiumCountsUI();

  audio.setMusicState("title");
  audio.playVictory();
  setTimeout(() => {
    if (state.phase === "ended") showRadioCall("dawn");
  }, 850);

  const rank =
    state.modeKey === "maniac"
      ? dict.rankManiac
      : state.totalMistakes === 0 && state.chantsUsed <= 1
        ? dict.rankTop
        : state.totalMistakes <= 2
          ? dict.rankMid
          : dict.rankLow;
  const seedSuffix = state.shiftSeed ? ` • SEED: ${state.shiftSeed}` : "";
  el("end-badge").textContent = `${dict.winBadge} • ${rank}${seedSuffix}`;
  el("end-heading").textContent = dict.winHeading;
  el("end-summary").textContent = state.lang === "en"
    ? "Sunlight reached Soi 13. You survived the night shift... until you opened the desk drawer."
    : "แสงเช้าสาดเข้าซอย 13 คุณรอดพ้นกะดึกมาได้... จนกระทั่งเปิดลิ้นชักโต๊ะเพื่อเซ็นสมุดออกเวร";

  el("end-twist-kicker").textContent = dict.twistKicker;
  el("end-twist-body").textContent = dict.twistBody;
  el("end-twist-teaser").textContent = dict.twistTeaser;
  el("end-twist-box").classList.remove("hidden");

  const unlTotal = getUnlockedCount();
  const unlockBanner = el("end-unlock-banner");
  unlockBanner.textContent = state.newlyUnlockedThisShift > 0
    ? dict.unlockBannerNew(state.newlyUnlockedThisShift, unlTotal, ANOMALIES.length)
    : dict.unlockBannerStatus(unlTotal, ANOMALIES.length);
  unlockBanner.classList.remove("hidden");

  el("end-stats").innerHTML = `
    <div class="end-stat"><span class="val">${state.resolvedCount}</span><span class="lbl">${dict.statCleared}</span></div>
    <div class="end-stat"><span class="val">${state.totalMistakes}</span><span class="lbl">${dict.statMistakes}</span></div>
    <div class="end-stat"><span class="val">${state.chantsUsed}</span><span class="lbl">${dict.statChants}</span></div>
  `;

  const ul = el("end-anomaly-list");
  ul.innerHTML = "";
  if (state.history.length === 0) {
    const li = document.createElement("li");
    li.textContent = state.lang === "en" ? "No anomalies recorded yet." : "ยังไม่ทันเกิดเหตุการณ์ผิดปกติ";
    ul.appendChild(li);
  } else {
    state.history.forEach((item) => {
      const anom = ANOMALY_BY_ID[item.anomalyId];
      const cam = CAMERA_BY_ID[item.camId];
      const li = document.createElement("li");
      li.className = item.status === "cleared" ? "cleared" : "active";
      const desc = state.lang === "en" ? anom.en : anom.th;
      const tag = item.status === "cleared"
        ? (state.lang === "en" ? "CLEARED" : "แก้แล้ว")
        : (state.lang === "en" ? "ACTIVE" : "ค้างอยู่");
      li.textContent = `[${item.timeLabel}] ${cam.code} • ${desc} (${tag})`;
      ul.appendChild(li);
    });
  }

  el("overlay-end").classList.remove("hidden");
  syncHUD();
}

function updateTouchActionUI() {
  const btn = el("touch-action-btn");
  if (!btn) return;
  if (state.phase !== "playing" || state.viewMode !== "booth" || state.zoomTransition) {
    btn.classList.add("hidden");
    return;
  }
  const dict = I18N[state.lang];
  const dMonitor = Math.abs(angleDiff(state.yaw, 0));
  const dAltar = Math.abs(angleDiff(state.yaw, 180));
  const dRules = Math.abs(angleDiff(state.yaw, POSTER_YAW));

  if (dAltar <= 36 && state.prayerCharges > 0 && state.pitch < 26) {
    btn.dataset.action = "pray";
    btn.textContent = state.isPraying ? dict.touchPrayHolding : dict.touchPray;
    btn.classList.add("pray-mode");
    btn.classList.toggle("holding", state.isPraying);
    btn.classList.remove("hidden");
  } else if (!state.crisis && dMonitor <= 34 && state.pitch < 24) {
    btn.dataset.action = "monitor";
    btn.textContent = dict.touchMonitor;
    btn.classList.remove("pray-mode", "holding");
    btn.classList.remove("hidden");
  } else if (!state.crisis && dRules <= 23 && state.pitch < 28) {
    btn.dataset.action = "rules";
    btn.textContent = dict.touchRules;
    btn.classList.remove("pray-mode", "holding");
    btn.classList.remove("hidden");
  } else {
    btn.dataset.action = "";
    btn.classList.add("hidden");
  }
}

function syncHUD() {
  const dict = I18N[state.lang];
  const inMonitor = state.viewMode === "monitor";
  const onHomeOrLoad = state.phase === "loading" || state.phase === "title";
  document.body.classList.toggle("on-main-menu", onHomeOrLoad);
  document.body.classList.toggle("mode-booth", !inMonitor);
  el("btn-quit-to-home").classList.toggle("hidden", onHomeOrLoad);

  el("shift-clock").textContent = formatShiftClock(state.elapsedSec, state.modeKey);
  el("hud-mode-badge").classList.toggle("hidden", state.modeKey !== "maniac");

  const activeCount = Object.keys(state.activeByCam).length;
  el("threat-count").textContent = `${activeCount}/${MAX_ACTIVE_THREATS}`;
  const bars = el("threat-bars").children;
  for (let i = 0; i < bars.length; i += 1) {
    bars[i].className = "t-bar";
    if (i < activeCount) bars[i].classList.add(activeCount >= 3 ? "danger" : "warn");
  }

  el("chant-charges").textContent = dict.candlesHud(state.prayerCharges, state.maxCandles);
  const wrongNode = el("stat-mistakes");
  wrongNode.textContent = dict.wrongHud(state.mistakeCount, state.maxMistakes);
  wrongNode.classList.toggle("recovered", state.wrongRecoveredTimer > 0);

  el("btn-chant").disabled = state.phase !== "playing" || state.prayerCharges <= 0;

  el("cam-strip").classList.toggle("hidden", !inMonitor);
  el("btn-ref").classList.toggle("hidden", !inMonitor);
  el("btn-ir").classList.toggle("hidden", !inMonitor);
  el("btn-exit-monitor").classList.toggle("hidden", !inMonitor || state.phase !== "playing");
  el("monitor-hint").classList.toggle("hidden", !inMonitor || state.phase !== "playing");
  el("booth-manual-hint").classList.toggle("hidden", inMonitor);

  syncFovUI();
  updateTouchActionUI();

  el("btn-ir").classList.toggle("active", state.irMode);
  el("led-ir").classList.toggle("on", state.irMode);
  const battPct = Math.max(0, Math.round((state.binderBatterySec / BINDER_BATTERY_MAX_SEC) * 100));
  el("lbl-ref").textContent = dict.refLabel(battPct);
  const refActive = inMonitor && state.referenceHeld && state.binderBatterySec > 0 && state.phase === "playing";
  el("btn-ref").classList.toggle("active", refActive);
  el("btn-ref").disabled = state.phase !== "playing" || state.binderBatterySec <= 0;
  el("led-ref").classList.toggle("on", refActive);

  document.querySelectorAll(".cam-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.camId === state.currentCamId);
  });

  const safeWindow = MODES[state.modeKey].safeWindowSec;
  const showPatrol = inMonitor && state.phase === "playing" && state.elapsedSec < safeWindow && activeCount === 0;
  el("patrol-toast").classList.toggle("hidden", !showPatrol);
}

// ============================================================================
// DVR-04 BOOT PRELOADER UPDATE
// ============================================================================
function updateLoadingPhase(nowMs) {
  const dict = I18N[state.lang];
  const { loaded, total, ratio } = renderer.getLoadProgress();
  const elapsedBootSec = (nowMs - state.bootStartMs) / 1000;
  // Minimum 1.25s crisp boot sequence; max 3.2s safety cap so slow networks never stall
  const timeFrac = Math.min(1, elapsedBootSec / 1.25);
  const pct = elapsedBootSec >= 3.2
    ? 100
    : Math.min(100, Math.round(Math.min(timeFrac, 0.18 + ratio * 0.82) * 100));

  el("loading-bar-fill").style.width = `${pct}%`;
  el("loading-pct").textContent = `${pct}%`;
  el("loading-detail").textContent = pct >= 100 ? dict.loadingReady : dict.loadingDetail(loaded, total);

  const stepToLight = Math.min(5, Math.floor((pct / 100) * 6));
  if (stepToLight > state.bootLastStepLit) {
    for (let s = state.bootLastStepLit + 1; s <= stepToLight; s += 1) {
      const node = document.querySelector(`.load-ch[data-step="${s}"]`);
      if (node) {
        node.classList.add("ready");
        const em = node.querySelector(".ch-state");
        if (em) em.textContent = "OK";
      }
      if (typeof audio.playBootTick === "function") audio.playBootTick(s === 5);
    }
    state.bootLastStepLit = stepToLight;
  }

  if (pct >= 100 && elapsedBootSec >= 1.32) {
    state.phase = "title";
    el("overlay-loading").classList.add("hidden");
    el("overlay-title").classList.remove("hidden");
    syncHomeBackgroundMedia(true);
    syncHUD();
  }
}

function tick(nowMs) {
  const dt = Math.min(0.1, Math.max(0.001, (nowMs - state.lastFrameMs) / 1000));
  state.lastFrameMs = nowMs;
  state.tSec += dt;

  if (state.phase === "loading") {
    updateLoadingPhase(nowMs);
  }

  if (state.homeQuadGlitchTimer > 0) {
    state.homeQuadGlitchTimer = Math.max(0, state.homeQuadGlitchTimer - dt);
  }

  // Render live 2×2 Haunted DVR-04 Quad Multiplexer on Full-Screen Main Menu (~14 FPS)
  if (state.phase === "title") {
    if (nowMs - state.homeQuadLastRenderMs >= 70) {
      state.homeQuadLastRenderMs = nowMs;
      const sec = Math.floor(state.tSec) % 60;
      const clkNode = el("home-dvr-clock");
      if (clkNode) clkNode.textContent = `13/08/2547 23:59:${String(sec).padStart(2, "0")}`;
      renderer.renderHomeQuadMonitor(
        el("home-quad-canvas"),
        state.tSec,
        state.lang,
        state.homeQuadGlitchTimer > 0 ? state.homeQuadGlitchSlot : -1
      );
    }
    requestAnimationFrame(tick);
    return;
  }

  state.staticBurst = Math.max(0, state.staticBurst - dt);
  state.rgbClearBurst = Math.max(0, state.rgbClearBurst - dt);
  state.chantFlash = Math.max(0, state.chantFlash - dt * 1.35);
  state.powerFlicker = Math.max(0, state.powerFlicker - dt * 2.1);
  state.doorRattle = Math.max(0, state.doorRattle - dt);

  if (state.residualFlash && state.residualFlash.timer > 0) {
    state.residualFlash.timer = Math.max(0, state.residualFlash.timer - dt);
  }
  if (state.wrongRecoveredTimer > 0) {
    state.wrongRecoveredTimer -= dt;
    if (state.wrongRecoveredTimer <= 0) el("stat-mistakes").classList.remove("recovered");
  }
  if (state.spotResultFlash && state.spotResultFlash.timer > 0) {
    state.spotResultFlash.timer = Math.max(0, state.spotResultFlash.timer - dt);
  }
  if (state.feedbackTimer > 0) {
    state.feedbackTimer -= dt;
    if (state.feedbackTimer <= 0) el("feedback-flash").classList.add("hidden");
  }
  if (state.radioToastTimer > 0) {
    state.radioToastTimer -= dt;
    if (state.radioToastTimer <= 0) el("radio-toast").classList.add("hidden");
  }
  if (state.doorToastTimer > 0) {
    state.doorToastTimer -= dt;
    if (state.doorToastTimer <= 0) el("door-toast").classList.add("hidden");
  }

  // Full-motion Jumpscare Video + fallback Canvas Jumpscare -> Direct Return to Main Menu!
  if (state.phase === "jumpscare" && state.jumpscare) {
    state.jumpscare.elapsedSec += dt;
    const progress = Math.min(1, state.jumpscare.elapsedSec / 1.6);
    renderer.renderJumpscare({
      anomalyId: state.jumpscare.anomalyId,
      progress,
      reducedMotion: isReducedMotion(),
    });
    if (state.jumpscare.elapsedSec >= JUMPSCARE_VIDEO_MAX_SEC) {
      finishLossAndReturnHome();
    }
    requestAnimationFrame(tick);
    return;
  }

  // Smooth CRT Monitor zoom transition
  if (state.zoomTransition === "entering") {
    state.monitorZoom = Math.min(1, state.monitorZoom + dt / MONITOR_ZOOM_SEC);
    if (state.monitorZoom >= 1) {
      state.zoomTransition = null;
      state.monitorZoom = 0;
      state.viewMode = "monitor";
      state.cameraViewSec = 0;
      state.staticBurst = 0.18;
      audio.playCamSwitch();
      syncCameraMicAudio();
      syncHUD();
    }
  } else if (state.zoomTransition === "exiting") {
    state.monitorZoom = Math.max(0, state.monitorZoom - dt / MONITOR_ZOOM_SEC);
    if (state.monitorZoom <= 0) {
      state.zoomTransition = null;
      state.monitorZoom = 0;
      updateTouchActionUI();
    }
  }

  if (state.phase === "playing" && state.viewMode === "monitor" && !isAnyOverlayPauseOpen()) {
    state.cameraViewSec += dt;
  }

  // Spatial Click/Touch-and-Hold progress in Monitor mode
  if (
    state.spotHold &&
    !state.spotHold.frozen &&
    state.phase === "playing" &&
    state.viewMode === "monitor" &&
    !state.crisis &&
    !state.referenceHeld &&
    !isAnyOverlayPauseOpen()
  ) {
    state.spotHold.elapsedSec += dt;
    state.spotHold.progress = Math.min(1, state.spotHold.elapsedSec / SPOT_HOLD_SEC);
    if (state.spotHold.elapsedSec >= 0.09) {
      if (!state.spotHold.soundStarted) {
        state.spotHold.soundStarted = true;
        audio.startSpotHold();
      }
      audio.updateSpotHold(state.spotHold.progress);
    }
    if (state.spotHold.progress >= 1) {
      completeSpotReport(state.spotHold.normX, state.spotHold.normY);
    }
  }

  // Smooth Booth FOV interpolation
  if (Math.abs(state.targetFov - state.fov) > 0.05) {
    state.fov += (state.targetFov - state.fov) * Math.min(1, dt * 14.0);
  } else {
    state.fov = state.targetFov;
  }

  // Manual 2-Axis Booth Movement via Arrow Keys / WASD / Drag
  if (state.phase === "playing" && state.viewMode === "booth" && !isAnyOverlayPauseOpen()) {
    let viewChanged = false;
    const rotLerp = state.comfortMode ? 7.5 : 9.0;
    if (state.targetYaw !== null) {
      const diff = angleDiff(state.targetYaw, state.yaw);
      if (Math.abs(diff) < 0.9) {
        state.yaw = state.targetYaw;
        state.targetYaw = null;
      } else {
        state.yaw = normYaw(state.yaw + diff * Math.min(1, dt * rotLerp));
      }
      viewChanged = true;
    }
    if (state.targetPitch !== null) {
      const pDiff = state.targetPitch - state.pitch;
      if (Math.abs(pDiff) < 0.7) {
        state.pitch = state.targetPitch;
        state.targetPitch = null;
      } else {
        state.pitch = clampPitch(state.pitch + pDiff * Math.min(1, dt * rotLerp));
      }
      viewChanged = true;
    }

    if (state.targetYaw === null && state.targetPitch === null && !state.zoomTransition) {
      const fovSpeedScale = (state.fov / FOV_DEFAULT) * (state.comfortMode ? 0.90 : 1.05);
      let yawSpeed = 0;
      let pitchSpeed = 0;
      if (state.keysHeld.has("a") || state.keysHeld.has("arrowleft")) yawSpeed -= 142 * fovSpeedScale;
      if (state.keysHeld.has("d") || state.keysHeld.has("arrowright")) yawSpeed += 142 * fovSpeedScale;
      if (state.keysHeld.has("w") || state.keysHeld.has("arrowup")) pitchSpeed += 92 * fovSpeedScale;
      if (state.keysHeld.has("s") || state.keysHeld.has("arrowdown")) pitchSpeed -= 92 * fovSpeedScale;

      if (yawSpeed !== 0) {
        state.yaw = normYaw(state.yaw + yawSpeed * dt);
        viewChanged = true;
      }
      if (pitchSpeed !== 0) {
        state.pitch = clampPitch(state.pitch + pitchSpeed * dt);
        viewChanged = true;
      }
    }

    audio.updateListenerYaw(state.yaw);

    if (state.prayButtonHeld && !state.isPraying && Math.abs(angleDiff(state.yaw, 180)) <= 36) {
      startPrayer();
    }

    if (viewChanged) {
      if (state.isPraying && Math.abs(angleDiff(state.yaw, 180)) > 38) stopPrayer(false);
      updateTouchActionUI();
    }

    if (state.isPraying) {
      state.prayerProgress += dt / PRAYER_CHANNEL_SEC;
      if (state.prayerProgress >= 1) completePrayer();
    }
  }

  const pausedCalmly = isAnyOverlayPauseOpen() && !state.crisis;

  if (state.phase === "playing" && !pausedCalmly) {
    state.elapsedSec += dt;
    const mode = MODES[state.modeKey];
    const activeCount = Object.keys(state.activeByCam).length;

    // Periodic 360° Spatial Booth Horror SFX
    state.nextSpatialSfxTimer -= dt;
    if (state.nextSpatialSfxTimer <= 0) {
      fireAmbient360SpatialSfx();
      const baseWait = activeCount >= 2 ? 9.5 : 14.0;
      state.nextSpatialSfxTimer = baseWait + state.rng() * 6.5;
    }

    if (state.crisis) {
      state.crisis.remainingSec -= dt * (state.isPraying ? 0.18 : 1.0);
      if (state.crisis.remainingSec <= 0) {
        endShift(false, state.crisis.reason, state.crisis.bossAnomaly);
        requestAnimationFrame(tick);
        return;
      }
    } else {
      if (!state.knockTriggered && state.elapsedSec >= mode.durationSec * 0.50) {
        state.knockTriggered = true;
        state.powerFlicker = 0.58;
        if (typeof audio.playSpatialDoorKnock === "function") audio.playSpatialDoorKnock(DOOR_YAW);
        else audio.playDoorKnock();
        triggerDoorGhost(0, 2.5);
        setTimeout(() => {
          if (state.phase === "playing" && !state.crisis) {
            showRadioCall("03am");
          }
        }, 5200);
      }

      state.nextSpawnTimer -= dt;
      if (state.nextSpawnTimer <= 0) {
        spawnAnomaly(false);
        state.nextSpawnTimer = mode.spawnMinSec + state.rng() * (mode.spawnMaxSec - mode.spawnMinSec);
      }

      let anyBoss = false;
      for (const cid of Object.keys(state.activeByCam)) {
        const entry = state.activeByCam[cid];
        const anom = ANOMALY_BY_ID[entry.anomalyId];
        if (anom.isBoss) {
          anyBoss = true;
          entry.bossRemaining -= dt;
          if (entry.bossRemaining <= 0) {
            triggerBreachCrisis("boss", anom);
            break;
          }
        }
      }
      audio.setBossHeartbeat(anyBoss);
      if (el("overlay-music").classList.contains("hidden") && state.phase === "playing" && !state.crisis) {
        audio.setMusicState(anyBoss ? "boss" : "ambient");
      }
    }

    if (state.referenceHeld && state.viewMode === "monitor" && state.binderBatterySec > 0) {
      state.binderBatterySec = Math.max(0, state.binderBatterySec - dt);
      const pct = Math.max(0, Math.round((state.binderBatterySec / BINDER_BATTERY_MAX_SEC) * 100));
      el("lbl-ref").textContent = I18N[state.lang].refLabel(pct);
      if (state.binderBatterySec <= 0) {
        state.referenceHeld = false;
        syncHUD();
      }
    }

    if (state.phase === "playing" && state.elapsedSec >= mode.durationSec) {
      endShift(true, "victory");
    }

    el("shift-clock").textContent = formatShiftClock(state.elapsedSec, state.modeKey);
    const nowActiveCount = Object.keys(state.activeByCam).length;
    el("patrol-toast").classList.toggle(
      "hidden",
      !(state.viewMode === "monitor" && state.elapsedSec < mode.safeWindowSec && nowActiveCount === 0)
    );
  }

  // Render active view: Un-Stretched 360° Guard Booth vs Full-Screen CCTV Monitor
  const cam = CAMERA_BY_ID[state.currentCamId];
  const activeHere = state.activeByCam[state.currentCamId] || null;
  const anomHere = activeHere ? ANOMALY_BY_ID[activeHere.anomalyId] : null;
  const activeCount = Object.keys(state.activeByCam).length;

  if (state.viewMode === "booth" && state.phase !== "loading") {
    renderer.renderBooth({
      yaw: state.yaw,
      pitchDeg: state.pitch,
      fovDeg: state.fov,
      comfortMode: state.comfortMode,
      currentCamId: state.currentCamId,
      currentAnomalyId: activeHere ? activeHere.anomalyId : null,
      threatCount: activeCount,
      cam06Threat: Boolean(state.activeByCam.cam06),
      prayerCharges: state.prayerCharges,
      isPraying: state.isPraying,
      prayerProgress: state.prayerProgress,
      crisisActive: Boolean(state.crisis),
      crisisRemaining: state.crisis ? state.crisis.remainingSec : 0,
      chantFlash: state.chantFlash,
      monitorZoom: state.monitorZoom,
      radioActive: Boolean(audio.radioPlaying),
      doorRattle: state.doorRattle,
      reducedMotion: isReducedMotion(),
      lang: state.lang,
      t: state.tSec,
      clockText: formatClockWithSec(state.elapsedSec, state.modeKey),
    });
  } else {
    const refView = state.referenceHeld && state.binderBatterySec > 0 && state.phase === "playing";
    renderer.render({
      camera: cam,
      anomalyId: activeHere ? activeHere.anomalyId : null,
      isBoss: Boolean(anomHere && anomHere.isBoss),
      bossRemaining: activeHere ? activeHere.bossRemaining : 0,
      irMode: state.irMode,
      irOnly: Boolean(anomHere && anomHere.irOnly),
      audioCue: anomHere && anomHere.audioCue ? anomHere.audioCue : null,
      viewDurationSec: state.cameraViewSec,
      anomalyAgeSec: activeHere ? Math.max(0, state.elapsedSec - activeHere.spawnedAtSec) : 0,
      residualFlash: state.residualFlash,
      staticBurst: state.staticBurst,
      rgbClearBurst: state.rgbClearBurst,
      spotHold: state.spotHold,
      spotResultFlash: state.spotResultFlash,
      clockText: formatClockWithSec(state.elapsedSec, state.modeKey),
      lang: state.lang,
      t: state.tSec,
      chantFlash: state.chantFlash,
      powerFlicker: state.powerFlicker,
      referenceView: refView,
      binderBattery: (state.binderBatterySec / BINDER_BATTERY_MAX_SEC) * 100,
    });
  }

  requestAnimationFrame(tick);
}

// ============================================================================
// POINTER & KEYBOARD INPUTS
// ============================================================================
canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());
canvas.addEventListener("pointerenter", (ev) => {
  state.lastPointerType = ev.pointerType || "mouse";
  state.pointerOverCanvas = true;
});
canvas.addEventListener("pointerleave", (ev) => {
  if ((ev.pointerType || state.lastPointerType) === "mouse") {
    state.pointerOverCanvas = false;
  }
});
canvas.addEventListener("wheel", (ev) => {
  if (state.viewMode !== "booth") return;
  ev.preventDefault();
  const step = ev.deltaY > 0 ? 5 : -5;
  setBoothFov(state.targetFov + step, false);
}, { passive: false });

canvas.addEventListener("pointermove", (ev) => {
  state.lastPointerType = ev.pointerType || state.lastPointerType;
  const rect = canvas.getBoundingClientRect();
  const normX = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
  const normY = Math.max(0, Math.min(1, (ev.clientY - rect.top) / Math.max(1, rect.height)));
  state.mouseNormX = normX;
  state.mouseNormY = normY;

  if (state.activeTouches.has(ev.pointerId)) {
    state.activeTouches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (state.activeTouches.size >= 2 && state.viewMode === "booth") {
      const pts = [...state.activeTouches.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (state.pinchStartDist > 12 && dist > 12) {
        setBoothFov(state.pinchStartFov * (state.pinchStartDist / dist), true);
      }
      return;
    }
  }

  if (state.spotHold && ev.pointerId === state.spotHold.pointerId) {
    state.spotHold.normX = normX;
    state.spotHold.normY = normY;
    return;
  }

  if (state.isDragging && state.phase === "playing" && state.viewMode === "booth" && !state.zoomTransition) {
    const dx = ev.clientX - state.dragStartX;
    const dy = ev.clientY - state.dragStartY;
    const dist = Math.hypot(dx, dy);
    const moveThreshold = state.isPraying ? 26 : (ev.pointerType === "touch" ? 11 : 5);
    if (dist > moveThreshold) {
      state.dragMoved = true;
      state.targetYaw = null;
      state.targetPitch = null;
      const fovDragScale = (state.fov / FOV_DEFAULT) * (state.comfortMode ? 0.90 : 1.0);
      const panSpanX = (ev.pointerType === "touch" ? 160 : 136) * fovDragScale;
      const panSpanY = (ev.pointerType === "touch" ? 78 : 66) * fovDragScale;
      state.yaw = normYaw(state.dragStartYaw - (dx / Math.max(1, rect.width)) * panSpanX);
      state.pitch = clampPitch(state.dragStartPitch + (dy / Math.max(1, rect.height)) * panSpanY);
      audio.updateListenerYaw(state.yaw);
      if (state.isPraying && Math.abs(angleDiff(state.yaw, 180)) > 38) {
        stopPrayer(false);
      }
      updateTouchActionUI();
    }
  }
});

canvas.addEventListener("pointerdown", (ev) => {
  if (ev.button !== undefined && ev.button !== 0) return;
  state.lastPointerType = ev.pointerType || "mouse";
  if (ev.pointerType === "touch") {
    state.activeTouches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (state.activeTouches.size === 2 && state.viewMode === "booth") {
      const pts = [...state.activeTouches.values()];
      state.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      state.pinchStartFov = state.fov;
      state.isDragging = false;
      stopPrayer(false);
      return;
    }
  }
  if (state.phase !== "playing" || state.zoomTransition || isAnyOverlayPauseOpen()) return;
  audio.unlock();

  const rect = canvas.getBoundingClientRect();
  const normX = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
  const normY = Math.max(0, Math.min(1, (ev.clientY - rect.top) / Math.max(1, rect.height)));

  try {
    canvas.setPointerCapture(ev.pointerId);
  } catch {
    // Ignore synthetic pointers
  }

  if (state.viewMode === "monitor") {
    if (state.crisis || state.referenceHeld) return;
    state.spotHold = {
      pointerId: ev.pointerId,
      normX,
      normY,
      elapsedSec: 0,
      progress: 0,
      soundStarted: false,
    };
    return;
  }

  state.isDragging = true;
  state.dragPointerId = ev.pointerId;
  state.dragMoved = false;
  state.dragStartX = ev.clientX;
  state.dragStartY = ev.clientY;
  state.dragStartYaw = state.yaw;
  state.dragStartPitch = state.pitch;
  state.targetYaw = null;
  state.targetPitch = null;

  if (Math.abs(angleDiff(state.yaw, 180)) <= 36 && state.pitch < 26 && state.prayerCharges > 0) {
    startPrayer();
  }
});

function finishCanvasPointer(ev) {
  if (ev && ev.pointerId !== undefined) {
    state.activeTouches.delete(ev.pointerId);
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch {
      // Ignore
    }
  }
  if (state.spotHold && (!ev || ev.pointerId === undefined || ev.pointerId === state.spotHold.pointerId)) {
    cancelSpotHold();
  }
  if (!state.isDragging) return;
  const wasTap = !state.dragMoved;
  state.isDragging = false;
  state.dragPointerId = null;
  if (!state.prayButtonHeld) {
    stopPrayer(false);
  }
  if (wasTap && state.phase === "playing" && state.viewMode === "booth" && !state.zoomTransition) {
    if (!state.crisis && Math.abs(angleDiff(state.yaw, 0)) <= 34 && state.pitch < 24) {
      enterMonitor();
    } else if (!state.crisis && Math.abs(angleDiff(state.yaw, POSTER_YAW)) <= 23 && state.pitch < 28) {
      openRulesModal();
    }
  }
}

canvas.addEventListener("pointerup", finishCanvasPointer);
canvas.addEventListener("pointercancel", finishCanvasPointer);
window.addEventListener("pointerup", (ev) => {
  if (state.isDragging || state.spotHold) finishCanvasPointer(ev);
});

const touchActionBtn = el("touch-action-btn");
touchActionBtn.addEventListener("contextmenu", (ev) => ev.preventDefault());
touchActionBtn.addEventListener("pointerdown", (ev) => {
  ev.stopPropagation();
  audio.unlock();
  const action = touchActionBtn.dataset.action;
  if (action === "pray") {
    state.prayButtonHeld = true;
    try {
      touchActionBtn.setPointerCapture(ev.pointerId);
    } catch {
      // Ignore
    }
    startPrayer();
  } else if (action === "monitor") {
    enterMonitor();
  } else if (action === "rules") {
    openRulesModal();
  }
});
function releasePrayButtons() {
  if (!state.prayButtonHeld) return;
  state.prayButtonHeld = false;
  stopPrayer(false);
}
touchActionBtn.addEventListener("pointerup", releasePrayButtons);
touchActionBtn.addEventListener("pointercancel", releasePrayButtons);

// Bottom Bar Sacred Chant Button (Requires manually turning to 180° Altar — no teleporting!)
const btnChant = el("btn-chant");
btnChant.addEventListener("contextmenu", (ev) => ev.preventDefault());
btnChant.addEventListener("pointerdown", (ev) => {
  if (state.phase !== "playing" || state.prayerCharges <= 0) return;
  audio.unlock();
  if (state.viewMode === "monitor" || state.zoomTransition === "entering") {
    exitMonitor();
    showFeedback(I18N[state.lang].turnToAltarHint, "err");
    return;
  }
  if (Math.abs(angleDiff(state.yaw, 180)) > 36) {
    showFeedback(I18N[state.lang].turnToAltarHint, "err");
    return;
  }
  state.prayButtonHeld = true;
  try {
    btnChant.setPointerCapture(ev.pointerId);
  } catch {
    // Ignore
  }
  startPrayer();
});
btnChant.addEventListener("pointerup", releasePrayButtons);
btnChant.addEventListener("pointercancel", releasePrayButtons);

function setRefHeld(held) {
  if (held && state.phase === "playing" && state.viewMode === "monitor" && state.binderBatterySec > 0) {
    audio.unlock();
    cancelSpotHold();
    state.referenceHeld = true;
  } else {
    state.referenceHeld = false;
  }
  syncHUD();
}

const btnRef = el("btn-ref");
btnRef.addEventListener("contextmenu", (ev) => ev.preventDefault());
btnRef.addEventListener("pointerdown", () => setRefHeld(true));
btnRef.addEventListener("pointerup", () => setRefHeld(false));
btnRef.addEventListener("pointerleave", (ev) => {
  if (ev.pointerType === "mouse") setRefHeld(false);
});
btnRef.addEventListener("pointercancel", () => setRefHeld(false));

el("btn-exit-monitor").addEventListener("click", exitMonitor);
el("settings-fov-slider").addEventListener("input", (ev) => {
  const sliderVal = Number(ev.target.value);
  const mappedFov = FOV_MIN + FOV_MAX - sliderVal;
  setBoothFov(mappedFov, true);
});
el("btn-settings-reset-fov").addEventListener("click", () => setBoothFov(FOV_DEFAULT, false));
el("btn-settings-comfort").addEventListener("click", toggleComfortMode);

["master", "bgm", "sfx", "radio"].forEach((ch) => {
  const slider = el(`vol-${ch}`);
  slider.addEventListener("input", () => {
    audio.unlock();
    const pct = Number(slider.value);
    el(`val-vol-${ch}`).textContent = `${pct}%`;
    audio.setChannelVolume(ch, pct / 100);
  });
});

el("btn-ir").addEventListener("click", toggleIR);
el("btn-rules").addEventListener("click", toggleRulesModal);
el("btn-close-rules").addEventListener("click", closeRulesModal);
el("overlay-rules").addEventListener("click", (ev) => {
  if (ev.target === el("overlay-rules")) closeRulesModal();
});

el("btn-open-compendium").addEventListener("click", () => openCompendiumModal(false));
el("btn-compendium-hud").addEventListener("click", toggleCompendiumModal);
el("btn-end-compendium").addEventListener("click", () => openCompendiumModal(true));
el("btn-close-compendium").addEventListener("click", closeCompendiumModal);
el("overlay-compendium").addEventListener("click", (ev) => {
  if (ev.target === el("overlay-compendium")) closeCompendiumModal();
});

// Main Menu Navigation & Unified Corner Settings Buttons
el("btn-home-play").addEventListener("click", () => {
  audio.unlock();
  audio.playCamSwitch();
  showHomeShiftSelector(true);
});
el("btn-back-home-menu").addEventListener("click", () => {
  audio.unlock();
  audio.playPaperRustle(false);
  showHomeShiftSelector(false);
});
el("btn-home-howto").addEventListener("click", openRulesModal);
el("btn-home-settings").addEventListener("click", openSettingsModal);
el("btn-quit-to-home").addEventListener("click", () => returnToMainMenu());

el("home-quad-wrap").addEventListener("click", (ev) => {
  audio.unlock();
  audio.playCamSwitch();
  const rect = el("home-quad-wrap").getBoundingClientRect();
  const col = (ev.clientX - rect.left) >= rect.width * 0.5 ? 1 : 0;
  const row = (ev.clientY - rect.top) >= rect.height * 0.5 ? 1 : 0;
  state.homeQuadGlitchSlot = row * 2 + col;
  state.homeQuadGlitchTimer = 0.55;
  renderer.renderHomeQuadMonitor(el("home-quad-canvas"), state.tSec, state.lang, state.homeQuadGlitchSlot);
});

el("btn-corner-settings").addEventListener("click", toggleSettingsModal);
el("btn-open-settings").addEventListener("click", openSettingsModal);
el("btn-close-settings").addEventListener("click", closeSettingsModal);
el("btn-close-settings-top").addEventListener("click", closeSettingsModal);
el("overlay-settings").addEventListener("click", (ev) => {
  if (ev.target === el("overlay-settings")) closeSettingsModal();
});
el("btn-settings-music").addEventListener("click", () => {
  closeSettingsModal();
  openMusicModal();
});

el("btn-fullscreen").addEventListener("click", toggleFullscreen);
document.addEventListener("fullscreenchange", syncFullscreenButton);
document.addEventListener("webkitfullscreenchange", syncFullscreenButton);

el("btn-close-music").addEventListener("click", closeMusicModal);
el("btn-mute").addEventListener("click", toggleMute);
el("btn-lang").addEventListener("click", toggleLanguage);
el("btn-lang-modal").addEventListener("click", toggleLanguage);

// Story Intro, Start Shift & Victory Navigation
el("btn-watch-story").addEventListener("click", () => openStoryVideoOverlay(null));
el("btn-skip-story-video").addEventListener("click", () => stopStoryVideoOverlay(true));

el("btn-start-quick").addEventListener("click", () => requestShiftStart("quick"));
el("btn-start-std").addEventListener("click", () => requestShiftStart("standard"));
el("btn-start-maniac").addEventListener("click", () => requestShiftStart("maniac"));
el("btn-begin-shift").addEventListener("click", beginActiveShiftFromIntro);

el("btn-end-home").addEventListener("click", () => returnToMainMenu());
el("btn-replay-quick").addEventListener("click", () => prepareShiftIntro("quick", true));
el("btn-replay-maniac").addEventListener("click", () => prepareShiftIntro("maniac", true));

["title", "ambient", "boss"].forEach((slot) => {
  const input = el(`file-slot-${slot}`);
  input.addEventListener("change", () => {
    const file = input.files && input.files[0];
    if (file) {
      audio.loadCustomTrackFromFile(slot, file);
      audio.previewSlot(slot);
      updateMusicStatusUI();
    }
  });
  el(`play-slot-${slot}`).addEventListener("click", () => {
    audio.previewSlot(slot);
    updateMusicStatusUI();
  });
  el(`clear-slot-${slot}`).addEventListener("click", () => {
    input.value = "";
    audio.clearCustomTrack(slot);
    updateMusicStatusUI();
  });
});

window.addEventListener("keydown", (ev) => {
  if (document.activeElement === el("input-shift-seed")) return;

  const key = ev.key.toLowerCase();
  if (key.startsWith("arrow") && state.phase === "playing") {
    ev.preventDefault();
  }
  state.keysHeld.add(key);

  if (state.phase === "story" && (ev.code === "Space" || ev.code === "Enter" || key === "escape")) {
    ev.preventDefault();
    stopStoryVideoOverlay(true);
    return;
  }

  if (state.phase === "jumpscare" && state.jumpscare && state.jumpscare.elapsedSec >= 1.8) {
    if (ev.code === "Space" || ev.code === "Enter" || key === "escape") {
      ev.preventDefault();
      finishLossAndReturnHome();
      return;
    }
  }

  if (state.phase === "intro" && (ev.code === "Space" || ev.code === "Enter" || key === "escape")) {
    ev.preventDefault();
    beginActiveShiftFromIntro();
    return;
  }

  if (key === "escape") {
    if (isCompendiumModalOpen()) {
      closeCompendiumModal();
      return;
    }
    if (isSettingsModalOpen()) {
      closeSettingsModal();
      return;
    }
    if (isRulesModalOpen()) {
      closeRulesModal();
      return;
    }
    if (!el("overlay-music").classList.contains("hidden")) {
      closeMusicModal();
      return;
    }
    if (state.phase === "title" && state.homeModesOpen) {
      showHomeShiftSelector(false);
      return;
    }
  }

  if (key === "m") {
    toggleMute();
    return;
  }
  if (key === "o") {
    toggleSettingsModal();
    return;
  }
  if (key === "c" && state.phase !== "loading") {
    toggleCompendiumModal();
    return;
  }
  if (key === "g") {
    if (state.phase === "playing" || state.phase === "title" || isRulesModalOpen()) toggleRulesModal();
    return;
  }
  if (key === "f") {
    if (el("overlay-music").classList.contains("hidden")) openMusicModal();
    else closeMusicModal();
    return;
  }
  if (state.phase !== "playing" || isAnyOverlayPauseOpen()) return;

  if (key === "escape") {
    exitMonitor();
    return;
  }
  if (state.viewMode === "monitor") {
    if (!ev.repeat && (key === "a" || key === "arrowleft")) {
      cycleCamera(-1);
      return;
    }
    if (!ev.repeat && (key === "d" || key === "arrowright")) {
      cycleCamera(1);
      return;
    }
    if (key === "s" || key === "arrowdown") {
      exitMonitor();
      return;
    }
    if (key >= "1" && key <= "6") {
      switchCamera(`cam0${key}`);
      return;
    }
    if (key === "n") {
      toggleIR();
      return;
    }
    if (ev.code === "Tab") {
      ev.preventDefault();
      setRefHeld(true);
      return;
    }
    return;
  }

  // Booth Mode shortcuts
  if (key === "[" || key === "-") {
    setBoothFov(state.targetFov + 5, false);
    return;
  }
  if (key === "]" || key === "=" || key === "+") {
    setBoothFov(state.targetFov - 5, false);
    return;
  }
  if (key === "0") {
    setBoothFov(FOV_DEFAULT, false);
    return;
  }
  if (key === "e" && !state.crisis) {
    if (Math.abs(angleDiff(state.yaw, 0)) <= 34 && state.pitch < 24) enterMonitor();
    else if (Math.abs(angleDiff(state.yaw, POSTER_YAW)) <= 23 && state.pitch < 28) openRulesModal();
    return;
  }
  if (ev.code === "Space") {
    ev.preventDefault();
    startPrayer();
  }
});

window.addEventListener("keyup", (ev) => {
  const key = ev.key.toLowerCase();
  state.keysHeld.delete(key);
  if (ev.code === "Tab") setRefHeld(false);
  if (ev.code === "Space") stopPrayer(false);
});

window.addEventListener("blur", () => {
  state.keysHeld.clear();
  state.activeTouches.clear();
  state.isDragging = false;
  state.prayButtonHeld = false;
  cancelSpotHold();
  setRefHeld(false);
  stopPrayer(false);
});

applyLanguage();
syncAudioSlidersUI();
if (audio.probeCustomTracks) {
  audio.probeCustomTracks().then(() => updateMusicStatusUI());
}
const _unlockTitleMusic = () => {
  audio.unlock();
  if ((state.phase === "title" || state.phase === "intro") && el("overlay-music").classList.contains("hidden")) {
    audio.setMusicState("title");
  }
  window.removeEventListener("pointerdown", _unlockTitleMusic);
  window.removeEventListener("keydown", _unlockTitleMusic);
};
window.addEventListener("pointerdown", _unlockTitleMusic, { once: true });
window.addEventListener("keydown", _unlockTitleMusic, { once: true });

// ============================================================================
// URL PREVIEW HELPERS FOR DETERMINISTIC VISUAL QA
// ============================================================================
const params = new URLSearchParams(window.location.search);
const preview = params.get("preview");
const hasDirectPreview =
  Boolean(preview) ||
  params.get("title") === "1" ||
  params.get("story") === "1" ||
  params.get("intro") === "1" ||
  params.get("settings") === "1" ||
  params.get("compendium") === "1" ||
  params.get("victory_twist") === "1" ||
  params.get("music") === "1";

if (hasDirectPreview && params.get("loading") !== "1") {
  state.phase = "title";
  el("overlay-loading").classList.add("hidden");
  el("overlay-title").classList.remove("hidden");
  syncHomeBackgroundMedia(true);
  if (params.get("modes") === "1") showHomeShiftSelector(true);
  syncHUD();
}

if (preview === "booth") {
  state.phase = "playing";
  state.viewMode = "booth";
  state.yaw = Number(params.get("yaw") || "0");
  state.pitch = clampPitch(Number(params.get("pitch") || "0"));
  if (params.get("fov")) {
    const qFov = clampFov(Number(params.get("fov")));
    state.fov = qFov;
    state.targetFov = qFov;
  }
  state.elapsedSec = 70;
  el("overlay-title").classList.add("hidden");
  const threatsN = Number(params.get("threats") || "0");
  if (threatsN >= 1) state.activeByCam.cam01 = { anomalyId: "c1_kasue_window", spawnedAtSec: 20, bossRemaining: 0 };
  if (threatsN >= 2) state.activeByCam.cam04 = { anomalyId: "c4_mirror_student", spawnedAtSec: 40, bossRemaining: 0 };
  if (threatsN >= 3) state.activeByCam.cam06 = { anomalyId: "c6_sabai_stairs", spawnedAtSec: 55, bossRemaining: 0 };
  if (params.get("crisis") === "1") {
    state.crisis = { remainingSec: 4.8, reason: "boss", bossAnomaly: ANOMALY_BY_ID.c5_nangram_boss };
  }
  if (params.get("praying") === "1") {
    state.isPraying = true;
    state.prayerProgress = 0.62;
  }
  if (params.get("doorvoice") === "1") {
    el("door-speaker").textContent = I18N[state.lang].doorSpeaker;
    el("door-text").textContent = I18N[state.lang].doorGhostLines[0];
    el("door-toast").classList.remove("hidden");
    state.doorToastTimer = 30;
    state.doorRattle = 1.0;
  }
  if (params.get("rules") === "1") {
    el("overlay-rules").classList.remove("hidden");
  }
  syncHUD();
} else if (preview && CAMERA_BY_ID[preview]) {
  state.phase = "playing";
  state.viewMode = "monitor";
  state.currentCamId = preview;
  state.cameraViewSec = 3.2;
  state.elapsedSec = 70;
  state.irMode = params.get("ir") === "1";
  el("overlay-title").classList.add("hidden");
  const previewAnom = params.get("anomaly");
  if (previewAnom && ANOMALY_BY_ID[previewAnom]) {
    const anom = ANOMALY_BY_ID[previewAnom];
    state.activeByCam[anom.cameraId] = {
      anomalyId: anom.id,
      spawnedAtSec: Math.max(0, state.elapsedSec - 3.6),
      bossRemaining: anom.isBoss ? 14.5 : 0,
    };
    state.currentCamId = anom.cameraId;
  }
  if (params.get("hold") === "1") {
    const anom = ANOMALY_BY_ID[previewAnom];
    const hz = (anom && anom.hitZones && anom.hitZones[0]) || { x: 0.5, y: 0.5 };
    state.spotHold = {
      pointerId: 1,
      normX: hz.x,
      normY: hz.y,
      elapsedSec: 1.0,
      progress: 0.72,
      soundStarted: true,
      frozen: true,
    };
  }
  if (params.get("jumpscare") === "1") {
    const pick = ANOMALY_BY_ID[previewAnom] || ANOMALY_BY_ID.c5_nangram_boss;
    const gender = pick.killerGender || "female";
    state.phase = "jumpscare";
    state.jumpscare = {
      anomalyId: pick.id,
      gender,
      elapsedSec: 0.85,
      reason: "boss",
      bossAnomaly: pick,
    };
    startJumpscareVideoLayer(gender);
  }
  syncHUD();
}

if (params.get("story") === "1") {
  openStoryVideoOverlay(null);
}
if (params.get("intro") === "1") {
  prepareShiftIntro("quick", true);
}
if (params.get("settings") === "1") {
  openSettingsModal();
}
if (params.get("compendium") === "1") {
  if (params.get("unlock_demo") === "1") {
    state.compendiumDemoPreview = true;
    state.compendiumSelectedId = params.get("sel") || "c5_nangram_boss";
    syncCompendiumCountsUI();
  }
  setTimeout(() => openCompendiumModal(false), 350);
}
if (params.get("victory_twist") === "1") {
  el("overlay-title").classList.add("hidden");
  state.modeKey = "maniac";
  state.resolvedCount = 11;
  state.totalMistakes = 0;
  state.chantsUsed = 1;
  state.newlyUnlockedThisShift = 4;
  state.history = [
    { anomalyId: "c1_wet_footprints", camId: "cam01", status: "cleared", timeLabel: "01:14" },
    { anomalyId: "c4_mirror_student", camId: "cam04", status: "cleared", timeLabel: "02:48" },
    { anomalyId: "c3_raincoat_man", camId: "cam03", status: "cleared", timeLabel: "03:32" },
    { anomalyId: "c5_nangram_boss", camId: "cam05", status: "cleared", timeLabel: "05:19" },
  ];
  _showVictoryModal();
}
if (params.get("music") === "1") openMusicModal();

if (params.get("jumpscare") === "1") {
  setTimeout(() => {
    renderer.renderJumpscare({
      anomalyId: state.jumpscare.anomalyId,
      progress: 0.58,
      reducedMotion: true,
    });
  }, 600);
} else {
  requestAnimationFrame(tick);
}
