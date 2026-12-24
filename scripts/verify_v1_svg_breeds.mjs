#!/usr/bin/env node
/**
 * PotePup V1 Four-Breed Pure-Vector SVG Automated Verification & 4-Composite Screenshot Suite
 * Outputs strictly to /tmp/potepup-v1-svg-verify/:
 *   1. 01-four-breeds-orig-vs-svg.png
 *   2. 02-dark-bg-alpha-check.png
 *   3. 03-typing-lookdown-bubbles.png
 *   4. 04-closed-smile-mouse-gaze.png
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const RENDERER_DIR = path.join(REPO_ROOT, "app", "renderer");
const OUT_DIR = "/tmp/potepup-v1-svg-verify";

const RAW_BREEDS_DIR = process.env.POTEPUP_RAW_BREEDS_DIR || path.join(REPO_ROOT, "assets", "raw-breeds");
const ORIG_PNGS = {
  golden: path.join(RAW_BREEDS_DIR, "01-golden.png"),
  samoyed: path.join(RAW_BREEDS_DIR, "02-samoyed.png"),
  husky: path.join(RAW_BREEDS_DIR, "03-husky.png"),
  malamute: path.join(RAW_BREEDS_DIR, "04-malamute.png")
};

const BREED_META = [
  { id: "golden", zh: "金毛", en: "Golden Retriever", sub: "温柔垂耳 · 暖奶油水彩晕染 · 羽状长尾" },
  { id: "samoyed", zh: "萨摩耶", en: "Samoyed", sub: "云朵蓬松立耳 · 微笑天使 · 大卷毛尾" },
  { id: "husky", zh: "哈士奇", en: "Siberian Husky", sub: "灰白尖立耳 · 纯黑豆豆眼 · 上扬狼尾" },
  { id: "malamute", zh: "阿拉斯加", en: "Alaskan Malamute", sub: "暖棕大熊耳 · 桃心额纹 · 蓬松大卷尾" }
];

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
  ".json": "application/json; charset=utf-8"
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const filePath = path.join(rootDir, rel);
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function auditHygiene(dir) {
  const forbidden = ["source" + "_original", "dog" + "_svg", "dog" + "_assets", "8906" + "294", "png" + "tree", "588" + "ku"];
  let totalBytes = 0;
  const files = [];
  const hits = [];
  const rasterHits = [];

  function walk(cur) {
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        const stat = fs.statSync(full);
        totalBytes += stat.size;
        const rel = path.relative(dir, full);
        files.push({ rel, bytes: stat.size });
        const txt = fs.readFileSync(full, "utf8");
        const low = txt.toLowerCase();
        for (const word of forbidden) {
          if (low.includes(word)) hits.push({ file: rel, word });
        }
        if (low.includes("<image") || low.includes("data:image/png") || low.includes(".png")) {
          rasterHits.push(rel);
        }
      }
    }
  }
  walk(dir);
  return { totalBytes, files, hits, rasterHits };
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

function fileToDataUrl(filePath) {
  const buf = fs.readFileSync(filePath);
  return `data:image/png;base64,${buf.toString("base64")}`;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1) Static copyright isolation & 100% pure-vector audit
  const hygiene = auditHygiene(RENDERER_DIR);
  console.log(`[Audit] app/renderer/ files=${hygiene.files.length}, total=${(hygiene.totalBytes / 1024).toFixed(1)} KB`);
  for (const f of hygiene.files) {
    console.log(`  - ${f.rel} (${(f.bytes / 1024).toFixed(1)} KB)`);
  }
  assert(hygiene.hits.length === 0, `Forbidden copyright strings found: ${JSON.stringify(hygiene.hits)}`);
  assert(hygiene.rasterHits.length === 0, `Raster/PNG reference found in app/renderer/: ${JSON.stringify(hygiene.rasterHits)}`);
  console.log("[Audit] PASS: 0 forbidden strings, 0 <image>/PNG references (100% pure vector SVG).");

  const { server, url: httpBase } = await startStaticServer(RENDERER_DIR);
  const executablePath = findChrome();
  const browser = await pw.chromium.launch({
    headless: true,
    executablePath,
    args: ["--allow-file-access-from-files", "--disable-web-security"]
  });

  try {
    // 2) Verify file://...?native=1 + WKWebView ready handshake + all 7 bridge methods + 0 <image> DOM tags
    {
      const ctx = await browser.newContext({ viewport: { width: 540, height: 472 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const errors = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(String(e)));

      await page.addInitScript(() => {
        window.__MOCK_NATIVE_MESSAGES__ = [];
        window.webkit = {
          messageHandlers: {
            potepup: {
              postMessage: (msg) => window.__MOCK_NATIVE_MESSAGES__.push(msg)
            }
          }
        };
      });

      const fileUrl = `file://${path.join(RENDERER_DIR, "index.html")}?native=1`;
      await page.goto(fileUrl, { waitUntil: "load" });
      await page.waitForFunction(() => Boolean(window.PotePupBridge && window.PotePupBridge.getState().ready));

      const check = await page.evaluate(() => {
        const b = window.PotePupBridge;
        const readyMsgs = window.__MOCK_NATIVE_MESSAGES__;
        const bodyBg = getComputedStyle(document.body).backgroundColor;
        const hudHidden = getComputedStyle(document.getElementById("preview-hud")).display === "none";

        let imageCount = 0;
        const breeds = ["golden", "samoyed", "husky", "malamute"];
        for (const id of breeds) {
          b.setBreed(id);
          imageCount += document.querySelectorAll("image, img").length;
        }
        b.setBreed("golden");

        const schemaKeys = ["sizeClass", "proportions", "anchors", "components", "palette", "physics"];
        const schemaOk = breeds.every((id) => window.PotePup.BREEDS[id] && schemaKeys.every((k) => Boolean(window.PotePup.BREEDS[id][k])));

        b.onMouseMove(0.62, -0.28);
        b.stepSimulation(15, 1 / 60);
        const stMouse = b.getState();

        b.onMouseDown(2);
        b.stepSimulation(4, 1 / 60);
        const stRightDown = b.getState();
        b.onMouseUp("right");

        b.onKeyDown("KeyJ", "J");
        b.stepSimulation(8, 1 / 60);
        const stKeyDown = b.getState();
        b.onKeyUp("KeyJ");

        b.setBreed("malamute");
        const stBreed = b.getState();

        b.setOptions({ showBubbles: false, scale: 1.15, clickThrough: true, idleAutoPant: false, showPeripherals: false, soundEnabled: true, reducedMotion: true });
        const stOpts1 = b.getState();
        b.setOptions({ showPeripherals: true, showBubbles: true, scale: 1.0 });
        const stOpts2 = b.getState();

        b.onMouseMove(9.9, -9.9);
        const stClamp = b.getState();

        return { readyMsgs, bodyBg, hudHidden, imageCount, schemaOk, stMouse, stRightDown, stKeyDown, stBreed, stOpts1, stOpts2, stClamp };
      });

      assert(errors.length === 0, `file://?native=1 errors: ${errors.join("; ")}`);
      assert(check.readyMsgs.length === 1 && check.readyMsgs[0].type === "ready" && check.readyMsgs[0].version === "1.0", "Invalid ready handshake");
      assert(JSON.stringify(check.readyMsgs[0].breeds) === JSON.stringify(["golden", "samoyed", "husky", "malamute"]), "Invalid ready breeds");
      assert(check.hudHidden, "HUD must be hidden in ?native=1");
      assert(check.bodyBg === "rgba(0, 0, 0, 0)", `Expected transparent bg in ?native=1, got ${check.bodyBg}`);
      assert(check.imageCount === 0, `Expected 0 <image>/<img> DOM elements, got ${check.imageCount}`);
      assert(check.schemaOk, "6-block breed schema check failed");
      assert(check.stMouse.mouse.nx === 0.62 && check.stMouse.mouse.ny === -0.28, "onMouseMove failed");
      assert(check.stRightDown.pressedMouseButtons.includes("right") && check.stRightDown.rightHandMode === "mouse", "onMouseDown(2) failed");
      assert(check.stKeyDown.pressedKeys.includes("KeyJ") && check.stKeyDown.rightHandMode === "keyboard", "onKeyDown failed");
      assert(check.stBreed.breed === "malamute", "setBreed failed");
      assert(check.stOpts1.options.clickThrough === true && check.stOpts2.options.clickThrough === true && check.stOpts2.options.showPeripherals === true, "setOptions incremental merge failed");
      assert(check.stClamp.mouse.nx === 1 && check.stClamp.mouse.ny === -1, "onMouseMove clamp failed");
      console.log("[file://?native=1] PASS (0 errors, ready handshake OK, 0 <image> nodes, all 7 bridge methods OK).");
      await ctx.close();
    }

    // 3) Verify default http:// web playable UI + live FPS check
    {
      const ctx = await browser.newContext({ viewport: { width: 960, height: 760 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const errors = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(String(e)));

      await page.goto(`${httpBase}/`, { waitUntil: "load" });
      await page.waitForFunction(() => Boolean(window.PotePupBridge && window.PotePupBridge.getState().ready));

      // Trigger active typing briefly to measure active FPS
      await page.evaluate(() => {
        window.PotePupBridge.setDemoMode("typing");
      });
      await page.waitForTimeout(850);
      const webCheck = await page.evaluate(() => {
        const hudVisible = getComputedStyle(document.getElementById("preview-hud")).display !== "none";
        const st = window.PotePupBridge.getState();
        return { hudVisible, fps: st.fps, activeBubbles: st.activeBubbles, breed: st.breed };
      });
      assert(errors.length === 0, `http:// default web errors: ${errors.join("; ")}`);
      assert(webCheck.hudVisible, "Default browser URL must show playable control dock");
      console.log(`[http:// web playable] PASS (0 errors, HUD visible, measured active FPS=${webCheck.fps}, bubbles=${webCheck.activeBubbles}).`);
      await ctx.close();
    }

    // 4) Clean stage page for paw precision check + generating the 4 HD composites
    const stageCtx = await browser.newContext({ viewport: { width: 540, height: 472 }, deviceScaleFactor: 2 });
    const stagePage = await stageCtx.newPage();
    const stageErrors = [];
    stagePage.on("console", (m) => { if (m.type() === "error") stageErrors.push(m.text()); });
    stagePage.on("pageerror", (e) => stageErrors.push(String(e)));

    await stagePage.goto(`${httpBase}/index.html?clean=1&bg=transparent`, { waitUntil: "load" });
    await stagePage.waitForFunction(() => Boolean(window.PotePupBridge && window.PotePupBridge.getState().ready));

    // 4a) Paw-to-key landing precision check across all 4 breeds
    const precision = await stagePage.evaluate(() => {
      const b = window.PotePupBridge;
      const keys = ["KeyQ", "KeyF", "Space", "KeyJ", "KeyP", "Enter", "Backspace"];
      const coords = b.getKeyCoords();
      const maxErr = {};
      for (const breed of ["golden", "samoyed", "husky", "malamute"]) {
        b.setBreed(breed);
        let worst = 0;
        for (const k of keys) {
          b.onKeyDown(k);
          b.stepSimulation(8, 1 / 60);
          const st = b.getState();
          const c = coords[k];
          if (k !== "Space") {
            const px = c.hand === "left" ? st.paws.nearX : st.paws.farX;
            const py = c.hand === "left" ? st.paws.nearY : st.paws.farY;
            const err = Math.hypot(px - c.cx, py - c.cy);
            if (err > worst) worst = err;
          }
          b.onKeyUp(k);
        }
        maxErr[breed] = Math.round(worst * 100) / 100;
      }
      return maxErr;
    });
    console.log("[Precision] Max paw-to-key error (px):", precision);
    for (const [br, err] of Object.entries(precision)) {
      assert(err <= 2.5, `Paw precision error too high for ${br}: ${err}px`);
    }

    // 4b) Capture 1:1 Static Pure-Vector SVG (cropped 416x416, zeroDeform) for Composite 01
    const cropCtx = await browser.newContext({ viewport: { width: 416, height: 416 }, deviceScaleFactor: 2 });
    const cropPage = await cropCtx.newPage();
    await cropPage.goto(`${httpBase}/index.html?clean=1&bg=light`, { waitUntil: "load" });
    await cropPage.waitForFunction(() => Boolean(window.PotePupBridge && window.PotePupBridge.getState().ready));
    await cropPage.evaluate(() => {
      const box = document.getElementById("pet-scale-box");
      box.style.width = "416px";
      box.style.height = "416px";
      window.PotePupBridge.setOptions({ showPeripherals: false, showBubbles: false });
      window.PotePupBridge.setCropToDog(true);
      window.PotePupBridge.setZeroDeform(true);
    });

    const staticSvgData = {};
    for (const m of BREED_META) {
      await cropPage.evaluate((id) => {
        window.PotePupBridge.setBreed(id);
        window.PotePup.controller.renderOnce(0);
      }, m.id);
      const buf = await cropPage.screenshot();
      staticSvgData[m.id] = `data:image/png;base64,${buf.toString("base64")}`;
    }
    await cropCtx.close();

    // 4c) Capture live stage transparent renders for Composites 02, 03, 04
    const darkAlphaShots = {};
    const typingShots = {};
    const smileMouseShots = {};

    const typingConfigs = {
      golden: { keys: ["KeyW", "KeyA", "KeyP", "KeyF"] },
      samoyed: { keys: ["KeyQ", "KeyS", "KeyJ", "Space"] },
      husky: { keys: ["KeyE", "KeyD", "KeyK", "Enter"] },
      malamute: { keys: ["KeyR", "KeyF", "KeyL", "Backspace"] }
    };

    const gazeConfigs = {
      golden: { nx: 0.72, ny: -0.22 },
      samoyed: { nx: 0.66, ny: -0.18 },
      husky: { nx: -0.64, ny: -0.18 },
      malamute: { nx: 0.62, ny: -0.24 }
    };

    for (const m of BREED_META) {
      // Composite 02: Live neutral resting pose with transparent canvas (to composite cleanly over #14161A)
      await stagePage.evaluate((id) => {
        const b = window.PotePupBridge;
        const c = window.PotePup.controller;
        b.setZeroDeform(false);
        b.setCropToDog(false);
        b.setBreed(id);
        b.setOptions({ showPeripherals: true, showBubbles: true, scale: 1.0 });
        b.setMouthMode("pant");
        c.rightHandMode = "keyboard";
        c.pointerNX = 0.0;
        c.pointerNY = 0.0;
        c.prevPointerNX = 0.0;
        c.prevPointerNY = 0.0;
        window.PotePup.peripherals.clearBubbles();
        c.blinkProgress = -1;
        c.blinkAmount = 0;
        c.blinkTimer = 5.0;
        b.stepSimulation(32, 1 / 60);
        c.blinkProgress = -1;
        c.blinkAmount = 0;
        window.PotePup.peripherals.clearBubbles();
        c.renderOnce(0);
      }, m.id);
      const alphaBuf = await stagePage.screenshot({ omitBackground: true });
      darkAlphaShots[m.id] = `data:image/png;base64,${alphaBuf.toString("base64")}`;

      // Composite 03: Typing 2.5D chin-tuck lookdown + connected dynamic legs on keys + KuroCat 3D bubbles
      await stagePage.evaluate(({ id, keys }) => {
        const b = window.PotePupBridge;
        b.setBreed(id);
        b.setOptions({ showPeripherals: true, showBubbles: true, scale: 1.0 });
        b.setMouthMode("pant");
        window.PotePup.peripherals.clearBubbles();
        for (let i = 0; i < keys.length; i++) {
          b.onKeyDown(keys[i]);
          b.stepSimulation(5, 1 / 60);
          if (i < keys.length - 1) b.onKeyUp(keys[i]);
        }
        b.stepSimulation(12, 1 / 60);
        b.onKeyDown(keys[1]);
        b.stepSimulation(7, 1 / 60);
        b.onKeyDown(keys[2]);
        b.stepSimulation(7, 1 / 60);
        window.PotePup.controller.blinkProgress = -1;
        window.PotePup.controller.blinkAmount = 0;
        window.PotePup.controller.blinkTimer = 5.0;
        window.PotePup.controller.renderOnce(0);
      }, { id: m.id, keys: typingConfigs[m.id].keys });
      const typeBuf = await stagePage.screenshot({ omitBackground: true });
      typingShots[m.id] = `data:image/png;base64,${typeBuf.toString("base64")}`;
      await stagePage.evaluate((keys) => {
        for (const k of keys) window.PotePupBridge.onKeyUp(k);
      }, typingConfigs[m.id].keys);

      // Composite 04: Closed-mouth gentle smile + pure black bean eyes tracking mouse + right paw on mouse
      await stagePage.evaluate(({ id, nx, ny }) => {
        const b = window.PotePupBridge;
        b.setBreed(id);
        b.setOptions({ showPeripherals: true, showBubbles: true, scale: 1.0 });
        b.setMouthMode("smile");
        window.PotePup.peripherals.clearBubbles();
        b.onMouseMove(0, 0);
        b.onMouseMove(nx, ny);
        b.onMouseDown("left");
        b.stepSimulation(34, 1 / 60);
        b.onMouseUp("left");
        b.stepSimulation(8, 1 / 60);
        window.PotePup.controller.blinkProgress = -1;
        window.PotePup.controller.blinkAmount = 0;
        window.PotePup.controller.blinkTimer = 5.0;
        window.PotePup.peripherals.clearBubbles();
        window.PotePup.controller.renderOnce(0);
      }, { id: m.id, ...gazeConfigs[m.id] });
      const smileBuf = await stagePage.screenshot({ omitBackground: true });
      smileMouseShots[m.id] = `data:image/png;base64,${smileBuf.toString("base64")}`;
    }

    assert(stageErrors.length === 0, `Stage capture errors: ${stageErrors.join("; ")}`);
    await stageCtx.close();

    // 5) Render the 4 required HD composite inspection sheets
    const compPage = await browser.newPage({ viewport: { width: 1280, height: 1120 }, deviceScaleFactor: 2 });

    // Sheet 1: 01-four-breeds-orig-vs-svg.png (2x2 paired cards: Left=ChatGPT Original, Right=Pure-Vector Layered SVG)
    {
      const origData = {};
      for (const m of BREED_META) origData[m.id] = fileToDataUrl(ORIG_PNGS[m.id]);

      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
        *{box-sizing:border-box;margin:0;padding:0}
        body{width:1280px;height:1120px;background:#FAF6F0;color:#2E221A;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:24px 28px;display:flex;flex-direction:column;gap:16px}
        .hdr{display:flex;justify-content:space-between;align-items:baseline}
        .hdr h1{font-size:21px;font-weight:700}
        .hdr span{font-size:13px;color:#735F50}
        .grid{flex:1;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:18px}
        .card{background:#FFFFFF;border:1px solid rgba(74,52,36,0.12);border-radius:18px;padding:14px 16px;display:flex;flex-direction:column;gap:10px;box-shadow:0 4px 16px rgba(74,52,36,0.05)}
        .card-hdr{display:flex;justify-content:space-between;align-items:baseline}
        .card-hdr strong{font-size:15px}
        .card-hdr span{font-size:11.5px;color:#7A6657}
        .pair{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:center}
        .slot{display:flex;flex-direction:column;align-items:center;gap:6px;background:#FFFFFF;border:1px dashed rgba(74,52,36,0.16);border-radius:12px;padding:8px}
        .slot img{width:255px;height:255px;object-fit:contain;display:block}
        .tag{font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;background:#F5ECE2;color:#5B412E}
        .tag.svg{background:#E8F3EB;color:#255D37}
      </style></head><body>
        <div class="hdr">
          <h1>01 · 四犬种 ChatGPT 定稿原画 vs 纯矢量分层 SVG 1:1 并排对比</h1>
          <span>左：定稿原画 PNG ｜ 右：100% 纯矢量分层 SVG（零位图 &lt;image&gt;）</span>
        </div>
        <div class="grid">
          ${BREED_META.map((m) => `
            <div class="card">
              <div class="card-hdr"><strong>${m.zh} · ${m.en}</strong><span>${m.sub}</span></div>
              <div class="pair">
                <div class="slot"><img src="${origData[m.id]}" /><span class="tag">ChatGPT 定稿原画</span></div>
                <div class="slot"><img src="${staticSvgData[m.id]}" /><span class="tag svg">纯矢量分层 SVG</span></div>
              </div>
            </div>
          `).join("")}
        </div>
      </body></html>`;
      await compPage.setViewportSize({ width: 1280, height: 1120 });
      await compPage.setContent(html, { waitUntil: "load" });
      await compPage.screenshot({ path: path.join(OUT_DIR, "01-four-breeds-orig-vs-svg.png") });
    }

    // Helper for 2x2 stage sheets (02, 03, 04)
    async function renderStageGrid({ filename, title, subtitle, bg, cardBg, border, fg, subColor, dataMap, badgeText }) {
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
        *{box-sizing:border-box;margin:0;padding:0}
        body{width:1160px;height:1040px;background:${bg};color:${fg};font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:22px 26px;display:flex;flex-direction:column;gap:14px}
        .hdr{display:flex;justify-content:space-between;align-items:baseline}
        .hdr h1{font-size:20px;font-weight:700}
        .hdr span{font-size:12.5px;color:${subColor}}
        .grid{flex:1;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:16px}
        .card{background:${cardBg};border:1px solid ${border};border-radius:18px;padding:10px 14px;display:flex;flex-direction:column;align-items:center;justify-content:space-between}
        .card img{width:490px;height:428px;object-fit:contain;display:block}
        .meta{width:100%;display:flex;justify-content:space-between;align-items:center;padding-top:2px}
        .meta strong{font-size:14px}
        .meta span{font-size:11.5px;color:${subColor}}
      </style></head><body>
        <div class="hdr">
          <h1>${title}</h1>
          <span>${subtitle}</span>
        </div>
        <div class="grid">
          ${BREED_META.map((m) => `
            <div class="card">
              <img src="${dataMap[m.id]}" />
              <div class="meta"><strong>${m.zh} · ${m.en}</strong><span>${badgeText(m)}</span></div>
            </div>
          `).join("")}
        </div>
      </body></html>`;
      await compPage.setViewportSize({ width: 1160, height: 1040 });
      await compPage.setContent(html, { waitUntil: "load" });
      await compPage.screenshot({ path: path.join(OUT_DIR, filename) });
    }

    // Sheet 2: 02-dark-bg-alpha-check.png (#14161A dark background transparent cutout check)
    await renderStageGrid({
      filename: "02-dark-bg-alpha-check.png",
      title: "02 · 深色背景 (#14161A) 四犬种透明抠边自检",
      subtitle: "纯透明画布直出叠加 · 验证零白边 / 零孤立墨点 / 零外溢灰影",
      bg: "#14161A",
      cardBg: "#14161A",
      border: "rgba(255,255,255,0.10)",
      fg: "#F4EFE8",
      subColor: "#9AA2B1",
      dataMap: darkAlphaShots,
      badgeText: (m) => m.sub
    });

    // Sheet 3: 03-typing-lookdown-bubbles.png
    await renderStageGrid({
      filename: "03-typing-lookdown-bubbles.png",
      title: "03 · 四犬种打字状态 · 2.5D 收下巴低头盯键 + 动态连体前腿 + 立体按键气泡",
      subtitle: "验证精准落键 / 零肩胸白洞 / 4 层口腔遮罩零舌根穿帮",
      bg: "#1C1F27",
      cardBg: "#232732",
      border: "rgba(255,255,255,0.10)",
      fg: "#F4EFE8",
      subColor: "#A6AFBE",
      dataMap: typingShots,
      badgeText: (m) => `按键序列: ${typingConfigs[m.id].keys.join(" · ")}`
    });

    // Sheet 4: 04-closed-smile-mouse-gaze.png
    await renderStageGrid({
      filename: "04-closed-smile-mouse-gaze.png",
      title: "04 · 四犬种收舌闭嘴温柔微笑 + 纯黑豆豆眼高灵敏盯鼠标 + 右爪自然搭鼠",
      subtitle: "验证零舌根穿帮 / 零翻白眼灰圈 / 零下巴外灰影",
      bg: "#FAF6F0",
      cardBg: "#FFFFFF",
      border: "rgba(74,52,36,0.12)",
      fg: "#2E221A",
      subColor: "#786455",
      dataMap: smileMouseShots,
      badgeText: (m) => `鼠标视线 nx=${gazeConfigs[m.id].nx}, ny=${gazeConfigs[m.id].ny}`
    });

    await compPage.close();
    console.log(`[Done] Saved 4 HD verification composites to ${OUT_DIR}:`);
    console.log("  1. /tmp/potepup-v1-svg-verify/01-four-breeds-orig-vs-svg.png");
    console.log("  2. /tmp/potepup-v1-svg-verify/02-dark-bg-alpha-check.png");
    console.log("  3. /tmp/potepup-v1-svg-verify/03-typing-lookdown-bubbles.png");
    console.log("  4. /tmp/potepup-v1-svg-verify/04-closed-smile-mouse-gaze.png");
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
