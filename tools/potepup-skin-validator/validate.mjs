#!/usr/bin/env node
/**
 * PotePup Custom Skin Pack (.potepup) & Keyboard Theme Pack (.potepup-kb) Validator
 * Zero third-party dependencies (Node.js built-ins only).
 *
 * Supports:
 *   - Single-file JSON bundle (skin pack or .potepup-kb keyboard theme)
 *   - Unpacked skin pack directory (containing manifest.json + PNG/WebP parts)
 *   - Packaged .potepup ZIP archive (Store method 0 & Deflate method 8)
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

export const SCHEMA_VERSION = 1;

export const LIMITS = Object.freeze({
  maxImageBytes: 2 * 1024 * 1024, // 2 MB per PNG/WebP
  maxPackBytes: 8 * 1024 * 1024,  // 8 MB total pack (uncompressed)
  maxManifestBytes: 512 * 1024,   // 512 KB for directory/zip manifest.json or .potepup-kb
  maxImageDimension: 2048,        // 2048 x 2048 px
  maxZipEntries: 64,
  maxDepth: 20,
  canvasSize: 416,
  stageWidth: 540,
  stageHeight: 472,
  builtinBreeds: Object.freeze(["golden", "samoyed", "husky", "malamute", "jack_russell", "shepherd"]),
  reservedKbThemes: Object.freeze(["default", "warm_cream", "builtin"])
});

export const ID_REGEX = /^[a-z0-9_-]{2,32}$/;
const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGBA_COLOR_REGEX = /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0|1|0?\.\d+|1\.0+)\s*\)$/;
const DATA_IMAGE_REGEX = /^data:image\/(png|webp);base64,([A-Za-z0-9+/=\r\n]+)$/;
const POISON_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const VALID_SIZE_CLASSES = new Set(["S", "M", "L"]);
const VALID_EYE_STYLES = new Set(["bean", "almond", "almond_whale"]);
const VALID_RGB_MODES = new Set(["off", "static", "breathe", "wave", "reactive", "rainbow"]);
const VALID_DIY_MUZZLE_STYLES = new Set(["none", "soft_mask", "snout_patch", "bridge_mask"]);
const VALID_DIY_BROW_STYLES = new Set(["none", "pip_dots", "arch_brows"]);
const VALID_DIY_CHEEK_STYLES = new Set(["none", "soft_blush", "cheek_patch"]);
const VALID_DIY_FUR_ZONES = new Set([
  "crown", "faceBase", "backSaddle", "chestBelly", "hindLeg",
  "earsOuter", "earsInner", "tailBase", "tailTip"
]);

const FORBIDDEN_STRING_PATTERNS = [
  { code: "EXTERNAL_URL", re: /\bhttps?:\/\//i, label: "external HTTP(S) URL" },
  { code: "EXTERNAL_URL", re: /\bftp:\/\//i, label: "external FTP URL" },
  { code: "EXTERNAL_URL", re: /\bfile:\/\//i, label: "local file:// URL" },
  { code: "EXTERNAL_URL", re: /^\s*\/\//, label: "protocol-relative URL" },
  { code: "SCRIPT_INJECTION", re: /\bjavascript\s*:/i, label: "javascript: URI" },
  { code: "SCRIPT_INJECTION", re: /\bvbscript\s*:/i, label: "vbscript: URI" },
  { code: "SCRIPT_INJECTION", re: /data\s*:\s*(?:text\/html|application\/javascript|text\/javascript)/i, label: "executable data: URI" },
  { code: "SVG_FORBIDDEN", re: /data\s*:\s*image\/svg\+xml/i, label: "data:image/svg+xml URI" },
  { code: "XSS_TAG", re: /<\s*\/?\s*(?:script|iframe|object|embed|svg|style|link|meta)\b/i, label: "disallowed HTML/SVG tag" },
  { code: "XSS_HANDLER", re: /\bon[a-z]{2,20}\s*=/i, label: "inline event handler attribute" },
  { code: "CSS_INJECTION", re: /\bexpression\s*\(/i, label: "CSS expression()" },
  { code: "CSS_INJECTION", re: /@import\b/i, label: "CSS @import" }
];

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pushErr(errors, code, fieldPath, message) {
  errors.push({ code, path: fieldPath, message });
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function isFiniteNum(v) {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Parse JSON safely while rejecting prototype pollution keys in raw JSON text.
 */
export function safeParseJson(rawText, errors, label = "$") {
  if (typeof rawText !== "string") {
    pushErr(errors, "INVALID_JSON", label, "Input must be a UTF-8 JSON string.");
    return null;
  }
  if (rawText.includes("\0")) {
    pushErr(errors, "NULL_BYTE", label, "JSON text contains forbidden null byte.");
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText, (key, value) => {
      if (POISON_KEYS.has(key)) {
        const err = new Error(`Forbidden prototype-pollution key "${key}"`);
        err.code = "PROTOTYPE_POLLUTION";
        throw err;
      }
      return value;
    });
  } catch (err) {
    if (err && err.code === "PROTOTYPE_POLLUTION") {
      pushErr(errors, "PROTOTYPE_POLLUTION", label, err.message);
    } else {
      pushErr(errors, "INVALID_JSON", label, `Failed to parse JSON: ${err.message}`);
    }
    return null;
  }
  if (!isPlainObject(parsed)) {
    pushErr(errors, "INVALID_ROOT", label, "Top-level JSON value must be an object.");
    return null;
  }
  return parsed;
}

/**
 * Strict color validator: ONLY #RGB, #RRGGBB, #RRGGBBAA, or rgba(r, g, b, a).
 * Blocks CSS injection (semicolons, url(), expression(), var(), named keywords, etc.).
 */
export function isStrictColor(value) {
  if (typeof value !== "string" || value.length > 48) return false;
  if (HEX_COLOR_REGEX.test(value)) return true;
  const m = RGBA_COLOR_REGEX.exec(value);
  if (!m) return false;
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  const a = Number(m[4]);
  return r >= 0 && r <= 255 && g >= 0 && g <= 255 && b >= 0 && b <= 255 && Number.isFinite(a) && a >= 0 && a <= 1;
}

function validateColorField(value, fieldPath, errors, { nullable = false } = {}) {
  if (value === null && nullable) return;
  if (!isStrictColor(value)) {
    pushErr(
      errors,
      "INVALID_COLOR",
      fieldPath,
      `Color must be strict #RGB, #RRGGBB, #RRGGBBAA, or rgba(r,g,b,a) (got ${JSON.stringify(value)}).`
    );
  }
}

function validateColorOrGradient(value, fieldPath, errors, { optional = false } = {}) {
  if (value === undefined && optional) return;
  if (typeof value === "string") {
    validateColorField(value, fieldPath, errors);
    return;
  }
  if (Array.isArray(value) && value.length >= 2 && value.length <= 5) {
    value.forEach((c, idx) => validateColorField(c, `${fieldPath}[${idx}]`, errors));
    return;
  }
  pushErr(errors, "INVALID_COLOR", fieldPath, "Expected a strict color string or 2–5 stop color array.");
}

function validateNumberInRange(value, min, max, fieldPath, errors, { optional = false } = {}) {
  if (value === undefined && optional) return;
  if (!isFiniteNum(value) || value < min || value > max) {
    pushErr(errors, "OUT_OF_RANGE", fieldPath, `Expected finite number in [${min}, ${max}] (got ${JSON.stringify(value)}).`);
  }
}

function validatePoint(pt, xMin, xMax, yMin, yMax, fieldPath, errors, { nullable = false } = {}) {
  if (pt === null && nullable) return;
  if (!isPlainObject(pt)) {
    pushErr(errors, "INVALID_ANCHOR", fieldPath, "Expected point object { x, y }.");
    return;
  }
  validateNumberInRange(pt.x, xMin, xMax, `${fieldPath}.x`, errors);
  validateNumberInRange(pt.y, yMin, yMax, `${fieldPath}.y`, errors);
}

function validateEye(eye, fieldPath, errors) {
  if (!isPlainObject(eye)) {
    pushErr(errors, "INVALID_ANCHOR", fieldPath, "Expected eye object { cx, cy, rx, ry }.");
    return;
  }
  validateNumberInRange(eye.cx, 0, LIMITS.canvasSize, `${fieldPath}.cx`, errors);
  validateNumberInRange(eye.cy, 0, LIMITS.canvasSize, `${fieldPath}.cy`, errors);
  validateNumberInRange(eye.rx, 1, 60, `${fieldPath}.rx`, errors);
  validateNumberInRange(eye.ry, 1, 60, `${fieldPath}.ry`, errors);
  validateNumberInRange(eye.pupilR, 0.5, 40, `${fieldPath}.pupilR`, errors, { optional: true });
  validateNumberInRange(eye.irisScaleX, 0.2, 2.5, `${fieldPath}.irisScaleX`, errors, { optional: true });
  validateNumberInRange(eye.irisScaleY, 0.2, 2.5, `${fieldPath}.irisScaleY`, errors, { optional: true });
  validateNumberInRange(eye.tiltDeg, -60, 60, `${fieldPath}.tiltDeg`, errors, { optional: true });
}

function validatePlacement(pl, fieldPath, errors, { nullable = false } = {}) {
  if ((pl === null || pl === undefined) && nullable) return;
  if (!isPlainObject(pl)) {
    pushErr(errors, "INVALID_PLACEMENT", fieldPath, "Expected placement object { x, y, w, h, cx, cy }.");
    return;
  }
  validateNumberInRange(pl.x, -200, 600, `${fieldPath}.x`, errors);
  validateNumberInRange(pl.y, -200, 600, `${fieldPath}.y`, errors);
  validateNumberInRange(pl.w, 1, 500, `${fieldPath}.w`, errors);
  validateNumberInRange(pl.h, 1, 500, `${fieldPath}.h`, errors);
  validateNumberInRange(pl.cx, -200, 600, `${fieldPath}.cx`, errors);
  validateNumberInRange(pl.cy, -200, 600, `${fieldPath}.cy`, errors);
  validateNumberInRange(pl.rotDeg, -180, 180, `${fieldPath}.rotDeg`, errors, { optional: true });
  validateNumberInRange(pl.scale1024, 0.05, 4, `${fieldPath}.scale1024`, errors, { optional: true });
  validateNumberInRange(pl.cx1024, -512, 1536, `${fieldPath}.cx1024`, errors, { optional: true });
  validateNumberInRange(pl.cy1024, -512, 1536, `${fieldPath}.cy1024`, errors, { optional: true });
}

export function validateDiyZonesObject(diy, fieldPath, errors) {
  if (diy === undefined || diy === null) return;
  if (!isPlainObject(diy)) {
    pushErr(errors, "INVALID_DIY_ZONES", fieldPath, "diyZones must be a JSON object if provided.");
    return;
  }
  if (diy.enabled !== undefined && typeof diy.enabled !== "boolean") {
    pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.enabled`, "diyZones.enabled must be a boolean.");
  }
  if (diy.furZonesBaked !== undefined && typeof diy.furZonesBaked !== "boolean") {
    pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.furZonesBaked`, "diyZones.furZonesBaked must be a boolean.");
  }

  if (diy.muzzle !== undefined && diy.muzzle !== null) {
    if (!isPlainObject(diy.muzzle)) {
      pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.muzzle`, "diyZones.muzzle must be an object.");
    } else {
      const mz = diy.muzzle;
      if (mz.style !== undefined && (typeof mz.style !== "string" || !VALID_DIY_MUZZLE_STYLES.has(mz.style))) {
        pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.muzzle.style`, `muzzle.style must be one of: ${[...VALID_DIY_MUZZLE_STYLES].join(", ")}.`);
      }
      if (mz.color !== undefined) validateColorField(mz.color, `${fieldPath}.muzzle.color`, errors);
      if (mz.bridgeColor !== undefined) validateColorField(mz.bridgeColor, `${fieldPath}.muzzle.bridgeColor`, errors, { nullable: true });
      validateNumberInRange(mz.opacity, 0, 1, `${fieldPath}.muzzle.opacity`, errors, { optional: true });
      validateNumberInRange(mz.rx, 2, 160, `${fieldPath}.muzzle.rx`, errors, { optional: true });
      validateNumberInRange(mz.ry, 2, 160, `${fieldPath}.muzzle.ry`, errors, { optional: true });
      validateNumberInRange(mz.offsetX, -160, 160, `${fieldPath}.muzzle.offsetX`, errors, { optional: true });
      validateNumberInRange(mz.offsetY, -160, 160, `${fieldPath}.muzzle.offsetY`, errors, { optional: true });
      validateNumberInRange(mz.feather, 0, 1, `${fieldPath}.muzzle.feather`, errors, { optional: true });
      validateNumberInRange(mz.parallax, 0, 3, `${fieldPath}.muzzle.parallax`, errors, { optional: true });
      if (mz.syncLipCover !== undefined && typeof mz.syncLipCover !== "boolean") {
        pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.muzzle.syncLipCover`, "muzzle.syncLipCover must be a boolean.");
      }
    }
  }

  if (diy.brows !== undefined && diy.brows !== null) {
    if (!isPlainObject(diy.brows)) {
      pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.brows`, "diyZones.brows must be an object.");
    } else {
      const br = diy.brows;
      if (br.style !== undefined && (typeof br.style !== "string" || !VALID_DIY_BROW_STYLES.has(br.style))) {
        pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.brows.style`, `brows.style must be one of: ${[...VALID_DIY_BROW_STYLES].join(", ")}.`);
      }
      if (br.color !== undefined) validateColorField(br.color, `${fieldPath}.brows.color`, errors);
      validateNumberInRange(br.size, 0.2, 4.0, `${fieldPath}.brows.size`, errors, { optional: true });
      validateNumberInRange(br.offsetX, -120, 120, `${fieldPath}.brows.offsetX`, errors, { optional: true });
      validateNumberInRange(br.offsetY, -120, 120, `${fieldPath}.brows.offsetY`, errors, { optional: true });
      validateNumberInRange(br.opacity, 0, 1, `${fieldPath}.brows.opacity`, errors, { optional: true });
    }
  }

  if (diy.cheeks !== undefined && diy.cheeks !== null) {
    if (!isPlainObject(diy.cheeks)) {
      pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.cheeks`, "diyZones.cheeks must be an object.");
    } else {
      const ck = diy.cheeks;
      if (ck.style !== undefined && (typeof ck.style !== "string" || !VALID_DIY_CHEEK_STYLES.has(ck.style))) {
        pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.cheeks.style`, `cheeks.style must be one of: ${[...VALID_DIY_CHEEK_STYLES].join(", ")}.`);
      }
      if (ck.color !== undefined) validateColorField(ck.color, `${fieldPath}.cheeks.color`, errors);
      validateNumberInRange(ck.size, 0.2, 4.0, `${fieldPath}.cheeks.size`, errors, { optional: true });
      validateNumberInRange(ck.offsetX, -120, 120, `${fieldPath}.cheeks.offsetX`, errors, { optional: true });
      validateNumberInRange(ck.offsetY, -120, 120, `${fieldPath}.cheeks.offsetY`, errors, { optional: true });
      validateNumberInRange(ck.opacity, 0, 1, `${fieldPath}.cheeks.opacity`, errors, { optional: true });
    }
  }

  if (diy.eyes !== undefined && diy.eyes !== null) {
    if (!isPlainObject(diy.eyes)) {
      pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.eyes`, "diyZones.eyes must be an object.");
    } else {
      if (diy.eyes.leftColor !== undefined) validateColorField(diy.eyes.leftColor, `${fieldPath}.eyes.leftColor`, errors, { nullable: true });
      if (diy.eyes.rightColor !== undefined) validateColorField(diy.eyes.rightColor, `${fieldPath}.eyes.rightColor`, errors, { nullable: true });
    }
  }

  if (diy.pawSocks !== undefined && diy.pawSocks !== null) {
    if (!isPlainObject(diy.pawSocks)) {
      pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.pawSocks`, "diyZones.pawSocks must be an object.");
    } else {
      const ps = diy.pawSocks;
      if (ps.enabled !== undefined && typeof ps.enabled !== "boolean") {
        pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.pawSocks.enabled`, "pawSocks.enabled must be a boolean.");
      }
      if (ps.color !== undefined) validateColorField(ps.color, `${fieldPath}.pawSocks.color`, errors);
      validateNumberInRange(ps.length, 0, 1, `${fieldPath}.pawSocks.length`, errors, { optional: true });
    }
  }

  if (diy.furZones !== undefined && diy.furZones !== null) {
    if (!isPlainObject(diy.furZones)) {
      pushErr(errors, "INVALID_DIY_ZONES", `${fieldPath}.furZones`, "diyZones.furZones must be an object.");
    } else {
      for (const [fk, fz] of Object.entries(diy.furZones)) {
        const fPath = `${fieldPath}.furZones.${fk}`;
        if (!VALID_DIY_FUR_ZONES.has(fk)) {
          pushErr(errors, "INVALID_DIY_ZONES", fPath, `Unknown furZones key "${fk}".`);
          continue;
        }
        if (!isPlainObject(fz)) {
          pushErr(errors, "INVALID_DIY_ZONES", fPath, "Fur zone entry must be an object.");
          continue;
        }
        if (fz.enabled !== undefined && typeof fz.enabled !== "boolean") {
          pushErr(errors, "INVALID_DIY_ZONES", `${fPath}.enabled`, "enabled must be a boolean.");
        }
        if (fz.color !== undefined) validateColorField(fz.color, `${fPath}.color`, errors);
        validateNumberInRange(fz.strength, 0, 1, `${fPath}.strength`, errors, { optional: true });
        if (fk === "backSaddle") validateNumberInRange(fz.depth, 0, 1, `${fPath}.depth`, errors, { optional: true });
        if (fk === "tailTip") validateNumberInRange(fz.ratio, 0, 1, `${fPath}.ratio`, errors, { optional: true });
      }
    }
  }
}

/**
 * Recursively scan object tree for prototype pollution keys, null bytes,
 * external URLs, XSS tags/handlers, and script/CSS injection payloads.
 */
function scanSecurityTree(node, fieldPath, errors, depth = 0, allowImageDataUriPaths = null) {
  if (depth > LIMITS.maxDepth) {
    pushErr(errors, "MAX_DEPTH", fieldPath, `Object nesting exceeds limit (${LIMITS.maxDepth}).`);
    return;
  }
  if (typeof node === "string") {
    if (node.includes("\0")) {
      pushErr(errors, "NULL_BYTE", fieldPath, "String contains forbidden null byte.");
      return;
    }
    // Check if this field is a legitimate inline image data URI
    const isImageField = allowImageDataUriPaths && allowImageDataUriPaths(fieldPath);
    if (/^\s*data\s*:/i.test(node)) {
      if (!isImageField) {
        pushErr(errors, "FORBIDDEN_DATA_URI", fieldPath, "data: URIs are only permitted on image part fields.");
        return;
      }
      if (!DATA_IMAGE_REGEX.test(node)) {
        pushErr(
          errors,
          "UNSAFE_DATA_URI",
          fieldPath,
          "Only base64 data:image/png or data:image/webp URIs are allowed (SVG/HTML/JS rejected)."
        );
        return;
      }
      // Valid PNG/WebP data URI — skip text pattern scan on huge base64 body
      return;
    }

    for (const pat of FORBIDDEN_STRING_PATTERNS) {
      if (pat.re.test(node)) {
        pushErr(errors, pat.code, fieldPath, `Rejected forbidden ${pat.label}.`);
      }
    }
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      scanSecurityTree(node[i], `${fieldPath}[${i}]`, errors, depth + 1, allowImageDataUriPaths);
    }
    return;
  }
  if (isPlainObject(node)) {
    for (const key of Object.keys(node)) {
      if (POISON_KEYS.has(key)) {
        pushErr(errors, "PROTOTYPE_POLLUTION", `${fieldPath}.${key}`, `Forbidden key "${key}".`);
        continue;
      }
      scanSecurityTree(node[key], `${fieldPath}.${key}`, errors, depth + 1, allowImageDataUriPaths);
    }
  }
}

/**
 * Validate a relative asset path inside a directory or ZIP pack.
 * Strictly blocks path traversal (..), absolute paths, Windows drives, backslashes, URL schemes, and non-PNG/WebP files.
 */
export function validateSafeRelativePath(relPath, fieldPath, errors, { allowManifest = false } = {}) {
  if (typeof relPath !== "string" || relPath.length === 0 || relPath.length > 240) {
    pushErr(errors, "INVALID_PATH", fieldPath, "Asset path must be a non-empty relative path (<= 240 chars).");
    return null;
  }
  if (relPath.includes("\0")) {
    pushErr(errors, "PATH_TRAVERSAL", fieldPath, "Path contains null byte.");
    return null;
  }
  if (relPath.includes("\\")) {
    pushErr(errors, "PATH_TRAVERSAL", fieldPath, "Backslashes are not allowed in pack paths; use forward slashes.");
    return null;
  }
  if (relPath.startsWith("/") || /^[A-Za-z]:/.test(relPath) || relPath.startsWith("~")) {
    pushErr(errors, "PATH_TRAVERSAL", fieldPath, "Absolute or home-relative paths are forbidden.");
    return null;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(relPath)) {
    pushErr(errors, "EXTERNAL_URL", fieldPath, "URI schemes are forbidden in relative file paths.");
    return null;
  }
  const segments = relPath.split("/");
  for (const seg of segments) {
    if (seg === "" || seg === "." || seg === "..") {
      pushErr(errors, "PATH_TRAVERSAL", fieldPath, `Path traversal or invalid segment "${seg}" in "${relPath}".`);
      return null;
    }
  }
  const ext = path.posix.extname(relPath).toLowerCase();
  if (!allowManifest && ext !== ".png" && ext !== ".webp") {
    pushErr(errors, "INVALID_IMAGE_EXT", fieldPath, `Only .png and .webp image files are allowed (got "${ext}").`);
    return null;
  }
  return segments.join("/");
}

/**
 * Zero-dependency binary image header parser for PNG & WebP.
 * Verifies magic bytes, dimensions (<= 2048x2048), structural integrity, and alpha transparency channel.
 */
export function inspectImageBuffer(buf, expectedFormat = null) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return { ok: false, code: "EMPTY_IMAGE", message: "Image buffer is empty." };
  }
  if (buf.length > LIMITS.maxImageBytes) {
    return {
      ok: false,
      code: "IMAGE_TOO_LARGE",
      message: `Image size ${buf.length} bytes exceeds limit (${LIMITS.maxImageBytes} bytes = 2 MB).`
    };
  }

  // Check PNG magic
  if (buf.length >= 33 && buf.subarray(0, 8).equals(PNG_MAGIC)) {
    if (expectedFormat && expectedFormat !== "png") {
      return { ok: false, code: "FORMAT_MISMATCH", message: `Expected ${expectedFormat} but binary magic is PNG.` };
    }
    const ihdrLen = buf.readUInt32BE(8);
    const ihdrType = buf.subarray(12, 16).toString("ascii");
    if (ihdrLen !== 13 || ihdrType !== "IHDR") {
      return { ok: false, code: "INVALID_PNG", message: "PNG missing valid IHDR chunk at offset 8." };
    }
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const bitDepth = buf[24];
    const colorType = buf[25];
    const compression = buf[26];
    const filter = buf[27];
    const interlace = buf[28];

    const validColorTypes = new Set([0, 2, 3, 4, 6]);
    const validBitDepths = new Set([1, 2, 4, 8, 16]);
    if (!validColorTypes.has(colorType) || !validBitDepths.has(bitDepth) || compression !== 0 || filter !== 0 || interlace > 1) {
      return { ok: false, code: "INVALID_PNG", message: "PNG IHDR header contains invalid parameters." };
    }
    if (width < 1 || height < 1 || width > LIMITS.maxImageDimension || height > LIMITS.maxImageDimension) {
      return {
        ok: false,
        code: "IMAGE_DIMENSIONS_EXCEEDED",
        message: `PNG dimensions ${width}x${height} exceed maximum ${LIMITS.maxImageDimension}x${LIMITS.maxImageDimension}.`
      };
    }

    // Walk chunks to verify structure, detect tRNS, and require IEND
    let offset = 8;
    let hasTRNS = false;
    let hasIDAT = false;
    let hasIEND = false;
    while (offset + 12 <= buf.length) {
      const chunkLen = buf.readUInt32BE(offset);
      const chunkType = buf.subarray(offset + 4, offset + 8).toString("ascii");
      const nextOffset = offset + 12 + chunkLen;
      if (chunkLen > 0x7fffffff || nextOffset > buf.length) {
        return { ok: false, code: "INVALID_PNG", message: `PNG chunk "${chunkType}" is truncated or malformed.` };
      }
      if (chunkType === "tRNS") hasTRNS = true;
      if (chunkType === "IDAT") hasIDAT = true;
      if (chunkType === "IEND") {
        hasIEND = true;
        break;
      }
      offset = nextOffset;
    }
    if (!hasIDAT || !hasIEND) {
      return { ok: false, code: "INVALID_PNG", message: "PNG is missing required IDAT or IEND chunk." };
    }
    const hasAlpha = colorType === 4 || colorType === 6 || hasTRNS;
    if (!hasAlpha) {
      return {
        ok: false,
        code: "MISSING_ALPHA",
        message: `PNG (colorType=${colorType}) lacks a transparency/alpha channel (require RGBA colorType 6, gray+alpha 4, or tRNS).`
      };
    }
    return { ok: true, format: "png", width, height, bytes: buf.length, colorType, hasAlpha };
  }

  // Check WebP magic: RIFF <size> WEBP
  if (
    buf.length >= 20 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    if (expectedFormat && expectedFormat !== "webp") {
      return { ok: false, code: "FORMAT_MISMATCH", message: `Expected ${expectedFormat} but binary magic is WebP.` };
    }
    const chunkType = buf.subarray(12, 16).toString("ascii");
    let width = 0;
    let height = 0;
    let hasAlpha = false;

    if (chunkType === "VP8X") {
      if (buf.length < 30) {
        return { ok: false, code: "INVALID_WEBP", message: "Truncated WebP VP8X header." };
      }
      const flags = buf[20];
      hasAlpha = (flags & 0x10) !== 0;
      width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    } else if (chunkType === "VP8L") {
      if (buf.length < 25 || buf[20] !== 0x2f) {
        return { ok: false, code: "INVALID_WEBP", message: "Invalid WebP VP8L lossless header." };
      }
      const b0 = buf[21];
      const b1 = buf[22];
      const b2 = buf[23];
      const b3 = buf[24];
      width = 1 + (b0 | ((b1 & 0x3f) << 8));
      height = 1 + (((b1 & 0xc0) >> 6) | (b2 << 2) | ((b3 & 0x0f) << 10));
      // VP8L is natively RGBA lossless; alpha_is_used bit is (b3 & 0x10) !== 0
      hasAlpha = true;
    } else if (chunkType === "VP8 ") {
      // Lossy VP8 without VP8X wrapper cannot carry an alpha channel
      return {
        ok: false,
        code: "MISSING_ALPHA",
        message: "Lossy WebP (VP8) without VP8X+ALPH chunk has no transparency channel."
      };
    } else {
      return { ok: false, code: "INVALID_WEBP", message: `Unsupported WebP chunk "${chunkType}".` };
    }

    if (width < 1 || height < 1 || width > LIMITS.maxImageDimension || height > LIMITS.maxImageDimension) {
      return {
        ok: false,
        code: "IMAGE_DIMENSIONS_EXCEEDED",
        message: `WebP dimensions ${width}x${height} exceed maximum ${LIMITS.maxImageDimension}x${LIMITS.maxImageDimension}.`
      };
    }
    if (!hasAlpha) {
      return {
        ok: false,
        code: "MISSING_ALPHA",
        message: "WebP image does not declare an alpha/transparency channel."
      };
    }
    return { ok: true, format: "webp", width, height, bytes: buf.length, hasAlpha };
  }

  return {
    ok: false,
    code: "INVALID_IMAGE_MAGIC",
    message: "Unrecognized or spoofed image binary magic bytes (only genuine PNG and WebP are accepted)."
  };
}

function decodeBase64DataUri(uri, fieldPath, errors) {
  const m = DATA_IMAGE_REGEX.exec(uri);
  if (!m) {
    pushErr(errors, "UNSAFE_DATA_URI", fieldPath, "Data URI must be base64 image/png or image/webp.");
    return null;
  }
  const format = m[1].toLowerCase();
  const b64 = m[2].replace(/\s+/g, "");
  // Quick pre-check before allocation
  const estBytes = Math.floor((b64.length * 3) / 4);
  if (estBytes > LIMITS.maxImageBytes + 4) {
    pushErr(
      errors,
      "IMAGE_TOO_LARGE",
      fieldPath,
      `Embedded image (~${estBytes} bytes) exceeds 2 MB limit.`
    );
    return null;
  }
  const buf = Buffer.from(b64, "base64");
  const info = inspectImageBuffer(buf, format);
  if (!info.ok) {
    pushErr(errors, info.code, fieldPath, info.message);
    return null;
  }
  return info;
}

/**
 * Validate a .potepup-kb keyboard theme object (schemaVersion 1).
 */
export function validateKbThemeObject(theme) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(theme)) {
    pushErr(errors, "INVALID_ROOT", "$", "Keyboard theme pack must be a JSON object.");
    return { valid: false, kind: "kb", errors, warnings, meta: null };
  }

  scanSecurityTree(theme, "$", errors, 0, () => false);

  if (theme.schemaVersion !== SCHEMA_VERSION) {
    pushErr(errors, "INVALID_SCHEMA_VERSION", "$.schemaVersion", `schemaVersion must be ${SCHEMA_VERSION}.`);
  }
  if (theme.packType !== undefined && theme.packType !== "keyboard-theme") {
    pushErr(errors, "INVALID_PACK_TYPE", "$.packType", `packType must be "keyboard-theme".`);
  }
  if (typeof theme.id !== "string" || !ID_REGEX.test(theme.id)) {
    pushErr(errors, "INVALID_ID", "$.id", "id must match ^[a-z0-9_-]{2,32}$.");
  } else if (LIMITS.reservedKbThemes.includes(theme.id)) {
    pushErr(errors, "BUILTIN_ID_COLLISION", "$.id", `id "${theme.id}" collides with a reserved built-in theme.`);
  }
  if (typeof theme.name !== "string" || theme.name.trim().length === 0 || theme.name.length > 64) {
    pushErr(errors, "INVALID_NAME", "$.name", "name must be a non-empty string (<= 64 chars).");
  }

  // case
  if (!isPlainObject(theme.case)) {
    pushErr(errors, "MISSING_FIELD", "$.case", "case object is required.");
  } else {
    validateColorOrGradient(theme.case.top, "$.case.top", errors);
    validateColorOrGradient(theme.case.wallLeft, "$.case.wallLeft", errors);
    validateColorOrGradient(theme.case.wallFront, "$.case.wallFront", errors);
    validateColorField(theme.case.border, "$.case.border", errors);
    if (theme.case.feet !== undefined) validateColorField(theme.case.feet, "$.case.feet", errors);
    if (theme.case.usbPort !== undefined) validateColorField(theme.case.usbPort, "$.case.usbPort", errors);
  }

  // plate
  if (!isPlainObject(theme.plate)) {
    pushErr(errors, "MISSING_FIELD", "$.plate", "plate object is required.");
  } else {
    validateColorOrGradient(theme.plate.fill, "$.plate.fill", errors);
    if (theme.plate.border !== undefined) validateColorField(theme.plate.border, "$.plate.border", errors);
  }

  // keycaps
  if (!isPlainObject(theme.keycaps)) {
    pushErr(errors, "MISSING_FIELD", "$.keycaps", "keycaps object is required.");
  } else {
    const reqGroups = ["alpha", "mod", "accent"];
    const optGroups = ["space"];
    for (const grp of [...reqGroups, ...optGroups]) {
      const g = theme.keycaps[grp];
      if (g === undefined && optGroups.includes(grp)) continue;
      if (!isPlainObject(g)) {
        pushErr(errors, "MISSING_FIELD", `$.keycaps.${grp}`, `keycaps.${grp} object is required.`);
        continue;
      }
      for (const k of ["top", "topLit", "leftWall", "frontWall", "wallLit", "legend", "legendLit"]) {
        validateColorField(g[k], `$.keycaps.${grp}.${k}`, errors);
      }
      if (g.hi !== undefined) validateColorField(g.hi, `$.keycaps.${grp}.hi`, errors);
    }
  }

  // rgb
  if (!isPlainObject(theme.rgb)) {
    pushErr(errors, "MISSING_FIELD", "$.rgb", "rgb object is required.");
  } else {
    if (typeof theme.rgb.defaultMode !== "string" || !VALID_RGB_MODES.has(theme.rgb.defaultMode)) {
      pushErr(
        errors,
        "INVALID_RGB_MODE",
        "$.rgb.defaultMode",
        `rgb.defaultMode must be one of: ${[...VALID_RGB_MODES].join(", ")}.`
      );
    }
    validateColorField(theme.rgb.glowColor, "$.rgb.glowColor", errors);
    if (theme.rgb.glowSecondary !== undefined) {
      validateColorField(theme.rgb.glowSecondary, "$.rgb.glowSecondary", errors);
    }
    validateNumberInRange(theme.rgb.brightness, 0, 1, "$.rgb.brightness", errors, { optional: true });
    validateNumberInRange(theme.rgb.speed, 0.1, 5, "$.rgb.speed", errors, { optional: true });
  }

  // mouse
  if (!isPlainObject(theme.mouse)) {
    pushErr(errors, "MISSING_FIELD", "$.mouse", "mouse object is required.");
  } else {
    validateColorOrGradient(theme.mouse.top, "$.mouse.top", errors);
    validateColorOrGradient(theme.mouse.skirt, "$.mouse.skirt", errors);
    validateColorOrGradient(theme.mouse.wheel, "$.mouse.wheel", errors);
    validateColorField(theme.mouse.border, "$.mouse.border", errors);
    if (theme.mouse.aura !== undefined) validateColorField(theme.mouse.aura, "$.mouse.aura", errors);
  }

  // optional bubbles
  if (theme.bubbles !== undefined) {
    if (!isPlainObject(theme.bubbles)) {
      pushErr(errors, "INVALID_FIELD", "$.bubbles", "bubbles must be an object if provided.");
    } else {
      for (const grp of ["alpha", "mod", "accent", "mouse"]) {
        const b = theme.bubbles[grp];
        if (b === undefined) continue;
        if (!isPlainObject(b)) {
          pushErr(errors, "INVALID_FIELD", `$.bubbles.${grp}`, "bubble style must be an object.");
          continue;
        }
        for (const k of ["face", "skirt", "stroke", "text", "hi"]) {
          if (b[k] !== undefined) validateColorOrGradient(b[k], `$.bubbles.${grp}.${k}`, errors);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    kind: "kb",
    errors,
    warnings,
    meta: errors.length === 0 ? { id: theme.id, name: theme.name, rgbMode: theme.rgb.defaultMode } : null
  };
}

/**
 * Validate a .potepup skin pack manifest object.
 * `resolveAsset`: optional async/sync function `(relPath, fieldPath) => Buffer | null` used for directory or ZIP mode.
 * If omitted, all image references in `parts` / `frisbee.poses` must be inline base64 PNG/WebP data URIs.
 */
export function validateSkinManifestObject(manifest, options = {}) {
  const { resolveAsset = null, totalPackBytes = null } = options;
  const errors = [];
  const warnings = [];
  const inspectedImages = {};

  if (!isPlainObject(manifest)) {
    pushErr(errors, "INVALID_ROOT", "$", "Skin pack manifest must be a JSON object.");
    return { valid: false, kind: "skin", errors, warnings, meta: null };
  }

  if (totalPackBytes !== null && totalPackBytes > LIMITS.maxPackBytes) {
    pushErr(
      errors,
      "PACK_TOO_LARGE",
      "$",
      `Total pack size ${totalPackBytes} bytes exceeds maximum ${LIMITS.maxPackBytes} bytes (8 MB).`
    );
  }

  const isAllowedImagePath = (fp) =>
    fp.startsWith("$.parts.") || fp.startsWith("$.frisbee.poses.");
  scanSecurityTree(manifest, "$", errors, 0, isAllowedImagePath);

  // 1. Metadata
  if (manifest.schemaVersion !== SCHEMA_VERSION) {
    pushErr(errors, "INVALID_SCHEMA_VERSION", "$.schemaVersion", `schemaVersion must be ${SCHEMA_VERSION}.`);
  }
  if (manifest.packType !== undefined && manifest.packType !== "skin") {
    pushErr(errors, "INVALID_PACK_TYPE", "$.packType", `packType must be "skin".`);
  }
  if (typeof manifest.id !== "string" || !ID_REGEX.test(manifest.id)) {
    pushErr(errors, "INVALID_ID", "$.id", "id must match ^[a-z0-9_-]{2,32}$.");
  } else if (LIMITS.builtinBreeds.includes(manifest.id)) {
    pushErr(
      errors,
      "BUILTIN_ID_COLLISION",
      "$.id",
      `id "${manifest.id}" collides with built-in breed (${LIMITS.builtinBreeds.join(", ")}).`
    );
  }
  if (typeof manifest.name !== "string" || manifest.name.trim().length === 0 || manifest.name.length > 64) {
    pushErr(errors, "INVALID_NAME", "$.name", "name must be a non-empty string (<= 64 chars).");
  }
  if (manifest.badgeColor !== undefined) {
    validateColorField(manifest.badgeColor, "$.badgeColor", errors);
  }
  if (typeof manifest.sizeClass !== "string" || !VALID_SIZE_CLASSES.has(manifest.sizeClass)) {
    pushErr(errors, "INVALID_SIZE_CLASS", "$.sizeClass", `sizeClass must be "S", "M", or "L".`);
  }

  // eyeStyle (top-level and/or components.eyeStyle) & optional irisColor
  const topEyeStyle = manifest.eyeStyle;
  const compEyeStyle = isPlainObject(manifest.components) ? manifest.components.eyeStyle : undefined;
  const resolvedEyeStyle = topEyeStyle !== undefined ? topEyeStyle : compEyeStyle;
  if (typeof resolvedEyeStyle !== "string" || !VALID_EYE_STYLES.has(resolvedEyeStyle)) {
    pushErr(errors, "INVALID_EYE_STYLE", "$.eyeStyle", `eyeStyle must be "bean", "almond", or "almond_whale".`);
  } else if (topEyeStyle !== undefined && compEyeStyle !== undefined && topEyeStyle !== compEyeStyle) {
    pushErr(errors, "EYE_STYLE_MISMATCH", "$.components.eyeStyle", "components.eyeStyle must match top-level eyeStyle.");
  }

  if (manifest.irisColor !== undefined) {
    validateColorField(manifest.irisColor, "$.irisColor", errors, { nullable: true });
  }
  if (isPlainObject(manifest.components) && manifest.components.irisColor !== undefined) {
    validateColorField(manifest.components.irisColor, "$.components.irisColor", errors, { nullable: true });
  }

  // 2. Proportions
  if (!isPlainObject(manifest.proportions)) {
    pushErr(errors, "MISSING_FIELD", "$.proportions", "proportions object is required.");
  } else {
    const p = manifest.proportions;
    validateNumberInRange(p.bodyScale, 0.4, 1.8, "$.proportions.bodyScale", errors);
    validateNumberInRange(p.headScale, 0.5, 1.8, "$.proportions.headScale", errors);
    validateNumberInRange(p.pawWidthScale, 0.5, 1.8, "$.proportions.pawWidthScale", errors);
    validateNumberInRange(p.fluffiness, 0, 1.5, "$.proportions.fluffiness", errors);
    validateNumberInRange(p.maxReachNear, 80, 360, "$.proportions.maxReachNear", errors);
    validateNumberInRange(p.maxReachFar, 80, 360, "$.proportions.maxReachFar", errors);
    if (p.bodyOffset !== undefined) validatePoint(p.bodyOffset, -200, 200, -200, 200, "$.proportions.bodyOffset", errors);
    if (p.mouseOffset !== undefined) validatePoint(p.mouseOffset, -120, 120, -120, 120, "$.proportions.mouseOffset", errors);
    validateNumberInRange(p.legStrokeScale, 0.5, 2.0, "$.proportions.legStrokeScale", errors, { optional: true });
  }

  // 3. Parts (validate before anchors/placements cross-checks)
  let hasEarLeft = false;
  let hasEarRight = false;
  let totalDecodedImageBytes = 0;

  const inspectPartValue = (val, fieldPath) => {
    if (typeof val !== "string" || val.trim().length === 0) {
      pushErr(errors, "MISSING_PART", fieldPath, "Part image reference must be a non-empty path or data URI.");
      return;
    }
    if (/^\s*data\s*:/i.test(val)) {
      const info = decodeBase64DataUri(val, fieldPath, errors);
      if (info) {
        inspectedImages[fieldPath] = info;
        totalDecodedImageBytes += info.bytes;
      }
      return;
    }
    // Otherwise must be a safe relative file path
    const safeRel = validateSafeRelativePath(val, fieldPath, errors);
    if (!safeRel) return;
    if (!resolveAsset) {
      pushErr(
        errors,
        "UNRESOLVED_PART_PATH",
        fieldPath,
        `Relative image path "${safeRel}" cannot be loaded in standalone JSON mode; embed base64 data:image/png or package as directory/.potepup ZIP.`
      );
      return;
    }
    const resolved = resolveAsset(safeRel, fieldPath, errors);
    if (!resolved) return;
    const expectedFmt = path.posix.extname(safeRel).toLowerCase() === ".webp" ? "webp" : "png";
    const info = inspectImageBuffer(resolved, expectedFmt);
    if (!info.ok) {
      pushErr(errors, info.code, fieldPath, info.message);
      return;
    }
    inspectedImages[fieldPath] = info;
    totalDecodedImageBytes += info.bytes;
  };

  if (!isPlainObject(manifest.parts)) {
    pushErr(errors, "MISSING_FIELD", "$.parts", "parts object is required.");
  } else {
    const parts = manifest.parts;
    if (parts.core === undefined || parts.core === null) {
      pushErr(errors, "MISSING_CORE", "$.parts.core", "parts.core is strictly required.");
    } else {
      inspectPartValue(parts.core, "$.parts.core");
    }
    if (parts.tail === undefined || parts.tail === null) {
      pushErr(errors, "MISSING_TAIL", "$.parts.tail", "parts.tail is strictly required.");
    } else {
      inspectPartValue(parts.tail, "$.parts.tail");
    }
    if (parts.earLeft !== undefined && parts.earLeft !== null) {
      hasEarLeft = true;
      inspectPartValue(parts.earLeft, "$.parts.earLeft");
    }
    if (parts.earRight !== undefined && parts.earRight !== null) {
      hasEarRight = true;
      inspectPartValue(parts.earRight, "$.parts.earRight");
    }
  }

  // Optional frisbee extension slot
  if (manifest.frisbee !== undefined && manifest.frisbee !== null) {
    if (!isPlainObject(manifest.frisbee)) {
      pushErr(errors, "INVALID_FIELD", "$.frisbee", "frisbee extension must be an object.");
    } else {
      validateNumberInRange(manifest.frisbee.refWidth, 32, 1024, "$.frisbee.refWidth", errors, { optional: true });
      if (manifest.frisbee.poses !== undefined) {
        if (!isPlainObject(manifest.frisbee.poses)) {
          pushErr(errors, "INVALID_FIELD", "$.frisbee.poses", "frisbee.poses must be a map of poseName -> image.");
        } else {
          for (const [poseName, poseVal] of Object.entries(manifest.frisbee.poses)) {
            if (!ID_REGEX.test(poseName)) {
              pushErr(errors, "INVALID_POSE_NAME", `$.frisbee.poses.${poseName}`, "Pose key must match ^[a-z0-9_-]{2,32}$.");
              continue;
            }
            inspectPartValue(poseVal, `$.frisbee.poses.${poseName}`);
          }
        }
      }
    }
  }

  if (totalDecodedImageBytes > LIMITS.maxPackBytes) {
    pushErr(
      errors,
      "PACK_TOO_LARGE",
      "$.parts",
      `Combined decoded image bytes (${totalDecodedImageBytes}) exceed 8 MB pack limit.`
    );
  }

  // 4. Anchors
  if (!isPlainObject(manifest.anchors)) {
    pushErr(errors, "MISSING_FIELD", "$.anchors", "anchors object is required.");
  } else {
    const a = manifest.anchors;
    validatePoint(a.tailPivot, -50, 466, -50, 466, "$.anchors.tailPivot", errors);
    validatePoint(a.bodyBase, 0, 416, 100, 466, "$.anchors.bodyBase", errors);
    validatePoint(a.neckPivot, 40, 380, 20, 320, "$.anchors.neckPivot", errors);
    validatePoint(a.nearShoulder, 40, 400, 80, 416, "$.anchors.nearShoulder", errors);
    validatePoint(a.farShoulder, 40, 416, 80, 416, "$.anchors.farShoulder", errors);
    validatePoint(a.leftEarPivot, 0, 416, 0, 416, "$.anchors.leftEarPivot", errors, { nullable: !hasEarLeft });
    validatePoint(a.rightEarPivot, 0, 416, 0, 416, "$.anchors.rightEarPivot", errors, { nullable: !hasEarRight });
    validateEye(a.leftEye, "$.anchors.leftEye", errors);
    validateEye(a.rightEye, "$.anchors.rightEye", errors);
    validatePoint(a.muzzleAnchor, 0, 416, 0, 416, "$.anchors.muzzleAnchor", errors);
    if (isPlainObject(a.muzzleAnchor) && a.muzzleAnchor.cy !== undefined) {
      validateNumberInRange(a.muzzleAnchor.cy, 0, 416, "$.anchors.muzzleAnchor.cy", errors);
    }
    validatePoint(a.nearRestStage, 0, LIMITS.stageWidth, 0, LIMITS.stageHeight, "$.anchors.nearRestStage", errors);
    validatePoint(a.farRestStage, 0, LIMITS.stageWidth, 0, LIMITS.stageHeight, "$.anchors.farRestStage", errors);
    if (a.noseGeom !== undefined && a.noseGeom !== null) {
      validateEye(a.noseGeom, "$.anchors.noseGeom", errors);
    }
  }

  // 5. Palette
  if (!isPlainObject(manifest.palette)) {
    pushErr(errors, "MISSING_FIELD", "$.palette", "palette object is required.");
  } else {
    const pal = manifest.palette;
    const requiredColors = [
      "ink", "furPrimary", "furSecondary", "furShade", "furHighlight",
      "maskLight", "legPrimary", "legShade", "earInner", "nose",
      "tongueTop", "tongueBottom", "oralCavity", "eyeFill"
    ];
    for (const cKey of requiredColors) {
      validateColorField(pal[cKey], `$.palette.${cKey}`, errors);
    }
    if (pal.eyeAccent !== undefined) {
      validateColorField(pal.eyeAccent, "$.palette.eyeAccent", errors, { nullable: true });
    }
    if (pal.irisColor !== undefined) {
      validateColorField(pal.irisColor, "$.palette.irisColor", errors, { nullable: true });
    }
  }

  // 6. Physics
  if (!isPlainObject(manifest.physics)) {
    pushErr(errors, "MISSING_FIELD", "$.physics", "physics object is required.");
  } else {
    const ph = manifest.physics;
    if (!isPlainObject(ph.earSpring)) {
      pushErr(errors, "MISSING_FIELD", "$.physics.earSpring", "physics.earSpring object is required.");
    } else {
      validateNumberInRange(ph.earSpring.omega, 2, 40, "$.physics.earSpring.omega", errors);
      validateNumberInRange(ph.earSpring.zeta, 0.5, 3.0, "$.physics.earSpring.zeta", errors);
      validateNumberInRange(ph.earSpring.maxDeg, 0, 45, "$.physics.earSpring.maxDeg", errors);
      validateNumberInRange(ph.earSpring.pitchDroopGain, -10, 10, "$.physics.earSpring.pitchDroopGain", errors);
    }
    if (!isPlainObject(ph.tail)) {
      pushErr(errors, "MISSING_FIELD", "$.physics.tail", "physics.tail object is required.");
    } else {
      validateNumberInRange(ph.tail.idleHz, 0.1, 5, "$.physics.tail.idleHz", errors);
      validateNumberInRange(ph.tail.fastHz, 0.5, 12, "$.physics.tail.fastHz", errors);
      validateNumberInRange(ph.tail.idleAmpDeg, 0, 45, "$.physics.tail.idleAmpDeg", errors);
      validateNumberInRange(ph.tail.fastAmpDeg, 0, 60, "$.physics.tail.fastAmpDeg", errors);
      validateNumberInRange(ph.tail.skewRatio, 0, 1, "$.physics.tail.skewRatio", errors);
    }
    if (!isPlainObject(ph.head)) {
      pushErr(errors, "MISSING_FIELD", "$.physics.head", "physics.head object is required.");
    } else {
      validateNumberInRange(ph.head.maxYawDeg, 0, 45, "$.physics.head.maxYawDeg", errors);
      validateNumberInRange(ph.head.maxPitchDownDeg, 0, 45, "$.physics.head.maxPitchDownDeg", errors);
      validateNumberInRange(ph.head.maxPitchUpDeg, 0, 45, "$.physics.head.maxPitchUpDeg", errors);
      validateNumberInRange(ph.head.rollGain, 0, 30, "$.physics.head.rollGain", errors);
      validateNumberInRange(ph.head.typingRollGain, 0, 20, "$.physics.head.typingRollGain", errors);
    }
    if (!isPlainObject(ph.personality)) {
      pushErr(errors, "MISSING_FIELD", "$.physics.personality", "physics.personality object is required.");
    } else {
      validateNumberInRange(ph.personality.closedSmileLift, -5, 5, "$.physics.personality.closedSmileLift", errors);
      validateNumberInRange(ph.personality.idlePantMinSec, 0, 10000, "$.physics.personality.idlePantMinSec", errors);
      validateNumberInRange(ph.personality.idlePantMaxSec, 0, 10000, "$.physics.personality.idlePantMaxSec", errors);
      validateNumberInRange(ph.personality.idlePantDurSec, 0, 30, "$.physics.personality.idlePantDurSec", errors);
      if (typeof ph.personality.idleEarTwitch !== "boolean") {
        pushErr(errors, "INVALID_FIELD", "$.physics.personality.idleEarTwitch", "Must be a boolean.");
      }
      if (typeof ph.personality.earSweepOnExcite !== "boolean") {
        pushErr(errors, "INVALID_FIELD", "$.physics.personality.earSweepOnExcite", "Must be a boolean.");
      }
      validateNumberInRange(ph.personality.heavyPawSquash, 0.5, 2.0, "$.physics.personality.heavyPawSquash", errors);
    }
  }

  // 7. Placements
  if (!isPlainObject(manifest.placements)) {
    pushErr(errors, "MISSING_FIELD", "$.placements", "placements object is required.");
  } else {
    validatePlacement(manifest.placements.tail, "$.placements.tail", errors);
    validatePlacement(manifest.placements.earLeft, "$.placements.earLeft", errors, { nullable: !hasEarLeft });
    validatePlacement(manifest.placements.earRight, "$.placements.earRight", errors, { nullable: !hasEarRight });
  }

  // 8. neckWarp
  if (!isPlainObject(manifest.neckWarp)) {
    pushErr(errors, "MISSING_FIELD", "$.neckWarp", "neckWarp { yTop, yBot } is required.");
  } else {
    validateNumberInRange(manifest.neckWarp.yTop, 0, LIMITS.canvasSize, "$.neckWarp.yTop", errors);
    validateNumberInRange(manifest.neckWarp.yBot, 0, LIMITS.canvasSize, "$.neckWarp.yBot", errors);
    if (isFiniteNum(manifest.neckWarp.yTop) && isFiniteNum(manifest.neckWarp.yBot) && manifest.neckWarp.yTop >= manifest.neckWarp.yBot) {
      pushErr(errors, "INVALID_NECK_WARP", "$.neckWarp", "neckWarp.yTop must be strictly less than neckWarp.yBot.");
    }
  }

  // 9. nearMaskY
  if (!Array.isArray(manifest.nearMaskY) || manifest.nearMaskY.length !== 2) {
    pushErr(errors, "MISSING_FIELD", "$.nearMaskY", "nearMaskY must be a 2-number tuple [yStart, yEnd].");
  } else {
    validateNumberInRange(manifest.nearMaskY[0], 0, LIMITS.canvasSize, "$.nearMaskY[0]", errors);
    validateNumberInRange(manifest.nearMaskY[1], 0, LIMITS.canvasSize, "$.nearMaskY[1]", errors);
    if (isFiniteNum(manifest.nearMaskY[0]) && isFiniteNum(manifest.nearMaskY[1]) && manifest.nearMaskY[0] >= manifest.nearMaskY[1]) {
      pushErr(errors, "INVALID_NEAR_MASK", "$.nearMaskY", "nearMaskY[0] must be strictly less than nearMaskY[1].");
    }
  }

  // 10. mouth
  if (!isPlainObject(manifest.mouth)) {
    pushErr(errors, "MISSING_FIELD", "$.mouth", "mouth object is required.");
  } else {
    const m = manifest.mouth;
    for (const mk of ["lx", "ly", "mx", "my", "rx", "ry", "tipX", "tipY", "tonguePivotX", "tonguePivotY"]) {
      validateNumberInRange(m[mk], 0, LIMITS.canvasSize, `$.mouth.${mk}`, errors);
    }
    if (!Array.isArray(m.lipCoverColors) || m.lipCoverColors.length !== 3) {
      pushErr(errors, "INVALID_MOUTH", "$.mouth.lipCoverColors", "mouth.lipCoverColors must be an array of 3 strict colors.");
    } else {
      m.lipCoverColors.forEach((c, idx) => validateColorField(c, `$.mouth.lipCoverColors[${idx}]`, errors));
    }
  }

  // 11. Optional headphoneSpec
  if (manifest.headphoneSpec !== undefined && manifest.headphoneSpec !== null) {
    if (!isPlainObject(manifest.headphoneSpec)) {
      pushErr(errors, "INVALID_FIELD", "$.headphoneSpec", "headphoneSpec must be an object if provided.");
    } else {
      const hs = manifest.headphoneSpec;
      validateNumberInRange(hs.uCenter, -120, 120, "$.headphoneSpec.uCenter", errors);
      validateNumberInRange(hs.vCup, -120, 120, "$.headphoneSpec.vCup", errors);
      validateNumberInRange(hs.halfSpan, 20, 160, "$.headphoneSpec.halfSpan", errors);
      validateNumberInRange(hs.archV, 10, 160, "$.headphoneSpec.archV", errors);
    }
  }

  // 12. Optional diyZones (2.5D Stereoscopic Muzzle + Multi-Zone DIY Coat Markings)
  if (manifest.diyZones !== undefined && manifest.diyZones !== null) {
    validateDiyZonesObject(manifest.diyZones, "$.diyZones", errors);
  }

  return {
    valid: errors.length === 0,
    kind: "skin",
    errors,
    warnings,
    meta: errors.length === 0
      ? {
          id: manifest.id,
          name: manifest.name,
          sizeClass: manifest.sizeClass,
          eyeStyle: resolvedEyeStyle,
          irisColor:
            manifest.irisColor ||
            (isPlainObject(manifest.components) && manifest.components.irisColor) ||
            (isPlainObject(manifest.palette) && manifest.palette.irisColor) ||
            null,
          earCount: (hasEarLeft ? 1 : 0) + (hasEarRight ? 1 : 0),
          hasDiyZones: isPlainObject(manifest.diyZones) && manifest.diyZones.enabled !== false,
          furZonesBaked: isPlainObject(manifest.diyZones) && manifest.diyZones.furZonesBaked === true,
          images: inspectedImages,
          totalImageBytes: totalDecodedImageBytes
        }
      : null
  };
}

/**
 * Detect pack kind ("skin" vs "kb") from parsed JSON object.
 */
export function detectPackKind(obj) {
  if (!isPlainObject(obj)) return "unknown";
  if (obj.packType === "keyboard-theme") return "kb";
  if (obj.packType === "skin") return "skin";
  if (obj.keycaps && obj.case && obj.plate) return "kb";
  if (obj.parts || obj.anchors || obj.placements || obj.neckWarp) return "skin";
  return "unknown";
}

/**
 * Zero-dependency ZIP reader for .potepup archives.
 * Enforces anti-zip-slip, anti-symlink, anti-zip-bomb (<= 8 MB total uncompressed, <= 64 entries),
 * and supports compression methods 0 (Store) and 8 (Deflate).
 */
export function readZipArchiveSafe(zipBuf) {
  const errors = [];
  if (!Buffer.isBuffer(zipBuf) || zipBuf.length < 22) {
    pushErr(errors, "INVALID_ZIP", "$", "File is too small to be a valid ZIP archive.");
    return { entries: null, totalUncompressed: 0, errors };
  }
  if (zipBuf.length > LIMITS.maxPackBytes) {
    pushErr(errors, "PACK_TOO_LARGE", "$", `Archive size ${zipBuf.length} bytes exceeds 8 MB limit.`);
    return { entries: null, totalUncompressed: 0, errors };
  }

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  const maxComment = Math.min(65535, zipBuf.length - 22);
  let eocdOffset = -1;
  for (let off = zipBuf.length - 22; off >= zipBuf.length - 22 - maxComment; off--) {
    if (zipBuf.readUInt32LE(off) === 0x06054b50) {
      eocdOffset = off;
      break;
    }
  }
  if (eocdOffset === -1) {
    pushErr(errors, "INVALID_ZIP", "$", "ZIP End of Central Directory record not found.");
    return { entries: null, totalUncompressed: 0, errors };
  }

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  const cdSize = zipBuf.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);

  if (totalEntries > LIMITS.maxZipEntries) {
    pushErr(errors, "ZIP_TOO_MANY_ENTRIES", "$", `Archive contains ${totalEntries} entries (max ${LIMITS.maxZipEntries}).`);
    return { entries: null, totalUncompressed: 0, errors };
  }
  if (cdOffset + cdSize > eocdOffset) {
    pushErr(errors, "INVALID_ZIP", "$", "ZIP Central Directory bounds are invalid.");
    return { entries: null, totalUncompressed: 0, errors };
  }

  const entries = new Map();
  let ptr = cdOffset;
  let totalUncompressed = 0;

  for (let i = 0; i < totalEntries; i++) {
    if (ptr + 46 > cdOffset + cdSize || zipBuf.readUInt32LE(ptr) !== 0x02014b50) {
      pushErr(errors, "INVALID_ZIP", "$", "Corrupted Central Directory entry header.");
      return { entries: null, totalUncompressed, errors };
    }
    const versionMadeBy = zipBuf.readUInt16LE(ptr + 4);
    const flags = zipBuf.readUInt16LE(ptr + 8);
    const method = zipBuf.readUInt16LE(ptr + 10);
    const compSize = zipBuf.readUInt32LE(ptr + 20);
    const uncompSize = zipBuf.readUInt32LE(ptr + 24);
    const nameLen = zipBuf.readUInt16LE(ptr + 28);
    const extraLen = zipBuf.readUInt16LE(ptr + 30);
    const commentLen = zipBuf.readUInt16LE(ptr + 32);
    const extAttr = zipBuf.readUInt32LE(ptr + 38);
    const localHeaderOffset = zipBuf.readUInt32LE(ptr + 42);

    const rawName = zipBuf.subarray(ptr + 46, ptr + 46 + nameLen).toString("utf8");
    ptr += 46 + nameLen + extraLen + commentLen;

    // Skip directory marker entries (after checking for traversal/symlink)
    const unixMode = (extAttr >>> 16) & 0o170000;
    const madeByUnix = (versionMadeBy >>> 8) === 3;
    if (madeByUnix && unixMode === 0o120000) {
      pushErr(errors, "SYMLINK_FORBIDDEN", rawName, `Symlink entry "${rawName}" is strictly forbidden in .potepup archives.`);
      continue;
    }
    if (rawName.endsWith("/")) {
      // Check traversal even on directory entries
      if (rawName.includes("..") || rawName.startsWith("/") || rawName.includes("\\")) {
        pushErr(errors, "PATH_TRAVERSAL", rawName, `Disallowed directory path "${rawName}" inside archive.`);
      }
      continue;
    }

    const isManifest = rawName === "manifest.json";
    const safeName = validateSafeRelativePath(rawName, `zip:${rawName}`, errors, { allowManifest: isManifest });
    if (!safeName) continue;

    if ((flags & 0x01) !== 0) {
      pushErr(errors, "ENCRYPTED_ZIP", safeName, "Encrypted ZIP entries are not supported.");
      continue;
    }
    if (method !== 0 && method !== 8) {
      pushErr(errors, "UNSUPPORTED_COMPRESSION", safeName, `Unsupported ZIP compression method ${method}.`);
      continue;
    }
    const perEntryMax = isManifest ? LIMITS.maxManifestBytes : LIMITS.maxImageBytes;
    if (uncompSize > perEntryMax) {
      pushErr(errors, "IMAGE_TOO_LARGE", safeName, `Entry "${safeName}" uncompressed size (${uncompSize}) exceeds limit (${perEntryMax}).`);
      continue;
    }
    totalUncompressed += uncompSize;
    if (totalUncompressed > LIMITS.maxPackBytes) {
      pushErr(errors, "PACK_TOO_LARGE", safeName, "Total uncompressed archive size exceeds 8 MB limit (zip-bomb guard).");
      return { entries: null, totalUncompressed, errors };
    }

    // Read local file header
    if (localHeaderOffset + 30 > zipBuf.length || zipBuf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      pushErr(errors, "INVALID_ZIP", safeName, `Invalid local file header for "${safeName}".`);
      continue;
    }
    const localNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > zipBuf.length) {
      pushErr(errors, "INVALID_ZIP", safeName, `Compressed data out of bounds for "${safeName}".`);
      continue;
    }
    const rawSlice = zipBuf.subarray(dataStart, dataEnd);
    let data;
    try {
      if (method === 0) {
        data = Buffer.from(rawSlice);
      } else {
        data = zlib.inflateRawSync(rawSlice, { maxOutputLength: perEntryMax + 1 });
      }
    } catch (err) {
      pushErr(errors, "ZIP_DECOMPRESS_ERROR", safeName, `Failed to inflate "${safeName}": ${err.message}`);
      continue;
    }
    if (data.length > perEntryMax) {
      pushErr(errors, "IMAGE_TOO_LARGE", safeName, `Inflated size of "${safeName}" (${data.length}) exceeds limit.`);
      continue;
    }
    if (entries.has(safeName)) {
      pushErr(errors, "DUPLICATE_ENTRY", safeName, `Duplicate entry "${safeName}" in archive.`);
      continue;
    }
    entries.set(safeName, data);
  }

  return { entries, totalUncompressed, errors };
}

/**
 * Validate a target path on disk:
 *   - directory (unpacked .potepup skin pack with manifest.json)
 *   - .potepup / .zip file
 *   - .json / .potepup-kb file
 */
export function validatePath(targetPath, options = {}) {
  const { forceType = null } = options;
  const errors = [];
  const absPath = path.resolve(targetPath);

  let lstat;
  try {
    lstat = fs.lstatSync(absPath);
  } catch (err) {
    pushErr(errors, "NOT_FOUND", targetPath, `Cannot access path: ${err.message}`);
    return { valid: false, kind: "unknown", target: targetPath, errors, warnings: [], meta: null };
  }

  if (lstat.isSymbolicLink()) {
    pushErr(errors, "SYMLINK_FORBIDDEN", targetPath, "Symlink pack targets are strictly forbidden.");
    return { valid: false, kind: "unknown", target: targetPath, errors, warnings: [], meta: null };
  }

  // Case 1: Unpacked directory
  if (lstat.isDirectory()) {
    // Walk directory recursively: forbid symlinks and verify total pack size <= 8 MB
    let totalBytes = 0;
    const walkDir = (dir, depth = 0) => {
      if (depth > 8) {
        pushErr(errors, "MAX_DEPTH", dir, "Directory nesting exceeds safe limit.");
        return;
      }
      const items = fs.readdirSync(dir);
      for (const name of items) {
        const full = path.join(dir, name);
        const st = fs.lstatSync(full);
        if (st.isSymbolicLink()) {
          pushErr(errors, "SYMLINK_FORBIDDEN", path.relative(absPath, full), `Symlink "${name}" is forbidden inside skin pack directory.`);
          continue;
        }
        if (st.isDirectory()) {
          walkDir(full, depth + 1);
        } else if (st.isFile()) {
          totalBytes += st.size;
        }
      }
    };
    walkDir(absPath);
    if (errors.length > 0) {
      return { valid: false, kind: "skin", target: targetPath, errors, warnings: [], meta: null };
    }
    if (totalBytes > LIMITS.maxPackBytes) {
      pushErr(errors, "PACK_TOO_LARGE", targetPath, `Directory total size (${totalBytes} bytes) exceeds 8 MB limit.`);
      return { valid: false, kind: "skin", target: targetPath, errors, warnings: [], meta: null };
    }

    const manifestPath = path.join(absPath, "manifest.json");
    if (!fs.existsSync(manifestPath)) {
      pushErr(errors, "MISSING_MANIFEST", targetPath, "Directory skin pack must contain manifest.json at root.");
      return { valid: false, kind: "skin", target: targetPath, errors, warnings: [], meta: null };
    }
    const mStat = fs.lstatSync(manifestPath);
    if (mStat.isSymbolicLink() || !mStat.isFile()) {
      pushErr(errors, "SYMLINK_FORBIDDEN", "manifest.json", "manifest.json must be a regular file.");
      return { valid: false, kind: "skin", target: targetPath, errors, warnings: [], meta: null };
    }
    if (mStat.size > LIMITS.maxManifestBytes) {
      pushErr(errors, "MANIFEST_TOO_LARGE", "manifest.json", "manifest.json exceeds 512 KB limit.");
      return { valid: false, kind: "skin", target: targetPath, errors, warnings: [], meta: null };
    }

    const rawText = fs.readFileSync(manifestPath, "utf8");
    const manifest = safeParseJson(rawText, errors, "manifest.json");
    if (!manifest) {
      return { valid: false, kind: "skin", target: targetPath, errors, warnings: [], meta: null };
    }

    const resolveAsset = (safeRel, fieldPath, errs) => {
      const full = path.resolve(absPath, safeRel);
      const relCheck = path.relative(absPath, full);
      if (relCheck.startsWith("..") || path.isAbsolute(relCheck)) {
        pushErr(errs, "PATH_TRAVERSAL", fieldPath, `Resolved path escapes pack root: "${safeRel}".`);
        return null;
      }
      // Verify no component along the path is a symlink
      const segs = safeRel.split("/");
      let cur = absPath;
      for (const seg of segs) {
        cur = path.join(cur, seg);
        if (!fs.existsSync(cur)) {
          pushErr(errs, "MISSING_ASSET_FILE", fieldPath, `Referenced asset file not found: "${safeRel}".`);
          return null;
        }
        const st = fs.lstatSync(cur);
        if (st.isSymbolicLink()) {
          pushErr(errs, "SYMLINK_FORBIDDEN", fieldPath, `Symlink detected along asset path "${safeRel}".`);
          return null;
        }
      }
      const st = fs.lstatSync(full);
      if (!st.isFile()) {
        pushErr(errs, "INVALID_ASSET_FILE", fieldPath, `Asset "${safeRel}" is not a regular file.`);
        return null;
      }
      if (st.size > LIMITS.maxImageBytes) {
        pushErr(errs, "IMAGE_TOO_LARGE", fieldPath, `Asset "${safeRel}" (${st.size} bytes) exceeds 2 MB limit.`);
        return null;
      }
      return fs.readFileSync(full);
    };

    const res = validateSkinManifestObject(manifest, { resolveAsset, totalPackBytes: totalBytes });
    return { ...res, target: targetPath };
  }

  // Case 2: Regular file (.potepup ZIP or JSON/.potepup-kb)
  if (!lstat.isFile()) {
    pushErr(errors, "INVALID_TARGET", targetPath, "Target must be a regular file or directory.");
    return { valid: false, kind: "unknown", target: targetPath, errors, warnings: [], meta: null };
  }
  if (lstat.size > LIMITS.maxPackBytes) {
    pushErr(errors, "PACK_TOO_LARGE", targetPath, `File size (${lstat.size} bytes) exceeds 8 MB limit.`);
    return { valid: false, kind: "unknown", target: targetPath, errors, warnings: [], meta: null };
  }

  const fileBuf = fs.readFileSync(absPath);
  const isZipMagic = fileBuf.length >= 4 && fileBuf.readUInt32LE(0) === 0x04034b50;
  const ext = path.extname(absPath).toLowerCase();

  if (isZipMagic || ext === ".zip") {
    const zipRes = readZipArchiveSafe(fileBuf);
    if (zipRes.errors.length > 0 || !zipRes.entries) {
      return { valid: false, kind: "skin", target: targetPath, errors: zipRes.errors, warnings: [], meta: null };
    }
    const manifestBuf = zipRes.entries.get("manifest.json");
    if (!manifestBuf) {
      pushErr(errors, "MISSING_MANIFEST", targetPath, "ZIP archive must contain manifest.json at root.");
      return { valid: false, kind: "skin", target: targetPath, errors, warnings: [], meta: null };
    }
    const manifest = safeParseJson(manifestBuf.toString("utf8"), errors, "manifest.json");
    if (!manifest) {
      return { valid: false, kind: "skin", target: targetPath, errors, warnings: [], meta: null };
    }
    const resolveAsset = (safeRel, fieldPath, errs) => {
      const entry = zipRes.entries.get(safeRel);
      if (!entry) {
        pushErr(errs, "MISSING_ASSET_FILE", fieldPath, `Archive missing referenced asset "${safeRel}".`);
        return null;
      }
      return entry;
    };
    const res = validateSkinManifestObject(manifest, { resolveAsset, totalPackBytes: zipRes.totalUncompressed });
    return { ...res, target: targetPath };
  }

  // JSON bundle (skin or keyboard theme)
  const rawText = fileBuf.toString("utf8");
  const parsed = safeParseJson(rawText, errors, path.basename(absPath));
  if (!parsed) {
    return { valid: false, kind: "unknown", target: targetPath, errors, warnings: [], meta: null };
  }
  const kind = forceType || (ext === ".potepup-kb" ? "kb" : detectPackKind(parsed));
  if (kind === "kb") {
    const res = validateKbThemeObject(parsed);
    return { ...res, target: targetPath };
  }
  if (kind === "skin") {
    const res = validateSkinManifestObject(parsed, { totalPackBytes: fileBuf.length });
    return { ...res, target: targetPath };
  }

  pushErr(errors, "UNKNOWN_PACK_TYPE", targetPath, `Could not determine pack type; set "packType": "skin" or "keyboard-theme".`);
  return { valid: false, kind: "unknown", target: targetPath, errors, warnings: [], meta: null };
}

function runCli(argv) {
  const args = argv.slice(2);
  let jsonOut = false;
  let forceType = null;
  const targets = [];

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--json") {
      jsonOut = true;
    } else if (a === "--type" && args[i + 1]) {
      forceType = args[++i];
    } else if (a === "-h" || a === "--help") {
      console.log("Usage: node validate.mjs [--type skin|kb] [--json] <path1> [path2 ...]");
      process.exit(0);
    } else {
      targets.push(a);
    }
  }

  if (targets.length === 0) {
    console.error("Error: please specify at least one .potepup, .potepup-kb, .json, or directory path.");
    process.exit(2);
  }

  const results = targets.map((t) => validatePath(t, { forceType }));
  const allValid = results.every((r) => r.valid);

  if (jsonOut) {
    console.log(JSON.stringify({ allValid, results }, null, 2));
  } else {
    for (const r of results) {
      if (r.valid) {
        const detail = r.kind === "skin"
          ? `id=${r.meta.id} size=${r.meta.sizeClass} eyes=${r.meta.eyeStyle} ears=${r.meta.earCount}`
          : `id=${r.meta.id} rgb=${r.meta.rgbMode}`;
        console.log(`[PASS] (${r.kind}) ${r.target} -> ${detail}`);
      } else {
        console.error(`[FAIL] (${r.kind}) ${r.target} -> ${r.errors.length} error(s):`);
        for (const e of r.errors) {
          console.error(`  - [${e.code}] ${e.path}: ${e.message}`);
        }
      }
    }
  }
  process.exit(allValid ? 0 : 1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runCli(process.argv);
}
