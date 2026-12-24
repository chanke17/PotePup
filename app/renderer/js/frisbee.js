/* PotePup Interactive Desktop Frisbee Fetch Module (6-Pose 4-Beat Gait & Flat-Glide Edition)
 * - Driven by 100% ChatGPT hand-drawn natural-proportion action sprites
 *   (window.PotePupFrisbeeAssets: run_extend, run_gather, midair_leap, trot_carry, carry_extend, carry_gather)
 *   for all 5 breeds (golden, samoyed, husky, malamute, jack_russell).
 * - True Z-order bite occlusion across ALL carrying frames:
 *   Full Dog Sprite -> 3D Hand-Drawn Coral-Orange Frisbee -> Real Upper-Snout/Nose Foreground Mask ON TOP!
 *   Zero exposed pink tongue pixels across all 5 breeds.
 * - Direct Grab & Hold -> Flat Screen Fling (zero aiming dashed lines, zero high parabolic arc,
 *   zero rubber-ball bouncing; smooth low-altitude spinning flat glide with air drag & soft edge rebound).
 * - Native macOS bridge messages: frisbeeGrabStarted (on pointerdown) -> frisbeeThrown (on pointerup)
 *   -> frisbeeFinished (after settle-back). Zero drag interruption or jump during setArenaLayout.
 * - Relaxed, crystal-clear pacing (4.5 ~ 6.8s total):
 *   disc 240~380 px/s (1.5~2.3s glide), outbound chase 210~285 px/s, oblique mid-glide leap 420~480ms,
 *   landing cushion showcase 220~260ms, soft cosine arc turn 160~200ms (zero 1-frame hard flip),
 *   4-beat alternating return gait 175~235 px/s (carry_extend -> trot_carry -> carry_gather -> trot_carry)
 *   with synchronized 5~8px vertical bounce, +-3.5~5 deg spine rock, and contact squash & stretch.
 * - Zero real-time feGaussianBlur / feDropShadow filters; pooled dust & sparkle nodes for locked 60 FPS.
 */
(function (global) {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var STAGE_W = 540;
  var STAGE_H = 472;

  // Desk resting spot: left-front of mechanical keyboard, clear of all 5 breeds' bodies/paws & mouse
  var DESK_DISC_X = 186;
  var DESK_DISC_Y = 426;

  // Sitting dog desk home anchor in 540x472 stage coords (behind keyboard)
  var DOG_HOME_STAGE_X = 204;
  var DOG_HOME_STAGE_Y = 324;

  // Timing & physics constants (relaxed ~45-55% slower pacing; 4.5 ~ 6.8s total)
  var HIT_STOP_SEC = 0.035;
  var ANTICIPATE_DUR = 0.24;
  var LEAP_DUR = 0.415;         // 415ms active leap + 35ms hit-stop = 450ms total (strictly in 420~480ms)
  var LEAP_CATCH_U = 0.48;
  var SCOOP_DUR = 0.60;
  var CATCH_HOLD_DUR = 0.24;    // 240ms (strictly in 220~260ms)
  var TURN_BACK_DUR = 0.18;     // 180ms (strictly in 160~200ms)
  var SETTLE_SIT_DUR = 0.62;

  var DISC_MIN_SPEED = 240;     // px/s
  var DISC_MAX_SPEED = 380;     // px/s
  var DISC_GLIDE_MIN_DUR = 1.74; // s (strictly in 1.5~2.3s)
  var DISC_GLIDE_MAX_DUR = 2.26; // s
  var DISC_GLIDE_EXP = 1.75;    // realistic frisbee lift: holds speed while spinning fast, settles smoothly late
  var DISC_REBOUND_RESTITUTION = 0.76;
  var DRAG_SAMPLE_WINDOW_MS = 82;

  var DOG_SPRINT_MIN = 216;     // px/s (strictly in 210~285 px/s)
  var DOG_SPRINT_MAX = 276;     // px/s
  var DOG_RETURN_MIN = 178;     // px/s (strictly in 175~235 px/s)
  var DOG_RETURN_MAX = 214;     // px/s

  var RETURN_BEAT_POSES = ["carry_extend", "trot_carry", "carry_gather", "trot_carry"];
  var ALL_POSE_NAMES = ["run_extend", "run_gather", "midair_leap", "trot_carry", "carry_extend", "carry_gather"];
  var SNOUT_POSE_NAMES = ["midair_leap", "trot_carry", "carry_extend", "carry_gather"];

  var DUST_POOL_SIZE = 18;
  var SPARKLE_POOL_SIZE = 12;

  var NOTE_CFGS = [
    { side: "left",  off: 0.00, scale: 0.92 },
    { side: "right", off: 0.28, scale: 0.86 },
    { side: "left",  off: 0.56, scale: 0.84 },
    { side: "right", off: 0.82, scale: 0.90 }
  ];

  // Breed-specific natural scale matching each sitting breed's exact visual proportions on stage
  var BREED_SPRITE_SCALE = {
    golden:       0.88,
    samoyed:      0.90,
    husky:        0.89,
    malamute:     0.93,
    jack_russell: 0.82,
    shepherd:     0.92
  };

  // Subtle breed-specific clamped frisbee micro-offset (local sprite px) so disc nests deeply in jaws
  var BREED_DISC_NUDGE = {
    golden:       { dx: 8,  dy: 1,  rx: 29.5, ry: 11.8 },
    samoyed:      { dx: 8,  dy: 1,  rx: 28.5, ry: 11.5 },
    husky:        { dx: 9,  dy: 0,  rx: 28.5, ry: 11.5 },
    malamute:     { dx: 9,  dy: 1,  rx: 29.5, ry: 11.8 },
    jack_russell: { dx: 9,  dy: 1,  rx: 26.5, ry: 10.8 },
    shepherd:     { dx: 9,  dy: 0,  rx: 29.0, ry: 11.6 }
  };

  var _shepherdFrisbeeSynthesizing = false;
  function tintShepherdActionUri(uri, isSnoutMask, cb) {
    if (!uri || typeof document === "undefined") return;
    var im = new Image();
    im.onload = function () {
      var w = im.naturalWidth || im.width;
      var h = im.naturalHeight || im.height;
      if (!w || !h) return;
      var c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      var ctx = c.getContext("2d");
      ctx.drawImage(im, 0, 0);
      var id = ctx.getImageData(0, 0, w, h);
      var d = id.data;
      for (var y = 0; y < h; y++) {
        var ny = y / h;
        for (var x = 0; x < w; x++) {
          var i = (y * w + x) * 4;
          if (d[i + 3] < 8) continue;
          var r = d[i], g = d[i + 1], b = d[i + 2];
          // Preserve dark hand-drawn ink outlines & warm coral/pink tongue or disc pixels
          var lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          if (lum < 0.20) continue;
          if (r - g > 38 && r > 155) continue;
          var nx = x / w;
          // Snout mask or front muzzle region -> charcoal-black German Shepherd muzzle
          var isMuzzle = isSnoutMask || (nx > 0.78 && ny > 0.22 && ny < 0.62);
          // Gray dorsal saddle / upper back / upper tail / outer ear -> charcoal-black saddle
          var isDorsalSaddle = lum < 0.69 && (ny < 0.56 || nx < 0.28);
          if (isMuzzle || isDorsalSaddle) {
            var kShade = Math.max(0.11, Math.min(0.26, lum * 0.34));
            d[i]     = Math.round(255 * kShade * 1.12);
            d[i + 1] = Math.round(255 * kShade * 0.94);
            d[i + 2] = Math.round(255 * kShade * 0.84);
          } else {
            // White chest / cheeks / throat / forelegs / hindlegs / tail underside -> rich mahogany-tan
            var tShade = Math.max(0.38, Math.min(1.08, 0.32 + lum * 0.74));
            d[i]     = Math.min(255, Math.round(224 * tShade));
            d[i + 1] = Math.min(255, Math.round(154 * tShade));
            d[i + 2] = Math.min(255, Math.round(86 * tShade));
          }
        }
      }
      ctx.putImageData(id, 0, 0);
      cb(c.toDataURL("image/png"));
    };
    im.src = uri;
  }

  function ensureShepherdFrisbeeSprites(frisbeeInst) {
    var spriteAssets = global.PotePupFrisbeeAssets || (global.PotePup && global.PotePup.FRISBEE_ASSETS);
    if (!spriteAssets || spriteAssets.shepherd || !spriteAssets.husky) return;
    var cloned = JSON.parse(JSON.stringify(spriteAssets.husky));
    spriteAssets.shepherd = cloned;
    if (_shepherdFrisbeeSynthesizing) return;
    _shepherdFrisbeeSynthesizing = true;
    ALL_POSE_NAMES.forEach(function (pn) {
      var p = cloned.poses && cloned.poses[pn];
      if (!p) return;
      if (p.img) {
        tintShepherdActionUri(p.img, false, function (tintedUri) {
          p.img = tintedUri;
          if (frisbeeInst && frisbeeInst.currentBreedId === "shepherd" && frisbeeInst.arenaSvg) {
            var node = frisbeeInst.arenaSvg.querySelector("#fd-pose-" + pn + " image");
            if (node) node.setAttribute("href", tintedUri);
          }
        });
      }
      if (p.snoutMask) {
        tintShepherdActionUri(p.snoutMask, true, function (tintedMask) {
          p.snoutMask = tintedMask;
          if (frisbeeInst && frisbeeInst.currentBreedId === "shepherd" && frisbeeInst.arenaSvg) {
            var mNode = frisbeeInst.arenaSvg.querySelector("#fd-snout-" + pn + " image");
            if (mNode) mNode.setAttribute("href", tintedMask);
          }
        });
      }
    });
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    var x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function f1(n) {
    return n.toFixed(2);
  }

  function setAttr(el, name, val) {
    if (!el) return;
    var cache = el.__ppAttr;
    if (!cache) cache = el.__ppAttr = {};
    if (cache[name] !== val) {
      cache[name] = val;
      el.setAttribute(name, val);
    }
  }

  function setDisplay(el, val) {
    if (!el) return;
    if (el.__ppDisp !== val) {
      el.__ppDisp = val;
      el.style.display = val;
    }
  }

  /**
   * Build reusable pure-vector 3D hand-drawn coral-orange & cream sport frisbee markup
   * (ZERO feGaussianBlur / feDropShadow filters!).
   */
  function buildFrisbeeDiscMarkup(rx, ry, ids, includeSpin) {
    var rimDrop = ry * 0.34;
    var domeRx = rx * 0.86;
    var domeRy = ry * 0.78;
    var ringRx = rx * 0.64;
    var ringRy = ry * 0.56;
    var centerRx = rx * 0.34;
    var centerRy = ry * 0.28;
    var ink = "#3B261A";
    var strokeW = rx >= 24 ? "2.35" : "2.05";

    var lowerRimD =
      "M" + f1(-rx) + ",0" +
      " A" + f1(rx) + "," + f1(ry) + " 0 0,0 " + f1(rx) + ",0" +
      " L" + f1(rx) + "," + f1(rimDrop) +
      " A" + f1(rx) + "," + f1(ry * 1.04) + " 0 0,1 " + f1(-rx) + "," + f1(rimDrop) + " Z";

    var spinGroup = "";
    if (includeSpin) {
      var sy = (ry / rx).toFixed(4);
      var rSpin = (rx * 0.74).toFixed(2);
      var rSpinIn = (rx * 0.48).toFixed(2);
      spinGroup =
        '<g transform="scale(1,' + sy + ')">' +
          '<g id="' + ids.spinId + '">' +
            '<path d="M' + f1(-rSpin * 0.72) + "," + f1(-rSpin * 0.48) +
              " A" + rSpin + "," + rSpin + " 0 0,1 " + f1(rSpin * 0.76) + "," + f1(-rSpin * 0.32) +
              '" fill="none" stroke="#FFF8EE" stroke-width="2.4" stroke-linecap="round" opacity="0.86" />' +
            '<path d="M' + f1(rSpinIn * 0.65) + "," + f1(rSpinIn * 0.42) +
              " A" + rSpinIn + "," + rSpinIn + " 0 0,1 " + f1(-rSpinIn * 0.74) + "," + f1(rSpinIn * 0.24) +
              '" fill="none" stroke="#FFE1C4" stroke-width="1.9" stroke-linecap="round" opacity="0.78" />' +
            '<circle cx="' + f1(rSpin * 0.80) + '" cy="' + f1(rSpin * 0.08) + '" r="2.0" fill="#FFF8EE" opacity="0.88" />' +
          "</g>" +
        "</g>";
    }

    return (
      '<path d="' + lowerRimD + '" fill="url(#' + ids.rimGrad + ')" stroke="' + ink + '" stroke-width="' + strokeW + '" stroke-linejoin="round" />' +
      '<ellipse cx="0" cy="0" rx="' + f1(rx) + '" ry="' + f1(ry) + '" fill="url(#' + ids.topGrad + ')" stroke="' + ink + '" stroke-width="' + strokeW + '" />' +
      '<ellipse cx="0" cy="' + f1(-ry * 0.08) + '" rx="' + f1(domeRx) + '" ry="' + f1(domeRy) + '" fill="none" stroke="#FFF7EC" stroke-width="' + (rx >= 24 ? "2.4" : "1.9") + '" opacity="0.92" />' +
      '<ellipse cx="0" cy="' + f1(-ry * 0.12) + '" rx="' + f1(ringRx) + '" ry="' + f1(ringRy) + '" fill="none" stroke="#D95D38" stroke-width="1.25" opacity="0.62" />' +
      '<ellipse cx="0" cy="' + f1(-ry * 0.14) + '" rx="' + f1(centerRx) + '" ry="' + f1(centerRy) + '" fill="#FFF6EA" stroke="' + ink + '" stroke-width="1.35" opacity="0.92" />' +
      '<circle cx="0" cy="' + f1(-ry * 0.12) + '" r="' + f1(Math.max(1.8, rx * 0.09)) + '" fill="#F07B4E" />' +
      '<path d="M' + f1(-rx * 0.72) + "," + f1(-ry * 0.34) +
        " Q" + f1(-rx * 0.25) + "," + f1(-ry * 0.86) + " " + f1(rx * 0.38) + "," + f1(-ry * 0.62) +
        '" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" opacity="0.58" />' +
      spinGroup
    );
  }

  /**
   * Classic Over-Ear Esports Gaming Headset tailored for side-profile action sprites
   * (origin (0,0) anchored at headCrown temple/ear mount, facing RIGHT).
   */
  function buildActionHeadsetMarkup(ids) {
    var ink = "#3B261A";
    function noteShape(isDouble, fillCol) {
      if (isDouble) {
        return (
          '<g stroke="' + ink + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M-2.2,2.2 L-2.2,-10.0 L7.4,-12.2 L7.4,-0.2" fill="none" />' +
            '<path d="M-2.2,-7.4 L7.4,-9.6" fill="none" stroke-width="2.2" />' +
            '<ellipse cx="-4.6" cy="2.5" rx="3.2" ry="2.35" transform="rotate(-18 -4.6 2.5)" fill="' + fillCol + '" />' +
            '<ellipse cx="4.9" cy="0.4" rx="3.2" ry="2.35" transform="rotate(-18 4.9 0.4)" fill="' + fillCol + '" />' +
          "</g>"
        );
      }
      return (
        '<g stroke="' + ink + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M1.2,1.6 L1.2,-10.8 C4.4,-9.8 6.4,-7.5 5.5,-4.6" fill="none" />' +
          '<ellipse cx="-1.5" cy="1.9" rx="3.35" ry="2.45" transform="rotate(-20 -1.5 1.9)" fill="' + fillCol + '" />' +
        "</g>"
      );
    }

    var defs =
      '<linearGradient id="' + ids.hpShell + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
        '<stop offset="0%" stop-color="#4A403B" />' +
        '<stop offset="55%" stop-color="#362E2A" />' +
        '<stop offset="100%" stop-color="#27211E" />' +
      "</linearGradient>" +
      '<linearGradient id="' + ids.hpCush + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
        '<stop offset="0%" stop-color="#61544C" />' +
        '<stop offset="100%" stop-color="#3B322D" />' +
      "</linearGradient>" +
      '<linearGradient id="' + ids.hpMetal + '" x1="0%" y1="0%" x2="100%" y2="0%">' +
        '<stop offset="0%" stop-color="#DFD9D2" />' +
        '<stop offset="55%" stop-color="#ABA299" />' +
        '<stop offset="100%" stop-color="#7E756E" />' +
      "</linearGradient>";

    var farMarkup =
      '<g id="fd-hp-far" opacity="0" style="display:none">' +
        '<ellipse cx="24" cy="-2" rx="10" ry="15" fill="url(#' + ids.hpShell + ')" stroke="' + ink + '" stroke-width="2.1" />' +
        '<path d="M26,-11 C32,-6 32,6 26,11" fill="none" stroke="#F5A34A" stroke-width="2.2" stroke-linecap="round" opacity="0.88" />' +
      "</g>";

    var frontMarkup =
      '<g id="fd-hp-front" opacity="0" style="display:none">' +
        '<path d="M-8,-14 C-4,-34 18,-36 25,-16" fill="none" stroke="' + ink + '" stroke-width="12.0" stroke-linecap="round" />' +
        '<path d="M-8,-14 C-4,-34 18,-36 25,-16" fill="none" stroke="url(#' + ids.hpShell + ')" stroke-width="7.8" stroke-linecap="round" />' +
        '<path d="M-5,-18 C-1,-32 16,-33 22,-18" fill="none" stroke="#7A6C65" stroke-width="1.8" stroke-linecap="round" opacity="0.62" />' +
        '<path d="M-8,-15 L-7,-5" stroke="' + ink + '" stroke-width="6.2" stroke-linecap="round" />' +
        '<path d="M-8,-15 L-7,-5" stroke="url(#' + ids.hpMetal + ')" stroke-width="3.4" stroke-linecap="round" />' +
        '<path d="M-7,-6 C-15,-4 -18,2 -17,8 M-7,-6 C0,-4 3,2 2,8" fill="none" stroke="' + ink + '" stroke-width="4.4" stroke-linecap="round" />' +
        '<path d="M-7,-6 C-15,-4 -18,2 -17,8 M-7,-6 C0,-4 3,2 2,8" fill="none" stroke="url(#' + ids.hpMetal + ')" stroke-width="2.3" stroke-linecap="round" />' +
        '<ellipse cx="-4.5" cy="9" rx="13.5" ry="17.2" fill="url(#' + ids.hpCush + ')" stroke="' + ink + '" stroke-width="2.3" />' +
        '<ellipse cx="-8.0" cy="9" rx="12.2" ry="15.8" fill="url(#' + ids.hpShell + ')" stroke="' + ink + '" stroke-width="2.3" />' +
        '<ellipse id="fd-hp-ring-glow" cx="-8.0" cy="9" rx="8.4" ry="11.2" fill="none" stroke="#F5A34A" stroke-width="3.6" opacity="0.34" />' +
        '<ellipse id="fd-hp-ring" cx="-8.0" cy="9" rx="8.4" ry="11.2" fill="none" stroke="#F5A34A" stroke-width="2.0" opacity="0.92" />' +
        '<ellipse cx="-8.0" cy="9" rx="8.4" ry="11.2" fill="none" stroke="#FFBE6B" stroke-width="0.9" opacity="0.90" />' +
        '<ellipse cx="-8.0" cy="9" rx="5.0" ry="6.8" fill="#2E2724" stroke="' + ink + '" stroke-width="1.3" />' +
        '<circle cx="-8.0" cy="9" r="1.7" fill="#F5A34A" opacity="0.90" />' +
        '<circle cx="-17.0" cy="8.5" r="2.7" fill="url(#' + ids.hpMetal + ')" stroke="' + ink + '" stroke-width="1.3" />' +
        '<circle cx="1.8" cy="8.5" r="2.7" fill="url(#' + ids.hpMetal + ')" stroke="' + ink + '" stroke-width="1.3" />' +
        '<path d="M-2,20 C4,28 14,31 23,28" fill="none" stroke="' + ink + '" stroke-width="4.2" stroke-linecap="round" />' +
        '<path d="M-2,20 C4,28 14,31 23,28" fill="none" stroke="#362F2B" stroke-width="2.1" stroke-linecap="round" />' +
        '<ellipse cx="25.5" cy="27.2" rx="5.0" ry="3.4" transform="rotate(-14 25.5 27.2)" fill="#3B332F" stroke="' + ink + '" stroke-width="1.8" />' +
        '<ellipse cx="24.5" cy="26.0" rx="1.6" ry="0.7" transform="rotate(-14 24.5 26.0)" fill="#8C7E75" opacity="0.75" />' +
        '<g id="fd-hp-notes" opacity="0" style="display:none">' +
          '<g id="fd-hp-note-0" opacity="0">' + noteShape(false, "#F5A34A") + "</g>" +
          '<g id="fd-hp-note-1" opacity="0">' + noteShape(true, "#5A4437") + "</g>" +
          '<g id="fd-hp-note-2" opacity="0">' + noteShape(true, "#F5A34A") + "</g>" +
          '<g id="fd-hp-note-3" opacity="0">' + noteShape(false, "#5A4437") + "</g>" +
        "</g>" +
      "</g>";

    return { defs: defs, far: farMarkup, front: frontMarkup };
  }

  class PetFrisbeeSystem {
    constructor(opts) {
      this.controller = opts.controller;
      this.engine = opts.engine;
      this.stageWrap = opts.stageWrap;     // #pet-stage
      this.scaleBox = opts.scaleBox;       // #pet-scale-box
      this.isNative = !!opts.isNative;
      this.onNativeMessage = opts.onNativeMessage || null;

      this.arenaSvg = document.getElementById("pet-frisbee-arena");
      this.propSvg = document.getElementById("pet-frisbee-prop");

      // Native full-screen arena layout state (strictly conforming to setArenaLayout contract)
      this.arenaLayout = {
        active: false,
        arenaWidth: STAGE_W,
        arenaHeight: STAGE_H,
        deskX: STAGE_W * 0.5,
        deskY: STAGE_H * 0.5,
        visualRatio: 1.0
      };

      // 7-stage state machine:
      // 'IDLE' | 'ANTICIPATE' | 'SPRINT_OUT' | 'MIDAIR_LEAP' | 'GROUND_SCOOP' | 'CATCH_HOLD' | 'TURN_BACK' | 'TROT_BACK' | 'SETTLE_SIT'
      this.phase = "IDLE";
      this.phaseTime = 0;
      this.throwElapsed = 0;
      this.branch = "midair"; // 'midair' | 'ground'
      this.requestedMode = "auto";
      this.hitStopRemaining = 0;
      this.midairCatchCount = 0;
      this.groundCatchCount = 0;
      this.throwCount = 0;
      this.autoToggleParity = 0;

      // Telemetry for quantitative verification
      this.timings = {
        totalDur: 0,
        glideDur: 0,
        launchSpeed: 0,
        maxDiscZ: 0,
        sprintSpeedAvg: 0,
        sprintSpeedMax: 0,
        leapDur: 0,
        holdDur: 0,
        turnDur: 0,
        returnSpeedAvg: 0,
        returnSpeedCruise: 0
      };
      this._sprintDistAccum = 0;
      this._sprintTimeAccum = 0;
      this._returnDistAccum = 0;
      this._returnTimeAccum = 0;

      // Flat-gliding frisbee kinematics (in arena pixel coordinates; zero parabolic arc!)
      this.disc = {
        state: "desk", // 'desk' | 'held' | 'glide' | 'ground' | 'carried'
        x: DESK_DISC_X,
        y: DESK_DISC_Y,
        z: 0,
        vx: 0,
        vy: 0,
        dirX: 1,
        dirY: 0,
        reboundScale: 1.0,
        launchSpeed: 0,
        glideElapsed: 0,
        glideDur: 1.95,
        predictedGlideDur: 1.95,
        restX: DESK_DISC_X,
        restY: DESK_DISC_Y,
        maxZ: 0,
        edgeBounces: 0,
        catchTime: 1.4,
        catchX: 0,
        catchY: 0,
        catchZ: 12,
        spinDeg: 0,
        spinSpeed: 640,
        tiltDeg: 0,
        bankDeg: 0,
        heldScale: 1.0
      };

      // Sprite dog kinematics (in arena pixel coordinates)
      this.dog = {
        x: DOG_HOME_STAGE_X,
        y: DOG_HOME_STAGE_Y,
        z: 0,
        homeX: DOG_HOME_STAGE_X,
        homeY: DOG_HOME_STAGE_Y,
        dirX: 1,
        renderScaleX: 1,
        vx: 0,
        vy: 0,
        speed: 0,
        gaitPhase: 0,
        returnBeat: 1,
        activePose: "run_extend",
        dustCooldown: 0,
        // Outbound chase planning (midair oblique flanking)
        sprintStartX: 0,
        sprintStartY: 0,
        sprintLaunchX: 0,
        sprintLaunchY: 0,
        sprintLaunchAt: 0.9,
        sprintArcOffset: 0,
        // Midair leap
        leapStartX: 0,
        leapStartY: 0,
        leapCatchX: 0,
        leapCatchY: 0,
        leapCatchZ: 44,
        leapCatchPitch: 12,
        leapEndX: 0,
        leapEndY: 0,
        leapDur: LEAP_DUR,
        leapCatchU: LEAP_CATCH_U,
        leapCaught: false,
        // Ground scoop
        scoopStartX: 0,
        scoopStartY: 0,
        scoopPicked: false,
        // Soft arc turn
        turnStartX: 0,
        turnStartY: 0,
        turnFromDir: 1,
        turnToDir: -1,
        turnDur: TURN_BACK_DUR,
        // Return trot
        returnStartDist: 300,
        returnCruiseSpd: 205,
        // Settle sit
        settleStartDir: 1,
        settleDropped: false,
        // Organic motion polish
        spinePitch: 0,
        bodyDrop: 0,
        squashX: 1.0,
        squashY: 1.0,
        scaleMul: 1.0
      };

      // Direct Grab & Hold -> Flat Screen Fling state (ZERO aiming dashed lines!)
      this.drag = {
        active: false,
        pointerId: null,
        startClientX: 0,
        startClientY: 0,
        curClientX: 0,
        curClientY: 0,
        grabDeskX: STAGE_W * 0.5,
        grabDeskY: STAGE_H * 0.5,
        samples: [], // rolling 60~90ms ring buffer: [{ x, y, t }]
        velX: 0,
        velY: 0,
        movedDist: 0
      };
      this._throwDeskX = STAGE_W * 0.5;
      this._throwDeskY = STAGE_H * 0.5;

      // Pooled VFX
      this.dustPool = [];
      this.sparklePool = [];

      // Cached arena metrics (zero per-frame DOM layout reads!)
      this._metrics = {
        arenaW: STAGE_W,
        arenaH: STAGE_H,
        deskX: STAGE_W * 0.5,
        deskY: STAGE_H * 0.5,
        stageScale: 1.0,
        minX: 60,
        maxX: STAGE_W - 60,
        minY: 80,
        maxY: STAGE_H - 60
      };

      this.currentBreedId = null;
      this.frisbeeSupported = true;
      this.spritePack = null;
      this.spriteScale = 0.88;
      this.discNudge = BREED_DISC_NUDGE.golden;
      this.dogEl = null;
      this.arenaEl = null;
      this.propEl = null;
      this._sittingHidden = false;
      this._deskPopTimer = 0;
      this._cachedDeskX = STAGE_W * 0.5;
      this._cachedDeskY = STAGE_H * 0.5;
      this._cachedStageScale = 1.0;
      this._metricsDirty = true;

      this._initPropLayer();
      this._initArenaLayer();
      this.setBreed(this.engine.preset.id);
      this._syncArenaViewportSize();

      var self = this;
      global.addEventListener("resize", function () {
        self._metricsDirty = true;
        if (!self.arenaLayout.active) {
          self._syncArenaViewportSize();
        }
      }, { passive: true });
    }

    invalidateMetrics() {
      this._metricsDirty = true;
    }

    _hasNativeHandler() {
      return !!(
        global.webkit &&
        global.webkit.messageHandlers &&
        global.webkit.messageHandlers.potepup &&
        typeof global.webkit.messageHandlers.potepup.postMessage === "function"
      );
    }

    _postNative(msg) {
      if (typeof this.onNativeMessage === "function") {
        try { this.onNativeMessage(msg); } catch (e) {}
      }
      if (this._hasNativeHandler()) {
        try {
          global.webkit.messageHandlers.potepup.postMessage(msg);
          return true;
        } catch (e2) {
          // Ignore native handler errors
        }
      }
      return false;
    }

    /* =========================================================================
     * Desk Resting Mini Frisbee Prop (#pet-frisbee-prop inside #pet-stage)
     * ========================================================================= */
    _initPropLayer() {
      if (!this.propSvg) return;
      this.propSvg.setAttribute("xmlns", SVG_NS);
      this.propSvg.setAttribute("viewBox", "0 0 " + STAGE_W + " " + STAGE_H);

      var ids = {
        topGrad: "pp-prop-disc-top",
        rimGrad: "pp-prop-disc-rim",
        shadowGrad: "pp-prop-disc-sh",
        spinId: "pp-prop-disc-spin"
      };

      this.propSvg.innerHTML =
        "<defs>" +
          '<radialGradient id="' + ids.shadowGrad + '" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="#3B261A" stop-opacity="0.28" />' +
            '<stop offset="68%" stop-color="#3B261A" stop-opacity="0.14" />' +
            '<stop offset="100%" stop-color="#3B261A" stop-opacity="0" />' +
          "</radialGradient>" +
          '<linearGradient id="' + ids.topGrad + '" x1="15%" y1="5%" x2="85%" y2="95%">' +
            '<stop offset="0%" stop-color="#FFA577" />' +
            '<stop offset="48%" stop-color="#F27D52" />' +
            '<stop offset="100%" stop-color="#DD5F38" />' +
          "</linearGradient>" +
          '<linearGradient id="' + ids.rimGrad + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#D95D38" />' +
            '<stop offset="100%" stop-color="#B84323" />' +
          "</linearGradient>" +
        "</defs>" +
        '<g id="desk-frisbee-root" transform="translate(' + DESK_DISC_X + "," + DESK_DISC_Y + ')">' +
          '<ellipse id="desk-frisbee-shadow" cx="2" cy="7.5" rx="30" ry="12.5" fill="url(#' + ids.shadowGrad + ')" />' +
          '<g id="desk-frisbee-hit" class="desk-frisbee-hit" role="button" aria-label="按住拿起小飞盘往屏幕上平直甩出">' +
            '<g id="desk-frisbee-body" transform="rotate(-11)">' +
              buildFrisbeeDiscMarkup(28.0, 12.0, ids, false) +
            "</g>" +
            '<ellipse cx="0" cy="0" rx="36" ry="22" fill="rgba(0,0,0,0.001)" />' +
          "</g>" +
        "</g>";

      this.propEl = {
        root: this.propSvg.querySelector("#desk-frisbee-root"),
        hit: this.propSvg.querySelector("#desk-frisbee-hit"),
        body: this.propSvg.querySelector("#desk-frisbee-body"),
        shadow: this.propSvg.querySelector("#desk-frisbee-shadow")
      };

      this._bindPropInteractions();
    }

    _pushDragSample(x, y, nowMs) {
      var samples = this.drag.samples;
      samples.push({ x: x, y: y, t: nowMs });
      // Prune samples older than DRAG_SAMPLE_WINDOW_MS (keeping at least 2 recent points)
      var cutoff = nowMs - DRAG_SAMPLE_WINDOW_MS;
      while (samples.length > 2 && samples[1].t < cutoff) {
        samples.shift();
      }
      if (samples.length > 24) {
        samples.splice(0, samples.length - 24);
      }
    }

    _computeDragVelocity(nowMs) {
      var samples = this.drag.samples;
      if (!samples || samples.length < 2) {
        return { vx: 0, vy: 0 };
      }
      var newest = samples[samples.length - 1];
      // If pointer stopped moving for > 130ms before release, decay release speed gently
      var staleMs = Math.max(0, nowMs - newest.t);
      var staleFade = staleMs > 95 ? Math.exp(-(staleMs - 95) / 65) : 1.0;

      // Pick oldest sample inside the 60~90ms trailing window
      var oldest = samples[0];
      for (var i = samples.length - 2; i >= 0; i--) {
        oldest = samples[i];
        if (newest.t - oldest.t >= 60) {
          break;
        }
      }
      var dtSec = Math.max(0.014, (newest.t - oldest.t) / 1000);
      return {
        vx: ((newest.x - oldest.x) / dtSec) * staleFade,
        vy: ((newest.y - oldest.y) / dtSec) * staleFade
      };
    }

    _bindPropInteractions() {
      var self = this;
      if (!this.propEl || !this.propEl.hit) return;
      var hit = this.propEl.hit;

      function startGrab(clientX, clientY, pointerId) {
        if (!self.frisbeeSupported || self.isActive()) return;
        self._syncArenaViewportSize();
        var m = self.getArenaMetrics(true);
        var now = performance.now();

        self.drag.active = true;
        self.drag.pointerId = pointerId;
        self.drag.startClientX = clientX;
        self.drag.startClientY = clientY;
        self.drag.curClientX = clientX;
        self.drag.curClientY = clientY;
        self.drag.grabDeskX = m.deskX;
        self.drag.grabDeskY = m.deskY;
        self.drag.samples = [{ x: clientX, y: clientY, t: now }];
        self.drag.velX = 0;
        self.drag.velY = 0;
        self.drag.movedDist = 0;

        hit.classList.add("dragging");
        document.body.setAttribute("data-frisbee-grab", "1");

        // Immediately lift the frisbee into hand under the cursor (zero aiming lines!)
        self._setPropVisible(false);
        self.disc.state = "held";
        self.disc.x = clamp(clientX, 24, m.arenaW - 24);
        self.disc.y = clamp(clientY, 24, m.arenaH - 24);
        self.disc.z = 12;
        self.disc.vx = 0;
        self.disc.vy = 0;
        self.disc.tiltDeg = -9;
        self.disc.bankDeg = 4;
        self.disc.heldScale = 1.12;
        self._renderFlyingDisc(m);

        // Native bridge: immediately request 0-delay fullscreen arena expansion on pointerdown
        if (!self.arenaLayout.active && self._hasNativeHandler()) {
          self._postNative({ type: "frisbeeGrabStarted" });
        }
      }

      hit.addEventListener("pointerdown", function (ev) {
        if (ev.button !== 0 && ev.pointerType === "mouse") return;
        if (self.isActive()) return;
        ev.preventDefault();
        ev.stopPropagation();
        startGrab(ev.clientX, ev.clientY, ev.pointerId);
      });

      // Fallback mousedown guard for synthetic mouse-only tests when PointerEvents aren't dispatched
      hit.addEventListener("mousedown", function (ev) {
        if (ev.button !== 0) return;
        if (self.drag.active || self.isActive()) return;
        ev.preventDefault();
        ev.stopPropagation();
        startGrab(ev.clientX, ev.clientY, null);
      });

      function onMove(clientX, clientY, pointerId) {
        if (!self.drag.active) return;
        if (self.drag.pointerId !== null && pointerId !== null && pointerId !== self.drag.pointerId) return;
        var now = performance.now();
        self._pushDragSample(clientX, clientY, now);
        var vel = self._computeDragVelocity(now);
        self.drag.velX = vel.vx;
        self.drag.velY = vel.vy;
        self.drag.curClientX = clientX;
        self.drag.curClientY = clientY;
        self.drag.movedDist = Math.max(
          self.drag.movedDist,
          Math.hypot(clientX - self.drag.startClientX, clientY - self.drag.startClientY)
        );

        var m = self.getArenaMetrics();
        self.disc.state = "held";
        self.disc.x = clamp(clientX, 24, m.arenaW - 24);
        self.disc.y = clamp(clientY, 24, m.arenaH - 24);
        self.disc.z = 12;
        self.disc.tiltDeg = clamp(vel.vx * 0.012 - 4, -18, 16);
        self.disc.bankDeg = clamp(4 + Math.hypot(vel.vx, vel.vy) * 0.004, 3, 9);
        self.disc.spinDeg += clamp(Math.hypot(vel.vx, vel.vy) * 0.012, 0, 9);
        self.disc.heldScale = 1.12;
        self._renderFlyingDisc(m);
      }

      global.addEventListener("pointermove", function (ev) {
        onMove(ev.clientX, ev.clientY, ev.pointerId);
      }, { passive: true });

      global.addEventListener("mousemove", function (ev) {
        if (self.drag.active && self.drag.pointerId === null) {
          onMove(ev.clientX, ev.clientY, null);
        }
      }, { passive: true });

      function finishGrab(clientX, clientY, pointerId, cancelled) {
        if (!self.drag.active) return;
        if (self.drag.pointerId !== null && pointerId !== null && pointerId !== undefined && pointerId !== self.drag.pointerId) return;

        var now = performance.now();
        if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
          self._pushDragSample(clientX, clientY, now);
          self.drag.curClientX = clientX;
          self.drag.curClientY = clientY;
        }
        var vel = self._computeDragVelocity(now);
        var startX = self.drag.startClientX;
        var startY = self.drag.startClientY;
        var curX = self.drag.curClientX;
        var curY = self.drag.curClientY;
        var movedDist = Math.max(self.drag.movedDist, Math.hypot(curX - startX, curY - startY));

        self.drag.active = false;
        self.drag.pointerId = null;
        self.drag.samples = [];
        if (self.propEl && self.propEl.hit) {
          self.propEl.hit.classList.remove("dragging");
        }
        document.body.removeAttribute("data-frisbee-grab");

        if (cancelled) {
          self.disc.state = "desk";
          self.disc.z = 0;
          self.disc.heldScale = 1.0;
          self._renderFlyingDisc(self.getArenaMetrics());
          self._setPropVisible(true);
          if (self._hasNativeHandler() || typeof self.onNativeMessage === "function") {
            self._postNative({ type: "frisbeeGrabCancelled" });
          }
          return;
        }

        var m = self.getArenaMetrics(true);
        var releaseX = clamp(self.disc.x, m.minX, m.maxX);
        var releaseY = clamp(self.disc.y, m.minY, m.maxY);

        // Compute direct flat screen fling velocity strictly clamped to [240, 380] px/s
        var rawSpd = Math.hypot(vel.vx, vel.vy);
        var dirX, dirY, speed;
        if (rawSpd >= 45) {
          dirX = vel.vx / rawSpd;
          dirY = vel.vy / rawSpd;
          // Comfortable mapping: gentle flick -> 240..285, crisp fling -> 310..380 (hard-capped at 380!)
          speed = clamp(220 + rawSpd * 0.24, DISC_MIN_SPEED, DISC_MAX_SPEED);
        } else if (movedDist >= 16) {
          var ddx = curX - startX;
          var ddy = curY - startY;
          var dmag = Math.hypot(ddx, ddy) || 1;
          dirX = ddx / dmag;
          dirY = ddy / dmag;
          speed = clamp(240 + movedDist * 0.55, DISC_MIN_SPEED, DISC_MAX_SPEED);
        } else {
          // Simple tap/click on mini frisbee -> straight flat glide toward the widest open side of screen
          var goRight = (m.maxX - m.deskX) >= (m.deskX - m.minX);
          var ang = (Math.random() - 0.5) * 0.20;
          dirX = (goRight ? 1 : -1) * Math.cos(ang);
          dirY = Math.sin(ang) - 0.05;
          var nmag = Math.hypot(dirX, dirY) || 1;
          dirX /= nmag;
          dirY /= nmag;
          speed = 335;
        }

        var finalVx = Math.round(dirX * speed * 10) / 10;
        var finalVy = Math.round(dirY * speed * 10) / 10;

        // Native bridge: immediately notify frisbeeThrown on pointerup (enables fullscreen click-through)
        if (self._hasNativeHandler() || typeof self.onNativeMessage === "function") {
          self._postNative({
            type: "frisbeeThrown",
            vx: finalVx,
            vy: finalVy
          });
        }

        self.throwFrisbee({
          mode: "auto",
          startX: releaseX,
          startY: releaseY,
          vx: finalVx,
          vy: finalVy,
          fromGrab: true
        });
      }

      global.addEventListener("pointerup", function (ev) {
        finishGrab(ev.clientX, ev.clientY, ev.pointerId, false);
      });
      global.addEventListener("pointercancel", function (ev) {
        finishGrab(ev.clientX, ev.clientY, ev.pointerId, true);
      });
      global.addEventListener("keydown", function (ev) {
        if (self.drag.active && ev.key === "Escape") {
          finishGrab(self.drag.curClientX, self.drag.curClientY, self.drag.pointerId, true);
        }
      });
      global.addEventListener("mouseup", function (ev) {
        if (self.drag.active && self.drag.pointerId === null) {
          finishGrab(ev.clientX, ev.clientY, null, false);
        }
      });
    }

    /* =========================================================================
     * Full-Viewport / Native Full-Screen Arena Overlay (#pet-frisbee-arena)
     * ZERO aiming lines / ZERO dashed preview SVGs!
     * ========================================================================= */
    _initArenaLayer() {
      if (!this.arenaSvg) return;
      this.arenaSvg.setAttribute("xmlns", SVG_NS);

      var discIds = {
        topGrad: "fd-fly-disc-top",
        rimGrad: "fd-fly-disc-rim",
        spinId: "fd-fly-disc-spin"
      };

      var dustNodes = [];
      for (var i = 0; i < DUST_POOL_SIZE; i++) {
        dustNodes.push(
          '<g id="fd-dust-' + i + '" opacity="0" style="display:none">' +
            '<path d="M-12,3 C-15,-5 -6,-11 1,-7 C7,-12 16,-7 14,2 C16,7 9,10 2,8 C-5,11 -14,8 -12,3 Z"' +
              ' fill="#FFF8EE" stroke="#3B261A" stroke-width="1.9" stroke-linejoin="round" />' +
          "</g>"
        );
      }

      var sparkleNodes = [];
      for (var j = 0; j < SPARKLE_POOL_SIZE; j++) {
        var fillCol = (j % 3 === 0) ? "#FFD25E" : (j % 3 === 1) ? "#FF9462" : "#FFF8EE";
        sparkleNodes.push(
          '<g id="fd-sparkle-' + j + '" opacity="0" style="display:none">' +
            '<path d="M0,-12 Q1.8,-2.2 12,0 Q1.8,2.2 0,12 Q-1.8,2.2 -12,0 Q-1.8,-2.2 0,-12 Z"' +
              ' fill="' + fillCol + '" stroke="#3B261A" stroke-width="1.65" stroke-linejoin="round" />' +
          "</g>"
        );
      }

      this.arenaSvg.innerHTML =
        "<defs>" +
          '<radialGradient id="fd-shadow-grad" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="#3B261A" stop-opacity="0.30" />' +
            '<stop offset="65%" stop-color="#3B261A" stop-opacity="0.14" />' +
            '<stop offset="100%" stop-color="#3B261A" stop-opacity="0" />' +
          "</radialGradient>" +
          '<linearGradient id="' + discIds.topGrad + '" x1="15%" y1="5%" x2="85%" y2="95%">' +
            '<stop offset="0%" stop-color="#FFA577" />' +
            '<stop offset="48%" stop-color="#F27D52" />' +
            '<stop offset="100%" stop-color="#DD5F38" />' +
          "</linearGradient>" +
          '<linearGradient id="' + discIds.rimGrad + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#D95D38" />' +
            '<stop offset="100%" stop-color="#B84323" />' +
          "</linearGradient>" +
        "</defs>" +
        // 1. Ground shadows strictly on desktop plane
        '<g id="fd-shadows-layer">' +
          '<ellipse id="fd-dog-shadow" cx="0" cy="0" rx="92" ry="20" fill="url(#fd-shadow-grad)" style="display:none" />' +
          '<ellipse id="fd-disc-shadow" cx="0" cy="0" rx="28" ry="11" fill="url(#fd-shadow-grad)" style="display:none" />' +
        "</g>" +
        // 2. Pooled ground dust clouds
        '<g id="fd-dust-layer">' + dustNodes.join("") + "</g>" +
        // 3. Dynamic ChatGPT 6-pose action sprite dog container
        '<g id="fd-dog-world" style="display:none"></g>' +
        // 4. Held / flat-gliding / resting 3D sport frisbee
        '<g id="fd-fly-disc-world" style="display:none">' +
          '<g id="fd-fly-disc-tilt">' +
            buildFrisbeeDiscMarkup(26.5, 11.6, discIds, true) +
          "</g>" +
        "</g>" +
        // 5. Pooled bite-catch sparkle stars ✦
        '<g id="fd-sparkle-layer">' + sparkleNodes.join("") + "</g>";

      this.arenaEl = {
        dogShadow: this.arenaSvg.querySelector("#fd-dog-shadow"),
        discShadow: this.arenaSvg.querySelector("#fd-disc-shadow"),
        dogWorld: this.arenaSvg.querySelector("#fd-dog-world"),
        flyDiscWorld: this.arenaSvg.querySelector("#fd-fly-disc-world"),
        flyDiscTilt: this.arenaSvg.querySelector("#fd-fly-disc-tilt"),
        flyDiscSpin: this.arenaSvg.querySelector("#fd-fly-disc-spin")
      };

      this.dustPool = [];
      for (var d = 0; d < DUST_POOL_SIZE; d++) {
        this.dustPool.push({
          el: this.arenaSvg.querySelector("#fd-dust-" + d),
          active: false,
          x: 0, y: 0, vx: 0, vy: 0,
          age: 0, life: 0.42, scale: 1, rot: 0
        });
      }

      this.sparklePool = [];
      for (var s = 0; s < SPARKLE_POOL_SIZE; s++) {
        this.sparklePool.push({
          el: this.arenaSvg.querySelector("#fd-sparkle-" + s),
          active: false,
          x: 0, y: 0, vx: 0, vy: 0,
          age: 0, life: 0.48, scale: 1, rot: 0, vrot: 0
        });
      }
    }

    hasFrisbeeSupport(breedId) {
      if (breedId === "shepherd") {
        ensureShepherdFrisbeeSprites(this);
      }
      var spriteAssets = global.PotePupFrisbeeAssets || (global.PotePup && global.PotePup.FRISBEE_ASSETS);
      var pack = spriteAssets && spriteAssets[breedId];
      return !!(pack && pack.poses && pack.poses.run_extend);
    }

    /**
     * Mount the breed's 6-pose sprite rig (4 base + carry_extend + carry_gather)
     * + 4 real upper-snout bite masks + synced classic esports headset.
     * Gracefully degrades for custom skins without frisbee sprites: hides desk prop
     * and safely disables throws so a custom dog never morphs into a Golden Retriever.
     */
    setBreed(breedId) {
      var spriteAssets = global.PotePupFrisbeeAssets || (global.PotePup && global.PotePup.FRISBEE_ASSETS);
      var breeds = global.PotePup && global.PotePup.BREEDS;
      if (!this.arenaEl || !this.arenaEl.dogWorld) return;

      var supported = this.hasFrisbeeSupport(breedId);
      this.frisbeeSupported = supported;

      if (!supported) {
        var wasRunning = this.phase !== "IDLE" || this.drag.active;
        this.drag.active = false;
        this.drag.pointerId = null;
        this.drag.samples = [];
        document.body.removeAttribute("data-frisbee-grab");
        this.phase = "IDLE";
        this.phaseTime = 0;
        this.hitStopRemaining = 0;
        this.disc.state = "desk";
        this._deskPopTimer = 0;
        this.currentBreedId = breedId;
        this.preset = (breeds && breeds[breedId]) || null;
        this.spritePack = null;
        this.dogEl = null;
        this.arenaEl.dogWorld.innerHTML = "";
        setDisplay(this.arenaEl.dogWorld, "none");
        setDisplay(this.arenaEl.dogShadow, "none");
        setDisplay(this.arenaEl.flyDiscWorld, "none");
        setDisplay(this.arenaEl.discShadow, "none");
        this._setPropVisible(false);
        this._setSittingDogHidden(false);
        if (wasRunning || this.arenaLayout.active) {
          this._postNative({ type: "frisbeeFinished" });
        }
        return;
      }

      var id = breedId;
      var pack = spriteAssets[id];
      this.currentBreedId = id;
      this.preset = (breeds && breeds[id]) || (breeds && breeds.golden) || null;
      this.spritePack = pack;
      this.spriteScale = BREED_SPRITE_SCALE[id] || 0.88;
      this.discNudge = BREED_DISC_NUDGE[id] || BREED_DISC_NUDGE.golden;

      var pfx = "fd-sp-" + id + "-";
      var ids = {
        mouthDiscTop: pfx + "mdisc-top",
        mouthDiscRim: pfx + "mdisc-rim",
        mouthDiscSpin: pfx + "mdisc-spin",
        hpShell: pfx + "hp-shell",
        hpCush: pfx + "hp-cush",
        hpMetal: pfx + "hp-metal"
      };

      var hp = buildActionHeadsetMarkup(ids);
      var poses = pack.poses;
      var poseMarkup = [];
      for (var i = 0; i < ALL_POSE_NAMES.length; i++) {
        var pn = ALL_POSE_NAMES[i];
        var p = poses[pn];
        if (!p) continue;
        var disp = pn === "run_extend" ? "" : ' style="display:none"';
        poseMarkup.push(
          '<g id="fd-pose-' + pn + '"' + disp + ">" +
            '<image href="' + p.img + '" x="' + f1(-p.centerX) + '" y="' + f1(-p.pawGroundY) +
              '" width="' + p.w + '" height="' + p.h + '" preserveAspectRatio="none" />' +
          "</g>"
        );
      }

      // Snout foreground masks for true Z-order jaw clamping across ALL 4 carry poses!
      var snoutMarkup = [];
      for (var si = 0; si < SNOUT_POSE_NAMES.length; si++) {
        var spn = SNOUT_POSE_NAMES[si];
        var sp = poses[spn];
        if (sp && sp.snoutMask && sp.snoutBox) {
          var sb = sp.snoutBox;
          snoutMarkup.push(
            '<image id="fd-snout-' + spn + '" style="display:none" href="' + sp.snoutMask +
              '" x="' + f1(sb.x - sp.centerX) + '" y="' + f1(sb.y - sp.pawGroundY) +
              '" width="' + sb.w + '" height="' + sb.h + '" preserveAspectRatio="none" />'
          );
        }
      }

      var mouthDiscIds = {
        topGrad: ids.mouthDiscTop,
        rimGrad: ids.mouthDiscRim,
        spinId: ids.mouthDiscSpin
      };

      this.arenaEl.dogWorld.innerHTML =
        "<defs>" +
          '<linearGradient id="' + ids.mouthDiscTop + '" x1="15%" y1="5%" x2="85%" y2="95%">' +
            '<stop offset="0%" stop-color="#FFA577" />' +
            '<stop offset="48%" stop-color="#F27D52" />' +
            '<stop offset="100%" stop-color="#DD5F38" />' +
          "</linearGradient>" +
          '<linearGradient id="' + ids.mouthDiscRim + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#D95D38" />' +
            '<stop offset="100%" stop-color="#B84323" />' +
          "</linearGradient>" +
          hp.defs +
        "</defs>" +
        '<g id="fd-dog-flip">' +
          '<g id="fd-dog-motion">' +
            '<g id="fd-hp-far-mount">' + hp.far + "</g>" +
            poseMarkup.join("") +
            '<g id="fd-mouth-frisbee" style="display:none">' +
              buildFrisbeeDiscMarkup(this.discNudge.rx, this.discNudge.ry, mouthDiscIds, false) +
            "</g>" +
            snoutMarkup.join("") +
            '<g id="fd-hp-front-mount">' + hp.front + "</g>" +
          "</g>" +
        "</g>";

      var dw = this.arenaEl.dogWorld;
      var hpNoteSlots = [];
      for (var ni = 0; ni < 4; ni++) {
        var nEl = dw.querySelector("#fd-hp-note-" + ni);
        if (nEl) hpNoteSlots.push(nEl);
      }

      var poseEls = {};
      for (var pi = 0; pi < ALL_POSE_NAMES.length; pi++) {
        var k = ALL_POSE_NAMES[pi];
        poseEls[k] = dw.querySelector("#fd-pose-" + k);
      }
      var snoutEls = {};
      for (var sj = 0; sj < SNOUT_POSE_NAMES.length; sj++) {
        var sk = SNOUT_POSE_NAMES[sj];
        snoutEls[sk] = dw.querySelector("#fd-snout-" + sk);
      }

      this.dogEl = {
        flip: dw.querySelector("#fd-dog-flip"),
        motion: dw.querySelector("#fd-dog-motion"),
        poses: poseEls,
        mouthFrisbee: dw.querySelector("#fd-mouth-frisbee"),
        snouts: snoutEls,
        hpFarMount: dw.querySelector("#fd-hp-far-mount"),
        hpFrontMount: dw.querySelector("#fd-hp-front-mount"),
        hpFar: dw.querySelector("#fd-hp-far"),
        hpFront: dw.querySelector("#fd-hp-front"),
        hpRing: dw.querySelector("#fd-hp-ring"),
        hpRingGlow: dw.querySelector("#fd-hp-ring-glow"),
        hpNotes: dw.querySelector("#fd-hp-notes"),
        hpNoteSlots: hpNoteSlots
      };

      if (this.phase === "IDLE" && !this.drag.active) {
        this._setPropVisible(true);
      }
    }

    /* =========================================================================
     * Arena Layout Contract (macOS Native Full-Screen Zero-Jump Bridge)
     * Preserves active drag/hold seamlessly across compact -> fullscreen expansion!
     * ========================================================================= */
    _syncArenaViewportSize() {
      if (!this.arenaSvg) return;
      if (this.arenaLayout.active) {
        var aw = Math.max(STAGE_W, Math.round(this.arenaLayout.arenaWidth));
        var ah = Math.max(STAGE_H, Math.round(this.arenaLayout.arenaHeight));
        setAttr(this.arenaSvg, "viewBox", "0 0 " + aw + " " + ah);
        this.arenaSvg.style.width = aw + "px";
        this.arenaSvg.style.height = ah + "px";
      } else {
        var vw = Math.max(STAGE_W, Math.round(global.innerWidth || STAGE_W));
        var vh = Math.max(STAGE_H, Math.round(global.innerHeight || STAGE_H));
        setAttr(this.arenaSvg, "viewBox", "0 0 " + vw + " " + vh);
        this.arenaSvg.style.width = "100vw";
        this.arenaSvg.style.height = "100vh";
      }
    }

    setArenaLayout(layout) {
      var cfg = layout || {};
      var active = !!cfg.active;
      var wasActive = this.arenaLayout.active;
      var prevMetrics = this.getArenaMetrics();
      var prevDeskX = prevMetrics.deskX;
      var prevDeskY = prevMetrics.deskY;

      if (active) {
        var aw = Number.isFinite(Number(cfg.arenaWidth)) ? Math.max(STAGE_W, Number(cfg.arenaWidth)) : Math.max(STAGE_W, global.innerWidth || 1280);
        var ah = Number.isFinite(Number(cfg.arenaHeight)) ? Math.max(STAGE_H, Number(cfg.arenaHeight)) : Math.max(STAGE_H, global.innerHeight || 800);
        var vr = Number.isFinite(Number(cfg.visualRatio)) ? clamp(Number(cfg.visualRatio), 0.1, 2.0) : (this.controller ? this.controller.renderVisualRatio : 1.0);
        var dx = Number.isFinite(Number(cfg.deskX)) ? Number(cfg.deskX) : aw * 0.5;
        var dy = Number.isFinite(Number(cfg.deskY)) ? Number(cfg.deskY) : ah * 0.5;

        this.arenaLayout.active = true;
        this.arenaLayout.arenaWidth = aw;
        this.arenaLayout.arenaHeight = ah;
        this.arenaLayout.deskX = dx;
        this.arenaLayout.deskY = dy;
        this.arenaLayout.visualRatio = vr;

        document.body.setAttribute("data-arena", "1");
        if (this.scaleBox) {
          this.scaleBox.style.position = "fixed";
          this.scaleBox.style.left = (dx - STAGE_W * 0.5) + "px";
          this.scaleBox.style.top = (dy - STAGE_H * 0.5) + "px";
          this.scaleBox.style.width = STAGE_W + "px";
          this.scaleBox.style.height = STAGE_H + "px";
          this.scaleBox.style.maxWidth = "none";
          this.scaleBox.style.maxHeight = "none";
        }
        if (this.controller && typeof this.controller.setScale === "function") {
          var scaleVal = this.controller.usesNativeEnvelope ? clamp(vr * 1.5, 0.5, 2.0) : vr;
          this.controller.setScale(scaleVal, vr);
        }
        this._syncArenaViewportSize();

        // Keep held frisbee glued to pointer with 0.0px jump & 0 velocity spike if native expanded mid-grab!
        if (!wasActive && this.drag.active && this.disc.state === "held") {
          var originDeskX = Number.isFinite(this.drag.grabDeskX) ? this.drag.grabDeskX : prevDeskX;
          var originDeskY = Number.isFinite(this.drag.grabDeskY) ? this.drag.grabDeskY : prevDeskY;
          var shiftX = dx - originDeskX;
          var shiftY = dy - originDeskY;
          if (Math.abs(shiftX) > 1 || Math.abs(shiftY) > 1) {
            this.disc.x = clamp(this.disc.x + shiftX, 24, aw - 24);
            this.disc.y = clamp(this.disc.y + shiftY, 24, ah - 24);
            this.drag.startClientX += shiftX;
            this.drag.startClientY += shiftY;
            this.drag.curClientX += shiftX;
            this.drag.curClientY += shiftY;
            for (var si = 0; si < this.drag.samples.length; si++) {
              this.drag.samples[si].x += shiftX;
              this.drag.samples[si].y += shiftY;
            }
          }
          this.drag.grabDeskX = dx;
          this.drag.grabDeskY = dy;
          this._renderFlyingDisc(this.getArenaMetrics());
        } else if (!wasActive && this.phase === "ANTICIPATE" && this.disc.state === "glide") {
          // Fast-tap race guard: pointerup launched throwFrisbee right before setArenaLayout(active:true) arrived.
          var tOriginX = Number.isFinite(this._throwDeskX) ? this._throwDeskX : prevDeskX;
          var tOriginY = Number.isFinite(this._throwDeskY) ? this._throwDeskY : prevDeskY;
          var tShiftX = dx - tOriginX;
          var tShiftY = dy - tOriginY;
          if (Math.abs(tShiftX) > 1 || Math.abs(tShiftY) > 1) {
            this.throwFrisbee({
              mode: this.requestedMode || "auto",
              startX: clamp(this.disc.x + tShiftX, 60, Math.max(140, aw - 60)),
              startY: clamp(this.disc.y + tShiftY, 80, Math.max(160, ah - 60)),
              vx: this.disc.vx,
              vy: this.disc.vy
            });
          }
        }
      } else {
        this.arenaLayout.active = false;
        document.body.setAttribute("data-arena", "0");
        if (this.phase !== "IDLE" || this.drag.active) {
          this.drag.active = false;
          this.drag.pointerId = null;
          this.drag.samples = [];
          document.body.removeAttribute("data-frisbee-grab");
          this.phase = "IDLE";
          this.phaseTime = 0;
          this.hitStopRemaining = 0;
          this.disc.state = "desk";
          if (this.arenaEl) {
            setDisplay(this.arenaEl.dogWorld, "none");
            setDisplay(this.arenaEl.dogShadow, "none");
            setDisplay(this.arenaEl.flyDiscWorld, "none");
            setDisplay(this.arenaEl.discShadow, "none");
          }
          if (this.dogEl && this.dogEl.mouthFrisbee) {
            setDisplay(this.dogEl.mouthFrisbee, "none");
          }
          this._setPropVisible(true);
          this._setSittingDogHidden(false);
          if (this.controller && this.engine && this.controller.lastState) {
            this.engine.render(this.controller.lastState);
          }
        }
        if (this.scaleBox) {
          this.scaleBox.style.position = "";
          this.scaleBox.style.left = "";
          this.scaleBox.style.top = "";
          this.scaleBox.style.width = "";
          this.scaleBox.style.height = "";
          this.scaleBox.style.maxWidth = "";
          this.scaleBox.style.maxHeight = "";
        }
        if (Number.isFinite(Number(cfg.visualRatio)) && this.controller && typeof this.controller.setScale === "function") {
          var vrBack = clamp(Number(cfg.visualRatio), 0.1, 2.0);
          var scaleBack = this.controller.usesNativeEnvelope ? clamp(vrBack * 1.5, 0.5, 2.0) : vrBack;
          this.controller.setScale(scaleBack, vrBack);
        }
        this._syncArenaViewportSize();
      }

      return {
        active: this.arenaLayout.active,
        arenaWidth: this.arenaLayout.arenaWidth,
        arenaHeight: this.arenaLayout.arenaHeight,
        deskX: this.arenaLayout.deskX,
        deskY: this.arenaLayout.deskY,
        visualRatio: this.arenaLayout.visualRatio
      };
    }

    getArenaMetrics(forceRefresh) {
      var m = this._metrics;
      if (this.arenaLayout.active) {
        m.arenaW = this.arenaLayout.arenaWidth;
        m.arenaH = this.arenaLayout.arenaHeight;
        m.deskX = this.arenaLayout.deskX;
        m.deskY = this.arenaLayout.deskY;
        m.stageScale = this.arenaLayout.visualRatio;
        m.minX = 60;
        m.maxX = Math.max(140, m.arenaW - 60);
        m.minY = 80;
        m.maxY = Math.max(160, m.arenaH - 60);
        return m;
      }

      if (forceRefresh || this._metricsDirty) {
        this._metricsDirty = false;
        var vw = Math.max(STAGE_W, global.innerWidth || STAGE_W);
        var vh = Math.max(STAGE_H, global.innerHeight || STAGE_H);
        var rect = this.stageWrap ? this.stageWrap.getBoundingClientRect() : null;
        if (rect && rect.width > 10) {
          this._cachedDeskX = rect.left + rect.width * 0.5;
          this._cachedDeskY = rect.top + rect.height * 0.5;
          this._cachedStageScale = rect.width / STAGE_W;
        } else {
          this._cachedDeskX = vw * 0.5;
          this._cachedDeskY = vh * 0.5;
          this._cachedStageScale = 1.0;
        }
        m.arenaW = vw;
        m.arenaH = vh;
        m.deskX = this._cachedDeskX;
        m.deskY = this._cachedDeskY;
        m.stageScale = this._cachedStageScale;
        var hudVisible = document.body.getAttribute("data-preview") === "1" && document.body.getAttribute("data-native") === "0";
        m.minX = Math.min(60, vw * 0.12);
        m.maxX = Math.max(m.minX + 60, vw - m.minX);
        m.minY = Math.min(80, vh * 0.16);
        m.maxY = hudVisible ? Math.max(m.deskY + 75, vh - 216) : Math.max(m.minY + 80, vh - 60);
      }
      return m;
    }

    stageToArena(sx, sy, m) {
      var met = m || this.getArenaMetrics();
      return {
        x: met.deskX + (sx - STAGE_W * 0.5) * met.stageScale,
        y: met.deskY + (sy - STAGE_H * 0.5) * met.stageScale
      };
    }

    /* =========================================================================
     * Flat Screen Glide Trajectory Predictor & Exact 0.0px Leap Intercept Solver
     * ========================================================================= */
    _computeGlideDur(launchSpeed) {
      var frac = clamp((launchSpeed - DISC_MIN_SPEED) / Math.max(1, DISC_MAX_SPEED - DISC_MIN_SPEED), 0, 1);
      return lerp(DISC_GLIDE_MIN_DUR, DISC_GLIDE_MAX_DUR, frac);
    }

    _computeHoverZ(u, spd) {
      if (u >= 1.0 || spd <= 4.0) return 0;
      if (u < 0.72) {
        return clamp(10.5 + (spd / DISC_MAX_SPEED) * 2.8, 9.2, 13.5);
      }
      var settleT = clamp((u - 0.72) / 0.28, 0, 1);
      var baseH = clamp(10.5 + (spd / DISC_MAX_SPEED) * 2.2, 9.2, 13.2);
      return baseH * (1.0 - smoothstep(settleT));
    }

    _simulateFlatGlide(startX, startY, vx0, vy0, m) {
      var launchSpeed = Math.hypot(vx0, vy0);
      var glideDur = this._computeGlideDur(launchSpeed);
      var dirX = launchSpeed > 1e-4 ? vx0 / launchSpeed : 1;
      var dirY = launchSpeed > 1e-4 ? vy0 / launchSpeed : 0;
      var reboundScale = 1.0;
      var x = startX;
      var y = startY;
      var dt = 0.01;
      var t = 0;
      var samples = [{ t: 0, x: x, y: y, z: this._computeHoverZ(0, launchSpeed), vx: vx0, vy: vy0, spd: launchSpeed }];

      while (t < glideDur) {
        var stepDt = Math.min(dt, glideDur - t);
        var uMid = clamp((t + stepDt * 0.5) / glideDur, 0, 1);
        var spd = launchSpeed * reboundScale * Math.max(0, 1.0 - Math.pow(uMid, DISC_GLIDE_EXP));
        var vx = dirX * spd;
        var vy = dirY * spd;

        x += vx * stepDt;
        y += vy * stepDt;

        if (x < m.minX) {
          x = m.minX;
          dirX = Math.abs(dirX);
          reboundScale *= DISC_REBOUND_RESTITUTION;
        } else if (x > m.maxX) {
          x = m.maxX;
          dirX = -Math.abs(dirX);
          reboundScale *= DISC_REBOUND_RESTITUTION;
        }
        if (y < m.minY) {
          y = m.minY;
          dirY = Math.abs(dirY);
          reboundScale *= DISC_REBOUND_RESTITUTION;
        } else if (y > m.maxY) {
          y = m.maxY;
          dirY = -Math.abs(dirY);
          reboundScale *= DISC_REBOUND_RESTITUTION;
        }

        t += stepDt;
        var uEnd = clamp(t / glideDur, 0, 1);
        var spdEnd = launchSpeed * reboundScale * Math.max(0, 1.0 - Math.pow(uEnd, DISC_GLIDE_EXP));
        samples.push({
          t: t,
          x: x,
          y: y,
          z: this._computeHoverZ(uEnd, spdEnd),
          vx: dirX * spdEnd,
          vy: dirY * spdEnd,
          spd: spdEnd
        });
      }

      return {
        samples: samples,
        totalDur: glideDur,
        restX: x,
        restY: y
      };
    }

    /**
     * Exact mouth position offset relative to dog's world (x, y - z) in midair_leap at given spinePitch!
     */
    _computeLeapMouthOffset(dirX, worldScale, pitchDeg) {
      var pose = this.spritePack && this.spritePack.poses && this.spritePack.poses.midair_leap;
      if (!pose) {
        return { x: dirX * 110 * worldScale, y: -190 * worldScale };
      }
      var lx = (pose.mouthAnchor.x - pose.centerX) + this.discNudge.dx;
      var ly = (pose.mouthAnchor.y - pose.pawGroundY) + this.discNudge.dy;
      // Rotate around torso pivot (0, -95) matching _renderSpriteDog's rotate(spinePitch, 0, -95)!
      var rad = (pitchDeg || 0) * Math.PI / 180;
      var cosR = Math.cos(rad);
      var sinR = Math.sin(rad);
      var px = lx;
      var py = ly - (-95);
      var rx = px * cosR - py * sinR;
      var ry = px * sinR + py * cosR - 95;
      return {
        x: dirX * rx * worldScale,
        y: ry * worldScale
      };
    }

    /**
     * Exact implementation of window.PotePupBridge.throwFrisbee(opts):
     * opts = { mode?: 'auto' | 'midair' | 'ground', startX?, startY?, targetX?, targetY?, vx?, vy? }
     */
    throwFrisbee(opts) {
      if (!this.frisbeeSupported || !this.spritePack) {
        return null;
      }
      var cfg = opts || {};
      this._syncArenaViewportSize();
      var m = this.getArenaMetrics(true);
      this._throwDeskX = m.deskX;
      this._throwDeskY = m.deskY;

      var reqMode = (cfg.mode === "midair" || cfg.mode === "ground") ? cfg.mode : "auto";
      this.requestedMode = reqMode;
      var branch;
      if (reqMode === "midair") {
        branch = "midair";
      } else if (reqMode === "ground") {
        branch = "ground";
      } else {
        // Auto mode: ~42% thrilling mid-glide leaping intercept, ~58% glide-to-stop scoop
        branch = (Math.random() < 0.42) ? "midair" : "ground";
      }
      this.branch = branch;
      this.throwCount++;

      var deskDiscPos = this.stageToArena(DESK_DISC_X, DESK_DISC_Y, m);
      var dogHome = this.stageToArena(DOG_HOME_STAGE_X, DOG_HOME_STAGE_Y, m);

      var startX = Number.isFinite(Number(cfg.startX)) ? clamp(Number(cfg.startX), m.minX, m.maxX) : deskDiscPos.x;
      var startY = Number.isFinite(Number(cfg.startY)) ? clamp(Number(cfg.startY), m.minY, m.maxY) : deskDiscPos.y;

      // Determine flat-glide initial velocity strictly clamped to [240, 380] px/s!
      var vx, vy;
      if (Number.isFinite(Number(cfg.vx)) && Number.isFinite(Number(cfg.vy)) && Math.hypot(Number(cfg.vx), Number(cfg.vy)) > 1) {
        var rvx = Number(cfg.vx);
        var rvy = Number(cfg.vy);
        var rmag = Math.hypot(rvx, rvy);
        var clampedSpd = clamp(rmag, DISC_MIN_SPEED, DISC_MAX_SPEED);
        vx = (rvx / rmag) * clampedSpd;
        vy = (rvy / rmag) * clampedSpd;
      } else if (Number.isFinite(Number(cfg.targetX)) && Number.isFinite(Number(cfg.targetY))) {
        var tdx = clamp(Number(cfg.targetX), m.minX, m.maxX) - startX;
        var tdy = clamp(Number(cfg.targetY), m.minY, m.maxY) - startY;
        var tdist = Math.hypot(tdx, tdy);
        if (tdist < 20) {
          var fallbackRight = (m.maxX - m.deskX) >= (m.deskX - m.minX);
          tdx = fallbackRight ? 320 : -320;
          tdy = -18;
          tdist = Math.hypot(tdx, tdy);
        }
        var spdFromDist = clamp(220 + tdist * 0.48, DISC_MIN_SPEED, DISC_MAX_SPEED);
        vx = (tdx / tdist) * spdFromDist;
        vy = (tdy / tdist) * spdFromDist;
      } else {
        // Straight flat glide toward the widest open side of the screen (no high parabola!)
        var spaceRight = m.maxX - m.deskX;
        var spaceLeft = m.deskX - m.minX;
        var goRight;
        if (Math.abs(spaceRight - spaceLeft) < 70) {
          goRight = (this.autoToggleParity++ % 2 === 0);
        } else {
          goRight = spaceRight >= spaceLeft;
        }
        var targetYBand = clamp(dogHome.y - 26 * m.stageScale + (Math.random() - 0.5) * 70, m.minY + 35, m.maxY - 35);
        var aimDx = (goRight ? 1 : -1) * Math.max(240, (goRight ? spaceRight : spaceLeft) * 0.82);
        var aimDy = (targetYBand - startY) * 0.72;
        var aimMag = Math.hypot(aimDx, aimDy) || 1;
        var autoSpd = clamp(325 + Math.random() * 45, 315, 372);
        vx = (aimDx / aimMag) * autoSpd;
        vy = (aimDy / aimMag) * autoSpd;
      }

      var launchSpeed = Math.hypot(vx, vy);
      var pred = this._simulateFlatGlide(startX, startY, vx, vy, m);

      var dirX = (pred.restX >= dogHome.x) ? 1 : -1;
      var worldScale = m.stageScale * this.spriteScale;

      // Setup flat-gliding disc state
      var d = this.disc;
      d.state = "glide";
      d.x = startX;
      d.y = startY;
      d.vx = vx;
      d.vy = vy;
      d.dirX = launchSpeed > 1e-4 ? vx / launchSpeed : 1;
      d.dirY = launchSpeed > 1e-4 ? vy / launchSpeed : 0;
      d.reboundScale = 1.0;
      d.launchSpeed = launchSpeed;
      d.glideDur = pred.totalDur;
      d.z = this._computeHoverZ(0, launchSpeed);
      d.maxZ = d.z;
      d.glideElapsed = 0;
      d.predictedGlideDur = pred.totalDur;
      d.restX = pred.restX;
      d.restY = pred.restY;
      d.edgeBounces = 0;
      d.spinDeg = 0;
      d.spinSpeed = (vx >= 0 ? 1 : -1) * clamp(180 + launchSpeed * 1.9, 180, 880);
      d.tiltDeg = clamp((vx / 380) * -9.5, -10, 10);
      d.bankDeg = clamp((launchSpeed / 380) * 5.0, 0, 5.5);
      d.heldScale = 1.0;

      // Setup dog starting pose at desk home
      var dog = this.dog;
      dog.homeX = dogHome.x;
      dog.homeY = dogHome.y;
      dog.x = dogHome.x;
      dog.y = dogHome.y;
      dog.z = 0;
      dog.dirX = dirX;
      dog.renderScaleX = dirX;
      dog.vx = 0;
      dog.vy = 0;
      dog.speed = 0;
      dog.gaitPhase = 0;
      dog.returnBeat = 1;
      dog.activePose = "run_gather";
      dog.dustCooldown = 0;
      dog.leapCaught = false;
      dog.scoopPicked = false;
      dog.settleDropped = false;
      dog.spinePitch = 0;
      dog.bodyDrop = 0;
      dog.squashX = 1.0;
      dog.squashY = 1.0;
      dog.scaleMul = 1.0;

      // Reset telemetry
      this.timings.totalDur = 0;
      this.timings.glideDur = pred.totalDur;
      this.timings.launchSpeed = launchSpeed;
      this.timings.maxDiscZ = d.z;
      this.timings.sprintSpeedAvg = 0;
      this.timings.sprintSpeedMax = 0;
      this.timings.leapDur = LEAP_DUR;
      this.timings.holdDur = CATCH_HOLD_DUR;
      this.timings.turnDur = TURN_BACK_DUR;
      this.timings.returnSpeedAvg = 0;
      this.timings.returnSpeedCruise = 0;
      this._sprintDistAccum = 0;
      this._sprintTimeAccum = 0;
      this._returnDistAccum = 0;
      this._returnTimeAccum = 0;

      if (branch === "midair") {
        // Plan exact oblique interception while the disc is STILL gliding and spinning!
        this._planMidairFlatIntercept(pred, dogHome, m, worldScale);
      }

      this.phase = "ANTICIPATE";
      this.phaseTime = 0;
      this.throwElapsed = 0;
      this.hitStopRemaining = 0;

      this._setSittingDogHidden(true);
      this._setPropVisible(false);
      if (this.arenaEl) {
        setDisplay(this.arenaEl.dogWorld, "");
        setDisplay(this.arenaEl.dogShadow, "");
        setDisplay(this.arenaEl.flyDiscWorld, "");
        setDisplay(this.arenaEl.discShadow, "");
      }
      if (this.dogEl && this.dogEl.mouthFrisbee) {
        setDisplay(this.dogEl.mouthFrisbee, "none");
      }

      this._renderAll(this.controller ? this.controller.lastState : null);
      return this.getState();
    }

    _planMidairFlatIntercept(pred, dogHome, m, worldScale) {
      var dog = this.dog;
      var d = this.disc;
      var samples = pred.samples;
      var totalDur = pred.totalDur;

      // Forward-lunging dive pitch (+14 deg) so dog dives athletically toward the flat-gliding disc!
      var catchPitch = 14.0;
      var targetLeapZ = clamp(42 * m.stageScale, 32, 52);
      var leapPreDist = clamp(82 * worldScale, 52, 98);

      // Search golden mid-glide window (68% .. 90% of glide duration while disc has sailed well across screen and is still spinning!)
      var best = null;
      var bestScore = 1e9;
      var targetSprintSpd = 244; // dead center of [210, 285] px/s!

      for (var i = 0; i < samples.length; i++) {
        var sp = samples[i];
        if (sp.t < Math.max(1.32, totalDur * 0.68) || sp.t > totalDur * 0.90) continue;
        if (sp.spd < 28) continue;

        var cDirX = (sp.x >= dogHome.x) ? 1 : -1;
        var mouthOff = this._computeLeapMouthOffset(cDirX, worldScale, catchPitch);
        var catchDogX = sp.x - mouthOff.x;
        // Solve dog's ground plane Y so (catchDogY - targetLeapZ + mouthOff.y) === (sp.y - sp.z) (0.0px error!)
        var discScreenY = sp.y - sp.z;
        var catchDogY = discScreenY + targetLeapZ - mouthOff.y;
        // Clamp dog ground Y cleanly inside arena (adjusting leapZ slightly if near bottom)
        var maxDogY = m.maxY - 8;
        var minDogY = Math.max(m.minY + 145 * m.stageScale, 165 * m.stageScale);
        var adjLeapZ = targetLeapZ;
        if (catchDogY > maxDogY) {
          var diffDown = catchDogY - maxDogY;
          catchDogY = maxDogY;
          adjLeapZ = clamp(targetLeapZ - diffDown, 16, 52);
        } else if (catchDogY < minDogY) {
          catchDogY = minDogY;
        }

        var launchX = clamp(catchDogX - cDirX * leapPreDist, m.minX + 20, m.maxX - 20);
        var launchY = clamp(catchDogY + 4 * m.stageScale, minDogY, maxDogY);
        var launchAt = sp.t - LEAP_DUR * LEAP_CATCH_U;
        var availSprint = launchAt - ANTICIPATE_DUR;
        if (availSprint < 0.35) continue;

        var sprintDist = Math.hypot(launchX - dogHome.x, launchY - dogHome.y);
        var reqSpd = sprintDist / availSprint;
        var penalty = Math.abs(reqSpd - targetSprintSpd);
        if (reqSpd > DOG_SPRINT_MAX) penalty += (reqSpd - DOG_SPRINT_MAX) * 5;
        if (reqSpd < DOG_SPRINT_MIN) penalty += (DOG_SPRINT_MIN - reqSpd) * 2;

        if (penalty < bestScore) {
          bestScore = penalty;
          best = {
            sp: sp,
            cDirX: cDirX,
            catchDogX: catchDogX,
            catchDogY: catchDogY,
            adjLeapZ: adjLeapZ,
            launchX: launchX,
            launchY: launchY,
            launchAt: launchAt,
            reqSpd: reqSpd,
            availSprint: availSprint
          };
        }
      }

      if (!best) {
        // Safe fallback at 68% of glide
        var midIdx = clamp(Math.floor(samples.length * 0.68), 1, samples.length - 1);
        var fb = samples[midIdx];
        var fDirX = (fb.x >= dogHome.x) ? 1 : -1;
        var fMouth = this._computeLeapMouthOffset(fDirX, worldScale, catchPitch);
        var fDogX = fb.x - fMouth.x;
        var fDogY = clamp((fb.y - fb.z) + targetLeapZ - fMouth.y, m.minY + 145 * m.stageScale, m.maxY - 8);
        var fLaunchX = clamp(fDogX - fDirX * leapPreDist, m.minX + 20, m.maxX - 20);
        best = {
          sp: fb,
          cDirX: fDirX,
          catchDogX: fDogX,
          catchDogY: fDogY,
          adjLeapZ: targetLeapZ,
          launchX: fLaunchX,
          launchY: fDogY,
          launchAt: Math.max(ANTICIPATE_DUR + 0.45, fb.t - LEAP_DUR * LEAP_CATCH_U),
          reqSpd: 240,
          availSprint: Math.max(0.45, fb.t - LEAP_DUR * LEAP_CATCH_U - ANTICIPATE_DUR)
        };
      }

      dog.dirX = best.cDirX;
      dog.renderScaleX = best.cDirX;
      d.catchTime = best.sp.t;
      d.catchX = best.sp.x;
      d.catchY = best.sp.y;
      d.catchZ = best.sp.z;

      dog.sprintStartX = dogHome.x;
      dog.sprintStartY = dogHome.y;
      dog.sprintLaunchX = best.launchX;
      dog.sprintLaunchY = best.launchY;
      dog.sprintLaunchAt = best.launchAt;

      // If direct straight sprint would be slower than 225 px/s, add a cute oblique flanking curve
      // so the dog runs a real oblique interception arc at comfortable ~235 px/s!
      var straightDist = Math.hypot(best.launchX - dogHome.x, best.launchY - dogHome.y);
      var targetDist = best.availSprint * 238;
      if (targetDist > straightDist + 12) {
        // Parabolic arc length boost: extra ~ (8/3) * h^2 / L -> solve for perpendicular flanking offset h
        var neededH = Math.sqrt(Math.max(0, (targetDist - straightDist) * Math.max(80, straightDist) * 0.36));
        dog.sprintArcOffset = clamp(neededH, 0, 58 * m.stageScale);
      } else {
        dog.sprintArcOffset = 0;
      }

      dog.leapCatchX = best.catchDogX;
      dog.leapCatchY = best.catchDogY;
      dog.leapCatchZ = best.adjLeapZ;
      dog.leapCatchPitch = catchPitch;
      dog.leapDur = LEAP_DUR;
      dog.leapCatchU = LEAP_CATCH_U;
    }

    _setSittingDogHidden(hidden) {
      if (this._sittingHidden === hidden) return;
      this._sittingHidden = hidden;
      var vis = hidden ? "hidden" : "";
      if (this.engine) {
        if (this.engine.backSvg) this.engine.backSvg.style.visibility = vis;
        if (this.engine.coreCanvas) this.engine.coreCanvas.style.visibility = vis;
        if (this.engine.svg) this.engine.svg.style.visibility = vis;
      }
    }

    _setPropVisible(visible) {
      var effective = !!visible && !!this.frisbeeSupported;
      if (this.propSvg) {
        setDisplay(this.propSvg, effective ? "" : "none");
      }
      if (this.propEl && this.propEl.root) {
        setDisplay(this.propEl.root, effective ? "" : "none");
      }
    }

    isActive() {
      return this.phase !== "IDLE" || this.drag.active || this._deskPopTimer > 0;
    }

    isDogAway() {
      return this.phase !== "IDLE";
    }

    /* =========================================================================
     * Pooled Zero-GC Dust Clouds & Bite Catch Sparkles ✦
     * ========================================================================= */
    _spawnDust(x, y, vx, vy, scale) {
      for (var i = 0; i < this.dustPool.length; i++) {
        var p = this.dustPool[i];
        if (!p.active) {
          p.active = true;
          p.x = x;
          p.y = y;
          p.vx = vx;
          p.vy = vy;
          p.age = 0;
          p.life = 0.38 + Math.random() * 0.14;
          p.scale = scale || 1.0;
          p.rot = (Math.random() - 0.5) * 28;
          setDisplay(p.el, "");
          return;
        }
      }
    }

    _spawnCatchSparkles(x, y, count) {
      var n = count || 9;
      var spawned = 0;
      for (var i = 0; i < this.sparklePool.length && spawned < n; i++) {
        var s = this.sparklePool[i];
        if (!s.active) {
          var ang = (spawned / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
          var spd = 85 + Math.random() * 115;
          var startR = 26 + (spawned % 3) * 10;
          s.active = true;
          s.x = x + Math.cos(ang) * startR;
          s.y = y + Math.sin(ang) * startR;
          s.vx = Math.cos(ang) * spd;
          s.vy = Math.sin(ang) * spd - 18;
          s.age = 0.04;
          s.life = 0.46 + Math.random() * 0.16;
          s.scale = 0.85 + Math.random() * 0.55;
          s.rot = Math.random() * 45;
          s.vrot = (Math.random() < 0.5 ? -1 : 1) * (150 + Math.random() * 130);
          setDisplay(s.el, "");
          spawned++;
        }
      }
    }

    _updateVfx(dt) {
      for (var i = 0; i < this.dustPool.length; i++) {
        var p = this.dustPool[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          setDisplay(p.el, "none");
          setAttr(p.el, "opacity", "0");
          continue;
        }
        var u = p.age / p.life;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-dt * 4.2);
        p.vy *= Math.exp(-dt * 3.0);
        var sc = p.scale * (0.55 + u * 0.78);
        var al = (1.0 - u) * (1.0 - u) * 0.85;
        setAttr(p.el, "opacity", al.toFixed(3));
        setAttr(p.el, "transform", "translate(" + f1(p.x) + "," + f1(p.y) + ") rotate(" + f1(p.rot) + ") scale(" + sc.toFixed(3) + ")");
      }

      for (var j = 0; j < this.sparklePool.length; j++) {
        var s = this.sparklePool[j];
        if (!s.active) continue;
        s.age += dt;
        if (s.age >= s.life) {
          s.active = false;
          setDisplay(s.el, "none");
          setAttr(s.el, "opacity", "0");
          continue;
        }
        var su = s.age / s.life;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.exp(-dt * 4.5);
        s.vy *= Math.exp(-dt * 3.8);
        s.rot += s.vrot * dt;
        var pop = su < 0.22 ? (su / 0.22) * 1.18 : 1.18 * (1.0 - (su - 0.22) / 0.78);
        var sSc = Math.max(0.05, s.scale * pop);
        var sAl = su < 0.65 ? 1.0 : (1.0 - (su - 0.65) / 0.35);
        setAttr(s.el, "opacity", clamp(sAl, 0, 1).toFixed(3));
        setAttr(s.el, "transform", "translate(" + f1(s.x) + "," + f1(s.y) + ") rotate(" + f1(s.rot) + ") scale(" + sSc.toFixed(3) + ")");
      }
    }

    /* =========================================================================
     * Per-Frame Physics & 7-Stage State Machine Update
     * ========================================================================= */
    update(dt, mainState) {
      if (this._deskPopTimer > 0 && this.propEl && this.propEl.body) {
        this._deskPopTimer = Math.max(0, this._deskPopTimer - dt);
        var pu = 1.0 - this._deskPopTimer / 0.24;
        var sc = 1.0 + Math.sin(pu * Math.PI) * 0.10;
        var dy = -Math.sin(pu * Math.PI) * 4.5;
        setAttr(this.propEl.body, "transform", "translate(0," + f1(dy) + ") rotate(-11) scale(" + sc.toFixed(3) + ")");
        if (this._deskPopTimer <= 0) {
          setAttr(this.propEl.body, "transform", "rotate(-11)");
        }
      }

      if (this.phase === "IDLE") {
        this._updateVfx(dt);
        if (this.drag.active && this.disc.state === "held") {
          this._renderFlyingDisc(this.getArenaMetrics());
        }
        return;
      }

      // 35ms crisp hit-stop freeze-frame on mid-air bite catch (sparkles still shine!)
      if (this.hitStopRemaining > 0) {
        this.hitStopRemaining = Math.max(0, this.hitStopRemaining - dt);
        this.throwElapsed += dt;
        this._updateVfx(dt * 0.35);
        this._renderAll(mainState);
        return;
      }

      this.throwElapsed += dt;
      this.phaseTime += dt;
      this._updateDisc(dt);
      this._updateDog(dt);
      this._updateVfx(dt);
      this._renderAll(mainState);
    }

    _updateDisc(dt) {
      var d = this.disc;
      if (d.state !== "glide") return;

      var m = this.getArenaMetrics();
      var prevElapsed = d.glideElapsed;
      d.glideElapsed = Math.min(d.glideDur, d.glideElapsed + dt);
      var stepDt = d.glideElapsed - prevElapsed;
      var uMid = clamp((prevElapsed + stepDt * 0.5) / Math.max(0.01, d.glideDur), 0, 1);
      var spd = d.launchSpeed * d.reboundScale * Math.max(0, 1.0 - Math.pow(uMid, DISC_GLIDE_EXP));

      d.vx = d.dirX * spd;
      d.vy = d.dirY * spd;

      // Flat straight screen glide with soft edge rebound (NO parabolic arc, NO rubber bounce!)
      d.x += d.vx * stepDt;
      d.y += d.vy * stepDt;

      var bounced = false;
      if (d.x < m.minX) {
        d.x = m.minX;
        d.dirX = Math.abs(d.dirX);
        d.reboundScale *= DISC_REBOUND_RESTITUTION;
        bounced = true;
      } else if (d.x > m.maxX) {
        d.x = m.maxX;
        d.dirX = -Math.abs(d.dirX);
        d.reboundScale *= DISC_REBOUND_RESTITUTION;
        bounced = true;
      }
      if (d.y < m.minY) {
        d.y = m.minY;
        d.dirY = Math.abs(d.dirY);
        d.reboundScale *= DISC_REBOUND_RESTITUTION;
        bounced = true;
      } else if (d.y > m.maxY) {
        d.y = m.maxY;
        d.dirY = -Math.abs(d.dirY);
        d.reboundScale *= DISC_REBOUND_RESTITUTION;
        bounced = true;
      }

      var uEnd = clamp(d.glideElapsed / Math.max(0.01, d.glideDur), 0, 1);
      var newSpd = d.launchSpeed * d.reboundScale * Math.max(0, 1.0 - Math.pow(uEnd, DISC_GLIDE_EXP));
      d.vx = d.dirX * newSpd;
      d.vy = d.dirY * newSpd;

      if (bounced) {
        d.edgeBounces++;
        d.spinSpeed *= -0.78;
        this._spawnDust(d.x, d.y + 3, d.vx * 0.14, d.vy * 0.14, 0.56 * m.stageScale);
      }

      d.z = this._computeHoverZ(uEnd, newSpd);
      if (d.z > d.maxZ) d.maxZ = d.z;
      if (d.z > this.timings.maxDiscZ) this.timings.maxDiscZ = d.z;

      var spinDir = (d.spinSpeed >= 0) ? 1 : -1;
      d.spinSpeed = spinDir * clamp(140 + newSpd * 1.9, 90, 880);
      d.spinDeg += d.spinSpeed * dt;
      d.tiltDeg = clamp((d.vx / 380) * -9.5, -10, 10);
      d.bankDeg = clamp((newSpd / 380) * 5.0, 0, 5.5);

      if (uEnd >= 1.0 || newSpd <= 4.0) {
        d.state = "ground";
        d.vx = 0;
        d.vy = 0;
        d.z = 0;
        d.spinSpeed = 0;
        d.tiltDeg = 0;
        d.bankDeg = 0;
        this.timings.glideDur = d.glideElapsed;
      }
    }

    _enterCatchHold(m, worldScale) {
      var dog = this.dog;
      dog.z = 0;
      dog.vx = 0;
      dog.vy = 0;
      dog.speed = 0;
      dog.activePose = "trot_carry";
      dog.returnBeat = 1;
      dog.renderScaleX = dog.dirX;
      dog.bodyDrop = 6.0 * m.stageScale;
      dog.spinePitch = 6.5;
      dog.squashX = 1.06;
      dog.squashY = 0.92;
      this.phase = "CATCH_HOLD";
      this.phaseTime = 0;
      this._spawnDust(dog.x + dog.dirX * 30 * worldScale, dog.y + 4, dog.dirX * 32, -14, 0.72 * m.stageScale);
      this._spawnDust(dog.x - dog.dirX * 20 * worldScale, dog.y + 5, -dog.dirX * 24, -12, 0.58 * m.stageScale);
    }

    _enterTurnBack(m, worldScale) {
      var dog = this.dog;
      var liveHome = this.stageToArena(DOG_HOME_STAGE_X, DOG_HOME_STAGE_Y, m);
      dog.homeX = liveHome.x;
      dog.homeY = liveHome.y;
      dog.turnStartX = dog.x;
      dog.turnStartY = dog.y;
      dog.turnFromDir = dog.dirX;
      dog.turnToDir = (dog.homeX >= dog.x) ? 1 : -1;
      dog.turnDur = TURN_BACK_DUR;
      dog.activePose = "trot_carry";
      dog.returnBeat = 1;
      this.phase = "TURN_BACK";
      this.phaseTime = 0;
      // Kick up cute pivot dust clouds during the soft arc turn!
      this._spawnDust(dog.x - dog.turnFromDir * 16 * worldScale, dog.y + 4, -dog.turnFromDir * 30, -14, 0.62 * m.stageScale);
      this._spawnDust(dog.x + dog.turnFromDir * 14 * worldScale, dog.y + 6, dog.turnFromDir * 22, -10, 0.50 * m.stageScale);
    }

    _enterTrotBack(m) {
      var dog = this.dog;
      var liveHome = this.stageToArena(DOG_HOME_STAGE_X, DOG_HOME_STAGE_Y, m);
      dog.homeX = liveHome.x;
      dog.homeY = liveHome.y;
      dog.dirX = dog.turnToDir;
      dog.renderScaleX = dog.dirX;
      dog.z = 0;
      dog.bodyDrop = 0;
      dog.spinePitch = 0;
      dog.squashX = 1.0;
      dog.squashY = 1.0;
      dog.gaitPhase = 0.02; // Start cleanly into Beat 0 (carry_extend)!
      dog.returnBeat = 0;
      dog.activePose = RETURN_BEAT_POSES[0];
      dog.returnStartDist = Math.max(40, Math.hypot(dog.homeX - dog.x, dog.homeY - dog.y));
      // Leisurely return trot cruise speed strictly in [175, 235] px/s!
      dog.returnCruiseSpd = clamp(178 + dog.returnStartDist * 0.075, DOG_RETURN_MIN, DOG_RETURN_MAX);
      this.timings.returnSpeedCruise = dog.returnCruiseSpd;
      this.phase = "TROT_BACK";
      this.phaseTime = 0;
    }

    _updateDog(dt) {
      var dog = this.dog;
      var d = this.disc;
      var m = this.getArenaMetrics();
      var worldScale = m.stageScale * this.spriteScale;

      if (this.phase === "ANTICIPATE") {
        // Relaxed playful crouch (~140ms) before starting chase
        var au = clamp(this.phaseTime / ANTICIPATE_DUR, 0, 1);
        var eAu = smoothstep(au);
        dog.x = dog.homeX;
        dog.y = dog.homeY;
        dog.z = 0;
        dog.renderScaleX = dog.dirX;
        dog.activePose = "run_gather";
        dog.spinePitch = lerp(0, 7.5, eAu);
        dog.bodyDrop = lerp(0, 7.0 * m.stageScale, eAu);
        dog.squashX = lerp(1.0, 1.07, eAu);
        dog.squashY = lerp(1.0, 0.91, eAu);
        dog.scaleMul = 1.0;

        if (au >= 1.0) {
          this.phase = "SPRINT_OUT";
          this.phaseTime = 0;
          dog.gaitPhase = 0.25;
          dog.activePose = "run_extend";
          this._spawnDust(dog.x - dog.dirX * 48 * worldScale, dog.y + 2, -dog.dirX * 52, -18, 0.85 * m.stageScale);
          this._spawnDust(dog.x - dog.dirX * 26 * worldScale, dog.y + 6, -dog.dirX * 36, -12, 0.65 * m.stageScale);
        }
        return;
      }

      if (this.phase === "SPRINT_OUT") {
        dog.scaleMul = lerp(dog.scaleMul, 1.0, clamp(dt * 8, 0, 1));
        dog.bodyDrop = lerp(dog.bodyDrop, 0, clamp(dt * 12, 0, 1));
        dog.renderScaleX = dog.dirX;

        if (this.branch === "midair") {
          var totalSprint = Math.max(0.25, dog.sprintLaunchAt - ANTICIPATE_DUR);
          var su = clamp(this.phaseTime / totalSprint, 0, 1);
          var prevX = dog.x;
          var prevY = dog.y;

          // Smooth oblique flanking path toward exact mid-glide leap takeoff point
          var baseX = lerp(dog.sprintStartX, dog.sprintLaunchX, su);
          var baseY = lerp(dog.sprintStartY, dog.sprintLaunchY, su);
          var arcBump = Math.sin(su * Math.PI) * dog.sprintArcOffset;
          // Curve gently downward (toward foreground) so dog approaches obliquely and leaps cleanly up-forward!
          var segDx = dog.sprintLaunchX - dog.sprintStartX;
          var segDy = dog.sprintLaunchY - dog.sprintStartY;
          var segLen = Math.hypot(segDx, segDy) || 1;
          var perpX = -segDy / segLen;
          var perpY = segDx / segLen;
          if (perpY < 0) { perpX = -perpX; perpY = -perpY; }

          dog.x = clamp(baseX + perpX * arcBump, m.minX + 16, m.maxX - 16);
          dog.y = clamp(baseY + perpY * arcBump, m.minY + 120 * m.stageScale, m.maxY - 8);
          dog.vx = (dog.x - prevX) / Math.max(0.004, dt);
          dog.vy = (dog.y - prevY) / Math.max(0.004, dt);
          var spdM = Math.hypot(dog.vx, dog.vy);
          dog.speed = spdM;
          this._sprintDistAccum += Math.hypot(dog.x - prevX, dog.y - prevY);
          this._sprintTimeAccum += dt;
          if (spdM > this.timings.sprintSpeedMax) this.timings.sprintSpeedMax = spdM;
          this.timings.sprintSpeedAvg = this._sprintDistAccum / Math.max(0.01, this._sprintTimeAccum);

          // Relaxed, clearly visible outbound gallop stride (2.35 ~ 2.95 cycles/sec)
          dog.gaitPhase += dt * Math.PI * 2 * clamp(2.15 + spdM / 380, 2.35, 2.95);
          var sM = Math.sin(dog.gaitPhase);
          dog.activePose = sM >= -0.05 ? "run_extend" : "run_gather";
          dog.z = Math.max(0, Math.sin(dog.gaitPhase - 0.35)) * 13 * m.stageScale;
          dog.spinePitch = -3.8 * sM;
          dog.squashX = 1.0 + 0.032 * sM;
          dog.squashY = 1.0 - 0.026 * sM;

          dog.dustCooldown -= dt;
          if (dog.dustCooldown <= 0 && dog.z < 5) {
            dog.dustCooldown = 0.14;
            this._spawnDust(dog.x - dog.dirX * 38 * worldScale, dog.y + 3, -dog.dirX * 42, -15, 0.66 * m.stageScale);
          }

          if (this.throwElapsed >= dog.sprintLaunchAt || su >= 1.0) {
            this.phase = "MIDAIR_LEAP";
            this.phaseTime = 0;
            dog.activePose = "midair_leap";
            dog.leapStartX = dog.x;
            dog.leapStartY = dog.y;
            dog.leapEndX = clamp(dog.leapCatchX + dog.dirX * clamp(72 * worldScale, 44, 88), m.minX + 35, m.maxX - 35);
            dog.leapEndY = clamp(dog.leapCatchY + 5 * m.stageScale, m.minY + 40, m.maxY - 10);
            dog.leapCaught = false;
            this._spawnDust(dog.x - dog.dirX * 42 * worldScale, dog.y + 4, -dog.dirX * 68, -26, 0.96 * m.stageScale);
            this._spawnDust(dog.x - dog.dirX * 20 * worldScale, dog.y + 7, -dog.dirX * 44, -18, 0.74 * m.stageScale);
          }
          return;
        }

        // Branch B (ground): steady chase toward the predicted flat-glide resting spot at 218 ~ 278 px/s!
        var chaseTargetX = (d.state === "ground" ? d.x : lerp(d.x, d.restX, 0.65)) - dog.dirX * 78 * worldScale;
        var chaseTargetY = (d.state === "ground" ? d.y : lerp(d.y, d.restY, 0.65)) + 10 * m.stageScale;
        var cdx = chaseTargetX - dog.x;
        var cdy = chaseTargetY - dog.y;
        var cdist = Math.hypot(cdx, cdy) || 1;
        if (Math.abs(d.x - dog.x) > 22) {
          dog.dirX = (d.x >= dog.x) ? 1 : -1;
          dog.renderScaleX = dog.dirX;
        }

        // Keep outbound chase speed strictly inside [218, 278] px/s (smoothly tracking the gliding disc!)
        var discSpd = Math.hypot(d.vx, d.vy);
        var timeToDiscStop = Math.max(0.25, d.glideDur - d.glideElapsed);
        var paceSpd = (d.state === "glide") ? (cdist / timeToDiscStop) : (225 + cdist * 0.20);
        var desiredSpd = clamp(paceSpd, DOG_SPRINT_MIN, DOG_SPRINT_MAX);
        // Smooth velocity steering without slowing below 218 px/s during open chase
        var targetVx = (cdx / cdist) * desiredSpd;
        var targetVy = (cdy / cdist) * desiredSpd;
        if (dog.speed < 20) {
          dog.vx = targetVx * 0.85;
          dog.vy = targetVy * 0.85;
        } else {
          dog.vx = lerp(dog.vx, targetVx, clamp(dt * 12, 0, 1));
          dog.vy = lerp(dog.vy, targetVy, clamp(dt * 12, 0, 1));
        }
        var stepX = dog.vx * dt;
        var stepY = dog.vy * dt;
        dog.x += stepX;
        dog.y += stepY;

        var spdG = Math.hypot(dog.vx, dog.vy);
        dog.speed = spdG;
        this._sprintDistAccum += Math.hypot(stepX, stepY);
        this._sprintTimeAccum += dt;
        if (spdG > this.timings.sprintSpeedMax) this.timings.sprintSpeedMax = spdG;
        this.timings.sprintSpeedAvg = this._sprintDistAccum / Math.max(0.01, this._sprintTimeAccum);

        dog.gaitPhase += dt * Math.PI * 2 * clamp(2.15 + spdG / 380, 2.35, 2.90);
        var sG = Math.sin(dog.gaitPhase);
        dog.activePose = sG >= -0.05 ? "run_extend" : "run_gather";
        dog.z = Math.max(0, Math.sin(dog.gaitPhase - 0.35)) * 12.5 * m.stageScale;
        dog.spinePitch = -3.6 * sG;
        dog.squashX = 1.0 + 0.030 * sG;
        dog.squashY = 1.0 - 0.025 * sG;

        dog.dustCooldown -= dt;
        if (dog.dustCooldown <= 0 && dog.z < 5) {
          dog.dustCooldown = 0.15;
          this._spawnDust(dog.x - dog.dirX * 38 * worldScale, dog.y + 3, -dog.dirX * 40, -14, 0.62 * m.stageScale);
        }

        var distToLiveDisc = Math.hypot((d.x - dog.dirX * 78 * worldScale) - dog.x, (d.y + 10 * m.stageScale) - dog.y);
        var discSettled = (d.state === "ground" || (d.state === "glide" && discSpd < 44));
        if (discSettled && distToLiveDisc < 95 * m.stageScale) {
          this.phase = "GROUND_SCOOP";
          this.phaseTime = 0;
          dog.activePose = "run_gather";
          dog.scoopStartX = dog.x;
          dog.scoopStartY = dog.y;
          dog.scoopPicked = false;
          this._spawnDust(dog.x + dog.dirX * 38 * worldScale, dog.y + 4, dog.dirX * 58, -20, 0.84 * m.stageScale);
          this._spawnDust(dog.x + dog.dirX * 18 * worldScale, dog.y + 6, dog.dirX * 42, -14, 0.64 * m.stageScale);
        }
        return;
      }

      if (this.phase === "MIDAIR_LEAP") {
        var u = clamp(this.phaseTime / dog.leapDur, 0, 1);
        var cu = dog.leapCatchU;
        dog.activePose = "midair_leap";
        dog.renderScaleX = dog.dirX;

        if (u <= cu) {
          var upT = u / cu;
          // Track live gliding disc subtly on ascent so intercept is 0.0px exact even with frame jitter!
          var liveMouth = this._computeLeapMouthOffset(dog.dirX, worldScale, dog.leapCatchPitch);
          if (d.state === "glide") {
            dog.leapCatchX = d.x - liveMouth.x;
            var targetScreenY = d.y - d.z;
            dog.leapCatchY = clamp(targetScreenY + dog.leapCatchZ - liveMouth.y, m.minY + 130 * m.stageScale, m.maxY - 8);
          }
          dog.x = lerp(dog.leapStartX, dog.leapCatchX, upT);
          dog.y = lerp(dog.leapStartY, dog.leapCatchY, smoothstep(upT));
          dog.z = dog.leapCatchZ * Math.sin(upT * Math.PI * 0.5);
          dog.spinePitch = lerp(4.0, dog.leapCatchPitch, smoothstep(upT));
          dog.squashX = lerp(1.04, 1.0, upT);
          dog.squashY = lerp(0.96, 1.0, upT);
          dog.bodyDrop = 0;
        } else {
          if (!dog.leapCaught) {
            dog.leapCaught = true;
            this.midairCatchCount++;
            d.state = "carried";
            setDisplay(this.arenaEl.flyDiscWorld, "none");
            setDisplay(this.arenaEl.discShadow, "none");
            if (this.dogEl && this.dogEl.mouthFrisbee) {
              setDisplay(this.dogEl.mouthFrisbee, "");
            }
            this.hitStopRemaining = HIT_STOP_SEC;
            dog.x = dog.leapCatchX;
            dog.y = dog.leapCatchY;
            dog.z = dog.leapCatchZ;
            dog.spinePitch = dog.leapCatchPitch;
            dog.squashX = 1.0;
            dog.squashY = 1.0;
            dog.leapEndX = clamp(dog.leapCatchX + dog.dirX * clamp(68 * worldScale, 42, 84), m.minX + 35, m.maxX - 35);
            dog.leapEndY = clamp(dog.leapCatchY + 5 * m.stageScale, m.minY + 40, m.maxY - 10);
            var exactMouth = this._computeLeapMouthOffset(dog.dirX, worldScale, dog.leapCatchPitch);
            this._spawnCatchSparkles(dog.x + exactMouth.x, dog.y - dog.z + exactMouth.y, 9);
            return;
          }

          var dnT = (u - cu) / (1.0 - cu);
          dog.x = lerp(dog.leapCatchX, dog.leapEndX, dnT);
          dog.y = lerp(dog.leapCatchY, dog.leapEndY, smoothstep(dnT));
          dog.z = dog.leapCatchZ * Math.cos(dnT * Math.PI * 0.5);
          dog.spinePitch = lerp(dog.leapCatchPitch, 18.0, smoothstep(dnT));
          var landSquash = dnT > 0.78 ? (dnT - 0.78) / 0.22 : 0;
          dog.squashX = 1.0 + landSquash * 0.06;
          dog.squashY = 1.0 - landSquash * 0.07;
          dog.bodyDrop = landSquash * 6 * m.stageScale;
        }

        if (u >= 1.0) {
          this.timings.leapDur = this.phaseTime;
          this._enterCatchHold(m, worldScale);
        }
        return;
      }

      if (this.phase === "GROUND_SCOOP") {
        var gu = clamp(this.phaseTime / SCOOP_DUR, 0, 1);
        dog.z = 0;
        dog.renderScaleX = dog.dirX;
        if (gu < 0.38) {
          var bt = gu / 0.38;
          var bEase = 1.0 - Math.pow(1.0 - bt, 2.2);
          dog.activePose = "run_gather";
          dog.x = lerp(dog.scoopStartX, d.x - dog.dirX * 86 * worldScale, bEase);
          dog.y = lerp(dog.scoopStartY, d.y + 10 * m.stageScale, bEase);
          dog.spinePitch = lerp(-3, 8, bt);
          dog.bodyDrop = lerp(0, 6 * m.stageScale, bt);
          dog.squashX = lerp(1.0, 1.05, bt);
          dog.squashY = lerp(1.0, 0.94, bt);
        } else if (gu < 0.76) {
          var st = (gu - 0.38) / 0.38;
          var dip = Math.sin(st * Math.PI * 0.5);
          dog.activePose = "trot_carry";
          dog.x = lerp(dog.x, d.x - dog.dirX * 90 * worldScale, clamp(dt * 10, 0, 1));
          dog.y = lerp(dog.y, d.y + 10 * m.stageScale, clamp(dt * 10, 0, 1));
          dog.spinePitch = lerp(8, 22, dip);
          dog.bodyDrop = lerp(6 * m.stageScale, 13 * m.stageScale, dip);
          dog.squashX = lerp(1.05, 1.03, dip);
          dog.squashY = lerp(0.94, 0.96, dip);

          if (!dog.scoopPicked && st >= 0.68) {
            dog.scoopPicked = true;
            this.groundCatchCount++;
            d.state = "carried";
            setDisplay(this.arenaEl.flyDiscWorld, "none");
            setDisplay(this.arenaEl.discShadow, "none");
            if (this.dogEl && this.dogEl.mouthFrisbee) {
              setDisplay(this.dogEl.mouthFrisbee, "");
            }
            this._spawnCatchSparkles(d.x, d.y - 10, 6);
          }
        } else {
          var lt = (gu - 0.76) / 0.24;
          dog.activePose = "trot_carry";
          dog.spinePitch = lerp(22, 4, smoothstep(lt));
          dog.bodyDrop = lerp(13 * m.stageScale, 4 * m.stageScale, smoothstep(lt));
          dog.squashX = lerp(1.03, 1.04, smoothstep(lt));
          dog.squashY = lerp(0.96, 0.95, smoothstep(lt));
        }

        if (gu >= 1.0) {
          this._enterCatchHold(m, worldScale);
        }
        return;
      }

      if (this.phase === "CATCH_HOLD") {
        // 240ms (strictly in 220~260ms): landing cushion crouch -> proud head-up showcase hold!
        var hu = clamp(this.phaseTime / CATCH_HOLD_DUR, 0, 1);
        dog.activePose = "trot_carry";
        dog.returnBeat = 1;
        dog.renderScaleX = dog.dirX;
        dog.z = 0;

        if (hu < 0.44) {
          var cT = smoothstep(hu / 0.44);
          dog.bodyDrop = lerp(6.0, 2.0, cT) * m.stageScale;
          dog.spinePitch = lerp(6.5, 0.5, cT);
          dog.squashX = lerp(1.06, 1.01, cT);
          dog.squashY = lerp(0.92, 0.99, cT);
        } else {
          var pT = smoothstep((hu - 0.44) / 0.56);
          dog.bodyDrop = lerp(2.0, 0.0, pT) * m.stageScale;
          dog.spinePitch = lerp(0.5, -6.2, pT);
          dog.squashX = lerp(1.01, 0.985, pT);
          dog.squashY = lerp(0.99, 1.02, pT);
          dog.z = Math.sin(pT * Math.PI) * 2.5 * m.stageScale;
        }

        if (hu >= 1.0) {
          this.timings.holdDur = this.phaseTime;
          this._enterTurnBack(m, worldScale);
        }
        return;
      }

      if (this.phase === "TURN_BACK") {
        // 180ms (strictly in 160~200ms): smooth cosine scaleX turn + soft semicircular arc + paw dust!
        var tu = clamp(this.phaseTime / dog.turnDur, 0, 1);
        dog.activePose = "trot_carry";
        dog.returnBeat = 1;

        if (dog.turnFromDir !== dog.turnToDir) {
          var cosVal = Math.cos(tu * Math.PI); // smoothly +1 -> 0 -> -1
          // Maintain minimum foreshortened width (0.24) around zero-crossing so sprite NEVER vanishes to 0px!
          var sign = cosVal >= 0 ? dog.turnFromDir : dog.turnToDir;
          var mag = Math.max(0.24, Math.abs(cosVal));
          dog.renderScaleX = sign * mag;
          if (tu >= 0.5) {
            dog.dirX = dog.turnToDir;
          }
        } else {
          dog.renderScaleX = dog.turnToDir;
        }

        // Small natural semicircular pivot arc + jaunty little turn hop
        var arcSin = Math.sin(tu * Math.PI);
        var arcX = dog.turnFromDir * arcSin * 15 * m.stageScale;
        var arcY = arcSin * 14 * m.stageScale;
        dog.x = clamp(dog.turnStartX + arcX, m.minX + 20, m.maxX - 20);
        dog.y = clamp(dog.turnStartY + arcY, m.minY + 40, m.maxY - 8);
        dog.z = arcSin * 6.5 * m.stageScale;
        dog.spinePitch = lerp(-6.2, -1.0, smoothstep(tu)) + arcSin * 2.5;
        dog.bodyDrop = (1.0 - arcSin) * 2.0 * m.stageScale;
        dog.squashX = 1.0 - arcSin * 0.02;
        dog.squashY = 1.0 + arcSin * 0.025;

        if (tu >= 0.45 && tu < 0.58 && dog.dustCooldown <= 0) {
          dog.dustCooldown = 0.25;
          this._spawnDust(dog.x, dog.y + 4, dog.turnFromDir * 24, -12, 0.54 * m.stageScale);
        }
        dog.dustCooldown = Math.max(0, dog.dustCooldown - dt);

        if (tu >= 1.0) {
          this.timings.turnDur = this.phaseTime;
          this._enterTrotBack(m);
        }
        return;
      }

      if (this.phase === "TROT_BACK") {
        // 4-Beat Alternating Multi-Frame Return Gait:
        // Beat 0: carry_extend -> Beat 1: trot_carry -> Beat 2: carry_gather -> Beat 3: trot_carry
        var liveHome = this.stageToArena(DOG_HOME_STAGE_X, DOG_HOME_STAGE_Y, m);
        dog.homeX = liveHome.x;
        dog.homeY = liveHome.y;

        var hdx = dog.homeX - dog.x;
        var hdy = dog.homeY - dog.y;
        var hdist = Math.hypot(hdx, hdy);
        if (Math.abs(hdx) > 16) {
          dog.dirX = hdx >= 0 ? 1 : -1;
        }
        dog.renderScaleX = dog.dirX;

        // Smooth easeIn start (first 160ms) + steady leisurely cruise (184~228 px/s) + gentle trotting deceleration
        var easeIn = lerp(0.72, 1.0, smoothstep(this.phaseTime / 0.16));
        var easeOut = hdist < 48 ? lerp(0.42, 1.0, smoothstep(hdist / 48)) : 1.0;
        var trotSpd = dog.returnCruiseSpd * easeIn * easeOut;
        var step = Math.min(hdist, trotSpd * dt);
        if (hdist > 0.5) {
          dog.x += (hdx / hdist) * step;
          dog.y += (hdy / hdist) * step;
        }
        dog.speed = trotSpd;
        this._returnDistAccum += step;
        this._returnTimeAccum += dt;
        this.timings.returnSpeedAvg = this._returnDistAccum / Math.max(0.01, this._returnTimeAccum);

        // 4-beat stride cycle (~1.62 full 4-beat cycles/sec -> ~154ms per beat, super clear leg alternation!)
        var beatFreq = 1.48 + (trotSpd / 235) * 0.28;
        dog.gaitPhase = (dog.gaitPhase + dt * beatFreq) % 1.0;
        var beatIdx = Math.floor(dog.gaitPhase * 4) % 4;
        var decelFactor = hdist < 42 ? smoothstep(hdist / 42) : 1.0;

        if (hdist < 16) {
          // Final gentle small-step settle into desk home
          dog.returnBeat = 1;
          dog.activePose = "trot_carry";
        } else {
          dog.returnBeat = beatIdx;
          dog.activePose = RETURN_BEAT_POSES[beatIdx];
        }

        // Synchronized vertical bounce arc strideBobY (5 ~ 8px on screen, 0 on contact beats 1 & 3, peak on flight beats 0 & 2!)
        var theta = (dog.gaitPhase - 0.375) * Math.PI * 2;
        var bobWave = Math.abs(Math.sin(theta));
        var bobAmp = (6.3 + 0.7 * Math.sin(theta)) * m.stageScale * decelFactor; // 5.6px (Beat 0) .. 7.0px (Beat 2)
        dog.z = bobWave * bobAmp;

        // Rhythmic spine pitch rocking (+-3.5 ~ 5 deg) synced to 4 beats!
        dog.spinePitch = (-0.8 + 4.3 * Math.sin((dog.gaitPhase - 0.25) * Math.PI * 2)) * decelFactor;

        // Contact-moment cushion squash & airborne jaunty stretch
        var contact = Math.max(0, 1.0 - bobWave / 0.32);
        var lift = Math.max(0, (bobWave - 0.64) / 0.36);
        dog.squashX = 1.0 + (0.036 * contact - 0.022 * lift) * decelFactor;
        dog.squashY = 1.0 + (-0.042 * contact + 0.026 * lift) * decelFactor;
        dog.bodyDrop = 2.6 * contact * m.stageScale * decelFactor;
        dog.scaleMul = 1.0;

        dog.dustCooldown -= dt;
        if (dog.dustCooldown <= 0 && hdist > 45 && bobWave < 0.24) {
          dog.dustCooldown = 0.20;
          this._spawnDust(dog.x - dog.dirX * 26 * worldScale, dog.y + 3, -dog.dirX * 24, -10, 0.50 * m.stageScale);
        }

        if (hdist <= 6) {
          dog.x = dog.homeX;
          dog.y = dog.homeY;
          dog.z = 0;
          dog.speed = 0;
          dog.settleStartDir = dog.dirX;
          dog.settleDropped = false;
          this.phase = "SETTLE_SIT";
          this.phaseTime = 0;
        }
        return;
      }

      if (this.phase === "SETTLE_SIT") {
        var su = clamp(this.phaseTime / SETTLE_SIT_DUR, 0, 1);
        dog.x = dog.homeX;
        dog.y = dog.homeY;
        dog.z = 0;
        dog.activePose = "trot_carry";
        dog.returnBeat = 1;
        dog.scaleMul = 1.0;

        // Smooth soft turn back to facing +1 if returning from right (zero hard snap at home!)
        if (dog.settleStartDir < 0) {
          var turnT = clamp(this.phaseTime / 0.16, 0, 1);
          var cVal = Math.cos(turnT * Math.PI);
          var sgn = cVal >= 0 ? -1 : 1;
          dog.renderScaleX = sgn * Math.max(0.24, Math.abs(cVal));
          dog.dirX = turnT >= 0.5 ? 1 : -1;
        } else {
          dog.dirX = 1;
          dog.renderScaleX = 1;
        }

        if (su < 0.44) {
          var dt1 = su / 0.44;
          var dipS = Math.sin(dt1 * Math.PI * 0.5);
          dog.spinePitch = lerp(0, 17, dipS);
          dog.bodyDrop = lerp(0, 9.5 * m.stageScale, dipS);
          dog.squashX = lerp(1.0, 1.04, dipS);
          dog.squashY = lerp(1.0, 0.95, dipS);
          if (!dog.settleDropped && dt1 >= 0.84) {
            dog.settleDropped = true;
            d.state = "desk";
            if (this.dogEl && this.dogEl.mouthFrisbee) {
              setDisplay(this.dogEl.mouthFrisbee, "none");
            }
            this._setPropVisible(true);
            this._deskPopTimer = 0.24;
            var deskPos = this.stageToArena(DESK_DISC_X, DESK_DISC_Y, m);
            this._spawnCatchSparkles(deskPos.x, deskPos.y - 6, 4);
          }
        } else {
          var dt2 = (su - 0.44) / 0.56;
          dog.spinePitch = lerp(17, -2.5 + Math.sin(dt2 * Math.PI * 2) * 3.0, smoothstep(dt2));
          dog.bodyDrop = lerp(9.5 * m.stageScale, 0, smoothstep(dt2));
          dog.squashX = lerp(1.04, 1.0, smoothstep(dt2));
          dog.squashY = lerp(0.95, 1.0, smoothstep(dt2));
        }

        if (su >= 1.0) {
          this.timings.totalDur = this.throwElapsed;
          this.phase = "IDLE";
          this.phaseTime = 0;
          if (this.arenaEl) {
            setDisplay(this.arenaEl.dogWorld, "none");
            setDisplay(this.arenaEl.dogShadow, "none");
            setDisplay(this.arenaEl.flyDiscWorld, "none");
            setDisplay(this.arenaEl.discShadow, "none");
          }
          this._setPropVisible(true);
          this._setSittingDogHidden(false);
          if (this.controller && this.engine && this.controller.lastState) {
            this.engine.render(this.controller.lastState);
          }
          this._postNative({ type: "frisbeeFinished" });
        }
      }
    }

    /* =========================================================================
     * Render ChatGPT 6-Pose Sprite Dog + Flat-Gliding Disc + Shadows (Zero-GC)
     * ========================================================================= */
    _renderAll(mainState) {
      if (!this.arenaEl || !this.dogEl || !this.spritePack) return;
      var m = this.getArenaMetrics();
      var worldScale = m.stageScale * this.spriteScale * this.dog.scaleMul;

      this._renderFlyingDisc(m);
      this._renderSpriteDog(mainState, m, worldScale);
    }

    _renderFlyingDisc(m) {
      var d = this.disc;
      if (d.state === "carried" || d.state === "desk") {
        setDisplay(this.arenaEl.flyDiscWorld, "none");
        setDisplay(this.arenaEl.discShadow, "none");
        return;
      }

      setDisplay(this.arenaEl.flyDiscWorld, "");
      setDisplay(this.arenaEl.discShadow, "");

      var ds = m.stageScale * 1.02 * (d.state === "held" ? d.heldScale : 1.0);
      setAttr(
        this.arenaEl.flyDiscWorld,
        "transform",
        "translate(" + f1(d.x) + "," + f1(d.y - d.z) + ") scale(" + ds.toFixed(3) + ")"
      );
      var pitchSy = clamp(1.0 - Math.abs(d.bankDeg) * 0.012, 0.86, 1.06);
      setAttr(
        this.arenaEl.flyDiscTilt,
        "transform",
        "rotate(" + f1(d.tiltDeg) + ") scale(1," + pitchSy.toFixed(3) + ")"
      );
      setAttr(this.arenaEl.flyDiscSpin, "transform", "rotate(" + f1(d.spinDeg % 360) + ")");

      // Tight, grounded ellipse shadow reflecting low flat hover height (z = 0..14px)
      var hFactor = clamp(d.z / 28, 0, 1);
      var shScale = m.stageScale * lerp(1.06, 0.86, hFactor);
      var shOp = lerp(0.95, 0.62, hFactor);
      setAttr(this.arenaEl.discShadow, "opacity", shOp.toFixed(3));
      setAttr(
        this.arenaEl.discShadow,
        "transform",
        "translate(" + f1(d.x) + "," + f1(d.y + 4) + ") scale(" + shScale.toFixed(3) + ")"
      );
    }

    _renderSpriteDog(mainState, m, worldScale) {
      var dog = this.dog;
      var d = this.disc;
      var el = this.dogEl;
      var poses = this.spritePack.poses;
      var poseName = dog.activePose || "run_extend";
      var poseMeta = poses[poseName] || poses.run_extend;

      // 1) Ground shadow strictly on desktop plane
      var dogHeightFrac = clamp(dog.z / 90, 0, 1);
      var poseWidthRatio = (poseMeta.w / 340);
      var turnShadowShrink = clamp(Math.abs(dog.renderScaleX), 0.55, 1.0);
      var dogShScaleX = worldScale * poseWidthRatio * turnShadowShrink * lerp(1.16, 0.74, dogHeightFrac);
      var dogShScaleY = worldScale * lerp(1.0, 0.64, dogHeightFrac);
      var dogShOp = lerp(0.90, 0.36, dogHeightFrac);
      setAttr(this.arenaEl.dogShadow, "opacity", dogShOp.toFixed(3));
      setAttr(
        this.arenaEl.dogShadow,
        "transform",
        "translate(" + f1(dog.x) + "," + f1(dog.y + 4 * m.stageScale) + ") scale(" + dogShScaleX.toFixed(3) + "," + dogShScaleY.toFixed(3) + ")"
      );

      // 2) World position + smooth cosine horizontal scaleX (never 1-frame snap during turn!)
      setAttr(
        this.arenaEl.dogWorld,
        "transform",
        "translate(" + f1(dog.x) + "," + f1(dog.y - dog.z) + ") scale(" + (dog.renderScaleX * worldScale).toFixed(4) + "," + worldScale.toFixed(4) + ")"
      );

      // 3) Organic squash/stretch & pitch pivot around torso center (0, -95)
      setAttr(
        el.motion,
        "transform",
        "translate(0," + f1(dog.bodyDrop) + ") scale(" + dog.squashX.toFixed(3) + "," + dog.squashY.toFixed(3) + ") rotate(" + f1(dog.spinePitch) + ",0,-95)"
      );

      // 4) Toggle active ChatGPT pose sprite across all 6 poses (0ms display toggle!)
      for (var i = 0; i < ALL_POSE_NAMES.length; i++) {
        var pn = ALL_POSE_NAMES[i];
        if (el.poses[pn]) {
          setDisplay(el.poses[pn], poseName === pn ? "" : "none");
        }
      }

      // 5) Clamped 3D frisbee + Real Upper-Snout Foreground Mask for ALL 4 carry poses!
      var isCarrying = (d.state === "carried");
      var hasSnout = isCarrying && !!el.snouts[poseName];
      if (hasSnout) {
        var ma = poseMeta.mouthAnchor;
        var mx = (ma.x - poseMeta.centerX) + this.discNudge.dx;
        var my = (ma.y - poseMeta.pawGroundY) + this.discNudge.dy;
        setDisplay(el.mouthFrisbee, "");
        setAttr(el.mouthFrisbee, "transform", "translate(" + f1(mx) + "," + f1(my) + ") rotate(" + f1(ma.rot) + ")");
        for (var si = 0; si < SNOUT_POSE_NAMES.length; si++) {
          var spn = SNOUT_POSE_NAMES[si];
          if (el.snouts[spn]) {
            setDisplay(el.snouts[spn], poseName === spn ? "" : "none");
          }
        }
      } else {
        setDisplay(el.mouthFrisbee, "none");
        for (var sj = 0; sj < SNOUT_POSE_NAMES.length; sj++) {
          var spn2 = SNOUT_POSE_NAMES[sj];
          if (el.snouts[spn2]) {
            setDisplay(el.snouts[spn2], "none");
          }
        }
      }

      // 6) Classic Over-Ear Esports Headset synced to active pose's headCrown when musicPlaying is true
      var mInt = mainState ? clamp(mainState.musicIntensity || 0, 0, 1) : 0;
      if (el.hpFront && el.hpFar) {
        if (mInt < 0.01) {
          setDisplay(el.hpFar, "none");
          setDisplay(el.hpFront, "none");
          if (el.hpNotes) setDisplay(el.hpNotes, "none");
        } else {
          var pop = mInt * mInt * (3.0 - 2.0 * mInt);
          var opStr = pop.toFixed(3);
          var beat = clamp((mainState && mainState.musicBeat) || 0, 0, 1) * pop;
          var mPhase = (mainState && mainState.musicPhase) || 0;
          var hc = poseMeta.headCrown;
          var hcx = hc.x - poseMeta.centerX - 13;
          var hcy = hc.y - poseMeta.pawGroundY + 3;
          var hpTf = "translate(" + f1(hcx) + "," + f1(hcy) + ") rotate(" + f1(hc.rot) + ") scale(" + (hc.scale * 0.92).toFixed(3) + ")";

          setAttr(el.hpFarMount, "transform", hpTf);
          setAttr(el.hpFrontMount, "transform", hpTf);
          setDisplay(el.hpFar, "");
          setAttr(el.hpFar, "opacity", opStr);
          setDisplay(el.hpFront, "");
          setAttr(el.hpFront, "opacity", opStr);
          if (el.hpRing) setAttr(el.hpRing, "opacity", (0.82 + beat * 0.18).toFixed(3));
          if (el.hpRingGlow) setAttr(el.hpRingGlow, "opacity", (0.24 + beat * 0.30).toFixed(3));

          if (el.hpNotes && el.hpNoteSlots) {
            setDisplay(el.hpNotes, "");
            setAttr(el.hpNotes, "opacity", opStr);
            for (var k = 0; k < el.hpNoteSlots.length && k < NOTE_CFGS.length; k++) {
              var slot = el.hpNoteSlots[k];
              var cfg = NOTE_CFGS[k];
              var raw = (mPhase * 0.082 + cfg.off) % 1.0;
              var cyc = raw < 0 ? raw + 1.0 : raw;
              var nAlpha = Math.min(1.0, cyc / 0.16) * Math.min(1.0, (1.0 - cyc) / 0.26) * 0.92 * pop;
              if (nAlpha < 0.02) {
                setAttr(slot, "opacity", "0");
              } else {
                var sx = (cfg.side === "left" ? -18 : 16) + (cfg.side === "left" ? -18 : 16) * cyc + Math.sin(cyc * Math.PI * 2 + cfg.off * 5.0) * 5.0;
                var sy = -24 - 44 * cyc;
                var nSc = cfg.scale * (0.76 + 0.28 * Math.sin(cyc * Math.PI));
                setAttr(slot, "opacity", nAlpha.toFixed(3));
                setAttr(slot, "transform", "translate(" + f1(sx) + "," + f1(sy) + ") scale(" + nSc.toFixed(3) + ")");
              }
            }
          }
        }
      }
    }

    getState() {
      var dSpd = Math.hypot(this.disc.vx, this.disc.vy);
      return {
        supported: !!this.frisbeeSupported,
        phase: this.phase,
        active: this.phase !== "IDLE",
        dragging: this.drag.active,
        branch: this.branch,
        requestedMode: this.requestedMode,
        throwElapsed: Math.round(this.throwElapsed * 1000) / 1000,
        hitStopMs: Math.round(this.hitStopRemaining * 1000 * 10) / 10,
        throwCount: this.throwCount,
        midairCatchCount: this.midairCatchCount,
        groundCatchCount: this.groundCatchCount,
        timings: {
          totalDur: Math.round(this.timings.totalDur * 1000) / 1000,
          glideDur: Math.round(this.timings.glideDur * 1000) / 1000,
          launchSpeed: Math.round(this.timings.launchSpeed * 10) / 10,
          maxDiscZ: Math.round(this.timings.maxDiscZ * 10) / 10,
          sprintSpeedAvg: Math.round(this.timings.sprintSpeedAvg * 10) / 10,
          sprintSpeedMax: Math.round(this.timings.sprintSpeedMax * 10) / 10,
          leapDur: Math.round(this.timings.leapDur * 1000) / 1000,
          holdDur: Math.round(this.timings.holdDur * 1000) / 1000,
          turnDur: Math.round(this.timings.turnDur * 1000) / 1000,
          returnSpeedAvg: Math.round(this.timings.returnSpeedAvg * 10) / 10,
          returnSpeedCruise: Math.round(this.timings.returnSpeedCruise * 10) / 10
        },
        arenaLayout: {
          active: this.arenaLayout.active,
          arenaWidth: this.arenaLayout.arenaWidth,
          arenaHeight: this.arenaLayout.arenaHeight,
          deskX: this.arenaLayout.deskX,
          deskY: this.arenaLayout.deskY,
          visualRatio: this.arenaLayout.visualRatio
        },
        disc: {
          state: this.disc.state,
          x: Math.round(this.disc.x * 10) / 10,
          y: Math.round(this.disc.y * 10) / 10,
          z: Math.round(this.disc.z * 10) / 10,
          vx: Math.round(this.disc.vx * 10) / 10,
          vy: Math.round(this.disc.vy * 10) / 10,
          speed: Math.round(dSpd * 10) / 10,
          launchSpeed: Math.round(this.disc.launchSpeed * 10) / 10,
          maxZ: Math.round(this.disc.maxZ * 10) / 10,
          edgeBounces: this.disc.edgeBounces
        },
        dog: {
          x: Math.round(this.dog.x * 10) / 10,
          y: Math.round(this.dog.y * 10) / 10,
          z: Math.round(this.dog.z * 10) / 10,
          dirX: this.dog.dirX,
          scaleX: Math.round(this.dog.renderScaleX * 1000) / 1000,
          pose: this.dog.activePose,
          returnBeat: this.dog.returnBeat,
          carrying: this.disc.state === "carried",
          spinePitch: Math.round(this.dog.spinePitch * 10) / 10,
          speed: Math.round(this.dog.speed * 10) / 10
        }
      };
    }
  }

  PetFrisbeeSystem.DESK_DISC_X = DESK_DISC_X;
  PetFrisbeeSystem.DESK_DISC_Y = DESK_DISC_Y;

  global.PotePup = global.PotePup || {};
  global.PotePup.PetFrisbeeSystem = PetFrisbeeSystem;
})(window);
