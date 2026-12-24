# Security & Privacy Policy · 安全与隐私声明

**PotePup** is engineered from the ground up as a **100% local, zero-telemetry, zero-keylogging** native desktop companion. Because a keystroke-reactive desktop pet observes hardware input timing to animate paws on a virtual 3D keyboard, security and privacy are non-negotiable architectural invariants.

---

## Supported Versions

| Version | Status | Notes |
| :--- | :--- | :--- |
| **`0.1.x` / `main`** | **Supported** | Active security, validator, and native host updates |
| `< 0.1.0` | Unsupported | Pre-release development snapshots |

---

## Architectural Privacy Guarantees (Zero Keylogging & Zero Telemetry)

### 1. Transient In-Memory Animation Only — Never a Keylogger
- **No Text, Character, or Password Recording**: Hardware keyboard and mouse events are processed exclusively in volatile local RAM to drive **60FPS** Bezier inverse-kinematics (IK) paw strikes, keycap depression animations, and gaze tracking, then immediately discarded.
- **Passwords & Secure Input Respected**:
  - **macOS (`Swift + AppKit`)**: Uses a single **Input Monitoring** permission (`IOHIDManager` USB HID usage codes + `.listenOnly` `CGEventTap` deduplication). When macOS **Secure Event Input** (`IsSecureEventInputEnabled()`) is active (e.g., password prompts, `sudo`, Keychain, 1Password, browser password fields), the operating system automatically withholds key events at the WindowServer/HID boundary.
  - **Windows (`C++17 + Win32 + WebView2`)**: Reads low-level `WM_INPUT` Raw Input hardware scan codes (`MakeCode` + `RI_KEY_E0`/`E1`) mapped to standard W3C `KeyboardEvent.code`. It **never** calls `ToUnicode` or `ToAscii`, and never inspects IME text buffers.
  - **Linux (`C++17 + GTK3 + WebKit2GTK`)**: Reads physical X11 keycode states (`XRecord` / `XQueryKeymap`) mapped to W3C `KeyboardEvent.code` (with graceful local-window fallback on pure Wayland) and never inspects text streams or clipboard contents.
- **Integer-Only Local Statistics**: Daily activity stats stored locally on your machine record **aggregate integer counters only** (today's keystroke count, current/peak KPM, and head-pat count). Typed characters, words, URLs, clipboard data, and active window titles are **never** stored on disk.

### 2. Read-Only Audio Activity Detection — Zero Microphone Access
- To automatically equip the over-ear gaming headset after `1.5s` of music playback, PotePup checks **output audio activity flags only** via macOS **CoreAudio**, Windows **WASAPI** (`IAudioMeterInformation` read-only peak state), or Linux **PipeWire / PulseAudio** sink-input state.
- PotePup **never** requests Microphone permission, never opens audio capture devices, and never records or transmits audio streams.

### 3. Zero Screen Recording Permission
- Multi-display **Fullscreen Auto-Hide** inspects read-only window frame geometry bounds (`CGWindowListCopyWindowInfo` bounds metadata only on macOS) to step aside during fullscreen games or movies. It captures **zero screen pixels** and requires **zero Screen Recording permission**.

### 4. Zero Network Telemetry & Cryptographically Verified Updates
- **Zero Analytics / Zero Cloud**: Neither the native desktop hosts (`native/*`) nor the bundled **14-Zone DIY Skin Workshop** (`workshop/*`) contain analytics SDKs, telemetry beacons, remote scripts, or login requirements.
- **Optional Verified Update Checks Only**: The sole network request PotePup can ever make is an optional check against official GitHub Releases (`https://github.com/chanke17/PotePup/releases`). On macOS, `UpdaterController` enforces **both** a 64-character **SHA-256** digest check (`SHA256SUMS.txt`) **and** strict `SecStaticCodeCheckValidity` **Designated Requirement** code-signature verification (`kSecCSCheckAllArchitectures | kSecCSStrictValidate | kSecCSCheckNestedCode`), failing closed if either check does not match.

### 5. Hardened `.potepup` & `.potepup-kb` Custom Pack Sandbox
Custom dog skin packs (`.potepup`) and mechanical keyboard themes (`.potepup-kb`) are **strictly declarative data archives** verified by both the zero-dependency CLI validator (`tools/potepup-skin-validator/validate.mjs`) and runtime loaders before import:
- **Size & ZIP-Bomb Quotas**: Enforces `<= 2 MB` per RGBA PNG/WebP part, `<= 8 MB` total unpacked archive size, and `<= 2048 × 2048 px` image bounds with magic-byte and alpha-channel verification.
- **Zero Script / Zero Network / Zero Traversal**: Automatically blocks `..` path traversal, absolute paths, symlinks, external URLs (`http://`, `https://`, `ftp://`, `file://`, `//`), `<script>`, `javascript:`, `vbscript:`, `data:text/html`, `data:image/svg+xml`, inline DOM event attributes, CSS injection (`url(...)`, `expression(...)`, `var(...)`), and prototype-pollution keys (`__proto__`, `constructor`, `prototype`).

---

## 中文隐私与安全摘要

1. **绝不记录击键明文与密码（零键盘记录器）**：PotePup 仅在本地内存中利用硬件扫描码实时驱动 **60FPS** 双前爪落键、3D 键帽下沉与眼神追踪动画，用完即弃；macOS 系统密码框启用安全输入（Secure Input）时自动静默，Windows 版绝不调用 `ToUnicode`，本地统计仅保存纯整数计数（今日击键数、KPM、摸头次数），绝不记录任何输入字符、密码、剪贴板或窗口标题。
2. **零麦克风与零录屏权限**：听歌 `1.5s` 自动戴电竞耳机仅读取系统扬声器是否有音频流在播放，绝不访问麦克风；全屏自动避让仅比对只读窗口矩形几何边界，零屏幕像素抓取、无需录屏权限。
3. **100% 离线运行与零遥测上报**：无任何统计埋点、广告或云端账号；皮肤工坊完全本地离线运行。可选的 GitHub Releases 更新检查在 macOS 上强制执行 **SHA-256 哈希 + 代码签名 Designated Requirement** 双重校验，任一不符即拒绝安装。
4. **安全沙箱化 `.potepup` / `.potepup-kb` 皮肤包**：纯数据格式，强制校验图像魔数、尺寸与解压配额（单图 `<= 2 MB`、整包 `<= 8 MB`），严禁任何外链、SVG/HTML 脚本、路径穿越、软链接与 CSS/原型链注入。

---

## Reporting a Vulnerability · 漏洞负责任披露

If you discover a security or privacy vulnerability in PotePup (including the native macOS/Windows/Linux hosts, self-updater, renderer bridge, or `.potepup` skin pack validator):

1. **Please do NOT open a public GitHub Issue** before a fix is released.
2. Report it privately via **[GitHub Security Advisories](https://github.com/chanke17/PotePup/security/advisories/new)** with reproduction steps, affected platform/version, and proof-of-concept input (e.g., a crafted `.potepup` manifest if applicable).
3. **Response Timeline**:
   - **Within 48 hours**: Acknowledgment and initial triage.
   - **Within 7 days**: Remediation patch, regression unit test, and coordinated advisory credit.
