/* PotePup V2 Daily Keystroke/KPM Stats Persistence + Everyday Micro-Interaction Mood Engine
 * - Pure-local localStorage persistence with automatic local-day rollover (dateKey: YYYY-MM-DD)
 * - Throttled native postMessage({ type: 'statsUpdated', ... }) notifications
 * - Mood state machine: Head-Pat (rub 3x back-and-forth), Lift/Drag Elastic Reaction,
 *   Idle Yawn -> Cozy Nap (with floating z Z & instant wake-up), and Fast Typing Excited Mood.
 */
(function (global) {
  "use strict";

  var STORAGE_KEY = "potepup_daily_stats_v1";
  var KPM_WINDOW_MS = 10000; // 10-second rolling window for responsive real-time KPM
  var NATIVE_STATS_THROTTLE_MS = 1400;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function dampTau(cur, target, tau, dt) {
    if (dt <= 0) return cur;
    if (tau <= 0.0005) return target;
    return cur + (target - cur) * (1.0 - Math.exp(-dt / tau));
  }

  function getLocalDateKey(dateObj) {
    var d = dateObj || new Date();
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  function safeNonNegInt(val, fallback) {
    var n = Math.floor(Number(val));
    return Number.isFinite(n) && n >= 0 ? n : (fallback || 0);
  }

  /* ============================================================================
   * Daily Stats Tracker (Keystrokes, Live KPM, Peak KPM, Head Pats, Frisbee)
   * ============================================================================ */
  class StatsTracker {
    constructor(opts) {
      this.onNotifyNative = (opts && typeof opts.onNotifyNative === "function") ? opts.onNotifyNative : null;
      this.dateKey = getLocalDateKey();
      this.todayKeystrokes = 0;
      this.kpm = 0;
      this.peakKpm = 0;
      this.headPats = 0;
      this.frisbeeThrows = 0;

      // Index-head ring queue for rolling KPM timestamps (zero per-frame shift GC)
      this._keyTimestamps = [];
      this._keyHead = 0;
      this._dirty = false;
      this._lastNativeNotifyMs = performance.now();
      this._lastSaveMs = -10000;

      this._restoreFromStorage();
    }

    _checkDayRollover() {
      var today = getLocalDateKey();
      if (today !== this.dateKey) {
        this.dateKey = today;
        this.todayKeystrokes = 0;
        this.kpm = 0;
        this.peakKpm = 0;
        this.headPats = 0;
        this.frisbeeThrows = 0;
        this._keyTimestamps.length = 0;
        this._keyHead = 0;
        this._dirty = true;
        this._persist(true);
      }
    }

    _restoreFromStorage() {
      try {
        if (!global.localStorage) return;
        var raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        var parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return;
        var today = getLocalDateKey();
        if (parsed.dateKey === today) {
          this.dateKey = today;
          this.todayKeystrokes = safeNonNegInt(parsed.todayKeystrokes, 0);
          this.peakKpm = safeNonNegInt(parsed.peakKpm, 0);
          this.headPats = safeNonNegInt(parsed.headPats, 0);
          this.frisbeeThrows = safeNonNegInt(parsed.frisbeeThrows, 0);
        } else {
          // New calendar day: reset cleanly
          this.dateKey = today;
          this._persist(true);
        }
      } catch (e) {
        // Sandboxed / disabled localStorage: run gracefully in memory
      }
    }

    _persist(force) {
      var now = performance.now();
      if (!force && (now - this._lastSaveMs) < 900) return;
      this._lastSaveMs = now;
      try {
        if (!global.localStorage) return;
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify({
          dateKey: this.dateKey,
          todayKeystrokes: this.todayKeystrokes,
          peakKpm: this.peakKpm,
          headPats: this.headPats,
          frisbeeThrows: this.frisbeeThrows
        }));
      } catch (e) {
        // Ignore storage quota / privacy errors
      }
    }

    _pruneAndComputeKpm(nowMs) {
      var cutoff = nowMs - KPM_WINDOW_MS;
      while (this._keyHead < this._keyTimestamps.length && this._keyTimestamps[this._keyHead] < cutoff) {
        this._keyHead++;
      }
      if (this._keyHead > 64) {
        this._keyTimestamps.splice(0, this._keyHead);
        this._keyHead = 0;
      }
      var count = this._keyTimestamps.length - this._keyHead;
      if (count <= 0) {
        this.kpm = 0;
        return 0;
      }
      // Effective elapsed window clamped to [2.5s, 10s] so first 1-2 keys don't spike artificially to 600 KPM
      var oldest = this._keyTimestamps[this._keyHead];
      var spanSec = clamp((nowMs - oldest) / 1000, 2.5, KPM_WINDOW_MS / 1000);
      var liveKpm = Math.round((count / spanSec) * 60);
      this.kpm = liveKpm;
      if (liveKpm > this.peakKpm) {
        this.peakKpm = liveKpm;
      }
      return liveKpm;
    }

    recordKeystroke(nowMs) {
      var now = nowMs !== undefined ? nowMs : performance.now();
      this._checkDayRollover();
      this.todayKeystrokes += 1;
      this._keyTimestamps.push(now);
      this._pruneAndComputeKpm(now);
      this._dirty = true;
      this._persist(false);
    }

    recordHeadPat(nowMs) {
      var now = nowMs !== undefined ? nowMs : performance.now();
      this._checkDayRollover();
      this.headPats += 1;
      this._dirty = true;
      this._persist(true);
      this.maybeNotifyNative(now, true);
    }

    recordFrisbeeThrow(nowMs) {
      var now = nowMs !== undefined ? nowMs : performance.now();
      this._checkDayRollover();
      this.frisbeeThrows += 1;
      this._dirty = true;
      this._persist(true);
      this.maybeNotifyNative(now, true);
    }

    update(nowMs) {
      var prevKpm = this.kpm;
      this._pruneAndComputeKpm(nowMs);
      if (this.kpm !== prevKpm) {
        this._dirty = true;
      }
      this.maybeNotifyNative(nowMs, false);
    }

    maybeNotifyNative(nowMs, urgent) {
      if (!this._dirty) return;
      var minGap = urgent ? 0 : NATIVE_STATS_THROTTLE_MS;
      if ((nowMs - this._lastNativeNotifyMs) < minGap) return;
      this._lastNativeNotifyMs = nowMs;
      this._dirty = false;
      this._persist(false);
      var snap = this.getStats();
      if (this.onNotifyNative) {
        this.onNotifyNative(snap);
      } else {
        try {
          if (
            global.webkit &&
            global.webkit.messageHandlers &&
            global.webkit.messageHandlers.potepup &&
            typeof global.webkit.messageHandlers.potepup.postMessage === "function"
          ) {
            global.webkit.messageHandlers.potepup.postMessage({
              type: "statsUpdated",
              todayKeystrokes: snap.todayKeystrokes,
              kpm: snap.kpm,
              peakKpm: snap.peakKpm,
              headPats: snap.headPats,
              frisbeeThrows: snap.frisbeeThrows,
              dateKey: snap.dateKey,
              stats: snap
            });
          }
        } catch (e) {
          // Ignore bridge errors
        }
      }
    }

    getStats() {
      this._checkDayRollover();
      return {
        todayKeystrokes: this.todayKeystrokes,
        kpm: this.kpm,
        peakKpm: this.peakKpm,
        headPats: this.headPats,
        frisbeeThrows: this.frisbeeThrows,
        dateKey: this.dateKey
      };
    }

    resetStats() {
      this.dateKey = getLocalDateKey();
      this.todayKeystrokes = 0;
      this.kpm = 0;
      this.peakKpm = 0;
      this.headPats = 0;
      this.frisbeeThrows = 0;
      this._keyTimestamps.length = 0;
      this._keyHead = 0;
      this._dirty = true;
      this._persist(true);
      this.maybeNotifyNative(performance.now(), true);
      return this.getStats();
    }

    loadStats(snapshot) {
      if (!snapshot || typeof snapshot !== "object") return this.getStats();
      var today = getLocalDateKey();
      var incomingDate = typeof snapshot.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(snapshot.dateKey)
        ? snapshot.dateKey
        : today;
      // Only restore counters if snapshot matches today (auto-rollover if stale day)
      if (incomingDate === today) {
        this.dateKey = today;
        if (snapshot.todayKeystrokes !== undefined) this.todayKeystrokes = safeNonNegInt(snapshot.todayKeystrokes, 0);
        if (snapshot.peakKpm !== undefined) this.peakKpm = safeNonNegInt(snapshot.peakKpm, 0);
        if (snapshot.headPats !== undefined) this.headPats = safeNonNegInt(snapshot.headPats, 0);
        if (snapshot.frisbeeThrows !== undefined) this.frisbeeThrows = safeNonNegInt(snapshot.frisbeeThrows, 0);
        if (snapshot.kpm !== undefined) this.kpm = safeNonNegInt(snapshot.kpm, 0);
      } else {
        this.dateKey = today;
        this.todayKeystrokes = 0;
        this.kpm = 0;
        this.peakKpm = 0;
        this.headPats = 0;
        this.frisbeeThrows = 0;
      }
      this._dirty = true;
      this._persist(true);
      this.maybeNotifyNative(performance.now(), true);
      return this.getStats();
    }
  }

  /* ============================================================================
   * Everyday Micro-Interaction & Mood State Machine
   * ============================================================================ */
  var VALID_MOOD_DEMOS = {
    auto: true,
    pet: true,
    yawn: true,
    nap: true,
    excited: true
  };

  class MoodEngine {
    constructor(opts) {
      this.onHeadPatTriggered = (opts && typeof opts.onHeadPatTriggered === "function") ? opts.onHeadPatTriggered : null;

      // Feature switches
      this.enableHeadPat = true;
      this.enableLiftReaction = true;
      this.enableIdleNap = true;
      this.idleNapSeconds = 120;
      this.enableFastTypingMood = true;

      // Demo override ('auto' | 'pet' | 'yawn' | 'nap' | 'excited')
      this.moodDemo = "auto";

      // Head-pat rub gesture detector
      this._patLastX = null;
      this._patLastY = null;
      this._patLastMs = -10000;
      this._patDir = 0;         // -1 or +1 horizontal stroke direction
      this._patAccumDx = 0;
      this._patReversals = 0;
      this._patFirstStrokeMs = -10000;
      this._patActiveUntilMs = -10000;
      this._patCountCooldownMs = -10000;

      // Idle yawn & nap progression
      this._yawnStartedMs = -10000;
      this._yawnDoneForIdle = false;
      this._isNapping = false;

      // Lift / drag elastic reaction state
      this.dragging = false;
      this._dragTargetRot = 0;
      this._dragTargetTx = 0;
      this._dragTargetTy = 0;
      this._dragRot = 0;
      this._dragTx = 0;
      this._dragTy = 0;
      this._dragStretch = 0;    // >0 lifted tall stretch, <0 landing squash
      this._landBounceTime = -1; // >=0 during landing elastic bounce

      // Smooth output mood intensities [0..1]
      this.petIntensity = 0;
      this.yawnIntensity = 0;
      this.napIntensity = 0;
      this.excitedIntensity = 0;
      this.moodPhase = 0;
      this.activeMood = "normal"; // 'normal' | 'pet' | 'yawn' | 'nap' | 'excited'

      // Preallocated output struct (zero GC)
      this.out = {
        activeMood: "normal",
        moodDemo: "auto",
        petIntensity: 0,
        yawnIntensity: 0,
        napIntensity: 0,
        excitedIntensity: 0,
        moodPhase: 0,
        dragging: false,
        dragTx: 0,
        dragTy: 0,
        dragRotDeg: 0,
        dragScaleX: 1,
        dragScaleY: 1
      };
    }

    setMoodDemo(mode) {
      var m = typeof mode === "string" ? mode.trim().toLowerCase() : "auto";
      if (!VALID_MOOD_DEMOS[m]) m = "auto";
      this.moodDemo = m;
      if (m === "auto") {
        this._isNapping = false;
        this._yawnStartedMs = -10000;
      }
      return this.moodDemo;
    }

    /**
     * Feed cursor movement (either normalized [-1, 1] or stage coordinates mapped near head).
     * Detects ~3 gentle horizontal strokes back-and-forth over the dog's head crown/cheeks.
     */
    onHeadHoverMove(hx, hy, nowMs) {
      if (!this.enableHeadPat) return false;
      var now = nowMs !== undefined ? nowMs : performance.now();

      // Normalized head-pat hotzone around the dog's crown/face: hx in [-0.36, 0.36], hy in [-0.36, 0.28]
      var inHeadZone = Math.abs(hx) <= 0.36 && hy >= -0.36 && hy <= 0.28;
      if (!inHeadZone) {
        if ((now - this._patLastMs) > 650) {
          this._patReversals = 0;
          this._patDir = 0;
          this._patAccumDx = 0;
        }
        this._patLastX = null;
        this._patLastY = null;
        return false;
      }

      if (this._patLastX === null || (now - this._patLastMs) > 750) {
        this._patLastX = hx;
        this._patLastY = hy;
        this._patLastMs = now;
        this._patDir = 0;
        this._patAccumDx = 0;
        this._patReversals = 0;
        this._patFirstStrokeMs = now;
        return false;
      }

      var dx = hx - this._patLastX;
      var dy = hy - this._patLastY;
      this._patLastX = hx;
      this._patLastY = hy;
      this._patLastMs = now;

      // Ignore tiny jitter or mostly-vertical jumps
      if (Math.abs(dx) < 0.008 || Math.abs(dy) > Math.abs(dx) * 2.2) {
        return false;
      }

      var dir = dx > 0 ? 1 : -1;
      if (this._patDir === 0) {
        this._patDir = dir;
        this._patAccumDx = Math.abs(dx);
        this._patFirstStrokeMs = now;
      } else if (dir === this._patDir) {
        this._patAccumDx += Math.abs(dx);
      } else {
        // Direction reversed! Count as a valid rub stroke if previous stroke had real travel (>= 0.045)
        if (this._patAccumDx >= 0.045) {
          this._patReversals += 1;
          this._patDir = dir;
          this._patAccumDx = Math.abs(dx);
        }
      }

      // Reset stale gesture window > 2.2s
      if ((now - this._patFirstStrokeMs) > 2200 && this._patReversals < 3) {
        this._patReversals = 1;
        this._patFirstStrokeMs = now;
      }

      // ~3 back-and-forth rubs trigger happy head-pat!
      if (this._patReversals >= 3 || (now < this._patActiveUntilMs && this._patReversals >= 1)) {
        this.wakeUp();
        this._patActiveUntilMs = now + 2400;
        this._patReversals = 1;
        this._patFirstStrokeMs = now;
        if ((now - this._patCountCooldownMs) >= 3200) {
          this._patCountCooldownMs = now;
          if (this.onHeadPatTriggered) {
            this.onHeadPatTriggered(now);
          }
          return true;
        }
      }
      return false;
    }

    triggerHeadPat(nowMs, countStat) {
      var now = nowMs !== undefined ? nowMs : performance.now();
      this.wakeUp();
      this._patActiveUntilMs = now + 2600;
      if (countStat !== false && (now - this._patCountCooldownMs) >= 1200) {
        this._patCountCooldownMs = now;
        if (this.onHeadPatTriggered) {
          this.onHeadPatTriggered(now);
        }
      }
    }

    setDragging(active, vx, vy) {
      var next = !!active;
      var wasDragging = this.dragging;
      this.dragging = next;

      if (!this.enableLiftReaction) {
        this._dragTargetRot = 0;
        this._dragTargetTx = 0;
        this._dragTargetTy = 0;
        return;
      }

      if (next) {
        this.wakeUp();
        this._landBounceTime = -1;
        var nvx = Number.isFinite(Number(vx)) ? Number(vx) : 0;
        var nvy = Number.isFinite(Number(vy)) ? Number(vy) : 0;
        // Soft velocity-driven pendulum sway (bounded so dog never clips viewport)
        this._dragTargetRot = clamp(-nvx * 0.016, -9.5, 9.5);
        this._dragTargetTx = clamp(-nvx * 0.012, -10.0, 10.0);
        this._dragTargetTy = clamp(-4.5 - nvy * 0.006, -9.0, 4.0);
      } else if (wasDragging) {
        // Released! Trigger cute Q-bouncy landing squash & settle
        this._dragTargetRot = 0;
        this._dragTargetTx = 0;
        this._dragTargetTy = 0;
        this._landBounceTime = 0;
      }
    }

    wakeUp() {
      this._isNapping = false;
      this._yawnStartedMs = -10000;
      this._yawnDoneForIdle = false;
    }

    hasActiveVisuals() {
      return (
        this.moodDemo !== "auto" ||
        this.petIntensity > 0.015 ||
        this.yawnIntensity > 0.015 ||
        this.napIntensity > 0.015 ||
        this.excitedIntensity > 0.015 ||
        this.dragging ||
        this._landBounceTime >= 0
      );
    }

    update(dt, nowMs, ctx) {
      var idleSec = ctx && typeof ctx.idleSec === "number" ? ctx.idleSec : 0;
      var kpmSmoothed = ctx && typeof ctx.kpmSmoothed === "number" ? ctx.kpmSmoothed : 0;
      var liveKpm = ctx && typeof ctx.liveKpm === "number" ? ctx.liveKpm : 0;
      var reducedMotion = !!(ctx && ctx.reducedMotion);

      this.moodPhase += dt * Math.PI * 2 * 0.65;

      var targetPet = 0;
      var targetYawn = 0;
      var targetNap = 0;
      var targetExcited = 0;

      if (this.moodDemo !== "auto") {
        if (this.moodDemo === "pet") targetPet = 1.0;
        else if (this.moodDemo === "yawn") targetYawn = 1.0;
        else if (this.moodDemo === "nap") targetNap = 1.0;
        else if (this.moodDemo === "excited") targetExcited = 1.0;
      } else {
        // 1) Head-pat active window
        if (this.enableHeadPat && nowMs < this._patActiveUntilMs) {
          targetPet = 1.0;
        }

        // 2) Fast typing excited mood (only when not being patted)
        if (targetPet < 0.1 && this.enableFastTypingMood) {
          if (kpmSmoothed >= 0.62 || liveKpm >= 170) {
            targetExcited = clamp((Math.max(kpmSmoothed, liveKpm / 260) - 0.56) / 0.36, 0.35, 1.0);
          }
        }

        // 3) Idle Yawn -> Nap progression
        if (targetPet < 0.1 && targetExcited < 0.1 && this.enableIdleNap && !this.dragging) {
          var napThresh = clamp(Number(this.idleNapSeconds) || 120, 10, 3600);
          var yawnThresh = Math.max(4, napThresh - 6.5);

          if (idleSec >= napThresh) {
            this._isNapping = true;
            targetNap = 1.0;
            targetYawn = 0;
          } else if (idleSec >= yawnThresh) {
            if (!this._yawnDoneForIdle && this._yawnStartedMs < 0) {
              this._yawnStartedMs = nowMs;
            }
            if (this._yawnStartedMs >= 0) {
              var yElapsed = (nowMs - this._yawnStartedMs) / 1000;
              if (yElapsed < 3.2) {
                // Smooth bell curve yawn: ramp up 0.65s -> hold ~1.6s -> close 0.95s
                if (yElapsed < 0.65) {
                  targetYawn = Math.sin((yElapsed / 0.65) * (Math.PI * 0.5));
                } else if (yElapsed < 2.25) {
                  targetYawn = 1.0;
                } else {
                  targetYawn = Math.cos(((yElapsed - 2.25) / 0.95) * (Math.PI * 0.5));
                }
              } else {
                this._yawnStartedMs = -10000;
                this._yawnDoneForIdle = true;
              }
            }
          } else {
            this._isNapping = false;
            this._yawnStartedMs = -10000;
            this._yawnDoneForIdle = false;
          }
        } else if (idleSec < 1.5) {
          this._isNapping = false;
          this._yawnStartedMs = -10000;
          this._yawnDoneForIdle = false;
        }
      }

      // Smooth transitions
      this.petIntensity = dampTau(this.petIntensity, targetPet, targetPet > this.petIntensity ? 0.10 : 0.24, dt);
      this.yawnIntensity = dampTau(this.yawnIntensity, targetYawn, targetYawn > this.yawnIntensity ? 0.16 : 0.18, dt);
      this.napIntensity = dampTau(this.napIntensity, targetNap, targetNap > this.napIntensity ? 0.38 : 0.14, dt);
      this.excitedIntensity = dampTau(this.excitedIntensity, targetExcited, targetExcited > this.excitedIntensity ? 0.16 : 0.35, dt);

      if (this.petIntensity < 0.005) this.petIntensity = 0;
      if (this.yawnIntensity < 0.005) this.yawnIntensity = 0;
      if (this.napIntensity < 0.005) this.napIntensity = 0;
      if (this.excitedIntensity < 0.005) this.excitedIntensity = 0;

      // Determine dominant active mood label
      if (this.petIntensity >= 0.25) this.activeMood = "pet";
      else if (this.napIntensity >= 0.25) this.activeMood = "nap";
      else if (this.yawnIntensity >= 0.25) this.activeMood = "yawn";
      else if (this.excitedIntensity >= 0.25) this.activeMood = "excited";
      else this.activeMood = "normal";

      // Lift/drag elastic sway + Q-bouncy landing
      var motionScale = reducedMotion ? 0.30 : 1.0;
      if (this.enableLiftReaction && this.dragging) {
        this._dragRot = dampTau(this._dragRot, this._dragTargetRot * motionScale, 0.08, dt);
        this._dragTx = dampTau(this._dragTx, this._dragTargetTx * motionScale, 0.08, dt);
        this._dragTy = dampTau(this._dragTy, this._dragTargetTy * motionScale, 0.08, dt);
        this._dragStretch = dampTau(this._dragStretch, 1.0 * motionScale, 0.09, dt);
        // Decay velocity target gently if user holds mouse still while dragging
        this._dragTargetRot = dampTau(this._dragTargetRot, 0, 0.18, dt);
        this._dragTargetTx = dampTau(this._dragTargetTx, 0, 0.18, dt);
        this._dragTargetTy = dampTau(this._dragTargetTy, -4.0, 0.18, dt);
      } else {
        this._dragRot = dampTau(this._dragRot, 0, 0.10, dt);
        this._dragTx = dampTau(this._dragTx, 0, 0.10, dt);
        this._dragTy = dampTau(this._dragTy, 0, 0.10, dt);
        if (this._landBounceTime >= 0) {
          this._landBounceTime += dt;
          if (this._landBounceTime >= 0.48) {
            this._landBounceTime = -1;
            this._dragStretch = 0;
          } else {
            // Damped elastic landing squash-stretch wave (starts with squash < 0 then rebounds)
            var lt = this._landBounceTime;
            this._dragStretch = -Math.sin(lt * 22.0) * Math.exp(-lt * 8.2) * 1.15 * motionScale;
          }
        } else {
          this._dragStretch = dampTau(this._dragStretch, 0, 0.09, dt);
        }
      }

      if (Math.abs(this._dragRot) < 0.01) this._dragRot = 0;
      if (Math.abs(this._dragTx) < 0.01) this._dragTx = 0;
      if (Math.abs(this._dragTy) < 0.01) this._dragTy = 0;
      if (Math.abs(this._dragStretch) < 0.002) this._dragStretch = 0;

      var sx = 1.0 - this._dragStretch * 0.042;
      var sy = 1.0 + this._dragStretch * 0.056;
      var landDropY = this._dragStretch < 0 ? (-this._dragStretch * 5.2) : 0;

      var o = this.out;
      o.activeMood = this.activeMood;
      o.moodDemo = this.moodDemo;
      o.petIntensity = this.petIntensity;
      o.yawnIntensity = this.yawnIntensity;
      o.napIntensity = this.napIntensity;
      o.excitedIntensity = this.excitedIntensity;
      o.moodPhase = this.moodPhase;
      o.dragging = this.dragging;
      o.dragTx = this._dragTx;
      o.dragTy = this._dragTy + landDropY;
      o.dragRotDeg = this._dragRot;
      o.dragScaleX = sx;
      o.dragScaleY = sy;
      return o;
    }
  }

  global.PotePup = global.PotePup || {};
  global.PotePup.StatsTracker = StatsTracker;
  global.PotePup.MoodEngine = MoodEngine;
})(window);
