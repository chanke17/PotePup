# PotePup Official Website (Kolibrie Studio Edition): Full Design & Motion Specification

Build the official bilingual (`中文 / EN`) landing page for **PotePup** — the pure-native (~3.55 MB), open-source (MIT), 60FPS WebGL+SVG 2.5D dog desktop pet and 14-zone DIY mechanical-keyboard companion for macOS, Windows, and Linux (`site/index.html`).

Adapted faithfully from the **Kolibrie Studio** editorial direction, `site/index.html` preserves Kolibrie's warm golden-hour cream-and-tomato palette, fluid `rem` viewport scaling, self-hosted variable typography (`Archivo`, `Playfair` 2.0, `Yellowtail`, `Titan One`, plus self-hosted **Noto Serif SC Variable Font `wght 200..900`** for authentic Chinese 思源宋体 editorial display & copy), and exact GSAP 3.13.0 + Lenis 1.3.17 motion choreography, while integrating three owner-mandated flagship capabilities:
1. **Prominent Header Appreciation / Payment QR (`收款码放页眉`)** right in the fixed top navigation bar (`z-index: 50`) with a live mini QR badge and instant hover/click scannable `240×240` dropdown card;
2. **1:1 Desktop-Identical Interactive Playable Live Demo (`#live-demo`)** embedding and driving the real `app/renderer/index.html` 60FPS WebGL+SVG engine with physical keyboard & mouse parity, clickable 61-key SVG mechanical keyboard, Auto-Type burst mode, all dog breeds (including Black-and-Tan German Shepherd `德牧` via native breed or live `german_shepherd_pro.potepup` skin-pack loading), keyboard colorways, CoreAudio gaming headset, desktop frisbee chase, mechanical switch WebAudio synthesis, and OBS chroma backdrop switching;
3. **Full First-Mover Website SEO & GEO** (`robots.txt`, `sitemap.xml`, `llms.txt`, `llms-full.txt`, OpenGraph/Twitter `og-card.png`, and `@graph` JSON-LD `SoftwareApplication` + `FAQPage` + `WebSite`).

---

## 1. Libraries (Vendored Locally in `site/assets/vendor/`, Loaded in Order at End of `<body>`)

| Library | Local Path | Upstream Version |
|---|---|---|
| GSAP 3.13.0 | `assets/vendor/gsap.min.js` | `gsap@3.13.0` |
| ScrollTrigger | `assets/vendor/ScrollTrigger.min.js` | `gsap@3.13.0/ScrollTrigger` |
| SplitText | `assets/vendor/SplitText.min.js` | `gsap@3.13.0/SplitText` |
| DrawSVGPlugin | `assets/vendor/DrawSVGPlugin.min.js` | `gsap@3.13.0/DrawSVGPlugin` |
| InertiaPlugin | `assets/vendor/InertiaPlugin.min.js` | `gsap@3.13.0/InertiaPlugin` |
| Lenis 1.3.17 | `assets/vendor/lenis.min.js` | `lenis@1.3.17` |

Register `ScrollTrigger`, `SplitText`, `DrawSVGPlugin`, and `InertiaPlugin`. All six scripts are vendored locally under `site/assets/vendor/` so there are zero missing plugins, zero CDN outages, and zero offline failures. If GSAP fails to initialize, reveal all `[data-text-reveal]` and `[data-scroll-reveal]` elements immediately. Include a strict **4-second `data-page-ready` failsafe** (`setTimeout`) that forces `html[data-page-ready="true"]`, hides the scribble wipe overlay, and sets `visibility: visible; opacity: 1` on `main` and all reveal targets if normal boot has not completed.

---

## 2. Fonts (Self-Hosted `woff2` in `site/assets/vendor/` + Variable 思源宋体 CJK Edition)

Self-host both the Latin `woff2` subsets (`site/assets/vendor/fonts/`) and the compact **Noto Serif SC / Source Han Serif SC Variable Font** subset (`site/assets/vendor/noto-serif-sc-var-subset.woff2`, `wght 200..900`, `~177 KB`, built with `fonttools`/`pyftsubset` preserving `fvar` `wght 200..900`) with `font-display: swap` for zero-CDN bilingual switching:

| Family | Local `woff2` | Use | Axes / Settings |
|---|---|---|---|
| **Archivo** (variable) | `assets/vendor/fonts/archivo-var-latin.woff2` | English heavy condensed grotesk: headlines, nav pills, badges, card titles, controls | `font-weight: 100 900; font-stretch: 62% 125%`. Headlines: `"wght" 700, "wdth" 72`; card titles & circular badge: `"wght" 800, "wdth" 72`. Fallback: `"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif` |
| **Playfair** (variable 2.0 family, not Playfair Display) | `assets/vendor/fonts/playfair-var-latin.woff2` | English high-contrast editorial serif: alternate headline words, eyebrows, body copy, hero CTA | `font-weight: 300 900; font-stretch: 87.5% 112.5%`. Alt headline words: `"wght" 300, "wdth" 87.5, "opsz" 120`; eyebrows: `"wght" 500, "wdth" 87.5, "opsz" 40`; body copy: `"wght" 400, "wdth" 100, "opsz" 20`. |
| **Noto Serif SC VF** (variable 思源宋体) | `assets/vendor/noto-serif-sc-var-subset.woff2` | Chinese (`html[data-lang="zh"]`) display headlines, 3D stack card titles, eyebrows, body copy, nav & CTA | `font-weight: 200 900`. Dramatic editorial contrast: Heavy (`wght 820 / 830` → hover `260`) vs ExtraLight (`wght 270` → hover `840`) within `400px` radius; body/eyebrows/CTA `wght 400 / 500`, `line-height: 1.65`. Fallback: `"Source Han Serif SC", "Noto Serif SC", "Songti SC", serif` |
| **Yellowtail** | `assets/vendor/fonts/yellowtail-latin.woff2` | Script wordmark `"PotePup"` in header logo (`3.35rem`, `-8deg`) and `"Meet the Pack"` oval stamp | `400` normal |
| **Titan One** | `assets/vendor/fonts/titan-one-latin.woff2` | Bubbly tomato-with-cream-stroke breed name stickers on `"Meet the Pack"` cards | `400` normal |

---

## 3. Head, Colour Tokens, SEO/GEO Metadata & Fluid `rem` Scaling System

- **Title**: `PotePup — Pure-Native Open-Source 2.5D Dog Desktop Pet & Mechanical Keyboard Companion | 开源跨平台 2.5D 狗狗桌宠`
- **Smart Language Default & Bilingual Toggle**: Resolves initial language synchronously in `<head>` by `?lang=zh|en` → `localStorage.getItem("potepup_lang")` → `navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en"`. Toggling `中文 / EN` cleanly reverts and rebuilds `SplitText` char wrappers across all display headlines and re-binds `data-font-weight-hover` char centers & `quickTo("--wght")` tweens.
- **Meta Description**: Bilingual high-intent summary highlighting the `3.55 MB` pure-native macOS/Windows/Linux engine, `60FPS` WebGL+SVG 2.5D dog breeds, `61-key` 3D mechanical keyboard Bezier IK, `14-zone` DIY skin workshop, CoreAudio gaming headset, desktop frisbee chase, OBS streamer chroma mode, and live browser playable demo.
- **Canonical URL**: `https://chanke17.github.io/PotePup/`
- **Colour Tokens**:
  - `--cream: #faf3e4` (default page background)
  - `--ink: #141110` (primary text)
  - `--tomato: #ef4a23` (primary brand accent)
  - `--butter: #ffd46e` (prominent header sponsor QR pill & cursor marquee card)
  - `--sky: #8fc6e8` (card frame 2)
  - `--pink: #f6a9c2` (card frame 5)
  - `--sage: #b9c48a` (card frame 4)
  - `--white: #ffffff` (floating nav pills & surfaces)
  - `--night: #141110` (dark-theme background in `#flock`)
  - `--page: var(--cream)` (active page background token)
- **Fluid `rem` Scaling**:
  - Desktop (`> 991px`): `html { font-size: calc(100vw / 90); }` (`1rem = 16px` at `1440px`)
  - Tablet (`<= 991px`): `html { font-size: calc(100vw / 60); }`
  - Mobile (`<= 600px`): `html { font-size: calc(100vw / 24.375); }` (`1rem = 16px` at `390px`)
- **Reset & Body Transition**:
  - `box-sizing: border-box` everywhere; zero default margins/paddings; `img, svg, video, canvas { display: block; }`.
  - `body` uses `background-color: var(--page); color: var(--ink); transition: background-color .7s cubic-bezier(.65,.05,0,1); overflow-x: clip;`.
  - Lenis helpers: `html.lenis, html.lenis body { height: auto; }` and `.lenis.lenis-smooth { scroll-behavior: auto !important; }`.
  - Pre-ready visibility gate: `html:not([data-page-ready]) main { visibility: hidden; }` (guarded by the 4-second failsafe).
- **Shared Type Scale**:
  - **Hero Headline**: English Archivo `700 wdth 72`, `9rem` / `6.4rem` (`<=991px`) / `4rem` (`<=600px`), `line-height: 0.82`; Chinese (`html[data-lang="zh"]`) **Noto Serif SC VF** `6.6rem` / `4.7rem` (`<=991px`) / `3.05rem` (`<=600px`), `line-height: 1.15`, `letter-spacing: 0.015em` (`每次敲键` Heavy `820→260` / `都有小狗作伴` ExtraLight `270→840`).
  - **Section Headline**: English Archivo `700 wdth 72`, `8rem` / `6rem` / `4.2rem`; Chinese (`html[data-lang="zh"]`) **Noto Serif SC VF** `5.5rem` / `4.2rem` (`<=991px`) / `2.95rem` (`<=600px`), `line-height: 1.16` (Core Craft: `纯粹原生` / `匠心细节`; Meet the Pack: `遇见` `270→840` + `全系` `830→260` + `小狗` `270→840`).
  - **Alternate Headline Word**: English Playfair `300`, `wdth 87.5`, `opsz 120`, `letter-spacing: -0.035em`.
  - **Eyebrow M / S & Paragraph**: English Playfair (`500`/`400`); Chinese **Noto Serif SC VF** (`wght 500 / 400`, `line-height: 1.65`, `letter-spacing: 0.01–0.015em`).
  - SplitText `.line` masks get `padding-bottom: .08em; margin-bottom: -.08em` (`0.14em` under `html[data-lang="zh"]`) so descenders and CJK strokes never clip.

---

## 4. Bespoke Golden-Hour Visual Assets (`site/assets/*`, Zero CloudFront Hotlinks)

All artwork is locally hosted under `site/assets/` in warm golden-hour Mediterranean cream, sunlit terracotta, olive leaf shadow, and editorial gouache/illustration tones — zero external CloudFront stock hotlinks.

| Asset | Purpose | Format & Dimensions | Content |
|---|---|---|---|
| `assets/hero-plate.webp` | Hero background still + reduced-motion poster | WebP (`1536×1024`) | Sunlit cream plaster studio wall & warm oak desk edge at golden hour; swaying olive/monstera foliage & sun flare on the left, warm terracotta shadow wash on the right, clean unobstructed cream centre (`#faf3e4`) for the hero headline, paired with a 60FPS HTML5 Canvas dappled-sunlight & swaying botanical shadow overlay |
| `assets/work-sheet-1.webp` | 2×2 editorial 16:9 craft grid (`work1:0..3`) | WebP (`1536×1024`) | `0`: 3.55 MB Pure-Native macOS/Windows/Linux desk with Golden Retriever pup typing on a 61-key cream mechanical keyboard; `1`: Close-up of sculpted 61-key mechanical keyboard & 3D wireless mouse with hand-drawn dog paws & Bezier IK arcs; `2`: 14-Zone Watercolor DIY Workshop & 2.5D parallax snout drafting desk; `3`: CoreAudio esports gaming-headset Samoyed vibing to floating music notes beside a golden-hour frisbee catch |
| `assets/work-sheet-2.webp` | 2×2 editorial 16:9 craft grid (`work2:0..3`) | WebP (`1536×1024`) | `0`: OBS streamer dual-monitor desk with PotePup transparent/chroma keystroke dog overlay & zero-telemetry shield; `1`: Sunlit window coding desk with Black-and-Tan German Shepherd & Siberian Husky; `2`: Four custom 60% mechanical keyboard colorways (Warm Cream, Espresso Walnut, Sakura Milk, Cyber Mint); `3`: Afternoon desktop frisbee chase & playful mood micro-interactions |
| `assets/pack-sheet-1.webp` | 2×2 3:4 portrait grid (`pack1:0..3`) | WebP (`1024×1536`) | `0`: Authentic Black-and-Tan German Shepherd (`Shepherd`) with warm amber almond eyes; `1`: Sunlit Golden Retriever (`Golden`); `2`: Fluffy White Samoyed (`Samoyed`) with red headphones; `3`: Expressive Siberian Husky (`Husky`) in golden-hour light |
| `assets/pack-sheet-2.webp` | 2×2 3:4 portrait grid (`pack2:0..3`) | WebP (`1024×1536`) | `0`: Gentle Alaskan Malamute (`Malamute`); `1`: Energetic Jack Russell Terrier "Dao Ge" (`Jack`); `2`: Curly Apricot Toy Poodle (`Poodle`, `.potepup` custom pack); `3`: Sunlit Shiba/Corgi community `.potepup` custom breed (`Custom`) |
| `assets/craft-bts-sheet.webp` | 2×2 3:4 behind-the-scenes craft grid (`bts:0..3`) | WebP (`1024×1536`) | `0`: Hand-drawn 2.5D canine snout & anchor vector rig (`2.5D RIG`); `1`: Sculpted mechanical keycaps & brass switch plate (`61-KEY IK`); `2`: Watercolor palette & 14-zone fur swatches (`14-ZONE DIY`); `3`: Golden-hour red frisbee & studio headset on terracotta ledge (`GOLDEN HOUR`) |
| `assets/og-card.png` | OpenGraph & Twitter `summary_large_image` social preview | PNG (`1200×630`) | Warm cream & tomato editorial card featuring PotePup wordmark, hand-drawn pups on a 61-key mechanical keyboard, `3.55 MB Pure Native · macOS / Win / Linux · MIT Open Source` |
| `assets/brand-icon.png` | Header brand badge & favicon | PNG | Official PotePup headset-Samoyed emblem (`workshop/brand-icon.png`) |
| `assets/sponsor-qr.png` | Header Appreciation / Payment QR (`收款码`) | PNG (`byte-identical`) | Owner's authentic WeChat appreciation QR (`assets/sponsor/wechat-reward-qr.png`) |

### `.crop[data-crop="<sheet>:<cell>"]` Dynamic Sheet Cropping
Every editorial card uses `<div class="crop" data-crop="work1:0"></div>` (`container-type: size; overflow: hidden`). At boot, JS reads `[x, y, w, h]` for cell `0..3` (inset by gutter margin so zero dividers ever leak) and injects an aspect-locked `.cell` + `<img>` (`loading="lazy" decoding="async"`), matching Kolibrie's zero-slicing sheet architecture.

---

## 5. Page Structure, Top to Bottom

### 5.1 Fixed Tomato Scribble Load Wipe (`z-index: 1000`)
Full-screen `pointer-events: none` SVG (`viewBox="0 0 1000 1000"`, `preserveAspectRatio="none"`) with Kolibrie's exact round-capped tomato path (`M43 259C296 11.5688 ... 935 937.001`). Starts at `drawSVG: "0% 100%"`, `strokeWidth: "30%"`, unwinding at `0.4s` to `drawSVG: "100% 100%"`, `strokeWidth: "5%"` over `1.25s` (`power1.inOut`), then hides via `[data-transition-ready]`.

### 5.2 Butter-Yellow Cursor Marquee Label (`"Try live →"`, `z-index: 100`)
Fixed top-left `9.5rem` butter-yellow (`#ffd46e`) pill scaled to `0` by default (`transition: transform .4s cubic-bezier(.65,.05,0,1)`). Scales to `1` over any `[data-cursor-marquee-text]` card, running two seamless linear marquee copies in Archivo `700 wdth 72`, `1.3rem` uppercase.

### 5.3 Fixed Header (`z-index: 50`) with Prominent Sponsor / Payment QR (`收款码`)
Flex row (`padding: 1.1rem 1.5rem`, `justify-content: space-between`, bar `pointer-events: none`, interactive children `pointer-events: auto`):
- **Left**: Official `assets/brand-icon.png` headset-Samoyed badge + `"PotePup"` in `Yellowtail` (`3.4rem`, `line-height: 1`, tomato `#ef4a23`, rotated `-8deg`). Links smoothly to `#top`.
- **Centre White Pill**: `height: 3rem`, white fill with subtle warm ink border/shadow, holding `LIVE DEMO` (`#live-demo`), `FEATURES` (`#drops`), `THE PACK` (`#flock`), `WORKSHOP` (auto-resolved `../workshop/index.html` or `./workshop/index.html`), and `GITHUB` (`https://github.com/chanke17/PotePup`), each wired with `data-draw-line` cycling Kolibrie's 6 hand-drawn tomato SVG underlines, plus an instant `中文 / EN` pill toggle.
- **Right — Prominent Header Payment / Appreciation QR (`收款码`) + Download `.dmg` Pill**:
  - **High-Visibility Appreciation QR Trigger (`#header-qr-wrap`)**: Butter-yellow `#ffd46e` capsule with crisp `2px` tomato `#ef4a23` border, displaying a **live `30×30px` mini QR thumbnail of `assets/sponsor-qr.png`** + `"♥ 赞赏码 · Sponsor"` label so visitors notice it immediately at `scroll = 0` and on every section.
  - **Anchored Scannable Header QR Dropdown Card (`#header-qr-popover`)**: Opens smoothly on **hover OR click/tap** (and closes on outside click or `Escape`), anchored right beneath the top-right header (`z-index: 65`), displaying the crisp `240×240px` `assets/sponsor-qr.png` (`微信扫一扫 · 赞赏支持 PotePup 持续开源开发 / Scan via WeChat to support PotePup`).
  - **Primary Download Pill**: Tomato `#ef4a23` capsule `"Download .dmg (3.55 MB)"` linking directly to `https://github.com/chanke17/PotePup/releases/latest/download/PotePup-v0.1.0-macOS.dmg`.

### 5.4 Full-Screen Hero (`100vh`, `data-cursor-cards`, threshold `300`)
- **Sunlit Studio Plate + Live 60FPS Dappled Sunlight Canvas**: Full-bleed `assets/hero-plate.webp` (`object-fit: cover`) overlaid with a lightweight 60FPS `<canvas id="hero-sunlight-canvas">` rendering warm swaying olive-branch leaf shadows and golden sun-motes (automatically disabled under `prefers-reduced-motion: reduce`).
- **Cursor-Trailing Photo Card (`z-index: 1`)**: `16rem` square (`translate: -50% -50%`) behind the headline, `1.2×` inner media layer counter-drifting and cycling through all 8 `work1`/`work2` craft crops every `300px` of cursor travel (static `7.5rem`, `-5deg` card above the headline on `<=600px`). Automatically fades out (`0.25s power2.out`) when hovering over or near `.hero-sub` / `.hero-cta` / `.hero-pill` / interactive controls so hero subtitle copy stays 100% legible.
- **Hero Headline & CTA (`z-index: 2`)**:
  - `<h1>` on two lines: English `"PAWS THAT"` / `"TYPE WITH YOU"` (`"WITH YOU"` in Playfair `300 wdth 87.5 opsz 120`), Chinese `"每次敲键"` (Heavy `820→260`) / `"都有小狗作伴"` (ExtraLight `270→840`) in **Noto Serif SC VF**, with `data-text-reveal="chars"` and `400px` cursor-proximity variable font-weight hover, paired with a refined bilingual sub-caption.
  - Hero CTA `"Play live desktop demo"` / `"立即在线试玩桌面同款 Demo"` (`Playfair 500`, `2.1rem`) with always-on drawn tomato SVG underline + `1em` tomato sliding down-arrow box scrolling smoothly to `#live-demo`.
- **Scroll-Flipping Capability Marquee**: Bottom `1.5rem`, full width, alternating Kolibrie's 8 tomato abstract geometric SVG icons with PotePup's 8 core specs (`3.55 MB PURE NATIVE`, `60FPS WEBGL+SVG`, `61-KEY MECH IK`, `14-ZONE DIY`, `COREAUDIO HEADSET`, `FRISBEE CHASE`, `OBS OVERLAY`, `MIT OPEN SOURCE`), flipping direction with scroll velocity.

### 5.4b 1:1 Desktop-Identical Interactive Playable Live Demo (`#live-demo`)
Positioned immediately below the hero so visitors can test the exact desktop pet in-browser before downloading:
- **Engine Parity**: Embeds the real `app/renderer/index.html?clean=1&bg=transparent` (auto-probing `./app/renderer/index.html` vs `../app/renderer/index.html` so local `/site/` dev servers and GitHub Pages root both resolve `200 OK`) inside a refined floating macOS desktop window stage.
- **Full Keyboard & Mouse Parity**:
  - Moving the pointer anywhere over the `#live-demo` stage maps gaze coordinates to `PotePupBridge.onMouseMove(nx, ny)`, driving real 2.5D head yaw/pitch, `1.28×` eye tracking, 2.5D parallax snout, and 3D wireless mouse right-paw glides.
  - Pressing any physical keyboard key (outside text inputs) or clicking any key directly on the 61-key SVG mechanical keyboard triggers real Bezier IK left/right paw strikes (`.pet-dog-wrap` `z-index: 2 > 1` strictly above keycaps), 3D keycap bubbles, live keystroke/KPM counters, and optional synthesized WebAudio mechanical switch clicks (`🔊 Mech Switch Audio`).
- **Interactive Dock Controls**:
  - **⚡ Auto-Type Burst Toggle**: Starts/stops realistic autonomous typing (`setDemoMode("typing")` / `"live"`) for instant hands-free or mobile preview.
  - **Dynamic Breed Picker**: Populates all built-in breeds from `PotePup.BREEDS` (`Golden 金毛`, `Samoyed 萨摩耶`, `Husky 哈士奇`, `Malamute 阿拉斯加`, `Jack 刀哥`) **plus `德牧 · Shepherd`** (activating native `shepherd` if present in `PotePup.BREEDS`, or seamlessly fetching & registering `examples/german_shepherd_pro.potepup` via `PotePupSkinLoader` + `PotePupBridge.registerCustomSkin` so German Shepherd is 100% playable live on every branch!).
  - **61-Key Theme & RGB Picker**: Switches live across `Warm Cream 暖奶油`, `Espresso 胡桃黑`, `Sakura 樱粉奶`, `Cyber Mint 薄荷青`, plus Rainbow RGB switch-plate glow.
  - **🎧 CoreAudio Gaming Headset Toggle**: Equips/unequips the aligned over-ear esports headphones + floating music notes (`setMusicPlaying`).
  - **🥏 Throw Frisbee Button**: Launches the full-body desktop frisbee toss, sprint chase, catch, and return (`throwFrisbee`).
  - **Stage Backdrop Switcher**: `Sunlit Desk` / `Clean Cream` / `Dark Code` / `#00FF00 OBS Chroma` (`setOptions({ greenScreen })`) + direct `"🎨 Open 14-Zone DIY Workshop →"` link.

### 5.5 Pinned `"Core Craft"` 3D 5-Card Stack (`#drops`, `data-featured-stack`)
`100vh` pinned two-column grid (`38fr / 62fr`, pinned for `1.2 × 4 = 4.8` screen heights on `>=992px`; clean vertical stack on `<=991px`):
- **Left Column**: Eyebrow S (`"Built without Electron bloat. Five craft details developers & streamers keep on their desk."`) + Section Headline `"CORE CRAFT"` (Chinese `"纯粹原生"` Heavy `820→260` / `"匠心细节"` ExtraLight `270→840` in Noto Serif SC VF, proximity font-weight hover).
- **Right Column (`perspective: 1400px`)**: 5 colour-framed `1.75:1` cards (`z: -b*120, y: -b*40`) peeling downward in 3D space as you scroll, with 3D mouse tilt (`±6° / ±10°`), butter-yellow `"Try live →"` / `"在线试玩 →"` cursor marquee, and a `9×9rem` spinning tomato circular badge (`"TYPE · CHASE · PAINT · STREAM ·"`):
  1. `3.55 MB PURE NATIVE` / `3.55 MB 纯原生引擎` — `tomato` (`work1:0`)
  2. `61-KEY MECH & 3D MOUSE` / `61 键机械键盘与 3D 鼠标` — `sky` (`work1:1`)
  3. `14-ZONE DIY & 2.5D SNOUT` / `14 分区水彩与 2.5D 嘴筒` — `butter` (`work1:2`)
  4. `HEADSET & FRISBEE` / `听歌自动耳机与桌面飞盘` — `sage` (`work1:3`)
  5. `OBS & ZERO TELEMETRY` / `OBS 绿幕直播与零遥测` — `pink` (`work2:0`)

### 5.6 `"Meet the Pack"` (`#flock`, `340vh`, `data-page-theme="dark"`) & Crawlable SEO/GEO Footer
- **Theme Switch**: Entering `#flock` sets `html[data-theme="dark"]`, smoothly fading `--page` from cream `#faf3e4` to night `#141110` over `.7s cubic-bezier(.65,.05,0,1)` and text to cream.
- **Sticky Centre Title (`z-index: 1`)**: `-10deg` cream/tomato oval stamp (`"PotePup"` in Yellowtail, `InertiaPlugin` flick hover), Eyebrow M (`"Original hand-drawn breeds & open .potepup craft"`), `7rem` headline `"MEET THE PACK"` (Chinese `"遇见"` `270→840` + `"全系"` `830→260` + `"小狗"` `270→840` in Noto Serif SC VF `5.5rem`, proximity font-weight hover), and summary paragraph.
- **12 Rising Parallax Breed & Craft Cards (`z-index: 2 > 1`)**: Two staggered columns per side sliding *over* the sticky headline at individual speeds (`0.6` to `1.4`), featuring `Titan One` `3.4rem` tomato-with-cream-stroke stickers (`Shepherd`, `Golden`, `Samoyed`, `Husky`, `Malamute`, `Jack`, `Poodle`, `Custom`) and craft caption tags (`2.5D RIG`, `61-KEY IK`, `14-ZONE DIY`, `GOLDEN HOUR`), all wired with `InertiaPlugin` velocity/torque flick physics.
- **Bilingual Comparison, FAQ & Open-Source Footer**: Crawlable HTML comparison table (`PotePup ~3.55 MB Native` vs `180–300 MB Electron Pets` vs `Cat-Only Overlays`), high-intent bilingual FAQ accordion/grid matching JSON-LD `FAQPage`, Workshop & GitHub Release CTAs, and WeChat appreciation QR card.

---

## 6. Motion & Interaction Numbers (Exact Kolibrie Choreography)

1. **Lenis Smooth Scroll (`6.1`)**: `{ lerp: 0.165, wheelMultiplier: 1.25 }`, driven by `gsap.ticker`, `gsap.ticker.lagSmoothing(0)`. Disabled when `prefers-reduced-motion: reduce` or while dragging sliders inside `#live-demo`.
2. **Load Sequence (`6.2`)**: Waits for `Promise.race([document.fonts.ready, delay(1500)])` (backed by a hard 4000 ms failsafe). Sets `html[data-page-ready="true"]`, runs the `1.25s` tomato `DrawSVGPlugin` scribble unwind, triggers hero char reveals (`0.6s` delay), and draws the always-on hero CTA underline at `~1.3s`.
3. **SplitText Load & Scroll Reveals (`6.3`–`6.4`)**: `yPercent: 135 → 0`, `1.0s expo.out`, `0.0175s` char stagger / `0.07s` line stagger, `0.12s` group offset, `autoSplit: false` on font-weight-hover headings.
4. **6 Hand-Drawn SVG Underlines (`6.5`)**: Exact 6 Kolibrie cubic-Bezier stroke paths (`viewBox="0 0 310 40"`, `stroke-width="10"`), `0.5s power2.inOut` enter/leave draw via `DrawSVGPlugin`.
5. **Cursor-Proximity Variable Font Weight (`6.6`)**: `400px` page-space radius, English Archivo `700 → 200` / Playfair `300 → 800`, Chinese **Noto Serif SC VF** Heavy `820/830 → 260` / ExtraLight `270 → 840`, `gsap.quickTo(char, "--wght", { duration: 0.4, ease: "power2.out" })`, re-built cleanly on `中文 / EN` toggle and re-measured on resize and scroll.
6. **Hero Cursor Card (`6.7`)**: `16rem` card (`quickTo` `1s power4` x/y/rotation, inner `1.2×` layer counter-drift `±8%`, cycles 8 crops every `300px`, fades out `0.25s power2.out` over links, buttons, `.hero-sub`, `.hero-cta`, and `.hero-pill`).
7. **Scroll-Flipping Marquee (`6.8`)**: Base loop `speed: 30`, flips `timeScale` on scroll direction change, plus scrubbed `+10vw → -10vw` horizontal parallax.
8. **Pinned 3D Stack (`6.9`)**: `depth: 120`, `offset: 40`, `tiltX: 6`, `tiltY: 10`, `scrub: 0.3`, `180°` badge spin across 4 peel segments.
9. **Cursor Marquee Label (`6.10`)**: `0.4s power3` `quickTo`, activates over `[data-cursor-marquee-text]`.
10. **Pack Parallax & Inertia Flick (`6.11`–`6.12`)**: `distance = 320 * k` (`k = 1 / 0.5 / 0.3`), scrubbed `y: +distance*speed → -distance*speed`, plus `InertiaPlugin` velocity (`clamp(±1080, v*30)`) & torque (`clamp(±60, torque*20)`) spring-back (`resistance: 200`).
11. **Dark Theme Trigger (`6.13`)**: `ScrollTrigger` on `[data-page-theme="dark"]` (`start: "top 55%"`, `end: "bottom 45%"`) toggling `html[data-theme="dark"]`.

---

## 7. Reduced Motion (`prefers-reduced-motion: reduce`)

Skips scribble wipe, disables Lenis, reveals all text immediately, pauses the hero dappled-sunlight canvas on `hero-plate.webp`, disables variable font-weight hover, marquee auto-scroll, 3D mouse tilt, team parallax, and `InertiaPlugin` flicks, and converts `#flock` into a clean responsive auto-height grid (`repeat(auto-fill, minmax(14rem, 1fr))`), while keeping the live playable demo, header sponsor QR popover, and scroll-stepped card stack 100% functional.

---

## 8. Acceptance Checklist

- **Desktop (`1440×900`)**: Zero JS errors, zero failed network requests, zero horizontal overflow. Header displays Yellowtail `"PotePup"` + headset-Samoyed icon on left, white draw-underline nav pill in centre, and unmistakable butter-yellow `"♥ 赞赏码 · Sponsor"` mini-QR pill + tomato `"Download .dmg (3.55 MB)"` on right (`scroll = 0`), opening the scannable `240×240` WeChat QR card on hover or click.
- **Hero**: Scribble wipe unwinds cleanly, `"PAWS THAT / TYPE WITH YOU"` animates char-by-char and responds to `400px` proximity font-weight hover, `16rem` cursor card trails and cycles crops, and `"Play live desktop demo ↓"` scrolls smoothly to `#live-demo`.
- **1:1 Live Playable Demo (`#live-demo`)**: Real 60FPS WebGL+SVG dog & 61-key mechanical keyboard respond to physical keystrokes, direct SVG keycap clicks, and cursor gaze; `.pet-dog-wrap` renders strictly above keycaps (`z-index: 2 > 1`); Auto-Type, Breed Picker (including live `德牧 · Shepherd`!), Keyboard Themes, CoreAudio Headset, Throw Frisbee, Mech Switch Audio, and OBS `#00FF00` Chroma backdrop all work live.
- **Pinned `"Core Craft"` Stack & Dark `"Meet the Pack"`**: 5 colour-framed cards peel in 3D space with spinning badge and `"Try live →"` cursor label; `#flock` fades smoothly to `#141110` night theme as 12 breed & craft cards with `Titan One` stickers rise *over* `"MEET THE PACK"`.
- **Mobile (`390×844`)**: Crisp fluid scaling (`1rem = 16px`), accessible header QR popover, playable touch/Auto-Type live demo, vertical card list, alternating rising breed cards, and `0px` horizontal scroll.
