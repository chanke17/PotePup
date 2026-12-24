import Foundation
import AppKit
import PotePupCore

/// Minimal native "About PotePup" window using standard macOS typography and controls (zero self-drawn avatars).
final class AboutWindowController: NSWindowController {
    struct Actions {
        var checkForUpdates: () -> Void
        var copyDiagnostics: () -> Void
    }

    private static let width: CGFloat = 368
    private let actions: Actions?

    init(actions: Actions? = nil) {
        self.actions = actions
        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: Self.width, height: 220),
            styleMask: [.titled, .closable],
            backing: .buffered,
            defer: false
        )
        win.title = LocalizationManager.shared.string(.aboutWindowTitle)
        win.isReleasedWhenClosed = false
        win.level = .floating
        win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]

        super.init(window: win)
        buildUI()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func present() {
        rebuildLocalizedUI()
        window?.center()
        NSApp.activate(ignoringOtherApps: true)
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
        window?.orderFrontRegardless()
    }

    func rebuildLocalizedUI() {
        window?.title = LocalizationManager.shared.string(.aboutWindowTitle)
        buildUI()
    }

    private func buildUI() {
        guard let win = window else { return }
        let l10n = LocalizationManager.shared

        let root = NSView()
        root.translatesAutoresizingMaskIntoConstraints = false

        let titleLbl = NSTextField(labelWithString: l10n.string(.appName))
        titleLbl.font = .systemFont(ofSize: 18, weight: .semibold)
        titleLbl.alignment = .center

        let ver = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0.2.0"
        let verLbl = NSTextField(labelWithString: l10n.format(.aboutVersionFormat, ver))
        verLbl.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        verLbl.textColor = .secondaryLabelColor
        verLbl.alignment = .center

        let descLbl = NSTextField(wrappingLabelWithString: l10n.string(.aboutDescription))
        descLbl.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        descLbl.textColor = .secondaryLabelColor
        descLbl.alignment = .center
        descLbl.preferredMaxLayoutWidth = Self.width - 44

        let shortcutLbl = NSTextField(wrappingLabelWithString: l10n.string(.aboutShortcuts))
        shortcutLbl.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        shortcutLbl.textColor = .tertiaryLabelColor
        shortcutLbl.alignment = .center
        shortcutLbl.preferredMaxLayoutWidth = Self.width - 44

        let privacyLbl = NSTextField(wrappingLabelWithString: l10n.string(.aboutPrivacyNote))
        privacyLbl.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        privacyLbl.textColor = .tertiaryLabelColor
        privacyLbl.alignment = .center
        privacyLbl.preferredMaxLayoutWidth = Self.width - 44

        var buttons: [NSButton] = []
        if actions != nil {
            let updateBtn = NSButton(title: l10n.string(.aboutCheckUpdates), target: self, action: #selector(handleCheckUpdates))
            updateBtn.bezelStyle = .rounded
            updateBtn.controlSize = .small
            buttons.append(updateBtn)

            let diagBtn = NSButton(title: l10n.string(.aboutCopyDiagnostics), target: self, action: #selector(handleCopyDiagnostics))
            diagBtn.bezelStyle = .rounded
            diagBtn.controlSize = .small
            buttons.append(diagBtn)
        }

        let closeBtn = NSButton(title: l10n.string(.commonOk), target: self, action: #selector(handleClose))
        closeBtn.bezelStyle = .rounded
        closeBtn.keyEquivalent = "\u{1b}"
        if actions != nil {
            closeBtn.controlSize = .small
        }
        buttons.append(closeBtn)

        let buttonRow = NSStackView(views: buttons)
        buttonRow.orientation = .horizontal
        buttonRow.alignment = .centerY
        buttonRow.spacing = 8

        let stack = NSStackView(views: [titleLbl, verLbl, descLbl, shortcutLbl, privacyLbl, buttonRow])
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 8
        stack.setCustomSpacing(4, after: titleLbl)
        stack.setCustomSpacing(10, after: verLbl)
        stack.setCustomSpacing(14, after: privacyLbl)
        stack.translatesAutoresizingMaskIntoConstraints = false

        root.addSubview(stack)
        NSLayoutConstraint.activate([
            root.widthAnchor.constraint(equalToConstant: Self.width),
            stack.topAnchor.constraint(equalTo: root.topAnchor, constant: 20),
            stack.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 22),
            stack.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -22),
            stack.bottomAnchor.constraint(equalTo: root.bottomAnchor, constant: -18)
        ])

        win.contentView = root
        root.layoutSubtreeIfNeeded()
        win.setContentSize(NSSize(width: Self.width, height: root.fittingSize.height.rounded(.up)))
    }

    @objc private func handleCheckUpdates() {
        actions?.checkForUpdates()
    }

    @objc private func handleCopyDiagnostics() {
        actions?.copyDiagnostics()
    }

    @objc private func handleClose() {
        window?.close()
    }
}
