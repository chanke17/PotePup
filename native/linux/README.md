# PotePup for Linux (C++17 + GTK3 + WebKit2GTK)

原生 Linux (`x86_64` / `ARM64`) 轻量透明桌宠宿主壳，完整复用 `app/renderer/`（5 只原创萌犬、听歌戴耳机、键盘主题与 RGB、配饰、扔飞盘互动等），兼容 Ubuntu / Debian / Deepin / 统信 UOS / 银河麒麟。

## 核心架构特性

- **RGBA 透明无边框置顶窗 + 固定 `1.5×` 包络零闪烁缩放**：基于 GTK3 RGBA Visual + Cairo `CAIRO_OPERATOR_SOURCE` 透明清空 + WebKit2GTK 透明背景；同时支持 `webkit2gtk-4.1`（Ubuntu 22.04/24.04、Debian 12+）与 `webkit2gtk-4.0`（Debian 10/11、统信 UOS、麒麟）。
- **智能鼠标穿透 + `Alt` 拖拽 + OBS 绿幕模式**：使用 `gdk_window_input_shape_combine_region` 精确裁剪可交互核心区域，外圈透明包络自动穿透；锁定穿透后按住 `Alt` 可临时拖拽；开启 OBS 绿幕模式切换为 `#00FF00` 实窗并恢复任务栏可见以便 OBS 窗口捕获。
- **X11 全局键鼠与 Wayland 优雅降级**：
  - X11 / XWayland 环境下优先使用 `XRecord`（`libxtst`）+ `XQueryPointer`，无 `libxtst` 时自动降级至 `XQueryKeymap` + `XQueryPointer` 轮询，仅读取物理 evdev/X11 键码并映射至 W3C `KeyboardEvent.code`，**绝不读 IME 文本、绝不落盘、绝不联网**。
  - 纯 Wayland 环境下自动检测并优雅降级至本地窗口交互模式，不崩溃并给出清晰日志提示。
- **PipeWire / PulseAudio 听歌自动戴耳机**：后台轮询 `pactl list sink-inputs`（兼容 PipeWire `pipewire-pulse` 与 PulseAudio）并以 `/proc/asound/card*/pcm*p/sub*/status` 播放流作为零进程回退，经 **1.5s 防抖**后自动戴上电竞耳机；零麦克风访问。
- **系统托盘与 XDG 标准集成**：优先 `AppIndicator3`（`ayatana-appindicator3` / `appindicator3`），缺失时自动回退至 `GtkStatusIcon` + 窗口右键菜单；配置持久化至 `~/.config/potepup/config.json`，开机自启使用 `~/.config/autostart/potepup.desktop`。

---

## 依赖安装

### Ubuntu 22.04 / 24.04 / Debian 12+
```bash
sudo apt update
sudo apt install -y build-essential cmake pkg-config \
  libgtk-3-dev libwebkit2gtk-4.1-dev libx11-dev libxtst-dev \
  libayatana-appindicator3-dev pulseaudio-utils
```

### Debian 10/11 / Deepin / 统信 UOS / 银河麒麟
```bash
sudo apt update
sudo apt install -y build-essential cmake pkg-config \
  libgtk-3-dev libwebkit2gtk-4.0-dev libx11-dev libxtst-dev \
  libappindicator3-dev pulseaudio-utils
```

---

## 一键构建与打包 `.deb`

```bash
cd native/linux
./build.sh
```

运行暂存目录产物：
```bash
./dist/potepup-linux/potepup
```

构建 Debian / Ubuntu / Deepin / 统信 UOS / 麒麟安装包：
```bash
./package_deb.sh 0.2.0
# 输出: native/linux/dist/PotePup-v0.2.0-Linux-<arch>.deb
sudo apt install ./dist/PotePup-v0.2.0-Linux-*.deb
```

## 跨平台纯 C++17 核心逻辑单元测试

```bash
clang++ -std=c++17 -Wall -Wextra -Werror -Inative/linux/src \
  native/linux/tests/core_logic_test.cpp \
  native/linux/src/config.cpp \
  native/linux/src/bridge.cpp \
  -o /tmp/potepup_linux_tests && /tmp/potepup_linux_tests
```
