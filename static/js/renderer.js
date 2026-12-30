/**
 * Night Watch: Soi 13 (กะดึก: กล้องผีซอย 13)
 * 1280×720 2.5D Canvas CCTV renderer with 6 Thai dormitory rooms,
 * all 24 distinct anomaly visuals, IR Night Vision, pre-baked grain tile,
 * CRT scanlines, static switch bursts, and authentic DVR OSD.
 */

const W = 1280;
const H = 720;

export class CCTVRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = canvas.getContext("2d");

    // Offscreen scene buffer so camera/negative/RGB glitch passes stay crisp & fast
    this.sceneCanvas = document.createElement("canvas");
    this.sceneCanvas.width = W;
    this.sceneCanvas.height = H;
    this.sctx = this.sceneCanvas.getContext("2d");

    // Pre-baked 256×256 noise tile for 60 FPS CCTV grain
    this.noiseTile = document.createElement("canvas");
    this.noiseTile.width = 256;
    this.noiseTile.height = 256;
    this._bakeNoiseTile();

    // Pre-baked scanline pattern
    this.scanPattern = this._bakeScanPattern();

    // Photorealistic CCTV, Live Veo Video Loops & 360° Guard Booth Panorama cache (v1.1)
    this.baseImages = {};
    this.anomalyImages = {};
    this.anomalyVideos = {};
    this.activeVideoId = null;
    this.boothImages = {};
    this.boothPano = { base: null, threat: null, meta: null };
    this.assetsLoaded = 0;
    this.assetsTotal = 0;
    this.preloadAssets();
  }

  getLoadProgress() {
    const total = Math.max(1, this.assetsTotal);
    const loaded = Math.min(total, this.assetsLoaded);
    return { loaded, total, ratio: loaded / total };
  }

  preloadAssets() {
    const markDone = () => {
      this.assetsLoaded += 1;
    };

    const loadOne = (src, store, key) => {
      this.assetsTotal += 1;
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        markDone();
      };
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        store[key] = img;
        done();
      };
      img.onerror = done;
      img.src = src;
    };

    const loadVideoLoop = (anomId, src) => {
      this.assetsTotal += 1;
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        markDone();
      };
      const vid = document.createElement("video");
      vid.src = src;
      vid.muted = true;
      vid.loop = false;
      vid.playsInline = true;
      vid.preload = "metadata";
      // After emerging from the exact 00:00 baseline start frame on first pass, loop the active emerged phase (1.75s..end)!
      vid.addEventListener("ended", () => {
        try {
          vid.currentTime = Math.min(1.75, Math.max(0, (vid.duration || 8) * 0.22));
          vid.play().catch(() => {});
        } catch {
          // Ignore seek race
        }
      });
      vid.addEventListener("loadedmetadata", done, { once: true });
      vid.addEventListener("loadeddata", done, { once: true });
      vid.addEventListener("error", done, { once: true });
      this.anomalyVideos[anomId] = vid;
    };

    // Pre-register all 6 baseline-matched Google Flow live-motion CCTV horror video feeds (CAM 01..CAM 06!)
    const liveVideoMap = {
      c1_wet_footprints: "assets/videos/anom_corridor_walk.mp4",
      c2_pret_boss: "assets/videos/anom_courtyard_pret.mp4",
      c3_raincoat_man: "assets/videos/anom_lobby_intruder.mp4",
      c4_washer_face: "assets/videos/anom_laundry_ghost.mp4",
      c5_nangram_boss: "assets/videos/anom_nangram_dance.mp4",
      c6_door_hands_boss: "assets/videos/anom_stairs_door.mp4",
    };
    Object.entries(liveVideoMap).forEach(([aid, vsrc]) => loadVideoLoop(aid, vsrc));

    fetch("assets/manifest.json", { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((manifest) => {
        if (!manifest) return;
        Object.entries(manifest.cameras || {}).forEach(([camId, relPath]) => {
          loadOne(relPath, this.baseImages, camId);
        });
        Object.entries(manifest.anomalies || {}).forEach(([anomId, relPath]) => {
          loadOne(relPath, this.anomalyImages, anomId);
        });
        Object.entries(manifest.booth || {}).forEach(([wallKey, relPath]) => {
          loadOne(relPath, this.boothImages, wallKey);
        });
        if (manifest.booth_pano) {
          this.boothPano.meta = manifest.booth_pano;
          if (manifest.booth_pano.base) loadOne(manifest.booth_pano.base, this.boothPano, "base");
          if (manifest.booth_pano.threat) loadOne(manifest.booth_pano.threat, this.boothPano, "threat");
        }
      })
      .catch(() => {
        // Fallback smoothly to procedural 2.5D rooms when assets manifest isn't present
      });
  }

  _bakeNoiseTile() {
    const nctx = this.noiseTile.getContext("2d");
    const img = nctx.createImageData(256, 256);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.random() * 255;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 28 + Math.random() * 24;
    }
    nctx.putImageData(img, 0, 0);
  }

  _bakeScanPattern() {
    const p = document.createElement("canvas");
    p.width = 4;
    p.height = 4;
    const pctx = p.getContext("2d");
    pctx.fillStyle = "rgba(0,0,0,0.22)";
    pctx.fillRect(0, 0, 4, 2);
    return this.ctx.createPattern(p, "repeat");
  }

  render(state) {
    const {
      camera,
      anomalyId,
      isBoss,
      bossRemaining,
      irMode,
      irOnly = false,
      audioCue = null,
      viewDurationSec = 0,
      anomalyAgeSec = 0,
      residualFlash = null,
      staticBurst,
      rgbClearBurst = 0,
      spotHold = null,
      spotResultFlash = null,
      clockText,
      lang,
      t,
      chantFlash,
      powerFlicker,
      referenceView,
      binderBattery,
    } = state;

    const sctx = this.sctx;
    sctx.save();
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, W, H);

    const liveSignalAnom =
      anomalyId === "c3_curse_osd" ||
      anomalyId === "c4_negative_split" ||
      anomalyId === "c6_glitch_666";

    // Sync active live CCTV video loop playback (pause non-viewed video feeds to save CPU)
    const desiredVidId = (!referenceView && !liveSignalAnom && anomalyId && this.anomalyVideos[anomalyId])
      ? anomalyId
      : null;
    if (this.activeVideoId !== desiredVidId) {
      if (this.activeVideoId && this.anomalyVideos[this.activeVideoId]) {
        try {
          this.anomalyVideos[this.activeVideoId].pause();
        } catch {
          // Ignore
        }
      }
      this.activeVideoId = desiredVidId;
      if (desiredVidId && this.anomalyVideos[desiredVidId]) {
        const vEl = this.anomalyVideos[desiredVidId];
        if (vEl.preload !== "auto") vEl.preload = "auto";
        const targetAge = anomalyAgeSec;
        vEl.play()
          .then(() => {
            try {
              const dur = vEl.duration || 8;
              if (targetAge >= 1.2 && dur > 2.6 && vEl.currentTime < 1.0) {
                const loopSpan = Math.max(1.0, dur - 2.0);
                vEl.currentTime = 1.75 + ((targetAge - 1.2) % loopSpan);
              }
            } catch {
              // Ignore seek race
            }
          })
          .catch(() => {});
      }
    } else if (desiredVidId && this.anomalyVideos[desiredVidId]?.paused) {
      this.anomalyVideos[desiredVidId].play().catch(() => {});
    }

    const activeVid = desiredVidId ? this.anomalyVideos[desiredVidId] : null;
    const usedLiveVideo = Boolean(activeVid && activeVid.readyState >= 2 && activeVid.videoWidth > 0);

    const photoToDraw = referenceView
      ? this.baseImages[camera.id]
      : (!liveSignalAnom && anomalyId && this.anomalyImages[anomalyId])
        ? this.anomalyImages[anomalyId]
        : this.baseImages[camera.id];

    const usedPhoto = usedLiveVideo || Boolean(photoToDraw && photoToDraw.complete && photoToDraw.naturalWidth > 0);

    if (usedLiveVideo) {
      this._drawPhotoFrame(sctx, activeVid, anomalyId, isBoss && !referenceView, t, false, true);
    } else if (usedPhoto) {
      this._drawPhotoFrame(sctx, photoToDraw, anomalyId, isBoss && !referenceView, t, Boolean(referenceView), false);
    } else {
      // Graceful procedural fallback before photo assets finish loading
      switch (camera.id) {
        case "cam01":
          this._drawCam01Corridor(sctx, referenceView ? null : anomalyId, t, irMode);
          break;
        case "cam02":
          this._drawCam02Shrine(sctx, referenceView ? null : anomalyId, t, irMode);
          break;
        case "cam03":
          this._drawCam03Lobby(sctx, referenceView ? null : anomalyId, t, irMode);
          break;
        case "cam04":
          this._drawCam04Laundry(sctx, referenceView ? null : anomalyId, t, irMode);
          break;
        case "cam05":
          this._drawCam05Storage(sctx, referenceView ? null : anomalyId, t, irMode);
          break;
        case "cam06":
          this._drawCam06Stairs(sctx, referenceView ? null : anomalyId, t, irMode);
          break;
        default:
          this._drawCam01Corridor(sctx, referenceView ? null : anomalyId, t, irMode);
      }
    }

    if (!referenceView) {
      this._drawAmbientRoomLife(sctx, camera.id, anomalyId, usedLiveVideo, t);
    }
    if (!referenceView && anomalyId) {
      if (irOnly) {
        this._drawIRSpectralEntity(sctx, anomalyId, irMode, t);
      }
      if (!usedLiveVideo) {
        this._drawLiveAnomalyMotion(sctx, anomalyId, viewDurationSec, irMode, t);
      }
    }
    sctx.restore();

    // Main canvas post-processing pass
    const ctx = this.ctx;
    ctx.save();
    ctx.clearRect(0, 0, W, H);

    if (!referenceView && anomalyId === "c4_negative_split") {
      this._blitNegativeSplit(ctx, t);
    } else if ((!referenceView && anomalyId === "c6_glitch_666") || rgbClearBurst > 0) {
      this._blitRGBGlitch(ctx, t);
    } else {
      ctx.drawImage(this.sceneCanvas, 0, 0);
      // Subtle wide-angle lens lateral chromatic fringe on photorealistic feed
      if (usedPhoto && !referenceView) {
        ctx.save();
        ctx.globalAlpha = 0.11;
        ctx.globalCompositeOperation = "screen";
        ctx.drawImage(this.sceneCanvas, -3, 0);
        ctx.drawImage(this.sceneCanvas, 3, 0);
        ctx.restore();
      }
    }

    // Tone grading (Low-light cold CCTV vs IR Night Vision vs Warm Sepia Reference Snapshot)
    if (referenceView) {
      ctx.fillStyle = "rgba(212, 148, 58, 0.14)";
      ctx.fillRect(0, 0, W, H);
    } else if (irMode) {
      ctx.save();
      ctx.globalCompositeOperation = "color";
      ctx.fillStyle = "#9fb7a2";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const irBeam = ctx.createRadialGradient(W * 0.5, H * 0.52, 60, W * 0.5, H * 0.52, 640);
      irBeam.addColorStop(0, "rgba(195, 224, 196, 0.24)");
      irBeam.addColorStop(0.65, "rgba(130, 165, 134, 0.08)");
      irBeam.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = irBeam;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    } else {
      ctx.fillStyle = "rgba(12, 20, 19, 0.16)";
      ctx.fillRect(0, 0, W, H);
    }

    // Signal anomaly overlay: c3_curse_osd
    if (!referenceView && anomalyId === "c3_curse_osd") {
      this._drawCurseOSDOverlay(ctx, t, lang);
    }

    // Fluorescent power flicker dip
    if (!referenceView && powerFlicker > 0) {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.62, powerFlicker)})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Rolling analog hum bar
    if (!referenceView) {
      const humY = ((t * 58) % (H + 140)) - 70;
      const humGrad = ctx.createLinearGradient(0, humY - 55, 0, humY + 55);
      humGrad.addColorStop(0, "rgba(255,255,255,0)");
      humGrad.addColorStop(0.5, irMode ? "rgba(210,240,210,0.085)" : "rgba(215,220,205,0.055)");
      humGrad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = humGrad;
      ctx.fillRect(0, humY - 55, W, 110);
    }

    // Pre-baked moving noise grain
    const ox = -Math.floor(Math.random() * 256);
    const oy = -Math.floor(Math.random() * 256);
    ctx.save();
    ctx.globalAlpha = referenceView ? 0.18 : (irMode ? 0.50 : 0.28);
    for (let y = oy; y < H; y += 256) {
      for (let x = ox; x < W; x += 256) {
        ctx.drawImage(this.noiseTile, x, y);
      }
    }
    ctx.restore();

    // Scanlines
    if (!referenceView && this.scanPattern) {
      ctx.fillStyle = this.scanPattern;
      ctx.fillRect(0, 0, W, H);
    }

    // Heavy CRT / dome lens edge vignette
    const vig = ctx.createRadialGradient(W / 2, H / 2, 270, W / 2, H / 2, 790);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(0.76, "rgba(0,0,0,0.22)");
    vig.addColorStop(1, "rgba(0,0,0,0.68)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Reference Snapshot Polaroid border & stamp when holding [Tab]
    if (referenceView) {
      ctx.save();
      ctx.strokeStyle = "#d4943a";
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);
      ctx.fillStyle = "rgba(18, 16, 12, 0.90)";
      ctx.fillRect(W / 2 - 260, 26, 520, 44);
      ctx.strokeStyle = "#d4943a";
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 260, 26, 520, 44);
      ctx.font = 'bold 21px "Leelawadee UI", "Consolas", sans-serif';
      ctx.fillStyle = "#f7e2b5";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const pct = Math.round(binderBattery ?? 100);
      const stamp = lang === "en"
        ? `00:00 BASELINE SNAPSHOT • BATTERY ${pct}%`
        : `แฟ้มภาพอ้างอิงต้นกะ (00:00) • แบต ${pct}%`;
      ctx.fillText(stamp, W / 2, 49);
      ctx.restore();
    }

    // Sacred Chant golden ripple flash
    if (chantFlash > 0) {
      ctx.fillStyle = `rgba(224, 169, 59, ${chantFlash * 0.42})`;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(255, 224, 130, ${chantFlash * 0.8})`;
      ctx.lineWidth = 6;
      const r = (1 - chantFlash) * 760 + 80;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Camera switch analog static burst
    if (staticBurst > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.92, staticBurst * 1.1);
      ctx.fillStyle = "#161918";
      ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 6) {
        const shade = Math.floor(40 + Math.random() * 195);
        ctx.fillStyle = `rgb(${shade},${shade + 4},${shade})`;
        ctx.fillRect(0, y, W, 3 + Math.random() * 4);
      }
      ctx.restore();
    }

    // Once-per-shift Residual Mimic Echo Flash right after banishing an anomaly!
    if (!referenceView && residualFlash && residualFlash.timer > 0) {
      this._drawResidualMimicFlash(ctx, residualFlash.anomalyId, residualFlash.timer, t);
    }

    // Authentic DVR On-Screen Display (hidden inside clean reference frame top corner)
    this._drawOSD(
      ctx,
      camera,
      referenceView ? null : anomalyId,
      referenceView ? false : isBoss,
      bossRemaining,
      referenceView ? "00:00:00" : clockText,
      referenceView ? false : irMode,
      lang,
      t,
      referenceView ? null : audioCue
    );

    // Spatial Click/Touch-and-Hold Progress Ring & Result Reticle (v0.7)
    if (!referenceView && spotHold && spotHold.progress > 0.04) {
      this._drawSpotHoldReticle(ctx, spotHold.normX * W, spotHold.normY * H, spotHold.progress);
    }
    if (spotResultFlash && spotResultFlash.timer > 0) {
      this._drawSpotResultFlash(ctx, spotResultFlash);
    }

    ctx.restore();
  }

  _drawSpotHoldReticle(ctx, cx, cy, progress) {
    const p = Math.min(1, Math.max(0, progress));
    const r = 46;
    ctx.save();

    // Soft dark backing ring so white/amber progress arc pops on bright & dark pixels alike
    ctx.strokeStyle = "rgba(8, 10, 9, 0.78)";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle full circle track
    ctx.strokeStyle = "rgba(220, 226, 218, 0.28)";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Active progress arc (clockwise from 12 o'clock)
    const startA = -Math.PI / 2;
    const endA = startA + p * Math.PI * 2;
    ctx.strokeStyle = p > 0.8 ? "#ffd175" : "#f4f1e8";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, endA);
    ctx.stroke();

    // 4 outer DVR target ticks + center pinpoint
    ctx.strokeStyle = "rgba(244, 241, 232, 0.78)";
    ctx.lineWidth = 2;
    const innerT = r + 7;
    const outerT = r + 16;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx * innerT, cy + dy * innerT);
      ctx.lineTo(cx + dx * outerT, cy + dy * outerT);
      ctx.stroke();
    });

    ctx.fillStyle = "#ffd175";
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawSpotResultFlash(ctx, flash) {
    const cx = flash.normX * W;
    const cy = flash.normY * H;
    const alpha = Math.min(1, flash.timer / 0.55);
    ctx.save();
    if (flash.ok) {
      const r = 34 + (1 - alpha) * 38;
      ctx.strokeStyle = `rgba(130, 232, 162, ${alpha})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = `rgba(235, 72, 66, ${alpha})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 36, 0, Math.PI * 2);
      ctx.stroke();
      const s = 14;
      ctx.beginPath();
      ctx.moveTo(cx - s, cy - s);
      ctx.lineTo(cx + s, cy + s);
      ctx.moveTo(cx + s, cy - s);
      ctx.lineTo(cx - s, cy + s);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawPhotoFrame(ctx, img, anomalyId, isBoss, t, referenceView, isLiveVideo = false) {
    // Identical 1.012 base scale between 00:00 reference photo and live start-frame-matched video -> 0.0px shift on [Tab]!
    let scale = 1.012;
    let dx = 0;
    let dy = 0;

    if (!referenceView && !isLiveVideo) {
      // Subtle sensor micro-breathing so still surveillance photo feels alive
      scale += Math.sin(t * 0.65) * 0.004;
      if (isBoss) {
        scale += 0.018 + Math.sin(t * 2.4) * 0.01;
      }
      if (anomalyId === "c6_door_hands_boss") {
        dx = Math.sin(t * 42) * 7;
        dy = Math.cos(t * 37) * 4;
      } else if (anomalyId === "c5_nangram_boss") {
        dx = Math.sin(t * 22) * 4;
        dy = Math.cos(t * 17) * 3;
      }
    }

    const dw = W * scale;
    const dh = H * scale;
    const x = (W - dw) / 2 + dx;
    const y = (H - dh) / 2 + dy;
    ctx.drawImage(img, x, y, dw, dh);

    // Subtle real-time fluorescent exposure pulse
    if (!referenceView && Math.sin(t * 19) > 0.96) {
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      ctx.fillRect(0, 0, W, H);
    }
  }

  /**
   * Subtle ambient dormitory life across all 6 cameras so even normal CCTV feeds feel live!
   */
  _drawAmbientRoomLife(ctx, camId, anomalyId, usedLiveVideo, t) {
    if (usedLiveVideo) return;
    ctx.save();
    if (camId === "cam01") {
      // Night moth fluttering around the ceiling fluorescent tube
      const mx = W * 0.50 + Math.sin(t * 5.8) * 34 + Math.cos(t * 13.1) * 11;
      const my = H * 0.14 + Math.cos(t * 7.2) * 12;
      ctx.fillStyle = "rgba(225, 232, 214, 0.55)";
      ctx.beginPath();
      ctx.ellipse(mx, my, 3.2, 1.8, t * 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (camId === "cam02") {
      // Diagonal monsoon rain streaks falling through the courtyard shrine streetlamp
      ctx.strokeStyle = "rgba(205, 220, 232, 0.18)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i < 28; i += 1) {
        const rx = (((i * 97.3) - t * 90) % (W + 120) + (W + 120)) % (W + 120) - 40;
        const ry = (((i * 63.7) + t * (520 + (i % 4) * 55)) % (H + 60)) - 30;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 10, ry + 34);
      }
      ctx.stroke();
    } else if (camId === "cam03") {
      // Gentle curling incense smoke wisp near the lobby wall altar
      ctx.strokeStyle = "rgba(225, 220, 208, 0.13)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const ax = W * 0.26;
      const ay = H * 0.28;
      for (let k = 0; k <= 7; k += 1) {
        const f = k / 7;
        const sx = ax + Math.sin(t * 2.3 + f * 4.5) * (3 + f * 10);
        const sy = ay - f * 46;
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    } else if (camId === "cam04") {
      // Subtle swaying overhead light reflection & drum glass glints
      const shimmer = 0.04 + 0.03 * Math.sin(t * 3.6);
      this._drawGlow(ctx, W * 0.62, H * 0.56, 56, `rgba(200, 224, 218, ${shimmer})`);
    } else if (camId === "cam05") {
      // Dust motes drifting slowly through the storage bulb beam
      for (let m = 0; m < 8; m += 1) {
        const dx = W * (0.25 + ((m * 0.19 + t * 0.014) % 0.55));
        const dy = H * (0.18 + ((m * 0.23 + Math.sin(t * 0.7 + m) * 0.04) % 0.52));
        ctx.fillStyle = "rgba(232, 226, 206, 0.24)";
        ctx.beginPath();
        ctx.arc(dx, dy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (camId === "cam06") {
      // Wind-blown rain mist drifting past the exterior stairwell left side
      ctx.strokeStyle = "rgba(200, 216, 226, 0.16)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 14; i += 1) {
        const rx = (((i * 41.7) - t * 65) % 440 + 440) % 440;
        const ry = (((i * 83.1) + t * 470) % H);
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 8, ry + 26);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  renderJumpscare({ anomalyId, progress, reducedMotion }) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#080303";
    ctx.fillRect(0, 0, W, H);

    const p = Math.min(1, Math.max(0, progress));
    // Choose strongest photorealistic horror frame for jumpscare lunge
    const scareImg =
      this.anomalyImages[anomalyId] ||
      this.anomalyImages.c5_nangram_boss ||
      this.anomalyImages.c2_pret_boss ||
      this.baseImages.cam05;

    const ease = 1 - Math.pow(1 - p, 2.2);
    const scale = 1.06 + ease * 0.86;
    const thrash = reducedMotion ? 0 : (1 - p * 0.35) * 28;
    const dx = reducedMotion ? 0 : Math.sin(p * 85) * thrash + (Math.random() - 0.5) * 14;
    const dy = reducedMotion ? 0 : Math.cos(p * 97) * thrash * 0.72 + (Math.random() - 0.5) * 12;

    if (scareImg && scareImg.complete && scareImg.naturalWidth > 0) {
      const dw = W * scale;
      const dh = H * scale;
      const x = (W - dw) / 2 + dx;
      const y = (H - dh) / 2 + dy;
      if (!reducedMotion && Math.sin(p * 64) > 0.72) {
        ctx.filter = "invert(1) contrast(1.8)";
      } else {
        ctx.filter = "contrast(1.35) saturate(1.15)";
      }
      ctx.drawImage(scareImg, x, y, dw, dh);
      ctx.filter = "none";
    }

    // Crimson breach vignette
    const vig = ctx.createRadialGradient(W / 2, H / 2, 110, W / 2, H / 2, 760);
    vig.addColorStop(0, "rgba(180, 18, 18, 0.18)");
    vig.addColorStop(0.65, "rgba(120, 8, 8, 0.58)");
    vig.addColorStop(1, "rgba(25, 0, 0, 0.94)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Jagged shattered monitor glass cracks radiating from center
    ctx.strokeStyle = "rgba(245, 240, 232, 0.72)";
    ctx.lineWidth = 3;
    const rays = [
      [[0, 0], [160, -140], [340, -290], [540, -350]],
      [[0, 0], [-190, -120], [-420, -240], [-610, -340]],
      [[0, 0], [210, 130], [430, 210], [620, 320]],
      [[0, 0], [-170, 145], [-330, 280], [-560, 360]],
      [[0, 0], [45, -210], [-20, -360]],
      [[0, 0], [-60, 195], [30, 360]],
    ];
    rays.forEach((pts) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        const jx = W / 2 + px + dx * 0.2;
        const jy = H / 2 + py + dy * 0.2;
        if (i === 0) ctx.moveTo(jx, jy);
        else ctx.lineTo(jx, jy);
      });
      ctx.stroke();
    });

    // Subtle concentric spiderweb ring
    ctx.strokeStyle = "rgba(255, 240, 235, 0.42)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(W / 2 + dx * 0.2, H / 2 + dy * 0.2, 86 + ease * 40, 0, Math.PI * 2);
    ctx.stroke();

    // Scanline pass over jumpscare
    if (this.scanPattern) {
      ctx.fillStyle = this.scanPattern;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  _angleDiff(a, b) {
    return ((a - b + 540) % 360) - 180;
  }

  /**
   * True Seamless 360° Cylindrical-to-Rectilinear Perspective Guard Booth Panorama (v0.5)
   * (0° Desk/Monitor, 90° Window, 180° Buddha Altar, 270° Door)
   */
  renderBooth(boothState) {
    const {
      yaw,
      pitchDeg = 0,
      pitchOffset = 0,
      fovDeg = 72,
      comfortMode = true,
      currentCamId,
      currentAnomalyId,
      threatCount,
      cam06Threat,
      prayerCharges,
      isPraying,
      prayerProgress,
      crisisActive,
      crisisRemaining,
      chantFlash,
      monitorZoom = 0,
      radioActive = false,
      doorRattle = 0,
      reducedMotion = false,
      lang,
      t,
      clockText,
    } = boothState;

    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#080a09";
    ctx.fillRect(0, 0, W, H);

    // Anti-motion-sickness camera stabilization: lock involuntary sway when comfortMode is active
    const calmCamera = Boolean(reducedMotion || comfortMode);
    const breathRate = crisisActive ? 3.4 : threatCount >= 3 ? 2.1 : 1.35;
    const breathAmp = crisisActive ? 1.8 : 0.85;
    const breathY = calmCamera ? 0 : Math.sin(t * breathRate) * breathAmp;
    const viewYaw = ((yaw % 360) + 360) % 360;

    const crisisShakeScale = calmCamera ? 0.45 : 1.0;
    const shakeX = (!reducedMotion && crisisActive) ? Math.sin(t * 36) * 4.5 * crisisShakeScale : 0;
    const shakeY = ((!reducedMotion && crisisActive) ? Math.cos(t * 41) * 3.0 * crisisShakeScale : 0) + breathY;

    // True 1:1 Isotropic (Un-Stretched!) Panini-Cylindrical Booth Projection (v1.1)
    // Source panorama is 2512×1160 with 1:1 square pixels (CRT screen 172×132 = 4:3, fan = circle).
    // Matching vertical magnification scaleV to horizontal angular pixel density eliminates 100% of horizontal stretching!
    const fovClamped = Math.max(108, Math.min(152, fovDeg >= 100 ? fovDeg : 132));
    const halfRad = (fovClamped * 0.5) * (Math.PI / 180);
    const tanHalf = Math.tan(Math.min(1.32, halfRad * 0.85));
    const cylBlend = 0.88;

    const screenXToTheta = (sx) => {
      const u = (sx - W * 0.5) / (W * 0.5);
      const raw = (1 - cylBlend) * Math.atan(u * tanHalf) + cylBlend * (u * halfRad);
      const edgeRaw = (1 - cylBlend) * Math.atan(tanHalf) + cylBlend * halfRad;
      return (raw / Math.max(1e-4, edgeRaw)) * halfRad;
    };

    const thetaToScreenX = (thetaRad) => {
      const edgeRaw = (1 - cylBlend) * Math.atan(tanHalf) + cylBlend * halfRad;
      const targetRaw = (thetaRad / Math.max(1e-4, halfRad)) * edgeRaw;
      let u = thetaRad / Math.max(1e-4, halfRad);
      for (let it = 0; it < 3; it += 1) {
        const ut = u * tanHalf;
        const f = (1 - cylBlend) * Math.atan(ut) + cylBlend * halfRad * u - targetRaw;
        const df = (1 - cylBlend) * (tanHalf / (1 + ut * ut)) + cylBlend * halfRad;
        u -= f / Math.max(1e-5, df);
      }
      return W * 0.5 + u * (W * 0.5) + shakeX;
    };

    // Gentle vertical perspective falloff (<4% at edges) so walls stay straight and un-stretched
    const vScaleAtTheta = (thetaRad) => 1 - 0.035 * (1 - Math.cos(thetaRad * 0.65));

    const panoBase = this.boothPano.base;
    const panoThreat = this.boothPano.threat;
    const hasPano = Boolean(panoBase && panoBase.complete && panoBase.naturalWidth > 0);
    const hasThreat = Boolean(panoThreat && panoThreat.complete && panoThreat.naturalWidth > 0);
    const meta = this.boothPano.meta || {};

    const panoWRef = hasPano ? panoBase.naturalWidth : 2512;
    const panoHRef = hasPano ? panoBase.naturalHeight : 1160;
    const origHRef = typeof meta.orig_h === "number" ? meta.orig_h : 720;
    const ceilPadRef = panoHRef > 900
      ? (typeof meta.ceil_pad === "number" ? meta.ceil_pad : Math.round((panoHRef - origHRef) * (320 / 440)))
      : 0;
    const horizonVRef = ceilPadRef + origHRef * 0.5;

    // Exact 1:1 square-pixel isotropic scale: horizontal pixels per panorama pixel at center
    const panoPxPerRad = panoWRef / (2 * Math.PI);
    const centerDTheta = Math.max(1e-5, screenXToTheta(W * 0.5 + 8) - screenXToTheta(W * 0.5 - 8));
    const isoBaseScale = 16 / (centerDTheta * panoPxPerRad);
    const fovZoom = isoBaseScale;

    // Dynamically clamp vertical pitch so 152° wide view never reveals black top/bottom edges
    const edgeScaleV = isoBaseScale * vScaleAtTheta(halfRad);
    const maxUpPx = Math.max(0, horizonVRef - (H * 0.5) / Math.max(0.2, edgeScaleV) - 6);
    const maxDownPx = Math.min(0, (H * 0.5) / Math.max(0.2, edgeScaleV) - (panoHRef - horizonVRef) + 6);
    const rawPitchDeg = Math.max(-20, Math.min(45, pitchDeg + pitchOffset * 0.15));
    const pitchPxSrc = Math.max(maxDownPx, Math.min(maxUpPx, rawPitchDeg * 6.8));
    const effPitchDeg = pitchPxSrc / 6.8;

    const showCeilingHaunt = Boolean(crisisActive || threatCount >= 2);
    const showWindowGhost = Boolean(crisisActive || threatCount >= 3);
    const showDoorThreat = Boolean(crisisActive || cam06Threat || doorRattle > 0.15);

    const maxProjAngle = Math.max(76, fovClamped * 0.56 + 16);

    // Unified 2-axis 1:1 isotropic projection helper mapping (worldYawDeg, orig720Y) -> exact screen (x, y, scaleV, propScale)
    const projectPoint = (worldDeg, origY = 360, maxAngle = maxProjAngle) => {
      const diff = this._angleDiff(worldDeg, viewYaw);
      if (Math.abs(diff) >= maxAngle) return null;
      const theta = (diff * Math.PI) / 180;
      const vScaleP = vScaleAtTheta(theta);
      const scaleVP = isoBaseScale * vScaleP;
      return {
        diff,
        x: thetaToScreenX(theta),
        y: H / 2 + (origY - 360 + pitchPxSrc) * scaleVP + shakeY,
        scaleV: scaleVP,
        propScale: scaleVP,
      };
    };

    // Smooth camera zoom into / out of the CRT monitor glass (centered at yaw=-0.5°, origY=336..468)
    const zClamped = Math.min(1, Math.max(0, monitorZoom));
    const zoomEase = zClamped * zClamped * (3 - 2 * zClamped);
    const monOrigY = 336;
    const monHMeta = 132;
    const deskAnchor = projectPoint(-0.5, monOrigY + monHMeta * 0.5, 95);
    const deskScreenX = deskAnchor ? deskAnchor.x : W / 2;
    const monCenterY = deskAnchor ? deskAnchor.y : H / 2;

    ctx.save();
    if (zoomEase > 0.001) {
      const zoomScale = 1 + zoomEase * 3.35;
      const anchorX = W / 2 + (deskScreenX - W / 2) * zoomEase;
      const anchorY = H / 2 + (monCenterY - H / 2) * zoomEase;
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoomScale, zoomScale);
      ctx.translate(-anchorX, -anchorY);
    }

    // Distant monsoon sheet-lightning double flash every ~16s outside 82° window
    const lCycle = t % 16.0;
    const lightning = reducedMotion
      ? 0
      : (lCycle > 11.15 && lCycle < 11.25)
        ? 0.85
        : (lCycle > 11.34 && lCycle < 11.52)
          ? 0.52
          : 0;

    if (hasPano) {
      const panoW = panoBase.naturalWidth;
      const panoH = panoBase.naturalHeight;
      const origH = origHRef;
      const ceilPad = ceilPadRef;
      const horizonV = horizonVRef;

      const stripCount = 128;
      const stripW = W / stripCount;
      const zeroU = typeof meta.zero_yaw_u === "number" ? meta.zero_yaw_u : 0.5;
      const winYaw = typeof meta.window_yaw_deg === "number" ? meta.window_yaw_deg : 90;
      const doorYaw = typeof meta.door_yaw_deg === "number" ? meta.door_yaw_deg : 278;
      const rattleAmt = (!reducedMotion && (doorRattle > 0 || crisisActive))
        ? Math.max(crisisActive ? 0.55 : 0, Math.min(1, doorRattle)) * crisisShakeScale
        : 0;

      for (let i = 0; i < stripCount; i += 1) {
        const dx = i * stripW;
        const sxCenter = dx + stripW * 0.5;
        const theta = screenXToTheta(sxCenter);
        const thetaDeg = (theta * 180) / Math.PI;
        const rayYaw = ((viewYaw + thetaDeg) % 360 + 360) % 360;

        const uNorm = (((rayYaw / 360) + zeroU) % 1 + 1) % 1;
        let srcX = Math.floor(uNorm * panoW);
        if (srcX >= panoW) srcX = 0;

        const doorDist = Math.abs(this._angleDiff(rayYaw, doorYaw));
        const inWinZone = Math.abs(this._angleDiff(rayYaw, winYaw)) < 56;
        const inDoorZone = doorDist < 56;
        const useWallThreat = hasThreat && ((showWindowGhost && inWinZone) || (showDoorThreat && inDoorZone));
        const useCeilThreat = hasThreat && showCeilingHaunt;

        let doorShakeX = 0;
        let doorShakeY = 0;
        if (rattleAmt > 0 && doorDist < 24) {
          const wDoor = 1 - doorDist / 24;
          doorShakeX = Math.sin(t * 62) * 4.2 * rattleAmt * wDoor;
          doorShakeY = Math.cos(t * 53) * 2.5 * rattleAmt * wDoor;
        }

        const vScale = vScaleAtTheta(theta);
        const scaleV = isoBaseScale * vScale;
        const drawHTall = panoH * scaleV;
        const drawYTall = H / 2 + pitchPxSrc * scaleV - horizonV * scaleV + shakeY + doorShakeY;

        const dTheta = screenXToTheta(dx + stripW) - screenXToTheta(dx);
        const srcW = Math.max(2, (dTheta / (2 * Math.PI)) * panoW);
        const safeSrcW = Math.min(srcW, panoW - srcX);

        if (ceilPad > 0 && useCeilThreat !== useWallThreat) {
          const ceilImg = useCeilThreat ? panoThreat : panoBase;
          const wallImg = useWallThreat ? panoThreat : panoBase;
          const ceilScreenH = ceilPad * scaleV;
          ctx.drawImage(
            ceilImg,
            srcX,
            0,
            safeSrcW,
            ceilPad,
            dx + shakeX + doorShakeX - 0.5,
            drawYTall,
            stripW + 1.2,
            ceilScreenH + 1
          );
          ctx.drawImage(
            wallImg,
            srcX,
            ceilPad,
            safeSrcW,
            panoH - ceilPad,
            dx + shakeX + doorShakeX - 0.5,
            drawYTall + ceilScreenH,
            stripW + 1.2,
            drawHTall - ceilScreenH
          );
        } else {
          const srcImg = useWallThreat || useCeilThreat ? panoThreat : panoBase;
          ctx.drawImage(
            srcImg,
            srcX,
            0,
            safeSrcW,
            panoH,
            dx + shakeX + doorShakeX - 0.5,
            drawYTall,
            stripW + 1.2,
            drawHTall
          );
        }
      }
    } else {
      const walls = [
        { deg: 0, img: this.boothImages.north_desk },
        { deg: 90, img: showWindowGhost ? (this.boothImages.east_window_ghost || this.boothImages.east_window) : this.boothImages.east_window },
        { deg: 180, img: this.boothImages.south_altar },
        { deg: 270, img: showDoorThreat ? (this.boothImages.west_door_breach || this.boothImages.west_door) : this.boothImages.west_door },
      ];
      walls.forEach((wall) => {
        const diff = this._angleDiff(wall.deg, viewYaw);
        if (Math.abs(diff) > 95 || !wall.img || !wall.img.complete) return;
        const cx = thetaToScreenX((diff * Math.PI) / 180);
        ctx.drawImage(wall.img, cx - (W * fovZoom) / 2, shakeY + pitchPxSrc, W * fovZoom, H * fovZoom);
      });
    }

    // Overhead Tungsten Lightbulb Warm Halo when looking up at the ceiling (0°, origY=48)
    const bulbProj = projectPoint(0, 48, 72);
    if (bulbProj && bulbProj.y > -80 && bulbProj.y < H + 80) {
      const bulbFlicker = crisisActive
        ? (0.35 + 0.55 * Math.max(0, Math.sin(t * 27)))
        : (0.86 + 0.14 * Math.sin(t * 7.5));
      this._drawGlow(ctx, bulbProj.x, bulbProj.y, 180, `rgba(255, 214, 138, ${0.26 * bulbFlicker})`);
    }

    // 1. Animated Desk Props near 0°: CRT Monitor (exact pixel bounds x=1164..1336, origY=336..468), Spinning Fan & Walkie LED
    const monOrigTop = 336;
    const deskProj = projectPoint(-0.5, monOrigTop);
    const monEdgeL = projectPoint(-12.8, monOrigTop, 96);
    const monEdgeR = projectPoint(11.8, monOrigTop, 96);
    if (deskProj && monEdgeL && monEdgeR) {
      const monX = monEdgeL.x;
      const monW = Math.max(40, monEdgeR.x - monEdgeL.x);
      const mx = monX + monW * 0.5;
      const monH = 132 * deskProj.scaleV;
      const monY = deskProj.y;

      const miniVid = currentAnomalyId && this.anomalyVideos[currentAnomalyId];
      const useMiniVid = Boolean(miniVid && miniVid.readyState >= 2 && miniVid.videoWidth > 0);
      const miniImg = useMiniVid
        ? miniVid
        : ((currentAnomalyId && this.anomalyImages[currentAnomalyId]) || this.baseImages[currentCamId]);
      if (useMiniVid && miniVid.paused) miniVid.play().catch(() => {});
      if (miniImg && (useMiniVid || (miniImg.complete && miniImg.naturalWidth > 0))) {
        ctx.save();
        ctx.globalAlpha = 0.68 + Math.sin(t * 14) * 0.05;
        ctx.beginPath();
        ctx.roundRect(monX, monY, monW, monH, 8);
        ctx.clip();
        ctx.drawImage(miniImg, monX, monY, monW, monH);
        const miniScanY = monY + ((t * 48) % Math.max(1, monH));
        ctx.fillStyle = "rgba(210, 240, 215, 0.14)";
        ctx.fillRect(monX, miniScanY, monW, 5);
        ctx.restore();
      }
      this._drawGlow(ctx, mx, monY + monH / 2, 165, "rgba(180, 210, 185, 0.14)");

      if (!crisisActive && zoomEase < 0.05 && Math.abs(deskProj.diff) <= 34 && effPitchDeg < 24) {
        const pulse = 0.72 + 0.28 * Math.sin(t * 4.5);
        ctx.save();
        ctx.strokeStyle = `rgba(212, 148, 58, ${pulse})`;
        ctx.lineWidth = 3;
        ctx.strokeRect(monX - 8, monY - 8, monW + 16, monH + 16);
        ctx.fillStyle = "rgba(13, 15, 14, 0.90)";
        ctx.fillRect(mx - 195, monY - 54, 390, 38);
        ctx.strokeRect(mx - 195, monY - 54, 390, 38);
        ctx.font = 'bold 18px "Leelawadee UI", "Tahoma", sans-serif';
        ctx.fillStyle = "#fae6bf";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const msg = lang === "en"
          ? "Tap / Click Monitor for CCTV [E]"
          : "แตะ / คลิกจอมอนิเตอร์เพื่อดูกล้อง [E]";
        ctx.fillText(msg, mx, monY - 35);
        ctx.restore();
      }
    }

    // Spinning Desk Fan Blades (~24.4°)
    const fanYaw = typeof meta.fan_yaw_deg === "number" ? meta.fan_yaw_deg : 24.4;
    const fanOrigY = typeof meta.fan_y === "number" ? meta.fan_y : 383;
    const fanProj = projectPoint(fanYaw, fanOrigY);
    if (fanProj && !reducedMotion) {
      const fx = fanProj.x;
      const fy = fanProj.y;
      const fr = (typeof meta.fan_r === "number" ? meta.fan_r : 42) * fanProj.propScale;
      ctx.save();
      ctx.translate(fx, fy);
      const baseSpin = t * 17.5;
      for (let b = 0; b < 3; b += 1) {
        const a0 = baseSpin + (b * Math.PI * 2) / 3;
        ctx.fillStyle = "rgba(210, 206, 194, 0.14)";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, fr * 0.92, a0, a0 + 0.62);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(235, 228, 210, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, fr * 0.34, baseSpin, baseSpin + Math.PI * 1.1);
      ctx.stroke();
      ctx.restore();
    }

    // Walkie-Talkie Status LED & Active Radio Wave (~338.3°)
    const radioYaw = typeof meta.radio_yaw_deg === "number" ? meta.radio_yaw_deg : 338.3;
    const radioOrigY = typeof meta.radio_led_y === "number" ? meta.radio_led_y : 434;
    const radioProj = projectPoint(radioYaw, radioOrigY);
    if (radioProj) {
      const rx = radioProj.x;
      const ry = radioProj.y;
      if (radioActive) {
        const blink = 0.55 + 0.45 * Math.sin(t * 18);
        this._drawGlow(ctx, rx, ry, 28, `rgba(255, 92, 38, ${0.42 * blink})`);
        ctx.fillStyle = `rgba(255, 118, 56, ${0.7 + 0.3 * blink})`;
        ctx.beginPath();
        ctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
        ctx.fill();
        if (!reducedMotion) {
          const waveP = (t * 1.9) % 1;
          ctx.strokeStyle = `rgba(232, 162, 74, ${(1 - waveP) * 0.55})`;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(rx, ry - 8, 8 + waveP * 26, -Math.PI * 0.85, -Math.PI * 0.15);
          ctx.stroke();
        }
      } else if (Math.sin(t * 2.4) > 0.72) {
        this._drawGlow(ctx, rx, ry, 14, "rgba(76, 214, 112, 0.25)");
        ctx.fillStyle = "rgba(104, 235, 138, 0.85)";
        ctx.beginPath();
        ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Animated Rain Streaks & Monsoon Lightning at 82° Window
    const winCenterProj = projectPoint(typeof meta.window_yaw_deg === "number" ? meta.window_yaw_deg : 82, 122, 76);
    if (winCenterProj) {
      const pL = projectPoint(73, 122, 82);
      const pR = projectPoint(106, 122, 82);
      const wx1 = pL ? pL.x : Math.max(0, winCenterProj.x - 160);
      const wx2 = pR ? pR.x : Math.min(W, winCenterProj.x + 260);
      const ww = Math.max(0, wx2 - wx1);
      const wy = winCenterProj.y;
      const wh = 376 * winCenterProj.scaleV;

      if (ww > 18) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(wx1, wy, ww, wh);
        ctx.clip();

        if (lightning > 0) {
          ctx.fillStyle = `rgba(182, 212, 245, ${lightning * 0.28})`;
          ctx.fillRect(wx1, wy, ww, wh);
        }

        if (!reducedMotion) {
          ctx.strokeStyle = "rgba(195, 220, 235, 0.24)";
          ctx.lineWidth = 1.35;
          ctx.beginPath();
          for (let r = 0; r < 24; r += 1) {
            const seed = (r * 73.17) % 1;
            const speed = 420 + (r % 5) * 65;
            const rx = wx1 + ((seed * (ww + 90) - ((t * 55) % 90) + ww + 90) % (ww + 90)) - 30;
            const ry = wy + (((t * speed) + r * 47) % Math.max(1, wh + 40)) - 20;
            ctx.moveTo(rx, ry);
            ctx.lineTo(rx - 9, ry + 30);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
      if (lightning > 0) {
        this._drawGlow(ctx, winCenterProj.x + 40, wy + wh * 0.45, 360, `rgba(175, 205, 240, ${lightning * 0.22})`);
      }
    }

    // 3. Dynamic Protective Altar Candles & Curling Incense Smoke at 180° (Hing Phra)
    const candleOrigY = typeof meta.candle_y === "number" ? meta.candle_y : 344;
    const altarProj = projectPoint(180, candleOrigY);
    if (altarProj) {
      const ax = altarProj.x;
      const aS = altarProj.propScale;
      const candleSpread = (typeof meta.candle_spread === "number" ? meta.candle_spread : 126) * aS;
      const candleY = altarProj.y;

      if (!reducedMotion) {
        ctx.save();
        for (let s = 0; s < 3; s += 1) {
          ctx.strokeStyle = `rgba(226, 220, 206, ${0.14 - s * 0.03})`;
          ctx.lineWidth = 2.2 + s * 0.9;
          ctx.beginPath();
          const basePotX = ax + (s - 1) * 5;
          const basePotY = candleY - 12;
          for (let step = 0; step <= 10; step += 1) {
            const frac = step / 10;
            const sy = basePotY - frac * 96;
            const curl = Math.sin(t * 2.1 + frac * 5.2 + s * 1.7) * (4 + frac * 14);
            if (step === 0) ctx.moveTo(basePotX, sy);
            else ctx.lineTo(basePotX + curl, sy);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      const candleDegSpan = 14.3;
      const cLeftProj = projectPoint(180 - candleDegSpan, candleOrigY, 92);
      const cRightProj = projectPoint(180 + candleDegSpan, candleOrigY, 92);
      const candlePositions = [
        cLeftProj ? { cx: cLeftProj.x, cy: cLeftProj.y, lit: prayerCharges >= 1 } : null,
        cRightProj ? { cx: cRightProj.x, cy: cRightProj.y, lit: prayerCharges >= 2 } : null,
      ].filter(Boolean);
      candlePositions.forEach((c, idx) => {
        ctx.fillStyle = c.lit ? "#e6cfa0" : "#5e564a";
        ctx.fillRect(c.cx - 7, c.cy, 14, 44);
        if (c.lit) {
          const flick = Math.sin(t * 13 + idx * 2.1) * 3;
          this._drawGlow(ctx, c.cx + flick * 0.4, c.cy - 10, 92, "rgba(255, 185, 70, 0.36)");
          ctx.fillStyle = "#ffdf78";
          ctx.beginPath();
          ctx.ellipse(c.cx + flick * 0.4, c.cy - 10, 5.5, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fff9e6";
          ctx.beginPath();
          ctx.arc(c.cx + flick * 0.3, c.cy - 7, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      if (Math.abs(altarProj.diff) <= 32 && !isPraying && effPitchDeg < 26) {
        const canPray = prayerCharges > 0;
        const promptY = candleY + 122;
        ctx.save();
        ctx.fillStyle = crisisActive ? "rgba(130, 18, 18, 0.92)" : "rgba(16, 14, 10, 0.88)";
        ctx.fillRect(ax - 225, promptY, 450, 44);
        ctx.strokeStyle = canPray ? "#e0a93b" : "#6c5e50";
        ctx.lineWidth = 2;
        ctx.strokeRect(ax - 225, promptY, 450, 44);
        ctx.font = 'bold 18px "Leelawadee UI", "Tahoma", sans-serif';
        ctx.fillStyle = canPray ? "#ffeab3" : "#b8ada0";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const msg = !canPray
          ? (lang === "en" ? "No candles left..." : "เทียนคุ้มภัยหมดแล้ว...")
          : (lang === "en"
            ? "HOLD [Touch / Left-Click / Space] to Pray"
            : "กดค้าง [แตะจอ / คลิกซ้าย / Space] สวดมนต์");
        ctx.fillText(msg, ax, promptY + 22);
        ctx.restore();
      }
    }

    // 4. Diegetic Wall Rules Poster Hotspot at ~224° (Concrete Wall Next to Door)
    const posterYaw = typeof meta.poster_yaw_deg === "number" ? meta.poster_yaw_deg : 224;
    const pTopOrig = typeof meta.poster_y === "number" ? meta.poster_y : 146;
    const posterProj = projectPoint(posterYaw, pTopOrig);
    if (posterProj && !crisisActive && !isPraying && Math.abs(posterProj.diff) <= 23 && effPitchDeg < 28) {
      const px = posterProj.x;
      const pWOrig = typeof meta.poster_w === "number" ? meta.poster_w : 124;
      const pHOrig = typeof meta.poster_h === "number" ? meta.poster_h : 160;
      const panoWRef = (panoBase && panoBase.naturalWidth) ? panoBase.naturalWidth : 2512;
      const halfSpanDeg = ((pWOrig / panoWRef) * 360) * 0.5;
      const pEdgeL = projectPoint(posterYaw - halfSpanDeg, pTopOrig, 80);
      const pEdgeR = projectPoint(posterYaw + halfSpanDeg, pTopOrig, 80);
      const boxY = posterProj.y;
      const boxH = pHOrig * posterProj.scaleV;
      const boxW = (pEdgeL && pEdgeR) ? Math.max(120, Math.abs(pEdgeR.x - pEdgeL.x)) : boxH * 1.24;
      const pulse = 0.68 + 0.32 * Math.sin(t * 4.8);

      ctx.save();
      ctx.strokeStyle = `rgba(224, 169, 59, ${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px - boxW / 2 - 8, boxY - 8, boxW + 16, boxH + 16);

      const lblY = boxY + boxH + 34;
      ctx.fillStyle = "rgba(15, 14, 11, 0.92)";
      ctx.fillRect(px - 185, lblY - 19, 370, 38);
      ctx.strokeRect(px - 185, lblY - 19, 370, 38);
      ctx.font = 'bold 17px "Leelawadee UI", "Tahoma", sans-serif';
      ctx.fillStyle = "#fae6bf";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const msg = lang === "en"
        ? "Tap / Click to read Guard Rules [G]"
        : "แตะ / คลิกอ่านกฎเหล็กบนกำแพง [G]";
      ctx.fillText(msg, px, lblY);
      ctx.restore();
    }

    // 5. Ominous Frosted Door Glass Throb when Ghost Whispers / Knocks at 278°
    const doorYawVal = typeof meta.door_yaw_deg === "number" ? meta.door_yaw_deg : 278;
    const doorProj = projectPoint(doorYawVal, 295);
    if (doorProj && (doorRattle > 0.05 || crisisActive)) {
      const intensity = Math.min(1, Math.max(doorRattle, crisisActive ? 0.6 : 0));
      this._drawGlow(
        ctx,
        doorProj.x,
        doorProj.y,
        185,
        `rgba(165, 24, 24, ${0.22 * intensity * (0.7 + 0.3 * Math.sin(t * 9))})`
      );
    }

    ctx.restore(); // End monitorZoom world transform

    // CRT glass phosphor flash at end of monitor zoom-in
    if (zoomEase > 0.65) {
      const flashA = ((zoomEase - 0.65) / 0.35) * 0.48;
      ctx.fillStyle = `rgba(185, 215, 192, ${flashA})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle moving noise grain & dark first-person guardhouse vignette
    const ox = -Math.floor(Math.random() * 256);
    const oy = -Math.floor(Math.random() * 256);
    ctx.save();
    ctx.globalAlpha = crisisActive ? 0.34 : 0.16;
    for (let y = oy; y < H; y += 256) {
      for (let x = ox; x < W; x += 256) {
        ctx.drawImage(this.noiseTile, x, y);
      }
    }
    ctx.restore();

    const vig = ctx.createRadialGradient(W / 2, H / 2, 260, W / 2, H / 2, 820);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(0.75, crisisActive ? "rgba(95, 10, 10, 0.35)" : "rgba(0,0,0,0.28)");
    vig.addColorStop(1, crisisActive ? "rgba(55, 0, 0, 0.85)" : "rgba(0,0,0,0.74)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // Emergency crisis red strobe & urgent directional arrows to Buddha Altar (180°)
    if (crisisActive) {
      const strobe = 0.08 + 0.12 * Math.max(0, Math.sin(t * 11));
      ctx.fillStyle = `rgba(180, 18, 18, ${strobe})`;
      ctx.fillRect(0, 0, W, H);

      // Top crisis countdown bar
      ctx.fillStyle = "rgba(110, 14, 14, 0.94)";
      ctx.fillRect(W / 2 - 280, 24, 560, 48);
      ctx.strokeStyle = "#f7d06b";
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 280, 24, 560, 48);
      ctx.font = 'bold 21px "Leelawadee UI", "Consolas", sans-serif';
      ctx.fillStyle = "#fff5e0";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const headerTxt = lang === "en"
        ? `BREACH IN ${Math.max(0, crisisRemaining).toFixed(1)}s — TURN TO ALTAR & PRAY!`
        : `ผีบุกป้อมใน ${Math.max(0, crisisRemaining).toFixed(1)} วิ — รีบหันไปหิ้งพระสวดมนต์!`;
      ctx.fillText(headerTxt, W / 2, 48);

      const diffAltar = this._angleDiff(180, yaw);
      if (Math.abs(diffAltar) > 40) {
        const goRight = diffAltar > 0;
        const bx = goRight ? W - 210 : 210;
        const arrowX = bx + Math.sin(t * 10) * (goRight ? 10 : -10);
        ctx.fillStyle = "rgba(224, 169, 59, 0.95)";
        ctx.fillRect(arrowX - 165, H / 2 - 34, 330, 68);
        ctx.strokeStyle = "#2b1c08";
        ctx.lineWidth = 3;
        ctx.strokeRect(arrowX - 165, H / 2 - 34, 330, 68);
        ctx.fillStyle = "#181004";
        ctx.font = 'bold 22px "Leelawadee UI", sans-serif';
        const dirTxt = goRight
          ? (lang === "en" ? "ALTAR (180°) ►" : "หิ้งพระ (180°) ►")
          : (lang === "en" ? "◄ ALTAR (180°)" : "◄ หิ้งพระ (180°)");
        ctx.fillText(dirTxt, arrowX, H / 2 + 1);
      }
    }

    // First-person praying hands (พนมมือ) + Rising Golden Dharma Motes + Sacred Mantra
    if (isPraying) {
      const p = Math.min(1, Math.max(0, prayerProgress));
      const bowY = reducedMotion ? 0 : Math.sin(t * 4.4) * 5.5;
      const riseY = H - 18 - p * 38 + bowY;
      this._drawGlow(ctx, W / 2, riseY - 125, 310, `rgba(235, 185, 72, ${0.24 + p * 0.28})`);

      // Expanding sacred golden Dharma halo rings behind clasped hands
      ctx.save();
      for (let ring = 0; ring < 2; ring += 1) {
        const rp = ((t * 0.65 + ring * 0.5) % 1);
        ctx.strokeStyle = `rgba(245, 206, 110, ${(1 - rp) * (0.28 + p * 0.25)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(W / 2, riseY - 118, 72 + rp * 155, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Rising golden light motes (ละอองพุทธคุณสีทอง)
      if (!reducedMotion) {
        for (let m = 0; m < 18; m += 1) {
          const mp = ((t * (0.38 + (m % 4) * 0.11) + m * 0.17) % 1);
          const mx = W / 2 + Math.sin(m * 2.39 + t * 1.6) * (65 + (m % 5) * 34);
          const my = riseY - 20 - mp * 265;
          const mr = (1 - mp * 0.6) * (2.2 + (m % 3) * 1.2);
          ctx.fillStyle = `rgba(255, 232, 152, ${(1 - mp) * (0.55 + p * 0.35)})`;
          ctx.beginPath();
          ctx.arc(mx, my, mr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Stylized warm-lit clasping palms (พนมมือ) with soft shading, finger creases & Sai Sin wrist cord
      ctx.save();
      ctx.translate(W / 2, riseY);
      const palmGradL = ctx.createLinearGradient(-56, -120, -2, -120);
      palmGradL.addColorStop(0, "#7c5c3e");
      palmGradL.addColorStop(0.7, "#c99f73");
      palmGradL.addColorStop(1, "#e5c39c");
      ctx.fillStyle = palmGradL;
      ctx.strokeStyle = "rgba(42, 26, 14, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-2, -198);
      ctx.quadraticCurveTo(-24, -148, -42, -96);
      ctx.quadraticCurveTo(-50, -55, -38, -20);
      ctx.lineTo(-2, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const palmGradR = ctx.createLinearGradient(2, -120, 56, -120);
      palmGradR.addColorStop(0, "#e5c39c");
      palmGradR.addColorStop(0.3, "#c99f73");
      palmGradR.addColorStop(1, "#7c5c3e");
      ctx.fillStyle = palmGradR;
      ctx.beginPath();
      ctx.moveTo(2, -198);
      ctx.quadraticCurveTo(24, -148, 42, -96);
      ctx.quadraticCurveTo(50, -55, 38, -20);
      ctx.lineTo(2, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle thumb contour & center crease
      ctx.strokeStyle = "rgba(62, 38, 22, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-1, -196);
      ctx.lineTo(-1, -14);
      ctx.moveTo(-18, -110);
      ctx.quadraticCurveTo(-26, -68, -14, -36);
      ctx.moveTo(18, -110);
      ctx.quadraticCurveTo(26, -68, 14, -36);
      ctx.stroke();

      // Subtle forearm sleeves blending smoothly into dark booth foreground
      const sleeveGrad = ctx.createLinearGradient(0, -14, 0, 48);
      sleeveGrad.addColorStop(0, "#2d3531");
      sleeveGrad.addColorStop(1, "rgba(15, 18, 17, 0.95)");
      ctx.fillStyle = sleeveGrad;
      ctx.beginPath();
      ctx.moveTo(-42, -16);
      ctx.lineTo(-6, -16);
      ctx.lineTo(-10, 48);
      ctx.lineTo(-58, 48);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(6, -16);
      ctx.lineTo(42, -16);
      ctx.lineTo(58, 48);
      ctx.lineTo(10, 48);
      ctx.closePath();
      ctx.fill();

      // White sacred Sai Sin wrist cord
      ctx.strokeStyle = "#f2eee2";
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-44, -18);
      ctx.quadraticCurveTo(0, -12, 44, -18);
      ctx.stroke();
      ctx.restore();

      // Golden mantra verse & progress bar synced with spoken chant
      const verses = lang === "en"
        ? [
          "Namo Tassa Bhagavato...",
          "Arahato Sammasambuddhassa...",
          "Buddhang Raksa • Dhammang Raksa • Sanghang Raksa!",
        ]
        : [
          "นะโม ตัสสะ ภะคะวะโต...",
          "อะระหะโต สัมมาสัมพุทธัสสะ...",
          "พุทธัง รักษา • ธัมมัง รักษา • สังฆัง รักษา!",
        ];
      const verse = verses[Math.min(verses.length - 1, Math.floor(p * verses.length))];

      ctx.save();
      ctx.fillStyle = "rgba(18, 14, 9, 0.90)";
      ctx.fillRect(W / 2 - 265, H - 304, 530, 76);
      ctx.strokeStyle = "#e0a93b";
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 265, H - 304, 530, 76);
      ctx.font = 'bold 22px "Leelawadee UI", serif';
      ctx.fillStyle = "#ffeab5";
      ctx.textAlign = "center";
      ctx.fillText(verse, W / 2, H - 272);
      ctx.fillStyle = "#2b2418";
      ctx.fillRect(W / 2 - 220, H - 252, 440, 12);
      ctx.fillStyle = "#e0a93b";
      ctx.fillRect(W / 2 - 220, H - 252, 440 * p, 12);
      ctx.restore();
    }

    // Golden protective temple-bell flash on completed prayer
    if (chantFlash > 0) {
      ctx.fillStyle = `rgba(232, 182, 68, ${chantFlash * 0.45})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Compass & Vertical Pitch heading indicator at bottom-left
    const yawNorm = ((Math.round(yaw) % 360) + 360) % 360;
    const pitchInt = Math.round(effPitchDeg);
    let headingLabel = lang === "en" ? "FRONT • MONITOR DESK" : "ด้านหน้า • โต๊ะมอนิเตอร์";
    if (pitchInt >= 20) {
      headingLabel = lang === "en" ? "CEILING • TALISMAN & DUCTS" : "มุมเงย • เพดานป้อมยาม";
    } else if (yawNorm >= 45 && yawNorm < 135) {
      headingLabel = lang === "en" ? "RIGHT • SOI 13 WINDOW" : "ด้านขวา • หน้าต่างซอย 13";
    } else if (yawNorm >= 135 && yawNorm < 205) {
      headingLabel = lang === "en" ? "BACK • BUDDHA ALTAR" : "ด้านหลัง • หิ้งพระคุ้มภัย";
    } else if (yawNorm >= 205 && yawNorm < 248) {
      headingLabel = lang === "en" ? "WALL • GUARD RULES" : "ผนังข้างประตู • กฎเหล็ก รปภ.";
    } else if (yawNorm >= 248 && yawNorm < 315) {
      headingLabel = lang === "en" ? "LEFT • BOOTH DOOR" : "ด้านซ้าย • ประตูป้อมยาม";
    }

    const pitchTag = pitchInt >= 5 ? ` ▲+${pitchInt}°` : pitchInt <= -5 ? ` ▼${pitchInt}°` : "";
    const zoomPctTag = ` • ${Math.round((132 / fovClamped) * 100)}%`;
    ctx.fillStyle = "rgba(10, 12, 11, 0.80)";
    ctx.fillRect(28, H - 54, 435, 34);
    ctx.font = 'bold 15.5px "Consolas", "Leelawadee UI", sans-serif';
    ctx.fillStyle = "#e5dfd2";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`${String(yawNorm).padStart(3, "0")}°${pitchTag}${zoomPctTag}  ${headingLabel}`, 40, H - 37);

    ctx.fillStyle = "rgba(10, 12, 11, 0.72)";
    ctx.fillRect(W - 210, H - 54, 182, 34);
    ctx.textAlign = "right";
    ctx.fillStyle = "#d4943a";
    ctx.fillText(clockText, W - 40, H - 37);

    ctx.restore();
  }

  _blitNegativeSplit(ctx, t) {
    ctx.save();
    ctx.filter = "invert(1) contrast(1.35)";
    ctx.drawImage(this.sceneCanvas, 0, 0);
    // Vertical tear bands
    for (let i = 0; i < 6; i += 1) {
      const sy = Math.floor(((i * 127 + t * 180) % H));
      const sh = 18 + (i % 3) * 14;
      const shift = Math.sin(t * 22 + i * 1.9) * 34;
      ctx.drawImage(this.sceneCanvas, 0, sy, W, sh, shift, sy, W, sh);
    }
    ctx.restore();
  }

  _blitRGBGlitch(ctx, t) {
    const jitter = Math.sin(t * 32) * 10 + (Math.random() - 0.5) * 8;
    ctx.drawImage(this.sceneCanvas, 0, 0);
    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.globalCompositeOperation = "screen";
    ctx.drawImage(this.sceneCanvas, -Math.abs(jitter) - 6, 0);
    ctx.fillStyle = "rgba(220, 40, 40, 0.25)";
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    // Horizontal slice displacement
    for (let i = 0; i < 9; i += 1) {
      const sy = Math.floor(Math.random() * (H - 36));
      const sh = 6 + Math.floor(Math.random() * 26);
      const dx = (Math.random() - 0.5) * 58;
      ctx.drawImage(this.sceneCanvas, 0, sy, W, sh, dx, sy, W, sh);
    }
  }

  _drawCurseOSDOverlay(ctx, t, lang) {
    ctx.save();
    const flicker = 0.55 + 0.4 * Math.sin(t * 17);
    ctx.fillStyle = `rgba(90, 12, 12, ${0.22 * flicker})`;
    ctx.fillRect(0, 0, W, H);
    const msg = lang === "en" ? "DON'T TURN AROUND" : "อย่าหันหลัง";
    ctx.font = 'bold 92px "Leelawadee UI", "Tahoma", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const gx = W / 2 + Math.sin(t * 28) * 6;
    const gy = H / 2 + Math.cos(t * 19) * 5;
    ctx.fillStyle = "rgba(20,0,0,0.85)";
    ctx.fillText(msg, gx + 5, gy + 5);
    ctx.fillStyle = `rgba(255, 88, 72, ${0.88 * flicker})`;
    ctx.fillText(msg, gx, gy);
    ctx.font = '28px "Consolas", monospace';
    ctx.fillStyle = "rgba(255,210,200,0.75)";
    ctx.fillText(lang === "en" ? "SIGNAL OVERRIDE • ERR 0x0D" : "คลื่นแทรกไม่ทราบที่มา • ERR 0x0D", W / 2, gy + 74);
    ctx.restore();
  }

  _drawOSD(ctx, camera, anomalyId, isBoss, bossRemaining, clockText, irMode, lang, t, audioCue = null) {
    ctx.save();
    // Subtle corner brackets
    ctx.strokeStyle = "rgba(199, 209, 195, 0.45)";
    ctx.lineWidth = 2;
    const m = 28;
    const L = 32;
    [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, y, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(x + sx * L, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * L);
      ctx.stroke();
    });

    // Top-left REC + IR badge
    const recBlink = Math.floor(t * 2) % 2 === 0;
    ctx.fillStyle = recBlink ? "#c42b2b" : "rgba(196,43,43,0.35)";
    ctx.beginPath();
    ctx.arc(54, 52, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 26px "Consolas", monospace';
    ctx.fillStyle = "#e6eee3";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 4;
    ctx.fillText(irMode ? "REC  •  IR NIGHT" : "REC", 74, 52);

    // Camera Microphone Anomaly Signal Indicator (prompts player to listen & toggle IR [N]!)
    if (audioCue) {
      const pulse = 0.65 + 0.35 * Math.sin(t * 8.5);
      const boxX = W / 2 - 196;
      const boxY = 30;
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.fillStyle = irMode ? "rgba(18, 36, 24, 0.88)" : "rgba(38, 24, 10, 0.90)";
      ctx.fillRect(boxX, boxY, 392, 42);
      ctx.strokeStyle = irMode ? `rgba(148, 238, 168, ${pulse})` : `rgba(228, 164, 62, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(boxX, boxY, 392, 42);

      // Animated 5-bar condenser mic waveform
      for (let b = 0; b < 5; b += 1) {
        const amp = 6 + Math.abs(Math.sin(t * (9 + b * 2.3) + b * 1.1)) * 18;
        ctx.fillStyle = irMode ? "#a8f5b8" : "#f4bd5a";
        ctx.fillRect(boxX + 16 + b * 7, boxY + 21 - amp * 0.5, 4.5, amp);
      }
      ctx.font = 'bold 17px "Leelawadee UI", "Consolas", sans-serif';
      ctx.fillStyle = irMode ? "#d8ffe0" : "#ffe8b8";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const micTxt = irMode
        ? (lang === "en" ? "IR THERMAL LOCKED — HOLD ON ENTITY" : "ตรวจพบร่างในโหมด IR — กดค้างที่เงาผี!")
        : (lang === "en" ? "MIC ANOMALY — PRESS IR [N] TO SCAN" : "ไมค์จับเสียงลี้ลับ — กดเปิด IR [N] ส่องดู!");
      ctx.fillText(micTxt, boxX + 60, boxY + 21);
      ctx.restore();
    }

    // Top-right timestamp (corrupted on c6_glitch_666)
    ctx.textAlign = "right";
    const ts = anomalyId === "c6_glitch_666" ? "13/08/2547  66:66:66" : `13/08/2547  ${clockText}`;
    ctx.fillStyle = anomalyId === "c6_glitch_666" ? "#ff5c5c" : "#e6eee3";
    ctx.fillText(ts, W - 46, 52);

    // Bottom-left camera label
    ctx.textAlign = "left";
    ctx.font = 'bold 28px "Consolas", "Leelawadee UI", sans-serif';
    ctx.fillStyle = "#f2efe9";
    const camName = lang === "en" ? camera.en : camera.th;
    ctx.fillText(`${camera.code} — ${camName}`, 46, H - 48);

    // Bottom-right FPS / signal label
    ctx.textAlign = "right";
    ctx.font = '20px "Consolas", monospace';
    ctx.fillStyle = anomalyId === "c6_glitch_666" ? "#ff6b6b" : "rgba(210, 224, 206, 0.78)";
    ctx.fillText(anomalyId === "c6_glitch_666" ? "SIG: CORRUPT" : "DVR-04 • 15 FPS • 1280×720", W - 46, H - 48);

    // Boss warning banner positioned cleanly above bottom OSD so tall silhouettes (e.g. Pret) stay visible
    if (isBoss && bossRemaining > 0) {
      const flash = Math.floor(t * 5) % 2 === 0;
      ctx.textAlign = "center";
      ctx.fillStyle = flash ? "rgba(166, 38, 38, 0.92)" : "rgba(96, 18, 18, 0.85)";
      ctx.fillRect(W / 2 - 260, H - 132, 520, 40);
      ctx.strokeStyle = "#f6d476";
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 260, H - 132, 520, 40);
      ctx.font = 'bold 21px "Leelawadee UI", "Consolas", sans-serif';
      ctx.fillStyle = "#fff4df";
      const bossMsg = lang === "en"
        ? `LETHAL BREACH IN ${bossRemaining.toFixed(1)}s — REPORT OR CHANT!`
        : `อาถรรพ์บุกป้อมยามใน ${bossRemaining.toFixed(1)} วิ — แจ้งเหตุ/เปิดบทสวด!`;
      ctx.fillText(bossMsg, W / 2, H - 112);
    }
    ctx.restore();
  }

  _drawGlow(ctx, x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  /**
   * IR-Only Spectral Entities (v1.0):
   * Nearly invisible cold mist in normal color mode; terrifying retroreflective night-vision ghosts under IR [N]!
   */
  _drawIRSpectralEntity(ctx, anomalyId, irMode, t) {
    const sway = Math.sin(t * 2.1) * 4.5;
    const flicker = Math.sin(t * 19) > 0.93 ? 0.38 : 0.92;

    if (anomalyId === "c1_ir_corridor_weeping") {
      const cx = W * 0.50 + sway * 0.6;
      const cy = H * 0.56;
      if (!irMode) {
        // Normal color mode: only subtle cold breath mist & faint damp floor shadow
        this._drawGlow(ctx, cx, cy - 45, 95, "rgba(210, 228, 224, 0.075)");
        ctx.fillStyle = "rgba(5, 8, 7, 0.16)";
        ctx.beginPath();
        ctx.ellipse(cx, cy + 175, 46, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.save();
      ctx.globalAlpha = flicker;
      // Dark occluded void halo behind figure so pale IR silhouette pops starkly against hallway
      this._drawGlow(ctx, cx, cy - 10, 195, "rgba(4, 7, 5, 0.82)");
      this._drawGlow(ctx, cx, cy - 60, 125, "rgba(195, 245, 204, 0.28)");

      // Overexposed IR-reflective soaked white student blouse & dark pleated skirt
      const blouseGrad = ctx.createLinearGradient(cx, cy - 82, cx, cy + 36);
      blouseGrad.addColorStop(0, "rgba(232, 248, 235, 0.94)");
      blouseGrad.addColorStop(1, "rgba(176, 202, 182, 0.88)");
      ctx.fillStyle = blouseGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 34, cy - 72);
      ctx.lineTo(cx + 34, cy - 72);
      ctx.lineTo(cx + 42, cy + 22);
      ctx.lineTo(cx - 42, cy + 22);
      ctx.closePath();
      ctx.fill();

      const skirtGrad = ctx.createLinearGradient(cx, cy + 20, cx, cy + 175);
      skirtGrad.addColorStop(0, "rgba(42, 54, 46, 0.94)");
      skirtGrad.addColorStop(0.75, "rgba(24, 32, 27, 0.82)");
      skirtGrad.addColorStop(1, "rgba(10, 14, 12, 0.08)");
      ctx.fillStyle = skirtGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 38, cy + 20);
      ctx.lineTo(cx + 38, cy + 20);
      ctx.lineTo(cx + 56, cy + 172);
      ctx.lineTo(cx - 56, cy + 172);
      ctx.closePath();
      ctx.fill();

      // Pale hanging arms
      ctx.strokeStyle = "rgba(214, 234, 218, 0.86)";
      ctx.lineWidth = 11;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - 34, cy - 64);
      ctx.lineTo(cx - 46, cy + 38);
      ctx.moveTo(cx + 34, cy - 64);
      ctx.lineTo(cx + 46, cy + 38);
      ctx.stroke();

      // Long wet black hair cascading over bowed pale face
      ctx.fillStyle = "#070a08";
      ctx.beginPath();
      ctx.ellipse(cx, cy - 108, 31, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 30, cy - 108, 17, 102);
      ctx.fillRect(cx + 13, cy - 108, 17, 106);

      ctx.fillStyle = "rgba(236, 250, 238, 0.94)";
      ctx.beginPath();
      ctx.ellipse(cx, cy - 104, 17, 23, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hollow dark sockets + intense retroreflective IR eyes
      ctx.fillStyle = "#0b100d";
      ctx.beginPath();
      ctx.ellipse(cx - 7, cy - 105, 5, 4, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 7, cy - 105, 5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      this._drawGlow(ctx, cx - 7, cy - 105, 22, "rgba(242, 255, 244, 0.95)");
      this._drawGlow(ctx, cx + 7, cy - 105, 22, "rgba(242, 255, 244, 0.95)");
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx - 7, cy - 105, 3.3, 0, Math.PI * 2);
      ctx.arc(cx + 7, cy - 105, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (anomalyId === "c3_ir_altar_whisper") {
      const cx = W * 0.35 + sway * 0.4;
      const cy = H * 0.55;
      if (!irMode) {
        this._drawGlow(ctx, cx, cy - 45, 90, "rgba(205, 225, 215, 0.07)");
        return;
      }
      ctx.save();
      ctx.globalAlpha = flicker;
      // Dark void contrast halo + IR bloom so the spectral guard pops clearly beside the dark desk
      this._drawGlow(ctx, cx, cy - 18, 210, "rgba(3, 6, 4, 0.85)");
      this._drawGlow(ctx, cx, cy - 55, 145, "rgba(190, 242, 200, 0.28)");

      // IR-brightened Thai security uniform shirt (light khaki/grey under infrared LEDs!)
      const uniGrad = ctx.createLinearGradient(cx, cy - 66, cx, cy + 165);
      uniGrad.addColorStop(0, "rgba(204, 226, 208, 0.92)");
      uniGrad.addColorStop(0.55, "rgba(136, 160, 142, 0.84)");
      uniGrad.addColorStop(1, "rgba(16, 22, 18, 0.08)");
      ctx.fillStyle = uniGrad;
      ctx.beginPath();
      ctx.moveTo(cx - 56, cy - 54);
      ctx.lineTo(cx + 56, cy - 54);
      ctx.lineTo(cx + 66, cy + 162);
      ctx.lineTo(cx - 66, cy + 162);
      ctx.closePath();
      ctx.fill();

      // Dark security shoulder epaulets, pocket flaps & black name tag
      ctx.fillStyle = "#111714";
      ctx.fillRect(cx - 54, cy - 56, 26, 9);
      ctx.fillRect(cx + 28, cy - 56, 26, 9);
      ctx.fillRect(cx - 38, cy - 14, 24, 8);
      ctx.fillRect(cx + 14, cy - 18, 26, 10);

      // Gaunt pale face & dark security cap with silver badge glint
      ctx.fillStyle = "rgba(224, 242, 226, 0.94)";
      ctx.beginPath();
      ctx.ellipse(cx, cy - 98, 26, 33, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0c110e";
      ctx.beginPath();
      ctx.ellipse(cx, cy - 120, 33, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 28, cy - 138, 56, 20);
      ctx.fillStyle = "#e8f8ec";
      ctx.beginPath();
      ctx.arc(cx, cy - 128, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Dead battery-less walkie-talkie held near chest
      ctx.fillStyle = "#0b0f0d";
      ctx.fillRect(cx + 18, cy - 28, 24, 50);
      ctx.fillRect(cx + 36, cy - 56, 3.5, 28);

      // Hollow sockets + piercing retroreflective IR eyes staring up into CAM 03
      ctx.fillStyle = "#090d0b";
      ctx.beginPath();
      ctx.ellipse(cx - 10, cy - 98, 6, 4.8, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 10, cy - 98, 6, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      this._drawGlow(ctx, cx - 10, cy - 98, 24, "rgba(244, 255, 246, 0.95)");
      this._drawGlow(ctx, cx + 10, cy - 98, 24, "rgba(244, 255, 246, 0.95)");
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx - 10, cy - 98, 3.8, 0, Math.PI * 2);
      ctx.arc(cx + 10, cy - 98, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (anomalyId === "c6_ir_stair_kuman") {
      const cx = W * 0.38 + sway * 0.5;
      const cy = H * 0.63;
      if (!irMode) {
        this._drawGlow(ctx, cx, cy, 78, "rgba(210, 226, 218, 0.07)");
        return;
      }
      ctx.save();
      ctx.globalAlpha = flicker;
      this._drawGlow(ctx, cx, cy + 6, 165, "rgba(3, 6, 4, 0.82)");
      this._drawGlow(ctx, cx, cy - 10, 125, "rgba(195, 245, 205, 0.28)");
      // Crouching child spirit with traditional Thai Chuk topknot on concrete steps
      ctx.fillStyle = "rgba(216, 236, 220, 0.92)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 26, 36, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      // Dark traditional Chong Kraben lower wrap
      ctx.fillStyle = "rgba(24, 32, 27, 0.92)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 48, 38, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      // Knees drawn up
      ctx.fillStyle = "rgba(208, 228, 212, 0.90)";
      ctx.beginPath();
      ctx.ellipse(cx - 25, cy + 36, 14, 34, -0.2, 0, Math.PI * 2);
      ctx.ellipse(cx + 25, cy + 36, 14, 34, 0.2, 0, Math.PI * 2);
      ctx.fill();
      // Head + dark Chuk hair knot
      ctx.fillStyle = "rgba(232, 248, 235, 0.95)";
      ctx.beginPath();
      ctx.arc(cx, cy - 26, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#090d0b";
      ctx.beginPath();
      ctx.arc(cx, cy - 54, 12, 0, Math.PI * 2);
      ctx.fill();
      // Dark eye sockets + glowing wide IR eyes & eerie smile
      ctx.fillStyle = "#090d0b";
      ctx.beginPath();
      ctx.arc(cx - 8.5, cy - 27, 5.2, 0, Math.PI * 2);
      ctx.arc(cx + 8.5, cy - 27, 5.2, 0, Math.PI * 2);
      ctx.fill();
      this._drawGlow(ctx, cx - 8.5, cy - 27, 22, "rgba(246, 255, 246, 0.95)");
      this._drawGlow(ctx, cx + 8.5, cy - 27, 22, "rgba(246, 255, 246, 0.95)");
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx - 8.5, cy - 27, 3.6, 0, Math.PI * 2);
      ctx.arc(cx + 8.5, cy - 27, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(12, 16, 14, 0.9)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy - 17, 9, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Subtle Live Micro-Animations on Surveillance Feeds (v1.0):
   * Activates after staring at an active anomaly for > 1.25s so photos feel unsettlingly alive!
   */
  _drawLiveAnomalyMotion(ctx, anomalyId, viewDurationSec, irMode, t) {
    if (viewDurationSec < 1.25) return;
    const awake = Math.min(1, (viewDurationSec - 1.25) / 1.2);

    // 1. Sudden eerie eye-glint & blink cycle on staring entities
    const eyeSpots = {
      c1_door303_intruder: [[0.335, 0.475], [0.346, 0.475]],
      c2_zebra_stare: [[0.768, 0.465], [0.786, 0.465]],
      c4_mirror_student: [[0.166, 0.305], [0.176, 0.305]],
      c5_box_croucher: [[0.244, 0.425], [0.256, 0.425]],
      c6_sabai_stairs: [[0.365, 0.505], [0.376, 0.505]],
    };
    if (eyeSpots[anomalyId]) {
      const blinkOpen = Math.sin(t * 2.7) > -0.78;
      if (blinkOpen) {
        const glint = (0.45 + 0.55 * Math.max(0, Math.sin(t * 5.2))) * awake;
        eyeSpots[anomalyId].forEach(([nx, ny]) => {
          const ex = nx * W;
          const ey = ny * H;
          this._drawGlow(ctx, ex, ey, 16, irMode ? `rgba(235,255,238,${0.55 * glint})` : `rgba(255,220,185,${0.42 * glint})`);
          ctx.fillStyle = irMode ? `rgba(250,255,250,${0.9 * glint})` : `rgba(255,245,230,${0.78 * glint})`;
          ctx.beginPath();
          ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      return;
    }

    // 2. Periodic sudden 2-frame puppet/clock micro-twitch slice
    const twitchZones = {
      c5_nangram_neck: { y: 0.30, h: 0.30 },
      c3_kumarn_desk: { y: 0.40, h: 0.28 },
      c3_clock_reverse: { y: 0.26, h: 0.30 },
    };
    if (twitchZones[anomalyId]) {
      if (Math.sin(t * 11.5) > 0.86) {
        const z = twitchZones[anomalyId];
        const sy = Math.floor(z.y * H);
        const sh = Math.floor(z.h * H);
        const shift = (Math.random() > 0.5 ? 1 : -1) * (5 + Math.random() * 7) * awake;
        ctx.drawImage(this.sceneCanvas, 0, sy, W, sh, shift, sy, W, sh);
      }
      return;
    }

    // 3. Krasue floating viscera bioluminescence pulse
    if (anomalyId === "c1_kasue_window") {
      const pulse = (0.5 + 0.5 * Math.sin(t * 4.2)) * awake;
      this._drawGlow(ctx, W * 0.50, H * 0.48, 130, `rgba(235, 48, 62, ${0.26 * pulse})`);
      this._drawGlow(ctx, W * 0.50, H * 0.55, 95, `rgba(110, 240, 145, ${0.20 * pulse})`);
      return;
    }

    // 4. Blazing crimson incense smoke wisps rising on c2_black_garland
    if (anomalyId === "c2_black_garland") {
      ctx.save();
      for (let s = 0; s < 3; s += 1) {
        ctx.strokeStyle = `rgba(220, 42, 42, ${(0.28 - s * 0.06) * awake})`;
        ctx.lineWidth = 3 + s * 1.5;
        ctx.beginPath();
        const bx = W * 0.58 + (s - 1) * 12;
        const by = H * 0.54;
        for (let k = 0; k <= 8; k += 1) {
          const f = k / 8;
          const wx = bx + Math.sin(t * 3.1 + f * 5 + s) * (8 + f * 22);
          const wy = by - f * 125;
          if (k === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // 5. Pulsing dark crimson sheen on blood/water anomalies
    const crimsonCenters = {
      c2_shrine_inverted: [0.53, 0.56],
      c4_washer_face: [0.62, 0.56],
      c6_sign_open: [0.73, 0.63],
    };
    if (crimsonCenters[anomalyId]) {
      const [nx, ny] = crimsonCenters[anomalyId];
      const pulse = (0.4 + 0.6 * Math.abs(Math.sin(t * 3.3))) * awake;
      this._drawGlow(ctx, nx * W, ny * H, 115, `rgba(175, 18, 22, ${0.24 * pulse})`);
      return;
    }

    // 6. Breathing shadow distortion around towering/looming entities
    const loomCenters = {
      c2_pret_boss: [0.49, 0.42],
      c3_raincoat_man: [0.49, 0.44],
      c5_nangram_boss: [0.52, 0.50],
    };
    if (loomCenters[anomalyId]) {
      const [nx, ny] = loomCenters[anomalyId];
      const breath = (0.5 + 0.5 * Math.sin(t * 2.8)) * awake;
      this._drawGlow(ctx, nx * W, ny * H, 220, `rgba(0, 0, 0, ${0.32 * breath})`);
    }
  }

  _drawResidualMimicFlash(ctx, anomalyId, timer, t) {
    const img =
      this.anomalyImages[anomalyId] ||
      this.anomalyImages.c5_nangram_boss ||
      this.anomalyImages.c4_mirror_student;
    if (!img || !img.complete || img.naturalWidth === 0) return;
    const alpha = Math.min(0.88, (timer / 0.28) * 0.88);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.filter = "invert(1) contrast(1.75)";
    const scale = 1.42;
    const dw = W * scale;
    const dh = H * scale;
    const jx = (W - dw) / 2 + Math.sin(t * 90) * 18;
    const jy = (H - dh) / 2 + Math.cos(t * 78) * 12;
    ctx.drawImage(img, jx, jy, dw, dh);
    ctx.filter = "none";
    ctx.restore();
  }

  /**
   * Renders an authentic CCTV evidence snapshot of any anomaly onto a Compendium thumbnail/preview canvas!
   */
  renderAnomalyEvidenceToCanvas(targetCanvas, anomaly, lang = "th") {
    if (!targetCanvas || !anomaly) return;
    const tw = targetCanvas.width;
    const th = targetCanvas.height;
    const tctx = targetCanvas.getContext("2d");
    const cam = { id: anomaly.cameraId, code: anomaly.cameraId.toUpperCase().replace("CAM", "CAM "), th: "", en: "" };
    const useIr = Boolean(anomaly.irOnly);

    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const octx = off.getContext("2d");

    const liveSignalAnom =
      anomaly.id === "c3_curse_osd" ||
      anomaly.id === "c4_negative_split" ||
      anomaly.id === "c6_glitch_666";
    const srcImg = (!liveSignalAnom && this.anomalyImages[anomaly.id])
      ? this.anomalyImages[anomaly.id]
      : this.baseImages[anomaly.cameraId];

    if (srcImg && srcImg.complete && srcImg.naturalWidth > 0) {
      octx.drawImage(srcImg, 0, 0, W, H);
    } else {
      this._drawCam01Corridor(octx, anomaly.id, 2.4, useIr);
    }
    if (anomaly.irOnly) {
      this._drawIRSpectralEntity(octx, anomaly.id, true, 2.4);
    }

    tctx.save();
    tctx.clearRect(0, 0, tw, th);
    if (anomaly.id === "c4_negative_split") {
      tctx.filter = "invert(1) contrast(1.3)";
      tctx.drawImage(off, 0, 0, tw, th);
      tctx.filter = "none";
    } else {
      tctx.drawImage(off, 0, 0, tw, th);
      if (anomaly.id === "c6_glitch_666") {
        tctx.globalAlpha = 0.35;
        tctx.fillStyle = "rgba(220, 38, 38, 0.4)";
        tctx.fillRect(0, 0, tw, th);
        tctx.globalAlpha = 1;
      }
    }

    if (useIr) {
      tctx.save();
      tctx.globalCompositeOperation = "color";
      tctx.fillStyle = "#9fb7a2";
      tctx.fillRect(0, 0, tw, th);
      tctx.restore();
    }
    if (anomaly.id === "c3_curse_osd") {
      tctx.fillStyle = "rgba(120, 12, 12, 0.35)";
      tctx.fillRect(0, 0, tw, th);
      tctx.font = `bold ${Math.round(tw * 0.08)}px "Leelawadee UI", sans-serif`;
      tctx.fillStyle = "#ff5a4a";
      tctx.textAlign = "center";
      tctx.textBaseline = "middle";
      tctx.fillText(lang === "en" ? "DON'T TURN AROUND" : "อย่าหันหลัง", tw / 2, th / 2);
    }

    // Subtle scanlines + timestamp corner stamp
    tctx.fillStyle = "rgba(0, 0, 0, 0.22)";
    for (let y = 0; y < th; y += 4) {
      tctx.fillRect(0, y, tw, 1.5);
    }
    tctx.font = `bold ${Math.max(10, Math.round(tw * 0.036))}px "Consolas", monospace`;
    tctx.fillStyle = "#e6eee3";
    tctx.textAlign = "left";
    tctx.fillText(useIr ? `${cam.code} • IR` : cam.code, 10, 18);
    tctx.restore();
  }

  /**
   * Renders the Main Menu's Live 2×2 Haunted DVR-04 Quad Multiplexer (CAM 01, CAM 02, CAM 05, CAM 06)
   * with periodic 0.45s eerie anomaly flash & static scanlines!
   */
  renderHomeQuadMonitor(targetCanvas, t, lang = "th", forcedGlitchSlot = -1) {
    if (!targetCanvas) return;
    const qw = targetCanvas.width;
    const qh = targetCanvas.height;
    const qctx = targetCanvas.getContext("2d");
    const hw = qw / 2;
    const hh = qh / 2;

    const slots = [
      { camId: "cam01", labelTh: "CAM 01 • ทางเดินชั้น 3", labelEn: "CAM 01 • 3F CORRIDOR", ghostId: "c1_door303_intruder" },
      { camId: "cam02", labelTh: "CAM 02 • ศาลพระภูมิ", labelEn: "CAM 02 • SPIRIT SHRINE", ghostId: "c2_pret_boss" },
      { camId: "cam05", labelTh: "CAM 05 • ตู้นางรำ", labelEn: "CAM 05 • DANCER CABINET", ghostId: "c5_nangram_boss" },
      { camId: "cam06", labelTh: "CAM 06 • ประตูป้อมยาม", labelEn: "CAM 06 • BOOTH DOOR", ghostId: "c6_sabai_stairs" },
    ];

    // Every 5.6s, flash one quad slot with an eerie ghost frame for 0.46s
    const cycle = t % 5.6;
    const autoGlitchSlot = cycle > 4.95 ? Math.floor(t / 5.6) % 4 : -1;
    const activeGlitch = forcedGlitchSlot >= 0 ? forcedGlitchSlot : autoGlitchSlot;

    qctx.save();
    qctx.fillStyle = "#060807";
    qctx.fillRect(0, 0, qw, qh);

    slots.forEach((slot, idx) => {
      const x0 = (idx % 2) * hw;
      const y0 = Math.floor(idx / 2) * hh;
      const isGlitching = idx === activeGlitch;
      const img = isGlitching
        ? (this.anomalyImages[slot.ghostId] || this.baseImages[slot.camId])
        : this.baseImages[slot.camId];

      qctx.save();
      qctx.beginPath();
      qctx.rect(x0, y0, hw, hh);
      qctx.clip();

      if (img && img.complete && img.naturalWidth > 0) {
        const jx = isGlitching ? (Math.random() - 0.5) * 10 : 0;
        qctx.drawImage(img, x0 + jx - 2, y0 - 2, hw + 4, hh + 4);
      } else {
        qctx.fillStyle = "#101513";
        qctx.fillRect(x0, y0, hw, hh);
      }

      if (isGlitching) {
        qctx.fillStyle = "rgba(175, 22, 22, 0.24)";
        qctx.fillRect(x0, y0, hw, hh);
        for (let s = 0; s < 5; s += 1) {
          const sy = y0 + Math.random() * hh;
          qctx.fillStyle = "rgba(235, 245, 235, 0.28)";
          qctx.fillRect(x0, sy, hw, 2 + Math.random() * 4);
        }
      } else {
        qctx.fillStyle = "rgba(10, 18, 15, 0.18)";
        qctx.fillRect(x0, y0, hw, hh);
      }

      // Grain + subtle scanlines
      const ox = Math.floor(Math.random() * 80);
      const oy = Math.floor(Math.random() * 60);
      qctx.globalAlpha = isGlitching ? 0.36 : 0.20;
      qctx.drawImage(this.noiseTile, ox, oy, 176, 120, x0, y0, hw, hh);
      qctx.globalAlpha = 1;

      if (this.scanPattern) {
        qctx.fillStyle = this.scanPattern;
        qctx.fillRect(x0, y0, hw, hh);
      }

      // OSD Label bar inside quadrant
      qctx.fillStyle = "rgba(6, 9, 8, 0.72)";
      qctx.fillRect(x0 + 8, y0 + hh - 26, hw - 16, 19);
      qctx.font = 'bold 11.5px "Consolas", "Leelawadee UI", sans-serif';
      qctx.fillStyle = isGlitching ? "#ff8a84" : "#d8e3d5";
      qctx.textAlign = "left";
      qctx.textBaseline = "middle";
      qctx.fillText(lang === "en" ? slot.labelEn : slot.labelTh, x0 + 14, y0 + hh - 16);

      qctx.textAlign = "right";
      qctx.fillStyle = isGlitching ? "#ff5252" : "#6fd088";
      qctx.fillText(isGlitching ? "ERR" : "REC", x0 + hw - 14, y0 + hh - 16);
      qctx.restore();
    });

    // Crosshair quad divider lines
    qctx.strokeStyle = "#26302b";
    qctx.lineWidth = 2;
    qctx.beginPath();
    qctx.moveTo(hw, 0);
    qctx.lineTo(hw, qh);
    qctx.moveTo(0, hh);
    qctx.lineTo(qw, hh);
    qctx.stroke();
    qctx.restore();
  }

  // ---------------------------------------------------------------------------
  // CAM 01: 3F Dorm Corridor (ทางเดินหอพักชั้น 3)
  // ---------------------------------------------------------------------------
  _drawCam01Corridor(ctx, anomalyId, t, irMode) {
    // Ceiling, walls, floor perspective
    ctx.fillStyle = "#191f1d";
    ctx.fillRect(0, 0, W, H);

    // Back wall (end of hallway)
    ctx.fillStyle = "#202724";
    ctx.fillRect(460, 180, 360, 310);

    // Left wall
    ctx.fillStyle = "#28302c";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(460, 180);
    ctx.lineTo(460, 490);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // Right wall
    ctx.fillStyle = "#252d29";
    ctx.beginPath();
    ctx.moveTo(W, 0);
    ctx.lineTo(820, 180);
    ctx.lineTo(820, 490);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Floor with tile grid
    const fGrad = ctx.createLinearGradient(0, 490, 0, H);
    fGrad.addColorStop(0, "#1d2220");
    fGrad.addColorStop(1, "#333b36");
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.moveTo(460, 490);
    ctx.lineTo(820, 490);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(0,0,0,0.34)";
    ctx.lineWidth = 2;
    for (let i = 1; i <= 5; i += 1) {
      const yy = 490 + (i * i) * 9;
      const xL = 460 - ((yy - 490) / (H - 490)) * 460;
      const xR = 820 + ((yy - 490) / (H - 490)) * 460;
      ctx.beginPath();
      ctx.moveTo(xL, yy);
      ctx.lineTo(xR, yy);
      ctx.stroke();
    }

    // Ceiling fluorescent lamps
    const lampFlicker = Math.sin(t * 23) > 0.92 ? 0.55 : 1;
    [[640, 130, 220], [640, 62, 340]].forEach(([lx, ly, rad], i) => {
      ctx.fillStyle = i === 0 ? `rgba(214,228,205,${lampFlicker})` : "#e5edd8";
      ctx.fillRect(lx - 70 + i * -18, ly, 140 - i * -36, 10);
      this._drawGlow(ctx, lx, ly + 80, rad, `rgba(195,212,188,${0.18 * lampFlicker})`);
    });

    // End corridor barred window
    ctx.fillStyle = "#0e1518";
    ctx.fillRect(548, 228, 184, 152);
    ctx.strokeStyle = "#3c4540";
    ctx.lineWidth = 6;
    ctx.strokeRect(548, 228, 184, 152);
    // Faint moonlit soi outside window
    this._drawGlow(ctx, 640, 270, 95, "rgba(180,198,176,0.16)");

    // ANOMALY: c1_kasue_window — glowing Krasue head + floating viscera outside window
    if (anomalyId === "c1_kasue_window") {
      const ky = 294 + Math.sin(t * 2.6) * 14;
      this._drawGlow(ctx, 640, ky, 92, "rgba(110, 235, 130, 0.36)");
      // Trailing glowing innards
      ctx.strokeStyle = "rgba(175, 58, 52, 0.85)";
      ctx.lineWidth = 5;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(640 + i * 7, ky + 22);
        ctx.quadraticCurveTo(640 + i * 14 + Math.sin(t * 4 + i) * 9, ky + 56, 640 + i * 9, ky + 82);
        ctx.stroke();
      }
      // Pale floating head & dark hair
      ctx.fillStyle = "#0b0e0d";
      ctx.beginPath();
      ctx.ellipse(640, ky - 4, 29, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d9e3d5";
      ctx.beginPath();
      ctx.ellipse(640, ky, 20, 25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0e1210";
      ctx.beginPath();
      ctx.arc(632, ky - 2, 4.5, 0, Math.PI * 2);
      ctx.arc(648, ky - 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = irMode ? "#eaffea" : "#ff5a4f";
      ctx.beginPath();
      ctx.arc(632, ky - 2, 1.8, 0, Math.PI * 2);
      ctx.arc(648, ky - 2, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#5c1414";
      ctx.fillRect(634, ky + 11, 12, 4);
    }

    // Window iron grille bars (foreground of window)
    ctx.strokeStyle = "#3a413e";
    ctx.lineWidth = 4;
    for (let bx = 576; bx <= 704; bx += 32) {
      ctx.beginPath();
      ctx.moveTo(bx, 228);
      ctx.lineTo(bx, 380);
      ctx.stroke();
    }

    // Left doors: Room 301 & Room 303
    this._drawPerspectiveDoor(ctx, 130, 170, 260, 210, 260, 560, 130, 650, "301", false);
    const door303Open = anomalyId === "c1_door303_intruder";
    this._drawPerspectiveDoor(ctx, 320, 220, 410, 240, 410, 505, 320, 540, "303", door303Open);

    // ANOMALY: c1_door303_intruder — lurking person staring from Room 303 gap
    if (door303Open) {
      ctx.fillStyle = "#060807";
      ctx.fillRect(352, 238, 46, 275);
      // Tall dark silhouette + glowing eyes staring directly at camera
      ctx.fillStyle = "#171c1a";
      ctx.beginPath();
      ctx.ellipse(374, 345, 16, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = irMode ? "#f3fff3" : "#dce6d8";
      ctx.beginPath();
      ctx.arc(368, 342, 3.2, 0, Math.PI * 2);
      ctx.arc(380, 342, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // Pale hand gripping door frame
      ctx.fillStyle = "#cfd6cc";
      ctx.fillRect(390, 392, 12, 24);
    }

    // Right door: Room 302
    this._drawPerspectiveDoor(ctx, 900, 218, 1020, 190, 1020, 590, 900, 535, "302", false);

    // Red fire extinguisher on right wall (MISSING during c1_shoes_circle)
    if (anomalyId !== "c1_shoes_circle") {
      ctx.fillStyle = "#8a2926";
      ctx.fillRect(1082, 418, 36, 92);
      ctx.fillStyle = "#222";
      ctx.fillRect(1092, 404, 16, 16);
      ctx.strokeStyle = "#181818";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(1100, 412);
      ctx.quadraticCurveTo(1124, 424, 1118, 470);
      ctx.stroke();
    }

    // Slippers in front of doors (normal vs ritual circle in c1_shoes_circle)
    if (anomalyId === "c1_shoes_circle") {
      for (let i = 0; i < 8; i += 1) {
        const ang = (i / 8) * Math.PI * 2;
        const sx = 640 + Math.cos(ang) * 145;
        const sy = 595 + Math.sin(ang) * 52;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillStyle = i % 2 === 0 ? "#8da3b0" : "#b8b0a2";
        ctx.beginPath();
        ctx.ellipse(0, 0, 24, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Subtle chalk circle connecting them
      ctx.strokeStyle = "rgba(210,210,195,0.45)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(640, 595, 160, 58, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#7a8880";
      ctx.fillRect(212, 608, 34, 12);
      ctx.fillRect(252, 602, 34, 12);
      ctx.fillRect(915, 558, 28, 10);
      ctx.fillRect(949, 555, 28, 10);
    }

    // ANOMALY: c1_wet_footprints — dark wet footprints leading toward camera
    if (anomalyId === "c1_wet_footprints") {
      for (let i = 0; i < 7; i += 1) {
        const p = i / 6;
        const fy = 505 + p * 185;
        const spread = 14 + p * 42;
        const fx = 640 + (i % 2 === 0 ? -spread : spread);
        const rw = 11 + p * 16;
        const rh = 18 + p * 28;
        ctx.fillStyle = "rgba(8, 10, 9, 0.85)";
        ctx.beginPath();
        ctx.ellipse(fx, fy, rw, rh, i % 2 === 0 ? -0.12 : 0.12, 0, Math.PI * 2);
        ctx.fill();
        // Wet sheen rim
        ctx.strokeStyle = "rgba(180,200,190,0.28)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  _drawPerspectiveDoor(ctx, x1, y1, x2, y2, x3, y3, x4, y4, label, open) {
    ctx.fillStyle = open ? "#0c100f" : "#3a362e";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#181a18";
    ctx.lineWidth = 5;
    ctx.stroke();

    // Door panel / number plate
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2 + 45;
    ctx.fillStyle = "#b9b199";
    ctx.font = 'bold 20px "Consolas", monospace';
    ctx.textAlign = "center";
    ctx.fillText(label, cx, cy);
  }

  // ---------------------------------------------------------------------------
  // CAM 02: Courtyard Spirit Shrine (ลานศาลพระภูมิหน้าตึก)
  // ---------------------------------------------------------------------------
  _drawCam02Shrine(ctx, anomalyId, t, irMode) {
    // Night sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, 440);
    sky.addColorStop(0, "#0b1012");
    sky.addColorStop(1, "#1e2724");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 440);

    // Concrete courtyard ground
    ctx.fillStyle = "#262c28";
    ctx.fillRect(0, 440, W, H - 440);
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = 2;
    for (let x = -200; x <= W + 200; x += 140) {
      ctx.beginPath();
      ctx.moveTo(640 + (x - 640) * 0.35, 440);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    // Distant dorm perimeter wall & tropical tree silhouettes
    ctx.fillStyle = "#181e1c";
    ctx.fillRect(0, 310, W, 130);
    // Iron fence spikes
    ctx.strokeStyle = "#2c3430";
    ctx.lineWidth = 4;
    for (let x = 20; x < W; x += 38) {
      ctx.beginPath();
      ctx.moveTo(x, 265);
      ctx.lineTo(x, 315);
      ctx.stroke();
    }

    // Sodium streetlamp on left
    ctx.fillStyle = "#222926";
    ctx.fillRect(150, 90, 14, 380);
    ctx.fillRect(150, 90, 95, 10);
    this._drawGlow(ctx, 240, 115, 290, irMode ? "rgba(200,235,205,0.22)" : "rgba(212,148,58,0.28)");

    // ANOMALY: c2_pret_boss — towering Pret silhouette looming behind the spirit shrine
    if (anomalyId === "c2_pret_boss") {
      const sway = Math.sin(t * 2.2) * 10;
      ctx.save();
      ctx.fillStyle = "#080b0a";
      // Extremely long thin legs & torso rising off top of frame
      ctx.fillRect(685 + sway * 0.4, 20, 26, 420);
      ctx.fillRect(722 + sway * 0.4, 20, 24, 420);
      ctx.beginPath();
      ctx.ellipse(715 + sway, 175, 46, 120, 0, 0, Math.PI * 2);
      ctx.fill();
      // Gaunt giant arms hanging down over shrine roof
      ctx.strokeStyle = "#090c0b";
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(680 + sway, 115);
      ctx.lineTo(590 + sway * 1.2, 340);
      ctx.moveTo(750 + sway, 115);
      ctx.lineTo(835 + sway * 1.2, 330);
      ctx.stroke();
      // Oversized glowing pale head peering down clearly below top edge
      ctx.fillStyle = "#050706";
      ctx.beginPath();
      ctx.ellipse(715 + sway, 108, 44, 56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = irMode ? "#f5fff5" : "#ff6b52";
      ctx.beginPath();
      ctx.arc(699 + sway, 102, 6, 0, Math.PI * 2);
      ctx.arc(731 + sway, 102, 6, 0, Math.PI * 2);
      ctx.fill();
      // Tiny pinhole whistling mouth
      ctx.fillStyle = "#d9d2c5";
      ctx.beginPath();
      ctx.arc(715 + sway, 134, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Spirit House (ศาลพระภูมิ) center
    ctx.save();
    ctx.translate(640, 468);

    // Concrete base & pillar
    ctx.fillStyle = "#4c524d";
    ctx.fillRect(-110, 0, 220, 32);
    ctx.fillRect(-85, -24, 170, 24);
    ctx.fillStyle = "#5c625b";
    ctx.fillRect(-20, -148, 40, 126);

    // Red soda spill on pillar if c2_shrine_inverted
    if (anomalyId === "c2_shrine_inverted") {
      ctx.fillStyle = "rgba(182, 30, 30, 0.85)";
      ctx.fillRect(-14, -145, 28, 120);
      ctx.beginPath();
      ctx.ellipse(0, 28, 92, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shrine house body + roof (tilted/inverted during c2_shrine_inverted)
    ctx.save();
    ctx.translate(0, -182);
    if (anomalyId === "c2_shrine_inverted") {
      ctx.rotate(Math.PI + 0.14);
    }
    ctx.fillStyle = "#6c695b";
    ctx.fillRect(-74, -40, 148, 72);
    ctx.fillStyle = "#1c1f1e";
    ctx.fillRect(-28, -16, 56, 48); // inner sanctuary cavity
    // Roof eaves & traditional spire (ช่อฟ้า)
    ctx.fillStyle = "#a3834a";
    ctx.beginPath();
    ctx.moveTo(-104, -38);
    ctx.lineTo(0, -112);
    ctx.lineTo(104, -38);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-12, -104);
    ctx.lineTo(0, -162);
    ctx.lineTo(12, -104);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Offering shelf with red soda + garlands + incense
    ctx.fillStyle = "#525852";
    ctx.fillRect(-95, -148, 190, 14);
    // Red soda bottle (Nam Daeng)
    if (anomalyId !== "c2_shrine_inverted") {
      ctx.fillStyle = "#a92d2d";
      ctx.fillRect(-52, -176, 16, 28);
      ctx.fillStyle = "#d9d4c7";
      ctx.fillRect(-48, -184, 8, 8);
    }
    // Garlands (normal saffron/jasmine vs pitch black + blazing incense smoke in c2_black_garland)
    const garlandColor = anomalyId === "c2_black_garland" ? "#0c0d0d" : "#d8bc78";
    ctx.strokeStyle = garlandColor;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(-18, -144, 16, 0, Math.PI);
    ctx.arc(24, -144, 16, 0, Math.PI);
    ctx.stroke();

    // Incense burner & smoke
    ctx.fillStyle = "#3c3b38";
    ctx.fillRect(42, -166, 24, 18);
    ctx.strokeStyle = anomalyId === "c2_black_garland" ? "#d93626" : "#a8987c";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(49 + i * 5, -166);
      ctx.lineTo(47 + i * 6, -190);
      ctx.stroke();
    }
    if (anomalyId === "c2_black_garland") {
      for (let i = 0; i < 5; i += 1) {
        const sy = -205 - ((t * 55 + i * 38) % 180);
        const sx = 54 + Math.sin(t * 2 + i) * 26;
        ctx.fillStyle = "rgba(18, 12, 12, 0.72)";
        ctx.beginPath();
        ctx.arc(sx, sy, 22 + i * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      this._drawGlow(ctx, 54, -185, 65, "rgba(220, 40, 28, 0.55)");
    }
    ctx.restore();

    // Votive Zebra Statue on right (normal small vs giant staring at camera in c2_zebra_stare)
    if (anomalyId === "c2_zebra_stare") {
      this._drawZebra(ctx, 920, 470, 2.3, true, irMode);
    } else {
      this._drawZebra(ctx, 910, 488, 1.0, false, irMode);
    }
  }

  _drawZebra(ctx, x, y, scale, stare, irMode) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#c9cec6";
    // Body
    ctx.fillRect(-32, -48, 64, 30);
    // Legs
    ctx.fillRect(-28, -20, 10, 32);
    ctx.fillRect(18, -20, 10, 32);
    // Stripes
    ctx.fillStyle = "#1d2220";
    for (let sx = -24; sx <= 16; sx += 12) {
      ctx.fillRect(sx, -48, 5, 28);
    }
    // Neck + head (normal profile vs facing straight at camera)
    ctx.fillStyle = "#c9cec6";
    if (stare) {
      ctx.fillRect(-16, -90, 32, 46);
      ctx.beginPath();
      ctx.ellipse(0, -96, 20, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#181a18";
      ctx.fillRect(-14, -104, 8, 5);
      ctx.fillRect(6, -104, 8, 5);
      ctx.fillStyle = irMode ? "#f5fff5" : "#ff6248";
      ctx.beginPath();
      ctx.arc(-8, -96, 4.2, 0, Math.PI * 2);
      ctx.arc(8, -96, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(16, -82, 16, 40);
      ctx.fillRect(12, -88, 36, 16);
      ctx.fillStyle = "#181a18";
      ctx.fillRect(36, -84, 4, 4);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // CAM 03: Lobby & Wall Altar (โถงต้อนรับ & หิ้งพระ)
  // ---------------------------------------------------------------------------
  _drawCam03Lobby(ctx, anomalyId, t, irMode) {
    ctx.fillStyle = "#1d2220";
    ctx.fillRect(0, 0, W, H);
    // Back wall
    ctx.fillStyle = "#2b312d";
    ctx.fillRect(0, 120, W, 380);
    // Checkered lobby tile floor
    ctx.fillStyle = "#313632";
    ctx.fillRect(0, 500, W, H - 500);
    for (let x = 0; x < W; x += 90) {
      for (let y = 500; y < H; y += 55) {
        if (((x / 90) + (y / 55)) % 2 === 0) {
          ctx.fillStyle = "rgba(0,0,0,0.22)";
          ctx.fillRect(x, y, 90, 55);
        }
      }
    }

    // Overhead warm lobby light
    this._drawGlow(ctx, 640, 120, 420, irMode ? "rgba(205,230,205,0.2)" : "rgba(218,194,148,0.20)");

    // Left glass entrance doors (dark alley outside)
    ctx.fillStyle = "#101618";
    ctx.fillRect(60, 190, 260, 310);
    ctx.strokeStyle = "#48524c";
    ctx.lineWidth = 8;
    ctx.strokeRect(60, 190, 260, 310);
    ctx.beginPath();
    ctx.moveTo(190, 190);
    ctx.lineTo(190, 500);
    ctx.stroke();

    // Wall Altar (หิ้งพระ) on upper center-left
    ctx.fillStyle = "#5c4328";
    ctx.fillRect(465, 220, 210, 18);
    ctx.fillRect(490, 238, 12, 34);
    ctx.fillRect(638, 238, 12, 34);
    // Buddha silhouette on altar
    ctx.fillStyle = "#b99a54";
    ctx.beginPath();
    ctx.moveTo(540, 220);
    ctx.lineTo(570, 174);
    ctx.lineTo(600, 220);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(570, 166, 12, 0, Math.PI * 2);
    ctx.fill();
    // Kumarn figurine on altar (vanishes when moved to desk in c3_kumarn_desk)
    if (anomalyId !== "c3_kumarn_desk") {
      ctx.fillStyle = "#b38d58";
      ctx.fillRect(622, 194, 18, 26);
      ctx.beginPath();
      ctx.arc(631, 185, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wall clock (spins backward wildly in c3_clock_reverse)
    ctx.save();
    ctx.translate(820, 215);
    ctx.fillStyle = "#cfd4c9";
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#222624";
    ctx.lineWidth = 6;
    ctx.stroke();
    const minAng = anomalyId === "c3_clock_reverse" ? -t * 14 : t * 0.4;
    const hrAng = anomalyId === "c3_clock_reverse" ? -t * 3.5 : 0.7;
    ctx.strokeStyle = "#181a18";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(hrAng) * 20, Math.sin(hrAng) * 20);
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(minAng) * 31, Math.sin(minAng) * 31);
    ctx.stroke();
    ctx.restore();

    // Wall calendar (warps into screaming face in c3_clock_reverse)
    ctx.fillStyle = "#c9cbc2";
    ctx.fillRect(920, 210, 96, 122);
    ctx.fillStyle = "#8a2926";
    ctx.fillRect(920, 210, 96, 26);
    if (anomalyId === "c3_clock_reverse") {
      ctx.fillStyle = "#141615";
      ctx.beginPath();
      ctx.arc(948, 268, 10, 0, Math.PI * 2);
      ctx.arc(988, 268, 10, 0, Math.PI * 2);
      ctx.ellipse(968, 304, 16, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#48504b";
      for (let r = 0; r < 4; r += 1) {
        ctx.fillRect(932, 248 + r * 18, 72, 6);
      }
    }

    // ANOMALY: c3_raincoat_man — figure in dark raincoat standing in corner behind desk
    if (anomalyId === "c3_raincoat_man") {
      ctx.fillStyle = "#121716";
      ctx.beginPath();
      ctx.moveTo(1065, 290);
      ctx.lineTo(1145, 290);
      ctx.lineTo(1165, 515);
      ctx.lineTo(1045, 515);
      ctx.closePath();
      ctx.fill();
      // Hood
      ctx.fillStyle = "#1b211f";
      ctx.beginPath();
      ctx.arc(1105, 275, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(220,220,200,0.35)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Reception desk counter
    ctx.fillStyle = "#433a31";
    ctx.fillRect(420, 405, 620, 145);
    ctx.fillStyle = "#5c5042";
    ctx.fillRect(408, 395, 644, 22);
    // Logbook on counter
    ctx.fillStyle = "#b5b09f";
    ctx.fillRect(745, 385, 86, 12);

    // ANOMALY: c3_kumarn_desk — Kumarn statue standing huge right on desk staring at camera
    if (anomalyId === "c3_kumarn_desk") {
      ctx.save();
      ctx.translate(640, 395);
      ctx.fillStyle = "#b79052";
      ctx.fillRect(-30, -82, 60, 82);
      // Hair bun (จุก)
      ctx.fillStyle = "#171816";
      ctx.beginPath();
      ctx.arc(0, -142, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c8a366";
      ctx.beginPath();
      ctx.ellipse(0, -108, 28, 32, 0, 0, Math.PI * 2);
      ctx.fill();
      // Eerie staring eyes
      ctx.fillStyle = irMode ? "#f5fff5" : "#ff4b3e";
      ctx.beginPath();
      ctx.arc(-10, -110, 5, 0, Math.PI * 2);
      ctx.arc(10, -110, 5, 0, Math.PI * 2);
      ctx.fill();
      // Creepy wide grin
      ctx.strokeStyle = "#2b120e";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -98, 12, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // CAM 04: Coin Laundry Room (ห้องซักผ้าหยอดเหรียญ)
  // ---------------------------------------------------------------------------
  _drawCam04Laundry(ctx, anomalyId, t, irMode) {
    ctx.fillStyle = "#1e2423";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#2a312f";
    ctx.fillRect(0, 120, W, 385);
    // Wet tiled floor
    ctx.fillStyle = "#262d2c";
    ctx.fillRect(0, 505, W, H - 505);
    ctx.strokeStyle = "rgba(0,0,0,0.32)";
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 505);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    this._drawGlow(ctx, 640, 95, 440, irMode ? "rgba(210,235,210,0.22)" : "rgba(185,208,215,0.20)");

    // Wall mirror above utility sink (left side)
    ctx.fillStyle = "#1b2425";
    ctx.fillRect(92, 165, 220, 210);
    ctx.strokeStyle = "#626d6a";
    ctx.lineWidth = 8;
    ctx.strokeRect(92, 165, 220, 210);
    // Sink basin
    ctx.fillStyle = "#48514e";
    ctx.fillRect(82, 415, 240, 42);
    ctx.fillRect(184, 457, 36, 48);

    // ANOMALY: c4_mirror_student — reflection-only long-haired woman inside the mirror!
    if (anomalyId === "c4_mirror_student") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(96, 169, 212, 202);
      ctx.clip();
      // White student shirt & black skirt reflection
      ctx.fillStyle = "#cdd3cd";
      ctx.fillRect(160, 285, 84, 95);
      // Long black hair covering face
      ctx.fillStyle = "#0b0d0d";
      ctx.beginPath();
      ctx.ellipse(202, 248, 36, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pale face peering slightly between strands
      ctx.fillStyle = "#c9d2c7";
      ctx.fillRect(186, 232, 32, 32);
      ctx.fillStyle = irMode ? "#f5fff5" : "#111312";
      ctx.beginPath();
      ctx.arc(195, 244, 3.8, 0, Math.PI * 2);
      ctx.arc(209, 244, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3 Front-load coin washing machines
    const xs = [440, 680, 920];
    xs.forEach((wx, idx) => {
      ctx.fillStyle = "#959d98";
      ctx.fillRect(wx, 290, 190, 225);
      ctx.fillStyle = "#3a413f";
      ctx.fillRect(wx, 290, 190, 44);
      // Coin box
      ctx.fillStyle = "#222826";
      ctx.fillRect(wx + 132, 300, 42, 24);

      const doorOpen = anomalyId === "c4_baskets_open";
      const isCenterFace = anomalyId === "c4_washer_face" && idx === 1;

      if (doorOpen) {
        // Dark hollow open drum + swung door off to side
        ctx.fillStyle = "#111514";
        ctx.beginPath();
        ctx.arc(wx + 95, 422, 62, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(180,200,195,0.28)";
        ctx.beginPath();
        ctx.ellipse(wx + 178, 422, 24, 62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#cfd6d0";
        ctx.lineWidth = 5;
        ctx.stroke();
      } else {
        // Closed porthole
        ctx.fillStyle = isCenterFace ? "#591313" : "#1c2425";
        ctx.beginPath();
        ctx.arc(wx + 95, 422, 62, 0, Math.PI * 2);
        ctx.fill();
        // Swirl
        ctx.strokeStyle = isCenterFace ? "#b92828" : "#445253";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(wx + 95, 422, 38, t * 2, t * 2 + Math.PI * 1.1);
        ctx.stroke();
        // ANOMALY: c4_washer_face — pale drowned face pressed inside glass
        if (isCenterFace) {
          ctx.fillStyle = "#d9dcd6";
          ctx.beginPath();
          ctx.ellipse(wx + 95, 420, 32, 40, Math.sin(t * 2) * 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#141010";
          ctx.beginPath();
          ctx.arc(wx + 83, 412, 6, 0, Math.PI * 2);
          ctx.arc(wx + 107, 412, 6, 0, Math.PI * 2);
          ctx.ellipse(wx + 95, 438, 10, 13, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = "#c9d0ca";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(wx + 95, 422, 62, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    // Laundry baskets on floor (MISSING during c4_baskets_open)
    if (anomalyId !== "c4_baskets_open") {
      ctx.fillStyle = "#5c7a88";
      ctx.fillRect(500, 560, 110, 68);
      ctx.fillStyle = "#887259";
      ctx.fillRect(790, 570, 120, 62);
    }
  }

  // ---------------------------------------------------------------------------
  // CAM 05: Storage & Dancer Cabinet (ห้องเก็บของ & ตู้นางรำ)
  // ---------------------------------------------------------------------------
  _drawCam05Storage(ctx, anomalyId, t, irMode) {
    ctx.fillStyle = "#181d1b";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#242a27";
    ctx.fillRect(0, 110, W, 390);
    ctx.fillStyle = "#2a2f2c";
    ctx.fillRect(0, 500, W, H - 500);
    this._drawGlow(ctx, 640, 110, 420, irMode ? "rgba(205,235,205,0.22)" : "rgba(210,185,135,0.16)");

    // Cardboard box stacks on left (c5_fan_levitate floats one box mid-air!)
    ctx.fillStyle = "#5c4d3a";
    ctx.fillRect(105, 405, 165, 110);
    ctx.fillRect(130, 315, 120, 90);
    ctx.fillRect(285, 430, 140, 88);
    if (anomalyId === "c5_fan_levitate") {
      const ly = 210 + Math.sin(t * 2.5) * 18;
      ctx.save();
      ctx.translate(220, ly);
      ctx.rotate(Math.sin(t * 1.6) * 0.14);
      ctx.fillStyle = "#6c5942";
      ctx.fillRect(-55, -42, 110, 84);
      ctx.restore();
    }

    // ANOMALY: c5_box_croucher — intruder crouching behind left box stack
    if (anomalyId === "c5_box_croucher") {
      ctx.fillStyle = "#0e1211";
      ctx.beginPath();
      ctx.arc(348, 382, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(320, 400, 62, 42);
      ctx.fillStyle = irMode ? "#f5fff5" : "#e6f0de";
      ctx.beginPath();
      ctx.arc(339, 380, 4.2, 0, Math.PI * 2);
      ctx.arc(357, 380, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#c8cfc6";
      ctx.fillRect(310, 420, 16, 22);
    }

    // Glass Display Cabinet with Thai Dancer Dolls (ตู้นางรำ) right center
    ctx.fillStyle = "#3f3224";
    ctx.fillRect(680, 165, 310, 355);
    ctx.fillStyle = anomalyId === "c5_nangram_boss" ? "#0b0e0d" : "#1f2725";
    ctx.fillRect(700, 185, 270, 310);

    // Cabinet shelf
    ctx.fillStyle = "#5a4933";
    ctx.fillRect(700, 355, 270, 12);

    if (anomalyId === "c5_nangram_boss") {
      // Shattered glass cracks
      ctx.strokeStyle = "rgba(210,225,215,0.68)";
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(835, 310);
        ctx.lineTo(700 + i * 54, 185 + (i % 2) * 310);
        ctx.stroke();
      }
    } else {
      // Left dancer doll inside cabinet (neck snaps 90° on c5_nangram_neck!)
      this._drawNangRam(ctx, 770, 355, 0.72, anomalyId === "c5_nangram_neck", false, irMode);
      // Right dancer doll
      this._drawNangRam(ctx, 900, 355, 0.72, false, false, irMode);
    }

    // Standing old pedestal fan on right foreground
    ctx.fillStyle = "#3a4240";
    ctx.fillRect(1080, 495, 76, 18);
    ctx.fillRect(1112, 340, 12, 160);
    ctx.strokeStyle = "#626b68";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(1118, 305, 58, 0, Math.PI * 2);
    ctx.stroke();
    // Spinning blades if c5_fan_levitate
    ctx.save();
    ctx.translate(1118, 305);
    if (anomalyId === "c5_fan_levitate") {
      ctx.rotate(t * 28);
    }
    ctx.fillStyle = "#4f5855";
    for (let i = 0; i < 3; i += 1) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.ellipse(0, -26, 12, 24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // ANOMALY: c5_nangram_boss — giant Nang Ram lunging right in front of camera!
    if (anomalyId === "c5_nangram_boss") {
      const jitterX = Math.sin(t * 24) * 8;
      this._drawNangRam(ctx, 640 + jitterX, 745, 2.55, true, true, irMode);
    }
  }

  _drawNangRam(ctx, x, y, scale, neckBroken, isBoss, irMode) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    if (isBoss) {
      // Eerie dark vignette aura behind foreground boss figure
      this._drawGlow(ctx, 0, -145, 130, "rgba(0,0,0,0.68)");
    }

    // Traditional pleated dress silhouette + gold sabai sash
    ctx.fillStyle = isBoss ? "#2a2015" : "#8c703c";
    ctx.beginPath();
    ctx.moveTo(-26, -128);
    ctx.lineTo(26, -128);
    ctx.lineTo(44, 0);
    ctx.lineTo(-44, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = isBoss ? "#5e4621" : "#c09a4a";
    ctx.beginPath();
    ctx.moveTo(-22, -128);
    ctx.lineTo(0, -128);
    ctx.lineTo(30, -34);
    ctx.lineTo(12, -34);
    ctx.closePath();
    ctx.fill();

    // Curved dancer arms with elongated sharp claws/fingers
    ctx.strokeStyle = isBoss ? "#9da39a" : "#c8b99c";
    ctx.lineWidth = isBoss ? 6.5 : 8;
    ctx.beginPath();
    ctx.moveTo(-24, -112);
    ctx.quadraticCurveTo(-72, -118, -58, -162);
    ctx.moveTo(24, -112);
    ctx.quadraticCurveTo(72, -82, 56, -42);
    ctx.stroke();

    // Head + flowing dark hair + Chada spire crown
    ctx.save();
    ctx.translate(0, -142);
    if (neckBroken) ctx.rotate(isBoss ? 0.48 : Math.PI / 2 - 0.15);
    // Hair halo behind pale Thai mask face
    ctx.fillStyle = "#090b0a";
    ctx.beginPath();
    ctx.ellipse(0, -12, 24, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    if (isBoss) {
      ctx.fillRect(-24, -12, 10, 54);
      ctx.fillRect(14, -12, 10, 58);
    }
    // Pale face mask
    ctx.fillStyle = isBoss ? "#cfd4cc" : "#e3dfd5";
    ctx.beginPath();
    ctx.ellipse(0, -16, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hollow dark eye sockets & piercing pupils
    if (isBoss) {
      ctx.fillStyle = "#090b0a";
      ctx.beginPath();
      ctx.ellipse(-6, -18, 5, 6.2, 0, 0, Math.PI * 2);
      ctx.ellipse(6, -18, 5, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = irMode ? "#f5fff5" : "#ff4236";
      ctx.beginPath();
      ctx.arc(-6, -18, 2.2, 0, Math.PI * 2);
      ctx.arc(6, -18, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Narrow creepy mouth slit
      ctx.fillStyle = "#160a0a";
      ctx.fillRect(-7, -3, 14, 3.5);
    } else {
      ctx.fillStyle = "#151716";
      ctx.beginPath();
      ctx.arc(-6, -18, 2.8, 0, Math.PI * 2);
      ctx.arc(6, -18, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Ornate Chada crown
    ctx.fillStyle = isBoss ? "#8d7134" : "#c4a04b";
    ctx.beginPath();
    ctx.moveTo(-18, -32);
    ctx.lineTo(0, -90);
    ctx.lineTo(18, -32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#2b2010";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // CAM 06: Fire Stairs & Guard Booth Door (บันไดหนีไฟ & ประตูป้อมยาม)
  // ---------------------------------------------------------------------------
  _drawCam06Stairs(ctx, anomalyId, t, irMode) {
    ctx.fillStyle = "#191e1c";
    ctx.fillRect(0, 0, W, H);

    // Concrete stairwell descending left
    ctx.fillStyle = "#2b322e";
    for (let i = 0; i < 8; i += 1) {
      const sy = 250 + i * 52;
      ctx.fillRect(0, sy, 480 - i * 18, 34);
      ctx.fillStyle = "#1f2422";
      ctx.fillRect(0, sy + 34, 480 - i * 18, 18);
      ctx.fillStyle = "#2b322e";
    }

    // Steel handrail (warped during c6_sign_open)
    ctx.strokeStyle = "#5c6662";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(40, 210);
    if (anomalyId === "c6_sign_open") {
      ctx.bezierCurveTo(220, 420, 320, 180, 450, 560);
    } else {
      ctx.lineTo(445, 560);
    }
    ctx.stroke();

    // ANOMALY: c6_sabai_stairs — woman in traditional sabai inverted on stairs
    if (anomalyId === "c6_sabai_stairs") {
      ctx.save();
      ctx.translate(230, 390);
      ctx.rotate(Math.PI);
      ctx.fillStyle = "#9d8858";
      ctx.beginPath();
      ctx.moveTo(-36, -130);
      ctx.lineTo(36, -130);
      ctx.lineTo(54, 15);
      ctx.lineTo(-54, 15);
      ctx.closePath();
      ctx.fill();
      // Hanging hair & face
      ctx.fillStyle = "#0b0d0c";
      ctx.beginPath();
      ctx.ellipse(0, -155, 28, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d9ded5";
      ctx.fillRect(-16, -162, 32, 24);
      ctx.fillStyle = irMode ? "#f5fff5" : "#ff4b3e";
      ctx.beginPath();
      ctx.arc(-7, -150, 3.8, 0, Math.PI * 2);
      ctx.arc(7, -150, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Overhead bulb glow
    this._drawGlow(ctx, 840, 110, 360, irMode ? "rgba(210,235,210,0.22)" : "rgba(212,158,72,0.22)");

    // Guard Booth Door (right side)
    const shake = anomalyId === "c6_door_hands_boss" ? Math.sin(t * 42) * 5 : 0;
    ctx.save();
    ctx.translate(shake, 0);
    ctx.fillStyle = "#3c423f";
    ctx.fillRect(670, 145, 360, 510);
    ctx.strokeStyle = "#181d1b";
    ctx.lineWidth = 10;
    ctx.strokeRect(670, 145, 360, 510);

    // Frosted glass upper pane
    ctx.fillStyle = anomalyId === "c6_door_hands_boss" ? "#1c2220" : "#515b57";
    ctx.fillRect(710, 185, 280, 210);

    // ANOMALY: c6_door_hands_boss — pale hands slamming frosted glass + rattling knob!
    if (anomalyId === "c6_door_hands_boss") {
      // Dark lurking face pressed softly behind glass
      ctx.fillStyle = "rgba(8,10,9,0.85)";
      ctx.beginPath();
      ctx.ellipse(850, 265, 58, 72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = irMode ? "#f5fff5" : "#ff4b3e";
      ctx.beginPath();
      ctx.arc(828, 258, 7, 0, Math.PI * 2);
      ctx.arc(872, 258, 7, 0, Math.PI * 2);
      ctx.fill();

      // Two pale hands pressed against the frosted glass
      [[755, 295 + Math.sin(t * 28) * 6], [945, 305 + Math.cos(t * 30) * 6]].forEach(([hx, hy]) => {
        ctx.fillStyle = "#d9ded7";
        ctx.beginPath();
        ctx.ellipse(hx, hy, 26, 32, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let f = -2; f <= 2; f += 1) {
          ctx.fillRect(hx + f * 9 - 3, hy - 56, 6, 32);
        }
      });
    }

    // Doorknob
    ctx.fillStyle = "#b5a676";
    ctx.beginPath();
    ctx.arc(718 + Math.abs(shake) * 0.6, 470, 18, 0, Math.PI * 2);
    ctx.fill();

    // Door Sign ("ห้อง รปภ. ห้ามเข้า" -> "เปิดประตูสิ" on c6_sign_open)
    ctx.fillStyle = anomalyId === "c6_sign_open" ? "#8c1e1e" : "#d9d4c4";
    ctx.fillRect(745, 425, 210, 56);
    ctx.fillStyle = anomalyId === "c6_sign_open" ? "#fff0e8" : "#1c1f1d";
    ctx.font = 'bold 24px "Leelawadee UI", "Tahoma", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(anomalyId === "c6_sign_open" ? "เปิดประตูสิ" : "ห้อง รปภ. ห้ามเข้า", 850, 454);
    ctx.restore();
  }
}
