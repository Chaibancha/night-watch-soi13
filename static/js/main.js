/**
 * Night Watch: Soi 13 (กะดึก: กล้องผีซอย 13) — Public Demo v0.7
 * Full-Screen Theater CRT + Kritsana-style Spatial Point-and-Hold Anomaly Reporting
 * + 2-Axis 360° Guard Booth with Ceiling Look-Up (มุมเงย) + Spoken Prayer + 3D Door Ghost Audio
 */

import { HorrorAudio } from "./audio.js";
import { ANOMALIES, ANOMALY_BY_ID, CAMERAS, CAMERA_BY_ID, CATEGORY_BY_ID } from "./catalog.js";
import { CCTVRenderer } from "./renderer.js";

const SHIFT_MINUTES = 360; // 00:00 -> 06:00
const MAX_ACTIVE_THREATS = 4;
const MAX_MISTAKES = 3;
const SPOT_HOLD_SEC = 1.45;
const BOSS_BREACH_SEC = 20;
const BINDER_BATTERY_MAX_SEC = 12;
const JUMPSCARE_DURATION_SEC = 1.45;
const CRISIS_DURATION_SEC = 7.2;
const PRAYER_CHANNEL_SEC = 3.2;
const MONITOR_ZOOM_SEC = 0.27;
const POSTER_YAW = 224;
const DOOR_YAW = 278;
const FOV_MIN = 50;
const FOV_MAX = 105;
const FOV_DEFAULT = 72;
const STORAGE_FOV_KEY = "nw_soi13_booth_fov";
const STORAGE_COMFORT_KEY = "nw_soi13_comfort";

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

const MODES = {
  quick: { durationSec: 180, safeWindowSec: 16, spawnMinSec: 11, spawnMaxSec: 16 },
  standard: { durationSec: 360, safeWindowSec: 22, spawnMinSec: 15, spawnMaxSec: 22 },
};

const I18N = {
  th: {
    brandTitle: "กะดึก: กล้องผีซอย 13",
    titleSub: "ป้อม รปภ. หอพักศรีสุข • Public Demo v0.8 • ซูมมุมกว้าง-แคบ + โหมดลดเวียนหัว",
    fovTitle: "มุมกล้อง",
    fovNarrow: "แคบ −",
    fovWide: "+ กว้าง",
    comfortOn: "ลดเวียนหัว ✓",
    comfortOff: "ลดเวียนหัว",
    chantBtn: "สวดมนต์",
    candlesHud: (n) => `เทียน ${n}/2`,
    wrongHud: (n) => `พลาด ${n}/${MAX_MISTAKES}`,
    exitMonitor: "← ถอยกลับป้อม [Esc]",
    monitorHint: "A / D สลับกล้อง • กดค้างที่จุดผิดปกติบนภาพเพื่อแจ้งเหตุ",
    cmp0: "จอกล้อง",
    cmpCeil: "เงยเพดาน",
    cmp90: "หน้าต่าง",
    cmp180: "หิ้งพระ",
    cmp224: "กฎ รปภ.",
    cmp270: "ประตูป้อม",
    irLabel: "IR [N]",
    refLabel: (pct) => `ต้นกะ [Tab] ${pct}%`,
    rulesBtnLabel: "กฎ [G]",
    musicLabel: "เพลง [F]",
    muteOn: "เสียง [M]",
    muteOff: "ปิดเสียง [M]",
    fullEnter: "เต็มจอ",
    fullExit: "ย่อจอ",
    touchMonitor: "แตะเพื่อส่องกล้อง CCTV",
    touchPray: "กดค้าง พนมมือสวดมนต์",
    touchPrayHolding: "กำลังสวดมนต์... อย่าเพิ่งปล่อยมือ!",
    touchRules: "แตะอ่านกฎเหล็กบนกำแพง",
    radioSpeaker: "วิทยุ ลุงสมหมาย",
    radioIntro: "วอสองทราบ... เห็นจุดไหนในกล้องผิดปกติ ให้กดค้างตรงจุดนั้นเลยนะไอ้น้อง แล้วอย่าลืมอ่านใบกฎข้างประตูล่ะ",
    radio03am: "ไอ้น้อง... ตีสามแล้ว ได้ยินเสียงคนเรียกหน้าประตูป้อมใช่ไหม อย่าเปิดประตูเด็ดขาด จับตาดูกล้อง 6 ไว้!",
    radioBoss: "เฮ้ย! สัญญาณอาถรรพ์พุ่งแรงมาก ถ้าแจ้งไม่ทัน รีบถอยจากจอหันไปหิ้งพระสวดมนต์เลยโว้ย!",
    radioDawn: "หกโมงเช้าแล้วไอ้น้อง... เอ็งรอดคืนนี้ไปได้ เดี๋ยวลุงเดินเข้าไปเปลี่ยนกะ!",
    doorSpeaker: "เสียงกระซิบจากนอกประตูป้อม (278°)",
    doorGhostLines: [
      "“พี่ยามขา... ข้างนอกฝนตกหนาวจัง... เปิดประตูให้หนูเข้าไปหน่อยสิคะ...”",
      "“รู้นะว่าแอบอยู่ข้างใน... เปิดประตูเดี๋ยวนี้... เปิดสิ...”",
      "“อย่ามัวแต่มองจอนะคะพี่ยาม... ลองหันมาดูที่กระจกประตูหน่อยสิ...”",
    ],
    wallRulesKicker: "ประกาศฝ่ายรักษาความปลอดภัย • หอพักศรีสุข ซอย 13",
    wallRulesHeading: "กฎเหล็ก รปภ. กะดึก (00:00 – 06:00 น.)",
    wallRulesItems: [
      "ตรวจจอกล้องทั้ง <strong>6 จุด</strong> (กด <strong>A / D</strong> หรือปุ่มกล้อง) หากเห็นผี ของขยับ หรือของหาย ให้<strong>คลิก/แตะค้างตรงจุดนั้นบนภาพ</strong> เพื่อแจ้งเหตุ (ปล่อยมือก่อนวงเต็ม = ยกเลิกฟรี)",
      "หากจำไม่ได้ว่าของชิ้นไหนหายไป ให้กดค้าง <strong>แฟ้มภาพต้นกะ [Tab]</strong> เทียบดูตำแหน่งเดิม แล้วกดค้างตรงจุดที่ของหายไป",
      "หลังเที่ยงคืน หากได้ยิน <strong>เสียงเรียกหน้าประตูป้อม</strong> ห้ามขานรับและห้ามเปิดประตูเด็ดขาด ให้รีบเช็ก <strong>CAM 06</strong>",
      "หากแรงอาถรรพ์สะสมเกิน 2 จุดแล้วได้ยินเสียงบนหัว ลอง <strong>เงยหน้ามองเพดานป้อมยาม</strong> ดูผ้ายันต์แดงและช่องเพดานไว้ให้ดี",
      "หากแจ้งพลาดครบ <strong>3 ครั้ง</strong> หรืออาถรรพ์ค้างครบ <strong>4 จุด</strong> ผีจะบุกป้อม! ให้รีบหันไปที่ <strong>หิ้งพระ (180°)</strong> กดค้างพนมมือสวด <em>“นะโม ตัสสะ”</em> จนจบ (มีเทียน <strong>2 เล่ม/คืน</strong>)",
    ],
    wallRulesScrawl: "⚠ อย่าขานรับเสียงผู้หญิงตอนตีสาม! และถ้าเห็นรอยเท้าดำเดินอยู่บนเพดานป้อม... รีบส่องกล้องเคลียร์เหตุให้ไว!",
    wallRulesSig: "— ลุงสมหมาย (หัวหน้าเวรกะดึก)",
    wallRulesClose: "จำขึ้นใจแล้ว — กลับเข้าเวร [G / Esc]",
    patrolTip: "ช่วงตรวจตราต้นกะ: จำสภาพปกติของทั้ง 6 กล้องไว้ให้แม่น",
    rules: [
      "ปัดนิ้ว / ลากเมาส์ หมุนมองรอบป้อมยาม <strong>360° + ก้ม-เงยดูเพดาน</strong> (<strong>A, D, W, S</strong>) แล้ว<strong>แตะจอมอนิเตอร์</strong> เพื่อส่องกล้อง 1–6",
      "<strong>วิธีแจ้งเหตุแบบชี้จุด:</strong> เห็นผี ของขยับ หรือของหาย ให้<strong>คลิก/แตะค้างตรงจุดนั้นบนภาพ</strong> จนวงแหวนเต็ม (ปล่อยก่อน = ยกเลิกฟรี)",
      "<strong>เมื่อแจ้งไม่ทันจนผีบุกป้อม!</strong> รีบหันหลังไปที่ <strong>หิ้งพระ (180°)</strong> แล้วกดค้างพนมมือสวดมนต์เอาชีวิตรอด (มีเทียน 2 เล่ม/คืน)",
    ],
    startQuick: "เริ่มเข้าเวร — โหมดไว (~3 นาที)",
    startStd: "เข้าเวรเต็มกะ (~6 นาที)",
    replayQuick: "เข้าเวรใหม่ (โหมดไว ~3 นาที)",
    replayStd: "เข้าเวรเต็มกะ (~6 นาที)",
    foot: "รองรับทั้งมือถือ & PC • กดค้างชี้จุดผิดปกติบนจอ • Tab เทียบภาพต้นกะ • G อ่านกฎบนกำแพง • M ปิดเสียง",
    winBadge: "รอดชีวิตจนเช้า",
    winHeading: "06:00 น. — สิ้นสุดเวรยาม",
    loseBadge: "ป้อมยามถูกบุกรุก",
    loseHeading: "ไม่รอดพ้นคืนนี้...",
    loseThreatReason: "แรงอาถรรพ์สะสมครบ 4 จุด และสวดมนต์ไม่ทันเวลา",
    loseMistakeReason: "แจ้งจุดผิดพลาดครบ 3/3 ครั้งจนอาถรรพ์ย้อนเข้าป้อมยาม",
    loseBossReason: (name) => `อาถรรพ์ระดับบอสบุกถึงตัวคุณ: ${name}`,
    flashOk: (cat) => `ลบอาถรรพ์สำเร็จ (${cat})`,
    flashFail: "ไม่พบความผิดปกติตรงจุดนี้!",
    flashPraySave: (n) => `พุทธคุณขับไล่อาถรรพ์ ${n} จุด!`,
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
    titleSub: "Srisuk Dorm Booth • Public Demo v0.8 • FOV Zoom & Anti-Motion-Sickness",
    fovTitle: "FOV",
    fovNarrow: "Zoom −",
    fovWide: "+ Wide",
    comfortOn: "Comfort ✓",
    comfortOff: "Comfort",
    chantBtn: "Pray",
    candlesHud: (n) => `Candles ${n}/2`,
    wrongHud: (n) => `Wrong ${n}/${MAX_MISTAKES}`,
    exitMonitor: "← Booth [Esc]",
    monitorHint: "A / D Switch Camera • Click & hold directly on an anomaly to report",
    cmp0: "Monitor",
    cmpCeil: "Ceiling",
    cmp90: "Window",
    cmp180: "Altar",
    cmp224: "Rules",
    cmp270: "Door",
    irLabel: "IR [N]",
    refLabel: (pct) => `Ref [Tab] ${pct}%`,
    rulesBtnLabel: "Rules [G]",
    musicLabel: "Music [F]",
    muteOn: "Audio [M]",
    muteOff: "Muted [M]",
    fullEnter: "Full",
    fullExit: "Exit",
    touchMonitor: "Tap to View CCTV",
    touchPray: "Hold to Pray at Altar",
    touchPrayHolding: "Chanting... keep holding!",
    touchRules: "Tap to Read Wall Rules",
    radioSpeaker: "Radio: Uncle Sommai",
    radioIntro: "Copy that... Spot anything wrong on camera? Press and hold right on that spot to report it.",
    radio03am: "Kid... it's 3 AM. Hear someone calling outside the booth door? DO NOT open it — check CAM 06!",
    radioBoss: "Hey! Signal spike! If you can't report in time, back out and spin to the altar to pray!",
    radioDawn: "6 AM, kid... you survived the shift. I'm walking over to relieve you!",
    doorSpeaker: "Whisper Outside Booth Door (278°)",
    doorGhostLines: [
      "“Mister guard... it's freezing out here in the rain... please open the door for me...”",
      "“I know you're hiding inside... open this door right now... open it...”",
      "“Stop staring at that monitor, mister guard... turn around and look at the door glass...”",
    ],
    wallRulesKicker: "SECURITY NOTICE • SRISUK DORMITORY SOI 13",
    wallRulesHeading: "Night Shift Guard Rules (00:00 – 06:00 AM)",
    wallRulesItems: [
      "Cycle all <strong>6 CCTV cameras</strong> (<strong>A / D</strong> or tap). When you spot a ghost, moved item, or missing prop, <strong>press & hold directly on that spot</strong> until the ring fills (release early to cancel free).",
      "Unsure if an object vanished? Hold the <strong>00:00 Baseline Snapshot [Tab]</strong> to locate where it stood, then hold on that empty spot.",
      "After midnight, if a voice begs outside your booth door, NEVER answer and NEVER open it. Check <strong>CAM 06</strong>.",
      "If 2+ anomalies are active and you hear creaking overhead, <strong>tilt your head UP at the booth ceiling</strong> to check the red talisman and attic hatch.",
      "Reaching <strong>Wrong 3/3</strong> or <strong>4 active anomalies</strong> triggers a booth breach! Spin to the <strong>Buddha Altar (180°)</strong> and hold prayer until the chant completes (<strong>2 candles/night</strong>).",
    ],
    wallRulesScrawl: "⚠ NEVER answer the 3 AM voice! And if wet footprints appear upside-down on your ceiling... clear the cameras fast!",
    wallRulesSig: "— Uncle Sommai (Head Night Guard)",
    wallRulesClose: "Understood — Return to Shift [G / Esc]",
    patrolTip: "Opening patrol: memorize the normal state of all 6 cameras",
    rules: [
      "Swipe / drag to look <strong>360° + UP at the ceiling</strong> (<strong>A, D, W, S</strong>) inside your booth, and <strong>tap the CRT Monitor</strong> to inspect cams 1–6.",
      "<strong>Direct Spot Reporting:</strong> Press & hold directly on any anomaly or missing object's spot until the ring completes (release early to cancel).",
      "<strong>If ghosts breach!</strong> Spin <strong>180°</strong> to the Buddha Altar and HOLD prayer until the spoken chant finishes (2 candles/night).",
    ],
    startQuick: "Start Shift — Quick (~3 min)",
    startStd: "Standard Shift (~6 min)",
    replayQuick: "Replay Quick (~3 min)",
    replayStd: "Replay Standard (~6 min)",
    foot: "Mobile & PC Ready • Hold directly on anomalies • Tab Baseline Ref • G Wall Rules • M Mute",
    winBadge: "Shift Survived",
    winHeading: "06:00 AM — Dawn Breaks",
    loseBadge: "Booth Breached",
    loseHeading: "You didn't make it...",
    loseThreatReason: "Four anomalies piled up and you couldn't finish praying in time.",
    loseMistakeReason: "Three false reports overloaded the booth protections.",
    loseBossReason: (name) => `Lethal boss threat reached you: ${name}`,
    flashOk: (cat) => `Anomaly Cleared (${cat})`,
    flashFail: "Nothing unusual at this spot!",
    flashPraySave: (n) => `Sacred chant banished ${n} anomaly(s)!`,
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
  phase: "title", // title | playing | jumpscare | ended
  viewMode: "booth", // booth | monitor
  modeKey: "quick",
  yaw: 0, // 0..360°
  pitch: 0, // -20° (down) .. +45° (look up at ceiling!)
  fov: loadSavedFov(), // 50° narrow zoom .. 105° ultra-wide
  targetFov: loadSavedFov(),
  comfortMode: loadSavedComfort(),
  targetYaw: null,
  targetPitch: null,
  monitorZoom: 0,
  zoomTransition: null, // "entering" | "exiting" | null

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

  // Spatial Point-and-Hold state in Monitor mode
  spotHold: null, // { pointerId, normX, normY, elapsedSec, progress, soundStarted }
  spotResultFlash: null, // { normX, normY, ok, timer }
  rgbClearBurst: 0,
  wrongRecoveredTimer: 0,

  currentCamId: "cam01",
  irMode: false,
  elapsedSec: 0,
  staticBurst: 0,
  chantFlash: 0,
  powerFlicker: 0,
  doorRattle: 0,
  nextSpawnTimer: 16,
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

function setBoothFov(nextFov, instant = false) {
  const clamped = clampFov(nextFov);
  state.targetFov = clamped;
  if (instant || isReducedMotion() || state.comfortMode) {
    // Smooth enough on slider drag; wheel steps still interpolate gently in tick()
    if (instant) state.fov = clamped;
  }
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
  const slider = el("fov-slider");
  if (slider && Number(slider.value) !== rounded) slider.value = String(rounded);
  const valBtn = el("btn-fov-reset");
  if (valBtn) valBtn.textContent = `${rounded}°`;
  const comfortBtn = el("btn-comfort");
  if (comfortBtn) {
    comfortBtn.textContent = state.comfortMode ? dict.comfortOn : dict.comfortOff;
    comfortBtn.classList.toggle("active", state.comfortMode);
  }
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
  state.feedbackTimer = 1.65;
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

function cancelSpotHold() {
  if (!state.spotHold) return;
  state.spotHold = null;
  audio.stopSpotHold();
}

function isRulesModalOpen() {
  return !el("overlay-rules").classList.contains("hidden");
}

function openRulesModal() {
  audio.unlock();
  stopPrayer();
  cancelSpotHold();
  audio.playPaperRustle(true);
  el("overlay-rules").classList.remove("hidden");
}

function closeRulesModal() {
  if (!isRulesModalOpen()) return;
  audio.playPaperRustle(false);
  el("overlay-rules").classList.add("hidden");
}

function toggleRulesModal() {
  if (isRulesModalOpen()) closeRulesModal();
  else openRulesModal();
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
  el("lbl-fullscreen").textContent = isFull ? I18N[state.lang].fullExit : I18N[state.lang].fullEnter;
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
  let anyCustom = false;
  ["title", "ambient", "boss"].forEach((slot) => {
    const label = status[slot];
    const node = el(`status-slot-${slot}`);
    if (!node) return;
    if (label) {
      anyCustom = true;
      node.textContent = isEn ? `Custom: ${label}` : `ไฟล์ Music Flow: ${label}`;
      node.style.color = "#e6b85c";
    } else {
      node.textContent = defaults[slot];
      node.style.color = "";
    }
  });
  const led = el("led-music");
  if (led) led.classList.toggle("on", anyCustom);
}

function openMusicModal() {
  audio.unlock();
  cancelSpotHold();
  updateMusicStatusUI();
  el("overlay-music").classList.remove("hidden");
}

function closeMusicModal() {
  el("overlay-music").classList.add("hidden");
  if (state.phase === "title") audio.setMusicState("title");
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

function applyLanguage() {
  const dict = I18N[state.lang];
  el("title-heading").textContent = dict.brandTitle;
  el("title-sub").textContent = dict.titleSub;
  el("lbl-fov-title").textContent = dict.fovTitle;
  el("btn-fov-narrow").textContent = dict.fovNarrow;
  el("btn-fov-wide").textContent = dict.fovWide;
  el("lbl-chant-title").textContent = dict.chantBtn;
  el("btn-exit-monitor").textContent = dict.exitMonitor;
  el("monitor-hint").textContent = dict.monitorHint;
  el("cmp-0").textContent = dict.cmp0;
  el("cmp-ceil").textContent = dict.cmpCeil;
  el("cmp-90").textContent = dict.cmp90;
  el("cmp-180").textContent = dict.cmp180;
  el("cmp-224").textContent = dict.cmp224;
  el("cmp-270").textContent = dict.cmp270;
  el("lbl-ir").textContent = dict.irLabel;
  el("lbl-rules").textContent = dict.rulesBtnLabel;
  el("lbl-music").textContent = dict.musicLabel;
  el("lbl-mute").textContent = audio.muted ? dict.muteOff : dict.muteOn;

  el("briefing-rules").innerHTML = dict.rules.map((r) => `<li>${r}</li>`).join("");
  el("btn-start-quick").textContent = dict.startQuick;
  el("btn-start-std").textContent = dict.startStd;
  el("btn-replay-quick").textContent = dict.replayQuick;
  el("btn-replay-std").textContent = dict.replayStd;
  el("title-foot").textContent = dict.foot;
  el("end-log-title").textContent = dict.endLogTitle;
  el("patrol-toast").textContent = dict.patrolTip;

  el("wall-rules-kicker").textContent = dict.wallRulesKicker;
  el("wall-rules-heading").textContent = dict.wallRulesHeading;
  el("wall-rules-list").innerHTML = dict.wallRulesItems.map((item) => `<li>${item}</li>`).join("");
  el("wall-rules-scrawl").textContent = dict.wallRulesScrawl;
  el("wall-rules-sig").textContent = dict.wallRulesSig;
  el("btn-close-rules").textContent = dict.wallRulesClose;

  const toggleTxt = state.lang === "th" ? "EN" : "ไทย";
  el("btn-lang").textContent = toggleTxt;
  el("btn-lang-modal").textContent = toggleTxt;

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
  if (isReducedMotion()) {
    state.viewMode = "monitor";
    state.monitorZoom = 0;
    state.zoomTransition = null;
    state.pitch = 0;
    state.staticBurst = 0.22;
    audio.playCamSwitch();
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

function turnToView(deg, pitchDeg = 0) {
  audio.unlock();
  if (state.viewMode === "monitor" || state.zoomTransition === "entering") exitMonitor();
  stopPrayer();
  const target = normYaw(deg);
  const targetP = clampPitch(pitchDeg);
  if (
    Math.round(target) === POSTER_YAW &&
    Math.abs(angleDiff(state.yaw, POSTER_YAW)) <= 16 &&
    Math.abs(state.pitch - targetP) <= 14 &&
    !state.crisis
  ) {
    openRulesModal();
    return;
  }
  state.targetYaw = target;
  state.targetPitch = targetP;
}

function switchCamera(camId) {
  audio.unlock();
  if (state.viewMode !== "monitor") return;
  if (state.currentCamId === camId && state.staticBurst <= 0) return;
  cancelSpotHold();
  state.currentCamId = camId;
  state.staticBurst = 0.24;
  audio.playCamSwitch();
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
  }
  syncHUD();
}

function startPrayer() {
  if (state.phase !== "playing" || state.viewMode !== "booth" || state.zoomTransition) return;
  if (state.prayerCharges <= 0 || Math.abs(angleDiff(state.yaw, 180)) > 34) return;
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
    state.mistakeCount = Math.max(0, MAX_MISTAKES - 1);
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
    markHistoryCleared(state.activeByCam[cid].anomalyId);
    delete state.activeByCam[cid];
    state.resolvedCount += 1;
    cleared += 1;
  });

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
  if (state.prayerCharges <= 0) {
    endShift(false, reason, bossAnomaly);
    return;
  }
  closeRulesModal();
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
  audio.setMusicState("boss");
  setTimeout(() => {
    if (state.phase === "playing" && state.crisis && !audio.radioPlaying) {
      const ghostVariant = bossAnomaly && bossAnomaly.killerGender === "male" ? 1 : 2;
      triggerDoorGhost(ghostVariant, 2.2);
    }
  }, 950);
  syncHUD();
}

function startShift(modeKey) {
  audio.unlock();
  stopPrayer(false);
  cancelSpotHold();
  closeRulesModal();
  state.modeKey = modeKey;
  state.phase = "playing";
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
  state.wrongRecoveredTimer = 0;
  state.currentCamId = "cam01";
  state.elapsedSec = 0;
  state.staticBurst = 0.2;
  state.chantFlash = 0;
  state.powerFlicker = 0;
  state.doorRattle = 0;
  state.nextSpawnTimer = MODES[modeKey].safeWindowSec;
  state.activeByCam = {};
  state.history = [];
  state.resolvedCount = 0;
  state.mistakeCount = 0;
  state.totalMistakes = 0;
  state.prayerCharges = 2;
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

  el("overlay-title").classList.add("hidden");
  el("overlay-end").classList.add("hidden");
  el("overlay-music").classList.add("hidden");
  el("feedback-flash").classList.add("hidden");
  el("radio-toast").classList.add("hidden");
  el("door-toast").classList.add("hidden");

  audio.setBossHeartbeat(false);
  audio.setMusicState("ambient");
  audio.playCamSwitch();
  setTimeout(() => {
    if (state.phase === "playing") showRadioCall("intro");
  }, 1000);
  syncHUD();
}

function pickNextAnomaly() {
  const freeCams = CAMERAS.map((c) => c.id).filter((id) => !state.activeByCam[id]);
  if (!freeCams.length) return null;
  const progress = state.elapsedSec / MODES[state.modeKey].durationSec;
  const allowBoss = progress >= 0.22;
  const pool = ANOMALIES.filter((a) => freeCams.includes(a.cameraId) && (allowBoss || !a.isBoss));
  if (!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

function spawnAnomaly(forceNonBoss = false) {
  let chosen = pickNextAnomaly();
  if (forceNonBoss && chosen && chosen.isBoss) {
    const freeCams = CAMERAS.map((c) => c.id).filter((id) => !state.activeByCam[id]);
    const safePool = ANOMALIES.filter((a) => freeCams.includes(a.cameraId) && !a.isBoss);
    if (safePool.length) chosen = safePool[Math.floor(Math.random() * safePool.length)];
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
  }
  if (chosen.isBoss && !state.bossRadioPlayed) {
    state.bossRadioPlayed = true;
    showRadioCall("boss");
  }

  const activeCount = Object.keys(state.activeByCam).length;
  if (chosen.cameraId === "cam06" && chosen.id !== "c6_glitch_666") {
    audio.playDoorKnock();
    const vIdx = chosen.killerGender === "female" ? 0 : 1;
    if (!audio.radioPlaying) triggerDoorGhost(vIdx, 2.0);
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
    // Smooth rounded super-ellipse check (forgives corners & mobile thumb offset!)
    return (dx * dx + dy * dy) <= 1.22 || (Math.abs(dx) <= 1.05 && Math.abs(dy) <= 1.05);
  });
}

function completeSpotReport(normX, normY) {
  cancelSpotHold();
  if (state.phase !== "playing" || state.viewMode !== "monitor" || state.crisis) return;

  const active = state.activeByCam[state.currentCamId];
  const anom = active ? ANOMALY_BY_ID[active.anomalyId] : null;
  const dict = I18N[state.lang];

  if (anom && isSpotInsideAnomaly(anom, normX, normY)) {
    delete state.activeByCam[state.currentCamId];
    markHistoryCleared(anom.id);
    state.resolvedCount += 1;
    state.rgbClearBurst = 0.42;
    state.staticBurst = 0.28;
    state.spotResultFlash = { normX, normY, ok: true, timer: 0.55 };

    // Kritsana-style reward: sharp true-positive report recovers 1 previous mistake!
    if (state.mistakeCount > 0) {
      state.mistakeCount -= 1;
      state.wrongRecoveredTimer = 1.4;
    }
    if (Object.keys(state.activeByCam).length < 3) {
      state.threeThreatWarned = false;
    }

    audio.playReportSuccess();
    const cat = CATEGORY_BY_ID[anom.category];
    const catName = cat ? (state.lang === "en" ? cat.en : cat.th) : anom.category;
    showFeedback(dict.flashOk(catName), "ok");
    syncHUD();
    return;
  }

  // False report (clicked normal area or wrong spot)
  state.mistakeCount += 1;
  state.totalMistakes += 1;
  state.spotResultFlash = { normX, normY, ok: false, timer: 0.55 };
  audio.playReportFail();
  showFeedback(dict.flashFail, "err");
  syncHUD();

  if (state.mistakeCount >= MAX_MISTAKES) {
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
    activeAnoms.find((a) => a.category === "ghost" && a.id !== "c1_wet_footprints") ||
    activeAnoms.find((a) => a.category === "intruder") ||
    activeAnoms.find((a) => a.id === "c5_nangram_neck" || a.id === "c3_kumarn_desk");

  if (entityPick) {
    return {
      scareId: entityPick.id,
      gender: entityPick.killerGender || "female",
    };
  }

  const firstGender = activeAnoms[0]?.killerGender || (Math.random() < 0.5 ? "female" : "male");
  return {
    scareId: firstGender === "male" ? "c2_pret_boss" : "c5_nangram_boss",
    gender: firstGender,
  };
}

function endShift(won, reason = "victory", bossAnomaly = null) {
  if (state.phase === "ended" || (!won && state.phase === "jumpscare")) return;
  stopPrayer(false);
  cancelSpotHold();
  closeRulesModal();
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
    syncHUD();
    return;
  }

  _showEndModal(true, reason, bossAnomaly);
}

function _showEndModal(won, reason = "victory", bossAnomaly = null) {
  state.phase = "ended";
  state.jumpscare = null;
  const dict = I18N[state.lang];
  const card = el("end-card");
  card.className = `end-card ${won ? "victory" : "jumpscare"}`;

  if (won) {
    audio.setMusicState("title");
    audio.playVictory();
    setTimeout(() => {
      if (state.phase === "ended") showRadioCall("dawn");
    }, 900);
    const rank =
      state.totalMistakes === 0 && state.chantsUsed <= 1
        ? dict.rankTop
        : state.totalMistakes <= 2
          ? dict.rankMid
          : dict.rankLow;
    el("end-badge").textContent = `${dict.winBadge} • ${rank}`;
    el("end-heading").textContent = dict.winHeading;
    el("end-summary").textContent = state.lang === "en"
      ? "Sunlight reached Soi 13. You survived the full night shift."
      : "แสงเช้าสาดเข้าซอย 13 แล้ว คุณเอาตัวรอดตลอดกะดึกได้สำเร็จ";
  } else {
    el("end-badge").textContent = dict.loseBadge;
    el("end-heading").textContent = dict.loseHeading;
    el("end-summary").textContent =
      reason === "boss" && bossAnomaly
        ? dict.loseBossReason(state.lang === "en" ? bossAnomaly.en : bossAnomaly.th)
        : reason === "mistake"
          ? dict.loseMistakeReason
          : dict.loseThreatReason;
  }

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

  if (dAltar <= 34 && state.prayerCharges > 0 && state.pitch < 26) {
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

function syncCompassActive() {
  const lookingCeiling = state.pitch >= 22;
  document.querySelectorAll(".compass-btn").forEach((btn) => {
    if (btn.id === "cmp-ceil") {
      btn.classList.toggle("active", lookingCeiling);
      return;
    }
    if (lookingCeiling) {
      btn.classList.remove("active");
      return;
    }
    const stops = [0, 82, 180, POSTER_YAW, DOOR_YAW];
    const nearest = stops.reduce((best, deg) =>
      Math.abs(angleDiff(state.yaw, deg)) < Math.abs(angleDiff(state.yaw, best)) ? deg : best, 0);
    btn.classList.toggle("active", Number(btn.dataset.yaw) === nearest);
  });
}

function syncHUD() {
  const dict = I18N[state.lang];
  const inMonitor = state.viewMode === "monitor";
  document.body.classList.toggle("mode-booth", !inMonitor);

  el("shift-clock").textContent = formatShiftClock(state.elapsedSec, state.modeKey);

  const activeCount = Object.keys(state.activeByCam).length;
  el("threat-count").textContent = `${activeCount}/${MAX_ACTIVE_THREATS}`;
  const bars = el("threat-bars").children;
  for (let i = 0; i < bars.length; i += 1) {
    bars[i].className = "t-bar";
    if (i < activeCount) bars[i].classList.add(activeCount >= 3 ? "danger" : "warn");
  }

  el("chant-charges").textContent = dict.candlesHud(state.prayerCharges);
  const wrongNode = el("stat-mistakes");
  wrongNode.textContent = dict.wrongHud(state.mistakeCount);
  wrongNode.classList.toggle("recovered", state.wrongRecoveredTimer > 0);

  el("btn-chant").disabled = state.phase !== "playing" || state.prayerCharges <= 0;

  el("cam-strip").classList.toggle("hidden", !inMonitor);
  el("btn-ref").classList.toggle("hidden", !inMonitor);
  el("btn-ir").classList.toggle("hidden", !inMonitor);
  el("btn-exit-monitor").classList.toggle("hidden", !inMonitor || state.phase !== "playing");
  el("monitor-hint").classList.toggle("hidden", !inMonitor || state.phase !== "playing");
  el("booth-fov-bar").classList.toggle("hidden", inMonitor);
  el("booth-compass").classList.toggle("hidden", inMonitor);

  syncFovUI();
  syncCompassActive();
  updateTouchActionUI();

  el("btn-ir").classList.toggle("active", state.irMode);
  el("led-ir").classList.toggle("on", state.irMode);
  const battPct = Math.max(0, Math.round((state.binderBatterySec / BINDER_BATTERY_MAX_SEC) * 100));
  el("lbl-ref").textContent = dict.refLabel(battPct);
  const refActive = inMonitor && state.referenceHeld && state.binderBatterySec > 0 && state.phase === "playing";
  el("btn-ref").classList.toggle("active", refActive);
  el("btn-ref").disabled = state.phase !== "playing" || state.binderBatterySec <= 0;
  el("led-ref").classList.toggle("on", refActive);
  el("led-audio").classList.toggle("on", !audio.muted);
  el("lbl-mute").textContent = audio.muted ? dict.muteOff : dict.muteOn;

  document.querySelectorAll(".cam-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.camId === state.currentCamId);
  });

  const safeWindow = MODES[state.modeKey].safeWindowSec;
  const showPatrol = inMonitor && state.phase === "playing" && state.elapsedSec < safeWindow && activeCount === 0;
  el("patrol-toast").classList.toggle("hidden", !showPatrol);
}

function tick(nowMs) {
  const dt = Math.min(0.1, Math.max(0.001, (nowMs - state.lastFrameMs) / 1000));
  state.lastFrameMs = nowMs;
  state.tSec += dt;

  state.staticBurst = Math.max(0, state.staticBurst - dt);
  state.rgbClearBurst = Math.max(0, state.rgbClearBurst - dt);
  state.chantFlash = Math.max(0, state.chantFlash - dt * 1.35);
  state.powerFlicker = Math.max(0, state.powerFlicker - dt * 2.1);
  state.doorRattle = Math.max(0, state.doorRattle - dt);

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

  if (state.phase === "jumpscare" && state.jumpscare) {
    state.jumpscare.elapsedSec += dt;
    const progress = state.jumpscare.elapsedSec / JUMPSCARE_DURATION_SEC;
    renderer.renderJumpscare({
      anomalyId: state.jumpscare.anomalyId,
      progress,
      reducedMotion: isReducedMotion(),
    });
    if (state.jumpscare.elapsedSec >= JUMPSCARE_DURATION_SEC) {
      _showEndModal(false, state.jumpscare.reason, state.jumpscare.bossAnomaly);
    }
    requestAnimationFrame(tick);
    return;
  }

  // Smooth CRT Monitor zoom transition (0.0 <-> 1.0)
  if (state.zoomTransition === "entering") {
    state.monitorZoom = Math.min(1, state.monitorZoom + dt / MONITOR_ZOOM_SEC);
    if (state.monitorZoom >= 1) {
      state.zoomTransition = null;
      state.monitorZoom = 0;
      state.viewMode = "monitor";
      state.staticBurst = 0.18;
      audio.playCamSwitch();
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

  // Spatial Click/Touch-and-Hold progress in Monitor mode
  if (
    state.spotHold &&
    !state.spotHold.frozen &&
    state.phase === "playing" &&
    state.viewMode === "monitor" &&
    !state.crisis &&
    !state.referenceHeld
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

  // Smooth 2-Axis (360° Yaw + Vertical Look-Up Pitch + Smooth FOV Zoom) Booth Camera
  if (Math.abs(state.targetFov - state.fov) > 0.05) {
    state.fov += (state.targetFov - state.fov) * Math.min(1, dt * 14.0);
  } else {
    state.fov = state.targetFov;
  }

  if (state.phase === "playing" && state.viewMode === "booth") {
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
      // Scale turn speed down proportionally when zoomed in narrow so panning never feels dizzying!
      const fovSpeedScale = (state.fov / 75) * (state.comfortMode ? 0.82 : 1.0);
      let yawSpeed = 0;
      let pitchSpeed = 0;
      if (state.keysHeld.has("a") || state.keysHeld.has("arrowleft")) yawSpeed -= 136 * fovSpeedScale;
      if (state.keysHeld.has("d") || state.keysHeld.has("arrowright")) yawSpeed += 136 * fovSpeedScale;
      if (state.keysHeld.has("w") || state.keysHeld.has("arrowup")) pitchSpeed += 88 * fovSpeedScale;
      if (state.keysHeld.has("s") || state.keysHeld.has("arrowdown")) pitchSpeed -= 88 * fovSpeedScale;

      // Desktop mouse edge-pan ONLY when Comfort Mode is turned OFF (prevents uncommanded dizzying spin!)
      if (
        !state.comfortMode &&
        state.lastPointerType === "mouse" &&
        !state.isDragging &&
        !state.isPraying &&
        state.pointerOverCanvas &&
        yawSpeed === 0 &&
        pitchSpeed === 0 &&
        !isRulesModalOpen()
      ) {
        if (state.mouseNormX < 0.14) yawSpeed = -((0.14 - state.mouseNormX) / 0.14) * 105 * fovSpeedScale;
        else if (state.mouseNormX > 0.86) yawSpeed = ((state.mouseNormX - 0.86) / 0.14) * 105 * fovSpeedScale;
        if (state.mouseNormY < 0.14) pitchSpeed = ((0.14 - state.mouseNormY) / 0.14) * 65 * fovSpeedScale;
        else if (state.mouseNormY > 0.86 && state.pitch > 0) pitchSpeed = -((state.mouseNormY - 0.86) / 0.14) * 65 * fovSpeedScale;
      }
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

    if (state.prayButtonHeld && !state.isPraying && Math.abs(angleDiff(state.yaw, 180)) <= 32) {
      startPrayer();
    }

    if (viewChanged) {
      if (state.isPraying && Math.abs(angleDiff(state.yaw, 180)) > 36) stopPrayer(false);
      syncCompassActive();
      updateTouchActionUI();
    }

    if (state.isPraying) {
      state.prayerProgress += dt / PRAYER_CHANNEL_SEC;
      if (state.prayerProgress >= 1) completePrayer();
    }
  }

  const readingRulesCalmly = isRulesModalOpen() && !state.crisis;

  if (state.phase === "playing" && !readingRulesCalmly) {
    state.elapsedSec += dt;
    const mode = MODES[state.modeKey];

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
        audio.playDoorKnock();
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
        state.nextSpawnTimer = mode.spawnMinSec + Math.random() * (mode.spawnMaxSec - mode.spawnMinSec);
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
    const activeCount = Object.keys(state.activeByCam).length;
    el("patrol-toast").classList.toggle(
      "hidden",
      !(state.viewMode === "monitor" && state.elapsedSec < mode.safeWindowSec && activeCount === 0)
    );
  }

  // Render active view: 360° Guard Booth (with Look-Up Pitch) vs Full-Screen CCTV Monitor
  const cam = CAMERA_BY_ID[state.currentCamId];
  const activeHere = state.activeByCam[state.currentCamId] || null;
  const anomHere = activeHere ? ANOMALY_BY_ID[activeHere.anomalyId] : null;
  const activeCount = Object.keys(state.activeByCam).length;

  if (state.viewMode === "booth" && state.phase !== "title") {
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

// Unified Canvas Pointer Handler:
// - Booth Mode: 2-Axis swipe/drag (360° yaw + look-up ceiling pitch), tap Monitor/Wall Rules, hold Altar prayer
// - Monitor Mode: Kritsana-style Spatial Point-and-Hold directly on anomaly spots!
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
      // Scale drag sensitivity proportionally to FOV so zoomed-in view pans calmly without dizziness
      const fovDragScale = (state.fov / 75) * (state.comfortMode ? 0.86 : 1.0);
      const panSpanX = (ev.pointerType === "touch" ? 155 : 130) * fovDragScale;
      const panSpanY = (ev.pointerType === "touch" ? 76 : 64) * fovDragScale;
      state.yaw = normYaw(state.dragStartYaw - (dx / Math.max(1, rect.width)) * panSpanX);
      state.pitch = clampPitch(state.dragStartPitch + (dy / Math.max(1, rect.height)) * panSpanY);
      audio.updateListenerYaw(state.yaw);
      if (state.isPraying && Math.abs(angleDiff(state.yaw, 180)) > 36) {
        stopPrayer(false);
      }
      syncCompassActive();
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
  if (state.phase !== "playing" || state.zoomTransition) return;
  audio.unlock();

  const rect = canvas.getBoundingClientRect();
  const normX = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
  const normY = Math.max(0, Math.min(1, (ev.clientY - rect.top) / Math.max(1, rect.height)));

  try {
    canvas.setPointerCapture(ev.pointerId);
  } catch {
    // Ignore synthetic pointers
  }

  // MONITOR MODE: Start Spatial Point-and-Hold Ring!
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

  // BOOTH MODE: 2-Axis Pan or Altar Prayer Hold
  state.isDragging = true;
  state.dragPointerId = ev.pointerId;
  state.dragMoved = false;
  state.dragStartX = ev.clientX;
  state.dragStartY = ev.clientY;
  state.dragStartYaw = state.yaw;
  state.dragStartPitch = state.pitch;
  state.targetYaw = null;
  state.targetPitch = null;

  if (Math.abs(angleDiff(state.yaw, 180)) <= 34 && state.pitch < 26 && state.prayerCharges > 0) {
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

// Contextual Floating Touch Action Button inside Booth Viewport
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

// Bottom Bar Sacred Chant Button: auto-turns to 180° AND channels prayer while held
const btnChant = el("btn-chant");
btnChant.addEventListener("contextmenu", (ev) => ev.preventDefault());
btnChant.addEventListener("pointerdown", (ev) => {
  if (state.phase !== "playing" || state.prayerCharges <= 0) return;
  audio.unlock();
  state.prayButtonHeld = true;
  try {
    btnChant.setPointerCapture(ev.pointerId);
  } catch {
    // Ignore
  }
  if (state.viewMode === "monitor" || state.zoomTransition === "entering") {
    exitMonitor();
  }
  state.targetPitch = 0;
  if (Math.abs(angleDiff(state.yaw, 180)) <= 32) {
    startPrayer();
  } else {
    state.targetYaw = 180;
  }
});
btnChant.addEventListener("pointerup", releasePrayButtons);
btnChant.addEventListener("pointercancel", releasePrayButtons);

// Reference Binder Hold Button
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
el("btn-fov-narrow").addEventListener("click", () => setBoothFov(state.targetFov - 6, false));
el("btn-fov-wide").addEventListener("click", () => setBoothFov(state.targetFov + 6, false));
el("btn-fov-reset").addEventListener("click", () => setBoothFov(FOV_DEFAULT, false));
el("fov-slider").addEventListener("input", (ev) => setBoothFov(Number(ev.target.value), true));
el("btn-comfort").addEventListener("click", toggleComfortMode);
document.querySelectorAll(".compass-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const y = Number(btn.dataset.yaw || "0");
    const p = Number(btn.dataset.pitch || "0");
    turnToView(y, p);
  });
});
el("btn-ir").addEventListener("click", toggleIR);
el("btn-rules").addEventListener("click", toggleRulesModal);
el("btn-close-rules").addEventListener("click", closeRulesModal);
el("overlay-rules").addEventListener("click", (ev) => {
  if (ev.target === el("overlay-rules")) closeRulesModal();
});
el("btn-fullscreen").addEventListener("click", toggleFullscreen);
document.addEventListener("fullscreenchange", syncFullscreenButton);
document.addEventListener("webkitfullscreenchange", syncFullscreenButton);

el("btn-music").addEventListener("click", openMusicModal);
el("btn-open-music-modal").addEventListener("click", openMusicModal);
el("btn-close-music").addEventListener("click", closeMusicModal);
el("btn-mute").addEventListener("click", toggleMute);
el("btn-lang").addEventListener("click", toggleLanguage);
el("btn-lang-modal").addEventListener("click", toggleLanguage);
el("btn-start-quick").addEventListener("click", () => startShift("quick"));
el("btn-start-std").addEventListener("click", () => startShift("standard"));
el("btn-replay-quick").addEventListener("click", () => startShift("quick"));
el("btn-replay-std").addEventListener("click", () => startShift("standard"));

// Live Google Flow Music file pickers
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
  const key = ev.key.toLowerCase();
  state.keysHeld.add(key);

  if (key === "m") {
    toggleMute();
    return;
  }
  if (key === "g") {
    if (state.phase === "playing" || isRulesModalOpen()) toggleRulesModal();
    return;
  }
  if (key === "f") {
    if (el("overlay-music").classList.contains("hidden")) openMusicModal();
    else closeMusicModal();
    return;
  }
  if (key === "escape" && isRulesModalOpen()) {
    closeRulesModal();
    return;
  }
  if (state.phase !== "playing") return;

  if (key === "escape") {
    exitMonitor();
    return;
  }
  // In Monitor mode: A/D or ArrowLeft/ArrowRight switches cameras (just like Kritsana!), S backs out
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

  // Booth Mode shortcuts (including [ / ] / - / + FOV zoom & 0 reset)
  if (key === "[" || key === "-") {
    setBoothFov(state.targetFov - 6, false);
    return;
  }
  if (key === "]" || key === "=" || key === "+") {
    setBoothFov(state.targetFov + 6, false);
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
if (audio.probeCustomTracks) {
  audio.probeCustomTracks().then(() => updateMusicStatusUI());
}
const _unlockTitleMusic = () => {
  audio.unlock();
  if (state.phase === "title" && el("overlay-music").classList.contains("hidden")) {
    audio.setMusicState("title");
  }
  window.removeEventListener("pointerdown", _unlockTitleMusic);
  window.removeEventListener("keydown", _unlockTitleMusic);
};
window.addEventListener("pointerdown", _unlockTitleMusic, { once: true });
window.addEventListener("keydown", _unlockTitleMusic, { once: true });

// URL preview helpers for deterministic visual QA
const params = new URLSearchParams(window.location.search);
const preview = params.get("preview");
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
  state.elapsedSec = 70;
  state.irMode = params.get("ir") === "1";
  el("overlay-title").classList.add("hidden");
  const previewAnom = params.get("anomaly");
  if (previewAnom && ANOMALY_BY_ID[previewAnom]) {
    const anom = ANOMALY_BY_ID[previewAnom];
    state.activeByCam[anom.cameraId] = {
      anomalyId: anom.id,
      spawnedAtSec: state.elapsedSec,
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
    state.phase = "jumpscare";
    state.jumpscare = {
      anomalyId: pick.id,
      gender: pick.killerGender || "female",
      elapsedSec: 0.65,
      reason: "boss",
      bossAnomaly: pick,
    };
  }
  syncHUD();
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
