/* PotePup V2 Nano Banana 3 Seamless Layered SVG + Canvas Skeleton Builder
 * Assembles the articulated multi-layer rig for each breed from window.PotePup.BREED_ASSETS:
 *   - Back SVG (#pet-dog-back): L1 Independent Articulated Tail (behind closed rump) + L2 Dynamic Far Front Leg (zero chest curtain!)
 *   - Mid Canvas (#pet-dog-core): L3 Seamless 2.5D Neck-Mesh-Warped Core Body+Head (inpainted face, zero seams!)
 *   - Front SVG (#pet-dog-svg): L4 Dynamic Near Front Leg (soft shoulder feather) + L5 Independent Spring Ears + Pure-Black Bean Eyes + 4-Layer Oral Mask & Glossy Nose
 * Zero external URLs / Zero CORS: 100% inline data URIs + crisp SVG vectors.
 */
(function (global) {
  "use strict";

  function f1(n) {
    return Number(n).toFixed(2);
  }

  function clampRgbByte(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
  }

  function rgbBytesToHex(r, g, b) {
    var rr = clampRgbByte(r);
    var gg = clampRgbByte(g);
    var bb = clampRgbByte(b);
    return (
      "#" +
      (rr < 16 ? "0" : "") + rr.toString(16) +
      (gg < 16 ? "0" : "") + gg.toString(16) +
      (bb < 16 ? "0" : "") + bb.toString(16)
    );
  }

  function deriveCanineIrisStops(colHex) {
    var rgb = parseHexRgbFast(colHex, [110, 55, 20]);
    var r = rgb[0], g = rgb[1], b = rgb[2];
    return {
      crescent: rgbBytesToHex(r * 1.36 + 10, g * 1.36 + 8, b * 1.28 + 5),
      mid: rgbBytesToHex(r, g, b),
      deep: rgbBytesToHex(r * 0.68, g * 0.62, b * 0.60),
      limbal: rgbBytesToHex(Math.max(20, r * 0.50), Math.max(11, g * 0.46), Math.max(7, b * 0.50))
    };
  }

  function buildCanineAlmondGeom(side, e) {
    var cx = e.cx;
    var cy = e.cy;
    var rx = e.rx;
    var ry = e.ry;
    // Soulful rounded-almond canine eye (height/width ~0.72):
    // - leftEye (near eye): rounded outer temporal corner on left (-rx), pointed medial tear-duct canthus on right (+1.02*rx)
    // - rightEye (far 3/4 eye): pointed medial tear-duct canthus on left (-1.02*rx), smooth rounded outer corner on right (+rx)
    if (side === "left") {
      var xOutL = cx - rx;
      var yOutL = cy - ry * 0.02;
      var xMedL = cx + rx * 1.02;
      var yMedL = cy + ry * 0.14;
      var upperL =
        "M" + f1(xOutL) + "," + f1(yOutL) +
        " C" + f1(cx - rx * 0.58) + "," + f1(cy - ry * 1.26) +
        " " + f1(cx + rx * 0.48) + "," + f1(cy - ry * 1.20) +
        " " + f1(xMedL) + "," + f1(yMedL);
      var lowerL =
        "M" + f1(xOutL) + "," + f1(yOutL) +
        " C" + f1(cx - rx * 0.48) + "," + f1(cy + ry * 1.14) +
        " " + f1(cx + rx * 0.50) + "," + f1(cy + ry * 1.18) +
        " " + f1(xMedL) + "," + f1(yMedL);
      var apertureL =
        upperL +
        " C" + f1(cx + rx * 0.50) + "," + f1(cy + ry * 1.18) +
        " " + f1(cx - rx * 0.48) + "," + f1(cy + ry * 1.14) +
        " " + f1(xOutL) + "," + f1(yOutL) + " Z";
      var lidShadowL =
        upperL +
        " Q" + f1(cx) + "," + f1(cy - ry * 0.34) +
        " " + f1(xOutL) + "," + f1(yOutL) + " Z";
      var creaseL =
        "M" + f1(cx - rx * 0.72) + "," + f1(cy - ry * 0.80) +
        " C" + f1(cx - rx * 0.26) + "," + f1(cy - ry * 1.44) +
        " " + f1(cx + rx * 0.44) + "," + f1(cy - ry * 1.36) +
        " " + f1(cx + rx * 0.90) + "," + f1(cy - ry * 0.34);
      return {
        xL: xOutL, yL: yOutL, xR: xMedL, yR: yMedL,
        medialX: xMedL, medialY: yMedL, medialDir: 1,
        upperArc: upperL, lowerArc: lowerL, aperturePath: apertureL,
        lidShadowPath: lidShadowL, creasePath: creaseL
      };
    }
    var xMedR = cx - rx * 1.02;
    var yMedR = cy + ry * 0.12;
    var xOutR = cx + rx;
    var yOutR = cy - ry * 0.02;
    var upperR =
      "M" + f1(xMedR) + "," + f1(yMedR) +
      " C" + f1(cx - rx * 0.48) + "," + f1(cy - ry * 1.20) +
      " " + f1(cx + rx * 0.56) + "," + f1(cy - ry * 1.24) +
      " " + f1(xOutR) + "," + f1(yOutR);
    var lowerR =
      "M" + f1(xMedR) + "," + f1(yMedR) +
      " C" + f1(cx - rx * 0.48) + "," + f1(cy + ry * 1.16) +
      " " + f1(cx + rx * 0.48) + "," + f1(cy + ry * 1.12) +
      " " + f1(xOutR) + "," + f1(yOutR);
    var apertureR =
      upperR +
      " C" + f1(cx + rx * 0.48) + "," + f1(cy + ry * 1.12) +
      " " + f1(cx - rx * 0.48) + "," + f1(cy + ry * 1.16) +
      " " + f1(xMedR) + "," + f1(yMedR) + " Z";
    var lidShadowR =
      upperR +
      " Q" + f1(cx) + "," + f1(cy - ry * 0.34) +
      " " + f1(xMedR) + "," + f1(yMedR) + " Z";
    var creaseR =
      "M" + f1(cx - rx * 0.88) + "," + f1(cy - ry * 0.34) +
      " C" + f1(cx - rx * 0.42) + "," + f1(cy - ry * 1.34) +
      " " + f1(cx + rx * 0.28) + "," + f1(cy - ry * 1.42) +
      " " + f1(cx + rx * 0.70) + "," + f1(cy - ry * 0.78);
    return {
      xL: xMedR, yL: yMedR, xR: xOutR, yR: yOutR,
      medialX: xMedR, medialY: yMedR, medialDir: -1,
      upperArc: upperR, lowerArc: lowerR, aperturePath: apertureR,
      lidShadowPath: lidShadowR, creasePath: creaseR
    };
  }

  function buildImagePart(id, imgHref, placement) {
    var rot = placement.rotDeg || 0;
    var tf = Math.abs(rot) > 0.02
      ? ' transform="rotate(' + f1(rot) + "," + f1(placement.cx) + "," + f1(placement.cy) + ')"'
      : "";
    return (
      '<g id="' + id + '">' +
        '<image href="' + imgHref + '" x="' + f1(placement.x) + '" y="' + f1(placement.y) +
        '" width="' + f1(placement.w) + '" height="' + f1(placement.h) +
        '" preserveAspectRatio="none"' + tf + " />" +
      "</g>"
    );
  }

  function buildLiveEyesMarkup(preset, ids, idPrefix, diy) {
    var pfx = idPrefix || "dog-";
    var anc = preset.anchors;
    var pal = preset.palette;
    var le = anc.leftEye;
    var re = anc.rightEye;
    var fill = pal.eyeFill || "#161210";
    var diyEyes = (diy && diy.enabled !== false && diy.eyes) ? diy.eyes : null;
    var leftEyeCol = (diyEyes && diyEyes.leftColor) ? diyEyes.leftColor : fill;
    var rightEyeCol = (diyEyes && diyEyes.rightColor) ? diyEyes.rightColor : fill;
    var blinkInk = pal.ink || "#4A3424";
    var eyeStyle = (preset.components && preset.components.eyeStyle) || preset.eyeStyle || "bean";

    if (eyeStyle === "almond") {
      var eyelinerCol = "#1A120E";
      var creaseCol = "#2B1D15";
      var pupilCol = "#0E0A08";
      var conjunctivaCol = "#1A120E";
      var baseIrisForArc =
        preset.irisColor ||
        (preset.components && preset.components.irisColor) ||
        (pal && pal.irisColor) ||
        "#6E3714";

      function oneRealisticAlmondEye(side, e, clipId, irisGradId) {
        var cx = e.cx;
        var cy = e.cy;
        var rx = e.rx;
        var ry = e.ry;
        var tilt = e.tiltDeg !== undefined ? e.tiltDeg : (side === "left" ? -5.0 : -4.0);
        var g = buildCanineAlmondGeom(side, e);
        // Wall-to-wall canine iris (~96% of eye width) so NO hollow human-eyeball corners appear
        var irisRx = (e.pupilR || (rx * 0.96)) * (e.irisScaleX !== undefined ? e.irisScaleX : 1.0);
        var irisRy = Math.max(ry * 1.04, irisRx * 0.92) * (e.irisScaleY !== undefined ? e.irisScaleY : 1.0);
        // Soulful canine pupil (~60% of iris radius)
        var pupilRx = irisRx * 0.60;
        var pupilRy = irisRy * 0.60;
        var sideCustomIris = diyEyes && (side === "left" ? diyEyes.leftColor : diyEyes.rightColor);
        var arcStops = deriveCanineIrisStops(sideCustomIris || baseIrisForArc);
        var upperW = side === "left" ? 2.20 : 1.95;
        var lowerW = side === "left" ? 1.52 : 1.34;
        var creaseW = side === "left" ? 0.95 : 0.82;

        var blinkPath =
          "M" + f1(g.xL - 0.5) + "," + f1(g.yL + 0.2) +
          " Q" + f1(cx) + "," + f1(cy + ry * 0.60) +
          " " + f1(g.xR + 0.5) + "," + f1(g.yR + 0.2);
        var happyPath =
          "M" + f1(g.xL + rx * 0.06) + "," + f1(g.yL + ry * 0.18) +
          " Q" + f1(cx) + "," + f1(cy - ry * 0.88) +
          " " + f1(g.xR - rx * 0.06) + "," + f1(g.yR + ry * 0.18);

        // Warm lower-iris crescent reflection arc below the pupil
        var crescR = irisRx * 0.76;
        var crescPath =
          "M" + f1(cx - crescR * 0.72) + "," + f1(cy + irisRy * 0.34) +
          " Q" + f1(cx + crescR * 0.06) + "," + f1(cy + irisRy * 0.88) +
          " " + f1(cx + crescR * 0.76) + "," + f1(cy + irisRy * 0.28);

        // Prominent, friendly upper-left specular catchlight (~23-24% of visible eye height) straddling pupil-iris border
        var hlX = cx - pupilRx * 0.62;
        var hlY = cy - pupilRy * 0.60;
        var hlR = Math.max(1.92, ry * 0.42);
        var hl2X = cx + pupilRx * 0.66;
        var hl2Y = cy + pupilRy * 0.62;
        var hl2R = Math.max(0.76, ry * 0.145);
        var tearTipX = g.medialX + g.medialDir * 0.65;
        var tearTipY = g.medialY + 0.32;
        var tearNotchPath =
          "M" + f1(g.medialX - g.medialDir * 0.9) + "," + f1(g.medialY - 0.30) +
          " L" + f1(tearTipX) + "," + f1(tearTipY) +
          " L" + f1(g.medialX - g.medialDir * 0.85) + "," + f1(g.medialY + 0.36);

        var rotAttr = Math.abs(tilt) > 0.05
          ? ' transform="rotate(' + f1(tilt) + "," + f1(cx) + "," + f1(cy) + ')"'
          : "";

        return (
          '<g id="' + pfx + 'eye-' + side + '" data-eye-style="almond" data-tilt-deg="' + f1(tilt) + '">' +
            '<g' + rotAttr + ">" +
              '<g id="' + pfx + 'eye-' + side + '-body">' +
                '<path d="' + g.creasePath + '" fill="none" stroke="' + creaseCol + '" stroke-width="' + f1(creaseW) + '" stroke-linecap="round" opacity="0.34" />' +
                '<path d="' + g.aperturePath + '" fill="' + conjunctivaCol + '" />' +
                '<g clip-path="url(#' + clipId + ')">' +
                  '<g id="' + pfx + 'eye-' + side + '-pupil">' +
                    '<ellipse id="' + pfx + 'eye-' + side + '-iris" cx="' + f1(cx) + '" cy="' + f1(cy) + '" rx="' + f1(irisRx) + '" ry="' + f1(irisRy) + '" fill="url(#' + irisGradId + ')" />' +
                    '<path d="' + crescPath + '" fill="none" stroke="' + arcStops.crescent + '" stroke-width="' + f1(Math.max(1.15, ry * 0.24)) + '" stroke-linecap="round" opacity="0.46" />' +
                    '<ellipse cx="' + f1(cx) + '" cy="' + f1(cy + irisRy * 0.01) + '" rx="' + f1(pupilRx) + '" ry="' + f1(pupilRy) + '" fill="' + pupilCol + '" />' +
                    '<g id="' + pfx + 'eye-' + side + '-hl">' +
                      '<circle cx="' + f1(hlX) + '" cy="' + f1(hlY) + '" r="' + f1(hlR) + '" fill="#FFFFFF" opacity="0.98" />' +
                      '<circle cx="' + f1(hl2X) + '" cy="' + f1(hl2Y) + '" r="' + f1(hl2R) + '" fill="#FFF2DC" opacity="0.76" />' +
                    "</g>" +
                  "</g>" +
                  '<path d="' + g.lidShadowPath + '" fill="#100A07" opacity="0.22" />' +
                "</g>" +
                '<path d="' + g.lowerArc + '" fill="none" stroke="' + eyelinerCol + '" stroke-width="' + f1(lowerW) + '" stroke-linecap="round" opacity="0.95" />' +
                '<path d="' + g.upperArc + '" fill="none" stroke="' + eyelinerCol + '" stroke-width="' + f1(upperW) + '" stroke-linecap="round" stroke-linejoin="round" />' +
                '<path d="' + tearNotchPath + '" fill="none" stroke="' + eyelinerCol + '" stroke-width="' + f1(lowerW * 0.90) + '" stroke-linecap="round" stroke-linejoin="round" />' +
              "</g>" +
              '<path id="' + pfx + 'eye-' + side + '-blink" d="' + blinkPath +
                '" fill="none" stroke="' + eyelinerCol + '" stroke-width="2.65" stroke-linecap="round" opacity="0" />' +
              '<path id="' + pfx + 'eye-' + side + '-happy" d="' + happyPath +
                '" fill="none" stroke="' + eyelinerCol + '" stroke-width="2.85" stroke-linecap="round" opacity="0" />' +
            "</g>" +
          "</g>"
        );
      }

      return (
        '<g id="' + pfx + 'eyes-live" data-eye-style="almond">' +
          oneRealisticAlmondEye("left", le, ids.clipEyeLeft, ids.almondIrisGradL) +
          oneRealisticAlmondEye("right", re, ids.clipEyeRight, ids.almondIrisGradR) +
        "</g>"
      );
    }

    if (eyeStyle === "almond_whale") {
      function oneAlmondEye(side, e, clipId) {
        var cx = e.cx;
        var cy = e.cy;
        var rx = e.rx;
        var ry = e.ry;
        var tilt = e.tiltDeg || 0;
        var pr = e.pupilR || Math.min(rx, ry) * 0.86;
        var irisRx = pr * (e.irisScaleX !== undefined ? e.irisScaleX : 1.04);
        var irisRy = pr * (e.irisScaleY !== undefined ? e.irisScaleY : 0.96);
        var upperW = side === "left" ? 3.4 : 2.75;
        var lowerW = side === "left" ? 2.5 : 2.05;
        var irisFill = side === "left" ? leftEyeCol : rightEyeCol;
        var irisCore = "#1C0E07";
        var lineInk = pal.ink || "#3B261A";

        // Expressive DaoGe almond eye aperture (pointed corners, sleek upper lid, gentle lower arc)
        var xL = cx - rx;
        var xR = cx + rx;
        var upperArc =
          "M" + f1(xL) + "," + f1(cy + ry * 0.14) +
          " C" + f1(cx - rx * 0.56) + "," + f1(cy - ry * 1.18) +
          " " + f1(cx + rx * 0.52) + "," + f1(cy - ry * 1.08) +
          " " + f1(xR) + "," + f1(cy + ry * 0.04);
        var lowerArc =
          "M" + f1(xL) + "," + f1(cy + ry * 0.14) +
          " C" + f1(cx - rx * 0.42) + "," + f1(cy + ry * 0.96) +
          " " + f1(cx + rx * 0.52) + "," + f1(cy + ry * 0.88) +
          " " + f1(xR) + "," + f1(cy + ry * 0.04);
        var scleraPath =
          "M" + f1(xL) + "," + f1(cy + ry * 0.14) +
          " C" + f1(cx - rx * 0.56) + "," + f1(cy - ry * 1.18) +
          " " + f1(cx + rx * 0.52) + "," + f1(cy - ry * 1.08) +
          " " + f1(xR) + "," + f1(cy + ry * 0.04) +
          " C" + f1(cx + rx * 0.52) + "," + f1(cy + ry * 0.88) +
          " " + f1(cx - rx * 0.42) + "," + f1(cy + ry * 0.96) +
          " " + f1(xL) + "," + f1(cy + ry * 0.14) + " Z";
        var blinkPath =
          "M" + f1(xL - 0.6) + "," + f1(cy + ry * 0.12) +
          " Q" + f1(cx) + "," + f1(cy + ry * 0.62) +
          " " + f1(xR + 0.6) + "," + f1(cy + ry * 0.04);
        var happyPath =
          "M" + f1(xL + rx * 0.10) + "," + f1(cy + ry * 0.18) +
          " Q" + f1(cx) + "," + f1(cy - ry * 0.76) +
          " " + f1(xR - rx * 0.10) + "," + f1(cy + ry * 0.12);

        var hlX = cx - irisRx * 0.30;
        var hlY = cy - irisRy * 0.24;
        var hlR = Math.max(1.55, Math.min(irisRx, irisRy) * 0.28);
        var hl2X = cx + irisRx * 0.30;
        var hl2Y = cy + irisRy * 0.28;
        var hl2R = Math.max(0.70, Math.min(irisRx, irisRy) * 0.11);
        var rotAttr = Math.abs(tilt) > 0.05
          ? ' transform="rotate(' + f1(tilt) + "," + f1(cx) + "," + f1(cy) + ')"'
          : "";

        return (
          '<g id="' + pfx + 'eye-' + side + '" data-eye-style="almond_whale">' +
            '<g' + rotAttr + ">" +
              '<g id="' + pfx + 'eye-' + side + '-body">' +
                '<path d="' + scleraPath + '" fill="#FFFFFF" />' +
                '<g clip-path="url(#' + clipId + ')">' +
                  '<g id="' + pfx + 'eye-' + side + '-pupil">' +
                    '<ellipse cx="' + f1(cx) + '" cy="' + f1(cy) + '" rx="' + f1(irisRx) + '" ry="' + f1(irisRy) + '" fill="' + irisFill + '" />' +
                    '<ellipse cx="' + f1(cx) + '" cy="' + f1(cy + irisRy * 0.04) + '" rx="' + f1(irisRx * 0.65) + '" ry="' + f1(irisRy * 0.66) + '" fill="' + irisCore + '" opacity="0.65" />' +
                    '<g id="' + pfx + 'eye-' + side + '-hl">' +
                      '<circle cx="' + f1(hlX) + '" cy="' + f1(hlY) + '" r="' + f1(hlR) + '" fill="#FFFFFF" />' +
                      '<circle cx="' + f1(hl2X) + '" cy="' + f1(hl2Y) + '" r="' + f1(hl2R) + '" fill="#FFFFFF" opacity="0.48" />' +
                    "</g>" +
                  "</g>" +
                "</g>" +
                // Subtle warm lid shading just under upper lash line
                '<path d="' + upperArc + '" fill="none" stroke="' + lineInk + '" stroke-width="' + f1(upperW) + '" stroke-linecap="round" stroke-linejoin="round" />' +
                '<path d="' + lowerArc + '" fill="none" stroke="' + lineInk + '" stroke-width="' + f1(lowerW) + '" stroke-linecap="round" stroke-linejoin="round" />' +
              "</g>" +
              '<path id="' + pfx + 'eye-' + side + '-blink" d="' + blinkPath +
                '" fill="none" stroke="' + lineInk + '" stroke-width="3.0" stroke-linecap="round" opacity="0" />' +
              '<path id="' + pfx + 'eye-' + side + '-happy" d="' + happyPath +
                '" fill="none" stroke="' + lineInk + '" stroke-width="3.2" stroke-linecap="round" opacity="0" />' +
            "</g>" +
          "</g>"
        );
      }

      return (
        '<g id="' + pfx + 'eyes-live" data-eye-style="almond_whale">' +
          oneAlmondEye("left", le, ids.clipEyeLeft) +
          oneAlmondEye("right", re, ids.clipEyeRight) +
        "</g>"
      );
    }

    function oneEye(side, e) {
      var eyeCol = side === "left" ? leftEyeCol : rightEyeCol;
      var hasCustomIris = !!(diyEyes && (side === "left" ? diyEyes.leftColor : diyEyes.rightColor));
      var hlMainX = e.cx - e.rx * 0.30;
      var hlMainY = e.cy - e.ry * 0.28;
      var hlMainR = Math.max(1.85, e.rx * 0.31);
      var hlSubX = e.cx + e.rx * 0.31;
      var hlSubY = e.cy + e.ry * 0.30;
      var hlSubR = Math.max(0.65, e.rx * 0.105);
      var bx0 = e.cx - e.rx * 0.98;
      var bx1 = e.cx + e.rx * 0.98;
      var byMid = e.cy + e.ry * 0.55;
      var hyMid = e.cy - e.ry * 0.92;
      var irisDepthMarkup = hasCustomIris
        ? ('<ellipse cx="' + f1(e.cx) + '" cy="' + f1(e.cy) + '" rx="' + f1(e.rx) + '" ry="' + f1(e.ry) + '" fill="none" stroke="' + blinkInk + '" stroke-width="1.15" opacity="0.72" />' +
           '<ellipse cx="' + f1(e.cx) + '" cy="' + f1(e.cy + e.ry * 0.04) + '" rx="' + f1(e.rx * 0.52) + '" ry="' + f1(e.ry * 0.54) + '" fill="#140E0A" opacity="0.52" />')
        : "";
      return (
        '<g id="' + pfx + 'eye-' + side + '">' +
          '<g id="' + pfx + 'eye-' + side + '-body">' +
            '<ellipse id="' + pfx + 'eye-' + side + '-iris" cx="' + f1(e.cx) + '" cy="' + f1(e.cy) + '" rx="' + f1(e.rx) + '" ry="' + f1(e.ry) + '" fill="' + eyeCol + '" />' +
            irisDepthMarkup +
            '<g id="' + pfx + 'eye-' + side + '-hl">' +
              '<circle cx="' + f1(hlMainX) + '" cy="' + f1(hlMainY) + '" r="' + f1(hlMainR) + '" fill="#FFFFFF" />' +
              '<circle cx="' + f1(hlSubX) + '" cy="' + f1(hlSubY) + '" r="' + f1(hlSubR) + '" fill="#FFFFFF" opacity="0.42" />' +
            "</g>" +
          "</g>" +
          '<path id="' + pfx + 'eye-' + side + '-blink" d="M' + f1(bx0) + "," + f1(e.cy + 0.8) +
            " Q" + f1(e.cx) + "," + f1(byMid) + " " + f1(bx1) + "," + f1(e.cy - 0.8) +
            '" fill="none" stroke="' + blinkInk + '" stroke-width="2.7" stroke-linecap="round" opacity="0" />' +
          '<path id="' + pfx + 'eye-' + side + '-happy" d="M' + f1(bx0) + "," + f1(e.cy + e.ry * 0.28) +
            " Q" + f1(e.cx) + "," + f1(hyMid) + " " + f1(bx1) + "," + f1(e.cy + e.ry * 0.14) +
            '" fill="none" stroke="' + blinkInk + '" stroke-width="2.9" stroke-linecap="round" opacity="0" />' +
        "</g>"
      );
    }

    return '<g id="' + pfx + 'eyes-live">' + oneEye("left", le) + oneEye("right", re) + "</g>";
  }

  function buildLiveMuzzleMarkup(preset, pack, ids) {
    var mg = pack.mouth;
    var pal = preset.palette;
    var ink = pack.ink || pal.ink;
    var face = pack.face || {};

    // Deep-rooted spoon tongue positioned cleanly under upper lip (extends >=18px above upper lip behind clip!)
    var tx0 = mg.tonguePivotX - 13.5;
    var tyTop = mg.tonguePivotY - 22.0;
    var txMid = mg.tonguePivotX + 2.5;
    var tyBot = mg.tonguePivotY + 21.5;
    var txR = mg.tonguePivotX + 14.5;

    var tongueBodyPath =
      "M" + f1(tx0) + "," + f1(tyTop + 2.0) +
      " C" + f1(tx0 + 0.8) + "," + f1(tyTop + 14.0) + " " + f1(tx0 + 2.2) + "," + f1(tyBot - 11.5) + " " + f1(tx0 + 6.4) + "," + f1(tyBot - 3.5) +
      " C" + f1(tx0 + 11.0) + "," + f1(tyBot + 4.8) + " " + f1(txR - 2.2) + "," + f1(tyBot + 4.2) + " " + f1(txR - 0.6) + "," + f1(tyBot - 4.2) +
      " C" + f1(txR + 1.5) + "," + f1(tyBot - 11.5) + " " + f1(txR - 0.6) + "," + f1(tyTop + 13.5) + " " + f1(txR - 3.0) + "," + f1(tyTop + 2.5) +
      " C" + f1(txR - 5.2) + "," + f1(tyTop - 1.5) + " " + f1(tx0 + 4.0) + "," + f1(tyTop - 1.5) + " " + f1(tx0) + "," + f1(tyTop + 2.0) + " Z";

    var tongueGroovePath =
      "M" + f1(txMid - 2.4) + "," + f1(mg.tonguePivotY - 3.5) +
      " Q" + f1(txMid + 0.4) + "," + f1(mg.tonguePivotY + 4.5) + " " + f1(txMid + 1.2) + "," + f1(mg.tonguePivotY + 10.2);

    // Slim upper-lip fur cover tightly hugging above the upper-lip curve (sampled 1:1 from local muzzle fur!)
    var lipCoverPath =
      "M" + f1(mg.lx - 1.2) + "," + f1(mg.ly - 4.6) +
      " Q" + f1(mg.mx) + "," + f1(mg.my - 5.0) + " " + f1(mg.rx) + "," + f1(mg.ry - 4.6) +
      " Q" + f1(mg.tipX - 2.5) + "," + f1(mg.tipY + 0.4) + " " + f1(mg.tipX + 0.8) + "," + f1(mg.tipY - 3.8) +
      " L" + f1(mg.tipX + 1.2) + "," + f1(mg.tipY + 0.2) +
      " Q" + f1(mg.tipX - 2.4) + "," + f1(mg.tipY + 4.8) + " " + f1(mg.rx) + "," + f1(mg.ry) +
      " Q" + f1(mg.mx) + "," + f1(mg.my) + " " + f1(mg.lx - 1.2) + "," + f1(mg.ly) + " Z";

    var upperLipPath =
      "M" + f1(mg.lx) + "," + f1(mg.ly) +
      " Q" + f1(mg.mx) + "," + f1(mg.my) + " " + f1(mg.rx) + "," + f1(mg.ry) +
      " Q" + f1(mg.tipX - 2.4) + "," + f1(mg.tipY + 4.6) + " " + f1(mg.tipX) + "," + f1(mg.tipY);

    // Clean glossy oval catchlight strictly inside the upper-left quadrant of the black nose (zero outer white square!)
    var noseGeom = (preset.anchors && preset.anchors.noseGeom) || pack.noseGeom || {
      golden:   { cx: 303.2, cy: 87.2,  rx: 11.4, ry: 9.2 },
      samoyed:  { cx: 299.5, cy: 99.0,  rx: 10.8, ry: 8.8 },
      husky:    { cx: 306.2, cy: 112.1, rx: 10.4, ry: 8.2 },
      malamute: { cx: 303.8, cy: 109.5, rx: 12.1, ry: 9.3 },
      shepherd: { cx: 332.6, cy: 124.6, rx: 9.8,  ry: 7.5 }
    }[preset.id] || { cx: 303.0, cy: 98.0, rx: 10.8, ry: 8.8 };
    var nhx = noseGeom.cx - noseGeom.rx * 0.24;
    var nhy = noseGeom.cy - noseGeom.ry * 0.30;
    var nhrx = noseGeom.rx * 0.28;
    var nhry = noseGeom.ry * 0.19;
    var noseFill = pal.nose || "#1E1510";
    var noseShape = face.nose
      ? '<path d="' + face.nose + '" fill="' + noseFill + '" fill-rule="evenodd" />'
      : '<ellipse cx="' + f1(noseGeom.cx) + '" cy="' + f1(noseGeom.cy) + '" rx="' + f1(noseGeom.rx) + '" ry="' + f1(noseGeom.ry) + '" fill="' + noseFill + '" stroke="' + ink + '" stroke-width="2.2" />';

    return (
      '<g id="dog-muzzle-live">' +
        // Layer 1: Dynamic Dark Oral Cavity (opacity 0 when closed -> zero gray shadow!)
        '<path id="dog-mouth-cavity" d="' + upperLipPath + ' Z" fill="' + (pal.oralCavity || "#3A261B") + '" opacity="0" />' +
        // Layer 2: Strictly-Clipped Deep-Root Pink Tongue
        '<g clip-path="url(#' + ids.clipOral + ')">' +
          '<g id="dog-tongue-live" opacity="0">' +
            '<path d="' + tongueBodyPath + '" fill="url(#' + ids.tongueGrad + ')" stroke="' + ink + '" stroke-width="2.55" stroke-linejoin="round" stroke-linecap="round" />' +
            '<path d="' + tongueGroovePath + '" fill="none" stroke="' + ink + '" stroke-width="2.0" stroke-linecap="round" opacity="0.88" />' +
          "</g>" +
        "</g>" +
        // Layer 3: Upper-Lip Fur Cover (exact local muzzle fur gradient, zero white box!)
        '<path id="dog-upper-lip-cover" d="' + lipCoverPath + '" fill="url(#' + ids.lipCoverGrad + ')" />' +
        // Layer 4: Crisp Hand-Drawn Upper-Lip Smile Line
        '<path id="dog-upper-lip-line" d="' + upperLipPath + '" fill="none" stroke="' + ink + '" stroke-width="3.05" stroke-linecap="round" stroke-linejoin="round" />' +
        // Layer 5 (Topmost): Traced Glossy Nose + Clean Inner Oval Catchlight (zero outer white square!)
        '<g id="dog-nose-live">' +
          noseShape +
          '<ellipse cx="' + f1(nhx) + '" cy="' + f1(nhy) + '" rx="' + f1(nhrx) + '" ry="' + f1(nhry) +
            '" transform="rotate(-18 ' + f1(nhx) + ' ' + f1(nhy) + ')" fill="#FFFFFF" opacity="0.82" />' +
        "</g>" +
      "</g>"
    );
  }

  /**
   * Build classic over-ear esports gaming headset (HyperX Cloud / G733 / BlackShark inspired)
   * in unified #3B261A warm hand-drawn style matching PotePup breeds & 1.44x mechanical keyboard:
   *  - Back SVG (#pet-dog-back): Far matte-charcoal over-ear cup + memory-foam pad + warm amber LED arc + far silver Y-fork slider (strictly aligned along θ_eyes behind skull!)
   *  - Front SVG (#pet-dog-svg): One-piece thick padded esports headband (#3F3632->#2E2724 shell + #5B4E47 soft crown cushion + silver adjustment sliders) + classic matte-silver Y-fork dual-prong yoke + near matte-charcoal elliptical earcup (plush memory-foam pad, sculpted housing, warm amber-gold #F5A34A/#FFBE6B breathing LED ring, matte center shield medallion, swivel bendable mini boom mic with charcoal foam windscreen) + warm hand-drawn floating notes
   */
  function buildHeadphoneMarkup(preset, ids, idPrefix) {
    var pfx = idPrefix || "dog-";
    var rig = preset.headphoneRig;
    if (!rig) {
      return { backDefs: "", frontExtraDefs: "", farBack: "", farFront: "", nearRod: "", band: "", near: "", notes: "" };
    }

    var hpInk = "#3B261A";
    var b = rig.band;
    var nc = rig.nearCup;
    var fc = rig.farCup;
    var mic = rig.mic || { pivotX: 6.0, pivotY: 11.0, c1x: 13.0, c1y: 20.5, c2x: 22.0, c2y: 23.0, tipX: 28.5, tipY: 20.5 };
    var strokeScale = (preset.proportions && preset.proportions.legStrokeScale) ? Math.min(1.08, preset.proportions.legStrokeScale) : 1.0;
    var mainInkW = 1.82 * strokeScale;
    var structInkW = 1.05 * strokeScale;
    var fineInkW = 0.82 * strokeScale;

    function lerp(a, bVal, t) {
      return a + (bVal - a) * t;
    }

    function ovalPath(cx, cy, rx, ry) {
      var kx = rx * 0.56;
      var ky = ry * 0.56;
      return (
        "M" + f1(cx) + "," + f1(cy - ry) +
        " C" + f1(cx + kx) + "," + f1(cy - ry) + " " + f1(cx + rx) + "," + f1(cy - ky) + " " + f1(cx + rx) + "," + f1(cy) +
        " C" + f1(cx + rx) + "," + f1(cy + ky) + " " + f1(cx + kx) + "," + f1(cy + ry) + " " + f1(cx) + "," + f1(cy + ry) +
        " C" + f1(cx - kx) + "," + f1(cy + ry) + " " + f1(cx - rx) + "," + f1(cy + ky) + " " + f1(cx - rx) + "," + f1(cy) +
        " C" + f1(cx - rx) + "," + f1(cy - ky) + " " + f1(cx - kx) + "," + f1(cy - ry) + " " + f1(cx) + "," + f1(cy - ry) + " Z"
      );
    }

    function extrudedOvalPath(faceX, faceY, faceRx, faceRy, backX, backY, backRx, backRy, isNear) {
      var fhX = faceRx * 0.58;
      var fhY = faceRy * 0.58;
      var bhX = backRx * 0.58;
      var bhY = backRy * 0.58;
      if (isNear) {
        var dx = backX - faceX;
        return (
          "M" + f1(faceX) + "," + f1(faceY - faceRy) +
          " C" + f1(faceX + dx * 0.45) + "," + f1(faceY - faceRy) + " " + f1(backX - dx * 0.35) + "," + f1(backY - backRy) + " " + f1(backX) + "," + f1(backY - backRy) +
          " C" + f1(backX + bhX) + "," + f1(backY - backRy) + " " + f1(backX + backRx) + "," + f1(backY - bhY) + " " + f1(backX + backRx) + "," + f1(backY) +
          " C" + f1(backX + backRx) + "," + f1(backY + bhY) + " " + f1(backX + bhX) + "," + f1(backY + backRy) + " " + f1(backX) + "," + f1(backY + backRy) +
          " C" + f1(backX - dx * 0.35) + "," + f1(backY + backRy) + " " + f1(faceX + dx * 0.45) + "," + f1(faceY + faceRy) + " " + f1(faceX) + "," + f1(faceY + faceRy) +
          " C" + f1(faceX - fhX) + "," + f1(faceY + faceRy) + " " + f1(faceX - faceRx) + "," + f1(faceY + fhY) + " " + f1(faceX - faceRx) + "," + f1(faceY) +
          " C" + f1(faceX - faceRx) + "," + f1(faceY - fhY) + " " + f1(faceX - fhX) + "," + f1(faceY - faceRy) + " " + f1(faceX) + "," + f1(faceY - faceRy) + " Z"
        );
      }
      var dxF = faceX - backX;
      return (
        "M" + f1(backX) + "," + f1(backY - backRy) +
        " C" + f1(backX + dxF * 0.35) + "," + f1(backY - backRy) + " " + f1(faceX - dxF * 0.45) + "," + f1(faceY - faceRy) + " " + f1(faceX) + "," + f1(faceY - faceRy) +
        " C" + f1(faceX + fhX) + "," + f1(faceY - faceRy) + " " + f1(faceX + faceRx) + "," + f1(faceY - fhY) + " " + f1(faceX + faceRx) + "," + f1(faceY) +
        " C" + f1(faceX + faceRx) + "," + f1(faceY + fhY) + " " + f1(faceX + fhX) + "," + f1(faceY + faceRy) + " " + f1(faceX) + "," + f1(faceY + faceRy) +
        " C" + f1(faceX - dxF * 0.45) + "," + f1(faceY + faceRy) + " " + f1(backX + dxF * 0.35) + "," + f1(backY + backRy) + " " + f1(backX) + "," + f1(backY + backRy) +
        " C" + f1(backX - bhX) + "," + f1(backY + backRy) + " " + f1(backX - backRx) + "," + f1(backY + bhY) + " " + f1(backX - backRx) + "," + f1(backY) +
        " C" + f1(backX - backRx) + "," + f1(backY - bhY) + " " + f1(backX - bhX) + "," + f1(backY - backRy) + " " + f1(backX) + "," + f1(backY - backRy) + " Z"
      );
    }

    function ptsToPolyline(pts) {
      var d = "M" + f1(pts[0].x) + "," + f1(pts[0].y);
      for (var i = 1; i < pts.length; i++) {
        d += " L" + f1(pts[i].x) + "," + f1(pts[i].y);
      }
      return d;
    }

    function ribbonPolyPath(upperPts, lowerPts) {
      var d = "M" + f1(upperPts[0].x) + "," + f1(upperPts[0].y);
      for (var i = 1; i < upperPts.length; i++) {
        d += " L" + f1(upperPts[i].x) + "," + f1(upperPts[i].y);
      }
      for (var j = lowerPts.length - 1; j >= 0; j--) {
        d += " L" + f1(lowerPts[j].x) + "," + f1(lowerPts[j].y);
      }
      return d + " Z";
    }

    function cupToWorld(cup, lx, ly) {
      var rad = ((cup.rot || 0) * Math.PI) / 180.0;
      var c = Math.cos(rad);
      var s = Math.sin(rad);
      return {
        x: cup.x + lx * c - ly * s,
        y: cup.y + lx * s + ly * c
      };
    }

    // Matte silver-gray metallic adjustment slider bar with subtle height-click notches
    function buildSliderTrackMarkup(x0, y0, x1, y1, barW, gradId, addNotches) {
      var dx = x1 - x0;
      var dy = y1 - y0;
      var len = Math.hypot(dx, dy) || 1;
      var angDeg = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
      var hw = barW * 0.5;
      var notches = "";
      if (addNotches && len > 8) {
        for (var k = 1; k <= 3; k++) {
          var ny = len * (0.20 + k * 0.17);
          notches +=
            '<line x1="' + f1(-hw * 0.48) + '" y1="' + f1(ny) + '" x2="' + f1(hw * 0.48) + '" y2="' + f1(ny) + '"' +
            ' stroke="' + hpInk + '" stroke-width="' + f1(fineInkW * 0.85) + '" stroke-linecap="round" opacity="0.52" />';
        }
      }
      return (
        '<g transform="translate(' + f1(x0) + "," + f1(y0) + ") rotate(" + f1(angDeg) + ')">' +
          '<rect x="' + f1(-hw) + '" y="-2.5" width="' + f1(barW) + '" height="' + f1(len + 5.0) + '" rx="' + f1(hw * 0.45) + '"' +
            ' fill="url(#' + gradId + ')" stroke="' + hpInk + '" stroke-width="' + f1(structInkW * 1.15) + '" stroke-linejoin="round" />' +
          '<line x1="' + f1(-hw * 0.30) + '" y1="-0.5" x2="' + f1(-hw * 0.30) + '" y2="' + f1(len + 0.5) + '"' +
            ' stroke="#F7F3EE" stroke-width="' + f1(Math.max(0.7, barW * 0.22)) + '" stroke-linecap="round" opacity="0.82" />' +
          notches +
        "</g>"
      );
    }

    // =========================================================================
    // 1) Symmetric One-Piece Thick Padded Esports Headband (#dog-hp-band)
    // =========================================================================
    var wCrown = rig.bandWidthCrown || 11.4;
    var wEnd = rig.bandWidthEnd || 7.8;
    var cushMaxDepth = rig.bandCushionDepth || 3.9;
    var N = 32;
    var spinePts = [];
    var normals = [];
    var outerTopPts = [];
    var outerBotPts = [];
    var cushInnerPts = [];
    var specHiPts = [];
    var seamPts = [];
    var crownShadowPts = [];

    for (var i = 0; i <= N; i++) {
      var t = i / N;
      var mt = 1 - t;
      var px = mt * mt * mt * b.sx + 3 * mt * mt * t * b.c1x + 3 * mt * t * t * b.c2x + t * t * t * b.ex;
      var py = mt * mt * mt * b.sy + 3 * mt * mt * t * b.c1y + 3 * mt * t * t * b.c2y + t * t * t * b.ey;
      var ddx = 3 * mt * mt * (b.c1x - b.sx) + 6 * mt * t * (b.c2x - b.c1x) + 3 * t * t * (b.ex - b.c2x);
      var ddy = 3 * mt * mt * (b.c1y - b.sy) + 6 * mt * t * (b.c2y - b.c1y) + 3 * t * t * (b.ey - b.c2y);
      var dlen = Math.hypot(ddx, ddy) || 1;
      var tx = ddx / dlen;
      var ty = ddy / dlen;
      // Outward/upward unit normal strictly perpendicular to headband spine
      var nx = ty;
      var ny = -tx;

      // Symmetric crown swell + very gentle 3/4 far-end perspective taper (keeps visual centerline 100% square!)
      var symBell = Math.sin(t * Math.PI);
      var persp = lerp(1.0, 0.86, t * t);
      var bandW = lerp(wEnd, wCrown, Math.pow(symBell, 0.72)) * persp;
      var halfTop = bandW * 0.56;
      var halfBot = bandW * 0.44;
      // Plush inner headband cushion: fuller across top crown, tapering smoothly into the end-caps
      var cushD = cushMaxDepth * Math.pow(symBell, 0.82) * lerp(1.0, 0.84, t);

      spinePts.push({ x: px, y: py });
      normals.push({ x: nx, y: ny });

      var ot = { x: px + nx * halfTop, y: py + ny * halfTop };
      var ob = { x: px - nx * halfBot, y: py - ny * halfBot };
      var ci = { x: ob.x - nx * cushD, y: ob.y - ny * cushD };

      outerTopPts.push(ot);
      outerBotPts.push(ob);
      cushInnerPts.push(ci);

      if (i >= 3 && i <= N - 3) {
        specHiPts.push({ x: px + nx * (halfTop * 0.52), y: py + ny * (halfTop * 0.52) });
        seamPts.push({ x: ob.x - nx * (cushD * 0.46), y: ob.y - ny * (cushD * 0.46) });
        crownShadowPts.push({ x: ci.x - nx * 1.5, y: ci.y - ny * 1.5 + 0.6 });
      }
    }

    var outerBandPolyD = ribbonPolyPath(outerTopPts, outerBotPts);
    var cushionPolyD = ribbonPolyPath(outerBotPts, cushInnerPts);

    // Subtle soft leatherette cushion quilting lines across the inner crown pad
    var cushQuiltParts = [];
    var quiltIndices = [10, 16, 22];
    for (var qi = 0; qi < quiltIndices.length; qi++) {
      var qIdx = quiltIndices[qi];
      cushQuiltParts.push(
        '<line x1="' + f1(outerBotPts[qIdx].x) + '" y1="' + f1(outerBotPts[qIdx].y) +
        '" x2="' + f1(cushInnerPts[qIdx].x) + '" y2="' + f1(cushInnerPts[qIdx].y) +
        '" stroke="' + hpInk + '" stroke-width="' + f1(fineInkW * 0.95) + '" stroke-linecap="round" opacity="0.34" />'
      );
    }

    // =========================================================================
    // 2) Exact Y-Fork Collar Anchors & Matte Silver Sliders
    // =========================================================================
    var nearCushX = 4.2;
    var nearCushRx = nc.rx * 0.88;
    var nearCushRy = nc.ry * 1.06;
    var nearShellBackX = 0.6;
    var nearShellRx = nc.rx * 0.88;
    var nearShellRy = nc.ry * 0.96;
    var nearFaceX = -4.6;
    var nearFaceY = -0.2;
    var nearFaceRx = nearShellRx * 0.86;
    var nearFaceRy = nearShellRy * 0.88;

    // Classic Y-Fork junction sits squarely above earcup top rim
    var nearForkX = -2.2;
    var nearForkY = -nearShellRy - 4.4;
    var nearForkWorld = cupToWorld(nc, nearForkX, nearForkY);

    var nearEndAng = (Math.atan2(nearForkWorld.y - b.sy, nearForkWorld.x - b.sx) * 180) / Math.PI - 90;

    // Molded dark-charcoal headband end-cap collar (near side)
    var nearEndCapMarkup =
      '<g transform="translate(' + f1(b.sx) + "," + f1(b.sy) + ") rotate(" + f1(nearEndAng) + ')">' +
        '<path d="M-4.8,-3.4 C-4.8,-5.0 4.8,-5.0 4.8,-3.4 L3.8,3.6 C3.5,4.8 -3.5,4.8 -3.8,3.6 Z"' +
          ' fill="url(#' + ids.hpShellGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(mainInkW * 0.92) + '" stroke-linejoin="round" />' +
        '<line x1="-3.6" y1="0.8" x2="3.6" y2="0.8" stroke="#F5A34A" stroke-width="1.05" stroke-linecap="round" opacity="0.82" />' +
        '<line x1="-2.2" y1="-2.6" x2="-1.8" y2="2.6" stroke="#786A63" stroke-width="0.95" stroke-linecap="round" opacity="0.72" />' +
      "</g>";

    // Far end-cap collar (back-layer far slider emerges cleanly from underneath!)
    var farForkX = 1.6;
    var farForkY = -(fc.ry * 0.95) - 3.8;
    var farForkWorld = cupToWorld(fc, farForkX, farForkY);
    var farEndAng = (Math.atan2(farForkWorld.y - b.ey, farForkWorld.x - b.ex) * 180) / Math.PI - 90;

    var farEndCapMarkup =
      '<g transform="translate(' + f1(b.ex) + "," + f1(b.ey) + ") rotate(" + f1(farEndAng) + ')">' +
        '<path d="M-3.8,-2.8 C-3.8,-4.0 3.8,-4.0 3.8,-2.8 L3.0,3.0 C2.8,3.9 -2.8,3.9 -3.0,3.0 Z"' +
          ' fill="url(#' + ids.hpShellGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(mainInkW * 0.85) + '" stroke-linejoin="round" />' +
        '<line x1="-2.6" y1="0.6" x2="2.6" y2="0.6" stroke="#F5A34A" stroke-width="0.90" stroke-linecap="round" opacity="0.76" />' +
      "</g>";

    // Near metallic adjustment slider track connecting headband end-cap to Y-fork junction
    var nearRodMarkup =
      '<g id="' + pfx + 'hp-near-rod" opacity="0" style="display:none">' +
        buildSliderTrackMarkup(b.sx, b.sy, nearForkWorld.x, nearForkWorld.y, 3.8, ids.hpMetalGrad, true) +
      "</g>";

    var bandMarkup =
      '<g id="' + pfx + 'hp-band" opacity="0" style="display:none">' +
        // Soft crown fur contact shadow directly underneath inner cushion
        '<path d="' + ptsToPolyline(crownShadowPts) + '" fill="none" stroke="' + hpInk + '" stroke-width="4.0" stroke-linecap="round" opacity="0.14" />' +
        // Plush warm dark brown-gray inner headband cushion (#5B4E47)
        '<path d="' + cushionPolyD + '" fill="url(#' + ids.hpCushPadGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(structInkW * 1.18) + '" stroke-linejoin="round" />' +
        '<path d="' + ptsToPolyline(seamPts) + '" fill="none" stroke="#7A6B62" stroke-width="0.95" stroke-linecap="round" opacity="0.45" />' +
        cushQuiltParts.join("") +
        // Outer matte dark charcoal esports headband shell (#3F3632 -> #2E2724)
        '<path d="' + outerBandPolyD + '" fill="url(#' + ids.hpShellGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(mainInkW) + '" stroke-linejoin="round" />' +
        // Soft satin top-arch specular highlight + crisp lower bevel seam
        '<path d="' + ptsToPolyline(specHiPts) + '" fill="none" stroke="#7A6C65" stroke-width="1.55" stroke-linecap="round" opacity="0.64" />' +
        '<path d="' + ptsToPolyline(outerBotPts) + '" fill="none" stroke="' + hpInk + '" stroke-width="' + f1(structInkW * 0.95) + '" opacity="0.68" />' +
        // Molded end-cap collars with subtle warm-amber accent stripe
        farEndCapMarkup +
        nearEndCapMarkup +
      "</g>";

    // =========================================================================
    // 3) Near (Left) Over-Ear Esports Earcup + Classic Y-Fork Yoke + Boom Mic
    // =========================================================================
    var nearCushPath = ovalPath(nearCushX, 0, nearCushRx, nearCushRy);
    var nearWallPath = extrudedOvalPath(
      nearFaceX, nearFaceY, nearFaceRx, nearFaceRy,
      nearShellBackX, 0, nearShellRx, nearShellRy,
      true
    );
    var nearFacePath = ovalPath(nearFaceX, nearFaceY, nearFaceRx, nearFaceRy);
    var nearRingRx = nearFaceRx * 0.72;
    var nearRingRy = nearFaceRy * 0.74;
    var nearRingPath = ovalPath(nearFaceX, nearFaceY, nearRingRx, nearRingRy);
    var nearShieldPath = ovalPath(nearFaceX, nearFaceY, nearFaceRx * 0.48, nearFaceRy * 0.50);

    // Classic Y-Fork Dual-Prong Metal Yoke clamping front & rear mid-pivots of the elliptical cup!
    var rearPivX = nearFaceX - nearFaceRx * 0.86;
    var rearPivY = 0.0;
    var frontPivX = nearFaceX + nearFaceRx * 0.92;
    var frontPivY = 0.2;

    // Two slender curved metallic fork prongs branching cleanly from (nearForkX, nearForkY)
    var rearProngD =
      "M" + f1(nearForkX - 0.8) + "," + f1(nearForkY + 0.5) +
      " C" + f1(nearForkX - 8.2) + "," + f1(nearForkY + 3.2) +
      " " + f1(rearPivX - 4.4) + "," + f1(-nearShellRy * 0.56) +
      " " + f1(rearPivX) + "," + f1(rearPivY);
    var frontProngD =
      "M" + f1(nearForkX + 0.8) + "," + f1(nearForkY + 0.5) +
      " C" + f1(nearForkX + 7.6) + "," + f1(nearForkY + 3.4) +
      " " + f1(frontPivX + 4.4) + "," + f1(-nearShellRy * 0.54) +
      " " + f1(frontPivX) + "," + f1(frontPivY);

    var yForkMarkup =
      '<g id="' + pfx + 'hp-near-yfork">' +
        // Rear fork prong (ink outline -> silver metal core -> bright specular edge)
        '<path d="' + rearProngD + '" fill="none" stroke="' + hpInk + '" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" />' +
        '<path d="' + rearProngD + '" fill="none" stroke="url(#' + ids.hpMetalGrad + ')" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />' +
        '<path d="' + rearProngD + '" fill="none" stroke="#F7F3EE" stroke-width="0.65" stroke-linecap="round" opacity="0.72" />' +
        // Front fork prong
        '<path d="' + frontProngD + '" fill="none" stroke="' + hpInk + '" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" />' +
        '<path d="' + frontProngD + '" fill="none" stroke="url(#' + ids.hpMetalGrad + ')" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />' +
        '<path d="' + frontProngD + '" fill="none" stroke="#F7F3EE" stroke-width="0.65" stroke-linecap="round" opacity="0.72" />' +
        // Machined Y-junction collar uniting slider stem & both fork prongs
        '<rect x="' + f1(nearForkX - 3.3) + '" y="' + f1(nearForkY - 2.3) + '" width="6.6" height="4.8" rx="1.6"' +
          ' fill="url(#' + ids.hpMetalGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(structInkW * 1.1) + '" />' +
        '<line x1="' + f1(nearForkX - 1.8) + '" y1="' + f1(nearForkY - 0.9) + '" x2="' + f1(nearForkX + 1.8) + '" y2="' + f1(nearForkY - 0.9) + '"' +
          ' stroke="#FFFFFF" stroke-width="0.72" stroke-linecap="round" opacity="0.80" />' +
        // Rear & front circular metallic pivot bosses clamping earcup mid-axis
        '<circle cx="' + f1(rearPivX) + '" cy="' + f1(rearPivY) + '" r="2.75" fill="url(#' + ids.hpMetalGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(structInkW) + '" />' +
        '<circle cx="' + f1(rearPivX - 0.5) + '" cy="' + f1(rearPivY - 0.6) + '" r="0.75" fill="#FFFFFF" opacity="0.85" />' +
        '<circle cx="' + f1(frontPivX) + '" cy="' + f1(frontPivY) + '" r="2.85" fill="url(#' + ids.hpMetalGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(structInkW) + '" />' +
        '<circle cx="' + f1(frontPivX - 0.5) + '" cy="' + f1(frontPivY - 0.6) + '" r="0.78" fill="#FFFFFF" opacity="0.85" />' +
      "</g>";

    // Bendable Mini Esports Boom Mic (curves gracefully from lower-front earcup to outer lower-left cheek; 0% overlap with mouth/tongue/nose/eyes!)
    var micCurveD =
      "M" + f1(mic.pivotX) + "," + f1(mic.pivotY) +
      " C" + f1(mic.c1x) + "," + f1(mic.c1y) +
      " " + f1(mic.c2x) + "," + f1(mic.c2y) +
      " " + f1(mic.tipX) + "," + f1(mic.tipY);
    var micTipAng = (Math.atan2(mic.tipY - mic.c2y, mic.tipX - mic.c2x) * 180) / Math.PI;

    var boomMicMarkup =
      '<g id="' + pfx + 'hp-mic">' +
        // Swivel mic boom mount joint on lower-front earcup rim
        '<circle cx="' + f1(mic.pivotX) + '" cy="' + f1(mic.pivotY) + '" r="2.7" fill="#3B332F" stroke="' + hpInk + '" stroke-width="' + f1(structInkW * 1.1) + '" />' +
        '<circle cx="' + f1(mic.pivotX) + '" cy="' + f1(mic.pivotY) + '" r="1.15" fill="#B7AFA7" />' +
        // Flexible dark charcoal curved gooseneck stem
        '<path d="' + micCurveD + '" fill="none" stroke="' + hpInk + '" stroke-width="3.85" stroke-linecap="round" />' +
        '<path d="' + micCurveD + '" fill="none" stroke="#362F2B" stroke-width="1.95" stroke-linecap="round" />' +
        '<path d="' + micCurveD + '" fill="none" stroke="#6E625B" stroke-width="0.62" stroke-linecap="round" opacity="0.64" />' +
        // Rounded dark-charcoal acoustic foam windscreen mic capsule
        '<g transform="translate(' + f1(mic.tipX) + "," + f1(mic.tipY) + ") rotate(" + f1(micTipAng) + ')">' +
          // Small collar ring connecting gooseneck into foam capsule
          '<rect x="-4.8" y="-1.7" width="2.4" height="3.4" rx="0.8" fill="#8E857E" stroke="' + hpInk + '" stroke-width="' + f1(fineInkW) + '" />' +
          // Cute plush charcoal foam pop-filter head
          '<ellipse cx="1.2" cy="0" rx="5.0" ry="3.35" fill="url(#' + ids.hpMicFoamGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(mainInkW * 0.80) + '" />' +
          // Subtle tiny top-left warm specular highlight dot + micro foam grain
          '<ellipse cx="0.2" cy="-1.25" rx="1.65" ry="0.72" fill="#8C7E75" opacity="0.72" />' +
          '<circle cx="2.8" cy="-0.4" r="0.45" fill="#1C1714" opacity="0.58" />' +
          '<circle cx="1.6" cy="1.1" r="0.45" fill="#1C1714" opacity="0.58" />' +
          '<circle cx="3.6" cy="0.85" r="0.42" fill="#1C1714" opacity="0.54" />' +
        "</g>" +
      "</g>";

    var nearCupMarkup =
      '<g id="' + pfx + 'hp-near" opacity="0" style="display:none">' +
        '<g id="' + pfx + 'hp-near-inner" transform="translate(' + f1(nc.x) + "," + f1(nc.y) + ") rotate(" + f1(nc.rot || 0) + ')">' +
          // 1. Soft cheek contact shadow grounding earpad into fur (ZERO floating!)
          '<path d="' + ovalPath(nearCushX + 2.2, 1.5, nearCushRx * 1.02, nearCushRy * 1.02) +
            '" fill="' + hpInk + '" opacity="0.18" />' +
          // 2. Thick plush deep-charcoal memory-foam earpad cushion
          '<path d="' + nearCushPath + '" fill="url(#' + ids.hpEarCushGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(mainInkW) + '" stroke-linejoin="round" />' +
          // Soft leatherette compression highlight along cushion rim
          '<path d="M' + f1(nearCushX + nearCushRx * 0.34) + "," + f1(-nearCushRy * 0.72) +
            " C" + f1(nearCushX + nearCushRx * 0.76) + "," + f1(-nearCushRy * 0.38) +
            " " + f1(nearCushX + nearCushRx * 0.78) + "," + f1(nearCushRy * 0.38) +
            " " + f1(nearCushX + nearCushRx * 0.34) + "," + f1(nearCushRy * 0.72) +
            '" fill="none" stroke="#6E5F57" stroke-width="1.05" stroke-linecap="round" opacity="0.52" />' +
          // 3. Sculpted 3D matte dark-charcoal esports outer housing (#3F3632 -> #2E2724)
          '<path d="' + nearWallPath + '" fill="url(#' + ids.hpCupWallGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(mainInkW) + '" stroke-linejoin="round" />' +
          // Subtle upper-rim satin sheen & lower chamfer shade on housing sidewall
          '<path d="M' + f1(nearFaceX + 1.0) + "," + f1(-nearShellRy + 1.5) +
            " C" + f1(nearShellBackX + nearShellRx * 0.52) + "," + f1(-nearShellRy + 1.3) +
            " " + f1(nearShellBackX + nearShellRx - 1.5) + "," + f1(-nearShellRy * 0.42) +
            " " + f1(nearShellBackX + nearShellRx - 1.6) + "," + f1(-nearShellRy * 0.06) +
            '" fill="none" stroke="#756860" stroke-width="1.15" stroke-linecap="round" opacity="0.62" />' +
          // 4. Outer elliptical matte dark-charcoal esports face plate
          '<path d="' + nearFacePath + '" fill="url(#' + ids.hpCupFaceGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(structInkW) + '" />' +
          // 5. Warm Amber-Orange / Warm Gold Esports Ambient LED Ring (#F5A34A / #FFBE6B, matching mechanical keyboard!)
          '<path id="' + pfx + 'hp-near-ring-glow" d="' + nearRingPath + '" fill="none" stroke="#F5A34A" stroke-width="3.6" opacity="0.34" />' +
          '<path id="' + pfx + 'hp-near-ring" d="' + nearRingPath + '" fill="none" stroke="#F5A34A" stroke-width="1.95" opacity="0.92" />' +
          '<path d="' + nearRingPath + '" fill="none" stroke="#FFBE6B" stroke-width="0.88" opacity="0.92" />' +
          // 6. Low-key matte circular shield emblem medallion in center
          '<path d="' + nearShieldPath + '" fill="url(#' + ids.hpMedallionGrad + ')" stroke="' + hpInk + '" stroke-width="' + f1(structInkW * 0.96) + '" />' +
          '<path d="M' + f1(nearFaceX - nearFaceRx * 0.24) + "," + f1(nearFaceY - nearFaceRy * 0.30) +
            " Q" + f1(nearFaceX) + "," + f1(nearFaceY - nearFaceRy * 0.42) + " " + f1(nearFaceX + nearFaceRx * 0.26) + "," + f1(nearFaceY - nearFaceRy * 0.24) +
            '" fill="none" stroke="#6B5F58" stroke-width="0.85" stroke-linecap="round" opacity="0.65" />' +
          // Minimalist warm-amber center dot accent (clean esports signature, zero clutter)
          '<circle cx="' + f1(nearFaceX) + '" cy="' + f1(nearFaceY) + '" r="1.45" fill="#F5A34A" opacity="0.85" />' +
          // 7. Classic Y-Fork Dual-Prong Metal Yoke clamping front & rear pivots
          yForkMarkup +
          // 8. Signature bendable mini esports boom mic with charcoal foam windscreen
          boomMicMarkup +
        "</g>" +
      "</g>";

    // =========================================================================
    // 4) Far (Right) Over-Ear Esports Earcup + Far Y-Fork (STRICTLY in #pet-dog-back!)
    // =========================================================================
    var farCushX = -4.0;
    var farCushRx = fc.rx * 0.86;
    var farCushRy = fc.ry * 1.05;
    var farShellBackX = -0.5;
    var farShellRx = fc.rx * 0.88;
    var farShellRy = fc.ry * 0.95;
    var farFaceX = 4.4;
    var farFaceY = -0.1;
    var farFaceRx = farShellRx * 0.86;
    var farFaceRy = farShellRy * 0.88;

    var farRodBackMarkup = buildSliderTrackMarkup(b.ex, b.ey, farForkWorld.x, farForkWorld.y, 3.2, ids.hpMetalGradBack, false);

    var farCushPath = ovalPath(farCushX, 0, farCushRx, farCushRy);
    var farWallPath = extrudedOvalPath(
      farFaceX, farFaceY, farFaceRx, farFaceRy,
      farShellBackX, 0, farShellRx, farShellRy,
      false
    );
    var farFacePath = ovalPath(farFaceX, farFaceY, farFaceRx, farFaceRy);
    var farRingArcD =
      "M" + f1(farFaceX + farFaceRx * 0.12) + "," + f1(-farFaceRy * 0.72) +
      " C" + f1(farFaceX + farFaceRx * 0.76) + "," + f1(-farFaceRy * 0.36) +
      " " + f1(farFaceX + farFaceRx * 0.78) + "," + f1(farFaceRy * 0.34) +
      " " + f1(farFaceX + farFaceRx * 0.14) + "," + f1(farFaceRy * 0.70);

    var farOuterPivX = farFaceX + farFaceRx * 0.78;
    var farProngD =
      "M" + f1(farForkX) + "," + f1(farForkY + 0.5) +
      " C" + f1(farForkX + 7.2) + "," + f1(farForkY + 3.2) +
      " " + f1(farOuterPivX + 3.8) + "," + f1(-farShellRy * 0.52) +
      " " + f1(farOuterPivX) + ",0";

    var farCupMarkup =
      '<g id="' + pfx + 'hp-far" opacity="0" style="display:none">' +
        farRodBackMarkup +
        '<g id="' + pfx + 'hp-far-inner" transform="translate(' + f1(fc.x) + "," + f1(fc.y) + ") rotate(" + f1(fc.rot || 0) + ')">' +
          // Plush deep-charcoal earpad edge peeking beside right cheek
          '<path d="' + farCushPath + '" fill="url(#' + ids.hpEarCushGradBack + ')" stroke="' + hpInk + '" stroke-width="' + f1(mainInkW * 0.94) + '" stroke-linejoin="round" />' +
          // Sculpted matte dark-charcoal outer housing (25%~35% exposed behind right cheek!)
          '<path d="' + farWallPath + '" fill="url(#' + ids.hpCupWallGradBack + ')" stroke="' + hpInk + '" stroke-width="' + f1(mainInkW * 0.94) + '" stroke-linejoin="round" />' +
          // Outer matte back-shell face
          '<path d="' + farFacePath + '" fill="url(#' + ids.hpCupFaceGradBack + ')" stroke="' + hpInk + '" stroke-width="' + f1(structInkW * 0.92) + '" />' +
          // Warm amber-gold esports LED ring arc glowing cleanly along exposed right outer edge
          '<path id="' + pfx + 'hp-far-ring-glow" d="' + farRingArcD + '" fill="none" stroke="#F5A34A" stroke-width="3.2" stroke-linecap="round" opacity="0.34" />' +
          '<path id="' + pfx + 'hp-far-ring" d="' + farRingArcD + '" fill="none" stroke="#F5A34A" stroke-width="1.85" stroke-linecap="round" opacity="0.90" />' +
          '<path d="' + farRingArcD + '" fill="none" stroke="#FFBE6B" stroke-width="0.80" stroke-linecap="round" opacity="0.90" />' +
          // Far silver Y-fork arm & mid-pivot boss
          '<path d="' + farProngD + '" fill="none" stroke="' + hpInk + '" stroke-width="3.8" stroke-linecap="round" />' +
          '<path d="' + farProngD + '" fill="none" stroke="url(#' + ids.hpMetalGradBack + ')" stroke-width="2.0" stroke-linecap="round" />' +
          '<circle cx="' + f1(farOuterPivX) + '" cy="0" r="2.25" fill="url(#' + ids.hpMetalGradBack + ')" stroke="' + hpInk + '" stroke-width="' + f1(structInkW * 0.9) + '" />' +
        "</g>" +
      "</g>";

    // =========================================================================
    // 5) 4 Pooled Warm Hand-Drawn Floating Musical Notes (♪ / ♫)
    // =========================================================================
    function noteShape(isDouble, fillCol) {
      if (isDouble) {
        return (
          '<g stroke="' + hpInk + '" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M-2.2,2.2 L-2.2,-10.0 L7.4,-12.2 L7.4,-0.2" fill="none" />' +
            '<path d="M-2.2,-7.4 L7.4,-9.6" fill="none" stroke-width="2.2" />' +
            '<ellipse cx="-4.6" cy="2.5" rx="3.2" ry="2.35" transform="rotate(-18 -4.6 2.5)" fill="' + fillCol + '" />' +
            '<ellipse cx="4.9" cy="0.4" rx="3.2" ry="2.35" transform="rotate(-18 4.9 0.4)" fill="' + fillCol + '" />' +
          "</g>"
        );
      }
      return (
        '<g stroke="' + hpInk + '" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M1.2,1.6 L1.2,-10.8 C4.4,-9.8 6.4,-7.5 5.5,-4.6" fill="none" />' +
          '<ellipse cx="-1.5" cy="1.9" rx="3.35" ry="2.45" transform="rotate(-20 -1.5 1.9)" fill="' + fillCol + '" />' +
        "</g>"
      );
    }

    var notesMarkup =
      '<g id="' + pfx + 'hp-notes" opacity="0" style="display:none">' +
        '<g id="' + pfx + 'hp-note-0" opacity="0">' + noteShape(false, "#F5A34A") + "</g>" +
        '<g id="' + pfx + 'hp-note-1" opacity="0">' + noteShape(true, "#5A4437") + "</g>" +
        '<g id="' + pfx + 'hp-note-2" opacity="0">' + noteShape(true, "#F5A34A") + "</g>" +
        '<g id="' + pfx + 'hp-note-3" opacity="0">' + noteShape(false, "#5A4437") + "</g>" +
      "</g>";

    // =========================================================================
    // 6) Dedicated Warm Matte Charcoal + Silver Y-Fork + Foam Gradients
    // =========================================================================
    var frontExtraDefs = [
      // Outer matte charcoal/warm dark gray headband shell (#3F3632 -> #2E2724)
      '<linearGradient id="' + ids.hpShellGrad + '" x1="10%" y1="0%" x2="90%" y2="100%">' +
        '<stop offset="0%" stop-color="#4B413C" />' +
        '<stop offset="45%" stop-color="#3F3632" />' +
        '<stop offset="100%" stop-color="#2E2724" />' +
      "</linearGradient>",
      // Plush warm dark brown-gray inner headband cushion (#5B4E47)
      '<linearGradient id="' + ids.hpCushPadGrad + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
        '<stop offset="0%" stop-color="#6A5C54" />' +
        '<stop offset="50%" stop-color="#5B4E47" />' +
        '<stop offset="100%" stop-color="#483D37" />' +
      "</linearGradient>",
      // Matte silver-gray metal hardware (sliders + classic Y-fork yokes + pivot studs)
      '<linearGradient id="' + ids.hpMetalGrad + '" x1="0%" y1="0%" x2="100%" y2="0%">' +
        '<stop offset="0%" stop-color="#8A827A" />' +
        '<stop offset="30%" stop-color="#CFC8C0" />' +
        '<stop offset="52%" stop-color="#E8E2DB" />' +
        '<stop offset="76%" stop-color="#B5ADA5" />' +
        '<stop offset="100%" stop-color="#7F7770" />' +
      "</linearGradient>",
      // Thick deep-charcoal memory-foam ear cushion
      '<linearGradient id="' + ids.hpEarCushGrad + '" x1="0%" y1="10%" x2="100%" y2="90%">' +
        '<stop offset="0%" stop-color="#483D37" />' +
        '<stop offset="50%" stop-color="#352D28" />' +
        '<stop offset="100%" stop-color="#241E1B" />' +
      "</linearGradient>",
      // Sculpted 3D matte dark-charcoal earcup outer housing sidewall
      '<linearGradient id="' + ids.hpCupWallGrad + '" x1="10%" y1="0%" x2="90%" y2="100%">' +
        '<stop offset="0%" stop-color="#4D433E" />' +
        '<stop offset="42%" stop-color="#3F3632" />' +
        '<stop offset="100%" stop-color="#2A2320" />' +
      "</linearGradient>",
      // Outer matte charcoal earcup face plate
      '<linearGradient id="' + ids.hpCupFaceGrad + '" x1="12%" y1="6%" x2="88%" y2="94%">' +
        '<stop offset="0%" stop-color="#443B36" />' +
        '<stop offset="48%" stop-color="#362E2A" />' +
        '<stop offset="100%" stop-color="#27211E" />' +
      "</linearGradient>",
      // Center low-key matte circular shield medallion
      '<linearGradient id="' + ids.hpMedallionGrad + '" x1="15%" y1="10%" x2="85%" y2="90%">' +
        '<stop offset="0%" stop-color="#3A322E" />' +
        '<stop offset="55%" stop-color="#2D2623" />' +
        '<stop offset="100%" stop-color="#211C19" />' +
      "</linearGradient>",
      // Acoustic charcoal foam windscreen mic head
      '<linearGradient id="' + ids.hpMicFoamGrad + '" x1="15%" y1="10%" x2="85%" y2="90%">' +
        '<stop offset="0%" stop-color="#4B413C" />' +
        '<stop offset="52%" stop-color="#362E2A" />' +
        '<stop offset="100%" stop-color="#231D1A" />' +
      "</linearGradient>"
    ].join("");

    var backDefs = [
      "<defs>",
      '<linearGradient id="' + ids.hpMetalGradBack + '" x1="0%" y1="0%" x2="100%" y2="0%">' +
        '<stop offset="0%" stop-color="#807870" />' +
        '<stop offset="42%" stop-color="#C8C1B9" />' +
        '<stop offset="65%" stop-color="#DED8D0" />' +
        '<stop offset="100%" stop-color="#766E67" />' +
      "</linearGradient>",
      '<linearGradient id="' + ids.hpEarCushGradBack + '" x1="0%" y1="10%" x2="100%" y2="90%">' +
        '<stop offset="0%" stop-color="#423832" />' +
        '<stop offset="55%" stop-color="#302824" />' +
        '<stop offset="100%" stop-color="#211B18" />' +
      "</linearGradient>",
      '<linearGradient id="' + ids.hpCupWallGradBack + '" x1="10%" y1="0%" x2="90%" y2="100%">' +
        '<stop offset="0%" stop-color="#483F3A" />' +
        '<stop offset="50%" stop-color="#39312D" />' +
        '<stop offset="100%" stop-color="#27211E" />' +
      "</linearGradient>",
      '<linearGradient id="' + ids.hpCupFaceGradBack + '" x1="15%" y1="5%" x2="85%" y2="95%">' +
        '<stop offset="0%" stop-color="#403733" />' +
        '<stop offset="52%" stop-color="#322B27" />' +
        '<stop offset="100%" stop-color="#241E1B" />' +
      "</linearGradient>",
      "</defs>"
    ].join("");

    return {
      backDefs: backDefs,
      frontExtraDefs: frontExtraDefs,
      farBack: farCupMarkup,
      farFront: "",
      nearRod: nearRodMarkup,
      band: bandMarkup,
      near: nearCupMarkup,
      notes: notesMarkup
    };
  }

  /**
   * Build precision-aligned lightweight accessories (sunglasses, bowtie, collar)
   * and cozy mood visual overlays (cheek blush, head-pat sparkles, fast-typing sparks, nap z Z).
   */
  function buildAccessoriesAndMoodMarkup(preset, ids) {
    var ns = global.PotePup || {};
    var spec = ns.getBreedCustomSpec ? ns.getBreedCustomSpec(preset.id) : null;
    var sgRig = ns.buildSunglassesRig ? ns.buildSunglassesRig(preset) : null;
    if (!spec || !sgRig) {
      return { extraDefs: "", headMoodAndGlasses: "", neckAccessories: "" };
    }

    var ink = "#3B261A";
    var sg = sgRig.spec;
    var bt = spec.bowtie;
    var cl = spec.collar;
    var bl = spec.blush;

    // 1) Cool-Cute Round Retro Sunglasses (strictly aligned with eye line |Δθ|===0.00°, zero nose/mouth overlap!)
    var lU = sg.leftU, lRx = sg.leftRx, lRy = sg.leftRy;
    var rU = sg.rightU, rRx = sg.rightRx, rRy = sg.rightRy;
    var bV = sg.bridgeV !== undefined ? sg.bridgeV : -0.6;
    var bridgeL = lU + lRx * 0.86;
    var bridgeR = rU - rRx * 0.86;
    var bridgeMid = (bridgeL + bridgeR) * 0.5;
    // Short gently-tucked temple arm curving neatly toward near ear root (strictly inside head silhouette!)
    var templeStartX = lU - lRx * 0.90;
    var templeStartY = -lRy * 0.14;
    var templeEndX = templeStartX + (sg.templeDx !== undefined ? sg.templeDx : -16.0);
    var templeEndY = templeStartY + (sg.templeDy !== undefined ? sg.templeDy : -2.5);
    var templeCtrlX = (templeStartX + templeEndX) * 0.5;
    var templeCtrlY = (templeStartY + templeEndY) * 0.5 - 1.6;
    var sgStrokeW = sg.strokeW || 2.65;

    var sunglassesMarkup =
      '<g id="dog-acc-sunglasses" style="display:none">' +
        '<g transform="translate(' + f1(sgRig.cx) + "," + f1(sgRig.cy) + ") rotate(" + f1(sgRig.rotDeg) + ')">' +
          // Short tapered warm-espresso temple arm tucking cleanly to ear-root fur edge (zero overhang!)
          '<path d="M' + f1(templeStartX) + "," + f1(templeStartY) +
            " Q" + f1(templeCtrlX) + "," + f1(templeCtrlY) +
            " " + f1(templeEndX) + "," + f1(templeEndY) +
            '" fill="none" stroke="' + ink + '" stroke-width="' + f1(sgStrokeW * 1.05) + '" stroke-linecap="round" />' +
          '<path d="M' + f1(templeStartX) + "," + f1(templeStartY) +
            " Q" + f1(templeCtrlX) + "," + f1(templeCtrlY) +
            " " + f1(templeEndX) + "," + f1(templeEndY) +
            '" fill="none" stroke="#6E4C35" stroke-width="0.95" stroke-linecap="round" opacity="0.72" />' +
          // Sleek low-profile metallic gold bridge resting gently across nose bridge
          '<path d="M' + f1(bridgeL) + "," + f1(bV) +
            " Q" + f1(bridgeMid) + "," + f1(bV - 2.1) +
            " " + f1(bridgeR) + "," + f1(bV) +
            '" fill="none" stroke="' + ink + '" stroke-width="3.6" stroke-linecap="round" />' +
          '<path d="M' + f1(bridgeL) + "," + f1(bV) +
            " Q" + f1(bridgeMid) + "," + f1(bV - 2.1) +
            " " + f1(bridgeR) + "," + f1(bV) +
            '" fill="none" stroke="#F0C26E" stroke-width="1.75" stroke-linecap="round" />' +
          // Far right lens (3/4 perspective-matched slightly narrower oval)
          '<ellipse cx="' + f1(rU) + '" cy="0" rx="' + f1(rRx) + '" ry="' + f1(rRy) + '" fill="url(#' + ids.sgLensGrad + ')" stroke="' + ink + '" stroke-width="' + f1(sgStrokeW) + '" />' +
          '<ellipse cx="' + f1(rU) + '" cy="0" rx="' + f1(rRx - 1.3) + '" ry="' + f1(rRy - 1.3) + '" fill="none" stroke="#7A563E" stroke-width="0.95" opacity="0.65" />' +
          // Right lens crisp warm-white diagonal reflection streaks
          '<path d="M' + f1(rU - rRx * 0.44) + "," + f1(-rRy * 0.54) +
            " L" + f1(rU - rRx * 0.08) + "," + f1(-rRy * 0.62) +
            " L" + f1(rU - rRx * 0.48) + "," + f1(rRy * 0.22) +
            " L" + f1(rU - rRx * 0.62) + "," + f1(-rRy * 0.02) + ' Z" fill="#FFFDF8" opacity="0.36" />' +
          '<line x1="' + f1(rU + rRx * 0.16) + '" y1="' + f1(-rRy * 0.50) + '" x2="' + f1(rU - rRx * 0.16) + '" y2="' + f1(rRy * 0.36) + '" stroke="#FFFDF8" stroke-width="1.25" stroke-linecap="round" opacity="0.24" />' +
          // Near left lens (generous cool-cute round frame wrapping 1.28x eye comfortably)
          '<ellipse cx="' + f1(lU) + '" cy="0" rx="' + f1(lRx) + '" ry="' + f1(lRy) + '" fill="url(#' + ids.sgLensGrad + ')" stroke="' + ink + '" stroke-width="' + f1(sgStrokeW + 0.15) + '" />' +
          '<ellipse cx="' + f1(lU) + '" cy="0" rx="' + f1(lRx - 1.4) + '" ry="' + f1(lRy - 1.4) + '" fill="none" stroke="#825D44" stroke-width="1.0" opacity="0.70" />' +
          // Left lens glossy diagonal reflection + secondary thin gleam
          '<path d="M' + f1(lU - lRx * 0.46) + "," + f1(-lRy * 0.56) +
            " L" + f1(lU - lRx * 0.06) + "," + f1(-lRy * 0.64) +
            " L" + f1(lU - lRx * 0.50) + "," + f1(lRy * 0.24) +
            " L" + f1(lU - lRx * 0.64) + "," + f1(0.0) + ' Z" fill="#FFFDF8" opacity="0.40" />' +
          '<line x1="' + f1(lU + lRx * 0.14) + '" y1="' + f1(-lRy * 0.52) + '" x2="' + f1(lU - lRx * 0.20) + '" y2="' + f1(lRy * 0.40) + '" stroke="#FFFDF8" stroke-width="1.35" stroke-linecap="round" opacity="0.26" />' +
          // Tiny gold hinge rivet on outer left temple
          '<circle cx="' + f1(lU - lRx * 0.84) + '" cy="' + f1(-lRy * 0.14) + '" r="1.5" fill="#F2C977" stroke="' + ink + '" stroke-width="0.75" />' +
        "</g>" +
      "</g>";

    // 2) Warm Coral-Cream Ribbon Bowtie (soft hand-drawn plush loops centered on front throat)
    var bowtieMarkup =
      '<g id="dog-acc-bowtie" style="display:none">' +
        '<g transform="translate(' + f1(bt.x) + "," + f1(bt.y) + ") rotate(" + f1(bt.rotDeg) + ") scale(" + f1(bt.scale) + ')">' +
          // Soft contact shadow on chest fur
          '<ellipse cx="0" cy="4.2" rx="20.5" ry="6.4" fill="' + ink + '" opacity="0.16" />' +
          // Little draped ribbon tails behind the bow
          '<path d="M-3.5,3.5 L-11.5,16.5 L-4.5,14.2 L-1.2,17.8 L1.5,5.0 Z" fill="url(#' + ids.bowGradDark + ')" stroke="' + ink + '" stroke-width="2.1" stroke-linejoin="round" />' +
          '<path d="M3.5,3.5 L12.0,15.8 L5.2,13.8 L2.0,17.5 L-1.0,5.0 Z" fill="url(#' + ids.bowGradDark + ')" stroke="' + ink + '" stroke-width="2.1" stroke-linejoin="round" />' +
          // Left puffy ribbon wing
          '<path d="M-3.2,-2.2 C-11.5,-13.0 -23.5,-10.8 -22.2,0.4 C-21.0,11.2 -10.0,12.2 -3.2,2.8 Z" fill="url(#' + ids.bowGrad + ')" stroke="' + ink + '" stroke-width="2.35" stroke-linejoin="round" />' +
          // Right puffy ribbon wing
          '<path d="M3.2,-2.2 C11.5,-12.5 22.8,-10.2 21.8,0.4 C20.8,10.8 10.2,11.8 3.2,2.8 Z" fill="url(#' + ids.bowGrad + ')" stroke="' + ink + '" stroke-width="2.35" stroke-linejoin="round" />' +
          // Subtle inner fold creases & cream satin highlights
          '<path d="M-5.5,-0.5 Q-12.5,-2.5 -16.8,-3.5 M-5.5,1.6 Q-12.2,3.4 -16.2,4.4" fill="none" stroke="' + ink + '" stroke-width="1.35" stroke-linecap="round" opacity="0.58" />' +
          '<path d="M5.5,-0.5 Q12.2,-2.4 16.4,-3.3 M5.5,1.6 Q12.0,3.2 15.8,4.2" fill="none" stroke="' + ink + '" stroke-width="1.35" stroke-linecap="round" opacity="0.58" />' +
          '<path d="M-16.5,-6.2 Q-11.8,-7.6 -7.6,-4.4" fill="none" stroke="#FFF4EB" stroke-width="1.4" stroke-linecap="round" opacity="0.72" />' +
          '<path d="M16.0,-5.8 Q11.4,-7.2 7.4,-4.2" fill="none" stroke="#FFF4EB" stroke-width="1.4" stroke-linecap="round" opacity="0.72" />' +
          // Rounded central ribbon knot
          '<rect x="-5.4" y="-5.6" width="10.8" height="11.4" rx="4.2" fill="url(#' + ids.bowKnotGrad + ')" stroke="' + ink + '" stroke-width="2.3" />' +
          '<ellipse cx="-1.6" cy="-2.2" rx="1.8" ry="1.0" fill="#FFF7F0" opacity="0.65" />' +
        "</g>" +
      "</g>";

    // 3) Curved Crimson Leather Collar + Gold Ring & Round Pet ID Tag
    var th = cl.thickness || 8.6;
    var halfTh = th * 0.5;
    // Build smooth ribbon band along quadratic curve (p0 -> ctrl -> p1)
    var bandTopD =
      "M" + f1(cl.p0x) + "," + f1(cl.p0y - halfTh) +
      " Q" + f1(cl.cx) + "," + f1(cl.cy - halfTh) + " " + f1(cl.p1x) + "," + f1(cl.p1y - halfTh);
    var bandBotD =
      "M" + f1(cl.p0x) + "," + f1(cl.p0y + halfTh) +
      " Q" + f1(cl.cx) + "," + f1(cl.cy + halfTh) + " " + f1(cl.p1x) + "," + f1(cl.p1y + halfTh);
    var bandPolyD =
      "M" + f1(cl.p0x - 1.0) + "," + f1(cl.p0y - halfTh) +
      " Q" + f1(cl.cx) + "," + f1(cl.cy - halfTh) + " " + f1(cl.p1x + 1.0) + "," + f1(cl.p1y - halfTh) +
      " Q" + f1(cl.p1x + 3.6) + "," + f1(cl.p1y) + " " + f1(cl.p1x + 0.6) + "," + f1(cl.p1y + halfTh) +
      " Q" + f1(cl.cx) + "," + f1(cl.cy + halfTh) + " " + f1(cl.p0x - 0.6) + "," + f1(cl.p0y + halfTh) +
      " Q" + f1(cl.p0x - 3.6) + "," + f1(cl.p0y) + " " + f1(cl.p0x - 1.0) + "," + f1(cl.p0y - halfTh) + " Z";
    var hiArcD =
      "M" + f1(cl.p0x + 8) + "," + f1(cl.p0y - halfTh * 0.35) +
      " Q" + f1(cl.cx) + "," + f1(cl.cy - halfTh * 0.32) + " " + f1(cl.p1x - 8) + "," + f1(cl.p1y - halfTh * 0.35);
    var shadowArcD =
      "M" + f1(cl.p0x + 3) + "," + f1(cl.p0y + halfTh + 2.0) +
      " Q" + f1(cl.cx) + "," + f1(cl.cy + halfTh + 2.4) + " " + f1(cl.p1x - 3) + "," + f1(cl.p1y + halfTh + 2.0);
    var tagR = cl.tagR || 6.4;
    var tagY = cl.tagY + tagR + 2.8;

    var collarMarkup =
      '<g id="dog-acc-collar" style="display:none">' +
        // Soft fur contact shadow beneath leather strap
        '<path d="' + shadowArcD + '" fill="none" stroke="' + ink + '" stroke-width="3.2" stroke-linecap="round" opacity="0.18" />' +
        // Crimson leather collar band
        '<path d="' + bandPolyD + '" fill="url(#' + ids.collarGrad + ')" stroke="' + ink + '" stroke-width="2.35" stroke-linejoin="round" />' +
        // Warm satin leather highlight + subtle stitching line
        '<path d="' + hiArcD + '" fill="none" stroke="#FF9B8E" stroke-width="1.35" stroke-linecap="round" opacity="0.58" />' +
        '<path d="' + bandTopD + '" fill="none" stroke="' + ink + '" stroke-width="0.6" opacity="0.22" />' +
        '<path d="' + bandBotD + '" fill="none" stroke="' + ink + '" stroke-width="0.6" opacity="0.22" />' +
        // Brass D-ring & gleaming round gold pet ID medallion
        '<g id="dog-acc-collar-tag">' +
          '<circle cx="' + f1(cl.tagX) + '" cy="' + f1(cl.tagY + 1.2) + '" r="3.2" fill="none" stroke="' + ink + '" stroke-width="2.6" />' +
          '<circle cx="' + f1(cl.tagX) + '" cy="' + f1(cl.tagY + 1.2) + '" r="3.2" fill="none" stroke="#F4CB73" stroke-width="1.4" />' +
          '<circle cx="' + f1(cl.tagX) + '" cy="' + f1(tagY) + '" r="' + f1(tagR) + '" fill="url(#' + ids.goldTagGrad + ')" stroke="' + ink + '" stroke-width="2.15" />' +
          '<circle cx="' + f1(cl.tagX) + '" cy="' + f1(tagY) + '" r="' + f1(tagR - 2.1) + '" fill="none" stroke="#B88224" stroke-width="0.75" opacity="0.65" />' +
          '<ellipse cx="' + f1(cl.tagX - tagR * 0.30) + '" cy="' + f1(tagY - tagR * 0.30) + '" rx="' + f1(tagR * 0.28) + '" ry="' + f1(tagR * 0.16) + '" transform="rotate(-30 ' + f1(cl.tagX - tagR * 0.30) + " " + f1(tagY - tagR * 0.30) + ')" fill="#FFFDF4" opacity="0.88" />' +
          // Tiny embossed paw-dot in tag center
          '<circle cx="' + f1(cl.tagX) + '" cy="' + f1(tagY + 0.8) + '" r="1.45" fill="#9E6A1A" opacity="0.72" />' +
        "</g>" +
      "</g>";

    // 4) Soft Warm-Pink Cheek Blush (for Head-Pat & Fast Typing Excited mood)
    var blushMarkup =
      '<g id="dog-mood-blush" opacity="0" style="display:none">' +
        '<ellipse cx="' + f1(bl.lx) + '" cy="' + f1(bl.ly) + '" rx="' + f1(bl.lrx) + '" ry="' + f1(bl.lry) +
          '" transform="rotate(' + f1(bl.rotDeg) + " " + f1(bl.lx) + " " + f1(bl.ly) + ')" fill="url(#' + ids.blushGrad + ')" />' +
        '<ellipse cx="' + f1(bl.rx) + '" cy="' + f1(bl.ry) + '" rx="' + f1(bl.rrx) + '" ry="' + f1(bl.rry) +
          '" transform="rotate(' + f1(bl.rotDeg) + " " + f1(bl.rx) + " " + f1(bl.ry) + ')" fill="url(#' + ids.blushGrad + ')" />' +
      "</g>";

    // 5) Head-Pat Gentle Twinkling Sparkle Particles (4-point cute stars around crown)
    function star4Path(rOut, rIn) {
      return (
        "M0," + f1(-rOut) +
        " Q" + f1(rIn * 0.5) + "," + f1(-rIn * 0.5) + " " + f1(rOut) + ",0" +
        " Q" + f1(rIn * 0.5) + "," + f1(rIn * 0.5) + " 0," + f1(rOut) +
        " Q" + f1(-rIn * 0.5) + "," + f1(rIn * 0.5) + " " + f1(-rOut) + ",0" +
        " Q" + f1(-rIn * 0.5) + "," + f1(-rIn * 0.5) + " 0," + f1(-rOut) + " Z"
      );
    }

    var sparklesMarkup =
      '<g id="dog-mood-sparkles" opacity="0" style="display:none">' +
        '<g id="dog-mood-sparkle-0" opacity="0"><path d="' + star4Path(8.6, 2.4) + '" fill="#FFE07A" stroke="' + ink + '" stroke-width="1.35" stroke-linejoin="round" /></g>' +
        '<g id="dog-mood-sparkle-1" opacity="0"><path d="' + star4Path(6.8, 1.9) + '" fill="#FFF6C4" stroke="' + ink + '" stroke-width="1.25" stroke-linejoin="round" /></g>' +
        '<g id="dog-mood-sparkle-2" opacity="0"><path d="' + star4Path(7.6, 2.1) + '" fill="#FFB799" stroke="' + ink + '" stroke-width="1.30" stroke-linejoin="round" /></g>' +
        '<g id="dog-mood-sparkle-3" opacity="0"><path d="' + star4Path(6.2, 1.7) + '" fill="#FFE58F" stroke="' + ink + '" stroke-width="1.20" stroke-linejoin="round" /></g>' +
      "</g>";

    // 6) Fast-Typing Excited Cute Exterior Sparkles & Motion Rays (STRICTLY outside head/ear silhouette, zero `+` cross on crown!)
    var excitedSparksMarkup =
      '<g id="dog-mood-sparks" opacity="0" style="display:none">' +
        // Left-upper exterior delicate twin motion streaks
        '<g id="dog-mood-espark-0" opacity="0">' +
          '<path d="M-2,6 Q-6,-1 -8,-7 M5,1 Q3,-5 3,-10" fill="none" stroke="' + ink + '" stroke-width="3.6" stroke-linecap="round" />' +
          '<path d="M-2,6 Q-6,-1 -8,-7 M5,1 Q3,-5 3,-10" fill="none" stroke="#F8A643" stroke-width="2.1" stroke-linecap="round" />' +
          '<path d="M-2,6 Q-6,-1 -8,-7 M5,1 Q3,-5 3,-10" fill="none" stroke="#FFF0B8" stroke-width="0.85" stroke-linecap="round" />' +
        "</g>" +
        // Upper-right exterior soft golden 4-point star glint
        '<g id="dog-mood-espark-1" opacity="0">' +
          '<path d="' + star4Path(7.6, 2.0) + '" fill="#FFDA70" stroke="' + ink + '" stroke-width="1.35" stroke-linejoin="round" />' +
        "</g>" +
        // Right-outer smaller warm sparkle accent
        '<g id="dog-mood-espark-2" opacity="0">' +
          '<path d="' + star4Path(5.4, 1.5) + '" fill="#FFB88A" stroke="' + ink + '" stroke-width="1.20" stroke-linejoin="round" />' +
        "</g>" +
      "</g>";

    // 7) Cozy Nap Floating `z` / `Z` Glyphs (inner <g> supports counter-flip in horizontalFlip mode!)
    function napZSlot(idx, glyph, fontSize) {
      return (
        '<g id="dog-mood-nap-z-' + idx + '" opacity="0">' +
          '<g id="dog-mood-nap-z-flip-' + idx + '">' +
            '<text x="0" y="0" text-anchor="middle" dominant-baseline="central"' +
              ' font-family="-apple-system, BlinkMacSystemFont, \'SF Pro Rounded\', sans-serif"' +
              ' font-weight="900" font-size="' + fontSize + '"' +
              ' fill="#FFF8E8" stroke="' + ink + '" stroke-width="4.0" paint-order="stroke" stroke-linejoin="round">' +
              glyph +
            "</text>" +
          "</g>" +
        "</g>"
      );
    }

    var napZMarkup =
      '<g id="dog-mood-nap-z" opacity="0" style="display:none">' +
        napZSlot(0, "z", "17") +
        napZSlot(1, "Z", "22") +
        napZSlot(2, "Z", "26") +
      "</g>";

    var extraDefs = [
      '<linearGradient id="' + ids.sgLensGrad + '" x1="15%" y1="10%" x2="85%" y2="90%">' +
        '<stop offset="0%" stop-color="#4A3A32" stop-opacity="0.90" />' +
        '<stop offset="52%" stop-color="#2E221C" stop-opacity="0.92" />' +
        '<stop offset="100%" stop-color="#1E1510" stop-opacity="0.95" />' +
      "</linearGradient>",
      '<linearGradient id="' + ids.bowGrad + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
        '<stop offset="0%" stop-color="#FF9B82" />' +
        '<stop offset="55%" stop-color="#EE7459" />' +
        '<stop offset="100%" stop-color="#D4573E" />' +
      "</linearGradient>",
      '<linearGradient id="' + ids.bowGradDark + '" x1="0%" y1="0%" x2="0%" y2="100%">' +
        '<stop offset="0%" stop-color="#DF644B" />' +
        '<stop offset="100%" stop-color="#BC4831" />' +
      "</linearGradient>",
      '<linearGradient id="' + ids.bowKnotGrad + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
        '<stop offset="0%" stop-color="#FFA992" />' +
        '<stop offset="100%" stop-color="#DF644B" />' +
      "</linearGradient>",
      '<linearGradient id="' + ids.collarGrad + '" x1="0%" y1="0%" x2="0%" y2="100%">' +
        '<stop offset="0%" stop-color="#E55649" />' +
        '<stop offset="52%" stop-color="#C9392E" />' +
        '<stop offset="100%" stop-color="#9E261E" />' +
      "</linearGradient>",
      '<radialGradient id="' + ids.goldTagGrad + '" cx="35%" cy="30%" r="70%">' +
        '<stop offset="0%" stop-color="#FFF2B8" />' +
        '<stop offset="48%" stop-color="#F2C258" />' +
        '<stop offset="100%" stop-color="#C98D26" />' +
      "</radialGradient>",
      '<radialGradient id="' + ids.blushGrad + '" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="#FF7F8A" stop-opacity="0.90" />' +
        '<stop offset="56%" stop-color="#FF949D" stop-opacity="0.48" />' +
        '<stop offset="100%" stop-color="#FFAAB2" stop-opacity="0" />' +
      "</radialGradient>"
    ].join("");

    return {
      extraDefs: extraDefs,
      headMoodAndGlasses: blushMarkup + sunglassesMarkup + sparklesMarkup + excitedSparksMarkup + napZMarkup,
      neckAccessories: '<g id="dog-neck-acc">' + collarMarkup + bowtieMarkup + "</g>"
    };
  }

  function parseHexRgbFast(col, fb) {
    var s = typeof col === "string" ? col.trim() : "";
    if (s.charAt(0) === "#") {
      var h = s.slice(1);
      if (h.length === 3) {
        return [
          parseInt(h.charAt(0) + h.charAt(0), 16) || 0,
          parseInt(h.charAt(1) + h.charAt(1), 16) || 0,
          parseInt(h.charAt(2) + h.charAt(2), 16) || 0
        ];
      }
      if (h.length >= 6) {
        return [
          parseInt(h.slice(0, 2), 16) || 0,
          parseInt(h.slice(2, 4), 16) || 0,
          parseInt(h.slice(4, 6), 16) || 0
        ];
      }
    }
    var m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(s);
    if (m) return [Number(m[1]) || 0, Number(m[2]) || 0, Number(m[3]) || 0];
    return fb || [42, 34, 31];
  }

  function syncLipColorsInline(muzCfg, baseCols) {
    var tinter = global.PotePupZoneTinter || (global.PotePup && global.PotePup.ZoneTinter);
    if (tinter && typeof tinter.computeSyncedLipCoverColors === "function") {
      return tinter.computeSyncedLipCoverColors(muzCfg, baseCols);
    }
    if (!muzCfg || !muzCfg.style || muzCfg.style === "none" || muzCfg.syncLipCover === false) {
      return baseCols;
    }
    var op = Math.max(0, Math.min(1, typeof muzCfg.opacity === "number" ? muzCfg.opacity : 0.92));
    if (op <= 0.02) return baseCols;
    var mr = parseHexRgbFast(muzCfg.color, [42, 34, 31]);
    var w = Math.min(0.98, op * 0.96);
    return baseCols.map(function (bc, idx) {
      var br = parseHexRgbFast(bc, [254, 232, 203]);
      var sh = idx === 1 ? 1.04 : (idx === 2 ? 0.98 : 0.95);
      var r = Math.max(0, Math.min(255, Math.round(br[0] * (1 - w) + Math.min(255, mr[0] * sh) * w)));
      var g = Math.max(0, Math.min(255, Math.round(br[1] * (1 - w) + Math.min(255, mr[1] * sh) * w)));
      var b = Math.max(0, Math.min(255, Math.round(br[2] * (1 - w) + Math.min(255, mr[2] * sh) * w)));
      return "#" + (r < 16 ? "0" : "") + r.toString(16) + (g < 16 ? "0" : "") + g.toString(16) + (b < 16 ? "0" : "") + b.toString(16);
    });
  }

  /**
   * Build 2.5D Stereoscopic Parallax Muzzle + Brow Pips/Arches + Cheek Markings
   * Rendered strictly ABOVE head/core fur and strictly BELOW eyes, mouth/tongue, and nose!
   */
  function buildDiyFaceUnderlayMarkup(preset, pack, ids, diy) {
    if (!diy || diy.enabled === false) {
      return { defs: "", markup: "" };
    }
    var muz = diy.muzzle || { style: "none" };
    var brw = diy.brows || { style: "none" };
    var chk = diy.cheeks || { style: "none" };

    var hasMuzzle = muz.style && muz.style !== "none" && (muz.opacity === undefined || muz.opacity > 0.005);
    var hasBrows = brw.style && brw.style !== "none" && (brw.opacity === undefined || brw.opacity > 0.005);
    var hasCheeks = chk.style && chk.style !== "none" && (chk.opacity === undefined || chk.opacity > 0.005);
    if (!hasMuzzle && !hasBrows && !hasCheeks) {
      return { defs: "", markup: "" };
    }

    var anc = preset.anchors;
    var le = anc.leftEye;
    var re = anc.rightEye;
    var emx = (le.cx + re.cx) * 0.5;
    var emy = (le.cy + re.cy) * 0.5;
    var thRad = Math.atan2(re.cy - le.cy, re.cx - le.cx);
    var thDeg = (thRad * 180) / Math.PI;
    var ux = Math.cos(thRad);
    var uy = Math.sin(thRad);
    var vx = uy;
    var vy = -ux;

    var defs = [];
    // Exact pixel-accurate head alpha mask from core image so 2.5D parallax snout NEVER spills outside head contour!
    if (pack && pack.images && pack.images.core) {
      defs.push(
        '<mask id="' + ids.diyHeadMask + '" maskUnits="userSpaceOnUse" x="0" y="0" width="416" height="416" style="mask-type:alpha">' +
          '<image id="dog-diy-head-mask-img" href="' + pack.images.core + '" x="0" y="0" width="416" height="416" preserveAspectRatio="none" />' +
        "</mask>"
      );
    }

    var cheeksMarkup = "";
    if (hasCheeks) {
      var ns = global.PotePup || {};
      var cSpec = ns.getBreedCustomSpec ? ns.getBreedCustomSpec(preset.id) : null;
      var bl = cSpec && cSpec.blush ? cSpec.blush : {
        lx: le.cx - 14.5, ly: le.cy + 18.5, lrx: 10.5, lry: 5.8,
        rx: re.cx + 14.5, ry: re.cy + 18.0, rrx: 9.2, rry: 5.2,
        rotDeg: thDeg
      };
      var cSz = Math.max(0.2, Math.min(4.0, Number(chk.size) || 1.0));
      var cOp = Math.max(0, Math.min(1, chk.opacity !== undefined ? Number(chk.opacity) : 0.55));
      var cCol = chk.color || "#F29B9B";
      var cOffX = Number(chk.offsetX) || 0;
      var cOffY = Number(chk.offsetY) || 0;
      var isPatch = chk.style === "cheek_patch";

      defs.push(
        '<radialGradient id="' + ids.diyCheekGrad + '" cx="50%" cy="50%" r="50%">' +
          '<stop offset="0%" stop-color="' + cCol + '" stop-opacity="' + (isPatch ? "0.96" : "0.90") + '" />' +
          '<stop offset="' + (isPatch ? "68%" : "52%") + '" stop-color="' + cCol + '" stop-opacity="' + (isPatch ? "0.84" : "0.46") + '" />' +
          '<stop offset="100%" stop-color="' + cCol + '" stop-opacity="0" />' +
        "</radialGradient>"
      );

      var lCx = bl.lx + cOffX, lCy = bl.ly + cOffY;
      var rCx = bl.rx + cOffX, rCy = bl.ry + cOffY;
      var lRx = bl.lrx * cSz * (isPatch ? 1.15 : 1.08);
      var lRy = bl.lry * cSz * (isPatch ? 1.24 : 1.10);
      var rRx = bl.rrx * cSz * (isPatch ? 1.12 : 1.05);
      var rRy = bl.rry * cSz * (isPatch ? 1.20 : 1.08);

      cheeksMarkup =
        '<g id="dog-diy-cheeks" data-cheek-style="' + chk.style + '" opacity="' + cOp.toFixed(3) + '">' +
          '<ellipse cx="' + f1(lCx) + '" cy="' + f1(lCy) + '" rx="' + f1(lRx) + '" ry="' + f1(lRy) +
            '" transform="rotate(' + f1(bl.rotDeg) + " " + f1(lCx) + " " + f1(lCy) + ')" fill="url(#' + ids.diyCheekGrad + ')" />' +
          '<ellipse cx="' + f1(rCx) + '" cy="' + f1(rCy) + '" rx="' + f1(rRx) + '" ry="' + f1(rRy) +
            '" transform="rotate(' + f1(bl.rotDeg) + " " + f1(rCx) + " " + f1(rCy) + ')" fill="url(#' + ids.diyCheekGrad + ')" />' +
        "</g>";
    }

    var muzzleDiyMarkup = "";
    if (hasMuzzle) {
      var ma = anc.muzzleAnchor || { x: 303.6, y: 86.8 };
      var maY = ma.y !== undefined ? ma.y : (ma.cy || 86.8);
      var mg = pack.mouth || { mx: ma.x - 6, my: maY + 24 };
      var mCol = muz.color || "#2A221F";
      var bCol = muz.bridgeColor || "#463933";
      var mOp = Math.max(0, Math.min(1, muz.opacity !== undefined ? Number(muz.opacity) : 0.92));
      var mRx = Math.max(4, Math.min(160, Number(muz.rx) || 28));
      var mRy = Math.max(4, Math.min(160, Number(muz.ry) || 22));
      var mOffX = Number(muz.offsetX) || 0;
      var mOffY = muz.offsetY !== undefined ? Number(muz.offsetY) : 4;
      var feather = Math.max(0.02, Math.min(0.98, muz.feather !== undefined ? Number(muz.feather) : 0.45));
      var par = Math.max(0, Math.min(3.0, muz.parallax !== undefined ? Number(muz.parallax) : 1.18));

      // Anchor 3D snout mass using exact 1:1 Workshop calibration handle formula (noseGeom + mouth midpoint)
      var ng = (anc && anc.noseGeom) || pack.noseGeom || { cx: ma.x, cy: maY };
      var snoutCx = ng.cx * 0.52 + mg.mx * 0.48 + mOffX;
      var snoutCy = ng.cy * 0.48 + mg.my * 0.52 - 2.5 + mOffY;
      var snoutRot = thDeg * 0.52;
      var coreStop = Math.round(Math.max(12, Math.min(86, (1.0 - feather * 0.82) * (muz.style === "snout_patch" ? 84 : 68))));
      var midStop = Math.round(coreStop + (100 - coreStop) * 0.54);

      defs.push(
        '<radialGradient id="' + ids.diyMuzzleGrad + '" cx="52%" cy="46%" r="50%" fx="56%" fy="40%">' +
          '<stop offset="0%" stop-color="' + mCol + '" stop-opacity="1" />' +
          '<stop offset="' + coreStop + '%" stop-color="' + mCol + '" stop-opacity="' + (muz.style === "snout_patch" ? "0.95" : "0.88") + '" />' +
          '<stop offset="' + midStop + '%" stop-color="' + mCol + '" stop-opacity="0.46" />' +
          '<stop offset="100%" stop-color="' + mCol + '" stop-opacity="0" />' +
        "</radialGradient>",
        '<radialGradient id="' + ids.diyBridgeGrad + '" cx="48%" cy="42%" r="50%">' +
          '<stop offset="0%" stop-color="' + bCol + '" stop-opacity="0.82" />' +
          '<stop offset="56%" stop-color="' + bCol + '" stop-opacity="0.36" />' +
          '<stop offset="100%" stop-color="' + bCol + '" stop-opacity="0" />' +
        "</radialGradient>"
      );

      // Dorsal nasal bridge vector from eye-midpoint down toward snout tip
      var brMidX = emx * 0.46 + snoutCx * 0.54;
      var brMidY = emy * 0.46 + (snoutCy - mRy * 0.25) * 0.54;
      var brAng = (Math.atan2(snoutCy - emy, snoutCx - emx) * 180) / Math.PI - 90;
      var brLen = Math.max(12, Math.hypot(snoutCx - emx, snoutCy - emy) * (muz.style === "bridge_mask" ? 0.92 : 0.62));
      var brRx = mRx * (muz.style === "bridge_mask" ? 0.58 : 0.42);

      var bridgeMaskExtra = "";
      if (muz.style === "bridge_mask") {
        defs.push(
          '<radialGradient id="' + ids.diyBridgeMaskGrad + '" cx="50%" cy="54%" r="50%">' +
            '<stop offset="0%" stop-color="' + mCol + '" stop-opacity="0.92" />' +
            '<stop offset="58%" stop-color="' + mCol + '" stop-opacity="0.54" />' +
            '<stop offset="100%" stop-color="' + mCol + '" stop-opacity="0" />' +
          "</radialGradient>"
        );
        bridgeMaskExtra =
          '<ellipse cx="' + f1(brMidX) + '" cy="' + f1(brMidY) + '" rx="' + f1(brRx * 1.24) + '" ry="' + f1(brLen * 0.72) +
            '" transform="rotate(' + f1(brAng) + " " + f1(brMidX) + " " + f1(brMidY) + ')" fill="url(#' + ids.diyBridgeMaskGrad + ')" />';
      }

      // Sculpted 2.5D snout mass + chin/jowl fullness + dorsal 3D bridge highlight
      var effRx = mRx * (muz.style === "snout_patch" ? 1.04 : 1.16);
      var effRy = mRy * (muz.style === "snout_patch" ? 1.04 : 1.14);

      muzzleDiyMarkup =
        '<g id="dog-diy-muzzle" data-muzzle-style="' + muz.style + '" data-muzzle-parallax="' + par.toFixed(3) + '" opacity="' + mOp.toFixed(3) + '">' +
          bridgeMaskExtra +
          '<ellipse id="dog-diy-muzzle-main" cx="' + f1(snoutCx) + '" cy="' + f1(snoutCy) + '" rx="' + f1(effRx) + '" ry="' + f1(effRy) +
            '" transform="rotate(' + f1(snoutRot) + " " + f1(snoutCx) + " " + f1(snoutCy) + ')" fill="url(#' + ids.diyMuzzleGrad + ')" />' +
          // Dorsal 3D snout bridge volume highlight (shifts slightly faster in engine for stereoscopic depth!)
          '<g id="dog-diy-muzzle-bridge">' +
            '<ellipse cx="' + f1(snoutCx - effRx * 0.08) + '" cy="' + f1(snoutCy - effRy * 0.30) + '" rx="' + f1(brRx) + '" ry="' + f1(effRy * 0.56) +
              '" transform="rotate(' + f1(brAng) + " " + f1(snoutCx - effRx * 0.08) + " " + f1(snoutCy - effRy * 0.30) + ')" fill="url(#' + ids.diyBridgeGrad + ')" />' +
          "</g>" +
        "</g>";
    }

    var browsMarkup = "";
    if (hasBrows) {
      var bCol2 = brw.color || "#E8B474";
      var bSz = Math.max(0.2, Math.min(4.0, Number(brw.size) || 1.0));
      var bOp = Math.max(0, Math.min(1, brw.opacity !== undefined ? Number(brw.opacity) : 0.92));
      var bOffX = Number(brw.offsetX) || 0;
      var bOffY = Number(brw.offsetY) || 0;

      // Place four-eye tan brow pips / arches in eye-axis orthonormal basis just above inner-upper brow ridges
      var lLift = Math.max(8.8, le.ry * 1.48) + 2.6 * bSz;
      var rLift = Math.max(8.2, re.ry * 1.45) + 2.3 * bSz;
      var lInward = 3.2;
      var rInward = -2.8;

      var lbX = le.cx + lInward * ux + lLift * vx + bOffX;
      var lbY = le.cy + lInward * uy + lLift * vy + bOffY;
      var rbX = re.cx + rInward * ux + rLift * vx + bOffX;
      var rbY = re.cy + rInward * uy + rLift * vy + bOffY;

      defs.push(
        '<radialGradient id="' + ids.diyBrowGrad + '" cx="46%" cy="44%" r="54%">' +
          '<stop offset="0%" stop-color="' + bCol2 + '" stop-opacity="1" />' +
          '<stop offset="72%" stop-color="' + bCol2 + '" stop-opacity="0.92" />' +
          '<stop offset="100%" stop-color="' + bCol2 + '" stop-opacity="0.12" />' +
        "</radialGradient>"
      );

      if (brw.style === "arch_brows") {
        var buildArch = function (cx, cy, wHalf, hArch, tiltDeg) {
          return (
            '<path d="M' + f1(-wHalf) + "," + f1(hArch * 0.42) +
              " C" + f1(-wHalf * 0.55) + "," + f1(-hArch * 1.05) + " " + f1(wHalf * 0.52) + "," + f1(-hArch * 1.02) + " " + f1(wHalf) + "," + f1(hArch * 0.25) +
              " C" + f1(wHalf * 0.45) + "," + f1(-hArch * 0.22) + " " + f1(-wHalf * 0.45) + "," + f1(-hArch * 0.18) + " " + f1(-wHalf) + "," + f1(hArch * 0.42) + ' Z"' +
              ' transform="translate(' + f1(cx) + "," + f1(cy) + ") rotate(" + f1(tiltDeg) + ')" fill="url(#' + ids.diyBrowGrad + ')" />'
          );
        };
        browsMarkup =
          '<g id="dog-diy-brows" data-brow-style="arch_brows" opacity="' + bOp.toFixed(3) + '">' +
            buildArch(lbX - 1.5 * ux, lbY - 1.5 * uy, 8.6 * bSz, 4.4 * bSz, thDeg - 5) +
            buildArch(rbX + 1.2 * ux, rbY + 1.2 * uy, 7.5 * bSz, 4.0 * bSz, thDeg + 5) +
          "</g>";
      } else {
        // pip_dots: classic four-eye (四眼豆眉) plump tilted oval brow pips
        browsMarkup =
          '<g id="dog-diy-brows" data-brow-style="pip_dots" opacity="' + bOp.toFixed(3) + '">' +
            '<ellipse cx="' + f1(lbX) + '" cy="' + f1(lbY) + '" rx="' + f1(5.4 * bSz) + '" ry="' + f1(3.8 * bSz) +
              '" transform="rotate(' + f1(thDeg - 14) + " " + f1(lbX) + " " + f1(lbY) + ')" fill="url(#' + ids.diyBrowGrad + ')" />' +
            '<ellipse cx="' + f1(rbX) + '" cy="' + f1(rbY) + '" rx="' + f1(4.7 * bSz) + '" ry="' + f1(3.4 * bSz) +
              '" transform="rotate(' + f1(thDeg + 12) + " " + f1(rbX) + " " + f1(rbY) + ')" fill="url(#' + ids.diyBrowGrad + ')" />' +
          "</g>";
      }
    }

    var maskAttr = (pack && pack.images && pack.images.core) ? (' mask="url(#' + ids.diyHeadMask + ')"') : "";
    return {
      defs: defs.join(""),
      markup: '<g id="dog-diy-face"' + maskAttr + ">" + cheeksMarkup + muzzleDiyMarkup + browsMarkup + "</g>"
    };
  }

  function buildDogSvg(preset) {
    var assets = global.PotePup && global.PotePup.BREED_ASSETS;
    var pack = assets && assets[preset.id];
    if (!pack) {
      throw new Error("[PotePup] Missing BREED_ASSETS pack for breed: " + preset.id);
    }

    var pfx = "pp-" + preset.id + "-";
    var ids = {
      tongueGrad: pfx + "tongue-grad",
      lipCoverGrad: pfx + "lip-cover-grad",
      clipOral: pfx + "clip-oral",
      clipEyeLeft: pfx + "clip-eye-left",
      clipEyeRight: pfx + "clip-eye-right",
      almondIrisGradL: pfx + "almond-iris-grad-l",
      almondIrisGradR: pfx + "almond-iris-grad-r",
      nearMaskGrad: pfx + "near-mask-grad",
      nearSoftMask: pfx + "near-soft-mask",
      hpShellGrad: pfx + "hp-shell-grad",
      hpCushPadGrad: pfx + "hp-cush-pad-grad",
      hpMetalGrad: pfx + "hp-metal-grad",
      hpEarCushGrad: pfx + "hp-ear-cush-grad",
      hpCupWallGrad: pfx + "hp-cup-wall-grad",
      hpCupFaceGrad: pfx + "hp-cup-face-grad",
      hpMedallionGrad: pfx + "hp-medallion-grad",
      hpMicFoamGrad: pfx + "hp-mic-foam-grad",
      hpMetalGradBack: pfx + "hp-metal-grad-back",
      hpEarCushGradBack: pfx + "hp-ear-cush-grad-back",
      hpCupWallGradBack: pfx + "hp-cup-wall-grad-back",
      hpCupFaceGradBack: pfx + "hp-cup-face-grad-back",
      sgLensGrad: pfx + "sg-lens-grad",
      bowGrad: pfx + "bow-grad",
      bowGradDark: pfx + "bow-grad-dark",
      bowKnotGrad: pfx + "bow-knot-grad",
      collarGrad: pfx + "collar-grad",
      goldTagGrad: pfx + "gold-tag-grad",
      blushGrad: pfx + "blush-grad",
      diyHeadMask: pfx + "diy-head-mask",
      diyMuzzleGrad: pfx + "diy-muzzle-grad",
      diyBridgeGrad: pfx + "diy-bridge-grad",
      diyBridgeMaskGrad: pfx + "diy-bridge-mask-grad",
      diyBrowGrad: pfx + "diy-brow-grad",
      diyCheekGrad: pfx + "diy-cheek-grad",
      diySockGrad: pfx + "diy-sock-grad",
      diySockGradBack: pfx + "diy-sock-grad-back"
    };

    var tinter = global.PotePupZoneTinter || (global.PotePup && global.PotePup.ZoneTinter);
    var rawDiy = preset.diyZones || pack.diyZones || null;
    var diy = (tinter && rawDiy) ? tinter.normalizeDiyZones(rawDiy) : rawDiy;
    var diyActive = !!(diy && diy.enabled !== false);

    var pal = preset.palette;
    var ink = pack.ink || pal.ink;
    var mg = pack.mouth;
    var baseLc = mg.lipCoverColors || [pal.maskLight, pal.maskLight, pal.maskLight];
    var lc = diyActive && diy.muzzle ? syncLipColorsInline(diy.muzzle, baseLc) : baseLc;
    var nmByBreed = {
      golden:   [264, 300],
      samoyed:  [262, 298],
      husky:    [276, 306],
      malamute: [268, 304],
      shepherd: [274, 306]
    };
    var nm = nmByBreed[preset.id] || pack.nearMaskY || [264, 300];
    var legFill = pack.legPrimary || pal.legPrimary;
    var legShade = pack.legShade || pal.legShade;

    // Strict oral clipPath: top border follows exact upper lip curve so tongue root NEVER leaks above upper lip!
    var oralClipPath =
      "M" + f1(mg.lx - 1.5) + "," + f1(mg.ly - 0.5) +
      " Q" + f1(mg.mx) + "," + f1(mg.my - 0.4) + " " + f1(mg.rx) + "," + f1(mg.ry - 0.4) +
      " Q" + f1(mg.tipX - 2.2) + "," + f1(mg.tipY + 4.6) + " " + f1(mg.tipX + 1.0) + "," + f1(mg.tipY - 0.2) +
      " L" + f1(mg.tipX + 20.0) + "," + f1(mg.tipY - 0.2) +
      " L" + f1(mg.tipX + 20.0) + "," + f1(mg.my + 48.0) +
      " L" + f1(mg.lx - 4.0) + "," + f1(mg.my + 48.0) + " Z";

    var almondClipDefs = "";
    var activeEyeStyle = (preset.components && preset.components.eyeStyle) || preset.eyeStyle || "bean";
    if (activeEyeStyle === "almond") {
      var baseIrisColor =
        preset.irisColor ||
        (preset.components && preset.components.irisColor) ||
        (pal && pal.irisColor) ||
        "#6E3714";
      var diyEyesCfg = (diyActive && diy.eyes) ? diy.eyes : null;
      var lIrisCol = (diyEyesCfg && diyEyesCfg.leftColor) ? diyEyesCfg.leftColor : baseIrisColor;
      var rIrisCol = (diyEyesCfg && diyEyesCfg.rightColor) ? diyEyesCfg.rightColor : baseIrisColor;
      var lStops = deriveCanineIrisStops(lIrisCol);
      var rStops = deriveCanineIrisStops(rIrisCol);
      var buildIrisGradDef = function (gid, st) {
        return (
          '<radialGradient id="' + gid + '" cx="52%" cy="62%" r="56%" fx="54%" fy="68%">' +
            '<stop offset="0%" stop-color="' + st.crescent + '" />' +
            '<stop offset="38%" stop-color="' + st.crescent + '" />' +
            '<stop offset="68%" stop-color="' + st.mid + '" />' +
            '<stop offset="90%" stop-color="' + st.deep + '" />' +
            '<stop offset="100%" stop-color="' + st.limbal + '" />' +
          "</radialGradient>"
        );
      };
      var gL = buildCanineAlmondGeom("left", preset.anchors.leftEye);
      var gR = buildCanineAlmondGeom("right", preset.anchors.rightEye);
      almondClipDefs =
        buildIrisGradDef(ids.almondIrisGradL, lStops) +
        buildIrisGradDef(ids.almondIrisGradR, rStops) +
        '<clipPath id="' + ids.clipEyeLeft + '"><path d="' + gL.aperturePath + '" /></clipPath>' +
        '<clipPath id="' + ids.clipEyeRight + '"><path d="' + gR.aperturePath + '" /></clipPath>';
    } else if (activeEyeStyle === "almond_whale") {
      var buildAlmondClip = function (cid, e) {
        var cx = e.cx, cy = e.cy, rx = e.rx, ry = e.ry;
        var xL = cx - rx, xR = cx + rx;
        var d =
          "M" + f1(xL) + "," + f1(cy + ry * 0.14) +
          " C" + f1(cx - rx * 0.56) + "," + f1(cy - ry * 1.18) +
          " " + f1(cx + rx * 0.52) + "," + f1(cy - ry * 1.08) +
          " " + f1(xR) + "," + f1(cy + ry * 0.04) +
          " C" + f1(cx + rx * 0.52) + "," + f1(cy + ry * 0.88) +
          " " + f1(cx - rx * 0.42) + "," + f1(cy + ry * 0.96) +
          " " + f1(xL) + "," + f1(cy + ry * 0.14) + " Z";
        return '<clipPath id="' + cid + '"><path d="' + d + '" /></clipPath>';
      };
      almondClipDefs =
        buildAlmondClip(ids.clipEyeLeft, preset.anchors.leftEye) +
        buildAlmondClip(ids.clipEyeRight, preset.anchors.rightEye);
    }

    var hp = buildHeadphoneMarkup(preset, ids);
    var customParts = buildAccessoriesAndMoodMarkup(preset, ids);
    var diyFace = buildDiyFaceUnderlayMarkup(preset, pack, ids, diy);
    var sockCfg = (diyActive && diy.pawSocks) ? diy.pawSocks : null;
    var sockEnabled = !!(sockCfg && sockCfg.enabled);
    var sockColor = (sockCfg && sockCfg.color) || "#FFFDF9";
    var sockLen = (sockCfg && typeof sockCfg.length === "number") ? sockCfg.length : 0.34;
    var sockDisp = sockEnabled ? "" : ' style="display:none"';

    var frontDefs = [
      "<defs>",
      '<linearGradient id="' + ids.tongueGrad + '" x1="25%" y1="0%" x2="75%" y2="100%">' +
        '<stop offset="0%" stop-color="' + pal.tongueTop + '" />' +
        '<stop offset="100%" stop-color="' + pal.tongueBottom + '" />' +
      "</linearGradient>",
      '<linearGradient id="' + ids.lipCoverGrad + '" x1="0%" y1="50%" x2="100%" y2="50%">' +
        '<stop offset="0%" stop-color="' + lc[0] + '" />' +
        '<stop offset="55%" stop-color="' + lc[1] + '" />' +
        '<stop offset="100%" stop-color="' + lc[2] + '" />' +
      "</linearGradient>",
      hp.frontExtraDefs,
      customParts.extraDefs,
      diyFace.defs,
      '<linearGradient id="' + ids.diySockGrad + '" x1="15%" y1="0%" x2="55%" y2="100%">' +
        '<stop offset="0%" stop-color="' + sockColor + '" stop-opacity="0" />' +
        '<stop offset="22%" stop-color="' + sockColor + '" stop-opacity="0.72" />' +
        '<stop offset="40%" stop-color="' + sockColor + '" stop-opacity="0.96" />' +
        '<stop offset="100%" stop-color="' + sockColor + '" stop-opacity="0.98" />' +
      "</linearGradient>",
      '<clipPath id="' + ids.clipOral + '"><path d="' + oralClipPath + '" /></clipPath>',
      almondClipDefs,
      '<linearGradient id="' + ids.nearMaskGrad + '" x1="0" y1="' + nm[0] + '" x2="0" y2="' + nm[1] + '" gradientUnits="userSpaceOnUse">' +
        '<stop offset="0%" stop-color="#000000" />' +
        '<stop offset="32%" stop-color="#383838" />' +
        '<stop offset="72%" stop-color="#C8C8C8" />' +
        '<stop offset="100%" stop-color="#FFFFFF" />' +
      "</linearGradient>",
      '<mask id="' + ids.nearSoftMask + '">' +
        '<rect x="110" y="' + nm[0] + '" width="300" height="' + (nm[1] - nm[0] + 2) + '" fill="url(#' + ids.nearMaskGrad + ')" />' +
        '<rect x="110" y="' + nm[1] + '" width="300" height="230" fill="#FFFFFF" />' +
      "</mask>",
      "</defs>"
    ].join("");
    var legStrokeScale = (preset.proportions && preset.proportions.legStrokeScale) || 1.0;

    // =========================================================================
    // BACK SVG (#pet-dog-back, z-index 2, BEHIND core_body_head canvas)
    // L1: Independent Articulated Tail (deeply tucked behind closed rump!)
    // L2: Live Dynamic Connected Cubic-Bezier Far Front Leg (ZERO innerChestBridge!)
    // L2b: 2.5D Far Headphone Earcup (behind skull for erect-ear breeds & JRT!)
    // =========================================================================
    var sockBackDefs =
      "<defs>" +
        '<linearGradient id="' + ids.diySockGradBack + '" x1="10%" y1="0%" x2="72%" y2="100%">' +
          '<stop offset="0%" stop-color="' + sockColor + '" stop-opacity="0" />' +
          '<stop offset="22%" stop-color="' + sockColor + '" stop-opacity="0.70" />' +
          '<stop offset="42%" stop-color="' + sockColor + '" stop-opacity="0.95" />' +
          '<stop offset="100%" stop-color="' + sockColor + '" stop-opacity="0.97" />' +
        "</linearGradient>" +
      "</defs>";
    var tailMarkup = buildImagePart("dog-tail", pack.images.tail, pack.placements.tail);
    var farLegMarkup =
      '<g id="dog-far-leg-dyn" data-sock-enabled="' + (sockEnabled ? "1" : "0") + '" data-sock-len="' + sockLen.toFixed(3) + '">' +
        '<path id="far-leg-dyn-fill" fill="' + legFill + '" />' +
        '<path id="far-leg-dyn-shade" fill="' + legShade + '" opacity="0.46" />' +
        '<path id="far-leg-dyn-sock" fill="url(#' + ids.diySockGradBack + ')"' + sockDisp + " />" +
        '<path id="far-leg-dyn-stroke" fill="none" stroke="' + ink + '" stroke-width="' + f1(4.05 * legStrokeScale) + '" stroke-linecap="round" stroke-linejoin="round" />' +
        '<path id="far-leg-dyn-toes" fill="none" stroke="' + ink + '" stroke-width="' + f1(3.05 * legStrokeScale) + '" stroke-linecap="round" />' +
      "</g>";
    var backHeadMarkup = hp.farBack ? '<g id="dog-back-head">' + hp.farBack + "</g>" : '<g id="dog-back-head"></g>';

    var backMarkup = hp.backDefs + sockBackDefs + '<g id="dog-back-scale-group">' + backHeadMarkup + tailMarkup + farLegMarkup + "</g>";

    // =========================================================================
    // FRONT SVG (#pet-dog-svg, z-index 4, IN FRONT OF core_body_head canvas)
    // L4: Dynamic Connected Cubic-Bezier Near Front Leg (soft shoulder feather mask!)
    // L5: 2.5D Head Assembly (Spring Ears + Eyes + 4-Layer Muzzle + Retro Headphones & Notes)
    // =========================================================================
    var nearLegMarkup =
      '<g id="dog-near-leg-dyn" data-sock-enabled="' + (sockEnabled ? "1" : "0") + '" data-sock-len="' + sockLen.toFixed(3) + '">' +
        '<g mask="url(#' + ids.nearSoftMask + ')">' +
          '<path id="near-leg-dyn-fill" fill="' + legFill + '" />' +
          '<path id="near-leg-dyn-shade" fill="' + legShade + '" opacity="0.42" />' +
          '<path id="near-leg-dyn-sock" fill="url(#' + ids.diySockGrad + ')"' + sockDisp + " />" +
        "</g>" +
        '<path id="near-leg-dyn-stroke" fill="none" stroke="' + ink + '" stroke-width="' + f1(4.20 * legStrokeScale) + '" stroke-linecap="round" stroke-linejoin="round" />' +
        '<path id="near-leg-dyn-toes" fill="none" stroke="' + ink + '" stroke-width="' + f1(3.15 * legStrokeScale) + '" stroke-linecap="round" />' +
      "</g>";

    var leftEarMarkup = (pack.images.earLeft && pack.placements.earLeft)
      ? buildImagePart("dog-left-ear", pack.images.earLeft, pack.placements.earLeft)
      : "";
    var rightEarMarkup = (pack.images.earRight && pack.placements.earRight)
      ? buildImagePart("dog-right-ear", pack.images.earRight, pack.placements.earRight)
      : "";
    var eyesMarkup = '<g id="dog-eyes">' + buildLiveEyesMarkup(preset, ids, "dog-", diy) + "</g>";
    var muzzleMarkup = '<g id="dog-muzzle">' + buildLiveMuzzleMarkup(preset, pack, ids) + "</g>";

    var headMarkup =
      '<g id="dog-head">' +
        diyFace.markup +
        leftEarMarkup + rightEarMarkup +
        eyesMarkup + muzzleMarkup +
        customParts.headMoodAndGlasses +
        hp.farFront + hp.nearRod + hp.band + hp.near + hp.notes +
      "</g>";

    var frontMarkup = frontDefs + '<g id="dog-scale-group">' + nearLegMarkup + customParts.neckAccessories + headMarkup + "</g>";

    return {
      backMarkup: backMarkup,
      frontMarkup: frontMarkup,
      mouthGeom: mg,
      pack: pack
    };
  }

  global.PotePup = global.PotePup || {};
  global.PotePup.SvgBuilder = {
    buildDogSvg: buildDogSvg,
    buildLiveEyesMarkup: buildLiveEyesMarkup,
    buildHeadphoneMarkup: buildHeadphoneMarkup,
    buildImagePart: buildImagePart
  };
})(window);
