/* PotePup Offline Custom Skin Pack (.potepup) & Keyboard Theme Pack (.potepup-kb) Loader
 * Zero third-party dependencies · 100% offline (file:// & http://) · Zero innerHTML / Zero XSS
 * Exposes window.PotePupSkinLoader for integration without modifying existing renderer scripts.
 */
(function (global) {
  "use strict";

  var SCHEMA_VERSION = 1;

  var LIMITS = Object.freeze({
    maxImageBytes: 2 * 1024 * 1024,   // 2 MB per PNG/WebP
    maxPackBytes: 8 * 1024 * 1024,    // 8 MB total pack
    maxManifestBytes: 512 * 1024,     // 512 KB JSON metadata
    maxImageDimension: 2048,          // 2048 x 2048 px
    maxZipEntries: 64,
    maxDepth: 20,
    maxStorageBytes: 4 * 1024 * 1024, // 4 MB localStorage budget
    maxStoredPacks: 16,
    canvasSize: 416,
    stageWidth: 540,
    stageHeight: 472,
    builtinBreeds: Object.freeze(["golden", "samoyed", "husky", "malamute", "jack_russell", "shepherd"]),
    reservedKbThemes: Object.freeze(["cream", "espresso", "sakura", "mint", "default", "warm_cream", "builtin"])
  });

  var STORAGE_PREFIX = "potepup_custom_v1:";
  var STORAGE_INDEX_KEY = STORAGE_PREFIX + "index";

  var ID_REGEX = /^[a-z0-9_-]{2,32}$/;
  var HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
  var RGBA_COLOR_REGEX = /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0|1|0?\.\d+|1\.0+)\s*\)$/;
  var DATA_IMAGE_REGEX = /^data:image\/(png|webp);base64,([A-Za-z0-9+/=\r\n]+)$/;
  var POISON_KEYS = { __proto__: true, constructor: true, prototype: true };
  var VALID_SIZE_CLASSES = { S: true, M: true, L: true };
  var VALID_EYE_STYLES = { bean: true, almond: true, almond_whale: true };
  var VALID_RGB_MODES = { off: true, static: true, breathe: true, wave: true, reactive: true, rainbow: true };
  var VALID_DIY_MUZZLE_STYLES = { none: true, soft_mask: true, snout_patch: true, bridge_mask: true };
  var VALID_DIY_BROW_STYLES = { none: true, pip_dots: true, arch_brows: true };
  var VALID_DIY_CHEEK_STYLES = { none: true, soft_blush: true, cheek_patch: true };
  var VALID_DIY_FUR_ZONES = {
    crown: true, faceBase: true, backSaddle: true, chestBelly: true, hindLeg: true,
    earsOuter: true, earsInner: true, tailBase: true, tailTip: true
  };

  var FORBIDDEN_PATTERNS = [
    { code: "EXTERNAL_URL", re: /\bhttps?:\/\//i, label: "external HTTP(S) URL" },
    { code: "EXTERNAL_URL", re: /\bftp:\/\//i, label: "external FTP URL" },
    { code: "EXTERNAL_URL", re: /\bfile:\/\//i, label: "local file:// URL" },
    { code: "EXTERNAL_URL", re: /^\s*\/\//, label: "protocol-relative URL" },
    { code: "SCRIPT_INJECTION", re: /\bjavascript\s*:/i, label: "javascript: URI" },
    { code: "SCRIPT_INJECTION", re: /\bvbscript\s*:/i, label: "vbscript: URI" },
    { code: "SCRIPT_INJECTION", re: /data\s*:\s*(?:text\/html|application\/javascript|text\/javascript)/i, label: "executable data: URI" },
    { code: "SVG_FORBIDDEN", re: /data\s*:\s*image\/svg\+xml/i, label: "data:image/svg+xml URI" },
    { code: "XSS_TAG", re: /<\s*\/?\s*(?:script|iframe|object|embed|svg|style|link|meta)\b/i, label: "disallowed HTML/SVG tag" },
    { code: "XSS_HANDLER", re: /\bon[a-z]{2,20}\s*=/i, label: "inline event handler" },
    { code: "CSS_INJECTION", re: /\bexpression\s*\(/i, label: "CSS expression()" },
    { code: "CSS_INJECTION", re: /@import\b/i, label: "CSS @import" }
  ];

  var B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var B64_LOOKUP = new Uint8Array(256);
  for (var bi = 0; bi < 256; bi++) B64_LOOKUP[bi] = 255;
  for (var bj = 0; bj < B64_ALPHABET.length; bj++) B64_LOOKUP[B64_ALPHABET.charCodeAt(bj)] = bj;

  function pushErr(errors, code, path, message) {
    errors.push({ code: code, path: path, message: message });
  }

  function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  function isFiniteNum(v) {
    return typeof v === "number" && Number.isFinite(v);
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function bytesToBase64(bytes) {
    var out = [];
    var len = bytes.length;
    for (var i = 0; i < len; i += 3) {
      var b0 = bytes[i];
      var b1 = i + 1 < len ? bytes[i + 1] : 0;
      var b2 = i + 2 < len ? bytes[i + 2] : 0;
      var n = (b0 << 16) | (b1 << 8) | b2;
      out.push(
        B64_ALPHABET[(n >>> 18) & 63],
        B64_ALPHABET[(n >>> 12) & 63],
        i + 1 < len ? B64_ALPHABET[(n >>> 6) & 63] : "=",
        i + 2 < len ? B64_ALPHABET[n & 63] : "="
      );
    }
    return out.join("");
  }

  function base64ToBytes(b64) {
    var clean = b64.replace(/\s+/g, "");
    if (clean.length === 0 || clean.length % 4 !== 0) return null;
    var pad = 0;
    if (clean.endsWith("==")) pad = 2;
    else if (clean.endsWith("=")) pad = 1;
    var outLen = (clean.length / 4) * 3 - pad;
    if (outLen > LIMITS.maxImageBytes + 4) return null;
    var out = new Uint8Array(outLen);
    var p = 0;
    for (var i = 0; i < clean.length; i += 4) {
      var c0 = B64_LOOKUP[clean.charCodeAt(i)];
      var c1 = B64_LOOKUP[clean.charCodeAt(i + 1)];
      var ch2 = clean.charCodeAt(i + 2);
      var ch3 = clean.charCodeAt(i + 3);
      var c2 = ch2 === 61 ? 0 : B64_LOOKUP[ch2];
      var c3 = ch3 === 61 ? 0 : B64_LOOKUP[ch3];
      if (c0 === 255 || c1 === 255 || c2 === 255 || c3 === 255) return null;
      var triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
      if (p < outLen) out[p++] = (triple >>> 16) & 255;
      if (p < outLen) out[p++] = (triple >>> 8) & 255;
      if (p < outLen) out[p++] = triple & 255;
    }
    return out;
  }

  function readU32BE(u8, off) {
    return ((u8[off] << 24) | (u8[off + 1] << 16) | (u8[off + 2] << 8) | u8[off + 3]) >>> 0;
  }

  function readU32LE(u8, off) {
    return (u8[off] | (u8[off + 1] << 8) | (u8[off + 2] << 16) | (u8[off + 3] << 24)) >>> 0;
  }

  function readU16LE(u8, off) {
    return u8[off] | (u8[off + 1] << 8);
  }

  function asciiAt(u8, off, len) {
    var s = "";
    for (var i = 0; i < len; i++) s += String.fromCharCode(u8[off + i]);
    return s;
  }

  function utf8Decode(u8) {
    if (typeof TextDecoder === "function") {
      return new TextDecoder("utf-8", { fatal: false }).decode(u8);
    }
    var out = "";
    for (var i = 0; i < u8.length; i++) out += String.fromCharCode(u8[i]);
    return out;
  }

  function utf8ByteLength(str) {
    if (typeof TextEncoder === "function") {
      return new TextEncoder().encode(str).length;
    }
    return str.length * 2;
  }

  function safeParseJson(rawText, errors, label) {
    var loc = label || "$";
    if (typeof rawText !== "string") {
      pushErr(errors, "INVALID_JSON", loc, "Expected UTF-8 JSON string.");
      return null;
    }
    if (rawText.indexOf("\0") !== -1) {
      pushErr(errors, "NULL_BYTE", loc, "JSON contains forbidden null byte.");
      return null;
    }
    try {
      var parsed = JSON.parse(rawText, function (key, value) {
        if (hasOwn(POISON_KEYS, key)) {
          var e = new Error('Forbidden prototype-pollution key "' + key + '"');
          e.code = "PROTOTYPE_POLLUTION";
          throw e;
        }
        return value;
      });
      if (!isPlainObject(parsed)) {
        pushErr(errors, "INVALID_ROOT", loc, "Top-level JSON must be an object.");
        return null;
      }
      return parsed;
    } catch (err) {
      if (err && err.code === "PROTOTYPE_POLLUTION") {
        pushErr(errors, "PROTOTYPE_POLLUTION", loc, err.message);
      } else {
        pushErr(errors, "INVALID_JSON", loc, "Invalid JSON: " + (err && err.message ? err.message : String(err)));
      }
      return null;
    }
  }

  function isStrictColor(value) {
    if (typeof value !== "string" || value.length > 48) return false;
    if (HEX_COLOR_REGEX.test(value)) return true;
    var m = RGBA_COLOR_REGEX.exec(value);
    if (!m) return false;
    var r = Number(m[1]);
    var g = Number(m[2]);
    var b = Number(m[3]);
    var a = Number(m[4]);
    return r >= 0 && r <= 255 && g >= 0 && g <= 255 && b >= 0 && b <= 255 && Number.isFinite(a) && a >= 0 && a <= 1;
  }

  function validateColorField(value, fieldPath, errors, nullable) {
    if (value === null && nullable) return;
    if (!isStrictColor(value)) {
      pushErr(
        errors,
        "INVALID_COLOR",
        fieldPath,
        "Color must be strict #RGB, #RRGGBB, #RRGGBBAA, or rgba(r,g,b,a)."
      );
    }
  }

  function validateColorOrGradient(value, fieldPath, errors, optional) {
    if (value === undefined && optional) return;
    if (typeof value === "string") {
      validateColorField(value, fieldPath, errors, false);
      return;
    }
    if (Array.isArray(value) && value.length >= 2 && value.length <= 5) {
      for (var i = 0; i < value.length; i++) {
        validateColorField(value[i], fieldPath + "[" + i + "]", errors, false);
      }
      return;
    }
    pushErr(errors, "INVALID_COLOR", fieldPath, "Expected strict color string or 2-5 stop color array.");
  }

  function validateNum(value, min, max, fieldPath, errors, optional) {
    if (value === undefined && optional) return;
    if (!isFiniteNum(value) || value < min || value > max) {
      pushErr(errors, "OUT_OF_RANGE", fieldPath, "Expected number in [" + min + ", " + max + "].");
    }
  }

  function validatePoint(pt, xMin, xMax, yMin, yMax, fieldPath, errors, nullable) {
    if (pt === null && nullable) return;
    if (!isPlainObject(pt)) {
      pushErr(errors, "INVALID_ANCHOR", fieldPath, "Expected point object { x, y }.");
      return;
    }
    validateNum(pt.x, xMin, xMax, fieldPath + ".x", errors, false);
    validateNum(pt.y, yMin, yMax, fieldPath + ".y", errors, false);
  }

  function validateEye(eye, fieldPath, errors) {
    if (!isPlainObject(eye)) {
      pushErr(errors, "INVALID_ANCHOR", fieldPath, "Expected eye object { cx, cy, rx, ry }.");
      return;
    }
    validateNum(eye.cx, 0, LIMITS.canvasSize, fieldPath + ".cx", errors, false);
    validateNum(eye.cy, 0, LIMITS.canvasSize, fieldPath + ".cy", errors, false);
    validateNum(eye.rx, 1, 60, fieldPath + ".rx", errors, false);
    validateNum(eye.ry, 1, 60, fieldPath + ".ry", errors, false);
    validateNum(eye.pupilR, 0.5, 40, fieldPath + ".pupilR", errors, true);
    validateNum(eye.irisScaleX, 0.2, 2.5, fieldPath + ".irisScaleX", errors, true);
    validateNum(eye.irisScaleY, 0.2, 2.5, fieldPath + ".irisScaleY", errors, true);
    validateNum(eye.tiltDeg, -60, 60, fieldPath + ".tiltDeg", errors, true);
  }

  function validatePlacement(pl, fieldPath, errors, nullable) {
    if ((pl === null || pl === undefined) && nullable) return;
    if (!isPlainObject(pl)) {
      pushErr(errors, "INVALID_PLACEMENT", fieldPath, "Expected placement object { x, y, w, h, cx, cy }.");
      return;
    }
    validateNum(pl.x, -200, 600, fieldPath + ".x", errors, false);
    validateNum(pl.y, -200, 600, fieldPath + ".y", errors, false);
    validateNum(pl.w, 1, 500, fieldPath + ".w", errors, false);
    validateNum(pl.h, 1, 500, fieldPath + ".h", errors, false);
    validateNum(pl.cx, -200, 600, fieldPath + ".cx", errors, false);
    validateNum(pl.cy, -200, 600, fieldPath + ".cy", errors, false);
    validateNum(pl.rotDeg, -180, 180, fieldPath + ".rotDeg", errors, true);
  }

  function validateSafeRelativePath(relPath, fieldPath, errors, allowManifest) {
    if (typeof relPath !== "string" || relPath.length === 0 || relPath.length > 240) {
      pushErr(errors, "INVALID_PATH", fieldPath, "Asset path must be a non-empty relative path.");
      return null;
    }
    if (relPath.indexOf("\0") !== -1 || relPath.indexOf("\\") !== -1) {
      pushErr(errors, "PATH_TRAVERSAL", fieldPath, "Path contains forbidden null byte or backslash.");
      return null;
    }
    if (relPath.charAt(0) === "/" || relPath.charAt(0) === "~" || /^[A-Za-z]:/.test(relPath)) {
      pushErr(errors, "PATH_TRAVERSAL", fieldPath, "Absolute or home-relative paths are forbidden.");
      return null;
    }
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(relPath)) {
      pushErr(errors, "EXTERNAL_URL", fieldPath, "URI schemes are forbidden in relative paths.");
      return null;
    }
    var segs = relPath.split("/");
    for (var i = 0; i < segs.length; i++) {
      if (segs[i] === "" || segs[i] === "." || segs[i] === "..") {
        pushErr(errors, "PATH_TRAVERSAL", fieldPath, "Path traversal or invalid segment rejected.");
        return null;
      }
    }
    var lower = relPath.toLowerCase();
    if (!allowManifest && !lower.endsWith(".png") && !lower.endsWith(".webp")) {
      pushErr(errors, "INVALID_IMAGE_EXT", fieldPath, "Only .png and .webp files are allowed.");
      return null;
    }
    return segs.join("/");
  }

  function inspectImageBytes(u8, expectedFormat) {
    if (!(u8 instanceof Uint8Array) || u8.length === 0) {
      return { ok: false, code: "EMPTY_IMAGE", message: "Image buffer is empty." };
    }
    if (u8.length > LIMITS.maxImageBytes) {
      return { ok: false, code: "IMAGE_TOO_LARGE", message: "Image exceeds 2 MB limit." };
    }

    // PNG magic: 89 50 4E 47 0D 0A 1A 0A
    if (
      u8.length >= 33 &&
      u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47 &&
      u8[4] === 0x0d && u8[5] === 0x0a && u8[6] === 0x1a && u8[7] === 0x0a
    ) {
      if (expectedFormat && expectedFormat !== "png") {
        return { ok: false, code: "FORMAT_MISMATCH", message: "Image magic is PNG, expected " + expectedFormat + "." };
      }
      var ihdrLen = readU32BE(u8, 8);
      var ihdrType = asciiAt(u8, 12, 4);
      if (ihdrLen !== 13 || ihdrType !== "IHDR") {
        return { ok: false, code: "INVALID_PNG", message: "PNG missing valid IHDR chunk." };
      }
      var width = readU32BE(u8, 16);
      var height = readU32BE(u8, 20);
      var bitDepth = u8[24];
      var colorType = u8[25];
      var comp = u8[26];
      var filt = u8[27];
      var interlace = u8[28];
      if (
        (colorType !== 0 && colorType !== 2 && colorType !== 3 && colorType !== 4 && colorType !== 6) ||
        (bitDepth !== 1 && bitDepth !== 2 && bitDepth !== 4 && bitDepth !== 8 && bitDepth !== 16) ||
        comp !== 0 || filt !== 0 || interlace > 1
      ) {
        return { ok: false, code: "INVALID_PNG", message: "Invalid PNG IHDR parameters." };
      }
      if (width < 1 || height < 1 || width > LIMITS.maxImageDimension || height > LIMITS.maxImageDimension) {
        return {
          ok: false,
          code: "IMAGE_DIMENSIONS_EXCEEDED",
          message: "PNG dimensions " + width + "x" + height + " exceed 2048x2048."
        };
      }
      var offset = 8;
      var hasTRNS = false;
      var hasIDAT = false;
      var hasIEND = false;
      while (offset + 12 <= u8.length) {
        var cLen = readU32BE(u8, offset);
        var cType = asciiAt(u8, offset + 4, 4);
        var next = offset + 12 + cLen;
        if (cLen > 0x7fffffff || next > u8.length) {
          return { ok: false, code: "INVALID_PNG", message: "Truncated PNG chunk." };
        }
        if (cType === "tRNS") hasTRNS = true;
        if (cType === "IDAT") hasIDAT = true;
        if (cType === "IEND") {
          hasIEND = true;
          break;
        }
        offset = next;
      }
      if (!hasIDAT || !hasIEND) {
        return { ok: false, code: "INVALID_PNG", message: "PNG missing IDAT or IEND chunk." };
      }
      if (colorType !== 4 && colorType !== 6 && !hasTRNS) {
        return { ok: false, code: "MISSING_ALPHA", message: "PNG must include an alpha/transparency channel." };
      }
      return { ok: true, format: "png", width: width, height: height, bytes: u8.length, hasAlpha: true };
    }

    // WebP magic: RIFF....WEBP
    if (u8.length >= 20 && asciiAt(u8, 0, 4) === "RIFF" && asciiAt(u8, 8, 4) === "WEBP") {
      if (expectedFormat && expectedFormat !== "webp") {
        return { ok: false, code: "FORMAT_MISMATCH", message: "Image magic is WebP, expected " + expectedFormat + "." };
      }
      var chunk = asciiAt(u8, 12, 4);
      var w = 0;
      var h = 0;
      var alpha = false;
      if (chunk === "VP8X") {
        if (u8.length < 30) return { ok: false, code: "INVALID_WEBP", message: "Truncated WebP VP8X header." };
        alpha = (u8[20] & 0x10) !== 0;
        w = 1 + (u8[24] | (u8[25] << 8) | (u8[26] << 16));
        h = 1 + (u8[27] | (u8[28] << 8) | (u8[29] << 16));
      } else if (chunk === "VP8L") {
        if (u8.length < 25 || u8[20] !== 0x2f) {
          return { ok: false, code: "INVALID_WEBP", message: "Invalid WebP VP8L header." };
        }
        w = 1 + (u8[21] | ((u8[22] & 0x3f) << 8));
        h = 1 + (((u8[22] & 0xc0) >> 6) | (u8[23] << 2) | ((u8[24] & 0x0f) << 10));
        alpha = true;
      } else if (chunk === "VP8 ") {
        return { ok: false, code: "MISSING_ALPHA", message: "Lossy WebP without VP8X+ALPH has no alpha channel." };
      } else {
        return { ok: false, code: "INVALID_WEBP", message: "Unsupported WebP chunk." };
      }
      if (w < 1 || h < 1 || w > LIMITS.maxImageDimension || h > LIMITS.maxImageDimension) {
        return {
          ok: false,
          code: "IMAGE_DIMENSIONS_EXCEEDED",
          message: "WebP dimensions " + w + "x" + h + " exceed 2048x2048."
        };
      }
      if (!alpha) {
        return { ok: false, code: "MISSING_ALPHA", message: "WebP image lacks alpha channel." };
      }
      return { ok: true, format: "webp", width: w, height: h, bytes: u8.length, hasAlpha: true };
    }

    return { ok: false, code: "INVALID_IMAGE_MAGIC", message: "Invalid or spoofed image magic bytes." };
  }

  function scanSecurityTree(node, fieldPath, errors, depth, allowImagePredicate) {
    if (depth > LIMITS.maxDepth) {
      pushErr(errors, "MAX_DEPTH", fieldPath, "Object nesting exceeds limit.");
      return;
    }
    if (typeof node === "string") {
      if (node.indexOf("\0") !== -1) {
        pushErr(errors, "NULL_BYTE", fieldPath, "String contains forbidden null byte.");
        return;
      }
      var isImageField = allowImagePredicate && allowImagePredicate(fieldPath);
      if (/^\s*data\s*:/i.test(node)) {
        if (!isImageField) {
          pushErr(errors, "FORBIDDEN_DATA_URI", fieldPath, "data: URIs are only allowed on image part fields.");
          return;
        }
        if (!DATA_IMAGE_REGEX.test(node)) {
          pushErr(errors, "UNSAFE_DATA_URI", fieldPath, "Only base64 data:image/png or data:image/webp URIs are allowed.");
          return;
        }
        return;
      }
      for (var i = 0; i < FORBIDDEN_PATTERNS.length; i++) {
        if (FORBIDDEN_PATTERNS[i].re.test(node)) {
          pushErr(errors, FORBIDDEN_PATTERNS[i].code, fieldPath, "Rejected forbidden " + FORBIDDEN_PATTERNS[i].label + ".");
        }
      }
      return;
    }
    if (Array.isArray(node)) {
      for (var a = 0; a < node.length; a++) {
        scanSecurityTree(node[a], fieldPath + "[" + a + "]", errors, depth + 1, allowImagePredicate);
      }
      return;
    }
    if (isPlainObject(node)) {
      var keys = Object.keys(node);
      for (var k = 0; k < keys.length; k++) {
        var key = keys[k];
        if (hasOwn(POISON_KEYS, key)) {
          pushErr(errors, "PROTOTYPE_POLLUTION", fieldPath + "." + key, 'Forbidden key "' + key + '".');
          continue;
        }
        scanSecurityTree(node[key], fieldPath + "." + key, errors, depth + 1, allowImagePredicate);
      }
    }
  }

  function validateInlineImageUri(uri, fieldPath, errors) {
    if (typeof uri !== "string" || uri.length === 0) {
      pushErr(errors, "MISSING_PART", fieldPath, "Part image must be a base64 PNG/WebP data URI.");
      return null;
    }
    var m = DATA_IMAGE_REGEX.exec(uri);
    if (!m) {
      if (/\.\./.test(uri) || uri.charAt(0) === "/" || uri.indexOf("\\") !== -1) {
        pushErr(errors, "PATH_TRAVERSAL", fieldPath, "Path traversal or unresolved file path rejected.");
      } else if (/^\s*https?:\/\//i.test(uri)) {
        pushErr(errors, "EXTERNAL_URL", fieldPath, "External image URLs are strictly forbidden.");
      } else {
        pushErr(errors, "UNSAFE_DATA_URI", fieldPath, "Part must be base64 data:image/png or data:image/webp URI.");
      }
      return null;
    }
    var format = m[1].toLowerCase();
    var bytes = base64ToBytes(m[2]);
    if (!bytes) {
      pushErr(errors, "IMAGE_TOO_LARGE", fieldPath, "Invalid base64 payload or image exceeds 2 MB limit.");
      return null;
    }
    var info = inspectImageBytes(bytes, format);
    if (!info.ok) {
      pushErr(errors, info.code, fieldPath, info.message);
      return null;
    }
    return info;
  }

  function deepCloneSafe(val) {
    if (val === null || typeof val !== "object") return val;
    if (Array.isArray(val)) return val.map(deepCloneSafe);
    var out = {};
    var keys = Object.keys(val);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (!hasOwn(POISON_KEYS, k)) out[k] = deepCloneSafe(val[k]);
    }
    return out;
  }

  function validateDiyZones(diy, fieldPath, errors) {
    if (diy === undefined || diy === null) return null;
    if (!isPlainObject(diy)) {
      pushErr(errors, "INVALID_DIY_ZONES", fieldPath, "diyZones must be a plain object.");
      return null;
    }
    if (diy.enabled !== undefined && typeof diy.enabled !== "boolean") {
      pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".enabled", "diyZones.enabled must be boolean.");
    }
    if (diy.furZonesBaked !== undefined && typeof diy.furZonesBaked !== "boolean") {
      pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".furZonesBaked", "diyZones.furZonesBaked must be boolean.");
    }

    if (diy.muzzle !== undefined && diy.muzzle !== null) {
      if (!isPlainObject(diy.muzzle)) {
        pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".muzzle", "diyZones.muzzle must be an object.");
      } else {
        var mz = diy.muzzle;
        if (mz.style !== undefined && (typeof mz.style !== "string" || !hasOwn(VALID_DIY_MUZZLE_STYLES, mz.style))) {
          pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".muzzle.style", "Invalid muzzle.style.");
        }
        if (mz.color !== undefined) validateColorField(mz.color, fieldPath + ".muzzle.color", errors, false);
        if (mz.bridgeColor !== undefined) validateColorField(mz.bridgeColor, fieldPath + ".muzzle.bridgeColor", errors, true);
        validateNum(mz.opacity, 0, 1, fieldPath + ".muzzle.opacity", errors, true);
        validateNum(mz.rx, 2, 160, fieldPath + ".muzzle.rx", errors, true);
        validateNum(mz.ry, 2, 160, fieldPath + ".muzzle.ry", errors, true);
        validateNum(mz.offsetX, -160, 160, fieldPath + ".muzzle.offsetX", errors, true);
        validateNum(mz.offsetY, -160, 160, fieldPath + ".muzzle.offsetY", errors, true);
        validateNum(mz.feather, 0, 1, fieldPath + ".muzzle.feather", errors, true);
        validateNum(mz.parallax, 0, 3, fieldPath + ".muzzle.parallax", errors, true);
        if (mz.syncLipCover !== undefined && typeof mz.syncLipCover !== "boolean") {
          pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".muzzle.syncLipCover", "syncLipCover must be boolean.");
        }
      }
    }

    if (diy.brows !== undefined && diy.brows !== null) {
      if (!isPlainObject(diy.brows)) {
        pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".brows", "diyZones.brows must be an object.");
      } else {
        var br = diy.brows;
        if (br.style !== undefined && (typeof br.style !== "string" || !hasOwn(VALID_DIY_BROW_STYLES, br.style))) {
          pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".brows.style", "Invalid brows.style.");
        }
        if (br.color !== undefined) validateColorField(br.color, fieldPath + ".brows.color", errors, false);
        validateNum(br.size, 0.2, 4.0, fieldPath + ".brows.size", errors, true);
        validateNum(br.offsetX, -120, 120, fieldPath + ".brows.offsetX", errors, true);
        validateNum(br.offsetY, -120, 120, fieldPath + ".brows.offsetY", errors, true);
        validateNum(br.opacity, 0, 1, fieldPath + ".brows.opacity", errors, true);
      }
    }

    if (diy.cheeks !== undefined && diy.cheeks !== null) {
      if (!isPlainObject(diy.cheeks)) {
        pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".cheeks", "diyZones.cheeks must be an object.");
      } else {
        var ck = diy.cheeks;
        if (ck.style !== undefined && (typeof ck.style !== "string" || !hasOwn(VALID_DIY_CHEEK_STYLES, ck.style))) {
          pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".cheeks.style", "Invalid cheeks.style.");
        }
        if (ck.color !== undefined) validateColorField(ck.color, fieldPath + ".cheeks.color", errors, false);
        validateNum(ck.size, 0.2, 4.0, fieldPath + ".cheeks.size", errors, true);
        validateNum(ck.offsetX, -120, 120, fieldPath + ".cheeks.offsetX", errors, true);
        validateNum(ck.offsetY, -120, 120, fieldPath + ".cheeks.offsetY", errors, true);
        validateNum(ck.opacity, 0, 1, fieldPath + ".cheeks.opacity", errors, true);
      }
    }

    if (diy.eyes !== undefined && diy.eyes !== null) {
      if (!isPlainObject(diy.eyes)) {
        pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".eyes", "diyZones.eyes must be an object.");
      } else {
        if (diy.eyes.leftColor !== undefined) validateColorField(diy.eyes.leftColor, fieldPath + ".eyes.leftColor", errors, true);
        if (diy.eyes.rightColor !== undefined) validateColorField(diy.eyes.rightColor, fieldPath + ".eyes.rightColor", errors, true);
      }
    }

    if (diy.pawSocks !== undefined && diy.pawSocks !== null) {
      if (!isPlainObject(diy.pawSocks)) {
        pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".pawSocks", "diyZones.pawSocks must be an object.");
      } else {
        var ps = diy.pawSocks;
        if (ps.enabled !== undefined && typeof ps.enabled !== "boolean") {
          pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".pawSocks.enabled", "pawSocks.enabled must be boolean.");
        }
        if (ps.color !== undefined) validateColorField(ps.color, fieldPath + ".pawSocks.color", errors, false);
        validateNum(ps.length, 0, 1, fieldPath + ".pawSocks.length", errors, true);
      }
    }

    if (diy.furZones !== undefined && diy.furZones !== null) {
      if (!isPlainObject(diy.furZones)) {
        pushErr(errors, "INVALID_DIY_ZONES", fieldPath + ".furZones", "diyZones.furZones must be an object.");
      } else {
        var fKeys = Object.keys(diy.furZones);
        for (var i = 0; i < fKeys.length; i++) {
          var fk = fKeys[i];
          var fPath = fieldPath + ".furZones." + fk;
          if (!hasOwn(VALID_DIY_FUR_ZONES, fk)) {
            pushErr(errors, "INVALID_DIY_ZONES", fPath, 'Unknown furZones key "' + fk + '".');
            continue;
          }
          var fz = diy.furZones[fk];
          if (!isPlainObject(fz)) {
            pushErr(errors, "INVALID_DIY_ZONES", fPath, "Fur zone entry must be an object.");
            continue;
          }
          if (fz.enabled !== undefined && typeof fz.enabled !== "boolean") {
            pushErr(errors, "INVALID_DIY_ZONES", fPath + ".enabled", "enabled must be boolean.");
          }
          if (fz.color !== undefined) validateColorField(fz.color, fPath + ".color", errors, false);
          validateNum(fz.strength, 0, 1, fPath + ".strength", errors, true);
          if (fk === "backSaddle") validateNum(fz.depth, 0, 1, fPath + ".depth", errors, true);
          if (fk === "tailTip") validateNum(fz.ratio, 0, 1, fPath + ".ratio", errors, true);
        }
      }
    }
    return diy;
  }

  /**
   * Validate a skin pack bundle object (with inline base64 PNG/WebP parts).
   */
  function validateSkinPack(pack) {
    var errors = [];
    var warnings = [];
    var imageStats = {};

    if (!isPlainObject(pack)) {
      pushErr(errors, "INVALID_ROOT", "$", "Skin pack must be a plain object.");
      return { valid: false, kind: "skin", errors: errors, warnings: warnings, normalized: null };
    }

    scanSecurityTree(pack, "$", errors, 0, function (fp) {
      return fp.indexOf("$.parts.") === 0 || fp.indexOf("$.frisbee.poses.") === 0;
    });

    if (pack.schemaVersion !== SCHEMA_VERSION) {
      pushErr(errors, "INVALID_SCHEMA_VERSION", "$.schemaVersion", "schemaVersion must be 1.");
    }
    if (pack.packType !== undefined && pack.packType !== "skin") {
      pushErr(errors, "INVALID_PACK_TYPE", "$.packType", 'packType must be "skin".');
    }
    if (typeof pack.id !== "string" || !ID_REGEX.test(pack.id)) {
      pushErr(errors, "INVALID_ID", "$.id", "id must match ^[a-z0-9_-]{2,32}$.");
    } else if (LIMITS.builtinBreeds.indexOf(pack.id) !== -1) {
      pushErr(errors, "BUILTIN_ID_COLLISION", "$.id", 'id "' + pack.id + '" collides with a built-in breed.');
    }
    if (typeof pack.name !== "string" || pack.name.trim().length === 0 || pack.name.length > 64) {
      pushErr(errors, "INVALID_NAME", "$.name", "name must be a non-empty string (<= 64 chars).");
    }
    if (pack.badgeColor !== undefined) {
      validateColorField(pack.badgeColor, "$.badgeColor", errors, false);
    }
    if (typeof pack.sizeClass !== "string" || !hasOwn(VALID_SIZE_CLASSES, pack.sizeClass)) {
      pushErr(errors, "INVALID_SIZE_CLASS", "$.sizeClass", 'sizeClass must be "S", "M", or "L".');
    }

    var compEyeStyle = isPlainObject(pack.components) ? pack.components.eyeStyle : undefined;
    var resolvedEyeStyle = pack.eyeStyle !== undefined ? pack.eyeStyle : compEyeStyle;
    if (typeof resolvedEyeStyle !== "string" || !hasOwn(VALID_EYE_STYLES, resolvedEyeStyle)) {
      pushErr(errors, "INVALID_EYE_STYLE", "$.eyeStyle", 'eyeStyle must be "bean", "almond", or "almond_whale".');
    } else if (pack.eyeStyle !== undefined && compEyeStyle !== undefined && pack.eyeStyle !== compEyeStyle) {
      pushErr(errors, "EYE_STYLE_MISMATCH", "$.components.eyeStyle", "components.eyeStyle must match eyeStyle.");
    }

    if (pack.irisColor !== undefined) {
      validateColorField(pack.irisColor, "$.irisColor", errors, true);
    }
    if (isPlainObject(pack.components) && pack.components.irisColor !== undefined) {
      validateColorField(pack.components.irisColor, "$.components.irisColor", errors, true);
    }

    // Proportions
    if (!isPlainObject(pack.proportions)) {
      pushErr(errors, "MISSING_FIELD", "$.proportions", "proportions object is required.");
    } else {
      var pr = pack.proportions;
      validateNum(pr.bodyScale, 0.4, 1.8, "$.proportions.bodyScale", errors, false);
      validateNum(pr.headScale, 0.5, 1.8, "$.proportions.headScale", errors, false);
      validateNum(pr.pawWidthScale, 0.5, 1.8, "$.proportions.pawWidthScale", errors, false);
      validateNum(pr.fluffiness, 0, 1.5, "$.proportions.fluffiness", errors, false);
      validateNum(pr.maxReachNear, 80, 360, "$.proportions.maxReachNear", errors, false);
      validateNum(pr.maxReachFar, 80, 360, "$.proportions.maxReachFar", errors, false);
      if (pr.bodyOffset !== undefined) validatePoint(pr.bodyOffset, -200, 200, -200, 200, "$.proportions.bodyOffset", errors, false);
      if (pr.mouseOffset !== undefined) validatePoint(pr.mouseOffset, -120, 120, -120, 120, "$.proportions.mouseOffset", errors, false);
      validateNum(pr.legStrokeScale, 0.5, 2.0, "$.proportions.legStrokeScale", errors, true);
    }

    // Parts
    var hasEarLeft = false;
    var hasEarRight = false;
    var totalBytes = 0;

    if (!isPlainObject(pack.parts)) {
      pushErr(errors, "MISSING_FIELD", "$.parts", "parts object is required.");
    } else {
      if (pack.parts.core === undefined || pack.parts.core === null) {
        pushErr(errors, "MISSING_CORE", "$.parts.core", "parts.core is strictly required.");
      } else {
        var coreInfo = validateInlineImageUri(pack.parts.core, "$.parts.core", errors);
        if (coreInfo) { imageStats.core = coreInfo; totalBytes += coreInfo.bytes; }
      }
      if (pack.parts.tail === undefined || pack.parts.tail === null) {
        pushErr(errors, "MISSING_TAIL", "$.parts.tail", "parts.tail is strictly required.");
      } else {
        var tailInfo = validateInlineImageUri(pack.parts.tail, "$.parts.tail", errors);
        if (tailInfo) { imageStats.tail = tailInfo; totalBytes += tailInfo.bytes; }
      }
      if (pack.parts.earLeft !== undefined && pack.parts.earLeft !== null) {
        hasEarLeft = true;
        var elInfo = validateInlineImageUri(pack.parts.earLeft, "$.parts.earLeft", errors);
        if (elInfo) { imageStats.earLeft = elInfo; totalBytes += elInfo.bytes; }
      }
      if (pack.parts.earRight !== undefined && pack.parts.earRight !== null) {
        hasEarRight = true;
        var erInfo = validateInlineImageUri(pack.parts.earRight, "$.parts.earRight", errors);
        if (erInfo) { imageStats.earRight = erInfo; totalBytes += erInfo.bytes; }
      }
    }

    // Optional frisbee extension
    if (pack.frisbee !== undefined && pack.frisbee !== null) {
      if (!isPlainObject(pack.frisbee)) {
        pushErr(errors, "INVALID_FIELD", "$.frisbee", "frisbee must be an object.");
      } else {
        validateNum(pack.frisbee.refWidth, 32, 1024, "$.frisbee.refWidth", errors, true);
        if (pack.frisbee.poses !== undefined) {
          if (!isPlainObject(pack.frisbee.poses)) {
            pushErr(errors, "INVALID_FIELD", "$.frisbee.poses", "frisbee.poses must be an object.");
          } else {
            var poseKeys = Object.keys(pack.frisbee.poses);
            for (var pi = 0; pi < poseKeys.length; pi++) {
              var pk = poseKeys[pi];
              if (!ID_REGEX.test(pk)) {
                pushErr(errors, "INVALID_POSE_NAME", "$.frisbee.poses." + pk, "Invalid pose key.");
                continue;
              }
              var poseInfo = validateInlineImageUri(pack.frisbee.poses[pk], "$.frisbee.poses." + pk, errors);
              if (poseInfo) totalBytes += poseInfo.bytes;
            }
          }
        }
      }
    }

    if (totalBytes > LIMITS.maxPackBytes) {
      pushErr(errors, "PACK_TOO_LARGE", "$.parts", "Total decoded image bytes exceed 8 MB pack limit.");
    }

    // Anchors
    if (!isPlainObject(pack.anchors)) {
      pushErr(errors, "MISSING_FIELD", "$.anchors", "anchors object is required.");
    } else {
      var a = pack.anchors;
      validatePoint(a.tailPivot, -50, 466, -50, 466, "$.anchors.tailPivot", errors, false);
      validatePoint(a.bodyBase, 0, 416, 100, 466, "$.anchors.bodyBase", errors, false);
      validatePoint(a.neckPivot, 40, 380, 20, 320, "$.anchors.neckPivot", errors, false);
      validatePoint(a.nearShoulder, 40, 400, 80, 416, "$.anchors.nearShoulder", errors, false);
      validatePoint(a.farShoulder, 40, 416, 80, 416, "$.anchors.farShoulder", errors, false);
      validatePoint(a.leftEarPivot, 0, 416, 0, 416, "$.anchors.leftEarPivot", errors, !hasEarLeft);
      validatePoint(a.rightEarPivot, 0, 416, 0, 416, "$.anchors.rightEarPivot", errors, !hasEarRight);
      validateEye(a.leftEye, "$.anchors.leftEye", errors);
      validateEye(a.rightEye, "$.anchors.rightEye", errors);
      validatePoint(a.muzzleAnchor, 0, 416, 0, 416, "$.anchors.muzzleAnchor", errors, false);
      validatePoint(a.nearRestStage, 0, LIMITS.stageWidth, 0, LIMITS.stageHeight, "$.anchors.nearRestStage", errors, false);
      validatePoint(a.farRestStage, 0, LIMITS.stageWidth, 0, LIMITS.stageHeight, "$.anchors.farRestStage", errors, false);
      if (a.noseGeom !== undefined && a.noseGeom !== null) validateEye(a.noseGeom, "$.anchors.noseGeom", errors);
    }

    // Palette
    if (!isPlainObject(pack.palette)) {
      pushErr(errors, "MISSING_FIELD", "$.palette", "palette object is required.");
    } else {
      var reqPal = [
        "ink", "furPrimary", "furSecondary", "furShade", "furHighlight",
        "maskLight", "legPrimary", "legShade", "earInner", "nose",
        "tongueTop", "tongueBottom", "oralCavity", "eyeFill"
      ];
      for (var ci = 0; ci < reqPal.length; ci++) {
        validateColorField(pack.palette[reqPal[ci]], "$.palette." + reqPal[ci], errors, false);
      }
      if (pack.palette.eyeAccent !== undefined) {
        validateColorField(pack.palette.eyeAccent, "$.palette.eyeAccent", errors, true);
      }
      if (pack.palette.irisColor !== undefined) {
        validateColorField(pack.palette.irisColor, "$.palette.irisColor", errors, true);
      }
    }

    // Physics
    if (!isPlainObject(pack.physics)) {
      pushErr(errors, "MISSING_FIELD", "$.physics", "physics object is required.");
    } else {
      var ph = pack.physics;
      if (!isPlainObject(ph.earSpring)) {
        pushErr(errors, "MISSING_FIELD", "$.physics.earSpring", "physics.earSpring is required.");
      } else {
        validateNum(ph.earSpring.omega, 2, 40, "$.physics.earSpring.omega", errors, false);
        validateNum(ph.earSpring.zeta, 0.5, 3.0, "$.physics.earSpring.zeta", errors, false);
        validateNum(ph.earSpring.maxDeg, 0, 45, "$.physics.earSpring.maxDeg", errors, false);
        validateNum(ph.earSpring.pitchDroopGain, -10, 10, "$.physics.earSpring.pitchDroopGain", errors, false);
      }
      if (!isPlainObject(ph.tail)) {
        pushErr(errors, "MISSING_FIELD", "$.physics.tail", "physics.tail is required.");
      } else {
        validateNum(ph.tail.idleHz, 0.1, 5, "$.physics.tail.idleHz", errors, false);
        validateNum(ph.tail.fastHz, 0.5, 12, "$.physics.tail.fastHz", errors, false);
        validateNum(ph.tail.idleAmpDeg, 0, 45, "$.physics.tail.idleAmpDeg", errors, false);
        validateNum(ph.tail.fastAmpDeg, 0, 60, "$.physics.tail.fastAmpDeg", errors, false);
        validateNum(ph.tail.skewRatio, 0, 1, "$.physics.tail.skewRatio", errors, false);
      }
      if (!isPlainObject(ph.head)) {
        pushErr(errors, "MISSING_FIELD", "$.physics.head", "physics.head is required.");
      } else {
        validateNum(ph.head.maxYawDeg, 0, 45, "$.physics.head.maxYawDeg", errors, false);
        validateNum(ph.head.maxPitchDownDeg, 0, 45, "$.physics.head.maxPitchDownDeg", errors, false);
        validateNum(ph.head.maxPitchUpDeg, 0, 45, "$.physics.head.maxPitchUpDeg", errors, false);
        validateNum(ph.head.rollGain, 0, 30, "$.physics.head.rollGain", errors, false);
        validateNum(ph.head.typingRollGain, 0, 20, "$.physics.head.typingRollGain", errors, false);
      }
      if (!isPlainObject(ph.personality)) {
        pushErr(errors, "MISSING_FIELD", "$.physics.personality", "physics.personality is required.");
      } else {
        validateNum(ph.personality.closedSmileLift, -5, 5, "$.physics.personality.closedSmileLift", errors, false);
        validateNum(ph.personality.idlePantMinSec, 0, 10000, "$.physics.personality.idlePantMinSec", errors, false);
        validateNum(ph.personality.idlePantMaxSec, 0, 10000, "$.physics.personality.idlePantMaxSec", errors, false);
        validateNum(ph.personality.idlePantDurSec, 0, 30, "$.physics.personality.idlePantDurSec", errors, false);
        if (typeof ph.personality.idleEarTwitch !== "boolean") {
          pushErr(errors, "INVALID_FIELD", "$.physics.personality.idleEarTwitch", "Must be boolean.");
        }
        if (typeof ph.personality.earSweepOnExcite !== "boolean") {
          pushErr(errors, "INVALID_FIELD", "$.physics.personality.earSweepOnExcite", "Must be boolean.");
        }
        validateNum(ph.personality.heavyPawSquash, 0.5, 2.0, "$.physics.personality.heavyPawSquash", errors, false);
      }
    }

    // Placements
    if (!isPlainObject(pack.placements)) {
      pushErr(errors, "MISSING_FIELD", "$.placements", "placements object is required.");
    } else {
      validatePlacement(pack.placements.tail, "$.placements.tail", errors, false);
      validatePlacement(pack.placements.earLeft, "$.placements.earLeft", errors, !hasEarLeft);
      validatePlacement(pack.placements.earRight, "$.placements.earRight", errors, !hasEarRight);
    }

    // neckWarp
    if (!isPlainObject(pack.neckWarp)) {
      pushErr(errors, "MISSING_FIELD", "$.neckWarp", "neckWarp { yTop, yBot } is required.");
    } else {
      validateNum(pack.neckWarp.yTop, 0, LIMITS.canvasSize, "$.neckWarp.yTop", errors, false);
      validateNum(pack.neckWarp.yBot, 0, LIMITS.canvasSize, "$.neckWarp.yBot", errors, false);
      if (isFiniteNum(pack.neckWarp.yTop) && isFiniteNum(pack.neckWarp.yBot) && pack.neckWarp.yTop >= pack.neckWarp.yBot) {
        pushErr(errors, "INVALID_NECK_WARP", "$.neckWarp", "neckWarp.yTop must be less than neckWarp.yBot.");
      }
    }

    // nearMaskY
    if (!Array.isArray(pack.nearMaskY) || pack.nearMaskY.length !== 2) {
      pushErr(errors, "MISSING_FIELD", "$.nearMaskY", "nearMaskY must be [yStart, yEnd].");
    } else {
      validateNum(pack.nearMaskY[0], 0, LIMITS.canvasSize, "$.nearMaskY[0]", errors, false);
      validateNum(pack.nearMaskY[1], 0, LIMITS.canvasSize, "$.nearMaskY[1]", errors, false);
      if (isFiniteNum(pack.nearMaskY[0]) && isFiniteNum(pack.nearMaskY[1]) && pack.nearMaskY[0] >= pack.nearMaskY[1]) {
        pushErr(errors, "INVALID_NEAR_MASK", "$.nearMaskY", "nearMaskY[0] must be less than nearMaskY[1].");
      }
    }

    // mouth
    if (!isPlainObject(pack.mouth)) {
      pushErr(errors, "MISSING_FIELD", "$.mouth", "mouth object is required.");
    } else {
      var m = pack.mouth;
      var mKeys = ["lx", "ly", "mx", "my", "rx", "ry", "tipX", "tipY", "tonguePivotX", "tonguePivotY"];
      for (var mi = 0; mi < mKeys.length; mi++) {
        validateNum(m[mKeys[mi]], 0, LIMITS.canvasSize, "$.mouth." + mKeys[mi], errors, false);
      }
      if (!Array.isArray(m.lipCoverColors) || m.lipCoverColors.length !== 3) {
        pushErr(errors, "INVALID_MOUTH", "$.mouth.lipCoverColors", "lipCoverColors must contain 3 strict colors.");
      } else {
        for (var li = 0; li < 3; li++) {
          validateColorField(m.lipCoverColors[li], "$.mouth.lipCoverColors[" + li + "]", errors, false);
        }
      }
    }

    // Optional headphoneSpec
    if (pack.headphoneSpec !== undefined && pack.headphoneSpec !== null) {
      if (!isPlainObject(pack.headphoneSpec)) {
        pushErr(errors, "INVALID_FIELD", "$.headphoneSpec", "headphoneSpec must be an object.");
      } else {
        validateNum(pack.headphoneSpec.uCenter, -120, 120, "$.headphoneSpec.uCenter", errors, false);
        validateNum(pack.headphoneSpec.vCup, -120, 120, "$.headphoneSpec.vCup", errors, false);
        validateNum(pack.headphoneSpec.halfSpan, 20, 160, "$.headphoneSpec.halfSpan", errors, false);
        validateNum(pack.headphoneSpec.archV, 10, 160, "$.headphoneSpec.archV", errors, false);
      }
    }

    // Optional diyZones
    if (pack.diyZones !== undefined && pack.diyZones !== null) {
      validateDiyZones(pack.diyZones, "$.diyZones", errors);
    }

    var normalized = null;
    if (errors.length === 0) {
      normalized = deepCloneSafe(pack);
      var tinter = global.PotePupZoneTinter || (global.PotePup && global.PotePup.ZoneTinter);
      if (normalized.diyZones && tinter && typeof tinter.normalizeDiyZones === "function") {
        normalized.diyZones = tinter.normalizeDiyZones(normalized.diyZones);
      }
      normalized.packType = "skin";
      normalized.eyeStyle = resolvedEyeStyle;
      normalized.components = Object.assign(
        {
          earType: hasEarRight ? "custom_dual" : (hasEarLeft ? "custom_single" : "custom_none"),
          tailType: "custom",
          faceMaskType: "none",
          chestFluffType: "soft",
          eyeStyle: resolvedEyeStyle,
          browDots: false
        },
        isPlainObject(normalized.components) ? normalized.components : {}
      );
      normalized.components.eyeStyle = resolvedEyeStyle;
      var resolvedIrisColor =
        normalized.irisColor ||
        (normalized.components && normalized.components.irisColor) ||
        (normalized.palette && normalized.palette.irisColor) ||
        (resolvedEyeStyle === "almond" ? "#9E531D" : null);
      if (resolvedIrisColor) {
        normalized.irisColor = resolvedIrisColor;
        normalized.components.irisColor = resolvedIrisColor;
        normalized.palette.irisColor = resolvedIrisColor;
      }
      if (normalized.anchors.muzzleAnchor.cy === undefined) {
        normalized.anchors.muzzleAnchor.cy = normalized.anchors.muzzleAnchor.y;
      }
    }

    return {
      valid: errors.length === 0,
      kind: "skin",
      errors: errors,
      warnings: warnings,
      images: imageStats,
      totalImageBytes: totalBytes,
      normalized: normalized
    };
  }

  /**
   * Validate a .potepup-kb keyboard theme pack object.
   */
  function validateKbThemePack(pack) {
    var errors = [];
    var warnings = [];

    if (!isPlainObject(pack)) {
      pushErr(errors, "INVALID_ROOT", "$", "Keyboard theme pack must be a plain object.");
      return { valid: false, kind: "kb", errors: errors, warnings: warnings, normalized: null };
    }

    scanSecurityTree(pack, "$", errors, 0, function () { return false; });

    if (pack.schemaVersion !== SCHEMA_VERSION) {
      pushErr(errors, "INVALID_SCHEMA_VERSION", "$.schemaVersion", "schemaVersion must be 1.");
    }
    if (pack.packType !== undefined && pack.packType !== "keyboard-theme") {
      pushErr(errors, "INVALID_PACK_TYPE", "$.packType", 'packType must be "keyboard-theme".');
    }
    if (typeof pack.id !== "string" || !ID_REGEX.test(pack.id)) {
      pushErr(errors, "INVALID_ID", "$.id", "id must match ^[a-z0-9_-]{2,32}$.");
    } else if (LIMITS.reservedKbThemes.indexOf(pack.id) !== -1) {
      pushErr(errors, "BUILTIN_ID_COLLISION", "$.id", 'id "' + pack.id + '" collides with a reserved theme.');
    }
    if (typeof pack.name !== "string" || pack.name.trim().length === 0 || pack.name.length > 64) {
      pushErr(errors, "INVALID_NAME", "$.name", "name must be a non-empty string (<= 64 chars).");
    }

    if (!isPlainObject(pack.case)) {
      pushErr(errors, "MISSING_FIELD", "$.case", "case object is required.");
    } else {
      validateColorOrGradient(pack.case.top, "$.case.top", errors, false);
      validateColorOrGradient(pack.case.wallLeft, "$.case.wallLeft", errors, false);
      validateColorOrGradient(pack.case.wallFront, "$.case.wallFront", errors, false);
      validateColorField(pack.case.border, "$.case.border", errors, false);
      if (pack.case.feet !== undefined) validateColorField(pack.case.feet, "$.case.feet", errors, false);
      if (pack.case.usbPort !== undefined) validateColorField(pack.case.usbPort, "$.case.usbPort", errors, false);
    }

    if (!isPlainObject(pack.plate)) {
      pushErr(errors, "MISSING_FIELD", "$.plate", "plate object is required.");
    } else {
      validateColorOrGradient(pack.plate.fill, "$.plate.fill", errors, false);
      if (pack.plate.border !== undefined) validateColorField(pack.plate.border, "$.plate.border", errors, false);
    }

    if (!isPlainObject(pack.keycaps)) {
      pushErr(errors, "MISSING_FIELD", "$.keycaps", "keycaps object is required.");
    } else {
      var groups = ["alpha", "mod", "accent", "space"];
      var capKeys = ["top", "topLit", "leftWall", "frontWall", "wallLit", "legend", "legendLit"];
      for (var gi = 0; gi < groups.length; gi++) {
        var gn = groups[gi];
        var g = pack.keycaps[gn];
        if (g === undefined && gn === "space") continue;
        if (!isPlainObject(g)) {
          pushErr(errors, "MISSING_FIELD", "$.keycaps." + gn, "keycaps." + gn + " is required.");
          continue;
        }
        for (var cki = 0; cki < capKeys.length; cki++) {
          validateColorField(g[capKeys[cki]], "$.keycaps." + gn + "." + capKeys[cki], errors, false);
        }
        if (g.hi !== undefined) validateColorField(g.hi, "$.keycaps." + gn + ".hi", errors, false);
      }
    }

    if (!isPlainObject(pack.rgb)) {
      pushErr(errors, "MISSING_FIELD", "$.rgb", "rgb object is required.");
    } else {
      if (typeof pack.rgb.defaultMode !== "string" || !hasOwn(VALID_RGB_MODES, pack.rgb.defaultMode)) {
        pushErr(errors, "INVALID_RGB_MODE", "$.rgb.defaultMode", "Invalid rgb.defaultMode.");
      }
      validateColorField(pack.rgb.glowColor, "$.rgb.glowColor", errors, false);
      if (pack.rgb.glowSecondary !== undefined) validateColorField(pack.rgb.glowSecondary, "$.rgb.glowSecondary", errors, false);
      validateNum(pack.rgb.brightness, 0, 1, "$.rgb.brightness", errors, true);
      validateNum(pack.rgb.speed, 0.1, 5, "$.rgb.speed", errors, true);
    }

    if (!isPlainObject(pack.mouse)) {
      pushErr(errors, "MISSING_FIELD", "$.mouse", "mouse object is required.");
    } else {
      validateColorOrGradient(pack.mouse.top, "$.mouse.top", errors, false);
      validateColorOrGradient(pack.mouse.skirt, "$.mouse.skirt", errors, false);
      validateColorOrGradient(pack.mouse.wheel, "$.mouse.wheel", errors, false);
      validateColorField(pack.mouse.border, "$.mouse.border", errors, false);
      if (pack.mouse.aura !== undefined) validateColorField(pack.mouse.aura, "$.mouse.aura", errors, false);
    }

    if (pack.bubbles !== undefined) {
      if (!isPlainObject(pack.bubbles)) {
        pushErr(errors, "INVALID_FIELD", "$.bubbles", "bubbles must be an object.");
      } else {
        var bGroups = ["alpha", "mod", "accent", "mouse"];
        var bKeys = ["face", "skirt", "stroke", "text", "hi"];
        for (var bg = 0; bg < bGroups.length; bg++) {
          var bo = pack.bubbles[bGroups[bg]];
          if (bo === undefined) continue;
          if (!isPlainObject(bo)) {
            pushErr(errors, "INVALID_FIELD", "$.bubbles." + bGroups[bg], "Bubble group must be an object.");
            continue;
          }
          for (var bk = 0; bk < bKeys.length; bk++) {
            if (bo[bKeys[bk]] !== undefined) {
              validateColorOrGradient(bo[bKeys[bk]], "$.bubbles." + bGroups[bg] + "." + bKeys[bk], errors, false);
            }
          }
        }
      }
    }

    var normalized = null;
    if (errors.length === 0) {
      normalized = deepCloneSafe(pack);
      normalized.packType = "keyboard-theme";
      if (!normalized.keycaps.space) {
        normalized.keycaps.space = deepCloneSafe(normalized.keycaps.alpha);
      }
    }

    return {
      valid: errors.length === 0,
      kind: "kb",
      errors: errors,
      warnings: warnings,
      normalized: normalized
    };
  }

  function detectPackKind(obj) {
    if (!isPlainObject(obj)) return "unknown";
    if (obj.packType === "keyboard-theme") return "kb";
    if (obj.packType === "skin") return "skin";
    if (obj.keycaps && obj.case && obj.plate) return "kb";
    if (obj.parts || obj.anchors || obj.placements || obj.neckWarp) return "skin";
    return "unknown";
  }

  function readFileAsArrayBuffer(file) {
    if (file && typeof file.arrayBuffer === "function") {
      return file.arrayBuffer();
    }
    return new Promise(function (resolve, reject) {
      if (typeof FileReader !== "function") {
        reject(new Error("FileReader unavailable."));
        return;
      }
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(fr.error || new Error("Failed to read file.")); };
      fr.readAsArrayBuffer(file);
    });
  }

  function inflateRawAsync(u8, maxBytes) {
    if (typeof DecompressionStream !== "function") {
      return Promise.reject(new Error("Browser lacks DecompressionStream('deflate-raw') for compressed ZIP entries; use Store ZIP or JSON bundle."));
    }
    var ds = new DecompressionStream("deflate-raw");
    var writer = ds.writable.getWriter();
    writer.write(u8);
    writer.close();
    var reader = ds.readable.getReader();
    var chunks = [];
    var total = 0;

    function pump() {
      return reader.read().then(function (res) {
        if (res.done) {
          var out = new Uint8Array(total);
          var off = 0;
          for (var i = 0; i < chunks.length; i++) {
            out.set(chunks[i], off);
            off += chunks[i].length;
          }
          return out;
        }
        var val = res.value;
        total += val.length;
        if (total > maxBytes) {
          return reader.cancel().then(function () {
            throw new Error("Decompressed entry exceeds safe byte limit.");
          });
        }
        chunks.push(val);
        return pump();
      });
    }
    return pump();
  }

  function parseZipOffline(u8) {
    var errors = [];
    if (u8.length < 22) {
      pushErr(errors, "INVALID_ZIP", "$", "Archive too small to be a valid ZIP.");
      return Promise.resolve({ entries: null, errors: errors });
    }
    if (u8.length > LIMITS.maxPackBytes) {
      pushErr(errors, "PACK_TOO_LARGE", "$", "Archive exceeds 8 MB limit.");
      return Promise.resolve({ entries: null, errors: errors });
    }

    var maxComment = Math.min(65535, u8.length - 22);
    var eocd = -1;
    for (var off = u8.length - 22; off >= u8.length - 22 - maxComment; off--) {
      if (readU32LE(u8, off) === 0x06054b50) {
        eocd = off;
        break;
      }
    }
    if (eocd === -1) {
      pushErr(errors, "INVALID_ZIP", "$", "ZIP EOCD record not found.");
      return Promise.resolve({ entries: null, errors: errors });
    }

    var totalEntries = readU16LE(u8, eocd + 10);
    var cdSize = readU32LE(u8, eocd + 12);
    var cdOffset = readU32LE(u8, eocd + 16);
    if (totalEntries > LIMITS.maxZipEntries) {
      pushErr(errors, "ZIP_TOO_MANY_ENTRIES", "$", "Archive exceeds max entry limit (" + LIMITS.maxZipEntries + ").");
      return Promise.resolve({ entries: null, errors: errors });
    }
    if (cdOffset + cdSize > eocd) {
      pushErr(errors, "INVALID_ZIP", "$", "ZIP Central Directory out of bounds.");
      return Promise.resolve({ entries: null, errors: errors });
    }

    var specs = [];
    var ptr = cdOffset;
    var totalUncomp = 0;

    for (var i = 0; i < totalEntries; i++) {
      if (ptr + 46 > cdOffset + cdSize || readU32LE(u8, ptr) !== 0x02014b50) {
        pushErr(errors, "INVALID_ZIP", "$", "Corrupted ZIP central directory entry.");
        return Promise.resolve({ entries: null, errors: errors });
      }
      var versionMadeBy = readU16LE(u8, ptr + 4);
      var flags = readU16LE(u8, ptr + 8);
      var method = readU16LE(u8, ptr + 10);
      var compSize = readU32LE(u8, ptr + 20);
      var uncompSize = readU32LE(u8, ptr + 24);
      var nameLen = readU16LE(u8, ptr + 28);
      var extraLen = readU16LE(u8, ptr + 30);
      var commentLen = readU16LE(u8, ptr + 32);
      var extAttr = readU32LE(u8, ptr + 38);
      var localOff = readU32LE(u8, ptr + 42);
      var rawName = utf8Decode(u8.subarray(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commentLen;

      var unixMode = (extAttr >>> 16) & 0o170000;
      if ((versionMadeBy >>> 8) === 3 && unixMode === 0o120000) {
        pushErr(errors, "SYMLINK_FORBIDDEN", rawName, "Symlink entry forbidden in .potepup archive.");
        continue;
      }
      if (rawName.endsWith("/")) {
        if (rawName.indexOf("..") !== -1 || rawName.charAt(0) === "/" || rawName.indexOf("\\") !== -1) {
          pushErr(errors, "PATH_TRAVERSAL", rawName, "Disallowed directory path inside archive.");
        }
        continue;
      }
      var isManifest = rawName === "manifest.json";
      var safeName = validateSafeRelativePath(rawName, "zip:" + rawName, errors, isManifest);
      if (!safeName) continue;

      if ((flags & 1) !== 0) {
        pushErr(errors, "ENCRYPTED_ZIP", safeName, "Encrypted ZIP entries are not supported.");
        continue;
      }
      if (method !== 0 && method !== 8) {
        pushErr(errors, "UNSUPPORTED_COMPRESSION", safeName, "Unsupported compression method " + method + ".");
        continue;
      }
      var maxEntry = isManifest ? LIMITS.maxManifestBytes : LIMITS.maxImageBytes;
      if (uncompSize > maxEntry) {
        pushErr(errors, "IMAGE_TOO_LARGE", safeName, "Archive entry exceeds byte limit.");
        continue;
      }
      totalUncomp += uncompSize;
      if (totalUncomp > LIMITS.maxPackBytes) {
        pushErr(errors, "PACK_TOO_LARGE", safeName, "Uncompressed archive exceeds 8 MB limit.");
        return Promise.resolve({ entries: null, errors: errors });
      }
      if (localOff + 30 > u8.length || readU32LE(u8, localOff) !== 0x04034b50) {
        pushErr(errors, "INVALID_ZIP", safeName, "Invalid local file header.");
        continue;
      }
      var lNameLen = readU16LE(u8, localOff + 26);
      var lExtraLen = readU16LE(u8, localOff + 28);
      var dStart = localOff + 30 + lNameLen + lExtraLen;
      var dEnd = dStart + compSize;
      if (dEnd > u8.length) {
        pushErr(errors, "INVALID_ZIP", safeName, "Compressed data out of bounds.");
        continue;
      }
      specs.push({ name: safeName, method: method, slice: u8.subarray(dStart, dEnd), maxEntry: maxEntry });
    }

    if (errors.length > 0) {
      return Promise.resolve({ entries: null, errors: errors });
    }

    var map = {};
    var chain = Promise.resolve();
    specs.forEach(function (sp) {
      chain = chain.then(function () {
        if (sp.method === 0) {
          map[sp.name] = new Uint8Array(sp.slice);
          return;
        }
        return inflateRawAsync(sp.slice, sp.maxEntry).then(function (inflated) {
          map[sp.name] = inflated;
        }, function (err) {
          pushErr(errors, "ZIP_DECOMPRESS_ERROR", sp.name, err && err.message ? err.message : String(err));
        });
      });
    });

    return chain.then(function () {
      return { entries: errors.length === 0 ? map : null, errors: errors };
    });
  }

  function normalizeDroppedName(file) {
    var raw = (file && (file.webkitRelativePath || file.relativePath || file.name)) || "";
    raw = String(raw).replace(/\\/g, "/");
    return raw;
  }

  function resolvePartFilesIntoManifest(manifest, binaryMap, errors) {
    var cloned = deepCloneSafe(manifest);
    var totalImageBytes = 0;

    function resolveOne(val, fieldPath) {
      if (typeof val !== "string") return val;
      if (/^\s*data\s*:/i.test(val)) return val;
      var safeRel = validateSafeRelativePath(val, fieldPath, errors, false);
      if (!safeRel) return val;
      var bytes = hasOwn(binaryMap, safeRel) ? binaryMap[safeRel] : null;
      if (!bytes) {
        // Fallback: match by basename if user multi-selected flat files (e.g., core.png instead of parts/core.png)
        var base = safeRel.split("/").pop();
        if (hasOwn(binaryMap, base)) bytes = binaryMap[base];
      }
      if (!bytes) {
        pushErr(errors, "MISSING_ASSET_FILE", fieldPath, 'Dropped files missing referenced image "' + safeRel + '".');
        return val;
      }
      var expectedFmt = safeRel.toLowerCase().endsWith(".webp") ? "webp" : "png";
      var info = inspectImageBytes(bytes, expectedFmt);
      if (!info.ok) {
        pushErr(errors, info.code, fieldPath, info.message);
        return val;
      }
      totalImageBytes += bytes.length;
      if (totalImageBytes > LIMITS.maxPackBytes) {
        pushErr(errors, "PACK_TOO_LARGE", fieldPath, "Combined image bytes exceed 8 MB pack limit.");
        return val;
      }
      var mime = info.format === "webp" ? "image/webp" : "image/png";
      return "data:" + mime + ";base64," + bytesToBase64(bytes);
    }

    if (isPlainObject(cloned.parts)) {
      var partKeys = ["core", "tail", "earLeft", "earRight"];
      for (var i = 0; i < partKeys.length; i++) {
        var pk = partKeys[i];
        if (cloned.parts[pk] !== undefined && cloned.parts[pk] !== null) {
          cloned.parts[pk] = resolveOne(cloned.parts[pk], "$.parts." + pk);
        }
      }
    }
    if (isPlainObject(cloned.frisbee) && isPlainObject(cloned.frisbee.poses)) {
      var poseKeys = Object.keys(cloned.frisbee.poses);
      for (var j = 0; j < poseKeys.length; j++) {
        var fk = poseKeys[j];
        cloned.frisbee.poses[fk] = resolveOne(cloned.frisbee.poses[fk], "$.frisbee.poses." + fk);
      }
    }
    return cloned;
  }

  /**
   * Parse dropped FileList / Array<File>:
   *   - Single JSON / .potepup-kb / .potepup.json bundle
   *   - Single .potepup / .zip archive
   *   - Multi-file manifest.json + PNG/WebP parts (flat selection or folder drop)
   */
  function parseDroppedFiles(fileList) {
    var files = [];
    if (fileList && typeof fileList.length === "number") {
      for (var i = 0; i < fileList.length; i++) {
        if (fileList[i]) files.push(fileList[i]);
      }
    }
    var sourceFiles = files.map(function (f) { return String(f.name || ""); });
    if (files.length === 0) {
      var emptyErrs = [{ code: "NO_FILES", path: "$", message: "No files were provided." }];
      return Promise.resolve({ ok: false, kind: "invalid", pack: null, validation: { valid: false, errors: emptyErrs, warnings: [] }, sourceFiles: [], errors: emptyErrs });
    }

    var totalRawSize = 0;
    for (var s = 0; s < files.length; s++) {
      totalRawSize += Number(files[s].size || 0);
    }
    if (totalRawSize > LIMITS.maxPackBytes) {
      var sizeErrs = [{ code: "PACK_TOO_LARGE", path: "$", message: "Dropped files exceed 8 MB total pack limit." }];
      return Promise.resolve({ ok: false, kind: "invalid", pack: null, validation: { valid: false, errors: sizeErrs, warnings: [] }, sourceFiles: sourceFiles, errors: sizeErrs });
    }

    // Single file mode: JSON / .potepup-kb / .potepup ZIP
    if (files.length === 1) {
      var single = files[0];
      var nameLower = String(single.name || "").toLowerCase();
      return readFileAsArrayBuffer(single).then(function (ab) {
        var u8 = new Uint8Array(ab);
        var isZip = u8.length >= 4 && readU32LE(u8, 0) === 0x04034b50;
        if (isZip || nameLower.endsWith(".zip")) {
          return parseZipOffline(u8).then(function (zipRes) {
            if (zipRes.errors.length > 0 || !zipRes.entries) {
              return {
                ok: false,
                kind: "invalid",
                pack: null,
                validation: { valid: false, errors: zipRes.errors, warnings: [] },
                sourceFiles: sourceFiles,
                errors: zipRes.errors
              };
            }
            var mBytes = zipRes.entries["manifest.json"];
            var errs = [];
            if (!mBytes) {
              pushErr(errs, "MISSING_MANIFEST", "$", "ZIP archive must contain manifest.json at root.");
              return { ok: false, kind: "invalid", pack: null, validation: { valid: false, errors: errs, warnings: [] }, sourceFiles: sourceFiles, errors: errs };
            }
            var manifest = safeParseJson(utf8Decode(mBytes), errs, "manifest.json");
            if (!manifest) {
              return { ok: false, kind: "invalid", pack: null, validation: { valid: false, errors: errs, warnings: [] }, sourceFiles: sourceFiles, errors: errs };
            }
            var bundled = resolvePartFilesIntoManifest(manifest, zipRes.entries, errs);
            if (errs.length > 0) {
              return { ok: false, kind: "skin", pack: null, validation: { valid: false, errors: errs, warnings: [] }, sourceFiles: sourceFiles, errors: errs };
            }
            var val = validateSkinPack(bundled);
            return {
              ok: val.valid,
              kind: val.valid ? "skin" : "invalid",
              pack: val.normalized,
              validation: val,
              sourceFiles: sourceFiles,
              errors: val.errors
            };
          });
        }

        // JSON bundle (skin or kb theme)
        var parseErrs = [];
        var obj = safeParseJson(utf8Decode(u8), parseErrs, single.name || "$");
        if (!obj) {
          return {
            ok: false,
            kind: "invalid",
            pack: null,
            validation: { valid: false, errors: parseErrs, warnings: [] },
            sourceFiles: sourceFiles,
            errors: parseErrs
          };
        }
        var detected = nameLower.endsWith(".potepup-kb") ? "kb" : detectPackKind(obj);
        if (detected === "kb") {
          var kbVal = validateKbThemePack(obj);
          return {
            ok: kbVal.valid,
            kind: kbVal.valid ? "kb" : "invalid",
            pack: kbVal.normalized,
            validation: kbVal,
            sourceFiles: sourceFiles,
            errors: kbVal.errors
          };
        }
        if (detected === "skin") {
          var skinVal = validateSkinPack(obj);
          return {
            ok: skinVal.valid,
            kind: skinVal.valid ? "skin" : "invalid",
            pack: skinVal.normalized,
            validation: skinVal,
            sourceFiles: sourceFiles,
            errors: skinVal.errors
          };
        }
        var unkErrs = [{ code: "UNKNOWN_PACK_TYPE", path: "$", message: "Unrecognized JSON pack format." }];
        return {
          ok: false,
          kind: "invalid",
          pack: null,
          validation: { valid: false, errors: unkErrs, warnings: [] },
          sourceFiles: sourceFiles,
          errors: unkErrs
        };
      });
    }

    // Multi-file mode: manifest.json + PNG/WebP images
    var manifestFile = null;
    var imageFiles = [];
    for (var fi = 0; fi < files.length; fi++) {
      var f = files[fi];
      var baseName = String(f.name || "").split("/").pop().toLowerCase();
      if (baseName === "manifest.json") {
        manifestFile = f;
      } else if (baseName.endsWith(".png") || baseName.endsWith(".webp")) {
        imageFiles.push(f);
      }
    }
    if (!manifestFile) {
      var noManErrs = [{ code: "MISSING_MANIFEST", path: "$", message: "Multi-file drop must include manifest.json." }];
      return Promise.resolve({
        ok: false,
        kind: "invalid",
        pack: null,
        validation: { valid: false, errors: noManErrs, warnings: [] },
        sourceFiles: sourceFiles,
        errors: noManErrs
      });
    }

    var errs = [];
    var binaryMap = {};
    var manifestRel = normalizeDroppedName(manifestFile);
    var rootPrefix = "";
    var slashIdx = manifestRel.lastIndexOf("/");
    if (slashIdx !== -1) {
      rootPrefix = manifestRel.slice(0, slashIdx + 1);
    }

    var readPromises = imageFiles.map(function (imgFile) {
      if (Number(imgFile.size || 0) > LIMITS.maxImageBytes) {
        pushErr(errs, "IMAGE_TOO_LARGE", String(imgFile.name || "image"), "Image file exceeds 2 MB limit.");
        return Promise.resolve();
      }
      return readFileAsArrayBuffer(imgFile).then(function (ab) {
        var u8 = new Uint8Array(ab);
        var rel = normalizeDroppedName(imgFile);
        if (rootPrefix && rel.indexOf(rootPrefix) === 0) {
          rel = rel.slice(rootPrefix.length);
        }
        if (rel.indexOf("..") !== -1 || rel.charAt(0) === "/") {
          pushErr(errs, "PATH_TRAVERSAL", rel, "Dropped filename contains forbidden path traversal.");
          return;
        }
        binaryMap[rel] = u8;
        var base = rel.split("/").pop();
        if (!hasOwn(binaryMap, base)) binaryMap[base] = u8;
      });
    });

    return Promise.all(readPromises).then(function () {
      return readFileAsArrayBuffer(manifestFile);
    }).then(function (mAb) {
      if (mAb.byteLength > LIMITS.maxManifestBytes) {
        pushErr(errs, "MANIFEST_TOO_LARGE", "manifest.json", "manifest.json exceeds 512 KB limit.");
      }
      if (errs.length > 0) {
        return { ok: false, kind: "skin", pack: null, validation: { valid: false, errors: errs, warnings: [] }, sourceFiles: sourceFiles, errors: errs };
      }
      var manifest = safeParseJson(utf8Decode(new Uint8Array(mAb)), errs, "manifest.json");
      if (!manifest) {
        return { ok: false, kind: "skin", pack: null, validation: { valid: false, errors: errs, warnings: [] }, sourceFiles: sourceFiles, errors: errs };
      }
      var bundled = resolvePartFilesIntoManifest(manifest, binaryMap, errs);
      if (errs.length > 0) {
        return { ok: false, kind: "skin", pack: null, validation: { valid: false, errors: errs, warnings: [] }, sourceFiles: sourceFiles, errors: errs };
      }
      var val = validateSkinPack(bundled);
      return {
        ok: val.valid,
        kind: val.valid ? "skin" : "invalid",
        pack: val.normalized,
        validation: val,
        sourceFiles: sourceFiles,
        errors: val.errors
      };
    });
  }

  // =========================================================================
  // Isolated localStorage persistence with strict capacity & corruption guard
  // =========================================================================
  function getStorage(options) {
    if (options && options.storage) return options.storage;
    try {
      return global.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  function storageItemKey(kind, id) {
    return STORAGE_PREFIX + kind + ":" + id;
  }

  function readStorageIndex(storage) {
    if (!storage) return [];
    try {
      var raw = storage.getItem(STORAGE_INDEX_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (entry) {
        return (
          isPlainObject(entry) &&
          typeof entry.id === "string" &&
          ID_REGEX.test(entry.id) &&
          (entry.kind === "skin" || entry.kind === "kb")
        );
      });
    } catch (e) {
      return [];
    }
  }

  function saveCustomPack(pack, options) {
    var opts = options || {};
    var storage = getStorage(opts);
    if (!storage) {
      return {
        ok: false,
        errors: [{ code: "STORAGE_UNAVAILABLE", path: "$", message: "localStorage is unavailable." }]
      };
    }

    var detected = detectPackKind(pack);
    var validation = detected === "kb" ? validateKbThemePack(pack) : validateSkinPack(pack);
    if (!validation.valid || !validation.normalized) {
      return { ok: false, errors: validation.errors };
    }

    var kind = validation.kind;
    var norm = validation.normalized;
    var serialized = JSON.stringify(norm);
    var entryBytes = utf8ByteLength(serialized);
    var maxStorageBytes = isFiniteNum(opts.maxStorageBytes) ? opts.maxStorageBytes : LIMITS.maxStorageBytes;
    var maxStoredPacks = isFiniteNum(opts.maxStoredPacks) ? opts.maxStoredPacks : LIMITS.maxStoredPacks;

    var index = readStorageIndex(storage);
    var existingIdx = -1;
    var usedBytes = 0;
    for (var i = 0; i < index.length; i++) {
      if (index[i].kind === kind && index[i].id === norm.id) {
        existingIdx = i;
      } else {
        usedBytes += Number(index[i].sizeBytes || 0);
      }
    }

    if (existingIdx === -1 && index.length >= maxStoredPacks) {
      return {
        ok: false,
        errors: [{ code: "STORAGE_COUNT_LIMIT", path: "$", message: "Custom pack limit (" + maxStoredPacks + ") reached." }]
      };
    }
    if (usedBytes + entryBytes > maxStorageBytes) {
      return {
        ok: false,
        errors: [{ code: "STORAGE_QUOTA_LIMIT", path: "$", message: "Saving pack exceeds localStorage safety budget (" + maxStorageBytes + " bytes)." }]
      };
    }

    var itemKey = storageItemKey(kind, norm.id);
    var meta = {
      id: norm.id,
      kind: kind,
      name: norm.name,
      schemaVersion: norm.schemaVersion,
      savedAt: Date.now(),
      sizeBytes: entryBytes
    };
    var nextIndex = index.slice();
    if (existingIdx !== -1) nextIndex[existingIdx] = meta;
    else nextIndex.push(meta);

    try {
      storage.setItem(itemKey, serialized);
      storage.setItem(STORAGE_INDEX_KEY, JSON.stringify(nextIndex));
    } catch (err) {
      try {
        if (existingIdx === -1) storage.removeItem(itemKey);
      } catch (cleanupErr) {
        // Ignore cleanup failure
      }
      return {
        ok: false,
        errors: [{ code: "STORAGE_QUOTA_EXCEEDED", path: "$", message: "Browser localStorage quota exceeded: " + (err && err.message ? err.message : String(err)) }]
      };
    }

    return {
      ok: true,
      kind: kind,
      id: norm.id,
      bytesUsed: usedBytes + entryBytes,
      pack: norm
    };
  }

  function listCustomPacks(kind, options) {
    var opts = isPlainObject(kind) ? kind : (options || {});
    var filterKind = typeof kind === "string" ? kind : (opts.kind || null);
    var storage = getStorage(opts);
    if (!storage) return [];

    var index = readStorageIndex(storage);
    var results = [];
    for (var i = 0; i < index.length; i++) {
      var meta = index[i];
      if (filterKind && meta.kind !== filterKind) continue;
      try {
        var raw = storage.getItem(storageItemKey(meta.kind, meta.id));
        if (!raw) continue;
        var parseErrs = [];
        var obj = safeParseJson(raw, parseErrs, meta.id);
        if (!obj) continue;
        results.push({
          id: meta.id,
          kind: meta.kind,
          name: meta.name,
          schemaVersion: meta.schemaVersion,
          savedAt: meta.savedAt,
          sizeBytes: meta.sizeBytes,
          pack: obj
        });
      } catch (e) {
        // Skip corrupted record cleanly
      }
    }
    results.sort(function (a, b) { return (b.savedAt || 0) - (a.savedAt || 0); });
    return results;
  }

  function removeCustomPack(id, kind, options) {
    var opts = isPlainObject(kind) ? kind : (options || {});
    var targetKind = typeof kind === "string" ? kind : (opts.kind || null);
    var storage = getStorage(opts);
    if (!storage || typeof id !== "string" || !ID_REGEX.test(id)) {
      return { ok: false, removed: false, id: id };
    }
    var index = readStorageIndex(storage);
    var next = [];
    var removed = false;
    for (var i = 0; i < index.length; i++) {
      var m = index[i];
      if (m.id === id && (!targetKind || m.kind === targetKind)) {
        try { storage.removeItem(storageItemKey(m.kind, m.id)); } catch (e) {}
        removed = true;
      } else {
        next.push(m);
      }
    }
    if (removed) {
      try { storage.setItem(STORAGE_INDEX_KEY, JSON.stringify(next)); } catch (e) {}
    }
    return { ok: true, removed: removed, id: id };
  }

  // =========================================================================
  // Offline Drag & Drop Zone (zero innerHTML, structured callbacks only)
  // =========================================================================
  function collectEntryFiles(entry, prefix) {
    return new Promise(function (resolve) {
      if (!entry) { resolve([]); return; }
      if (entry.isFile && typeof entry.file === "function") {
        entry.file(function (f) {
          if (prefix && !f.webkitRelativePath) {
            try { Object.defineProperty(f, "relativePath", { value: prefix + f.name }); } catch (e) {}
          }
          resolve([f]);
        }, function () { resolve([]); });
        return;
      }
      if (entry.isDirectory && typeof entry.createReader === "function") {
        var reader = entry.createReader();
        var collected = [];
        var readBatch = function () {
          reader.readEntries(function (batch) {
            if (!batch || batch.length === 0) {
              Promise.all(collected.map(function (child) {
                return collectEntryFiles(child, (prefix || "") + entry.name + "/");
              })).then(function (nested) {
                var flat = [];
                for (var i = 0; i < nested.length; i++) flat = flat.concat(nested[i]);
                resolve(flat);
              });
              return;
            }
            for (var b = 0; b < batch.length; b++) collected.push(batch[b]);
            readBatch();
          }, function () { resolve([]); });
        };
        readBatch();
        return;
      }
      resolve([]);
    });
  }

  function extractDroppedFilesFromEvent(evt) {
    var dt = evt && evt.dataTransfer;
    if (!dt) return Promise.resolve([]);
    if (dt.items && dt.items.length > 0 && typeof dt.items[0].webkitGetAsEntry === "function") {
      var entries = [];
      for (var i = 0; i < dt.items.length; i++) {
        var entry = dt.items[i].webkitGetAsEntry();
        if (entry) entries.push(entry);
      }
      if (entries.length > 0) {
        return Promise.all(entries.map(function (e) { return collectEntryFiles(e, ""); })).then(function (lists) {
          var flat = [];
          for (var k = 0; k < lists.length; k++) flat = flat.concat(lists[k]);
          return flat;
        });
      }
    }
    var list = dt.files || [];
    var out = [];
    for (var f = 0; f < list.length; f++) out.push(list[f]);
    return Promise.resolve(out);
  }

  function attachDropZone(el, callbacks) {
    if (!el || typeof el.addEventListener !== "function") {
      throw new Error("[PotePupSkinLoader] attachDropZone requires a valid DOM element.");
    }
    var cb = callbacks || {};
    var dragDepth = 0;

    function setActive(active) {
      if (el.dataset) {
        if (active) el.dataset.ppDropActive = "true";
        else delete el.dataset.ppDropActive;
      }
      if (el.classList) {
        if (active) el.classList.add("pp-drop-active");
        else el.classList.remove("pp-drop-active");
      }
      if (typeof cb.onDragStateChange === "function") cb.onDragStateChange(active);
    }

    function onDragEnter(e) {
      if (e && typeof e.preventDefault === "function") e.preventDefault();
      dragDepth += 1;
      if (dragDepth === 1) setActive(true);
    }

    function onDragOver(e) {
      if (e && typeof e.preventDefault === "function") e.preventDefault();
      if (e && e.dataTransfer) {
        try { e.dataTransfer.dropEffect = "copy"; } catch (err) {}
      }
    }

    function onDragLeave(e) {
      if (e && typeof e.preventDefault === "function") e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) setActive(false);
    }

    function onDrop(e) {
      if (e && typeof e.preventDefault === "function") e.preventDefault();
      dragDepth = 0;
      setActive(false);
      return extractDroppedFilesFromEvent(e).then(function (files) {
        if (typeof cb.onImportStart === "function") cb.onImportStart(files);
        return parseDroppedFiles(files);
      }).then(function (result) {
        if (result.ok && result.kind === "skin" && typeof cb.onSkinPack === "function") {
          cb.onSkinPack(result.pack, result.validation, result);
        } else if (result.ok && result.kind === "kb" && typeof cb.onKbThemePack === "function") {
          cb.onKbThemePack(result.pack, result.validation, result);
        } else if (!result.ok && typeof cb.onError === "function") {
          cb.onError(result.errors, result);
        }
        return result;
      }, function (err) {
        var errs = [{ code: "DROP_ERROR", path: "$", message: err && err.message ? err.message : String(err) }];
        if (typeof cb.onError === "function") cb.onError(errs, null);
        return { ok: false, kind: "invalid", pack: null, errors: errs };
      });
    }

    el.addEventListener("dragenter", onDragEnter);
    el.addEventListener("dragover", onDragOver);
    el.addEventListener("dragleave", onDragLeave);
    el.addEventListener("drop", onDrop);

    return function detach() {
      el.removeEventListener("dragenter", onDragEnter);
      el.removeEventListener("dragover", onDragOver);
      el.removeEventListener("dragleave", onDragLeave);
      el.removeEventListener("drop", onDrop);
      setActive(false);
    };
  }

  /**
   * Convert a validated skin pack into runtime objects aligned 1:1 with
   * window.PotePup.BREEDS[id] and window.PotePup.BREED_ASSETS[id].
   */
  function toRuntimeBreed(pack) {
    var val = validateSkinPack(pack);
    if (!val.valid || !val.normalized) {
      return { ok: false, errors: val.errors, preset: null, asset: null };
    }
    var p = val.normalized;
    var preset = {
      id: p.id,
      name: p.name,
      nameEn: p.nameEn || p.name,
      sizeClass: p.sizeClass,
      badgeColor: p.badgeColor || p.palette.furSecondary,
      proportions: deepCloneSafe(p.proportions),
      anchors: deepCloneSafe(p.anchors),
      components: deepCloneSafe(p.components),
      palette: deepCloneSafe(p.palette),
      physics: deepCloneSafe(p.physics),
      irisColor: p.irisColor || (p.components && p.components.irisColor) || (p.palette && p.palette.irisColor) || null
    };
    var asset = {
      id: p.id,
      ink: p.palette.ink,
      legPrimary: p.palette.legPrimary,
      legShade: p.palette.legShade,
      neckWarp: deepCloneSafe(p.neckWarp),
      nearMaskY: p.nearMaskY.slice(),
      mouth: deepCloneSafe(p.mouth),
      face: {},
      images: {
        core: p.parts.core,
        tail: p.parts.tail,
        earLeft: p.parts.earLeft || null,
        earRight: p.parts.earRight || null
      },
      placements: {
        tail: deepCloneSafe(p.placements.tail),
        earLeft: p.placements.earLeft ? deepCloneSafe(p.placements.earLeft) : null,
        earRight: p.placements.earRight ? deepCloneSafe(p.placements.earRight) : null
      }
    };
    if (p.anchors.noseGeom) {
      asset.noseGeom = deepCloneSafe(p.anchors.noseGeom);
    }
    if (p.headphoneSpec) {
      preset.headphoneSpec = deepCloneSafe(p.headphoneSpec);
    }
    if (p.diyZones) {
      var tinterRt = global.PotePupZoneTinter || (global.PotePup && global.PotePup.ZoneTinter);
      var normDiy = (tinterRt && typeof tinterRt.normalizeDiyZones === "function")
        ? tinterRt.normalizeDiyZones(p.diyZones)
        : deepCloneSafe(p.diyZones);
      preset.diyZones = normDiy;
      asset.diyZones = deepCloneSafe(normDiy);
    }
    if (p.frisbee) {
      asset.frisbee = deepCloneSafe(p.frisbee);
    }
    return { ok: true, errors: [], preset: preset, asset: asset };
  }

  global.PotePupSkinLoader = Object.freeze({
    SCHEMA_VERSION: SCHEMA_VERSION,
    LIMITS: LIMITS,
    isStrictColor: isStrictColor,
    validateSkinPack: validateSkinPack,
    validateKbThemePack: validateKbThemePack,
    parseDroppedFiles: parseDroppedFiles,
    saveCustomPack: saveCustomPack,
    listCustomPacks: listCustomPacks,
    removeCustomPack: removeCustomPack,
    attachDropZone: attachDropZone,
    toRuntimeBreed: toRuntimeBreed
  });
})(typeof window !== "undefined" ? window : globalThis);
