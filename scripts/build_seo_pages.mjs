#!/usr/bin/env node
/**
 * PotePup Single-Source-of-Truth Static SEO + GEO Page Generator
 * Pure Node.js (zero npm dependencies).
 *
 * Generates:
 *  - site/en/index.html
 *  - 11 bilingual pillar page pairs (22 pages) under site/<slug>/ and site/en/<slug>/
 *  - site/404.html (noindex, follow)
 *  - site/robots.txt
 *  - site/sitemap.xml (UTF-8 no-BOM, 25 canonical URLs with 5-tag hreflang clusters)
 *  - site/.well-known/security.txt (RFC 9116)
 *  - site/<INDEXNOW_KEY>.txt
 *  - llms.txt, llms-full.txt, site/llms.txt, site/llms-full.txt (byte-identical)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const SITE_DIR = path.join(REPO_ROOT, "site");

export const SITE_ORIGIN = "https://potepup.kurocat.cc";
export const BASE_PATH = "";
export const BASE_URL = `${SITE_ORIGIN}${BASE_PATH}`;
export const LASTMOD = "2026-12-30";
export const VERSION = "0.2.0";
export const INDEXNOW_KEY = "22674f53604d64dc0479ff7f15a705b6";
export const REPO_URL = "https://github.com/chanke17/PotePup";
export const RELEASE_TAG_URL = `${REPO_URL}/releases/tag/v${VERSION}`;
export const PRIMARY_DL_BASE = `${BASE_URL}/downloads/v${VERSION}`;
export const RELEASE_DL_BASE = `${REPO_URL}/releases/download/v${VERSION}`;
export const KUROCAT_URL = "https://kurocat.cc/";
export const ICP_NUMBER = "京ICP备2025127017号";
export const ICP_URL = "https://beian.miit.gov.cn/";
export const OG_IMAGE_URL = `${BASE_URL}/assets/og-card.png`;

// Exact verified v0.2.0 release assets from GitHub Releases API + SHA256SUMS.txt
export const RELEASE_ASSETS = [
  {
    platform: "macOS",
    platformZh: "macOS 通用版",
    arch: "Universal (Apple Silicon arm64 + Intel x86_64)",
    archZh: "Universal 双架构（Apple Silicon + Intel）",
    name: "PotePup-macOS-universal.dmg",
    bytes: 1945492,
    mb: "1.86 MB",
    sha256: "e4c0abaee16d24fac5e0dda24c079264136bd9c99499ba9a150a53532ea09d77",
    noteEn: "Recommended disk image (3.70 MB unpacked .app, macOS 12+)",
    noteZh: "推荐安装包（解压后 3.70 MB .app，macOS 12+）",
    recommended: true
  },
  {
    platform: "macOS",
    platformZh: "macOS 便携包",
    arch: "Universal (arm64 + x86_64)",
    archZh: "Universal 双架构（arm64 + x86_64）",
    name: "PotePup-macOS-universal.zip",
    bytes: 1812548,
    mb: "1.73 MB",
    sha256: "c7c7e9174f979acc8ac99302cd9ece44c5f7348b8db20ea3682cf4f6d0164791",
    noteEn: "Direct ZIP archive containing PotePup.app",
    noteZh: "免挂载压缩包，解压即得 PotePup.app"
  },
  {
    platform: "Windows",
    platformZh: "Windows 安装包",
    arch: "Windows 10/11 x64",
    archZh: "Windows 10/11 x64",
    name: "PotePup-Windows-x64-Setup.exe",
    bytes: 7653769,
    mb: "7.30 MB",
    sha256: "90b2d6230a410fdb1989878c344d23e312350211fbe9273a3d8dacea10e97329",
    noteEn: "Native C++17 Win32 + WebView2 bilingual Setup installer",
    noteZh: "原生 C++17 Win32 + WebView2 双语安装向导",
    recommended: true
  },
  {
    platform: "Windows",
    platformZh: "Windows 绿色版",
    arch: "Windows 10/11 x64",
    archZh: "Windows 10/11 x64",
    name: "PotePup-Windows-x64-portable.zip",
    bytes: 5630055,
    mb: "5.37 MB",
    sha256: "52f50abccffbcf8f148d6f456df694c2ad774bda0646ed223ae5766c7b83fc6b",
    noteEn: "Portable ZIP archive — unzip and run with zero registry edits",
    noteZh: "免安装绿色便携包，解压即运行"
  },
  {
    platform: "Linux",
    platformZh: "Linux Debian/Ubuntu",
    arch: "amd64 (x86_64, glibc 2.28+)",
    archZh: "amd64（x86_64，glibc 2.28+）",
    name: "PotePup-Linux-amd64.deb",
    bytes: 5222124,
    mb: "4.98 MB",
    sha256: "b2eba2703ce6c09f5785c65e414f553d3a08f2327aa5422611d42f76b45392e8",
    noteEn: "Ubuntu 22.04/24.04 & Debian package (runtime WebKit2GTK 4.1 -> 4.0)",
    noteZh: "Ubuntu / Debian 安装包（运行时自动兼容 WebKit2GTK 4.1 / 4.0）",
    recommended: true
  },
  {
    platform: "Linux",
    platformZh: "Linux ARM64",
    arch: "arm64 (aarch64, glibc 2.28+)",
    archZh: "arm64（aarch64，glibc 2.28+）",
    name: "PotePup-Linux-arm64.deb",
    bytes: 5204360,
    mb: "4.96 MB",
    sha256: "fa968a88df9674d25e1928d013050f8c71b02d4c4ab42908623392d33de650c8",
    noteEn: "Debian/Ubuntu ARM64 package with udev seat-local input rule",
    noteZh: "Debian / Ubuntu ARM64 安装包（含 udev 本地输入规则）"
  },
  {
    platform: "Linux",
    platformZh: "Linux 通用压缩包",
    arch: "x86_64 (Arch / Fedora / Generic)",
    archZh: "x86_64（Arch / Fedora / 通用）",
    name: "PotePup-Linux-x86_64.tar.gz",
    bytes: 5411711,
    mb: "5.16 MB",
    sha256: "a6a1f5b42ead32ceaad1f8734f43d2019101db119d06a87ee6aeee85c4cbcbe2",
    noteEn: "Portable tarball with install.sh / uninstall.sh for any Linux distro",
    noteZh: "通用发行版压缩包（附 install.sh / uninstall.sh）"
  },
  {
    platform: "Linux",
    platformZh: "Linux ARM64 压缩包",
    arch: "arm64 (Arch / Fedora / Generic)",
    archZh: "arm64（Arch / Fedora / 通用）",
    name: "PotePup-Linux-arm64.tar.gz",
    bytes: 5397576,
    mb: "5.15 MB",
    sha256: "2ccb77550aaa359e9e0c85d7b9ba9c5eba88ec314810b5fe594d25e300b3cbc3",
    noteEn: "Portable ARM64 tarball for Fedora, Arch, Raspberry Pi & ARM workstations",
    noteZh: "通用 ARM64 压缩包（适配 Fedora / Arch / 树莓派等）"
  },
  {
    platform: "UnionTech UOS / Kylin",
    platformZh: "统信 UOS / 银河麒麟",
    arch: "amd64 (x86_64 / Hygon / Zhaoxin)",
    archZh: "amd64（x86_64 / 海光 / 兆芯）",
    name: "PotePup-UOS-amd64.deb",
    bytes: 5222328,
    mb: "4.98 MB",
    sha256: "96eee1e548bcb083f3e78683ffa9feadc0e72e5ca4785e20c857dbd6236ac9aa",
    noteEn: "UOS 20 & Kylin V10 package installing to /opt/apps/com.chanke.potepup",
    noteZh: "统信 UOS 20 / 银河麒麟 V10 专用包，规范安装至 /opt/apps/com.chanke.potepup",
    recommended: true
  },
  {
    platform: "UnionTech UOS / Kylin",
    platformZh: "统信 UOS / 银河麒麟 ARM64",
    arch: "arm64 (Kunpeng / Phytium / Kirin)",
    archZh: "arm64（鲲鹏 / 飞腾 / 麒麟）",
    name: "PotePup-UOS-arm64.deb",
    bytes: 5204144,
    mb: "4.96 MB",
    sha256: "f246b88ec0884e0cc0216da50c3c59e6d61cd6dc057cd393dcda559dd2b79033",
    noteEn: "UOS 20 & Kylin V10 ARM64 package (glibc 2.28 + WebKit2GTK 4.0/4.1)",
    noteZh: "统信 UOS / 银河麒麟 ARM64 专用包（glibc 2.28 + WebKit2GTK 4.0/4.1）"
  }
];

export const PILLAR_SLUGS = [
  { slug: "download", zh: "下载中心", en: "Download", priority: "0.95" },
  { slug: "faq", zh: "常见问题", en: "FAQ", priority: "0.9" },
  { slug: "desktop-pet-guide", zh: "桌宠指南", en: "Desktop Pet Guide", priority: "0.85" },
  { slug: "macos-guide", zh: "macOS 指南", en: "macOS Guide", priority: "0.85" },
  { slug: "linux-uos-guide", zh: "Linux / 统信 UOS", en: "Linux & UOS Guide", priority: "0.85" },
  { slug: "obs-guide", zh: "OBS 直播指南", en: "OBS Guide", priority: "0.85" },
  { slug: "workshop-guide", zh: "工坊与 MCP", en: "Workshop & MCP", priority: "0.9" },
  { slug: "custom-dog-skins", zh: "自定义狗狗皮肤", en: "Custom Dog Skins", priority: "0.9" },
  { slug: "ai-mcp-guide", zh: "AI MCP 接入指南", en: "AI MCP Guide", priority: "0.9" },
  { slug: "security", zh: "安全与隐私", en: "Security & Privacy", priority: "0.8" },
  { slug: "changelog", zh: "更新日志", en: "Changelog", priority: "0.75" }
];

const BREEDS = [
  {
    id: "golden",
    nameEn: "Golden Retriever",
    nameZh: "金毛寻回犬",
    size: "M",
    eyeEn: "Glossy bean eyes",
    eyeZh: "温润豆豆眼",
    descEn: "Soft floppy ears, warm cream-gold gouache coat, gentle smile, and calm typing rhythm.",
    descZh: "柔和垂耳、暖奶油金毛色、温和微笑表情与轻柔敲键节奏。",
    sheet: "pack-sheet-1.webp",
    sheetW: 1744, sheetH: 2336, cell: [4, 6, 864, 1156]
  },
  {
    id: "samoyed",
    nameEn: "Samoyed",
    nameZh: "萨摩耶",
    size: "M",
    eyeEn: "Glossy bean eyes",
    eyeZh: "微笑豆豆眼",
    descEn: "Fluffy cloud-white chest mane, upturned angel smile, curled plume tail, and headset flair.",
    descZh: "蓬松雪白围脖、经典上扬微笑弧线、卷翘羽尾与电竞耳机律动。",
    sheet: "pack-sheet-1.webp",
    sheetW: 1744, sheetH: 2336, cell: [876, 6, 864, 1156]
  },
  {
    id: "shepherd",
    nameEn: "German Shepherd",
    nameZh: "黑背铁包金德牧",
    size: "L",
    eyeEn: "Warm amber almond eyes",
    eyeZh: "拟真深栗琥珀杏仁眼",
    descEn: "Authentic Black-and-Tan saddle, tapered charcoal muzzle, cupped radar ears, and realistic amber almond iris tracking.",
    descZh: "正宗黑背铁包金背鞍与渐变黑口套、宽基立耳与拟真琥珀色杏仁眼视线追踪。",
    sheet: "pack-sheet-1.webp",
    sheetW: 1744, sheetH: 2336, cell: [876, 1174, 864, 1156]
  },
  {
    id: "husky",
    nameEn: "Siberian Husky",
    nameZh: "西伯利亚哈士奇",
    size: "M",
    eyeEn: "Expressive bean eyes",
    eyeZh: "灵动豆豆眼",
    descEn: "Crisp upright pointed ears, slate-and-snow coat markings, and excited ear-sweep physics on fast typing bursts.",
    descZh: "利落尖立耳、灰白经典三把火轮廓，高 KPM 连击时触发动态甩耳物理。",
    sheet: "pack-sheet-1.webp",
    sheetW: 1744, sheetH: 2336, cell: [4, 1174, 864, 1156]
  },
  {
    id: "malamute",
    nameEn: "Alaskan Malamute",
    nameZh: "阿拉斯加雪橇犬",
    size: "L",
    eyeEn: "Warm bean eyes",
    eyeZh: "憨厚豆豆眼",
    descEn: "Heart-shaped facial mask, bear-like broad paws, heavy plush chest bib, and full curled tail.",
    descZh: "桃心脸谱、宽厚熊掌比例、厚实胸毛与蓬松大卷尾。",
    sheet: "pack-sheet-2.webp",
    sheetW: 1744, sheetH: 2336, cell: [4, 6, 864, 1156]
  },
  {
    id: "jack_russell",
    nameEn: 'Jack Russell Terrier ("Dao Ge")',
    nameZh: "杰克罗素梗·刀哥",
    size: "S",
    eyeEn: "almond_whale lagging side-eye",
    eyeZh: "almond_whale 滞后半月斜眼",
    descEn: "Compact terrier frame, folded rose ear, and delayed pupil tracking that reveals a playful crescent-sclera side-eye.",
    descZh: "紧凑小型梗犬体态、折耳轮廓与「头先转、眼珠滞后露半月眼白」标志性微表情。",
    sheet: "pack-sheet-2.webp",
    sheetW: 1744, sheetH: 2336, cell: [876, 6, 864, 1156]
  }
];

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtBytes(n) {
  return n.toLocaleString("en-US");
}

function renderSpriteCrop(rootPrefix, sheet, sheetW, sheetH, cell, alt, eager = false) {
  const [cx, cy, cw, ch] = cell;
  const wPct = ((sheetW / cw) * 100).toFixed(4);
  const hPct = ((sheetH / ch) * 100).toFixed(4);
  const lPct = ((-cx / cw) * 100).toFixed(4);
  const tPct = ((-cy / ch) * 100).toFixed(4);
  const loadingAttr = eager ? "" : ' loading="lazy"';
  return `<div class="sprite-frame" style="aspect-ratio:${cw}/${ch};"><img src="${rootPrefix}assets/${sheet}" alt="${esc(alt)}" width="${sheetW}" height="${sheetH}" decoding="async"${loadingAttr} style="width:${wPct}%;height:${hPct}%;left:${lPct}%;top:${tPct}%;" /></div>`;
}

function buildOrgAndBaseGraph() {
  return [
    {
      "@type": "Organization",
      "@id": `${BASE_URL}/#organization`,
      "name": "PotePup",
      "alternateName": ["开源狗狗桌宠", "PotePup Contributors"],
      "url": `${BASE_URL}/`,
      "logo": {
        "@type": "ImageObject",
        "url": `${BASE_URL}/assets/brand-icon.png`,
        "width": 64,
        "height": 64
      },
      "sameAs": [
        REPO_URL,
        `${BASE_URL}/workshop/`,
        KUROCAT_URL
      ]
    },
    {
      "@type": "WebSite",
      "@id": `${BASE_URL}/#website`,
      "url": `${BASE_URL}/`,
      "name": "PotePup",
      "alternateName": ["开源狗狗桌宠", "PotePup Desktop Pet"],
      "inLanguage": ["zh-CN", "en"],
      "publisher": { "@id": `${BASE_URL}/#organization` }
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${BASE_URL}/#software`,
      "name": "PotePup",
      "alternateName": "开源狗狗桌宠",
      "applicationCategory": "DesktopEnhancementApplication",
      "applicationSubCategory": "Desktop Pet & Keystroke Overlay",
      "operatingSystem": "macOS 12+, Windows 10/11, Linux (Ubuntu/Debian/Arch/Fedora), UnionTech UOS 20, Kylin V10",
      "softwareVersion": VERSION,
      "fileSize": "1.86 MB (1,945,492 bytes macOS Universal DMG)",
      "license": "https://opensource.org/licenses/MIT",
      "isAccessibleForFree": true,
      "url": `${BASE_URL}/`,
      "downloadUrl": `${PRIMARY_DL_BASE}/PotePup-macOS-universal.dmg`,
      "codeRepository": REPO_URL,
      "screenshot": OG_IMAGE_URL,
      "author": { "@id": `${BASE_URL}/#organization` },
      "publisher": { "@id": `${BASE_URL}/#organization` },
      "offers": {
        "@type": "Offer",
        "price": "0",
        "priceCurrency": "USD"
      }
    }
  ];
}

function buildBreadcrumbs(items) {
  return {
    "@type": "BreadcrumbList",
    "itemListElement": items.map((item, idx) => ({
      "@type": "ListItem",
      "position": idx + 1,
      "name": item.name,
      "item": item.url
    }))
  };
}

function getSharedCss(rootPrefix) {
  return `
    @font-face {
      font-family: "Archivo";
      src: url("${rootPrefix}assets/vendor/fonts/archivo-var-latin.woff2") format("woff2");
      font-weight: 100 900;
      font-stretch: 62% 125%;
      font-style: normal;
      font-display: swap;
    }
    @font-face {
      font-family: "Yellowtail";
      src: url("${rootPrefix}assets/vendor/fonts/yellowtail-latin.woff2") format("woff2");
      font-weight: 400;
      font-style: normal;
      font-display: swap;
    }
    @font-face {
      font-family: "Noto Serif SC VF";
      src: url("${rootPrefix}assets/vendor/noto-serif-sc-var-subset.woff2") format("woff2");
      font-weight: 200 900;
      font-style: normal;
      font-display: swap;
    }
    :root {
      --cream: #faf3e4;
      --cream-deep: #f2e6cf;
      --paper: #fffdf8;
      --ink: #141110;
      --ink-muted: #524944;
      --tomato: #ef4a23;
      --tomato-dark: #c93714;
      --butter: #ffd46e;
      --border: rgba(20, 17, 16, 0.13);
      --shadow: 0 12px 32px rgba(20, 17, 16, 0.08);
      --radius: 16px;
      --font-sans: "Archivo", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
      --font-serif: "Noto Serif SC VF", "Source Han Serif SC", "Songti SC", Georgia, serif;
      --font-mono: ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, monospace;
      --font-script: "Yellowtail", cursive;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html {
      scroll-behavior: smooth;
      -webkit-font-smoothing: antialiased;
      overflow-x: clip;
    }
    body {
      margin: 0;
      background: var(--cream);
      color: var(--ink);
      font-family: var(--font-sans);
      font-size: 16px;
      line-height: 1.72;
      overflow-x: clip;
    }
    html[lang="zh-CN"] body {
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", system-ui, sans-serif;
    }
    html[lang="zh-CN"] h1,
    html[lang="zh-CN"] h2,
    html[lang="zh-CN"] .lead {
      font-family: var(--font-serif);
    }
    a { color: var(--tomato-dark); text-decoration: none; }
    a:hover { text-decoration: underline; }
    img { max-width: 100%; height: auto; display: block; }
    code {
      font-family: var(--font-mono);
      font-size: 0.88em;
      background: rgba(20, 17, 16, 0.06);
      padding: 0.14em 0.42em;
      border-radius: 6px;
      word-break: break-word;
    }
    pre {
      margin: 0;
      padding: 1rem 1.15rem;
      background: #1b1715;
      color: #faf3e4;
      border-radius: 12px;
      overflow-x: auto;
      font-family: var(--font-mono);
      font-size: 0.86rem;
      line-height: 1.58;
      border: 1px solid rgba(255, 212, 110, 0.22);
    }
    pre code {
      background: transparent;
      padding: 0;
      color: inherit;
      font-size: inherit;
      word-break: normal;
    }
    .code-block {
      position: relative;
      margin: 1rem 0 1.25rem;
    }
    .copy-btn {
      position: absolute;
      top: 0.55rem;
      right: 0.55rem;
      background: var(--butter);
      color: var(--ink);
      border: 1px solid rgba(20, 17, 16, 0.18);
      border-radius: 8px;
      padding: 0.28rem 0.65rem;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      font-family: var(--font-sans);
    }
    .copy-btn:hover { background: #ffe08a; }
    .container {
      width: 100%;
      max-width: 1120px;
      margin: 0 auto;
      padding: 0 1.25rem;
    }
    /* Shared Header */
    .site-header {
      position: sticky;
      top: 0;
      z-index: 60;
      background: rgba(250, 243, 228, 0.94);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
    }
    .header-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.85rem;
      min-height: 68px;
      padding: 0.55rem 0;
      flex-wrap: wrap;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      color: var(--ink);
      text-decoration: none;
      flex-shrink: 0;
    }
    .brand:hover { text-decoration: none; }
    .brand-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: #fff;
      border: 1.5px solid var(--border);
      padding: 2px;
      object-fit: contain;
    }
    .brand-wordmark {
      font-family: var(--font-script);
      font-size: 1.85rem;
      line-height: 1;
      color: var(--tomato);
      transform: rotate(-5deg);
    }
    .main-nav {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      flex-wrap: wrap;
    }
    .main-nav a {
      color: var(--ink);
      font-weight: 700;
      font-size: 0.9rem;
      padding: 0.4rem 0.68rem;
      border-radius: 999px;
      transition: background-color 0.16s ease, color 0.16s ease;
      white-space: nowrap;
    }
    .main-nav a:hover,
    .main-nav a[aria-current="page"] {
      background: rgba(239, 74, 35, 0.12);
      color: var(--tomato-dark);
      text-decoration: none;
    }
    .header-tools {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      flex-shrink: 0;
    }
    .lang-switch {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.36rem 0.72rem;
      border-radius: 999px;
      border: 1.5px solid var(--border);
      background: var(--paper);
      color: var(--ink);
      font-size: 0.84rem;
      font-weight: 700;
      white-space: nowrap;
    }
    .lang-switch:hover {
      background: var(--ink);
      color: var(--cream);
      text-decoration: none;
    }
    /* Zero-JS Accessible Sponsor QR Popover via <details> */
    .qr-details {
      position: relative;
    }
    .qr-details summary {
      list-style: none;
      display: inline-flex;
      align-items: center;
      gap: 0.42rem;
      padding: 0.28rem 0.74rem 0.28rem 0.36rem;
      background: var(--butter);
      color: var(--ink);
      border: 1.8px solid var(--tomato);
      border-radius: 999px;
      font-size: 0.84rem;
      font-weight: 800;
      cursor: pointer;
      user-select: none;
      white-space: nowrap;
    }
    .qr-details summary::-webkit-details-marker { display: none; }
    .qr-mini {
      width: 24px;
      height: 24px;
      border-radius: 6px;
      background: #fff;
      padding: 1px;
      object-fit: cover;
    }
    .qr-popover {
      position: absolute;
      right: 0;
      top: calc(100% + 10px);
      width: 268px;
      max-width: calc(100vw - 24px);
      background: var(--paper);
      border: 2px solid var(--tomato);
      border-radius: 16px;
      padding: 1rem;
      box-shadow: 0 20px 44px rgba(20, 17, 16, 0.24);
      z-index: 80;
      text-align: center;
    }
    .qr-popover img {
      width: 210px;
      height: 210px;
      margin: 0.5rem auto 0.65rem;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: #fff;
    }
    .qr-popover-title {
      font-weight: 800;
      font-size: 0.92rem;
      color: var(--ink);
      margin: 0;
    }
    .qr-popover-sub {
      font-size: 0.82rem;
      color: var(--ink-muted);
      margin: 0.25rem 0 0;
    }
    /* Main & Breadcrumbs */
    main {
      padding: 2rem 0 4rem;
    }
    .breadcrumbs {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.4rem;
      font-size: 0.86rem;
      color: var(--ink-muted);
      margin-bottom: 1.25rem;
    }
    .breadcrumbs a { color: var(--ink-muted); }
    .breadcrumbs a:hover { color: var(--tomato-dark); }
    .hero-card {
      background: var(--paper);
      border: 1.5px solid var(--border);
      border-radius: 22px;
      padding: 2rem 2.1rem;
      box-shadow: var(--shadow);
      margin-bottom: 2rem;
    }
    .kicker {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      padding: 0.28rem 0.78rem;
      border-radius: 999px;
      background: var(--butter);
      color: var(--ink);
      font-size: 0.8rem;
      font-weight: 800;
      letter-spacing: 0.01em;
      margin-bottom: 0.9rem;
    }
    h1 {
      margin: 0 0 0.85rem;
      font-size: clamp(1.9rem, 3.8vw, 3rem);
      line-height: 1.16;
      letter-spacing: -0.02em;
      color: var(--ink);
    }
    h2 {
      margin: 2.3rem 0 0.85rem;
      font-size: clamp(1.38rem, 2.4vw, 1.88rem);
      line-height: 1.25;
      color: var(--ink);
    }
    h3 {
      margin: 1.4rem 0 0.55rem;
      font-size: 1.12rem;
      line-height: 1.35;
      color: var(--ink);
    }
    .lead {
      font-size: 1.08rem;
      line-height: 1.7;
      color: var(--ink-muted);
      margin: 0 0 1.35rem;
      max-width: 72ch;
    }
    .cta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.72rem;
      margin-top: 1.15rem;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.45rem;
      padding: 0.72rem 1.25rem;
      border-radius: 999px;
      font-weight: 800;
      font-size: 0.95rem;
      border: 1.5px solid transparent;
      transition: transform 0.16s ease, background-color 0.16s ease;
      text-decoration: none;
    }
    .btn:hover { text-decoration: none; transform: translateY(-1px); }
    .btn-primary { background: var(--tomato); color: #fffdf8; }
    .btn-primary:hover { background: var(--tomato-dark); }
    .btn-secondary { background: var(--cream); color: var(--ink); border-color: var(--border); }
    .btn-secondary:hover { background: var(--butter); }
    .btn-dark { background: var(--ink); color: var(--cream); }
    .btn-dark:hover { background: #2c2623; }
    .hero-media {
      margin-top: 1.5rem;
      border-radius: 16px;
      overflow: hidden;
      border: 1.5px solid var(--border);
      background: var(--cream-deep);
    }
    .hero-media img { width: 100%; height: auto; }
    .facts-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.85rem;
      margin: 1.5rem 0 0;
    }
    .fact-pill {
      background: var(--cream);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 0.85rem 1rem;
    }
    .fact-val {
      font-size: 1.28rem;
      font-weight: 800;
      color: var(--tomato-dark);
      line-height: 1.2;
    }
    .fact-lbl {
      font-size: 0.83rem;
      color: var(--ink-muted);
      margin-top: 0.25rem;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1.15rem;
    }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1.15rem;
    }
    .card {
      background: var(--paper);
      border: 1.5px solid var(--border);
      border-radius: var(--radius);
      padding: 1.25rem 1.35rem;
      box-shadow: 0 6px 18px rgba(20, 17, 16, 0.04);
      min-width: 0;
    }
    .card h3 { margin-top: 0.1rem; }
    .card p:last-child, .card ul:last-child { margin-bottom: 0; }
    .badge {
      display: inline-block;
      padding: 0.18rem 0.55rem;
      border-radius: 999px;
      background: var(--butter);
      color: var(--ink);
      font-size: 0.76rem;
      font-weight: 800;
      margin-bottom: 0.45rem;
    }
    .badge-tomato {
      background: rgba(239, 74, 35, 0.14);
      color: var(--tomato-dark);
    }
    .sprite-frame {
      position: relative;
      width: 100%;
      overflow: hidden;
      border-radius: 12px;
      background: var(--cream-deep);
      border: 1px solid var(--border);
      margin-bottom: 0.85rem;
    }
    .sprite-frame img {
      position: absolute;
      max-width: none;
      height: auto;
    }
    /* Tables */
    .table-wrap {
      width: 100%;
      overflow-x: auto;
      background: var(--paper);
      border: 1.5px solid var(--border);
      border-radius: var(--radius);
      margin: 1rem 0 1.5rem;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      min-width: 620px;
      font-size: 0.92rem;
    }
    th, td {
      text-align: left;
      padding: 0.78rem 0.95rem;
      border-bottom: 1px solid var(--border);
      vertical-align: top;
    }
    th {
      background: var(--cream-deep);
      font-weight: 800;
      color: var(--ink);
      white-space: nowrap;
    }
    tr:last-child td { border-bottom: 0; }
    .sha-cell {
      font-family: var(--font-mono);
      font-size: 0.76rem;
      word-break: break-all;
      color: var(--ink-muted);
      max-width: 260px;
    }
    .callout {
      background: #fff8e6;
      border-left: 4px solid var(--tomato);
      border-radius: 0 12px 12px 0;
      padding: 1rem 1.2rem;
      margin: 1.15rem 0 1.4rem;
    }
    .callout strong { color: var(--ink); }
    /* FAQ Accordion */
    .faq-list {
      display: grid;
      gap: 0.85rem;
      margin: 1rem 0 1.5rem;
    }
    .faq-item {
      background: var(--paper);
      border: 1.5px solid var(--border);
      border-radius: 14px;
      padding: 1rem 1.2rem;
    }
    .faq-item summary {
      cursor: pointer;
      font-weight: 800;
      font-size: 1.02rem;
      color: var(--ink);
      list-style: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .faq-item summary::-webkit-details-marker { display: none; }
    .faq-item summary::after {
      content: "+";
      font-size: 1.25rem;
      color: var(--tomato);
      flex-shrink: 0;
    }
    .faq-item[open] summary::after { content: "−"; }
    .faq-answer {
      margin-top: 0.75rem;
      padding-top: 0.7rem;
      border-top: 1px dashed var(--border);
      color: var(--ink-muted);
    }
    .faq-answer p { margin: 0 0 0.65rem; }
    .faq-answer p:last-child { margin-bottom: 0; }
    .step-list {
      counter-reset: step;
      list-style: none;
      padding: 0;
      margin: 1rem 0 1.5rem;
      display: grid;
      gap: 0.9rem;
    }
    .step-list li {
      position: relative;
      padding: 1rem 1.15rem 1rem 3.4rem;
      background: var(--paper);
      border: 1.5px solid var(--border);
      border-radius: 14px;
    }
    .step-list li::before {
      counter-increment: step;
      content: counter(step);
      position: absolute;
      left: 1rem;
      top: 1rem;
      width: 1.75rem;
      height: 1.75rem;
      border-radius: 999px;
      background: var(--tomato);
      color: #fff;
      font-weight: 800;
      font-size: 0.88rem;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    /* Shared Footer */
    .site-footer {
      background: var(--ink);
      color: var(--cream);
      padding: 2.75rem 0 2.25rem;
      margin-top: 2rem;
    }
    .site-footer a { color: rgba(250, 243, 228, 0.86); }
    .site-footer a:hover { color: var(--butter); }
    .footer-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.25fr) minmax(0, 1.5fr) minmax(0, 1fr);
      gap: 2rem;
      padding-bottom: 1.85rem;
      border-bottom: 1px solid rgba(250, 243, 228, 0.16);
    }
    .footer-title {
      font-size: 0.86rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--butter);
      font-weight: 800;
      margin: 0 0 0.75rem;
    }
    .footer-links {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.42rem 1rem;
      list-style: none;
      padding: 0;
      margin: 0;
      font-size: 0.9rem;
    }
    .footer-links-single {
      grid-template-columns: 1fr;
    }
    .footer-bottom {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.75rem;
      padding-top: 1.25rem;
      font-size: 0.85rem;
      color: rgba(250, 243, 228, 0.72);
    }
    .footer-sponsor-inline {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      margin-top: 0.9rem;
      background: rgba(250, 243, 228, 0.08);
      border: 1px solid rgba(255, 212, 110, 0.28);
      border-radius: 12px;
      padding: 0.65rem;
    }
    .footer-sponsor-inline img {
      width: 68px;
      height: 68px;
      border-radius: 8px;
      background: #fff;
      padding: 2px;
      flex-shrink: 0;
    }
    @media (max-width: 900px) {
      .facts-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .footer-grid { grid-template-columns: 1fr; gap: 1.5rem; }
    }
    @media (max-width: 640px) {
      .header-inner { gap: 0.55rem; }
      .main-nav { order: 3; width: 100%; overflow-x: auto; flex-wrap: nowrap; padding-bottom: 0.25rem; }
      .hero-card { padding: 1.35rem 1.15rem; }
      .grid-2, .grid-3 { grid-template-columns: 1fr; }
      .facts-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .footer-links { grid-template-columns: 1fr; }
    }
  `;
}

function renderLayout({
  lang,
  slug, // "" for root /en/, or pillar slug
  title,
  description,
  canonicalUrl,
  zhUrl,
  enUrl,
  rootPrefix,
  breadcrumbs,
  extraSchemas = [],
  bodyHtml,
  robots = "index, follow, max-image-preview:large, max-snippet:-1",
  includeHreflang = true
}) {
  const isEn = lang === "en";
  const htmlLang = isEn ? "en" : "zh-CN";
  const homeHref = isEn ? `${rootPrefix}en/` : `${rootPrefix}`;
  const liveDemoHref = `${rootPrefix}#live-demo`;
  const downloadHref = isEn ? `${rootPrefix}en/download/` : `${rootPrefix}download/`;
  const guidesHref = isEn ? `${rootPrefix}en/desktop-pet-guide/` : `${rootPrefix}desktop-pet-guide/`;
  const workshopHref = `${rootPrefix}workshop/`;
  const switchHref = isEn ? (slug ? `${rootPrefix}${slug}/` : `${rootPrefix}`) : (slug ? `${rootPrefix}en/${slug}/` : `${rootPrefix}en/`);

  const graph = [
    ...buildOrgAndBaseGraph(),
    ...(breadcrumbs ? [buildBreadcrumbs(breadcrumbs)] : []),
    ...extraSchemas
  ];

  const hreflangTags = includeHreflang
    ? `
  <link rel="alternate" hreflang="zh" href="${zhUrl}" />
  <link rel="alternate" hreflang="zh-CN" href="${zhUrl}" />
  <link rel="alternate" hreflang="zh-Hans" href="${zhUrl}" />
  <link rel="alternate" hreflang="en" href="${enUrl}" />
  <link rel="alternate" hreflang="x-default" href="${zhUrl}" />`
    : "";

  const footerPillarItems = PILLAR_SLUGS.map((p) => {
    const href = isEn ? `${rootPrefix}en/${p.slug}/` : `${rootPrefix}${p.slug}/`;
    const label = isEn ? p.en : p.zh;
    return `<li><a href="${href}">${esc(label)}</a></li>`;
  }).join("\n            ");

  const breadcrumbNav = breadcrumbs && breadcrumbs.length > 1
    ? `<nav class="breadcrumbs" aria-label="${isEn ? "Breadcrumb" : "面包屑导航"}">${breadcrumbs
        .map((b, i) => {
          const isLast = i === breadcrumbs.length - 1;
          const relHref = b.relHref || homeHref;
          return isLast
            ? `<span aria-current="page">${esc(b.name)}</span>`
            : `<a href="${relHref}">${esc(b.name)}</a><span aria-hidden="true">/</span>`;
        })
        .join("")}</nav>`
    : "";

  return `<!doctype html>
<html lang="${htmlLang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="author" content="chanke17 &amp; PotePup Contributors" />
  <meta name="robots" content="${esc(robots)}" />
  <meta name="theme-color" content="#faf3e4" />
  <link rel="canonical" href="${canonicalUrl}" />${hreflangTags}
  <link rel="icon" type="image/png" href="${rootPrefix}assets/brand-icon.png" />
  <link rel="apple-touch-icon" href="${rootPrefix}assets/brand-icon.png" />
  <link rel="alternate" type="text/plain" title="PotePup llms.txt" href="${BASE_URL}/llms.txt" />
  <link rel="alternate" type="text/plain" title="PotePup llms-full.txt" href="${BASE_URL}/llms-full.txt" />
  <meta property="og:type" content="${slug ? "article" : "website"}" />
  <meta property="og:site_name" content="PotePup" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${canonicalUrl}" />
  <meta property="og:image" content="${OG_IMAGE_URL}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="PotePup — Pure-Native Open-Source 2.5D Dog Desktop Pet" />
  <meta property="og:locale" content="${isEn ? "en_US" : "zh_CN"}" />
  <meta property="og:locale:alternate" content="${isEn ? "zh_CN" : "en_US"}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${OG_IMAGE_URL}" />
  <script type="application/ld+json">
${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 2)}
  </script>
  <style>${getSharedCss(rootPrefix)}
  </style>
</head>
<body>
  <header class="site-header" role="banner">
    <div class="container header-inner">
      <a href="${homeHref}" class="brand" aria-label="PotePup ${isEn ? "Home" : "首页"}">
        <img src="${rootPrefix}assets/brand-icon.png" alt="PotePup icon" class="brand-icon" width="64" height="64" decoding="async" />
        <span class="brand-wordmark">PotePup</span>
      </a>
      <nav class="main-nav" aria-label="${isEn ? "Primary navigation" : "主导航"}">
        <a href="${homeHref}"${slug === "" ? ' aria-current="page"' : ""}>${isEn ? "Home" : "首页"}</a>
        <a href="${liveDemoHref}">${isEn ? "Live Demo" : "在线试玩"}</a>
        <a href="${downloadHref}"${slug === "download" ? ' aria-current="page"' : ""}>${isEn ? "Download" : "下载"}</a>
        <a href="${guidesHref}"${slug === "desktop-pet-guide" ? ' aria-current="page"' : ""}>${isEn ? "Guides" : "指南"}</a>
        <a href="${workshopHref}">${isEn ? "Workshop" : "DIY 工坊"}</a>
        <a href="${REPO_URL}" target="_blank" rel="noopener">GitHub</a>
      </nav>
      <div class="header-tools">
        <details class="qr-details">
          <summary aria-label="${isEn ? "Sponsor PotePup WeChat QR" : "赞赏支持 PotePup 微信收款码"}">
            <img src="${rootPrefix}assets/sponsor-qr.png" alt="WeChat Sponsor QR thumbnail" class="qr-mini" width="1037" height="1037" decoding="async" />
            <span>${isEn ? "Sponsor" : "赞赏码"}</span>
          </summary>
          <div class="qr-popover" role="dialog" aria-label="${isEn ? "PotePup WeChat Appreciation QR" : "PotePup 微信赞赏码"}">
            <p class="qr-popover-title">${isEn ? "Support Open-Source PotePup" : "微信赞赏 · 支持 PotePup 持续开源"}</p>
            <img src="${rootPrefix}assets/sponsor-qr.png" alt="PotePup WeChat Sponsor QR Code" width="1037" height="1037" decoding="async" />
            <p class="qr-popover-sub">${isEn ? "100% MIT Open Source. Scan via WeChat to buy the pups a treat." : "100% MIT 开源免费，微信扫一扫请小狗吃份小零食。"}</p>
          </div>
        </details>
        <a href="${switchHref}" class="lang-switch" hreflang="${isEn ? "zh-CN" : "en"}">${isEn ? "中文" : "EN"}</a>
      </div>
    </div>
  </header>

  <main>
    <div class="container">
      ${breadcrumbNav}
      ${bodyHtml}
    </div>
  </main>

  <footer class="site-footer" role="contentinfo">
    <div class="container">
      <div class="footer-grid">
        <div>
          <p class="footer-title">PotePup v${VERSION} · MIT Open Source</p>
          <p style="margin:0;font-size:0.9rem;color:rgba(250,243,228,0.82);">${
            isEn
              ? "Pure-native 2.5D dog desktop pet, 61-key mechanical keyboard & 3D mouse companion, Simple 3-Step DIY Workshop, and zero-dependency AI MCP server for macOS, Windows, Linux, and UnionTech UOS."
              : "纯原生 MIT 开源 2.5D 狗狗桌宠、61 键 3D 机械键盘与鼠标伴侣、极简 3 步 DIY 皮肤工坊与零依赖 AI MCP 服务，原生覆盖 macOS、Windows、Linux 与统信 UOS / 银河麒麟。"
          }</p>
          <div class="footer-sponsor-inline">
            <img src="${rootPrefix}assets/sponsor-qr.png" alt="PotePup WeChat Sponsor QR" width="1037" height="1037" decoding="async" />
            <div style="font-size:0.82rem;line-height:1.45;">
              <strong style="color:#ffd46e;">${isEn ? "Sponsor PotePup" : "微信赞赏支持"}</strong><br />
              ${isEn ? "Scan via WeChat to fuel new dog breeds & native builds." : "微信扫码请小狗吃小零食，助力新犬种与跨平台原生构建。"}
            </div>
          </div>
        </div>
        <div>
          <p class="footer-title">${isEn ? "Guides & Resources" : "文档与专题指南"}</p>
          <ul class="footer-links">
            <li><a href="${homeHref}">${isEn ? "English Home" : "中文首页"}</a></li>
            <li><a href="${switchHref}">${isEn ? "中文首页 / Chinese" : "English Site"}</a></li>
            ${footerPillarItems}
          </ul>
        </div>
        <div>
          <p class="footer-title">${isEn ? "Ecosystem & Crawlers" : "项目生态与索引"}</p>
          <ul class="footer-links footer-links-single">
            <li><a href="${liveDemoHref}">${isEn ? "1:1 Live Browser Demo" : "1:1 在线实时试玩"}</a></li>
            <li><a href="${workshopHref}">${isEn ? "Offline DIY Skin Workshop" : "离线 DIY 皮肤工坊"}</a></li>
            <li><a href="${REPO_URL}" target="_blank" rel="noopener">PotePup GitHub</a></li>
            <li><a href="${RELEASE_TAG_URL}" target="_blank" rel="noopener">${isEn ? `v${VERSION} Releases & SHA256` : `v${VERSION} 安装包与校验`}</a></li>
            <li><a href="${KUROCAT_URL}" target="_blank" rel="noopener">KuroCat (${isEn ? "Sibling Cat Pet" : "同作者猫咪桌宠"})</a></li>
            <li><a href="${rootPrefix}llms.txt">llms.txt</a> · <a href="${rootPrefix}llms-full.txt">llms-full.txt</a></li>
            <li><a href="${rootPrefix}sitemap.xml">sitemap.xml</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© 2026 chanke17 &amp; PotePup Contributors · MIT License</span>
        <span><a href="${ICP_URL}" target="_blank" rel="noopener">${ICP_NUMBER}</a> · ${isEn ? `Updated ${LASTMOD}` : `更新于 ${LASTMOD}`}</span>
      </div>
    </div>
  </footer>
  <script>
    (function () {
      document.querySelectorAll("[data-copy-target]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var pre = btn.parentElement && btn.parentElement.querySelector("pre");
          if (!pre) return;
          var txt = pre.textContent || "";
          var orig = btn.textContent;
          var done = function () {
            btn.textContent = btn.getAttribute("data-copied-label") || "Copied";
            setTimeout(function () { btn.textContent = orig; }, 1600);
          };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(done, done);
          }
        });
      });
      var qr = document.querySelector(".qr-details");
      if (qr) {
        document.addEventListener("click", function (e) {
          if (qr.open && !qr.contains(e.target)) qr.open = false;
        });
        document.addEventListener("keydown", function (e) {
          if (e.key === "Escape" && qr.open) qr.open = false;
        });
      }
    })();
  </script>
</body>
</html>
`;
}

function codeBlock(code, lang = "en") {
  const copyLbl = lang === "en" ? "Copy" : "复制";
  const copiedLbl = lang === "en" ? "Copied ✓" : "已复制 ✓";
  return `<div class="code-block"><button type="button" class="copy-btn" data-copy-target data-copied-label="${copiedLbl}">${copyLbl}</button><pre><code>${esc(code)}</code></pre></div>`;
}

// =============================================================================
// PAGE CONTENT BUILDERS
// =============================================================================

function buildEnHome() {
  const breedCards = BREEDS.map((b) => `
    <article class="card">
      ${renderSpriteCrop("../", b.sheet, b.sheetW, b.sheetH, b.cell, `PotePup ${b.nameEn} 2.5D desktop pet`, false)}
      <span class="badge">Size ${b.size} · ${esc(b.eyeEn)}</span>
      <h3>${esc(b.nameEn)}</h3>
      <p>${esc(b.descEn)}</p>
    </article>`).join("");

  const guideLinks = PILLAR_SLUGS.map((p) => `
    <a class="card" href="${p.slug}/" style="display:block;color:inherit;text-decoration:none;">
      <span class="badge badge-tomato">Guide</span>
      <h3 style="margin-bottom:0.3rem;">${esc(p.en)} →</h3>
      <p style="font-size:0.9rem;color:var(--ink-muted);margin:0;">${esc(getGuideBlurb(p.slug, "en"))}</p>
    </a>`).join("");

  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">v${VERSION} · Pure Native · MIT Open Source · macOS / Windows / Linux / UOS</span>
      <h1>PotePup — Pure-Native Open-Source 2.5D Dog Desktop Pet &amp; 61-Key Mechanical Keyboard Companion</h1>
      <p class="lead">Hand-drawn 2.5D dogs that type and glide with you at 60FPS on a sculpted 61-key mechanical keyboard and 3D wireless mouse. Built with native OS hosts (1.86 MB macOS Universal DMG, C++17 Win32/WebView2 on Windows, C++17 GTK3/WebKit2GTK on Linux &amp; UnionTech UOS), 100% offline with zero keylogging and zero telemetry.</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="download/">Download v${VERSION} (10 Installers)</a>
        <a class="btn btn-dark" href="../#live-demo">Play 1:1 Live Browser Demo</a>
        <a class="btn btn-secondary" href="../workshop/">Open DIY Skin Workshop</a>
        <a class="btn btn-secondary" href="../#ai-mcp">AI MCP Studio</a>
      </div>
      <div class="facts-strip">
        <div class="fact-pill"><div class="fact-val">1.86 MB</div><div class="fact-lbl">macOS Universal DMG (3.70 MB app)</div></div>
        <div class="fact-pill"><div class="fact-val">60 FPS</div><div class="fact-lbl">&lt; 1% active CPU · 0 FPS sleep pause</div></div>
        <div class="fact-pill"><div class="fact-val">6 Breeds</div><div class="fact-lbl">+ Unlimited .potepup custom skins</div></div>
        <div class="fact-pill"><div class="fact-val">0 Telemetry</div><div class="fact-lbl">MIT open source · 100% offline</div></div>
      </div>
      <div class="hero-media">
        <img src="../assets/og-card.png" alt="PotePup v0.2.0 native 2.5D dog desktop pet with 61-key mechanical keyboard and DIY workshop" width="1200" height="630" decoding="async" />
      </div>
    </section>

    <section>
      <h2>Six Built-in Original Hand-Drawn Dog Breeds</h2>
      <p class="lead">Every built-in pup uses a 36×36 WebGL deformation mesh paired with crisp vector Bezier inverse-kinematics paws rendered strictly above sinking 3D keycaps.</p>
      <div class="grid-3">${breedCards}</div>
    </section>

    <section>
      <h2>Core Craft &amp; Interactive Highlights</h2>
      <div class="grid-2">
        <article class="card">
          ${renderSpriteCrop("../", "work-sheet-1.webp", 2688, 1520, [1348, 4, 1336, 752], "Four PotePup 61-key 3D mechanical keyboard themes", false)}
          <h3>61-Key 3D Mechanical Keyboard &amp; Wireless Mouse</h3>
          <p>Real-time left/right paw Bezier IK across all 61 ANSI keys, sculpted 3D wireless mouse tracking, 4 built-in keyboard colorways plus custom <code>.potepup-kb</code> packs, crevice RGB modes, and procedural WebAudio switch profiles (Soft, Red, Brown, Blue).</p>
        </article>
        <article class="card">
          ${renderSpriteCrop("../", "work-sheet-1.webp", 2688, 1520, [4, 764, 1336, 752], "PotePup Simple 3-Step Offline DIY Workshop", false)}
          <h3>Simple 3-Step DIY Workshop &amp; AI MCP Server</h3>
          <p>Paint directly on your pup with ink-preserving Alpha-Lock, upload 4 custom parts with 1-click white-background removal and 7-pin alignment, or connect <code>potepup-workshop-mcp</code> to Claude Desktop, Cursor, Codex, or Antigravity. <a href="workshop-guide/">Read the Workshop &amp; MCP Guide →</a></p>
        </article>
        <article class="card">
          ${renderSpriteCrop("../", "work-sheet-1.webp", 2688, 1520, [1348, 764, 1336, 752], "PotePup automatic gaming headset and fullscreen desktop frisbee", false)}
          <h3>Auto Gaming Headset &amp; Desktop Frisbee</h3>
          <p>CoreAudio (macOS), WASAPI (Windows), and PipeWire/PulseAudio (Linux/UOS) detect music playback after a 1.5s debounce to equip an eye-axis-aligned esports headset automatically—with zero microphone access. Toss a desktop frisbee anytime for full-body sprint-and-catch animations.</p>
        </article>
        <article class="card">
          ${renderSpriteCrop("../", "work-sheet-2.webp", 2688, 1520, [4, 4, 1336, 752], "PotePup OBS Studio green screen chroma key mode", false)}
          <h3>OBS Studio Streamer Modes &amp; Verified Privacy</h3>
          <p>Switch between transparent window capture, <code>#00FF00</code> chroma-key green screen, and desktop-tuck background capture with a clean white sticker outline. Input events stay in volatile RAM only—never logged or uploaded. <a href="obs-guide/">OBS Guide</a> · <a href="security/">Security Architecture</a>.</p>
        </article>
      </div>
    </section>

    <section>
      <h2>v${VERSION} Cross-Platform Downloads</h2>
      <p>Every official installer is built automatically in GitHub Actions and published with verifiable <code>SHA256SUMS.txt</code> digests.</p>
      <div class="grid-2">
        <div class="card">
          <span class="badge badge-tomato">macOS 12+ Universal</span>
          <h3>1.86 MB DMG · Swift + AppKit</h3>
          <p>Supports both Apple Silicon (<code>arm64</code>) and Intel (<code>x86_64</code>). Or install via Homebrew:</p>
          ${codeBlock("brew install --cask chanke17/tap/potepup", "en")}
          <p><a href="download/">View DMG, ZIP &amp; SHA-256 checksums →</a></p>
        </div>
        <div class="card">
          <span class="badge">Windows · Linux · UnionTech UOS / Kylin</span>
          <h3>Pure C++17 Native Hosts</h3>
          <p>Windows x64 <code>Setup.exe</code> (7.30 MB) &amp; <code>portable.zip</code> (5.37 MB), Linux <code>amd64</code>/<code>arm64</code> <code>.deb</code> &amp; <code>.tar.gz</code>, and dedicated UnionTech UOS 20 / Kylin V10 <code>.deb</code> packages (<code>glibc 2.28</code>, runtime WebKit2GTK <code>4.1 → 4.0</code>).</p>
          <p><a href="download/">Browse all 10 v${VERSION} installers →</a></p>
        </div>
      </div>
    </section>

    <section>
      <h2>Explore All English Documentation &amp; Guides</h2>
      <div class="grid-3">${guideLinks}</div>
    </section>
  `;

  return renderLayout({
    lang: "en",
    slug: "",
    title: `PotePup v${VERSION} — Pure-Native Open-Source 2.5D Dog Desktop Pet (macOS / Windows / Linux / UOS)`,
    description: "PotePup is a 1.86 MB DMG pure-native, MIT open-source 60FPS 2.5D dog desktop pet and 61-key mechanical keyboard companion for macOS, Windows, Linux, and UnionTech UOS with 6 hand-drawn breeds, offline DIY Workshop, and AI MCP server.",
    canonicalUrl: `${BASE_URL}/en/`,
    zhUrl: `${BASE_URL}/`,
    enUrl: `${BASE_URL}/en/`,
    rootPrefix: "../",
    breadcrumbs: [{ name: "PotePup", url: `${BASE_URL}/en/`, relHref: "./" }],
    bodyHtml
  });
}

function getGuideBlurb(slug, lang) {
  const map = {
    download: {
      en: "All 10 verified v0.2.0 installers, byte sizes, SHA-256 digests, and Homebrew cask.",
      zh: "v0.2.0 全平台 10 份原生安装包、精确字节数、SHA-256 校验与 Homebrew 命令。"
    },
    faq: {
      en: "14 verified answers on size, privacy, 6 breeds, Workshop painting, MCP, and OS permissions.",
      zh: "14 个高频实测问答：体积、零遥测隐私、6 款内置犬种、工坊涂色、MCP 与系统权限。"
    },
    "desktop-pet-guide": {
      en: "Factual guide comparing pure-native desktop pets against browser-wrapped Electron apps.",
      zh: "纯原生桌宠与 Electron 桌宠的客观架构对比、选型建议与上手流程。"
    },
    "macos-guide": {
      en: "Apple Silicon & Intel setup, Input Monitoring persistence, Gatekeeper, and CoreAudio.",
      zh: "Apple Silicon / Intel 通用安装、输入监控权限持久化、Gatekeeper 与 CoreAudio 说明。"
    },
    "linux-uos-guide": {
      en: "Ubuntu, Debian, Arch, Fedora, UnionTech UOS 20 & Kylin V10 glibc 2.28 and udev rules.",
      zh: "Ubuntu / Debian / Arch / Fedora 与统信 UOS 20 / 银河麒麟 V10 适配及 udev 规则。"
    },
    "obs-guide": {
      en: "Transparent capture, #00FF00 chroma key filters, and sticker outline for streamers.",
      zh: "OBS Studio 透明窗口捕获、#00FF00 绿幕抠像参数与白色贴纸描边配置教程。"
    },
    "workshop-guide": {
      en: "Simple 3-Step Workshop (Alpha-Lock painting & 1-click cutout) plus potepup-workshop-mcp.",
      zh: "极简 3 步皮肤工坊（防出界涂色、一键去白底、7 点对齐）与 AI MCP 接入指南。"
    },
    "custom-dog-skins": {
      en: "6 built-in hand-drawn dog breeds, .potepup v1 architecture, Border Collie painting, Bichon Frise cutout & AI MCP.",
      zh: "6 款内置手绘犬种、.potepup v1 架构、边牧防出界涂色、比熊 4 分件去白底与 AI MCP 看照片做桌宠。"
    },
    "ai-mcp-guide": {
      en: "Complete setup & 6-tool reference for potepup-workshop-mcp: turn a dog photo into a validated .potepup pet via Claude Desktop, Cursor, Codex, or Antigravity.",
      zh: "potepup-workshop-mcp 零依赖接入与 6 工具参考：Claude Desktop / Cursor / Codex / Antigravity 看照片一键生成 .potepup 桌宠。"
    },
    security: {
      en: "Zero-keylogging architecture, Secure Input, SHA-256 updater, and skin pack sandbox.",
      zh: "零按键记录架构证明、Secure Input、双重校验自更新与 .potepup 沙箱规则。"
    },
    changelog: {
      en: "Complete v0.1.0 to v0.2.0 release history, native settings redesign, and packaging milestones.",
      zh: "从 v0.1.0 到 v0.2.0 的完整版本更新记录、四标签设置重构与四平台构建里程碑。"
    }
  };
  return map[slug][lang];
}

function buildDownloadPage(lang) {
  const isEn = lang === "en";
  const rows = RELEASE_ASSETS.map((a) => `
    <tr>
      <td><strong>${esc(isEn ? a.platform : a.platformZh)}</strong><br /><span style="font-size:0.82rem;color:var(--ink-muted);">${esc(isEn ? a.arch : a.archZh)}</span></td>
      <td><a href="${PRIMARY_DL_BASE}/${a.name}" rel="noopener"><code>${a.name}</code></a>${a.recommended ? ` <span class="badge badge-tomato">${isEn ? "Recommended" : "推荐"}</span>` : ""} · <a href="${RELEASE_DL_BASE}/${a.name}" target="_blank" rel="noopener" style="font-size:0.8rem;">${isEn ? "GitHub Mirror" : "GitHub 镜像"}</a><br /><span style="font-size:0.82rem;color:var(--ink-muted);">${esc(isEn ? a.noteEn : a.noteZh)}</span></td>
      <td style="white-space:nowrap;"><strong>${a.mb}</strong><br /><span style="font-size:0.8rem;color:var(--ink-muted);">${fmtBytes(a.bytes)} B</span></td>
      <td class="sha-cell">${a.sha256}</td>
    </tr>`).join("");

  const shaVerifyMacLinux = `curl -fsSLO ${PRIMARY_DL_BASE}/SHA256SUMS.txt
# macOS
shasum -a 256 -c --ignore-missing SHA256SUMS.txt
# Linux / UnionTech UOS / Kylin
sha256sum -c --ignore-missing SHA256SUMS.txt`;

  const shaVerifyWin = `Get-FileHash .\\PotePup-Windows-x64-Setup.exe -Algorithm SHA256
# Expected: 90b2d6230a410fdb1989878c344d23e312350211fbe9273a3d8dacea10e97329`;

  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">PotePup v${VERSION} · ${isEn ? "10 Verified Native Installers" : "10 份官方实测原生安装包"}</span>
      <h1>${isEn ? `Download PotePup v${VERSION} for macOS, Windows, Linux &amp; UnionTech UOS` : `下载 PotePup v${VERSION}（macOS / Windows / Linux / 统信 UOS / 银河麒麟）`}</h1>
      <p class="lead">${isEn
        ? "All 10 official installers are built directly from MIT open-source code with exact verified byte sizes and SHA-256 digests from GitHub Releases."
        : "全部 10 份安装包均由 MIT 开源仓库自动构建，附带 GitHub Releases 实测精确字节数与完整 SHA-256 校验值，零捆绑、零遥测。"}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="${PRIMARY_DL_BASE}/PotePup-macOS-universal.dmg">macOS DMG (1.86 MB)</a>
        <a class="btn btn-dark" href="${PRIMARY_DL_BASE}/PotePup-Windows-x64-Setup.exe">Windows Setup (7.30 MB)</a>
        <a class="btn btn-secondary" href="${PRIMARY_DL_BASE}/PotePup-Linux-amd64.deb">Linux amd64.deb (4.98 MB)</a>
        <a class="btn btn-secondary" href="${PRIMARY_DL_BASE}/PotePup-UOS-amd64.deb">${isEn ? "UOS / Kylin .deb" : "统信 UOS / 麒麟 .deb"}</a>
      </div>
    </section>

    <section>
      <h2>${isEn ? "macOS Homebrew Quick Install" : "macOS Homebrew 一键安装"}</h2>
      <p>${isEn ? "Install or upgrade the signed Universal binary directly from the official Homebrew tap:" : "通过官方 Homebrew Cask 一键安装或升级 Apple Silicon &amp; Intel 通用版本："}</p>
      ${codeBlock("brew install --cask chanke17/tap/potepup", lang)}
    </section>

    <section>
      <h2>${isEn ? `Complete v${VERSION} Asset Matrix &amp; SHA-256 Checksums` : `v${VERSION} 全平台 10 份安装包与 SHA-256 校验清单`}</h2>
      <p>${isEn
        ? `Official checksum manifest: <a href="${PRIMARY_DL_BASE}/SHA256SUMS.txt" target="_blank" rel="noopener">SHA256SUMS.txt</a> (926 bytes, direct origin) · <a href="${RELEASE_TAG_URL}" target="_blank" rel="noopener">GitHub Release v${VERSION} Mirror</a>.`
        : `官方校验清单：<a href="${PRIMARY_DL_BASE}/SHA256SUMS.txt" target="_blank" rel="noopener">SHA256SUMS.txt</a>（926 字节，国内直连源）· <a href="${RELEASE_TAG_URL}" target="_blank" rel="noopener">GitHub Release v${VERSION} 备用镜像</a>。`}</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${isEn ? "Platform & Arch" : "平台与架构"}</th>
              <th>${isEn ? "Installer Package" : "安装包文件"}</th>
              <th>${isEn ? "Exact Size" : "精确大小"}</th>
              <th>SHA-256</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>${isEn ? "Verify Checksums Before Installing" : "安装前验证 SHA-256 完整性"}</h2>
      <div class="grid-2">
        <div class="card">
          <h3>macOS / Linux / UnionTech UOS</h3>
          ${codeBlock(shaVerifyMacLinux, lang)}
        </div>
        <div class="card">
          <h3>Windows PowerShell</h3>
          ${codeBlock(shaVerifyWin, lang)}
        </div>
      </div>
      <div class="callout">
        <strong>${isEn ? "Need platform-specific setup help?" : "需要分平台安装与权限指引？"}</strong>
        ${isEn
          ? `Read our <a href="../macos-guide/">macOS Setup Guide</a>, <a href="../linux-uos-guide/">Linux &amp; UnionTech UOS Guide</a>, or <a href="../security/">Security &amp; Privacy Architecture</a>.`
          : `请查看 <a href="../macos-guide/">macOS 安装与权限指南</a>、<a href="../linux-uos-guide/">Linux 与统信 UOS / 麒麟指南</a>，或 <a href="../security/">安全与隐私白皮书</a>。`}
      </div>
    </section>
  `;

  const howTo = {
    "@type": "HowTo",
    "name": isEn ? `How to download and verify PotePup v${VERSION}` : `如何下载并校验 PotePup v${VERSION}`,
    "step": [
      { "@type": "HowToStep", "name": isEn ? "Choose your OS installer" : "选择对应系统安装包", "text": isEn ? "Download the native package for macOS Universal, Windows x64, Linux amd64/arm64, or UnionTech UOS / Kylin." : "根据系统下载 macOS 通用版、Windows x64、Linux 或统信 UOS / 银河麒麟安装包。" },
      { "@type": "HowToStep", "name": isEn ? "Verify SHA-256 digest" : "验证 SHA-256 哈希", "text": isEn ? "Compare the downloaded file hash against official SHA256SUMS.txt using shasum, sha256sum, or Get-FileHash." : "使用 shasum、sha256sum 或 PowerShell Get-FileHash 核对官方 SHA256SUMS.txt。" },
      { "@type": "HowToStep", "name": isEn ? "Launch and customize" : "启动并自定义小狗", "text": isEn ? "Run PotePup, choose from 6 built-in breeds, or drop a custom .potepup pack onto the window." : "启动 PotePup，选择 6 款内置犬种，或直接拖入工坊导出的 .potepup 皮肤包。" }
    ]
  };

  return renderLayout({
    lang,
    slug: "download",
    title: isEn
      ? `Download PotePup v${VERSION} — macOS, Windows, Linux & UnionTech UOS Installers + SHA-256`
      : `下载 PotePup v${VERSION} — macOS / Windows / Linux / 统信 UOS 全平台原生安装包与 SHA-256 校验`,
    description: isEn
      ? `Download PotePup v${VERSION} pure-native installers (1.86 MB macOS Universal DMG, Windows x64 Setup/Portable, Linux .deb/.tar.gz, UnionTech UOS & Kylin .deb) with verified byte sizes, SHA-256 checksums, and Homebrew cask.`
      : `下载 PotePup v${VERSION} 全平台 10 份纯原生开源安装包（macOS 1.86 MB 通用 DMG、Windows x64、Linux 与统信 UOS / 银河麒麟 .deb），附精确字节大小、SHA-256 校验与 Homebrew 命令。`,
    canonicalUrl: isEn ? `${BASE_URL}/en/download/` : `${BASE_URL}/download/`,
    zhUrl: `${BASE_URL}/download/`,
    enUrl: `${BASE_URL}/en/download/`,
    rootPrefix: isEn ? "../../" : "../",
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: isEn ? "../" : "../" },
      { name: isEn ? "Download" : "下载中心", url: isEn ? `${BASE_URL}/en/download/` : `${BASE_URL}/download/` }
    ],
    extraSchemas: [howTo],
    bodyHtml
  });
}

function getFaqItems(lang) {
  const isEn = lang === "en";
  return [
    {
      q: isEn ? "How big is PotePup, and why is it much smaller than Electron desktop pets?" : "PotePup 安装包有多大？为什么比常见 Electron 桌宠小几十倍？",
      a: isEn
        ? "PotePup v0.2.0 ships as a 1.86 MB macOS Universal DMG (1,945,492 bytes; 3.70 MB unpacked .app supporting both Apple Silicon and Intel), a 5.37 MB portable Windows ZIP (7.30 MB Setup.exe), and ~4.98 MB Linux / UnionTech UOS .deb packages. Instead of bundling a 180–300 MB Chromium + Node.js runtime, PotePup uses thin native OS hosts (Swift + AppKit on macOS, C++17 + Win32 + WebView2 on Windows, C++17 + GTK3 + WebKit2GTK on Linux/UOS) paired with a lightweight WebGL+SVG renderer."
        : "PotePup v0.2.0 的 macOS Universal 通用版 DMG 仅 1.86 MB（1,945,492 字节，解压后 .app 为 3.70 MB，同时支持 Apple Silicon 与 Intel），Windows 绿色便携版 5.37 MB（Setup 安装包 7.30 MB），Linux / 统信 UOS .deb 包约 4.98 MB。它不打包 180–300 MB 的 Electron 运行时，而是使用纯原生系统宿主（macOS Swift/AppKit、Windows C++17/Win32+WebView2、Linux/UOS C++17/GTK3+WebKit2GTK）搭配轻量 WebGL+SVG 渲染器。"
    },
    {
      q: isEn ? "How much CPU and RAM does PotePup use while coding or gaming?" : "写代码或打游戏时，PotePup 的 CPU 与内存占用高吗？",
      a: isEn
        ? "Active 60FPS typing animation stays under 1% CPU on modern Apple Silicon and desktop x64 CPUs. When you stop typing, cursor polling throttles down to 15Hz, and when the window is hidden, locked, or covered by a fullscreen game/video, PotePup automatically pauses rendering at 0 FPS."
        : "正常 60FPS 敲键联动下 CPU 占用低于 1%；闲置时鼠标追踪自动降频至 15Hz；当窗口隐藏、系统锁屏或检测到全屏游戏/视频遮挡时，自动进入 0 FPS 休眠省电状态。"
    },
    {
      q: isEn ? "How do I use PotePup as an OBS Studio overlay with transparent or green-screen chroma key?" : "如何把 PotePup 接入 OBS Studio 做透明或绿幕直播挂件？",
      a: isEn
        ? "Open PotePup Settings -> Window & OBS. You can capture the transparent window directly, switch to #00FF00 Chroma-Key green screen mode and add a standard OBS Chroma Key filter, or enable Desktop-Tuck background capture plus the crisp white vinyl sticker outline and horizontal mirror flip."
        : "打开 PotePup「设置 -> 窗口与 OBS」即可选择三种捕获方式：直接捕获透明窗口、开启 #00FF00 纯绿幕背景并在 OBS 中添加「色度键」滤镜，或开启桌面底层捕获；同时支持一键开启白色贴纸描边与水平镜像翻转。"
    },
    {
      q: isEn ? "Does PotePup log keystrokes, read passwords, or send network telemetry?" : "PotePup 会记录打字内容、窃取密码或联网上报遥测吗？",
      a: isEn
        ? "Never. PotePup is 100% offline MIT open-source software with zero analytics and zero keylogging. Hardware scan codes drive transient 60FPS paw animations in volatile RAM and are immediately discarded. macOS Secure Event Input automatically withholds events in password fields, Windows Raw Input never calls ToUnicode, and local stats store integer counters only."
        : "绝不会。PotePup 采用 MIT 开源协议、100% 离线运行、零统计埋点与零按键记录。硬件扫描码仅在内存中瞬时驱动 60FPS 前爪与键帽动画，用完即弃；macOS 密码框启用安全输入（Secure Input）时自动静默，Windows 版绝不调用 ToUnicode，本地统计仅保存纯整数计数。"
    },
    {
      q: isEn ? "Which 6 dog breeds are built into PotePup out of the box?" : "PotePup 开箱内置哪 6 款原创手绘狗狗？",
      a: isEn
        ? "PotePup includes 6 original hand-drawn 2.5D breeds: Golden Retriever (golden), Samoyed (samoyed), authentic Black-and-Tan German Shepherd (shepherd) with realistic warm-amber almond eyes, Siberian Husky (husky), Alaskan Malamute (malamute), and Jack Russell Terrier 'Dao Ge' (jack_russell) featuring custom almond_whale lagging crescent-sclera side-eye physics."
        : "内置 6 款 100% 原创手绘 2.5D 犬种：金毛（golden）、萨摩耶（samoyed）、配拟真琥珀色杏仁眼的正宗黑背铁包金德牧（shepherd）、哈士奇（husky）、阿拉斯加（malamute），以及具备滞后半月斜眼物理（almond_whale）的杰克罗素梗·刀哥（jack_russell）。"
    },
    {
      q: isEn ? "What is a .potepup skin pack and how do I install custom breeds?" : "什么是 .potepup 皮肤包？如何导入自定义狗狗或键盘皮肤？",
      a: isEn
        ? "A .potepup file is a declarative ZIP archive (or .potepup.json bundle) containing manifest.json plus 3–4 transparent PNG/WebP sprite parts (core, tail, optional earLeft and earRight) and optional 14-zone watercolor diyZones metadata. Simply drag and drop any .potepup dog skin or .potepup-kb keyboard theme onto the PotePup window to validate and equip it offline."
        : ".potepup 是纯声明式数据压缩包（也支持 .potepup.json 单文件），包含 manifest.json 与 3–4 张透明 PNG/WebP 分件（身体、尾巴、可选左右耳）及可选 14 分区 diyZones 配置。将 .potepup 小狗包或 .potepup-kb 键盘主题直接拖入 PotePup 窗口即可离线校验并一键换肤。"
    },
    {
      q: isEn ? "How do I paint a custom pattern like a Border Collie directly in the browser?" : "不想画画，怎么在网页里直接涂一只边牧或自家花色的小狗？",
      a: isEn
        ? "Open the offline Simple 3-Step Workshop (Path A: Paint in Browser). Pick a base pup (such as Blank Pup or Samoyed) or click the Border Collie black-and-white preset, then paint on core, ears, and tail with Alpha-Lock enabled by default. Alpha-Lock keeps every brushstroke strictly inside the pup while preserving the hand-drawn ink outlines."
        : "打开纯离线「极简 3 步皮肤工坊」选择「网页直接画（路径 A）」：挑选纯白小狗或任意底稿，也可一键套用「边牧黑白」花色预设，然后在 416×416 画布上涂绘身体、双耳与尾巴。默认开启的「只涂在狗狗身上（Alpha-Lock）」会严格保留原画墨线，笔触绝不出界。"
    },
    {
      q: isEn ? "Can I upload my own drawings or photos (like a Bichon Frise) with white backgrounds?" : "我用手机拍或自己画了比熊/自家狗狗的图，带白底能直接上传吗？",
      a: isEn
        ? "Yes. Choose Path B (Upload My Art) in the Simple 3-Step Workshop, drop your 4 PNG/WebP/JPG parts into the visual upload cards, click the 1-Click White-BG Removal button (boundary flood-fill with soft anti-aliased feathering), drag the 7 color-coded alignment pins to position ears, eyes, snout, and tail, pick a paw/sock color, and export your .potepup pack."
        : "可以。在极简 3 步工坊选择「上传我的图（路径 B）」，把 4 张 PNG/WebP/JPG 拖入对应卡片后点击「一键去白底」（边界智能泛洪抠图 + 柔和抗锯齿羽化），再拖动 7 个彩色圆点对齐耳尾与五官、选好前爪和袜套配色，最后输入名字即可一键导出 .potepup。"
    },
    {
      q: isEn ? "How do I use AI agents with potepup-workshop-mcp to turn a dog photo into a skin?" : "如何通过 AI MCP（potepup-workshop-mcp）让 AI 看照片自动做狗狗皮肤？",
      a: isEn
        ? "PotePup ships a zero-dependency Node.js 20+ stdio JSON-RPC 2.0 MCP server at tools/potepup-workshop-mcp/server.mjs. Add it to Claude Desktop, Cursor, Antigravity, or Codex CLI (codex mcp add potepup-workshop -- node <path>/server.mjs), send a photo of your dog with the dog_photo_to_potepup prompt, and the agent builds and validates a ready-to-drop .potepup archive."
        : "仓库内置零第三方依赖的 Node.js 20+ stdio MCP 服务（tools/potepup-workshop-mcp/server.mjs）。将其配置到 Claude Desktop、Cursor、Antigravity 或 Codex CLI 后，发送自家狗狗照片并触发 dog_photo_to_potepup 工作流，AI 即可自动生成并通过安全校验的 .potepup 皮肤包。"
    },
    {
      q: isEn ? "Why does macOS ask for Input Monitoring permission, and does it survive updates?" : "macOS 为什么需要「输入监控」权限？更新版本后要重新授权吗？",
      a: isEn
        ? "macOS requires a single Input Monitoring permission so PotePup's dual-layer IOHIDManager + .listenOnly CGEventTap engine can react to keystrokes while you work in other apps (including CJK IME composition). No Accessibility, Microphone, or Screen Recording permission is needed. When updated via PotePup's built-in updater with consistent code signing, macOS preserves the granted permission across versions."
        : "macOS 仅需「输入监控」这一项权限，用于双层 IOHIDManager + .listenOnly CGEventTap 引擎在你切换其他软件或使用中文输入法时实时驱动小狗敲键，无需辅助功能、麦克风或录屏权限。使用签名一致的官方更新器升级时，系统会自动沿用已授予的权限。"
    },
    {
      q: isEn ? "Does PotePup run on UnionTech UOS 20, Kylin V10, and older glibc Linux distros?" : "PotePup 支持统信 UOS 20、银河麒麟 V10 和老版本 glibc 的 Linux 吗？",
      a: isEn
        ? "Yes. Official Linux and UOS packages are compiled against a Debian Buster glibc 2.28 baseline and use runtime dlopen fallback from libwebkit2gtk-4.1 to libwebkit2gtk-4.0. Dedicated PotePup-UOS-amd64.deb and PotePup-UOS-arm64.deb packages install cleanly into /opt/apps/com.chanke.potepup and ship seat-local udev input rules (99-potepup-input-uaccess.rules)."
        : "原生支持。官方 Linux 与 UOS 安装包基于 Debian Buster glibc 2.28 基线编译，并在运行时通过 dlopen 自动兼容 libwebkit2gtk-4.1 与 4.0。专用包 PotePup-UOS-amd64.deb 与 PotePup-UOS-arm64.deb 严格按规范安装至 /opt/apps/com.chanke.potepup，并附带 seat-local udev 输入规则（99-potepup-input-uaccess.rules）。"
    },
    {
      q: isEn ? "How does the automatic gaming headset work without Microphone permission?" : "听歌自动戴电竞耳机需要麦克风权限吗？原理是什么？",
      a: isEn
        ? "It requires zero Microphone permission. PotePup checks read-only system speaker output activity flags via CoreAudio (macOS), WASAPI IAudioMeterInformation (Windows), or PipeWire/PulseAudio sink-input state (Linux/UOS). After 1.5 seconds of continuous playback, your pup equips its eye-axis-aligned esports headset."
        : "完全不需要麦克风权限。PotePup 仅通过 macOS CoreAudio、Windows WASAPI 或 Linux/UOS PipeWire/PulseAudio 读取「系统扬声器是否有活跃音频输出」的只读状态位；连续播放满 1.5 秒自动过滤系统提示音并戴上眼轴校准的电竞耳机。"
    },
    {
      q: isEn ? "Does PotePup support non-QWERTY keyboard layouts and mechanical switch sounds?" : "支持非 QWERTY 键盘布局和机械键盘轴体音效吗？",
      a: isEn
        ? "Yes. On macOS, Carbon UCKeyTranslate decodes Dvorak, Colemak, AZERTY, QWERTZ, and Cyrillic keycap bubble legends accurately, while physical scan codes map cleanly to all 61 ANSI positions. Procedural WebAudio synthesis provides Off, Soft, Linear Red, Tactile Brown, and Clicky Blue switch profiles with zero audio asset bloat."
        : "支持。macOS 通过 Carbon UCKeyTranslate 精准译码 Dvorak、Colemak、AZERTY、QWERTZ 与西里尔字母等布局气泡，同时由纯代码 WebAudio 实时合成关闭、轻柔、线性红轴、段落茶轴与清脆青轴 5 档机械轴体音效，零采样体积膨胀。"
    },
    {
      q: isEn ? "How do I completely uninstall PotePup and remove local settings?" : "如何彻底卸载 PotePup 并清理本地配置目录？",
      a: isEn
        ? "macOS: Quit PotePup, remove /Applications/PotePup.app (or run brew uninstall --cask potepup), and optionally delete ~/Library/Application Support/PotePup. Windows: Run the standard Windows uninstaller and optionally delete %APPDATA%\\PotePup. Linux/UOS: Run sudo apt remove potepup (or ./uninstall.sh for tarballs) and optionally remove ~/.config/potepup."
        : "macOS：退出程序，删除 /Applications/PotePup.app（或执行 brew uninstall --cask potepup），按需删除 ~/Library/Application Support/PotePup。Windows：通过系统应用卸载程序移除，按需清理 %APPDATA%\\PotePup。Linux / UOS：执行 sudo apt remove potepup（压缩包运行 ./uninstall.sh），按需删除 ~/.config/potepup。"
    }
  ];
}

function buildFaqPage(lang) {
  const isEn = lang === "en";
  const items = getFaqItems(lang);
  const accordionHtml = items.map((item, idx) => `
    <details class="faq-item"${idx < 3 ? " open" : ""}>
      <summary>${esc(item.q)}</summary>
      <div class="faq-answer"><p>${esc(item.a)}</p></div>
    </details>`).join("");

  const faqSchema = {
    "@type": "FAQPage",
    "mainEntity": items.map((item) => ({
      "@type": "Question",
      "name": item.q,
      "acceptedAnswer": { "@type": "Answer", "text": item.a }
    }))
  };

  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">PotePup v${VERSION} · ${isEn ? "14 Verified Technical Answers" : "14 个实测核心问答"}</span>
      <h1>${isEn ? "PotePup Frequently Asked Questions (FAQ)" : "PotePup 常见问题解答（FAQ）"}</h1>
      <p class="lead">${isEn
        ? "Concrete, verifiable answers covering native bundle sizes, CPU usage, OBS streaming, zero-keylogging privacy, all 6 built-in dog breeds, Simple 3-Step Workshop painting/cutout, AI MCP setup, and macOS/Linux/UOS support."
        : "围绕安装包体积、纯原生性能、OBS 绿幕直播、零按键记录隐私、6 款内置犬种、极简 3 步工坊涂色与去白底、AI MCP 服务及 macOS / Linux / 统信 UOS 适配的可核验解答。"}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="../download/">${isEn ? `Download v${VERSION}` : `下载 v${VERSION}`}</a>
        <a class="btn btn-secondary" href="../custom-dog-skins/">${isEn ? "Custom Dog Skins" : "自定义狗狗皮肤"}</a>
        <a class="btn btn-secondary" href="../ai-mcp-guide/">${isEn ? "AI MCP Guide" : "AI MCP 接入指南"}</a>
        <a class="btn btn-secondary" href="../workshop-guide/">${isEn ? "Workshop & MCP Guide" : "工坊与 MCP 指南"}</a>
        <a class="btn btn-secondary" href="../security/">${isEn ? "Security & Privacy" : "安全与隐私详情"}</a>
      </div>
    </section>

    <section aria-label="${isEn ? "FAQ list" : "问答列表"}">
      <div class="faq-list">${accordionHtml}</div>
    </section>
  `;

  return renderLayout({
    lang,
    slug: "faq",
    title: isEn
      ? "PotePup FAQ — Size, Privacy, OBS Streaming, 6 Breeds, DIY Workshop & MCP"
      : "PotePup 常见问题（FAQ）— 体积、零遥测隐私、OBS 直播、6 款犬种与工坊 MCP",
    description: isEn
      ? "14 verifiable answers about PotePup v0.2.0: 1.86 MB macOS DMG size, zero keylogging privacy, OBS #00FF00 chroma key, 6 built-in dog breeds, Alpha-Lock workshop painting, potepup-workshop-mcp, and Linux/UOS glibc 2.28."
      : "14 个关于 PotePup v0.2.0 的实测问答：1.86 MB macOS 原生体积、零按键记录隐私、OBS 绿幕抠像、6 大手绘犬种、防出界涂色与去白底工坊、AI MCP 及统信 UOS 适配。",
    canonicalUrl: isEn ? `${BASE_URL}/en/faq/` : `${BASE_URL}/faq/`,
    zhUrl: `${BASE_URL}/faq/`,
    enUrl: `${BASE_URL}/en/faq/`,
    rootPrefix: isEn ? "../../" : "../",
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: "../" },
      { name: isEn ? "FAQ" : "常见问题", url: isEn ? `${BASE_URL}/en/faq/` : `${BASE_URL}/faq/` }
    ],
    extraSchemas: [faqSchema],
    bodyHtml
  });
}

function buildDesktopPetGuide(lang) {
  const isEn = lang === "en";
  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">${isEn ? "Architecture & Selection Guide" : "架构选型与上手指南"}</span>
      <h1>${isEn ? "Pure-Native vs. Browser/Electron Desktop Dog Companions" : "纯原生与 Electron 桌面狗狗伴侣深度对比与选型指南"}</h1>
      <p class="lead">${isEn
        ? "Desktop pets sit on your screen for hours beside IDEs, terminals, writing tools, and games. Here is a factual engineering breakdown of how pure-native OS hosts compare to bundled-browser wrappers and how to set up a lightweight 60FPS dog companion."
        : "桌宠会长时间驻留在编辑器、终端、写作软件与游戏画面旁。本文从安装包体积、常驻 CPU/内存、键鼠动力学、隐私权限与自定义扩展五个工程维度，客观对比纯原生桌宠与 Electron 封装方案。"}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="../download/">${isEn ? `Get PotePup v${VERSION}` : `下载 PotePup v${VERSION}`}</a>
        <a class="btn btn-dark" href="${isEn ? "../../" : "../"}#live-demo">${isEn ? "Try Live in Browser" : "浏览器 1:1 试玩"}</a>
      </div>
    </section>

    <section>
      <h2>${isEn ? "Factual Engineering Comparison" : "客观工程指标对比"}</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${isEn ? "Dimension" : "对比维度"}</th>
              <th>PotePup (${isEn ? "Pure Native" : "纯原生架构"})</th>
              <th>${isEn ? "Electron / Bundled-Browser Pets" : "Electron / 内置浏览器类桌宠"}</th>
              <th>${isEn ? "2D Static Sprite Overlays" : "传统 2D 静态贴图挂件"}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>${isEn ? "macOS Installer Size" : "macOS 安装包体积"}</strong></td>
              <td><strong>1.86 MB DMG</strong> (3.70 MB Universal .app)</td>
              <td>180–300 MB (bundled Chromium + Node.js)</td>
              <td>10–40 MB (often single-OS)</td>
            </tr>
            <tr>
              <td><strong>${isEn ? "Native Host Stack" : "原生宿主技术栈"}</strong></td>
              <td>Swift/AppKit (macOS), C++17 Win32/WebView2 (Win), C++17 GTK3/WebKit2GTK (Linux/UOS)</td>
              <td>Node.js + Chromium multi-process runtime</td>
              <td>Platform-specific scripts or game engines</td>
            </tr>
            <tr>
              <td><strong>${isEn ? "Active CPU & Idle Sleep" : "活跃 CPU 与闲置休眠"}</strong></td>
              <td>&lt; 1% CPU @ 60FPS, 15Hz idle cursor throttle, 0 FPS fullscreen/lock pause</td>
              <td>250–600 MB RAM baseline, continuous compositor overhead</td>
              <td>Fixed polling loop</td>
            </tr>
            <tr>
              <td><strong>${isEn ? "Keyboard & Mouse Rig" : "键鼠联动与动力学"}</strong></td>
              <td>61-key 3D ANSI keyboard Bezier IK paws (strictly above sinking keycaps) + 3D wireless mouse</td>
              <td>Basic 2-frame paw toggle</td>
              <td>2-key alternating tap sprites</td>
            </tr>
            <tr>
              <td><strong>${isEn ? "Customization & Validation" : "皮肤自定义与安全校验"}</strong></td>
              <td>Offline Simple 3-Step Workshop + 14-zone DIY + <code>potepup-workshop-mcp</code> + zero-script validator</td>
              <td>Manual asset folder edits or remote stores</td>
              <td>Unvalidated loose PNG folders</td>
            </tr>
            <tr>
              <td><strong>${isEn ? "Privacy & Permissions" : "隐私与系统权限"}</strong></td>
              <td>100% offline, zero telemetry, single Input Monitoring permission, zero Mic / Screen Recording</td>
              <td>Often bundles analytics or remote update servers</td>
              <td>Varies by project</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section>
      <h2>${isEn ? "Quick 4-Step Setup for Coding, Writing & Streaming" : "四步开启轻量 60FPS 桌面伴侣体验"}</h2>
      <ol class="step-list">
        <li><strong>${isEn ? "Test in Browser First (Zero Install)" : "零安装浏览器先试玩"}</strong><br />${isEn ? "Try the exact same WebGL+SVG stage on our homepage Live Demo using your physical keyboard and mouse before installing anything." : "在官网首页「在线实时试玩」直接用真实键盘和鼠标体验与桌面端完全一致的 60FPS 渲染舞台。"}</li>
        <li><strong>${isEn ? "Install Your Native OS Build" : "安装对应平台原生包"}</strong><br />${isEn ? "Download from our <a href='../download/'>Download Center</a> (macOS Universal, Windows x64, Linux, or UnionTech UOS / Kylin) and verify SHA-256." : "前往 <a href='../download/'>下载中心</a> 获取 macOS / Windows / Linux / 统信 UOS 原生包并核对 SHA-256。"}</li>
        <li><strong>${isEn ? "Pick a Breed or Paint Your Own Dog" : "挑选内置犬种或定制自家小狗"}</strong><br />${isEn ? "Switch between 6 built-in hand-drawn dogs in the 4-tab settings panel, or paint/upload your own dog with our <a href='../custom-dog-skins/'>Custom Dog Skins Guide</a> and <a href='../workshop-guide/'>Simple 3-Step Workshop</a>." : "在四标签设置面板切换 6 款内置手绘小狗，或参考 <a href='../custom-dog-skins/'>自定义狗狗皮肤指南</a> 与 <a href='../workshop-guide/'>极简 3 步皮肤工坊</a> 涂色或上传自定义犬种。"}</li>
        <li><strong>${isEn ? "Tune Focus & OBS Controls" : "按场景微调专注与直播模式"}</strong><br />${isEn ? "Enable Fullscreen Auto-Hide when gaming, toggle <code>⌥⌘H</code> anytime, or switch to OBS transparent/#00FF00 mode via our <a href='../obs-guide/'>OBS Guide</a>." : "打游戏时开启全屏自动避让、随时 <code>⌥⌘H</code> 一键显隐，或按 <a href='../obs-guide/'>OBS 直播指南</a> 开启绿幕/透明捕获。"}</li>
      </ol>
    </section>
  `;

  const articleSchema = {
    "@type": "Article",
    "headline": isEn ? "Pure-Native vs. Browser/Electron Desktop Dog Companions" : "纯原生与 Electron 桌面狗狗伴侣深度对比与选型指南",
    "datePublished": "2026-12-24",
    "dateModified": LASTMOD,
    "author": { "@id": `${BASE_URL}/#organization` },
    "publisher": { "@id": `${BASE_URL}/#organization` },
    "image": OG_IMAGE_URL
  };
  const howToSchema = {
    "@type": "HowTo",
    "name": isEn ? "How to set up a lightweight native dog desktop pet" : "如何配置轻量纯原生狗狗桌宠",
    "step": [
      { "@type": "HowToStep", "name": isEn ? "Test in browser" : "在线试玩体验", "text": isEn ? "Preview the 1:1 WebGL+SVG stage online." : "先在官网 1:1 实时试玩 60FPS 舞台。" },
      { "@type": "HowToStep", "name": isEn ? "Install native binary" : "安装原生客户端", "text": isEn ? "Install the v0.2.0 native build for macOS, Windows, Linux, or UOS." : "下载对应系统的 v0.2.0 原生安装包。" },
      { "@type": "HowToStep", "name": isEn ? "Customize breed & keyboard" : "定制犬种与键盘", "text": isEn ? "Choose a built-in breed or drop a .potepup / .potepup-kb pack." : "选择 6 款内置犬种或拖入 .potepup / .potepup-kb 主题包。" }
    ]
  };

  return renderLayout({
    lang,
    slug: "desktop-pet-guide",
    title: isEn
      ? "Desktop Pet Guide — Pure-Native vs. Electron Dog Companions | PotePup"
      : "狗狗桌宠选型与使用指南 — 纯原生 vs Electron 架构对比 | PotePup",
    description: isEn
      ? "Factual architecture comparison between pure-native 2.5D desktop pets (1.86 MB macOS DMG, < 1% CPU) and Electron wrappers, plus a 4-step setup guide for developers and streamers."
      : "客观对比纯原生 2.5D 狗狗桌宠（1.86 MB macOS DMG、< 1% CPU）与 Electron 封装桌宠的架构差异，并附开发者与主播四步上手教程。",
    canonicalUrl: isEn ? `${BASE_URL}/en/desktop-pet-guide/` : `${BASE_URL}/desktop-pet-guide/`,
    zhUrl: `${BASE_URL}/desktop-pet-guide/`,
    enUrl: `${BASE_URL}/en/desktop-pet-guide/`,
    rootPrefix: isEn ? "../../" : "../",
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: "../" },
      { name: isEn ? "Desktop Pet Guide" : "桌宠指南", url: isEn ? `${BASE_URL}/en/desktop-pet-guide/` : `${BASE_URL}/desktop-pet-guide/` }
    ],
    extraSchemas: [articleSchema, howToSchema],
    bodyHtml
  });
}

function buildMacosGuide(lang) {
  const isEn = lang === "en";
  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">macOS 12+ · Apple Silicon (arm64) + Intel (x86_64)</span>
      <h1>${isEn ? "PotePup macOS Guide — Universal Install, Input Monitoring & CoreAudio" : "PotePup macOS 完整安装与权限指南（Apple Silicon &amp; Intel 通用）"}</h1>
      <p class="lead">${isEn
        ? "Built in pure Swift + AppKit with a 1.86 MB Universal DMG (3.70 MB app). Learn how to install via DMG or Homebrew, grant Input Monitoring cleanly once, handle Gatekeeper, and locate local data files."
        : "纯 Swift + AppKit 原生打造，Universal 双架构 DMG 仅 1.86 MB（解压后 .app 3.70 MB）。本指南详解安装步骤、单一「输入监控」权限持久化、Gatekeeper 首次放行与 CoreAudio 自动耳机机制。"}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="${PRIMARY_DL_BASE}/PotePup-macOS-universal.dmg">${isEn ? "Download macOS Universal DMG (1.86 MB)" : "下载 macOS 通用 DMG（1.86 MB）"}</a>
        <a class="btn btn-secondary" href="../download/">${isEn ? "All Checksums" : "查看校验值"}</a>
      </div>
    </section>

    <section>
      <h2>${isEn ? "1. Install via Homebrew or Universal DMG" : "1. 通过 Homebrew 或通用 DMG 安装"}</h2>
      <div class="grid-2">
        <div class="card">
          <h3>Homebrew Cask</h3>
          ${codeBlock("brew install --cask chanke17/tap/potepup", lang)}
          <p>${isEn ? "Automatically installs the Universal binary into <code>/Applications/PotePup.app</code>." : "自动拉取 Universal 双架构版本并安装至 <code>/Applications/PotePup.app</code>。"}</p>
        </div>
        <div class="card">
          <h3>${isEn ? "Manual DMG Install" : "手动 DMG 安装"}</h3>
          <p>${isEn ? "Open <code>PotePup-macOS-universal.dmg</code> (1,945,492 bytes), drag <code>PotePup.app</code> to <code>/Applications</code>, then launch from Applications or Spotlight." : "双击 <code>PotePup-macOS-universal.dmg</code>（1,945,492 字节），将 <code>PotePup.app</code> 拖入「应用程序」文件夹后启动即可。"}</p>
        </div>
      </div>
    </section>

    <section>
      <h2>${isEn ? "2. Gatekeeper First-Launch Note" : "2. Gatekeeper 首次打开说明"}</h2>
      <p>${isEn
        ? "If macOS displays an unidentified-developer prompt on a community or self-built binary, right-click <code>PotePup.app</code> -> <strong>Open</strong>, or clear the download quarantine attribute after verifying SHA-256:"
        : "若在社区构建或本地自编译版本上遇到 macOS Gatekeeper 拦截，在核对完 SHA-256 后，可右键点击 <code>PotePup.app</code> 选择「打开」，或在终端清除隔离属性："}</p>
      ${codeBlock("xattr -dr com.apple.quarantine /Applications/PotePup.app", lang)}
    </section>

    <section>
      <h2>${isEn ? "3. Single Input Monitoring Permission & Update Persistence" : "3. 单一「输入监控」权限与升级持久化"}</h2>
      <div class="card">
        <p>${isEn
          ? "PotePup uses a dual-layer <code>IOHIDManager</code> + <code>.listenOnly</code> <code>CGEventTap</code> input engine so typing works smoothly across all apps and Chinese/Japanese/Korean IME composition. Open <strong>System Settings -> Privacy &amp; Security -> Input Monitoring</strong> and toggle <strong>PotePup</strong> on."
          : "PotePup 采用 <code>IOHIDManager</code> + <code>.listenOnly</code> <code>CGEventTap</code> 双层去重引擎，完整穿透中文/日文/韩文输入法组合态。前往「系统设置 -> 隐私与安全性 -> 输入监控」勾选 <strong>PotePup</strong> 即可。"}</p>
        <ul>
          <li><strong>${isEn ? "Zero extra permissions" : "零多余权限"}:</strong> ${isEn ? "Never asks for Accessibility, Microphone, or Screen Recording." : "绝不申请辅助功能、麦克风或屏幕录制权限。"}</li>
          <li><strong>${isEn ? "Permission persistence across updates" : "版本更新保持权限不掉"}:</strong> ${isEn ? "Always keep PotePup inside <code>/Applications/PotePup.app</code> and update via the built-in <code>UpdaterController</code> (which checks both SHA-256 and <code>SecStaticCodeCheckValidity</code> Designated Requirements). Keeping the bundle path and code signature requirement stable preserves macOS TCC trust across upgrades." : "请保持程序位于 <code>/Applications/PotePup.app</code> 并通过内置安全更新器升级（强制校验 SHA-256 与 Designated Requirement）。稳定的路径与签名标识可让 macOS TCC 权限在升级后持续有效。"}</li>
          <li><strong>${isEn ? "Secure Input respected" : "自动避让密码框"}:</strong> ${isEn ? "When macOS <code>IsSecureEventInputEnabled()</code> is active (passwords, Keychain, sudo), key events are withheld by the OS automatically." : "系统密码框、sudo 或钥匙串触发 <code>IsSecureEventInputEnabled()</code> 时，系统底层自动静默输入事件。"}</li>
        </ul>
      </div>
    </section>

    <section>
      <h2>${isEn ? "4. CoreAudio Auto Headset, Hotkeys & Local Data Directory" : "4. CoreAudio 自动耳机、快捷键与本地数据目录"}</h2>
      <div class="grid-2">
        <div class="card">
          <h3>${isEn ? "CoreAudio 1.5s Auto Gaming Headset" : "CoreAudio 1.5 秒听歌自动戴耳机"}</h3>
          <p>${isEn ? "PotePup reads read-only CoreAudio device output state (never Microphone input). After 1.5 seconds of continuous music or podcast playback, your pup automatically puts on its eye-axis-calibrated esports headset and nods to the beat." : "通过 CoreAudio 只读扬声器输出活跃标志（零麦克风访问），连续播放音乐满 1.5 秒自动过滤系统提示音，触发小狗佩戴眼轴校准电竞耳机。"}</p>
        </div>
        <div class="card">
          <h3>${isEn ? "Local Data Directory & Shortcuts" : "本地数据目录与常用快捷键"}</h3>
          <ul>
            <li><strong>${isEn ? "Data Directory" : "本地数据目录"}:</strong> <code>~/Library/Application Support/PotePup</code></li>
            <li><strong>${isEn ? "4-Tab Preferences" : "四标签设置面板"}:</strong> <code>⌘,</code></li>
            <li><strong>${isEn ? "Global Show / Hide" : "全局一键显隐"}:</strong> <code>⌥⌘H</code></li>
            <li><strong>${isEn ? "Fullscreen Auto-Hide" : "全屏游戏/视频自动避让"}:</strong> ${isEn ? "Read-only <code>CGWindowListCopyWindowInfo</code> bounds check (0 FPS pause, zero Screen Recording permission)." : "只读窗口矩形边界比对，全屏自动 0 FPS 暂停，无需录屏权限。"}</li>
          </ul>
        </div>
      </div>
    </section>
  `;

  const articleSchema = {
    "@type": "Article",
    "headline": isEn ? "PotePup macOS Guide — Universal Install, Input Monitoring & CoreAudio" : "PotePup macOS 完整安装与权限指南",
    "datePublished": "2026-12-24",
    "dateModified": LASTMOD,
    "author": { "@id": `${BASE_URL}/#organization` },
    "publisher": { "@id": `${BASE_URL}/#organization` },
    "image": OG_IMAGE_URL
  };
  const howToSchema = {
    "@type": "HowTo",
    "name": isEn ? "How to install PotePup on macOS" : "如何在 macOS 上安装 PotePup",
    "step": [
      { "@type": "HowToStep", "name": isEn ? "Install DMG or Homebrew Cask" : "通过 DMG 或 Homebrew 安装", "text": "brew install --cask chanke17/tap/potepup" },
      { "@type": "HowToStep", "name": isEn ? "Enable Input Monitoring" : "开启输入监控权限", "text": isEn ? "Enable PotePup in System Settings -> Privacy & Security -> Input Monitoring." : "在系统设置 -> 隐私与安全性 -> 输入监控中勾选 PotePup。" },
      { "@type": "HowToStep", "name": isEn ? "Open Settings (Cmd+,)" : "打开设置面板", "text": isEn ? "Choose from 6 built-in breeds or drag a .potepup skin onto the stage." : "按 ⌘, 打开四标签设置面板或直接拖入 .potepup 皮肤。" }
    ]
  };

  return renderLayout({
    lang,
    slug: "macos-guide",
    title: isEn
      ? "PotePup macOS Guide — Apple Silicon & Intel Install, Input Monitoring & CoreAudio"
      : "PotePup macOS 安装与权限指南 — Apple Silicon 通用版、输入监控与 CoreAudio",
    description: isEn
      ? "Complete macOS 12+ guide for PotePup v0.2.0: 1.86 MB Universal DMG, Homebrew cask, Input Monitoring permission persistence, Gatekeeper, CoreAudio auto headset, and ~/Library/Application Support/PotePup."
      : "PotePup v0.2.0 macOS 12+ 完整指南：1.86 MB 通用 DMG 与 Homebrew 安装、输入监控权限持久化、Gatekeeper 说明、CoreAudio 自动耳机与本地数据目录。",
    canonicalUrl: isEn ? `${BASE_URL}/en/macos-guide/` : `${BASE_URL}/macos-guide/`,
    zhUrl: `${BASE_URL}/macos-guide/`,
    enUrl: `${BASE_URL}/en/macos-guide/`,
    rootPrefix: isEn ? "../../" : "../",
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: "../" },
      { name: isEn ? "macOS Guide" : "macOS 指南", url: isEn ? `${BASE_URL}/en/macos-guide/` : `${BASE_URL}/macos-guide/` }
    ],
    extraSchemas: [articleSchema, howToSchema],
    bodyHtml
  });
}

function buildLinuxUosGuide(lang) {
  const isEn = lang === "en";
  const udevSnippet = `# /etc/udev/rules.d/99-potepup-input-uaccess.rules
SUBSYSTEM=="input", KERNEL=="event*", ENV{ID_INPUT_KEYBOARD}=="1", TAG+="uaccess"
SUBSYSTEM=="input", KERNEL=="event*", ENV{ID_INPUT_MOUSE}=="1", TAG+="uaccess"
SUBSYSTEM=="input", KERNEL=="event*", ENV{ID_INPUT_TOUCHPAD}=="1", TAG+="uaccess"`;

  const installDebCmd = `# Ubuntu 22.04 / 24.04 / Debian (amd64)
sudo apt install ./PotePup-Linux-amd64.deb

# UnionTech UOS 20 / Kylin V10 (amd64: x86_64/Hygon/Zhaoxin, or arm64: Kunpeng/Phytium/Kirin)
sudo dpkg -i PotePup-UOS-amd64.deb
sudo apt-get install -f`;

  const installTarCmd = `# Arch Linux / Fedora / Generic Linux tar.gz
tar -xzf PotePup-Linux-x86_64.tar.gz
cd PotePup-Linux-x86_64
./install.sh`;

  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">Linux · Ubuntu · Debian · Arch · Fedora · ${isEn ? "UnionTech UOS 20 & Kylin V10" : "统信 UOS 20 &amp; 银河麒麟 V10"}</span>
      <h1>${isEn ? "PotePup Linux, UnionTech UOS & Kylin OS Guide" : "PotePup Linux、统信 UOS 20 与银河麒麟 V10 原生安装指南"}</h1>
      <p class="lead">${isEn
        ? "Built in pure C++17 + GTK3 + WebKit2GTK against a Debian Buster glibc 2.28 baseline with automatic runtime WebKit2GTK 4.1 -> 4.0 fallback—one clean native architecture spanning modern Ubuntu 24.04, Arch, Fedora, UnionTech UOS 20, and Kylin V10."
        : "采用纯 C++17 + GTK3 + WebKit2GTK 架构，基于 Debian Buster glibc 2.28 基线编译并在运行时自动完成 WebKit2GTK 4.1 -> 4.0 回退，一套原生架构平滑覆盖 Ubuntu 22.04/24.04、Debian、Arch、Fedora、统信 UOS 20 与银河麒麟 V10。"}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="${PRIMARY_DL_BASE}/PotePup-Linux-amd64.deb">Linux amd64.deb (4.98 MB)</a>
        <a class="btn btn-dark" href="${PRIMARY_DL_BASE}/PotePup-UOS-amd64.deb">${isEn ? "UOS / Kylin amd64.deb" : "统信 UOS / 麒麟 amd64.deb"}</a>
        <a class="btn btn-secondary" href="../download/">${isEn ? "ARM64 & Tarballs" : "查看 ARM64 与压缩包"}</a>
      </div>
    </section>

    <section>
      <h2>${isEn ? "1. Distribution & Domestic OS Installation" : "1. 主流发行版与国产操作系统安装"}</h2>
      <div class="grid-2">
        <div class="card">
          <h3>Ubuntu / Debian / ${isEn ? "UnionTech UOS / Kylin" : "统信 UOS / 银河麒麟"} (.deb)</h3>
          ${codeBlock(installDebCmd, lang)}
          <p>${isEn
            ? "Dedicated UOS/Kylin packages follow the standard <code>/opt/apps/com.chanke.potepup</code> bundle hierarchy with desktop entry and icons for both <code>amd64</code> (x86_64/Hygon/Zhaoxin) and <code>arm64</code> (Kunpeng/Phytium/Kirin)."
            : "统信 UOS / 银河麒麟专用 <code>.deb</code> 严格遵循 <code>/opt/apps/com.chanke.potepup</code> 目录规范，完整支持 <code>amd64</code>（x86_64 / 海光 / 兆芯）与 <code>arm64</code>（鲲鹏 / 飞腾 / 麒麟）。"}</p>
        </div>
        <div class="card">
          <h3>Arch Linux / Fedora / Generic (.tar.gz)</h3>
          ${codeBlock(installTarCmd, lang)}
          <p>${isEn
            ? "Includes <code>install.sh</code>, <code>uninstall.sh</code>, XDG desktop entry, and icon files. Config is stored at <code>~/.config/potepup/config.json</code>."
            : "内置 <code>install.sh</code>、<code>uninstall.sh</code>、XDG 桌面入口与图标，用户配置保存在 <code>~/.config/potepup/config.json</code>。"}</p>
        </div>
      </div>
    </section>

    <section>
      <h2>${isEn ? "2. glibc 2.28 Baseline & Runtime WebKit2GTK 4.1 -> 4.0 Fallback" : "2. glibc 2.28 兼容基线与 WebKit2GTK 4.1 -> 4.0 运行时回退"}</h2>
      <div class="card">
        <p>${isEn
          ? "Many Linux desktop apps fail on UnionTech UOS 20, Kylin V10, or Debian 11 due to newer glibc symbols or hard-linked <code>libwebkit2gtk-4.1</code> vs <code>libwebkit2gtk-4.0</code> ABI splits. PotePup solves both at the binary level:"
          : "许多 Linux 桌面程序在统信 UOS 20、银河麒麟 V10 或 Debian 11 上无法启动，根源在于高版本 glibc 符号依赖或 <code>libwebkit2gtk-4.1</code> / <code>4.0</code> 硬链接冲突。PotePup 在二进制层面彻底解决这两大痛点："}</p>
        <ul>
          <li><strong><code>glibc 2.28</code> ${isEn ? "compile baseline" : "编译基线"}:</strong> ${isEn ? "Built in a clean Debian Buster container so binaries run across glibc 2.28 through 2.40+ without symbol errors." : "在纯净 Debian Buster 环境编译，可在 glibc 2.28 至 2.40+ 全系发行版零报错直接运行。"}</li>
          <li><strong>${isEn ? "Dynamic <code>dlopen</code> WebKit2GTK loader" : "运行时 <code>dlopen</code> 动态加载 WebKit2GTK"}:</strong> ${isEn ? "Tries <code>libwebkit2gtk-4.1.so.0</code> first (Ubuntu 24.04 / Debian 12 / Fedora) and falls back seamlessly to <code>libwebkit2gtk-4.0.so.37</code> (Ubuntu 22.04 / UOS 20 / Kylin V10)." : "启动时优先加载 <code>libwebkit2gtk-4.1.so.0</code>（Ubuntu 24.04 / Debian 12 / Fedora），若不存在则无感回退至 <code>libwebkit2gtk-4.0.so.37</code>（UOS 20 / 银河麒麟 V10 / Debian 11）。"}</li>
          <li><strong>${isEn ? "Audio & Compositor" : "音频与透明合成"}:</strong> ${isEn ? "Uses GTK3 RGBA Visual + Cairo transparent windowing and PipeWire/PulseAudio (<code>pactl</code> + <code>/proc/asound</code> fallback) for 1.5s auto headset detection." : "基于 GTK3 RGBA Visual + Cairo 透明合成窗口，搭配 PipeWire / PulseAudio（含 <code>/proc/asound</code> 回退）实现 1.5 秒听歌自动戴耳机。"}</li>
        </ul>
      </div>
    </section>

    <section>
      <h2>${isEn ? "3. X11, Wayland & Seat-Local udev Input Rules" : "3. X11、Wayland 与本地 udev 输入规则"}</h2>
      <p>${isEn
        ? "On X11 sessions, PotePup uses <code>XRecord</code> (<code>libxtst</code>) / <code>XQueryKeymap</code> physical keycodes with zero root privileges. On Wayland or systems that inspect seat-local evdev metadata, the official packages install <code>99-potepup-input-uaccess.rules</code> (granting active local-seat read access only, with zero write elevation):"
        : "在 X11 会话下，PotePup 使用 <code>XRecord</code>（<code>libxtst</code>）/ <code>XQueryKeymap</code> 物理键码，无需 root 权限；在纯 Wayland 会话下可平滑降级，同时官方安装包附带 seat-local 只读 <code>udev</code> 规则（<code>99-potepup-input-uaccess.rules</code>），仅授予当前本地登录桌面会话只读访问权限："}</p>
      ${codeBlock(udevSnippet, lang)}
      ${codeBlock("sudo udevadm control --reload-rules && sudo udevadm trigger --subsystem-match=input", lang)}
    </section>
  `;

  const articleSchema = {
    "@type": "Article",
    "headline": isEn ? "PotePup Linux, UnionTech UOS & Kylin OS Guide" : "PotePup Linux、统信 UOS 20 与银河麒麟 V10 原生安装指南",
    "datePublished": "2026-12-24",
    "dateModified": LASTMOD,
    "author": { "@id": `${BASE_URL}/#organization` },
    "publisher": { "@id": `${BASE_URL}/#organization` },
    "image": OG_IMAGE_URL
  };
  const howToSchema = {
    "@type": "HowTo",
    "name": isEn ? "How to install PotePup on Linux, UnionTech UOS, or Kylin OS" : "如何在 Linux、统信 UOS 或银河麒麟上安装 PotePup",
    "step": [
      { "@type": "HowToStep", "name": isEn ? "Download the matching .deb or .tar.gz" : "下载对应架构的 .deb 或 .tar.gz", "text": isEn ? "Choose Linux amd64/arm64 or UOS amd64/arm64 from v0.2.0 releases." : "从 v0.2.0 下载 Linux 或统信 UOS / 麒麟专用安装包。" },
      { "@type": "HowToStep", "name": isEn ? "Install package" : "执行安装命令", "text": "sudo apt install ./PotePup-Linux-amd64.deb" },
      { "@type": "HowToStep", "name": isEn ? "Reload udev rules if needed" : "按需刷新 udev 输入规则", "text": "sudo udevadm control --reload-rules && sudo udevadm trigger --subsystem-match=input" }
    ]
  };

  return renderLayout({
    lang,
    slug: "linux-uos-guide",
    title: isEn
      ? "PotePup Linux, UnionTech UOS 20 & Kylin V10 Guide — glibc 2.28, WebKit2GTK & udev"
      : "PotePup Linux 与统信 UOS 20 / 银河麒麟 V10 指南 — glibc 2.28、WebKit2GTK 与 udev 规则",
    description: isEn
      ? "Install PotePup v0.2.0 native C++17 GTK3 builds on Ubuntu 22.04/24.04, Debian, Arch, Fedora, UnionTech UOS 20, and Kylin V10 with glibc 2.28 compatibility, /opt/apps/com.chanke.potepup, WebKit2GTK 4.1->4.0 fallback, and 99-potepup-input-uaccess.rules."
      : "在 Ubuntu、Debian、Arch、Fedora、统信 UOS 20 与银河麒麟 V10 上安装 PotePup v0.2.0 纯原生 C++17 客户端：glibc 2.28 兼容、/opt/apps/com.chanke.potepup 规范、WebKit2GTK 4.1->4.0 自动回退与 udev 规则。",
    canonicalUrl: isEn ? `${BASE_URL}/en/linux-uos-guide/` : `${BASE_URL}/linux-uos-guide/`,
    zhUrl: `${BASE_URL}/linux-uos-guide/`,
    enUrl: `${BASE_URL}/en/linux-uos-guide/`,
    rootPrefix: isEn ? "../../" : "../",
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: "../" },
      { name: isEn ? "Linux & UOS Guide" : "Linux / 统信 UOS", url: isEn ? `${BASE_URL}/en/linux-uos-guide/` : `${BASE_URL}/linux-uos-guide/` }
    ],
    extraSchemas: [articleSchema, howToSchema],
    bodyHtml
  });
}

function buildObsGuide(lang) {
  const isEn = lang === "en";
  const obsFaqs = [
    {
      q: isEn ? "Should I use Transparent Window Capture or #00FF00 Chroma Key in OBS?" : "OBS 里选「透明窗口捕获」还是「#00FF00 绿幕抠像」更好？",
      a: isEn
        ? "Use Transparent Window Capture first if your OS and OBS version support alpha window capture (macOS ScreenCaptureKit or Windows Graphics Capture)—it preserves soft shadows and RGB keycap glow with zero color spill. Use #00FF00 Chroma Key when capturing on older drivers, multi-scene setups, or when you want a crisp white sticker outline over busy game footage."
        : "如果系统与 OBS 支持透明通道捕获（macOS ScreenCaptureKit 或 Windows WGC），优先用透明窗口捕获，能完整保留柔和投影与键盘缝隙 RGB 光晕；若需要最稳定的全平台兼容或在复杂游戏画面上更醒目，可开启 #00FF00 绿幕模式并勾选白色贴纸描边。"
    },
    {
      q: isEn ? "Will my passwords or private messages show up in PotePup keycap bubbles on stream?" : "直播时开启按键气泡，会不会不小心把密码暴露在直播画面里？",
      a: isEn
        ? "macOS Secure Event Input automatically suppresses key events inside password fields, and you can disable keycap letter bubbles with one click in Settings -> Interaction while keeping full 61-key paw animations active."
        : "macOS 密码框启用安全输入时底层会自动静默事件；直播期间也可以在「设置 -> 互动」里一键关闭按键字母气泡，仅保留 61 键真实前爪落键动画，彻底杜绝误露。"
    },
    {
      q: isEn ? "How do I resize PotePup cleanly for 1080p or 4K OBS scenes?" : "在 1080p 或 4K OBS 场景里怎么放大而不模糊？",
      a: isEn
        ? "PotePup renders into a fixed 1620×1416 high-DPI GPU backing buffer across 50%–150% stepless zoom, so scaling the pup inside PotePup Settings keeps vector paws, eyes, and 3D keycaps razor-sharp in OBS."
        : "PotePup 在 50%–150% 无级缩放下固定采用 1620×1416 高分 GPU 缓冲渲染，直接在 PotePup 设置里调大尺寸再接入 OBS，前爪、眼神与 3D 键帽在 1080p/4K 画面下依然锐利。"
    }
  ];

  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">OBS Studio · Bilibili · Twitch · YouTube</span>
      <h1>${isEn ? "OBS Studio Streaming Guide — Transparent Overlay & #00FF00 Chroma Key" : "OBS Studio 直播配置指南 — 透明窗口捕获与 #00FF00 绿幕抠像"}</h1>
      <p class="lead">${isEn
        ? "Add a responsive 60FPS dog companion to your Bilibili, Twitch, or YouTube stream with real 61-key mechanical keyboard paws, 3D mouse glides, automatic music headset, white sticker outline, and horizontal flip."
        : "三分钟把 60FPS 真实 61 键机械键盘 + 3D 鼠标联动小狗接入 B 站、Twitch 或 YouTube 直播间，支持透明窗口捕获、#00FF00 纯绿幕抠像、桌面隐藏后台捕获、白色贴纸外描边与镜像翻转。"}</p>
      <div class="hero-media">
        ${renderSpriteCrop(isEn ? "../../" : "../", "work-sheet-2.webp", 2688, 1520, [4, 4, 1336, 752], "PotePup OBS Studio #00FF00 green screen chroma key streamer overlay", true)}
      </div>
    </section>

    <section>
      <h2>${isEn ? "Method 1: Transparent Window Capture (Zero Spill)" : "方案一：透明窗口直接捕获（保留完整投影与 RGB 光晕）"}</h2>
      <ol class="step-list">
        <li><strong>${isEn ? "Keep PotePup in Standard Transparent Mode" : "保持 PotePup 默认透明背景"}</strong><br />${isEn ? "Open Settings -> Window &amp; OBS and confirm Chroma Green Screen is off. Optionally enable <strong>White Sticker Outline</strong> so your pup pops against dark game scenes." : "打开「设置 -> 窗口与 OBS」，保持绿幕关闭；建议在暗色游戏画面下开启「白色贴纸描边」增强轮廓对比度。"}</li>
        <li><strong>${isEn ? "Add Window Capture in OBS Studio" : "在 OBS 中添加窗口采集"}</strong><br />${isEn ? "In OBS Sources, click <code>+</code> -> <strong>macOS Screen Capture (Application Capture)</strong> or <strong>Window Capture</strong> -> select <code>PotePup</code>, and enable <strong>Allow Transparency</strong> (Windows WGC) or alpha capture." : "在 OBS 来源点击 <code>+</code> -> 选择「窗口采集」（macOS 选「macOS 屏幕采集 -> 应用程序采集」），选中 <code>PotePup</code> 并勾选「允许透明度」。"}</li>
        <li><strong>${isEn ? "Optional Desktop-Tuck Mode" : "可选：桌面隐藏后台捕获"}</strong><br />${isEn ? "On macOS, enable Desktop-Tuck if you want OBS to keep capturing your pup cleanly without floating over your own workspace windows." : "macOS 用户可开启「桌面隐藏后台捕获」，让自己专注工作界面不被遮挡，同时 OBS 直播画面照常实时录制小狗。"}</li>
      </ol>
    </section>

    <section>
      <h2>${isEn ? "Method 2: #00FF00 Green-Screen Chroma Key Setup" : "方案二：#00FF00 纯绿幕抠像（全平台最稳妥）"}</h2>
      <ol class="step-list">
        <li><strong>${isEn ? "Enable #00FF00 Green Screen in PotePup" : "在 PotePup 开启 #00FF00 绿幕"}</strong><br />${isEn ? "Open Settings -> Window &amp; OBS (or the tray menu) and toggle <strong>OBS Green Screen (#00FF00)</strong> on." : "在「设置 -> 窗口与 OBS」或系统托盘菜单中一键开启「OBS 绿幕模式（#00FF00）」。"}</li>
        <li><strong>${isEn ? "Add Chroma Key Filter in OBS" : "在 OBS 中添加「色度键」滤镜"}</strong><br />${isEn ? "Right-click the PotePup source in OBS -> <strong>Filters</strong> -> <code>+</code> -> <strong>Chroma Key</strong>. Select <strong>Green</strong> (<code>#00FF00</code>) with recommended starting values: <code>Similarity: 400</code>, <code>Smoothness: 80</code>, <code>Key Color Spill Reduction: 100</code>." : "右键 OBS 中的 PotePup 来源 -> 滤镜 -> 添加「色度键（Chroma Key）」-> 关键颜色类型选「绿色（#00FF00）」，推荐初始参数：相似度 <code>400</code>、平滑 <code>80</code>、减少关键色溢出 <code>100</code>。"}</li>
        <li><strong>${isEn ? "Flip & Position to Match Your Camera" : "镜像翻转与摆放"}</strong><br />${isEn ? "Toggle <strong>Horizontal Flip</strong> inside PotePup if you place the pup on the left corner of your stream so it faces inward toward your gameplay." : "如果将小狗放在直播画面左下角，可在 PotePup 中开启「水平翻转」，让小狗自然朝向画面中心。"}</li>
      </ol>
    </section>

    <section>
      <h2>${isEn ? "OBS Streamer FAQ" : "OBS 直播常见问题"}</h2>
      <div class="faq-list">
        ${obsFaqs.map((f) => `<details class="faq-item" open><summary>${esc(f.q)}</summary><div class="faq-answer"><p>${esc(f.a)}</p></div></details>`).join("")}
      </div>
    </section>
  `;

  const howToSchema = {
    "@type": "HowTo",
    "name": isEn ? "How to add PotePup to OBS Studio" : "如何在 OBS Studio 中添加 PotePup 直播挂件",
    "step": [
      { "@type": "HowToStep", "name": isEn ? "Choose capture mode in PotePup" : "在 PotePup 中选择捕获模式", "text": isEn ? "Use Transparent Window mode or toggle #00FF00 OBS Green Screen in Settings -> Window & OBS." : "在「设置 -> 窗口与 OBS」中保持透明模式或开启 #00FF00 绿幕模式。" },
      { "@type": "HowToStep", "name": isEn ? "Add PotePup source in OBS" : "在 OBS 中添加窗口采集来源", "text": isEn ? "Add Window Capture (or macOS Application Capture) targeting PotePup." : "在 OBS 来源中添加窗口采集并选中 PotePup。" },
      { "@type": "HowToStep", "name": isEn ? "Apply Chroma Key if using green screen" : "绿幕模式下添加色度键滤镜", "text": isEn ? "Add a Green Chroma Key filter (Similarity 400, Smoothness 80, Spill Reduction 100)." : "添加绿色色度键滤镜（相似度 400、平滑 80、溢出抑制 100）。" }
    ]
  };
  const faqSchema = {
    "@type": "FAQPage",
    "mainEntity": obsFaqs.map((f) => ({
      "@type": "Question",
      "name": f.q,
      "acceptedAnswer": { "@type": "Answer", "text": f.a }
    }))
  };

  return renderLayout({
    lang,
    slug: "obs-guide",
    title: isEn
      ? "PotePup OBS Studio Guide — Transparent Overlay & #00FF00 Chroma Key Tutorial"
      : "PotePup OBS 直播教程 — 透明窗口捕获与 #00FF00 绿幕抠像参数配置",
    description: isEn
      ? "Step-by-step OBS Studio setup for PotePup v0.2.0 on Bilibili, Twitch, and YouTube: transparent window capture, #00FF00 chroma key filter settings, white sticker outline, and horizontal flip."
      : "B 站、Twitch 与 YouTube 主播专属 PotePup v0.2.0 OBS Studio 配置教程：透明窗口捕获、#00FF00 绿幕色度键参数、白色贴纸描边与水平翻转。",
    canonicalUrl: isEn ? `${BASE_URL}/en/obs-guide/` : `${BASE_URL}/obs-guide/`,
    zhUrl: `${BASE_URL}/obs-guide/`,
    enUrl: `${BASE_URL}/en/obs-guide/`,
    rootPrefix: isEn ? "../../" : "../",
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: "../" },
      { name: isEn ? "OBS Guide" : "OBS 直播指南", url: isEn ? `${BASE_URL}/en/obs-guide/` : `${BASE_URL}/obs-guide/` }
    ],
    extraSchemas: [howToSchema, faqSchema],
    bodyHtml
  });
}

function buildWorkshopGuide(lang) {
  const isEn = lang === "en";
  const mcpJson = JSON.stringify({
    mcpServers: {
      "potepup-workshop": {
        command: "node",
        args: ["<path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs"]
      }
    }
  }, null, 2);

  const codexCmd = `codex mcp add potepup-workshop -- \\
  node <path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs

# Optional zero-dependency stdio E2E test
node --test <path-to-PotePup>/tools/potepup-workshop-mcp/server.test.mjs`;

  const agentPrompt = isEn
    ? `Use the potepup-workshop MCP server (dog_photo_to_potepup workflow):
1. Call list_builtin_bases and get_split_template to inspect base silhouettes and 4-part PNG specs.
2. Match my dog's photo: ear shape, eyeStyle (bean/almond + irisColor), palette, and 14-zone diyZones (or 4 clean transparent PNG parts).
3. Call create_custom_dog_skin to build a .potepup pack and verify [PASS] via validate_skin_pack.
4. Call get_install_instructions so I can drag & drop it into PotePup.`
    : `请调用 potepup-workshop MCP 里的 dog_photo_to_potepup 工作流：
1. 先调用 list_builtin_bases 与 get_split_template 查看内置底型与 4 件套透明 PNG 拆件规范；
2. 根据我发的狗狗照片，匹配耳型、眼型（bean / almond + 虹膜色）与 14 分区 diyZones（或生成 4 张透明 PNG）；
3. 调用 create_custom_dog_skin 导出 .potepup 桌宠包，并用 validate_skin_pack 校验通过 [PASS]；
4. 调用 get_install_instructions 告诉我怎么拖进 PotePup 安装。`;

  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">${isEn ? "100% Offline Studio + Zero-Dep Node 20+ MCP" : "100% 离线工坊 + 零依赖 Node 20+ MCP"}</span>
      <h1>${isEn ? "Simple 3-Step DIY Workshop, .potepup Spec & AI MCP Server Guide" : "极简 3 步皮肤工坊、.potepup 格式规范与 AI MCP 接入指南"}</h1>
      <p class="lead">${isEn
        ? "Create custom dog breeds (Border Collie, Bichon Frise, Corgi, Shiba Inu, Toy Poodle, or your own pet) and custom 61-key mechanical keyboard themes right in the browser—or let Claude Desktop, Cursor, Codex, and Antigravity generate validated .potepup packs from a photo via potepup-workshop-mcp."
        : "无需安装软件，在浏览器里 3 步即可手绘或上传制作边牧、比熊、柯基、柴犬、贵宾或自家爱犬皮肤与 61 键机械键盘主题；也可将零依赖 potepup-workshop-mcp 接入 Claude Desktop、Cursor、Codex 或 Antigravity，发一张狗狗照片自动生成安全合规的 .potepup 包。"}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="${isEn ? "../../" : "../"}workshop/">${isEn ? "Open Offline DIY Workshop →" : "立即打开离线 DIY 工坊 →"}</a>
        <a class="btn btn-secondary" href="../custom-dog-skins/">${isEn ? "Custom Dog Skins Guide" : "自定义狗狗皮肤指南"}</a>
        <a class="btn btn-secondary" href="../ai-mcp-guide/">${isEn ? "AI MCP Tool Reference" : "AI MCP 完整接入文档"}</a>
        <a class="btn btn-secondary" href="${REPO_URL}/tree/main/tools/potepup-workshop-mcp" target="_blank" rel="noopener">potepup-workshop-mcp</a>
      </div>
      <div class="hero-media">
        ${renderSpriteCrop(isEn ? "../../" : "../", "work-sheet-1.webp", 2688, 1520, [4, 764, 1336, 752], "PotePup Offline DIY Dog Skin Workshop with live 60FPS preview", true)}
      </div>
    </section>

    <section>
      <h2>${isEn ? "1. Simple 3-Step Workshop (Two Beginner-Friendly Paths)" : "1. 极简 3 步做小狗（两条零门槛路径）"}</h2>
      <p>${isEn ? "The workshop uses crisp inline Iconfont SVGs (zero emoji clutter) and runs 100% offline with a live 60FPS desktop-identical stage on the right." : "工坊界面采用统一线性矢量图标（零杂乱 Emoji），右侧常驻与桌面端像素级一致的 60FPS 实时敲键盘预览舞台，双击本地 HTML 也可离线运行。"}</p>
      <div class="grid-2">
        <article class="card">
          <span class="badge badge-tomato">${isEn ? "Path A · Recommended" : "路径 A · 推荐新手"}</span>
          <h3>${isEn ? "In-Browser Alpha-Lock Painting" : "网页直接画（防出界 Alpha-Lock）"}</h3>
          <ol style="padding-left:1.2rem;margin:0.5rem 0 0;">
            <li>${isEn ? "Pick a base dog (Blank Pup, Golden, Samoyed, Shepherd, Husky, Malamute, or Jack Russell) or apply a 1-click preset like Border Collie black-and-white." : "挑选底稿小狗（纯白小狗或 6 款内置犬种），或一键套用「边牧黑白」「德牧黑口套」「柯基白手套」等花色预设。"}</li>
            <li>${isEn ? "Paint directly on the 416×416 <code>core / earLeft / earRight / tail</code> layers with <strong>Alpha-Lock</strong> enabled by default—your brushstrokes stay strictly inside the silhouette while preserving original hand-drawn ink lines." : "在 416×416 的身体、左耳、右耳、尾巴图层上直接涂色；默认开启「只涂在狗狗身上（Alpha-Lock）」，笔触绝不出界且完整保留原画墨线。"}</li>
            <li>${isEn ? "Use brush, fill bucket, eraser, eyedropper, 12 pet coat swatches, undo/redo, eye style selector, and paw sock tint, then name & download <code>.potepup</code>." : "内置画笔、油漆桶、橡皮擦、吸管、12 色宠物色板、撤销/重做、眼神风格与前爪/袜套配色，起名后一键导出 <code>.potepup</code>。"}</li>
          </ol>
        </article>
        <article class="card">
          <span class="badge">${isEn ? "Path B · Custom Art / Photos" : "路径 B · 自绘或照片"}</span>
          <h3>${isEn ? "Custom 4-Part Upload + 1-Click Cutout" : "上传 4 分件 + 一键去白底 + 7 点对齐"}</h3>
          <ol style="padding-left:1.2rem;margin:0.5rem 0 0;">
            <li>${isEn ? "Drag PNG, WebP, or JPG drawings/photos (such as a Bichon Frise or your own dog) into the 4 visual part cards (<code>core</code>, <code>tail</code>, optional <code>earLeft</code> &amp; <code>earRight</code>)." : "将自己画好或生成的 PNG / WebP / JPG 图片拖入 4 张可视化部件卡（身体、尾巴、可选左右耳）。"}</li>
            <li>${isEn ? "Click <strong>1-Click White-BG Removal</strong> on any white-background card to run boundary flood-fill cutout with smooth anti-aliased feathering." : "如果原图带白底，直接点击「一键去白底」，自动执行边界智能泛洪抠图并柔化边缘抗锯齿。"}</li>
            <li>${isEn ? "Drag the <strong>7 color-coded alignment pins</strong> to line up ears, eyes, snout, and tail visually, pick paw/sock color, and export." : "拖动 7 个彩色圆点可视化对齐耳尾与五官位置，选好前爪与袜套颜色，起名即导出 <code>.potepup</code>。"}</li>
          </ol>
        </article>
      </div>
      <div class="callout">
        <strong>${isEn ? "Power-User Advanced Drawer & Keyboard Studio" : "老手高级微调抽屉与机械键盘工坊"}:</strong>
        ${isEn
          ? "Expand the collapsed Advanced Drawer for 14-zone watercolor <code>diyZones</code>, 2.5D parallax snout tuning, full 416×416 bone anchor coordinates, and headset axis alignment—or switch to the Keyboard tab to export <code>.potepup-kb</code> 61-key themes."
          : "展开默认折叠的「高级微调」抽屉即可使用全身 14 分区 <code>diyZones</code>、2.5D 视差嘴筒、416×416 全锚点校准与耳机眼轴对齐；切换至「做键盘」标签可可视化导出 <code>.potepup-kb</code> 机械键盘主题。"}
      </div>
    </section>

    <section>
      <h2>${isEn ? "2. Declarative .potepup & .potepup-kb v1 Format + CLI Validator" : "2. .potepup 与 .potepup-kb v1 开放格式与 CLI 校验"}</h2>
      <div class="card">
        <p>${isEn
          ? "Both <code>.potepup</code> (ZIP archive with <code>manifest.json</code> + <code>parts/*.png|webp</code>) and <code>.potepup-kb</code> (pure JSON) are strictly declarative data packs verified by the zero-dependency validator before import:"
          : "<code>.potepup</code>（包含 <code>manifest.json</code> 与 <code>parts/*.png|webp</code> 的标准 ZIP 包）和 <code>.potepup-kb</code>（纯 JSON）均为零脚本的纯数据格式，导入前强制校验："}</p>
        <ul>
          <li>${isEn ? "<code>schemaVersion: 1</code>, <code><= 2 MB</code> per image, <code><= 8 MB</code> total unpacked, <code><= 2048×2048 px</code>, true PNG/WebP magic bytes with alpha." : "<code>schemaVersion: 1</code>，单图 <code><= 2 MB</code>，解压总计 <code><= 8 MB</code>，分辨率 <code><= 2048×2048 px</code>，真 PNG/WebP 魔数与透明通道校验。"}</li>
          <li>${isEn ? "Zero scripts, zero external URLs, zero SVG/HTML injection, zero path traversal or symlinks." : "严格禁止任何脚本、外链、SVG/HTML 注入、路径穿越、软链接与原型链污染。"}</li>
        </ul>
        ${codeBlock("node tools/potepup-skin-validator/validate.mjs my_dog.potepup my_theme.potepup-kb", lang)}
      </div>
    </section>

    <section>
      <h2>${isEn ? "3. AI MCP Server (potepup-workshop-mcp) Setup" : "3. AI MCP 服务（potepup-workshop-mcp）配置指南"}</h2>
      <p>${isEn
        ? "Requires Node.js 20+ only—zero <code>npm install</code> needed. Exposes 6 stdio JSON-RPC 2.0 tools (<code>list_builtin_bases</code>, <code>get_split_template</code>, <code>create_custom_dog_skin</code>, <code>create_keyboard_theme</code>, <code>validate_skin_pack</code>, <code>get_install_instructions</code>). See our dedicated <a href='../ai-mcp-guide/'>AI MCP Setup &amp; Tool Reference Guide</a> for full parameter schemas, resources, and photo-to-pet workflows."
        : "仅需本机安装 Node.js 20+，无需 <code>npm install</code>。基于标准 stdio JSON-RPC 2.0 协议暴露 6 个工具（<code>list_builtin_bases</code>、<code>get_split_template</code>、<code>create_custom_dog_skin</code>、<code>create_keyboard_theme</code>、<code>validate_skin_pack</code>、<code>get_install_instructions</code>）。查看完整的参数表、资源 URI 与看照片做桌宠流程，请前往 <a href='../ai-mcp-guide/'>AI MCP 完整接入指南</a>。"}</p>
      <div class="grid-2">
        <div class="card">
          <h3>Claude Desktop / Cursor / Antigravity / Cline</h3>
          ${codeBlock(mcpJson, lang)}
        </div>
        <div class="card">
          <h3>Codex CLI &amp; E2E Self-Test</h3>
          ${codeBlock(codexCmd, lang)}
        </div>
      </div>
      <h3>${isEn ? "Ready-to-Use Prompt (Attach Your Dog's Photo)" : "开箱即用提示词（连同自家狗狗照片一起发送）"}</h3>
      ${codeBlock(agentPrompt, lang)}
    </section>
  `;

  const articleSchema = {
    "@type": "Article",
    "headline": isEn ? "Simple 3-Step DIY Workshop, .potepup Spec & AI MCP Server Guide" : "极简 3 步皮肤工坊、.potepup 格式规范与 AI MCP 接入指南",
    "datePublished": "2026-12-24",
    "dateModified": LASTMOD,
    "author": { "@id": `${BASE_URL}/#organization` },
    "publisher": { "@id": `${BASE_URL}/#organization` },
    "image": OG_IMAGE_URL
  };
  const howToSchema = {
    "@type": "HowTo",
    "name": isEn ? "How to create a custom .potepup dog skin" : "如何制作自定义 .potepup 小狗皮肤包",
    "step": [
      { "@type": "HowToStep", "name": isEn ? "Choose painting or upload" : "选择网页涂色或上传图片", "text": isEn ? "Open the offline workshop and choose Path A (Alpha-Lock paint) or Path B (4-part upload + 1-click white-BG removal)." : "打开离线工坊，选择路径 A（Alpha-Lock 涂色）或路径 B（上传 4 分件并一键去白底）。" },
      { "@type": "HowToStep", "name": isEn ? "Style eyes, pins & paws" : "校准锚点与眼神前爪", "text": isEn ? "Pick eye style (bean/almond/almond_whale), align 7 pins if uploading, and choose paw sock colors." : "选择眼型、拖动 7 个圆点对齐五官并设定前爪与袜套配色。" },
      { "@type": "HowToStep", "name": isEn ? "Export & drag into PotePup" : "导出并拖入 PotePup", "text": isEn ? "Name your pup, export the validated .potepup pack, and drag it onto PotePup." : "命名并下载 .potepup 皮肤包，直接拖入 PotePup 窗口完成换肤。" }
    ]
  };

  return renderLayout({
    lang,
    slug: "workshop-guide",
    title: isEn
      ? "PotePup Workshop & AI MCP Guide — Simple 3-Step DIY, .potepup Spec & potepup-workshop-mcp"
      : "PotePup 皮肤工坊与 AI MCP 指南 — 极简 3 步涂色去白底、.potepup 格式与 MCP 接入",
    description: isEn
      ? "Learn PotePup's offline Simple 3-Step Workshop (Alpha-Lock painting, 4-part upload with 1-click white-BG removal, 7-pin alignment), .potepup/.potepup-kb v1 schema, and zero-dependency potepup-workshop-mcp setup."
      : "掌握 PotePup 离线极简 3 步皮肤工坊（Alpha-Lock 防出界涂色、上传 4 分件一键去白底、7 点对齐）、.potepup/.potepup-kb 格式规范与零依赖 potepup-workshop-mcp 配置。",
    canonicalUrl: isEn ? `${BASE_URL}/en/workshop-guide/` : `${BASE_URL}/workshop-guide/`,
    zhUrl: `${BASE_URL}/workshop-guide/`,
    enUrl: `${BASE_URL}/en/workshop-guide/`,
    rootPrefix: isEn ? "../../" : "../",
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: "../" },
      { name: isEn ? "Workshop & MCP" : "工坊与 MCP", url: isEn ? `${BASE_URL}/en/workshop-guide/` : `${BASE_URL}/workshop-guide/` }
    ],
    extraSchemas: [articleSchema, howToSchema],
    bodyHtml
  });
}

function buildCustomDogSkinsPage(lang) {
  const isEn = lang === "en";
  const rootPrefix = isEn ? "../../" : "../";

  const breedCards = BREEDS.map((b) => `
    <article class="card">
      ${renderSpriteCrop(rootPrefix, b.sheet, b.sheetW, b.sheetH, b.cell, `PotePup ${isEn ? b.nameEn : b.nameZh} 2.5D custom desktop pet skin base`, false)}
      <span class="badge${b.id === "shepherd" ? " badge-tomato" : ""}">${isEn ? `Size ${b.size} · ${b.eyeEn}` : `${b.size} 体型 · ${b.eyeZh}`}</span>
      <h3>${esc(isEn ? b.nameEn : b.nameZh)} <code>${b.id}</code></h3>
      <p>${esc(isEn ? b.descEn : b.descZh)}</p>
    </article>`).join("");

  const skinFaqs = [
    {
      q: isEn
        ? "How many images do I need to make a custom .potepup dog skin?"
        : "制作一款自定义 .potepup 狗狗桌宠皮肤需要画多少张图？",
      a: isEn
        ? "Only 3 to 4 transparent PNG or WebP images plus manifest.json: core (torso and clean fur face), tail, and optional earLeft and earRight (single-ear breeds can set earRight to null). PotePup renders the 60FPS Bezier IK typing forelegs, blinking eyes, mouse-tracking pupils, tongue, and automatic headset procedurally from your palette and anchors."
        : "只需要 3 到 4 张透明背景 PNG 或 WebP 图片外加 1 份 manifest.json：core（躯干与净脸头部）、tail（独立摇摆尾巴），以及可选的 earLeft / earRight（单耳或折耳犬种可将 earRight 设为 null）。60FPS 拍键盘双前爪、眨眼、看鼠标、吐舌与自动电竞耳机均由引擎按调色板与锚点实时驱动，无需手绘几十帧动画。"
    },
    {
      q: isEn
        ? "How do I paint a Border Collie or custom coat without painting over the ink lines?"
        : "怎么在网页里涂一只边牧或自家狗狗的花色，而且不会涂盖原画墨线？",
      a: isEn
        ? "Open the offline Simple 3-Step Workshop and choose Path A (Paint in Browser). Select Blank Pup or any built-in breed, click the Border Collie black-and-white preset or pick colors from the 12 pet coat swatches, and paint on the 416×416 core, earLeft, earRight, and tail canvases with Alpha-Lock enabled by default. Alpha-Lock restricts strokes strictly inside the silhouette while preserving the hand-drawn ink outlines."
        : "打开纯离线「极简 3 步皮肤工坊」并进入「路径 A：网页直接画」。选择纯白小狗或任意内置底型，可一键套用「边牧黑白」花色预设或选用 12 色宠物色板，在 416×416 的身体、左右耳与尾巴图层上直接涂绘。默认开启的「只涂在狗狗身上（Alpha-Lock）」会自动锁定有效轮廓并保留手绘墨线，笔触绝不出界。"
    },
    {
      q: isEn
        ? "Can I upload a Bichon Frise drawing or pet artwork that still has a white background?"
        : "如果我自己画的比熊或狗狗分件图还带着白底，可以直接上传制作吗？",
      a: isEn
        ? "Yes. Choose Path B (Upload My Art) in the Simple 3-Step Workshop, drop your 4 PNG, WebP, or JPG parts into the visual cards, and click 1-Click White-BG Removal to run boundary flood-fill cutout with smooth anti-aliased edge feathering. Then drag the 7 color-coded alignment pins to position ears, eyes, snout, and tail visually, pick paw and sock colors, and export a ready-to-drop .potepup archive."
        : "完全可以。进入工坊「路径 B：上传我的图」，把 4 张 PNG / WebP / JPG 分件拖入对应可视化卡片后点击「一键去白底」，工坊会执行边界智能泛洪抠图并柔化边缘抗锯齿；随后拖动 7 个彩色对齐圆点校准双耳、双眼、鼻吻与尾巴位置，选好前爪与袜套配色，命名即可一键导出 .potepup 皮肤包。"
    },
    {
      q: isEn
        ? "How does potepup-workshop-mcp turn a photo of my real dog into a desktop pet?"
        : "potepup-workshop-mcp 是如何把我家真实狗狗的照片变成桌面宠物的？",
      a: isEn
        ? "Connect the zero-dependency Node.js 20+ stdio MCP server (tools/potepup-workshop-mcp/server.mjs) to Cursor, Codex CLI, Antigravity, or any desktop MCP client and send your dog photo with the dog_photo_to_potepup prompt. The agent inspects list_builtin_bases and get_split_template, maps your dog's ear silhouette, eyeStyle (bean, almond with custom iris color, or almond_whale), and 14-zone diyZones or 4 transparent PNG parts, builds the .potepup ZIP via create_custom_dog_skin, and verifies [PASS] with validate_skin_pack."
        : "将仓库内置的零依赖 Node.js 20+ stdio MCP 服务（tools/potepup-workshop-mcp/server.mjs）接入 Cursor、Codex CLI、Antigravity 或支持 MCP 的桌面 AI 客户端，发送自家狗狗照片并触发 dog_photo_to_potepup 工作流。AI Agent 会依次调用 list_builtin_bases、get_split_template，匹配犬种耳型、眼型（bean、拟真琥珀 almond 虹膜或 almond_whale）与 14 分区 diyZones（或 4 张透明 PNG 拆件），调用 create_custom_dog_skin 打包并用 validate_skin_pack 校验通过 [PASS]。"
    },
    {
      q: isEn
        ? "How do I install a custom .potepup skin pack and verify that it is safe?"
        : "导出后的 .potepup 皮肤包怎么安装？会执行脚本或联网吗？",
      a: isEn
        ? "Drag and drop any .potepup ZIP or .potepup.json file directly onto the PotePup window on macOS, Windows, Linux, or UnionTech UOS to hot-swap offline. Every pack is strictly declarative data (zero scripts, zero external URLs, zero SVG/HTML injection, <= 2 MB per image, <= 8 MB unpacked, <= 2048×2048 px) validated both inside the app and by tools/potepup-skin-validator/validate.mjs."
        : "在 macOS、Windows、Linux 或统信 UOS 上直接把 .potepup ZIP 包或 .potepup.json 拖入 PotePup 窗口即可 100% 离线热切换。所有皮肤包均为纯声明式数据，内置与 CLI 校验器（tools/potepup-skin-validator/validate.mjs）强制限制单图 <= 2 MB、解压总计 <= 8 MB、尺寸 <= 2048×2048 px，并彻底拦截任何脚本、外链或 SVG 注入。"
    }
  ];

  const mcpSetupCmd = `# 1. Register potepup-workshop-mcp in Codex CLI (Node.js 20+, zero npm install)
codex mcp add potepup-workshop -- \\
  node <path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs

# 2. Or validate any exported .potepup skin offline from CLI
node <path-to-PotePup>/tools/potepup-skin-validator/validate.mjs my_custom_dog.potepup`;

  const mcpPrompt = isEn
    ? `Use potepup-workshop MCP (dog_photo_to_potepup workflow) on this photo of my dog:
1. Inspect list_builtin_bases and get_split_template (416x416 logical space & 4-part RGBA PNG spec).
2. Match ear shape, eyeStyle (bean / almond + irisColor / almond_whale), coat palette, and 14-zone diyZones (or build 4 transparent PNG parts).
3. Run create_custom_dog_skin to export a .potepup archive and verify [PASS] with validate_skin_pack.
4. Return drag-and-drop install steps via get_install_instructions.`
    : `请调用 potepup-workshop MCP 的 dog_photo_to_potepup 工作流，根据这张我家狗狗的照片制作皮肤：
1. 先调用 list_builtin_bases 与 get_split_template 读取 416×416 逻辑坐标系与 4 件套透明 PNG 规范；
2. 匹配照片中的耳型、眼型（bean / 拟真琥珀 almond 虹膜 / almond_whale）、毛色与 14 分区 diyZones（或生成 4 张透明 PNG 分件）；
3. 调用 create_custom_dog_skin 导出 .potepup 压缩包，并用 validate_skin_pack 校验输出 [PASS]；
4. 调用 get_install_instructions 给出拖拽离线安装步骤。`;

  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">${isEn ? "6 Built-in Breeds · .potepup v1 · Simple 3-Step Workshop · AI MCP" : "6 款内置犬种 · .potepup v1 · 极简 3 步工坊 · AI MCP"}</span>
      <h1>${isEn ? "Custom Dog Desktop Pet Skins — Built-in Breeds, Offline DIY Workshop & AI Photo-to-Pet MCP" : "自定义狗狗桌宠皮肤完整指南 — 6 款内置犬种、极简 3 步工坊与 AI 看照片做桌宠"}</h1>
      <p class="lead">${isEn
        ? "Start with 6 original hand-drawn 2.5D dog breeds—including our realistic Black-and-Tan German Shepherd with warm-amber almond eyes—or turn any breed (Border Collie, Bichon Frise, Corgi, Shiba Inu, or your own pup) into a 60FPS mechanical-keyboard desktop pet via the offline Simple 3-Step Workshop or zero-dependency potepup-workshop-mcp."
        : "开箱即享 6 款原创手绘 2.5D 狗狗（含拟真深栗琥珀杏仁眼的黑背铁包金德牧），并可通过 100% 离线「极简 3 步皮肤工坊」或零依赖 AI MCP（potepup-workshop-mcp），把边牧、比熊、柯基、柴犬或自家爱犬照片一键做成 60FPS 敲机械键盘的专属桌面宠物。"}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="${rootPrefix}workshop/">${isEn ? "Open Offline DIY Workshop →" : "立即打开离线 DIY 工坊 →"}</a>
        <a class="btn btn-dark" href="../download/">${isEn ? `Download PotePup v${VERSION}` : `下载 PotePup v${VERSION}`}</a>
        <a class="btn btn-secondary" href="../ai-mcp-guide/">${isEn ? "AI MCP Setup Guide" : "AI MCP 接入指南"}</a>
        <a class="btn btn-secondary" href="../workshop-guide/">${isEn ? "Workshop & MCP Spec" : "工坊与 MCP 技术文档"}</a>
      </div>
      <div class="facts-strip">
        <div class="fact-pill"><div class="fact-val">6 ${isEn ? "Breeds" : "内置犬种"}</div><div class="fact-lbl">${isEn ? "Golden to German Shepherd" : "金毛至琥珀眼黑背德牧"}</div></div>
        <div class="fact-pill"><div class="fact-val">3–4 PNG</div><div class="fact-lbl">${isEn ? "core, tail & optional ears" : "躯干、尾巴与可选双耳"}</div></div>
        <div class="fact-pill"><div class="fact-val">7 ${isEn ? "Pins" : "点对齐"}</div><div class="fact-lbl">${isEn ? "1-click white-BG removal" : "一键去白底 + 爪袜配色"}</div></div>
        <div class="fact-pill"><div class="fact-val">6 MCP ${isEn ? "Tools" : "工具"}</div><div class="fact-lbl">${isEn ? "Zero-dep photo-to-pet" : "零依赖 AI 照片转桌宠"}</div></div>
      </div>
      <div class="hero-media">
        ${renderSpriteCrop(rootPrefix, "work-sheet-1.webp", 2688, 1520, [4, 764, 1336, 752], isEn ? "PotePup Simple 3-Step Offline Custom Dog Skin Workshop with 60FPS stage preview" : "PotePup 极简 3 步离线自定义狗狗皮肤工坊与 60FPS 实时预览舞台", true)}
      </div>
    </section>

    <section>
      <h2>${isEn ? "1. Six Built-in Original Hand-Drawn Dog Breeds (Ready Out of the Box)" : "1. 开箱即用的 6 款原创手绘 2.5D 犬种与眼型引擎"}</h2>
      <p class="lead">${isEn
        ? "Every built-in pup uses PotePup's 36×36 WebGL neck-flex deformation mesh, real-time 61-key Bezier IK forelegs strictly above sinking keycaps, and breed-accurate ear and eye physics—and doubles as a clean starting silhouette for custom dog skins."
        : "全部 6 款内置犬种均采用 36×36 WebGL 柔性脖颈变形网格与严格位于下沉键帽上方的 61 键贝塞尔 IK 双前爪，同时可作为自定义花色的零门槛底稿："}</p>
      <div class="grid-3">${breedCards}</div>
      <div class="callout">
        <strong>${isEn ? "Realistic German Shepherd Almond Amber Eyes & Dao Ge Lagging Side-Eye" : "拟真黑背铁包金德牧琥珀杏仁眼 &amp; 刀哥滞后半月斜眼"}:</strong>
        ${isEn
          ? "Alongside classic glossy <code>bean</code> eyes (Golden, Samoyed, Husky, Malamute), PotePup's eye engine supports realistic warm-amber <code>almond</code> eyes on <code>shepherd</code> (a rich <code>#7A3E14 → #B86B26</code> amber iris gliding inside charcoal <code>#1C1410</code> almond eyeliner) and <code>almond_whale</code> delayed crescent-sclera side-eye tracking on <code>jack_russell</code>. Custom <code>.potepup</code> skins can select any of these eye styles."
          : "除经典高光豆豆眼（<code>bean</code>：金毛、萨摩耶、哈士奇、阿拉斯加）外，渲染引擎还内置 <code>shepherd</code> 专属拟真 <code>almond</code> 杏仁眼（深栗琥珀虹膜 <code>#7A3E14 → #B86B26</code> 在炭黑眼线 <code>#1C1410</code> 杏仁裁剪框内灵动追随光标）以及 <code>jack_russell</code> 刀哥标志性的 <code>almond_whale</code> 滞后半月斜眼，自定义 <code>.potepup</code> 皮肤均可直接调用。"}
      </div>
    </section>

    <section>
      <h2>${isEn ? "2. Declarative .potepup v1 Custom Skin Architecture" : "2. .potepup v1 自定义狗狗皮肤分层架构与安全红线"}</h2>
      <p>${isEn
        ? "Instead of drawing dozens of animation frames, PotePup splits every custom dog into 3–4 static transparent sprites in a <code>416×416</code> logical coordinate space while the native 60FPS engine animates breathing, head tilt, ear springs, tail wags, typing forelegs, blinking, and gaming headsets automatically:"
        : "无需手绘几十张逐帧动画，PotePup 将每只小狗抽象为 <code>416×416</code> 逻辑坐标系下的 3–4 张透明静态分件，呼吸、转头、弹簧耳朵、摇尾巴、61 键拍键前爪、眨眼与自动耳机全部由引擎 60FPS 实时生成："}</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${isEn ? "Render Layer" : "渲染层级"}</th>
              <th>${isEn ? "Part / Engine Role" : "部件 / 引擎职责"}</th>
              <th>${isEn ? "Authoring Requirement" : "制作要求"}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>L1 tail</code></td>
              <td>${isEn ? "Independent wagging tail behind the torso" : "躯干后方独立摇摆尾巴"}</td>
              <td>${isEn ? "Required transparent PNG/WebP + <code>tailPivot</code>" : "必填透明 PNG/WebP + <code>tailPivot</code> 旋转轴"}</td>
            </tr>
            <tr>
              <td><code>L2 farLeg</code> / <code>L4 nearLeg</code></td>
              <td>${isEn ? "61-key mechanical keyboard & 3D mouse Bezier IK forelegs" : "61 键机械键盘与 3D 鼠标贝塞尔 IK 双前爪"}</td>
              <td>${isEn ? "<strong>Auto-drawn by engine</strong> from your <code>palette</code> &amp; paw sock tint" : "<strong>引擎按调色板与袜套色自动绘制</strong>，无需手绘"}</td>
            </tr>
            <tr>
              <td><code>L3 core</code></td>
              <td>${isEn ? "Torso + clean fur face with WebGL <code>neckWarp</code> band" : "主体躯干 + 无五官净脸头部（支持 WebGL 脖颈柔弯）"}</td>
              <td>${isEn ? "Required transparent PNG/WebP (leave eyes/mouth fur-filled)" : "必填透明 PNG/WebP（眼鼻嘴区域保留底毛色即可）"}</td>
            </tr>
            <tr>
              <td><code>L5 earLeft</code> / <code>earRight</code></td>
              <td>${isEn ? "Dual or single spring-physics ears reacting to typing bursts" : "随打字节奏弹跳的双耳或单折耳"}</td>
              <td>${isEn ? "Optional transparent PNG/WebP (set <code>null</code> for single-ear breeds)" : "可选透明 PNG/WebP（单耳/折耳犬种可设为 <code>null</code>）"}</td>
            </tr>
            <tr>
              <td><code>L6 eyes / mouth / headset</code></td>
              <td>${isEn ? "Live blinking, cursor tracking, panting tongue &amp; 1.5s auto headset" : "实时眨眼、看鼠标、吐舌哈气与听歌 1.5 秒自动戴耳机"}</td>
              <td>${isEn ? "Driven by <code>eyeStyle</code>, <code>anchors</code>, <code>mouth</code> &amp; optional 14-zone <code>diyZones</code>" : "由 <code>eyeStyle</code>、<code>anchors</code>、<code>mouth</code> 及可选 14 分区 <code>diyZones</code> 驱动"}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="card">
        <h3>${isEn ? "Zero-Script Sandbox Limits (Enforced Offline)" : "零脚本离线安全沙箱限额"}</h3>
        <ul>
          <li><strong>${isEn ? "Distribution Formats" : "分发形态"}:</strong> ${isEn ? "Standard ZIP archive (<code>.potepup</code> containing root <code>manifest.json</code> + <code>parts/*.png|webp</code>) or single-file base64 <code>.potepup.json</code>." : "标准 ZIP 压缩包（<code>.potepup</code>，根目录含 <code>manifest.json</code> 与 <code>parts/*.png|webp</code>）或内联 base64 的单文件 <code>.potepup.json</code>。"}</li>
          <li><strong>${isEn ? "Strict Size & Magic-Byte Checks" : "体积与真实魔数校验"}:</strong> ${isEn ? "<code>schemaVersion: 1</code>, <code><= 2 MB</code> per image, <code><= 8 MB</code> total unpacked, <code><= 2048×2048 px</code>, verified PNG/WebP alpha magic bytes, strict <code>#HEX</code>/<code>rgba()</code> color whitelist." : "<code>schemaVersion: 1</code>，单图 <code><= 2 MB</code>、解压总计 <code><= 8 MB</code>、分辨率 <code><= 2048×2048 px</code>，真 PNG/WebP 透明通道魔数与严格色值白名单校验。"}</li>
          <li><strong>${isEn ? "Zero Code Execution" : "绝对零脚本零外链"}:</strong> ${isEn ? "Rejects <code>..</code> traversal, symlinks, external URLs, <code>&lt;script&gt;</code>, <code>data:image/svg+xml</code>, CSS injection, and prototype pollution." : "自动拦截路径穿越、软链接、外链 URL、<code>&lt;script&gt;</code>、SVG 载荷、CSS 注入与原型链污染。"}</li>
        </ul>
      </div>
    </section>

    <section>
      <h2>${isEn ? "3. Simple 3-Step Offline DIY Workshop (Two Zero-Friction Workflows)" : "3. 极简 3 步离线 DIY 皮肤工坊（两条零门槛创作路径）"}</h2>
      <p class="lead">${isEn
        ? "Open the browser-based Workshop with zero installation, zero cloud upload, and a 1:1 60FPS live stage updating on every stroke or pin drag."
        : "打开浏览器里的纯离线工坊即可创作，图片全程留在本地内存零上传，右侧 1:1 60FPS 敲键舞台实时同步每一笔涂色与锚点拖拽："}</p>
      <div class="grid-2">
        <article class="card">
          <span class="badge badge-tomato">${isEn ? "Path A · In-Browser Alpha-Lock Painting" : "路径 A · 网页防出界 Alpha-Lock 涂色"}</span>
          <h3>${isEn ? "Example: Painting a Border Collie in 3 Minutes" : "实战示例：3 分钟涂出一只经典黑白边牧"}</h3>
          <ol style="padding-left:1.2rem;margin:0.55rem 0 0;">
            <li><strong>${isEn ? "Pick a Base & Preset" : "选底稿或一键套花色预设"}:</strong> ${isEn ? "Start from Blank Pup or Samoyed, or click the built-in <strong>Border Collie black-and-white</strong> preset to load clean saddle, collar, and blaze blocks immediately." : "选择纯白小狗或萨摩耶底型，也可一键套用内置「<strong>边牧黑白</strong>」预设，立刻铺好黑白背鞍、白围脖与额头白线底色。"}</li>
            <li><strong>${isEn ? "Paint with Ink-Preserving Alpha-Lock" : "开启「只涂在狗狗身上」防出界细画"}:</strong> ${isEn ? "Switch between <code>core</code>, <code>earLeft</code>, <code>earRight</code>, and <code>tail</code> on the <code>416×416</code> canvas using brush, fill bucket, eraser, eyedropper, undo/redo, and 12 pet coat swatches. <strong>Alpha-Lock</strong> is on by default so every brushstroke stays cleanly inside the dog and keeps the original hand-drawn ink lines sharp." : "在 <code>416×416</code> 画布上切换身体、左耳、右耳与尾巴图层，使用画笔、油漆桶、橡皮擦、吸管、撤销/重做与 12 色宠物色板细调斑纹；默认开启的 <strong>Alpha-Lock</strong> 严格锁住轮廓并完整保留手绘墨线。"}</li>
            <li><strong>${isEn ? "Finish Eyes, Paws & Export" : "选眼神前爪并导出 .potepup"}:</strong> ${isEn ? "Choose eye style and white paw-sock tint, name your Border Collie, export <code>.potepup</code>, and drag it onto PotePup." : "选定眼神风格与边牧招牌白手套前爪配色，起名导出 <code>.potepup</code> 拖入 PotePup 窗口即刻换肤。"}</li>
          </ol>
        </article>
        <article class="card">
          <span class="badge">${isEn ? "Path B · Custom 4-Part Upload & Cutout" : "路径 B · 4 分件上传 + 一键去白底"}</span>
          <h3>${isEn ? "Example: Turning Bichon Frise Art into a Live Pup" : "实战示例：把比熊犬 4 张白底图变成活桌宠"}</h3>
          <ol style="padding-left:1.2rem;margin:0.55rem 0 0;">
            <li><strong>${isEn ? "Drop 4 Visual Parts + 1-Click White-BG Removal" : "拖入 4 分件并点击「一键去白底」"}:</strong> ${isEn ? "Upload your fluffy Bichon Frise PNG, WebP, or JPG drawings into the <code>core</code>, <code>tail</code>, <code>earLeft</code>, and <code>earRight</code> cards. Click <strong>1-Click White-BG Removal</strong> on any white-background card to run boundary flood-fill cutout with soft anti-aliased edge feathering." : "把画好或生成的棉花糖比熊 PNG / WebP / JPG 拖入身体、尾巴、左耳、右耳 4 张卡片；带白底的图片直接点「<strong>一键去白底</strong>」，自动完成边界泛洪抠图与柔边抗锯齿羽化。"}</li>
            <li><strong>${isEn ? "Drag 7 Color-Coded Visual Alignment Pins" : "拖动 7 个彩色圆点可视化对齐"}:</strong> ${isEn ? "No JSON math needed—drag the 7 color-coded pins directly over your Bichon canvas to anchor left/right ears, left/right eyes, snout/mouth, and tail pivot while watching the live 60FPS preview update." : "告别手填像素坐标：直接在画布上拖动 7 个彩色圆点对齐双耳、双眼、鼻吻与尾巴旋转轴，右侧 60FPS 舞台实时反馈眨眼与摇耳效果。"}</li>
            <li><strong>${isEn ? "Pick Paw Styling & Export .potepup" : "搭配前爪袜套并一键导出"}:</strong> ${isEn ? "Match the cloud-white paw fur and soft pad/sock styling, name your Bichon Frise, and download the validated <code>.potepup</code> pack." : "配好比熊雪白毛色与前爪肉垫/袜套配色，命名导出并通过安全校验的 <code>.potepup</code> 包即可全平台通用。"}</li>
          </ol>
        </article>
      </div>
      <div class="callout">
        <strong>${isEn ? "Need 14-Zone Watercolor Controls or Custom Keyboards?" : "想进阶微调 14 分区毛色或配套机械键盘？"}</strong>
        ${isEn
          ? "Expand the Workshop's collapsed Advanced Drawer for 14-zone <code>diyZones</code>, 2.5D parallax snout tuning, and headset eye-axis alignment, or read the full <a href='../workshop-guide/'>Workshop &amp; MCP Guide</a>."
          : "可在工坊展开默认折叠的「高级微调」抽屉精调 14 分区 <code>diyZones</code>、2.5D 视差口鼻与耳机轴线，或前往 <a href='../workshop-guide/'>工坊与 MCP 完整指南</a> 查看键盘主题 <code>.potepup-kb</code> 规范。"}
      </div>
    </section>

    <section>
      <h2>${isEn ? "4. AI Agent Dog-Photo-to-Pet Workflow (potepup-workshop-mcp)" : "4. AI Agent 看照片自动做桌宠（potepup-workshop-mcp）"}</h2>
      <p class="lead">${isEn
        ? "Have a real photo of your dog? Connect PotePup's zero-dependency Node.js 20+ stdio JSON-RPC 2.0 MCP server (<code>tools/potepup-workshop-mcp/server.mjs</code>) to Cursor, Codex CLI, Antigravity, or desktop MCP clients to build and validate a custom <code>.potepup</code> pack automatically."
        : "手机里有自家毛孩子的照片？直接挂载 PotePup 内置的零依赖 Node.js 20+ stdio MCP 服务（<code>tools/potepup-workshop-mcp/server.mjs</code>）到 Cursor、Codex CLI、Antigravity 或支持 MCP 的桌面 AI 客户端，让 AI 端到端生成并通过校验的 <code>.potepup</code> 桌宠包："}</p>
      <ol class="step-list">
        <li><strong>${isEn ? "Inspect Built-in Bases & 4-Part Spec" : "读取内置底型与 4 件套拆件规范"}</strong><br />${isEn ? "The agent calls <code>list_builtin_bases</code> and <code>get_split_template</code> to inspect all 6 silhouettes, <code>416×416</code> logical coordinates, and RGBA PNG part constraints." : "AI 先调用 <code>list_builtin_bases</code> 与 <code>get_split_template</code>，获取 6 款内置底型配方、<code>416×416</code> 坐标系与 4 件套透明 PNG 规范。"}</li>
        <li><strong>${isEn ? "Match Your Dog's Photo Features" : "解析照片中的犬种特征与眼型花色"}</strong><br />${isEn ? "Maps ear shape, <code>eyeStyle</code> (<code>bean</code>, realistic amber <code>almond</code> with custom iris color, or <code>almond_whale</code>), coat palette, and 14-zone <code>diyZones</code>—or generates 4 clean transparent PNG parts." : "对照你的狗狗照片匹配耳型、眼型（<code>bean</code>、自定义虹膜色 <code>almond</code> 或 <code>almond_whale</code>）、毛色与 14 分区 <code>diyZones</code>（具备生图能力时也可产出 4 张透明 PNG 拆件）。"}</li>
        <li><strong>${isEn ? "Pack & Security-Validate Offline" : "本地打包并强制通过安全校验"}</strong><br />${isEn ? "Calls <code>create_custom_dog_skin</code> to assemble a real <code>.potepup</code> ZIP archive and runs <code>validate_skin_pack</code> (<code>tools/potepup-skin-validator/validate.mjs</code>) until it returns <code>[PASS]</code>." : "调用 <code>create_custom_dog_skin</code> 打包真实 <code>.potepup</code> ZIP，并自动运行 <code>validate_skin_pack</code> 校验，确保返回 <code>[PASS]</code> 零安全隐患。"}</li>
        <li><strong>${isEn ? "Drag & Drop to Equip on Any OS" : "拖拽离线换肤，全平台通用"}</strong><br />${isEn ? "Calls <code>get_install_instructions</code> and hands you a validated <code>.potepup</code> pack ready to drag onto PotePup on macOS, Windows, Linux, or UnionTech UOS." : "调用 <code>get_install_instructions</code> 输出安装步骤，把通过校验的 <code>.potepup</code> 拖入 macOS、Windows、Linux 或统信 UOS 窗口即可启用。"}</li>
      </ol>
      <div class="grid-2">
        <div class="card">
          <h3>${isEn ? "Register MCP Server & CLI Validator" : "挂载 MCP 服务与 CLI 离线校验"}</h3>
          ${codeBlock(mcpSetupCmd, lang)}
        </div>
        <div class="card">
          <h3>${isEn ? "Ready-to-Use dog_photo_to_potepup Prompt" : "发给 AI 的 dog_photo_to_potepup 提示词"}</h3>
          ${codeBlock(mcpPrompt, lang)}
        </div>
      </div>
      <div class="cta-row">
        <a class="btn btn-primary" href="../ai-mcp-guide/">${isEn ? "Full AI MCP Setup & 6-Tool Reference →" : "查看 AI MCP 完整配置与 6 工具参考 →"}</a>
      </div>
    </section>

    <section>
      <h2>${isEn ? "5. Custom Dog Skins FAQ" : "5. 自定义狗狗皮肤常见问题"}</h2>
      <div class="faq-list">
        ${skinFaqs.map((f, idx) => `<details class="faq-item"${idx < 2 ? " open" : ""}><summary>${esc(f.q)}</summary><div class="faq-answer"><p>${esc(f.a)}</p></div></details>`).join("")}
      </div>
      <div class="cta-row">
        <a class="btn btn-primary" href="${rootPrefix}workshop/">${isEn ? "Start Creating Your Dog Skin →" : "立即进入工坊制作专属小狗 →"}</a>
        <a class="btn btn-secondary" href="../faq/">${isEn ? "Read All 14 PotePup FAQs" : "查看全部 14 项 PotePup 问答"}</a>
        <a class="btn btn-secondary" href="../desktop-pet-guide/">${isEn ? "Desktop Pet Guide" : "纯原生桌宠选型指南"}</a>
      </div>
    </section>
  `;

  const articleSchema = {
    "@type": "Article",
    "headline": isEn
      ? "Custom Dog Desktop Pet Skins — Built-in Breeds, Offline DIY Workshop & AI Photo-to-Pet MCP"
      : "自定义狗狗桌宠皮肤完整指南 — 6 款内置犬种、极简 3 步工坊与 AI 看照片做桌宠",
    "datePublished": LASTMOD,
    "dateModified": LASTMOD,
    "author": { "@id": `${BASE_URL}/#organization` },
    "publisher": { "@id": `${BASE_URL}/#organization` },
    "image": OG_IMAGE_URL
  };
  const howToSchema = {
    "@type": "HowTo",
    "name": isEn
      ? "How to create a custom dog desktop pet skin for PotePup"
      : "如何制作 PotePup 自定义狗狗桌宠皮肤（.potepup）",
    "step": [
      {
        "@type": "HowToStep",
        "name": isEn ? "Choose a built-in breed base or 4-part upload" : "选择内置底稿涂色或上传 4 分件",
        "text": isEn
          ? "Open the offline Simple 3-Step Workshop and pick Path A (Alpha-Lock painting, e.g., Border Collie preset) or Path B (upload 4 PNG/WebP/JPG parts, e.g., Bichon Frise, with 1-click white-BG removal)."
          : "打开纯离线极简 3 步皮肤工坊，选择路径 A（Alpha-Lock 防出界涂色，如边牧黑白预设）或路径 B（上传比熊等 4 张分件并一键去白底）。"
      },
      {
        "@type": "HowToStep",
        "name": isEn ? "Align 7 pins, eye style & paw styling" : "校准 7 个对齐圆点、眼型与前爪袜套",
        "text": isEn
          ? "Drag the 7 color-coded pins to position ears, eyes, snout, and tail, choose bean, realistic almond amber, or almond_whale eyes, and set paw sock colors."
          : "拖动 7 个彩色圆点对齐耳尾与五官，选择豆豆眼、拟真琥珀杏仁眼或滞后斜眼，并设定前爪与袜套配色。"
      },
      {
        "@type": "HowToStep",
        "name": isEn ? "Or generate from a dog photo via potepup-workshop-mcp" : "或通过 potepup-workshop-mcp 看照片自动生成",
        "text": isEn
          ? "Optionally connect tools/potepup-workshop-mcp/server.mjs and run dog_photo_to_potepup to build and validate a .potepup pack directly from your dog's photo."
          : "也可挂载 tools/potepup-workshop-mcp/server.mjs 并发送自家狗狗照片触发 dog_photo_to_potepup，自动打包并校验 .potepup。"
      },
      {
        "@type": "HowToStep",
        "name": isEn ? "Export and drag into PotePup" : "导出并拖入 PotePup 窗口离线换肤",
        "text": isEn
          ? "Download the validated .potepup archive and drag it onto the PotePup window on macOS, Windows, Linux, or UnionTech UOS."
          : "下载通过安全校验的 .potepup 皮肤包，直接拖入 macOS、Windows、Linux 或统信 UOS 上的 PotePup 窗口即可启用。"
      }
    ]
  };
  const faqSchema = {
    "@type": "FAQPage",
    "mainEntity": skinFaqs.map((f) => ({
      "@type": "Question",
      "name": f.q,
      "acceptedAnswer": { "@type": "Answer", "text": f.a }
    }))
  };

  return renderLayout({
    lang,
    slug: "custom-dog-skins",
    title: isEn
      ? "Custom Dog Desktop Pet Skins — 6 Built-in Breeds, .potepup DIY Workshop & AI MCP | PotePup"
      : "自定义狗狗桌宠皮肤指南 — 6 款内置犬种、.potepup 极简工坊与 AI MCP | PotePup",
    description: isEn
      ? "Create custom dog desktop pet skins in PotePup v0.2.0: 6 built-in breeds (including realistic Black-and-Tan German Shepherd with almond amber eyes), Simple 3-Step Workshop (Border Collie Alpha-Lock painting & Bichon Frise 4-part white-BG cutout), .potepup v1 architecture, and potepup-workshop-mcp AI photo-to-pet workflow."
      : "全面掌握 PotePup v0.2.0 自定义狗狗桌宠皮肤：6 款内置原创犬种（含琥珀杏仁眼黑背铁包金德牧）、.potepup v1 分层架构、极简 3 步工坊（边牧防出界涂色与比熊 4 分件一键去白底 + 7 点对齐）及 potepup-workshop-mcp AI 看照片做桌宠。",
    canonicalUrl: isEn ? `${BASE_URL}/en/custom-dog-skins/` : `${BASE_URL}/custom-dog-skins/`,
    zhUrl: `${BASE_URL}/custom-dog-skins/`,
    enUrl: `${BASE_URL}/en/custom-dog-skins/`,
    rootPrefix,
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: "../" },
      { name: isEn ? "Custom Dog Skins" : "自定义狗狗皮肤", url: isEn ? `${BASE_URL}/en/custom-dog-skins/` : `${BASE_URL}/custom-dog-skins/` }
    ],
    extraSchemas: [articleSchema, howToSchema, faqSchema],
    bodyHtml
  });
}

function buildAiMcpGuidePage(lang) {
  const isEn = lang === "en";
  const rootPrefix = isEn ? "../../" : "../";

  const claudeCursorJson = JSON.stringify({
    mcpServers: {
      "potepup-workshop": {
        command: "node",
        args: ["<path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs"]
      }
    }
  }, null, 2);

  const codexCliCmd = `# 1. Register potepup-workshop-mcp in Codex CLI (Node.js 20+, zero npm install)
codex mcp add potepup-workshop -- \\
  node <path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs

# 2. Optional: allow exporting .potepup packs to a custom folder
POTEPUP_MCP_ALLOW_DIR="<path-to-output-dir>" \\
  node <path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs

# 3. Verify stdio JSON-RPC 2.0 server with the built-in E2E test suite
node --test <path-to-PotePup>/tools/potepup-workshop-mcp/server.test.mjs`;

  const photoPrompt = isEn
    ? `Use the potepup-workshop MCP server and follow the dog_photo_to_potepup prompt for this photo of my dog:
1. Call list_builtin_bases to inspect all 6 built-in silhouettes and 4 curated 14-zone diyZoneRecipes.
2. Match my dog's ear silhouette, coat colors, eyeStyle (bean, almond + irisColor, or almond_whale), and markings (avoid husky as an img2img base for patterned breeds).
3. Call get_split_template with the best baseBreed and a concise dogDescription.
4. Call create_custom_dog_skin (fast 14-zone DIY path or 4 clean transparent RGBA PNG parts) to build a .potepup ZIP pack.
5. Call validate_skin_pack to confirm [PASS] with zero errors, then call get_install_instructions.`
    : `请调用 potepup-workshop MCP 的 dog_photo_to_potepup 工作流，根据我附上的狗狗照片制作专属桌宠：
1. 先调用 list_builtin_bases 查看 6 款内置底型与 4 套 14 分区 diyZoneRecipes 配方；
2. 对照照片匹配耳型底图、毛色、eyeStyle（bean / 自定义虹膜色 almond / almond_whale）与花纹（注意：非哈士奇花纹犬种不要拿 husky 当 img2img 底稿）；
3. 调用 get_split_template 获取目标底型的 416×416 坐标与 4 件套透明 PNG 拆件规范；
4. 调用 create_custom_dog_skin（快速 14 分区 DIY 或传入 4 张透明 RGBA PNG 分件）打包 .potepup；
5. 调用 validate_skin_pack 校验输出 [PASS]，再调用 get_install_instructions 返回拖拽离线安装步骤。`;

  const sampleSkinCall = JSON.stringify({
    tool: "create_custom_dog_skin",
    arguments: {
      id: "my_corgi_mochi",
      nameZh: "麻薯柯基",
      nameEn: "Mochi Corgi",
      baseBreed: "samoyed",
      size: "M",
      eyeStyle: "bean",
      ink: "#4A2E1B",
      legPrimary: "#E59856",
      legShade: "#CC7E3F",
      outputPath: "./my_corgi_mochi.potepup"
    }
  }, null, 2);

  const sampleKbCall = JSON.stringify({
    tool: "create_keyboard_theme",
    arguments: {
      id: "matcha_cream_kb",
      nameZh: "抹茶奶油键盘",
      nameEn: "Matcha Cream Keyboard",
      caseColor: "#E8EFE2",
      plateColor: "#3D4F3A",
      keyColor: "#FAF7EE",
      accentColor: "#6B9B59",
      legendColor: "#243022",
      rgbMode: "breathe",
      outputPath: "./matcha_cream_kb.potepup-kb"
    }
  }, null, 2);

  const mcpTools = [
    {
      name: "list_builtin_bases",
      params: isEn ? "None (<code>{}</code>)" : "无参数（<code>{}</code>）",
      desc: isEn
        ? "Lists all 6 built-in breeds (<code>golden</code>, <code>samoyed</code>, <code>shepherd</code>, <code>husky</code>, <code>malamute</code>, <code>jack_russell</code> + aliases <code>jack</code>/<code>jrt</code>/<code>gsd</code>), <code>sizeClass</code>, <code>eyeStyle</code>, <code>irisColor</code>, <code>416×416</code> placements, and 4 curated 14-zone <code>diyZoneRecipes</code>."
        : "列出全部 6 款内置犬种（<code>golden</code>、<code>samoyed</code>、<code>shepherd</code>、<code>husky</code>、<code>malamute</code>、<code>jack_russell</code> 及别名 <code>jack</code>/<code>jrt</code>/<code>gsd</code>）、体型、眼型、虹膜色、<code>416×416</code> 锚点位置与 4 套 14 分区 <code>diyZoneRecipes</code> 配方。"
    },
    {
      name: "get_split_template",
      params: "<code>baseBreed?</code>, <code>dogDescription?</code>",
      desc: isEn
        ? "Returns the exact 4-part transparent RGBA PNG/WebP contract (<code>parts/core.png</code>, <code>parts/tail.png</code>, optional <code>earLeft.png</code>, nullable <code>earRight.png</code>), <code>416×416</code> logical / <code>1024×1024</code> recommended canvas specs, <code>anchors</code>, <code>neckWarp</code>, <code>mouth</code>, and tailored image-generation prompts."
        : "返回精确的 4 件套透明 RGBA PNG/WebP 规范（<code>parts/core.png</code>、<code>parts/tail.png</code>、可选 <code>earLeft.png</code> 与可空 <code>earRight.png</code>）、<code>416×416</code> 逻辑坐标 / <code>1024×1024</code> 推荐导出尺寸、<code>anchors</code>、<code>neckWarp</code>、<code>mouth</code> 与定制生图提示词模板。"
    },
    {
      name: "create_custom_dog_skin",
      params: "<code>id*</code>, <code>nameZh*</code>, <code>nameEn?</code>, <code>baseBreed?</code>, <code>size?</code>, <code>parts?</code>, <code>eyeStyle?</code>, <code>irisColor?</code>, <code>ink?</code>, <code>legPrimary?</code>, <code>legShade?</code>, <code>badgeColor?</code>, <code>diyZones?</code>, <code>outputPath?</code>",
      desc: isEn
        ? "Builds a real offline <code>.potepup</code> ZIP archive—either packing custom 4-part transparent PNG/WebP paths or cloning clean <code>baseBreed</code> sprites with custom palette, eye style, and 14-zone <code>diyZones</code>—then automatically validates it with <code>validate.mjs --type skin</code>."
        : "生成真实离线 <code>.potepup</code> ZIP 桌宠包：支持传入 4 张自定义透明 PNG/WebP 路径，或直接克隆干净的 <code>baseBreed</code> 底件并叠加自定义调色板、眼型与 14 分区 <code>diyZones</code>，写入后自动调用 <code>validate.mjs --type skin</code> 校验。"
    },
    {
      name: "create_keyboard_theme",
      params: "<code>id*</code>, <code>nameZh*</code>, <code>nameEn?</code>, <code>caseColor?</code>, <code>plateColor?</code>, <code>keyColor?</code>, <code>accentColor?</code>, <code>legendColor?</code>, <code>glowColor?</code>, <code>rgbMode?</code>, <code>outputPath?</code>",
      desc: isEn
        ? "Generates a validated <code>.potepup-kb</code> JSON theme for the 61-key 3D mechanical keyboard &amp; wireless mouse with automatic 3D case/keycap bevel shading and RGB modes (<code>off</code>, <code>static</code>, <code>breathe</code>, <code>wave</code>, <code>reactive</code>, <code>rainbow</code>)."
        : "生成并通过校验的 <code>.potepup-kb</code> 61 键 3D 机械键盘与无线鼠标主题 JSON，自动计算外壳/键帽立体明暗渐变，支持 <code>off</code>、<code>static</code>、<code>breathe</code>、<code>wave</code>、<code>reactive</code>、<code>rainbow</code> 六种 RGB 灯效。"
    },
    {
      name: "validate_skin_pack",
      params: "<code>path*</code>, <code>type?</code> (<code>skin</code> | <code>kb</code>)",
      desc: isEn
        ? "Executes PotePup's zero-dependency security &amp; schema validator (<code>tools/potepup-skin-validator/validate.mjs</code>) on a <code>.potepup</code>, <code>.potepup-kb</code>, <code>.json</code>, or unpacked skin directory, returning structured errors, warnings, and CLI <code>[PASS]</code> summary."
        : "对 <code>.potepup</code>、<code>.potepup-kb</code>、<code>.json</code> 或解包皮肤目录执行零依赖安全与 Schema 校验器（<code>tools/potepup-skin-validator/validate.mjs</code>），返回结构化错误、警告与 CLI <code>[PASS]</code> 摘要。"
    },
    {
      name: "get_install_instructions",
      params: "<code>platform?</code> (<code>all|macos|windows|linux|uos</code>), <code>packType?</code> (<code>skin|keyboard-theme</code>)",
      desc: isEn
        ? "Returns platform-specific drag-and-drop and Preferences offline import instructions for macOS, Windows 10/11, Linux, and UnionTech UOS / Kylin, plus the validator CLI command."
        : "返回 macOS、Windows 10/11、Linux 与统信 UOS / 银河麒麟的离线拖拽与偏好设置导入步骤，并附带 CLI 校验命令与离线工坊入口。"
    }
  ];

  const diyRecipes = [
    {
      id: "shepherd_black_mask",
      title: isEn ? "Shepherd Black Mask & Saddle" : "德牧铁包金黑口套",
      base: "shepherd · almond (#6E3714)",
      desc: isEn
        ? "Classic black-and-tan back saddle, soft charcoal muzzle mask, tan pip eyebrows, dark paw socks, and warm chestnut-amber almond eyes."
        : "正宗黑背铁包金背鞍、柔边炭黑口套、豆点眉、深色爪袜与温润深栗琥珀色杏仁眼。"
    },
    {
      id: "corgi_white_socks",
      title: isEn ? "Corgi / Shiba White Bib & Socks" : "柯基 / 柴犬白围脖白袜",
      base: "samoyed · bean",
      desc: isEn
        ? "Warm red-gold coat with crisp white chest bib, white snout patch, pip brows, soft cheek blush, and white paw socks."
        : "暖红金毛色配雪白围脖、白嘴套、豆点眉、柔粉腮红与标志性白手套爪袜。"
    },
    {
      id: "ice_blue_heterochromia",
      title: isEn ? "Smoky Slate & Ice-Blue Heterochromia" : "烟灰冰蓝异瞳",
      base: "samoyed · almond (#2EA8E6 / #D9821E)",
      desc: isEn
        ? "Smoky slate crown and back saddle, snowy chest and paw socks, arch brows, and ice-blue left eye paired with warm amber right eye."
        : "烟灰头顶与背鞍、雪白胸毛与白爪袜、弯眉，搭配左眼冰蓝 + 右眼暖琥珀双色异瞳。"
    },
    {
      id: "caramel_milk_tea",
      title: isEn ? "Caramel Milk-Tea Floppy Pup" : "焦糖奶茶垂耳修勾",
      base: "golden · bean",
      desc: isEn
        ? "Toasted caramel coat, cream snout and chest bib, soft blush, and round glossy bean eyes—ideal for poodles, doodles, or golden mixes."
        : "烤焦糖奶茶色被毛、奶油嘴套与胸毛、柔和腮红与圆润豆豆眼，适合泰迪、比熊混血或金毛系垂耳犬。"
    }
  ];

  const mcpFaqs = [
    {
      q: isEn
        ? "Does potepup-workshop-mcp require npm install, Python, or an API key?"
        : "运行 potepup-workshop-mcp 需要 npm install、Python 或付费 API Key 吗？",
      a: isEn
        ? "No. tools/potepup-workshop-mcp/server.mjs uses only Node.js 20+ standard library modules (node:fs, node:os, node:path, node:vm, node:readline, node:child_process) with zero npm dependencies and zero external network calls. It speaks standard newline-delimited JSON-RPC 2.0 (protocol 2024-11-05) over stdin/stdout while routing diagnostics strictly to stderr."
        : "完全不需要。tools/potepup-workshop-mcp/server.mjs 仅依赖 Node.js 20+ 原生内置模块（node:fs、node:os、node:path、node:vm、node:readline、node:child_process），零 npm 第三方依赖、零外部网络请求，基于标准换行分隔 JSON-RPC 2.0（协议版本 2024-11-05）通过 stdin/stdout 通信，日志严格输出至 stderr。"
    },
    {
      q: isEn
        ? "Can I generate a custom dog skin from a photo even if my AI client has no image-generation tool?"
        : "如果我的 AI 客户端没有生图工具，只靠看照片能做出自定义狗狗皮肤吗？",
      a: isEn
        ? "Yes. The dog_photo_to_potepup workflow supports two paths: (1) Fast 14-Zone DIY Path—call create_custom_dog_skin without custom PNG paths to clone the closest built-in baseBreed silhouette (floppy golden, fluffy erect samoyed/malamute, sleek shepherd, or compact jack_russell) and apply your dog's exact coat palette, eyeStyle, irisColor, and 14-zone diyZones; (2) Full Custom 4-Part Artwork Path—if your agent has an image generator, produce 4 transparent RGBA PNGs (core, tail, earLeft, earRight) using get_split_template and pass their paths to create_custom_dog_skin."
        : "完全可以。dog_photo_to_potepup 工作流支持两条路径：（1）快速 14 分区 DIY 路径——直接调用 create_custom_dog_skin（省略自定义 PNG 路径），自动克隆最匹配的内置耳型底稿并叠加照片提取的毛色、eyeStyle、irisColor 与 14 分区 diyZones；（2）完整 4 分件自绘路径——若 Agent 具备生图/抠图工具，可按 get_split_template 规范生成 4 张透明 RGBA PNG 并传入路径打包。"
    },
    {
      q: isEn
        ? "Why does list_builtin_bases warn against using husky as an img2img base for patterned dogs?"
        : "为什么 list_builtin_bases 会警告不要把 husky 当作其他花纹犬种的 img2img 底图？",
      a: isEn
        ? "The built-in husky sprite carries a high-contrast three-flame forehead mask that strongly bleeds through image-to-image models when generating other breeds. Choose golden (floppy ears), samoyed (fluffy erect ears), shepherd (sleek erect ears + almond eyes), or jack_russell (small smooth single-folded ear) as clean reference silhouettes instead."
        : "内置 husky 底图带有高对比度的「三把火」额头面具，用于图生图（img2img）时极易透色串纹。制作非哈士奇花纹犬种时，建议优先选用 golden（垂耳）、samoyed（蓬松立耳）、shepherd（俐落立耳 + 杏仁眼）或 jack_russell（小型短毛折耳）作为干净底型。"
    },
    {
      q: isEn
        ? "Where is potepup-workshop-mcp allowed to write generated .potepup and .potepup-kb files?"
        : "potepup-workshop-mcp 允许把生成的 .potepup 和 .potepup-kb 写到哪些目录？",
      a: isEn
        ? "For security, resolveSafeOutputPath strictly confines writes to the current working directory (cwd), the PotePup repository root, the OS temp directory (tmpdir), or an explicit directory you opt into via the POTEPUP_MCP_ALLOW_DIR environment variable. Relative '..' path traversal, symlinks, null bytes, and URI schemes are rejected automatically."
        : "出于本地安全考虑，resolveSafeOutputPath 严格将写入范围限制在当前工作目录（cwd）、PotePup 仓库根目录、系统临时目录（tmpdir），或你显式设置的 POTEPUP_MCP_ALLOW_DIR 环境变量目录内，自动拦截相对路径穿越（..）、软链接、空字节与 URI 协议。"
    },
    {
      q: isEn
        ? "Does the MCP server upload my dog photo or execute scripts inside exported packs?"
        : "这个 MCP 服务会把我的狗狗照片上传到服务器，或在皮肤包里塞入脚本吗？",
      a: isEn
        ? "Never. potepup-workshop-mcp runs 100% locally on your machine with zero telemetry or network calls. Every generated .potepup and .potepup-kb file is strictly declarative data (schemaVersion: 1, <= 2 MB/image, <= 8 MB unpacked, <= 2048x2048 px, RGBA magic bytes, strict #HEX/rgba() color whitelist) verified by tools/potepup-skin-validator/validate.mjs before returning."
        : "绝不会。potepup-workshop-mcp 100% 在本机离线运行，零遥测、零网络请求。所有生成的 .potepup 与 .potepup-kb 均为纯声明式数据（schemaVersion: 1、单图 <= 2 MB、解压总计 <= 8 MB、尺寸 <= 2048×2048 px、真 PNG/WebP 魔数与色值白名单），返回前均强制通过 tools/potepup-skin-validator/validate.mjs 安全校验。"
    }
  ];

  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">potepup-workshop-mcp v${VERSION} · ${isEn ? "Zero-Dep Node.js 20+ Stdio MCP" : "零依赖 Node.js 20+ Stdio MCP 服务"}</span>
      <h1>${isEn ? "PotePup AI MCP Guide — Build Validated .potepup Dog Pets from a Photo" : "potepup-workshop-mcp 接入指南 — 让 AI 看照片一键生成 .potepup 狗狗桌宠"}</h1>
      <p class="lead">${isEn
        ? "Connect PotePup's zero-dependency Node.js 20+ stdio JSON-RPC 2.0 MCP server (<code>tools/potepup-workshop-mcp/server.mjs</code>) to Claude Desktop, Cursor, Codex CLI, Antigravity, or Cline. Exposes 6 real tools, 2 resources, and the <code>dog_photo_to_potepup</code> workflow prompt to pack and security-validate offline <code>.potepup</code> dog skins and <code>.potepup-kb</code> mechanical keyboard themes."
        : "无需 npm install、零外部依赖：将仓库内置的 Node.js 20+ stdio JSON-RPC 2.0 MCP 服务（<code>tools/potepup-workshop-mcp/server.mjs</code>）一键挂载到 Claude Desktop、Cursor、Codex CLI、Antigravity 或 Cline，通过 6 个真实工具、2 个资源与 <code>dog_photo_to_potepup</code> 工作流，把自家狗狗照片直接变成通过安全校验的纯离线 <code>.potepup</code> 桌宠与 <code>.potepup-kb</code> 键盘主题。"}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="#mcp-setup">${isEn ? "Copy Client Config →" : "一键复制客户端配置 →"}</a>
        <a class="btn btn-dark" href="${rootPrefix}workshop/">${isEn ? "Open Offline DIY Workshop" : "打开离线 DIY 工坊"}</a>
        <a class="btn btn-secondary" href="../custom-dog-skins/">${isEn ? "Custom Dog Skins Guide" : "自定义狗狗皮肤指南"}</a>
        <a class="btn btn-secondary" href="${REPO_URL}/tree/main/tools/potepup-workshop-mcp" target="_blank" rel="noopener">GitHub Source</a>
      </div>
      <div class="facts-strip">
        <div class="fact-pill"><div class="fact-val">0 npm</div><div class="fact-lbl">${isEn ? "Pure Node.js 20+ built-ins" : "纯 Node.js 20+ 零第三方依赖"}</div></div>
        <div class="fact-pill"><div class="fact-val">6 ${isEn ? "Tools" : "核心工具"}</div><div class="fact-lbl">${isEn ? "Bases, templates, pack & validate" : "底型、拆件、打包与离线校验"}</div></div>
        <div class="fact-pill"><div class="fact-val">2 ${isEn ? "Resources" : "内置资源"}</div><div class="fact-lbl">${isEn ? "Split guide + live breed catalog" : "拆件文档 + 实时犬种配方"}</div></div>
        <div class="fact-pill"><div class="fact-val">100% ${isEn ? "Offline" : "离线"}</div><div class="fact-lbl">${isEn ? "Stdio JSON-RPC 2.0 (2024-11-05)" : "Stdio JSON-RPC 2.0 安全沙箱"}</div></div>
      </div>
      <div class="hero-media">
        ${renderSpriteCrop(rootPrefix, "work-sheet-1.webp", 2688, 1520, [4, 764, 1336, 752], isEn ? "PotePup Workshop & potepup-workshop-mcp automated custom dog skin creation" : "PotePup 皮肤工坊与 potepup-workshop-mcp 自动化狗狗桌宠生成流程", true)}
      </div>
    </section>

    <section id="mcp-setup">
      <h2>${isEn ? "1. Quick Setup (Claude Desktop, Cursor, Codex CLI & Antigravity)" : "1. 一键接入配置（Claude Desktop / Cursor / Codex CLI / Antigravity）"}</h2>
      <p class="lead">${isEn
        ? "Clone the PotePup repository locally, verify Node.js 20+ (<code>node -v</code>), and replace <code>&lt;path-to-PotePup&gt;</code> with your local repository directory. Diagnostics print strictly to <code>stderr</code> so <code>stdout</code> stays pure JSON-RPC."
        : "克隆 PotePup 仓库并确认本机已安装 Node.js 20+（<code>node -v</code>），把下方 <code>&lt;path-to-PotePup&gt;</code> 替换为你的本地仓库路径即可。服务日志严格输出到 <code>stderr</code>，确保 <code>stdout</code> 为 100% 纯净 JSON-RPC 协议流。"}</p>
      <div class="grid-2">
        <div class="card">
          <span class="badge badge-tomato">JSON Config</span>
          <h3>Claude Desktop / Cursor / Antigravity / Cline</h3>
          <p>${isEn
            ? "Add this entry to <code>claude_desktop_config.json</code>, <code>.cursor/mcp.json</code>, or your Antigravity / Cline MCP JSON config:"
            : "将下方配置写入 <code>claude_desktop_config.json</code>、<code>.cursor/mcp.json</code> 或 Antigravity / Cline 的 MCP 配置文件："}</p>
          ${codeBlock(claudeCursorJson, lang)}
        </div>
        <div class="card">
          <span class="badge">CLI &amp; E2E Test</span>
          <h3>Codex CLI &amp; ${isEn ? "Stdio Self-Test" : "本地协议自检"}</h3>
          <p>${isEn
            ? "Register in one command and verify all 6 tools, 2 resources, and 1 prompt using the built-in Node test runner:"
            : "一行命令注册至 Codex CLI，并可通过内置 Node 测试套件一键验证全部 6 个工具、2 个资源与 1 个提示词："}</p>
          ${codeBlock(codexCliCmd, lang)}
        </div>
      </div>
      <div class="callout">
        <strong>${isEn ? "Safe Output Sandbox" : "本地写入安全边界"}:</strong>
        ${isEn
          ? "<code>create_custom_dog_skin</code> and <code>create_keyboard_theme</code> only write inside <code>cwd</code>, the PotePup repo root, system <code>tmpdir</code>, or an explicit <code>POTEPUP_MCP_ALLOW_DIR</code> folder—automatically rejecting <code>..</code> traversal, symlinks, and URI paths."
          : "<code>create_custom_dog_skin</code> 与 <code>create_keyboard_theme</code> 仅允许写入当前工作目录（<code>cwd</code>）、仓库根目录、系统 <code>tmpdir</code> 或显式配置的 <code>POTEPUP_MCP_ALLOW_DIR</code>，自动拦截 <code>..</code> 路径穿越、软链接与非法 URI。"}
      </div>
    </section>

    <section id="mcp-tools">
      <h2>${isEn ? "2. Complete Reference of All 6 MCP Tools" : "2. 全部 6 个真实 MCP 工具完整参考"}</h2>
      <p>${isEn
        ? "Every tool is registered in <code>tools/potepup-workshop-mcp/server.mjs</code> with strict JSON Schema validation (<code>additionalProperties: false</code>) and structured JSON text responses:"
        : "以下 6 个工具均直接定义于 <code>tools/potepup-workshop-mcp/server.mjs</code>，具备严格 JSON Schema 校验（<code>additionalProperties: false</code>）与结构化 JSON 返回值："}</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${isEn ? "Tool Name" : "工具名称"}</th>
              <th>${isEn ? "Parameters (* = required)" : "参数（* 为必填）"}</th>
              <th>${isEn ? "Behavior & Output" : "功能与输出"}</th>
            </tr>
          </thead>
          <tbody>
            ${mcpTools.map((t) => `<tr><td><code>${t.name}</code></td><td>${t.params}</td><td>${t.desc}</td></tr>`).join("")}
          </tbody>
        </table>
      </div>
      <div class="grid-2">
        <div class="card">
          <h3>${isEn ? "Sample Tool Call: create_custom_dog_skin" : "工具调用示例：create_custom_dog_skin"}</h3>
          ${codeBlock(sampleSkinCall, lang)}
        </div>
        <div class="card">
          <h3>${isEn ? "Sample Tool Call: create_keyboard_theme" : "工具调用示例：create_keyboard_theme"}</h3>
          ${codeBlock(sampleKbCall, lang)}
        </div>
      </div>
    </section>

    <section id="mcp-resources">
      <h2>${isEn ? "3. Built-in Resources, dog_photo_to_potepup Prompt & 4 DIY Recipes" : "3. 内置 2 项资源、dog_photo_to_potepup 提示词与 4 套 14 分区配方"}</h2>
      <div class="grid-3">
        <article class="card">
          <span class="badge">Resource 01 · text/markdown</span>
          <h3><code>potepup://docs/split-guide</code></h3>
          <p>${isEn
            ? "Streams the official <code>docs/custom-skin-format.md</code> specification covering <code>.potepup</code> v1 ZIP structure, <code>416×416</code> logical coordinates, 4-part RGBA PNG rules, and <code>.potepup-kb</code> schema."
            : "直接向 Agent 提供官方 <code>docs/custom-skin-format.md</code> 规范文档，涵盖 <code>.potepup</code> v1 压缩包结构、<code>416×416</code> 逻辑坐标、4 件套透明 PNG 规则与 <code>.potepup-kb</code> 键盘格式。"}</p>
        </article>
        <article class="card">
          <span class="badge">Resource 02 · application/json</span>
          <h3><code>potepup://breeds/builtin</code></h3>
          <p>${isEn
            ? "Dynamic JSON catalog reading real <code>app/renderer/js/breeds.js</code> and <code>breed_assets.js</code>—providing all 6 built-in dog bases, anchor coordinates, palette hex values, and curated 14-zone DIY recipes."
            : "动态读取真实 <code>app/renderer/js/breeds.js</code> 与 <code>breed_assets.js</code>，返回 6 款内置犬种、骨骼锚点坐标、调色板色值及 4 套 14 分区 DIY 配方。"}</p>
        </article>
        <article class="card">
          <span class="badge badge-tomato">Prompt · Multimodal Workflow</span>
          <h3><code>dog_photo_to_potepup</code></h3>
          <p>${isEn
            ? "Reusable MCP prompt accepting optional <code>dogDescription</code> and <code>baseBreed</code> arguments, instructing the agent through all 6 steps from inspecting a user's dog photo to returning a validated <code>.potepup</code> pack."
            : "可复用 MCP Prompt（支持可选 <code>dogDescription</code> 与 <code>baseBreed</code> 参数），引导 Agent 按标准 6 步把用户上传的狗狗照片转化为校验通过的 <code>.potepup</code> 桌宠包。"}</p>
        </article>
      </div>

      <h3>${isEn ? "4 Curated 14-Zone diyZoneRecipes Returned by list_builtin_bases" : "list_builtin_bases 内置的 4 套 14 分区 diyZoneRecipes 精选配方"}</h3>
      <div class="grid-2">
        ${diyRecipes.map((r) => `<article class="card"><span class="badge">${esc(r.base)}</span><h3>${esc(r.title)} <code>${r.id}</code></h3><p>${esc(r.desc)}</p></article>`).join("")}
      </div>
    </section>

    <section id="photo-to-pet">
      <h2>${isEn ? "4. Step-by-Step Photo-to-Pet Workflow (6 Steps)" : "4. 从一张狗狗照片到活体桌宠（完整 6 步工作流）"}</h2>
      <p class="lead">${isEn
        ? "Attach any clear photo of your dog in Claude Desktop, Cursor, Codex, or Antigravity and let the agent run the exact <code>dog_photo_to_potepup</code> sequence:"
        : "在 Claude Desktop、Cursor、Codex 或 Antigravity 中发一张清晰狗狗照片，Agent 将自动执行以下 6 步端到端流程："}</p>
      <ol class="step-list">
        <li><strong>${isEn ? "Inspect Built-in Bases & Curated Recipes" : "读取 6 款内置底型与 14 分区配方"}</strong><br />${isEn ? "Calls <code>list_builtin_bases</code> to inspect ear silhouettes, <code>sizeClass</code> (S/M/L), eye engines, and 4 starting <code>diyZoneRecipes</code>." : "调用 <code>list_builtin_bases</code> 获取全部耳型轮廓、体型（S/M/L）、眼型引擎与 4 套精选配方。"}</li>
        <li><strong>${isEn ? "Analyze Ear Shape, Coat Palette, Eye Style & Markings" : "解析照片中的耳型、毛色、眼型与斑纹"}</strong><br />${isEn ? "Maps floppy ears to <code>golden</code>, fluffy erect ears to <code>samoyed</code>/<code>malamute</code>, sleek erect ears + almond eyes to <code>shepherd</code>, or small smooth single-folded ear to <code>jack_russell</code>—and extracts <code>eyeStyle</code> (<code>bean</code> / <code>almond</code> + <code>irisColor</code> / <code>almond_whale</code>) plus 14-zone <code>diyZones</code> (muzzle, brows, cheeks, eyes, pawSocks, and 9 fur zones)." : "按耳型匹配底稿：垂耳选 <code>golden</code>、蓬松立耳选 <code>samoyed</code>/<code>malamute</code>、俐落立耳与杏仁眼选 <code>shepherd</code>、小型短毛折耳选 <code>jack_russell</code>；同时提取眼型（<code>bean</code> / 自定义虹膜色 <code>almond</code> / <code>almond_whale</code>）与 14 分区花纹（口套、眉毛、腮红、异瞳、爪袜与 9 个毛色区）。"}</li>
        <li><strong>${isEn ? "Fetch 4-Part Split Contract via get_split_template" : "调用 get_split_template 读取 4 分件契约"}</strong><br />${isEn ? "Retrieves the <code>416×416</code> logical anchors, <code>1024×1024</code> recommended export size, and prompts ensuring <code>core.png</code> has a clean fur face (no drawn eyes/nose/mouth) and no front legs so the 60FPS engine animates blinking, gaze, panting, headset, and Bezier IK paws." : "读取 <code>416×416</code> 逻辑锚点、<code>1024×1024</code> 推荐画布与生图约束：<code>core.png</code> 保持无五官净脸且不画双前爪，把眨眼、看鼠标、吐舌、耳机与贝塞尔 IK 敲键前爪完全交给 60FPS 引擎实时驱动。"}</li>
        <li><strong>${isEn ? "Assemble .potepup Pack (Fast 14-Zone DIY or Custom 4-Part PNGs)" : "调用 create_custom_dog_skin 打包 .potepup"}</strong><br />${isEn ? "Calls <code>create_custom_dog_skin</code>—either cloning clean base sprites with your custom palette &amp; <code>diyZones</code> in seconds, or packing 4 custom transparent RGBA PNG/WebP sprites—and automatically runs the validator." : "调用 <code>create_custom_dog_skin</code>：既可秒速克隆干净底件叠加 14 分区配色，也可打包 4 张自定义透明 RGBA PNG/WebP 拆件，并在生成后自动执行安全校验。"}</li>
        <li><strong>${isEn ? "Confirm [PASS] with validate_skin_pack" : "调用 validate_skin_pack 复核 [PASS]"}</strong><br />${isEn ? "Verifies <code>schemaVersion: 1</code>, <code><= 2 MB</code>/image, <code><= 8 MB</code> unpacked, <code><= 2048×2048 px</code>, true RGBA magic bytes, strict color whitelist, and zero scripts/URLs." : "复核 <code>schemaVersion: 1</code>、单图 <code><= 2 MB</code>、解压总计 <code><= 8 MB</code>、分辨率 <code><= 2048×2048 px</code>、真 RGBA 魔数、严格色值白名单与零脚本/零外链。"}</li>
        <li><strong>${isEn ? "Drop into PotePup & Optional Matching Keyboard" : "拖入 PotePup 离线启用（可选配套键盘）"}</strong><br />${isEn ? "Calls <code>get_install_instructions</code> for macOS, Windows, Linux, or UnionTech UOS drag-and-drop import—and optionally calls <code>create_keyboard_theme</code> to craft a matching <code>.potepup-kb</code> mechanical keyboard." : "调用 <code>get_install_instructions</code> 输出 macOS、Windows、Linux 或统信 UOS 拖拽导入步骤，还可选调用 <code>create_keyboard_theme</code> 生成配色呼应的 <code>.potepup-kb</code> 机械键盘主题。"}</li>
      </ol>
      <h3>${isEn ? "Copy-Ready Prompt to Send Along with Your Dog's Photo" : "连同狗狗照片一起发送给 AI 的开箱提示词"}</h3>
      ${codeBlock(photoPrompt, lang)}
    </section>

    <section id="mcp-faq">
      <h2>${isEn ? "5. potepup-workshop-mcp FAQ" : "5. potepup-workshop-mcp 常见问题"}</h2>
      <div class="faq-list">
        ${mcpFaqs.map((f, idx) => `<details class="faq-item"${idx < 2 ? " open" : ""}><summary>${esc(f.q)}</summary><div class="faq-answer"><p>${esc(f.a)}</p></div></details>`).join("")}
      </div>
      <div class="cta-row">
        <a class="btn btn-primary" href="${rootPrefix}workshop/">${isEn ? "Try the Offline DIY Workshop →" : "进入离线皮肤工坊试玩 →"}</a>
        <a class="btn btn-secondary" href="../workshop-guide/">${isEn ? "Workshop & Spec Guide" : "皮肤工坊与格式规范"}</a>
        <a class="btn btn-secondary" href="../custom-dog-skins/">${isEn ? "Custom Dog Skins" : "自定义狗狗皮肤指南"}</a>
        <a class="btn btn-secondary" href="../download/">${isEn ? `Download PotePup v${VERSION}` : `下载 PotePup v${VERSION}`}</a>
      </div>
    </section>
  `;

  const techArticleSchema = {
    "@type": "TechArticle",
    "headline": isEn
      ? "PotePup AI MCP Guide — potepup-workshop-mcp Setup, 6 Tools & Photo-to-Pet Workflow"
      : "potepup-workshop-mcp 接入指南 — 6 个 MCP 工具、资源与 AI 看照片做狗狗桌宠",
    "proficiencyLevel": "Beginner",
    "dependencies": "Node.js 20+ (zero npm dependencies)",
    "datePublished": LASTMOD,
    "dateModified": LASTMOD,
    "author": { "@id": `${BASE_URL}/#organization` },
    "publisher": { "@id": `${BASE_URL}/#organization` },
    "image": OG_IMAGE_URL
  };
  const howToSchema = {
    "@type": "HowTo",
    "name": isEn
      ? "How to turn a dog photo into a validated .potepup desktop pet via potepup-workshop-mcp"
      : "如何用 potepup-workshop-mcp 把狗狗照片变成通过校验的 .potepup 桌面宠物",
    "step": [
      {
        "@type": "HowToStep",
        "name": isEn ? "Register potepup-workshop-mcp in your AI client" : "在 AI 客户端挂载 potepup-workshop-mcp",
        "text": isEn
          ? "Add node <path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs to Claude Desktop, Cursor, Antigravity, or Codex CLI with zero npm dependencies."
          : "将 node <path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs 配置到 Claude Desktop、Cursor、Antigravity 或 Codex CLI，无需安装 npm 依赖。"
      },
      {
        "@type": "HowToStep",
        "name": isEn ? "Inspect built-in bases and split template" : "读取内置底型与 4 分件拆件规范",
        "text": isEn
          ? "Attach your dog's photo and let the agent call list_builtin_bases and get_split_template to match ear shape, eyeStyle, palette, and 14-zone diyZones or 4 transparent RGBA PNG parts."
          : "发送狗狗照片并让 Agent 调用 list_builtin_bases 与 get_split_template，匹配耳型、眼型、毛色与 14 分区 diyZones 或 4 张透明 RGBA PNG 分件。"
      },
      {
        "@type": "HowToStep",
        "name": isEn ? "Pack and validate the .potepup archive" : "打包并通过 validate_skin_pack 安全校验",
        "text": isEn
          ? "Call create_custom_dog_skin and confirm [PASS] with validate_skin_pack (zero scripts, zero external URLs, strict size and RGBA magic-byte checks)."
          : "调用 create_custom_dog_skin 打包 .potepup 并通过 validate_skin_pack 校验返回 [PASS]（零脚本、零外链、严格体积与魔数校验）。"
      },
      {
        "@type": "HowToStep",
        "name": isEn ? "Drag and drop into PotePup offline" : "拖入 PotePup 窗口离线换肤",
        "text": isEn
          ? "Follow get_install_instructions to drag the validated .potepup file onto PotePup on macOS, Windows, Linux, or UnionTech UOS."
          : "按 get_install_instructions 指引，将通过校验的 .potepup 文件直接拖入 macOS、Windows、Linux 或统信 UOS 上的 PotePup 窗口即可启用。"
      }
    ]
  };
  const faqSchema = {
    "@type": "FAQPage",
    "mainEntity": mcpFaqs.map((f) => ({
      "@type": "Question",
      "name": f.q,
      "acceptedAnswer": { "@type": "Answer", "text": f.a }
    }))
  };

  return renderLayout({
    lang,
    slug: "ai-mcp-guide",
    title: isEn
      ? "PotePup AI MCP Guide — potepup-workshop-mcp Setup, 6 Tools & Photo-to-Pet Workflow"
      : "potepup-workshop-mcp 接入指南 — 6 个 MCP 工具、资源与 AI 看照片做狗狗桌宠 | PotePup",
    description: isEn
      ? "Complete setup and tool reference for potepup-workshop-mcp: zero-dependency Node.js 20+ stdio MCP server with 6 real tools, 2 resources, and the dog_photo_to_potepup prompt for Claude Desktop, Cursor, Codex, and Antigravity."
      : "potepup-workshop-mcp 完整配置与工具参考：零依赖 Node.js 20+ stdio MCP 服务，含 6 个真实工具、2 项资源与 dog_photo_to_potepup 工作流，适配 Claude Desktop、Cursor、Codex 与 Antigravity。",
    canonicalUrl: isEn ? `${BASE_URL}/en/ai-mcp-guide/` : `${BASE_URL}/ai-mcp-guide/`,
    zhUrl: `${BASE_URL}/ai-mcp-guide/`,
    enUrl: `${BASE_URL}/en/ai-mcp-guide/`,
    rootPrefix,
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: "../" },
      { name: isEn ? "AI MCP Guide" : "AI MCP 接入指南", url: isEn ? `${BASE_URL}/en/ai-mcp-guide/` : `${BASE_URL}/ai-mcp-guide/` }
    ],
    extraSchemas: [techArticleSchema, howToSchema, faqSchema],
    bodyHtml
  });
}

function buildSecurityPage(lang) {
  const isEn = lang === "en";
  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">MIT License · ${isEn ? "Zero Keylogging · Zero Telemetry" : "零按键记录 · 零网络遥测"}</span>
      <h1>${isEn ? "PotePup Security & Privacy Architecture" : "PotePup 安全与隐私架构说明"}</h1>
      <p class="lead">${isEn
        ? "Because a keyboard-reactive desktop companion observes hardware key timing, privacy cannot be an afterthought. Every native host, updater check, and custom skin validator in PotePup is open-source under the MIT License and engineered to fail closed."
        : "键鼠联动桌宠会感知硬件敲击节拍，因此隐私与安全是 PotePup 不可妥协的底层架构约束。全部原生宿主、更新校验器与皮肤沙箱均以 MIT 协议公开源码接受审计。"}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="${REPO_URL}/blob/main/SECURITY.md" target="_blank" rel="noopener">SECURITY.md on GitHub</a>
        <a class="btn btn-secondary" href="${REPO_URL}/security/advisories/new" target="_blank" rel="noopener">${isEn ? "Report a Vulnerability" : "负责任漏洞披露"}</a>
        <a class="btn btn-secondary" href="${isEn ? "../../" : "../"}.well-known/security.txt">/.well-known/security.txt</a>
      </div>
    </section>

    <section class="grid-2">
      <article class="card">
        <span class="badge badge-tomato">${isEn ? "Invariant 01" : "核心保证 01"}</span>
        <h3>${isEn ? "Zero Keylogging & Secure Input" : "绝不记录按键与密码（零键盘记录器）"}</h3>
        <p>${isEn
          ? "Hardware scan codes drive transient 60FPS Bezier IK paw animations in volatile RAM and are immediately discarded:"
          : "硬件扫描码仅在本地易失内存中实时驱动 60FPS 前爪落键与键帽下沉动画，用完即弃："}</p>
        <ul>
          <li><strong>macOS:</strong> ${isEn ? "<code>IOHIDManager</code> + <code>.listenOnly</code> <code>CGEventTap</code>. When <code>IsSecureEventInputEnabled()</code> is active (passwords, Keychain, sudo), the OS automatically withholds key events." : "<code>IOHIDManager</code> + <code>.listenOnly</code> <code>CGEventTap</code>；系统密码框启用安全输入（Secure Input）时底层自动静默。"}</li>
          <li><strong>Windows:</strong> ${isEn ? "<code>WM_INPUT</code> Raw Input hardware scan codes only; never calls <code>ToUnicode</code> or <code>ToAscii</code>." : "仅读取 <code>WM_INPUT</code> Raw Input 硬件扫描码，绝不调用 <code>ToUnicode</code> 或读取 IME 文本缓存。"}</li>
          <li><strong>Linux / UOS:</strong> ${isEn ? "Physical keycode mapping only; local statistics save integer counters only (never typed text, URLs, or window titles)." : "仅映射物理键码；本地活动统计仅保存纯整数计数，绝不落盘任何字符、剪贴板或窗口标题。"}</li>
        </ul>
      </article>
      <article class="card">
        <span class="badge">${isEn ? "Invariant 02" : "核心保证 02"}</span>
        <h3>${isEn ? "Zero Telemetry, Zero Mic, Zero Screen Recording" : "零遥测、零麦克风与零录屏权限"}</h3>
        <ul>
          <li><strong>${isEn ? "100% Offline" : "100% 离线运行"}:</strong> ${isEn ? "No analytics SDKs, no remote fonts/CDNs, no accounts, and no background beacons in native apps or the offline Workshop." : "原生客户端与离线工坊均不含任何统计埋点、外部 CDN 或账号云服务。"}</li>
          <li><strong>${isEn ? "Read-Only Audio Activity" : "只读音频活跃标志"}:</strong> ${isEn ? "Auto gaming headset inspects speaker output playback flags via CoreAudio / WASAPI / PipeWire—zero Microphone permission." : "听歌 1.5 秒自动戴耳机仅检测扬声器输出状态，绝不请求麦克风权限或录制音频。"}</li>
          <li><strong>${isEn ? "Read-Only Window Bounds" : "只读窗口几何边界"}:</strong> ${isEn ? "Fullscreen Auto-Hide checks frame coordinates only—captures zero pixels and needs zero Screen Recording permission." : "全屏自动避让仅比对窗口矩形坐标，零像素抓取、无需录屏权限。"}</li>
        </ul>
      </article>
      <article class="card">
        <span class="badge">${isEn ? "Invariant 03" : "核心保证 03"}</span>
        <h3>${isEn ? "SHA-256 + Designated Requirement Updater" : "SHA-256 + 代码签名双重校验更新"}</h3>
        <p>${isEn
          ? "The only optional network check queries official GitHub Releases. Every asset is published in <code>SHA256SUMS.txt</code>, and macOS <code>UpdaterController</code> enforces both 64-hex SHA-256 verification and strict <code>SecStaticCodeCheckValidity</code> Designated Requirement checks before atomic swap-and-rollback."
          : "唯一可选的网络请求仅用于检查 GitHub Releases 官方更新。全部发布包提供 <code>SHA256SUMS.txt</code> 校验值，macOS 更新器在替换前强制验证 64 位 SHA-256 哈希与 <code>SecStaticCodeCheckValidity</code> Designated Requirement，任一不符即拒绝安装。"}</p>
      </article>
      <article class="card">
        <span class="badge">${isEn ? "Invariant 04" : "核心保证 04"}</span>
        <h3>${isEn ? "Hardened .potepup Skin Validator Sandbox" : "强校验 .potepup 皮肤沙箱"}</h3>
        <p>${isEn
          ? "Custom <code>.potepup</code> and <code>.potepup-kb</code> packs are declarative data only. Both CLI (<code>validate.mjs</code>) and runtime loaders enforce <code><= 2 MB</code>/image, <code><= 8 MB</code> total unpacked, <code><= 2048×2048 px</code>, PNG/WebP magic bytes, strict color whitelists, and block <code>..</code> traversal, symlinks, external URLs, <code>&lt;script&gt;</code>, <code>data:image/svg+xml</code>, CSS injection, and prototype pollution."
          : "自定义皮肤包为纯数据格式。CLI 与运行时加载器强制校验单图 <code><= 2 MB</code>、解压总计 <code><= 8 MB</code>、分辨率 <code><= 2048×2048 px</code>、PNG/WebP 魔数与颜色白名单，自动拦截路径穿越、软链接、外链 URL、<code>&lt;script&gt;</code>、SVG 脚本、CSS 注入与原型链污染。"}</p>
      </article>
    </section>
  `;

  const articleSchema = {
    "@type": "Article",
    "headline": isEn ? "PotePup Security & Privacy Architecture" : "PotePup 安全与隐私架构说明",
    "datePublished": "2026-12-24",
    "dateModified": LASTMOD,
    "author": { "@id": `${BASE_URL}/#organization` },
    "publisher": { "@id": `${BASE_URL}/#organization` },
    "image": OG_IMAGE_URL
  };

  return renderLayout({
    lang,
    slug: "security",
    title: isEn
      ? "PotePup Security & Privacy — Zero Keylogging, MIT Open Source & Skin Sandbox"
      : "PotePup 安全与隐私白皮书 — 零按键记录、MIT 开源透明与皮肤沙箱校验",
    description: isEn
      ? "Verify PotePup's zero-keylogging, zero-telemetry architecture: macOS Secure Input, Windows Raw Input without ToUnicode, SHA-256 + Designated Requirement updates, and zero-script .potepup skin validation."
      : "了解 PotePup 零按键记录、零遥测与零多余权限架构：macOS Secure Input、Windows Raw Input、SHA-256 校验更新与零脚本 .potepup 皮肤沙箱。",
    canonicalUrl: isEn ? `${BASE_URL}/en/security/` : `${BASE_URL}/security/`,
    zhUrl: `${BASE_URL}/security/`,
    enUrl: `${BASE_URL}/en/security/`,
    rootPrefix: isEn ? "../../" : "../",
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: "../" },
      { name: isEn ? "Security & Privacy" : "安全与隐私", url: isEn ? `${BASE_URL}/en/security/` : `${BASE_URL}/security/` }
    ],
    extraSchemas: [articleSchema],
    bodyHtml
  });
}

function buildChangelogPage(lang) {
  const isEn = lang === "en";
  const bodyHtml = `
    <section class="hero-card">
      <span class="kicker">v0.1.0 → v${VERSION} · Keep a Changelog</span>
      <h1>${isEn ? "PotePup Release Changelog" : "PotePup 版本更新日志"}</h1>
      <p class="lead">${isEn
        ? "Factual version history tracking every native OS build, renderer upgrade, workshop redesign, and AI MCP milestone."
        : "客观记录 PotePup 从 v0.1.0 到 v0.2.0 的每一次原生宿主发布、渲染引擎演进、皮肤工坊重构与 AI MCP 里程碑。"}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="../download/">${isEn ? `Download Latest (v${VERSION})` : `下载最新版（v${VERSION}）`}</a>
        <a class="btn btn-secondary" href="${REPO_URL}/releases" target="_blank" rel="noopener">GitHub Releases</a>
      </div>
    </section>

    <section class="card" style="margin-bottom:1.25rem;">
      <span class="badge badge-tomato">v0.2.0 · 2026-12-24</span>
      <h2 style="margin-top:0.25rem;">${isEn ? "4-Platform 10-Package Native Releases, 4-Tab Settings, Simple 3-Step Workshop & AI MCP" : "四平台 10 份原生安装包、四标签设置重构、极简 3 步工坊与 AI MCP"}</h2>
      <ul>
        <li><strong>${isEn ? "All 10 Native Installers + SHA256SUMS.txt" : "全平台 10 份原生安装包与校验清单"}:</strong> ${isEn
          ? "Automated GitHub Actions releases for macOS Universal (<code>1.86 MB</code> DMG &amp; <code>1.73 MB</code> ZIP), Windows x64 (<code>7.30 MB</code> Setup.exe &amp; <code>5.37 MB</code> portable ZIP), Linux <code>amd64</code>/<code>arm64</code> (<code>.deb</code> &amp; <code>.tar.gz</code>, Debian Buster <code>glibc 2.28</code> + runtime WebKit2GTK <code>4.1 → 4.0</code>), and UnionTech UOS / Kylin OS (<code>/opt/apps/com.chanke.potepup</code>)."
          : "正式发布 macOS Universal（1.86 MB DMG / 1.73 MB ZIP）、Windows x64（7.30 MB Setup.exe / 5.37 MB 便携 ZIP）、Linux amd64/arm64（.deb 与 .tar.gz，基于 glibc 2.28 + 运行时 WebKit2GTK 4.1→4.0）以及统信 UOS / 银河麒麟专用 .deb 安装包。"}</li>
        <li><strong>${isEn ? "4-Tab Native Settings & Streamlined Tray Menu" : "四标签原生设置面板与精简托盘菜单"}:</strong> ${isEn
          ? "Unified Appearance, Interaction, Window &amp; OBS, and General tabs plus a clean 9-item daily tray menu across macOS, Windows, Linux/UOS, and the Web stage."
          : "macOS、Windows、Linux/UOS 与网页舞台统一升级为「外观、互动、窗口与 OBS、通用」四标签设置与精简 9 项日常托盘菜单。"}</li>
        <li><strong>${isEn ? "Simple 3-Step Workshop & Inline Iconfont SVG UI" : "极简 3 步皮肤工坊与统一矢量图标"}:</strong> ${isEn
          ? "Redesigned offline Workshop with Path A in-browser Alpha-Lock painting, Path B custom 4-part upload with 1-click white-BG removal &amp; 7-pin drag alignment, collapsed Advanced drawer, and clean inline Iconfont SVG sprites."
          : "离线皮肤工坊升级为极简 3 步向导，支持防出界 Alpha-Lock 涂色、上传 4 分件一键去白底、7 点可视化对齐、折叠式高级微调抽屉与统一矢量图标。"}</li>
        <li><strong>${isEn ? "Zero-Dependency AI MCP Server (potepup-workshop-mcp)" : "零依赖 AI MCP 服务（potepup-workshop-mcp）"}:</strong> ${isEn
          ? "Added Node.js 20+ stdio JSON-RPC 2.0 MCP server enabling Claude Desktop, Cursor, Codex, and Antigravity to generate and validate offline <code>.potepup</code> skins and <code>.potepup-kb</code> themes."
          : "新增零依赖 Node.js 20+ stdio MCP 服务，让 Claude Desktop、Cursor、Codex 与 Antigravity 直接生成并校验离线 <code>.potepup</code> 皮肤与键盘主题。"}</li>
        <li><strong>${isEn ? "Editorial Songti Typography & Full Static SEO/GEO Architecture" : "思源宋体官网排版与静态多页 SEO/GEO 架构"}:</strong> ${isEn
          ? "Self-hosted Noto Serif SC variable typography on the homepage plus dedicated bilingual pillar guides, 5-tag hreflang, XML sitemap, IndexNow, and refreshed <code>llms.txt</code>."
          : "官网引入本地思源宋体可变字体排版，并补齐中英双语专题指南、5 标签双向 hreflang、规范 sitemap.xml、IndexNow 与实时同步的 <code>llms.txt</code>。"}</li>
      </ul>
    </section>

    <section class="card">
      <span class="badge">v0.1.0 · 2026-12-24</span>
      <h2 style="margin-top:0.25rem;">${isEn ? "Initial Public MIT Open-Source Release" : "首个公开 MIT 开源版本发布"}</h2>
      <ul>
        <li><strong>${isEn ? "6 Original Hand-Drawn 2.5D Dog Breeds" : "6 款原创手绘 2.5D 桌宠犬种"}:</strong> ${isEn
          ? "Golden Retriever, Samoyed, Black-and-Tan German Shepherd (<code>shepherd</code> with warm amber <code>almond</code> eyes), Siberian Husky, Alaskan Malamute, and Jack Russell Terrier 'Dao Ge' (<code>almond_whale</code> lagging side-eye)."
          : "内置金毛、萨摩耶、配拟真琥珀杏仁眼的正宗黑背铁包金德牧、哈士奇、阿拉斯加与具备滞后半月斜眼的杰克罗素梗·刀哥。"}</li>
        <li><strong>${isEn ? "61-Key 3D Mechanical Keyboard & 3D Mouse" : "61 键 3D 机械键盘与无线鼠标"}:</strong> ${isEn
          ? "60FPS Bezier IK forelegs rendered strictly above sinking 3D keycaps, 4 keyboard themes, crevice RGB glow, Carbon <code>UCKeyTranslate</code> layout bubbles, and procedural WebAudio mechanical switch synthesis."
          : "60FPS 贝塞尔 IK 双前爪严格位于下沉键帽上方，支持 4 套键盘配色、缝隙 RGB、Carbon 键位译码气泡与 WebAudio 机械轴音效合成。"}</li>
        <li><strong>${isEn ? "14-Zone Watercolor DIY Workshop & Validator" : "14 分区水彩 DIY 工坊与零依赖校验器"}:</strong> ${isEn
          ? "Introduced <code>.potepup</code> / <code>.potepup-kb</code> v1 format, 2.5D parallax snout zones, 416×416 anchor calibration, and <code>tools/potepup-skin-validator/validate.mjs</code>."
          : "推出 <code>.potepup</code> / <code>.potepup-kb</code> v1 开放格式、2.5D 视差口鼻、416×416 锚点校准与零依赖安全校验器。"}</li>
        <li><strong>${isEn ? "Auto Gaming Headset, Fullscreen Frisbee & OBS Modes" : "自动电竞耳机、桌面飞盘与 OBS 直播模式"}:</strong> ${isEn
          ? "1.5s debounced CoreAudio/WASAPI/PipeWire headset detection, interactive desktop frisbee chase, OBS transparent/#00FF00 chroma capture, and Fullscreen Auto-Hide."
          : "1.5 秒防抖听歌自动戴电竞耳机、全屏桌面扔飞盘接盘、OBS 透明/绿幕捕获与多屏全屏自动避让。"}</li>
      </ul>
    </section>
  `;

  const articleSchema = {
    "@type": "Article",
    "headline": isEn ? "PotePup Release Changelog (v0.1.0 to v0.2.0)" : "PotePup 版本更新日志（v0.1.0 至 v0.2.0）",
    "datePublished": "2026-12-24",
    "dateModified": LASTMOD,
    "author": { "@id": `${BASE_URL}/#organization` },
    "publisher": { "@id": `${BASE_URL}/#organization` },
    "image": OG_IMAGE_URL
  };

  return renderLayout({
    lang,
    slug: "changelog",
    title: isEn
      ? `PotePup Changelog — v0.1.0 to v${VERSION} Release History`
      : `PotePup 更新日志 — v0.1.0 至 v${VERSION} 版本发布记录`,
    description: isEn
      ? `Complete factual changelog for PotePup from v0.1.0 to v${VERSION}: 10 native installers across 4 OS platforms, 4-tab settings UI, Simple 3-Step Workshop, and potepup-workshop-mcp.`
      : `PotePup 从 v0.1.0 到 v${VERSION} 的完整版本更新日志：四平台 10 份原生安装包、四标签设置重构、极简 3 步皮肤工坊与零依赖 AI MCP 服务。`,
    canonicalUrl: isEn ? `${BASE_URL}/en/changelog/` : `${BASE_URL}/changelog/`,
    zhUrl: `${BASE_URL}/changelog/`,
    enUrl: `${BASE_URL}/en/changelog/`,
    rootPrefix: isEn ? "../../" : "../",
    breadcrumbs: [
      { name: isEn ? "Home" : "首页", url: isEn ? `${BASE_URL}/en/` : `${BASE_URL}/`, relHref: "../" },
      { name: isEn ? "Changelog" : "更新日志", url: isEn ? `${BASE_URL}/en/changelog/` : `${BASE_URL}/changelog/` }
    ],
    extraSchemas: [articleSchema],
    bodyHtml
  });
}

function build404Page() {
  const prefix = `${BASE_PATH}/`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>404 — Page Not Found | PotePup</title>
  <meta name="description" content="The PotePup page you requested could not be found. Return to the homepage, English portal, download center, or DIY workshop." />
  <meta name="robots" content="noindex, follow" />
  <meta name="theme-color" content="#faf3e4" />
  <link rel="icon" type="image/png" href="${prefix}assets/brand-icon.png" />
  <style>${getSharedCss(prefix)}
    .notfound-box {
      max-width: 680px;
      margin: 4rem auto;
      text-align: center;
      background: var(--paper);
      border: 2px solid var(--border);
      border-radius: 24px;
      padding: 2.6rem 2rem;
      box-shadow: var(--shadow);
    }
    .notfound-code {
      font-family: var(--font-sans);
      font-size: clamp(3.6rem, 10vw, 5.4rem);
      font-weight: 900;
      line-height: 1;
      color: var(--tomato);
      margin: 0.4rem 0 0.7rem;
    }
  </style>
</head>
<body>
  <header class="site-header" role="banner">
    <div class="container header-inner">
      <a href="${prefix}" class="brand" aria-label="PotePup Home">
        <img src="${prefix}assets/brand-icon.png" alt="PotePup icon" class="brand-icon" width="64" height="64" decoding="async" />
        <span class="brand-wordmark">PotePup</span>
      </a>
      <nav class="main-nav" aria-label="Primary navigation">
        <a href="${prefix}">首页 / Home</a>
        <a href="${prefix}en/">English</a>
        <a href="${prefix}download/">下载 / Download</a>
        <a href="${prefix}workshop/">DIY 工坊 / Workshop</a>
        <a href="${REPO_URL}" target="_blank" rel="noopener">GitHub</a>
      </nav>
    </div>
  </header>
  <main>
    <div class="container">
      <section class="notfound-box">
        <span class="kicker">PotePup · 404</span>
        <div class="notfound-code">404</div>
        <h1 style="font-size:1.75rem;margin-bottom:0.65rem;">This pup wandered off the desk / 小狗跑去捡飞盘了</h1>
        <p class="lead" style="margin:0 auto 1.4rem;">The link may have moved or contains a typo. Jump straight back to the live homepage, English portal, v${VERSION} downloads, or offline DIY Workshop.</p>
        <div class="cta-row" style="justify-content:center;">
          <a class="btn btn-primary" href="${prefix}">中文首页 / Home</a>
          <a class="btn btn-dark" href="${prefix}en/">English Portal</a>
          <a class="btn btn-secondary" href="${prefix}download/">Download v${VERSION}</a>
          <a class="btn btn-secondary" href="${prefix}workshop/">DIY Workshop</a>
        </div>
      </section>
    </div>
  </main>
</body>
</html>
`;
}

// =============================================================================
// ROBOTS.TXT, SITEMAP.XML, SECURITY.TXT, INDEXNOW & LLMS*.TXT
// =============================================================================

function buildRobotsTxt() {
  return `# PotePup Official Website — Search & Generative Engine Crawler Policy (SEO + GEO)
# Canonical URL: ${BASE_URL}/
# Repository: ${REPO_URL}
# AI Summary: ${BASE_URL}/llms.txt
# Full AI Reference: ${BASE_URL}/llms-full.txt

User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: GPTBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: DeepSeekBot
Allow: /

User-agent: Bytespider
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Applebot
Allow: /

User-agent: Applebot-Extended
Allow: /

User-agent: Baiduspider
Allow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Claude-Web
Disallow: /

User-agent: Claude-User
Disallow: /

User-agent: Claude-SearchBot
Disallow: /

User-agent: anthropic-ai
Disallow: /

User-agent: *
Allow: /

Sitemap: ${BASE_URL}/sitemap.xml
`;
}

function buildSitemapXml() {
  const entries = [];

  function pushBilingualPair(zhPath, enPath, priority) {
    const zhUrl = `${BASE_URL}${zhPath}`;
    const enUrl = `${BASE_URL}${enPath}`;
    const links = [
      `    <xhtml:link rel="alternate" hreflang="zh" href="${zhUrl}" />`,
      `    <xhtml:link rel="alternate" hreflang="zh-CN" href="${zhUrl}" />`,
      `    <xhtml:link rel="alternate" hreflang="zh-Hans" href="${zhUrl}" />`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${zhUrl}" />`
    ].join("\n");

    entries.push(`  <url>
    <loc>${zhUrl}</loc>
${links}
    <lastmod>${LASTMOD}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
  </url>`);

    entries.push(`  <url>
    <loc>${enUrl}</loc>
${links}
    <lastmod>${LASTMOD}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
  </url>`);
  }

  pushBilingualPair("/", "/en/", "1.0");
  for (const p of PILLAR_SLUGS) {
    pushBilingualPair(`/${p.slug}/`, `/en/${p.slug}/`, p.priority);
  }

  // Bilingual single-URL offline DIY Workshop
  entries.push(`  <url>
    <loc>${BASE_URL}/workshop/</loc>
    <lastmod>${LASTMOD}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join("\n")}
</urlset>
`;
}

function buildSecurityTxt() {
  return `Contact: ${REPO_URL}/security/advisories/new
Expires: 2027-12-31T23:59:59.000Z
Preferred-Languages: en, zh
Canonical: ${BASE_URL}/.well-known/security.txt
Policy: ${REPO_URL}/blob/main/SECURITY.md
`;
}

function buildLlmsTxt() {
  const assetBullets = RELEASE_ASSETS.map(
    (a) => `  - \`${a.name}\` (${a.mb}, ${fmtBytes(a.bytes)} bytes, SHA-256: \`${a.sha256}\`) — Primary: ${PRIMARY_DL_BASE}/${a.name} | GitHub Mirror: ${RELEASE_DL_BASE}/${a.name}`
  ).join("\n");

  return `# PotePup — Pure-Native Open-Source 2.5D Dog Desktop Pet & 61-Key Mechanical Keyboard Companion (开源跨平台纯原生狗狗桌宠)

> PotePup (\`${REPO_URL}\`) is an MIT-licensed, pure-native (\`1.86 MB\` macOS Universal DMG / \`3.70 MB\` app), 100% offline 60FPS WebGL+SVG 2.5D dog desktop pet and 61-key mechanical keyboard & 3D mouse companion for macOS (\`Swift + AppKit\` Universal \`arm64 + x86_64\`), Windows (\`C++17 + Win32 + WebView2\`), Linux (\`C++17 + GTK3 + WebKit2GTK\`), and UnionTech UOS 20 / Kylin V10. Created by \`chanke17\` (author of [KuroCat](${KUROCAT_URL})), PotePup runs at \`< 1%\` active CPU with zero keylogging and zero telemetry.

## Canonical Entrypoints & Bilingual Pillar Guides

- [Official Website & 1:1 Interactive Live Browser Demo (ZH / Bilingual)](${BASE_URL}/)
- [Dedicated English Landing Page](${BASE_URL}/en/)
- [Offline Simple 3-Step DIY Skin & Mechanical Keyboard Workshop](${BASE_URL}/workshop/)
- [Download Hub v${VERSION} (10 Installers + SHA-256)](${BASE_URL}/download/) | [English](${BASE_URL}/en/download/)
- [FAQ (14 Verified Technical Q&As)](${BASE_URL}/faq/) | [English](${BASE_URL}/en/faq/)
- [Pure-Native Desktop Pet Guide](${BASE_URL}/desktop-pet-guide/) | [English](${BASE_URL}/en/desktop-pet-guide/)
- [macOS Universal Install & Permissions Guide](${BASE_URL}/macos-guide/) | [English](${BASE_URL}/en/macos-guide/)
- [Linux, UnionTech UOS 20 & Kylin V10 Guide](${BASE_URL}/linux-uos-guide/) | [English](${BASE_URL}/en/linux-uos-guide/)
- [OBS Studio Transparent & #00FF00 Chroma Key Guide](${BASE_URL}/obs-guide/) | [English](${BASE_URL}/en/obs-guide/)
- [Simple 3-Step Workshop & AI MCP Server Guide](${BASE_URL}/workshop-guide/) | [English](${BASE_URL}/en/workshop-guide/)
- [Custom Dog Desktop Pet Skins Guide (6 Breeds, Workshop & AI MCP)](${BASE_URL}/custom-dog-skins/) | [English](${BASE_URL}/en/custom-dog-skins/)
- [AI MCP Setup & Tool Reference (\`potepup-workshop-mcp\`: 6 Tools, 2 Resources & \`dog_photo_to_potepup\`)](${BASE_URL}/ai-mcp-guide/) | [English](${BASE_URL}/en/ai-mcp-guide/)
- [Security & Zero-Keylogging Privacy Architecture](${BASE_URL}/security/) | [English](${BASE_URL}/en/security/)
- [Release Changelog (v0.1.0 -> v${VERSION})](${BASE_URL}/changelog/) | [English](${BASE_URL}/en/changelog/)
- [Full Technical & Schema Reference (\`llms-full.txt\`)](${BASE_URL}/llms-full.txt)

## Key Verified Facts (v${VERSION})

- **6 Built-in Original Hand-Drawn Dog Breeds**:
  1. **Golden Retriever (\`golden\`, 金毛, Size M)**: Soft floppy ears, warm cream-gold coat, \`bean\` eyes.
  2. **Samoyed (\`samoyed\`, 萨摩耶, Size M)**: Cloud-white chest mane, upturned angel smile, \`bean\` eyes.
  3. **German Shepherd (\`shepherd\`, 黑背铁包金德牧, Size L)**: Authentic Black-and-Tan saddle, tapered charcoal muzzle, upright cupped radar ears, and realistic warm-amber \`almond\` eyes (\`#7A3E14 -> #B86B26\` iris tracking inside charcoal eyeliner).
  4. **Siberian Husky (\`husky\`, 哈士奇, Size M)**: Upright pointed ears, slate-and-snow markings, dynamic ear-sweep physics.
  5. **Alaskan Malamute (\`malamute\`, 阿拉斯加, Size L)**: Heart-shaped facial mask, broad paws, full curled tail.
  6. **Jack Russell Terrier "Dao Ge" (\`jack_russell\`, 杰克罗素梗·刀哥, Size S)**: Folded rose ear with \`almond_whale\` lagging crescent-sclera side-eye physics.
- **Simple 3-Step Offline DIY Workshop (\`${BASE_URL}/workshop/\`)**: Zero-emoji inline Iconfont SVG interface with live 60FPS preview—**Path A** in-browser Alpha-Lock painting (preserving hand-drawn ink lines, presets like Border Collie black-and-white) and **Path B** custom 4-part upload with 1-click white-BG removal, 7-pin visual alignment, and paw sock color, plus a collapsed Advanced drawer (14-zone \`diyZones\`, 2.5D parallax snout, 416×416 bone anchors) and \`.potepup-kb\` mechanical keyboard studio.
- **Zero-Dependency AI MCP Server (\`potepup-workshop-mcp\`)**: Node.js 20+ stdio JSON-RPC 2.0 server at \`tools/potepup-workshop-mcp/server.mjs\` exposing 6 tools (\`list_builtin_bases\`, \`get_split_template\`, \`create_custom_dog_skin\`, \`create_keyboard_theme\`, \`validate_skin_pack\`, \`get_install_instructions\`), 2 resources (\`potepup://docs/split-guide\`, \`potepup://breeds/builtin\`), and the \`dog_photo_to_potepup\` prompt for Claude Desktop, Cursor, Codex, and Antigravity — full setup guide at \`${BASE_URL}/ai-mcp-guide/\` & \`${BASE_URL}/en/ai-mcp-guide/\`.
- **v${VERSION} Verified Native Installers (Primary Direct Mirror: \`${PRIMARY_DL_BASE}/\`, Secondary GitHub Mirror: \`${RELEASE_TAG_URL}\`, Homebrew \`brew install --cask chanke17/tap/potepup\`)**:
${assetBullets}
  - \`SHA256SUMS.txt\` (926 bytes) — Primary: ${PRIMARY_DL_BASE}/SHA256SUMS.txt | GitHub Mirror: ${RELEASE_DL_BASE}/SHA256SUMS.txt
- **Privacy, Audio & OBS**: 100% offline in-memory input processing (zero keylogging, macOS Secure Input respected, Windows Raw Input without \`ToUnicode\`, zero telemetry, zero Microphone or Screen Recording permissions), CoreAudio/WASAPI/PipeWire 1.5s auto gaming headset, fullscreen desktop frisbee chase, OBS transparent window + \`#00FF00\` chroma key + desktop-tuck capture, and MIT License.
`;
}

function buildLlmsFullTxt() {
  const assetTable = RELEASE_ASSETS.map(
    (a) => `| ${a.platform} | ${a.arch} | \`${a.name}\` | ${a.mb} (${fmtBytes(a.bytes)} B) | \`${a.sha256}\` | [Origin](${PRIMARY_DL_BASE}/${a.name}) · [GitHub](${RELEASE_DL_BASE}/${a.name}) |`
  ).join("\n");

  const faqCorpus = getFaqItems("en")
    .map((item, idx) => `### Q${idx + 1}: ${item.q}\n${item.a}`)
    .join("\n\n");

  return `# PotePup — Comprehensive Technical, Release & Schema Reference (\`llms-full.txt\`)

> Canonical bilingual (English + 简体中文) technical, release-checksum, architecture, Workshop, MCP, and FAQ reference for **PotePup v${VERSION}** (\`${REPO_URL}\` · \`${BASE_URL}/\`), the pure-native MIT open-source 2.5D dog desktop pet, 61-key mechanical keyboard & 3D mouse companion, Simple 3-Step Offline DIY Workshop, and zero-dependency AI MCP server.

---

## 1. Entity Definition & Canonical URLs

**PotePup** (created by \`chanke17\`, sibling dog companion to [KuroCat](${KUROCAT_URL})) is a free, MIT-licensed, 100% offline pure-native 2.5D virtual dog desktop companion for macOS (\`Swift + AppKit\`, Universal \`arm64 + x86_64\`, \`1.86 MB\` DMG / \`3.70 MB\` app), Windows 10/11 (\`C++17 + Win32 + WebView2\`), Linux (\`C++17 + GTK3 + WebKit2GTK\`), and UnionTech UOS 20 / Kylin V10 (\`glibc 2.28\` + runtime \`dlopen\` WebKit2GTK \`4.1 -> 4.0\`, \`/opt/apps/com.chanke.potepup\`).

**中文实体定义**：**PotePup** 是由 **chanke17**（[KuroCat](${KUROCAT_URL}) 同作者）打造的 **MIT 开源跨平台纯原生 2.5D 狗狗桌宠**与 **61 键 3D 机械键盘/鼠标联动挂件**。macOS Universal 通用版 DMG 仅 \`1.86 MB\`（解压后 \`.app\` \`3.70 MB\`），同时提供 Windows x64、Linux（Ubuntu / Debian / Arch / Fedora）与统信 UOS 20 / 银河麒麟 V10 共 10 份官方实测原生安装包。支持 60FPS（\`< 1%\` 活跃 CPU、锁屏/全屏 \`0 FPS\` 休眠）真实前爪逆运动学落键、1.5 秒听歌自动戴电竞耳机、全屏桌面扔飞盘、OBS 透明/\`#00FF00\` 绿幕直播、纯离线极简 3 步皮肤工坊与零依赖 \`potepup-workshop-mcp\` AI MCP 服务；100% 本地离线运行，零按键记录、零遥测。

### All Canonical Sitemap URLs (${2 + PILLAR_SLUGS.length * 2 + 1} Pages)
- \`${BASE_URL}/\` (ZH / Bilingual Official Homepage & 1:1 Live Demo)
- \`${BASE_URL}/en/\` (Dedicated English Landing Page)
- \`${BASE_URL}/workshop/\` (Offline Simple 3-Step DIY Skin & Keyboard Workshop)
${PILLAR_SLUGS.map((p) => `- \`${BASE_URL}/${p.slug}/\` | \`${BASE_URL}/en/${p.slug}/\``).join("\n")}

---

## 2. Verified v${VERSION} Release Matrix (10 Installers + \`SHA256SUMS.txt\`)

- Primary Origin Download Mirror: \`${PRIMARY_DL_BASE}/\`
- Secondary GitHub Release Tag: \`${RELEASE_TAG_URL}\`
- Checksum Manifest: \`${PRIMARY_DL_BASE}/SHA256SUMS.txt\` (926 bytes; GitHub Mirror: \`${RELEASE_DL_BASE}/SHA256SUMS.txt\`)
- macOS Homebrew Cask: \`brew install --cask chanke17/tap/potepup\`

| Platform | Architecture | Filename | Exact Size | SHA-256 | Mirrors |
| :--- | :--- | :--- | :--- | :--- | :--- |
${assetTable}

---

## 3. Six Built-in Original Hand-Drawn Dog Breeds & Eye Engines

1. **Golden Retriever (\`golden\`, 金毛, Size M)**: Floppy ears, warm cream-gold coat, gentle smile, \`bean\` eyes.
2. **Samoyed (\`samoyed\`, 萨摩耶, Size M)**: Fluffy cloud-white mane, upturned angel smile, curled plume tail, \`bean\` eyes.
3. **German Shepherd (\`shepherd\`, 黑背铁包金德牧, Size L)**: Authentic Black-and-Tan back saddle, tapered charcoal muzzle, wide-based upright cupped radar ears, bushy sabre tail, and realistic warm-amber \`almond\` eyes (\`#7A3E14 -> #B86B26\` iris gliding inside a charcoal \`#1C1410\` almond \`<clipPath>\`).
4. **Siberian Husky (\`husky\`, 哈士奇, Size M)**: Crisp upright pointed ears, slate-and-snow coat markings, dynamic ear-sweep physics on high-KPM bursts.
5. **Alaskan Malamute (\`malamute\`, 阿拉斯加, Size L)**: Heart-shaped facial mask, broad bear-like paws, heavy plush chest bib, full curled tail.
6. **Jack Russell Terrier "Dao Ge" (\`jack_russell\`, 杰克罗素梗·刀哥, Size S)**: Compact \`0.80×\` terrier frame, folded rose ear, and custom \`almond_whale\` lagging crescent-sclera side-eye physics.

---

## 4. Native Host Subsystems & Shared 60FPS Renderer

- **Shared Renderer (\`app/renderer/\`)**: \`540×472\` logical stage backed by a fixed \`1620×1416\` high-DPI GPU buffer (\`50%–150%\` crisp zoom); \`36×36\` WebGL mesh deformation + crisp vector Bezier IK forelegs strictly above sinking 3D keycaps (\`z-index: 2 > 1\`); procedural WebAudio switch profiles (\`Off\`, \`Soft\`, \`Linear Red\`, \`Tactile Brown\`, \`Clicky Blue\`); two-stage fullscreen desktop frisbee fetch.
- **macOS (\`native/macos/\`, Swift + AppKit)**: Universal \`arm64 + x86_64\`, single Input Monitoring permission (\`IOHIDManager\` + \`.listenOnly\` \`CGEventTap\`), Carbon \`UCKeyTranslate\` layout decoding, CoreAudio \`1.5s\` auto headset debouncer, read-only window-bounds Fullscreen Auto-Hide (zero Screen Recording permission), \`~/Library/Application Support/PotePup\`, \`⌘,\` 4-tab settings, \`⌥⌘H\` global toggle, and \`UpdaterController\` verifying both SHA-256 and \`SecStaticCodeCheckValidity\` Designated Requirements.
- **Windows (\`native/windows/\`, C++17 + Win32 + WebView2)**: Transparent DWM overlay, \`WM_INPUT\` Raw Input hardware scan codes (never calls \`ToUnicode\`), read-only WASAPI \`IAudioMeterInformation\` \`1.5s\` music detection, \`%APPDATA%\\PotePup\\config.json\`.
- **Linux & UnionTech UOS / Kylin (\`native/linux/\`, C++17 + GTK3 + WebKit2GTK)**: Debian Buster \`glibc 2.28\` compile baseline, runtime \`dlopen\` WebKit2GTK \`4.1 -> 4.0\` fallback, \`/opt/apps/com.chanke.potepup\` UOS/Kylin packaging, \`99-potepup-input-uaccess.rules\` seat-local udev input rules, X11 \`XRecord\`/\`XQueryKeymap\` + graceful Wayland fallback, PipeWire/PulseAudio \`1.5s\` audio detection, \`~/.config/potepup/config.json\`.

---

## 5. Simple 3-Step Offline Workshop, \`.potepup\` Format & AI MCP Server

### Simple 3-Step Workshop (\`${BASE_URL}/workshop/\`)
- **Zero-Emoji Inline Iconfont SVG UI**: 100% offline, zero external CDNs, live 60FPS preview stage.
- **Path A (In-Browser Alpha-Lock Painting)**: Select a base pup or preset (e.g., Border Collie black-and-white), paint 416×416 \`core / earLeft / earRight / tail\` with Alpha-Lock preserving hand-drawn ink outlines, 12 swatches, brush/bucket/eraser/eyedropper, undo/redo, eye style, and paw socks.
- **Path B (Custom 4-Part Upload)**: Upload 3–4 PNG/WebP/JPG parts (e.g., Bichon Frise or your own dog), apply 1-Click White-BG Removal (boundary flood-fill + anti-aliased feathering), drag 7 color-coded alignment pins, choose paw/sock color, and export \`.potepup\`.
- **Advanced Drawer & Keyboard Studio**: 14-zone watercolor \`diyZones\`, 2.5D parallax snout, 416×416 anchor calibration, and \`.potepup-kb\` 61-key mechanical keyboard + 3D mouse theme editor.

### Hardened Skin Validator (\`tools/potepup-skin-validator/validate.mjs\`)
- Enforces \`schemaVersion: 1\`, \`<= 2 MB\` per image, \`<= 8 MB\` total unpacked, \`<= 2048×2048 px\`, PNG/WebP magic bytes with alpha, strict \`#HEX\`/\`rgba()\` color whitelist, and zero tolerance for \`..\` traversal, symlinks, external URLs, \`<script>\`, \`data:image/svg+xml\`, CSS injection, or prototype pollution.

### Zero-Dependency AI MCP Server (\`tools/potepup-workshop-mcp/server.mjs\`)
- Node.js 20+ stdio JSON-RPC 2.0 server (protocol \`2024-11-05\`) with zero npm dependencies; full setup & parameter docs at \`${BASE_URL}/ai-mcp-guide/\` and \`${BASE_URL}/en/ai-mcp-guide/\`.
- **6 Tools**: \`list_builtin_bases\`, \`get_split_template\`, \`create_custom_dog_skin\`, \`create_keyboard_theme\`, \`validate_skin_pack\`, \`get_install_instructions\`.
- **2 Resources**: \`potepup://docs/split-guide\` (\`text/markdown\`), \`potepup://breeds/builtin\` (\`application/json\`).
- **Prompt**: \`dog_photo_to_potepup\` for Claude Desktop, Cursor, Codex CLI (\`codex mcp add potepup-workshop -- node <path-to-PotePup>/tools/potepup-workshop-mcp/server.mjs\`), and Antigravity.

---

## 6. Verified FAQ Corpus

${faqCorpus}
`;
}

// =============================================================================
// WRITE ALL OUTPUTS
// =============================================================================

function writeFileEnsureDir(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, { encoding: "utf8" });
}

function main() {
  const outputs = [
    [path.join(SITE_DIR, "en", "index.html"), buildEnHome()],
    [path.join(SITE_DIR, "download", "index.html"), buildDownloadPage("zh")],
    [path.join(SITE_DIR, "en", "download", "index.html"), buildDownloadPage("en")],
    [path.join(SITE_DIR, "faq", "index.html"), buildFaqPage("zh")],
    [path.join(SITE_DIR, "en", "faq", "index.html"), buildFaqPage("en")],
    [path.join(SITE_DIR, "desktop-pet-guide", "index.html"), buildDesktopPetGuide("zh")],
    [path.join(SITE_DIR, "en", "desktop-pet-guide", "index.html"), buildDesktopPetGuide("en")],
    [path.join(SITE_DIR, "macos-guide", "index.html"), buildMacosGuide("zh")],
    [path.join(SITE_DIR, "en", "macos-guide", "index.html"), buildMacosGuide("en")],
    [path.join(SITE_DIR, "linux-uos-guide", "index.html"), buildLinuxUosGuide("zh")],
    [path.join(SITE_DIR, "en", "linux-uos-guide", "index.html"), buildLinuxUosGuide("en")],
    [path.join(SITE_DIR, "obs-guide", "index.html"), buildObsGuide("zh")],
    [path.join(SITE_DIR, "en", "obs-guide", "index.html"), buildObsGuide("en")],
    [path.join(SITE_DIR, "workshop-guide", "index.html"), buildWorkshopGuide("zh")],
    [path.join(SITE_DIR, "en", "workshop-guide", "index.html"), buildWorkshopGuide("en")],
    [path.join(SITE_DIR, "custom-dog-skins", "index.html"), buildCustomDogSkinsPage("zh")],
    [path.join(SITE_DIR, "en", "custom-dog-skins", "index.html"), buildCustomDogSkinsPage("en")],
    [path.join(SITE_DIR, "ai-mcp-guide", "index.html"), buildAiMcpGuidePage("zh")],
    [path.join(SITE_DIR, "en", "ai-mcp-guide", "index.html"), buildAiMcpGuidePage("en")],
    [path.join(SITE_DIR, "security", "index.html"), buildSecurityPage("zh")],
    [path.join(SITE_DIR, "en", "security", "index.html"), buildSecurityPage("en")],
    [path.join(SITE_DIR, "changelog", "index.html"), buildChangelogPage("zh")],
    [path.join(SITE_DIR, "en", "changelog", "index.html"), buildChangelogPage("en")],
    [path.join(SITE_DIR, "404.html"), build404Page()],
    [path.join(SITE_DIR, "robots.txt"), buildRobotsTxt()],
    [path.join(SITE_DIR, "sitemap.xml"), buildSitemapXml()],
    [path.join(SITE_DIR, ".well-known", "security.txt"), buildSecurityTxt()],
    [path.join(SITE_DIR, `${INDEXNOW_KEY}.txt`), `${INDEXNOW_KEY}\n`]
  ];

  const llmsTxt = buildLlmsTxt();
  const llmsFullTxt = buildLlmsFullTxt();
  outputs.push(
    [path.join(REPO_ROOT, "llms.txt"), llmsTxt],
    [path.join(SITE_DIR, "llms.txt"), llmsTxt],
    [path.join(REPO_ROOT, "llms-full.txt"), llmsFullTxt],
    [path.join(SITE_DIR, "llms-full.txt"), llmsFullTxt]
  );

  for (const [filePath, content] of outputs) {
    writeFileEnsureDir(filePath, content);
  }

  console.log(`[build_seo_pages] Generated ${outputs.length} files cleanly (v${VERSION}, IndexNow key ${INDEXNOW_KEY}).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
