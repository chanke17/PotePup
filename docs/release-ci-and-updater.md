# PotePup macOS Universal 构建、瘦身、CI/CD 与应用内自更新接入说明

本文档说明已完成交付的 macOS Universal 双架构打包、包体瘦身、GitHub Actions CI/CD 工作流以及应用内安全自更新与「更新内容（What's New）」弹窗的集成方式。

---

## 1. macOS Universal 双架构与包体瘦身

`native/macos/build.sh` 现已默认编译 **`universal`（`arm64 + x86_64`）** 双架构二进制，并保留 `--arch arm64|x86_64|universal` 供日常快速调试：

```bash
cd native/macos

# 默认：编译 Universal (arm64 + x86_64) 并自动探测稳定代码签名
./build.sh

# 编译 Universal + 打包标准 DMG（并验证 codesign 与 6 禁词隔离）
./build.sh --dmg

# 开发期仅编本机单架构（更快）
./build.sh --arch arm64

# 原地原子覆写安装到 /Applications/PotePup.app（保留 TCC 权限）
./build.sh --install
```

### 瘦身策略（零画质劣化，不改动 `app/renderer/` 源码）

1. **`AppIcon.icns` 重构（565 KB → 226 KB，-60%）**：`16/32/64/128` 保留无损优化 RGBA PNG，`256/512/1024` 使用 macOS 原生 `.icns` 支持的 RGBA JPEG 2000 编码（消除大尺寸双份冗余 `ic13`/`ic14` 与调色板色带，经 `iconutil` 与 `NSImage` 验证全部 7 档分辨率清晰无糊边）。
2. **打包副本精灵 WebP 压缩（`breed_assets.js` + `frisbee_assets.js`）**：仅在 `dist/PotePup.app/Contents/Resources/renderer/js/` 打包副本内将 PNG Data URI 重编码为 `WebP Q82 / alpha_quality=85 / method=6`（可通过 `POTEPUP_WEBP_QUALITY`、`POTEPUP_WEBP_ALPHA_QUALITY` 覆写），并排除未引用的 `assets/menubar-icon.svg`。
3. **打包副本非资源 JS/CSS 安全去注释缩进**：仅处理打包副本，且在宿主机存在 `node` 时逐文件执行 `node --check` 语法校验，失败自动回退原文件。
4. **Release 二进制编译瘦身**：启用 `-Osize -gnone -dead_strip -S` 并执行 `strip`（失败回退 `strip -x`），双架构 Universal `.app` 整体体积稳定低于 `3.5 MB` 红线。

---

## 2. GitHub Actions CI/CD（`.github/workflows/build.yml`）

- **PR & `main` Push 触发**：
  - 版权 6 禁词隔离扫描（0 命中硬门槛）
  - `swift test` 全量单元测试
  - macOS Universal（`arm64 + x86_64`）编译、签名校验、`lipo -info` 双架构校验与 `<= 3.5 MB` 体积门禁
  - `windows-latest` / `ubuntu-latest` 条件执行（检测到 `native/windows/CMakeLists.txt` 或 `native/linux/CMakeLists.txt` 时自动执行 CMake Release 构建与 CTest，尚未落盘时安全跳过）
- **Tag `v*` 发版触发**：
  - 校验 `native/macos/Resources/Info.plist` 的 `CFBundleShortVersionString` 与 Git Tag 一致
  - 自动导入 Secrets 证书签名（未配置 Secret 时发出 warning 并安全降级）
  - 产出 `PotePup-<tag>-macOS.dmg`、生成统一 `SHA256SUMS.txt` 并发布至 GitHub Releases

### GitHub Secrets 配置（稳定签名跨更新保权）

先在本地运行一次 `bash native/macos/scripts/create-macos-signing-cert.sh`（或使用现有证书），然后在仓库 `Settings → Secrets and variables → Actions` 配置：

| Secret 名称 | 说明 |
|---|---|
| `MACOS_SIGN_P12_BASE64` | `potepup-signing.p12` 的 Base64 内容（CN 为 `PotePup Code Signing`） |
| `MACOS_SIGN_P12_PASSWORD` | 导出 `.p12` 时生成的密码 |

---

## 3. 集成波接入签名（`AppDelegate` / `StatusBarController`）

本次交付已独立完成核心逻辑与窗口控制器，未修改 `AppDelegate.swift` 与 `StatusBarController.swift`，集成波可直接按以下入口接线：

### 3.1 `AppDelegate.swift`

```swift
// 1. 持有弹窗控制器（避免释放）
private var whatsNewController: WhatsNewWindowController?

// 2. 在 applicationDidFinishLaunching 完成初始化后调用：
let currentVer = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.1.0"

// 升级后首次启动自动展示「更新内容」小窗（非首次全新安装不打扰）
DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in
    self?.whatsNewController = WhatsNewWindowController.presentIfNeeded(
        currentVersion: currentVer
    )
}

// 绑定更新状态回调以刷新菜单栏标题，并在启动后静默检查一次更新
UpdaterController.shared.onStateChanged = { [weak self] _ in
    self?.statusBarController?.refresh()
}
UpdaterController.shared.onWillTerminateForUpdate = { [weak self] in
    // 可选：退出替换前刷新持久化状态
    _ = self
}
UpdaterController.shared.scheduleBackgroundCheck(delay: 3.0)
```

### 3.2 `StatusBarController.swift`

在 `StatusBarController.Actions` 与 `StatusBarController.StateProvider` 增加两个轻量入口：

```swift
// Actions 新增：
var checkForUpdates: () -> Void      // -> UpdaterController.shared.checkForUpdates(manual: true)
var openWhatsNew: () -> Void         // -> WhatsNewWindowController().present()

// StateProvider 可选新增：
var updaterState: () -> UpdaterState // -> UpdaterController.shared.state
```

菜单栏建议在「关于 PotePup」上方增加：
- `检查更新…`（当 `updaterState` 为 `.updateAvailable(let info)` 时展示 `发现新版本 \(info.tagName) — 点击自动更新`，点击调用 `UpdaterController.shared.installAvailableUpdate()`；`.downloading` 时禁用并显示 `正在下载更新…`）
- `更新内容…`（手动打开 `WhatsNewWindowController`）

### 3.3 自更新安全链保障（`UpdaterController.swift`）

1. **强制校验 SHA-256**：若 Release 缺少有效 64 位 SHA-256（来自 GitHub `assets[].digest` 或 `SHA256SUMS.txt`），拒绝自动安装，仅打开官方 Release 页面。
2. **国内镜像回退**：GitHub API 与资产下载失败或校验不匹配时自动回退镜像，但**始终**用权威 SHA-256 核对下载字节。
3. **强制 macOS 代码签名 + Designated Requirement 校验**：下载并挂载 `.dmg`（或解压 `.zip`）后，使用 `SecCodeCopySelf` + `SecCodeCopyDesignatedRequirement` + `SecStaticCodeCheckValidity`（`kSecCSCheckAllArchitectures | kSecCSStrictValidate | kSecCSCheckNestedCode`）验证新版签名完好且满足当前进程 DR；无法读取签名信息时 fail-closed 拒绝安装。
4. **原子原地替换 + 回滚**：先 `ditto` 到目标目录同卷临时路径，待当前进程退出后以 `mv` 备份并原子切换，失败自动回滚备份，成功后 `open -n` 拉起新版。
