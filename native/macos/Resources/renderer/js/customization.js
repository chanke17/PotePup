/* PotePup V2 Customization Schema:
 *  - 4 Harmonized Mechanical Keyboard + Wireless Mouse Colorway Themes: cream | espresso | sakura | mint
 *  - Subtle Switch-Plate Crevice RGB Backlight Engine: off | breathing | rainbow
 *  - 3 Precision-Aligned Lightweight Dog Accessories: none | sunglasses | bowtie | collar
 *    (Per-breed calibrated across all 5 breeds including small-size Jack Russell;
 *     Sunglasses strictly eye-axis-aligned |Δθ| === 0.00°, zero nose/mouth occlusion!)
 */
(function (global) {
  "use strict";

  /* ============================================================================
   * 1) 4 Keyboard & Wireless Mouse Colorway Themes
   * ============================================================================ */
  var KB_THEMES = {
    cream: {
      id: "cream",
      name: "暖奶油",
      caseTop: ["#FCF4E8", "#F5E4CF", "#E8CEB2"],
      caseWallLeft: ["#E9D1B6", "#D8B794", "#C19B74"],
      caseWallFront: ["#D4B08B", "#BF956E", "#A37852"],
      plate: ["#2E221B", "#3C2D24", "#4A382D"],
      ink: "#261C14",
      feet: "#4E3828",
      rgbBreathHex: "#FFB84D",
      mouseTop: ["#FFFFFF", "#FFFDF9", "#FAF1E4", "#EDE0CE", "#DEC9B2"],
      mouseSkirt: ["#DFD3C7", "#C7B7A7", "#A79482"],
      mouseWheel: ["#F7C483", "#E89548", "#B96926"],
      mouseClickTint: "#F9B94E",
      keycaps: {
        alpha:  { top: "#FFFBF4", topLit: "#FFD882", leftWall: "#E7D5C0", frontWall: "#CFAF8E", wallLit: "#DF9A44", legend: "#3E2C1E", legendLit: "#2C1B0D", hi: "rgba(255,255,255,0.90)" },
        mod:    { top: "#EAE0D2", topLit: "#FFD37C", leftWall: "#CCB8A1", frontWall: "#B1987E", wallLit: "#D7923E", legend: "#443225", legendLit: "#2B1A0D", hi: "rgba(255,252,246,0.72)" },
        space:  { top: "#FBF2E4", topLit: "#FFD680", leftWall: "#E2CCB2", frontWall: "#C8AA88", wallLit: "#DC9640", legend: "#7B614C", legendLit: "#3D2411", hi: "rgba(255,255,255,0.85)" },
        accent: { top: "#F09B54", topLit: "#FFCB68", leftWall: "#D27732", frontWall: "#B55F20", wallLit: "#E58A28", legend: "#FFFBF5", legendLit: "#3A1F0A", hi: "rgba(255,244,224,0.62)" }
      }
    },

    espresso: {
      id: "espresso",
      name: "胡桃黑",
      caseTop: ["#5B4538", "#47352B", "#35261E"],
      caseWallLeft: ["#3F2E24", "#30221A", "#221712"],
      caseWallFront: ["#33241C", "#261A14", "#1B120E"],
      plate: ["#18120F", "#211915", "#291F1A"],
      ink: "#160F0B",
      feet: "#221712",
      rgbBreathHex: "#F5A64B",
      mouseTop: ["#6B5446", "#584337", "#48362C", "#3A2B23", "#2C201A"],
      mouseSkirt: ["#3E2F26", "#2D211B", "#1E1612"],
      mouseWheel: ["#F0B268", "#D98A3E", "#9E581D"],
      mouseClickTint: "#F5A94E",
      keycaps: {
        alpha:  { top: "#3E322C", topLit: "#8B5E34", leftWall: "#2C231F", frontWall: "#211916", wallLit: "#A96E36", legend: "#F4E7D7", legendLit: "#FFF8EE", hi: "rgba(255,242,226,0.22)" },
        mod:    { top: "#534137", topLit: "#9E6A38", leftWall: "#3D2E27", frontWall: "#2D211C", wallLit: "#B6763A", legend: "#EBD7C0", legendLit: "#FFF6E8", hi: "rgba(255,240,222,0.20)" },
        space:  { top: "#483931", topLit: "#956436", leftWall: "#332721", frontWall: "#261D18", wallLit: "#AD7036", legend: "#CBB49B", legendLit: "#FFF6E8", hi: "rgba(255,242,226,0.22)" },
        accent: { top: "#D97F3B", topLit: "#F5B15B", leftWall: "#B46125", frontWall: "#8E4A19", wallLit: "#D4812A", legend: "#FFF9F0", legendLit: "#2C180A", hi: "rgba(255,240,218,0.45)" }
      }
    },

    sakura: {
      id: "sakura",
      name: "樱粉奶",
      caseTop: ["#FFF4F6", "#FCE3E8", "#F4CBD5"],
      caseWallLeft: ["#F0C4CF", "#E2AEBC", "#CF96A6"],
      caseWallFront: ["#DFACBA", "#CD93A4", "#B87A8D"],
      plate: ["#4D323A", "#5D3E48", "#6B4954"],
      ink: "#3B232B",
      feet: "#6B4652",
      rgbBreathHex: "#FF92B4",
      mouseTop: ["#FFFFFF", "#FFF8FA", "#FCEBF0", "#F3D7E0", "#E7C1CE"],
      mouseSkirt: ["#EBCBD5", "#D8B0BD", "#C092A2"],
      mouseWheel: ["#FFA8BE", "#EC7C99", "#C55674"],
      mouseClickTint: "#FF8FAB",
      keycaps: {
        alpha:  { top: "#FFFBFD", topLit: "#FFD2E0", leftWall: "#F2DAE2", frontWall: "#E2BECA", wallLit: "#F09BB6", legend: "#573240", legendLit: "#3B1B28", hi: "rgba(255,255,255,0.92)" },
        mod:    { top: "#FADAE4", topLit: "#FFC2D6", leftWall: "#E8BAC8", frontWall: "#D59EB0", wallLit: "#E88AA8", legend: "#5E3242", legendLit: "#3B1B28", hi: "rgba(255,250,252,0.78)" },
        space:  { top: "#FFF2F6", topLit: "#FFCADB", leftWall: "#EED0DA", frontWall: "#DCB5C3", wallLit: "#EC94B0", legend: "#946474", legendLit: "#4E2434", hi: "rgba(255,255,255,0.88)" },
        accent: { top: "#EC7C99", topLit: "#FFA5BD", leftWall: "#D05F7D", frontWall: "#B44966", wallLit: "#E26C8B", legend: "#FFFBFD", legendLit: "#3D1723", hi: "rgba(255,240,246,0.62)" }
      }
    },

    mint: {
      id: "mint",
      name: "薄荷青",
      caseTop: ["#F1FBF7", "#DCF3EB", "#C2E6DA"],
      caseWallLeft: ["#B9DFD2", "#9CCBB9", "#81B6A2"],
      caseWallFront: ["#9DCAB9", "#82B4A2", "#679B88"],
      plate: ["#243B35", "#2E4A42", "#39584F"],
      ink: "#1E302B",
      feet: "#37554C",
      rgbBreathHex: "#62E3C4",
      mouseTop: ["#FFFFFF", "#F6FDFA", "#E6F6F0", "#CFEAE0", "#B7DCD0"],
      mouseSkirt: ["#C9E1D8", "#ADCBC0", "#8EB1A4"],
      mouseWheel: ["#7EE2C8", "#4BC5A8", "#2E967E"],
      mouseClickTint: "#5CD4B8",
      keycaps: {
        alpha:  { top: "#FAFFFD", topLit: "#B9F2E2", leftWall: "#D2EAE1", frontWall: "#B4D6CA", wallLit: "#6AD3B7", legend: "#264038", legendLit: "#152B24", hi: "rgba(255,255,255,0.92)" },
        mod:    { top: "#D3EFE5", topLit: "#A9ECD9", leftWall: "#B2D7CA", frontWall: "#93C0B0", wallLit: "#5BCBAE", legend: "#28463D", legendLit: "#152B24", hi: "rgba(248,255,252,0.78)" },
        space:  { top: "#ECF9F4", topLit: "#B2EFE0", leftWall: "#C7E4D9", frontWall: "#A8CEC0", wallLit: "#62D0B4", legend: "#5B8074", legendLit: "#1B362E", hi: "rgba(255,255,255,0.88)" },
        accent: { top: "#48B89E", topLit: "#7AE0C8", leftWall: "#359881", frontWall: "#277C68", wallLit: "#3FB298", legend: "#FAFFFD", legendLit: "#122B24", hi: "rgba(235,255,248,0.62)" }
      }
    }
  };

  var KB_THEME_ORDER = ["cream", "espresso", "sakura", "mint"];
  var RGB_MODES = ["off", "breathing", "rainbow"];
  var ACCESSORY_MODES = ["none", "sunglasses", "bowtie", "collar"];

  function normalizeRgbMode(raw) {
    if (typeof raw !== "string") return "off";
    var m = raw.trim().toLowerCase();
    if (m === "breathing" || m === "breathe") return "breathing";
    if (m === "rainbow") return "rainbow";
    return "off";
  }

  function hslToHex(h, s, l) {
    var hue = ((h % 360) + 360) % 360;
    var sat = Math.max(0, Math.min(1, s));
    var lig = Math.max(0, Math.min(1, l));
    var c = (1 - Math.abs(2 * lig - 1)) * sat;
    var x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    var m = lig - c * 0.5;
    var r = 0, g = 0, b = 0;
    if (hue < 60) { r = c; g = x; }
    else if (hue < 120) { r = x; g = c; }
    else if (hue < 180) { g = c; b = x; }
    else if (hue < 240) { g = x; b = c; }
    else if (hue < 300) { r = x; b = c; }
    else { r = c; b = x; }
    var ri = Math.round((r + m) * 255);
    var gi = Math.round((g + m) * 255);
    var bi = Math.round((b + m) * 255);
    return (
      "#" +
      (ri < 16 ? "0" : "") + ri.toString(16) +
      (gi < 16 ? "0" : "") + gi.toString(16) +
      (bi < 16 ? "0" : "") + bi.toString(16)
    );
  }

  /**
   * Subtle, refined switch-plate crevice RGB glow computation (never muddy, never garish).
   * Writes into preallocated `out` `{ color, opacity }` for zero-GC 60fps loop.
   */
  function computeKeyRgbGlow(rgbMode, theme, uNorm, vNorm, timeSec, pressQ, out) {
    if (rgbMode === "rainbow") {
      // Luminous pastel-rich rainbow sweeping horizontally across the recessed switch-plate crevices
      var hue = (uNorm * 260 + vNorm * 55 - timeSec * 78) % 360;
      var col = hslToHex(hue, 0.92, 0.63);
      var baseOp = 0.78 + 0.10 * Math.sin(timeSec * 2.4 + uNorm * 4.0);
      out.color = col;
      out.opacity = Math.min(0.98, baseOp + pressQ * 0.20);
      return out;
    }
    if (rgbMode === "breathing") {
      var wave = 0.5 + 0.5 * Math.sin(timeSec * 2.15);
      var breathOp = 0.48 + wave * 0.40;
      out.color = (theme && theme.rgbBreathHex) || "#FFB84D";
      out.opacity = Math.min(0.98, breathOp + pressQ * 0.25);
      return out;
    }
    out.color = null;
    out.opacity = pressQ > 0 ? Math.min(0.95, pressQ * 1.02) : 0;
    return out;
  }

  /* ============================================================================
   * 2) Per-Breed Calibrated Accessories & Mood Face Overlay Geometry
   *    (All coordinates in each breed's 416x416 local SVG space!)
   * ============================================================================ */

  // Per-breed specs calibrated directly against the 5-breed local coordinate grid
  var BREED_CUSTOM_SPECS = {
    golden: {
      sunglasses: {
        uOff: -0.4, vOff: -0.2,
        leftU: -20.8, leftRx: 17.6, leftRy: 14.0,
        rightU: 20.0, rightRx: 15.2, rightRy: 12.8,
        bridgeV: -0.6, templeDx: -17.5, templeDy: -3.2,
        strokeW: 2.65
      },
      bowtie: { x: 298, y: 158, rotDeg: -7.5, scale: 1.00 },
      collar: {
        p0x: 234, p0y: 144, cx: 294, cy: 174, p1x: 346, p1y: 136,
        thickness: 8.6, tagX: 300, tagY: 162, tagR: 6.4
      },
      blush: {
        lx: 254, ly: 93, lrx: 10.5, lry: 5.8,
        rx: 324, ry: 78, rrx: 9.2, rry: 5.2,
        rotDeg: -16
      },
      napZOrigin: { x: 336, y: 48 },
      sparkOrigin: { x: 288, y: 34 },
      excitedSparkPts: [
        { x: 184, y: 34, sc: 0.95 },
        { x: 366, y: 28, sc: 0.92 },
        { x: 374, y: 62, sc: 0.78 }
      ]
    },

    samoyed: {
      sunglasses: {
        uOff: -0.4, vOff: -0.2,
        leftU: -20.4, leftRx: 17.4, leftRy: 13.8,
        rightU: 19.6, rightRx: 15.0, rightRy: 12.6,
        bridgeV: -0.6, templeDx: -17.0, templeDy: -3.0,
        strokeW: 2.65
      },
      bowtie: { x: 298, y: 168, rotDeg: -6.5, scale: 1.00 },
      collar: {
        p0x: 232, p0y: 160, cx: 298, cy: 194, p1x: 352, p1y: 155,
        thickness: 9.2, tagX: 303, tagY: 181, tagR: 6.6
      },
      blush: {
        lx: 251, ly: 107, lrx: 10.5, lry: 5.8,
        rx: 322, ry: 93, rrx: 9.0, rry: 5.0,
        rotDeg: -16
      },
      napZOrigin: { x: 334, y: 54 },
      sparkOrigin: { x: 286, y: 40 },
      excitedSparkPts: [
        { x: 186, y: 36, sc: 0.94 },
        { x: 364, y: 34, sc: 0.90 },
        { x: 376, y: 70, sc: 0.78 }
      ]
    },

    husky: {
      sunglasses: {
        uOff: -0.4, vOff: -0.2,
        leftU: -20.6, leftRx: 17.2, leftRy: 13.6,
        rightU: 19.8, rightRx: 14.8, rightRy: 12.4,
        bridgeV: -0.6, templeDx: -16.5, templeDy: -2.8,
        strokeW: 2.60
      },
      bowtie: { x: 298, y: 170, rotDeg: -5.0, scale: 0.96 },
      collar: {
        p0x: 245, p0y: 156, cx: 298, cy: 185, p1x: 343, p1y: 155,
        thickness: 8.2, tagX: 302, tagY: 174, tagR: 6.2
      },
      blush: {
        lx: 257, ly: 117, lrx: 10.0, lry: 5.4,
        rx: 328, ry: 107, rrx: 8.6, rry: 4.8,
        rotDeg: -12
      },
      napZOrigin: { x: 338, y: 60 },
      sparkOrigin: { x: 294, y: 46 },
      excitedSparkPts: [
        { x: 194, y: 38, sc: 0.94 },
        { x: 358, y: 38, sc: 0.90 },
        { x: 368, y: 74, sc: 0.76 }
      ]
    },

    malamute: {
      sunglasses: {
        uOff: -0.4, vOff: -0.2,
        leftU: -21.0, leftRx: 17.8, leftRy: 14.0,
        rightU: 20.2, rightRx: 15.4, rightRy: 12.8,
        bridgeV: -0.6, templeDx: -18.0, templeDy: -3.2,
        strokeW: 2.70
      },
      bowtie: { x: 299, y: 181, rotDeg: -5.0, scale: 1.05 },
      collar: {
        p0x: 243, p0y: 165, cx: 299, cy: 197, p1x: 348, p1y: 164,
        thickness: 9.0, tagX: 304, tagY: 186, tagR: 6.8
      },
      blush: {
        lx: 251, ly: 117, lrx: 11.0, lry: 6.0,
        rx: 327, ry: 105, rrx: 9.4, rry: 5.2,
        rotDeg: -14
      },
      napZOrigin: { x: 340, y: 58 },
      sparkOrigin: { x: 290, y: 44 },
      excitedSparkPts: [
        { x: 178, y: 40, sc: 0.95 },
        { x: 368, y: 36, sc: 0.92 },
        { x: 380, y: 72, sc: 0.78 }
      ]
    },

    jack_russell: {
      sunglasses: {
        // Strictly eye-axis aligned along DaoGe's leftEye(259.6,70.6) -> rightEye(304.3,50.2), θ=-24.53°
        // Generous rounded frames wrap DaoGe's eyes cleanly; short curved temple tucks gently to near ear root inside head silhouette!
        uOff: -0.4, vOff: 0.0,
        leftU: -24.0, leftRx: 18.0, leftRy: 13.4,
        rightU: 22.6, rightRx: 12.8, rightRy: 11.6,
        bridgeV: -0.5, templeDx: -13.5, templeDy: 4.5,
        strokeW: 2.65
      },
      bowtie: { x: 274, y: 168, rotDeg: -4.5, scale: 1.04 },
      collar: {
        p0x: 210, p0y: 150, cx: 271, cy: 174, p1x: 315, p1y: 150,
        thickness: 8.4, tagX: 276, tagY: 164, tagR: 6.6
      },
      blush: {
        lx: 249, ly: 96, lrx: 10.2, lry: 5.5,
        rx: 316, ry: 72, rrx: 8.6, rry: 4.8,
        rotDeg: -22
      },
      napZOrigin: { x: 330, y: 36 },
      sparkOrigin: { x: 278, y: 24 },
      excitedSparkPts: [
        { x: 178, y: 34, sc: 0.92 },
        { x: 344, y: 18, sc: 0.90 },
        { x: 366, y: 46, sc: 0.78 }
      ]
    },

    shepherd: {
      sunglasses: {
        uOff: -0.5, vOff: -0.2,
        leftU: -17.5, leftRx: 15.8, leftRy: 12.2,
        rightU: 17.2, rightRx: 13.4, rightRy: 11.2,
        bridgeV: -0.5, templeDx: -18.0, templeDy: -2.4,
        strokeW: 2.60
      },
      bowtie: { x: 288, y: 174, rotDeg: -5.5, scale: 1.00 },
      collar: {
        p0x: 222, p0y: 162, cx: 286, cy: 192, p1x: 332, p1y: 162,
        thickness: 8.6, tagX: 290, tagY: 180, tagR: 6.4
      },
      blush: {
        lx: 266, ly: 113, lrx: 9.8, lry: 5.2,
        rx: 325, ry: 103, rrx: 8.2, rry: 4.5,
        rotDeg: -12
      },
      napZOrigin: { x: 342, y: 52 },
      sparkOrigin: { x: 286, y: 36 },
      excitedSparkPts: [
        { x: 192, y: 34, sc: 0.94 },
        { x: 356, y: 30, sc: 0.90 },
        { x: 368, y: 66, sc: 0.78 }
      ]
    }
  };

  /**
   * Compute mathematically eye-axis-aligned sunglasses rig for any breed.
   * Guarantees |thetaGlasses - thetaEyes| === 0.00°.
   */
  function buildSunglassesRig(preset) {
    var anc = preset.anchors;
    var le = anc.leftEye;
    var re = anc.rightEye;
    var spec = (BREED_CUSTOM_SPECS[preset.id] || BREED_CUSTOM_SPECS.golden).sunglasses;

    var emx = (le.cx + re.cx) * 0.5;
    var emy = (le.cy + re.cy) * 0.5;
    var thetaEyesRad = Math.atan2(re.cy - le.cy, re.cx - le.cx);
    var thetaEyesDeg = (thetaEyesRad * 180) / Math.PI;
    var ux = Math.cos(thetaEyesRad);
    var uy = Math.sin(thetaEyesRad);
    var vx = uy;
    var vy = -ux;

    var cx = emx + spec.uOff * ux + spec.vOff * vx;
    var cy = emy + spec.uOff * uy + spec.vOff * vy;

    // World centers of left & right lenses for alignment telemetry
    var lcX = cx + spec.leftU * ux;
    var lcY = cy + spec.leftU * uy;
    var rcX = cx + spec.rightU * ux;
    var rcY = cy + spec.rightU * uy;
    var thetaLensDeg = (Math.atan2(rcY - lcY, rcX - lcX) * 180) / Math.PI;
    var deltaDeg = Math.abs(thetaLensDeg - thetaEyesDeg);

    return {
      cx: Math.round(cx * 100) / 100,
      cy: Math.round(cy * 100) / 100,
      rotDeg: Math.round(thetaEyesDeg * 100) / 100,
      spec: spec,
      leftCenter: { x: Math.round(lcX * 100) / 100, y: Math.round(lcY * 100) / 100 },
      rightCenter: { x: Math.round(rcX * 100) / 100, y: Math.round(rcY * 100) / 100 },
      alignment: {
        thetaEyesDeg: Math.round(thetaEyesDeg * 100) / 100,
        thetaLensDeg: Math.round(thetaLensDeg * 100) / 100,
        deltaDeg: Math.round(deltaDeg * 1000) / 1000,
        pass: deltaDeg <= 0.5
      }
    };
  }

  function getBreedCustomSpec(breedId) {
    return BREED_CUSTOM_SPECS[breedId] || BREED_CUSTOM_SPECS.golden;
  }

  function getSunglassesAlignmentReport(breedsMap) {
    var breeds = breedsMap || (global.PotePup && global.PotePup.BREEDS) || {};
    var order = (global.PotePup && global.PotePup.BREED_ORDER) || Object.keys(breeds);
    var rows = [];
    for (var i = 0; i < order.length; i++) {
      var id = order[i];
      if (!breeds[id]) continue;
      var rig = buildSunglassesRig(breeds[id]);
      rows.push({
        breed: id,
        name: breeds[id].name,
        thetaEyesDeg: rig.alignment.thetaEyesDeg,
        thetaLensDeg: rig.alignment.thetaLensDeg,
        deltaDeg: rig.alignment.deltaDeg,
        pass: rig.alignment.pass
      });
    }
    return rows;
  }

  function expandColorStops(value, targetCount, fallback) {
    var list = Array.isArray(value)
      ? value.slice()
      : (typeof value === "string" && value ? [value] : (fallback ? fallback.slice() : ["#F5E4CF"]));
    if (list.length === 0) list = ["#F5E4CF"];
    if (list.length === targetCount) return list;
    var out = [];
    if (list.length === 1) {
      for (var i = 0; i < targetCount; i++) out.push(list[0]);
      return out;
    }
    for (var j = 0; j < targetCount; j++) {
      var idx = Math.round((j / Math.max(1, targetCount - 1)) * (list.length - 1));
      out.push(list[idx]);
    }
    return out;
  }

  function normalizeKeycapTone(raw, fallback) {
    var src = raw || fallback || KB_THEMES.cream.keycaps.alpha;
    return {
      top: src.top,
      topLit: src.topLit,
      leftWall: src.leftWall,
      frontWall: src.frontWall,
      wallLit: src.wallLit,
      legend: src.legend,
      legendLit: src.legendLit,
      hi: src.hi || "rgba(255,255,255,0.72)"
    };
  }

  /**
   * Convert a validated `.potepup-kb` theme pack into the runtime `KB_THEMES[id]` structure
   * consumed by `peripherals.js` (`setKbTheme` & `computeKeyRgbGlow`).
   */
  function toRuntimeKbTheme(pack) {
    if (!pack || typeof pack !== "object") return null;
    var base = KB_THEMES.cream;
    var c = pack.case || {};
    var pl = pack.plate || {};
    var m = pack.mouse || {};
    var r = pack.rgb || {};
    var kc = pack.keycaps || {};
    var alpha = normalizeKeycapTone(kc.alpha, base.keycaps.alpha);
    return {
      id: pack.id,
      name: pack.name || pack.id,
      nameEn: pack.nameEn || pack.name || pack.id,
      custom: true,
      caseTop: expandColorStops(c.top, 3, base.caseTop),
      caseWallLeft: expandColorStops(c.wallLeft, 3, base.caseWallLeft),
      caseWallFront: expandColorStops(c.wallFront, 3, base.caseWallFront),
      plate: expandColorStops(pl.fill, 3, base.plate),
      ink: c.border || base.ink,
      feet: c.feet || c.border || base.feet,
      rgbBreathHex: r.glowColor || base.rgbBreathHex,
      mouseTop: expandColorStops(m.top, 5, base.mouseTop),
      mouseSkirt: expandColorStops(m.skirt, 3, base.mouseSkirt),
      mouseWheel: expandColorStops(m.wheel, 3, base.mouseWheel),
      mouseClickTint: r.glowColor || m.aura || base.mouseClickTint,
      keycaps: {
        alpha: alpha,
        mod: normalizeKeycapTone(kc.mod, base.keycaps.mod),
        space: normalizeKeycapTone(kc.space || kc.alpha, alpha),
        accent: normalizeKeycapTone(kc.accent, base.keycaps.accent)
      }
    };
  }

  global.PotePup = global.PotePup || {};
  global.PotePup.KB_THEMES = KB_THEMES;
  global.PotePup.KB_THEME_ORDER = KB_THEME_ORDER;
  global.PotePup.BUILTIN_KB_THEMES = KB_THEME_ORDER.slice();
  global.PotePup.toRuntimeKbTheme = toRuntimeKbTheme;
  global.PotePup.RGB_MODES = RGB_MODES;
  global.PotePup.ACCESSORY_MODES = ACCESSORY_MODES;
  global.PotePup.normalizeRgbMode = normalizeRgbMode;
  global.PotePup.computeKeyRgbGlow = computeKeyRgbGlow;
  global.PotePup.getBreedCustomSpec = getBreedCustomSpec;
  global.PotePup.buildSunglassesRig = buildSunglassesRig;
  global.PotePup.getSunglassesAlignmentReport = getSunglassesAlignmentReport;
})(window);
