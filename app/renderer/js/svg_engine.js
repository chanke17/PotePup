/* PotePup V2 Seamless Nano-Layered Pseudo-3D Engine (SVG + GPU WebGL Neck-Mesh Deformation)
 * Drives all 5 breeds through a single schema-driven engine:
 *  - L1 Tail (behind closed rump) & L2 Far Front Leg (behind closed chest, zero curtain!) on #pet-dog-back
 *  - L3 Seamless Core Body+Head (inpainted face, 0 seams, 0 neck notch!) on GPU WebGL #pet-dog-core canvas
 *    with single-draw-call 36x36 Vertex Shader smoothstep neck warp & premultiplied alpha
 *  - L4 Near Front Leg (soft feathered shoulder, crisp ink on both sides) + L5 Independent Spring Ears +
 *    Pure-Black Glossy Bean Eyes / Almond Whale Eyes + 4-Layer Oral Mask & Glossy Nose on #pet-dog-svg
 * Zero-GC hot loop & dirty-checked SVG attribute caching for locked 60/120 FPS.
 */
(function (global) {
  "use strict";

  var STAGE_W = 540;
  var STAGE_H = 472;
  var DOG_X = 18;
  var DOG_Y = 6;
  var DOG_SIZE = 416;
  // Fixed HD WebGL pixel buffer locked once at initialization: logical * 1.5x max scale * min(dpr, 2)
  // Prevents GPU FBO reallocation / flicker during continuous scale3d zoom or window resize!
  var MAX_FIXED_SCALE = 1.5;
  var FIXED_DPR = Math.min(Math.max(global.devicePixelRatio || 2, 1), 2);
  var CANVAS_SCALE = Math.max(2.0, MAX_FIXED_SCALE * FIXED_DPR);

  var NOTE_CFGS = [
    { side: "left",  off: 0.00, scale: 0.94 },
    { side: "right", off: 0.28, scale: 0.88 },
    { side: "left",  off: 0.56, scale: 0.86 },
    { side: "right", off: 0.82, scale: 0.92 }
  ];

  var SPARKLE_CFGS = [
    { dx: -52, dy: -4,  off: 0.00, rise: 18, scale: 1.05 },
    { dx: 46,  dy: -10, off: 0.25, rise: 20, scale: 0.96 },
    { dx: -18, dy: -20, off: 0.50, rise: 20, scale: 1.00 },
    { dx: 22,  dy: -18, off: 0.75, rise: 18, scale: 0.90 }
  ];

  var NAP_Z_CFGS = [
    { off: 0.00, x0: 10, y0: 4,  dx: 28, dy: -28, scale: 0.88 },
    { off: 0.34, x0: 22, y0: -6, dx: 34, dy: -34, scale: 0.96 },
    { off: 0.68, x0: 32, y0: -14, dx: 36, dy: -36, scale: 1.02 }
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function f1(n) {
    return n.toFixed(2);
  }

  /**
   * Dirty-checked SVG attribute setter: skips redundant DOM writes when formatted value is unchanged.
   */
  function setAttr(el, name, val) {
    if (!el) return;
    var cache = el.__ppAttr;
    if (!cache) {
      cache = el.__ppAttr = {};
    }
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
   * Zero-GC cubic-Bezier connected front leg & chubby 3-toe paw path builder
   * in 416x416 dog-local space, writing into preallocated `out` object.
   */
  function buildLegPaths(isNear, sx, sy, padX, padY, lift, press, pawWidthScale, maxReach, heavySquash, sockLen, out) {
    var targetX = padX;
    var targetY = padY - (isNear ? 5.2 : 4.6);

    var dx = targetX - sx;
    var dy = targetY - sy;
    var dist = Math.hypot(dx, dy) || 1;
    var px = targetX;
    var py = targetY;
    if (dist > maxReach) {
      var s = maxReach / dist;
      px = sx + dx * s;
      py = sy + dy * s;
      dx = px - sx;
      dy = py - sy;
    }

    var pressSq = clamp(press || 0, 0, 1) * heavySquash;
    var liftAmt = clamp(lift || 0, 0, 1);
    var pw = (isNear ? 1.0 : 0.85) * pawWidthScale;
    var padBottomY = py + (isNear ? 7.8 : 6.8) * Math.min(pawWidthScale, 1.08) + pressSq * 1.15;

    var baseWristDx = isNear ? -17.5 : -14.8;
    var baseWristDy = isNear ? -26.0 : -22.0;
    var dirBiasX = clamp((dx - (isNear ? 26 : 12)) * 0.14, -10, 14);
    var wx = px + baseWristDx - dirBiasX * 0.45;
    var rawArmDx = wx - sx;
    var farStretch = !isNear ? clamp((rawArmDx - 28) / 72, 0, 1) : 0;
    var highReach = !isNear ? clamp((sy + 26 - py) / 28, 0, 1) * farStretch : 0;
    wx -= highReach * 3.5;
    var wy = py + (baseWristDy + farStretch * 4.4 + highReach * 8.6) + liftAmt * 2.2;

    var pawTilt = clamp((dx - (isNear ? 24 : 16)) * 0.0042 + liftAmt * 0.13, -0.22, 0.28);
    var cosT = Math.cos(pawTilt);
    var sinT = Math.sin(pawTilt);

    var shScale = clamp(pawWidthScale, 0.90, 1.15);
    var farScale = !isNear ? lerp(shScale, Math.max(shScale, 0.99), farStretch * 0.65) : shScale;
    var shLx = isNear ? (sx - 23.5 * shScale) : (sx - (18.0 - farStretch * 3.0) * farScale);
    var shLy = isNear ? sy : (sy + 20.0 + farStretch * 5.0 * farScale);
    var shRx = isNear ? (sx + 20.5 * shScale) : (sx + 14.5 * farScale);
    var shRy = isNear ? (sy - 2.0) : (sy - 6.0 - (farStretch * 1.4 + highReach * 3.0) * farScale);

    var armDx = wx - sx;
    var armDy = wy - sy;
    var armLen = Math.hypot(armDx, armDy) || 1;
    var sideStretch = clamp((armDx - 16) / 68, 0, 1);
    var perpX = armDy / armLen;
    var perpY = -armDx / armLen;
    var wrAxisX = lerp(1.0, perpX, sideStretch * (isNear ? 0.72 : 0.76));
    var wrAxisY = lerp(0.0, perpY, sideStretch * (isNear ? 0.72 : 0.76));
    if (!isNear) {
      var wrAxisLen = Math.hypot(wrAxisX, wrAxisY) || 1;
      wrAxisX /= wrAxisLen;
      wrAxisY /= wrAxisLen;
    }
    var wrHalfW = isNear
      ? 16.0 * shScale
      : (12.6 * (1.0 + farStretch * 0.04) + (1.0 - farStretch) * 1.2) * farScale;

    var wrLx = wx - wrAxisX * wrHalfW;
    var wrLy = wy - wrAxisY * wrHalfW + 1.2;
    var wrRx = wx + wrAxisX * wrHalfW;
    var wrRy = wy + wrAxisY * wrHalfW - 0.8;

    // Inline pOff(ox, oy) -> (px + (ox*cosT - oy*sinT)*pw, py + (ox*sinT + oy*cosT)*pw)
    var heelX = px + (-24.8 * cosT - -2.5 * sinT) * pw;
    var heelY = py + (-24.8 * sinT + -2.5 * cosT) * pw;
    var bLOy = 8.0 + pressSq * 0.85;
    var botLx = px + (-13.2 * cosT - bLOy * sinT) * pw;
    var botLy = py + (-13.2 * sinT + bLOy * cosT) * pw;
    var bROy = 7.4 + pressSq * 0.85;
    var botRx = px + (11.4 * cosT - bROy * sinT) * pw;
    var botRy = py + (11.4 * sinT + bROy * cosT) * pw;
    var tfOy = -2.2 - liftAmt * 1.2;
    var toeFrontX = px + (22.8 * cosT - tfOy * sinT) * pw;
    var toeFrontY = py + (22.8 * sinT + tfOy * cosT) * pw;
    var inOy = -13.8 - liftAmt * 0.8;
    var instepX = px + (13.2 * cosT - inOy * sinT) * pw;
    var instepY = py + (13.2 * sinT + inOy * cosT) * pw;

    var bowBack = isNear ? -5.0 : -5.6 * (1.0 - farStretch * 0.35);
    var bowFront = isNear ? -2.2 : -4.2 * (1.0 - farStretch * 0.35);
    var elbowLow1 = (farStretch * 9.8 + highReach * 2.2) * farScale;
    var elbowLow2 = (farStretch * 5.2 + highReach * 1.6) * farScale;
    var elbowUp1 = (farStretch * 4.0 + highReach * 2.4) * farScale;
    var elbowUp2 = (farStretch * 1.6 + highReach * 1.8) * farScale;
    var cL1x = lerp(shLx, wrLx, 0.36) + bowBack;
    var cL1y = lerp(shLy, wrLy, 0.38) + elbowLow1;
    var cL2x = lerp(shLx, wrLx, 0.74) + bowBack * 0.4;
    var cL2y = lerp(shLy, wrLy, 0.72) + elbowLow2;
    var cR1x = lerp(shRx, wrRx, 0.34) + bowFront;
    var cR1y = lerp(shRy, wrRy, 0.36) + elbowUp1;
    var cR2x = lerp(shRx, wrRx, 0.72) + bowFront * 0.45;
    var cR2y = lerp(shRy, wrRy, 0.74) + elbowUp2;

    var wrRHandleX = wrRx + 2.0 + farStretch * 4.6 + highReach * 6.0;
    var wrRHandleY = wrRy + (isNear ? 7.8 : 7.4) - farStretch * 3.2 - highReach * 4.0;
    var instepInX = instepX - 5.2 - highReach * 3.0;
    var instepInY = instepY - 5.2 - highReach * 2.0;
    var wrLHandleX = wrLx + 2.0 + farStretch * 3.8 + highReach * 4.0;
    var wrLHandleY = lerp(
      wrLy + (isNear ? 11.0 : 9.0 - farStretch * 3.2) * pw,
      Math.min(wrLy + 1.5, botLy + 0.5),
      highReach * 0.85
    );
    var heelCtrlX = lerp(heelX - 2.0, lerp(wrLx, botLx, 0.60), highReach * 0.75);
    var heelCtrlY = lerp(heelY + 3.5, Math.max(wrLy, botLy) + 0.5, highReach * 0.75);

    var botMid38X = lerp(botLx, botRx, 0.38);
    var botMid78X = lerp(botLx, botRx, 0.78);

    out.fillPath =
      "M" + f1(shLx) + "," + f1(shLy) +
      " C" + f1(cL1x) + "," + f1(cL1y) + " " + f1(cL2x) + "," + f1(cL2y) + " " + f1(wrLx) + "," + f1(wrLy) +
      " C" + f1(wrLHandleX) + "," + f1(wrLHandleY) + " " + f1(heelCtrlX) + "," + f1(heelCtrlY) + " " + f1(botLx) + "," + f1(botLy) +
      " C" + f1(botMid38X) + "," + f1(padBottomY + 1.8) + " " + f1(botMid78X) + "," + f1(padBottomY + 1.2) + " " + f1(botRx) + "," + f1(botRy) +
      " C" + f1(toeFrontX + 2.4) + "," + f1(botRy - 2.0) + " " + f1(toeFrontX + 2.1) + "," + f1(toeFrontY - 5.2) + " " + f1(instepX) + "," + f1(instepY) +
      " C" + f1(instepInX) + "," + f1(instepInY) + " " + f1(wrRHandleX) + "," + f1(wrRHandleY) + " " + f1(wrRx) + "," + f1(wrRy) +
      " C" + f1(cR2x) + "," + f1(cR2y) + " " + f1(cR1x) + "," + f1(cR1y) + " " + f1(shRx) + "," + f1(shRy) +
      " Z";

    out.shadePath =
      "M" + f1(lerp(shLx, shRx, 0.62)) + "," + f1(lerp(shLy, shRy, 0.62) + 8) +
      " C" + f1(cR1x - 4) + "," + f1(cR1y + farStretch * 2.5) + " " + f1(cR2x - 4) + "," + f1(cR2y + farStretch * 2.0) + " " + f1(wrRx) + "," + f1(wrRy) +
      " C" + f1(wrRHandleX) + "," + f1(wrRHandleY) + " " + f1(instepInX + 1.2) + "," + f1(instepInY + 1.2) + " " + f1(instepX) + "," + f1(instepY) +
      " C" + f1(toeFrontX + 2) + "," + f1(toeFrontY - 4.8) + " " + f1(toeFrontX + 2) + "," + f1(botRy - 2) + " " + f1(botRx) + "," + f1(botRy) +
      " C" + f1(px) + "," + f1(padBottomY) + " " + f1(px - 10) + "," + f1(py + 1) + " " + f1(lerp(wrLx, wrRx, 0.52)) + "," + f1(wy + 4) +
      " Z";

    if (isNear) {
      var fsx = lerp(shRx, wrRx, 0.16);
      var fsy = lerp(shRy, wrRy, 0.16);
      var cR1Tx = lerp(fsx, wrRx, 0.35) + bowFront;
      var cR1Ty = lerp(fsy, wrRy, 0.35);
      var bex = lerp(shLx, wrLx, 0.30);
      var bey = lerp(shLy, wrLy, 0.30);
      var cL1Tx = lerp(bex, wrLx, 0.42) + bowBack * 0.7;
      var cL1Ty = lerp(bey, wrLy, 0.42);
      out.strokePath =
        "M" + f1(fsx) + "," + f1(fsy) +
        " C" + f1(cR1Tx) + "," + f1(cR1Ty) + " " + f1(cR2x) + "," + f1(cR2y) + " " + f1(wrRx) + "," + f1(wrRy) +
        " C" + f1(wrRx + 2.0) + "," + f1(wrRy + 7.8) + " " + f1(instepX - 5.2) + "," + f1(instepY - 5.2) + " " + f1(instepX) + "," + f1(instepY) +
        " C" + f1(toeFrontX + 2.1) + "," + f1(toeFrontY - 5.2) + " " + f1(toeFrontX + 2.4) + "," + f1(botRy - 2.0) + " " + f1(botRx) + "," + f1(botRy) +
        " C" + f1(botMid78X) + "," + f1(padBottomY + 1.2) + " " + f1(botMid38X) + "," + f1(padBottomY + 1.8) + " " + f1(botLx) + "," + f1(botLy) +
        " C" + f1(heelX - 2.0) + "," + f1(heelY + 4.0) + " " + f1(wrLx + 2.0) + "," + f1(wrLy + 10.5 * pw) + " " + f1(wrLx) + "," + f1(wrLy) +
        " C" + f1(cL2x) + "," + f1(cL2y) + " " + f1(cL1Tx) + "," + f1(cL1Ty) + " " + f1(bex) + "," + f1(bey);
    } else {
      out.strokePath =
        "M" + f1(shRx) + "," + f1(shRy) +
        " C" + f1(cR1x) + "," + f1(cR1y) + " " + f1(cR2x) + "," + f1(cR2y) + " " + f1(wrRx) + "," + f1(wrRy) +
        " C" + f1(wrRHandleX) + "," + f1(wrRHandleY) + " " + f1(instepInX + 0.4) + "," + f1(instepInY + 0.4) + " " + f1(instepX) + "," + f1(instepY) +
        " C" + f1(toeFrontX + 2.0) + "," + f1(toeFrontY - 4.8) + " " + f1(toeFrontX + 2.2) + "," + f1(botRy - 1.8) + " " + f1(botRx) + "," + f1(botRy) +
        " C" + f1(botMid78X) + "," + f1(padBottomY + 1.0) + " " + f1(botMid38X) + "," + f1(padBottomY + 1.4) + " " + f1(botLx) + "," + f1(botLy) +
        " C" + f1(heelCtrlX) + "," + f1(heelCtrlY) + " " + f1(wrLHandleX) + "," + f1(wrLHandleY) + " " + f1(wrLx) + "," + f1(wrLy) +
        " C" + f1(cL2x) + "," + f1(cL2y) + " " + f1(cL1x) + "," + f1(cL1y) + " " + f1(shLx) + "," + f1(shLy);
    }

    var t1aOy = 7.4 + pressSq * 0.65;
    var t1ax = px + (-2.0 * cosT - t1aOy * sinT) * pw;
    var t1ay = py + (-2.0 * sinT + t1aOy * cosT) * pw;
    var t1cx = px + (-3.5 * cosT - 2.2 * sinT) * pw;
    var t1cy = py + (-3.5 * sinT + 2.2 * cosT) * pw;
    var t1bx = px + (-6.8 * cosT - -1.6 * sinT) * pw;
    var t1by = py + (-6.8 * sinT + -1.6 * cosT) * pw;

    var t2aOy = 6.2 + pressSq * 0.55;
    var t2ax = px + (9.0 * cosT - t2aOy * sinT) * pw;
    var t2ay = py + (9.0 * sinT + t2aOy * cosT) * pw;
    var t2cx = px + (7.6 * cosT - 1.2 * sinT) * pw;
    var t2cy = py + (7.6 * sinT + 1.2 * cosT) * pw;
    var t2bx = px + (4.2 * cosT - -3.0 * sinT) * pw;
    var t2by = py + (4.2 * sinT + -3.0 * cosT) * pw;

    out.toesPath =
      "M" + f1(t1ax) + "," + f1(t1ay) + " Q" + f1(t1cx) + "," + f1(t1cy) + " " + f1(t1bx) + "," + f1(t1by) +
      " M" + f1(t2ax) + "," + f1(t2ay) + " Q" + f1(t2cx) + "," + f1(t2cy) + " " + f1(t2bx) + "," + f1(t2by);

    if (sockLen > 0.005) {
      // Subdivide shoulder->wrist Beziers at t = cuffT (distal fraction controlled by sockLen)
      var cuffT = clamp(1.04 - sockLen * 0.98, 0.08, 0.98);
      var mt = 1.0 - cuffT;
      // Left arm Bezier (shL, cL1, cL2, wrL) split at cuffT -> segment [cuffT..1]
      var l01x = shLx * mt + cL1x * cuffT, l01y = shLy * mt + cL1y * cuffT;
      var l12x = cL1x * mt + cL2x * cuffT, l12y = cL1y * mt + cL2y * cuffT;
      var l23x = cL2x * mt + wrLx * cuffT, l23y = cL2y * mt + wrLy * cuffT;
      var l123x = l12x * mt + l23x * cuffT, l123y = l12y * mt + l23y * cuffT;
      var cuffLx = (l01x * mt + l12x * cuffT) * mt + l123x * cuffT;
      var cuffLy = (l01y * mt + l12y * cuffT) * mt + l123y * cuffT;

      // Right arm Bezier (shR, cR1, cR2, wrR) split at cuffT -> reverse segment [1..cuffT]
      var r01x = shRx * mt + cR1x * cuffT, r01y = shRy * mt + cR1y * cuffT;
      var r12x = cR1x * mt + cR2x * cuffT, r12y = cR1y * mt + cR2y * cuffT;
      var r23x = cR2x * mt + wrRx * cuffT, r23y = cR2y * mt + wrRy * cuffT;
      var r123x = r12x * mt + r23x * cuffT, r123y = r12y * mt + r23y * cuffT;
      var cuffRx = (r01x * mt + r12x * cuffT) * mt + r123x * cuffT;
      var cuffRy = (r01y * mt + r12y * cuffT) * mt + r123y * cuffT;

      var cuffMidX = (cuffLx + cuffRx) * 0.5;
      var cuffMidY = (cuffLy + cuffRy) * 0.5 + 2.4 * pw;

      out.sockPath =
        "M" + f1(cuffLx) + "," + f1(cuffLy) +
        " C" + f1(l123x) + "," + f1(l123y) + " " + f1(l23x) + "," + f1(l23y) + " " + f1(wrLx) + "," + f1(wrLy) +
        " C" + f1(wrLHandleX) + "," + f1(wrLHandleY) + " " + f1(heelCtrlX) + "," + f1(heelCtrlY) + " " + f1(botLx) + "," + f1(botLy) +
        " C" + f1(botMid38X) + "," + f1(padBottomY + 1.8) + " " + f1(botMid78X) + "," + f1(padBottomY + 1.2) + " " + f1(botRx) + "," + f1(botRy) +
        " C" + f1(toeFrontX + 2.4) + "," + f1(botRy - 2.0) + " " + f1(toeFrontX + 2.1) + "," + f1(toeFrontY - 5.2) + " " + f1(instepX) + "," + f1(instepY) +
        " C" + f1(instepInX) + "," + f1(instepInY) + " " + f1(wrRHandleX) + "," + f1(wrRHandleY) + " " + f1(wrRx) + "," + f1(wrRy) +
        " C" + f1(r23x) + "," + f1(r23y) + " " + f1(r123x) + "," + f1(r123y) + " " + f1(cuffRx) + "," + f1(cuffRy) +
        " Q" + f1(cuffMidX) + "," + f1(cuffMidY) + " " + f1(cuffLx) + "," + f1(cuffLy) +
        " Z";
    } else {
      out.sockPath = "";
    }
  }

  class PetSvgEngine {
    constructor(svgNode, initialBreedId) {
      this.svg = svgNode;
      this.backSvg = document.getElementById("pet-dog-back");
      this.coreCanvas = document.getElementById("pet-dog-core");

      // Fallback auto-creation if embedded without back/core elements
      if (!this.backSvg && this.svg && this.svg.parentNode) {
        this.backSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        this.backSvg.id = "pet-dog-back";
        this.backSvg.setAttribute("class", "stage-layer dog-back-svg");
        this.svg.parentNode.insertBefore(this.backSvg, this.svg);
      }
      if (!this.coreCanvas && this.svg && this.svg.parentNode) {
        this.coreCanvas = document.createElement("canvas");
        this.coreCanvas.id = "pet-dog-core";
        this.coreCanvas.className = "stage-layer dog-core-canvas";
        this.svg.parentNode.insertBefore(this.coreCanvas, this.svg);
      }

      var WebGLCtor = global.PotePup && global.PotePup.CoreWebGLRenderer;
      this.coreRenderer = (this.coreCanvas && WebGLCtor) ? new WebGLCtor(this.coreCanvas) : null;
      this.stageW = STAGE_W;
      this.stageH = STAGE_H;
      this.ready = false;
      this.preset = null;
      this.pack = null;
      this.mouthGeom = null;
      this.el = null;
      this.lastState = null;
      this.cropToDog = false;

      // Telemetry for ear angle & 2.5D typing bow verification
      this.lastLeftEarRotDeg = 0;
      this.lastRightEarRotDeg = 0;
      this.lastHeadTy = 0;
      this.lastFaceRelDy = 0;
      this.lastMuzzleRelDy = 0;
      this.lastDiyMuzzleTx = 0;
      this.lastDiyMuzzleTy = 0;
      this.lastHpRelDy = 0;
      this._coreBufferLocked = false;
      this._diyMuzzleParallax = 1.18;
      this._pawSockLen = 0;

      // Reusable scratch objects (zero per-frame heap allocation in render hot loop)
      this._farLocal = { x: 0, y: 0 };
      this._nearLocal = { x: 0, y: 0 };
      this._legOut = { fillPath: "", shadePath: "", strokePath: "", toesPath: "", sockPath: "" };
      this._coreParams = {
        img: null,
        texKey: "",
        zeroDeform: false,
        canvasW: STAGE_W,
        canvasH: STAGE_H,
        stageOffX: DOG_X,
        stageOffY: DOG_Y,
        yTop: 150,
        yBot: 230,
        npX: 282,
        npY: 144,
        bbX: 206,
        bbY: 356,
        bsx: 1,
        bsy: 1,
        bodyDx: 0,
        bodyDy: 0,
        headTx: 0,
        headTy: 0,
        headRotRad: 0,
        mouseLeanLocalX: 0,
        presetScale: 1,
        presetOffX: 0,
        presetOffY: 0
      };

      // Preload all 5 breeds' core images and upload GPU WebGLTextures once
      this.coreCache = {};
      this._preloadCoreImages();

      this.svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      if (this.backSvg) this.backSvg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      this._applyViewBox();
      this.setBreed(initialBreedId || "golden");
      this.ready = true;
    }

    _preloadCoreImages() {
      var assets = global.PotePup && global.PotePup.BREED_ASSETS;
      if (!assets) return;
      var self = this;
      Object.keys(assets).forEach(function (bid) {
        self.preloadBreedCore(bid, bid !== "golden");
      });
    }

    preloadBreedCore(bid, isAsync) {
      var assets = global.PotePup && global.PotePup.BREED_ASSETS;
      var breeds = global.PotePup && global.PotePup.BREEDS;
      var pack = assets && assets[bid];
      var preset = breeds && breeds[bid];
      if (!pack || !pack.images || !pack.images.core) return;
      var self = this;
      var tinter = global.PotePupZoneTinter || (global.PotePup && global.PotePup.ZoneTinter);
      var rawDiy = (preset && preset.diyZones) || pack.diyZones || null;

      // Release any previous WebGL textures if re-registering/updating a custom skin ID
      if (this.coreRenderer) {
        this.coreRenderer.deleteTexture(bid + ":core");
        this.coreRenderer.deleteTexture(bid + ":face");
      }

      var entry = { core: null, coreWithFace: null };
      this.coreCache[bid] = entry;

      var img = new Image();
      img.decoding = isAsync ? "async" : "sync";
      img.onload = function () {
        if (self.coreCache[bid] !== entry) return;
        var texSource = img;
        if (tinter && rawDiy && tinter.hasActiveFurZones(rawDiy, "core", false)) {
          var tinted = tinter.tintPartToCanvasSync(img, "core", rawDiy, preset ? preset.anchors : null);
          if (tinted) texSource = tinted;
        }
        entry.core = texSource;
        if (self.coreRenderer) {
          self.coreRenderer.uploadTexture(bid + ":core", texSource, true);
        }
        if (self.preset && self.preset.id === bid && self.lastState) {
          self.render(self.lastState);
        }
      };
      img.src = pack.images.core;
      entry.core = img;
    }

    unregisterCoreAsset(bid) {
      if (!bid) return;
      delete this.coreCache[bid];
      if (this.coreRenderer) {
        this.coreRenderer.deleteTexture(bid + ":core");
        this.coreRenderer.deleteTexture(bid + ":face");
        this.coreRenderer.invalidate();
      }
    }

    _applyViewBox(allowBufferResize) {
      var vb = this.cropToDog
        ? ("0 0 " + DOG_SIZE + " " + DOG_SIZE)
        : ("0 0 " + STAGE_W + " " + STAGE_H);
      this.svg.setAttribute("viewBox", vb);
      if (this.backSvg) this.backSvg.setAttribute("viewBox", vb);

      // Lock WebGL backing store once at initialization; never reallocate during scale/resize!
      if (this.coreCanvas && (!this._coreBufferLocked || allowBufferResize)) {
        var cw = this.cropToDog ? DOG_SIZE : STAGE_W;
        var ch = this.cropToDog ? DOG_SIZE : STAGE_H;
        var targetW = Math.round(cw * CANVAS_SCALE);
        var targetH = Math.round(ch * CANVAS_SCALE);
        if (this.coreCanvas.width !== targetW) this.coreCanvas.width = targetW;
        if (this.coreCanvas.height !== targetH) this.coreCanvas.height = targetH;
        this._coreBufferLocked = true;
        if (this.coreRenderer) this.coreRenderer.invalidate();
      }

      var rootTf = this.cropToDog ? "" : ("translate(" + DOG_X + "," + DOG_Y + ")");
      if (this.el && this.el.root) {
        setAttr(this.el.root, "transform", rootTf);
      }
      if (this.el && this.el.backRoot) {
        setAttr(this.el.backRoot, "transform", rootTf);
      }
    }

    setCropToDog(enabled) {
      var next = !!enabled;
      if (this.cropToDog === next) return;
      this.cropToDog = next;
      this._applyViewBox(true);
      if (this.lastState) this.render(this.lastState);
    }

    setBreed(breedId) {
      var breeds = global.PotePup.BREEDS;
      var preset = breeds[breedId] || breeds.golden;
      this.preset = preset;
      if (!this.coreCache[preset.id]) {
        this.preloadBreedCore(preset.id, false);
      }

      var built = global.PotePup.SvgBuilder.buildDogSvg(preset);
      this.mouthGeom = built.mouthGeom;
      this.pack = built.pack;

      var rootTf = this.cropToDog ? "" : ("translate(" + DOG_X + "," + DOG_Y + ")");

      if (this.backSvg) {
        this.backSvg.innerHTML =
          '<g id="dog-back-root" transform="' + rootTf + '">' +
          built.backMarkup +
          "</g>";
      }

      this.svg.innerHTML =
        '<g id="dog-root" transform="' + rootTf + '">' +
        built.frontMarkup +
        "</g>";

      var backRoot = this.backSvg ? this.backSvg.querySelector("#dog-back-root") : null;
      var root = this.svg.querySelector("#dog-root");
      var scaleGroup = root.querySelector("#dog-scale-group");
      var backScaleGroup = backRoot ? backRoot.querySelector("#dog-back-scale-group") : null;

      var bs = preset.proportions.bodyScale || 1.0;
      var bo = preset.proportions.bodyOffset || { x: 0, y: 0 };
      var bb = preset.anchors.bodyBase;
      if (Math.abs(bs - 1.0) > 0.0005 || Math.abs(bo.x) > 0.01 || Math.abs(bo.y) > 0.01) {
        var stf =
          "translate(" + (bb.x + bo.x).toFixed(2) + "," + (bb.y + bo.y).toFixed(2) + ") " +
          "scale(" + bs.toFixed(4) + ") " +
          "translate(" + (-bb.x).toFixed(2) + "," + (-bb.y).toFixed(2) + ")";
        scaleGroup.setAttribute("transform", stf);
        if (backScaleGroup) backScaleGroup.setAttribute("transform", stf);
      }

      var hpFarNode = (backRoot && backRoot.querySelector("#dog-hp-far")) || root.querySelector("#dog-hp-far");
      var hpNoteSlots = [];
      for (var ni = 0; ni < 4; ni++) {
        var nEl = root.querySelector("#dog-hp-note-" + ni);
        if (nEl) hpNoteSlots.push(nEl);
      }

      var sparkleSlots = [];
      for (var si = 0; si < 4; si++) {
        var spEl = root.querySelector("#dog-mood-sparkle-" + si);
        if (spEl) sparkleSlots.push(spEl);
      }
      var esparkSlots = [];
      for (var esi = 0; esi < 3; esi++) {
        var esEl = root.querySelector("#dog-mood-espark-" + esi);
        if (esEl) esparkSlots.push(esEl);
      }
      var napZSlots = [];
      var napZFlips = [];
      for (var zi = 0; zi < 3; zi++) {
        var zEl = root.querySelector("#dog-mood-nap-z-" + zi);
        var zfEl = root.querySelector("#dog-mood-nap-z-flip-" + zi);
        if (zEl) {
          napZSlots.push(zEl);
          napZFlips.push(zfEl);
        }
      }

      this.el = {
        root: root,
        backRoot: backRoot,
        scaleGroup: scaleGroup,
        backScaleGroup: backScaleGroup,
        backHead: backRoot ? backRoot.querySelector("#dog-back-head") : null,
        tail: backRoot ? backRoot.querySelector("#dog-tail") : null,
        farLegDyn: backRoot ? backRoot.querySelector("#dog-far-leg-dyn") : null,
        farLegFill: backRoot ? backRoot.querySelector("#far-leg-dyn-fill") : null,
        farLegShade: backRoot ? backRoot.querySelector("#far-leg-dyn-shade") : null,
        farLegSock: backRoot ? backRoot.querySelector("#far-leg-dyn-sock") : null,
        farLegStroke: backRoot ? backRoot.querySelector("#far-leg-dyn-stroke") : null,
        farLegToes: backRoot ? backRoot.querySelector("#far-leg-dyn-toes") : null,
        nearLegDyn: root.querySelector("#dog-near-leg-dyn"),
        nearLegFill: root.querySelector("#near-leg-dyn-fill"),
        nearLegShade: root.querySelector("#near-leg-dyn-shade"),
        nearLegSock: root.querySelector("#near-leg-dyn-sock"),
        nearLegStroke: root.querySelector("#near-leg-dyn-stroke"),
        nearLegToes: root.querySelector("#near-leg-dyn-toes"),
        head: root.querySelector("#dog-head"),
        leftEar: root.querySelector("#dog-left-ear"),
        rightEar: root.querySelector("#dog-right-ear"),
        diyFace: root.querySelector("#dog-diy-face"),
        diyCheeks: root.querySelector("#dog-diy-cheeks"),
        diyMuzzle: root.querySelector("#dog-diy-muzzle"),
        diyMuzzleBridge: root.querySelector("#dog-diy-muzzle-bridge"),
        diyBrows: root.querySelector("#dog-diy-brows"),
        eyes: root.querySelector("#dog-eyes"),
        eyesLive: root.querySelector("#dog-eyes-live"),
        eyeLeft: root.querySelector("#dog-eye-left"),
        eyeLeftBody: root.querySelector("#dog-eye-left-body"),
        eyeLeftPupil: root.querySelector("#dog-eye-left-pupil"),
        eyeLeftHl: root.querySelector("#dog-eye-left-hl"),
        eyeLeftBlink: root.querySelector("#dog-eye-left-blink"),
        eyeLeftHappy: root.querySelector("#dog-eye-left-happy"),
        eyeRight: root.querySelector("#dog-eye-right"),
        eyeRightBody: root.querySelector("#dog-eye-right-body"),
        eyeRightPupil: root.querySelector("#dog-eye-right-pupil"),
        eyeRightHl: root.querySelector("#dog-eye-right-hl"),
        eyeRightBlink: root.querySelector("#dog-eye-right-blink"),
        eyeRightHappy: root.querySelector("#dog-eye-right-happy"),
        muzzle: root.querySelector("#dog-muzzle"),
        muzzleLive: root.querySelector("#dog-muzzle-live"),
        noseLive: root.querySelector("#dog-nose-live"),
        mouthCavity: root.querySelector("#dog-mouth-cavity"),
        tongueLive: root.querySelector("#dog-tongue-live"),
        upperLipLine: root.querySelector("#dog-upper-lip-line"),
        neckAcc: root.querySelector("#dog-neck-acc"),
        accSunglasses: root.querySelector("#dog-acc-sunglasses"),
        accBowtie: root.querySelector("#dog-acc-bowtie"),
        accCollar: root.querySelector("#dog-acc-collar"),
        moodBlush: root.querySelector("#dog-mood-blush"),
        moodSparkles: root.querySelector("#dog-mood-sparkles"),
        moodSparkleSlots: sparkleSlots,
        moodSparks: root.querySelector("#dog-mood-sparks"),
        moodEsparkSlots: esparkSlots,
        moodNapZ: root.querySelector("#dog-mood-nap-z"),
        moodNapZSlots: napZSlots,
        moodNapZFlips: napZFlips,
        hpFar: hpFarNode,
        hpFarInner: hpFarNode ? hpFarNode.querySelector("#dog-hp-far-inner") : null,
        hpFarRing: hpFarNode ? hpFarNode.querySelector("#dog-hp-far-ring") : null,
        hpFarRingGlow: hpFarNode ? hpFarNode.querySelector("#dog-hp-far-ring-glow") : null,
        hpNearRod: root.querySelector("#dog-hp-near-rod"),
        hpBand: root.querySelector("#dog-hp-band"),
        hpNear: root.querySelector("#dog-hp-near"),
        hpNearInner: root.querySelector("#dog-hp-near-inner"),
        hpNearRing: root.querySelector("#dog-hp-near-ring"),
        hpNearRingGlow: root.querySelector("#dog-hp-near-ring-glow"),
        hpNotes: root.querySelector("#dog-hp-notes"),
        hpNoteSlots: hpNoteSlots
      };

      var tinter = global.PotePupZoneTinter || (global.PotePup && global.PotePup.ZoneTinter);
      var rawDiy = preset.diyZones || (this.pack && this.pack.diyZones) || null;
      var normDiy = (tinter && rawDiy) ? tinter.normalizeDiyZones(rawDiy) : rawDiy;
      var diyOn = !!(normDiy && normDiy.enabled !== false);
      this._diyMuzzleParallax = (diyOn && normDiy.muzzle && typeof normDiy.muzzle.parallax === "number")
        ? clamp(normDiy.muzzle.parallax, 0, 3.0)
        : 1.18;
      this._pawSockLen = (diyOn && normDiy.pawSocks && normDiy.pawSocks.enabled)
        ? clamp(typeof normDiy.pawSocks.length === "number" ? normDiy.pawSocks.length : 0.34, 0.04, 0.96)
        : 0;

      // Apply offline ink-preserving furZones tinting to SVG earLeft/earRight/tail parts when unbaked
      if (tinter && diyOn && normDiy.furZonesBaked !== true && this.pack && this.pack.images) {
        var selfEngine = this;
        var activeBid = preset.id;
        var tintSvgPart = function (partKind, groupEl) {
          if (!groupEl || !selfEngine.pack.images[partKind]) return;
          if (!tinter.hasActiveFurZones(normDiy, partKind, false)) return;
          var imgNode = groupEl.querySelector("image");
          if (!imgNode) return;
          tinter.tintPartImage(selfEngine.pack.images[partKind], partKind, normDiy, preset.anchors).then(function (tintedHref) {
            if (!tintedHref || !selfEngine.preset || selfEngine.preset.id !== activeBid) return;
            imgNode.setAttribute("href", tintedHref);
          });
        };
        tintSvgPart("tail", this.el.tail);
        tintSvgPart("earLeft", this.el.leftEar);
        tintSvgPart("earRight", this.el.rightEar);
      }

      if (this.coreRenderer) {
        this.coreRenderer.invalidate();
      }
      if (this.lastState) {
        this.render(this.lastState);
      }
      return preset;
    }

    stageToLocal(stageX, stageY, out) {
      var bs = this.preset.proportions.bodyScale || 1.0;
      var bo = this.preset.proportions.bodyOffset;
      var boX = bo ? bo.x : 0;
      var boY = bo ? bo.y : 0;
      var bb = this.preset.anchors.bodyBase;
      var lx = bb.x + (stageX - DOG_X - boX - bb.x) / bs;
      var ly = bb.y + (stageY - DOG_Y - boY - bb.y) / bs;
      if (out) {
        out.x = lx;
        out.y = ly;
        return out;
      }
      return { x: lx, y: ly };
    }

    _drawCoreGPU(zeroDeform, bsx, bsy, bodyLeanX, bodyLeanY, mouseLeanLocalX, headTx, headTy, totalHeadRot) {
      if (!this.coreRenderer) return;
      var bid = this.preset.id;
      var cache = this.coreCache[bid];
      if (zeroDeform && cache && !cache.coreWithFace && this.pack && this.pack.images && this.pack.images.coreWithFace) {
        var self = this;
        var faceImg = new Image();
        faceImg.decoding = "sync";
        faceImg.onload = function () {
          if (self.coreRenderer) self.coreRenderer.uploadTexture(bid + ":face", faceImg);
          if (self.preset && self.preset.id === bid && self.lastState && self.lastState.zeroDeform) {
            self.render(self.lastState);
          }
        };
        faceImg.src = this.pack.images.coreWithFace;
        cache.coreWithFace = faceImg;
      }
      var img = cache ? (zeroDeform ? cache.coreWithFace : cache.core) : null;
      var nw = (this.pack && this.pack.neckWarp) || null;
      var np = this.preset.anchors.neckPivot;
      var bb = this.preset.anchors.bodyBase;
      var bo = this.preset.proportions.bodyOffset;

      var p = this._coreParams;
      p.img = img;
      p.texKey = zeroDeform ? (bid + ":face") : (bid + ":core");
      p.zeroDeform = zeroDeform;
      p.canvasW = this.cropToDog ? DOG_SIZE : STAGE_W;
      p.canvasH = this.cropToDog ? DOG_SIZE : STAGE_H;
      p.stageOffX = this.cropToDog ? 0 : DOG_X;
      p.stageOffY = this.cropToDog ? 0 : DOG_Y;
      p.yTop = (nw ? nw.yTop : 140) + 10;
      p.yBot = (nw ? nw.yBot : 220) + 10;
      p.npX = np.x;
      p.npY = np.y;
      p.bbX = bb.x;
      p.bbY = bb.y;
      p.bsx = bsx;
      p.bsy = bsy;
      p.bodyDx = bodyLeanX * 0.45;
      p.bodyDy = bodyLeanY * 0.35;
      p.headTx = headTx;
      p.headTy = headTy;
      p.headRotRad = (totalHeadRot * Math.PI) / 180.0;
      p.mouseLeanLocalX = mouseLeanLocalX;
      p.presetScale = this.preset.proportions.bodyScale || 1.0;
      p.presetOffX = bo ? bo.x : 0;
      p.presetOffY = bo ? bo.y : 0;

      this.coreRenderer.render(p);
    }

    getWebGLStats() {
      return this.coreRenderer ? this.coreRenderer.getStats() : { isWebGL: false };
    }

    render(state) {
      if (!this.ready || !this.el || !this.preset) return;
      this.lastState = state;

      var el = this.el;
      var preset = this.preset;
      var anc = preset.anchors;
      var prop = preset.proportions;
      var phys = preset.physics;
      var mg = this.mouthGeom;

      if (state.zeroDeform) {
        setDisplay(el.farLegDyn, "none");
        setDisplay(el.nearLegDyn, "none");
        setDisplay(el.eyesLive, "none");
        setDisplay(el.muzzleLive, "none");
        if (el.diyFace) setDisplay(el.diyFace, "none");
        setDisplay(el.hpFar, "none");
        setDisplay(el.hpNearRod, "none");
        setDisplay(el.hpBand, "none");
        setDisplay(el.hpNear, "none");
        setDisplay(el.hpNotes, "none");
        setDisplay(el.accSunglasses, "none");
        setDisplay(el.accBowtie, "none");
        setDisplay(el.accCollar, "none");
        setDisplay(el.moodBlush, "none");
        setDisplay(el.moodSparkles, "none");
        setDisplay(el.moodSparks, "none");
        setDisplay(el.moodNapZ, "none");

        setAttr(el.tail, "transform", "");
        setAttr(el.head, "transform", "");
        setAttr(el.backHead, "transform", "");
        setAttr(el.leftEar, "transform", "");
        setAttr(el.rightEar, "transform", "");
        this.lastLeftEarRotDeg = 0;
        this.lastRightEarRotDeg = 0;
        this._drawCoreGPU(true, 1, 1, 0, 0, 0, 0, 0, 0);
        return;
      }

      // Live articulated mode
      setDisplay(el.farLegDyn, "");
      setDisplay(el.nearLegDyn, "");
      setDisplay(el.eyesLive, "");
      setDisplay(el.muzzleLive, "");
      if (el.diyFace) setDisplay(el.diyFace, "");

      var yawN = clamp((state.yawDeg || 0) / 20.0, -1.15, 1.15);
      var pitchN = clamp((state.pitchDeg || 0) / 16.0, -1.15, 1.25);
      var rollDeg = clamp(state.rollDeg || 0, -11.5, 11.5);
      var breath = state.breathVal || 0;

      var bodyLeanX = yawN * 2.5 + (state.bodyLeanX || 0);
      var bodyLeanY = pitchN * 1.7 + (state.bodyLeanY || 0);
      var bsCur = prop.bodyScale || 1.0;
      var mouseLeanLocalX = (state.mouseLeanX || 0) / bsCur;
      var hasMouseLean = Math.abs(mouseLeanLocalX) >= 0.001;

      // 1) L1 Continuous Wave Tail (strictly BEHIND closed rump, deeply tucked root!)
      var tailPhase = state.tailPhase || 0;
      var tailSin = Math.sin(tailPhase);
      var tailCos = Math.cos(tailPhase - 0.55);
      var tailAmp = state.tailAmpDeg || 0;
      var tailRotDeg = tailSin * tailAmp;
      var tailSkewDeg = tailCos * (tailAmp * phys.tail.skewRatio);
      var tp = anc.tailPivot;
      if (el.tail) {
        var tailMlW = 0;
        if (hasMouseLean) {
          if (tp.y <= 250) tailMlW = 1.0;
          else if (tp.y < 342) {
            var tlt = (342 - tp.y) / 92.0;
            tailMlW = tlt * tlt * (3.0 - 2.0 * tlt);
          }
        }
        var tailLeanX = bodyLeanX * 0.35 + mouseLeanLocalX * tailMlW * 0.35;
        setAttr(
          el.tail,
          "transform",
          "translate(" + (tp.x + tailLeanX).toFixed(2) + "," + (tp.y + bodyLeanY * 0.25).toFixed(2) + ") " +
          "rotate(" + tailRotDeg.toFixed(2) + ") skewX(" + tailSkewDeg.toFixed(2) + ") translate(" + (-tp.x) + "," + (-tp.y) + ")"
        );
      }

      // 2) Body breathing parameters
      var bsx = 1.0 + breath * 0.0085;
      var bsy = 1.0 + breath * 0.0165;
      var pawWidthScale = prop.pawWidthScale || 1.0;
      var heavySquash = phys.personality.heavyPawSquash || 1.0;

      // 3) L2 Dynamic Connected Far Front Leg (BEHIND core chest, zero white curtain!)
      var farStageX = state.farPawX !== undefined ? state.farPawX : anc.farRestStage.x;
      var farStageY = state.farPawY !== undefined ? state.farPawY : anc.farRestStage.y;
      var farLocalPad = this.stageToLocal(farStageX, farStageY, this._farLocal);
      var farMlW = 0;
      if (hasMouseLean) {
        if (anc.farShoulder.y <= 250) farMlW = 1.0;
        else if (anc.farShoulder.y < 342) {
          var flt = (342 - anc.farShoulder.y) / 92.0;
          farMlW = flt * flt * (3.0 - 2.0 * flt);
        }
      }
      var farLeanX = bodyLeanX * 0.45 + mouseLeanLocalX * farMlW;
      var sockLen = this._pawSockLen || 0;
      buildLegPaths(
        false,
        anc.farShoulder.x + farLeanX,
        anc.farShoulder.y + bodyLeanY * 0.35,
        farLocalPad.x,
        farLocalPad.y,
        state.farPawLift || 0,
        state.farPawPress || 0,
        pawWidthScale,
        prop.maxReachFar || 152,
        heavySquash,
        sockLen,
        this._legOut
      );
      setAttr(el.farLegFill, "d", this._legOut.fillPath);
      setAttr(el.farLegShade, "d", this._legOut.shadePath);
      if (el.farLegSock && sockLen > 0.005) {
        setAttr(el.farLegSock, "d", this._legOut.sockPath);
      }
      setAttr(el.farLegStroke, "d", this._legOut.strokePath);
      setAttr(el.farLegToes, "d", this._legOut.toesPath);

      // 4) L4 Dynamic Connected Near Front Leg (IN FRONT OF core chest, soft shoulder mask!)
      var nearStageX = state.nearPawX !== undefined ? state.nearPawX : anc.nearRestStage.x;
      var nearStageY = state.nearPawY !== undefined ? state.nearPawY : anc.nearRestStage.y;
      var nearLocalPad = this.stageToLocal(nearStageX, nearStageY, this._nearLocal);
      var nearMlW = 0;
      if (hasMouseLean) {
        if (anc.nearShoulder.y <= 250) nearMlW = 1.0;
        else if (anc.nearShoulder.y < 342) {
          var nlt = (342 - anc.nearShoulder.y) / 92.0;
          nearMlW = nlt * nlt * (3.0 - 2.0 * nlt);
        }
      }
      var nearLeanX = bodyLeanX * 0.45 + mouseLeanLocalX * nearMlW;
      buildLegPaths(
        true,
        anc.nearShoulder.x + nearLeanX,
        anc.nearShoulder.y + bodyLeanY * 0.35,
        nearLocalPad.x,
        nearLocalPad.y,
        state.nearPawLift || 0,
        state.nearPawPress || 0,
        pawWidthScale,
        prop.maxReachNear || 162,
        heavySquash,
        sockLen,
        this._legOut
      );
      setAttr(el.nearLegFill, "d", this._legOut.fillPath);
      setAttr(el.nearLegShade, "d", this._legOut.shadePath);
      if (el.nearLegSock && sockLen > 0.005) {
        setAttr(el.nearLegSock, "d", this._legOut.sockPath);
      }
      setAttr(el.nearLegStroke, "d", this._legOut.strokePath);
      setAttr(el.nearLegToes, "d", this._legOut.toesPath);

      // 5) L3 + L5 Articulated True 2.5D Head Assembly (Rigid skull + GPU Vertex Shader smooth neck warp!)
      var pitchDown = Math.max(0, pitchN);
      var bowPitch = Math.min(pitchDown, 1.12);
      var pitchUp = Math.min(0, pitchN);
      var typingBow = clamp(state.typingBow || 0, 0, 1.25);

      // Lively horizontal yaw sway + unmistakable 2.5D typing bow (6~9px head sink)
      var headTx = yawN * 7.2 + bowPitch * 2.6 + bodyLeanX * 0.45;
      var headTy = (bowPitch * 6.5 + typingBow * 1.2 + pitchUp * 4.6) - breath * 1.05;
      var headPitchTilt = bowPitch * 6.0 + typingBow * 1.2 + pitchUp * 3.8;
      var totalHeadRot = clamp(rollDeg + headPitchTilt, -12.0, 14.5);
      this.lastHeadTy = headTy;

      // Single-draw-call WebGL GPU deformation on #pet-dog-core
      this._drawCoreGPU(
        false,
        bsx,
        bsy,
        bodyLeanX,
        bodyLeanY,
        mouseLeanLocalX,
        headTx,
        headTy,
        totalHeadRot
      );

      var np = anc.neckPivot;
      var headTransformStr =
        "translate(" + (headTx + mouseLeanLocalX).toFixed(2) + "," + headTy.toFixed(2) + ") " +
        "rotate(" + totalHeadRot.toFixed(2) + "," + np.x + "," + np.y + ")";
      setAttr(el.head, "transform", headTransformStr);
      if (el.backHead) {
        setAttr(el.backHead, "transform", headTransformStr);
      }

      // 5a) Independent Overdamped Soft Plush Ears (strictly driven by 2-stage LPF smooth signals, zero HF tremor!)
      var earCfg = phys.earSpring;
      var maxEarDeg = earCfg.maxDeg || 11.0;
      var earSweep = state.earSweepDeg || 0;
      var earTwitch = state.earTwitchDeg || 0;
      var earRollS = state.earRollSmooth !== undefined ? state.earRollSmooth : rollDeg;
      var earPitchDownS = state.earPitchDownSmooth !== undefined ? state.earPitchDownSmooth : pitchDown;
      var earYawNS = state.earYawNSmooth !== undefined ? state.earYawNSmooth : yawN;

      if (el.leftEar && anc.leftEarPivot) {
        var leRot = clamp(
          -(state.leftEarX || 0) * 1.35 + (state.leftEarY || 0) * 1.08 - earRollS * 0.24 - earPitchDownS * earCfg.pitchDroopGain - earSweep + earTwitch,
          -maxEarDeg,
          maxEarDeg
        );
        this.lastLeftEarRotDeg = leRot;
        var leTx = clamp(-earYawNS * 0.8 + earPitchDownS * 0.30 + (state.leftEarX || 0) * 0.18, -1.2, 1.2);
        var leTy = clamp(earPitchDownS * 0.8 + pitchUp * 0.55 + (state.leftEarY || 0) * 0.20, -1.0, 1.2);
        var lep = anc.leftEarPivot;
        setAttr(
          el.leftEar,
          "transform",
          "translate(" + leTx.toFixed(2) + "," + leTy.toFixed(2) + ") rotate(" + leRot.toFixed(2) + "," + lep.x + "," + lep.y + ")"
        );
      } else {
        this.lastLeftEarRotDeg = 0;
      }

      if (el.rightEar && anc.rightEarPivot) {
        var reRot = clamp(
          -(state.rightEarX || 0) * 1.30 - (state.rightEarY || 0) * 1.04 - earRollS * 0.22 - earPitchDownS * earCfg.pitchDroopGain + earSweep * 0.30,
          -maxEarDeg,
          maxEarDeg
        );
        this.lastRightEarRotDeg = reRot;
        var reTx = clamp(-earYawNS * 0.6 + earPitchDownS * 0.26 + (state.rightEarX || 0) * 0.16, -1.0, 1.0);
        var reTy = clamp(earPitchDownS * 0.9 + pitchUp * 0.55 + (state.rightEarY || 0) * 0.20, -1.0, 1.2);
        var rep = anc.rightEarPivot;
        setAttr(
          el.rightEar,
          "transform",
          "translate(" + reTx.toFixed(2) + "," + reTy.toFixed(2) + ") rotate(" + reRot.toFixed(2) + "," + rep.x + "," + rep.y + ")"
        );
      } else {
        this.lastRightEarRotDeg = 0;
      }

      // 5b) Eyes: Almond Whale-Eye Lag (Jack Russell) OR Pure Jet-Black Glossy Bean Eyes (4 classic breeds)
      var gx = clamp(state.eyeGazeX || 0, -1, 1);
      var gy = clamp(state.eyeGazeY || 0, -1, 1);
      var eyeScale = clamp(
        state.eyeScale !== undefined && Number.isFinite(Number(state.eyeScale)) ? Number(state.eyeScale) : 1.28,
        0.75,
        1.65
      );
      var activeEyeStyle = (preset.components && preset.components.eyeStyle) || preset.eyeStyle || "bean";
      var isAlmond = activeEyeStyle === "almond";
      var isAlmondWhale = activeEyeStyle === "almond_whale";
      var petInt = clamp(state.petIntensity || 0, 0, 1);
      var napInt = clamp(state.napIntensity || 0, 0, 1);
      var yawnInt = clamp(state.yawnIntensity || 0, 0, 1);
      var excitedInt = clamp(state.excitedIntensity || 0, 0, 1);

      // Blend natural blink, sleepy nap closure, drowsy yawn squint, and happy head-pat upward squint!
      var sleepClosure = Math.max(napInt, yawnInt * 0.85);
      var rawBlinkAmt = clamp(Math.max(state.blinkAmount || 0, sleepClosure), 0, 1);
      var totalClosure = clamp(Math.max(rawBlinkAmt, petInt), 0, 1);
      var blinkOpenScale = 1.0 - totalClosure * 0.94;
      var eyeBodyOpacity = totalClosure > 0.55 ? clamp((1.0 - totalClosure) / 0.45, 0, 1) : 1.0;
      var happyArcOp = petInt > 0.25 ? clamp((petInt - 0.25) / 0.42, 0, 1) : 0.0;
      // Suppress downward blink arc whenever happy upward squint is visible (zero double-line ghosting!)
      var eyeBlinkLineOp = happyArcOp > 0.05
        ? 0.0
        : (rawBlinkAmt > 0.35 ? clamp((rawBlinkAmt - 0.35) / 0.38, 0, 1) : 0.0);
      var eyeBodyOpStr = eyeBodyOpacity.toFixed(3);
      var eyeBlinkOpStr = eyeBlinkLineOp.toFixed(3);
      var eyeHappyOpStr = happyArcOp.toFixed(3);
      var facePlaneX = 0;
      var facePlaneY = 0;

      if (isAlmond) {
        var aPlaneX = yawN > 0 ? yawN * 2.5 : yawN * 5.2;
        var aPlaneY = bowPitch * 6.5 + typingBow * 1.15 + pitchUp * 4.0;
        facePlaneX = aPlaneX;
        facePlaneY = aPlaneY;
        this.lastFaceRelDy = aPlaneY;
        setAttr(el.eyes, "transform", "translate(" + aPlaneX.toFixed(2) + "," + aPlaneY.toFixed(2) + ")");

        var almScale = lerp(1.0, eyeScale, 0.30);
        var leC = anc.leftEye;
        var reC = anc.rightEye;
        var cPitchSq = 1.0 - clamp(pitchDown, 0, 1.15) * 0.08;
        var almSyL = almScale * cPitchSq * blinkOpenScale;
        var farNarrowC = yawN > 0 ? clamp(1.0 - yawN * 0.05, 0.93, 1.0) : 1.0;
        var almSyR = almScale * cPitchSq * blinkOpenScale;

        // Parallel world-space canine gaze offset rotated into each rounded-almond eye's local frame
        // (wall-to-wall 96% iris stays full inside aperture — zero hollow side corners or cross-eye drift!)
        var lTiltRad = ((leC.tiltDeg !== undefined ? leC.tiltDeg : -5.0) * Math.PI) / 180.0;
        var rTiltRad = ((reC.tiltDeg !== undefined ? reC.tiltDeg : -4.0) * Math.PI) / 180.0;
        var lWorldDx = clamp(gx * (leC.rx * 0.18), -leC.rx * 0.19, leC.rx * 0.18);
        var lWorldDy = clamp(gy * (leC.ry * 0.21), -leC.ry * 0.20, leC.ry * 0.22);
        var rxRatio = reC.rx / Math.max(1.0, leC.rx);
        var ryRatio = reC.ry / Math.max(1.0, leC.ry);
        var rWorldDx = lWorldDx * rxRatio;
        var rWorldDy = lWorldDy * ryRatio;

        var cosL = Math.cos(lTiltRad), sinL = Math.sin(lTiltRad);
        var lpLocX = lWorldDx * cosL + lWorldDy * sinL;
        var lpLocY = -lWorldDx * sinL + lWorldDy * cosL;

        var cosR = Math.cos(rTiltRad), sinR = Math.sin(rTiltRad);
        var rpLocX = rWorldDx * cosR + rWorldDy * sinR;
        var rpLocY = -rWorldDx * sinR + rWorldDy * cosR;

        setAttr(el.eyeLeft, "transform", "");
        setAttr(
          el.eyeLeftBody,
          "transform",
          "translate(" + leC.cx + "," + leC.cy + ") scale(" + almScale.toFixed(4) + "," + almSyL.toFixed(4) + ") translate(" + (-leC.cx) + "," + (-leC.cy) + ")"
        );
        setAttr(el.eyeLeftBody, "opacity", eyeBodyOpStr);
        if (el.eyeLeftPupil) {
          setAttr(el.eyeLeftPupil, "transform", "translate(" + lpLocX.toFixed(2) + "," + lpLocY.toFixed(2) + ")");
        }
        // Subtle stationary corneal catchlight parallax relative to tracking iris/pupil
        setAttr(el.eyeLeftHl, "transform", "translate(" + (-lpLocX * 0.30).toFixed(2) + "," + (-lpLocY * 0.30).toFixed(2) + ")");
        setAttr(el.eyeLeftBlink, "opacity", eyeBlinkOpStr);
        setAttr(el.eyeLeftHappy, "opacity", eyeHappyOpStr);

        var farGuardCX = yawN > 0 ? -yawN * 0.65 : 0;
        setAttr(el.eyeRight, "transform", Math.abs(farGuardCX) > 0.02 ? "translate(" + farGuardCX.toFixed(2) + ",0)" : "");
        setAttr(
          el.eyeRightBody,
          "transform",
          "translate(" + reC.cx + "," + reC.cy + ") scale(" + (almScale * farNarrowC).toFixed(4) + "," + almSyR.toFixed(4) + ") translate(" + (-reC.cx) + "," + (-reC.cy) + ")"
        );
        setAttr(el.eyeRightBody, "opacity", eyeBodyOpStr);
        if (el.eyeRightPupil) {
          setAttr(el.eyeRightPupil, "transform", "translate(" + rpLocX.toFixed(2) + "," + rpLocY.toFixed(2) + ")");
        }
        setAttr(el.eyeRightHl, "transform", "translate(" + (-rpLocX * 0.30).toFixed(2) + "," + (-rpLocY * 0.30).toFixed(2) + ")");
        setAttr(el.eyeRightBlink, "opacity", eyeBlinkOpStr);
        setAttr(el.eyeRightHappy, "opacity", eyeHappyOpStr);
      } else if (isAlmondWhale) {
        var wPlaneX = yawN > 0 ? yawN * 1.6 : yawN * 4.6;
        var wPlaneY = bowPitch * 6.2 + typingBow * 1.3 + pitchUp * 3.4;
        facePlaneX = wPlaneX;
        facePlaneY = wPlaneY;
        this.lastFaceRelDy = wPlaneY;
        setAttr(el.eyes, "transform", "translate(" + wPlaneX.toFixed(2) + "," + wPlaneY.toFixed(2) + ")");

        var almondScale = lerp(1.0, eyeScale, 0.35);
        var leA = anc.leftEye;
        var reA = anc.rightEye;
        var wPitchSq = 1.0 - clamp(pitchDown, 0, 1.15) * 0.07;
        // Preserve sleek almond proportion on DaoGe's far right eye (never vertically bulged in excited/idle!)
        var farAlmondSy = almondScale * wPitchSq * 0.84 * blinkOpenScale;

        var lpX = clamp(gx * (leA.rx * 0.52), -leA.rx * 0.54, leA.rx * 0.48);
        var lpY = clamp(gy * (leA.ry * 0.30), -leA.ry * 0.30, leA.ry * 0.34);
        var rpX = clamp(gx * (reA.rx * 0.46), -reA.rx * 0.46, reA.rx * 0.36);
        var rpY = clamp(gy * (reA.ry * 0.24), -reA.ry * 0.22, reA.ry * 0.26);

        setAttr(el.eyeLeft, "transform", "");
        setAttr(
          el.eyeLeftBody,
          "transform",
          "translate(" + leA.cx + "," + leA.cy + ") scale(" + almondScale.toFixed(4) + "," + (almondScale * wPitchSq * blinkOpenScale).toFixed(4) + ") translate(" + (-leA.cx) + "," + (-leA.cy) + ")"
        );
        setAttr(el.eyeLeftBody, "opacity", eyeBodyOpStr);
        if (el.eyeLeftPupil) {
          setAttr(el.eyeLeftPupil, "transform", "translate(" + lpX.toFixed(2) + "," + lpY.toFixed(2) + ")");
        }
        setAttr(el.eyeLeftHl, "transform", "translate(" + (gx * 0.85).toFixed(2) + "," + (gy * 0.85).toFixed(2) + ")");
        setAttr(el.eyeLeftBlink, "opacity", eyeBlinkOpStr);
        setAttr(el.eyeLeftHappy, "opacity", eyeHappyOpStr);

        var farGuardX = yawN > 0 ? -yawN * 0.90 : 0;
        var farYawNarrow = yawN > 0 ? clamp(1.0 - yawN * 0.04, 0.94, 1.0) : 1.0;
        setAttr(el.eyeRight, "transform", Math.abs(farGuardX) > 0.02 ? "translate(" + farGuardX.toFixed(2) + ",0)" : "");
        setAttr(
          el.eyeRightBody,
          "transform",
          "translate(" + reA.cx + "," + reA.cy + ") scale(" + (almondScale * farYawNarrow).toFixed(4) + "," + farAlmondSy.toFixed(4) + ") translate(" + (-reA.cx) + "," + (-reA.cy) + ")"
        );
        setAttr(el.eyeRightBody, "opacity", eyeBodyOpStr);
        if (el.eyeRightPupil) {
          setAttr(el.eyeRightPupil, "transform", "translate(" + rpX.toFixed(2) + "," + rpY.toFixed(2) + ")");
        }
        setAttr(el.eyeRightHl, "transform", "translate(" + (gx * 0.60).toFixed(2) + "," + (gy * 0.65).toFixed(2) + ")");
        setAttr(el.eyeRightBlink, "opacity", eyeBlinkOpStr);
        setAttr(el.eyeRightHappy, "opacity", eyeHappyOpStr);
      } else {
        var extraEye = Math.max(0, eyeScale - 1.0);
        var gazeScaleX = clamp(1.0 - extraEye * 0.65, 0.58, 1.0);
        var gazeScaleRightPos = clamp(1.0 - extraEye * 1.15, 0.36, 1.0);
        var gazeScaleUp = clamp(1.0 - extraEye * 0.95, 0.45, 1.0);
        var gazeScaleDown = clamp(1.0 - extraEye * 0.60, 0.62, 1.0);
        var planeDownScale = clamp(1.0 - extraEye * 0.12, 0.90, 1.0);

        var eyePlaneX = yawN > 0
          ? yawN * 3.0 * gazeScaleRightPos
          : yawN * 6.4 * gazeScaleX;
        var eyePlaneY = bowPitch * 6.8 * planeDownScale + typingBow * 1.1 + pitchUp * 4.5 * gazeScaleUp;
        facePlaneX = eyePlaneX;
        facePlaneY = eyePlaneY;
        this.lastFaceRelDy = eyePlaneY;
        setAttr(el.eyes, "transform", "translate(" + eyePlaneX.toFixed(2) + "," + eyePlaneY.toFixed(2) + ")");

        var beanLeftX = clamp(gx * (gx > 0 ? 4.0 * gazeScaleX : 4.6 * gazeScaleX), -4.8, 4.2);
        var beanRightX = clamp(gx * (gx > 0 ? 2.6 * gazeScaleRightPos : 4.4 * gazeScaleX), -4.6, 2.8);
        var beanY = gy < 0
          ? clamp(gy * 3.5 * gazeScaleUp, -3.6, 0)
          : clamp(gy * 4.4 * gazeScaleDown, 0, 4.6);

        var pitchSquashY = 1.0 - clamp(pitchDown, 0, 1.15) * 0.095;
        var finalEyeSxStr = eyeScale.toFixed(4);
        var finalEyeSyStr = (eyeScale * pitchSquashY * blinkOpenScale).toFixed(4);
        var blinkScale = lerp(1.0, eyeScale, 0.78);
        var blinkScaleStr = blinkScale.toFixed(4);
        var blinkStrokeW = (2.7 / Math.pow(blinkScale, 0.85)).toFixed(2);
        var happyStrokeW = (2.95 / Math.pow(blinkScale, 0.85)).toFixed(2);

        var hlShiftFactor = 1.0 / Math.pow(eyeScale, 0.35);
        var hlTf = "translate(" + (gx * 1.48 * hlShiftFactor).toFixed(2) + "," + (gy * 1.54 * hlShiftFactor).toFixed(2) + ")";
        var beanYStr = beanY.toFixed(2);

        var le = anc.leftEye;
        var leftArcTf = "translate(" + le.cx + "," + le.cy + ") scale(" + blinkScaleStr + "," + blinkScaleStr + ") translate(" + (-le.cx) + "," + (-le.cy) + ")";
        setAttr(el.eyeLeft, "transform", "translate(" + beanLeftX.toFixed(2) + "," + beanYStr + ")");
        setAttr(
          el.eyeLeftBody,
          "transform",
          "translate(" + le.cx + "," + le.cy + ") scale(" + finalEyeSxStr + "," + finalEyeSyStr + ") translate(" + (-le.cx) + "," + (-le.cy) + ")"
        );
        setAttr(el.eyeLeftBody, "opacity", eyeBodyOpStr);
        setAttr(el.eyeLeftHl, "transform", hlTf);
        setAttr(el.eyeLeftBlink, "transform", leftArcTf);
        setAttr(el.eyeLeftBlink, "stroke-width", blinkStrokeW);
        setAttr(el.eyeLeftBlink, "opacity", eyeBlinkOpStr);
        setAttr(el.eyeLeftHappy, "transform", leftArcTf);
        setAttr(el.eyeLeftHappy, "stroke-width", happyStrokeW);
        setAttr(el.eyeLeftHappy, "opacity", eyeHappyOpStr);

        var re = anc.rightEye;
        var rightArcTf = "translate(" + re.cx + "," + re.cy + ") scale(" + blinkScaleStr + "," + blinkScaleStr + ") translate(" + (-re.cx) + "," + (-re.cy) + ")";
        setAttr(el.eyeRight, "transform", "translate(" + beanRightX.toFixed(2) + "," + beanYStr + ")");
        setAttr(
          el.eyeRightBody,
          "transform",
          "translate(" + re.cx + "," + re.cy + ") scale(" + finalEyeSxStr + "," + finalEyeSyStr + ") translate(" + (-re.cx) + "," + (-re.cy) + ")"
        );
        setAttr(el.eyeRightBody, "opacity", eyeBodyOpStr);
        setAttr(el.eyeRightHl, "transform", hlTf);
        setAttr(el.eyeRightBlink, "transform", rightArcTf);
        setAttr(el.eyeRightBlink, "stroke-width", blinkStrokeW);
        setAttr(el.eyeRightBlink, "opacity", eyeBlinkOpStr);
        setAttr(el.eyeRightHappy, "transform", rightArcTf);
        setAttr(el.eyeRightHappy, "stroke-width", happyStrokeW);
        setAttr(el.eyeRightHappy, "opacity", eyeHappyOpStr);
      }

      // 5c) Muzzle & Mouth Group + Extra-Protruding Nose Tip (peak 2.5D Z-depth!)
      var mPar = (phys.head && phys.head.muzzleParallaxScale) || 1.0;
      var mPitchPar = (phys.head && phys.head.muzzlePitchScale) || mPar;
      var muzTx = (yawN > 0 ? yawN * 4.2 : yawN * 8.6) * mPar;
      var muzTy = (bowPitch * 6.8 + typingBow * 1.0 + pitchUp * 6.0) * mPitchPar;
      this.lastMuzzleRelDy = muzTy;
      setAttr(el.muzzle, "transform", "translate(" + muzTx.toFixed(2) + "," + muzTy.toFixed(2) + ")");

      if (el.noseLive) {
        var noseExtraX = (yawN > 0 ? yawN * 1.6 : yawN * 2.4) * mPar;
        var noseExtraY = (bowPitch * 1.15 + pitchUp * 1.4) * mPitchPar;
        setAttr(el.noseLive, "transform", "translate(" + noseExtraX.toFixed(2) + "," + noseExtraY.toFixed(2) + ")");
      }

      // 5c-2) 2.5D Stereoscopic DIY Muzzle, Upper-Eye Parallax Brow Pips & Cheek Markings
      if (el.diyMuzzle) {
        var parRatio = this._diyMuzzleParallax / 1.18;
        var diyMuzTx = muzTx * parRatio;
        var diyMuzTy = muzTy * parRatio;
        this.lastDiyMuzzleTx = diyMuzTx;
        this.lastDiyMuzzleTy = diyMuzTy;
        setAttr(el.diyMuzzle, "transform", "translate(" + diyMuzTx.toFixed(2) + "," + diyMuzTy.toFixed(2) + ")");
        if (el.diyMuzzleBridge) {
          var brShiftX = (yawN > 0 ? yawN * 0.85 : yawN * 1.35) * parRatio;
          var brShiftY = (bowPitch * 0.55 + pitchUp * 0.65) * parRatio;
          setAttr(el.diyMuzzleBridge, "transform", "translate(" + brShiftX.toFixed(2) + "," + brShiftY.toFixed(2) + ")");
        }
      } else {
        this.lastDiyMuzzleTx = 0;
        this.lastDiyMuzzleTy = 0;
      }
      if (el.diyBrows) {
        var browTx = facePlaneX * 0.96 + gx * 0.55;
        var browTy = facePlaneY * 0.94 + gy * 0.35 - excitedInt * 1.15 + petInt * 0.65;
        setAttr(el.diyBrows, "transform", "translate(" + browTx.toFixed(2) + "," + browTy.toFixed(2) + ")");
      }
      if (el.diyCheeks) {
        setAttr(el.diyCheeks, "transform", "translate(" + (facePlaneX * 0.88).toFixed(2) + "," + (facePlaneY * 0.90).toFixed(2) + ")");
      }

      // 5d) Zero-Artifact 4-Layer Oral Cavity + Strictly-Clipped Tongue + Upper-Lip Smile
      var mOpen = clamp(state.mouthOpen || 0, 0, 1);
      var tExt = clamp(state.tongueExt || 0, 0, 1);
      var pantPx = state.tonguePantPx || 0;
      var pantScale = state.tonguePantScale || 0;

      if (mOpen < 0.015) {
        setAttr(el.mouthCavity, "opacity", "0");
      } else {
        var jawDrop = mOpen * 14.5 + yawnInt * 7.0 + Math.max(0, pantPx) * 0.45 * mOpen;
        var midJawY = mg.my - 1.2 + jawDrop * 0.86;
        var leftJawY = mg.ly + 4.0 + jawDrop * 0.72;
        var rightJawY = mg.tipY + 7.0 + jawDrop * 0.64;
        var cavD =
          "M" + f1(mg.lx) + "," + f1(mg.ly) +
          " Q" + f1(mg.mx) + "," + f1(mg.my) + " " + f1(mg.rx) + "," + f1(mg.ry) +
          " Q" + f1(mg.tipX - 2.4) + "," + f1(mg.tipY + 4.6) + " " + f1(mg.tipX) + "," + f1(mg.tipY) +
          " Q" + f1(mg.tipX - 3.6) + "," + f1(rightJawY) + " " + f1(mg.rx - 7.0) + "," + f1(midJawY + 1.2) +
          " Q" + f1(mg.mx - 10.0) + "," + f1(leftJawY + 2.4) + " " + f1(mg.lx) + "," + f1(mg.ly) + " Z";
        setAttr(el.mouthCavity, "d", cavD);
        setAttr(el.mouthCavity, "opacity", clamp(mOpen * 2.4, 0, 1).toFixed(3));
      }

      if (tExt < 0.025) {
        setAttr(el.tongueLive, "opacity", "0");
      } else {
        var retract = 1.0 - tExt;
        var tx = -4.0 * retract + pantPx * 0.16;
        var ty = -24.5 * retract + pantPx * tExt;
        var sy = 1.0 + pantScale * tExt;
        setAttr(el.tongueLive, "opacity", clamp((tExt - 0.02) / 0.12, 0, 1).toFixed(3));
        setAttr(
          el.tongueLive,
          "transform",
          "translate(" + (mg.tonguePivotX + tx).toFixed(2) + "," + (mg.tonguePivotY + ty).toFixed(2) + ") " +
          "scale(1," + sy.toFixed(4) + ") translate(" + (-mg.tonguePivotX) + "," + (-mg.tonguePivotY) + ")"
        );
      }

      var smileLift = (1.0 - mOpen) * (phys.personality.closedSmileLift !== undefined ? phys.personality.closedSmileLift : 1.0);
      if (phys.personality.tightLipped) {
        setAttr(
          el.upperLipLine,
          "d",
          "M" + f1(mg.lx) + "," + f1(mg.ly) +
          " Q" + f1(mg.mx) + "," + f1(mg.my + 0.4) + " " + f1(mg.rx) + "," + f1(mg.ry + 0.2) +
          " Q" + f1(mg.tipX - 3.2) + "," + f1(mg.tipY + 3.2) + " " + f1(mg.tipX - 2.0) + "," + f1(mg.tipY + 0.8)
        );
      } else {
        setAttr(
          el.upperLipLine,
          "d",
          "M" + f1(mg.lx) + "," + f1(mg.ly - smileLift * 0.55) +
          " Q" + f1(mg.mx) + "," + f1(mg.my - smileLift * 1.15) + " " + f1(mg.rx) + "," + f1(mg.ry - smileLift * 0.55) +
          " Q" + f1(mg.tipX - 2.4) + "," + f1(mg.tipY + 4.6 - smileLift * 0.65) + " " + f1(mg.tipX) + "," + f1(mg.tipY - smileLift * 0.85)
        );
      }

      // 5e) Classic Over-Ear Esports Gaming Headset (Eye-Axis Aligned + Y-Fork + Warm Amber LED Breathing + Floating Notes)
      var hpRig = preset.headphoneRig;
      var mInt = clamp(state.musicIntensity || 0, 0, 1);
      if (hpRig && el.hpBand && el.hpNear) {
        if (mInt < 0.008) {
          if (el.hpFar) { setDisplay(el.hpFar, "none"); setAttr(el.hpFar, "opacity", "0"); }
          if (el.hpNearRod) { setDisplay(el.hpNearRod, "none"); setAttr(el.hpNearRod, "opacity", "0"); }
          setDisplay(el.hpBand, "none"); setAttr(el.hpBand, "opacity", "0");
          setDisplay(el.hpNear, "none"); setAttr(el.hpNear, "opacity", "0");
          if (el.hpNotes) { setDisplay(el.hpNotes, "none"); setAttr(el.hpNotes, "opacity", "0"); }
        } else {
          var pop = mInt * mInt * (3.0 - 2.0 * mInt);
          var dropY = (1.0 - pop) * -18.0;
          var beat = clamp(state.musicBeat || 0, 0, 1) * pop;
          var mPhase = state.musicPhase || 0;
          var opStr = pop.toFixed(3);

          var hpBowY = bowPitch * 5.8 + typingBow * 1.2 + pitchUp * 2.4;
          this.lastHpRelDy = hpBowY;
          var bandParX = -yawN * 1.35 + typingBow * 1.2;
          var bandParY = dropY + hpBowY;
          var bandTf = "translate(" + bandParX.toFixed(2) + "," + bandParY.toFixed(2) + ")";
          setDisplay(el.hpBand, "");
          setAttr(el.hpBand, "opacity", opStr);
          setAttr(el.hpBand, "transform", bandTf);

          if (el.hpNearRod) {
            setDisplay(el.hpNearRod, "");
            setAttr(el.hpNearRod, "opacity", opStr);
            setAttr(el.hpNearRod, "transform", bandTf);
          }

          var nc = hpRig.nearCup;
          var nearParX = bandParX - yawN * 0.15;
          var nearParY = bandParY;
          var nearPulseX = 1.0 + beat * 0.018;
          var nearPulseY = 1.0 + beat * 0.022;
          setDisplay(el.hpNear, "");
          setAttr(el.hpNear, "opacity", opStr);
          setAttr(el.hpNear, "transform", "translate(" + nearParX.toFixed(2) + "," + nearParY.toFixed(2) + ")");
          if (el.hpNearInner) {
            setAttr(
              el.hpNearInner,
              "transform",
              "translate(" + f1(nc.x) + "," + f1(nc.y) + ") rotate(" + f1((nc.rot || 0) - beat * 0.40) + ") scale(" + nearPulseX.toFixed(4) + "," + nearPulseY.toFixed(4) + ")"
            );
          }
          if (el.hpNearRing) {
            setAttr(el.hpNearRing, "opacity", (0.82 + beat * 0.18).toFixed(3));
          }
          if (el.hpNearRingGlow) {
            setAttr(el.hpNearRingGlow, "opacity", (0.24 + beat * 0.30).toFixed(3));
          }

          if (el.hpFar) {
            var fc = hpRig.farCup;
            var farParX = bandParX - yawN * 0.85;
            var farParY = bandParY;
            var farDepthSx = clamp(1.0 - Math.max(0, yawN) * 0.05, 0.92, 1.03);
            var farPulseX = farDepthSx * (1.0 + beat * 0.016);
            var farPulseY = 1.0 + beat * 0.020;
            setDisplay(el.hpFar, "");
            setAttr(el.hpFar, "opacity", opStr);
            setAttr(el.hpFar, "transform", "translate(" + farParX.toFixed(2) + "," + farParY.toFixed(2) + ")");
            if (el.hpFarInner) {
              setAttr(
                el.hpFarInner,
                "transform",
                "translate(" + f1(fc.x) + "," + f1(fc.y) + ") rotate(" + f1((fc.rot || 0) + beat * 0.35) + ") scale(" + farPulseX.toFixed(4) + "," + farPulseY.toFixed(4) + ")"
              );
            }
            if (el.hpFarRing) {
              setAttr(el.hpFarRing, "opacity", (0.80 + beat * 0.20).toFixed(3));
            }
            if (el.hpFarRingGlow) {
              setAttr(el.hpFarRingGlow, "opacity", (0.24 + beat * 0.28).toFixed(3));
            }
          }

          if (el.hpNotes && el.hpNoteSlots && el.hpNoteSlots.length && hpRig.noteOrigins) {
            setDisplay(el.hpNotes, "");
            setAttr(el.hpNotes, "opacity", opStr);
            for (var k = 0; k < el.hpNoteSlots.length && k < NOTE_CFGS.length; k++) {
              var slot = el.hpNoteSlots[k];
              var cfg = NOTE_CFGS[k];
              var orig = hpRig.noteOrigins[cfg.side];
              var raw = (mPhase * 0.082 + cfg.off) % 1.0;
              var cyc = raw < 0 ? raw + 1.0 : raw;
              var fadeIn = Math.min(1.0, cyc / 0.16);
              var fadeOut = Math.min(1.0, (1.0 - cyc) / 0.26);
              var nAlpha = fadeIn * fadeOut * 0.92 * pop;
              if (nAlpha < 0.02) {
                setAttr(slot, "opacity", "0");
              } else {
                var swayX = Math.sin(cyc * Math.PI * 2 + cfg.off * 5.0) * 5.0;
                var nx = orig.x + orig.dx * cyc + swayX;
                var ny = Math.max(14.0, orig.y + orig.dy * cyc);
                var nSc = cfg.scale * (0.76 + 0.28 * Math.sin(cyc * Math.PI));
                var nRot = Math.sin(cyc * Math.PI * 2 + k * 1.4) * 11.0;
                setAttr(slot, "opacity", nAlpha.toFixed(3));
                setAttr(
                  slot,
                  "transform",
                  "translate(" + nx.toFixed(2) + "," + ny.toFixed(2) + ") rotate(" + nRot.toFixed(1) + ") scale(" + nSc.toFixed(3) + ")"
                );
              }
            }
          }
        }
      }

      // 5f) Lightweight Precision-Aligned Accessories (sunglasses | bowtie | collar)
      var accMode = state.accessory || "none";
      if (el.accSunglasses) {
        if (accMode === "sunglasses") {
          setDisplay(el.accSunglasses, "");
          setAttr(el.accSunglasses, "transform", "translate(" + facePlaneX.toFixed(2) + "," + facePlaneY.toFixed(2) + ")");
        } else {
          setDisplay(el.accSunglasses, "none");
        }
      }
      if (el.neckAcc) {
        var showBow = accMode === "bowtie";
        var showCol = accMode === "collar";
        setDisplay(el.accBowtie, showBow ? "" : "none");
        setDisplay(el.accCollar, showCol ? "" : "none");
        if (showBow || showCol) {
          var neckTx = bodyLeanX * 0.45 + mouseLeanLocalX + headTx * 0.34;
          var neckTy = bodyLeanY * 0.35 + headTy * 0.32 - breath * 0.45;
          var neckRot = totalHeadRot * 0.28;
          setAttr(
            el.neckAcc,
            "transform",
            "translate(" + neckTx.toFixed(2) + "," + neckTy.toFixed(2) + ") rotate(" + neckRot.toFixed(2) + "," + np.x + "," + np.y + ")"
          );
        }
      }

      // 5g) Everyday Mood Overlays: Soft Blush, Head-Pat Sparkles, Fast-Typing Sparks, Cozy Nap `z Z`
      var customSpec = global.PotePup && global.PotePup.getBreedCustomSpec
        ? global.PotePup.getBreedCustomSpec(preset.id)
        : null;
      var moodPhase = state.moodPhase || 0;

      if (el.moodBlush) {
        var blushOp = clamp(petInt * 0.92 + excitedInt * 0.68, 0, 0.94);
        if (blushOp < 0.015) {
          setDisplay(el.moodBlush, "none");
          setAttr(el.moodBlush, "opacity", "0");
        } else {
          setDisplay(el.moodBlush, "");
          setAttr(el.moodBlush, "opacity", blushOp.toFixed(3));
          setAttr(el.moodBlush, "transform", "translate(" + facePlaneX.toFixed(2) + "," + facePlaneY.toFixed(2) + ")");
        }
      }

      if (el.moodSparkles && el.moodSparkleSlots && customSpec) {
        if (petInt < 0.03) {
          setDisplay(el.moodSparkles, "none");
          setAttr(el.moodSparkles, "opacity", "0");
        } else {
          setDisplay(el.moodSparkles, "");
          setAttr(el.moodSparkles, "opacity", petInt.toFixed(3));
          var spOrig = customSpec.sparkOrigin;
          for (var spIdx = 0; spIdx < el.moodSparkleSlots.length && spIdx < SPARKLE_CFGS.length; spIdx++) {
            var spSlot = el.moodSparkleSlots[spIdx];
            var spCfg = SPARKLE_CFGS[spIdx];
            var spRaw = (moodPhase * 0.19 + spCfg.off) % 1.0;
            var spCyc = spRaw < 0 ? spRaw + 1.0 : spRaw;
            var spFade = Math.sin(spCyc * Math.PI);
            var spAlpha = spFade * 0.94 * petInt;
            if (spAlpha < 0.02) {
              setAttr(spSlot, "opacity", "0");
            } else {
              var sxPos = spOrig.x + spCfg.dx + Math.sin(spCyc * Math.PI * 2 + spIdx) * 4.0;
              var syPos = Math.max(12.0, spOrig.y + spCfg.dy - spCfg.rise * spCyc);
              var spSc = spCfg.scale * (0.65 + 0.42 * spFade);
              var spRot = (spCyc - 0.5) * 26.0;
              setAttr(spSlot, "opacity", spAlpha.toFixed(3));
              setAttr(
                spSlot,
                "transform",
                "translate(" + sxPos.toFixed(2) + "," + syPos.toFixed(2) + ") rotate(" + spRot.toFixed(1) + ") scale(" + spSc.toFixed(3) + ")"
              );
            }
          }
        }
      }

      if (el.moodSparks && el.moodEsparkSlots && customSpec) {
        if (excitedInt < 0.05) {
          setDisplay(el.moodSparks, "none");
          setAttr(el.moodSparks, "opacity", "0");
        } else {
          setDisplay(el.moodSparks, "");
          setAttr(el.moodSparks, "opacity", excitedInt.toFixed(3));
          var exPts = customSpec.excitedSparkPts || [
            { x: 184, y: 34, sc: 0.95 },
            { x: 366, y: 28, sc: 0.92 },
            { x: 374, y: 62, sc: 0.78 }
          ];
          var exPulse = 0.80 + 0.22 * Math.sin(moodPhase * 3.8);
          var exAltPulse = 0.80 + 0.22 * Math.cos(moodPhase * 3.8);
          for (var esIdx = 0; esIdx < el.moodEsparkSlots.length && esIdx < exPts.length; esIdx++) {
            var esSlot = el.moodEsparkSlots[esIdx];
            var ep = exPts[esIdx];
            var pScale = (esIdx === 1 ? exAltPulse : exPulse) * (ep.sc || 0.9);
            var driftY = Math.sin(moodPhase * 2.6 + esIdx * 2.1) * 2.4;
            setAttr(esSlot, "opacity", (0.90 * excitedInt).toFixed(3));
            setAttr(
              esSlot,
              "transform",
              "translate(" + ep.x.toFixed(1) + "," + (ep.y + driftY).toFixed(1) + ") scale(" + pScale.toFixed(3) + ")"
            );
          }
        }
      }

      if (el.moodNapZ && el.moodNapZSlots && customSpec) {
        if (napInt < 0.04) {
          setDisplay(el.moodNapZ, "none");
          setAttr(el.moodNapZ, "opacity", "0");
        } else {
          setDisplay(el.moodNapZ, "");
          setAttr(el.moodNapZ, "opacity", napInt.toFixed(3));
          var zOrig = customSpec.napZOrigin;
          var isFlipped = !!state.horizontalFlip;
          for (var zIdx = 0; zIdx < el.moodNapZSlots.length && zIdx < NAP_Z_CFGS.length; zIdx++) {
            var zSlot = el.moodNapZSlots[zIdx];
            var zFlip = el.moodNapZFlips[zIdx];
            var zCfg = NAP_Z_CFGS[zIdx];
            var zRaw = (moodPhase * 0.13 + zCfg.off) % 1.0;
            var zCyc = zRaw < 0 ? zRaw + 1.0 : zRaw;
            var zFadeIn = Math.min(1.0, zCyc / 0.18);
            var zFadeOut = Math.min(1.0, (1.0 - zCyc) / 0.22);
            var zAlpha = Math.max(0.32, zFadeIn * zFadeOut) * 0.96 * napInt;
            if (zAlpha < 0.02) {
              setAttr(zSlot, "opacity", "0");
            } else {
              var zx = zOrig.x + (zCfg.x0 || 0) + zCfg.dx * zCyc + Math.sin(zCyc * Math.PI * 2 + zIdx) * 3.2;
              var zy = Math.max(16.0, zOrig.y + (zCfg.y0 || 0) + zCfg.dy * zCyc);
              var zSc = zCfg.scale * (0.78 + 0.28 * zCyc);
              var zRot = Math.sin(zCyc * Math.PI * 2) * 7.0;
              setAttr(zSlot, "opacity", zAlpha.toFixed(3));
              setAttr(
                zSlot,
                "transform",
                "translate(" + zx.toFixed(2) + "," + zy.toFixed(2) + ") rotate(" + zRot.toFixed(1) + ") scale(" + zSc.toFixed(3) + ")"
              );
              if (zFlip) {
                setAttr(zFlip, "transform", isFlipped ? "scale(-1,1)" : "");
              }
            }
          }
        }
      }
    }
  }

  PetSvgEngine.STAGE_W = STAGE_W;
  PetSvgEngine.STAGE_H = STAGE_H;
  PetSvgEngine.DOG_X = DOG_X;
  PetSvgEngine.DOG_Y = DOG_Y;
  PetSvgEngine.DOG_SIZE = DOG_SIZE;

  global.PotePup = global.PotePup || {};
  global.PotePup.PetSvgEngine = PetSvgEngine;
})(window);
