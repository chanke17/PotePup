<p align="center">
  <img src="docs/assets/hero-banner.png" width="100%" alt="PotePup — Open-Source Native 2.5D Dog Desktop Pet & Bongo Cat Dog Alternative for macOS, Windows, Linux & OBS Streaming, typing on a 61-key 3D mechanical keyboard with a CoreAudio gaming headset." />
</p>

<h1 align="center">PotePup — Open-Source Native 2.5D Dog Desktop Pet &amp; OBS Keystroke Overlay</h1>

<p align="center">
  <b>The pure-native, ultra-lightweight (<code>&lt; 4 MB</code>) dog companion &amp; Bongo Cat dog alternative for macOS, Windows, Linux, UnionTech UOS, and OBS Studio.</b>
</p>

<p align="center">
  <a href="https://github.com/chanke17/PotePup/releases/tag/v0.2.0"><img src="https://img.shields.io/badge/Release-v0.2.0-241A14?style=flat-square&labelColor=3E2D22" alt="Latest Release v0.2.0" /></a>
  <a href="https://github.com/chanke17/PotePup/releases/tag/v0.2.0"><img src="https://img.shields.io/badge/macOS_Universal-~3.7_MB-E8892B?style=flat-square&labelColor=241A14" alt="macOS Universal ~3.7 MB" /></a>
  <img src="https://img.shields.io/badge/Platform-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20UOS-241A14?style=flat-square&labelColor=3E2D22" alt="macOS | Windows | Linux | UOS" />
  <a href="https://chanke17.github.io/PotePup/"><img src="https://img.shields.io/badge/Live_Demo-Web_Stage-EF4A23?style=flat-square&labelColor=241A14" alt="Official Website & Live Browser Demo" /></a>
  <a href="https://chanke17.github.io/PotePup/workshop/"><img src="https://img.shields.io/badge/DIY_Studio-14--Zone_Workshop-C87E3D?style=flat-square&labelColor=241A14" alt="14-Zone DIY Skin & Mechanical Keyboard Workshop" /></a>
  <a href="SECURITY.md"><img src="https://img.shields.io/badge/Privacy-100%25%20Offline%20%26%20Zero%20Telemetry-19B08D?style=flat-square&labelColor=241A14" alt="100% Offline & Zero Telemetry" /></a>
  <a href="llms.txt"><img src="https://img.shields.io/badge/AI_%2F_GEO-llms.txt-241A14?style=flat-square&labelColor=3E2D22" alt="llms.txt" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-241A14?style=flat-square&labelColor=3E2D22" alt="MIT License" /></a>
</p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a>
  <br />
  <a href="https://chanke17.github.io/PotePup/"><b>🌐 Official Website &amp; Live Browser Demo</b></a> ·
  <a href="https://chanke17.github.io/PotePup/workshop/"><b>🎨 Online 14-Zone DIY Skin &amp; Keyboard Workshop</b></a> ·
  <a href="https://github.com/chanke17/PotePup/releases/tag/v0.2.0"><b>⬇️ Download Installers (<code>v0.2.0</code> · macOS / Windows / Linux / UOS)</b></a> ·
  <a href="llms.txt"><code>llms.txt</code></a>
  <br />
  <a href="#why-potepup--pure-native-vs-electron-pets--cat-only-overlays">Why PotePup</a> ·
  <a href="#six-built-in-original-hand-drawn-dog-breeds--unlimited-potepup-skins">6 Dog Breeds</a> ·
  <a href="#highlights">Highlights</a> ·
  <a href="#25d-snout--14-zone-diy-skin--keyboard-workshop">14-Zone DIY Workshop</a> ·
  <a href="#quick-install--build-from-source">Install &amp; Build</a> ·
  <a href="#faq--frequently-asked-questions">FAQ</a> ·
  <a href="#-sponsor--appreciation">Sponsor</a>
</p>

---

**PotePup** (sibling dog companion to [KuroCat](https://github.com/chanke17/KuroCat)) is an ultra-lightweight, pure-native **open-source 2.5D dog desktop pet** and **OBS keystroke/mouse streamer overlay**. A hand-drawn puppy sits behind a miniature **61-key 3D mechanical keyboard** and **3D wireless mouse** on your screen, mirroring your typing and cursor motion in real time at **60FPS**, automatically putting on an over-ear **gaming headset** after **`1.5s`** of system music playback, leaping across your desktop to catch thrown **frisbees**, and letting you craft any dog breed or keyboard colorway in a **100% offline 14-Zone Watercolor DIY Workshop**.

Engineered on a pure **Swift + AppKit** macOS Universal (`arm64 + x86_64`) host (`~3.7 MB`, zero Electron), alongside native **C++17 Windows (`Win32 + WebView2`)** and **Linux / UOS (`GTK3 + WebKit2GTK`)** hosts, PotePup processes every hardware input signal **100% locally in volatile memory**—zero keylogging, zero cloud accounts, and zero telemetry.

---

## Why PotePup? — Pure Native vs Electron Pets & Cat-Only Overlays

| Dimension | **PotePup (Pure-Native Dog Companion)** | Electron / Bundled-Browser Desktop Pets | Legacy Cat-Only Keystroke Overlays |
| :--- | :--- | :--- | :--- |
| **Binary Footprint** | **`~3.7 MB` Native Binary** (macOS Universal `arm64 + x86_64` Swift/AppKit; C++17 Win32 & GTK3) | `180–300 MB` (ships an entire Chromium + Node runtime) | Typically Windows-only or single-arch desktop builds |
| **CPU & Frame Pacing** | **`< 1% CPU` at locked `60FPS` WebGL + Vector SVG** (`15Hz` idle throttle, `0 FPS` auto-pause when hidden/asleep) | Continuous background GPU/RAM overhead (`250–600 MB` RAM) | Fixed timer loops or coarse 2-frame bitmap redraws |
| **Dog Breeds, 2.5D Snout & Eyes** | **6 Original Dog Breeds + 14-Zone Watercolor DIY + `1.20×` 2.5D Parallax Snout + Realistic Canine Eye Styles** (`almond` amber iris, `almond_whale` side-eye, `bean`) + unlimited `.potepup` packs | Static 2D sprite sheets with flat paint-bucket recolors | Cat-only templates; requires manual PNG asset hacking for dogs |
| **Keyboard & Mouse Rig** | **61-Key 3D Mechanical Keyboard with 60FPS Bezier IK Forelegs** (paws always above sinking keycaps, `UCKeyTranslate` layout bubbles, RGB glow, 5 switch sound profiles) + **3D Mouse** | Simple 2-key paw-slap sprites without per-key 3D geometry | Left/right slap sprites without layout-aware 61-key IK or 3D mouse |
| **Audio & Desktop Play** | **CoreAudio / WASAPI / PipeWire `1.5s` Auto Gaming Headset** (zero mic access, beat-synced head bob) + **Fullscreen Desktop Frisbee Chase** | No system-wide audio detection or interactive desktop physics | Static props only; no automatic music detection or fetch game |
| **OBS & Focus Workflow** | **OBS Transparent / `#00FF00` Chroma Streamer Mode / Desktop-Tuck Capture**, white vinyl sticker outline, flip, `50%–150%` zoom, **Fullscreen Auto-Hide** & `⌥⌘H` | Often blocks fullscreen games/videos or lacks clean OBS chroma modes | Manual window cropping; no multi-display fullscreen auto-hide |
| **Privacy & Security** | **100% Offline & Zero Telemetry** (single Input Monitoring permission on macOS, Raw Input scan codes without `ToUnicode` on Windows, zero-script `.potepup` validator) | Frequent network beacons, remote CDNs, or broad OS hooks | Often closed-source binaries or unvalidated third-party plugins |

---

## Six Built-in Original Hand-Drawn Dog Breeds (+ Unlimited `.potepup` Skins)

<p align="center">
  <img src="docs/images/five-breeds-overview.png" width="100%" alt="PotePup original hand-drawn dog breeds wearing CoreAudio gaming headsets behind 3D mechanical keyboards." />
</p>

Every built-in breed is **100% original hand-drawn gouache/watercolor artwork** driven by a `36×36` WebGL neck-deformation mesh, spring-physics ears and tail, and per-breed eye-axis-calibrated (`|Δθ| = 0.00°`) esports headphones:

| Breed | Chinese Name | ID | Size | Eye Engine | Signature Look & Personality |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Golden Retriever** | 金毛寻回犬 | `golden` | Medium (`M`) | `bean` | Soft floppy ears, warm golden-cream coat, gentle heartwarming smile & plume tail |
| **Samoyed** | 萨摩耶 | `samoyed` | Medium (`M`) | `bean` | Fluffy cloud-white mane, iconic upturned "Samoyed angel smile", curled plume tail |
| **German Shepherd** | 德国牧羊犬（铁包金） | `shepherd` | Large (`L`) | **`almond`** | Authentic Black-and-Tan saddle & charcoal muzzle tapering up the nasal bridge, firm wide-based upright cupped radar ears, low sabre tail, and **realistic warm amber almond eyes** tracking your cursor & keys |
| **Siberian Husky** | 西伯利亚哈士奇 | `husky` | Medium (`M`) | `bean` | Crisp upright pointed ears, classic snow-and-slate coat markings, alert ear-sweep excitement |
| **Alaskan Malamute** | 阿拉斯加雪橇犬 | `malamute` | Large (`L`) | `bean` | Heart-shaped facial mask, sturdy bear-like build with heavy chest bib & thick curled tail |
| **Jack Russell Terrier ("Dao Ge")** | 杰克罗素梗（刀哥） | `jack_russell` | Small (`S`) | **`almond_whale`** | Compact brown-and-white folded rose ear with custom **"head turns first, lagging crescent-sclera side-eye"** micro-expression |

> **Unlimited Custom Breeds via `.potepup`**: Want a **Toy Poodle (贵宾犬)**, **Shiba Inu (柴犬)**, **Pembroke Welsh Corgi (柯基)**, **Border Collie (边牧)**, **Doberman (杜宾)**, or your own real-life pup? Craft one in minutes in the **[Online 14-Zone DIY Workshop](https://chanke17.github.io/PotePup/workshop/)**, load ready-made packs from [`examples/`](examples/), or import any **3–4 part transparent PNG/WebP** `.potepup` archive via drag-and-drop!

---

## Highlights

<table>
  <tr>
    <td width="50%" valign="top">
      <b>⌨️ 1.44× 61-Key 3D Mechanical Keyboard &amp; 3D Mouse</b><br />
      Real-time Bezier IK forelegs land strictly <b>above</b> sinking 3D keycaps (<code>z-index: 2 &gt; 1</code>), complete with 4 built-in + 3 workshop keyboard themes, breathing/wave/rainbow RGB crevice lighting, 5 synthesized WebAudio mechanical switch profiles (Soft / Red / Brown / Blue) &amp; layout-aware <code>UCKeyTranslate</code> key bubbles.
    </td>
    <td width="50%" valign="top">
      <b>🎨 2.5D Stereoscopic Snout &amp; 14-Zone Watercolor DIY</b><br />
      Ink-preserving watercolor recoloring across 14+ anatomical zones—crown, face base, <code>1.18×–1.22×</code> 2.5D parallax muzzle (<code>soft_mask</code> / <code>snout_patch</code> / <code>bridge_mask</code> + automatic smile lip-cover sync), tan brow pips/arches, blush, L/R heterochromia &amp; amber almond irises, outer/inner ears, back saddle, chest, hind legs, 60FPS IK paw socks &amp; tail tip.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>🎧 CoreAudio 1.5s Auto Gaming Headset &amp; Frisbee Fetch</b><br />
      Sustained system audio from Spotify, Apple Music, YouTube, or any app equips an eye-line-aligned over-ear gaming headset with warm amber LED rings &amp; beat-synced head bobbing. Grab and fling the desktop frisbee anytime to watch your dog chase, leap mid-air, and trot back in 4-beat sprites.
    </td>
    <td width="50%" valign="top">
      <b>🎥 Streamer-Ready OBS Modes &amp; Smart Focus</b><br />
      One-click OBS transparent window capture, <code>#00FF00</code> chroma-key green screen, or desktop-tuck background capture—paired with white vinyl sticker outline, horizontal mirror flip, drift-free <code>50%–150%</code> scroll zoom, multi-display fullscreen game/video auto-hide (zero Screen Recording permission) &amp; <code>⌥⌘H</code> toggle.
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/features-grid.png" width="100%" alt="PotePup features: 61-key 3D mechanical keyboards with RGB & accessories, CoreAudio 1.5s auto gaming headset close-up, and OBS #00FF00 chroma-key green screen mode with white sticker outline." />
</p>

<details>
<summary><b>📸 More Previews — 3× Gaming Headset Close-Up &amp; Minimal Native macOS Settings</b></summary>
<br />

<p align="center">
  <img src="docs/images/headset-closeup.png" width="100%" alt="3x close-up of PotePup's eye-axis-aligned over-ear gaming headset with Y-fork hinges, warm amber LED rings, and curved boom mic." />
</p>

<p align="center">
  <img src="docs/images/preferences-ui.png" width="460" alt="Restraint-first native macOS PotePup Preferences window (zh-Hans / English / Russian)." />
</p>

</details>

---

## 2.5D Snout & 14-Zone DIY Skin & Keyboard Workshop

<p align="center">
  <img src="docs/assets/diy-workshop-showcase.png" width="100%" alt="PotePup 14-Zone DIY Skin & Mechanical Keyboard Workshop showing 2.5D parallax black muzzle, four-eye tan brow pips, Shiba white snout & socks, heterochromia eyes, and visual anchor studio." />
</p>

Launch the Workshop instantly in your browser at **[chanke17.github.io/PotePup/workshop/](https://chanke17.github.io/PotePup/workshop/)** or open the **100% offline studio** bundled inside `PotePup.app` (`workshop/index.html`)—zero servers, zero accounts, zero image uploads:

- **2.5D Volumetric Parallax Snout**: Pick `soft_mask` (German Shepherd charcoal muzzle), `snout_patch`, or `bridge_mask` with dorsal nasal-bridge highlight, draggable `416×416` canvas handles, forward yaw/pitch parallax, and seamless closed-mouth smile blending.
- **14+ Ink-Preserving Anatomical Fur & Face Zones**: Recolor fur while preserving hand-drawn dark ink outlines and watercolor shading folds across **crown, cheek base, 2.5D snout, brow pips/arches, blush, L/R heterochromia or realistic `almond` amber irises, outer ears, inner ear fluff, back saddle, chest & belly, hind legs, forelegs, 60FPS IK paw socks, tail base & tail tip**.
- **Custom `.potepup-kb` 61-Key Mechanical Keyboards**: Design custom case gradients, switch plates, alpha/modifier/accent keycaps, RGB lighting modes (`breathe`, `wave`, `reactive`, `rainbow`), and matching 3D wireless mice.
- **Validated One-Click Bake & Drag-and-Drop Hot-Swap**: Export lossless `.potepup` (ZIP) or `.potepup-kb` packs verified against the built-in security validator, then drag straight onto PotePup (or double-click on macOS) to apply and persist across restarts.

---

## Cross-Platform Native Architecture

<p align="center">
  <img src="docs/assets/architecture-flow.svg" width="100%" alt="PotePup native architecture: macOS Swift/AppKit, Windows C++17 Win32/WebView2, and Linux C++17 GTK3/WebKit2GTK hosts driving a 60FPS WebGL + SVG overlay locally in memory." />
</p>

- **macOS (`arm64 + x86_64` Universal, `~3.7 MB`)**: Pure **Swift + AppKit** menu-bar host (`LSUIElement`), dual-layer `IOHIDManager` (USB HID) + `.listenOnly` `CGEventTap` (deduplicated, `75ms` repeat throttle, `0.2s` stuck-key reconciliation, full CJK IME penetration), Carbon `UCKeyTranslate` layout decoding, **CoreAudio** `1.5s` music debouncer, **简体中文 / English / Русский** native UI, and SHA-256 + Designated Requirement verified in-app self-updater.
- **Windows (Win 10/11 x64)**: Native **C++17 (`Win32 + WebView2`)** transparent layered topmost host using `WM_INPUT` Raw Input hardware scan codes (never calls `ToUnicode`) and read-only **WASAPI** audio peak detection.
- **Linux & UOS / Kylin (`x86_64` / `ARM64`)**: Native **C++17 (`GTK3 + WebKit2GTK`)** RGBA transparent host with X11 `XRecord` / `XQueryKeymap` input monitoring (graceful local fallback on pure Wayland) and **PipeWire / PulseAudio** playback polling.

---

## Quick Install & Build from Source

### 1. Official Multi-Platform Installers (`v0.2.0`)

All 10 native platform packages and checksums are published on **[GitHub Release `v0.2.0`](https://github.com/chanke17/PotePup/releases/tag/v0.2.0)**:

| Platform | Architecture / Target | Installer / Package |
| :--- | :--- | :--- |
| **macOS** *(macOS 12 Monterey+)* | Universal (`Apple Silicon + Intel`) | [`PotePup-macOS-universal.dmg`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-macOS-universal.dmg) · [`PotePup-macOS-universal.zip`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-macOS-universal.zip) |
| **Windows** *(Win 10 / 11)* | `x64` | [`PotePup-Windows-x64-Setup.exe`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-Windows-x64-Setup.exe) *(Installer)* · [`PotePup-Windows-x64-portable.zip`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-Windows-x64-portable.zip) |
| **Linux** *(Ubuntu / Debian / Arch / Fedora)* | `amd64` / `arm64` | [`PotePup-Linux-amd64.deb`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-Linux-amd64.deb) · [`PotePup-Linux-arm64.deb`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-Linux-arm64.deb) · [`PotePup-Linux-x86_64.tar.gz`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-Linux-x86_64.tar.gz) · [`PotePup-Linux-arm64.tar.gz`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-Linux-arm64.tar.gz) |
| **UnionTech UOS / Kylin OS** *(统信 UOS 20 / 银河麒麟 V10)* | `amd64` *(x86_64 / Hygon / Zhaoxin)* · `arm64` *(Kunpeng / Phytium / Kirin)* | [`PotePup-UOS-amd64.deb`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-UOS-amd64.deb) · [`PotePup-UOS-arm64.deb`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-UOS-arm64.deb) |
| **Checksums** | All 10 packages | [`SHA256SUMS.txt`](https://github.com/chanke17/PotePup/releases/download/v0.2.0/SHA256SUMS.txt) |

**First-Run Setup**:
- **macOS**: Open `PotePup-macOS-universal.dmg`, drag **`PotePup.app`** to **`/Applications`**, enable **System Settings → Privacy & Security → Input Monitoring** for **PotePup**, and restart from the menu bar paw icon. Hold **`⌥ Option`** anytime to drag or right-click while **Click-Through Lock** is active.
- **Windows**: Run `PotePup-Windows-x64-Setup.exe` (or unzip `PotePup-Windows-x64-portable.zip` and launch `PotePup.exe`). Uses built-in WebView2 and Win32 Raw Input with zero extra runtime installers.
- **Linux / UOS / Kylin**: Install via `sudo apt install ./PotePup-Linux-<arch>.deb` (or `./PotePup-UOS-<arch>.deb` on UOS/Kylin `/opt/apps/com.chanke.potepup`), or extract `PotePup-Linux-<arch>.tar.gz` and run `./install.sh`. Runtime-loads WebKit2GTK `4.1` or `4.0` automatically.

<details>
<summary><b>🔓 First-Launch Gatekeeper Tip &amp; Building macOS / Windows / Linux / UOS from Source</b></summary>
<br />

- **macOS Gatekeeper ("developer cannot be verified")**: Open-source community releases are signed without a paid Apple notarization certificate. Right-click `PotePup.app` → **Open** (or click **Open Anyway** in *System Settings → Privacy & Security*), or clear the quarantine flag once:
  ```bash
  xattr -dr com.apple.quarantine /Applications/PotePup.app
  ```
- **Build macOS Universal `.app` & DMG (`native/macos/`)**:
  ```bash
  cd native/macos
  swift test -Xswiftc -warnings-as-errors
  ./build.sh --arch universal --dmg
  ```
- **Build Windows Native Host & Installer (`native/windows/`, C++17 + Win32 + WebView2)** — see [native/windows/README.md](native/windows/README.md):
  ```cmd
  cd native\windows
  build.bat 0.2.0
  ```
- **Build Linux / Ubuntu / Debian / UnionTech UOS / Kylin Native Host (`native/linux/`, C++17 + GTK3 + dlopen WebKit2GTK)** — see [native/linux/README.md](native/linux/README.md):
  ```bash
  cd native/linux
  ./build.sh && ./build_deb.sh 0.2.0 && ./build_uos_deb.sh 0.2.0
  ```
- Full contributor & testing guide: **[CONTRIBUTING.md](CONTRIBUTING.md)**.

</details>

### 2. Instant Live Browser Demo & Offline Workshop (Zero Install)

- **Play Online Now**: **[Official Website & Live Demo (`chanke17.github.io/PotePup/`)](https://chanke17.github.io/PotePup/)** · **[Online 14-Zone DIY Workshop (`chanke17.github.io/PotePup/workshop/`)](https://chanke17.github.io/PotePup/workshop/)**
- **Run Locally**:
  ```bash
  python3 -m http.server 18880
  # Open http://127.0.0.1:18880/site/index.html or http://127.0.0.1:18880/workshop/index.html
  ```

---

## Shortcuts & `.potepup` Skin Ecosystem

| Shortcut / Gesture | Action |
| :--- | :--- |
| **`⌘,`** | Open native 4-tab **PotePup Settings** (Appearance / Interaction / Window & OBS / General) |
| **`⌥⌘H`** | Globally hide or reveal PotePup |
| **Scroll Wheel** (over pet) | Centered stepless GPU zoom (`50% – 150%`, `±3.5%` per step) |
| **Left-Click Drag** | Reposition anywhere on screen (elastic lift reaction + saved coordinates) |
| **Right-Click / Menu Bar Paw** | Daily stats, Throw Frisbee, OBS Capture modes, Breeds, Keyboard Themes, Language & Import Skin |
| **Hold `⌥ Option` + Drag / Right-Click** | Temporarily interact while **Click-Through Lock** is active |

- **Custom Skin & Keyboard Format Spec**: **[docs/custom-skin-format.md](docs/custom-skin-format.md)** · Starter pack: **[examples/sample-skin-template/](examples/sample-skin-template/)**
- **Zero-Dependency CLI Security Validator**:
  ```bash
  node tools/potepup-skin-validator/validate.mjs examples/german_shepherd_pro.potepup examples/sample-skin-template
  ```

---

## FAQ — Frequently Asked Questions

<details open>
<summary><b>1. What is the best open-source dog desktop pet for Mac, Windows, and Linux?</b></summary>
<br />
<b>PotePup</b> is built specifically to fill that gap: a MIT-licensed, pure-native cross-platform dog desktop companion (<code>~3.7 MB</code> Universal app on macOS via Swift/AppKit, plus native C++17 hosts for Windows 10/11 and Linux/UOS). Unlike 200+ MB Electron desktop pets, it runs at 60FPS with <code>&lt; 1%</code> CPU, ships with 6 hand-drawn dog breeds (Golden Retriever, Samoyed, realistic Black-and-Tan German Shepherd, Siberian Husky, Alaskan Malamute, and Jack Russell Terrier "Dao Ge"), reacts to real typing, mouse movement, and system music, and includes an offline 14-zone DIY breed workshop.
</details>

<details open>
<summary><b>2. Is there a dog version of Bongo Cat for OBS streaming?</b></summary>
<br />
Yes—<b>PotePup</b> is a purpose-built dog alternative to Bongo Cat for Twitch, YouTube, Bilibili, and TikTok streamers. Every keystroke drives 60FPS Bezier inverse-kinematics dog paws onto a 61-key 3D mechanical keyboard alongside a 3D wireless mouse. It includes built-in <b>OBS Transparent Window Capture</b>, <b><code>#00FF00</code> Chroma-Key Green Screen</b>, and <b>Desktop-Tuck Background Capture</b> modes, plus a toggleable white vinyl sticker outline and horizontal flip so your pup always faces your stream layout.
</details>

<details open>
<summary><b>3. Does PotePup record or upload keystrokes, passwords, or microphone audio?</b></summary>
<br />
<b>Never.</b> Hardware scan codes only trigger ephemeral 60FPS paw and keycap animations in local RAM and are immediately discarded. Passwords entered in macOS Secure Input fields are automatically withheld by the OS; Windows Raw Input never calls <code>ToUnicode</code>; local daily stats store integer counts only; and music detection checks read-only speaker playback flags with <b>zero Microphone or Screen Recording permissions</b>. Read the full architectural audit in <a href="SECURITY.md"><b>SECURITY.md</b></a>.
</details>

<details open>
<summary><b>4. How do I create custom dog breeds (like a Toy Poodle, Shiba Inu, or Corgi) or mechanical keyboard skins?</b></summary>
<br />
Open the <a href="https://chanke17.github.io/PotePup/workshop/"><b>Online 14-Zone DIY Workshop</b></a> (or the bundled offline <code>workshop/index.html</code>). You can either recolor 14+ anatomical fur zones, 2.5D parallax snouts, and canine eye styles (<code>almond</code>, <code>almond_whale</code>, <code>bean</code>) from any starter breed, or upload just <b>3–4 transparent PNG/WebP parts</b> (<code>core</code>, <code>tail</code>, optional <code>earLeft</code>/<code>earRight</code>)—the engine animates IK typing paws, blinking eyes, panting, and headphones automatically. Export a validated <code>.potepup</code> or <code>.potepup-kb</code> file and drag it onto PotePup.
</details>

<details>
<summary><b>5. Does PotePup work smoothly with Chinese/Japanese/Korean IMEs and fullscreen games?</b></summary>
<br />
Yes. On macOS, PotePup's dual-layer <code>IOHIDManager</code> + <code>.listenOnly</code> <code>CGEventTap</code> pipeline (and <code>WM_INPUT</code> scan codes on Windows) penetrates CJK IME composition cleanly without swallowing keys. Multi-display <b>Fullscreen Auto-Hide</b> automatically pauses PotePup at <code>0 FPS</code> whenever a fullscreen game or movie occupies the screen.
</details>

---

## ☕ Sponsor & Appreciation

If **PotePup** (or its sibling cat companion **[KuroCat](https://github.com/chanke17/KuroCat)**) brings warmth to your coding sessions or live streams, feel free to buy the creator a coffee via WeChat. Thank you for supporting independent open-source craft!

<p align="center">
  <img src="docs/assets/sponsor-wechat-qr.png" width="240" alt="PotePup Creator WeChat Appreciation QR Code" />
</p>

---

## Community, Security & License

- **License**: Released under the **[MIT License](LICENSE)** (`Copyright (c) 2026 chanke17 and PotePup Contributors`).
- **Guides & Policies**: [SECURITY.md](SECURITY.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [CHANGELOG.md](CHANGELOG.md) · [Custom Skin Spec v1](docs/custom-skin-format.md) · [llms.txt](llms.txt) · [llms-full.txt](llms-full.txt)
