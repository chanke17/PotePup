# macOS 原生增强模块集成波接线指南（#3 / #7 / #8 / #9 + 统计 & 诊断）

本文档说明本次新增的纯原生模块在后续**集成波**中接入 `AppDelegate.swift`、`StatusBarController.swift`、`PreferencesWindowController.swift`、`GlobalInputMonitor.swift`、`PetOverlayPanel.swift`、`AboutWindowController.swift` 与 `build.sh` 的精确调用方式。

---

## 新增模块清单

| 目标 | 文件 | 职责 |
|---|---|---|
| `PotePupCore` | `Sources/PotePupCore/KeyLayoutTranslator.swift` | Carbon `UCKeyTranslate` 纯数据译码、可打印键白名单过滤、字符规范化与安全回退、`MouseClickBubblePolicy` 鼠标点击气泡策略 |
| `PotePupCore` | `Sources/PotePupCore/FullscreenGeometry.swift` | 多屏最大重叠面积全屏几何判定、AppKit→Quartz 坐标换算、`FullscreenAutoHideDebouncer` 去抖器、`ObsCaptureMode`、`PetVisibilityStateMachine` 正交可见性状态机 |
| `PotePupCore` | `Sources/PotePupCore/StatsStore.swift` | 今日击键 / 实时 KPM / 今日峰值 KPM / 摸头数本地统计（按自然日自动滚存）+ `DiagnosticSnapshot` 隐私安全诊断报告生成器 |
| `PotePupCore` | `Sources/PotePupCore/Localization.swift` | `AppLanguage`（`system`/`zh-Hans`/`en`/`ru`）、`L10nKey`、`LocalizationManager` 完整三语字典（100% 键位对齐） |
| `PotePup` | `Sources/PotePup/KeyLayoutProvider.swift` | 主线程 `TISCopyCurrentKeyboardLayoutInputSource` + `kTISNotifySelectedKeyboardInputSourceChanged` 监听 + 锁保护 `Data` 快照，非阻塞译码 `CGKeyCode` |
| `PotePup` | `Sources/PotePup/FullscreenAutoHideController.swift` | 后台 `.utility` 队列只读轮询 `CGWindowListCopyWindowInfo`（不读 `kCGWindowName`，零屏幕录制权限），结合 Workspace/Space 通知实时判定桌宠所在屏是否全屏 |
| `PotePup` | `Sources/PotePup/PetVisibilityController.swift` | 封装 `PetVisibilityStateMachine`、平滑淡入淡出、`ignoresMouseEvents` 维护、全屏提示回调与 `⌥⌘H` 全局唤回快捷键匹配 |
| `PotePup` | `Sources/PotePup/ObsCaptureController.swift` | 普通透明浮窗 ↔ OBS 透明窗口捕获 / `#00FF00` 绿幕模式 ↔ OBS 后台桌面隐藏（`desktopIconWindow - 1`）切换与无损还原 |
| Resources | `Resources/{zh-Hans,en,ru}.lproj/InfoPlist.strings` | 三语单一权限说明（仅 `NSInputMonitoringUsageDescription`） |

---

## 逐文件接线说明

### 1. `GlobalInputMonitor.swift`（#8 动态键盘布局译码 + 鼠标点击气泡透传 + 全局唤回快捷键）

1. 在 `GlobalInputMonitor` 持有 `private let keyLayoutProvider = KeyLayoutProvider()`（或从 `AppDelegate` 注入 `KeyLayoutResolving`）与 `var mouseBubblePolicy = MouseClickBubblePolicy()`：
   - 在 `start()` 中调用 `keyLayoutProvider.start()`，在 `stop()` 中调用 `keyLayoutProvider.stop()`。
   - 新增开关属性 `var dynamicKeyLayoutEnabled: Bool` 同步透传到 `keyLayoutProvider.isEnabled`。
2. 在 HID / CGEventTap / Local 通道构造 `KeyDescriptor` 后、交给 `keyDeduplicator.processKeyDown(...)` 前：
   ```swift
   let resolved = keyLayoutProvider.resolve(rawDescriptor, nativeKeyCode: nativeKeyCode)
   ```
   - 仅普通可打印键会按当前系统布局更新 `label`（例如 Dvorak / Colemak / AZERTY / 俄语 ЙЦУКЕН），`code` 与 `zone` 保持物理标准；功能键（`Space`/`Enter`/`Shift`/`Esc`/`Cmd`/`Arrow`/F 键）原样保留。
3. 新增回调 `var onMouseClickBubble: ((MouseClickBubbleEvent) -> Void)?` 与 `var onGlobalHotkeyCheck: ((UInt16, NSEvent.ModifierFlags) -> Bool)?`：
   - 在 `onMouseDown` 触发处调用 `mouseBubblePolicy.evaluateClick(button: button, at: now, language: LocalizationManager.shared.resolvedLanguage)`，非 `nil` 时回调 `onMouseClickBubble?(event)` 供 `AppDelegate` 透传给渲染器。
   - 在键盘按下且带有修饰键（如 `⌥⌘H`）时，先调用 `onGlobalHotkeyCheck?(keyCode, flags)` 交给 `PetVisibilityController.handlePotentialHotkey(...)`。

---

### 2. `PetOverlayPanel.swift`（#3 可见性恢复 + #7 OBS 还原钩子）

`PetVisibilityController` 和 `ObsCaptureController` 通过 `NSWindow` / `WKWebView` 标准 API 即可控制窗口，集成波只需暴露两个极小的内部方法即可零侵入对接：

```swift
// 在 PetOverlayPanel 中将 refreshMousePassThrough() 提升为 internal（去掉 private）
func syncInteractivePassThroughAfterReveal() {
    refreshMousePassThrough()
}
```

- `PetVisibilityController.onRestoreInteractiveState = { [weak self] in self?.overlayPanel.syncInteractivePassThroughAfterReveal() }`
- `ObsCaptureController.onRestoreNormalWindowBehavior = { [weak self] in self?.overlayPanel.syncInteractivePassThroughAfterReveal() }`
- 若处于全屏飞盘竞技场（`overlayPanel.frisbeeArenaActive == true`），`FullscreenAutoHideController` 仍以 `overlayPanel.visiblePetFrame`（内部已锚定 `savedFrisbeeHomeFrame`）作为桌宠位置参考。

---

### 3. `AppDelegate.swift`（统一组装控制器与统计/诊断）

1. 持有新控制器与存储实例：
   ```swift
   private let statsStore = StatsStore.shared
   private let l10n = LocalizationManager.shared
   private let keyLayoutProvider = KeyLayoutProvider()
   private let fullscreenAutoHideController = FullscreenAutoHideController()
   private let petVisibilityController = PetVisibilityController()
   private let obsCaptureController = ObsCaptureController()
   ```
2. 在 `applicationDidFinishLaunching` 创建 `overlayPanel` 后完成挂载与互连：
   ```swift
   petVisibilityController.attach(window: overlayPanel)
   obsCaptureController.attach(window: overlayPanel, webView: overlayPanel.webView)

   // #3 全屏自动隐藏 <-> 可见性状态机（与手动隐藏正交）
   fullscreenAutoHideController.isEnabled = petVisibilityController.autoHideFullscreenEnabled
   fullscreenAutoHideController.isSuppressedForObsBackgroundCapture = obsCaptureController.isDesktopTuckActive
   fullscreenAutoHideController.petWindowFrameProvider = { [weak self] in
       self?.overlayPanel.visiblePetFrame ?? .zero
   }
   fullscreenAutoHideController.onFullscreenCoverageChanged = { [weak self] covered in
       self?.petVisibilityController.updateFullscreenCovered(covered)
   }
   fullscreenAutoHideController.start()

   // #7 OBS 后台隐藏桌面 <-> 抑制全屏自动隐藏 & 可见性状态同步
   obsCaptureController.onDesktopTuckStateChanged = { [weak self] tucked in
       self?.fullscreenAutoHideController.isSuppressedForObsBackgroundCapture = tucked
       self?.petVisibilityController.setObsDesktopTuckActive(tucked)
   }
   obsCaptureController.onBackgroundCSSHexChanged = { [weak self] hex in
       // 可选：同步给 renderer 设置透明或 #00FF00 绿幕背景
       self?.applyRendererBackgroundHex(hex)
   }
   obsCaptureController.onRestoreNormalWindowBehavior = { [weak self] in
       self?.overlayPanel.syncInteractivePassThroughAfterReveal()
   }

   // #3 可见性变化 -> 暂停/恢复渲染 & 刷新菜单 & 全屏提示
   petVisibilityController.onPauseRenderingRequested = { [weak self] paused in
       self?.setRendererPausedForVisibility(paused)
   }
   petVisibilityController.onVisibilityChanged = { [weak self] _ in
       self?.statusBarController.refresh()
       self?.preferencesWindowController?.refresh()
   }
   petVisibilityController.onStillInFullscreenNotice = { [weak self] in
       self?.presentStillInFullscreenNotice()
   }
   ```
3. 统计接线：
   - 在 `inputMonitor.onKeyDown` 中调用 `statsStore.recordKeystroke()`。
   - 在摸头互动桥接事件中调用 `statsStore.recordHeadPet()`。
   - 在 `applicationWillTerminate` 中调用 `statsStore.flush()`、`fullscreenAutoHideController.stop()`、`keyLayoutProvider.stop()`。
4. 语言切换监听：
   - 订阅 `LocalizationManager.didChangeLanguageNotification`，收到后刷新 `statusBarController.refresh()`、`preferencesWindowController?.rebuildLocalizedUI()`、`aboutWindowController?.rebuildLocalizedUI()`。
5. 诊断信息一键复制：
   ```swift
   func copyDiagnosticsToPasteboard() {
       let petScreen = overlayPanel.screen
       let screenInfos = NSScreen.screens.enumerated().map { idx, scr in
           DiagnosticScreenInfo(
               index: idx + 1,
               width: Int(scr.frame.width.rounded()),
               height: Int(scr.frame.height.rounded()),
               scaleFactor: Double(scr.backingScaleFactor),
               isPrimary: scr == NSScreen.screens.first,
               hostsPet: scr == petScreen
           )
       }
       let snapshot = DiagnosticSnapshot(
           appVersion: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.1.0",
           buildNumber: Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "1",
           bundlePath: Bundle.main.bundlePath,
           permissionSnapshot: inputMonitor.permissionSnapshot,
           breed: currentBreed,
           scalePercent: Int((overlayPanel.currentScale * 100).rounded()),
           language: l10n.language,
           obsMode: obsCaptureController.mode,
           obsHideDesktop: obsCaptureController.hideDesktop,
           autoHideFullscreenEnabled: petVisibilityController.autoHideFullscreenEnabled,
           screens: screenInfos,
           stats: statsStore.snapshot()
       )
       NSPasteboard.general.clearContents()
       NSPasteboard.general.setString(snapshot.formattedReport(), forType: .string)
   }
   ```

---

### 4. `StatusBarController.swift` & `PreferencesWindowController.swift` & `AboutWindowController.swift`

1. **三语文案替换（#9）**：
   - 将所有硬编码中文替换为 `LocalizationManager.shared.string(.xxx)` / `format(.xxx, ...)` 与 `LocalizationManager.shared.breedName(breed)`。
2. **菜单栏新增项（#3 / #7 / #9 / 统计 / 诊断）**：
   - 顶部状态行下方展示今日统计只读行：`l10n.format(.menuStatsSummary, snap.todayKeystrokes, snap.currentKPM, snap.todayPetCount)`。
   - 「隐藏桌宠 / 显示桌宠」切换项（`l10n.string(isHidden ? .menuShowPet : .menuHidePet)`，快捷键提示 `⌥⌘H`）。
   - 「全屏应用时自动隐藏」勾选开关（`petVisibilityController.setAutoHideFullscreenEnabled(...)`）。
   - 「OBS 直播捕获」子菜单：关闭 / 透明窗口捕获 / 绿幕模式（`#00FF00`） + 分隔线 + 「桌面隐藏（仅 OBS 后台捕获）」。
   - 「语言 / Language」子菜单：跟随系统 / 简体中文 / English / Русский。
   - 「复制诊断信息」入口（菜单栏 & 关于窗口 & 设置系统页）。
3. **偏好设置 3 标签页（`NSTabView`）**：
   - **外观（`.prefsTabAppearance`）**：犬种、缩放滑块 + 重置位置、显示外设、水平翻转、贴纸白描边、OBS 捕获模式 + OBS 桌面隐藏。
   - **互动（`.prefsTabInteraction`）**：显示按键气泡、按系统键盘布局动态显示（`UCKeyTranslate`）、显示鼠标点击气泡、空闲吐舌哈气、听歌自动戴耳机、按键轻触音效、摸头互动、今日统计展示与清零按钮。
   - **系统（`.prefsTabSystem`）**：锁定鼠标穿透、全屏自动隐藏、暂时隐藏桌宠、开机自启、界面语言选择、输入监控单一权限态与一键按钮、自动/手动检查更新、复制诊断信息。

---

### 5. `native/macos/build.sh`（打包 `.lproj` 资源）

在集成波更新 `build.sh` 复制资源到 `PotePup.app/Contents/Resources/` 时，将新增的 3 个本地化目录一并拷入，使 macOS 系统权限弹窗自动按系统语言展示对应文案：

```bash
for lproj in zh-Hans.lproj en.lproj ru.lproj; do
    if [ -d "$ROOT/Resources/$lproj" ]; then
        cp -R "$ROOT/Resources/$lproj" "$APP_BUNDLE/Contents/Resources/"
    fi
done
```
