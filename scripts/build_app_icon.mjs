#!/usr/bin/env node
/**
 * Generate PotePup's official 1024x1024 macOS Big Sur / Sequoia App Icon PNG
 * (app/renderer/assets/potepup-app-icon-1024.png) directly from the approved 1.28x
 * original Golden Retriever layered assets (nano_clean/golden + exact 1.28x bean eyes,
 * glossy nose & healing smile).
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pw = require("/opt/homebrew/lib/node_modules/@playwright/cli/node_modules/playwright-core");

const ROOT = path.resolve(__dirname, "..");
const RENDERER_DIR = path.join(ROOT, "app/renderer");
const OUT_ICON = path.join(RENDERER_DIR, "assets/potepup-app-icon-1024.png");
const TMP_HI = "/tmp/potepup-app-icon-2048.png";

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

function loadGoldenModel() {
  const sandbox = { window: {} };
  sandbox.globalThis = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(RENDERER_DIR, "js/breeds.js"), "utf8"), sandbox);
  vm.runInContext(fs.readFileSync(path.join(RENDERER_DIR, "js/breed_assets.js"), "utf8"), sandbox);
  const preset = sandbox.window.PotePup.BREEDS.golden;
  const pack = sandbox.window.PotePup.BREED_ASSETS.golden;
  return { preset, pack };
}

function fileToDataUri(filePath) {
  const b64 = fs.readFileSync(filePath).toString("base64");
  return `data:image/png;base64,${b64}`;
}

/**
 * Generate a smooth Apple-HIG continuous squircle path (superellipse exponent n=4.8)
 * centered at (cx, cy) with half-width rx and half-height ry.
 */
function squirclePath(cx, cy, halfSize, exponent = 4.8, steps = 256) {
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const ct = Math.cos(t);
    const st = Math.sin(t);
    const x = cx + Math.sign(ct) * Math.pow(Math.abs(ct), 2 / exponent) * halfSize;
    const y = cy + Math.sign(st) * Math.pow(Math.abs(st), 2 / exponent) * halfSize;
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`);
  }
  pts.push("Z");
  return pts.join(" ");
}

function f2(n) {
  return Number(n).toFixed(2);
}

function buildIconHtml(preset, pack) {
  const goldenDir = path.join(RENDERER_DIR, "assets/nano_clean/golden");
  const coreHref = fileToDataUri(path.join(goldenDir, "core_clean.png"));
  const earLeftHref = fileToDataUri(path.join(goldenDir, "ear_left.png"));
  const earRightHref = fileToDataUri(path.join(goldenDir, "ear_right.png"));

  const tileSquircle = squirclePath(512, 512, 412, 4.8, 288);
  const innerRimSquircle = squirclePath(512, 512, 408.5, 4.8, 288);

  const anc = preset.anchors;
  const pal = preset.palette;
  const mg = pack.mouth;
  const ink = pack.ink || pal.ink || "#4A3424";
  const eyeScale = 1.28;

  function eyeMarkup(e) {
    const hlMainX = e.cx - e.rx * 0.30;
    const hlMainY = e.cy - e.ry * 0.28;
    const hlMainR = Math.max(1.85, e.rx * 0.31);
    const hlSubX = e.cx + e.rx * 0.31;
    const hlSubY = e.cy + e.ry * 0.30;
    const hlSubR = Math.max(0.65, e.rx * 0.105);
    return `
      <g transform="translate(${f2(e.cx)},${f2(e.cy)}) scale(${eyeScale}) translate(${f2(-e.cx)},${f2(-e.cy)})">
        <ellipse cx="${f2(e.cx)}" cy="${f2(e.cy)}" rx="${f2(e.rx)}" ry="${f2(e.ry)}" fill="${pal.eyeFill || "#16110D"}" />
        <circle cx="${f2(hlMainX)}" cy="${f2(hlMainY)}" r="${f2(hlMainR)}" fill="#FFFFFF" />
        <circle cx="${f2(hlSubX)}" cy="${f2(hlSubY)}" r="${f2(hlSubR)}" fill="#FFFFFF" opacity="0.46" />
      </g>
    `;
  }

  // Exact approved closed healing smile + glossy nose (matching svg_builder.js & svg_engine.js closed smile)
  const lift = 1.05;
  const upperLipPath =
    `M${f2(mg.lx)},${f2(mg.ly)} ` +
    `Q${f2(mg.mx)},${f2(mg.my + 0.5 * lift)} ${f2(mg.rx)},${f2(mg.ry)} ` +
    `Q${f2(mg.tipX - 3.4)},${f2(mg.tipY + 3.4)} ${f2(mg.tipX - 3.6)},${f2(mg.tipY + 0.4)}`;

  const noseGeom = { cx: 303.2, cy: 87.2, rx: 11.4, ry: 9.2 };
  const nhx = noseGeom.cx - noseGeom.rx * 0.24;
  const nhy = noseGeom.cy - noseGeom.ry * 0.30;
  const nhrx = noseGeom.rx * 0.28;
  const nhry = noseGeom.ry * 0.19;

  const pL = pack.placements.earLeft;
  const pR = pack.placements.earRight;
  const tfL = Math.abs(pL.rotDeg || 0) > 0.02 ? ` transform="rotate(${f2(pL.rotDeg)},${f2(pL.cx)},${f2(pL.cy)})"` : "";
  const tfR = Math.abs(pR.rotDeg || 0) > 0.02 ? ` transform="rotate(${f2(pR.rotDeg)},${f2(pR.cx)},${f2(pR.cy)})"` : "";
  // Gently perk right ear outward by -9.0deg around its anatomical rightEarPivot (326, 42) so the root stays
  // 100% welded to the crown while leaving clean cheek breathing room next to the healing smile corner!
  const rightEarPerkTf = `rotate(-9.0, ${f2(anc.rightEarPivot.x)}, ${f2(anc.rightEarPivot.y)})`;

  // Frame the approved 1.28x Golden Retriever bust large, balanced & joyful inside the 824x824 squircle:
  const portraitScale = 3.76;
  const pivotX = 282.0;
  const pivotY = 92.0;
  const targetCx = 514.0;
  const targetCy = 482.0;
  const tiltFixDeg = 12.0;

  const portraitTransform =
    `translate(${f2(targetCx)},${f2(targetCy)}) ` +
    `scale(${f2(portraitScale)}) ` +
    `rotate(${f2(tiltFixDeg)}) ` +
    `translate(${f2(-pivotX)},${f2(-pivotY)})`;

  return `<!doctype html>
<html>
<head>
<meta charset="UTF-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    width: 1024px;
    height: 1024px;
    overflow: hidden;
    background: transparent;
  }
  svg {
    display: block;
    width: 1024px;
    height: 1024px;
  }
</style>
</head>
<body>
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <!-- Warm cream-to-honey macOS icon tile gradient (rich enough for golden fur to pop cleanly at 16px-512px) -->
    <linearGradient id="tile-bg" x1="14%" y1="0%" x2="86%" y2="100%">
      <stop offset="0%" stop-color="#FDEED6" />
      <stop offset="48%" stop-color="#F6CA8C" />
      <stop offset="100%" stop-color="#E39B4F" />
    </linearGradient>

    <!-- Soft seamless warm sunlight radial glow behind the Golden Retriever -->
    <radialGradient id="tile-halo" cx="50%" cy="44%" r="54%">
      <stop offset="0%" stop-color="#FFFDF8" stop-opacity="0.76" />
      <stop offset="52%" stop-color="#FFF4DF" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#F2BD76" stop-opacity="0" />
    </radialGradient>

    <!-- Subtle inner top glass highlight -->
    <linearGradient id="tile-rim-hi" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.78" />
      <stop offset="28%" stop-color="#FFFFFF" stop-opacity="0.14" />
      <stop offset="100%" stop-color="#8A4C14" stop-opacity="0.20" />
    </linearGradient>

    <!-- Soft ambient warmth at bottom edge of tile -->
    <linearGradient id="tile-bottom-warmth" x1="0%" y1="74%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#C87D30" stop-opacity="0" />
      <stop offset="100%" stop-color="#B66B22" stop-opacity="0.16" />
    </linearGradient>

    <!-- macOS HIG compliant subtle icon elevation shadow -->
    <filter id="tile-shadow" x="-16%" y="-14%" width="132%" height="134%">
      <feDropShadow dx="0" dy="18" stdDeviation="20" flood-color="#3C230D" flood-opacity="0.24" />
      <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#3C230D" flood-opacity="0.13" />
    </filter>

    <!-- Subtle soft drop shadow directly behind puppy bust inside the tile -->
    <filter id="pup-soft-shadow" x="-15%" y="-15%" width="130%" height="135%">
      <feDropShadow dx="0" dy="5.0" stdDeviation="6.5" flood-color="#6B3C12" flood-opacity="0.20" />
    </filter>

    <clipPath id="tile-clip">
      <path d="${tileSquircle}" />
    </clipPath>
  </defs>

  <!-- 1. macOS Squircle Base Tile with Elevation Shadow -->
  <path d="${tileSquircle}" fill="url(#tile-bg)" filter="url(#tile-shadow)" />

  <!-- 2. Clipped Interior: Sunlit Halo + Approved 1.28x Golden Retriever Portrait -->
  <g clip-path="url(#tile-clip)">
    <rect x="88" y="88" width="848" height="848" fill="url(#tile-halo)" />

    <!-- Approved Golden Retriever Core + Ears + 1.28x Glossy Bean Eyes + Glossy Nose + Healing Smile -->
    <g transform="${portraitTransform}" filter="url(#pup-soft-shadow)">
      <image href="${coreHref}" x="0" y="0" width="416" height="416" preserveAspectRatio="none" />
      <image href="${earLeftHref}" x="${f2(pL.x)}" y="${f2(pL.y)}" width="${f2(pL.w)}" height="${f2(pL.h)}" preserveAspectRatio="none"${tfL} />
      <g transform="${rightEarPerkTf}">
        <image href="${earRightHref}" x="${f2(pR.x)}" y="${f2(pR.y)}" width="${f2(pR.w)}" height="${f2(pR.h)}" preserveAspectRatio="none"${tfR} />
      </g>

      <!-- 1.28x Jet-Black Glossy Bean Eyes -->
      ${eyeMarkup(anc.leftEye)}
      ${eyeMarkup(anc.rightEye)}

      <!-- Crisp Healing Closed Smile -->
      <path d="${upperLipPath}" fill="none" stroke="${ink}" stroke-width="3.35" stroke-linecap="round" stroke-linejoin="round" />

      <!-- Glossy Traced Black Nose + Crisp Inner Oval Catchlight -->
      <path d="${pack.face.nose}" fill="${pal.nose || "#1A130E"}" fill-rule="evenodd" />
      <ellipse cx="${f2(nhx)}" cy="${f2(nhy)}" rx="${f2(nhrx)}" ry="${f2(nhry)}"
        transform="rotate(-18 ${f2(nhx)} ${f2(nhy)})" fill="#FFFFFF" opacity="0.90" />
    </g>

    <!-- Bottom warm glaze & subtle top glass specular rim -->
    <rect x="88" y="88" width="848" height="848" fill="url(#tile-bottom-warmth)" />
    <path d="${innerRimSquircle}" fill="none" stroke="url(#tile-rim-hi)" stroke-width="6.5" />
  </g>

  <!-- Crisp hair-thin warm outer edge definition -->
  <path d="${tileSquircle}" fill="none" stroke="rgba(128, 76, 26, 0.24)" stroke-width="2" />
</svg>
</body>
</html>`;
}

async function main() {
  const { preset, pack } = loadGoldenModel();
  const html = buildIconHtml(preset, pack);
  const executablePath = findChrome();
  const browser = await pw.chromium.launch({ headless: true, executablePath });
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1024, height: 1024 },
      deviceScaleFactor: 2
    });
    const page = await ctx.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(async () => {
      // Wait 2 animation frames so SVG embedded data-URI images decode cleanly
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    await page.screenshot({
      path: TMP_HI,
      type: "png",
      omitBackground: true,
      clip: { x: 0, y: 0, width: 1024, height: 1024 }
    });
    await ctx.close();
  } finally {
    await browser.close();
  }

  // Downsample 2048x2048 supersampled RGBA to crisp exact 1024x1024 RGBA PNG
  execFileSync("python3", [
    "-c",
    `
from PIL import Image
im = Image.open("${TMP_HI}").convert("RGBA")
out = im.resize((1024, 1024), Image.LANCZOS)
out.save("${OUT_ICON}", "PNG", optimize=True)
print("Saved:", "${OUT_ICON}", out.size, out.mode)
`
  ], { stdio: "inherit" });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
