/* PotePup V2 Interaction State Machine, C1 Critically Damped Paw & Head Kinematics,
 * Typing Head Stabilization, Overdamped Plush Ear Physics, Silky Mouse Glide,
 * Optional Soft Key Sound & Zero-GC Hot Loop
 */
(function (global) {
  "use strict";

  var LEFT_KEYS = new Set([
    "Escape", "Backquote", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5",
    "Tab", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT",
    "CapsLock", "KeyA", "KeyS", "KeyD", "KeyF", "KeyG",
    "ShiftLeft", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB",
    "ControlLeft", "AltLeft", "MetaLeft", "OSLeft",
    "F1", "F2", "F3", "F4", "F5"
  ]);

  var RIGHT_KEYS = new Set([
    "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal", "Backspace", "Delete",
    "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight", "Backslash",
    "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote", "Enter", "NumpadEnter",
    "KeyN", "KeyM", "Comma", "Period", "Slash", "ShiftRight",
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
    "ControlRight", "AltRight", "MetaRight", "OSRight", "ContextMenu",
    "Numpad0", "Numpad1", "Numpad2", "Numpad3", "Numpad4",
    "Numpad5", "Numpad6", "Numpad7", "Numpad8", "Numpad9",
    "F6", "F7", "F8", "F9", "F10", "F11", "F12"
  ]);

  var DEMO_TYPING_SEQ = [
    { z: "left", c: "KeyW" }, { z: "right", c: "KeyO" },
    { z: "left", c: "KeyA" }, { z: "right", c: "KeyK" },
    { z: "left", c: "KeyS" }, { z: "right", c: "KeyJ" },
    { z: "space", c: "Space" }, { z: "left", c: "KeyQ" },
    { z: "right", c: "KeyP" }, { z: "left", c: "KeyD" },
    { z: "right", c: "KeyL" }, { z: "right", c: "Enter" }
  ];
  var DEMO_LEFT_IDS = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "ShiftLeft", "Space"];

  var DEFAULT_EYE_SCALE = 1.28;
  var MIN_EYE_SCALE = 0.75;
  var MAX_EYE_SCALE = 1.65;
  var INV_E = 1.0 / Math.E;
  var EAR_VEL_DEADZONE = 4.5; // deg/s deadzone: tiny micro-drift never perturbs plush ears
  var SCALE_SMOOTH_TAU = 0.022; // 22ms pure-GPU scale3d interpolation in rAF

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function parseEyeScale(raw, fallback) {
    if (raw === undefined || raw === null) return fallback;
    if (typeof raw === "string" && raw.trim() === "") return fallback;
    var n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.round(clamp(n, MIN_EYE_SCALE, MAX_EYE_SCALE) * 1000) / 1000;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function dampTau(cur, target, tau, dt) {
    if (dt <= 0) return cur;
    if (tau <= 0.0005) return target;
    return cur + (target - cur) * (1.0 - Math.exp(-dt / tau));
  }

  function applyDeadzone(v, dz) {
    var av = Math.abs(v);
    if (av <= 1e-5) return 0.0;
    // C-infinity smooth rational deadzone: eliminates derivative corner blips in ear drive!
    var v2 = av * av;
    var dz2 = dz * dz;
    var gain = v2 / (v2 + dz2);
    return v * gain;
  }

  /**
   * Exact analytical critically damped 2nd-order spring (zeta = 1.0, C1 velocity continuous).
   * Guarantees zero overshoot, unconditional stability at any dt, and optional max speed clamp.
   * Mutates spring object `{ x, v }` in-place (zero allocation).
   */
  function stepCriticalSpring(sp, target, omega, dt, maxSpeed) {
    if (dt <= 0) return sp.x;
    var d = sp.x - target;
    var v = sp.v;
    if (Math.abs(d) < 1e-6 && Math.abs(v) < 1e-5) {
      sp.x = target;
      sp.v = 0;
      return target;
    }
    var e = Math.exp(-omega * dt);
    var c = v + omega * d;
    var nextX = target + (d + c * dt) * e;
    var nextV = (v - omega * c * dt) * e;
    if (maxSpeed > 0) {
      var stepMax = maxSpeed * dt;
      var delta = nextX - sp.x;
      if (delta > stepMax) {
        nextX = sp.x + stepMax;
        nextV = maxSpeed;
      } else if (delta < -stepMax) {
        nextX = sp.x - stepMax;
        nextV = -maxSpeed;
      } else if (nextV > maxSpeed) {
        nextV = maxSpeed;
      } else if (nextV < -maxSpeed) {
        nextV = -maxSpeed;
      }
    }
    sp.x = nextX;
    sp.v = nextV;
    return nextX;
  }

  /**
   * Exact analytical critically damped / overdamped 2nd-order spring (zeta >= 0.98) for plush ears.
   * Zero ringing, zero high-frequency resonance, unconditionally stable for all dt.
   */
  function stepOverdampedSpring(sp, target, omega, zeta, dt) {
    if (dt <= 0) return sp.x;
    var z = zeta < 0.98 ? 0.98 : zeta;
    var d = sp.x - target;
    var v = sp.v;
    if (Math.abs(d) < 1e-6 && Math.abs(v) < 1e-5) {
      sp.x = target;
      sp.v = 0;
      return target;
    }
    if (z <= 1.001) {
      var e = Math.exp(-omega * dt);
      var c = v + omega * d;
      sp.x = target + (d + c * dt) * e;
      sp.v = (v - omega * c * dt) * e;
      return sp.x;
    }
    var disc = Math.sqrt(z * z - 1.0);
    var r1 = -omega * (z - disc);
    var r2 = -omega * (z + disc);
    var invDiff = 1.0 / (r1 - r2);
    var c1 = (v - r2 * d) * invDiff;
    var c2 = d - c1;
    var e1 = Math.exp(r1 * dt);
    var e2 = Math.exp(r2 * dt);
    sp.x = target + c1 * e1 + c2 * e2;
    sp.v = c1 * r1 * e1 + c2 * r2 * e2;
    return sp.x;
  }

  function responseCurve(v) {
    var av = Math.abs(v);
    if (av < 1e-4) return 0;
    return (v < 0 ? -1 : 1) * Math.pow(clamp(av, 0, 1), 0.78);
  }

  function normalizeMouseButton(button) {
    if (button === 2 || button === "right") return "right";
    if (button === 1 || button === "middle") return "middle";
    return "left";
  }

  /* Lightweight zero-dependency WebAudio gentle tactile click synthesizer */
  class SoftAudio {
    constructor() {
      this.enabled = false;
      this.ctx = null;
    }

    _ensureCtx() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        var Ctor = global.AudioContext || global.webkitAudioContext;
        if (!Ctor) return null;
        try {
          this.ctx = new Ctor();
        } catch (e) {
          return null;
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(function () {});
      }
      return this.ctx;
    }

    playKey(isSpace) {
      var ctx = this._ensureCtx();
      if (!ctx) return;
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "triangle";
      var baseFreq = isSpace ? 210 : 320 + Math.random() * 65;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, t + 0.045);
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.055);
    }

    playMouseClick() {
      var ctx = this._ensureCtx();
      if (!ctx) return;
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.032);
      gain.gain.setValueAtTime(0.045, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.036);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.04);
    }
  }

  class PetController {
    constructor(opts) {
      this.engine = opts.engine;
      this.peripherals = opts.peripherals;
      this.scaleBox = opts.scaleBox || null;
      this.frisbee = opts.frisbee || null;
      this.isNative = !!(opts && opts.isNative);
      this.usesNativeEnvelope = this.isNative;
      this.dogWrap = document.getElementById("pet-dog-wrap") || null;
      this._lastDragCss = "";
      this._wasFrisbeeActive = false;

      var AudioCtor = global.PotePup && global.PotePup.MechAudioEngine;
      this.audio = AudioCtor ? new AudioCtor() : new SoftAudio();

      var StatsCtor = global.PotePup && global.PotePup.StatsTracker;
      var MoodCtor = global.PotePup && global.PotePup.MoodEngine;
      this.stats = StatsCtor ? new StatsCtor() : null;
      var selfCtrl = this;
      this.mood = MoodCtor
        ? new MoodCtor({
            onHeadPatTriggered: function (ts) {
              if (selfCtrl.stats) selfCtrl.stats.recordHeadPat(ts);
            }
          })
        : null;

      this.demoMode = "live"; // 'live' | 'typing' | 'mouse'
      this.zeroDeform = false;
      this.options = {
        showBubbles: true,
        mouseClickBubbles: true,
        scale: 1.0,
        eyeScale: parseEyeScale(opts && opts.initialEyeScale, DEFAULT_EYE_SCALE),
        clickThrough: false,
        idleAutoPant: true,
        showPeripherals: true,
        soundEnabled: false,
        soundProfile: "off",
        soundVolume: 0.65,
        horizontalFlip: false,
        stickerOutline: false,
        greenScreen: false,
        kbTheme: "cream",
        rgbMode: "off",
        accessory: "none",
        enableHeadPat: true,
        enableLiftReaction: true,
        enableIdleNap: true,
        idleNapSeconds: 120,
        enableFastTypingMood: true,
        reducedMotion: false,
        musicPlaying: !!(opts && opts.initialMusicPlaying)
      };

      // Pure-GPU scale3d smooth zoom state (zero CSS transition fighting, zero canvas resize!)
      // In native fixed 540x472 (1.5x) envelope mode, visualRatio = scale / 1.5 (150%->1.0, 100%->0.6667, 75%->0.50).
      // Preserve any pre-paint visualRatio already applied by WKUserScript at document end to prevent cold-start jump.
      var initialRatio = this.isNative ? (1.0 / 1.5) : 1.0;
      if (this.scaleBox && this.scaleBox.dataset && this.scaleBox.dataset.ppFallbackScale === "1") {
        var preMatch = /scale3d\(\s*([0-9.]+)/.exec(this.scaleBox.style.transform || "");
        if (preMatch) {
          var parsedPre = Number(preMatch[1]);
          if (Number.isFinite(parsedPre) && parsedPre >= 0.1 && parsedPre <= 1.0) {
            initialRatio = parsedPre;
            this.options.scale = clamp(Math.round(parsedPre * 1.5 * 1000) / 1000, 0.5, 1.5);
          }
        }
      }
      this.targetScale = this.options.scale;
      this.renderScale = this.options.scale;
      this.targetVisualRatio = initialRatio;
      this.renderVisualRatio = initialRatio;
      this._lastScaleCss = "";

      // Retro headphones & music rhythm state (~114 BPM smooth groove)
      this.musicPlaying = this.options.musicPlaying;
      this.musicIntensity = this.musicPlaying ? 1.0 : 0.0;
      this.musicPhase = 0.0;
      this.musicBeat = 0.0;

      // Relative normalized pointer coords [-1.0, +1.0] (right +nx, down +ny)
      this.pointerNX = 0.0;
      this.pointerNY = 0.0;
      this.prevPointerNX = 0.0;
      this.prevPointerNY = 0.0;

      // C1 Critically-Damped 2nd-Order Head & Eye Springs
      this.yawSp = { x: 0, v: 0 };
      this.pitchSp = { x: 0, v: 0 };
      this.rollSp = { x: 0, v: 0 };
      this.typingBowSp = { x: 0, v: 0 };
      this.eyeXSp = { x: 0, v: 0 };
      this.eyeYSp = { x: 0, v: 0 };

      // Legacy scalar mirrors for external compatibility
      this.yawDeg = 0;
      this.pitchDeg = 0;
      this.rollDeg = 0;
      this.typingBow = 0;
      this.eyeGazeX = 0;
      this.eyeGazeY = 0;

      // Two-stage low-pass filtered head signals for plush ear drive (cuts all >2.5Hz)
      this.lpfYawVel1 = 0;
      this.lpfYawVel2 = 0;
      this.lpfPitchVel1 = 0;
      this.lpfPitchVel2 = 0;
      this.lpfEarRoll1 = 0;
      this.lpfEarRoll2 = 0;
      this.lpfEarPitch1 = 0;
      this.lpfEarPitch2 = 0;
      this.lpfEarYaw1 = 0;
      this.lpfEarYaw2 = 0;

      // Typing Head Kinematics (lively cross-zone sway + 2.5D bow + smooth ~1.5Hz typing groove)
      this.lastKeyPressMs = -10000;
      this.lastStrongMouseMs = -10000;
      this.lastInteractionMs = performance.now();
      this.activeKeyFocus = null;
      this.typingCentroidX = 352;
      this.typingCentroidY = 352;
      this.typingHandAltScore = 0; // 0 = single-side typing, 1 = continuous two-hand alternating typing
      this.typingGroovePhase = 0;
      this.lastTypingHand = null;
      this.lastTypingHandMs = -10000;
      this.pressedKeys = new Set();
      this.pressedMouseButtons = new Set();

      // Overdamped / critically damped soft plush ear springs (2 axes per ear, zero keystroke kicks!)
      this.leftEarX = { x: 0, v: 0 };
      this.leftEarY = { x: 0, v: 0 };
      this.rightEarX = { x: 0, v: 0 };
      this.rightEarY = { x: 0, v: 0 };
      this.earTwitchTimer = 4.6;
      this.earTwitchPhase = -1;
      this.earSweepDeg = 0;

      // Continuous oscillators
      this.breathPhase = 0;
      this.tonguePhase = 0;
      this.tailPhase = 0;

      // Mouth state machine ('closed' | 'slight' | 'panting')
      this.mouthState = "closed";
      this.mouthOverride = "auto"; // 'auto' | 'closed' | 'slight' | 'panting'
      this.mouthOpen = 0.0;
      this.tongueExt = 0.0;
      this.idlePantTimer = 11.5;
      this.idlePantRemaining = 0;

      // Natural 135ms blink scheduler
      this.blinkTimer = 3.0;
      this.blinkProgress = -1;
      this.blinkAmount = 0;

      // KPM excitement smoothing (index-based queue to avoid per-frame shift GC)
      this.recentKeys = [];
      this.recentKeysHead = 0;
      this.kpmSmoothed = 0;

      // Dual-mode hand state + 2nd-order silky mouse glide springs
      this.rightHandMode = "keyboard"; // 'keyboard' | 'mouse'
      this.lastRightKeyMs = -10000;
      this.mouseMoveSamples = [];
      this.mouseMoveHead = 0;
      this.mouseTrackTargetX = 0;
      this.mouseTrackTargetY = 0;
      this.mouseSpringX = { x: 0, v: 0 };
      this.mouseSpringY = { x: 0, v: 0 };
      this.mouseClickTap = 0;
      this.mouseClickBtn = "left";
      this.mouseLean = 0;
      this.altSpaceHand = "left";
      this._wasFarOnMouse = false;

      // Stage-space C1 2nd-order critically damped kinematic paw trackers
      var anc = this.engine.preset.anchors;
      var mOff = this.engine.preset.proportions && this.engine.preset.proportions.mouseOffset;
      if (this.peripherals && typeof this.peripherals.setMouseBaseOffset === "function") {
        this.peripherals.setMouseBaseOffset(mOff ? mOff.x : 0, mOff ? mOff.y : 0);
      }
      this.nearPaw = {
        xSp: { x: anc.nearRestStage.x, v: 0 },
        ySp: { x: anc.nearRestStage.y, v: 0 },
        hopSp: { x: 0, v: 0 }, // vertical C1 lift/bounce offset (positive = up)
        x: anc.nearRestStage.x,
        y: anc.nearRestStage.y,
        targetX: anc.nearRestStage.x,
        targetY: anc.nearRestStage.y,
        hopOmega: 36.0,
        tapDip: 0,
        lift: 0,
        press: 0,
        dwell: 0,
        activeKeyCode: null
      };
      this.farPaw = {
        xSp: { x: anc.farRestStage.x, v: 0 },
        ySp: { x: anc.farRestStage.y, v: 0 },
        hopSp: { x: 0, v: 0 },
        x: anc.farRestStage.x,
        y: anc.farRestStage.y,
        targetX: anc.farRestStage.x,
        targetY: anc.farRestStage.y,
        hopOmega: 36.0,
        tapDip: 0,
        lift: 0,
        press: 0,
        dwell: 0,
        activeKeyCode: null
      };

      // Demo choreography timers (for preview mode)
      this.demoTime = 0;
      this.nextDemoKeyAt = 0;
      this.demoStep = 0;

      // FPS ring buffer (fixed length 40, zero shift/GC)
      this.frameTimes = new Float64Array(40);
      this.frameTimeCount = 0;
      this.frameTimeIdx = 0;
      this.frameTimeSum = 0;
      this.fps = 60;
      this.isIdleThrottled = false;
      this.lastTimestamp = 0;
      this.lastRenderedTs = 0;
      this.rafId = 0;
      this.lastState = null;

      // Preallocated scratch objects for zero-GC hot loop
      this._mousePt = { x: 0, y: 0 };
      this._keyFocusScratch = { x: 355, y: 355, code: "" };
      this._stateObj = {
        zeroDeform: false,
        yawDeg: 0,
        pitchDeg: 0,
        rollDeg: 0,
        typingBow: 0,
        earRollSmooth: 0,
        earPitchDownSmooth: 0,
        earYawNSmooth: 0,
        eyeGazeX: 0,
        eyeGazeY: 0,
        eyeScale: this.options.eyeScale,
        musicPlaying: this.musicPlaying,
        musicIntensity: this.musicIntensity,
        musicPhase: 0,
        musicBeat: 0,
        leftEarX: 0,
        leftEarY: 0,
        rightEarX: 0,
        rightEarY: 0,
        earTwitchDeg: 0,
        earSweepDeg: 0,
        breathVal: 0,
        mouthOpen: 0,
        tongueExt: 0,
        tonguePantPx: 0,
        tonguePantScale: 0,
        blinkAmount: 0,
        nearPawX: anc.nearRestStage.x,
        nearPawY: anc.nearRestStage.y,
        nearPawLift: 0,
        nearPawPress: 0,
        farPawX: anc.farRestStage.x,
        farPawY: anc.farRestStage.y,
        farPawLift: 0,
        farPawPress: 0,
        bodyLeanX: 0,
        bodyLeanY: 0,
        mouseLeanX: 0,
        tailPhase: 0,
        tailAmpDeg: 0,
        rightHandMode: "keyboard",
        mouseNudgeX: 0,
        mouseNudgeY: 0,
        typingGazeWeight: 0,
        accessory: "none",
        horizontalFlip: false,
        petIntensity: 0,
        yawnIntensity: 0,
        napIntensity: 0,
        excitedIntensity: 0,
        moodPhase: 0
      };

      this._bindPeripheralClicks();
    }

    attachFrisbee(frisbee) {
      this.frisbee = frisbee || null;
      if (this.frisbee && this.engine && this.engine.preset) {
        this.frisbee.setBreed(this.engine.preset.id);
      }
    }

    _bindPeripheralClicks() {
      var self = this;
      this.peripherals.onKeyClick = function (keyObj) {
        self.onKeyDown(keyObj.code, keyObj.label);
        global.setTimeout(function () {
          self.onKeyUp(keyObj.code);
        }, 120);
      };
      this.peripherals.onMouseClick = function (btn) {
        self.onMouseDown(btn);
        global.setTimeout(function () {
          self.onMouseUp(btn);
        }, 120);
      };
    }

    _touchActive(nowMs) {
      this.lastInteractionMs = nowMs || performance.now();
    }

    /* =========================================================================
     * Standard Bridge Input Handlers
     * ========================================================================= */
    onKeyDown(code, label) {
      if (code === undefined || code === null || code === "") return;
      var now = performance.now();
      this._touchActive(now);
      if (this.mood) this.mood.wakeUp();
      if (this.stats) this.stats.recordKeystroke(now);

      var strCode = String(code);
      this.pressedKeys.add(strCode);

      if (strCode === "Space" || strCode === " ") {
        var spaceHand = this.rightHandMode === "mouse" ? "left" : this.altSpaceHand;
        this.altSpaceHand = this.altSpaceHand === "left" ? "right" : "left";
        this._triggerPawTap("space", "Space", now, spaceHand, {
          label: label,
          hold: true
        });
        return;
      }

      if (LEFT_KEYS.has(strCode)) {
        this._triggerPawTap("left", strCode, now, "left", {
          label: label,
          hold: true
        });
      } else if (RIGHT_KEYS.has(strCode)) {
        this.lastRightKeyMs = now;
        this.rightHandMode = "keyboard";
        this._triggerPawTap("right", strCode, now, "right", {
          label: label,
          hold: true
        });
      } else {
        var resolved = this.peripherals.resolveKey(strCode);
        var fallbackHand = resolved
          ? (resolved.key.hand === "right" ? "right" : "left")
          : (this.rightHandMode === "mouse" ? "left" : "right");
        if (fallbackHand === "right") {
          this.lastRightKeyMs = now;
          this.rightHandMode = "keyboard";
        }
        this._triggerPawTap(fallbackHand, strCode, now, fallbackHand, {
          label: label,
          hold: true
        });
      }
    }

    onKeyUp(code) {
      if (code === undefined || code === null || code === "") return;
      var strCode = String(code);
      this.pressedKeys.delete(strCode);
      this.peripherals.releaseKey(strCode);
      if (this.audio && typeof this.audio.playKeyUp === "function") {
        this.audio.playKeyUp(strCode);
      }
    }

    /**
     * Normalized relative cursor update:
     * nx in [-1.0, +1.0] (right positive), ny in [-1.0, +1.0] (down positive),
     * centered on head gaze anchor (0.56, 0.28).
     */
    onMouseMove(nx, ny) {
      var xNum = Number(nx);
      var yNum = Number(ny);
      if (!Number.isFinite(xNum) || !Number.isFinite(yNum)) return;

      var clampedX = clamp(xNum, -1.0, 1.0);
      var clampedY = clamp(yNum, -1.0, 1.0);
      var now = performance.now();

      var delta = Math.hypot(clampedX - this.prevPointerNX, clampedY - this.prevPointerNY);
      this.prevPointerNX = clampedX;
      this.prevPointerNY = clampedY;
      this.pointerNX = clampedX;
      this.pointerNY = clampedY;

      if (delta >= 0.002) {
        this._touchActive(now);
      }
      if (delta >= 0.04 && this.mood) {
        this.mood.wakeUp();
      }
      if (this.mood && this.demoMode === "live") {
        var patX = this.options.horizontalFlip ? -clampedX : clampedX;
        this.mood.onHeadHoverMove(patX, clampedY, now);
      }

      // Accumulate 150ms normalized travel for right-hand mouse takeover & typing override
      this.mouseMoveSamples.push({ t: now, d: delta });
      var cutoff = now - 150;
      while (this.mouseMoveHead < this.mouseMoveSamples.length && this.mouseMoveSamples[this.mouseMoveHead].t < cutoff) {
        this.mouseMoveHead++;
      }
      if (this.mouseMoveHead > 32) {
        this.mouseMoveSamples.splice(0, this.mouseMoveHead);
        this.mouseMoveHead = 0;
      }
      var sum = 0;
      for (var i = this.mouseMoveHead; i < this.mouseMoveSamples.length; i++) {
        sum += this.mouseMoveSamples[i].d;
      }

      // 0.042 normalized travel (~15-25px) switches right paw briskly to mouse outside 130ms right-key guard
      if (sum >= 0.042 && (now - this.lastRightKeyMs) >= 130) {
        this.rightHandMode = "mouse";
      }
      if (sum >= 0.065) {
        this.lastStrongMouseMs = now;
      }

      // Smooth wireless mouse glide target (bounded so Jack Russell leg length ratio stays <= 1.28!)
      this.mouseTrackTargetX = clamp(clampedX * 4.2, -4.4, 4.0);
      this.mouseTrackTargetY = clamp(clampedY * 3.1, -3.2, 3.2);
    }

    onMouseDown(button) {
      var btn = normalizeMouseButton(button);
      var now = performance.now();
      this._touchActive(now);
      this.lastStrongMouseMs = now;

      this.pressedMouseButtons.add(btn);
      if (this.mood) this.mood.wakeUp();
      this.rightHandMode = "mouse";
      this.mouseClickBtn = btn;
      this.mouseClickTap = 1.0;

      this.peripherals.triggerMouseDown(btn, { spawnBubble: this.options.mouseClickBubbles });
      // Crisp micro-press impulse on right paw (zero ear impulse kick!)
      this.farPaw.tapDip = 2.4;
      this.audio.playMouseClick(btn);
    }

    onMouseUp(button) {
      var btn = normalizeMouseButton(button);
      this.pressedMouseButtons.delete(btn);
      this.peripherals.triggerMouseUp(btn);
    }

    /** Hot-switch breed WITHOUT resetting active key/mouse state */
    setBreed(breedId) {
      var breeds = global.PotePup.BREEDS;
      if (!breedId || !breeds[breedId]) return this.engine.preset.id;
      this._touchActive(performance.now());
      this.engine.setBreed(breedId);
      if (this.frisbee && typeof this.frisbee.setBreed === "function") {
        this.frisbee.setBreed(breedId);
      }
      var anc = this.engine.preset.anchors;
      var mOff = this.engine.preset.proportions && this.engine.preset.proportions.mouseOffset;
      if (this.peripherals && typeof this.peripherals.setMouseBaseOffset === "function") {
        this.peripherals.setMouseBaseOffset(mOff ? mOff.x : 0, mOff ? mOff.y : 0);
      }
      if (this.nearPaw.dwell <= 0) {
        this.nearPaw.xSp.x = anc.nearRestStage.x;
        this.nearPaw.ySp.x = anc.nearRestStage.y;
        this.nearPaw.xSp.v = 0;
        this.nearPaw.ySp.v = 0;
        this.nearPaw.x = anc.nearRestStage.x;
        this.nearPaw.y = anc.nearRestStage.y;
      }
      if (this.farPaw.dwell <= 0 && this.rightHandMode !== "mouse") {
        this.farPaw.xSp.x = anc.farRestStage.x;
        this.farPaw.ySp.x = anc.farRestStage.y;
        this.farPaw.xSp.v = 0;
        this.farPaw.ySp.v = 0;
        this.farPaw.x = anc.farRestStage.x;
        this.farPaw.y = anc.farRestStage.y;
      }
      this.renderOnce(0);
      return breedId;
    }

    setZeroDeform(enabled) {
      this.zeroDeform = !!enabled;
      this._touchActive(performance.now());
      this.renderOnce(0);
    }

    setScale(scale, visualRatioOrImmediate) {
      var n = Number(scale);
      if (!Number.isFinite(n)) return this.options.scale;
      var s = clamp(n, 0.5, 2.0);
      this.options.scale = s;
      this.targetScale = s;
      this._touchActive(performance.now());

      var hasNumericRatio =
        typeof visualRatioOrImmediate === "number" &&
        Number.isFinite(visualRatioOrImmediate);
      if (hasNumericRatio) {
        // Native fixed 540x472 (1.5x) envelope mode: apply visualRatio (150%->1.0, 100%->0.6667, 75%->0.50)
        // synchronously so GPU visual frame matches native hitTest/docking/gaze anchor 1:1 with zero lag.
        var ratio = clamp(visualRatioOrImmediate, 0.1, 1.0);
        this.usesNativeEnvelope = true;
        this.renderScale = s;
        this.targetVisualRatio = ratio;
        this.renderVisualRatio = ratio;
        this._writeScaleTransform(ratio);
        return s;
      }

      var targetRatio = this.usesNativeEnvelope ? clamp(s / 1.5, 0.1, 1.0) : s;
      this.targetVisualRatio = targetRatio;
      if (visualRatioOrImmediate === true || this.usesNativeEnvelope) {
        this.renderScale = s;
        this.renderVisualRatio = targetRatio;
        this._writeScaleTransform(targetRatio);
      }
      return s;
    }

    _writeScaleTransform(ratio) {
      if (!this.scaleBox) return;
      // Do not clobber pre-paint fallback transform before native initialSyncScript hands off to setScale.
      if (this.scaleBox.dataset && this.scaleBox.dataset.ppFallbackScale === "1") return;
      var sc = ratio.toFixed(5);
      var tf = "translate3d(0, 0, 0) scale3d(" + sc + ", " + sc + ", 1)";
      if (this._lastScaleCss !== tf || this.scaleBox.style.transform !== tf) {
        this._lastScaleCss = tf;
        this.scaleBox.style.transform = tf;
      }
    }

    _applySmoothScale(dt) {
      if (Math.abs(this.targetVisualRatio - this.renderVisualRatio) <= 0.0004) {
        this.renderVisualRatio = this.targetVisualRatio;
        this.renderScale = this.targetScale;
      } else if (dt > 0) {
        this.renderVisualRatio = dampTau(this.renderVisualRatio, this.targetVisualRatio, SCALE_SMOOTH_TAU, dt);
        this.renderScale = dampTau(this.renderScale, this.targetScale, SCALE_SMOOTH_TAU, dt);
        if (Math.abs(this.targetVisualRatio - this.renderVisualRatio) <= 0.0004) {
          this.renderVisualRatio = this.targetVisualRatio;
          this.renderScale = this.targetScale;
        }
      }
      this._writeScaleTransform(this.renderVisualRatio);
    }

    /** Incremental merge update of options */
    setOptions(patch) {
      if (!patch || typeof patch !== "object") return this.getOptions();
      this._touchActive(performance.now());
      var needsSyncRender = false;

      if (typeof patch.showBubbles === "boolean") {
        this.options.showBubbles = patch.showBubbles;
        this.peripherals.setShowBubbles(patch.showBubbles);
        needsSyncRender = true;
      }
      if (typeof patch.mouseClickBubbles === "boolean") {
        this.options.mouseClickBubbles = patch.mouseClickBubbles;
        if (typeof this.peripherals.setMouseClickBubbles === "function") {
          this.peripherals.setMouseClickBubbles(patch.mouseClickBubbles);
        }
        needsSyncRender = true;
      }
      if (!this.usesNativeEnvelope && patch.scale !== undefined && Number.isFinite(Number(patch.scale))) {
        this.setScale(patch.scale, false);
      }
      if (patch.eyeScale !== undefined && patch.eyeScale !== null && !(typeof patch.eyeScale === "string" && patch.eyeScale.trim() === "")) {
        var nextEyeScale = Number(patch.eyeScale);
        if (Number.isFinite(nextEyeScale)) {
          this.options.eyeScale = Math.round(clamp(nextEyeScale, MIN_EYE_SCALE, MAX_EYE_SCALE) * 1000) / 1000;
          needsSyncRender = true;
        }
      }
      if (typeof patch.clickThrough === "boolean") {
        this.options.clickThrough = patch.clickThrough;
        document.body.setAttribute("data-click-through", patch.clickThrough ? "1" : "0");
        needsSyncRender = true;
      }
      if (typeof patch.idleAutoPant === "boolean") {
        this.options.idleAutoPant = patch.idleAutoPant;
        if (!patch.idleAutoPant) {
          this.idlePantRemaining = 0;
        }
        needsSyncRender = true;
      }
      if (typeof patch.showPeripherals === "boolean") {
        this.options.showPeripherals = patch.showPeripherals;
        this.peripherals.setVisible(patch.showPeripherals);
        needsSyncRender = true;
      }
      if (typeof patch.soundProfile === "string") {
        var nextProf = typeof this.audio.setProfile === "function"
          ? this.audio.setProfile(patch.soundProfile)
          : (patch.soundProfile === "off" ? "off" : "soft");
        this.options.soundProfile = nextProf;
        this.options.soundEnabled = nextProf !== "off";
        this.audio.enabled = this.options.soundEnabled;
      } else if (typeof patch.soundEnabled === "boolean") {
        this.audio.enabled = patch.soundEnabled;
        this.options.soundEnabled = patch.soundEnabled;
        this.options.soundProfile = typeof this.audio.profile === "string"
          ? this.audio.profile
          : (patch.soundEnabled ? "soft" : "off");
      }
      if (patch.soundVolume !== undefined && Number.isFinite(Number(patch.soundVolume))) {
        var nextVol = typeof this.audio.setVolume === "function"
          ? this.audio.setVolume(patch.soundVolume)
          : clamp(Number(patch.soundVolume), 0, 1);
        this.options.soundVolume = nextVol;
      }
      if (typeof patch.horizontalFlip === "boolean") {
        this.options.horizontalFlip = patch.horizontalFlip;
        document.body.setAttribute("data-flip", patch.horizontalFlip ? "1" : "0");
        if (typeof this.peripherals.setHorizontalFlip === "function") {
          this.peripherals.setHorizontalFlip(patch.horizontalFlip);
        }
        needsSyncRender = true;
      }
      if (typeof patch.stickerOutline === "boolean") {
        this.options.stickerOutline = patch.stickerOutline;
        document.body.setAttribute("data-sticker", patch.stickerOutline ? "1" : "0");
        if (typeof this.peripherals.setShadowVisible === "function") {
          this.peripherals.setShadowVisible(!this.options.stickerOutline && !this.options.greenScreen);
        }
        needsSyncRender = true;
      }
      if (typeof patch.greenScreen === "boolean") {
        this.options.greenScreen = patch.greenScreen;
        document.body.setAttribute("data-greenscreen", patch.greenScreen ? "1" : "0");
        if (typeof this.peripherals.setShadowVisible === "function") {
          this.peripherals.setShadowVisible(!this.options.stickerOutline && !this.options.greenScreen);
        }
        needsSyncRender = true;
      }
      if (typeof patch.kbTheme === "string") {
        var appliedTheme = typeof this.peripherals.setKbTheme === "function"
          ? this.peripherals.setKbTheme(patch.kbTheme)
          : "cream";
        this.options.kbTheme = appliedTheme;
        needsSyncRender = true;
      }
      if (typeof patch.rgbMode === "string") {
        var normRgb = global.PotePup && global.PotePup.normalizeRgbMode;
        var canonicalRgb = normRgb ? normRgb(patch.rgbMode) : patch.rgbMode;
        var appliedRgb = typeof this.peripherals.setRgbMode === "function"
          ? this.peripherals.setRgbMode(canonicalRgb)
          : "off";
        this.options.rgbMode = appliedRgb;
        needsSyncRender = true;
      }
      if (typeof patch.accessory === "string") {
        var acc = patch.accessory.trim().toLowerCase();
        if (acc !== "sunglasses" && acc !== "bowtie" && acc !== "collar") acc = "none";
        this.options.accessory = acc;
        needsSyncRender = true;
      }
      if (typeof patch.enableHeadPat === "boolean") {
        this.options.enableHeadPat = patch.enableHeadPat;
        if (this.mood) this.mood.enableHeadPat = patch.enableHeadPat;
      }
      if (typeof patch.enableLiftReaction === "boolean") {
        this.options.enableLiftReaction = patch.enableLiftReaction;
        if (this.mood) this.mood.enableLiftReaction = patch.enableLiftReaction;
      }
      if (typeof patch.enableIdleNap === "boolean") {
        this.options.enableIdleNap = patch.enableIdleNap;
        if (this.mood) this.mood.enableIdleNap = patch.enableIdleNap;
      }
      if (patch.idleNapSeconds !== undefined && Number.isFinite(Number(patch.idleNapSeconds))) {
        var napSec = Math.round(clamp(Number(patch.idleNapSeconds), 10, 3600));
        this.options.idleNapSeconds = napSec;
        if (this.mood) this.mood.idleNapSeconds = napSec;
      }
      if (typeof patch.enableFastTypingMood === "boolean") {
        this.options.enableFastTypingMood = patch.enableFastTypingMood;
        if (this.mood) this.mood.enableFastTypingMood = patch.enableFastTypingMood;
      }
      if (typeof patch.reducedMotion === "boolean") {
        this.options.reducedMotion = patch.reducedMotion;
        needsSyncRender = true;
      }
      if (typeof patch.musicPlaying === "boolean") {
        this.options.musicPlaying = patch.musicPlaying;
        this.musicPlaying = patch.musicPlaying;
        needsSyncRender = true;
      }
      if (typeof patch.mouthMode === "string") {
        this.setMouthMode(patch.mouthMode);
        needsSyncRender = true;
      }

      if (needsSyncRender) {
        this.renderOnce(0);
      }
      return this.getOptions();
    }

    setDragging(active, vx, vy) {
      if (!this.mood) return false;
      this._touchActive(performance.now());
      this.mood.setDragging(active, vx, vy);
      this.renderOnce(0);
      return this.mood.dragging;
    }

    setMoodDemo(mode) {
      if (!this.mood) return "auto";
      this._touchActive(performance.now());
      var res = this.mood.setMoodDemo(mode);
      this.renderOnce(0);
      return res;
    }

    getStats() {
      return this.stats
        ? this.stats.getStats()
        : { todayKeystrokes: 0, kpm: 0, peakKpm: 0, headPats: 0, frisbeeThrows: 0, dateKey: "" };
    }

    resetStats() {
      return this.stats ? this.stats.resetStats() : this.getStats();
    }

    loadStats(snapshot) {
      return this.stats ? this.stats.loadStats(snapshot) : this.getStats();
    }

    setMusicPlaying(playing) {
      var next = !!playing;
      this.musicPlaying = next;
      this.options.musicPlaying = next;
      this._touchActive(performance.now());
      this.renderOnce(0);
      return next;
    }

    getOptions() {
      return {
        showBubbles: this.options.showBubbles,
        mouseClickBubbles: this.options.mouseClickBubbles,
        scale: this.options.scale,
        eyeScale: this.options.eyeScale,
        clickThrough: this.options.clickThrough,
        idleAutoPant: this.options.idleAutoPant,
        showPeripherals: this.options.showPeripherals,
        soundEnabled: this.options.soundEnabled,
        soundProfile: this.options.soundProfile,
        soundVolume: this.options.soundVolume,
        horizontalFlip: this.options.horizontalFlip,
        stickerOutline: this.options.stickerOutline,
        greenScreen: this.options.greenScreen,
        kbTheme: this.options.kbTheme,
        rgbMode: this.options.rgbMode,
        accessory: this.options.accessory,
        enableHeadPat: this.options.enableHeadPat,
        enableLiftReaction: this.options.enableLiftReaction,
        enableIdleNap: this.options.enableIdleNap,
        idleNapSeconds: this.options.idleNapSeconds,
        enableFastTypingMood: this.options.enableFastTypingMood,
        reducedMotion: this.options.reducedMotion,
        musicPlaying: this.options.musicPlaying
      };
    }

    setMouthMode(mode) {
      if (mode === "smile" || mode === "closed") {
        this.mouthOverride = "closed";
      } else if (mode === "pant" || mode === "panting") {
        this.mouthOverride = "panting";
      } else if (mode === "slight") {
        this.mouthOverride = "slight";
      } else {
        this.mouthOverride = "auto";
      }
      this._touchActive(performance.now());
    }

    setDemoMode(mode) {
      this.demoMode = (mode === "typing" || mode === "mouse") ? mode : "live";
      this._touchActive(performance.now());
      if (this.demoMode === "typing") {
        this.rightHandMode = "keyboard";
        this.demoTime = 0;
        this.nextDemoKeyAt = 0.04;
        this.demoStep = 0;
      } else if (this.demoMode === "mouse") {
        this.rightHandMode = "mouse";
        this.demoTime = 0;
        this.nextDemoKeyAt = 0.35;
        this.demoStep = 0;
      }
    }

    /**
     * Trigger C1 velocity-continuous paw strike:
     * - NEVER zeroes (vx, vy) on mid-flight key switch -> smooth curved trajectory!
     * - Adaptive hop height based on travel distance (short adjacent 4.2..7px, long reach 10..14.5px).
     * - Same-key rapid tap injects crisp Q-bouncy vertical micro-bounce + tactile keycap press dip.
     * - ZERO ear impulse kicks!
     */
    _triggerPawTap(keyZone, specificKeyCode, nowMs, forcedPaw, opts) {
      var now = nowMs || performance.now();
      this.recentKeys.push(now);
      this.lastKeyPressMs = now;

      var resolved = this.peripherals.resolveKey(specificKeyCode);
      var paw = forcedPaw;
      if (!paw) {
        if (resolved) {
          paw = resolved.key.hand === "right" ? "right" : resolved.key.hand === "left" ? "left" : this.altSpaceHand;
        } else {
          paw = keyZone === "right" ? "right" : "left";
        }
      }

      var keyObj = this.peripherals.triggerKey(keyZone, specificKeyCode, {
        paw: paw,
        label: opts && opts.label,
        hold: opts && opts.hold,
        spawnBubble: this.options.showBubbles && (!opts || opts.spawnBubble !== false)
      });

      var coord = keyObj ? this.peripherals.getKeyCoord(keyObj.code, paw) : null;
      if (coord) {
        this._keyFocusScratch.x = coord.x;
        this._keyFocusScratch.y = coord.y;
        this._keyFocusScratch.code = keyObj.code;
        this.activeKeyFocus = this._keyFocusScratch;
      }

      // Track two-hand alternating typing cadence for Typing Head Stabilization
      if (this.lastTypingHand && this.lastTypingHand !== paw && (now - this.lastTypingHandMs) < 380) {
        this.typingHandAltScore = clamp(this.typingHandAltScore + 0.48, 0.0, 1.0);
      } else if (this.lastTypingHand === paw && (now - this.lastTypingHandMs) < 420) {
        // Sustained same-side typing gently lowers alternation suppression so head can look toward that hand
        this.typingHandAltScore = Math.max(0.0, this.typingHandAltScore - 0.16);
      }
      this.lastTypingHand = paw;
      this.lastTypingHandMs = now;

      var pawState = paw === "left" ? this.nearPaw : this.farPaw;
      if (paw === "right") {
        this.lastRightKeyMs = now;
        this.rightHandMode = "keyboard";
      }

      var prevCode = pawState.activeKeyCode;
      var hopDist = 0;
      if (coord) {
        hopDist = Math.hypot(coord.x - pawState.xSp.x, coord.y - pawState.ySp.x);
        pawState.targetX = coord.x;
        pawState.targetY = coord.y;
        pawState.activeKeyCode = keyObj.code;
      }

      var isSameKeyRapid = (prevCode && pawState.activeKeyCode === prevCode && hopDist < 8.0 && pawState.dwell > 0.02);
      if (isSameKeyRapid) {
        // Crisp Q-bouncy same-key rapid repeat: vertical micro-bounce (~5.6px) + tactile press dip
        var bounceOmega = 44.0;
        var bouncePeak = 5.6;
        pawState.hopOmega = bounceOmega;
        pawState.hopSp.v = Math.max(pawState.hopSp.v * 0.25, bouncePeak * Math.E * bounceOmega);
        pawState.tapDip = 2.6;
      } else {
        // Adaptive hop arc scaled smoothly by inter-key travel distance:
        // Adjacent keys (~14px): ~5.6px nimble hop; cross-zone (~80px): ~13.5px graceful arc
        var arcOmega = hopDist < 28.0 ? 40.0 : 34.0;
        var peakH = clamp(4.0 + hopDist * 0.125, 4.2, 14.5);
        pawState.hopOmega = arcOmega;
        // Blend into existing vertical velocity so mid-flight retargets stay C1 smooth without exploding
        var targetVz = peakH * Math.E * arcOmega;
        pawState.hopSp.v = Math.max(pawState.hopSp.v * 0.35 + targetVz * 0.65, targetVz * 0.82);
        pawState.tapDip = 2.0;
      }

      pawState.press = 1.0;
      pawState.dwell = 0.29;

      if (!opts || opts.playAudio !== false) {
        this.audio.playKey(specificKeyCode || (keyZone === "space" ? "Space" : "KeyA"));
      }
      return keyObj;
    }

    _updateDemo(dt, nowMs) {
      this.demoTime += dt;
      this._touchActive(nowMs);

      if (this.demoMode === "typing") {
        this.rightHandMode = "keyboard";
        if (this.demoTime >= this.nextDemoKeyAt) {
          var item = DEMO_TYPING_SEQ[this.demoStep % DEMO_TYPING_SEQ.length];
          this.demoStep++;
          this._triggerPawTap(item.z, item.c, nowMs, null, { hold: false });
          this.nextDemoKeyAt = this.demoTime + 0.125 + (this.demoStep % 3 === 0 ? 0.042 : 0.012);
        }
      } else if (this.demoMode === "mouse") {
        var t = this.demoTime;
        this.pointerNX = 0.85 * Math.sin(t * 1.05 + 0.4);
        this.pointerNY = -0.45 * Math.cos(t * 0.85) - 0.08;
        this.rightHandMode = "mouse";
        this.mouseTrackTargetX = clamp(this.pointerNX * 4.2, -4.4, 4.0);
        this.mouseTrackTargetY = clamp(this.pointerNY * 3.1, -3.2, 3.2);

        if (this.demoTime >= this.nextDemoKeyAt) {
          this.demoStep++;
          if (this.demoStep % 3 === 0) {
            var btn = this.demoStep % 6 === 0 ? "right" : "left";
            this.onMouseDown(btn);
            this.onMouseUp(btn);
          } else {
            var pick = DEMO_LEFT_IDS[this.demoStep % DEMO_LEFT_IDS.length];
            this._triggerPawTap("left", pick, nowMs, "left", { hold: false });
          }
          this.nextDemoKeyAt = this.demoTime + 0.40;
        }
      }
    }

    /**
     * C1 velocity-continuous 2nd-order critically damped paw kinematics.
     * - Persistent (xSp, ySp) preserves velocity across mid-flight key switches & keyboard<->mouse handoffs!
     * - hopSp provides clean C1 adaptive hop arc / same-key micro-bounce that settles to 0.00px on keycap.
     */
    _stepPawKinematics(paw, restX, restY, dt, isMouseControlled, mousePt, clickTap) {
      if (isMouseControlled) {
        var tx = mousePt.x;
        var ty = mousePt.y;
        // High-responsiveness critically damped spring (smoothTime = 28ms -> omega = 71.4 rad/s)
        var mouseOmega = 71.4;
        stepCriticalSpring(paw.xSp, tx, mouseOmega, dt, 0);
        stepCriticalSpring(paw.ySp, ty, mouseOmega, dt, 0);
        stepCriticalSpring(paw.hopSp, 0.0, 36.0, dt, 0);
        paw.tapDip = dampTau(paw.tapDip, 0.0, 0.036, dt);

        var clickSink = Math.sin(clickTap * Math.PI) * 2.4 + paw.tapDip * 0.35;
        paw.x = paw.xSp.x;
        paw.y = paw.ySp.x - Math.max(0, paw.hopSp.x) + clickSink;
        paw.lift = clamp(paw.hopSp.x / 10.5, 0, 1);
        paw.press = clickTap;
        paw.dwell = 0;
        return;
      }

      if (paw.dwell > 0) {
        paw.dwell = Math.max(0, paw.dwell - dt);
        // Snappy C1 critically damped spring (smoothTime = 34ms -> omega = 58.8 rad/s)
        // Reaches <0.15px accuracy within ~140ms while carving silky C1 curves on mid-flight switches!
        var keyOmega = 58.8;
        stepCriticalSpring(paw.xSp, paw.targetX, keyOmega, dt, 0);
        stepCriticalSpring(paw.ySp, paw.targetY, keyOmega, dt, 0);
        stepCriticalSpring(paw.hopSp, 0.0, paw.hopOmega || 36.0, dt, 0);

        paw.tapDip *= Math.exp(-dt * 22.0);
        if (paw.tapDip < 0.02) paw.tapDip = 0;
        paw.press *= Math.exp(-dt * 15.0);
        if (paw.press < 0.01) paw.press = 0;

        var hopUp = Math.max(0, paw.hopSp.x);
        // Dip only manifests near landing so lift peak stays clean and crisp
        var landDip = hopUp < 2.2 ? paw.tapDip * (1.0 - hopUp / 2.2) : 0;
        paw.x = paw.xSp.x;
        paw.y = paw.ySp.x - hopUp + landDip;
        paw.lift = clamp(hopUp / 11.0, 0, 1);
      } else {
        // Gentle C1 glide back to rest (smoothTime = 82ms -> omega = 24.4 rad/s)
        var restOmega = 24.4;
        stepCriticalSpring(paw.xSp, restX, restOmega, dt, 0);
        stepCriticalSpring(paw.ySp, restY, restOmega, dt, 0);
        stepCriticalSpring(paw.hopSp, 0.0, 32.0, dt, 0);
        paw.tapDip = 0;
        paw.x = paw.xSp.x;
        paw.y = paw.ySp.x - Math.max(0, paw.hopSp.x);
        paw.lift = dampTau(paw.lift, 0, 0.055, dt);
        paw.press = dampTau(paw.press, 0, 0.055, dt);
      }
    }

    _computeState(dt, nowMs) {
      var preset = this.engine.preset;
      var anc = preset.anchors;
      var phys = preset.physics;
      var pers = phys.personality;
      var nearRest = anc.nearRestStage;
      var farRest = anc.farRestStage;

      if (this.demoMode === "typing" || this.demoMode === "mouse") {
        this._updateDemo(dt, nowMs);
      }

      // 1) KPM excitement smoothing (snappy attack tau=0.34s, smooth release tau=2.2s)
      var cutoff = nowMs - 2000;
      while (this.recentKeysHead < this.recentKeys.length && this.recentKeys[this.recentKeysHead] < cutoff) {
        this.recentKeysHead++;
      }
      if (this.recentKeysHead > 48) {
        this.recentKeys.splice(0, this.recentKeysHead);
        this.recentKeysHead = 0;
      }
      var recentCount = this.recentKeys.length - this.recentKeysHead;
      var keysPerSec = recentCount / 2.0;
      var targetExcite = clamp(keysPerSec / 5.0, 0, 1);
      var kpmTau = targetExcite > this.kpmSmoothed ? 0.34 : 2.2;
      this.kpmSmoothed = dampTau(this.kpmSmoothed, targetExcite, kpmTau, dt);

      // 1b) Update daily stats & everyday micro-interaction mood state machine
      if (this.stats) {
        this.stats.update(nowMs);
      }
      var idleSec = Math.max(0, (nowMs - this.lastInteractionMs) / 1000);
      var moodOut = this.mood
        ? this.mood.update(dt, nowMs, {
            idleSec: idleSec,
            kpmSmoothed: this.kpmSmoothed,
            liveKpm: this.stats ? this.stats.kpm : 0,
            reducedMotion: this.options.reducedMotion
          })
        : null;
      var petInt = moodOut ? moodOut.petIntensity : 0;
      var yawnInt = moodOut ? moodOut.yawnIntensity : 0;
      var napInt = moodOut ? moodOut.napIntensity : 0;
      var excitedInt = moodOut ? moodOut.excitedIntensity : 0;

      // Apply elastic lift/drag & landing bounce transform to #pet-dog-wrap (dirty-checked!)
      if (this.dogWrap && moodOut) {
        var hasDragTf =
          Math.abs(moodOut.dragTx) > 0.02 ||
          Math.abs(moodOut.dragTy) > 0.02 ||
          Math.abs(moodOut.dragRotDeg) > 0.02 ||
          Math.abs(moodOut.dragScaleX - 1.0) > 0.001 ||
          Math.abs(moodOut.dragScaleY - 1.0) > 0.001;
        var dragCss = hasDragTf
          ? ("translate3d(" + moodOut.dragTx.toFixed(2) + "px," + moodOut.dragTy.toFixed(2) + "px,0) " +
             "rotate(" + moodOut.dragRotDeg.toFixed(2) + "deg) " +
             "scale(" + moodOut.dragScaleX.toFixed(4) + "," + moodOut.dragScaleY.toFixed(4) + ")")
          : "";
        if (this._lastDragCss !== dragCss) {
          this._lastDragCss = dragCss;
          this.dogWrap.style.transform = dragCss;
        }
      }

      // 2) Dual-Mode Gaze with Lively Typing Sway, 2.5D Typing Bow & Smooth 1.8s Idle Lift
      var msSinceKey = nowMs - this.lastKeyPressMs;
      var mouseOverridesTyping =
        this.demoMode === "mouse" ||
        (this.demoMode === "live" && this.lastStrongMouseMs > this.lastKeyPressMs + 350);

      var typingGazeWeight = 0;
      if (this.activeKeyFocus && !mouseOverridesTyping && msSinceKey < 1900) {
        if (msSinceKey <= 1400) {
          typingGazeWeight = 1.0;
        } else {
          var fadeT = clamp((msSinceKey - 1400) / 500, 0, 1);
          typingGazeWeight = 1.0 - fadeT * fadeT * (3.0 - 2.0 * fadeT);
        }
      }

      // Decay alternating-hand score gently when idle or single-handed
      if (msSinceKey > 360) {
        this.typingHandAltScore = dampTau(this.typingHandAltScore, 0.0, 0.40, dt);
      } else {
        this.typingHandAltScore = dampTau(this.typingHandAltScore, 0.0, 1.25, dt);
      }

      // Advance gentle low-frequency typing groove (~1.35..1.65 Hz, well below ear resonance!)
      if (typingGazeWeight > 0.02) {
        var grooveHz = 1.35 + this.kpmSmoothed * 0.30;
        this.typingGroovePhase += dt * Math.PI * 2 * grooveHz;
      }

      var headCfg = phys.head;
      var effectivePtrX = this.options.horizontalFlip ? -this.pointerNX : this.pointerNX;
      var mouseCurvedX = responseCurve(effectivePtrX);
      var mouseCurvedY = responseCurve(this.pointerNY);
      var mouseYawDeg = clamp(mouseCurvedX * (headCfg.maxYawDeg - 1.0), -headCfg.maxYawDeg, headCfg.maxYawDeg);
      var mousePitchDeg = clamp(mouseCurvedY * 17.5, -headCfg.maxPitchUpDeg, headCfg.maxPitchDownDeg - 1.2);
      var mouseEyeX = clamp(mouseCurvedX * 1.05, -1, 1);
      var mouseEyeY = clamp(mouseCurvedY * 1.05, -1, 1);

      var keyYawDeg = 0;
      var keyPitchDeg = 16.8;
      var keyEyeX = 0;
      var keyEyeY = 0.92;
      if (this.activeKeyFocus) {
        // Nimble EMA typing focus (105ms) follows left/right keyboard zone changes fluidly!
        this.typingCentroidX = dampTau(this.typingCentroidX, this.activeKeyFocus.x, 0.105, dt);
        this.typingCentroidY = dampTau(this.typingCentroidY, this.activeKeyFocus.y, 0.135, dt);

        var centDxNorm = clamp((this.typingCentroidX - 352) / 56, -1.0, 1.0);
        var centDyNorm = clamp((this.typingCentroidY - 352) / 62, -0.50, 0.80);
        var instDxNorm = clamp((this.activeKeyFocus.x - 352) / 56, -1.0, 1.0);

        // Generous lively left/right head sway (±8° ~ ±13.5°, cross-zone p2p >= 16° ~ 24°)
        // During rapid two-hand alternation, smooth ~1.5Hz groove keeps the head lively without HF jitter
        var altAtten = 1.0 - this.typingHandAltScore * 0.26;
        var grooveAmp = (1.5 + this.typingHandAltScore * 4.8) * clamp(this.kpmSmoothed * 1.35, 0.25, 1.0);
        var grooveSway = Math.sin(this.typingGroovePhase) * grooveAmp * (this.options.reducedMotion ? 0.3 : 1.0);
        var zoneYaw = (centDxNorm * 0.80 + instDxNorm * 0.20) * 13.0 * altAtten;
        keyYawDeg = clamp(zoneYaw + grooveSway, -13.5, 13.5);

        // Clear steady downward bow while typing (zero per-keystroke pitch jerks!)
        keyPitchDeg = clamp(16.6 + centDyNorm * 1.5 + this.kpmSmoothed * 0.7, 15.6, headCfg.maxPitchDownDeg);

        // Eyes track the active keycap crisply downward
        var eyeKeyBlendX = centDxNorm * 0.65 + instDxNorm * 0.32;
        keyEyeX = clamp(eyeKeyBlendX, -0.95, 0.95);
        keyEyeY = clamp(0.90 + centDyNorm * 0.08, 0.84, 1.0);
      }

      var targetYaw = lerp(mouseYawDeg, keyYawDeg, typingGazeWeight);
      var targetPitch = lerp(mousePitchDeg, keyPitchDeg, typingGazeWeight);
      var mouseRoll = (mouseYawDeg / 21.0) * headCfg.rollGain;
      var typingRollMax = headCfg.typingRollGain || 5.2;
      var keyRoll = clamp(
        (keyYawDeg / 12.2) * typingRollMax +
          Math.sin(this.typingGroovePhase - 0.35) * 0.50 * clamp(this.kpmSmoothed, 0.2, 1.0),
        -5.5,
        5.5
      );
      var targetRoll = clamp(
        lerp(mouseRoll, keyRoll, typingGazeWeight) + Math.sin(this.breathPhase * 0.5) * 0.45,
        -11.0,
        11.0
      );
      var targetEyeX = lerp(mouseEyeX, keyEyeX, typingGazeWeight);
      var targetEyeY = lerp(mouseEyeY, keyEyeY, typingGazeWeight);

      // C1 Critically Damped 2nd-Order Head Springs (zeta = 1.0):
      // - Typing mode: lively yet meaty inertia (tau = 125ms -> omega = 16.0 rad/s, zeta = 1.0)
      // - Mouse mode: silky agile responsiveness (tau = 54ms -> omega = 37.0 rad/s)
      var headTau = lerp(0.054, 0.125, typingGazeWeight);
      var headOmega = 2.0 / headTau;
      var rollOmega = 2.0 / lerp(0.068, 0.132, typingGazeWeight);
      var maxYawSpeed = lerp(145.0, 96.0, typingGazeWeight);
      var maxPitchSpeed = lerp(125.0, 62.0, typingGazeWeight);
      var maxRollSpeed = lerp(85.0, 48.0, typingGazeWeight);

      this.yawDeg = stepCriticalSpring(this.yawSp, targetYaw, headOmega, dt, maxYawSpeed);
      this.pitchDeg = stepCriticalSpring(this.pitchSp, targetPitch, headOmega, dt, maxPitchSpeed);
      this.rollDeg = stepCriticalSpring(this.rollSp, targetRoll, rollOmega, dt, maxRollSpeed);
      this.typingBow = stepCriticalSpring(this.typingBowSp, typingGazeWeight, 2.0 / 0.135, dt, 0);

      // Eyes: C1 critically damped 2nd-order springs (Jack Russell keeps signature whale-eye lag!)
      if (pers.whaleEyeLag) {
        var idlePeekWeight = typingGazeWeight > 0.2
          ? 0.42
          : clamp(1.0 - Math.hypot(this.pointerNX, this.pointerNY) * 0.45, 0.35, 1.0);
        var guiltyBiasX = (pers.guiltySideEyeBiasX !== undefined ? pers.guiltySideEyeBiasX : -0.62) * idlePeekWeight;
        // Smooth C1 spring yaw velocity drives crisp sclera crescent without noisy jitter!
        var reverseLagKick = clamp(-this.yawSp.v * 0.0042, -0.54, 0.54);
        var whaleTargetX = clamp(targetEyeX * 0.62 + guiltyBiasX + reverseLagKick, -1.0, 0.85);
        var whaleTargetY = clamp(targetEyeY * 0.72 - 0.06 * idlePeekWeight, -0.85, 0.88);
        var whaleTau = pers.whaleEyeTau || 0.115;
        var whaleOmega = 2.0 / whaleTau;
        this.eyeGazeX = stepCriticalSpring(this.eyeXSp, whaleTargetX, whaleOmega, dt, 0);
        this.eyeGazeY = stepCriticalSpring(this.eyeYSp, whaleTargetY, whaleOmega, dt, 0);
      } else {
        var eyeTau = lerp(0.030, 0.072, typingGazeWeight);
        var eyeOmega = 2.0 / eyeTau;
        this.eyeGazeX = stepCriticalSpring(this.eyeXSp, targetEyeX, eyeOmega, dt, 0);
        this.eyeGazeY = stepCriticalSpring(this.eyeYSp, targetEyeY, eyeOmega, dt, 0);
      }

      // 2b) Music Headphone Groove (~114 BPM gentle head bop & earcup pulse — ZERO interference with paw coords!)
      var targetMusic = this.musicPlaying ? 1.0 : 0.0;
      this.musicIntensity = dampTau(this.musicIntensity, targetMusic, this.musicPlaying ? 0.12 : 0.16, dt);
      if (targetMusic === 0 && this.musicIntensity < 0.004) this.musicIntensity = 0;
      if (targetMusic === 1 && this.musicIntensity > 0.996) this.musicIntensity = 1;
      if (this.musicIntensity > 0.004) {
        var bpmHz = 114 / 60; // 1.90 beats/sec
        this.musicPhase += dt * Math.PI * 2 * bpmHz;
        this.musicBeat = Math.pow(Math.abs(Math.sin(this.musicPhase * 0.5)), 2.2);
      } else {
        this.musicBeat = 0;
      }
      var musicMotion = this.options.reducedMotion ? 0.25 : 1.0;
      var musicTypingAtten = lerp(1.0, 0.32, typingGazeWeight);
      var musicPitchBop = (0.5 - 0.5 * Math.cos(this.musicPhase)) * 3.0 * this.musicIntensity * musicMotion * musicTypingAtten;
      var musicRollBop = Math.sin(this.musicPhase * 0.5) * 2.8 * this.musicIntensity * musicMotion * musicTypingAtten;

      // 3) Overdamped Soft Plush Ear Physics (zeta >= 1.02, 1.85~2.35Hz, 2-stage LPF + deadzone, ZERO keystroke kicks!)
      // Two-stage low-pass filters strip all >2Hz ripple even during wide ±13° typing head sway!
      var earLpfTau = 0.155;
      this.lpfYawVel1 = dampTau(this.lpfYawVel1, this.yawSp.v, earLpfTau, dt);
      this.lpfYawVel2 = dampTau(this.lpfYawVel2, this.lpfYawVel1, earLpfTau, dt);
      this.lpfPitchVel1 = dampTau(this.lpfPitchVel1, this.pitchSp.v, earLpfTau, dt);
      this.lpfPitchVel2 = dampTau(this.lpfPitchVel2, this.lpfPitchVel1, earLpfTau, dt);

      this.lpfEarRoll1 = dampTau(this.lpfEarRoll1, this.rollDeg, 0.16, dt);
      this.lpfEarRoll2 = dampTau(this.lpfEarRoll2, this.lpfEarRoll1, 0.16, dt);
      var curPitchDownN = Math.max(0, clamp(this.pitchDeg / 16.0, -1.15, 1.25));
      this.lpfEarPitch1 = dampTau(this.lpfEarPitch1, curPitchDownN, 0.16, dt);
      this.lpfEarPitch2 = dampTau(this.lpfEarPitch2, this.lpfEarPitch1, 0.16, dt);
      var curYawN = clamp(this.yawDeg / 20.0, -1.15, 1.15);
      this.lpfEarYaw1 = dampTau(this.lpfEarYaw1, curYawN, 0.16, dt);
      this.lpfEarYaw2 = dampTau(this.lpfEarYaw2, this.lpfEarYaw1, 0.16, dt);

      // Smooth soft-deadzone (5.5 deg/s): tiny velocity micro-drift never perturbs ears
      var earYawDrive = applyDeadzone(this.lpfYawVel2, 5.5);
      var earPitchDrive = applyDeadzone(this.lpfPitchVel2, 5.5);

      // Gentle music beat sway when wearing headphones (slow ~1.9Hz groove, subdued while typing)
      var earMusicY = this.musicIntensity * Math.sin(this.musicPhase) * 0.65 * musicMotion * musicTypingAtten;

      var earOmega = clamp(phys.earSpring.omega || 12.5, 11.62, 14.76); // strictly 1.85 ~ 2.35 Hz
      var earZeta = clamp(phys.earSpring.zeta || 1.05, 1.02, 1.18);     // strictly overdamped >= 1.02

      var leftEarTx = clamp(-earYawDrive * 0.018 - this.lpfEarRoll2 * 0.20, -4.6, 4.6);
      var leftEarTy = clamp(-earPitchDrive * 0.016 + earMusicY - this.lpfEarRoll2 * 0.09, -4.4, 4.4);
      var rightEarTx = clamp(-earYawDrive * 0.016 - this.lpfEarRoll2 * 0.18, -4.6, 4.6);
      var rightEarTy = clamp(-earPitchDrive * 0.016 + earMusicY + this.lpfEarRoll2 * 0.09, -4.4, 4.4);

      stepOverdampedSpring(this.leftEarX, leftEarTx, earOmega, earZeta, dt);
      stepOverdampedSpring(this.leftEarY, leftEarTy, earOmega, earZeta, dt);
      stepOverdampedSpring(this.rightEarX, rightEarTx, earOmega, earZeta, dt);
      stepOverdampedSpring(this.rightEarY, rightEarTy, earOmega, earZeta, dt);

      // Samoyed / JRT occasional fluffy ear-tip twitch ONLY during calm idle (never during typing!)
      var earTwitchDeg = 0;
      var isCalmIdle = msSinceKey > 2500 && Math.abs(this.lpfYawVel2) < EAR_VEL_DEADZONE;
      if (pers.idleEarTwitch && !this.options.reducedMotion && isCalmIdle) {
        this.earTwitchTimer -= dt;
        if (this.earTwitchTimer <= 0 && this.earTwitchPhase < 0) {
          this.earTwitchPhase = 0;
          this.earTwitchTimer = 6.0 + Math.random() * 4.5;
        }
        if (this.earTwitchPhase >= 0) {
          this.earTwitchPhase += dt / 0.24;
          if (this.earTwitchPhase >= 1) {
            this.earTwitchPhase = -1;
          } else {
            earTwitchDeg = Math.sin(this.earTwitchPhase * Math.PI * 2) * 2.8;
          }
        }
      } else if (this.earTwitchPhase >= 0) {
        this.earTwitchPhase = -1;
      }

      // Husky smooth ear sweep back (heavily damped, zero high-frequency flutter)
      var targetSweep = pers.earSweepOnExcite
        ? clamp(this.kpmSmoothed * 2.8 + Math.abs(earYawDrive) * 0.018, 0, 4.2)
        : 0;
      this.earSweepDeg = dampTau(this.earSweepDeg, targetSweep, 0.28, dt);

      // 4) Breathing & Realistic Mouth/Tongue State Machine (closed smile <-> slight <-> happy pant + yawn/nap)
      var breathFreq = lerp(0.38 + this.kpmSmoothed * 0.72, 0.21, napInt);
      this.breathPhase += dt * Math.PI * 2 * breathFreq;
      var breathVal = Math.sin(this.breathPhase) * (1.0 + napInt * 0.42 + yawnInt * 0.35);

      var targetMouthOpen = 0;
      var targetTongueExt = 0;

      if (this.mouthOverride !== "auto") {
        this.mouthState = this.mouthOverride;
      } else if (napInt >= 0.45) {
        this.mouthState = "closed";
        this.idlePantRemaining = 0;
      } else if (yawnInt >= 0.25) {
        this.mouthState = "yawn";
        this.idlePantRemaining = 0;
      } else if (petInt >= 0.35) {
        this.mouthState = "closed";
        this.idlePantRemaining = 0;
      } else if (pers.tightLipped) {
        this.idlePantRemaining = 0;
        if (this.kpmSmoothed >= 0.72 && msSinceKey < 750) {
          this.mouthState = "slight";
        } else {
          this.mouthState = "closed";
        }
      } else {
        var recentlyTyped = msSinceKey < 2200;
        var isMouseFocused = this.rightHandMode === "mouse" && this.kpmSmoothed < 0.20;

        if (this.demoMode === "typing" || this.kpmSmoothed >= 0.24 || excitedInt >= 0.55) {
          this.mouthState = "panting";
          this.idlePantRemaining = 0;
        } else if (isMouseFocused) {
          this.mouthState = "closed";
          this.idlePantRemaining = 0;
        } else if (recentlyTyped && recentCount >= 1) {
          this.mouthState = this.kpmSmoothed >= 0.15 ? "panting" : "slight";
          this.idlePantRemaining = 0;
        } else if (this.options.idleAutoPant) {
          if (this.idlePantRemaining > 0) {
            this.idlePantRemaining -= dt;
            this.mouthState = "panting";
          } else {
            this.mouthState = "closed";
            this.idlePantTimer -= dt;
            if (this.idlePantTimer <= 0) {
              this.idlePantRemaining = pers.idlePantDurSec || 2.4;
              var minS = pers.idlePantMinSec || 10.5;
              var maxS = pers.idlePantMaxSec || 15.0;
              this.idlePantTimer = minS + Math.random() * (maxS - minS);
            }
          }
        } else {
          this.mouthState = "closed";
          this.idlePantRemaining = 0;
        }
      }

      if (this.mouthState === "yawn") {
        targetMouthOpen = clamp(yawnInt * 0.96, 0.25, 0.98);
        targetTongueExt = clamp(yawnInt * 0.34, 0, 0.38);
      } else if (this.mouthState === "panting") {
        targetMouthOpen = 0.94 + this.kpmSmoothed * 0.06;
        targetTongueExt = 0.95 + this.kpmSmoothed * 0.05;
      } else if (this.mouthState === "slight") {
        targetMouthOpen = 0.36;
        targetTongueExt = 0.34;
      } else {
        targetMouthOpen = 0.0;
        targetTongueExt = 0.0;
      }

      var mouthTau = targetMouthOpen > this.mouthOpen ? 0.14 : 0.20;
      var tongueTau = targetTongueExt > this.tongueExt ? 0.15 : 0.13;
      this.mouthOpen = dampTau(this.mouthOpen, targetMouthOpen, mouthTau, dt);
      this.tongueExt = dampTau(this.tongueExt, targetTongueExt, tongueTau, dt);
      if (targetMouthOpen === 0 && this.mouthOpen < 0.008) this.mouthOpen = 0;
      if (targetTongueExt === 0 && this.tongueExt < 0.008) this.tongueExt = 0;

      var pantFreq = 2.15 + this.kpmSmoothed * 2.1;
      this.tonguePhase += dt * Math.PI * 2 * pantFreq;
      var organicWave =
        Math.sin(this.tonguePhase) * 0.78 +
        Math.sin(this.tonguePhase * 2.0 - 0.65) * 0.22;
      var breathMod = 0.82 + 0.18 * Math.sin(this.breathPhase * 0.8);
      var pantAmp = (0.75 + this.kpmSmoothed * 1.45) * breathMod * this.tongueExt;
      var tonguePantPx = organicWave * pantAmp;
      var tonguePantScale = organicWave * (0.018 + this.kpmSmoothed * 0.036) * this.tongueExt;

      // 5) Continuous phase-integrated tail wag (accelerated when patted or fast-typing, calmed when napping)
      var baseTailFreq = lerp(phys.tail.idleHz, phys.tail.fastHz, Math.max(this.kpmSmoothed, excitedInt * 0.85));
      var moodTailFreq = baseTailFreq + petInt * 2.1 + excitedInt * 0.85;
      var tailFreq = lerp(
        lerp(moodTailFreq, Math.max(moodTailFreq, 1.90), this.musicIntensity * 0.55),
        0.38,
        napInt * 0.85
      );
      this.tailPhase += dt * Math.PI * 2 * tailFreq;
      var tailAmpDeg = (lerp(phys.tail.idleAmpDeg, phys.tail.fastAmpDeg, Math.max(this.kpmSmoothed, excitedInt * 0.85)) +
        this.musicIntensity * 3.6 + petInt * 7.2 + excitedInt * 4.5) * (1.0 - napInt * 0.65);

      // 6) Natural 135ms blink
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0 && this.blinkProgress < 0) {
        this.blinkProgress = 0;
        this.blinkTimer = 3.2 + Math.random() * 2.6;
      }
      if (this.blinkProgress >= 0) {
        this.blinkProgress += dt / 0.135;
        if (this.blinkProgress >= 1) {
          this.blinkProgress = -1;
          this.blinkAmount = 0;
        } else {
          var bp = this.blinkProgress;
          this.blinkAmount = bp < 0.42
            ? Math.sin((bp / 0.42) * (Math.PI / 2))
            : Math.cos(((bp - 0.42) / 0.58) * (Math.PI / 2));
        }
      } else {
        this.blinkAmount = 0;
      }

      // 7) Silky 2nd-Order Wireless Mouse Glide & C1 Key-to-Paw Kinematics
      this.mouseClickTap *= Math.exp(-dt * 16.0);
      if (this.mouseClickTap < 0.005) this.mouseClickTap = 0;

      var isFarOnMouse = this.rightHandMode === "mouse";
      var mouseTargetX = isFarOnMouse ? this.mouseTrackTargetX : 0.0;
      var mouseTargetY = isFarOnMouse ? this.mouseTrackTargetY : 0.0;
      var mouseGlideOmega = isFarOnMouse ? 48.0 : 22.0; // silky ~42ms glide when active, soft return when released
      stepCriticalSpring(this.mouseSpringX, mouseTargetX, mouseGlideOmega, dt, 0);
      stepCriticalSpring(this.mouseSpringY, mouseTargetY, mouseGlideOmega, dt, 0);

      // Feed live smooth mouse offset into peripherals BEFORE querying mousePt so paw & mouse move in 100% lockstep!
      this.peripherals.mouseOffsetX = this.mouseSpringX.x;
      this.peripherals.mouseOffsetY = this.mouseSpringY.x;

      var activeMouseBtn =
        this.pressedMouseButtons.has(this.mouseClickBtn) || this.mouseClickTap > 0.05
          ? this.mouseClickBtn
          : "rest";
      var mousePt = this.peripherals.getMouseTarget(activeMouseBtn, this._mousePt);

      // Light transit hop arc when right paw transitions from keyboard -> mouse
      if (isFarOnMouse && !this._wasFarOnMouse) {
        var handoffDist = Math.hypot(mousePt.x - this.farPaw.xSp.x, mousePt.y - this.farPaw.ySp.x);
        if (handoffDist > 12.0) {
          var hopH = clamp(handoffDist * 0.095, 4.0, 11.0);
          var hopOm = 36.0;
          this.farPaw.hopOmega = hopOm;
          this.farPaw.hopSp.v = Math.max(this.farPaw.hopSp.v * 0.3, hopH * Math.E * hopOm);
        }
      }
      this._wasFarOnMouse = isFarOnMouse;

      this._stepPawKinematics(this.nearPaw, nearRest.x, nearRest.y, dt, false, null, 0);
      this._stepPawKinematics(this.farPaw, farRest.x, farRest.y, dt, isFarOnMouse, mousePt, this.mouseClickTap);

      var nearReachDx = this.nearPaw.x - nearRest.x;
      var nearReachDy = this.nearPaw.y - nearRest.y;
      var farReachDx = this.farPaw.x - farRest.x;
      var farReachDy = this.farPaw.y - farRest.y;
      var bodyLeanX = clamp((nearReachDx + farReachDx) * 0.085, -5.0, 6.5);
      var bodyLeanY = clamp((nearReachDy + farReachDy) * 0.065, -3.5, 5.5);
      this.mouseLean = dampTau(this.mouseLean, isFarOnMouse ? 1.0 : 0.0, 0.12, dt);
      var mouseLeanX = this.mouseLean * (pers.mouseLeanPx || 0);

      // Update preallocated state object in-place (zero per-frame heap allocation!)
      var moodPitchDelta = napInt * 8.5 - yawnInt * 6.0 + petInt * 2.2;
      var moodRollDelta = petInt * 3.6 - napInt * 4.2 + yawnInt * 1.8;
      var earMoodPerkY = excitedInt * -2.0 + yawnInt * 1.2 + napInt * 1.5;

      var st = this._stateObj;
      st.zeroDeform = this.zeroDeform;
      st.yawDeg = this.yawDeg * (1.0 - napInt * 0.72);
      st.pitchDeg = clamp(this.pitchDeg + musicPitchBop + moodPitchDelta, -headCfg.maxPitchUpDeg, headCfg.maxPitchDownDeg + 3.5);
      st.rollDeg = clamp(this.rollDeg + musicRollBop + moodRollDelta, -11.5, 11.5);
      st.typingBow = this.typingBow;
      st.earRollSmooth = this.lpfEarRoll2;
      st.earPitchDownSmooth = this.lpfEarPitch2;
      st.earYawNSmooth = this.lpfEarYaw2;
      st.eyeGazeX = this.eyeGazeX;
      st.eyeGazeY = this.eyeGazeY;
      st.eyeScale = this.options.eyeScale;
      st.musicPlaying = this.musicPlaying;
      st.musicIntensity = this.musicIntensity;
      st.musicPhase = this.musicPhase;
      st.musicBeat = this.musicBeat;
      st.leftEarX = this.leftEarX.x;
      st.leftEarY = this.leftEarY.x + earMoodPerkY;
      st.rightEarX = this.rightEarX.x;
      st.rightEarY = this.rightEarY.x + earMoodPerkY;
      st.earTwitchDeg = earTwitchDeg;
      st.earSweepDeg = this.earSweepDeg;
      st.breathVal = breathVal;
      st.mouthOpen = this.mouthOpen;
      st.tongueExt = this.tongueExt;
      st.tonguePantPx = tonguePantPx;
      st.tonguePantScale = tonguePantScale;
      st.blinkAmount = this.blinkAmount;
      st.nearPawX = this.nearPaw.x;
      st.nearPawY = this.nearPaw.y;
      st.nearPawLift = this.nearPaw.lift;
      st.nearPawPress = this.nearPaw.press;
      st.farPawX = this.farPaw.x;
      st.farPawY = this.farPaw.y;
      st.farPawLift = this.farPaw.lift;
      st.farPawPress = this.farPaw.press;
      st.bodyLeanX = bodyLeanX;
      st.bodyLeanY = bodyLeanY;
      st.mouseLeanX = mouseLeanX;
      st.tailPhase = this.tailPhase;
      st.tailAmpDeg = tailAmpDeg;
      st.rightHandMode = this.rightHandMode;
      st.mouseNudgeX = this.mouseSpringX.x;
      st.mouseNudgeY = this.mouseSpringY.x;
      st.typingGazeWeight = typingGazeWeight;
      st.accessory = this.options.accessory;
      st.horizontalFlip = this.options.horizontalFlip;
      st.petIntensity = petInt;
      st.yawnIntensity = yawnInt;
      st.napIntensity = napInt;
      st.excitedIntensity = excitedInt;
      st.moodPhase = moodOut ? moodOut.moodPhase : 0;
      return st;
    }

    _shouldThrottleIdle(nowMs) {
      if (this.frisbee && this.frisbee.isActive()) return false;
      if (Math.abs(this.targetVisualRatio - this.renderVisualRatio) > 0.0004) return false;
      if (this.options.reducedMotion) return true;
      if (this.musicPlaying || this.musicIntensity > 0.01) return false;
      if (this.demoMode !== "live") return false;
      if (this.pressedKeys.size > 0 || this.pressedMouseButtons.size > 0) return false;
      if (this.mood && (this.mood.dragging || this.mood.petIntensity > 0.05 || this.mood.yawnIntensity > 0.05 || this.mood.excitedIntensity > 0.05)) return false;
      if (nowMs - this.lastInteractionMs < 3000) return false;
      if (this.nearPaw.dwell > 0 || this.farPaw.dwell > 0) return false;
      if (this.peripherals.hasActiveVisuals()) return false;
      return true;
    }

    renderOnce(dt, nowMsOverride) {
      var now = nowMsOverride !== undefined ? nowMsOverride : performance.now();
      this._applySmoothScale(dt);
      if (this.frisbee) {
        var fActive = this.frisbee.isActive();
        if (fActive && !this._wasFrisbeeActive) {
          if (this.stats) this.stats.recordFrisbeeThrow(now);
          if (this.mood) this.mood.wakeUp();
        }
        this._wasFrisbeeActive = fActive;
      }
      var state = this._computeState(dt, now);
      this.lastState = state;
      this.peripherals.update(dt, state);
      this.peripherals.render(state);
      if (this.frisbee) {
        this.frisbee.update(dt, state);
      }
      if (!this.frisbee || !this.frisbee.isDogAway()) {
        this.engine.render(state);
      }
      return state;
    }

    stepSimulation(frames, dt) {
      var count = Math.max(1, Math.min(Number(frames) || 1, 600));
      var stepDt = Number(dt) > 0 ? Number(dt) : 1 / 60;
      for (var i = 0; i < count; i++) {
        this.renderOnce(stepDt);
      }
      return this.getState();
    }

    start() {
      var self = this;
      this.lastTimestamp = performance.now();
      this.lastRenderedTs = this.lastTimestamp;
      this.renderOnce(0, this.lastTimestamp);

      var loop = function (ts) {
        var idle = self._shouldThrottleIdle(ts);
        self.isIdleThrottled = idle;

        // Idle >= 3s or reducedMotion: drop smoothly to ~22 FPS (45ms cadence) to save CPU/battery!
        if (idle && (ts - self.lastRenderedTs) < 45) {
          self.rafId = global.requestAnimationFrame(loop);
          return;
        }

        var dt = Math.min((ts - self.lastRenderedTs) / 1000, 0.06);
        self.lastRenderedTs = ts;
        self.lastTimestamp = ts;

        if (dt > 0.0005) {
          if (self.frameTimeCount < self.frameTimes.length) {
            self.frameTimes[self.frameTimeIdx] = dt;
            self.frameTimeSum += dt;
            self.frameTimeCount++;
          } else {
            self.frameTimeSum -= self.frameTimes[self.frameTimeIdx];
            self.frameTimes[self.frameTimeIdx] = dt;
            self.frameTimeSum += dt;
          }
          self.frameTimeIdx = (self.frameTimeIdx + 1) % self.frameTimes.length;
          self.fps = self.frameTimeCount / Math.max(self.frameTimeSum, 0.001);
        }

        self.renderOnce(dt, ts);
        self.rafId = global.requestAnimationFrame(loop);
      };

      this.rafId = global.requestAnimationFrame(loop);
    }

    getState() {
      var st = this.lastState || this._stateObj;
      var preset = this.engine.preset;
      var interactionMode =
        (this.frisbee && this.frisbee.isActive())
          ? "frisbee"
          : (st.typingGazeWeight || 0) > 0.25
            ? "typing"
            : this.rightHandMode === "mouse"
              ? "mouse"
              : "idle";

      return {
        ready: !!this.engine.ready,
        breed: preset.id,
        breedName: preset.name,
        sizeClass: preset.sizeClass,
        eyeScale: this.options.eyeScale,
        options: this.getOptions(),
        pressedKeys: Array.from(this.pressedKeys),
        pressedMouseButtons: Array.from(this.pressedMouseButtons),
        mouse: {
          nx: Math.round(this.pointerNX * 1000) / 1000,
          ny: Math.round(this.pointerNY * 1000) / 1000
        },
        interactionMode: interactionMode,
        rightHandMode: this.rightHandMode,
        musicPlaying: this.musicPlaying,
        musicIntensity: Math.round(this.musicIntensity * 1000) / 1000,
        mouthState: this.mouthState,
        mouthOverride: this.mouthOverride,
        mouthOpen: Math.round((st.mouthOpen || 0) * 1000) / 1000,
        tongueExt: Math.round((st.tongueExt || 0) * 1000) / 1000,
        head: {
          yawDeg: Math.round((st.yawDeg || 0) * 100) / 100,
          pitchDeg: Math.round((st.pitchDeg || 0) * 100) / 100,
          rollDeg: Math.round((st.rollDeg || 0) * 100) / 100,
          typingBow: Math.round((st.typingBow || 0) * 1000) / 1000,
          headTyPx: Math.round((this.engine.lastHeadTy || 0) * 100) / 100,
          faceRelDyPx: Math.round((this.engine.lastFaceRelDy || 0) * 100) / 100,
          muzzleRelDyPx: Math.round((this.engine.lastMuzzleRelDy || 0) * 100) / 100,
          hpRelDyPx: Math.round((this.engine.lastHpRelDy || 0) * 100) / 100
        },
        renderScale: Math.round(this.renderScale * 10000) / 10000,
        visualRatio: Math.round(this.renderVisualRatio * 100000) / 100000,
        ears: {
          leftRotDeg: Math.round((this.engine.lastLeftEarRotDeg || 0) * 1000) / 1000,
          rightRotDeg: Math.round((this.engine.lastRightEarRotDeg || 0) * 1000) / 1000
        },
        eyes: {
          gazeX: Math.round((st.eyeGazeX || 0) * 1000) / 1000,
          gazeY: Math.round((st.eyeGazeY || 0) * 1000) / 1000,
          blink: Math.round((st.blinkAmount || 0) * 1000) / 1000,
          scale: this.options.eyeScale
        },
        paws: {
          nearX: Math.round((st.nearPawX || 0) * 100) / 100,
          nearY: Math.round((st.nearPawY || 0) * 100) / 100,
          nearVx: Math.round((this.nearPaw.xSp.v || 0) * 10) / 10,
          nearVy: Math.round((this.nearPaw.ySp.v || 0) * 10) / 10,
          farX: Math.round((st.farPawX || 0) * 100) / 100,
          farY: Math.round((st.farPawY || 0) * 100) / 100,
          farVx: Math.round((this.farPaw.xSp.v || 0) * 10) / 10,
          farVy: Math.round((this.farPaw.ySp.v || 0) * 10) / 10
        },
        webgl: this.engine.getWebGLStats(),
        frisbee: this.frisbee ? this.frisbee.getState() : null,
        mood: this.mood
          ? {
              active: this.mood.activeMood,
              demo: this.mood.moodDemo,
              pet: Math.round(this.mood.petIntensity * 1000) / 1000,
              yawn: Math.round(this.mood.yawnIntensity * 1000) / 1000,
              nap: Math.round(this.mood.napIntensity * 1000) / 1000,
              excited: Math.round(this.mood.excitedIntensity * 1000) / 1000,
              dragging: this.mood.dragging
            }
          : null,
        stats: this.getStats(),
        activeBubbles: this.peripherals.getActiveBubbleCount(),
        keyCount: this.peripherals.keys.length,
        idleThrottled: this.isIdleThrottled,
        fps: Math.round(this.fps * 10) / 10
      };
    }
  }

  global.PotePup = global.PotePup || {};
  global.PotePup.PetController = PetController;
})(window);
