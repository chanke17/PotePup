#!/usr/bin/env node
/**
 * PotePup Eye-Scale (1.0x / 1.28x default / 1.45x) Headless Verification & Composite Screenshot Suite
 * Verifies:
 *  - Live static server http://127.0.0.1:18765/?bg=checker & ?native=1 (0 console error / 0 pageerror)
 *  - HUD eye-scale quick-toggle buttons (1.0x / 1.28x / 1.45x), ?eyeScale= URL param + clamp, PotePupBridge.setOptions/getState
 *  - Extreme gaze corners (nx/ny = +-1), 2.5D typing chin-tuck lookdown, blink animation
 * Outputs 2 HD composite PNGs to /tmp/potepup-eye-scale-verify/:
 *  1. 01-eye-size-compare.png       (4 breeds x 3 eye scales: 1.0x vs 1.28x default vs 1.45x, close-up portrait on checker)
 *  2. 02-big-eyes-typing-and-mouse.png (4 breeds at 1.28x: Typing 2.5D chin-tuck vs Extreme Mouse (+1,+1) vs Extreme Mouse (-1,-1))
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pw = require("/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core");

const BASE_URL = "http://127.0.0.1:18765";
const OUT_DIR = "/tmp/potepup-eye-scale-verify";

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

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

const BREEDS = [
  { id: "golden", zh: "金毛", en: "Golden" },
  { id: "samoyed", zh: "萨摩耶", en: "Samoyed" },
  { id: "husky", zh: "哈士奇", en: "Husky" },
  { id: "malamute", zh: "阿拉斯加", en: "Malamute" }
];

async function waitDogReady(page) {
  await page.waitForFunction(() => Boolean(window.PotePupBridge && window.PotePupBridge.getState().ready));
  await page.waitForFunction(() => {
    const eng = window.PotePup && window.PotePup.engine;
    if (!eng || !eng.preset || !eng.coreCache) return false;
    const c = eng.coreCache[eng.preset.id];
    return Boolean(c && c.core && c.core.complete && c.core.naturalWidth > 0 && c.activeQuads);
  });
}

async function captureClipDataUrl(page, clip) {
  const buf = await page.screenshot({ type: "png", clip });
  return `data:image/png;base64,${buf.toString("base64")}`;
}

async function renderComposite(browser, html, width, outPath) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll("img"));
    await Promise.all(imgs.map((img) => img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; })));
  });
  const totalH = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
  await page.setViewportSize({ width, height: totalH });
  await page.screenshot({ path: outPath, type: "png", fullPage: true });
  await ctx.close();
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const executablePath = findChrome();
  const browser = await pw.chromium.launch({ headless: true, executablePath });

  try {
    // =========================================================================
    // 1. Functional & API Verification: ?bg=checker, HUD toggles, ?eyeScale=, ?native=1
    // =========================================================================
    {
      const ctx = await browser.newContext({ viewport: { width: 1080, height: 820 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const errors = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
      page.on("pageerror", (e) => errors.push(`pageerror: ${String(e)}`));

      await page.goto(`${BASE_URL}/?bg=checker`, { waitUntil: "load" });
      await waitDogReady(page);
      await page.evaluate(() => {
        window.PotePupBridge.setMouthMode("smile");
        window.PotePupBridge.stepSimulation(20, 1 / 60);
      });

      const initCheck = await page.evaluate(() => {
        const st = window.PotePupBridge.getState();
        const hudVisible = getComputedStyle(document.getElementById("preview-hud")).display !== "none";
        const activeBtn = document.querySelector("[data-eye-scale].active");
        const allEyeBtns = Array.from(document.querySelectorAll("[data-eye-scale]")).map((b) => ({
          val: b.getAttribute("data-eye-scale"),
          text: b.textContent.trim(),
          active: b.classList.contains("active")
        }));
        return { st, hudVisible, activeVal: activeBtn ? activeBtn.getAttribute("data-eye-scale") : null, allEyeBtns };
      });

      assert(initCheck.hudVisible, "HUD should be visible on ?bg=checker");
      assert(Math.abs(initCheck.st.options.eyeScale - 1.28) < 1e-4, `Default options.eyeScale should be 1.28, got ${initCheck.st.options.eyeScale}`);
      assert(Math.abs(initCheck.st.eyeScale - 1.28) < 1e-4, `Default state.eyeScale should be 1.28, got ${initCheck.st.eyeScale}`);
      assert(Math.abs(initCheck.st.eyes.scale - 1.28) < 1e-4, `Default state.eyes.scale should be 1.28, got ${initCheck.st.eyes.scale}`);
      assert(initCheck.activeVal === "1.28", `Default active button should be 1.28, got ${initCheck.activeVal}`);
      assert(initCheck.allEyeBtns.length === 3, `Expected 3 eye-scale buttons, got ${initCheck.allEyeBtns.length}`);

      // Test clicking 1.0x, 1.45x, 1.28x buttons
      await page.click('[data-eye-scale="1.0"]');
      const afterClick1 = await page.evaluate(() => ({
        scale: window.PotePupBridge.getState().options.eyeScale,
        active: document.querySelector("[data-eye-scale].active")?.getAttribute("data-eye-scale"),
        tf: document.getElementById("dog-eye-left-body")?.getAttribute("transform")
      }));
      assert(Math.abs(afterClick1.scale - 1.0) < 1e-4 && afterClick1.active === "1.0", `Click 1.0x failed: ${JSON.stringify(afterClick1)}`);
      assert(afterClick1.tf.includes("scale(1.0000,"), `Expected scale(1.0000,...) on eyeLeftBody, got ${afterClick1.tf}`);

      await page.click('[data-eye-scale="1.45"]');
      const afterClick145 = await page.evaluate(() => ({
        scale: window.PotePupBridge.getState().options.eyeScale,
        active: document.querySelector("[data-eye-scale].active")?.getAttribute("data-eye-scale"),
        tf: document.getElementById("dog-eye-left-body")?.getAttribute("transform")
      }));
      assert(Math.abs(afterClick145.scale - 1.45) < 1e-4 && afterClick145.active === "1.45", `Click 1.45x failed: ${JSON.stringify(afterClick145)}`);
      assert(afterClick145.tf.includes("scale(1.4500,"), `Expected scale(1.4500,...) on eyeLeftBody, got ${afterClick145.tf}`);

      // Test bridge setOptions hot update + clamp
      const bridgeTest = await page.evaluate(() => {
        window.PotePupBridge.setOptions({ eyeScale: 1.28 });
        const s128 = window.PotePupBridge.getState().options.eyeScale;
        window.PotePupBridge.setOptions({ eyeScale: 0.2 });
        const sLo = window.PotePupBridge.getState().options.eyeScale;
        window.PotePupBridge.setOptions({ eyeScale: 5.0 });
        const sHi = window.PotePupBridge.getState().options.eyeScale;
        window.PotePupBridge.setOptions({ eyeScale: "not-a-number" });
        const sNaN = window.PotePupBridge.getState().options.eyeScale;
        window.PotePupBridge.setOptions({ eyeScale: 1.28 });
        // Test blink at 1.28x
        const ctrl = window.PotePup.controller;
        ctrl.blinkTimer = 0.001;
        ctrl.stepSimulation(4, 1 / 60);
        const blinkMid = {
          blink: window.PotePupBridge.getState().eyes.blink,
          bodyOp: document.getElementById("dog-eye-left-body")?.getAttribute("opacity"),
          lineOp: document.getElementById("dog-eye-left-blink")?.getAttribute("opacity"),
          lineTf: document.getElementById("dog-eye-left-blink")?.getAttribute("transform")
        };
        ctrl.stepSimulation(15, 1 / 60);
        const blinkEnd = window.PotePupBridge.getState().eyes.blink;
        return { s128, sLo, sHi, sNaN, blinkMid, blinkEnd };
      });
      assert(Math.abs(bridgeTest.s128 - 1.28) < 1e-4, `setOptions(1.28) failed`);
      assert(Math.abs(bridgeTest.sLo - 0.75) < 1e-4, `Lower clamp should be 0.75, got ${bridgeTest.sLo}`);
      assert(Math.abs(bridgeTest.sHi - 1.65) < 1e-4, `Upper clamp should be 1.65, got ${bridgeTest.sHi}`);
      assert(Math.abs(bridgeTest.sNaN - 1.65) < 1e-4, `Invalid NaN should keep previous valid value 1.65, got ${bridgeTest.sNaN}`);
      assert(bridgeTest.blinkMid.blink > 0.5 && Number(bridgeTest.blinkMid.lineOp) > 0.4, `Blink midpoint failed: ${JSON.stringify(bridgeTest.blinkMid)}`);
      assert(bridgeTest.blinkEnd === 0, `Blink should return cleanly to 0, got ${bridgeTest.blinkEnd}`);

      // Test URL query parameters (?eyeScale=, ?bg=, ?breed=)
      const urlCases = [
        { q: "?bg=checker&breed=husky&eyeScale=1.0", expectScale: 1.0, expectBreed: "husky" },
        { q: "?bg=checker&breed=samoyed&eyeScale=1.45", expectScale: 1.45, expectBreed: "samoyed" },
        { q: "?bg=checker&breed=malamute&eyeScale=abc", expectScale: 1.28, expectBreed: "malamute" },
        { q: "?bg=checker&eyeScale=0.1", expectScale: 0.75, expectBreed: "golden" },
        { q: "?bg=checker&eyeScale=9.9", expectScale: 1.65, expectBreed: "golden" }
      ];
      for (const tc of urlCases) {
        await page.goto(`${BASE_URL}/${tc.q}`, { waitUntil: "load" });
        await waitDogReady(page);
        const st = await page.evaluate(() => window.PotePupBridge.getState());
        assert(Math.abs(st.options.eyeScale - tc.expectScale) < 1e-4, `URL ${tc.q}: expected eyeScale ${tc.expectScale}, got ${st.options.eyeScale}`);
        assert(st.breed === tc.expectBreed, `URL ${tc.q}: expected breed ${tc.expectBreed}, got ${st.breed}`);
      }

      // Test ?native=1 (pure transparent, HUD hidden, default eyeScale 1.28)
      await page.goto(`${BASE_URL}/?native=1`, { waitUntil: "load" });
      await waitDogReady(page);
      const nativeCheck = await page.evaluate(() => ({
        bodyBg: getComputedStyle(document.body).backgroundColor,
        hudDisplay: getComputedStyle(document.getElementById("preview-hud")).display,
        eyeScale: window.PotePupBridge.getState().options.eyeScale
      }));
      assert(nativeCheck.bodyBg === "rgba(0, 0, 0, 0)", `Native bodyBg not transparent: ${nativeCheck.bodyBg}`);
      assert(nativeCheck.hudDisplay === "none", `Native HUD must be hidden, got ${nativeCheck.hudDisplay}`);
      assert(Math.abs(nativeCheck.eyeScale - 1.28) < 1e-4, `Native default eyeScale should be 1.28, got ${nativeCheck.eyeScale}`);

      assert(errors.length === 0, `Errors detected: ${errors.join(" | ")}`);
      console.log("[PASS] Functional, URL param, Bridge API, Blink, and ?native=1 checks all passed with 0 errors.");
      await ctx.close();
    }

    // =========================================================================
    // 2. Capture Composite 1: 01-eye-size-compare.png (4 breeds x 3 eye scales)
    //    Close-up portrait crop centered on head & face on checkerboard bg
    // =========================================================================
    const compareCells = [];
    {
      // Use ?bg=checker&clean=1 so the stage fills 540x472 cleanly on checkerboard
      const ctx = await browser.newContext({ viewport: { width: 540, height: 472 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const errors = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(String(e)));

      await page.goto(`${BASE_URL}/?bg=checker&clean=1`, { waitUntil: "load" });
      await waitDogReady(page);

      // Head-focused portrait crop per breed inside 540x472 stage (260x220 zoomed crisp view)
      const headCrops = {
        golden:   { x: 175, y: 12, width: 250, height: 215 },
        samoyed:  { x: 175, y: 18, width: 250, height: 215 },
        husky:    { x: 182, y: 24, width: 250, height: 215 },
        malamute: { x: 176, y: 24, width: 250, height: 215 }
      };

      const scales = [1.0, 1.28, 1.45];

      for (const breed of BREEDS) {
        const rowImgs = [];
        for (const sc of scales) {
          await page.evaluate(({ breedId, eyeScale }) => {
            const b = window.PotePupBridge;
            b.setBreed(breedId);
            b.setMouthMode("smile");
            b.setOptions({ eyeScale, idleAutoPant: false, showBubbles: false });
            // Neutral centered smile gaze, ensure eyes fully open (not blinking)
            const ctrl = window.PotePup.controller;
            ctrl.blinkProgress = -1;
            ctrl.blinkAmount = 0;
            ctrl.blinkTimer = 99;
            b.onMouseMove(0, 0);
            b.stepSimulation(36, 1 / 60);
          }, { breedId: breed.id, eyeScale: sc });
          await waitDogReady(page);
          const dataUrl = await captureClipDataUrl(page, headCrops[breed.id]);
          rowImgs.push({ scale: sc, dataUrl });
        }
        compareCells.push({ breed, rowImgs });
      }

      assert(errors.length === 0, `Compare capture errors: ${errors.join(" | ")}`);
      await ctx.close();
    }

    const compareHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1180px;
    background: #14171f;
    color: #f4efe8;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "SF Pro Text", sans-serif;
    padding: 20px 24px 24px;
  }
  .header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 14px;
  }
  .title { font-size: 20px; font-weight: 700; letter-spacing: 0.01em; }
  .sub { font-size: 12.5px; color: #b7becd; }
  .grid {
    display: grid;
    grid-template-columns: 124px repeat(3, 1fr);
    gap: 10px;
    align-items: stretch;
  }
  .col-head {
    text-align: center;
    padding: 8px 10px;
    border-radius: 10px;
    background: #202533;
    font-size: 14px;
    font-weight: 700;
    border: 1px solid rgba(255,255,255,0.08);
  }
  .col-head.default {
    background: #362c1e;
    border-color: #f2b772;
    color: #ffd7a3;
  }
  .col-sub { font-size: 11px; font-weight: 500; opacity: 0.78; margin-top: 2px; }
  .row-label {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
    background: #1c202c;
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 12px;
    padding: 10px 8px;
  }
  .row-zh { font-size: 17px; font-weight: 700; }
  .row-en { font-size: 11px; color: #9ea7ba; margin-top: 3px; }
  .cell {
    position: relative;
    border-radius: 12px;
    overflow: hidden;
    border: 2px solid rgba(255,255,255,0.12);
    background: #e6e9f0;
  }
  .cell.default {
    border-color: #f2b772;
    box-shadow: 0 0 0 1px rgba(242,183,114,0.35);
  }
  .cell img {
    display: block;
    width: 100%;
    height: auto;
  }
  .tag {
    position: absolute;
    left: 8px;
    top: 8px;
    font-size: 11px;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(20, 23, 31, 0.80);
    color: #fff;
    backdrop-filter: blur(4px);
  }
  .cell.default .tag {
    background: rgba(186, 114, 34, 0.92);
    color: #fffaf3;
  }
</style>
</head>
<body>
  <div class="header">
    <div class="title">PotePup 四犬种纯黑豆豆眼 · 眼径实时缩放横向对比（?bg=checker 透明底）</div>
    <div class="sub">纯黑亮高光豆豆眼 · 零白眶 · 保持 3/4 透视近大远小 · 默认 1.28x</div>
  </div>
  <div class="grid">
    <div></div>
    <div class="col-head">原尺寸 1.0x<div class="col-sub">eyeScale = 1.00</div></div>
    <div class="col-head default">放大 1.28x（默认推荐）<div class="col-sub">eyeScale = 1.28</div></div>
    <div class="col-head">超大 1.45x<div class="col-sub">eyeScale = 1.45</div></div>
    ${compareCells.map(({ breed, rowImgs }) => `
      <div class="row-label">
        <div class="row-zh">${breed.zh}</div>
        <div class="row-en">${breed.en}</div>
      </div>
      ${rowImgs.map((im) => `
        <div class="cell ${im.scale === 1.28 ? "default" : ""}">
          <img src="${im.dataUrl}" />
          <span class="tag">${im.scale === 1.0 ? "1.0x 原眼径" : im.scale === 1.28 ? "1.28x 默认" : "1.45x 超大"}</span>
        </div>
      `).join("")}
    `).join("")}
  </div>
</body>
</html>`;

    await renderComposite(browser, compareHtml, 1180, path.join(OUT_DIR, "01-eye-size-compare.png"));
    console.log(`[OUT] Saved ${path.join(OUT_DIR, "01-eye-size-compare.png")}`);

    // =========================================================================
    // 3. Capture Composite 2: 02-big-eyes-typing-and-mouse.png (Default 1.28x)
    //    4 breeds x 3 dynamic extreme states:
    //    Col 1: Typing 2.5D chin-tuck lookdown (active key + bubbles)
    //    Col 2: Closed smile + Extreme Mouse (+1, +1) [right-down, tests nose/cheek]
    //    Col 3: Closed smile + Extreme Mouse (-1, -1) [left-up, tests Husky/Malamute dark brow mask]
    // =========================================================================
    const dynCells = [];
    {
      const ctx = await browser.newContext({ viewport: { width: 540, height: 472 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const errors = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
      page.on("pageerror", (e) => errors.push(String(e)));

      await page.goto(`${BASE_URL}/?bg=checker&clean=1`, { waitUntil: "load" });
      await waitDogReady(page);

      const fullCrop = { x: 20, y: 0, width: 480, height: 460 };

      for (const breed of BREEDS) {
        // State A: Typing 2.5D chin-tuck lookdown
        await page.evaluate((breedId) => {
          const b = window.PotePupBridge;
          const ctrl = window.PotePup.controller;
          b.setBreed(breedId);
          b.setOptions({ eyeScale: 1.28, showBubbles: true, showPeripherals: true, idleAutoPant: false });
          b.setDemoMode("live");
          b.setMouthMode("auto");
          ctrl.blinkProgress = -1;
          ctrl.blinkAmount = 0;
          ctrl.blinkTimer = 99;
          // Burst of typing so head tucks chin and looks down at keys
          b.onKeyDown("KeyA", "A");
          b.stepSimulation(5, 1 / 60);
          b.onKeyUp("KeyA");
          b.onKeyDown("KeyK", "K");
          b.stepSimulation(5, 1 / 60);
          b.onKeyUp("KeyK");
          b.onKeyDown("KeyD", "D");
          b.stepSimulation(5, 1 / 60);
          b.onKeyUp("KeyD");
          b.onKeyDown("KeyJ", "J");
          b.stepSimulation(14, 1 / 60);
        }, breed.id);
        await waitDogReady(page);
        const typingUrl = await captureClipDataUrl(page, fullCrop);

        // State B: Closed smile + Extreme Mouse (+1, +1) -> nose & right-cheek stress check
        await page.evaluate((breedId) => {
          const b = window.PotePupBridge;
          const ctrl = window.PotePup.controller;
          b.onKeyUp("KeyJ");
          b.setBreed(breedId);
          b.setOptions({ eyeScale: 1.28, showBubbles: false, showPeripherals: true, idleAutoPant: false });
          b.setMouthMode("smile");
          ctrl.blinkProgress = -1;
          ctrl.blinkAmount = 0;
          ctrl.blinkTimer = 99;
          ctrl.activeKeyFocus = null;
          ctrl.lastKeyPressMs = -99999;
          ctrl.rightHandMode = "mouse";
          b.onMouseMove(1.0, 1.0);
          b.stepSimulation(36, 1 / 60);
        }, breed.id);
        const mouseRDUrl = await captureClipDataUrl(page, fullCrop);

        // State C: Closed smile + Extreme Mouse (-1, -1) -> forehead mask & top-left stress check
        await page.evaluate((breedId) => {
          const b = window.PotePupBridge;
          const ctrl = window.PotePup.controller;
          b.setBreed(breedId);
          b.setOptions({ eyeScale: 1.28, showBubbles: false, showPeripherals: true, idleAutoPant: false });
          b.setMouthMode("smile");
          ctrl.blinkProgress = -1;
          ctrl.blinkAmount = 0;
          ctrl.blinkTimer = 99;
          ctrl.activeKeyFocus = null;
          ctrl.lastKeyPressMs = -99999;
          ctrl.rightHandMode = "mouse";
          b.onMouseMove(-1.0, -1.0);
          b.stepSimulation(36, 1 / 60);
        }, breed.id);
        const mouseLUUrl = await captureClipDataUrl(page, fullCrop);

        dynCells.push({ breed, typingUrl, mouseRDUrl, mouseLUUrl });
      }

      assert(errors.length === 0, `Dynamic capture errors: ${errors.join(" | ")}`);
      await ctx.close();
    }

    const dynHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px;
    background: #14171f;
    color: #f4efe8;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "SF Pro Text", sans-serif;
    padding: 20px 24px 24px;
  }
  .header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 14px;
  }
  .title { font-size: 20px; font-weight: 700; }
  .sub { font-size: 12.5px; color: #b7becd; }
  .grid {
    display: grid;
    grid-template-columns: 118px repeat(3, 1fr);
    gap: 10px;
    align-items: stretch;
  }
  .col-head {
    text-align: center;
    padding: 8px 10px;
    border-radius: 10px;
    background: #202533;
    font-size: 13.5px;
    font-weight: 700;
    border: 1px solid rgba(255,255,255,0.08);
  }
  .col-sub { font-size: 11px; font-weight: 500; opacity: 0.78; margin-top: 2px; }
  .row-label {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
    background: #1c202c;
    border: 1px solid rgba(255,255,255,0.08);
    border-radius: 12px;
    padding: 10px 8px;
  }
  .row-zh { font-size: 17px; font-weight: 700; }
  .row-en { font-size: 11px; color: #9ea7ba; margin-top: 3px; }
  .cell {
    position: relative;
    border-radius: 12px;
    overflow: hidden;
    border: 1.5px solid rgba(255,255,255,0.14);
    background: #e6e9f0;
  }
  .cell img {
    display: block;
    width: 100%;
    height: auto;
  }
  .tag {
    position: absolute;
    left: 8px;
    top: 8px;
    font-size: 11px;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(20, 23, 31, 0.80);
    color: #fff;
  }
</style>
</head>
<body>
  <div class="header">
    <div class="title">PotePup 默认 1.28x 大眼 · 动态极限帧安全边界验收（?bg=checker）</div>
    <div class="sub">验证打字 2.5D 收下巴低头盯键 + 极限鼠标追随（±1, ±1）：零撞鼻 · 零额纹穿帮 · 零翻白眼 · 零裁切</div>
  </div>
  <div class="grid">
    <div></div>
    <div class="col-head">打字 2.5D 收下巴低头盯键<div class="col-sub">eyeScale = 1.28 · 俯仰压缩与视差</div></div>
    <div class="col-head">闭嘴微笑 · 极限鼠标右下 (+1, +1)<div class="col-sub">检验鼻头与右颊边界零撞击</div></div>
    <div class="col-head">闭嘴微笑 · 极限鼠标左上 (-1, -1)<div class="col-sub">检验哈士奇/阿拉斯加额纹零穿帮</div></div>
    ${dynCells.map(({ breed, typingUrl, mouseRDUrl, mouseLUUrl }) => `
      <div class="row-label">
        <div class="row-zh">${breed.zh}</div>
        <div class="row-en">${breed.en}</div>
      </div>
      <div class="cell">
        <img src="${typingUrl}" />
        <span class="tag">打字低头 · 1.28x</span>
      </div>
      <div class="cell">
        <img src="${mouseRDUrl}" />
        <span class="tag">鼠标 (+1, +1) · 1.28x</span>
      </div>
      <div class="cell">
        <img src="${mouseLUUrl}" />
        <span class="tag">鼠标 (-1, -1) · 1.28x</span>
      </div>
    `).join("")}
  </div>
</body>
</html>`;

    await renderComposite(browser, dynHtml, 1280, path.join(OUT_DIR, "02-big-eyes-typing-and-mouse.png"));
    console.log(`[OUT] Saved ${path.join(OUT_DIR, "02-big-eyes-typing-and-mouse.png")}`);

    console.log("[ALL PASS] Eye-scale verification & composite screenshot suite completed successfully.");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
