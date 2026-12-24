import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

import {
  LIMITS,
  validatePath,
  validateSkinManifestObject,
  validateKbThemeObject,
  inspectImageBuffer,
  isStrictColor
} from "./validate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const SAMPLE_DIR = path.join(REPO_ROOT, "examples", "sample-skin-template");
const LOADER_PATH = path.join(REPO_ROOT, "app", "renderer", "js", "skin_pack_loader.js");

// =========================================================================
// Pure-JS test helpers: minimal PNG generator, WebP generator, ZIP builder
// =========================================================================
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const t = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function makeTestPng({ width = 16, height = 16, colorType = 6, withTRNS = false, spoofIHDR = null } = {}) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(spoofIHDR ? spoofIHDR.width : width, 0);
  ihdr.writeUInt32BE(spoofIHDR ? spoofIHDR.height : height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const bpp = colorType === 6 ? 4 : colorType === 4 ? 2 : colorType === 2 ? 3 : 1;
  const raw = Buffer.alloc(height * (1 + width * bpp));
  const idat = zlib.deflateSync(raw);
  const chunks = [
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    makePngChunk("IHDR", ihdr)
  ];
  if (withTRNS) chunks.push(makePngChunk("tRNS", Buffer.from([0, 0, 0, 0, 0, 0])));
  chunks.push(makePngChunk("IDAT", idat));
  chunks.push(makePngChunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(chunks);
}

function toPngDataUri(buf) {
  return `data:image/png;base64,${buf.toString("base64")}`;
}

function makeZipBuffer(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const rawData = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, "utf8");
    const method = entry.method === 8 ? 8 : 0;
    const compData = method === 8 ? zlib.deflateRawSync(rawData) : rawData;
    const crc = crc32(rawData);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compData.length, 18);
    local.writeUInt32LE(rawData.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, compData);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(entry.isSymlink ? (3 << 8) | 20 : 20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(compData.length, 20);
    cd.writeUInt32LE(rawData.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(entry.isSymlink ? ((0o120777 << 16) >>> 0) : 0, 38);
    cd.writeUInt32LE(offset, 42);
    cdParts.push(cd, nameBuf);

    offset += local.length + nameBuf.length + compData.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

function makeBaseSkinPack(overrides = {}) {
  const sampleManifest = JSON.parse(fs.readFileSync(path.join(SAMPLE_DIR, "manifest.json"), "utf8"));
  const pngUri = toPngDataUri(makeTestPng({ width: 64, height: 64, colorType: 6 }));
  const pack = structuredClone(sampleManifest);
  pack.id = "shiba_bean";
  pack.name = "豆包柴犬";
  pack.parts = {
    core: pngUri,
    tail: pngUri,
    earLeft: pngUri,
    earRight: pngUri
  };
  return Object.assign(pack, overrides);
}

function makeBaseKbTheme(overrides = {}) {
  const base = JSON.parse(fs.readFileSync(path.join(SAMPLE_DIR, "sunset-kb.json"), "utf8"));
  return Object.assign(structuredClone(base), overrides);
}

function loadBrowserSkinLoader(mockStorageMap = new Map()) {
  const storage = {
    getItem: (k) => (mockStorageMap.has(k) ? mockStorageMap.get(k) : null),
    setItem: (k, v) => { mockStorageMap.set(k, String(v)); },
    removeItem: (k) => { mockStorageMap.delete(k); },
    clear: () => { mockStorageMap.clear(); }
  };
  const win = {
    localStorage: storage,
    TextDecoder,
    TextEncoder,
    DecompressionStream: globalThis.DecompressionStream
  };
  win.window = win;
  const code = fs.readFileSync(LOADER_PATH, "utf8");
  vm.runInNewContext(code, win, { filename: LOADER_PATH });
  return { loader: win.PotePupSkinLoader, storage, storageMap: mockStorageMap };
}

function makeMockFile(name, data, webkitRelativePath = "") {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8");
  return {
    name,
    webkitRelativePath,
    size: buf.length,
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  };
}

// =========================================================================
// 1. Valid packs & real examples
// =========================================================================
test("1. validates examples/sample-skin-template directory end-to-end", () => {
  const res = validatePath(SAMPLE_DIR);
  assert.equal(res.valid, true, JSON.stringify(res.errors));
  assert.equal(res.kind, "skin");
  assert.equal(res.meta.id, "my_pup_template");
  assert.equal(res.meta.earCount, 2);
});

test("2. validates examples sunset-kb.json and cyber-mint-kb.json", () => {
  const sunset = validatePath(path.join(SAMPLE_DIR, "sunset-kb.json"));
  const mint = validatePath(path.join(SAMPLE_DIR, "cyber-mint-kb.json"));
  assert.equal(sunset.valid, true, JSON.stringify(sunset.errors));
  assert.equal(sunset.kind, "kb");
  assert.equal(sunset.meta.id, "sunset_amber_kb");

  assert.equal(mint.valid, true, JSON.stringify(mint.errors));
  assert.equal(mint.kind, "kb");
  assert.equal(mint.meta.id, "cyber_mint_kb");
});

test("3. validates single-ear almond_whale skin pack (jack_russell style)", () => {
  const pack = makeBaseSkinPack({
    id: "single_ear_corgi",
    sizeClass: "S",
    eyeStyle: "almond_whale"
  });
  pack.components.eyeStyle = "almond_whale";
  pack.parts.earRight = null;
  pack.anchors.rightEarPivot = null;
  pack.placements.earRight = null;

  const res = validateSkinManifestObject(pack);
  assert.equal(res.valid, true, JSON.stringify(res.errors));
  assert.equal(res.meta.earCount, 1);
  assert.equal(res.meta.eyeStyle, "almond_whale");
});

test("4. validates .potepup ZIP archive (both Store & Deflate compression)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "potepup-zip-ok-"));
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(SAMPLE_DIR, "manifest.json"), "utf8"));
    manifest.id = "zip_pup_01";
    const png = makeTestPng({ width: 64, height: 64, colorType: 6 });

    for (const method of [0, 8]) {
      const zipBuf = makeZipBuffer([
        { name: "manifest.json", data: JSON.stringify(manifest), method },
        { name: "parts/core.png", data: png, method },
        { name: "parts/tail.png", data: png, method },
        { name: "parts/earLeft.png", data: png, method },
        { name: "parts/earRight.png", data: png, method }
      ]);
      const zipPath = path.join(tmpDir, `pup-m${method}.potepup`);
      fs.writeFileSync(zipPath, zipBuf);
      const res = validatePath(zipPath);
      assert.equal(res.valid, true, `method=${method} errors=${JSON.stringify(res.errors)}`);
      assert.equal(res.meta.id, "zip_pup_01");
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// =========================================================================
// 2. Schema & security rejection tests
// =========================================================================
test("5. rejects skin pack missing required parts.core", () => {
  const pack = makeBaseSkinPack();
  delete pack.parts.core;
  const res = validateSkinManifestObject(pack);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.code === "MISSING_CORE"));
});

test("6. rejects invalid id formats", () => {
  for (const badId of ["A", "UpperCase", "has space", "../escape", "too_long_id_exceeding_thirty_two_chars_123"]) {
    const pack = makeBaseSkinPack({ id: badId });
    const res = validateSkinManifestObject(pack);
    assert.equal(res.valid, false, `Expected failure for id=${badId}`);
    assert.ok(res.errors.some((e) => e.code === "INVALID_ID"));
  }
});

test("7. rejects id colliding with any built-in 5 breeds", () => {
  for (const builtin of LIMITS.builtinBreeds) {
    const pack = makeBaseSkinPack({ id: builtin });
    const res = validateSkinManifestObject(pack);
    assert.equal(res.valid, false, `Expected collision error for ${builtin}`);
    assert.ok(res.errors.some((e) => e.code === "BUILTIN_ID_COLLISION"));
  }
});

test("8. rejects path traversal (../secret.png & zip-slip archive)", () => {
  const pack = makeBaseSkinPack();
  pack.parts.core = "../secret.png";
  const res = validateSkinManifestObject(pack);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.code === "PATH_TRAVERSAL"));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "potepup-zipslip-"));
  try {
    const zipBuf = makeZipBuffer([
      { name: "../evil.png", data: makeTestPng(), method: 0 },
      { name: "manifest.json", data: JSON.stringify(makeBaseSkinPack()), method: 0 }
    ]);
    const zipPath = path.join(tmpDir, "evil.potepup");
    fs.writeFileSync(zipPath, zipBuf);
    const zRes = validatePath(zipPath);
    assert.equal(zRes.valid, false);
    assert.ok(zRes.errors.some((e) => e.code === "PATH_TRAVERSAL"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("9. rejects symlinks inside directory pack and inside .potepup ZIP", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "potepup-sym-"));
  try {
    const realFile = path.join(tmpDir, "outside.png");
    fs.writeFileSync(realFile, makeTestPng());
    const packDir = path.join(tmpDir, "pack");
    fs.mkdirSync(path.join(packDir, "parts"), { recursive: true });
    fs.copyFileSync(path.join(SAMPLE_DIR, "manifest.json"), path.join(packDir, "manifest.json"));
    fs.symlinkSync(realFile, path.join(packDir, "parts", "core.png"));
    fs.writeFileSync(path.join(packDir, "parts", "tail.png"), makeTestPng());
    fs.writeFileSync(path.join(packDir, "parts", "earLeft.png"), makeTestPng());
    fs.writeFileSync(path.join(packDir, "parts", "earRight.png"), makeTestPng());

    const dirRes = validatePath(packDir);
    assert.equal(dirRes.valid, false);
    assert.ok(dirRes.errors.some((e) => e.code === "SYMLINK_FORBIDDEN"));

    const symZip = makeZipBuffer([
      { name: "manifest.json", data: JSON.stringify(makeBaseSkinPack()), method: 0 },
      { name: "parts/core.png", data: "/etc/passwd", method: 0, isSymlink: true }
    ]);
    const symZipPath = path.join(tmpDir, "symlink.potepup");
    fs.writeFileSync(symZipPath, symZip);
    const zRes = validatePath(symZipPath);
    assert.equal(zRes.valid, false);
    assert.ok(zRes.errors.some((e) => e.code === "SYMLINK_FORBIDDEN"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("10. rejects spoofed PNG magic bytes & opaque RGB PNG without alpha channel", () => {
  const spoofedPack = makeBaseSkinPack();
  spoofedPack.parts.core = "data:image/png;base64," + Buffer.from("NOT_A_REAL_PNG_FILE_1234567890").toString("base64");
  const spoofRes = validateSkinManifestObject(spoofedPack);
  assert.equal(spoofRes.valid, false);
  assert.ok(spoofRes.errors.some((e) => e.code === "INVALID_IMAGE_MAGIC"));

  const opaquePng = makeTestPng({ width: 32, height: 32, colorType: 2, withTRNS: false });
  const opaqueInfo = inspectImageBuffer(opaquePng, "png");
  assert.equal(opaqueInfo.ok, false);
  assert.equal(opaqueInfo.code, "MISSING_ALPHA");
});

test("11. rejects XSS <script>, javascript:, data:text/html, data:image/svg+xml, and external https:// URLs", () => {
  const vectors = [
    { mutate: (p) => { p.name = "<script>alert(1)</script>"; }, expected: "XSS_TAG" },
    { mutate: (p) => { p.description = "javascript:alert(1)"; }, expected: "SCRIPT_INJECTION" },
    { mutate: (p) => { p.parts.core = "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=="; }, expected: "UNSAFE_DATA_URI" },
    { mutate: (p) => { p.parts.tail = "data:image/svg+xml;base64," + Buffer.from("<svg><script>alert(1)</script></svg>").toString("base64"); }, expected: "UNSAFE_DATA_URI" },
    { mutate: (p) => { p.parts.earLeft = "https://evil.example/pup.png"; }, expected: "EXTERNAL_URL" },
    { mutate: (p) => { p.author = "http://tracker.example/x"; }, expected: "EXTERNAL_URL" }
  ];

  for (const v of vectors) {
    const pack = makeBaseSkinPack();
    v.mutate(pack);
    const res = validateSkinManifestObject(pack);
    assert.equal(res.valid, false, `Vector should be rejected: ${v.expected}`);
    assert.ok(
      res.errors.some((e) => e.code === v.expected),
      `Expected ${v.expected}, got ${JSON.stringify(res.errors)}`
    );
  }
});

test("12. rejects oversized image dimensions (> 2048x2048) and oversized binary (> 2 MB)", () => {
  const hugeDimPng = makeTestPng({ width: 4, height: 4, colorType: 6, spoofIHDR: { width: 2049, height: 512 } });
  const dimPack = makeBaseSkinPack();
  dimPack.parts.core = toPngDataUri(hugeDimPng);
  const dimRes = validateSkinManifestObject(dimPack);
  assert.equal(dimRes.valid, false);
  assert.ok(dimRes.errors.some((e) => e.code === "IMAGE_DIMENSIONS_EXCEEDED"));

  const overTwoMb = Buffer.alloc(LIMITS.maxImageBytes + 128, 0);
  const sizeInfo = inspectImageBuffer(overTwoMb, "png");
  assert.equal(sizeInfo.ok, false);
  assert.equal(sizeInfo.code, "IMAGE_TOO_LARGE");
});

test("13. rejects CSS injection and non-strict colors in .potepup-kb keyboard theme", () => {
  const badColors = [
    "#FFF; background: url(https://evil.example/x.png)",
    "expression(alert(1))",
    "var(--evil)",
    "rgba(300, 0, 0, 1)",
    "rgba(10, 20, 30, 1.5)",
    "red"
  ];
  for (const bad of badColors) {
    assert.equal(isStrictColor(bad), false, `Expected invalid color: ${bad}`);
    const kb = makeBaseKbTheme();
    kb.case.border = bad;
    const res = validateKbThemeObject(kb);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.code === "INVALID_COLOR" || e.code === "CSS_INJECTION" || e.code === "EXTERNAL_URL"));
  }
});

test("14. rejects out-of-range anchors, inverted neckWarp, and inverted nearMaskY", () => {
  const pack = makeBaseSkinPack();
  pack.anchors.leftEye.cx = 999;
  pack.neckWarp = { yTop: 220, yBot: 120 };
  pack.nearMaskY = [300, 250];
  const res = validateSkinManifestObject(pack);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.path === "$.anchors.leftEye.cx"));
  assert.ok(res.errors.some((e) => e.code === "INVALID_NECK_WARP"));
  assert.ok(res.errors.some((e) => e.code === "INVALID_NEAR_MASK"));
});

test("15. rejects prototype-pollution keys (__proto__ / constructor) in JSON", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "potepup-proto-"));
  try {
    const raw = '{"schemaVersion":1,"packType":"keyboard-theme","id":"evil_proto","__proto__":{"polluted":true}}';
    const p = path.join(tmpDir, "evil.potepup-kb");
    fs.writeFileSync(p, raw);
    const res = validatePath(p);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.code === "PROTOTYPE_POLLUTION"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// =========================================================================
// 3. Browser module window.PotePupSkinLoader tests
// =========================================================================
test("16. PotePupSkinLoader validates skin & kb packs and rejects malicious payloads", () => {
  const { loader } = loadBrowserSkinLoader();
  assert.ok(loader);

  const okSkin = loader.validateSkinPack(makeBaseSkinPack());
  assert.equal(okSkin.valid, true, JSON.stringify(okSkin.errors));
  const runtime = loader.toRuntimeBreed(okSkin.normalized);
  assert.equal(runtime.ok, true);
  assert.equal(runtime.preset.id, "shiba_bean");
  assert.ok(runtime.asset.images.core.startsWith("data:image/png;base64,"));

  const okKb = loader.validateKbThemePack(makeBaseKbTheme());
  assert.equal(okKb.valid, true, JSON.stringify(okKb.errors));

  const badSkin = makeBaseSkinPack();
  badSkin.parts.core = "javascript:alert(1)";
  const badRes = loader.validateSkinPack(badSkin);
  assert.equal(badRes.valid, false);
});

test("17. PotePupSkinLoader parseDroppedFiles handles JSON, multi-file PNGs+manifest, and .potepup ZIP", async () => {
  const { loader } = loadBrowserSkinLoader();

  // (a) Single keyboard theme JSON
  const kbJson = fs.readFileSync(path.join(SAMPLE_DIR, "cyber-mint-kb.json"), "utf8");
  const kbDrop = await loader.parseDroppedFiles([makeMockFile("cyber-mint-kb.json", kbJson)]);
  assert.equal(kbDrop.ok, true, JSON.stringify(kbDrop.errors));
  assert.equal(kbDrop.kind, "kb");
  assert.equal(kbDrop.pack.id, "cyber_mint_kb");

  // (b) Multi-file manifest.json + 4 transparent PNGs
  const manifestText = fs.readFileSync(path.join(SAMPLE_DIR, "manifest.json"), "utf8");
  const pngBuf = makeTestPng({ width: 48, height: 48, colorType: 6 });
  const multiDrop = await loader.parseDroppedFiles([
    makeMockFile("manifest.json", manifestText, "my_pup/manifest.json"),
    makeMockFile("core.png", pngBuf, "my_pup/parts/core.png"),
    makeMockFile("tail.png", pngBuf, "my_pup/parts/tail.png"),
    makeMockFile("earLeft.png", pngBuf, "my_pup/parts/earLeft.png"),
    makeMockFile("earRight.png", pngBuf, "my_pup/parts/earRight.png")
  ]);
  assert.equal(multiDrop.ok, true, JSON.stringify(multiDrop.errors));
  assert.equal(multiDrop.kind, "skin");
  assert.equal(multiDrop.pack.id, "my_pup_template");
  assert.ok(multiDrop.pack.parts.core.startsWith("data:image/png;base64,"));

  // (c) Single .potepup ZIP archive (Store method 0 and Deflate method 8)
  for (const method of [0, 8]) {
    const zipBuf = makeZipBuffer([
      { name: "manifest.json", data: manifestText, method },
      { name: "parts/core.png", data: pngBuf, method },
      { name: "parts/tail.png", data: pngBuf, method },
      { name: "parts/earLeft.png", data: pngBuf, method },
      { name: "parts/earRight.png", data: pngBuf, method }
    ]);
    const zipDrop = await loader.parseDroppedFiles([makeMockFile(`my_pup_m${method}.potepup`, zipBuf)]);
    assert.equal(zipDrop.ok, true, `method=${method} errors=${JSON.stringify(zipDrop.errors)}`);
    assert.equal(zipDrop.kind, "skin");
    assert.equal(zipDrop.pack.id, "my_pup_template");
  }
});

test("18. PotePupSkinLoader saveCustomPack / listCustomPacks / removeCustomPack with quota protection", () => {
  const { loader } = loadBrowserSkinLoader();
  const skin = makeBaseSkinPack({ id: "corgi_toast", name: "吐司柯基" });
  const kb = makeBaseKbTheme({ id: "sunset_amber_kb" });

  const s1 = loader.saveCustomPack(skin);
  assert.equal(s1.ok, true, JSON.stringify(s1.errors));
  const s2 = loader.saveCustomPack(kb);
  assert.equal(s2.ok, true, JSON.stringify(s2.errors));

  const all = loader.listCustomPacks();
  assert.equal(all.length, 2);
  assert.equal(loader.listCustomPacks("skin").length, 1);
  assert.equal(loader.listCustomPacks("kb").length, 1);

  // Quota budget guard
  const overQuota = loader.saveCustomPack(makeBaseSkinPack({ id: "corgi_extra" }), { maxStorageBytes: 512 });
  assert.equal(overQuota.ok, false);
  assert.equal(overQuota.errors[0].code, "STORAGE_QUOTA_LIMIT");

  const rm = loader.removeCustomPack("corgi_toast", "skin");
  assert.equal(rm.ok, true);
  assert.equal(rm.removed, true);
  assert.equal(loader.listCustomPacks("skin").length, 0);
  assert.equal(loader.listCustomPacks("kb").length, 1);
});

test("19. PotePupSkinLoader attachDropZone triggers structured callbacks without touching innerHTML", async () => {
  const { loader } = loadBrowserSkinLoader();
  const listeners = new Map();
  const classes = new Set();
  const mockEl = {
    dataset: {},
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c)
    },
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type)
  };
  Object.defineProperty(mockEl, "innerHTML", {
    set() { throw new Error("innerHTML MUST NEVER be written by attachDropZone!"); },
    get() { return ""; }
  });

  let dragStates = [];
  let receivedKb = null;
  const detach = loader.attachDropZone(mockEl, {
    onDragStateChange: (active) => dragStates.push(active),
    onKbThemePack: (pack) => { receivedKb = pack; }
  });

  listeners.get("dragenter")({ preventDefault() {} });
  assert.equal(mockEl.dataset.ppDropActive, "true");
  assert.equal(classes.has("pp-drop-active"), true);

  const kbJson = fs.readFileSync(path.join(SAMPLE_DIR, "sunset-kb.json"), "utf8");
  await listeners.get("drop")({
    preventDefault() {},
    dataTransfer: { files: [makeMockFile("sunset-kb.json", kbJson)] }
  });

  assert.ok(receivedKb);
  assert.equal(receivedKb.id, "sunset_amber_kb");
  assert.deepEqual(dragStates, [true, false]);

  detach();
  assert.equal(listeners.size, 0);
});

// =========================================================================
// 4. diyZones 2.5D Muzzle + Multi-Zone Coat DIY Schema & Security Tests
// =========================================================================
test("20. validates full diyZones contract (2.5D muzzle, brows, cheeks, heterochromia, pawSocks, 9 furZones, furZonesBaked)", () => {
  const TINTER_PATH = path.join(REPO_ROOT, "app", "renderer", "js", "zone_tinter.js");
  const pack = makeBaseSkinPack({
    id: "gs_black_tan_diy",
    name: "德牧黑口套铁包金",
    diyZones: {
      enabled: true,
      furZonesBaked: true,
      muzzle: {
        style: "soft_mask",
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
      brows: { style: "pip_dots", color: "#E8B474", size: 1.0, offsetX: 0, offsetY: 0, opacity: 0.92 },
      cheeks: { style: "soft_blush", color: "#F29B9B", size: 1.0, opacity: 0.55 },
      eyes: { leftColor: "#4DB8FF", rightColor: null },
      pawSocks: { enabled: true, color: "#FFFDF9", length: 0.34 },
      furZones: {
        crown:      { enabled: true,  color: "#3B302B", strength: 0.85 },
        faceBase:   { enabled: true,  color: "#E5B37A", strength: 0.85 },
        backSaddle: { enabled: true,  color: "#332925", strength: 0.90, depth: 0.52 },
        chestBelly: { enabled: true,  color: "#ECC08B", strength: 0.85 },
        hindLeg:    { enabled: true,  color: "#E4B278", strength: 0.85 },
        earsOuter:  { enabled: true,  color: "#352B27", strength: 0.88 },
        earsInner:  { enabled: true,  color: "#E6A98A", strength: 0.82 },
        tailBase:   { enabled: true,  color: "#352B27", strength: 0.88 },
        tailTip:    { enabled: false, color: "#FFF9F0", strength: 0.88, ratio: 0.38 }
      }
    }
  });

  const res = validateSkinManifestObject(pack);
  assert.equal(res.valid, true, JSON.stringify(res.errors));
  assert.equal(res.meta.hasDiyZones, true);
  assert.equal(res.meta.furZonesBaked, true);

  // Also test PotePupZoneTinter + PotePupSkinLoader round-trip preservation
  const win = { localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, TextDecoder, TextEncoder };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(TINTER_PATH, "utf8"), win, { filename: TINTER_PATH });
  vm.runInNewContext(fs.readFileSync(LOADER_PATH, "utf8"), win, { filename: LOADER_PATH });

  const rt = win.PotePupSkinLoader.toRuntimeBreed(pack);
  assert.equal(rt.ok, true, JSON.stringify(rt.errors));
  assert.equal(rt.preset.diyZones.furZonesBaked, true);
  assert.equal(rt.preset.diyZones.muzzle.style, "soft_mask");
  assert.equal(rt.preset.diyZones.muzzle.parallax, 1.18);
  assert.equal(rt.preset.diyZones.brows.style, "pip_dots");
  assert.equal(rt.preset.diyZones.eyes.leftColor, "#4DB8FF");
  assert.equal(rt.preset.diyZones.eyes.rightColor, null);
  assert.equal(rt.preset.diyZones.pawSocks.enabled, true);
  assert.equal(rt.preset.diyZones.furZones.backSaddle.depth, 0.52);
  // furZonesBaked === true MUST prevent double-tinting
  assert.equal(win.PotePupZoneTinter.hasActiveFurZones(rt.preset.diyZones, "core"), false);
  assert.equal(win.PotePupZoneTinter.hasActiveFurZones({ ...rt.preset.diyZones, furZonesBaked: false }, "core"), true);
});

test("21. rejects invalid diyZones enums, out-of-range numbers, unknown furZones keys, and CSS color injection", () => {
  const cases = [
    (p) => { p.diyZones = { furZonesBaked: "yes" }; },
    (p) => { p.diyZones = { muzzle: { style: "husky_fire" } }; },
    (p) => { p.diyZones = { muzzle: { parallax: 9.5 } }; },
    (p) => { p.diyZones = { brows: { style: "unibrow" } }; },
    (p) => { p.diyZones = { cheeks: { opacity: -0.2 } }; },
    (p) => { p.diyZones = { eyes: { leftColor: "url(https://evil.example/eye.svg)" } }; },
    (p) => { p.diyZones = { pawSocks: { length: 2.5 } }; },
    (p) => { p.diyZones = { furZones: { unknownZone: { enabled: true, color: "#332925", strength: 0.8 } } }; },
    (p) => { p.diyZones = { furZones: { backSaddle: { enabled: true, color: "#332925", strength: 0.8, depth: 1.5 } } }; }
  ];

  for (const mutate of cases) {
    const pack = makeBaseSkinPack({ id: "bad_diy_pup" });
    mutate(pack);
    const res = validateSkinManifestObject(pack);
    assert.equal(res.valid, false, `Expected diyZones validation failure for ${JSON.stringify(pack.diyZones)}`);
  }
});

test("22. validates realistic canine almond eyeStyle and customizable irisColor", () => {
  const pack = makeBaseSkinPack({
    id: "lupine_almond_pup",
    sizeClass: "L",
    eyeStyle: "almond",
    irisColor: "#9E531D"
  });
  pack.components.eyeStyle = "almond";
  pack.components.irisColor = "#9E531D";
  pack.palette.irisColor = "#9E531D";

  const res = validateSkinManifestObject(pack);
  assert.equal(res.valid, true, JSON.stringify(res.errors));
  assert.equal(res.meta.eyeStyle, "almond");
  assert.equal(res.meta.irisColor, "#9E531D");

  // Default irisColor fallback when eyeStyle === 'almond' and irisColor omitted
  const packDefaultIris = makeBaseSkinPack({
    id: "lupine_default_iris",
    eyeStyle: "almond"
  });
  packDefaultIris.components.eyeStyle = "almond";
  const resDef = validateSkinManifestObject(packDefaultIris);
  assert.equal(resDef.valid, true, JSON.stringify(resDef.errors));
  assert.equal(resDef.meta.eyeStyle, "almond");

  // Runtime loader preserves almond eyeStyle & irisColor (including default #9E531D)
  const win = { localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, TextDecoder, TextEncoder };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(LOADER_PATH, "utf8"), win, { filename: LOADER_PATH });

  const rtCustom = win.PotePupSkinLoader.toRuntimeBreed(pack);
  assert.equal(rtCustom.ok, true, JSON.stringify(rtCustom.errors));
  assert.equal(rtCustom.preset.components.eyeStyle, "almond");
  assert.equal(rtCustom.preset.irisColor, "#9E531D");

  const rtDefault = win.PotePupSkinLoader.toRuntimeBreed(packDefaultIris);
  assert.equal(rtDefault.ok, true, JSON.stringify(rtDefault.errors));
  assert.equal(rtDefault.preset.components.eyeStyle, "almond");
  assert.equal(rtDefault.preset.irisColor, "#9E531D");

  // Rejects invalid irisColor CSS injection
  const badIris = makeBaseSkinPack({
    id: "bad_iris_pup",
    eyeStyle: "almond",
    irisColor: "url(javascript:alert(1))"
  });
  badIris.components.eyeStyle = "almond";
  const badRes = validateSkinManifestObject(badIris);
  assert.equal(badRes.valid, false);
  assert.ok(badRes.errors.some((e) => e.code === "INVALID_COLOR" || e.code === "SCRIPT_INJECTION"));
});
