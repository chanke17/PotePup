# PotePup macOS Native Host (`native/macos`)

纯原生 **Swift 5 + AppKit (`NSPanel`) + 系统 `WKWebView`** 透明桌面浮窗桌宠底座，零 Electron、零第三方重型依赖，严格对齐冻结契约 `docs/v1-original-breeds-native-spec.md`（v1.0）。

## 目录结构

```text
native/macos/
├── Package.swift                             # SwiftPM 工程定义（PotePupCore + PotePup + PotePupCoreTests）
├── build.sh                                  # 一键 Release 构建、版权隔离扫描、体积断言与 PotePup.app 打包
├── Resources/
│   └── Info.plist                            # LSUIElement=true、辅助功能与输入监控说明
├── Sources/
│   ├── PotePupCore/                          # 纯逻辑核心库（可独立 swift test）
│   │   ├── PotePupConfig.swift               # 犬种、360×315 比例缩放挡位、UserDefaults 键与 WebMouseButton
│   │   ├── KeyCodeMapper.swift               # macOS 虚拟键码 -> W3C KeyboardEvent.code 与左右修饰键解析
│   │   ├── CoordinateNormalizer.swift        # 视野中心 (0.56, 0.28) [-1, +1] 坐标投影、智能命中区与多屏边界校验
│   │   ├── MouseMoveThrottler.swift          # 60Hz 活跃 / 15Hz 空闲降频、0.002 死区过滤与 >=75ms 长按 repeat 限流
│   │   ├── RendererLocator.swift             # 渲染层优先级发现（含自动追加 ?native=1）
│   │   └── BridgeScriptBuilder.swift         # window.PotePupBridge 安全 JS 桥接脚本构造
│   └── PotePup/                              # macOS 原生宿主应用
│       ├── main.swift                        # 入口与命令行参数解析
│       ├── LaunchOptions.swift               # 支持 --renderer、--no-permission-prompt、--smoke-test
│       ├── PreferencesStore.swift            # PotePup.* UserDefaults 持久化
│       ├── LaunchAtLoginManager.swift        # macOS 13+ SMAppService.mainApp（开发签名安全降级 LaunchAgent）
│       ├── GlobalInputMonitor.swift          # CGEventTap 全局监听、0.2s 卡键校对、锁屏暂停与 1.5s 权限热恢复
│       ├── PetOverlayPanel.swift             # 透明无边框浮窗、智能边缘穿透、穿透锁定 + Option 拖拽、滚轮居中缩放
│       ├── BridgeController.swift            # WKWebView 加载、potepup ready 握手与桥接派发
│       ├── FallbackRendererHTML.swift        # 内置透明回退测试页（自动发送 ready 并实时回显桥接事件）
│       ├── StatusBarController.swift         # NSStatusItem 常驻菜单栏控制
│       └── AppDelegate.swift                 # 生命周期、模块装配、权限引导与自动化冒烟退出
└── Tests/
    └── PotePupCoreTests/
        └── PotePupCoreTests.swift            # 核心逻辑单元测试
```

## 构建、测试与运行

```bash
cd native/macos

# 1. 运行单元测试
swift test

# 2. 一键 Release 编译 + 版权隔离扫描 + 稳定签名 + 体积红线检查 + 组装 dist/PotePup.app
chmod +x build.sh
./build.sh
# 注：
# - 签名身份自动探测优先级：POTEPUP_CODESIGN_IDENTITY（或 POTEPUP_SIGN_IDENTITY）
#   -> Developer ID Application -> 自签名 "PotePup Code Signing" -> Apple Development -> ad-hoc (-)
# - 如本机无任何可用代码签名证书，可运行一次 ./scripts/create-macos-signing-cert.sh 生成 20 年期固定证书
# - 可传 --install 原子覆写 /Applications/PotePup.app（保持安装路径与签名稳定，更新不丢权限）
# - 可传 --dmg 同步打包拖拽式 DMG

# 3. 启动打包产物（建议安装至 /Applications/PotePup.app 固定路径运行）
open dist/PotePup.app

# 4. 自动化无弹窗冷启动冒烟测试（运行 2.5s 后输出状态并干净退出）
./dist/PotePup.app/Contents/MacOS/PotePup --no-permission-prompt --smoke-test 2.5

# 5. 指定外部渲染页调试
./dist/PotePup.app/Contents/MacOS/PotePup --renderer /path/to/app/renderer/index.html
```

## 权限模型（仅需单一「输入监控」权限）

- **唯一必选权限**：**系统设置 → 隐私与安全性 → 输入监控（Input Monitoring）**。
  - 同时驱动 **Layer 1 `IOHIDManager`**（内核 USB HID 扫描码，完整穿透中文输入法组词态）与 **Layer 2 `.listenOnly` `CGEventTap`**（全局鼠标移动、点击、滚轮与键盘兜底）。
- **无需再开「辅助功能（Accessibility）」**：PotePup 不修改或拦截系统事件，也不使用 `AXUIElement`，不再向用户索要或弹窗请求辅助功能权限（仅保留被动只读兼容，若用户曾手动授过辅助功能，仍可降级运行 `CGEventTap` 并提示改开输入监控）。
- **更新不丢权限要点**：始终使用同一稳定签名证书（检查 `codesign -dr -` 绑定 `identifier "com.chanke.potepup"` + 证书身份，而非 ad-hoc `cdhash`），并固定覆写安装到 `/Applications/PotePup.app`。

## 渲染层加载优先级

1. 启动参数 `--renderer <path>` 或环境变量 `POTEPUP_RENDERER_PATH`
2. 打包内置 `PotePup.app/Contents/Resources/renderer/index.html?native=1`
3. 仓库相对路径 `app/renderer/index.html?native=1`（自动向上探测仓库根目录）
4. 内置极简透明 HTML/JS 回退页（实时展示犬种、穿透/拖拽状态、权限状态与 `window.PotePupBridge` 信号）

## 桥接契约摘要（`window.PotePupBridge`）

- **前端 → 宿主握手**：渲染层就绪后调用 `window.webkit?.messageHandlers?.potepup?.postMessage({ type: "ready", version: "1.0", breeds: ["golden", "samoyed", "husky", "malamute"] })`，宿主收到后立即下发持久化的 `setBreed(...)` 与 `setOptions(...)`。
- **宿主 → 前端调用**：
  - `onKeyDown(code, label)` / `onKeyUp(code)`（W3C `KeyboardEvent.code`，长按 repeat `>= 75ms` 节流）
  - `onMouseMove(nx, ny)`（相对桌宠眼位 `(0.56, 0.28)` 的 `[-1.0, +1.0]` 坐标，活跃 60Hz / 空闲 3s 降频 15Hz，`< 0.002` 死区跳过）
  - `onMouseDown(button)` / `onMouseUp(button)`（`'left' | 'right' | 'middle'`）
  - `setBreed(breedId)`（`'golden' | 'samoyed' | 'husky' | 'malamute'`）
  - `setOptions({ showBubbles, scale, clickThrough, idleAutoPant, showPeripherals, soundEnabled, reducedMotion, paused })`
