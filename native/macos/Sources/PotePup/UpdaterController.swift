import Foundation
import AppKit
import Security
import PotePupCore

/// Observable state of the in-app updater (useful for menu bar items & preferences UI).
enum UpdaterState: Equatable {
    case idle
    case checking
    case updateAvailable(UpdateReleaseInfo)
    case downloading(version: String)
    case installing(version: String)
}

/// Manages background/manual update checks, SHA-256 verification, macOS `SecStaticCodeCheckValidity`
/// designated-requirement signature validation, and atomic in-place `.app` replacement + relaunch.
final class UpdaterController {
    static let shared = UpdaterController()

    private static let minUpdateDownloadBytes = 50_000
    private static let maxUpdateDownloadBytes = 60_000_000

    private let config: UpdateEndpointConfig
    private let defaults: UserDefaults
    private let session: URLSession

    private(set) var state: UpdaterState = .idle {
        didSet {
            let snapshot = state
            DispatchQueue.main.async { [weak self] in
                self?.onStateChanged?(snapshot)
            }
        }
    }

    private(set) var latestRelease: UpdateReleaseInfo?
    private var isChecking = false
    private var pendingManualCheck = false
    private var isUpdating = false
    private var promptController: UpdatePromptWindowController?

    /// Invoked on the main thread whenever `state` changes (e.g. to refresh `StatusBarController`).
    var onStateChanged: ((UpdaterState) -> Void)?

    /// Optional hook called immediately before `NSApp.terminate(nil)` to flush preferences/state.
    var onWillTerminateForUpdate: (() -> Void)?

    var currentAppVersion: String {
        Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.1.0"
    }

    init(
        config: UpdateEndpointConfig = .default,
        defaults: UserDefaults = .standard,
        session: URLSession = .shared
    ) {
        self.config = config
        self.defaults = defaults
        self.session = session
    }

    // MARK: - Check for Updates

    /// Schedules a silent non-blocking background update check shortly after launch.
    func scheduleBackgroundCheck(delay: TimeInterval = 3.0) {
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            self?.checkForUpdates(manual: false)
        }
    }

    /// Triggers an update check against GitHub Releases (with China mirror fallback).
    func checkForUpdates(manual: Bool) {
        if isChecking {
            if manual { pendingManualCheck = true }
            return
        }
        isChecking = true
        pendingManualCheck = manual
        state = .checking

        let userAgent = "PotePup/\(currentAppVersion)"
        let endpointConfig = config
        let urlSession = session

        Task.detached(priority: .utility) { [weak self] in
            guard let self else { return }
            do {
                let release = try await UpdateChecker.fetchLatestRelease(config: endpointConfig) { url in
                    var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12)
                    req.setValue(userAgent, forHTTPHeaderField: "User-Agent")
                    if url.absoluteString.contains("api.github.com") {
                        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
                    }
                    let (data, response) = try await urlSession.data(for: req)
                    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                    guard (200..<300).contains(status) else {
                        throw UpdateCheckerError.invalidResponse
                    }
                    return data
                }

                await MainActor.run {
                    let effectiveManual = manual || self.pendingManualCheck
                    self.isChecking = false
                    self.pendingManualCheck = false
                    self.handleCheckSuccess(release, manual: effectiveManual)
                }
            } catch {
                await MainActor.run {
                    let effectiveManual = manual || self.pendingManualCheck
                    self.isChecking = false
                    self.pendingManualCheck = false
                    self.state = self.latestRelease.map { .updateAvailable($0) } ?? .idle
                    if effectiveManual {
                        self.showInfoAlert(
                            title: "检查更新失败",
                            message: "暂时无法连接到 GitHub 更新服务器，请检查网络连接后重试。"
                        )
                    }
                }
            }
        }
    }

    /// Triggers in-app download, verification, replacement, and relaunch for the remembered release.
    func installAvailableUpdate() {
        guard let release = latestRelease else {
            checkForUpdates(manual: true)
            return
        }
        performInAppUpdate(release: release)
    }

    @MainActor
    private func handleCheckSuccess(_ release: UpdateReleaseInfo, manual: Bool) {
        switch UpdateChecker.evaluateUpdate(currentVersion: currentAppVersion, release: release) {
        case .updateAvailable(let info):
            latestRelease = info
            state = .updateAvailable(info)
            if !manual && WhatsNewPolicy.isAutoUpdatePromptSuppressed(defaults: defaults) {
                return
            }
            presentUpdatePrompt(for: info)

        case .upToDate:
            latestRelease = nil
            state = .idle
            if manual {
                showInfoAlert(
                    title: "已是最新版本",
                    message: "当前版本 v\(currentAppVersion) 已是最新版本。"
                )
            }
        }
    }

    @MainActor
    private func presentUpdatePrompt(for info: UpdateReleaseInfo) {
        let notesBlock: String
        if let notes = info.notes, !notes.isEmpty {
            notesBlock = "\n\n更新内容：\n\(notes)"
        } else {
            notesBlock = ""
        }

        var message = "当前版本：v\(currentAppVersion)\n最新版本：\(info.tagName)\n当前运行位置：\(Bundle.main.bundlePath)\(notesBlock)\n\n点击「立即更新」将在后台自动下载、校验 SHA-256 与代码签名后原地替换并重启应用。\n点击「暂不提醒」后续不再自动弹窗（仍可在菜单栏手动检查更新）。"
        if !info.canAutoInstall {
            message += "\n\n当前版本缺少已发布的 SHA-256 校验值，无法自动安装；点击「立即更新」将打开下载页。"
        }

        let ctrl = promptController ?? UpdatePromptWindowController()
        promptController = ctrl
        ctrl.configure(
            title: "发现 PotePup 新版本 \(info.tagName)",
            message: message,
            primaryTitle: info.canAutoInstall ? "立即更新" : "打开下载页",
            secondaryTitle: info.canAutoInstall ? "打开下载页" : nil,
            cancelTitle: "暂不提醒",
            onPrimary: { [weak self] in
                guard let self else { return }
                WhatsNewPolicy.setAutoUpdatePromptSuppressed(false, defaults: self.defaults)
                self.performInAppUpdate(release: info)
            },
            onSecondary: { [weak self] in
                self?.openReleasePage(info.releasePageURL)
            },
            onCancel: { [weak self] in
                guard let self else { return }
                WhatsNewPolicy.setAutoUpdatePromptSuppressed(true, defaults: self.defaults)
            }
        )
        ctrl.present()
    }

    private func openReleasePage(_ url: URL? = nil) {
        NSWorkspace.shared.open(url ?? latestRelease?.releasePageURL ?? config.fallbackReleasePageURL)
    }

    // MARK: - In-App Verified Download, Signature Check & Atomic Replacement

    func performInAppUpdate(release: UpdateReleaseInfo) {
        guard !isUpdating else { return }
        guard let expectedSHA = release.expectedSHA256,
              UpdateChecker.isValidSHA256Hex(expectedSHA),
              let asset = release.asset,
              !release.downloadURLs.isEmpty else {
            // Never install unverified bytes without an authoritative SHA-256 checksum.
            openReleasePage(release.releasePageURL)
            return
        }

        let currentAppURL = Bundle.main.bundleURL
        let parentDir = currentAppURL.deletingLastPathComponent()
        guard FileManager.default.isWritableFile(atPath: parentDir.path) else {
            let folderPath = parentDir.path
            Task { @MainActor in
                self.showFailureAlert(
                    message: "没有权限写入应用所在的文件夹：\n\(folderPath)\n\n是否打开下载页手动下载并替换？",
                    releasePageURL: release.releasePageURL
                )
            }
            return
        }

        isUpdating = true
        state = .downloading(version: release.tagName)

        let userAgent = "PotePup/\(currentAppVersion)"
        let urlSession = session
        let sources = release.downloadURLs

        Task.detached(priority: .userInitiated) { [weak self] in
            guard let self else { return }
            let fm = FileManager.default
            let workDir = fm.temporaryDirectory.appendingPathComponent("PotePupUpdate-\(UUID().uuidString)")
            let downloadedURL = workDir.appendingPathComponent(asset.name)
            let extractDir = workDir.appendingPathComponent("extracted")

            func cleanupAndFail(customMessage: String? = nil) async {
                try? fm.removeItem(at: workDir)
                await MainActor.run {
                    self.isUpdating = false
                    self.state = .updateAvailable(release)
                    self.showFailureAlert(message: customMessage, releasePageURL: release.releasePageURL)
                }
            }

            // 1. Download from GitHub primary first, then mirror fallbacks; accept ONLY bytes matching expected SHA-256.
            var verifiedDownload = false
            for sourceURL in sources {
                do {
                    try? fm.removeItem(at: workDir)
                    try fm.createDirectory(at: extractDir, withIntermediateDirectories: true)

                    var req = URLRequest(url: sourceURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 90)
                    req.setValue(userAgent, forHTTPHeaderField: "User-Agent")
                    let (tempFileURL, response) = try await urlSession.download(for: req)
                    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                    guard status == 200 else {
                        try? fm.removeItem(at: tempFileURL)
                        continue
                    }

                    try fm.moveItem(at: tempFileURL, to: downloadedURL)
                    let mappedData = try Data(contentsOf: downloadedURL, options: .mappedIfSafe)
                    guard mappedData.count >= Self.minUpdateDownloadBytes,
                          mappedData.count <= Self.maxUpdateDownloadBytes else {
                        NSLog("[PotePup] Update rejected from %@: unexpected file size %d", sourceURL.host ?? "?", mappedData.count)
                        continue
                    }
                    guard UpdateChecker.verifySHA256(of: mappedData, expected: expectedSHA) else {
                        NSLog("[PotePup] Update rejected from %@: SHA-256 mismatch", sourceURL.host ?? "?")
                        continue
                    }
                    verifiedDownload = true
                    break
                } catch {
                    continue
                }
            }

            guard verifiedDownload else {
                await cleanupAndFail(customMessage: "下载更新包或 SHA-256 完整性校验失败，是否打开下载页手动下载？")
                return
            }

            // 2. Extract PotePup.app from verified DMG or ZIP into isolated staging directory.
            let stagedAppURL: URL
            do {
                if asset.isDMG {
                    stagedAppURL = try Self.extractApp(fromDMG: downloadedURL, into: extractDir)
                } else if asset.isZip {
                    stagedAppURL = try Self.extractApp(fromZip: downloadedURL, into: extractDir)
                } else {
                    throw UpdateCheckerError.noMatchingAsset
                }
            } catch {
                NSLog("[PotePup] Failed to extract update payload: %@", String(describing: error))
                await cleanupAndFail(customMessage: "挂载或解压安装包失败，是否打开下载页手动安装？")
                return
            }

            // 3. Strictly verify macOS code signature and Designated Requirement match against running app.
            guard fm.fileExists(atPath: stagedAppURL.appendingPathComponent("Contents/MacOS/PotePup").path) else {
                await cleanupAndFail(customMessage: "更新包缺少主可执行文件，已拒绝安装。")
                return
            }
            guard Self.verifyCodeSignature(of: stagedAppURL) else {
                NSLog("[PotePup] Update rejected: SecStaticCodeCheckValidity / Designated Requirement verification failed")
                await cleanupAndFail(customMessage: "新版应用的代码签名校验未通过（签名损坏或与当前版本签名身份不一致），已安全中止自动更新。")
                return
            }

            // 4. Atomically replace currentAppURL with rollback and relaunch via `open -n`.
            await MainActor.run {
                self.state = .installing(version: release.tagName)
                self.installVerifiedApp(
                    newAppURL: stagedAppURL,
                    currentAppURL: currentAppURL,
                    workDir: workDir,
                    release: release
                )
            }
        }
    }

    // MARK: - DMG & ZIP Extraction

    private static func extractApp(fromDMG dmgURL: URL, into extractDir: URL) throws -> URL {
        let attach = Process()
        attach.executableURL = URL(fileURLWithPath: "/usr/bin/hdiutil")
        attach.arguments = ["attach", "-nobrowse", "-readonly", "-noverify", "-plist", dmgURL.path]
        let outPipe = Pipe()
        attach.standardOutput = outPipe
        attach.standardError = Pipe()
        try attach.run()
        let plistData = outPipe.fileHandleForReading.readDataToEndOfFile()
        attach.waitUntilExit()
        guard attach.terminationStatus == 0 else {
            throw NSError(domain: "PotePupUpdater", code: 10, userInfo: [NSLocalizedDescriptionKey: "hdiutil attach failed"])
        }

        guard let plist = try PropertyListSerialization.propertyList(from: plistData, format: nil) as? [String: Any],
              let entities = plist["system-entities"] as? [[String: Any]],
              let mounted = entities.first(where: { ($0["mount-point"] as? String) != nil }),
              let mountPoint = mounted["mount-point"] as? String else {
            throw NSError(domain: "PotePupUpdater", code: 11, userInfo: [NSLocalizedDescriptionKey: "Missing DMG mount point"])
        }

        let devEntry = mounted["dev-entry"] as? String
        defer {
            let detach = Process()
            detach.executableURL = URL(fileURLWithPath: "/usr/bin/hdiutil")
            detach.arguments = ["detach", devEntry ?? mountPoint, "-quiet"]
            try? detach.run()
            detach.waitUntilExit()
            if detach.terminationStatus != 0 {
                let forceDetach = Process()
                forceDetach.executableURL = URL(fileURLWithPath: "/usr/bin/hdiutil")
                forceDetach.arguments = ["detach", devEntry ?? mountPoint, "-force", "-quiet"]
                try? forceDetach.run()
                forceDetach.waitUntilExit()
            }
        }

        let sourceApp = URL(fileURLWithPath: mountPoint).appendingPathComponent("PotePup.app")
        guard FileManager.default.fileExists(atPath: sourceApp.path) else {
            throw NSError(domain: "PotePupUpdater", code: 12, userInfo: [NSLocalizedDescriptionKey: "PotePup.app not found in DMG"])
        }

        let destApp = extractDir.appendingPathComponent("PotePup.app")
        let ditto = Process()
        ditto.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
        ditto.arguments = [sourceApp.path, destApp.path]
        try ditto.run()
        ditto.waitUntilExit()
        guard ditto.terminationStatus == 0 else {
            throw NSError(domain: "PotePupUpdater", code: 13, userInfo: [NSLocalizedDescriptionKey: "ditto copy from DMG failed"])
        }
        return destApp
    }

    private static func extractApp(fromZip zipURL: URL, into extractDir: URL) throws -> URL {
        let unzip = Process()
        unzip.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
        unzip.arguments = ["-x", "-k", zipURL.path, extractDir.path]
        try unzip.run()
        unzip.waitUntilExit()
        guard unzip.terminationStatus == 0 else {
            throw NSError(domain: "PotePupUpdater", code: 14, userInfo: [NSLocalizedDescriptionKey: "ditto unzip failed"])
        }
        let directApp = extractDir.appendingPathComponent("PotePup.app")
        if FileManager.default.fileExists(atPath: directApp.path) {
            return directApp
        }
        throw NSError(domain: "PotePupUpdater", code: 15, userInfo: [NSLocalizedDescriptionKey: "PotePup.app not found in zip"])
    }

    // MARK: - Mandatory Security.framework Code Signature Verification

    enum SelfSignatureRequirement {
        /// Local ad-hoc dev build (no certificate identity to pin against, still enforces strict integrity validation).
        case adHoc
        /// Stably signed build with a concrete Designated Requirement that candidate updates MUST satisfy.
        case pinned(SecRequirement)
        /// Could not inspect current process signature — fail closed.
        case unavailable
    }

    static func runningAppRequirement() -> SelfSignatureRequirement {
        var code: SecCode?
        guard SecCodeCopySelf([], &code) == errSecSuccess, let code else {
            return .unavailable
        }
        var staticSelf: SecStaticCode?
        guard SecCodeCopyStaticCode(code, [], &staticSelf) == errSecSuccess, let staticSelf else {
            return .unavailable
        }
        var infoRef: CFDictionary?
        guard SecCodeCopySigningInformation(staticSelf, SecCSFlags(rawValue: kSecCSSigningInformation), &infoRef) == errSecSuccess,
              let info = infoRef as? [String: Any] else {
            return .unavailable
        }
        let flags = (info[kSecCodeInfoFlags as String] as? NSNumber)?.uint32Value ?? 0
        if (flags & SecCodeSignatureFlags.adhoc.rawValue) != 0 || info[kSecCodeInfoCertificates as String] == nil {
            return .adHoc
        }
        var requirement: SecRequirement?
        guard SecCodeCopyDesignatedRequirement(staticSelf, [], &requirement) == errSecSuccess, let requirement else {
            return .unavailable
        }
        return .pinned(requirement)
    }

    /// Validates that `appURL` has an intact, strict nested signature across all architectures AND satisfies
    /// the current running process's Designated Requirement when stably signed. Never fails open.
    static func verifyCodeSignature(of appURL: URL) -> Bool {
        var staticCode: SecStaticCode?
        guard SecStaticCodeCreateWithPath(appURL as CFURL, [], &staticCode) == errSecSuccess, let staticCode else {
            return false
        }
        let validationFlags = SecCSFlags(rawValue: kSecCSCheckAllArchitectures | kSecCSStrictValidate | kSecCSCheckNestedCode)
        switch runningAppRequirement() {
        case .adHoc:
            return SecStaticCodeCheckValidity(staticCode, validationFlags, nil) == errSecSuccess
        case .pinned(let requirement):
            return SecStaticCodeCheckValidity(staticCode, validationFlags, requirement) == errSecSuccess
        case .unavailable:
            return false
        }
    }

    // MARK: - Atomic In-Place Swap & Relaunch

    @MainActor
    private func installVerifiedApp(
        newAppURL: URL,
        currentAppURL: URL,
        workDir: URL,
        release: UpdateReleaseInfo
    ) {
        func shQuote(_ value: String) -> String {
            "'" + value.replacingOccurrences(of: "'", with: "'\\''") + "'"
        }

        let pid = ProcessInfo.processInfo.processIdentifier
        let dstPath = currentAppURL.path
        let parentDir = currentAppURL.deletingLastPathComponent().path
        let stagePath = "\(parentDir)/.PotePup.app.update-stage.\(pid)"
        let backupPath = "\(parentDir)/.PotePup.app.update-backup.\(pid)"

        let dst = shQuote(dstPath)
        let src = shQuote(newAppURL.path)
        let stage = shQuote(stagePath)
        let bak = shQuote(backupPath)
        let tmp = shQuote(workDir.path)

        // Stage onto target filesystem via `ditto` first so the final swap is an atomic same-volume `mv` with rollback.
        let script = """
        while kill -0 \(pid) 2>/dev/null; do sleep 0.2; done
        rm -rf \(stage) \(bak)
        if /usr/bin/ditto \(src) \(stage) && mv \(dst) \(bak) && mv \(stage) \(dst); then
            rm -rf \(bak)
            /usr/bin/open -n \(dst)
        else
            [ -e \(bak) ] && [ ! -e \(dst) ] && mv \(bak) \(dst) 2>/dev/null
            rm -rf \(stage)
            /usr/bin/open -n \(dst) 2>/dev/null
        fi
        rm -rf \(tmp)
        """

        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/bin/sh")
        proc.arguments = ["-c", script]
        do {
            onWillTerminateForUpdate?()
            PreferencesStore.shared.flushPendingScalePersistence()
            try proc.run()
            NSApp.terminate(nil)
        } catch {
            try? FileManager.default.removeItem(at: workDir)
            isUpdating = false
            state = .updateAvailable(release)
            showFailureAlert(releasePageURL: release.releasePageURL)
        }
    }

    // MARK: - Alerts

    @MainActor
    private func showFailureAlert(message: String? = nil, releasePageURL: URL) {
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = "自动更新失败"
        alert.informativeText = message ?? "下载、校验或替换安装包时出错，是否打开下载页手动下载？"
        alert.addButton(withTitle: "打开下载页")
        alert.addButton(withTitle: "取消")
        NSApp.activate(ignoringOtherApps: true)
        if alert.runModal() == .alertFirstButtonReturn {
            openReleasePage(releasePageURL)
        }
    }

    @MainActor
    private func showInfoAlert(title: String, message: String) {
        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.messageText = title
        alert.informativeText = message
        alert.addButton(withTitle: "好")
        NSApp.activate(ignoringOtherApps: true)
        alert.runModal()
    }
}

/// Non-modal floating update prompt kept above the pet overlay so menus and quitting stay responsive.
private final class UpdatePromptWindowController: NSWindowController {
    private static let width: CGFloat = 432

    private var onPrimary: (() -> Void)?
    private var onSecondary: (() -> Void)?
    private var onCancel: (() -> Void)?

    private let titleLabel = NSTextField(wrappingLabelWithString: "")
    private let messageTextView = NSTextView()
    private let primaryButton = NSButton(title: "立即更新", target: nil, action: nil)
    private let secondaryButton = NSButton(title: "打开下载页", target: nil, action: nil)
    private let cancelButton = NSButton(title: "暂不提醒", target: nil, action: nil)

    init() {
        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: Self.width, height: 280),
            styleMask: [.titled, .closable],
            backing: .buffered,
            defer: false
        )
        win.title = "软件更新"
        win.isReleasedWhenClosed = false
        win.level = .floating
        win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        super.init(window: win)
        buildUI()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func configure(
        title: String,
        message: String,
        primaryTitle: String,
        secondaryTitle: String?,
        cancelTitle: String,
        onPrimary: @escaping () -> Void,
        onSecondary: (() -> Void)?,
        onCancel: @escaping () -> Void
    ) {
        self.onPrimary = onPrimary
        self.onSecondary = onSecondary
        self.onCancel = onCancel

        titleLabel.stringValue = title
        messageTextView.string = message
        primaryButton.title = primaryTitle
        if let secondaryTitle {
            secondaryButton.title = secondaryTitle
            secondaryButton.isHidden = false
        } else {
            secondaryButton.isHidden = true
        }
        cancelButton.title = cancelTitle
    }

    func present() {
        window?.center()
        NSApp.activate(ignoringOtherApps: true)
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
        window?.orderFrontRegardless()
    }

    private func buildUI() {
        guard let win = window else { return }
        let root = NSView()
        root.translatesAutoresizingMaskIntoConstraints = false

        titleLabel.font = .systemFont(ofSize: 15, weight: .semibold)
        titleLabel.textColor = .labelColor
        titleLabel.preferredMaxLayoutWidth = Self.width - 44

        let scroll = NSScrollView()
        scroll.hasVerticalScroller = true
        scroll.borderType = .bezelBorder
        scroll.drawsBackground = true
        scroll.translatesAutoresizingMaskIntoConstraints = false

        messageTextView.isEditable = false
        messageTextView.isSelectable = true
        messageTextView.font = .systemFont(ofSize: 12.5)
        messageTextView.textColor = .labelColor
        messageTextView.textContainerInset = NSSize(width: 8, height: 8)
        messageTextView.autoresizingMask = [.width]
        scroll.documentView = messageTextView

        primaryButton.bezelStyle = .rounded
        primaryButton.keyEquivalent = "\r"
        primaryButton.target = self
        primaryButton.action = #selector(handlePrimary)

        secondaryButton.bezelStyle = .rounded
        secondaryButton.target = self
        secondaryButton.action = #selector(handleSecondary)

        cancelButton.bezelStyle = .rounded
        cancelButton.keyEquivalent = "\u{1b}"
        cancelButton.target = self
        cancelButton.action = #selector(handleCancel)

        let buttonRow = NSStackView(views: [cancelButton, NSView(), secondaryButton, primaryButton])
        buttonRow.orientation = .horizontal
        buttonRow.alignment = .centerY
        buttonRow.spacing = 8
        buttonRow.translatesAutoresizingMaskIntoConstraints = false

        root.addSubview(titleLabel)
        root.addSubview(scroll)
        root.addSubview(buttonRow)
        titleLabel.translatesAutoresizingMaskIntoConstraints = false

        NSLayoutConstraint.activate([
            root.widthAnchor.constraint(equalToConstant: Self.width),
            titleLabel.topAnchor.constraint(equalTo: root.topAnchor, constant: 18),
            titleLabel.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 22),
            titleLabel.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -22),

            scroll.topAnchor.constraint(equalTo: titleLabel.bottomAnchor, constant: 12),
            scroll.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 22),
            scroll.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -22),
            scroll.heightAnchor.constraint(equalToConstant: 168),

            buttonRow.topAnchor.constraint(equalTo: scroll.bottomAnchor, constant: 14),
            buttonRow.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 22),
            buttonRow.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -22),
            buttonRow.bottomAnchor.constraint(equalTo: root.bottomAnchor, constant: -16)
        ])

        win.contentView = root
        root.layoutSubtreeIfNeeded()
        win.setContentSize(NSSize(width: Self.width, height: root.fittingSize.height.rounded(.up)))
    }

    @objc private func handlePrimary() {
        window?.close()
        onPrimary?()
    }

    @objc private func handleSecondary() {
        window?.close()
        onSecondary?()
    }

    @objc private func handleCancel() {
        window?.close()
        onCancel?()
    }
}
