import Foundation
import AppKit
import PotePupCore

/// Warm-cream native macOS "更新内容" (What's New) floating window displayed once after upgrading to a new version.
final class WhatsNewWindowController: NSWindowController {
    private static let windowWidth: CGFloat = 416

    private let version: String
    private let items: [String]
    private let onDismiss: (() -> Void)?

    /// Built-in default highlights shown when no custom list is passed.
    static func defaultHighlights(for version: String) -> [String] {
        _ = version
        return [
            "全面支持 macOS Universal 双架构（Apple Silicon + Intel Mac 原生流畅运行）",
            "新增应用内自动检查更新与原地安全自更新（强制 SHA-256 完整性与代码签名一致性校验，支持国内镜像加速）",
            "应用体积大幅瘦身，图标与精灵资源在保持清晰画质前提下显著减小包体占用",
            "固定代码签名与单一「输入监控」权限模型，后续升级原地替换即可保留授权"
        ]
    }

    /// Evaluates `WhatsNewPolicy.shouldPresentWhatsNew` and presents the window once if upgraded.
    /// Marks `currentVersion` as seen automatically when presented (or on first launch to establish baseline).
    @discardableResult
    static func presentIfNeeded(
        currentVersion: String,
        defaults: UserDefaults = .standard,
        highlights: [String]? = nil,
        showOnFirstLaunch: Bool = false
    ) -> WhatsNewWindowController? {
        let lastSeen = WhatsNewPolicy.lastSeenVersion(defaults: defaults)
        let shouldShow = WhatsNewPolicy.shouldPresentWhatsNew(
            currentVersion: currentVersion,
            lastSeenVersion: lastSeen,
            showOnFirstLaunch: showOnFirstLaunch
        )
        WhatsNewPolicy.markVersionSeen(currentVersion, defaults: defaults)
        guard shouldShow else { return nil }
        let ctrl = WhatsNewWindowController(
            version: currentVersion,
            items: highlights ?? defaultHighlights(for: currentVersion)
        )
        ctrl.present()
        return ctrl
    }

    init(
        version: String = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.2.0",
        items: [String]? = nil,
        onDismiss: (() -> Void)? = nil
    ) {
        self.version = UpdateChecker.normalizeVersion(version)
        let resolvedItems = (items ?? Self.defaultHighlights(for: version))
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
        self.items = resolvedItems.isEmpty ? Self.defaultHighlights(for: version) : resolvedItems
        self.onDismiss = onDismiss

        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: Self.windowWidth, height: 320),
            styleMask: [.titled, .closable],
            backing: .buffered,
            defer: false
        )
        win.title = "PotePup 更新内容"
        win.isReleasedWhenClosed = false
        win.level = .floating
        win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        win.titlebarAppearsTransparent = true

        super.init(window: win)
        buildUI()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func present() {
        window?.center()
        NSApp.activate(ignoringOtherApps: true)
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
        window?.orderFrontRegardless()
    }

    /// Renders the window's content view into an offscreen `NSImage` for automated visual verification.
    func renderSnapshotImage() -> NSImage? {
        guard let contentView = window?.contentView else { return nil }
        contentView.layoutSubtreeIfNeeded()
        let bounds = contentView.bounds
        guard bounds.width > 0, bounds.height > 0,
              let rep = contentView.bitmapImageRepForCachingDisplay(in: bounds) else {
            return nil
        }
        contentView.cacheDisplay(in: bounds, to: rep)
        let image = NSImage(size: bounds.size)
        image.addRepresentation(rep)
        return image
    }

    // MARK: - UI Construction

    private func buildUI() {
        guard let win = window else { return }

        let warmCream = NSColor(name: nil) { appearance in
            if appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua {
                return NSColor(calibratedRed: 0.16, green: 0.15, blue: 0.14, alpha: 1.0)
            }
            return NSColor(calibratedRed: 0.996, green: 0.976, blue: 0.945, alpha: 1.0)
        }
        let cardFill = NSColor(name: nil) { appearance in
            if appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua {
                return NSColor(calibratedRed: 0.21, green: 0.195, blue: 0.18, alpha: 1.0)
            }
            return NSColor(calibratedRed: 1.0, green: 0.996, blue: 0.988, alpha: 1.0)
        }
        let cardBorder = NSColor(name: nil) { appearance in
            if appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua {
                return NSColor(calibratedWhite: 1.0, alpha: 0.10)
            }
            return NSColor(calibratedRed: 0.87, green: 0.79, blue: 0.69, alpha: 0.65)
        }
        let warmAccent = NSColor(calibratedRed: 0.86, green: 0.49, blue: 0.18, alpha: 1.0)

        let root = NSView()
        root.wantsLayer = true
        root.layer?.backgroundColor = warmCream.cgColor
        root.translatesAutoresizingMaskIntoConstraints = false

        // Header: App icon + Title + Version pill
        let iconView = NSImageView()
        iconView.image = NSApp.applicationIconImage
            ?? NSImage(systemSymbolName: "pawprint.fill", accessibilityDescription: "PotePup")
        iconView.imageScaling = .scaleProportionallyUpOrDown
        iconView.wantsLayer = true
        iconView.layer?.cornerRadius = 10
        iconView.layer?.masksToBounds = true
        iconView.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            iconView.widthAnchor.constraint(equalToConstant: 44),
            iconView.heightAnchor.constraint(equalToConstant: 44)
        ])

        let titleLabel = NSTextField(labelWithString: "欢迎使用 PotePup v\(version)")
        titleLabel.font = .systemFont(ofSize: 16, weight: .semibold)
        titleLabel.textColor = .labelColor

        let subtitleLabel = NSTextField(labelWithString: "本次更新带来了以下改进")
        subtitleLabel.font = .systemFont(ofSize: 12)
        subtitleLabel.textColor = .secondaryLabelColor

        let titleStack = NSStackView(views: [titleLabel, subtitleLabel])
        titleStack.orientation = .vertical
        titleStack.alignment = .leading
        titleStack.spacing = 2

        let headerStack = NSStackView(views: [iconView, titleStack])
        headerStack.orientation = .horizontal
        headerStack.alignment = .centerY
        headerStack.spacing = 12
        headerStack.translatesAutoresizingMaskIntoConstraints = false

        // Highlights card
        let card = NSView()
        card.wantsLayer = true
        card.layer?.backgroundColor = cardFill.cgColor
        card.layer?.cornerRadius = 10
        card.layer?.borderWidth = 1
        card.layer?.borderColor = cardBorder.cgColor
        card.translatesAutoresizingMaskIntoConstraints = false

        let listStack = NSStackView()
        listStack.orientation = .vertical
        listStack.alignment = .leading
        listStack.spacing = 9
        listStack.translatesAutoresizingMaskIntoConstraints = false

        for item in items {
            let dot = NSTextField(labelWithString: "●")
            dot.font = .systemFont(ofSize: 7.5)
            dot.textColor = warmAccent
            dot.setContentHuggingPriority(.required, for: .horizontal)

            let body = NSTextField(wrappingLabelWithString: item)
            body.font = .systemFont(ofSize: 12.5)
            body.textColor = .labelColor
            body.preferredMaxLayoutWidth = Self.windowWidth - 96

            let row = NSStackView(views: [dot, body])
            row.orientation = .horizontal
            row.alignment = .firstBaseline
            row.spacing = 8
            listStack.addArrangedSubview(row)
        }

        card.addSubview(listStack)
        NSLayoutConstraint.activate([
            listStack.topAnchor.constraint(equalTo: card.topAnchor, constant: 14),
            listStack.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 14),
            listStack.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -14),
            listStack.bottomAnchor.constraint(equalTo: card.bottomAnchor, constant: -14)
        ])

        // Footer buttons
        let releasesBtn = NSButton(title: "查看全部版本", target: self, action: #selector(handleOpenReleases))
        releasesBtn.bezelStyle = .rounded
        releasesBtn.isBordered = false
        releasesBtn.contentTintColor = warmAccent
        releasesBtn.font = .systemFont(ofSize: 12)

        let okBtn = NSButton(title: "知道了", target: self, action: #selector(handleDismiss))
        okBtn.bezelStyle = .rounded
        okBtn.keyEquivalent = "\r"

        let footer = NSStackView(views: [releasesBtn, NSView(), okBtn])
        footer.orientation = .horizontal
        footer.alignment = .centerY
        footer.translatesAutoresizingMaskIntoConstraints = false

        root.addSubview(headerStack)
        root.addSubview(card)
        root.addSubview(footer)

        NSLayoutConstraint.activate([
            root.widthAnchor.constraint(equalToConstant: Self.windowWidth),

            headerStack.topAnchor.constraint(equalTo: root.topAnchor, constant: 18),
            headerStack.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 22),
            headerStack.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -22),

            card.topAnchor.constraint(equalTo: headerStack.bottomAnchor, constant: 14),
            card.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 22),
            card.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -22),

            footer.topAnchor.constraint(equalTo: card.bottomAnchor, constant: 16),
            footer.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 22),
            footer.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -22),
            footer.bottomAnchor.constraint(equalTo: root.bottomAnchor, constant: -18)
        ])

        win.contentView = root
        root.layoutSubtreeIfNeeded()
        win.setContentSize(NSSize(width: Self.windowWidth, height: root.fittingSize.height.rounded(.up)))
    }

    @objc private func handleOpenReleases() {
        NSWorkspace.shared.open(UpdateEndpointConfig.default.fallbackReleasePageURL)
    }

    @objc private func handleDismiss() {
        window?.close()
        onDismiss?()
    }
}
