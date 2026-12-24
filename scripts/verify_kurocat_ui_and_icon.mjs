#!/usr/bin/env node
/**
 * PotePup KuroCat-Style UI Upgrade & macOS Icon Assets Headless Verification Suite
 * Outputs 2 HD composite PNGs to /tmp/potepup-kurocat-ui-verify/:
 *  1. 01-kurocat-style-ui-wallpapers.png  (4 breeds x Light/Dark macOS wallpapers in ?native=1 transparent overlay mode)
 *  2. 02-app-icon-and-web-ui.png          (1024px App Icon @ 512/128/64/32/16px light+dark Dock, Menu Bar SVG light+dark, upgraded warm-cream Web UI)
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pw = require("/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core");

const ROOT = path.resolve(__dirname, "..");
const RENDERER_DIR = path.join(ROOT, "app/renderer");
const BASE_URL = "http://127.0.0.1:18765";
const FILE_NATIVE_URL = `file://${path.join(RENDERER_DIR, "index.html")}?native=1`;
const OUT_DIR = "/tmp/potepup-kurocat-ui-verify";
const APP_ICON_PATH = path.join(RENDERER_DIR, "assets/potepup-app-icon-1024.png");
const MENUBAR_SVG_PATH = path.join(RENDERER_DIR, "assets/menubar-icon.svg");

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

function checkHttp200(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on("error", reject);
  });
}

function inspectPngHeader(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 8).toString("hex");
  assert(sig === "89504e470d0a1a0a", `Invalid PNG signature in ${filePath}`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf.readUInt8(24);
  const colorType = buf.readUInt8(25); // 6 = RGBA
  return { width, height, bitDepth, colorType, bytes: buf.length };
}

function scanCopyrightKeywords(dir) {
  const forbidden = ["source" + "_original", "dog" + "_svg", "dog" + "_assets", "8906" + "294", "png" + "tree", "588" + "ku"];
  const textExts = new Set([".html", ".css", ".js", ".mjs", ".svg", ".json", ".py", ".md", ".txt"]);
  const hits = [];

  function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      if (entry.name === "__pycache__" || entry.name === ".DS_Store") continue;
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        const rel = path.relative(dir, full);
        for (const kw of forbidden) {
          if (rel.toLowerCase().includes(kw)) {
            hits.push(`${rel} (filename matches ${kw})`);
          }
        }
        if (textExts.has(ext)) {
          const content = fs.readFileSync(full, "utf8").toLowerCase();
          for (const kw of forbidden) {
            if (content.includes(kw)) {
              hits.push(`${rel} (content matches ${kw})`);
            }
          }
        }
      }
    }
  }
  walk(dir);
  return hits;
}

async function waitDogReady(page) {
  await page.waitForFunction(() => Boolean(window.PotePupBridge && window.PotePupBridge.getState().ready));
  await page.waitForFunction(() => {
    const eng = window.PotePup && window.PotePup.engine;
    if (!eng || !eng.preset || !eng.coreCache) return false;
    const c = eng.coreCache[eng.preset.id];
    return Boolean(c && c.core && c.core.complete && c.core.naturalWidth > 0 && c.activeQuads);
  });
}

async function renderComposite(browser, html, width, outPath) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll("img"));
    await Promise.all(imgs.map((img) => img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; })));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  const totalH = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
  await page.setViewportSize({ width, height: totalH });
  await page.screenshot({ path: outPath, type: "png", fullPage: true });
  await ctx.close();
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1. Static asset & copyright checks
  const httpStatus = await checkHttp200(`${BASE_URL}/`);
  assert(httpStatus === 200, `Expected HTTP 200 from ${BASE_URL}/, got ${httpStatus}`);
  console.log(`[PASS] HTTP ${httpStatus} at ${BASE_URL}/`);

  const iconMeta = inspectPngHeader(APP_ICON_PATH);
  assert(iconMeta.width === 1024 && iconMeta.height === 1024, `App icon must be 1024x1024, got ${iconMeta.width}x${iconMeta.height}`);
  assert(iconMeta.colorType === 6, `App icon must be RGBA (colorType 6), got ${iconMeta.colorType}`);
  console.log(`[PASS] potepup-app-icon-1024.png verified: ${iconMeta.width}x${iconMeta.height} RGBA (${iconMeta.bytes} bytes)`);

  const menubarSvg = fs.readFileSync(MENUBAR_SVG_PATH, "utf8");
  assert(menubarSvg.includes('viewBox="0 0 22 22"'), "menubar-icon.svg must have viewBox='0 0 22 22'");
  assert(menubarSvg.includes("#000000"), "menubar-icon.svg must use pure #000000 monochrome fill");
  console.log(`[PASS] menubar-icon.svg verified: viewBox 0 0 22 22, monochrome #000000`);

  const copyrightHits = scanCopyrightKeywords(RENDERER_DIR);
  assert(copyrightHits.length === 0, `Copyright keyword hits in app/renderer/: ${copyrightHits.join("; ")}`);
  console.log(`[PASS] Copyright keyword scan in app/renderer/: 0 hits`);

  const executablePath = findChrome();
  const browser = await pw.chromium.launch({ headless: true, executablePath });

  try {
    // 2. Verify http://127.0.0.1:18765/ (default warm cream web UI) + ?bg=checker + ?eyeScale=
    let webWarmShot = "";
    let webCheckerShot = "";
    {
      const ctx = await browser.newContext({ viewport: { width: 960, height: 740 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const errors = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
      page.on("pageerror", (e) => errors.push(`pageerror: ${String(e)}`));

      await page.goto(`${BASE_URL}/`, { waitUntil: "load" });
      await waitDogReady(page);
      await page.evaluate(() => {
        window.PotePupBridge.setBreed("golden");
        window.PotePupBridge.setMouthMode("smile");
        window.PotePupBridge.onKeyDown("KeyP", "P");
        window.PotePupBridge.stepSimulation(6, 1 / 60);
        window.PotePupBridge.onKeyDown("Space", "Space");
        window.PotePupBridge.stepSimulation(6, 1 / 60);
        window.PotePupBridge.onKeyDown("MetaLeft", "⌘");
        window.PotePupBridge.stepSimulation(6, 1 / 60);
        window.PotePupBridge.onKeyDown("KeyK", "K");
        window.PotePupBridge.stepSimulation(8, 1 / 60);
      });

      const defaultCheck = await page.evaluate(() => {
        const st = window.PotePupBridge.getState();
        const hud = document.getElementById("preview-hud");
        const stage = document.getElementById("pet-scale-box");
        const hudRect = hud.getBoundingClientRect();
        const stageRect = stage.getBoundingClientRect();
        return {
          eyeScale: st.eyeScale,
          optEyeScale: st.options.eyeScale,
          eyesObjScale: st.eyes.scale,
          hudVisible: getComputedStyle(hud).display !== "none",
          hudOverlapStage: stageRect.bottom > hudRect.top + 6,
          hudHeight: Math.round(hudRect.height),
          hudWidth: Math.round(hudRect.width)
        };
      });

      assert(Math.abs(defaultCheck.eyeScale - 1.28) < 1e-4, `Default eyeScale expected 1.28, got ${defaultCheck.eyeScale}`);
      assert(Math.abs(defaultCheck.optEyeScale - 1.28) < 1e-4, `Default options.eyeScale expected 1.28, got ${defaultCheck.optEyeScale}`);
      assert(Math.abs(defaultCheck.eyesObjScale - 1.28) < 1e-4, `Default eyes.scale expected 1.28, got ${defaultCheck.eyesObjScale}`);
      assert(defaultCheck.hudVisible, "HUD must be visible in default browser mode");
      assert(!defaultCheck.hudOverlapStage, "HUD must not overlap pet stage");
      console.log(`[PASS] Default Web UI (warm cream): eyeScale=1.28, HUD=${defaultCheck.hudWidth}x${defaultCheck.hudHeight}px, zero overlap`);

      const warmBuf = await page.screenshot({ type: "png" });
      webWarmShot = `data:image/png;base64,${warmBuf.toString("base64")}`;

      // Check ?bg=checker & eyeScale toggles
      await page.goto(`${BASE_URL}/?bg=checker`, { waitUntil: "load" });
      await waitDogReady(page);
      await page.evaluate(() => {
        window.PotePupBridge.setBreed("samoyed");
        window.PotePupBridge.setOptions({ eyeScale: 1.45 });
        window.PotePupBridge.setOptions({ eyeScale: 1.28 });
      });
      await page.waitForTimeout(260);
      await page.evaluate(() => {
        window.PotePup.peripherals.clearBubbles();
        window.PotePupBridge.onKeyDown("KeyA", "A");
        window.PotePupBridge.stepSimulation(5, 1 / 60);
        window.PotePupBridge.onKeyDown("Enter", "⏎");
        window.PotePupBridge.stepSimulation(5, 1 / 60);
        window.PotePupBridge.onKeyDown("ShiftLeft", "⇧");
        window.PotePupBridge.stepSimulation(5, 1 / 60);
        window.PotePupBridge.onKeyDown("Backspace", "⌫");
        window.PotePupBridge.stepSimulation(8, 1 / 60);
      });
      const checkerBuf = await page.screenshot({ type: "png" });
      webCheckerShot = `data:image/png;base64,${checkerBuf.toString("base64")}`;

      // Verify ?eyeScale=1.0 query parameter compatibility
      await page.goto(`${BASE_URL}/?eyeScale=1.0&native=1`, { waitUntil: "load" });
      await waitDogReady(page);
      const qEye = await page.evaluate(() => window.PotePupBridge.getState().eyeScale);
      assert(Math.abs(qEye - 1.0) < 1e-4, `?eyeScale=1.0 should set eyeScale=1.0, got ${qEye}`);

      assert(errors.length === 0, `Errors on HTTP renderer pages: ${errors.join(" | ")}`);
      console.log(`[PASS] HTTP pages (/, /?bg=checker, /?eyeScale=1.0&native=1): 0 console errors / 0 pageerrors`);
      await ctx.close();
    }

    // 3. Verify file://...?native=1 strict transparent overlay mode, 24-slot pool, zero edge clipping & capture 4 breeds!
    const breedOverlayDataUrls = {};
    {
      const ctx = await browser.newContext({ viewport: { width: 540, height: 472 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const errors = [];
      page.on("console", (m) => { if (m.type() === "error") errors.push(`console.error: ${m.text()}`); });
      page.on("pageerror", (e) => errors.push(`pageerror: ${String(e)}`));

      await page.goto(FILE_NATIVE_URL, { waitUntil: "load" });
      await waitDogReady(page);

      const nativeAudit = await page.evaluate(() => {
        const bodyStyle = getComputedStyle(document.body);
        const htmlStyle = getComputedStyle(document.documentElement);
        const hud = document.getElementById("preview-hud");
        const hudStyle = getComputedStyle(hud);
        const st = window.PotePupBridge.getState();
        return {
          dataNative: document.body.getAttribute("data-native"),
          bodyBg: bodyStyle.backgroundColor,
          overflow: bodyStyle.overflow,
          htmlOverflow: htmlStyle.overflow,
          userSelect: bodyStyle.userSelect || bodyStyle.webkitUserSelect,
          hudDisplay: hudStyle.display,
          noScrollX: document.documentElement.scrollWidth <= window.innerWidth,
          noScrollY: document.documentElement.scrollHeight <= window.innerHeight,
          eyeScale: st.eyeScale
        };
      });

      assert(nativeAudit.dataNative === "1", `Expected data-native=1, got ${nativeAudit.dataNative}`);
      assert(nativeAudit.bodyBg === "rgba(0, 0, 0, 0)", `Expected transparent body bg, got ${nativeAudit.bodyBg}`);
      assert(nativeAudit.hudDisplay === "none", `HUD must be hidden in ?native=1, got ${nativeAudit.hudDisplay}`);
      assert(nativeAudit.overflow === "hidden" && nativeAudit.htmlOverflow === "hidden", "Overflow must be hidden");
      assert(nativeAudit.userSelect === "none", `user-select must be none, got ${nativeAudit.userSelect}`);
      assert(nativeAudit.noScrollX && nativeAudit.noScrollY, "Zero scrollbars required in ?native=1");
      assert(Math.abs(nativeAudit.eyeScale - 1.28) < 1e-4, `Native default eyeScale must be 1.28, got ${nativeAudit.eyeScale}`);
      console.log(`[PASS] file://...?native=1 hardening verified: transparent bg, HUD hidden, 0 scrollbars, user-select:none, eyeScale=1.28`);

      // Stress-test 24-slot bubble pool (36 rapid keypresses -> <= 24 DOM nodes, zero edge clipping!)
      const poolAudit = await page.evaluate(() => {
        const keys = [
          ["KeyA", "A"], ["KeyS", "S"], ["Space", "Space"], ["MetaLeft", "⌘"],
          ["KeyD", "D"], ["Enter", "⏎"], ["ShiftLeft", "⇧"], ["Backspace", "⌫"],
          ["KeyF", "F"], ["KeyJ", "J"], ["Tab", "Tab"], ["Escape", "Esc"]
        ];
        for (let i = 0; i < 36; i++) {
          const [code, label] = keys[i % keys.length];
          window.PotePupBridge.onKeyDown(code, label);
          window.PotePupBridge.stepSimulation(2, 1 / 60);
          window.PotePupBridge.onKeyUp(code);
        }
        const layer = document.getElementById("layer-keycap-bubbles");
        const pool = window.PotePup.peripherals.bubblePool;
        const activeBubbles = pool.filter((b) => b.active);
        const outOfBounds = activeBubbles.filter((b) => {
          const hw = (b.w || 26) * 0.5;
          return (b.x - hw) < 2 || (b.x + hw) > 538 || (b.y - 14) < 2 || (b.y + 14) > 470;
        });
        return {
          domNodes: layer.children.length,
          activeCount: activeBubbles.length,
          outOfBoundsCount: outOfBounds.length
        };
      });
      assert(poolAudit.domNodes === 24, `Bubble pool DOM count must stay strictly 24, got ${poolAudit.domNodes}`);
      assert(poolAudit.outOfBoundsCount === 0, `Bubbles clipped outside stage: ${poolAudit.outOfBoundsCount}`);
      console.log(`[PASS] 24-slot keycap bubble pool stress test: domNodes=${poolAudit.domNodes}, active=${poolAudit.activeCount}, outOfBounds=0`);

      // Capture each of the 4 breeds in ?native=1 transparent overlay mode with multi-tier KuroCat bubbles
      const breedKeySequences = {
        golden:   [["KeyP", "P"], ["Space", "Space"], ["MetaLeft", "⌘"], ["KeyK", "K"]],
        samoyed:  [["KeyS", "S"], ["Enter", "⏎"], ["ShiftLeft", "⇧"], ["KeyM", "M"]],
        husky:    [["KeyH", "H"], ["Backspace", "⌫"], ["Escape", "Esc"], ["KeyA", "A"]],
        malamute: [["KeyW", "W"], ["Space", "Space"], ["Tab", "Tab"], ["MOUSE_LEFT", "LMB"]]
      };

      for (const b of BREEDS) {
        await page.evaluate((bid) => {
          window.PotePup.peripherals.clearBubbles();
          window.PotePupBridge.setBreed(bid);
          window.PotePupBridge.setOptions({ eyeScale: 1.28, showBubbles: true, showPeripherals: true });
          window.PotePupBridge.setMouthMode(bid === "golden" || bid === "samoyed" ? "smile" : "pant");
          window.PotePup.controller.blinkTimer = 6.0;
          window.PotePup.controller.blinkProgress = -1;
          window.PotePup.controller.blinkAmount = 0;
          window.PotePupBridge.stepSimulation(18, 1 / 60);
        }, b.id);
        await waitDogReady(page);

        const seq = breedKeySequences[b.id];
        await page.evaluate((events) => {
          for (const [code, label] of events) {
            if (code === "MOUSE_LEFT") {
              window.PotePupBridge.onMouseMove(0.65, -0.15);
              window.PotePupBridge.onMouseDown("left");
              window.PotePupBridge.stepSimulation(5, 1 / 60);
              window.PotePupBridge.onMouseUp("left");
            } else {
              window.PotePupBridge.onKeyDown(code, label);
              window.PotePupBridge.stepSimulation(6, 1 / 60);
              window.PotePupBridge.onKeyUp(code);
            }
          }
          window.PotePupBridge.stepSimulation(5, 1 / 60);
        }, seq);

        const buf = await page.screenshot({ type: "png", omitBackground: true });
        breedOverlayDataUrls[b.id] = `data:image/png;base64,${buf.toString("base64")}`;

        // Verify zero opaque pixel clipping on the 4 outer 1px borders of the 540x472 native frame
        const borderOpaque = await page.evaluate(async (dataUrl) => {
          const img = new Image();
          await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = dataUrl; });
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const g = c.getContext("2d");
          g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data;
          let edgeHits = 0;
          for (let x = 0; x < c.width; x++) {
            if (d[(0 * c.width + x) * 4 + 3] > 20) edgeHits++;
            if (d[((c.height - 1) * c.width + x) * 4 + 3] > 20) edgeHits++;
          }
          for (let y = 0; y < c.height; y++) {
            if (d[(y * c.width + 0) * 4 + 3] > 20) edgeHits++;
            if (d[(y * c.width + (c.width - 1)) * 4 + 3] > 20) edgeHits++;
          }
          return { edgeHits, w: c.width, h: c.height };
        }, breedOverlayDataUrls[b.id]);

        assert(borderOpaque.edgeHits === 0, `Breed ${b.id} clipped at 540x472 stage border (${borderOpaque.edgeHits} opaque edge px)`);
        console.log(`[PASS] ${b.id} (?native=1): zero border clipping (${borderOpaque.w}x${borderOpaque.h}, edgeHits=0)`);
      }

      assert(errors.length === 0, `Errors on file://...?native=1: ${errors.join(" | ")}`);
      console.log(`[PASS] file://...?native=1: 0 console errors / 0 pageerrors`);
      await ctx.close();
    }

    // 4. Composite Image 1: 01-kurocat-style-ui-wallpapers.png (4 breeds x Light & Dark macOS Wallpapers)
    {
      const cardHtml = (breed, theme) => `
        <div class="wp-card wp-${theme}">
          <div class="wp-tag">${breed.zh} · ${breed.en} <span>${theme === "light" ? "浅色壁纸 · ?native=1" : "深色壁纸 · ?native=1"}</span></div>
          <div class="stage-box">
            <img src="${breedOverlayDataUrls[breed.id]}" alt="${breed.en} on ${theme} wallpaper" />
          </div>
        </div>
      `;

      const html1 = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
    background: #F6F0E6;
    color: #2E2118;
    padding: 22px 24px 26px;
    width: 1480px;
  }
  .banner {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 16px;
  }
  .banner h1 { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
  .banner p { font-size: 12.5px; color: #746050; }
  .section-title {
    font-size: 13px;
    font-weight: 700;
    color: #6B5544;
    margin: 12px 0 8px;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 14px;
  }
  .wp-card {
    border-radius: 18px;
    overflow: hidden;
    position: relative;
    border: 1px solid rgba(58, 42, 28, 0.14);
    box-shadow: 0 8px 22px rgba(48, 34, 22, 0.10);
  }
  .wp-light {
    background:
      radial-gradient(circle at 22% 18%, rgba(255, 250, 236, 0.92) 0%, transparent 48%),
      radial-gradient(circle at 82% 76%, rgba(186, 220, 250, 0.72) 0%, transparent 56%),
      linear-gradient(145deg, #FBF4E9 0%, #E8F1FA 52%, #D7E7F7 100%);
  }
  .wp-dark {
    background:
      radial-gradient(circle at 24% 22%, rgba(88, 72, 138, 0.52) 0%, transparent 50%),
      radial-gradient(circle at 78% 76%, rgba(36, 78, 128, 0.56) 0%, transparent 56%),
      linear-gradient(145deg, #171B2B 0%, #1C2338 52%, #131826 100%);
    border-color: rgba(255, 255, 255, 0.14);
  }
  .wp-tag {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px 2px;
    font-size: 11.5px;
    font-weight: 700;
  }
  .wp-light .wp-tag {
    color: #35271C;
  }
  .wp-dark .wp-tag {
    color: #F4EFE6;
  }
  .wp-tag span {
    font-size: 10.5px;
    font-weight: 500;
    opacity: 0.72;
  }
  .stage-box {
    width: 100%;
    aspect-ratio: 540 / 472;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 6px 6px;
  }
  .stage-box img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }
</style>
</head>
<body>
  <div class="banner">
    <h1>PotePup · KuroCat 质感升级验收（?native=1 纯透明浮窗 × 深浅 macOS 壁纸）</h1>
    <p>默认 1.28x 大眼 · 3 层立体键帽气泡（暖象牙/蜂蜜琥珀/暖卡其）· 柔和落地微阴影 · 零 UI 泄漏 / 零边缘裁切</p>
  </div>

  <div class="section-title">☀️ macOS 浅色壁纸叠加效果（4 犬种 ?native=1 纯透明浮窗）</div>
  <div class="grid">
    ${BREEDS.map((b) => cardHtml(b, "light")).join("")}
  </div>

  <div class="section-title" style="margin-top: 18px;">🌙 macOS 深色壁纸叠加效果（4 犬种 ?native=1 纯透明浮窗）</div>
  <div class="grid">
    ${BREEDS.map((b) => cardHtml(b, "dark")).join("")}
  </div>
</body>
</html>`;

      const out1 = path.join(OUT_DIR, "01-kurocat-style-ui-wallpapers.png");
      await renderComposite(browser, html1, 1480, out1);
      console.log(`[SAVED] ${out1}`);
    }

    // 5. Composite Image 2: 02-app-icon-and-web-ui.png (App Icon multi-size + MenuBar SVG light/dark + Web Playable UI)
    {
      const iconDataUri = `data:image/png;base64,${fs.readFileSync(APP_ICON_PATH).toString("base64")}`;
      const menuSvgDataUri = `data:image/svg+xml;base64,${Buffer.from(menubarSvg, "utf8").toString("base64")}`;

      const sizes = [128, 64, 32, 16];
      const dockRow = (theme) => `
        <div class="dock-box dock-${theme}">
          <div class="dock-label">${theme === "light" ? "macOS 浅色 Dock / Finder 多尺寸" : "macOS 深色 Dock 多尺寸"}</div>
          <div class="dock-icons">
            ${sizes.map((sz) => `
              <div class="sz-item">
                <div class="sz-frame" style="width:${sz}px;height:${sz}px;">
                  <img src="${iconDataUri}" width="${sz}" height="${sz}" alt="icon ${sz}px" />
                </div>
                <span>${sz}px</span>
              </div>
            `).join("")}
          </div>
        </div>
      `;

      const html2 = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
    background: #F6F0E6;
    color: #2E2118;
    padding: 22px 24px 26px;
    width: 1480px;
  }
  .banner {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 16px;
  }
  .banner h1 { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
  .banner p { font-size: 12.5px; color: #746050; }
  .top-grid {
    display: grid;
    grid-template-columns: 330px 1fr;
    gap: 16px;
    margin-bottom: 18px;
  }
  .card {
    background: #FFFCF7;
    border: 1px solid #E2D4C0;
    border-radius: 18px;
    padding: 16px;
    box-shadow: 0 8px 22px rgba(74, 52, 36, 0.07);
  }
  .card-title {
    font-size: 12.5px;
    font-weight: 700;
    color: #6B5544;
    margin-bottom: 12px;
  }
  .hero-icon-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
  .hero-icon-checker {
    width: 264px;
    height: 264px;
    border-radius: 20px;
    display: grid;
    place-items: center;
    background-color: #EBEEF4;
    background-image:
      linear-gradient(45deg, #D8DEE9 25%, transparent 25%),
      linear-gradient(-45deg, #D8DEE9 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #D8DEE9 75%),
      linear-gradient(-45deg, transparent 75%, #D8DEE9 75%);
    background-size: 16px 16px;
    background-position: 0 0, 0 8px, 8px -8px, -8px 0;
    border: 1px solid rgba(58, 42, 28, 0.08);
  }
  .hero-icon-checker img {
    width: 244px;
    height: 244px;
    display: block;
  }
  .meta-pill {
    font-size: 11px;
    font-family: ui-monospace, Menlo, monospace;
    background: #F4EAE0;
    color: #6A523F;
    padding: 3px 10px;
    border-radius: 999px;
  }
  .right-stack {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .dock-row-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .dock-box {
    border-radius: 14px;
    padding: 12px 16px 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .dock-light {
    background: linear-gradient(180deg, #F3F6FA 0%, #E5ECF5 100%);
    border: 1px solid rgba(40, 50, 68, 0.12);
    color: #2B303A;
  }
  .dock-dark {
    background: linear-gradient(180deg, #252A38 0%, #191D28 100%);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: #EAEEF6;
  }
  .dock-label { font-size: 11.5px; font-weight: 600; opacity: 0.85; }
  .dock-icons {
    display: flex;
    align-items: flex-end;
    justify-content: space-around;
    gap: 12px;
    min-height: 144px;
    padding: 8px 10px;
    border-radius: 14px;
  }
  .dock-light .dock-icons {
    background: rgba(255, 255, 255, 0.56);
    border: 1px solid rgba(255, 255, 255, 0.8);
  }
  .dock-dark .dock-icons {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.12);
  }
  .sz-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .sz-item span {
    font-size: 11px;
    font-family: ui-monospace, Menlo, monospace;
    opacity: 0.78;
  }
  .sz-frame img { display: block; }
  .menubar-grid {
    display: grid;
    grid-template-columns: 1fr 1fr auto;
    gap: 12px;
    align-items: stretch;
  }
  .mb-sim {
    border-radius: 12px;
    padding: 10px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    justify-content: center;
  }
  .mb-light {
    background: linear-gradient(180deg, #EAF0F7 0%, #DCE5F0 100%);
    border: 1px solid rgba(40, 52, 70, 0.14);
    color: #1D1D1F;
  }
  .mb-dark {
    background: linear-gradient(180deg, #252A36 0%, #1B1F2A 100%);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: #F5F5F7;
  }
  .mb-bar {
    height: 26px;
    border-radius: 7px;
    padding: 0 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    font-weight: 600;
  }
  .mb-light .mb-bar {
    background: rgba(255, 255, 255, 0.78);
    box-shadow: 0 1px 3px rgba(0,0,0,0.08);
  }
  .mb-dark .mb-bar {
    background: rgba(15, 18, 26, 0.78);
    box-shadow: 0 1px 4px rgba(0,0,0,0.35);
  }
  .mb-right {
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }
  .mb-icon-18 {
    width: 18px;
    height: 18px;
    display: block;
  }
  .mb-dark .mb-icon-18 {
    filter: invert(1);
  }
  .mb-zoom-box {
    background: #F4ECE1;
    border: 1px solid #E2D4C0;
    border-radius: 12px;
    padding: 8px 14px;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .mb-zoom-box img {
    width: 44px;
    height: 44px;
    display: block;
  }
  .mb-zoom-meta {
    font-size: 11px;
    line-height: 1.45;
    color: #5D4A3A;
  }
  .web-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }
  .web-shot-frame {
    border-radius: 14px;
    overflow: hidden;
    border: 1px solid rgba(58, 42, 28, 0.14);
    box-shadow: 0 6px 18px rgba(48, 34, 22, 0.08);
  }
  .web-shot-frame img {
    width: 100%;
    height: auto;
    display: block;
  }
</style>
</head>
<body>
  <div class="banner">
    <h1>PotePup · 专属 macOS App Icon (1024×1024)、状态栏单色图标与极简暖奶油网页 UI 验收</h1>
    <p>基于定稿 1.28x 原创金毛高保真合成 · Big Sur / Sequoia 连续圆角规范 · KuroCat 极简暖奶油磨砂控制栏</p>
  </div>

  <div class="top-grid">
    <div class="card hero-icon-wrap">
      <div class="card-title" style="margin-bottom: 2px;">App Icon 原图（512px 等比预览）</div>
      <div class="hero-icon-checker">
        <img src="${iconDataUri}" alt="PotePup 1024px App Icon" />
      </div>
      <div class="meta-pill">potepup-app-icon-1024.png · 1024×1024 RGBA</div>
    </div>

    <div class="card right-stack">
      <div class="dock-row-grid">
        ${dockRow("light")}
        ${dockRow("dark")}
      </div>

      <div class="menubar-grid">
        <div class="mb-sim mb-light">
          <div class="dock-label">macOS 浅色菜单栏（18×18pt Template）</div>
          <div class="mb-bar">
            <span> &nbsp;Finder &nbsp;文件 &nbsp;编辑</span>
            <span class="mb-right">
              <img class="mb-icon-18" src="${menuSvgDataUri}" alt="MenuBar Light" />
              <span>Wi-Fi</span>
              <span>周六 00:58</span>
            </span>
          </div>
        </div>

        <div class="mb-sim mb-dark">
          <div class="dock-label">macOS 深色菜单栏（18×18pt Template 反色）</div>
          <div class="mb-bar">
            <span> &nbsp;Finder &nbsp;文件 &nbsp;编辑</span>
            <span class="mb-right">
              <img class="mb-icon-18" src="${menuSvgDataUri}" alt="MenuBar Dark" />
              <span>Wi-Fi</span>
              <span>周六 00:58</span>
            </span>
          </div>
        </div>

        <div class="mb-zoom-box">
          <img src="${menuSvgDataUri}" alt="MenuBar Zoom" />
          <div class="mb-zoom-meta">
            <strong>menubar-icon.svg</strong><br/>
            viewBox 0 0 22 22<br/>
            纯黑 #000000 垂耳小狗剪影
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="card">
    <div class="card-title">优化后网页试玩界面（左：默认暖奶油底 http://127.0.0.1:18765/ · 右：棋盘格底 http://127.0.0.1:18765/?bg=checker）</div>
    <div class="web-grid">
      <div class="web-shot-frame">
        <img src="${webWarmShot}" alt="Web UI Warm Default" />
      </div>
      <div class="web-shot-frame">
        <img src="${webCheckerShot}" alt="Web UI Checker Mode" />
      </div>
    </div>
  </div>
</body>
</html>`;

      const out2 = path.join(OUT_DIR, "02-app-icon-and-web-ui.png");
      await renderComposite(browser, html2, 1480, out2);
      console.log(`[SAVED] ${out2}`);
    }

    console.log("\nALL VERIFICATION CHECKS PASSED!");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
