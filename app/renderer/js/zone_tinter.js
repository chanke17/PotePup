/* PotePup Offline Canvas 2D Ink-Preserving Multi-Zone Fur Tinter (window.PotePupZoneTinter)
 * - 100% offline Canvas 2D pipeline (zero external URLs, zero third-party deps)
 * - Preserves dark hand-drawn ink outlines (luminance + local edge contrast) & 100% alpha channel
 * - Preserves original watercolor shading contrast around median fur luminance (never flat paint-bucket)
 * - Feathered anatomical spatial masks for:
 *     core: crown, faceBase, backSaddle (with depth), chestBelly, hindLeg
 *     earLeft / earRight: earsOuter, earsInner
 *     tail: tailBase, tailTip (with ratio)
 * - Deterministic signature hash LRU caching for instant 60FPS repeat lookups
 */
(function (global) {
  "use strict";

  var DOG_SIZE = 416.0;
  var MAX_CACHE_ENTRIES = 64;

  var VALID_MUZZLE_STYLES = { none: true, soft_mask: true, snout_patch: true, bridge_mask: true };
  var VALID_BROW_STYLES = { none: true, pip_dots: true, arch_brows: true };
  var VALID_CHEEK_STYLES = { none: true, soft_blush: true, cheek_patch: true };

  var FUR_ZONE_KEYS = [
    "crown",
    "faceBase",
    "backSaddle",
    "chestBelly",
    "hindLeg",
    "earsOuter",
    "earsInner",
    "tailBase",
    "tailTip"
  ];

  var PART_ZONES = {
    core: ["faceBase", "chestBelly", "hindLeg", "backSaddle", "crown"],
    earLeft: ["earsOuter", "earsInner"],
    earRight: ["earsOuter", "earsInner"],
    ear: ["earsOuter", "earsInner"],
    tail: ["tailBase", "tailTip"]
  };

  var DEFAULT_DIY_ZONES = {
    enabled: true,
    furZonesBaked: false,
    muzzle: {
      style: "none",
      color: "#2A221F",
      bridgeColor: "#463933",
      opacity: 0.92,
      rx: 28,
      ry: 22,
      offsetX: 0,
      offsetY: 4,
      feather: 0.45,
      parallax: 1.18,
      syncLipCover: true
    },
    brows: {
      style: "none",
      color: "#E8B474",
      size: 1.0,
      offsetX: 0,
      offsetY: 0,
      opacity: 0.92
    },
    cheeks: {
      style: "none",
      color: "#F29B9B",
      size: 1.0,
      opacity: 0.55
    },
    eyes: {
      leftColor: null,
      rightColor: null
    },
    pawSocks: {
      enabled: false,
      color: "#FFFDF9",
      length: 0.34
    },
    furZones: {
      crown:      { enabled: false, color: "#3B302B", strength: 0.85 },
      faceBase:   { enabled: false, color: "#E5B37A", strength: 0.85 },
      backSaddle: { enabled: false, color: "#332925", strength: 0.90, depth: 0.52 },
      chestBelly: { enabled: false, color: "#ECC08B", strength: 0.85 },
      hindLeg:    { enabled: false, color: "#E4B278", strength: 0.85 },
      earsOuter:  { enabled: false, color: "#352B27", strength: 0.88 },
      earsInner:  { enabled: false, color: "#E6A98A", strength: 0.82 },
      tailBase:   { enabled: false, color: "#352B27", strength: 0.88 },
      tailTip:    { enabled: false, color: "#FFF9F0", strength: 0.88, ratio: 0.38 }
    }
  };

  var DEFAULT_ANCHORS = {
    leftEye: { cx: 268.5, cy: 74.4, rx: 6.75, ry: 6.85 },
    rightEye: { cx: 309.3, cy: 59.9, rx: 6.30, ry: 6.55 },
    muzzleAnchor: { x: 303.6, y: 86.8, cy: 86.8 },
    neckPivot: { x: 282.0, y: 144.0 },
    nearShoulder: { x: 258.0, y: 274.0 },
    farShoulder: { x: 298.0, y: 264.0 },
    tailPivot: { x: 102.0, y: 292.0 },
    bodyBase: { x: 206.0, y: 356.0 }
  };

  var _cacheOrder = [];
  var _cacheMap = {};
  var _cacheHits = 0;
  var _cacheMisses = 0;
  var _objIdCounter = 1;
  var _imgIds = typeof WeakMap === "function" ? new WeakMap() : null;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    if (Math.abs(edge1 - edge0) < 1e-6) return x >= edge1 ? 1.0 : 0.0;
    var t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  function isObj(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  function numOr(v, fb, lo, hi) {
    var n = typeof v === "number" && Number.isFinite(v) ? v : fb;
    return clamp(n, lo, hi);
  }

  function colorOr(v, fb, allowNull) {
    if (v === null && allowNull) return null;
    if (typeof v !== "string") return fb;
    var s = v.trim();
    if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s)) return s;
    if (/^rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+|1\.0+)\s*\)$/.test(s)) return s;
    return fb;
  }

  function parseColorRgb(col, fallback) {
    var s = typeof col === "string" ? col.trim() : "";
    if (s.charAt(0) === "#") {
      var hex = s.slice(1);
      if (hex.length === 3) {
        return [
          parseInt(hex.charAt(0) + hex.charAt(0), 16) || 0,
          parseInt(hex.charAt(1) + hex.charAt(1), 16) || 0,
          parseInt(hex.charAt(2) + hex.charAt(2), 16) || 0
        ];
      }
      if (hex.length >= 6) {
        return [
          parseInt(hex.slice(0, 2), 16) || 0,
          parseInt(hex.slice(2, 4), 16) || 0,
          parseInt(hex.slice(4, 6), 16) || 0
        ];
      }
    }
    var m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(s);
    if (m) {
      return [
        clamp(parseInt(m[1], 10) || 0, 0, 255),
        clamp(parseInt(m[2], 10) || 0, 0, 255),
        clamp(parseInt(m[3], 10) || 0, 0, 255)
      ];
    }
    return fallback ? parseColorRgb(fallback, null) : [220, 178, 128];
  }

  function rgbToHex(r, g, b) {
    var ri = clamp(Math.round(r), 0, 255);
    var gi = clamp(Math.round(g), 0, 255);
    var bi = clamp(Math.round(b), 0, 255);
    return (
      "#" +
      (ri < 16 ? "0" : "") + ri.toString(16) +
      (gi < 16 ? "0" : "") + gi.toString(16) +
      (bi < 16 ? "0" : "") + bi.toString(16)
    ).toUpperCase();
  }

  function normalizeDiyZones(raw) {
    if (!isObj(raw)) return null;
    var dm = DEFAULT_DIY_ZONES.muzzle;
    var db = DEFAULT_DIY_ZONES.brows;
    var dc = DEFAULT_DIY_ZONES.cheeks;
    var dp = DEFAULT_DIY_ZONES.pawSocks;
    var df = DEFAULT_DIY_ZONES.furZones;

    var rm = isObj(raw.muzzle) ? raw.muzzle : {};
    var rb = isObj(raw.brows) ? raw.brows : {};
    var rc = isObj(raw.cheeks) ? raw.cheeks : {};
    var re = isObj(raw.eyes) ? raw.eyes : {};
    var rp = isObj(raw.pawSocks) ? raw.pawSocks : {};
    var rf = isObj(raw.furZones) ? raw.furZones : {};

    var muzStyle = typeof rm.style === "string" && VALID_MUZZLE_STYLES[rm.style] ? rm.style : dm.style;
    var browStyle = typeof rb.style === "string" && VALID_BROW_STYLES[rb.style] ? rb.style : db.style;
    var cheekStyle = typeof rc.style === "string" && VALID_CHEEK_STYLES[rc.style] ? rc.style : dc.style;

    var furOut = {};
    for (var i = 0; i < FUR_ZONE_KEYS.length; i++) {
      var zk = FUR_ZONE_KEYS[i];
      var defZ = df[zk];
      var srcZ = isObj(rf[zk]) ? rf[zk] : {};
      var zEntry = {
        enabled: typeof srcZ.enabled === "boolean" ? srcZ.enabled : defZ.enabled,
        color: colorOr(srcZ.color, defZ.color, false),
        strength: numOr(srcZ.strength, defZ.strength, 0.0, 1.0)
      };
      if (zk === "backSaddle") {
        zEntry.depth = numOr(srcZ.depth, defZ.depth, 0.0, 1.0);
      } else if (zk === "tailTip") {
        zEntry.ratio = numOr(srcZ.ratio, defZ.ratio, 0.0, 1.0);
      }
      furOut[zk] = zEntry;
    }

    return {
      enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
      furZonesBaked: raw.furZonesBaked === true,
      muzzle: {
        style: muzStyle,
        color: colorOr(rm.color, dm.color, false),
        bridgeColor: colorOr(rm.bridgeColor, dm.bridgeColor, true) || dm.bridgeColor,
        opacity: numOr(rm.opacity, dm.opacity, 0.0, 1.0),
        rx: numOr(rm.rx, dm.rx, 2.0, 160.0),
        ry: numOr(rm.ry, dm.ry, 2.0, 160.0),
        offsetX: numOr(rm.offsetX, dm.offsetX, -160.0, 160.0),
        offsetY: numOr(rm.offsetY, dm.offsetY, -160.0, 160.0),
        feather: numOr(rm.feather, dm.feather, 0.0, 1.0),
        parallax: numOr(rm.parallax, dm.parallax, 0.0, 3.0),
        syncLipCover: typeof rm.syncLipCover === "boolean" ? rm.syncLipCover : dm.syncLipCover
      },
      brows: {
        style: browStyle,
        color: colorOr(rb.color, db.color, false),
        size: numOr(rb.size, db.size, 0.2, 4.0),
        offsetX: numOr(rb.offsetX, db.offsetX, -120.0, 120.0),
        offsetY: numOr(rb.offsetY, db.offsetY, -120.0, 120.0),
        opacity: numOr(rb.opacity, db.opacity, 0.0, 1.0)
      },
      cheeks: {
        style: cheekStyle,
        color: colorOr(rc.color, dc.color, false),
        size: numOr(rc.size, dc.size, 0.2, 4.0),
        offsetX: numOr(rc.offsetX, 0, -120.0, 120.0),
        offsetY: numOr(rc.offsetY, 0, -120.0, 120.0),
        opacity: numOr(rc.opacity, dc.opacity, 0.0, 1.0)
      },
      eyes: {
        leftColor: colorOr(re.leftColor, null, true),
        rightColor: colorOr(re.rightColor, null, true)
      },
      pawSocks: {
        enabled: typeof rp.enabled === "boolean" ? rp.enabled : dp.enabled,
        color: colorOr(rp.color, dp.color, false),
        length: numOr(rp.length, dp.length, 0.0, 1.0)
      },
      furZones: furOut
    };
  }

  function cloneDefaultDiyZones() {
    return normalizeDiyZones(DEFAULT_DIY_ZONES);
  }

  function hasActiveFurZones(diyZones, partKind, ignoreBakedFlag) {
    if (!isObj(diyZones) || diyZones.enabled === false) return false;
    if (!ignoreBakedFlag && diyZones.furZonesBaked === true) return false;
    var fz = diyZones.furZones;
    if (!isObj(fz)) return false;

    var keys = partKind && PART_ZONES[partKind] ? PART_ZONES[partKind] : FUR_ZONE_KEYS;
    for (var i = 0; i < keys.length; i++) {
      var z = fz[keys[i]];
      if (isObj(z) && z.enabled === true && (z.strength === undefined || Number(z.strength) > 0.001)) {
        return true;
      }
    }
    return false;
  }

  function fnv1a(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 0x01000193) : ((h * 0x01000193) | 0);
    }
    return (h >>> 0).toString(16);
  }

  function fingerprintSource(srcOrImg) {
    if (typeof srcOrImg === "string") {
      var len = srcOrImg.length;
      if (len <= 192) return fnv1a(srcOrImg);
      var mid = len >> 1;
      var sample =
        len + ":" +
        srcOrImg.slice(0, 64) + ":" +
        srcOrImg.slice(mid - 32, mid + 32) + ":" +
        srcOrImg.slice(len - 64);
      return fnv1a(sample);
    }
    if (srcOrImg && typeof srcOrImg === "object") {
      if (typeof srcOrImg.src === "string" && srcOrImg.src.length > 0) {
        return fingerprintSource(srcOrImg.src);
      }
      if (_imgIds) {
        var id = _imgIds.get(srcOrImg);
        if (!id) {
          id = "obj_" + (_objIdCounter++);
          _imgIds.set(srcOrImg, id);
        }
        return id + "_" + (srcOrImg.width || 0) + "x" + (srcOrImg.height || 0);
      }
    }
    return "unknown";
  }

  function computeSignature(imgOrDataUrl, partKind, diyZones, anchors) {
    var norm = normalizeDiyZones(diyZones);
    var srcFp = fingerprintSource(imgOrDataUrl);
    var kind = partKind || "core";
    if (!norm || norm.enabled === false) {
      return kind + ":" + srcFp + ":raw";
    }
    var keys = PART_ZONES[kind] || FUR_ZONE_KEYS;
    var parts = [kind, srcFp];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var z = norm.furZones[k];
      if (z && z.enabled && z.strength > 0.001) {
        parts.push(
          k + "=" + z.color.toUpperCase() + "@" + z.strength.toFixed(3) +
          (z.depth !== undefined ? ("d" + z.depth.toFixed(3)) : "") +
          (z.ratio !== undefined ? ("r" + z.ratio.toFixed(3)) : "")
        );
      }
    }
    if (kind === "core" && isObj(anchors)) {
      var le = anchors.leftEye || DEFAULT_ANCHORS.leftEye;
      var re = anchors.rightEye || DEFAULT_ANCHORS.rightEye;
      var np = anchors.neckPivot || DEFAULT_ANCHORS.neckPivot;
      var ns = anchors.nearShoulder || DEFAULT_ANCHORS.nearShoulder;
      var tp = anchors.tailPivot || DEFAULT_ANCHORS.tailPivot;
      var bb = anchors.bodyBase || DEFAULT_ANCHORS.bodyBase;
      parts.push(
        "anc=" +
        Math.round(le.cx) + "," + Math.round(le.cy) + "," +
        Math.round(re.cx) + "," + Math.round(re.cy) + "," +
        Math.round(np.x) + "," + Math.round(np.y) + "," +
        Math.round(ns.x) + "," + Math.round(ns.y) + "," +
        Math.round(tp.x) + "," + Math.round(tp.y) + "," +
        Math.round(bb.x) + "," + Math.round(bb.y)
      );
    }
    return kind + ":" + fnv1a(parts.join("|"));
  }

  function cachePut(sig, entry) {
    if (_cacheMap[sig]) {
      _cacheMap[sig] = entry;
      var idx = _cacheOrder.indexOf(sig);
      if (idx !== -1) _cacheOrder.splice(idx, 1);
      _cacheOrder.push(sig);
      return;
    }
    if (_cacheOrder.length >= MAX_CACHE_ENTRIES) {
      var oldest = _cacheOrder.shift();
      if (oldest) delete _cacheMap[oldest];
    }
    _cacheOrder.push(sig);
    _cacheMap[sig] = entry;
  }

  function cacheGet(sig) {
    var hit = _cacheMap[sig];
    if (!hit) return null;
    _cacheHits++;
    var idx = _cacheOrder.indexOf(sig);
    if (idx !== -1 && idx !== _cacheOrder.length - 1) {
      _cacheOrder.splice(idx, 1);
      _cacheOrder.push(sig);
    }
    return hit;
  }

  function clearCache() {
    _cacheOrder.length = 0;
    _cacheMap = {};
  }

  function getCacheStats() {
    return {
      entries: _cacheOrder.length,
      hits: _cacheHits,
      misses: _cacheMisses
    };
  }

  function resolveAnchors(anchors) {
    var a = isObj(anchors) ? anchors : {};
    return {
      leftEye: isObj(a.leftEye) ? a.leftEye : DEFAULT_ANCHORS.leftEye,
      rightEye: isObj(a.rightEye) ? a.rightEye : DEFAULT_ANCHORS.rightEye,
      muzzleAnchor: isObj(a.muzzleAnchor) ? a.muzzleAnchor : DEFAULT_ANCHORS.muzzleAnchor,
      neckPivot: isObj(a.neckPivot) ? a.neckPivot : DEFAULT_ANCHORS.neckPivot,
      nearShoulder: isObj(a.nearShoulder) ? a.nearShoulder : DEFAULT_ANCHORS.nearShoulder,
      farShoulder: isObj(a.farShoulder) ? a.farShoulder : DEFAULT_ANCHORS.farShoulder,
      tailPivot: isObj(a.tailPivot) ? a.tailPivot : DEFAULT_ANCHORS.tailPivot,
      bodyBase: isObj(a.bodyBase) ? a.bodyBase : DEFAULT_ANCHORS.bodyBase
    };
  }

  /**
   * Modulate target zone RGB using original watercolor fur shading ratio around median fur luminance
   * so shadow folds, soft brush strokes, and highlights remain rich and volumetric (never flat!).
   */
  function applyWatercolorTint(r, g, b, lum, medLum, targetRgb, targetLum, blendWeight) {
    if (blendWeight <= 0.001) return [r, g, b];
    var ratio = lum / Math.max(0.18, medLum);
    var shade = clamp(Math.pow(ratio, 0.78), 0.46, 1.34);
    var tr = targetRgb[0];
    var tg = targetRgb[1];
    var tb = targetRgb[2];
    var nr, ng, nb;

    if (shade <= 1.0) {
      var darkMul = 0.30 + 0.70 * shade;
      nr = tr * darkMul;
      ng = tg * darkMul;
      nb = tb * darkMul;
    } else {
      var lift = Math.min(0.34, (shade - 1.0) * 0.86) * (0.42 + 0.58 * targetLum);
      nr = tr + (255.0 - tr) * lift;
      ng = tg + (255.0 - tg) * lift;
      nb = tb + (255.0 - tb) * lift;
    }

    var inv = 1.0 - blendWeight;
    return [
      r * inv + nr * blendWeight,
      g * inv + ng * blendWeight,
      b * inv + nb * blendWeight
    ];
  }

  /**
   * Core synchronous Canvas 2D multi-zone fur tinter.
   * Returns `{ canvas, dataUrl }` (lazily encoding `dataUrl` when requested).
   */
  function runCanvasZoneTint(sourceEl, partKind, normZones, anchors, ignoreBakedFlag) {
    var w = sourceEl.naturalWidth || sourceEl.videoWidth || sourceEl.width || 0;
    var h = sourceEl.naturalHeight || sourceEl.videoHeight || sourceEl.height || 0;
    if (!w || !h || typeof document === "undefined") {
      return null;
    }

    var canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(sourceEl, 0, 0, w, h);

    if (!normZones || !hasActiveFurZones(normZones, partKind, ignoreBakedFlag)) {
      return canvas;
    }

    var imgData = ctx.getImageData(0, 0, w, h);
    var data = imgData.data;
    var totalPx = w * h;
    var lumArr = new Float32Array(totalPx);
    var hist = new Uint32Array(256);
    var furSampleCount = 0;

    // Bounding box of non-transparent silhouette pixels (crucial for arbitrarily cropped ear/tail PNGs!)
    var minX = w, maxX = -1, minY = h, maxY = -1;

    for (var pIdx = 0, off = 0; pIdx < totalPx; pIdx++, off += 4) {
      var a = data[off + 3];
      if (a < 10) {
        lumArr[pIdx] = -1.0;
        continue;
      }
      var px = pIdx % w;
      var py = (pIdx / w) | 0;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;

      var lum = (0.299 * data[off] + 0.587 * data[off + 1] + 0.114 * data[off + 2]) / 255.0;
      lumArr[pIdx] = lum;
      if (a >= 165 && lum > 0.27) {
        var bin = clamp((lum * 255.0) | 0, 0, 255);
        hist[bin]++;
        furSampleCount++;
      }
    }

    if (maxX < minX || maxY < minY) {
      return canvas;
    }

    // Compute median fur luminance for contrast-preserving watercolor shading
    var medLum = 0.78;
    if (furSampleCount > 16) {
      var half = furSampleCount >> 1;
      var acc = 0;
      for (var hb = 0; hb < 256; hb++) {
        acc += hist[hb];
        if (acc >= half) {
          medLum = clamp(hb / 255.0, 0.36, 0.94);
          break;
        }
      }
    }

    var bboxW = Math.max(1.0, maxX - minX);
    var bboxH = Math.max(1.0, maxY - minY);
    var fz = normZones.furZones;
    var kind = partKind || "core";

    // Pre-parse active zone target colors & luminances
    var zoneSpecs = {};
    var activeKeys = PART_ZONES[kind] || FUR_ZONE_KEYS;
    for (var zi = 0; zi < activeKeys.length; zi++) {
      var zk = activeKeys[zi];
      var zc = fz[zk];
      if (zc && zc.enabled && zc.strength > 0.001) {
        var rgb = parseColorRgb(zc.color);
        zoneSpecs[zk] = {
          enabled: true,
          rgb: rgb,
          lum: (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255.0,
          strength: clamp(zc.strength, 0.0, 1.0),
          depth: zc.depth !== undefined ? clamp(zc.depth, 0.0, 1.0) : 0.52,
          ratio: zc.ratio !== undefined ? clamp(zc.ratio, 0.0, 1.0) : 0.38
        };
      }
    }

    // Precompute geometric basis for core / ear / tail
    var anc = resolveAnchors(anchors);
    var le = anc.leftEye;
    var re = anc.rightEye;
    var emx = (le.cx + re.cx) * 0.5;
    var emy = (le.cy + re.cy) * 0.5;
    var thEyes = Math.atan2(re.cy - le.cy, re.cx - le.cx);
    var eyeUx = Math.cos(thEyes);
    var eyeUy = Math.sin(thEyes);
    var eyeVx = eyeUy;
    var eyeVy = -eyeUx;

    var npX = anc.neckPivot.x;
    var npY = anc.neckPivot.y;
    var nsX = anc.nearShoulder.x;
    var nsY = anc.nearShoulder.y;
    var tpX = anc.tailPivot.x;
    var tpY = anc.tailPivot.y;
    var bbX = anc.bodyBase.x;
    var bbY = anc.bodyBase.y;

    // Dorsal spine vector from nape (npX - 30, npY + 4) to upper rump (tpX + 10, tpY - 12)
    var sp0X = npX - 30.0;
    var sp0Y = npY + 4.0;
    var sp1X = tpX + 10.0;
    var sp1Y = tpY - 12.0;
    var spDx = sp1X - sp0X;
    var spDy = sp1Y - sp0Y;
    var spLen = Math.hypot(spDx, spDy) || 1.0;
    // Ventral unit normal pointing down-right from dorsal spine toward chest/belly
    var ventNx = -spDy / spLen;
    var ventNy = spDx / spLen;
    if (ventNx < 0) {
      ventNx = -ventNx;
      ventNy = -ventNy;
    }

    // For tail: measure max root-to-tip distance across actual non-transparent pixels
    var tailRootX = minX + bboxW * 0.86;
    var tailRootY = minY + bboxH * 0.68;
    var tailMaxDist = Math.hypot(bboxW, bboxH) || 1.0;
    if (kind === "tail") {
      tailMaxDist = 1.0;
      for (var ty = minY; ty <= maxY; ty += 2) {
        var rowOff = ty * w;
        for (var tx = minX; tx <= maxX; tx += 2) {
          if (lumArr[rowOff + tx] >= 0.0) {
            var d = Math.hypot(tx - tailRootX, ty - tailRootY);
            if (d > tailMaxDist) tailMaxDist = d;
          }
        }
      }
    }

    // For ears: build a fast 4-stepchamfer interior distance estimate so earsOuter hugs the true ear rim
    // and earsInner stays nestled inside the ear hollow without spilling onto outer ink/fur!
    var earEdgeDist = null;
    var earMaxEdge = 1.0;
    if (kind === "earLeft" || kind === "earRight" || kind === "ear") {
      earEdgeDist = new Float32Array(totalPx);
      var INF = 1e6;
      for (var ei = 0; ei < totalPx; ei++) {
        earEdgeDist[ei] = data[ei * 4 + 3] >= 60 ? INF : 0.0;
      }
      for (var ey = minY; ey <= maxY; ey++) {
        var rBase = ey * w;
        for (var ex = minX; ex <= maxX; ex++) {
          var idx1 = rBase + ex;
          var cur = earEdgeDist[idx1];
          if (cur === 0.0) continue;
          if (ex > 0 && earEdgeDist[idx1 - 1] + 1.0 < cur) cur = earEdgeDist[idx1 - 1] + 1.0;
          if (ey > 0 && earEdgeDist[idx1 - w] + 1.0 < cur) cur = earEdgeDist[idx1 - w] + 1.0;
          if (ex > 0 && ey > 0 && earEdgeDist[idx1 - w - 1] + 1.414 < cur) cur = earEdgeDist[idx1 - w - 1] + 1.414;
          earEdgeDist[idx1] = cur;
        }
      }
      for (var ey2 = maxY; ey2 >= minY; ey2--) {
        var rBase2 = ey2 * w;
        for (var ex2 = maxX; ex2 >= minX; ex2--) {
          var idx2 = rBase2 + ex2;
          var cur2 = earEdgeDist[idx2];
          if (cur2 === 0.0) continue;
          if (ex2 + 1 < w && earEdgeDist[idx2 + 1] + 1.0 < cur2) cur2 = earEdgeDist[idx2 + 1] + 1.0;
          if (ey2 + 1 < h && earEdgeDist[idx2 + w] + 1.0 < cur2) cur2 = earEdgeDist[idx2 + w] + 1.0;
          if (ex2 + 1 < w && ey2 + 1 < h && earEdgeDist[idx2 + w + 1] + 1.414 < cur2) cur2 = earEdgeDist[idx2 + w + 1] + 1.414;
          earEdgeDist[idx2] = cur2;
          if (cur2 > earMaxEdge) earMaxEdge = cur2;
        }
      }
    }

    var invW416 = DOG_SIZE / w;
    var invH416 = DOG_SIZE / h;

    // Pixel-by-pixel ink-preserving multi-zone watercolor pass
    for (var y = minY; y <= maxY; y++) {
      var rowIdx = y * w;
      var ly = (y + 0.5) * invH416;

      for (var x = minX; x <= maxX; x++) {
        var p = rowIdx + x;
        var lumP = lumArr[p];
        if (lumP < 0.0) continue;

        var o = p * 4;
        var alpha = data[o + 3];
        if (alpha < 10) continue;

        // 1. Hand-drawn dark ink detection:
        //    - Dark ink outlines (lum <= 0.22) keep 100% original ink luminance & hue (furWeight = 0)
        //    - Smooth Hermite transition across [0.22, 0.33]; mid-tone fur folds (> 0.33) use watercolor shading ratio
        //      so dark charcoal saddles never retain light tan halo pixels!
        if (lumP <= 0.22) continue;
        var furWeight = smoothstep(0.22, 0.33, lumP);

        if (lumP < 0.33 && x > 1 && x + 2 < w && y > 1 && y + 2 < h) {
          var lL = lumArr[p - 2], lR = lumArr[p + 2], lU = lumArr[p - w * 2], lD = lumArr[p + w * 2];
          var nSum = 0.0, nCnt = 0;
          if (lL >= 0) { nSum += lL; nCnt++; }
          if (lR >= 0) { nSum += lR; nCnt++; }
          if (lU >= 0) { nSum += lU; nCnt++; }
          if (lD >= 0) { nSum += lD; nCnt++; }
          if (nCnt >= 3) {
            var localDrop = (nSum / nCnt) - lumP;
            if (localDrop > 0.10) {
              var edgePreserve = smoothstep(0.10, 0.22, localDrop);
              furWeight *= (1.0 - edgePreserve * 0.85);
            }
          }
        }
        if (furWeight <= 0.002) continue;

        var cr = data[o];
        var cg = data[o + 1];
        var cb = data[o + 2];

        if (kind === "core") {
          var lx = (x + 0.5) * invW416;

          // Eye-plane local coordinates (u along eyes, v upward normal toward crown)
          var dxEye = lx - emx;
          var dyEye = ly - emy;
          var uEye = dxEye * eyeUx + dyEye * eyeUy;
          var vEye = dxEye * eyeVx + dyEye * eyeVy;

          // Base Zone A: faceBase (head, cheeks, jowls above neck transition)
          if (zoneSpecs.faceBase) {
            var headYMask = 1.0 - smoothstep(npY - 6.0, npY + 26.0, ly);
            var headRad = Math.hypot((lx - (emx - 8.0)) / 86.0, (ly - (emy + 18.0)) / 80.0);
            var faceMask = headYMask * (1.0 - smoothstep(0.86, 1.18, headRad));
            if (faceMask > 0.002) {
              var rgbFB = applyWatercolorTint(
                cr, cg, cb, lumP, medLum,
                zoneSpecs.faceBase.rgb, zoneSpecs.faceBase.lum,
                faceMask * zoneSpecs.faceBase.strength * furWeight
              );
              cr = rgbFB[0]; cg = rgbFB[1]; cb = rgbFB[2];
            }
          }

          // Base Zone B: chestBelly (right/front throat, chest ruff & lower-right belly)
          if (zoneSpecs.chestBelly) {
            var belowHead = smoothstep(npY - 4.0, npY + 24.0, ly);
            var frontAxis = (lx - (bbX + 4.0)) * 0.84 + (ly - (npY + 62.0)) * 0.16;
            var chestFront = smoothstep(-16.0, 26.0, frontAxis);
            var notHindFoot = 1.0 - (1.0 - smoothstep(bbX - 18.0, bbX + 26.0, lx)) * smoothstep(nsY + 12.0, nsY + 42.0, ly);
            var chestMask = belowHead * chestFront * notHindFoot;
            if (chestMask > 0.002) {
              var rgbCB = applyWatercolorTint(
                cr, cg, cb, lumP, medLum,
                zoneSpecs.chestBelly.rgb, zoneSpecs.chestBelly.lum,
                chestMask * zoneSpecs.chestBelly.strength * furWeight
              );
              cr = rgbCB[0]; cg = rgbCB[1]; cb = rgbCB[2];
            }
          }

          // Base Zone C: hindLeg (lower-left folded haunch, thigh & hind paw)
          if (zoneSpecs.hindLeg) {
            var hxCenter = tpX * 0.42 + bbX * 0.58;
            var hyCenter = bbY - 32.0;
            var hEll = Math.hypot((lx - hxCenter) / 76.0, (ly - hyCenter) / 62.0);
            var hindLeft = 1.0 - smoothstep(bbX + 14.0, bbX + 46.0, lx);
            var hindLow = smoothstep(nsY - 22.0, nsY + 16.0, ly);
            var hindMask = hindLeft * hindLow * (1.0 - smoothstep(0.82, 1.18, hEll));
            if (hindMask > 0.002) {
              var rgbHL = applyWatercolorTint(
                cr, cg, cb, lumP, medLum,
                zoneSpecs.hindLeg.rgb, zoneSpecs.hindLeg.lum,
                hindMask * zoneSpecs.hindLeg.strength * furWeight
              );
              cr = rgbHL[0]; cg = rgbHL[1]; cb = rgbHL[2];
            }
          }

          // Overlay Zone D: backSaddle (upper-left dorsal back & nape saddle with adjustable depth)
          if (zoneSpecs.backSaddle) {
            var saddleDepthPx = 24.0 + zoneSpecs.backSaddle.depth * 114.0;
            var ventDist = (lx - sp0X) * ventNx + (ly - sp0Y) * ventNy;
            var belowCrown = smoothstep(npY - 12.0, npY + 16.0, ly);
            var aboveHindPaw = 1.0 - smoothstep(bbY - 58.0, bbY - 22.0, ly);
            var behindThroat = 1.0 - smoothstep(nsX - 2.0, nsX + 28.0, lx);
            var depthMask = 1.0 - smoothstep(saddleDepthPx - 22.0, saddleDepthPx + 18.0, ventDist);
            var saddleMask = belowCrown * aboveHindPaw * behindThroat * depthMask;
            if (saddleMask > 0.002) {
              var rgbBS = applyWatercolorTint(
                cr, cg, cb, lumP, medLum,
                zoneSpecs.backSaddle.rgb, zoneSpecs.backSaddle.lum,
                saddleMask * zoneSpecs.backSaddle.strength * furWeight
              );
              cr = rgbBS[0]; cg = rgbBS[1]; cb = rgbBS[2];
            }
          }

          // Overlay Zone E: crown (top skull/forehead cap reaching down to upper brow ridge so tan brow pips pop!)
          if (zoneSpecs.crown) {
            var aboveEyes = smoothstep(0.5, 14.5, vEye);
            var crownSpan = 1.0 - smoothstep(48.0, 74.0, Math.abs(uEye + 6.0));
            var aboveNeck = 1.0 - smoothstep(npY - 14.0, npY + 8.0, ly);
            var crownMask = aboveEyes * crownSpan * aboveNeck;
            if (crownMask > 0.002) {
              var rgbCr = applyWatercolorTint(
                cr, cg, cb, lumP, medLum,
                zoneSpecs.crown.rgb, zoneSpecs.crown.lum,
                crownMask * zoneSpecs.crown.strength * furWeight
              );
              cr = rgbCr[0]; cg = rgbCr[1]; cb = rgbCr[2];
            }
          }
        } else if (kind === "earLeft" || kind === "earRight" || kind === "ear") {
          var eu = (x - minX) / bboxW;
          var ev = (y - minY) / bboxH;
          var normRim = earEdgeDist ? clamp(earEdgeDist[p] / Math.max(6.0, earMaxEdge), 0.0, 1.0) : 0.5;
          var icx = kind === "earRight" ? 0.51 : 0.54;
          var icy = 0.56;
          var innerEll = Math.hypot((eu - icx) / 0.27, (ev - icy) / 0.31);
          var innerConcha = (1.0 - smoothstep(0.62, 1.08, innerEll)) * smoothstep(0.14, 0.42, normRim);

          if (zoneSpecs.earsOuter) {
            var outerHollow = zoneSpecs.earsInner ? (1.0 - innerConcha * 0.45) : (1.0 - innerConcha * 0.82);
            var outerMask = clamp(outerHollow, 0.0, 1.0);
            if (outerMask > 0.002) {
              var rgbEO = applyWatercolorTint(
                cr, cg, cb, lumP, medLum,
                zoneSpecs.earsOuter.rgb, zoneSpecs.earsOuter.lum,
                outerMask * zoneSpecs.earsOuter.strength * furWeight
              );
              cr = rgbEO[0]; cg = rgbEO[1]; cb = rgbEO[2];
            }
          }

          if (zoneSpecs.earsInner && innerConcha > 0.002) {
            var rgbEI = applyWatercolorTint(
              cr, cg, cb, lumP, medLum,
              zoneSpecs.earsInner.rgb, zoneSpecs.earsInner.lum,
              innerConcha * zoneSpecs.earsInner.strength * furWeight
            );
            cr = rgbEI[0]; cg = rgbEI[1]; cb = rgbEI[2];
          }
        } else if (kind === "tail") {
          var distFromRoot = clamp(Math.hypot(x - tailRootX, y - tailRootY) / tailMaxDist, 0.0, 1.0);
          var tipRatio = zoneSpecs.tailTip ? clamp(zoneSpecs.tailTip.ratio, 0.04, 0.96) : 0.38;
          var tipStart = 1.0 - tipRatio;
          var tipMask = smoothstep(Math.max(0.0, tipStart - 0.13), Math.min(0.99, tipStart + 0.13), distFromRoot);

          if (zoneSpecs.tailBase) {
            var baseMask = zoneSpecs.tailTip ? (1.0 - tipMask * 0.65) : 1.0;
            if (baseMask > 0.002) {
              var rgbTB = applyWatercolorTint(
                cr, cg, cb, lumP, medLum,
                zoneSpecs.tailBase.rgb, zoneSpecs.tailBase.lum,
                baseMask * zoneSpecs.tailBase.strength * furWeight
              );
              cr = rgbTB[0]; cg = rgbTB[1]; cb = rgbTB[2];
            }
          }

          if (zoneSpecs.tailTip && tipMask > 0.002) {
            var rgbTT = applyWatercolorTint(
              cr, cg, cb, lumP, medLum,
              zoneSpecs.tailTip.rgb, zoneSpecs.tailTip.lum,
              tipMask * zoneSpecs.tailTip.strength * furWeight
            );
            cr = rgbTT[0]; cg = rgbTT[1]; cb = rgbTT[2];
          }
        }

        data[o] = clamp(Math.round(cr), 0, 255);
        data[o + 1] = clamp(Math.round(cg), 0, 255);
        data[o + 2] = clamp(Math.round(cb), 0, 255);
        // Alpha data[o + 3] is preserved 100% unchanged!
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
  }

  /**
   * Synchronously tint a decoded HTMLImageElement / HTMLCanvasElement into an offscreen Canvas.
   * Uses signature-hash LRU cache to avoid redundant pixel passes.
   */
  function tintPartToCanvasSync(loadedImgOrCanvas, partKind, diyZones, anchors, options) {
    if (!loadedImgOrCanvas) return null;
    var ignoreBaked = !!(options && options.ignoreBakedFlag);
    var norm = normalizeDiyZones(diyZones);
    if (!norm || !hasActiveFurZones(norm, partKind, ignoreBaked)) {
      return loadedImgOrCanvas;
    }
    var sig = computeSignature(loadedImgOrCanvas, partKind, norm, anchors);
    var cached = cacheGet(sig);
    if (cached && cached.canvas) {
      return cached.canvas;
    }
    _cacheMisses++;
    var canvas = runCanvasZoneTint(loadedImgOrCanvas, partKind, norm, anchors, ignoreBaked);
    if (!canvas) return loadedImgOrCanvas;
    cachePut(sig, { canvas: canvas, dataUrl: cached ? cached.dataUrl : null });
    return canvas;
  }

  /**
   * Synchronously tint a decoded HTMLImageElement / HTMLCanvasElement and return a PNG data URL.
   */
  function tintPartImageSync(loadedImgOrCanvas, partKind, diyZones, anchors, options) {
    if (!loadedImgOrCanvas) return null;
    var ignoreBaked = !!(options && options.ignoreBakedFlag);
    var norm = normalizeDiyZones(diyZones);
    if (!norm || !hasActiveFurZones(norm, partKind, ignoreBaked)) {
      if (typeof loadedImgOrCanvas.src === "string" && loadedImgOrCanvas.src.indexOf("data:image/") === 0) {
        return loadedImgOrCanvas.src;
      }
      if (typeof loadedImgOrCanvas.toDataURL === "function") {
        return loadedImgOrCanvas.toDataURL("image/png");
      }
      return null;
    }
    var sig = computeSignature(loadedImgOrCanvas, partKind, norm, anchors);
    var cached = cacheGet(sig);
    if (cached && cached.dataUrl) {
      return cached.dataUrl;
    }
    _cacheMisses++;
    var canvas = (cached && cached.canvas) || runCanvasZoneTint(loadedImgOrCanvas, partKind, norm, anchors, ignoreBaked);
    if (!canvas || typeof canvas.toDataURL !== "function") return null;
    var dataUrl = canvas.toDataURL("image/png");
    cachePut(sig, { canvas: canvas, dataUrl: dataUrl });
    return dataUrl;
  }

  /**
   * Offline Canvas 2D ink-preserving multi-zone fur tinter.
   * Accepts either an HTMLImageElement / HTMLCanvasElement OR a base64 `data:image/...` string.
   * Returns a Promise resolving to a `data:image/png;base64,...` data URL (cached by signature hash).
   */
  function tintPartImage(imgOrDataUrl, partKind, diyZones, anchors, options) {
    if (!imgOrDataUrl) return Promise.resolve(imgOrDataUrl || null);
    var ignoreBaked = !!(options && options.ignoreBakedFlag);
    var norm = normalizeDiyZones(diyZones);

    if (!norm || !hasActiveFurZones(norm, partKind, ignoreBaked)) {
      if (typeof imgOrDataUrl === "string") return Promise.resolve(imgOrDataUrl);
      if (typeof imgOrDataUrl.src === "string" && imgOrDataUrl.src.length > 0) {
        return Promise.resolve(imgOrDataUrl.src);
      }
      if (typeof imgOrDataUrl.toDataURL === "function") {
        return Promise.resolve(imgOrDataUrl.toDataURL("image/png"));
      }
      return Promise.resolve(null);
    }

    var sig = computeSignature(imgOrDataUrl, partKind, norm, anchors);
    var cached = cacheGet(sig);
    if (cached && cached.dataUrl) {
      return Promise.resolve(cached.dataUrl);
    }

    if (typeof imgOrDataUrl !== "string") {
      if (imgOrDataUrl.complete !== false && (imgOrDataUrl.naturalWidth || imgOrDataUrl.width)) {
        return Promise.resolve(tintPartImageSync(imgOrDataUrl, partKind, norm, anchors, options));
      }
      return new Promise(function (resolve) {
        imgOrDataUrl.addEventListener("load", function () {
          resolve(tintPartImageSync(imgOrDataUrl, partKind, norm, anchors, options));
        }, { once: true });
        imgOrDataUrl.addEventListener("error", function () {
          resolve(imgOrDataUrl.src || null);
        }, { once: true });
      });
    }

    if (typeof Image !== "function") {
      return Promise.resolve(imgOrDataUrl);
    }

    return new Promise(function (resolve) {
      var img = new Image();
      img.decoding = "sync";
      img.onload = function () {
        _cacheMisses++;
        var canvas = runCanvasZoneTint(img, partKind, norm, anchors, ignoreBaked);
        if (!canvas) {
          resolve(imgOrDataUrl);
          return;
        }
        var outUrl = canvas.toDataURL("image/png");
        cachePut(sig, { canvas: canvas, dataUrl: outUrl });
        resolve(outUrl);
      };
      img.onerror = function () {
        resolve(imgOrDataUrl);
      };
      img.src = imgOrDataUrl;
    });
  }

  /**
   * Batch-tint a `{ core, tail, earLeft, earRight }` parts dictionary for a skin pack.
   * Skips already-baked packs automatically unless `options.ignoreBakedFlag === true`.
   */
  function tintSkinParts(partsMap, diyZones, anchors, options) {
    if (!isObj(partsMap)) return Promise.resolve(partsMap);
    var norm = normalizeDiyZones(diyZones);
    var ignoreBaked = !!(options && options.ignoreBakedFlag);
    if (!norm || !hasActiveFurZones(norm, null, ignoreBaked)) {
      return Promise.resolve(Object.assign({}, partsMap));
    }
    var keys = ["core", "tail", "earLeft", "earRight"];
    var out = Object.assign({}, partsMap);
    return Promise.all(
      keys.map(function (k) {
        if (!partsMap[k]) return Promise.resolve();
        return tintPartImage(partsMap[k], k, norm, anchors, options).then(function (tintedUrl) {
          if (tintedUrl) out[k] = tintedUrl;
        });
      })
    ).then(function () {
      return out;
    });
  }

  /**
   * Compute blended 3-stop upper-lip smile cover colors matching a 2.5D DIY muzzle color
   * so closed-mouth smiling over a dark/white muzzle NEVER exposes a mismatched rectangle.
   */
  function computeSyncedLipCoverColors(muzzleCfg, baseLipColors) {
    var base = Array.isArray(baseLipColors) && baseLipColors.length === 3
      ? baseLipColors
      : ["#FEE9CE", "#FEE8CB", "#FEE9CC"];
    if (!isObj(muzzleCfg) || !muzzleCfg.style || muzzleCfg.style === "none" || muzzleCfg.syncLipCover === false) {
      return base.slice();
    }
    var op = clamp(typeof muzzleCfg.opacity === "number" ? muzzleCfg.opacity : 0.92, 0.0, 1.0);
    if (op <= 0.02) return base.slice();
    var mRgb = parseColorRgb(muzzleCfg.color, "#2A221F");
    var blend = clamp(op * 0.96, 0.0, 0.98);
    var out = [];
    for (var i = 0; i < 3; i++) {
      var bRgb = parseColorRgb(base[i], "#FEE8CB");
      // Slight center-to-corner 3D snout contour shading so lip cover merges invisibly into radial muzzle
      var shade = i === 1 ? 1.04 : (i === 2 ? 0.98 : 0.95);
      var tr = clamp(mRgb[0] * shade, 0, 255);
      var tg = clamp(mRgb[1] * shade, 0, 255);
      var tb = clamp(mRgb[2] * shade, 0, 255);
      out.push(
        rgbToHex(
          bRgb[0] * (1.0 - blend) + tr * blend,
          bRgb[1] * (1.0 - blend) + tg * blend,
          bRgb[2] * (1.0 - blend) + tb * blend
        )
      );
    }
    return out;
  }

  var api = Object.freeze({
    DEFAULT_DIY_ZONES: DEFAULT_DIY_ZONES,
    FUR_ZONE_KEYS: Object.freeze(FUR_ZONE_KEYS.slice()),
    cloneDefaultDiyZones: cloneDefaultDiyZones,
    normalizeDiyZones: normalizeDiyZones,
    hasActiveFurZones: hasActiveFurZones,
    computeSignature: computeSignature,
    tintPartToCanvasSync: tintPartToCanvasSync,
    tintPartImageSync: tintPartImageSync,
    tintPartImage: tintPartImage,
    tintSkinParts: tintSkinParts,
    computeSyncedLipCoverColors: computeSyncedLipCoverColors,
    clearCache: clearCache,
    getCacheStats: getCacheStats
  });

  global.PotePupZoneTinter = api;
  global.PotePup = global.PotePup || {};
  global.PotePup.ZoneTinter = api;
})(typeof window !== "undefined" ? window : globalThis);
