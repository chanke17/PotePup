# PotePup for Windows (C++17 + Win32 + WebView2)

原生 Windows 10 / 11 (x64) 轻量透明桌宠宿主壳，完整复用仓库根目录 `app/renderer/`（5 只原创萌犬、听歌自动戴耳机、键盘主题与 RGB、配饰、扔飞盘互动、眼锚点视线追踪与无级缩放），完整对齐 `window.PotePupBridge` 契约。

## 核心架构特性

- **无边框透明置顶窗 + 零闪烁固定 `1.5×` 包络缩放**：`WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_TOOLWINDOW` + DWM 透明玻璃扩展 + WebView2 `DefaultBackgroundColor = {0,0,0,0}`；滚轮无级缩放（`50% ~ 150%`）通过 GPU `setScale(scale, visualRatio)` 实现，不重建表面。
- **智能鼠标穿透 + `Alt` 临时拖拽**：外圈透明边距自动穿透；开启「锁定鼠标穿透」后按住 `Alt` 悬停桌宠可随时拖拽或滚轮缩放；桌面小飞盘区域点击自动透传至渲染器。
- **OBS 直播绿幕捕获模式**：开启后切换为不透明 `#00FF00` 绿幕并移除 `WS_EX_TOOLWINDOW`，方便 OBS「窗口捕获」直接识别抠像。
- **纯本地内存全局键鼠监听（`WM_INPUT` Raw Input）**：直接读取硬件扫描码（`MakeCode` + `RI_KEY_E0`/`E1`）映射至标准 W3C `KeyboardEvent.code`，完整穿透中文输入法组词态；**绝不调用 `ToUnicode`、绝不读取文本、绝不落盘、绝不联网**。鼠标追踪按 `(0.56, 0.28)` 眼锚点归一化至 `[-1, +1]`，支持活跃 60Hz / 空闲 15Hz 自适应节流与帧合并。
- **WASAPI 听歌自动戴耳机**：后台只读轮询默认播放设备 `IAudioMeterInformation` / `IAudioSessionManager2` 峰值，经 **1.5s 防抖**后自动戴上电竞耳机；零麦克风录音、零隐私权限弹窗。
- **系统托盘与配置持久化**：配置保存至 `%APPDATA%\PotePup\config.json`；开机自启写入当前用户 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`。

---

## 环境准备（Windows 10 / 11 x64）

1. **安装 Visual Studio 2022 Build Tools（含 C++ 桌面开发工具集）**：
   - 下载 [Visual Studio Build Tools](https://visualstudio.microsoft.com/downloads/) 或通过 winget 安装：
     ```powershell
     winget install Microsoft.VisualStudio.2022.BuildTools --override "--quiet --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
     ```
2. **安装 CMake (>= 3.20)**：
   ```powershell
   winget install Kitware.CMake
   ```
3. **WebView2 Runtime**：
   - Windows 11 已系统预装；Windows 10 若缺少可安装 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)。
   - **WebView2 SDK 头文件与静态库**由 `build.ps1` 自动从 NuGet 下载解压到 `native/windows/third_party/webview2/`，无需手动配置。

---

## 一键构建与运行

在 PowerShell（推荐 Developer PowerShell for VS 2022）中执行：

```powershell
cd native\windows
.\build.ps1
```

如需同时打包可分发 ZIP：

```powershell
.\build.ps1 -CreateZip
```

构建产物位于：
- `native\windows\dist\PotePup-Windows-x64\PotePup.exe`
- `native\windows\dist\PotePup-Windows-x64\renderer\`（来自 `app/renderer/`）

运行：
```powershell
.\dist\PotePup-Windows-x64\PotePup.exe
```

## 跨平台纯 C++17 核心逻辑单元测试

不依赖 Win32 API 的纯逻辑单测（键码映射、眼锚点坐标归一、1.5s 音频防抖、配置 JSON 序列化与解析、Bridge 脚本生成）可在 macOS / Linux / Windows 上直接编译运行：

```bash
clang++ -std=c++17 -Wall -Wextra -Werror -Inative/windows/src \
  native/windows/tests/core_logic_test.cpp \
  native/windows/src/config.cpp \
  native/windows/src/bridge.cpp \
  -o /tmp/potepup_win_tests && /tmp/potepup_win_tests
```
