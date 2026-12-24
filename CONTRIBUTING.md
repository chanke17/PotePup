# Contributing to PotePup · 贡献指南

Thank you for helping make **PotePup** the cozies, lightest, and most expressive open-source dog desktop companion across macOS, Windows, Linux, and the web!

Contributions of all kinds—bug fixes, native host optimizations, custom `.potepup` dog skins, `.potepup-kb` mechanical keyboard themes, translations (`zh-Hans`, `en`, `ru`), and documentation improvements—are warmly welcome.

---

## 1. Core Project Invariants · 核心设计红线

Before submitting a Pull Request, please ensure your changes uphold PotePup's four architectural pillars:

1. **100% Local Privacy & Zero Telemetry**: Never log typed characters, window titles, or audio samples; never add analytics beacons or unrequested network calls (see [SECURITY.md](SECURITY.md)).
2. **Ultra-Lightweight Pure-Native Footprint**: Zero Electron / bundled Chromium. Keep the Universal macOS `PotePup.app` (`arm64 + x86_64`) lean (`<= 3.6 MB`).
3. **100% Original Artwork & Clean Licensing**: Only submit artwork, sprites, icons, or `.potepup` skin packs that you created yourself or that carry compatible open-source MIT rights. Never copy third-party commercial stock vectors or watermarked assets.
4. **60FPS Layering & Zero External Runtime Dependencies**: Keep `.pet-dog-wrap` (`z-index: 2`) strictly above `#pet-peripherals` (`z-index: 1`) so both dynamic IK front paws always land cleanly on top of sinking 3D keycaps and the 3D mouse, and keep `app/renderer/` + `workshop/` 100% offline-capable.

---

## 2. Repository Layout · 目录结构速览

```text
PotePup/
├── app/renderer/                  # 60FPS WebGL + vector 2.5D renderer (shared across macOS/Win/Linux & Web)
├── workshop/                      # 100% offline 14-zone watercolor & 2.5D snout DIY Skin + Keyboard Workshop
├── native/
│   ├── macos/                     # Swift + AppKit Universal host (arm64 + x86_64), CoreAudio, OBS & XCTests
│   ├── windows/                   # C++17 (Win32 + WebView2 + Raw Input + WASAPI) native host & CMake tests
│   └── linux/                     # C++17 (GTK3 + WebKit2GTK + X11/Wayland + PipeWire) native host & CMake tests
├── tools/potepup-skin-validator/  # Zero-dependency .potepup / .potepup-kb security validator & Node test suite
├── examples/                      # Validated .potepup breed packs & sample-skin-template starter files
├── scripts/                       # Automated verification & Playwright E2E test suites (verify_workshop.mjs, etc.)
├── site/                          # Official website & embedded interactive browser demo (GitHub Pages)
└── docs/                          # Skin format v1 specification, architecture diagrams & visual assets
```

> **Renderer Sync Note**: When modifying files inside `app/renderer/`, keep `native/macos/Resources/renderer/` synchronized (`native/macos/build.sh` packages from the synced renderer resources).

---

## 3. Building & Testing by Platform · 各平台编译与测试

### Web Renderer & Offline DIY Workshop (Zero Build)

```bash
# Serve the repository root on a high local port (so /app/renderer/, /workshop/, and /site/ resolve together)
python3 -m http.server 18880
# Live Pet Stage:  http://127.0.0.1:18880/app/renderer/index.html
# DIY Workshop:    http://127.0.0.1:18880/workshop/index.html
# Official Site:   http://127.0.0.1:18880/site/index.html
```

### macOS (`SwiftPM + AppKit`, macOS 12 Monterey+)

Requires Xcode Command Line Tools (`xcode-select --install`) and Swift 5.9+:

```bash
cd native/macos

# 1. Run all PotePupCore unit tests with warnings-as-errors
swift test -Xswiftc -warnings-as-errors

# 2. Fast local single-arch debug/release iteration
chmod +x build.sh package_dmg.sh
./build.sh --arch arm64

# 3. Full Universal (arm64 + x86_64) .app + distributable DMG build
./build.sh --arch universal --dmg
```

### Windows (`C++17 + Win32 + WebView2`, Windows 10/11 x64)

Requires Visual Studio 2022 Build Tools (C++ workload) and CMake `>= 3.20` (`build.ps1` fetches the official WebView2 NuGet SDK automatically):

```powershell
cd native\windows
.\build.ps1 -BuildType Release -CreateZip
.\dist\PotePup-Windows-x64\PotePup.exe
```

You can also run the cross-platform pure C++17 core logic unit tests (`potepup_win_core_tests`) on Windows, macOS, or Linux:

```bash
cmake -S native/windows -B native/windows/build-tests -DPOTEPUP_BUILD_TESTS=ON
cmake --build native/windows/build-tests
ctest --test-dir native/windows/build-tests --output-on-failure
```

### Linux & UOS / Kylin (`C++17 + GTK3 + WebKit2GTK + X11`)

Install development headers on Ubuntu 22.04/24.04 or Debian 12+:

```bash
sudo apt-get update
sudo apt-get install -y build-essential cmake ninja-build pkg-config \
  libgtk-3-dev libwebkit2gtk-4.1-dev libcairo2-dev \
  libx11-dev libxi-dev libxtst-dev \
  libayatana-appindicator3-dev pulseaudio-utils
```

*(On Debian 10/11, Deepin, UOS, or Kylin, substitute `libwebkit2gtk-4.0-dev` and `libappindicator3-dev`.)*

Build the native executable, run C++17 unit tests, and optionally package a `.deb`:

```bash
# Run pure C++17 core unit tests (works headless on Linux, macOS, and CI)
cmake -S native/linux -B native/linux/build-tests -DPOTEPUP_BUILD_TESTS=ON
cmake --build native/linux/build-tests
ctest --test-dir native/linux/build-tests --output-on-failure

# Build full native Linux GUI host & .deb package
cd native/linux
./build.sh
./package_deb.sh 0.1.0
```

---

## 4. Validating `.potepup` / `.potepup-kb` Packs & Workshop E2E · 皮肤包校验与工坊验证

### Validate Custom Skins & Keyboard Themes (Node.js 20+, Zero `npm install`)

Read the full specification in **[docs/custom-skin-format.md](docs/custom-skin-format.md)** before crafting or modifying custom packs. Run the zero-dependency security and schema validator:

```bash
# 1. Run the 21+ validator & offline loader unit tests
node --test tools/potepup-skin-validator/validate.test.mjs

# 2. Validate .potepup ZIP archives, unpacked template directories, and .potepup-kb / JSON keyboard themes
node tools/potepup-skin-validator/validate.mjs \
  examples/*.potepup \
  examples/sample-skin-template \
  examples/sample-skin-template/*-kb.json

# 3. Validate your own custom pack (use --json for structured CI diagnostics)
node tools/potepup-skin-validator/validate.mjs path/to/my_pup.potepup
```

### Run the Offline DIY Workshop E2E Suite

Whenever editing `workshop/*`, `diyZones`, or custom skin export/import logic, run the automated Playwright E2E suite (verifies bundle size budgets, `file://` + `http://` offline boot, 14-zone ink-preserving recoloring, 2.5D snout handles, validator pass, and round-trip `.potepup` re-import):

```bash
node scripts/verify_workshop.mjs
```

---

## 5. Pull Request Checklist · 提交检查清单

- [ ] `node --test tools/potepup-skin-validator/validate.test.mjs` passes with 0 failures.
- [ ] `node tools/potepup-skin-validator/validate.mjs examples/*.potepup examples/sample-skin-template examples/sample-skin-template/*-kb.json` passes `[PASS]`.
- [ ] Platform unit tests pass (`swift test` on macOS; `ctest` for `native/linux` and `native/windows` core logic).
- [ ] `node scripts/verify_workshop.mjs` passes if `workshop/` or skin loading was touched.
- [ ] Zero hardcoded local user paths, zero external runtime CDNs in `app/renderer/` or `workshop/`, and 100% original MIT-compatible assets.

By contributing to PotePup, you agree that your contributions will be licensed under the **[MIT License](LICENSE)**.
