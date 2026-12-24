#!/usr/bin/env node
/**
 * PotePup Workshop MCP Server (Zero-Dependency Node.js 20+ Stdio JSON-RPC 2.0)
 *
 * Lets AI Agents (Claude Desktop, Cursor, Codex, Antigravity, Cline) turn a
 * user's dog photo or 4-part transparent PNG sprites into a validated offline
 * `.potepup` desktop pet skin pack or `.potepup-kb` mechanical keyboard theme.
 *
 * Transport: Newline-delimited JSON-RPC 2.0 over stdin/stdout.
 * Diagnostics are written strictly to stderr so stdout remains 100% pure JSON-RPC.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import readline from "node:readline";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { buildZip } from "./zip.mjs";
import {
  SCHEMA_VERSION,
  LIMITS,
  ID_REGEX,
  isStrictColor,
  validatePath
} from "../potepup-skin-validator/validate.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const VALIDATOR_PATH = path.join(REPO_ROOT, "tools", "potepup-skin-validator", "validate.mjs");
const BREEDS_JS_PATH = path.join(REPO_ROOT, "app", "renderer", "js", "breeds.js");
const BREED_ASSETS_JS_PATH = path.join(REPO_ROOT, "app", "renderer", "js", "breed_assets.js");
const CUSTOM_SKIN_DOC_PATH = path.join(REPO_ROOT, "docs", "custom-skin-format.md");

const SERVER_INFO = Object.freeze({
  name: "potepup-workshop-mcp",
  version: "0.2.0"
});
const PROTOCOL_VERSION = "2024-11-05";
const WORKSHOP_URL = "https://chanke17.github.io/PotePup/workshop/";

const BREED_ALIASES = Object.freeze({
  jack: "jack_russell",
  jrt: "jack_russell",
  gsd: "shepherd",
  german_shepherd: "shepherd",
  golden_retriever: "golden"
});

const DIY_ZONE_RECIPES = Object.freeze({
  shepherd_black_mask: {
    id: "shepherd_black_mask",
    nameZh: "德牧铁包金黑口套",
    nameEn: "Shepherd Black Mask & Saddle",
    recommendedBase: "shepherd",
    notes: "Classic black-and-tan saddle, dark muzzle mask, pip eyebrows, and warm chestnut-amber almond eyes.",
    paletteOverrides: {
      ink: "#38261B",
      legPrimary: "#E3AE74",
      legShade: "#C99259"
    },
    eyeStyle: "almond",
    irisColor: "#6E3714",
    diyZones: {
      enabled: true,
      furZonesBaked: false,
      muzzle: {
        style: "soft_mask",
        color: "#231C19",
        bridgeColor: "#4A3C35",
        opacity: 0.96,
        rx: 34,
        ry: 25,
        offsetX: 1,
        offsetY: 1,
        feather: 0.38,
        parallax: 1.22,
        syncLipCover: true
      },
      brows: { style: "pip_dots", color: "#E8B474", size: 1.05, offsetX: 0, offsetY: 0, opacity: 0.94 },
      cheeks: { style: "none", color: "#F29B9B", size: 1.0, opacity: 0.5 },
      eyes: { leftColor: "#2B1A10", rightColor: "#2B1A10" },
      pawSocks: { enabled: true, color: "#2B2320", length: 0.24 },
      furZones: {
        crown: { enabled: true, color: "#362C27", strength: 0.86 },
        faceBase: { enabled: true, color: "#E3AD72", strength: 0.86 },
        backSaddle: { enabled: true, color: "#2B2320", strength: 0.92, depth: 0.56 },
        chestBelly: { enabled: true, color: "#E8B982", strength: 0.84 },
        hindLeg: { enabled: true, color: "#E0AA6E", strength: 0.86 },
        earsOuter: { enabled: true, color: "#2E2522", strength: 0.90 },
        earsInner: { enabled: true, color: "#E6A988", strength: 0.84 },
        tailBase: { enabled: true, color: "#2E2522", strength: 0.90 },
        tailTip: { enabled: true, color: "#1E1816", strength: 0.88, ratio: 0.36 }
      }
    }
  },
  corgi_white_socks: {
    id: "corgi_white_socks",
    nameZh: "柯基 / 柴犬白围脖白袜",
    nameEn: "Corgi / Shiba White Bib & Socks",
    recommendedBase: "samoyed",
    notes: "Warm red-gold coat with crisp white chest bib, white snout patch, pip brows, soft blush, and white paw socks.",
    paletteOverrides: {
      ink: "#4A2E1B",
      legPrimary: "#E59856",
      legShade: "#CC7E3F"
    },
    eyeStyle: "bean",
    irisColor: null,
    diyZones: {
      enabled: true,
      furZonesBaked: false,
      muzzle: {
        style: "snout_patch",
        color: "#FFFDF9",
        bridgeColor: "#FFF5E8",
        opacity: 0.95,
        rx: 28,
        ry: 22,
        offsetX: 1,
        offsetY: 5,
        feather: 0.36,
        parallax: 1.18,
        syncLipCover: true
      },
      brows: { style: "pip_dots", color: "#FFF9F0", size: 1.0, offsetX: 0, offsetY: 0, opacity: 0.94 },
      cheeks: { style: "soft_blush", color: "#F6A6A6", size: 0.95, opacity: 0.45 },
      eyes: { leftColor: null, rightColor: null },
      pawSocks: { enabled: true, color: "#FFFDF9", length: 0.38 },
      furZones: {
        crown: { enabled: true, color: "#DF8B49", strength: 0.82 },
        faceBase: { enabled: true, color: "#E59654", strength: 0.80 },
        backSaddle: { enabled: false, color: "#332925", strength: 0.90, depth: 0.52 },
        chestBelly: { enabled: true, color: "#FFFDF8", strength: 0.92 },
        hindLeg: { enabled: true, color: "#E49553", strength: 0.78 },
        earsOuter: { enabled: true, color: "#D98240", strength: 0.85 },
        earsInner: { enabled: true, color: "#FFF6EC", strength: 0.85 },
        tailBase: { enabled: true, color: "#DF8B49", strength: 0.84 },
        tailTip: { enabled: true, color: "#FFFDF9", strength: 0.92, ratio: 0.42 }
      }
    }
  },
  ice_blue_heterochromia: {
    id: "ice_blue_heterochromia",
    nameZh: "烟灰冰蓝异瞳",
    nameEn: "Smoky Slate & Ice-Blue Heterochromia",
    recommendedBase: "samoyed",
    notes: "Smoky slate crown/saddle, snowy chest and paw socks, plus ice-blue left eye and warm amber right eye.",
    paletteOverrides: {
      ink: "#3C4048",
      legPrimary: "#9BA3B0",
      legShade: "#7B8494"
    },
    eyeStyle: "almond",
    irisColor: "#2EA8E6",
    diyZones: {
      enabled: true,
      furZonesBaked: false,
      muzzle: {
        style: "bridge_mask",
        color: "#F8FAFC",
        bridgeColor: "#E2E8F0",
        opacity: 0.84,
        rx: 26,
        ry: 20,
        offsetX: 0,
        offsetY: 4,
        feather: 0.50,
        parallax: 1.16,
        syncLipCover: true
      },
      brows: { style: "arch_brows", color: "#475569", size: 0.95, offsetX: 0, offsetY: 0, opacity: 0.88 },
      cheeks: { style: "soft_blush", color: "#F4A4B8", size: 1.0, opacity: 0.46 },
      eyes: { leftColor: "#2EA8E6", rightColor: "#D9821E" },
      pawSocks: { enabled: true, color: "#F8FAFC", length: 0.36 },
      furZones: {
        crown: { enabled: true, color: "#525B68", strength: 0.80 },
        faceBase: { enabled: false, color: "#E5B37A", strength: 0.85 },
        backSaddle: { enabled: true, color: "#48515E", strength: 0.85, depth: 0.48 },
        chestBelly: { enabled: true, color: "#F8FAFC", strength: 0.86 },
        hindLeg: { enabled: false, color: "#E4B278", strength: 0.85 },
        earsOuter: { enabled: true, color: "#3E4652", strength: 0.88 },
        earsInner: { enabled: true, color: "#F3C7CE", strength: 0.80 },
        tailBase: { enabled: true, color: "#525B68", strength: 0.84 },
        tailTip: { enabled: true, color: "#F8FAFC", strength: 0.92, ratio: 0.44 }
      }
    }
  },
  caramel_milk_tea: {
    id: "caramel_milk_tea",
    nameZh: "焦糖奶茶垂耳修勾",
    nameEn: "Caramel Milk-Tea Floppy Pup",
    recommendedBase: "golden",
    notes: "Warm toasted caramel coat, cream chest/cheeks, and gentle bean eyes — great for poodles, doodles, or golden mixes.",
    paletteOverrides: {
      ink: "#4A3122",
      legPrimary: "#EFC595",
      legShade: "#D9A06B"
    },
    eyeStyle: "bean",
    irisColor: null,
    diyZones: {
      enabled: true,
      furZonesBaked: false,
      muzzle: {
        style: "snout_patch",
        color: "#FCEBD7",
        bridgeColor: "#F6DEC2",
        opacity: 0.78,
        rx: 26,
        ry: 20,
        offsetX: 0,
        offsetY: 4,
        feather: 0.48,
        parallax: 1.15,
        syncLipCover: true
      },
      brows: { style: "none", color: "#E8B474", size: 1.0, offsetX: 0, offsetY: 0, opacity: 0.9 },
      cheeks: { style: "soft_blush", color: "#F59E9E", size: 1.0, opacity: 0.42 },
      eyes: { leftColor: null, rightColor: null },
      pawSocks: { enabled: true, color: "#FFF6EB", length: 0.28 },
      furZones: {
        crown: { enabled: true, color: "#DE9E62", strength: 0.78 },
        faceBase: { enabled: true, color: "#EBB67F", strength: 0.76 },
        backSaddle: { enabled: false, color: "#C6864E", strength: 0.8, depth: 0.5 },
        chestBelly: { enabled: true, color: "#FFF3E4", strength: 0.84 },
        hindLeg: { enabled: true, color: "#E2A66B", strength: 0.76 },
        earsOuter: { enabled: true, color: "#C9854C", strength: 0.86 },
        earsInner: { enabled: true, color: "#F2C09C", strength: 0.80 },
        tailBase: { enabled: true, color: "#D99459", strength: 0.82 },
        tailTip: { enabled: true, color: "#FFF5E8", strength: 0.86, ratio: 0.34 }
      }
    }
  }
});

/* ============================================================================
 * Built-in Breed Data Loader (reads real app/renderer/js/breeds.js + breed_assets.js)
 * ============================================================================ */

let _builtinCache = null;

function loadBuiltinData() {
  if (_builtinCache) return _builtinCache;
  const ctx = {};
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.console = { log() {}, warn() {}, error() {} };
  vm.runInNewContext(fs.readFileSync(BREEDS_JS_PATH, "utf8"), ctx, { filename: "breeds.js" });
  vm.runInNewContext(fs.readFileSync(BREED_ASSETS_JS_PATH, "utf8"), ctx, { filename: "breed_assets.js" });

  const potepup = ctx.PotePup || {};
  const breeds = potepup.BREEDS || {};
  const breedOrder = Array.isArray(potepup.BREED_ORDER) ? potepup.BREED_ORDER : Object.keys(breeds);
  const assets = potepup.BREED_ASSETS || {};
  const headphoneSpecs = potepup.HEADPHONE_SPECS || {};

  _builtinCache = { breeds, breedOrder, assets, headphoneSpecs };
  return _builtinCache;
}

function resolveBreedId(rawId) {
  const { breeds } = loadBuiltinData();
  const key = String(rawId || "golden").trim().toLowerCase();
  const canonical = BREED_ALIASES[key] || key;
  if (!breeds[canonical]) {
    throw new Error(
      `Unknown baseBreed "${rawId}". Available built-in bases: ${Object.keys(breeds).join(", ")} (alias "jack" -> "jack_russell").`
    );
  }
  return canonical;
}

/* ============================================================================
 * Color & Path Helpers
 * ============================================================================ */

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function hexToRgb(hex) {
  let s = String(hex || "#CCCCCC").trim().replace(/^#/, "");
  if (s.length === 3) {
    s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  }
  return {
    r: parseInt(s.slice(0, 2), 16) || 0,
    g: parseInt(s.slice(2, 4), 16) || 0,
    b: parseInt(s.slice(4, 6), 16) || 0
  };
}

function rgbToHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((n) => clampByte(n).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function shiftHex(hex, delta) {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHex(r + delta, g + delta, b + delta);
}

function mixHex(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
}

function normalizeHex6(color, fallback) {
  if (typeof color !== "string") return fallback;
  const s = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return ("#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toUpperCase();
  }
  return fallback;
}

function assertStrictColor(val, fieldName) {
  if (!isStrictColor(val)) {
    throw new Error(`Invalid color for "${fieldName}": expected #RGB, #RRGGBB, #RRGGBBAA, or rgba(r,g,b,a).`);
  }
  return val;
}

function grad3(hex) {
  const base = normalizeHex6(hex, "#CCCCCC");
  return [shiftHex(base, 14), base, shiftHex(base, -18)];
}

function grad5(hex) {
  const base = normalizeHex6(hex, "#CCCCCC");
  return [shiftHex(base, 22), shiftHex(base, 10), base, shiftHex(base, -12), shiftHex(base, -24)];
}

function canonicalExistingAncestor(p) {
  let cur = path.resolve(p);
  const tail = [];
  while (!fs.existsSync(cur)) {
    const parent = path.dirname(cur);
    if (parent === cur) break;
    tail.unshift(path.basename(cur));
    cur = parent;
  }
  const realBase = fs.existsSync(cur) ? fs.realpathSync(cur) : cur;
  return path.join(realBase, ...tail);
}

function getAllowedRoots() {
  const rawRoots = [process.cwd(), REPO_ROOT, os.tmpdir()];
  if (process.platform !== "win32" && fs.existsSync("/tmp")) {
    rawRoots.push("/tmp");
  }
  if (process.env.POTEPUP_MCP_ALLOW_DIR) {
    rawRoots.push(process.env.POTEPUP_MCP_ALLOW_DIR);
  }
  const resolved = [];
  for (const r of rawRoots) {
    try {
      resolved.push(fs.realpathSync(r));
    } catch {
      resolved.push(path.resolve(r));
    }
  }
  return [...new Set(resolved)];
}

function isPathWithinRoot(candidate, root) {
  const rel = path.relative(root, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * Safely resolve an output file path, rejecting directory traversal and writes
 * outside the workspace, cwd, or system temp directory.
 */
function resolveSafeOutputPath(rawPath, defaultFilename, requiredExt) {
  const input = rawPath !== undefined && rawPath !== null && String(rawPath).trim() !== ""
    ? String(rawPath).trim()
    : defaultFilename;

  if (input.includes("\0")) {
    throw new Error("outputPath must not contain null bytes.");
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input) && !/^[A-Za-z]:[\\/]/.test(input)) {
    throw new Error("outputPath must be a local filesystem path, not a URI.");
  }

  // Explicitly block relative traversal segments like "../../etc/..."
  if (!path.isAbsolute(input)) {
    const segs = input.split(/[\\/]+/);
    if (segs.includes("..")) {
      throw new Error(`Unsafe directory traversal ("..") rejected in outputPath: "${input}".`);
    }
  }

  let target = path.isAbsolute(input) ? path.resolve(input) : path.resolve(process.cwd(), input);
  if (requiredExt && !target.toLowerCase().endsWith(requiredExt)) {
    target += requiredExt;
  }

  const canonicalTarget = canonicalExistingAncestor(target);
  const allowedRoots = getAllowedRoots();
  const allowed = allowedRoots.some((root) => isPathWithinRoot(canonicalTarget, root));
  if (!allowed) {
    throw new Error(
      `Refusing to write outside allowed directories (cwd, repo root, or tmpdir): "${input}".`
    );
  }

  return canonicalTarget;
}

function readSafePartBuffer(filePath, partKey) {
  if (typeof filePath !== "string" || filePath.trim() === "") {
    throw new Error(`parts.${partKey}Path must be a non-empty file path.`);
  }
  if (filePath.includes("\0")) {
    throw new Error(`parts.${partKey}Path contains forbidden null byte.`);
  }
  const abs = path.resolve(filePath);
  const st = fs.lstatSync(abs);
  if (st.isSymbolicLink() || !st.isFile()) {
    throw new Error(`parts.${partKey}Path must point to a regular image file (not a symlink or directory).`);
  }
  if (st.size > LIMITS.maxImageBytes) {
    throw new Error(`parts.${partKey}Path exceeds 2 MB limit (${st.size} bytes).`);
  }
  const ext = path.extname(abs).toLowerCase();
  if (ext !== ".png" && ext !== ".webp") {
    throw new Error(`parts.${partKey}Path must be a .png or .webp file (got "${ext}").`);
  }
  return {
    ext: ext.slice(1),
    buffer: fs.readFileSync(abs)
  };
}

function decodeDataUriPng(uri, label) {
  const m = /^data:image\/(png|webp);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(uri || "");
  if (!m) {
    throw new Error(`Built-in asset "${label}" is not a valid base64 PNG/WebP data URI.`);
  }
  return {
    ext: m[1].toLowerCase(),
    buffer: Buffer.from(m[2].replace(/\s+/g, ""), "base64")
  };
}

function deepClone(v) {
  return JSON.parse(JSON.stringify(v));
}

function cleanPlacement(pl) {
  if (!pl) return null;
  const out = {
    x: pl.x,
    y: pl.y,
    w: pl.w,
    h: pl.h,
    cx: pl.cx,
    cy: pl.cy
  };
  if (pl.rotDeg !== undefined) out.rotDeg = pl.rotDeg;
  if (pl.scale1024 !== undefined) out.scale1024 = pl.scale1024;
  if (pl.cx1024 !== undefined) out.cx1024 = pl.cx1024;
  if (pl.cy1024 !== undefined) out.cy1024 = pl.cy1024;
  return out;
}

/**
 * Run tools/potepup-skin-validator/validate.mjs directly and return both
 * the CLI summary text and structured validation details.
 */
function runExternalValidator(targetPath, forceType = null) {
  const absPath = path.resolve(targetPath);
  const structured = validatePath(absPath, { forceType });
  const args = [VALIDATOR_PATH];
  if (forceType) args.push("--type", forceType);
  args.push(absPath);

  let output = "";
  let exitCode = 0;
  try {
    output = execFileSync(process.execPath, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
  } catch (err) {
    exitCode = typeof err.status === "number" ? err.status : 1;
    const stdout = err.stdout ? String(err.stdout).trim() : "";
    const stderr = err.stderr ? String(err.stderr).trim() : "";
    output = [stdout, stderr].filter(Boolean).join("\n");
  }

  return {
    valid: Boolean(structured.valid && exitCode === 0),
    kind: structured.kind,
    path: absPath,
    output,
    meta: structured.meta,
    errors: structured.errors || [],
    warnings: structured.warnings || []
  };
}

/* ============================================================================
 * MCP Tool Implementations
 * ============================================================================ */

function toolListBuiltinBases() {
  const { breeds, breedOrder, assets } = loadBuiltinData();
  const bases = breedOrder.map((id) => {
    const b = breeds[id];
    const a = assets[id] || {};
    const irisColor =
      b.irisColor ||
      (b.components && b.components.irisColor) ||
      (b.palette && b.palette.irisColor) ||
      null;
    return {
      id: b.id,
      aliases: id === "jack_russell" ? ["jack", "jrt"] : id === "shepherd" ? ["gsd", "german_shepherd"] : [],
      nameZh: b.name,
      nameEn: b.nameEn,
      size: b.sizeClass,
      eyeStyle: b.components ? b.components.eyeStyle : "bean",
      irisColor,
      earType: b.components ? b.components.earType : null,
      tailType: b.components ? b.components.tailType : null,
      hasEarRight: Boolean(a.images && a.images.earRight),
      img2imgBaseWarning:
        id === "husky"
          ? "WARNING: Do NOT use husky as an img2img base for patterned breeds — its strong 3-flame forehead mask bleeds through. Use golden, samoyed, or shepherd instead."
          : null,
      palette: {
        ink: b.palette.ink,
        furPrimary: b.palette.furPrimary,
        legPrimary: b.palette.legPrimary,
        legShade: b.palette.legShade
      },
      placements: {
        tail: cleanPlacement(a.placements && a.placements.tail),
        earLeft: cleanPlacement(a.placements && a.placements.earLeft),
        earRight: cleanPlacement(a.placements && a.placements.earRight)
      }
    };
  });

  return {
    count: bases.length,
    canvasLogicalSize: LIMITS.canvasSize,
    stageSize: { width: LIMITS.stageWidth, height: LIMITS.stageHeight },
    bases,
    diyZoneRecipes: Object.values(DIY_ZONE_RECIPES)
  };
}

function toolGetSplitTemplate(args = {}) {
  const baseBreed = resolveBreedId(args.baseBreed || "golden");
  const dogDescription = typeof args.dogDescription === "string" ? args.dogDescription.trim() : "";
  const { breeds, assets } = loadBuiltinData();
  const b = breeds[baseBreed];
  const a = assets[baseBreed];

  const subjectDesc = dogDescription || "a cute hand-drawn dog matching the user's photo";
  const warnings = [
    "CRITICAL: Never use 'husky' as an img2img reference base for patterned dogs — its bold three-flame forehead mask causes pattern bleed. Prefer 'golden' (floppy ears), 'samoyed' (fluffy erect ears), 'shepherd' (sleek erect ears + almond eyes), or 'jack_russell' (small smooth coat)."
  ];
  if (baseBreed === "husky") {
    warnings.unshift(
      "You requested 'husky' as baseBreed. Only use 'husky' for husky-like facial masks; for other breeds switch to 'golden', 'samoyed', or 'shepherd'."
    );
  }

  return {
    baseBreed,
    baseNameZh: b.name,
    baseNameEn: b.nameEn,
    sizeClass: b.sizeClass,
    eyeStyle: b.components.eyeStyle,
    irisColor: b.irisColor || b.components.irisColor || null,
    warnings,
    canvasContract: {
      logicalSize: "416x416",
      recommendedExportPx: "1024x1024 (or 416x416)",
      maxImagePx: "2048x2048",
      maxBytesPerImage: LIMITS.maxImageBytes,
      maxPackBytes: LIMITS.maxPackBytes,
      format: "Transparent RGBA PNG (colorType 6) or lossless RGBA WebP (VP8L/VP8X+ALPH)",
      orientation: "3/4 view seated facing right-downward toward a mechanical keyboard"
    },
    parts: {
      core: {
        filename: "parts/core.png",
        required: true,
        rules: [
          "Draw ONLY torso + hind legs + clean faceless head silhouette with warm hand-drawn ink outlines and watercolor coat shading.",
          "LEAVE EYES, NOSE, AND MOUTH BLANK (fill face area with clean base fur color) — PotePup's 60FPS engine animates live blinking, gaze tracking, panting tongue, and esports headset over the head.",
          "DO NOT draw front legs/paws — PotePup renders dynamic Bezier IK front paws from palette.legPrimary / palette.legShade."
        ]
      },
      tail: {
        filename: "parts/tail.png",
        required: true,
        pivotAnchor: b.anchors.tailPivot,
        placement: cleanPlacement(a.placements.tail),
        rules: [
          "Standalone tail sprite on 100% transparent background.",
          "Rotates dynamically around anchors.tailPivot inside placements.tail."
        ]
      },
      earLeft: {
        filename: "parts/earLeft.png",
        required: false,
        pivotAnchor: b.anchors.leftEarPivot,
        placement: cleanPlacement(a.placements.earLeft),
        rules: [
          "Near-side (left on canvas) ear sprite on 100% transparent background.",
          "Driven by spring physics around anchors.leftEarPivot."
        ]
      },
      earRight: {
        filename: "parts/earRight.png",
        required: false,
        nullable: true,
        pivotAnchor: b.anchors.rightEarPivot,
        placement: cleanPlacement(a.placements.earRight),
        rules: [
          "Far-side (right on canvas) ear sprite on 100% transparent background.",
          "Set to null for single-visible-ear dogs (like Jack Russell)."
        ]
      }
    },
    anchors: b.anchors,
    placements: {
      tail: cleanPlacement(a.placements.tail),
      earLeft: cleanPlacement(a.placements.earLeft),
      earRight: cleanPlacement(a.placements.earRight)
    },
    neckWarp: a.neckWarp,
    nearMaskY: a.nearMaskY,
    mouth: a.mouth,
    imageGenPromptTemplate: {
      core: `Hand-drawn warm storybook watercolor illustration with clean dark-brown ink outline (${b.palette.ink}), isolated on pure transparent background (RGBA alpha). Seated 3/4 view facing bottom-right: ${subjectDesc}. IMPORTANT: Keep the face COMPLETELY BLANK of eyes, nose, and mouth (smooth fur only) and OMIT both front legs (closed smooth chest contour) so a 2.5D desktop pet rig can animate dynamic eyes, mouth, and typing paws. OMIT ears and tail (they are separate layers). Centered on a 1024x1024 square canvas matching PotePup ${baseBreed} proportions.`,
      tail: `Matching hand-drawn watercolor + ink outline (${b.palette.ink}) standalone tail for ${subjectDesc}, isolated on 100% transparent background, clean base stump ready to tuck behind hip.`,
      earLeft: `Matching hand-drawn watercolor + ink outline (${b.palette.ink}) standalone near-side left ear for ${subjectDesc}, isolated on 100% transparent background.`,
      earRight: `Matching hand-drawn watercolor + ink outline (${b.palette.ink}) standalone far-side right ear for ${subjectDesc}, isolated on 100% transparent background.`
    }
  };
}

function toolCreateCustomDogSkin(args = {}) {
  const id = String(args.id || "").trim().toLowerCase();
  if (!ID_REGEX.test(id)) {
    throw new Error(`Invalid id "${args.id}": must match ^[a-z0-9_-]{2,32}$.`);
  }
  if (LIMITS.builtinBreeds.includes(id)) {
    throw new Error(`id "${id}" collides with a built-in PotePup breed (${LIMITS.builtinBreeds.join(", ")}). Choose a custom slug like "my_${id}".`);
  }

  const nameZh = String(args.nameZh || args.name || args.nameEn || id).trim();
  const nameEn = String(args.nameEn || args.nameZh || id).trim();
  if (!nameZh || nameZh.length > 64) {
    throw new Error("nameZh must be a non-empty string (<= 64 chars).");
  }

  const baseBreed = resolveBreedId(args.baseBreed || "golden");
  const { breeds, assets, headphoneSpecs } = loadBuiltinData();
  const b = breeds[baseBreed];
  const a = assets[baseBreed];

  const sizeClass = args.size ? String(args.size).toUpperCase() : b.sizeClass;
  if (!["S", "M", "L"].includes(sizeClass)) {
    throw new Error(`Invalid size "${args.size}": expected "S", "M", or "L".`);
  }

  const eyeStyle = args.eyeStyle ? String(args.eyeStyle) : (b.components && b.components.eyeStyle) || "bean";
  if (!["bean", "almond", "almond_whale"].includes(eyeStyle)) {
    throw new Error(`Invalid eyeStyle "${eyeStyle}": expected "bean", "almond", or "almond_whale".`);
  }

  const irisColor =
    args.irisColor !== undefined
      ? (args.irisColor === null ? null : assertStrictColor(args.irisColor, "irisColor"))
      : (b.irisColor || (b.components && b.components.irisColor) || null);

  const palette = deepClone(b.palette);
  const palettePatchFields = ["ink", "legPrimary", "legShade", "furPrimary", "furSecondary", "furShade", "nose"];
  for (const field of palettePatchFields) {
    if (args[field] !== undefined && args[field] !== null) {
      palette[field] = assertStrictColor(args[field], field);
    }
  }
  if (irisColor) {
    palette.irisColor = irisColor;
  }

  const badgeColor =
    args.badgeColor !== undefined && args.badgeColor !== null
      ? assertStrictColor(args.badgeColor, "badgeColor")
      : (args.legPrimary ? assertStrictColor(args.legPrimary, "legPrimary") : b.badgeColor);

  // Resolve 4 PNG/WebP part buffers (either custom paths or cloned from clean built-in baseBreed)
  const partsInput = args.parts && typeof args.parts === "object" ? args.parts : {};
  const partEntries = [];
  const manifestParts = {};
  const partKeys = ["core", "tail", "earLeft", "earRight"];

  for (const key of partKeys) {
    const pathProp = `${key}Path`;
    const explicit = partsInput[pathProp];

    if (explicit === null) {
      if (key === "core" || key === "tail") {
        throw new Error(`parts.${pathProp} cannot be null; core and tail are strictly required.`);
      }
      manifestParts[key] = null;
      continue;
    }

    let decoded = null;
    if (typeof explicit === "string" && explicit.trim() !== "") {
      decoded = readSafePartBuffer(explicit.trim(), key);
    } else if (a.images && a.images[key]) {
      decoded = decodeDataUriPng(a.images[key], `${baseBreed}.${key}`);
    } else if (key === "core" || key === "tail") {
      throw new Error(`Built-in base "${baseBreed}" is missing required part "${key}".`);
    } else {
      manifestParts[key] = null;
      continue;
    }

    const relPath = `parts/${key}.${decoded.ext}`;
    manifestParts[key] = relPath;
    partEntries.push({ name: relPath, data: decoded.buffer, compress: false });
  }

  const anchors = deepClone(b.anchors);
  const placements = {
    tail: cleanPlacement(a.placements.tail),
    earLeft: manifestParts.earLeft ? cleanPlacement(a.placements.earLeft) : null,
    earRight: manifestParts.earRight ? cleanPlacement(a.placements.earRight) : null
  };
  if (!manifestParts.earLeft) anchors.leftEarPivot = null;
  if (!manifestParts.earRight) anchors.rightEarPivot = null;

  const mouth = deepClone(a.mouth);
  const components = deepClone(b.components);
  components.eyeStyle = eyeStyle;
  if (irisColor) components.irisColor = irisColor;

  let diyZones = undefined;
  if (args.diyZones && typeof args.diyZones === "object") {
    diyZones = deepClone(args.diyZones);
    if (diyZones.enabled === undefined) diyZones.enabled = true;
    if (diyZones.furZonesBaked === undefined) diyZones.furZonesBaked = false;
    if (
      diyZones.enabled !== false &&
      diyZones.muzzle &&
      diyZones.muzzle.style &&
      diyZones.muzzle.style !== "none" &&
      diyZones.muzzle.syncLipCover !== false &&
      typeof diyZones.muzzle.color === "string" &&
      isStrictColor(diyZones.muzzle.color)
    ) {
      const mc = normalizeHex6(diyZones.muzzle.color, mouth.lipCoverColors[1]);
      mouth.lipCoverColors = [shiftHex(mc, 6), mc, shiftHex(mc, -6)];
    }
  }

  const manifest = {
    schemaVersion: SCHEMA_VERSION,
    packType: "skin",
    id,
    name: nameZh,
    nameEn,
    author: "PotePup Workshop MCP",
    version: "1.0.0",
    description: `Custom ${nameEn} desktop pet skin built from ${baseBreed} base via potepup-workshop-mcp.`,
    badgeColor,
    sizeClass,
    eyeStyle,
    ...(irisColor ? { irisColor } : {}),
    components,
    proportions: deepClone(b.proportions),
    anchors,
    palette,
    physics: deepClone(b.physics),
    placements,
    neckWarp: deepClone(a.neckWarp),
    nearMaskY: deepClone(a.nearMaskY),
    mouth,
    parts: manifestParts,
    ...(headphoneSpecs[baseBreed] ? { headphoneSpec: deepClone(headphoneSpecs[baseBreed]) } : {}),
    ...(diyZones ? { diyZones } : {})
  };

  const zipBuf = buildZip([
    { name: "manifest.json", data: JSON.stringify(manifest, null, 2), compress: true },
    ...partEntries
  ]);

  const outPath = resolveSafeOutputPath(args.outputPath, `${id}.potepup`, ".potepup");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, zipBuf);

  const validation = runExternalValidator(outPath, "skin");

  return {
    ok: validation.valid,
    outputPath: outPath,
    bytes: zipBuf.length,
    id,
    nameZh,
    nameEn,
    baseBreed,
    sizeClass,
    eyeStyle,
    irisColor,
    partFiles: manifestParts,
    validationSummary: validation.output,
    validationErrors: validation.errors,
    nextStep: validation.valid
      ? `Drag and drop "${outPath}" onto the PotePup desktop window (or open Preferences -> Import Custom Pack / ${WORKSHOP_URL}) to meet ${nameEn}!`
      : "Validation reported errors; inspect validationErrors and re-run create_custom_dog_skin."
  };
}

function toolCreateKeyboardTheme(args = {}) {
  const id = String(args.id || "").trim().toLowerCase();
  if (!ID_REGEX.test(id)) {
    throw new Error(`Invalid id "${args.id}": must match ^[a-z0-9_-]{2,32}$.`);
  }
  if (LIMITS.reservedKbThemes.includes(id)) {
    throw new Error(`id "${id}" collides with a reserved built-in keyboard theme (${LIMITS.reservedKbThemes.join(", ")}).`);
  }

  const nameZh = String(args.nameZh || args.name || args.nameEn || id).trim();
  const nameEn = String(args.nameEn || args.nameZh || id).trim();
  if (!nameZh || nameZh.length > 64) {
    throw new Error("nameZh must be a non-empty string (<= 64 chars).");
  }

  const caseColor = normalizeHex6(assertStrictColor(args.caseColor || "#F7C9A8", "caseColor"), "#F7C9A8");
  const plateColor = normalizeHex6(assertStrictColor(args.plateColor || "#4A2A22", "plateColor"), "#4A2A22");
  const keyColor = normalizeHex6(assertStrictColor(args.keyColor || "#FFF6EC", "keyColor"), "#FFF6EC");
  const accentColor = normalizeHex6(assertStrictColor(args.accentColor || "#EF4A23", "accentColor"), "#EF4A23");
  const legendColor = normalizeHex6(assertStrictColor(args.legendColor || "#2B1B14", "legendColor"), "#2B1B14");
  const glowColor = normalizeHex6(assertStrictColor(args.glowColor || accentColor, "glowColor"), accentColor);

  const rgbMode = String(args.rgbMode || "breathe").trim().toLowerCase();
  const validRgbModes = ["off", "static", "breathe", "wave", "reactive", "rainbow"];
  if (!validRgbModes.includes(rgbMode)) {
    throw new Error(`Invalid rgbMode "${rgbMode}": expected one of ${validRgbModes.join(", ")}.`);
  }

  const border = shiftHex(plateColor, -28);
  const feet = shiftHex(plateColor, -10);
  const modTop = mixHex(keyColor, caseColor, 0.42);
  const spaceTop = mixHex(keyColor, caseColor, 0.14);
  const accentLum = (() => {
    const { r, g, b } = hexToRgb(accentColor);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  })();
  const accentLegend = accentLum > 0.58 ? "#1B120D" : "#FFF9F4";

  const theme = {
    schemaVersion: SCHEMA_VERSION,
    packType: "keyboard-theme",
    id,
    name: nameZh,
    nameEn,
    author: "PotePup Workshop MCP",
    version: "1.0.0",
    description: `${nameEn} custom 61-key mechanical keyboard & 3D wireless mouse theme.`,
    case: {
      top: grad3(caseColor),
      wallLeft: grad3(shiftHex(caseColor, -34)),
      wallFront: grad3(shiftHex(caseColor, -56)),
      border,
      feet,
      usbPort: shiftHex(border, 10)
    },
    plate: {
      fill: grad3(plateColor),
      border
    },
    keycaps: {
      alpha: {
        top: keyColor,
        topLit: mixHex(keyColor, glowColor, 0.45),
        leftWall: shiftHex(keyColor, -26),
        frontWall: shiftHex(keyColor, -48),
        wallLit: mixHex(shiftHex(keyColor, -20), glowColor, 0.55),
        legend: legendColor,
        legendLit: shiftHex(legendColor, -14),
        hi: "rgba(255, 252, 248, 0.85)"
      },
      mod: {
        top: modTop,
        topLit: mixHex(modTop, glowColor, 0.45),
        leftWall: shiftHex(modTop, -24),
        frontWall: shiftHex(modTop, -44),
        wallLit: mixHex(shiftHex(modTop, -18), glowColor, 0.55),
        legend: legendColor,
        legendLit: shiftHex(legendColor, -14),
        hi: "rgba(255, 246, 236, 0.65)"
      },
      space: {
        top: spaceTop,
        topLit: mixHex(spaceTop, glowColor, 0.45),
        leftWall: shiftHex(spaceTop, -24),
        frontWall: shiftHex(spaceTop, -44),
        wallLit: mixHex(shiftHex(spaceTop, -18), glowColor, 0.55),
        legend: legendColor,
        legendLit: shiftHex(legendColor, -14),
        hi: "rgba(255, 250, 244, 0.78)"
      },
      accent: {
        top: accentColor,
        topLit: shiftHex(accentColor, 36),
        leftWall: shiftHex(accentColor, -24),
        frontWall: shiftHex(accentColor, -48),
        wallLit: shiftHex(accentColor, 18),
        legend: accentLegend,
        legendLit: accentLegend,
        hi: "rgba(255, 244, 234, 0.55)"
      }
    },
    rgb: {
      defaultMode: rgbMode,
      glowColor,
      glowSecondary: shiftHex(glowColor, 24),
      brightness: 0.84,
      speed: 1.1
    },
    mouse: {
      top: grad5(mixHex(keyColor, caseColor, 0.2)),
      skirt: grad3(shiftHex(caseColor, -30)),
      wheel: grad3(accentColor),
      border,
      aura: glowColor
    }
  };

  const jsonBytes = Buffer.from(JSON.stringify(theme, null, 2) + "\n", "utf8");
  const outPath = resolveSafeOutputPath(args.outputPath, `${id}.potepup-kb`, ".potepup-kb");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, jsonBytes);

  const validation = runExternalValidator(outPath, "kb");

  return {
    ok: validation.valid,
    outputPath: outPath,
    bytes: jsonBytes.length,
    id,
    nameZh,
    nameEn,
    rgbMode,
    validationSummary: validation.output,
    validationErrors: validation.errors,
    nextStep: validation.valid
      ? `Drag and drop "${outPath}" onto PotePup (or load it in ${WORKSHOP_URL}) to apply the ${nameEn} keyboard theme!`
      : "Validation reported errors; inspect validationErrors and re-run create_keyboard_theme."
  };
}

function toolValidateSkinPack(args = {}) {
  const target = typeof args.path === "string" ? args.path.trim() : "";
  if (!target) {
    throw new Error('Missing required parameter "path".');
  }
  const forceType = args.type === "skin" || args.type === "kb" ? args.type : null;
  return runExternalValidator(target, forceType);
}

function toolGetInstallInstructions(args = {}) {
  const platform = String(args.platform || "all").toLowerCase();
  const packType = args.packType === "keyboard-theme" ? "keyboard-theme" : "skin";
  const ext = packType === "keyboard-theme" ? ".potepup-kb" : ".potepup";

  const platforms = {
    macos: {
      name: "macOS (Apple Silicon & Intel Universal)",
      steps: [
        "Open PotePup.app (menu bar dog icon or floating desktop pet).",
        `Option A (Fastest): Drag and drop your ${ext} file directly onto the PotePup pet window.`,
        `Option B: Click the menu bar PotePup icon -> Preferences -> Custom Skins & Keyboards -> Import ${ext}.`,
        "Your custom pet / keyboard theme loads 100% offline immediately."
      ]
    },
    windows: {
      name: "Windows 10 / 11 (Native Win32)",
      steps: [
        "Launch PotePup.exe.",
        `Option A: Drag and drop your ${ext} file onto the PotePup window (ensure Click-Through is temporarily off in tray menu).`,
        `Option B: Right-click the system tray icon -> Preferences -> Import ${ext}.`
      ]
    },
    linux: {
      name: "Linux (X11 / AppImage / Native Binary)",
      steps: [
        "Start PotePup.",
        `Drag and drop your ${ext} file onto the PotePup window, or open the tray menu -> Preferences -> Import ${ext}.`
      ]
    },
    uos: {
      name: "UnionTech UOS / Deepin (统信 UOS)",
      steps: [
        "启动 PotePup 桌宠应用（若开启了鼠标穿透，请先在托盘菜单临时关闭）。",
        `将生成的 ${ext} 文件直接拖入小狗窗口，或通过托盘菜单「偏好设置 -> 导入自定义包」选择该文件即可离线生效。`
      ]
    }
  };

  return {
    packType,
    fileExtension: ext,
    workshopUrl: WORKSHOP_URL,
    validatorCommand: `node tools/potepup-skin-validator/validate.mjs <your-file${ext}>`,
    privacyNote: "100% offline local import — zero uploads, zero external URLs, zero executable scripts.",
    platforms: platform === "all" ? platforms : { [platform]: platforms[platform] || platforms.macos }
  };
}

/* ============================================================================
 * MCP Schemas: Tools, Resources, Prompts
 * ============================================================================ */

const TOOLS = [
  {
    name: "list_builtin_bases",
    description:
      "List all PotePup built-in dog bases (golden, samoyed, shepherd, husky, malamute, jack_russell) with sizeClass (S/M/L), eyeStyle, irisColor, default placements, and curated 14-zone diyZones preset recipes.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: "get_split_template",
    description:
      "Get the exact 4-part transparent PNG sprite specification (core.png, tail.png, earLeft.png, earRight.png), 416x416 anchor coordinate contract, and tailored image-generation prompt templates for turning a dog photo into a PotePup skin.",
    inputSchema: {
      type: "object",
      properties: {
        baseBreed: {
          type: "string",
          description: "Built-in reference base breed (default: golden). Options: golden, samoyed, shepherd, malamute, jack_russell (alias: jack), husky (not recommended for img2img of patterned breeds).",
          default: "golden"
        },
        dogDescription: {
          type: "string",
          description: "Optional visual description of the user's dog from their photo (coat color, markings, ear shape, tail, eye color)."
        }
      },
      additionalProperties: false
    }
  },
  {
    name: "create_custom_dog_skin",
    description:
      "Build and validate a real offline `.potepup` ZIP desktop pet skin pack. Optionally accepts custom 4-part transparent PNG/WebP file paths, or clones clean built-in baseBreed sprites and applies custom palette, eyeStyle, irisColor, and 14-zone diyZones markings.",
    inputSchema: {
      type: "object",
      required: ["id", "nameZh"],
      properties: {
        id: {
          type: "string",
          description: "Unique slug matching ^[a-z0-9_-]{2,32}$ (must not collide with built-in breed IDs)."
        },
        nameZh: {
          type: "string",
          description: "Chinese display name (1-64 chars, e.g. '奶茶柯基')."
        },
        nameEn: {
          type: "string",
          description: "English display name (e.g. 'Milk-Tea Corgi')."
        },
        baseBreed: {
          type: "string",
          description: "Built-in base breed to inherit rig, anchors, and fallback PNGs from (default: 'golden').",
          default: "golden"
        },
        size: {
          type: "string",
          enum: ["S", "M", "L"],
          description: "Body size class (S, M, or L)."
        },
        parts: {
          type: "object",
          description: "Optional paths to custom transparent PNG/WebP sprites. Omitted parts clone the clean baseBreed PNGs; set earRightPath to null for single-ear breeds.",
          properties: {
            corePath: { type: "string" },
            tailPath: { type: "string" },
            earLeftPath: { type: "string" },
            earRightPath: { type: ["string", "null"] }
          },
          additionalProperties: false
        },
        eyeStyle: {
          type: "string",
          enum: ["bean", "almond", "almond_whale"],
          description: "Dynamic eye rendering style."
        },
        irisColor: {
          type: ["string", "null"],
          description: "Hex iris color (e.g. '#6E3714' or '#2EA8E6') for almond eyes."
        },
        ink: { type: "string", description: "Hand-drawn ink outline hex color (#RRGGBB)." },
        legPrimary: { type: "string", description: "Dynamic front paw primary fur hex color (#RRGGBB)." },
        legShade: { type: "string", description: "Dynamic front paw shaded fur hex color (#RRGGBB)." },
        badgeColor: { type: "string", description: "Breed picker badge hex color (#RRGGBB)." },
        diyZones: {
          type: "object",
          description: "Optional 14-zone DIY markings (muzzle, brows, cheeks, eyes, pawSocks, furZones)."
        },
        outputPath: {
          type: "string",
          description: "Output `.potepup` path inside workspace, cwd, or tmpdir (defaults to ./<id>.potepup)."
        }
      },
      additionalProperties: false
    }
  },
  {
    name: "create_keyboard_theme",
    description:
      "Create and validate a real offline `.potepup-kb` 61-key 3D mechanical keyboard & wireless mouse theme pack.",
    inputSchema: {
      type: "object",
      required: ["id", "nameZh"],
      properties: {
        id: {
          type: "string",
          description: "Unique slug matching ^[a-z0-9_-]{2,32}$ (not default/warm_cream/builtin)."
        },
        nameZh: { type: "string", description: "Chinese display name (1-64 chars)." },
        nameEn: { type: "string", description: "English display name." },
        caseColor: { type: "string", description: "Keyboard case top hex color (#RRGGBB)." },
        plateColor: { type: "string", description: "Switch plate hex color (#RRGGBB)." },
        keyColor: { type: "string", description: "Alpha keycap top hex color (#RRGGBB)." },
        accentColor: { type: "string", description: "Esc/Enter accent keycap hex color (#RRGGBB)." },
        legendColor: { type: "string", description: "Keycap legend ink hex color (#RRGGBB)." },
        glowColor: { type: "string", description: "Optional RGB backlight hex color (defaults to accentColor)." },
        rgbMode: {
          type: "string",
          enum: ["off", "static", "breathe", "wave", "reactive", "rainbow"],
          default: "breathe"
        },
        outputPath: {
          type: "string",
          description: "Output `.potepup-kb` path inside workspace, cwd, or tmpdir (defaults to ./<id>.potepup-kb)."
        }
      },
      additionalProperties: false
    }
  },
  {
    name: "validate_skin_pack",
    description:
      "Run PotePup's zero-dependency security & schema validator (`tools/potepup-skin-validator/validate.mjs`) on a `.potepup`, `.potepup-kb`, `.json`, or unpacked skin directory.",
    inputSchema: {
      type: "object",
      required: ["path"],
      properties: {
        path: { type: "string", description: "Path to the `.potepup`, `.potepup-kb`, `.json`, or skin directory." },
        type: { type: "string", enum: ["skin", "kb"], description: "Optional forced pack kind." }
      },
      additionalProperties: false
    }
  },
  {
    name: "get_install_instructions",
    description:
      "Return drag-and-drop & offline import instructions for macOS, Windows, Linux, and UnionTech UOS, plus the online PotePup Workshop URL.",
    inputSchema: {
      type: "object",
      properties: {
        platform: {
          type: "string",
          enum: ["all", "macos", "windows", "linux", "uos"],
          default: "all"
        },
        packType: {
          type: "string",
          enum: ["skin", "keyboard-theme"],
          default: "skin"
        }
      },
      additionalProperties: false
    }
  }
];

const RESOURCES = [
  {
    uri: "potepup://docs/split-guide",
    name: "PotePup 4-Part Sprite Split & Skin Format Guide",
    description: "Official PotePup custom skin pack (.potepup) and keyboard theme (.potepup-kb) specification.",
    mimeType: "text/markdown"
  },
  {
    uri: "potepup://breeds/builtin",
    name: "PotePup Built-In Dog Bases & DIY Zone Recipes",
    description: "Dynamic JSON catalog of all built-in PotePup dog bases, anchor coordinates, and DIY recipes.",
    mimeType: "application/json"
  }
];

const PROMPTS = [
  {
    name: "dog_photo_to_potepup",
    description:
      "Step-by-step multimodal workflow instructing an AI Agent to turn a user's dog photo into a validated `.potepup` desktop pet skin pack using PotePup Workshop MCP tools.",
    arguments: [
      {
        name: "dogDescription",
        description: "Optional notes about the user's dog (breed, coat markings, ear shape, name).",
        required: false
      },
      {
        name: "baseBreed",
        description: "Optional preferred base breed (golden, samoyed, shepherd, malamute, jack_russell).",
        required: false
      }
    ]
  }
];

function buildDogPhotoPrompt(args = {}) {
  const desc = args.dogDescription ? `User's dog notes: ${args.dogDescription}\n` : "";
  const baseHint = args.baseBreed ? `Preferred baseBreed hint: ${args.baseBreed}\n` : "";
  return [
    "You are helping a pet owner turn their dog photo into a real, animated offline `.potepup` desktop pet pack using the `potepup-workshop-mcp` server.",
    desc + baseHint,
    "Follow this exact workflow:",
    "1. Call `list_builtin_bases` first to inspect all 6 built-in dog silhouettes (`golden`, `samoyed`, `shepherd`, `malamute`, `jack_russell`, `husky`) and curated `diyZones` recipes.",
    "2. Study the user's dog photo carefully:",
    "   - Ear silhouette: floppy -> `golden`; fluffy erect -> `samoyed` or `malamute`; sleek erect + noble almond eyes -> `shepherd`; small smooth single-folded ear -> `jack_russell`.",
    "   - WARNING: NEVER use `husky` as an img2img reference base for patterned dogs because its strong 3-flame forehead mask bleeds through.",
    "   - Extract coat colors (`furPrimary`, `legPrimary`, `legShade`, `ink`), eye style (`bean` for round cute eyes, `almond` for expressive iris eyes, `almond_whale` for cheeky side-eye), `irisColor`, and markings (`muzzle` mask/snout patch, `brows` pip dots/arches, `cheeks` blush, `pawSocks`, and 9 `furZones`: `crown`, `faceBase`, `backSaddle`, `chestBelly`, `hindLeg`, `earsOuter`, `earsInner`, `tailBase`, `tailTip`).",
    "3. Call `get_split_template` with the chosen `baseBreed` and a vivid `dogDescription`.",
    "   - Fast 14-zone DIY path: You can call `create_custom_dog_skin` right away without custom PNGs — it clones the clean `baseBreed` 4-part sprites and applies your custom `eyeStyle`, `irisColor`, `palette`, and `diyZones`!",
    "   - Full custom artwork path (if you have an image generation / segmentation tool): Generate 4 clean RGBA transparent PNGs (`core.png`, `tail.png`, `earLeft.png`, `earRight.png`) following the `get_split_template` contract — specifically, keep `core.png` faceless (no drawn eyes/nose/mouth) and without front legs (the 60FPS engine draws live blinking eyes, gaze, panting mouth, and Bezier IK typing paws).",
    "4. Call `create_custom_dog_skin` to build and auto-validate the `.potepup` ZIP pack.",
    "5. Call `validate_skin_pack` on the generated `.potepup` path to confirm `[PASS]` with zero errors.",
    "6. Call `get_install_instructions` and give the user crisp drag-and-drop instructions plus the output file path (and optionally offer to craft a matching keyboard theme via `create_keyboard_theme`!)."
  ].join("\n");
}

/* ============================================================================
 * JSON-RPC 2.0 Stdio Dispatcher
 * ============================================================================ */

function writeJsonRpc(obj) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function sendResult(id, result) {
  writeJsonRpc({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message, data = undefined) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  writeJsonRpc({ jsonrpc: "2.0", id, error: err });
}

function handleToolCall(name, args) {
  switch (name) {
    case "list_builtin_bases":
      return toolListBuiltinBases(args);
    case "get_split_template":
      return toolGetSplitTemplate(args);
    case "create_custom_dog_skin":
      return toolCreateCustomDogSkin(args);
    case "create_keyboard_theme":
      return toolCreateKeyboardTheme(args);
    case "validate_skin_pack":
      return toolValidateSkinPack(args);
    case "get_install_instructions":
      return toolGetInstallInstructions(args);
    default:
      return null;
  }
}

function handleRequest(msg) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    if (msg && msg.id !== undefined) {
      sendError(msg.id, -32600, "Invalid JSON-RPC 2.0 request.");
    }
    return;
  }

  const { id, method, params = {} } = msg;
  const isNotification = id === undefined || id === null;

  // Notifications require no response
  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return;
  }
  if (isNotification && method.startsWith("notifications/")) {
    return;
  }

  try {
    if (method === "initialize") {
      sendResult(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {
          tools: {},
          resources: {},
          prompts: {}
        },
        serverInfo: SERVER_INFO
      });
      return;
    }

    if (method === "ping") {
      sendResult(id, {});
      return;
    }

    if (method === "tools/list") {
      sendResult(id, { tools: TOOLS });
      return;
    }

    if (method === "tools/call") {
      const toolName = params && typeof params.name === "string" ? params.name : "";
      const toolArgs = params && typeof params.arguments === "object" && params.arguments !== null ? params.arguments : {};
      const exists = TOOLS.some((t) => t.name === toolName);
      if (!exists) {
        sendError(id, -32602, `Unknown tool: "${toolName}"`);
        return;
      }
      try {
        const result = handleToolCall(toolName, toolArgs);
        sendResult(id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: false
        });
      } catch (toolErr) {
        sendResult(id, {
          content: [
            {
              type: "text",
              text: JSON.stringify({ ok: false, error: toolErr.message || String(toolErr) }, null, 2)
            }
          ],
          isError: true
        });
      }
      return;
    }

    if (method === "resources/list") {
      sendResult(id, { resources: RESOURCES });
      return;
    }

    if (method === "resources/read") {
      const uri = params && typeof params.uri === "string" ? params.uri : "";
      if (uri === "potepup://docs/split-guide") {
        const docText = fs.existsSync(CUSTOM_SKIN_DOC_PATH)
          ? fs.readFileSync(CUSTOM_SKIN_DOC_PATH, "utf8")
          : "# PotePup 4-Part Split Guide\nSee tools/potepup-workshop-mcp/README.md.";
        sendResult(id, {
          contents: [{ uri, mimeType: "text/markdown", text: docText }]
        });
        return;
      }
      if (uri === "potepup://breeds/builtin") {
        const catalog = toolListBuiltinBases();
        sendResult(id, {
          contents: [{ uri, mimeType: "application/json", text: JSON.stringify(catalog, null, 2) }]
        });
        return;
      }
      sendError(id, -32602, `Unknown resource URI: "${uri}"`);
      return;
    }

    if (method === "prompts/list") {
      sendResult(id, { prompts: PROMPTS });
      return;
    }

    if (method === "prompts/get") {
      const promptName = params && typeof params.name === "string" ? params.name : "";
      if (promptName !== "dog_photo_to_potepup") {
        sendError(id, -32602, `Unknown prompt: "${promptName}"`);
        return;
      }
      const promptArgs = params && typeof params.arguments === "object" && params.arguments !== null ? params.arguments : {};
      sendResult(id, {
        description: PROMPTS[0].description,
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: buildDogPhotoPrompt(promptArgs)
            }
          }
        ]
      });
      return;
    }

    if (!isNotification) {
      sendError(id, -32601, `Method not found: "${method}"`);
    }
  } catch (err) {
    process.stderr.write(`[potepup-workshop-mcp] Internal error: ${err && err.stack ? err.stack : String(err)}\n`);
    if (!isNotification) {
      sendError(id, -32603, err && err.message ? err.message : "Internal server error");
    }
  }
}

function startStdioServer() {
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity
  });

  rl.on("line", (rawLine) => {
    const line = rawLine.trim();
    if (!line) return;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch (err) {
      sendError(null, -32700, `Parse error: ${err.message}`);
      return;
    }
    handleRequest(parsed);
  });

  rl.on("close", () => {
    process.exit(0);
  });
}

// Allow importing helpers in tests without auto-starting stdio loop
const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  startStdioServer();
}
