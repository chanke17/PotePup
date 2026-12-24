/* PotePup V2 Zero-Dependency Web Audio Real-Time Mechanical Switch Synthesizer
 * Profiles: 'off' | 'soft' | 'red' (linear thock) | 'brown' (tactile bump) | 'blue' (clicky jacket)
 * Pre-renders small deterministic AudioBuffer pools per profile (6 micro-pitch/level variants x down/up x normal/wide)
 * so fast typing has zero GC spikes, zero machine-gun repetition, and perceptual quadratic volume control.
 */
(function (global) {
  "use strict";

  var VALID_PROFILES = {
    off: true,
    soft: true,
    red: true,
    brown: true,
    blue: true
  };

  var WIDE_KEYS = {
    Space: true,
    Enter: true,
    NumpadEnter: true,
    ShiftLeft: true,
    ShiftRight: true,
    Backspace: true,
    CapsLock: true,
    Tab: true
  };

  var VARIANT_COUNT = 6;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function makeRng(seed) {
    var s = ((seed * 2654435761) + 1) >>> 0;
    return {
      uniform: function () {
        s = ((Math.imul(s, 1664525) + 1013904223) >>> 0);
        return ((s >>> 8) & 0xFFFFFF) / 0xFFFFFF;
      },
      bipolar: function () {
        return this.uniform() * 2 - 1;
      }
    };
  }

  /**
   * Add one percussive layer (band-limited decaying noise + decaying sine resonance) into Float32Array.
   */
  function addLayer(out, sr, at, noiseAmp, noiseLow, noiseHigh, noiseTau, toneAmp, toneHz, toneTau, rng) {
    var start = Math.floor(at * sr);
    if (start >= out.length) return;
    var aLow = noiseLow > 0 ? (1 - Math.exp((-2 * Math.PI * noiseLow) / sr)) : 0;
    var aHigh = noiseHigh > 0 ? (1 - Math.exp((-2 * Math.PI * noiseHigh) / sr)) : 0;
    var lp = 0;
    var hp = 0;
    var twoPiTone = 2 * Math.PI * toneHz;
    for (var i = start; i < out.length; i++) {
      var t = (i - start) / sr;
      var v = 0;
      if (noiseAmp > 0) {
        var nEnv = Math.exp(-t / noiseTau);
        if (nEnv > 1e-4) {
          lp += aLow * (rng.bipolar() - lp);
          var x = lp;
          if (aHigh > 0) {
            hp += aHigh * (x - hp);
            x -= hp;
          }
          v += noiseAmp * nEnv * x;
        }
      }
      if (toneAmp > 0 && toneHz > 0) {
        var tEnv = Math.exp(-t / toneTau);
        if (tEnv > 1e-4) {
          v += toneAmp * tEnv * Math.sin(twoPiTone * t);
        }
      }
      out[i] += v;
    }
  }

  function synthesizeMechBuffer(ctx, profile, down, wide, variantIdx) {
    var sr = ctx.sampleRate || 48000;
    var profId = profile === "red" ? 1 : profile === "brown" ? 2 : profile === "blue" ? 3 : 4;
    var rng = makeRng((variantIdx + 1) * 31 + (down ? 0 : 1) + (wide ? 2 : 0) + profId * 977);
    var pitch = 1 + 0.065 * rng.bipolar();
    var level = 1 + 0.09 * rng.bipolar();
    var body = (wide ? 152 : 228) * pitch;
    var duration = down ? (wide ? 0.125 : 0.082) : (wide ? 0.085 : 0.056);
    var len = Math.max(64, Math.floor(duration * sr));
    var data = new Float32Array(len);

    if (profile === "red") {
      // Linear switch: deep creamy "thock", smooth bottom-out, subtle release
      if (down) {
        addLayer(data, sr, 0.000, 0.56, 2350 * pitch, 0, 0.0062, 0.40, body, 0.020, rng);
        addLayer(data, sr, 0.000, 0.00, 0, 0, 0.001, 0.11, 1120 * pitch, 0.0042, rng);
      } else {
        addLayer(data, sr, 0.000, 0.23, 1950 * pitch, 0, 0.0042, 0.16, body * 1.15, 0.010, rng);
      }
    } else if (profile === "brown") {
      // Tactile switch: gentle crisp pre-bump (~8.5ms) followed by warm bottom-out
      if (down) {
        addLayer(data, sr, 0.000, 0.24, 5200 * pitch, 950, 0.0018, 0.06, 2100 * pitch, 0.0022, rng);
        addLayer(data, sr, 0.0085, 0.52, 2750 * pitch, 0, 0.0060, 0.35, body * 1.06, 0.018, rng);
      } else {
        addLayer(data, sr, 0.000, 0.26, 2400 * pitch, 0, 0.0042, 0.16, body * 1.20, 0.010, rng);
      }
    } else if (profile === "blue") {
      // Clicky switch: crisp click-jacket transient on down & up + solid keycap bottom-out
      if (down) {
        addLayer(data, sr, 0.000, 0.64, 9000 * pitch, 1850, 0.0015, 0.32, 3920 * pitch, 0.0026, rng);
        addLayer(data, sr, 0.011, 0.40, 2600 * pitch, 0, 0.0052, 0.28, body, 0.016, rng);
      } else {
        addLayer(data, sr, 0.000, 0.42, 8100 * pitch, 1650, 0.0012, 0.22, 3320 * pitch, 0.0022, rng);
        addLayer(data, sr, 0.006, 0.16, 2200 * pitch, 0, 0.0040, 0.10, body * 1.20, 0.008, rng);
      }
    }

    if (wide && down) {
      // Subtle stabilizer wire settle
      addLayer(data, sr, 0.019, 0.12, 3100 * pitch, 620, 0.0042, 0.055, 610 * pitch, 0.012, rng);
    }

    var peak = 1e-5;
    for (var i = 0; i < len; i++) {
      var a = Math.abs(data[i]);
      if (a > peak) peak = a;
    }
    var baseGain = (down ? 0.52 : 0.28) * level / peak;
    var fadeLen = Math.min(len, Math.floor(sr / 200));
    for (var j = 0; j < len; j++) {
      var g = baseGain;
      var rem = len - j;
      if (rem < fadeLen) g *= rem / fadeLen;
      data[j] *= g;
    }

    var buf = ctx.createBuffer(1, len, sr);
    buf.getChannelData(0).set(data);
    return buf;
  }

  class MechAudioEngine {
    constructor() {
      this.profile = "off"; // 'off' | 'soft' | 'red' | 'brown' | 'blue'
      this.lastActiveProfile = "soft";
      this.volume = 0.65;   // 0..1
      this.ctx = null;
      this.masterGain = null;
      this.bank = {};       // key: `${profile}:${down?1:0}:${wide?1:0}` -> AudioBuffer[]
      this.cursor = 0;
    }

    get enabled() {
      return this.profile !== "off";
    }

    set enabled(flag) {
      var on = !!flag;
      if (on) {
        if (this.profile === "off") {
          this.profile = this.lastActiveProfile || "soft";
        }
      } else {
        if (this.profile !== "off") {
          this.lastActiveProfile = this.profile;
        }
        this.profile = "off";
      }
    }

    setProfile(profile) {
      var p = typeof profile === "string" ? profile.trim().toLowerCase() : "off";
      if (!VALID_PROFILES[p]) p = "off";
      if (p !== "off") {
        this.lastActiveProfile = p;
      }
      this.profile = p;
      return this.profile;
    }

    setVolume(vol) {
      var n = Number(vol);
      if (!Number.isFinite(n)) return this.volume;
      this.volume = Math.round(clamp(n, 0, 1) * 1000) / 1000;
      if (this.masterGain && this.ctx) {
        var g = this.volume * this.volume;
        this.masterGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.015);
      }
      return this.volume;
    }

    _ensureCtx() {
      if (this.profile === "off" || this.volume <= 0.001) return null;
      if (!this.ctx) {
        var Ctor = global.AudioContext || global.webkitAudioContext;
        if (!Ctor) return null;
        try {
          this.ctx = new Ctor();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = this.volume * this.volume;
          this.masterGain.connect(this.ctx.destination);
        } catch (e) {
          return null;
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(function () {});
      }
      return this.ctx;
    }

    _getMechBuffer(ctx, profile, down, wide) {
      var key = profile + ":" + (down ? "1" : "0") + ":" + (wide ? "1" : "0");
      var list = this.bank[key];
      if (!list) {
        list = [];
        for (var i = 0; i < VARIANT_COUNT; i++) {
          list.push(synthesizeMechBuffer(ctx, profile, down, wide, i));
        }
        this.bank[key] = list;
      }
      this.cursor = (this.cursor + 1) % list.length;
      return list[this.cursor];
    }

    playKey(codeOrIsSpace) {
      var isWide = codeOrIsSpace === true || (typeof codeOrIsSpace === "string" && !!WIDE_KEYS[codeOrIsSpace]);
      var ctx = this._ensureCtx();
      if (!ctx || !this.masterGain) return;

      if (this.profile === "soft") {
        var t = ctx.currentTime;
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "triangle";
        var baseFreq = isWide ? 210 : 320 + Math.random() * 65;
        osc.frequency.setValueAtTime(baseFreq, t);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, t + 0.045);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.055);
        return;
      }

      var buf = this._getMechBuffer(ctx, this.profile, true, isWide);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.masterGain);
      src.start();
    }

    playKeyUp(code) {
      if (this.profile === "off" || this.profile === "soft") return;
      var ctx = this._ensureCtx();
      if (!ctx || !this.masterGain) return;
      var isWide = typeof code === "string" && !!WIDE_KEYS[code];
      var buf = this._getMechBuffer(ctx, this.profile, false, isWide);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.masterGain);
      src.start();
    }

    playMouseClick(btn) {
      var ctx = this._ensureCtx();
      if (!ctx || !this.masterGain) return;
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = this.profile === "blue" ? "triangle" : "sine";
      var startHz = btn === "right" ? 580 : btn === "middle" ? 430 : 520;
      osc.frequency.setValueAtTime(startHz, t);
      osc.frequency.exponentialRampToValueAtTime(startHz * 0.36, t + 0.028);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.036);
    }
  }

  global.PotePup = global.PotePup || {};
  global.PotePup.MechAudioEngine = MechAudioEngine;
  global.PotePup.SOUND_PROFILES = ["off", "soft", "red", "brown", "blue"];
})(window);
