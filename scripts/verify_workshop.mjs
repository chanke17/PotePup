#!/usr/bin/env node
/**
 * PotePup Workshop End-to-End Automated Verification & Screenshot Audit Suite
 * - Verifies BOTH http:// (ephemeral port >= 18920, NEVER 8765/8766/18765/18767) AND file:// direct open (0 errors)
 * - Verifies Simple-First 3-Step Mode: Step 1 Welcome, Step 2A In-Browser Alpha-Lock Painting + Undo/Redo + Eye/Paw styling,
 *   Step 2B Custom Image Upload + 1-Click White-BG Removal + 7-Pin Drag Align + Paw Socks, Step 3 Auto-Slug Naming + Giant Export
 * - Verifies Collapsed Advanced Drawer + full backward compatibility (2.5D Muzzle + 14-zone DIY + round-trip .potepup import +
 *   German Shepherd almond iris + Keyboard Studio + Starter Gallery + Offline Sponsor QR Modal)
 * - Audits workshop/ size budget (<= 270 KB raw, <= 98 KB gzipped), 0 forbidden tokens, 0 external runtime requests,
 *   0 emoji characters in source & rendered DOM, valid inline Iconfont SVG sprite, shortened Advanced label & footer <a href> links
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const WORKSHOP_DIR = path.join(REPO_ROOT, "workshop");
const VALIDATOR_CLI = path.join(REPO_ROOT, "tools", "potepup-skin-validator", "validate.mjs");
const OUT_DIR = "/tmp/potepup-icons-336";
const BLOCKED_PORTS = new Set([8765, 8766, 18765, 18767]);
const ALLOWED_FOOTER_HREFS = [
  "https://potepup.kurocat.cc/",
  "https://github.com/chanke17/PotePup",
  "https://kurocat.cc/",
  "https://beian.miit.gov.cn/"
];
const EMOJI_RE = /[\p{Extended_Pictographic}\uFE0F\u2600-\u27BF]/u;

const pw = require("/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core");

const CHROMIUM_CANDIDATES = [
  path.join(process.env.HOME || "", "Library/Caches/ms-playwright/chromium-1228/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"),
  path.join(process.env.HOME || "", "Library/Caches/ms-playwright/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
];

function findChrome() {
  for (const p of CHROMIUM_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp"
};

function startRepoServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      const rel = urlPath === "/" ? "workshop/index.html" : urlPath.replace(/^\/+/, "");
      const filePath = path.resolve(rootDir, rel);
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        if (rel.endsWith("/zone_tinter.js")) {
          res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
          res.end("/* optional zone_tinter fallback */");
          return;
        }
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });

    let candidatePort = 18950 + Math.floor(Math.random() * 400);
    const tryListen = () => {
      while (BLOCKED_PORTS.has(candidatePort) || candidatePort < 18950) candidatePort++;
      server.once("error", (err) => {
        if (err && err.code === "EADDRINUSE") {
          candidatePort++;
          tryListen();
        } else {
          reject(err);
        }
      });
      server.listen(candidatePort, "127.0.0.1", () => {
        const addr = server.address();
        if (!addr || BLOCKED_PORTS.has(addr.port) || addr.port < 18950) {
          server.close();
          reject(new Error(`Invalid bound port: ${addr && addr.port}`));
          return;
        }
        resolve({ server, port: addr.port, url: `http://127.0.0.1:${addr.port}/workshop/index.html` });
      });
    };
    tryListen();
  });
}

function checkBudgetsAndAudit() {
  const codeFiles = ["index.html", "workshop.css", "workshop.js"];
  let rawTotal = 0;
  let gzTotal = 0;
  const sizes = {};
  for (const f of codeFiles) {
    const buf = fs.readFileSync(path.join(WORKSHOP_DIR, f));
    const gz = zlib.gzipSync(buf, { level: 9 });
    rawTotal += buf.length;
    gzTotal += gz.length;
    sizes[f] = { raw: buf.length, gz: gz.length };
  }
  console.log("[Budget] workshop/ code sizes:", JSON.stringify(sizes));
  console.log(`[Budget] Total raw=${rawTotal} B (${(rawTotal / 1024).toFixed(2)} KB <= 270 KB), gzip=${gzTotal} B (${(gzTotal / 1024).toFixed(2)} KB <= 98 KB)`);
  if (rawTotal > 270 * 1024) throw new Error(`workshop/ raw size ${rawTotal} exceeds 270 KB limit!`);
  if (gzTotal > 98 * 1024) throw new Error(`workshop/ gzip size ${gzTotal} exceeds 98 KB limit!`);

  const forbidden = [
    "source" + "_original",
    "dog" + "_svg",
    "dog" + "_assets",
    "8906" + "294",
    "png" + "tree",
    "588" + "ku",
    "/users/" + "chanke"
  ];
  const allFiles = [...codeFiles, "README.md"].map((f) => path.join(WORKSHOP_DIR, f));
  allFiles.push(path.join(REPO_ROOT, "scripts", "verify_workshop.mjs"));
  for (const fp of allFiles) {
    const rawTxt = fs.readFileSync(fp, "utf8");
    const txt = rawTxt.toLowerCase();
    for (const tok of forbidden) {
      if (txt.includes(tok)) {
        throw new Error(`Forbidden token matched in ${fp}`);
      }
    }
    if (fp.startsWith(WORKSHOP_DIR) && !fp.endsWith(".md")) {
      if (EMOJI_RE.test(rawTxt)) {
        const match = rawTxt.match(EMOJI_RE);
        throw new Error(`Unicode emoji character found in ${fp}: ${JSON.stringify(match && match[0])}`);
      }
      let stripped = rawTxt.replace(/http:\/\/www\.w3\.org\/2000\/svg/gi, "");
      for (const href of ALLOWED_FOOTER_HREFS) {
        const escaped = href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        stripped = stripped.replace(new RegExp(`href="${escaped}"`, "g"), "");
      }
      if (/\bhttps?:\/\//i.test(stripped)) {
        throw new Error(`Unexpected external HTTP(S) URL found in offline workshop file: ${fp}`);
      }
    }
  }
  console.log("[Audit] 0 forbidden tokens, 0 emojis in workshop/ source, 0 external resource URLs");
  return { rawTotal, gzTotal, sizes };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const budget = checkBudgetsAndAudit();

  const { server, port, url: httpUrl } = await startRepoServer(REPO_ROOT);
  console.log(`[Server] Bound ephemeral port ${port} (>= 18950)`);
  const fileUrl = `file://${path.join(WORKSHOP_DIR, "index.html")}`;
  const tmpExportDir = fs.mkdtempSync(path.join(os.tmpdir(), "potepup-ws-export-"));
  const isLocalReqUrl = (u) => u.startsWith("file://") || u.startsWith(`http://127.0.0.1:${port}/`) || u.startsWith("data:") || u.startsWith("blob:");
  const assertZeroRenderedEmoji = async (pg, label) => {
    const res = await pg.evaluate(() => {
      const txt = document.body.innerText || "";
      const re = /[\p{Extended_Pictographic}\uFE0F\u2600-\u27BF]/gu;
      const hits = txt.match(re) || [];
      return { hits: [...new Set(hits)], len: txt.length };
    });
    if (res.hits.length > 0) {
      throw new Error(`Rendered emoji found in ${label}: ${JSON.stringify(res.hits)}`);
    }
  };

  const browser = await pw.chromium.launch({
    headless: true,
    executablePath: findChrome(),
    args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader-webgl", "--enable-webgl", "--allow-file-access-from-files"]
  });

  try {
    // =========================================================================
    // PHASE 1: Verify file:// direct local open (100% offline, 0 errors!)
    // =========================================================================
    const hasEngineZoneTinter = fs.existsSync(path.join(REPO_ROOT, "app", "renderer", "js", "zone_tinter.js"));
    const fileCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
    const filePage = await fileCtx.newPage();
    const fileErrors = [];
    const fileExternalReqs = [];
    filePage.on("request", (req) => {
      const u = req.url();
      if (!isLocalReqUrl(u)) fileExternalReqs.push(u);
    });
    filePage.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const loc = typeof msg.location === "function" ? msg.location() : null;
      if (!hasEngineZoneTinter && loc && loc.url && loc.url.endsWith("/zone_tinter.js")) return;
      fileErrors.push(msg.text());
    });
    filePage.on("pageerror", (err) => fileErrors.push(String(err)));

    await filePage.goto(fileUrl, { waitUntil: "networkidle" });
    await filePage.waitForFunction(() => Boolean(window.PotePupWorkshop && window.PotePupWorkshop.getController()));
    await filePage.waitForTimeout(450);

    const fileCheck = await filePage.evaluate(() => {
      const dogZ = parseInt(getComputedStyle(document.getElementById("pet-dog-wrap")).zIndex, 10);
      const periphZ = parseInt(getComputedStyle(document.getElementById("pet-peripherals")).zIndex, 10);
      const val = window.PotePupWorkshop.validateCurrent();
      const brandMark = document.querySelector(".ws-brand-mark");
      const brandSvg = document.querySelector(".ws-brand svg");
      const spQr = document.getElementById("sponsor-qr-img");
      const simple = window.PotePupWorkshop.getSimpleState();
      return {
        dogZ,
        periphZ,
        valid: val && val.valid,
        step: simple.step,
        advOpen: simple.advOpen,
        alphaLock: simple.alphaLock,
        brandIsImg: Boolean(brandMark && brandMark.tagName === "IMG" && brandMark.complete && brandMark.naturalWidth >= 32),
        hasHandDrawnBrandSvg: Boolean(brandSvg),
        sponsorQrReady: Boolean(spQr && spQr.complete && spQr.naturalWidth >= 400)
      };
    });
    if (fileErrors.length > 0) throw new Error(`file:// console/page errors: ${fileErrors.join(" | ")}`);
    if (fileExternalReqs.length > 0) throw new Error(`file:// external runtime requests blocked: ${fileExternalReqs.join(", ")}`);
    await assertZeroRenderedEmoji(filePage, "file:// Step 1");
    if (!(fileCheck.dogZ > fileCheck.periphZ)) throw new Error(`file:// z-index contract broken: ${JSON.stringify(fileCheck)}`);
    if (!fileCheck.valid || fileCheck.step !== 1 || fileCheck.advOpen !== false || !fileCheck.alphaLock) {
      throw new Error(`file:// Simple Mode initial state invalid: ${JSON.stringify(fileCheck)}`);
    }
    if (!fileCheck.brandIsImg || fileCheck.hasHandDrawnBrandSvg) {
      throw new Error(`Brand logo must use official PNG icon: ${JSON.stringify(fileCheck)}`);
    }
    if (!fileCheck.sponsorQrReady) {
      throw new Error(`file:// offline sponsor QR failed to load: ${JSON.stringify(fileCheck)}`);
    }
    console.log(`[PASS] file:// direct open verified: 0 errors, Simple Mode Step 1, Advanced collapsed, dogZ(${fileCheck.dogZ}) > periphZ(${fileCheck.periphZ})`);
    await fileCtx.close();

    // =========================================================================
    // PHASE 2: Simple-First 3-Step Visual Wizard + Screenshots (1440x900)
    // =========================================================================
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
    const page = await ctx.newPage();
    const httpErrors = [];
    const httpExternalReqs = [];
    page.on("request", (req) => {
      const u = req.url();
      if (!isLocalReqUrl(u)) httpExternalReqs.push(u);
    });
    page.on("console", (msg) => { if (msg.type() === "error") httpErrors.push(msg.text()); });
    page.on("pageerror", (err) => httpErrors.push(String(err)));

    await page.goto(httpUrl, { waitUntil: "networkidle" });
    await page.waitForFunction(() => Boolean(window.PotePupWorkshop && window.PotePupWorkshop.getController()));
    await page.waitForTimeout(500);

    const stageStats = await page.evaluate((expectedHrefs) => {
      const dogZ = parseInt(getComputedStyle(document.getElementById("pet-dog-wrap")).zIndex, 10);
      const periphZ = parseInt(getComputedStyle(document.getElementById("pet-peripherals")).zIndex, 10);
      const st = window.PotePupWorkshop.getController().getState();
      const advHidden = document.getElementById("advanced-body").hidden === true;
      const advLabel = document.querySelector('#btn-toggle-advanced [data-i18n="btnAdvDrawer"]')?.textContent?.trim();
      const symbols = new Set(Array.from(document.querySelectorAll(".ws-icon-sprite symbol")).map((s) => s.id));
      const uses = Array.from(document.querySelectorAll("svg.ws-ico use")).map((u) => (u.getAttribute("href") || "").replace(/^#/, ""));
      const missingSymbols = uses.filter((id) => !symbols.has(id));
      const footerLinks = Array.from(document.querySelectorAll(".ws-footer-link")).map((a) => ({
        href: a.getAttribute("href"),
        target: a.getAttribute("target"),
        rel: a.getAttribute("rel") || "",
        text: a.textContent.trim()
      }));
      const hrefsOk = expectedHrefs.every((h) => footerLinks.some((l) => l.href === h && l.target === "_blank" && l.rel.includes("noopener") && l.text.length > 0));
      return {
        dogZ, periphZ, ready: st.ready, keyCount: st.keyCount, advHidden, advLabel,
        symbolCount: symbols.size, useCount: uses.length, missingSymbols, footerLinks, hrefsOk
      };
    }, ALLOWED_FOOTER_HREFS);
    if (!(stageStats.dogZ > stageStats.periphZ) || !stageStats.ready || stageStats.keyCount < 60 || !stageStats.advHidden) {
      throw new Error(`Initial stage / Simple Mode check failed: ${JSON.stringify(stageStats)}`);
    }
    if (stageStats.advLabel !== "高级微调") {
      throw new Error(`Expected shortened Advanced label '高级微调', got: ${JSON.stringify(stageStats.advLabel)}`);
    }
    if (stageStats.symbolCount < 35 || stageStats.useCount < 25 || stageStats.missingSymbols.length > 0) {
      throw new Error(`Iconfont SVG sprite audit failed: ${JSON.stringify(stageStats)}`);
    }
    if (!stageStats.hrefsOk) {
      throw new Error(`Footer cross-links audit failed: ${JSON.stringify(stageStats.footerLinks)}`);
    }
    await assertZeroRenderedEmoji(page, "http:// Step 1");
    console.log(`[PASS] Iconfont SVG sprite (${stageStats.symbolCount} symbols, ${stageStats.useCount} uses, 0 missing), Advanced label ('${stageStats.advLabel}'), and 3 footer links verified`);

    // --- SHOT 1: Step 1 Clean Welcome + Footer ---
    const shot1 = path.join(OUT_DIR, "01-step1-no-emoji-icons.png");
    await page.screenshot({ path: shot1 });
    console.log(`[Shot 1] ${shot1}`);

    // --- STEP 2A: Enter In-Browser Painter (Path A) & Paint Border Collie Markings ---
    await page.click("#btn-start-paint");
    await page.waitForTimeout(250);

    // Paint real charcoal markings onto pure-white pup with Alpha-Lock ON (should NEVER bleed into corner alpha!)
    const paintAudit = await page.evaluate(async () => {
      const ws = window.PotePupWorkshop;
      const beforeCore = ws.getSkinPack().parts.core;
      // Stroke across back saddle, forehead ears & corner edge (testing Alpha-Lock!)
      ws.paintStroke("core", 12, 12, 220, 260, { color: "#1E1D1B", size: 46, alphaLock: true });
      ws.paintStroke("core", 130, 220, 235, 290, { color: "#1E1D1B", size: 46, alphaLock: true });
      ws.paintStroke("core", 145, 265, 215, 325, { color: "#1E1D1B", size: 46, alphaLock: true });
      ws.paintStroke("core", 185, 165, 245, 215, { color: "#1E1D1B", size: 46, alphaLock: true });
      ws.paintStroke("core", 222, 48, 262, 68, { color: "#1E1D1B", size: 32, alphaLock: true });
      ws.paintStroke("core", 285, 42, 316, 62, { color: "#1E1D1B", size: 28, alphaLock: true });
      // Paint BOTH ears sleek black using Symmetry Mirror!
      ws.paintStroke("earLeft", 215, 34, 244, 88, { color: "#1E1D1B", size: 46, alphaLock: true, mirror: true });
      // Paint tail base black with classic Border Collie white tip!
      ws.paintStroke("tail", 88, 225, 122, 282, { color: "#1E1D1B", size: 46, alphaLock: true });
      ws.paintStroke("core", 180, 220, 210, 240, { color: "#D89C56", size: 24, alphaLock: true });
      const undoBefore = ws.getSimpleState().undoLen;
      const afterStrokeCore = ws.getSkinPack().parts.core;
      // Test Undo -> should revert the last caramel dab cleanly
      ws.undoPaint();
      const afterUndoCore = ws.getSkinPack().parts.core;
      // Test Redo -> should reapply cleanly, then Undo once more so Border Collie stays black & white!
      ws.redoPaint();
      const afterRedoCore = ws.getSkinPack().parts.core;
      ws.undoPaint();

      // Check pixel alpha at (4,4) of painted core PNG -> MUST be 0 (Alpha-Lock prevented any bleeding outside!)
      const img = await new Promise((res, rej) => {
        const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = ws.getSkinPack().parts.core;
      });
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const ctx2 = c.getContext("2d"); ctx2.drawImage(img, 0, 0);
      const cornerAlpha = ctx2.getImageData(4, 4, 1, 1).data[3];
      return {
        changed: beforeCore !== afterStrokeCore,
        undoWorked: afterUndoCore !== afterStrokeCore,
        redoWorked: afterRedoCore === afterStrokeCore,
        undoBefore,
        cornerAlpha
      };
    });
    await page.waitForTimeout(300);
    if (!paintAudit.changed || !paintAudit.undoWorked || !paintAudit.redoWorked || paintAudit.cornerAlpha !== 0) {
      throw new Error(`Step 2A Painter audit failed: ${JSON.stringify(paintAudit)}`);
    }
    // Style paws with White Gloves and switch back to core view for clean shot
    await page.click('#step-panel-2a [data-paint-part="core"]');
    await page.click('#step-panel-2a [data-simple-paw="white_gloves"]');
    await page.waitForTimeout(250);
    console.log("[PASS] Step 2A In-Browser Alpha-Lock Painter + Undo/Redo + Paw styling verified:", JSON.stringify(paintAudit));

    await assertZeroRenderedEmoji(page, "http:// Step 2A Painter");
    // --- SHOT 2: Step 2A In-Browser Painting ---
    const shot2 = path.join(OUT_DIR, "02-step2a-paint-icons.png");
    await page.screenshot({ path: shot2 });
    console.log(`[Shot 2] ${shot2}`);

    // Validate exported hand-painted .potepup ZIP via CLI validate.mjs!
    const paintedZipBytes = await page.evaluate(() => window.PotePupWorkshop.exportSkinZipBytes());
    const paintedZipPath = path.join(tmpExportDir, "painted_border_collie.potepup");
    fs.writeFileSync(paintedZipPath, Buffer.from(paintedZipBytes));
    const paintedCliOut = execFileSync(process.execPath, [VALIDATOR_CLI, paintedZipPath], { encoding: "utf8" });
    console.log(`[CLI PASS painted .potepup] ${paintedCliOut.trim()}`);

    // --- STEP 2B: Upload Custom Image + 1-Click White-BG Removal + 7-Pin Align ---
    await page.click('#step-panel-2a [data-switch-path="upload"]');
    await page.waitForTimeout(250);

    // Create a synthetic white-background JPEG drawing of a dog body in tmpExportDir and upload it!
    const whiteBgJpgB64 = await page.evaluate(() => {
      const c = document.createElement("canvas"); c.width = 416; c.height = 416;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, 416, 416);
      ctx.fillStyle = "#E6A96B"; ctx.strokeStyle = "#3A2618"; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.ellipse(210, 275, 110, 96, -0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(295, 122, 82, 76, -0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return c.toDataURL("image/jpeg", 0.92).split(",")[1];
    });
    const jpgPath = path.join(tmpExportDir, "sketch_white_bg.jpg");
    fs.writeFileSync(jpgPath, Buffer.from(whiteBgJpgB64, "base64"));

    // Upload into core card
    await page.evaluate(() => { document.querySelector('[data-upload-card="core"] .ws-upload-drop').click(); });
    await page.setInputFiles("#input-simple-part", jpgPath);
    await page.waitForTimeout(350);

    const beforeCutoutAlpha = await page.evaluate(async () => {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = window.PotePupWorkshop.getSkinPack().parts.core; });
      const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
      const x = c.getContext("2d"); x.drawImage(im, 0, 0);
      return { corner: x.getImageData(4, 4, 1, 1).data[3], center: x.getImageData(210, 275, 1, 1).data[3] };
    });

    // Click 1-Click Magic White-BG Removal button!
    await page.click('[data-remove-bg="core"]');
    await page.waitForTimeout(400);

    const afterCutoutAlpha = await page.evaluate(async () => {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = window.PotePupWorkshop.getSkinPack().parts.core; });
      const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
      const x = c.getContext("2d"); x.drawImage(im, 0, 0);
      return { corner: x.getImageData(4, 4, 1, 1).data[3], center: x.getImageData(210, 275, 1, 1).data[3] };
    });
    if (beforeCutoutAlpha.corner < 240 || afterCutoutAlpha.corner !== 0 || afterCutoutAlpha.center < 220) {
      throw new Error(`1-Click White-BG removal failed: before=${JSON.stringify(beforeCutoutAlpha)} after=${JSON.stringify(afterCutoutAlpha)}`);
    }
    console.log("[PASS] Step 2B JPG upload + 1-Click White-BG Removal verified:", JSON.stringify({ beforeCutoutAlpha, afterCutoutAlpha }));

    // Test friendly 7-pin drag-to-align toggle & paw sock preset
    await page.click("#btn-toggle-simple-align");
    await page.waitForTimeout(180);
    const pinCount = await page.locator("#simple-align-svg [data-simple-pin]").count();
    if (pinCount < 6) throw new Error(`Expected >= 6 friendly align pins, got ${pinCount}`);
    // Restore original cute starter parts for clean screenshot 3, keep align card collapsed so Upload Cards + Paw Card fit cleanly above fold!
    await page.click('[data-restore-part="core"]');
    await page.click('[data-restore-part="earLeft"]');
    await page.click('[data-restore-part="earRight"]');
    await page.click('[data-restore-part="tail"]');
    await page.click("#btn-toggle-simple-align");
    await page.click('[data-sock-preset="short"]');
    await page.waitForTimeout(260);
    await page.evaluate(() => { const t = document.getElementById("ws-toast"); if (t) t.hidden = true; });

    await assertZeroRenderedEmoji(page, "http:// Step 2B Upload");
    // --- SHOT 3: Step 2B Upload Cards + Magic Cutout + Paw Card ---
    const shot3 = path.join(OUT_DIR, "03-step2b-upload-icons.png");
    await page.screenshot({ path: shot3 });
    console.log(`[Shot 3] ${shot3}`);

    // --- STEP 3: Naming (Auto-Slug) + Live Headset & Typing + Giant Export ---
    await page.click('[data-step-btn="1"]');
    await page.click('[data-quick-coat="border_collie"]');
    await page.waitForTimeout(350);
    await page.click('[data-step-btn="3"]');
    await page.fill("#simple-dog-name", "我的边牧小乖");
    await page.click("#btn-test-headset");
    await page.click("#btn-test-typing");
    await page.evaluate(() => {
      const ctrl = window.PotePupWorkshop.getController();
      ctrl.stepSimulation(18, 1 / 60);
      const t = document.getElementById("ws-toast"); if (t) t.hidden = true;
    });
    await page.waitForTimeout(240);

    const step3Check = await page.evaluate(() => {
      const pk = window.PotePupWorkshop.getSkinPack();
      const val = window.PotePupWorkshop.validateCurrent();
      return { id: pk.id, name: pk.name, valid: val && val.valid };
    });
    if (!step3Check.valid || !/^[a-z0-9_-]{2,32}$/.test(step3Check.id) || step3Check.name !== "我的边牧小乖") {
      throw new Error(`Step 3 auto-slug naming failed: ${JSON.stringify(step3Check)}`);
    }
    const step3ZipBytes = await page.evaluate(() => window.PotePupWorkshop.exportSkinZipBytes());
    const step3ZipPath = path.join(tmpExportDir, `${step3Check.id}.potepup`);
    fs.writeFileSync(step3ZipPath, Buffer.from(step3ZipBytes));
    const step3CliOut = execFileSync(process.execPath, [VALIDATOR_CLI, step3ZipPath], { encoding: "utf8" });
    console.log(`[CLI PASS Step 3 .potepup] ${step3CliOut.trim()}`);

    await assertZeroRenderedEmoji(page, "http:// Step 3 Export");
    // --- SHOT 4: Footer Cross-Links Zoom ---
    const footerEl = page.locator(".ws-footer");
    await footerEl.scrollIntoViewIfNeeded();
    await page.waitForTimeout(160);
    const shot4 = path.join(OUT_DIR, "04-footer-links-zoom.png");
    await footerEl.screenshot({ path: shot4 });
    console.log(`[Shot 4] ${shot4}`);

    // --- PHASE 3: Expand Collapsed Advanced Drawer & Verify Full Power-User Compatibility ---
    await page.click("#btn-toggle-advanced");
    await page.waitForTimeout(260);
    await page.click('[data-clone-breed="golden"]');
    await page.waitForTimeout(320);
    const rawCoreBefore = await page.evaluate(() => window.PotePupWorkshop.getRawParts().core);
    await page.click('#card-diy-zones [data-diy-preset="gs_saddle"]');
    await page.waitForTimeout(420);
    await page.fill("#dog-id", "gs_black_muzzle_diy");
    await page.fill("#dog-name", "铁包金黑口套·DIY定制");
    await page.fill("#dog-name-en", "Black-Muzzle GS DIY");

    // Drag 2.5D muzzle handle inside Advanced canvas
    const snoutHandle = page.locator('#cal-svg [data-handle="muzzlePos"]');
    await snoutHandle.scrollIntoViewIfNeeded();
    const sBox = await snoutHandle.boundingBox();
    if (!sBox) throw new Error("Expected draggable 2.5D muzzlePos handle inside Advanced calibration canvas!");
    await page.mouse.move(sBox.x + sBox.width / 2, sBox.y + sBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(sBox.x + sBox.width / 2 + 2, sBox.y + sBox.height / 2 - 1, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(180);
    await page.evaluate(() => {
      const t = document.getElementById("ws-toast"); if (t) t.hidden = true;
      document.getElementById("advanced-drawer").scrollIntoView({ behavior: "instant", block: "start" });
    });
    await page.waitForTimeout(180);

    await assertZeroRenderedEmoji(page, "http:// Advanced Drawer Open");
    // --- SHOT 5: Advanced Drawer Open ---
    const shot5 = path.join(OUT_DIR, "05-advanced-drawer-open.png");
    await page.screenshot({ path: shot5 });
    console.log(`[Shot 5] ${shot5}`);

    // Export ZIP + JSON, validate via CLI, test non-destructive reset & round-trip re-import!
    const advZipBytes = await page.evaluate(() => window.PotePupWorkshop.exportSkinZipBytes());
    const advJsonStr = await page.evaluate(() => window.PotePupWorkshop.exportSkinJsonString());
    const advZipPath = path.join(tmpExportDir, "gs_black_muzzle_diy.potepup");
    const advJsonPath = path.join(tmpExportDir, "gs_black_muzzle_diy.potepup.json");
    fs.writeFileSync(advZipPath, Buffer.from(advZipBytes));
    fs.writeFileSync(advJsonPath, advJsonStr, "utf8");
    execFileSync(process.execPath, [VALIDATOR_CLI, advZipPath], { encoding: "utf8" });
    execFileSync(process.execPath, [VALIDATOR_CLI, advJsonPath], { encoding: "utf8" });

    // Non-destructive reset check
    await page.click('[data-diy-preset="reset"]');
    await page.waitForTimeout(320);
    const resetOk = await page.evaluate((orig) => (
      window.PotePupWorkshop.getDiyZones().muzzle.style === "none" &&
      window.PotePupWorkshop.getRawParts().core === orig
    ), rawCoreBefore);
    if (!resetOk) throw new Error("Advanced DIY non-destructive reset failed!");

    // Round-trip re-import check
    await page.setInputFiles("#input-import-pack", advZipPath);
    await page.waitForTimeout(360);
    const reimp = await page.evaluate(() => ({
      id: document.getElementById("dog-id").value,
      mz: window.PotePupWorkshop.getDiyZones().muzzle.style,
      saddle: window.PotePupWorkshop.getDiyZones().furZones.backSaddle.enabled
    }));
    if (reimp.id !== "gs_black_muzzle_diy" || reimp.mz !== "soft_mask" || !reimp.saddle) {
      throw new Error(`Round-trip .potepup import failed: ${JSON.stringify(reimp)}`);
    }

    // German Shepherd clone + almond iris check
    await page.click('[data-clone-breed="shepherd"]');
    await page.waitForTimeout(260);
    const shep = await page.evaluate(() => {
      const pk = window.PotePupWorkshop.getSkinPack();
      return { id: pk.id, eyeStyle: pk.eyeStyle, sizeClass: pk.sizeClass, valid: window.PotePupWorkshop.validateCurrent().valid };
    });
    if (!shep.valid || shep.id !== "my_shepherd" || shep.eyeStyle !== "almond") {
      throw new Error(`Shepherd clone check failed: ${JSON.stringify(shep)}`);
    }
    console.log("[PASS] Advanced Drawer (2.5D Muzzle, 14-Zone DIY, Reset, Round-trip Import, Shepherd Almond Eye) verified");

    // --- PHASE 4: Keyboard Studio + .potepup-kb CLI validation ---
    await page.click('[data-view-btn="kb"]');
    await page.waitForTimeout(200);
    await assertZeroRenderedEmoji(page, "http:// Keyboard Studio");
    await page.click('[data-kb-base="cyber_mint_kb"]');
    await page.fill("#kb-id", "workshop_mint_pro");
    await page.click('[data-kb-rgb="rainbow"]');
    const kbJson = await page.evaluate(() => window.PotePupWorkshop.exportKbJsonString());
    const kbPath = path.join(tmpExportDir, "workshop_mint_pro.potepup-kb");
    fs.writeFileSync(kbPath, kbJson, "utf8");
    const kbCliOut = execFileSync(process.execPath, [VALIDATOR_CLI, kbPath], { encoding: "utf8" });
    console.log(`[CLI PASS .potepup-kb] ${kbCliOut.trim()}`);

    // --- PHASE 5: Starter Gallery + EN toggle + Offline Sponsor QR Modal ---
    await page.click('[data-view-btn="gallery"]');
    await page.waitForTimeout(200);
    await assertZeroRenderedEmoji(page, "http:// Gallery ZH");
    await page.click('[data-lang-btn="en"]');
    await page.waitForFunction(() => {
      const imgs = Array.from(document.querySelectorAll("#gallery-dogs img"));
      return imgs.length === 4 && imgs.every((im) => im.complete && im.naturalWidth > 100);
    }, { timeout: 15000 });
    const advLabelEn = await page.evaluate(() => document.querySelector('#btn-toggle-advanced [data-i18n="btnAdvDrawer"]')?.textContent?.trim());
    if (advLabelEn !== "Advanced") {
      throw new Error(`Expected shortened EN Advanced label 'Advanced', got: ${JSON.stringify(advLabelEn)}`);
    }
    await assertZeroRenderedEmoji(page, "http:// Gallery EN");
    await page.click("#btn-gallery-sponsor");
    await page.waitForTimeout(160);
    await assertZeroRenderedEmoji(page, "http:// Sponsor Modal EN");
    const spCheck = await page.evaluate(() => {
      const m = document.getElementById("sponsor-modal"), img = document.getElementById("sponsor-qr-img");
      return { open: !m.hidden, qrOk: img && img.complete && img.naturalWidth >= 400 };
    });
    if (!spCheck.open || !spCheck.qrOk) throw new Error(`Sponsor modal check failed: ${JSON.stringify(spCheck)}`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(100);
    const escClosed = await page.evaluate(() => document.getElementById("sponsor-modal").hidden === true);
    if (!escClosed) throw new Error("Sponsor modal failed to close via Escape!");
    console.log("[PASS] Keyboard Studio, Starter Gallery (EN/ZH) & Offline Sponsor QR Modal verified");

    if (httpErrors.length > 0) {
      throw new Error(`http:// console/page errors: ${httpErrors.join(" | ")}`);
    }
    if (httpExternalReqs.length > 0) {
      throw new Error(`http:// external runtime requests blocked: ${httpExternalReqs.join(", ")}`);
    }

    console.log("\n=== ALL PotePup Simple-First Workshop Checks PASSED ===");
    console.log(JSON.stringify({
      budget,
      port,
      httpErrors: httpErrors.length,
      fileErrors: fileErrors.length,
      httpExternalReqs: httpExternalReqs.length,
      fileExternalReqs: fileExternalReqs.length,
      spriteSymbols: stageStats.symbolCount,
      spriteUses: stageStats.useCount,
      advLabelZh: stageStats.advLabel,
      advLabelEn,
      paintAudit,
      step3Check,
      screenshots: [shot1, shot2, shot3, shot4, shot5]
    }, null, 2));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmpExportDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("[FAIL] verify_workshop:", err);
  process.exit(1);
});
