#!/usr/bin/env node
/**
 * PotePup V1 Renderer Automated Verification & High-Res Screenshot Generator
 * Tests both file:// (with mocked WKWebView ready handshake) and http:// modes,
 * validates 6-block breed schema, bridge methods, paw-to-key accuracy, transparency,
 * and outputs 11 high-resolution inspection screenshots to /tmp/potepup-app-renderer-verify/.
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
const OUT_DIR = "/tmp/potepup-app-renderer-verify";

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
        const txt = fs.readFileSync(full, "utf8").toLowerCase();
        for (const word of forbidden) {
          if (txt.includes(word)) {
            hits.push({ file: rel, word });
          }
        }
      }
    }
  }
  walk(dir);
  return { totalBytes, files, hits };
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1) Static hygiene & copyright isolation audit
  const hygiene = auditHygiene(RENDERER_DIR);
  console.log(`[Audit] app/renderer/ files: ${hygiene.files.length}, total size: ${(hygiene.totalBytes / 1024).toFixed(1)} KB`);
  assert(hygiene.hits.length === 0, `Forbidden strings found: ${JSON.stringify(hygiene.hits)}`);
  console.log("[Audit] Zero forbidden reference strings found.");

  const { server, url: httpBase } = await startStaticServer(RENDERER_DIR);
  const executablePath = findChrome();
  const browser = await pw.chromium.launch({
    headless: true,
    executablePath,
    args: ["--allow-file-access-from-files", "--disable-web-security"]
  });

  try {
    // 2) Test file:// mode + ?native=1 + WKWebView ready handshake + all bridge APIs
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

      const fileCheck = await page.evaluate(() => {
        const readyMsgs = window.__MOCK_NATIVE_MESSAGES__;
        const bodyBg = getComputedStyle(document.body).backgroundColor;
        const hudHidden = getComputedStyle(document.getElementById("preview-hud")).display === "none";

        // Validate 6-block breed schema
        const schemaKeys = ["sizeClass", "proportions", "anchors", "components", "palette", "physics"];
        const breeds = window.PotePup.BREEDS;
        const schemaOk = ["golden", "samoyed", "husky", "malamute"].every((id) =>
          breeds[id] && schemaKeys.every((k) => Boolean(breeds[id][k]))
        );

        // Test all 7 frozen bridge methods + getState()
        const b = window.PotePupBridge;
        b.onMouseMove(0.65, -0.35);
        b.stepSimulation(18, 1 / 60);
        const stMouse = b.getState();

        b.onMouseDown(2);
        b.stepSimulation(4, 1 / 60);
        const stRightDown = b.getState();
        b.onMouseUp("right");

        b.onKeyDown("KeyJ", "J");
        b.stepSimulation(8, 1 / 60);
        const stKeyDown = b.getState();
        b.onKeyUp("KeyJ");

        b.setBreed("husky");
        const stBreed = b.getState();

        // Partial setOptions merge
        b.setOptions({ showBubbles: false, scale: 1.15, clickThrough: true, idleAutoPant: false, showPeripherals: false, soundEnabled: true, reducedMotion: true });
        const stOpts1 = b.getState();
        b.setOptions({ showPeripherals: true, showBubbles: true, scale: 1.0 });
        const stOpts2 = b.getState();

        // Out-of-range clamp resilience
        b.onMouseMove(9.9, -9.9);
        const stClamp = b.getState();

        return {
          readyMsgs,
          bodyBg,
          hudHidden,
          schemaOk,
          stMouse,
          stRightDown,
          stKeyDown,
          stBreed,
          stOpts1,
          stOpts2,
          stClamp
        };
      });

      assert(errors.length === 0, `file:// errors: ${errors.join("; ")}`);
      assert(fileCheck.readyMsgs.length === 1, `Expected 1 ready message, got ${fileCheck.readyMsgs.length}`);
      assert(fileCheck.readyMsgs[0].type === "ready" && fileCheck.readyMsgs[0].version === "1.0", "Invalid ready handshake payload");
      assert(JSON.stringify(fileCheck.readyMsgs[0].breeds) === JSON.stringify(["golden", "samoyed", "husky", "malamute"]), "Invalid breeds list in ready handshake");
      assert(fileCheck.hudHidden, "Preview HUD must be hidden in ?native=1 mode");
      assert(fileCheck.bodyBg === "rgba(0, 0, 0, 0)", `Expected transparent body bg, got ${fileCheck.bodyBg}`);
      assert(fileCheck.schemaOk, "6-block breed schema incomplete");
      assert(fileCheck.stMouse.mouse.nx === 0.65 && fileCheck.stMouse.mouse.ny === -0.35, "onMouseMove [-1,+1] failed");
      assert(fileCheck.stRightDown.pressedMouseButtons.includes("right") && fileCheck.stRightDown.rightHandMode === "mouse", "onMouseDown(2) failed");
      assert(fileCheck.stKeyDown.pressedKeys.includes("KeyJ") && fileCheck.stKeyDown.rightHandMode === "keyboard", "onKeyDown/rightHandMode failed");
      assert(fileCheck.stBreed.breed === "husky", "setBreed('husky') failed");
      assert(fileCheck.stOpts1.options.showBubbles === false && fileCheck.stOpts1.options.clickThrough === true && fileCheck.stOpts1.options.reducedMotion === true, "setOptions merge 1 failed");
      assert(fileCheck.stOpts2.options.showPeripherals === true && fileCheck.stOpts2.options.clickThrough === true && fileCheck.stOpts2.options.reducedMotion === true, "setOptions incremental preservation failed");
      assert(fileCheck.stClamp.mouse.nx === 1 && fileCheck.stClamp.mouse.ny === -1, "onMouseMove [-1,+1] clamp failed");

      console.log("[file:// + ?native=1] PASS (0 console/page errors, ready handshake verified, all 7 bridge methods & 6-block schema verified).");
      await ctx.close();
    }

    // 3) Test http:// mode + paw-to-key landing precision + capture 8 per-breed shots + 2x2 comparisons + preview HUD
    const ctx = await browser.newContext({ viewport: { width: 540, height: 472 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const httpErrors = [];
    page.on("console", (m) => { if (m.type() === "error") httpErrors.push(m.text()); });
    page.on("pageerror", (e) => httpErrors.push(String(e)));

    await page.goto(`${httpBase}/index.html?bg=dark`, { waitUntil: "load" });
    await page.waitForFunction(() => Boolean(window.PotePupBridge && window.PotePupBridge.getState().ready));

    // Verify paw landing accuracy on 7 canonical keys across all 4 breeds
    const precisionReport = await page.evaluate(() => {
      const b = window.PotePupBridge;
      const keys = ["KeyQ", "KeyF", "Space", "KeyJ", "KeyP", "Enter", "Backspace"];
      const coords = b.getKeyCoords();
      const maxErr = {};
      for (const breed of ["golden", "samoyed", "husky", "malamute"]) {
        b.setBreed(breed);
        let worst = 0;
        for (const k of keys) {
          b.onKeyDown(k);
          b.stepSimulation(8, 1 / 60); // arcT=1 (~133ms), paw squarely on keycap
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
    console.log("[Precision] Max stage-space paw-to-key error (px):", precisionReport);
    for (const [br, err] of Object.entries(precisionReport)) {
      assert(err <= 3.0, `Paw precision error too high for ${br}: ${err}px`);
    }

    // Helper to capture clean dark-bg breed state shots
    const breedShots = [
      { id: "golden", smileFile: "01_dark_golden_smile_mouse.png", typeFile: "02_dark_golden_typing_25d.png", keys: ["KeyW", "KeyA", "KeyP", "KeyF"], lookX: 0.72, lookY: -0.22 },
      { id: "samoyed", smileFile: "03_dark_samoyed_smile_mouse.png", typeFile: "04_dark_samoyed_typing_25d.png", keys: ["KeyQ", "KeyS", "KeyJ", "Space"], lookX: 0.65, lookY: -0.18 },
      { id: "husky", smileFile: "05_dark_husky_smile_mouse.png", typeFile: "06_dark_husky_typing_25d.png", keys: ["KeyE", "KeyD", "KeyK", "Enter"], lookX: -0.68, lookY: -0.16 },
      { id: "malamute", smileFile: "07_dark_malamute_smile_mouse.png", typeFile: "08_dark_malamute_typing_25d.png", keys: ["KeyR", "KeyF", "KeyL", "Backspace"], lookX: 0.58, lookY: -0.25 }
    ];

    const darkDataUrls = {};
    const lightDataUrls = {};

    for (const item of breedShots) {
      // A) Smile + high-sensitivity mouse tracking + right paw on mouse (dark bg)
      await page.evaluate(({ id, lookX, lookY }) => {
        const b = window.PotePupBridge;
        b.setPreviewBackground("dark");
        b.setBreed(id);
        b.setOptions({ showBubbles: true, showPeripherals: true, scale: 1.0, idleAutoPant: true });
        b.setMouthMode("smile");
        window.PotePup.peripherals.clearBubbles();
        b.onMouseMove(0, 0);
        b.onMouseMove(lookX, lookY);
        b.onMouseDown("left");
        b.stepSimulation(32, 1 / 60);
        b.onMouseUp("left");
        b.stepSimulation(6, 1 / 60);
        window.PotePup.peripherals.clearBubbles();
        window.PotePup.controller.renderOnce(0);
      }, item);

      const smilePath = path.join(OUT_DIR, item.smileFile);
      await page.screenshot({ path: smilePath });

      // Save transparent PNG buffer for 2x2 dark & light comparison grids!
      await page.evaluate(() => {
        window.PotePupBridge.setPreviewBackground("transparent");
        window.PotePup.controller.renderOnce(0);
      });
      const transBuf = await page.screenshot({ omitBackground: true });
      const b64 = `data:image/png;base64,${transBuf.toString("base64")}`;
      darkDataUrls[item.id] = b64;
      lightDataUrls[item.id] = b64;

      // B) Typing 2.5D chin-tuck look-down + exact key landing + keycap bubbles + panting 4-layer oral mask!
      await page.evaluate(({ id, keys }) => {
        const b = window.PotePupBridge;
        b.setPreviewBackground("dark");
        b.setBreed(id);
        b.setMouthMode("pant");
        window.PotePup.peripherals.clearBubbles();
        for (let i = 0; i < keys.length; i++) {
          b.onKeyDown(keys[i]);
          b.stepSimulation(5, 1 / 60);
          if (i < keys.length - 1) b.onKeyUp(keys[i]);
        }
        b.stepSimulation(14, 1 / 60);
        // Trigger one fresh left + right key so both paws are clearly engaging keyboard with crisp bubbles!
        b.onKeyDown(keys[1]);
        b.stepSimulation(7, 1 / 60);
        b.onKeyDown(keys[2]);
        b.stepSimulation(7, 1 / 60);
      }, item);

      const typePath = path.join(OUT_DIR, item.typeFile);
      await page.screenshot({ path: typePath });
      await page.evaluate(({ keys }) => {
        for (const k of keys) window.PotePupBridge.onKeyUp(k);
      }, item);
    }

    // 4) Build 2x2 HD Comparison Grids (09 dark + 10 light) using the exact transparent renders (proves zero white halo!)
    const gridPage = await browser.newPage({ viewport: { width: 1120, height: 1020 }, deviceScaleFactor: 2 });
    const renderGrid = async (theme, outFile, dataMap) => {
      const isDark = theme === "dark";
      const bg = isDark ? "#181B24" : "#FFFFFF";
      const cardBg = isDark ? "#202430" : "#FAF7F2";
      const border = isDark ? "rgba(255,255,255,0.10)" : "rgba(30,27,23,0.10)";
      const fg = isDark ? "#F5EFE7" : "#1E1B17";
      const sub = isDark ? "#A6ADB9" : "#6E6256";
      const labels = [
        { id: "golden", title: "金毛 · Golden Retriever (M)", desc: "原创圆润垂耳 · 暖奶油厚涂 · 羽状长尾" },
        { id: "samoyed", title: "萨摩耶 · Samoyed (M)", desc: "雪白云朵蓬松 · 圆立耳 · 微笑天使" },
        { id: "husky", title: "哈士奇 · Siberian Husky (M)", desc: "三火尖立耳 · 纯黑豆豆眼 · 狼尾" },
        { id: "malamute", title: "阿拉斯加 · Alaskan Malamute (L)", desc: "L 大体型厚毛领 · 桃心额纹 · 宽圆熊耳大卷尾" }
      ];
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
        *{box-sizing:border-box;margin:0;padding:0}
        body{width:1120px;height:1020px;background:${bg};color:${fg};font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:24px;display:flex;flex-direction:column;gap:16px}
        .hdr{display:flex;justify-content:space-between;align-items:baseline}
        .hdr h1{font-size:20px;font-weight:700}
        .hdr span{font-size:13px;color:${sub}}
        .grid{flex:1;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:18px}
        .card{background:${cardBg};border:1px solid ${border};border-radius:18px;padding:12px 14px 10px;display:flex;flex-direction:column;align-items:center;justify-content:space-between}
        .card img{width:460px;height:402px;object-fit:contain;display:block}
        .meta{width:100%;display:flex;justify-content:space-between;align-items:baseline;padding-top:4px}
        .meta strong{font-size:14px}
        .meta span{font-size:12px;color:${sub}}
      </style></head><body>
        <div class="hdr">
          <h1>PotePup V1 原创四犬种纯矢量分层伪 3D · ${isDark ? "深色桌面对比（零白边校验）" : "浅色桌面对比（轮廓立体度校验）"}</h1>
          <span>透明画布直出叠加 · 540×472 · 100% 自有版权</span>
        </div>
        <div class="grid">
          ${labels.map((l) => `<div class="card"><img src="${dataMap[l.id]}" /><div class="meta"><strong>${l.title}</strong><span>${l.desc}</span></div></div>`).join("")}
        </div>
      </body></html>`;
      await gridPage.setContent(html, { waitUntil: "load" });
      await gridPage.screenshot({ path: path.join(OUT_DIR, outFile) });
    };

    await renderGrid("dark", "09_four_breeds_dark_comparison.png", darkDataUrls);
    await renderGrid("light", "10_four_breeds_light_comparison.png", lightDataUrls);
    await gridPage.close();

    // 5) Capture 11_preview_mode_ui.png (?preview=1)
    const previewPage = await browser.newPage({ viewport: { width: 820, height: 740 }, deviceScaleFactor: 2 });
    const previewErrors = [];
    previewPage.on("console", (m) => { if (m.type() === "error") previewErrors.push(m.text()); });
    previewPage.on("pageerror", (e) => previewErrors.push(String(e)));

    await previewPage.goto(`${httpBase}/index.html?preview=1`, { waitUntil: "load" });
    await previewPage.waitForFunction(() => Boolean(window.PotePupBridge && window.PotePupBridge.getState().ready));
    await previewPage.evaluate(() => {
      const b = window.PotePupBridge;
      b.setBreed("samoyed");
      b.onKeyDown("KeyA", "A");
      b.stepSimulation(8, 1 / 60);
      b.onKeyDown("KeyK", "K");
      b.stepSimulation(8, 1 / 60);
      const det = document.querySelector(".hud-state-box");
      if (det) det.open = false;
    });
    await previewPage.waitForTimeout(260);
    await previewPage.screenshot({ path: path.join(OUT_DIR, "11_preview_mode_ui.png") });
    await previewPage.close();

    assert(httpErrors.length === 0, `http:// errors: ${httpErrors.join("; ")}`);
    assert(previewErrors.length === 0, `preview errors: ${previewErrors.join("; ")}`);
    console.log("[http:// + ?preview=1] PASS (0 console/page errors).");
    console.log(`[Done] Saved 11 HD verification screenshots in ${OUT_DIR}`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
