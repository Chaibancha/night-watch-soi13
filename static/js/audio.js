/**
 * Procedural Web Audio Horror Engine + Thai 7-TET Classical Synth + Music Flow Loader
 * (`static/js/audio.js`)
 *
 * Includes:
 *   - Guard booth fan hum + Thai night crickets
 *   - Authentic Thai 7-TET haunting Saw U (ซออู้โหยหวน) + distant Ching (ฉิ่ง/ฉับ)
 *   - Boss Ranat Ek (ระนาดเอก) + Taphon (ตะโพน) panic ostinato synced to heartbeat
 *   - Plug-and-play Google Flow Music BGM slots (title, ambient, boss) + live file picker
 *   - Walkie-talkie radio voiceover playback with PTT squelch + auto BGM ducking
 *   - Visceral jumpscare shriek + metallic Thai gong impact
 */

export class HorrorAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.bgmSynthBus = null;
    this.radioBus = null;
    this.droneGain = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.unlocked = false;
    this.volumes = this._loadSavedVolumes();
    this.camMicCue = null;
    this.camCueTimer = null;

    this.cricketTimer = null;
    this.heartbeatTimer = null;
    this.sawUTimer = null;
    this.chingTimer = null;
    this.chingOpenNext = true;
    this.bossActive = false;
    this.musicState = "stop"; // "title" | "ambient" | "boss" | "stop"
    this.radioPlaying = false;
    this.isChantingVoice = false;
    this.prayerNodes = null;
    this.prayerChingTimer = null;
    this.prayerFadeTimer = null;
    this.prayerAudioEl = null;

    // External Google Flow Music slots: { title, ambient, boss } -> { el, url, label }
    this.bgmSlots = { title: null, ambient: null, boss: null };
    this.radioUrls = {};
    this.prayerUrl = "assets/audio/prayer_chant.mp3";
    this.doorGhostUrls = [
      "assets/audio/door_ghost_1.mp3",
      "assets/audio/door_ghost_2.mp3",
      "assets/audio/door_ghost_3.mp3",
    ];
    this.deathUrls = {
      female: "assets/audio/death_female_scream.mp3",
      male: "assets/audio/death_male_roar.mp3",
    };
    this.currentBgmSlot = null;
    this.currentRadioEl = null;
    this.currentDoorGhost = null;
    this.currentDeathEl = null;
    this.spotHoldNodes = null;
    this.listenerYaw = 0;

    this.probeCustomTracks();
  }

  async probeCustomTracks() {
    try {
      const resp = await fetch("assets/audio/tracks.json", { cache: "no-cache" });
      if (!resp.ok) return;
      const manifest = await resp.json();
      if (manifest.radio && typeof manifest.radio === "object") {
        this.radioUrls = { ...manifest.radio };
      }
      if (typeof manifest.prayer === "string" && manifest.prayer) {
        this.prayerUrl = manifest.prayer;
      }
      if (Array.isArray(manifest.door_ghost) && manifest.door_ghost.length > 0) {
        this.doorGhostUrls = [...manifest.door_ghost];
      }
      if (manifest.death && typeof manifest.death === "object") {
        this.deathUrls = { ...this.deathUrls, ...manifest.death };
      }
      if (manifest.bgm && typeof manifest.bgm === "object") {
        for (const slot of ["title", "ambient", "boss"]) {
          const url = manifest.bgm[slot];
          if (url && !this.bgmSlots[slot]) {
            this._attachBgmSlot(slot, url, url.split("/").pop());
          }
        }
      }
    } catch {
      // Procedural Thai synth works seamlessly even when tracks.json isn't present
    }
  }

  _attachBgmSlot(slot, url, label, isObjectUrl = false) {
    const prev = this.bgmSlots[slot];
    if (prev && prev.el) {
      prev.el.pause();
      if (prev.isObjectUrl && prev.url) URL.revokeObjectURL(prev.url);
    }
    const el = new Audio(url);
    el.loop = true;
    el.preload = this.unlocked ? "auto" : "none";
    el.volume = 0;
    this.bgmSlots[slot] = { el, url, label, isObjectUrl };
    if (this.unlocked && this.musicState === slot) {
      this._syncCustomBgm();
    }
  }

  loadCustomTrackFromFile(slot, file) {
    if (!["title", "ambient", "boss"].includes(slot) || !file) return null;
    const objUrl = URL.createObjectURL(file);
    this._attachBgmSlot(slot, objUrl, file.name, true);
    this.unlock();
    this._syncCustomBgm();
    return file.name;
  }

  clearCustomTrack(slot) {
    const prev = this.bgmSlots[slot];
    if (prev && prev.el) {
      prev.el.pause();
      if (prev.isObjectUrl && prev.url) URL.revokeObjectURL(prev.url);
    }
    this.bgmSlots[slot] = null;
    this._syncCustomBgm();
  }

  getTrackStatus() {
    const out = {};
    for (const slot of ["title", "ambient", "boss"]) {
      out[slot] = this.bgmSlots[slot] ? this.bgmSlots[slot].label : null;
    }
    return out;
  }

  previewSlot(slot) {
    this.unlock();
    this.setMusicState(slot);
  }

  _loadSavedVolumes() {
    const defaults = { master: 0.85, bgm: 0.80, sfx: 0.90, radio: 0.95 };
    try {
      const raw = localStorage.getItem("nw_soi13_volumes_v1");
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      for (const k of ["master", "bgm", "sfx", "radio"]) {
        const v = Number(parsed?.[k]);
        if (Number.isFinite(v)) defaults[k] = Math.min(1, Math.max(0, v));
      }
    } catch {
      // Ignore storage block
    }
    return defaults;
  }

  getVolumes() {
    return { ...this.volumes };
  }

  setChannelVolume(channel, value) {
    if (!["master", "bgm", "sfx", "radio"].includes(channel)) return;
    const clamped = Math.min(1, Math.max(0, Number(value) || 0));
    this.volumes[channel] = clamped;
    try {
      localStorage.setItem("nw_soi13_volumes_v1", JSON.stringify(this.volumes));
    } catch {
      // Ignore storage block
    }
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(this.muted ? 0.0 : this.volumes.master * 0.88, now, 0.04);
      if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(this.volumes.sfx, now, 0.04);
      if (this.bgmSynthBus) this.bgmSynthBus.gain.setTargetAtTime(this.volumes.bgm, now, 0.04);
      if (this.radioBus) this.radioBus.gain.setTargetAtTime(this.volumes.radio, now, 0.04);
    }
    this._syncCustomBgm();
    if (this.currentRadioEl) {
      this.currentRadioEl.volume = Math.min(1, Math.max(0, 0.95 * this.volumes.master * this.volumes.radio));
    }
    if (this.prayerAudioEl && !this.prayerFadeTimer) {
      this.prayerAudioEl.volume = Math.min(1, Math.max(0, 0.96 * this.volumes.master * this.volumes.sfx));
    }
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this._syncCustomBgm();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0.0 : this.volumes.master * 0.88;
    this.master.connect(this.ctx.destination);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.volumes.sfx;
    this.sfxBus.connect(this.master);

    this.bgmSynthBus = this.ctx.createGain();
    this.bgmSynthBus.gain.value = this.volumes.bgm;
    this.bgmSynthBus.connect(this.master);

    this.radioBus = this.ctx.createGain();
    this.radioBus.gain.value = this.volumes.radio;
    this.radioBus.connect(this.master);

    // Pre-bake 2s white noise buffer for static bursts, radio squelch & gong wash
    const len = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    this._startAmbientBoothDrone();
    this._scheduleCrickets();
    this._scheduleThaiSawU();
    this._scheduleDistantChing();
    this.unlocked = true;
    this._syncCustomBgm();
  }

  setMuted(mute) {
    this.muted = Boolean(mute);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0.0 : this.volumes.master * 0.88, this.ctx.currentTime, 0.05);
    }
    this._syncCustomBgm();
    if (this.currentRadioEl) {
      this.currentRadioEl.muted = this.muted;
    }
    if (this.prayerAudioEl) {
      this.prayerAudioEl.muted = this.muted;
    }
    if (this.currentDoorGhost && this.currentDoorGhost.el) {
      this.currentDoorGhost.el.muted = this.muted;
    }
    if (this.currentDeathEl) {
      this.currentDeathEl.muted = this.muted;
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMusicState(mode) {
    if (!["title", "ambient", "boss", "stop"].includes(mode)) return;
    this.musicState = mode;
    this._syncCustomBgm();
  }

  _syncCustomBgm() {
    const activeSlot = this.musicState === "stop" ? null : this.musicState;
    for (const slot of ["title", "ambient", "boss"]) {
      const entry = this.bgmSlots[slot];
      if (!entry || !entry.el) continue;
      if (this.unlocked && !this.muted && slot === activeSlot) {
        const baseVol = slot === "boss" ? 0.56 : slot === "title" ? 0.44 : 0.34;
        let duck = 1.0;
        if (this.radioPlaying) duck = Math.min(duck, 0.42);
        if (this.isChantingVoice) duck = Math.min(duck, 0.48);
        entry.el.volume = Math.min(1, Math.max(0, baseVol * duck * this.volumes.master * this.volumes.bgm));
        if (entry.el.paused) {
          if (entry.el.preload === "none") entry.el.preload = "auto";
          entry.el.play().catch(() => {});
        }
        this.currentBgmSlot = slot;
      } else {
        if (!entry.el.paused) entry.el.pause();
      }
    }
    if (!activeSlot || !this.bgmSlots[activeSlot]) {
      this.currentBgmSlot = null;
    }
  }

  _hasCustomForCurrentState() {
    if (this.musicState === "stop") return false;
    return Boolean(this.bgmSlots[this.musicState]);
  }

  // Thai equidistant 7-tone scale (7-TET)
  _thai7TetHz(step, rootHz = 146.83) {
    return rootHz * Math.pow(2, step / 7);
  }

  _startAmbientBoothDrone() {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.052, now);

    // Thai mains 50Hz hum & old guardhouse fan
    const osc1 = this.ctx.createOscillator();
    osc1.type = "triangle";
    osc1.frequency.value = 50;

    const osc2 = this.ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.value = 99.5;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 175;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(this.droneGain);
    this.droneGain.connect(this.sfxBus || this.master);

    osc1.start();
    osc2.start();
  }

  _scheduleCrickets() {
    if (this.cricketTimer) clearInterval(this.cricketTimer);
    this.cricketTimer = setInterval(() => {
      if (!this.ctx || !this.master || this.muted || this.ctx.state !== "running") return;
      if (Math.random() > 0.44) return;
      const now = this.ctx.currentTime;
      const baseFreq = 3900 + Math.random() * 550;
      const chirps = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < chirps; i += 1) {
        const start = now + i * 0.085;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(baseFreq, start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(0.011, start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.065);
        osc.connect(g);
        g.connect(this.sfxBus || this.master);
        osc.start(start);
        osc.stop(start + 0.075);
      }
    }, 2900);
  }

  // Haunting bowed Thai Saw U (ซออู้) weeping 7-TET phrases
  _scheduleThaiSawU() {
    if (this.sawUTimer) clearInterval(this.sawUTimer);
    const phrases = [
      [0, 2, 3, 2, -1],
      [0, 4, 3, 1, 0],
      [3, 2, 0, -1, 0],
    ];
    this.sawUTimer = setInterval(() => {
      if (!this.ctx || !this.master || this.muted || this.ctx.state !== "running") return;
      if (this.musicState !== "ambient" && this.musicState !== "title") return;
      if (this._hasCustomForCurrentState()) return; // Suppress synth when Music Flow track is active
      if (this.bossActive) return;

      const phrase = phrases[Math.floor(Math.random() * phrases.length)];
      this._playSawUPhrase(phrase, this.musicState === "title" ? 0.042 : 0.036);
    }, 11500);
  }

  _playSawUPhrase(steps, peakGain = 0.04) {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const noteDur = 1.45;
    const totalDur = steps.length * noteDur + 0.9;

    const oscSaw = this.ctx.createOscillator();
    const oscTri = this.ctx.createOscillator();
    oscSaw.type = "sawtooth";
    oscTri.type = "triangle";

    // Vibrato LFO (5.2 Hz weeping wobble)
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 5.2;
    lfoGain.gain.value = 3.2;
    lfo.connect(lfoGain);
    lfoGain.connect(oscSaw.frequency);
    lfoGain.connect(oscTri.frequency);

    // Dual coconut-shell body resonance filters for nasal Saw U tone
    const bp1 = this.ctx.createBiquadFilter();
    bp1.type = "bandpass";
    bp1.frequency.value = 660;
    bp1.Q.value = 3.4;

    const peak = this.ctx.createBiquadFilter();
    peak.type = "peaking";
    peak.frequency.value = 1380;
    peak.Q.value = 2.6;
    peak.gain.value = 7;

    const g = this.ctx.createGain();
    const effGain = this.radioPlaying ? peakGain * 0.4 : peakGain;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(effGain, now + 0.65);
    g.gain.setValueAtTime(effGain * 0.88, now + totalDur - 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, now + totalDur);

    steps.forEach((st, i) => {
      const f = this._thai7TetHz(st, 196.0);
      const tStart = now + i * noteDur;
      if (i === 0) {
        oscSaw.frequency.setValueAtTime(f * 0.96, tStart);
        oscTri.frequency.setValueAtTime(f * 0.96, tStart);
        oscSaw.frequency.linearRampToValueAtTime(f, tStart + 0.35);
        oscTri.frequency.linearRampToValueAtTime(f, tStart + 0.35);
      } else {
        oscSaw.frequency.exponentialRampToValueAtTime(f, tStart + 0.32);
        oscTri.frequency.exponentialRampToValueAtTime(f, tStart + 0.32);
      }
    });

    oscSaw.connect(bp1);
    oscTri.connect(bp1);
    bp1.connect(peak);
    peak.connect(g);
    g.connect(this.bgmSynthBus || this.master);

    oscSaw.start(now);
    oscTri.start(now);
    lfo.start(now);
    oscSaw.stop(now + totalDur + 0.1);
    oscTri.stop(now + totalDur + 0.1);
    lfo.stop(now + totalDur + 0.1);
  }

  // Distant metallic Thai Ching (ฉิ่ง open ring / ฉับ muted)
  _scheduleDistantChing() {
    if (this.chingTimer) clearInterval(this.chingTimer);
    this.chingTimer = setInterval(() => {
      if (!this.ctx || !this.master || this.muted || this.ctx.state !== "running") return;
      if (this.musicState !== "ambient" && this.musicState !== "title") return;
      if (this._hasCustomForCurrentState()) return;
      if (Math.random() > 0.65) return;

      const isOpen = this.chingOpenNext;
      this.chingOpenNext = !this.chingOpenNext;
      this._playChingHit(isOpen, 0.022);
    }, 7600);
  }

  _playChingHit(open, amp = 0.025) {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const decay = open ? 1.55 : 0.13;
    const partials = [
      { f: 3280, w: 1.0 },
      { f: 4720, w: 0.55 },
      { f: 6210, w: 0.32 },
    ];
    partials.forEach((p) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = p.f;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(amp * p.w, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(g);
      g.connect(this.bgmSynthBus || this.master);
      osc.start(now);
      osc.stop(now + decay + 0.05);
    });
  }

  // Rapid Ranat Ek wooden bar hit for Boss panic ostinato
  _playRanatNote(step, startOffset, amp = 0.048) {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime + startOffset;
    const freq = this._thai7TetHz(step, 392.0);
    const osc = this.ctx.createOscillator();
    const oscHarm = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    oscHarm.type = "sine";
    oscHarm.frequency.value = freq * 2.98;
    const gH = this.ctx.createGain();
    gH.gain.value = 0.25;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(amp, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g);
    oscHarm.connect(gH);
    gH.connect(g);
    g.connect(this.bgmSynthBus || this.master);
    osc.start(now);
    oscHarm.start(now);
    osc.stop(now + 0.16);
    oscHarm.stop(now + 0.16);
  }

  // Walkie-talkie PTT squelch burst + beep
  _playSquelch(open = true) {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = open ? 2100 : 1650;
      bp.Q.value = 1.6;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.11, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.radioBus || this.master);
      src.start(now, Math.random() * 1.2, 0.09);
    }
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = open ? 1480 : 1120;
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(g);
    g.connect(this.radioBus || this.master);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playRadio(key, onEnded) {
    if (this.muted) {
      if (onEnded) onEnded();
      return;
    }
    this.unlock();
    const url = this.radioUrls[key] || `assets/audio/radio_${key}.mp3`;
    if (this.currentRadioEl) {
      this.currentRadioEl.pause();
      this.currentRadioEl = null;
    }
    this._playSquelch(true);
    this.radioPlaying = true;
    this._syncCustomBgm();

    const audioEl = new Audio(url);
    audioEl.muted = this.muted;
    audioEl.volume = Math.min(1, Math.max(0, 0.95 * this.volumes.master * this.volumes.radio));
    this.currentRadioEl = audioEl;

    const finish = () => {
      if (this.currentRadioEl === audioEl) this.currentRadioEl = null;
      this.radioPlaying = false;
      this._syncCustomBgm();
      this._playSquelch(false);
      if (onEnded) onEnded();
    };
    audioEl.addEventListener("ended", finish, { once: true });
    audioEl.addEventListener("error", finish, { once: true });

    setTimeout(() => {
      if (this.currentRadioEl === audioEl && !this.muted) {
        audioEl.play().catch(finish);
      }
    }, 95);
  }

  playCamSwitch() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.045);
    clickGain.gain.setValueAtTime(0.14, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(clickGain);
    clickGain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.06);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1850;
      bp.Q.value = 0.8;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.10, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.master);
      src.start(now, Math.random() * 1.1, 0.18);
    }
  }

  playIRToggle(on) {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(on ? 520 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 1040 : 420, now + 0.09);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playScanStart() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.linearRampToValueAtTime(780, now + 0.08);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  startSpotHold() {
    if (!this.ctx || !this.master || this.muted || this.spotHoldNodes) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const oscSub = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(260, now);
    oscSub.type = "sine";
    oscSub.frequency.setValueAtTime(130, now);

    bp.type = "lowpass";
    bp.frequency.setValueAtTime(920, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.065, now + 0.09);

    osc.connect(bp);
    oscSub.connect(bp);
    bp.connect(gain);
    gain.connect(this.master);

    osc.start(now);
    oscSub.start(now);
    this.spotHoldNodes = { osc, oscSub, bp, gain };
  }

  updateSpotHold(progress) {
    if (!this.spotHoldNodes || !this.ctx) return;
    const p = Math.min(1, Math.max(0, progress));
    const now = this.ctx.currentTime;
    this.spotHoldNodes.osc.frequency.setTargetAtTime(260 + p * 540, now, 0.04);
    this.spotHoldNodes.oscSub.frequency.setTargetAtTime(130 + p * 270, now, 0.04);
    this.spotHoldNodes.bp.frequency.setTargetAtTime(920 + p * 1600, now, 0.04);
    this.spotHoldNodes.gain.gain.setTargetAtTime(this.muted ? 0.0 : (0.055 + p * 0.055), now, 0.04);
  }

  stopSpotHold() {
    if (!this.spotHoldNodes || !this.ctx) return;
    const { osc, oscSub, gain } = this.spotHoldNodes;
    this.spotHoldNodes = null;
    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.03);
      osc.stop(now + 0.12);
      oscSub.stop(now + 0.12);
    } catch {
      // Already stopped
    }
  }

  playReportSuccess() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const start = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.11, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.30);
    });
  }

  playReportFail() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    [140, 122].forEach((freq, idx) => {
      const start = now + idx * 0.16;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = freq;
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 420;
      g.gain.setValueAtTime(0.12, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.16);
    });
  }

  playDoorKnock() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.22, 0.44].forEach((off) => {
      const start = now + off;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(115, start);
      osc.frequency.exponentialRampToValueAtTime(42, start + 0.09);
      g.gain.setValueAtTime(0.28, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.12);
    });
  }

  playMonitorZoom(entering = true) {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(entering ? 190 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(entering ? 460 : 165, now + 0.14);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playCrisisAlarm() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    // Heavy pounding + low dread horn warning
    [0, 0.24, 0.48].forEach((off) => {
      const start = now + off;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(118, start);
      osc.frequency.exponentialRampToValueAtTime(34, start + 0.14);
      g.gain.setValueAtTime(0.32, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 0.18);
    });
    const horn = this.ctx.createOscillator();
    const hg = this.ctx.createGain();
    horn.type = "sawtooth";
    horn.frequency.setValueAtTime(110, now);
    horn.frequency.linearRampToValueAtTime(98, now + 0.9);
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 310;
    hg.gain.setValueAtTime(0.0001, now);
    hg.gain.exponentialRampToValueAtTime(0.11, now + 0.08);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    horn.connect(lp);
    lp.connect(hg);
    hg.connect(this.master);
    horn.start(now);
    horn.stop(now + 0.98);
  }

  playPaperRustle(opening = true) {
    if (!this.ctx || !this.master || this.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(opening ? 1950 : 1550, now);
    bp.frequency.linearRampToValueAtTime(opening ? 2850 : 1150, now + 0.11);
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(now, Math.random() * 0.8, 0.14);
  }

  _computeDoorSpatial(listenerYaw, doorYaw = 278) {
    const diff = ((doorYaw - listenerYaw + 540) % 360) - 180;
    const rad = (diff * Math.PI) / 180;
    const pan = Math.max(-0.86, Math.min(0.86, Math.sin(rad) * 0.86));
    // Slightly attenuate when door is directly behind the player's head
    const facingFactor = 0.72 + 0.28 * ((Math.cos(rad) + 1) * 0.5);
    return { pan, gain: 0.96 * facingFactor };
  }

  updateListenerYaw(yawDeg) {
    this.listenerYaw = ((yawDeg % 360) + 360) % 360;
    if (!this.currentDoorGhost || !this.ctx) return;
    const { pan, gain } = this._computeDoorSpatial(this.listenerYaw);
    const now = this.ctx.currentTime;
    if (this.currentDoorGhost.panner) {
      this.currentDoorGhost.panner.pan.setTargetAtTime(pan, now, 0.05);
    }
    if (this.currentDoorGhost.gainNode) {
      this.currentDoorGhost.gainNode.gain.setTargetAtTime(gain, now, 0.06);
    }
  }

  playDoorGhostVoice(variantIdx = 0, listenerYaw = 0, onEnded = null) {
    if (this.muted) {
      if (onEnded) onEnded();
      return;
    }
    this.unlock();
    this.listenerYaw = ((listenerYaw % 360) + 360) % 360;
    const urls = this.doorGhostUrls;
    if (!urls || !urls.length) {
      if (onEnded) onEnded();
      return;
    }
    if (this.currentDoorGhost && this.currentDoorGhost.el) {
      this.currentDoorGhost.el.pause();
      this.currentDoorGhost = null;
    }

    const url = urls[Math.abs(variantIdx) % urls.length];
    const el = new Audio(url);
    el.muted = this.muted;
    el.preload = "auto";

    let panner = null;
    let gainNode = null;
    const { pan, gain } = this._computeDoorSpatial(this.listenerYaw);

    if (this.ctx && this.master) {
      try {
        const srcNode = this.ctx.createMediaElementSource(el);
        gainNode = this.ctx.createGain();
        gainNode.gain.value = gain;
        if (typeof this.ctx.createStereoPanner === "function") {
          panner = this.ctx.createStereoPanner();
          panner.pan.value = pan;
          srcNode.connect(panner);
          panner.connect(gainNode);
        } else {
          srcNode.connect(gainNode);
        }
        gainNode.connect(this.sfxBus || this.master);
        el.volume = 1.0;
      } catch {
        el.volume = Math.min(1, Math.max(0, 0.90 * this.volumes.master * this.volumes.sfx));
      }
    } else {
      el.volume = Math.min(1, Math.max(0, 0.90 * this.volumes.master * this.volumes.sfx));
    }

    const ghostHandle = { el, panner, gainNode };
    this.currentDoorGhost = ghostHandle;

    const cleanup = () => {
      if (this.currentDoorGhost === ghostHandle) {
        this.currentDoorGhost = null;
      }
      if (onEnded) onEnded();
    };
    el.addEventListener("ended", cleanup, { once: true });
    el.addEventListener("error", cleanup, { once: true });
    el.play().catch(cleanup);
  }

  startPrayerChant() {
    if (!this.ctx || !this.master || this.muted || this.prayerNodes) return;
    if (this.prayerFadeTimer) {
      clearInterval(this.prayerFadeTimer);
      this.prayerFadeTimer = null;
    }
    const now = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.046, now + 0.25);

    // Subtle low temple resonance bed underneath the real spoken Buddhist prayer voice
    const f1 = this.ctx.createBiquadFilter();
    f1.type = "bandpass";
    f1.frequency.value = 520;
    f1.Q.value = 2.4;

    const f2 = this.ctx.createBiquadFilter();
    f2.type = "peaking";
    f2.frequency.value = 1080;
    f2.Q.value = 2.0;
    f2.gain.value = 5;

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 2.2;
    lfoGain.gain.value = 0.015;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);

    const oscs = [110, 165, 220].map((freq, idx) => {
      const o = this.ctx.createOscillator();
      o.type = idx === 0 ? "sawtooth" : "triangle";
      o.frequency.value = freq;
      o.connect(f1);
      o.start(now);
      return o;
    });

    f1.connect(f2);
    f2.connect(gain);
    gain.connect(this.master);
    lfo.start(now);

    this._playChingHit(true, 0.03);
    this.prayerChingTimer = setInterval(() => {
      if (!this.muted && this.prayerNodes) this._playChingHit(true, 0.022);
    }, 950);
    this.prayerNodes = { oscs, lfo, gain };

    // Real spoken Thai Buddhist chant ("นะโม ตัสสะ ภะคะวะโต...")
    this.isChantingVoice = true;
    this._syncCustomBgm();
    try {
      if (!this.prayerAudioEl) {
        this.prayerAudioEl = new Audio(this.prayerUrl);
        this.prayerAudioEl.loop = true;
        this.prayerAudioEl.preload = "auto";
      }
      this.prayerAudioEl.pause();
      this.prayerAudioEl.currentTime = 0;
      this.prayerAudioEl.playbackRate = 1.16;
      this.prayerAudioEl.volume = Math.min(1, Math.max(0, 0.96 * this.volumes.master * this.volumes.sfx));
      this.prayerAudioEl.muted = this.muted;
      this.prayerAudioEl.play().catch(() => {});
    } catch {
      // Synth chant remains active if HTMLAudioElement is blocked
    }
  }

  stopPrayerChant(completed = false) {
    if (this.prayerChingTimer) {
      clearInterval(this.prayerChingTimer);
      this.prayerChingTimer = null;
    }
    this.isChantingVoice = false;
    this._syncCustomBgm();

    if (this.prayerFadeTimer) {
      clearInterval(this.prayerFadeTimer);
      this.prayerFadeTimer = null;
    }
    if (this.prayerAudioEl) {
      if (completed && !this.muted && !this.prayerAudioEl.paused) {
        const elRef = this.prayerAudioEl;
        let steps = 0;
        const startVol = elRef.volume;
        this.prayerFadeTimer = setInterval(() => {
          steps += 1;
          elRef.volume = Math.max(0, startVol * (1 - steps / 7));
          if (steps >= 7) {
            clearInterval(this.prayerFadeTimer);
            this.prayerFadeTimer = null;
            elRef.pause();
            elRef.currentTime = 0;
          }
        }, 160);
      } else {
        this.prayerAudioEl.pause();
        this.prayerAudioEl.currentTime = 0;
      }
    }

    if (!this.prayerNodes || !this.ctx) return;
    const { oscs, lfo, gain } = this.prayerNodes;
    this.prayerNodes = null;
    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.08);
      oscs.forEach((o) => o.stop(now + 0.25));
      lfo.stop(now + 0.25);
    } catch {
      // Already stopped
    }
  }

  playSacredChant() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const partials = [
      { freq: 528, amp: 0.18, decay: 2.8 },
      { freq: 792, amp: 0.11, decay: 2.1 },
      { freq: 1062, amp: 0.07, decay: 1.5 },
      { freq: 264, amp: 0.14, decay: 3.1 },
    ];
    partials.forEach((p) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = p.freq;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(p.amp, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + p.decay + 0.08);
    });
    [132, 198, 264].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      osc.type = "triangle";
      osc.frequency.value = freq;
      lp.type = "lowpass";
      lp.frequency.value = 340;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.055, now + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 2.5);
    });
  }

  setBossHeartbeat(active) {
    if (active === this.bossActive) return;
    this.bossActive = active;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (!active) return;

    const pattern = [0, 3, 4, 6, 7];
    let stepCursor = 0;

    const pulse = () => {
      if (!this.ctx || !this.master || this.muted || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      // Double heartbeat / low Taphon thump
      [0, 0.21].forEach((off, idx) => {
        const start = now + off;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(idx === 0 ? 64 : 52, start);
        osc.frequency.exponentialRampToValueAtTime(30, start + 0.14);
        g.gain.setValueAtTime(idx === 0 ? 0.34 : 0.22, start);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
        osc.connect(g);
        g.connect(this.master);
        osc.start(start);
        osc.stop(start + 0.2);
      });

      // Procedural Thai Ranat Ek panic ostinato (only when no custom Boss Music Flow MP3 loaded)
      if (!this.bgmSlots.boss) {
        for (let k = 0; k < 4; k += 1) {
          const st = pattern[(stepCursor + k) % pattern.length];
          this._playRanatNote(st, k * 0.22, 0.044);
        }
        stepCursor = (stepCursor + 2) % pattern.length;
      }
    };
    pulse();
    this.heartbeatTimer = setInterval(pulse, 920);
  }

  playJumpscare(gender = "female") {
    if (!this.ctx || !this.master || this.muted) return;
    if (this.currentDoorGhost && this.currentDoorGhost.el) {
      this.currentDoorGhost.el.pause();
      this.currentDoorGhost = null;
    }

    const isMale = gender === "male";
    const clipUrl = isMale ? this.deathUrls.male : this.deathUrls.female;
    if (clipUrl) {
      try {
        if (this.currentDeathEl) this.currentDeathEl.pause();
        const deathEl = new Audio(clipUrl);
        deathEl.muted = this.muted;
        deathEl.volume = Math.min(1, Math.max(0, 0.98 * this.volumes.master * this.volumes.sfx));
        this.currentDeathEl = deathEl;
        deathEl.play().catch(() => {});
      } catch {
        // Fallback to Web Audio synth layers below
      }
    }

    const now = this.ctx.currentTime;

    // Sub-bass impact drop (95 -> 28 Hz)
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(isMale ? 84 : 102, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.9);
    subG.gain.setValueAtTime(isMale ? 0.46 : 0.36, now);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    sub.connect(subG);
    subG.connect(this.master);
    sub.start(now);
    sub.stop(now + 1.2);

    // Metallic clashing Thai gong/cymbal burst
    [198, 287, 412, 683, 1140].forEach((f) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.94, now + 1.1);
      g.gain.setValueAtTime(0.045, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 1.28);
    });

    // Subtle gender-tuned harmonic accent behind the real scream/roar MP3
    const cluster = isMale ? [78, 116, 154, 232] : [640, 880, 1320, 1760];
    cluster.forEach((freq) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * (isMale ? 0.62 : 0.82), now + 1.1);
      g.gain.setValueAtTime(0.036, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 1.25);
    });

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
      src.connect(g);
      g.connect(this.master);
      src.start(now, 0, 1.15);
    }
  }

  playVictory() {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    [392.0, 493.88, 587.33, 783.99].forEach((freq, idx) => {
      const start = now + idx * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.12, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 1.2);
      osc.connect(g);
      g.connect(this.master);
      osc.start(start);
      osc.stop(start + 1.25);
    });
  }

  setCameraMicCue(cueType) {
    const nextCue = cueType || null;
    if (this.camMicCue === nextCue) return;
    this.camMicCue = nextCue;
    if (this.camCueTimer) {
      clearInterval(this.camCueTimer);
      this.camCueTimer = null;
    }
    if (!nextCue) return;
    setTimeout(() => {
      if (this.camMicCue === nextCue) this._playCamMicCueOnce(nextCue);
    }, 240);
    this.camCueTimer = setInterval(() => {
      if (this.camMicCue === nextCue) this._playCamMicCueOnce(nextCue);
    }, 2450);
  }

  _playCamMicCueOnce(cueType) {
    if (!this.ctx || !this.master || this.muted || this.ctx.state !== "running") return;
    const outBus = this.sfxBus || this.master;
    const now = this.ctx.currentTime;

    if (cueType === "cry") {
      // Distant weeping female formant sob through condenser CCTV mic
      [0, 0.44].forEach((off, idx) => {
        const t0 = now + off;
        const dur = idx === 0 ? 0.36 : 0.62;
        const osc = this.ctx.createOscillator();
        const lfo = this.ctx.createOscillator();
        const lfoG = this.ctx.createGain();
        const bp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();

        osc.type = "sawtooth";
        const fStart = idx === 0 ? 685 : 640;
        const fEnd = idx === 0 ? 590 : 495;
        osc.frequency.setValueAtTime(fStart, t0);
        osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);

        lfo.frequency.value = 6.4;
        lfoG.gain.value = 11;
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);

        bp.type = "bandpass";
        bp.frequency.value = 1180;
        bp.Q.value = 3.2;

        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.036 : 0.045, t0 + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(bp);
        bp.connect(g);
        g.connect(outBus);
        osc.start(t0);
        lfo.start(t0);
        osc.stop(t0 + dur + 0.04);
        lfo.stop(t0 + dur + 0.04);
      });
    } else if (cueType === "whisper") {
      // Eerie aspirated walkie-static whisper syllables ("วอ... สอง...")
      if (!this.noiseBuffer) return;
      [0, 0.32, 0.72].forEach((off, idx) => {
        const t0 = now + off;
        const dur = idx === 2 ? 0.42 : 0.22;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(idx === 1 ? 2250 : 1680, t0);
        bp.Q.value = 4.2;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.065, t0 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(bp);
        bp.connect(g);
        g.connect(outBus);
        src.start(t0, Math.random() * 0.9, dur + 0.02);
      });
    } else if (cueType === "giggle") {
      // Creepy 3-note childlike topknot spirit giggle echoing in concrete stairwell
      [960, 1130, 910].forEach((freq, idx) => {
        const t0 = now + idx * 0.17;
        const osc = this.ctx.createOscillator();
        const bp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t0);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.88, t0 + 0.13);
        bp.type = "bandpass";
        bp.frequency.value = 1650;
        bp.Q.value = 2.4;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.052, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
        osc.connect(bp);
        bp.connect(g);
        g.connect(outBus);
        osc.start(t0);
        osc.stop(t0 + 0.15);
      });
    }
  }

  playResidualMimicSting() {
    if (!this.ctx || !this.master || this.muted) return;
    const outBus = this.sfxBus || this.master;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = "sawtooth";
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.28);
    sg.gain.setValueAtTime(0.22, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
    sub.connect(sg);
    sg.connect(outBus);
    sub.start(now);
    sub.stop(now + 0.32);
  }

  dispose() {
    this.setCameraMicCue(null);
    this.stopPrayerChant();
    this.stopSpotHold();
    [this.cricketTimer, this.heartbeatTimer, this.sawUTimer, this.chingTimer].forEach((id) => {
      if (id) clearInterval(id);
    });
    for (const slot of ["title", "ambient", "boss"]) {
      this.clearCustomTrack(slot);
    }
    if (this.currentRadioEl) this.currentRadioEl.pause();
    if (this.currentDoorGhost && this.currentDoorGhost.el) this.currentDoorGhost.el.pause();
    if (this.currentDeathEl) this.currentDeathEl.pause();
    if (this.ctx) this.ctx.close().catch(() => {});
  }
}
