/* PotePup V1 Approved Four-Breed Preset Schema
 * 100% pure-vector layered breed definitions conforming to docs/v1-original-breeds-native-spec.md (v1.0)
 * 6-block unified schema: sizeClass, proportions, anchors, components, palette, physics
 * Breeds: golden (金毛 · M), samoyed (萨摩耶 · M), husky (哈士奇 · M), malamute (阿拉斯加 · L)
 */
(function (global) {
  "use strict";

  /**
   * Build a mathematically eye-axis-aligned classic over-ear esports headset rig
   * in the breed's true eye-line orthonormal basis (u along eyes, v strictly upward normal).
   * Guarantees |θ_cups - θ_eyes| === 0.00° (strictly <= 2.0°) and exact headband crown symmetry.
   */
  function buildAlignedHeadphoneRig(anchors, spec) {
    var le = anchors.leftEye;
    var re = anchors.rightEye;
    var emx = (le.cx + re.cx) * 0.5;
    var emy = (le.cy + re.cy) * 0.5;
    var thetaEyesRad = Math.atan2(re.cy - le.cy, re.cx - le.cx);
    var thetaEyesDeg = (thetaEyesRad * 180) / Math.PI;
    var ux = Math.cos(thetaEyesRad);
    var uy = Math.sin(thetaEyesRad);
    // Outward/upward unit normal strictly perpendicular to eye line
    var vx = uy;
    var vy = -ux;

    function toXY(u, v) {
      return {
        x: Math.round((emx + u * ux + v * vx) * 100) / 100,
        y: Math.round((emy + u * uy + v * vy) * 100) / 100
      };
    }

    var uc = spec.uCenter;
    var vc = spec.vCup;
    var hs = spec.halfSpan;

    var ncPos = toXY(uc - hs, vc);
    var fcPos = toXY(uc + hs, vc);

    var thetaCupsRad = Math.atan2(fcPos.y - ncPos.y, fcPos.x - ncPos.x);
    var thetaCupsDeg = (thetaCupsRad * 180) / Math.PI;
    var deltaDeg = Math.abs(thetaCupsDeg - thetaEyesDeg);
    if (deltaDeg > 2.0) {
      throw new Error("[PotePup] Headphone alignment violation: |Δθ|=" + deltaDeg.toFixed(2) + "° > 2.0°");
    }

    // Symmetric cubic Bezier headband in (u, v):
    // Apex at t=0.5 sits strictly at u = uc, v = 0.25*bandEndV + 0.75*bandCtrlV = archV
    var bandEndU = hs * (spec.bandEndSpanRatio || 0.93);
    var bandCtrlU = hs * (spec.bandCtrlSpanRatio || 0.78);
    var bandEndV = vc + (spec.bandEndLift || 36.0);
    var archV = spec.archV;
    var bandCtrlV = (archV - 0.25 * bandEndV) / 0.75;

    var bStart = toXY(uc - bandEndU, bandEndV);
    var bC1 = toXY(uc - bandCtrlU, bandCtrlV);
    var bC2 = toXY(uc + bandCtrlU, bandCtrlV);
    var bEnd = toXY(uc + bandEndU, bandEndV);
    var bApex = toXY(uc, archV);

    // Floating note origins strictly inside viewport bounds
    var nl = spec.noteLeft || { u: -hs - 34, v: 18, dx: -20, dy: -26 };
    var nr = spec.noteRight || { u: hs + 30, v: 16, dx: 20, dy: -24 };
    var nlPos = toXY(uc + nl.u, vc + nl.v);
    var nrPos = toXY(uc + nr.u, vc + nr.v);

    return {
      style: "esports_classic",
      farCupLayer: "back",
      bandWidthCrown: spec.bandWidthCrown || 11.4,
      bandWidthEnd: spec.bandWidthEnd || 8.0,
      bandCushionDepth: spec.bandCushionDepth || 4.0,
      nearCup: {
        x: ncPos.x,
        y: ncPos.y,
        rx: spec.cupRx || 14.4,
        ry: spec.cupRy || 20.6,
        rot: Math.round(thetaEyesDeg * 100) / 100
      },
      farCup: {
        x: fcPos.x,
        y: fcPos.y,
        rx: spec.farCupRx || (spec.cupRx || 14.4) * 0.94,
        ry: spec.farCupRy || (spec.cupRy || 20.6) * 0.94,
        rot: Math.round(thetaEyesDeg * 100) / 100
      },
      band: {
        sx: bStart.x, sy: bStart.y,
        c1x: bC1.x, c1y: bC1.y,
        c2x: bC2.x, c2y: bC2.y,
        ex: bEnd.x, ey: bEnd.y,
        apexX: bApex.x, apexY: bApex.y
      },
      mic: {
        // Cup-local coordinates (x along eye-axis toward cheek, y downward along earcup vertical)
        pivotX: spec.micPivotX !== undefined ? spec.micPivotX : 6.0,
        pivotY: spec.micPivotY !== undefined ? spec.micPivotY : 11.5,
        c1x: spec.micC1x !== undefined ? spec.micC1x : 12.5,
        c1y: spec.micC1y !== undefined ? spec.micC1y : 21.5,
        c2x: spec.micC2x !== undefined ? spec.micC2x : 22.0,
        c2y: spec.micC2y !== undefined ? spec.micC2y : 24.5,
        tipX: spec.micTipX !== undefined ? spec.micTipX : 28.5,
        tipY: spec.micTipY !== undefined ? spec.micTipY : 22.5
      },
      noteOrigins: {
        left:  { x: nlPos.x, y: Math.max(26, nlPos.y), dx: nl.dx, dy: nl.dy },
        right: { x: nrPos.x, y: Math.max(24, nrPos.y), dx: nr.dx, dy: nr.dy }
      },
      alignment: {
        thetaEyesDeg: Math.round(thetaEyesDeg * 100) / 100,
        thetaCupsDeg: Math.round(thetaCupsDeg * 100) / 100,
        deltaDeg: Math.round(deltaDeg * 1000) / 1000,
        uCenter: uc,
        vCup: vc,
        halfSpan: hs,
        archV: archV
      }
    };
  }

  var BREEDS = {
    golden: {
      id: "golden",
      name: "金毛",
      nameEn: "Golden Retriever",
      sizeClass: "M",
      badgeColor: "#E8B074",

      proportions: {
        bodyScale: 1.00,
        headScale: 1.00,
        pawWidthScale: 1.00,
        fluffiness: 0.72,
        maxReachNear: 176,
        maxReachFar: 194
      },

      anchors: {
        tailPivot: { x: 102, y: 292 },
        bodyBase: { x: 206, y: 356 },
        neckPivot: { x: 282, y: 144 },
        nearShoulder: { x: 258, y: 274 },
        farShoulder: { x: 298, y: 264 },
        leftEarPivot: { x: 230, y: 66 },
        rightEarPivot: { x: 326, y: 42 },
        leftEye: { cx: 268.5, cy: 74.4, rx: 6.75, ry: 6.85 },
        rightEye: { cx: 309.3, cy: 59.9, rx: 6.30, ry: 6.55 },
        muzzleAnchor: { x: 303.6, cy: 86.8, y: 86.8 },
        nearRestStage: { x: 318, y: 377 },
        farRestStage: { x: 364, y: 349 }
      },

      components: {
        earType: "floppy",
        tailType: "plume",
        faceMaskType: "none",
        chestFluffType: "soft",
        eyeStyle: "bean",
        browDots: false
      },

      palette: {
        ink: "#4A3424",
        furPrimary: "#FEE3C4",
        furSecondary: "#F8CE9F",
        furShade: "#EDB67E",
        furHighlight: "#FFF3E4",
        maskLight: "#FEE5C7",
        legPrimary: "#FDE0BD",
        legShade: "#F3C391",
        earInner: "#F5C69D",
        nose: "#1A130E",
        tongueTop: "#FDAE9E",
        tongueBottom: "#F28B80",
        oralCavity: "#3A261B",
        eyeFill: "#16110D",
        eyeAccent: null
      },

      physics: {
        earSpring: { omega: 11.8, zeta: 1.06, maxDeg: 11.5, pitchDroopGain: 2.2 },
        tail: { idleHz: 0.90, fastHz: 4.00, idleAmpDeg: 6.6, fastAmpDeg: 22.0, skewRatio: 0.28 },
        head: { maxYawDeg: 22.5, maxPitchDownDeg: 20.4, maxPitchUpDeg: 16.5, rollGain: 7.8, typingRollGain: 5.2 },
        personality: {
          closedSmileLift: 1.05,
          idlePantMinSec: 10.5,
          idlePantMaxSec: 15.0,
          idlePantDurSec: 2.4,
          idleEarTwitch: false,
          earSweepOnExcite: false,
          heavyPawSquash: 1.0
        }
      }
    },

    samoyed: {
      id: "samoyed",
      name: "萨摩耶",
      nameEn: "Samoyed",
      sizeClass: "M",
      badgeColor: "#EAE0D4",

      proportions: {
        bodyScale: 1.00,
        headScale: 1.00,
        pawWidthScale: 1.03,
        fluffiness: 0.98,
        maxReachNear: 176,
        maxReachFar: 194
      },

      anchors: {
        tailPivot: { x: 122, y: 264 },
        bodyBase: { x: 208, y: 356 },
        neckPivot: { x: 278, y: 152 },
        nearShoulder: { x: 262, y: 270 },
        farShoulder: { x: 316, y: 268 },
        leftEarPivot: { x: 234, y: 74 },
        rightEarPivot: { x: 298, y: 56 },
        leftEye: { cx: 266.2, cy: 88.8, rx: 6.45, ry: 6.65 },
        rightEye: { cx: 306.4, cy: 75.2, rx: 6.15, ry: 6.35 },
        muzzleAnchor: { x: 299.7, cy: 98.6, y: 98.6 },
        nearRestStage: { x: 318, y: 377 },
        farRestStage: { x: 365, y: 349 }
      },

      components: {
        earType: "erect_round",
        tailType: "curled_plume",
        faceMaskType: "cloud_cheeks",
        chestFluffType: "mane",
        eyeStyle: "bean",
        browDots: false
      },

      palette: {
        ink: "#543820",
        furPrimary: "#FEFDFB",
        furSecondary: "#F9EFE4",
        furShade: "#EFE0CE",
        furHighlight: "#FFFFFF",
        maskLight: "#FFFFFF",
        legPrimary: "#FEFDFB",
        legShade: "#F4E7D8",
        earInner: "#FAD7C8",
        nose: "#1F140B",
        tongueTop: "#FDB4A4",
        tongueBottom: "#EF8D84",
        oralCavity: "#412819",
        eyeFill: "#1A120B",
        eyeAccent: null
      },

      physics: {
        earSpring: { omega: 14.1, zeta: 1.04, maxDeg: 8.5, pitchDroopGain: -1.1 },
        tail: { idleHz: 0.94, fastHz: 3.80, idleAmpDeg: 6.2, fastAmpDeg: 18.5, skewRatio: 0.22 },
        head: { maxYawDeg: 22.0, maxPitchDownDeg: 20.0, maxPitchUpDeg: 16.0, rollGain: 7.8, typingRollGain: 5.2 },
        personality: {
          closedSmileLift: 1.90,
          idlePantMinSec: 10.5,
          idlePantMaxSec: 15.0,
          idlePantDurSec: 2.4,
          idleEarTwitch: true,
          earSweepOnExcite: false,
          heavyPawSquash: 1.05
        }
      }
    },

    husky: {
      id: "husky",
      name: "哈士奇",
      nameEn: "Siberian Husky",
      sizeClass: "M",
      badgeColor: "#877F80",

      proportions: {
        bodyScale: 1.00,
        headScale: 1.00,
        pawWidthScale: 0.92,
        fluffiness: 0.58,
        maxReachNear: 176,
        maxReachFar: 196
      },

      anchors: {
        tailPivot: { x: 112, y: 300 },
        bodyBase: { x: 208, y: 362 },
        neckPivot: { x: 282, y: 154 },
        nearShoulder: { x: 262, y: 284 },
        farShoulder: { x: 292, y: 268 },
        leftEarPivot: { x: 244, y: 78 },
        rightEarPivot: { x: 300, y: 60 },
        leftEye: { cx: 273.4, cy: 99.1, rx: 6.65, ry: 6.75 },
        rightEye: { cx: 314.7, cy: 89.5, rx: 5.95, ry: 6.25 },
        muzzleAnchor: { x: 306.6, cy: 111.7, y: 111.7 },
        nearRestStage: { x: 316, y: 378 },
        farRestStage: { x: 363, y: 350 }
      },

      components: {
        earType: "erect_pointed",
        tailType: "brush",
        faceMaskType: "three_flame",
        chestFluffType: "sleek",
        eyeStyle: "bean",
        browDots: false
      },

      palette: {
        ink: "#523927",
        furPrimary: "#888081",
        furSecondary: "#A29A9B",
        furShade: "#6E6768",
        furHighlight: "#FEFAF7",
        maskLight: "#FEFAF7",
        legPrimary: "#FEFAF7",
        legShade: "#EBE4DE",
        earInner: "#FBD6CE",
        nose: "#1C1108",
        tongueTop: "#FDB2A6",
        tongueBottom: "#ED8982",
        oralCavity: "#3E291D",
        eyeFill: "#18100A",
        eyeAccent: null
      },

      physics: {
        earSpring: { omega: 14.5, zeta: 1.04, maxDeg: 9.2, pitchDroopGain: -1.3 },
        tail: { idleHz: 1.00, fastHz: 4.15, idleAmpDeg: 7.4, fastAmpDeg: 22.5, skewRatio: 0.28 },
        head: { maxYawDeg: 23.0, maxPitchDownDeg: 20.4, maxPitchUpDeg: 16.5, rollGain: 9.2, typingRollGain: 5.5 },
        personality: {
          closedSmileLift: 1.15,
          idlePantMinSec: 11.0,
          idlePantMaxSec: 15.5,
          idlePantDurSec: 2.3,
          idleEarTwitch: false,
          earSweepOnExcite: true,
          heavyPawSquash: 0.96
        }
      }
    },

    malamute: {
      id: "malamute",
      name: "阿拉斯加",
      nameEn: "Alaskan Malamute",
      sizeClass: "L",
      badgeColor: "#9A7B6D",

      proportions: {
        bodyScale: 1.00,
        headScale: 1.00,
        pawWidthScale: 1.13,
        fluffiness: 1.00,
        maxReachNear: 176,
        maxReachFar: 194
      },

      anchors: {
        tailPivot: { x: 122, y: 252 },
        bodyBase: { x: 210, y: 364 },
        neckPivot: { x: 282, y: 168 },
        nearShoulder: { x: 266, y: 278 },
        farShoulder: { x: 324, y: 274 },
        leftEarPivot: { x: 226, y: 80 },
        rightEarPivot: { x: 308, y: 60 },
        leftEye: { cx: 268.5, cy: 98.8, rx: 6.75, ry: 6.85 },
        rightEye: { cx: 310.3, cy: 87.1, rx: 6.20, ry: 6.35 },
        muzzleAnchor: { x: 304.0, cy: 109.2, y: 109.2 },
        nearRestStage: { x: 319, y: 377 },
        farRestStage: { x: 366, y: 349 }
      },

      components: {
        earType: "erect_bear",
        tailType: "curled_heavy",
        faceMaskType: "peach_heart",
        chestFluffType: "heavy_bib",
        eyeStyle: "bean",
        browDots: false
      },

      palette: {
        ink: "#593925",
        furPrimary: "#9A7B6D",
        furSecondary: "#B29587",
        furShade: "#7D6154",
        furHighlight: "#FEF6ED",
        maskLight: "#FEF6ED",
        legPrimary: "#FEF6ED",
        legShade: "#EDE0D2",
        earInner: "#FBD2C6",
        nose: "#21160D",
        tongueTop: "#FDB2A6",
        tongueBottom: "#ED8982",
        oralCavity: "#442B1D",
        eyeFill: "#1B120C",
        eyeAccent: null
      },

      physics: {
        earSpring: { omega: 12.25, zeta: 1.08, maxDeg: 8.2, pitchDroopGain: -1.0 },
        tail: { idleHz: 0.84, fastHz: 3.55, idleAmpDeg: 5.8, fastAmpDeg: 17.5, skewRatio: 0.21 },
        head: { maxYawDeg: 21.5, maxPitchDownDeg: 19.8, maxPitchUpDeg: 15.5, rollGain: 7.2, typingRollGain: 4.8 },
        personality: {
          closedSmileLift: 1.25,
          idlePantMinSec: 10.0,
          idlePantMaxSec: 14.5,
          idlePantDurSec: 2.5,
          idleEarTwitch: false,
          earSweepOnExcite: false,
          heavyPawSquash: 1.20
        }
      }
    },

    jack_russell: {
      id: "jack_russell",
      name: "杰克罗素梗",
      nameEn: "Jack Russell Terrier",
      sizeClass: "S",
      badgeColor: "#E8A062",

      proportions: {
        bodyScale: 0.80,
        bodyOffset: { x: 52, y: -10 },
        mouseOffset: { x: -12, y: -3 },
        headScale: 1.00,
        pawWidthScale: 0.88,
        legStrokeScale: 1.12,
        fluffiness: 0.25,
        maxReachNear: 230,
        maxReachFar: 245
      },

      anchors: {
        tailPivot: { x: 108, y: 292 },
        bodyBase: { x: 248, y: 368 },
        neckPivot: { x: 256, y: 148 },
        nearShoulder: { x: 240, y: 264 },
        farShoulder: { x: 292, y: 258 },
        leftEarPivot: { x: 214, y: 82 },
        rightEarPivot: null,
        leftEye: { cx: 259.6, cy: 70.6, rx: 16.4, ry: 11.0, pupilR: 7.5, tiltDeg: -10 },
        rightEye: { cx: 304.3, cy: 50.2, rx: 9.0, ry: 9.8, pupilR: 5.1, irisScaleX: 0.76, irisScaleY: 0.94, tiltDeg: 10 },
        noseGeom: { cx: 334.0, cy: 99.2, rx: 14.2, ry: 10.6 },
        muzzleAnchor: { x: 334.0, cy: 99.2, y: 99.2 },
        nearRestStage: { x: 315, y: 378 },
        farRestStage: { x: 363, y: 350 }
      },

      components: {
        earType: "rose_single",
        tailType: "perky_short",
        faceMaskType: "single_eye_patch",
        chestFluffType: "smooth",
        eyeStyle: "almond_whale",
        browDots: false
      },

      palette: {
        ink: "#462D19",
        furPrimary: "#FFF8EF",
        furSecondary: "#EEAD68",
        furShade: "#EADCD0",
        furHighlight: "#FFFFFF",
        maskLight: "#FFF8EF",
        legPrimary: "#FFF7EE",
        legShade: "#EFE0CF",
        earInner: "#F5C6BF",
        nose: "#27170E",
        tongueTop: "#FDB2A6",
        tongueBottom: "#ED8982",
        oralCavity: "#3D2418",
        eyeFill: "#2B180E",
        eyeAccent: "#FFFFFF"
      },

      physics: {
        earSpring: { omega: 13.2, zeta: 1.05, maxDeg: 10.0, pitchDroopGain: 1.8 },
        tail: { idleHz: 1.15, fastHz: 4.45, idleAmpDeg: 7.5, fastAmpDeg: 24.0, skewRatio: 0.30 },
        head: { maxYawDeg: 24.0, maxPitchDownDeg: 20.5, maxPitchUpDeg: 17.0, rollGain: 8.6, typingRollGain: 5.4, muzzleParallaxScale: 0.36, muzzlePitchScale: 0.72 },
        personality: {
          closedSmileLift: -0.20,
          tightLipped: true,
          whaleEyeLag: true,
          whaleEyeTau: 0.115,
          guiltySideEyeBiasX: -0.72,
          mouseLeanPx: 9.2,
          idlePantMinSec: 999,
          idlePantMaxSec: 999,
          idlePantDurSec: 0,
          idleEarTwitch: true,
          earSweepOnExcite: false,
          heavyPawSquash: 0.92
        }
      }
    },

    shepherd: {
      id: "shepherd",
      name: "德牧",
      nameEn: "German Shepherd",
      sizeClass: "L",
      badgeColor: "#C87E3D",
      irisColor: "#A6581E",

      proportions: {
        bodyScale: 1.00,
        headScale: 1.00,
        pawWidthScale: 1.04,
        fluffiness: 0.68,
        maxReachNear: 180,
        maxReachFar: 198
      },

      anchors: {
        tailPivot: { x: 116, y: 314 },
        bodyBase: { x: 206, y: 368 },
        neckPivot: { x: 276, y: 158 },
        nearShoulder: { x: 254, y: 274 },
        farShoulder: { x: 298, y: 264 },
        leftEarPivot: { x: 263.5, y: 78.5 },
        rightEarPivot: { x: 298.5, y: 71.5 },
        leftEye: { cx: 281.2, cy: 95.4, rx: 7.6, ry: 6.15, tiltDeg: -5.0 },
        rightEye: { cx: 317.2, cy: 89.8, rx: 6.25, ry: 5.55, tiltDeg: -4.0 },
        noseGeom: { cx: 332.6, cy: 124.6, rx: 9.8, ry: 7.5 },
        muzzleAnchor: { x: 332.6, cy: 124.6, y: 124.6 },
        nearRestStage: { x: 318, y: 377 },
        farRestStage: { x: 364, y: 349 }
      },

      components: {
        earType: "erect_cupped",
        tailType: "sabre_brush",
        faceMaskType: "black_muzzle_saddle",
        chestFluffType: "ruff",
        eyeStyle: "almond",
        irisColor: "#6E3714",
        browDots: false
      },

      palette: {
        ink: "#362318",
        furPrimary: "#D98F4B",
        furSecondary: "#C47A38",
        furShade: "#261F1C",
        furHighlight: "#F0C188",
        maskLight: "#251E1B",
        legPrimary: "#D98F4B",
        legShade: "#A86127",
        earInner: "#E4B280",
        nose: "#120D0B",
        tongueTop: "#F69F93",
        tongueBottom: "#E37B71",
        oralCavity: "#331F17",
        eyeFill: "#1A120E",
        irisColor: "#6E3714",
        eyeAccent: "#FFF2DC"
      },

      physics: {
        earSpring: { omega: 14.2, zeta: 1.05, maxDeg: 8.4, pitchDroopGain: -1.15 },
        tail: { idleHz: 0.88, fastHz: 3.90, idleAmpDeg: 6.4, fastAmpDeg: 20.5, skewRatio: 0.25 },
        head: { maxYawDeg: 22.5, maxPitchDownDeg: 20.2, maxPitchUpDeg: 16.2, rollGain: 7.8, typingRollGain: 5.2 },
        personality: {
          closedSmileLift: 0.85,
          idlePantMinSec: 10.5,
          idlePantMaxSec: 15.0,
          idlePantDurSec: 2.4,
          idleEarTwitch: true,
          earSweepOnExcite: false,
          heavyPawSquash: 1.05
        }
      }
    }
  };

  var BREED_ORDER = ["golden", "samoyed", "husky", "malamute", "jack_russell", "shepherd"];

  // Calibrated eye-axis-aligned esports headset specs (all |θ_cups - θ_eyes| === 0.00°)
  var HEADPHONE_SPECS = {
    golden: {
      uCenter: -4.0,
      vCup: -15.5,
      halfSpan: 73.5,
      archV: 52.5,
      bandEndSpanRatio: 0.94,
      bandCtrlSpanRatio: 0.78,
      bandEndLift: 36.0,
      bandWidthCrown: 11.4,
      bandWidthEnd: 7.8,
      bandCushionDepth: 4.0,
      cupRx: 14.4,
      cupRy: 20.6,
      farCupRx: 14.0,
      farCupRy: 19.8,
      micPivotX: 6.0,
      micPivotY: 11.0,
      micC1x: 13.0,
      micC1y: 20.5,
      micC2x: 22.0,
      micC2y: 23.0,
      micTipX: 28.5,
      micTipY: 20.5
    },
    samoyed: {
      uCenter: -6.5,
      vCup: -14.5,
      halfSpan: 75.5,
      archV: 55.5,
      bandEndSpanRatio: 0.94,
      bandCtrlSpanRatio: 0.78,
      bandEndLift: 37.0,
      bandWidthCrown: 11.6,
      bandWidthEnd: 8.0,
      bandCushionDepth: 4.1,
      cupRx: 14.6,
      cupRy: 20.8,
      farCupRx: 14.2,
      farCupRy: 20.0,
      micPivotX: 6.0,
      micPivotY: 11.0,
      micC1x: 13.0,
      micC1y: 21.0,
      micC2x: 22.5,
      micC2y: 23.5,
      micTipX: 29.0,
      micTipY: 21.0
    },
    husky: {
      uCenter: -9.0,
      vCup: -12.5,
      halfSpan: 65.5,
      archV: 56.0,
      bandEndSpanRatio: 0.94,
      bandCtrlSpanRatio: 0.79,
      bandEndLift: 35.0,
      bandWidthCrown: 11.0,
      bandWidthEnd: 7.6,
      bandCushionDepth: 3.8,
      cupRx: 13.8,
      cupRy: 19.8,
      farCupRx: 13.4,
      farCupRy: 19.2,
      micPivotX: 5.8,
      micPivotY: 10.5,
      micC1x: 12.2,
      micC1y: 19.5,
      micC2x: 20.5,
      micC2y: 22.0,
      micTipX: 26.5,
      micTipY: 19.8
    },
    malamute: {
      uCenter: -5.5,
      vCup: -14.5,
      halfSpan: 82.0,
      archV: 63.0,
      bandEndSpanRatio: 0.94,
      bandCtrlSpanRatio: 0.78,
      bandEndLift: 39.0,
      bandWidthCrown: 12.2,
      bandWidthEnd: 8.4,
      bandCushionDepth: 4.3,
      cupRx: 15.2,
      cupRy: 21.6,
      farCupRx: 14.8,
      farCupRy: 20.8,
      micPivotX: 6.4,
      micPivotY: 11.5,
      micC1x: 13.8,
      micC1y: 21.5,
      micC2x: 23.5,
      micC2y: 24.5,
      micTipX: 30.5,
      micTipY: 22.0
    },
    jack_russell: {
      uCenter: -26.5,
      vCup: -18.5,
      halfSpan: 61.0,
      archV: 49.5,
      bandEndSpanRatio: 0.94,
      bandCtrlSpanRatio: 0.78,
      bandEndLift: 37.5,
      bandWidthCrown: 11.2,
      bandWidthEnd: 7.6,
      bandCushionDepth: 3.8,
      cupRx: 14.2,
      cupRy: 20.4,
      farCupRx: 13.6,
      farCupRy: 19.4,
      micPivotX: 5.8,
      micPivotY: 10.8,
      micC1x: 12.0,
      micC1y: 20.0,
      micC2x: 20.5,
      micC2y: 22.5,
      micTipX: 26.5,
      micTipY: 20.0
    },
    shepherd: {
      uCenter: -17.5,
      vCup: -12.5,
      halfSpan: 59.5,
      archV: 47.5,
      bandEndSpanRatio: 0.94,
      bandCtrlSpanRatio: 0.78,
      bandEndLift: 34.5,
      bandWidthCrown: 11.2,
      bandWidthEnd: 7.6,
      bandCushionDepth: 3.9,
      cupRx: 13.8,
      cupRy: 19.8,
      farCupRx: 13.2,
      farCupRy: 19.0,
      micPivotX: 5.8,
      micPivotY: 10.8,
      micC1x: 12.4,
      micC1y: 20.2,
      micC2x: 21.0,
      micC2y: 22.6,
      micTipX: 27.2,
      micTipY: 20.4
    }
  };

  function deriveDefaultHeadphoneSpec(anchors, sizeClass) {
    var le = anchors && anchors.leftEye ? anchors.leftEye : { cx: 268.5, cy: 74.4 };
    var re = anchors && anchors.rightEye ? anchors.rightEye : { cx: 309.3, cy: 59.9 };
    var eyeDist = Math.hypot(re.cx - le.cx, re.cy - le.cy);
    if (!Number.isFinite(eyeDist) || eyeDist < 12) eyeDist = 43.0;
    var sizeMul = sizeClass === "S" ? 0.90 : (sizeClass === "L" ? 1.08 : 1.00);
    var spanFactor = Math.max(0.75, Math.min(1.30, (eyeDist / 43.0) * sizeMul));
    var halfSpan = Math.round(Math.max(52, Math.min(96, 73.0 * spanFactor)) * 10) / 10;
    var archV = Math.round(Math.max(40, Math.min(76, 54.0 * spanFactor)) * 10) / 10;
    return {
      uCenter: -6.0,
      vCup: -15.0,
      halfSpan: halfSpan,
      archV: archV,
      bandEndSpanRatio: 0.94,
      bandCtrlSpanRatio: 0.78,
      bandEndLift: 36.0,
      bandWidthCrown: 11.4,
      bandWidthEnd: 7.8,
      bandCushionDepth: 4.0,
      cupRx: 14.4,
      cupRy: 20.6,
      farCupRx: 14.0,
      farCupRy: 19.8,
      micPivotX: 6.0,
      micPivotY: 11.0,
      micC1x: 13.0,
      micC1y: 20.5,
      micC2x: 22.0,
      micC2y: 23.0,
      micTipX: 28.5,
      micTipY: 20.5
    };
  }

  for (var bi = 0; bi < BREED_ORDER.length; bi++) {
    var bid = BREED_ORDER[bi];
    BREEDS[bid].headphoneRig = buildAlignedHeadphoneRig(BREEDS[bid].anchors, HEADPHONE_SPECS[bid]);
  }

  function getHeadphoneAlignmentReport() {
    var rows = [];
    for (var i = 0; i < BREED_ORDER.length; i++) {
      var id = BREED_ORDER[i];
      var b = BREEDS[id];
      var le = b.anchors.leftEye;
      var re = b.anchors.rightEye;
      var nc = b.headphoneRig.nearCup;
      var fc = b.headphoneRig.farCup;
      var thEyes = (Math.atan2(re.cy - le.cy, re.cx - le.cx) * 180) / Math.PI;
      var thCups = (Math.atan2(fc.y - nc.y, fc.x - nc.x) * 180) / Math.PI;
      var delta = Math.abs(thCups - thEyes);
      rows.push({
        breed: id,
        name: b.name,
        thetaEyesDeg: Math.round(thEyes * 100) / 100,
        thetaCupsDeg: Math.round(thCups * 100) / 100,
        deltaDeg: Math.round(delta * 1000) / 1000,
        nearCupRotDeg: nc.rot,
        farCupRotDeg: fc.rot,
        pass: delta <= 2.0
      });
    }
    return rows;
  }

  function setBreedDiyZones(breedId, diyZones) {
    var b = BREEDS[breedId];
    if (!b) return null;
    var tinter = global.PotePupZoneTinter || (global.PotePup && global.PotePup.ZoneTinter);
    var norm = (tinter && diyZones) ? tinter.normalizeDiyZones(diyZones) : (diyZones || null);
    if (norm) {
      b.diyZones = norm;
    } else {
      delete b.diyZones;
    }
    var assets = global.PotePup && global.PotePup.BREED_ASSETS;
    if (assets && assets[breedId]) {
      if (norm) assets[breedId].diyZones = norm;
      else delete assets[breedId].diyZones;
    }
    var eng = global.PotePup && global.PotePup.engine;
    if (eng && typeof eng.preloadBreedCore === "function") {
      eng.preloadBreedCore(breedId, false);
      if (eng.preset && eng.preset.id === breedId) {
        eng.setBreed(breedId);
      }
    }
    return b.diyZones || null;
  }

  global.PotePup = global.PotePup || {};
  global.PotePup.BREEDS = BREEDS;
  global.PotePup.BREED_ORDER = BREED_ORDER;
  global.PotePup.BUILTIN_BREEDS = BREED_ORDER.slice();
  global.PotePup.HEADPHONE_SPECS = HEADPHONE_SPECS;
  global.PotePup.buildAlignedHeadphoneRig = buildAlignedHeadphoneRig;
  global.PotePup.deriveDefaultHeadphoneSpec = deriveDefaultHeadphoneSpec;
  global.PotePup.getHeadphoneAlignmentReport = getHeadphoneAlignmentReport;
  global.PotePup.setBreedDiyZones = setBreedDiyZones;
})(window);
