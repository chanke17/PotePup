# Changelog

All notable changes to **PotePup** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-12-24

**4-Tab Native Settings UI, Streamlined Tray Menus, Songti Website Typography & Full 4-Platform 10-Package Native Installers** / 全新四标签设置界面、精简托盘菜单、宋体官网排版与全平台 10 份原生安装包发布。

### Added & Changed
- **4-Tab Native Settings & Streamlined Daily Tray Menu (macOS / Windows / Linux / UOS / Web)**: Redesigned native settings panels into 4 clean grouped tabs (**Appearance**, **Interaction**, **Window & OBS**, **General**) with live sync and streamlined 9-item daily tray menus across macOS (`540×470` AppKit), Windows (Win32), Linux/UOS (GTK3), and the Web stage floating pill + 4-tab modal.
- **Full 4-Platform Native Installer Pipeline (`.github/workflows/release.yml`)**: Automated builds for all 10 native installers + `SHA256SUMS.txt`:
  - **macOS Universal (`arm64 + x86_64`)**: `PotePup-macOS-universal.dmg` & `PotePup-macOS-universal.zip`
  - **Windows x64**: `PotePup-Windows-x64-Setup.exe` (Inno Setup 6 bilingual installer) & `PotePup-Windows-x64-portable.zip`
  - **Linux (`amd64` / `arm64`, Debian Buster glibc 2.28 + runtime `dlopen` WebKit2GTK `4.1 → 4.0`)**: `PotePup-Linux-amd64.deb`, `PotePup-Linux-arm64.deb`, `PotePup-Linux-x86_64.tar.gz`, `PotePup-Linux-arm64.tar.gz`
  - **UnionTech UOS / Kylin OS (`/opt/apps/com.chanke.potepup`)**: `PotePup-UOS-amd64.deb` & `PotePup-UOS-arm64.deb`
- **Website Editorial Typography**: Self-hosted Noto Serif SC variable font for crisp Chinese Songti editorial display typography.

## [0.1.0] - 2026-12-24

**PotePup** 首个公开开源发布版本 / Initial public open-source release.

### Added

#### 6 款 100% 原创手绘 2.5D 桌宠犬种与拟真犬科眼神引擎 · Six Original 2.5D Breeds & Canine Almond Eye Engine
- 内置 **金毛（Golden Retriever）**、**萨摩耶（Samoyed）**、**正宗黑背铁包金德牧（Black-and-Tan German Shepherd, `shepherd`）**、**哈士奇（Siberian Husky）**、**阿拉斯加（Alaskan Malamute）** 与 **杰克罗素梗·刀哥（Jack Russell Terrier）** 共 6 款完全原创手绘的 4 分件伪 3D 萌犬。
- 新增 **拟真犬科圆润杏仁眼引擎（`eyeStyle: 'almond'`）**：深栗琥珀虹膜高填充（`96%` 眼裂饱满覆盖，零露白斜视）、3/4 鼻梁透视远近双瞳平行视线对齐与灵动双高光；为 **杰克罗素梗·刀哥** 定制「头先转、眼珠滞后露半月眼白」微表情。

#### 14 分区水彩 DIY 皮肤与机械键盘离线工坊 · 14-Zone DIY Skin & Mechanical Keyboard Workshop
- 新增纯离线 **14 分区 DIY 皮肤与机械键盘工坊（`workshop/`）**：支持 `diyZones` 保留原画手绘线稿的水彩分区分色（额顶、脸颊、2.5D 视差口套、四眼豆眉、腮红、左右异色瞳、耳外/耳内、背鞍、胸毛、前后腿、动态爪套、尾根/尾尖）、416×416 骨骼锚点可视化校准，以及一键导出 `.potepup` / `.potepup-kb` 离线包。
- 提供零依赖安全校验器（`tools/potepup-skin-validator/`）、离线皮肤加载器（`app/renderer/js/skin_pack_loader.js`）以及官方示例皮肤包（`examples/german_shepherd_pro.potepup`、`examples/sample-skin-template/`）。

#### 61 键 3D 立体机械键盘、键鼠互动与音效 · 61-Key 3D Mechanical Keyboard, Peripherals & Switch Synth
- 配备 **1.44× 3/4 立体 61 键 ANSI 机械键盘** 与 3D 无线小鼠，贝塞尔反向运动学（IK）前爪实时落键与移鼠（前爪严格位于键帽上方 `z-index: 2 > 1`），支持 **4 套键盘配色 + 呼吸/彩虹键缝 RGB 背光 + 5 档 WebAudio 实时合成机械轴音效**。
- macOS 采用 **`IOHIDManager` + `CGEventTap (.listenOnly)` 单一「输入监控」权限双层去重引擎**，搭配 Carbon `UCKeyTranslate` 动态键盘布局译码、按键立体气泡与 `LMB/RMB/MMB` 鼠标气泡；支持摸头眯眼、拎起弹性反应、全屏桌面丢飞盘巡回、闲置打哈欠趴睡与纯本地每日击键/KPM 统计。

#### CoreAudio 听歌自动戴电竞耳机与 OBS 直播模式 · Auto Gaming Headset & OBS Streamer Mode
- 基于 **macOS CoreAudio**（以及 Win32 WASAPI / Linux PipeWire-PulseAudio）的 `1.5s` 防抖音频活跃监测，放歌自动佩戴逐犬种眼轴校准的头戴式电竞耳机并伴随轻点头律动。
- 支持 **OBS 直播捕获模式**（透明窗口捕获、`#00FF00` 绿幕抠像、桌面隐藏后台捕获与白色贴纸外描边）、`⌥⌘H` 全局隐藏/唤回与多屏全屏应用自动隐藏（零屏幕录制权限）。

#### 跨平台纯原生极简底座、安全自更新与官网在线试玩 · Pure-Native Hosts, Updater & Live Web Demo
- **macOS Universal（`arm64 + x86_64`）** 纯 Swift + AppKit 原生打包体积严格控制在 **`<= 3.60 MB`**（零 Electron），支持简体中文 / English / Русский 三语原生设置界面、锁屏 `0 FPS` 休眠省电、100% 本地零联网隐私保护，以及双重校验（SHA-256 + Designated Requirement）安全自更新。
- 提供 **Windows（C++17 + Win32 + WebView2 + Raw Input + WASAPI）** 与 **Linux（C++17 + GTK3 + WebKit2GTK + X11/Wayland）** 原生宿主源码底座与 C++17 单元测试套件，以及支持 1:1 桌面同款实时试玩的官方网站（`site/`）与双语文档（[README.md](README.md) / [README.zh-CN.md](README.zh-CN.md)）。

[0.2.0]: https://github.com/chanke17/PotePup/releases/tag/v0.2.0
[0.1.0]: https://github.com/chanke17/PotePup/releases/tag/v0.1.0
