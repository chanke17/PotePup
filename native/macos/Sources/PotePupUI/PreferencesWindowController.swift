import Foundation
import AppKit
import PotePupCore

// MARK: - Adaptive Surface Helpers

private enum PrefsPalette {
    static func isDark(_ appearance: NSAppearance) -> Bool {
        appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
    }

    static func windowCanvasColor(for appearance: NSAppearance) -> NSColor {
        isDark(appearance)
            ? NSColor(srgbRed: 0.118, green: 0.118, blue: 0.129, alpha: 1.0)
            : NSColor(srgbRed: 0.953, green: 0.955, blue: 0.965, alpha: 1.0)
    }

    static func headerBarColor(for appearance: NSAppearance) -> NSColor {
        isDark(appearance)
            ? NSColor(srgbRed: 0.149, green: 0.149, blue: 0.161, alpha: 1.0)
            : NSColor(srgbRed: 0.984, green: 0.985, blue: 0.990, alpha: 1.0)
    }

    static func cardSurfaceColor(for appearance: NSAppearance) -> NSColor {
        isDark(appearance)
            ? NSColor(srgbRed: 0.173, green: 0.173, blue: 0.188, alpha: 1.0)
            : NSColor.controlBackgroundColor
    }

    static func cardBorderColor(for appearance: NSAppearance) -> NSColor {
        isDark(appearance)
            ? NSColor(white: 1.0, alpha: 0.11)
            : NSColor(white: 0.0, alpha: 0.08)
    }

    static func hairlineDividerColor(for appearance: NSAppearance) -> NSColor {
        isDark(appearance)
            ? NSColor(white: 1.0, alpha: 0.085)
            : NSColor(white: 0.0, alpha: 0.065)
    }

    static func badgeBackgroundColor(for appearance: NSAppearance) -> NSColor {
        isDark(appearance)
            ? NSColor(white: 1.0, alpha: 0.085)
            : NSColor(white: 0.0, alpha: 0.05)
    }

    static func activeTabFillColor(for appearance: NSAppearance) -> NSColor {
        let alpha: CGFloat = isDark(appearance) ? 0.24 : 0.13
        return NSColor.controlAccentColor.withAlphaComponent(alpha)
    }

    static func activeTabBorderColor(for appearance: NSAppearance) -> NSColor {
        let alpha: CGFloat = isDark(appearance) ? 0.36 : 0.22
        return NSColor.controlAccentColor.withAlphaComponent(alpha)
    }
}

/// Root container view supporting drag-and-drop `.potepup` / `.potepup-kb` pack imports
/// and appearance-aware Sonoma/Sequoia canvas background.
private final class PackDropContainerView: NSView {
    var onDropPackURLs: (([URL]) -> Void)?
    var onDragHighlightChanged: ((Bool) -> Void)?
    private var isDragHighlighted: Bool = false

    override var wantsUpdateLayer: Bool { true }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        registerForDraggedTypes([.fileURL])
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func updateLayer() {
        effectiveAppearance.performAsCurrentDrawingAppearance {
            layer?.backgroundColor = PrefsPalette.windowCanvasColor(for: effectiveAppearance).cgColor
            layer?.borderWidth = isDragHighlighted ? 2.0 : 0.0
            layer?.borderColor = isDragHighlighted ? NSColor.controlAccentColor.cgColor : nil
        }
    }

    private func supportedURLs(from info: NSDraggingInfo) -> [URL] {
        guard let items = info.draggingPasteboard.readObjects(
            forClasses: [NSURL.self],
            options: [.urlReadingFileURLsOnly: true]
        ) as? [URL] else {
            return []
        }
        return items.filter { CustomSkinStore.isSupportedFileURL($0) }
    }

    private func setDropHighlight(_ active: Bool) {
        isDragHighlighted = active
        needsDisplay = true
        onDragHighlightChanged?(active)
    }

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        let urls = supportedURLs(from: sender)
        guard !urls.isEmpty else { return [] }
        setDropHighlight(true)
        return .copy
    }

    override func draggingExited(_ sender: NSDraggingInfo?) {
        setDropHighlight(false)
    }

    override func draggingEnded(_ sender: NSDraggingInfo) {
        setDropHighlight(false)
    }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        setDropHighlight(false)
        let urls = supportedURLs(from: sender)
        guard !urls.isEmpty else { return false }
        onDropPackURLs?(urls)
        return true
    }
}

/// Adaptive header strip hosting the 4-tab SF Symbols switcher.
private final class TabHeaderBarView: NSView {
    override var wantsUpdateLayer: Bool { true }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func updateLayer() {
        effectiveAppearance.performAsCurrentDrawingAppearance {
            layer?.backgroundColor = PrefsPalette.headerBarColor(for: effectiveAppearance).cgColor
        }
    }
}

/// Appearance-aware `12pt` rounded grouped card container inspired by macOS Sonoma/Sequoia System Settings.
private final class GroupedCardView: NSView {
    var isDropHighlighted: Bool = false {
        didSet { needsDisplay = true }
    }

    override var wantsUpdateLayer: Bool { true }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func updateLayer() {
        effectiveAppearance.performAsCurrentDrawingAppearance {
            layer?.cornerRadius = 12.0
            layer?.masksToBounds = true
            layer?.backgroundColor = PrefsPalette.cardSurfaceColor(for: effectiveAppearance).cgColor
            if isDropHighlighted {
                layer?.borderWidth = 1.75
                layer?.borderColor = NSColor.controlAccentColor.cgColor
            } else {
                layer?.borderWidth = 1.0
                layer?.borderColor = PrefsPalette.cardBorderColor(for: effectiveAppearance).cgColor
            }
        }
    }
}

/// Subtle `1pt` adaptive hairline separator used inside grouped cards and beneath the tab header.
private final class HairlineDividerView: NSView {
    override var wantsUpdateLayer: Bool { true }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        translatesAutoresizingMaskIntoConstraints = false
        heightAnchor.constraint(equalToConstant: 1.0).isActive = true
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func updateLayer() {
        effectiveAppearance.performAsCurrentDrawingAppearance {
            layer?.backgroundColor = PrefsPalette.hairlineDividerColor(for: effectiveAppearance).cgColor
        }
    }
}

/// Rounded subtle pill container for live numeric readouts (e.g. `100%`) and the version badge.
private final class ValuePillView: NSView {
    let label: NSTextField

    override var wantsUpdateLayer: Bool { true }

    init(text: String, monospaced: Bool = true, minWidth: CGFloat? = nil) {
        let lbl = NSTextField(labelWithString: text)
        lbl.font = monospaced
            ? .monospacedDigitSystemFont(ofSize: 11.5, weight: .medium)
            : .systemFont(ofSize: 11.5, weight: .medium)
        lbl.textColor = .secondaryLabelColor
        lbl.alignment = .center
        lbl.lineBreakMode = .byTruncatingTail
        lbl.translatesAutoresizingMaskIntoConstraints = false
        self.label = lbl

        super.init(frame: .zero)
        wantsLayer = true
        translatesAutoresizingMaskIntoConstraints = false
        addSubview(lbl)
        NSLayoutConstraint.activate([
            lbl.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 8),
            lbl.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -8),
            lbl.topAnchor.constraint(equalTo: topAnchor, constant: 3),
            lbl.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -3)
        ])
        if let minWidth {
            widthAnchor.constraint(greaterThanOrEqualToConstant: minWidth).isActive = true
        }
        setContentHuggingPriority(.required, for: .horizontal)
        setContentCompressionResistancePriority(.required, for: .horizontal)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func updateLayer() {
        effectiveAppearance.performAsCurrentDrawingAppearance {
            layer?.cornerRadius = 6.0
            layer?.backgroundColor = PrefsPalette.badgeBackgroundColor(for: effectiveAppearance).cgColor
        }
    }
}

/// Circular green/amber status indicator dot for Input Monitoring permission state.
private final class StatusDotView: NSView {
    var dotColor: NSColor = .systemGreen {
        didSet { needsDisplay = true }
    }

    override var wantsUpdateLayer: Bool { true }

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            widthAnchor.constraint(equalToConstant: 9),
            heightAnchor.constraint(equalToConstant: 9)
        ])
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func updateLayer() {
        effectiveAppearance.performAsCurrentDrawingAppearance {
            layer?.cornerRadius = 4.5
            layer?.backgroundColor = dotColor.cgColor
        }
    }
}

/// Modern macOS Sonoma/Sequoia toolbar-style tab pill button with SF Symbol + crisp label.
private final class TabPillButton: NSControl {
    let tabID: PreferencesWindowController.TabID
    private let iconView: NSImageView
    private let titleLabel: NSTextField
    private var isSelectedTab: Bool = false

    override var wantsUpdateLayer: Bool { true }

    init(tabID: PreferencesWindowController.TabID, symbolName: String, title: String) {
        self.tabID = tabID

        let iv = NSImageView()
        iv.translatesAutoresizingMaskIntoConstraints = false
        iv.imageScaling = .scaleProportionallyDown
        if let sym = NSImage(systemSymbolName: symbolName, accessibilityDescription: title) {
            let cfg = NSImage.SymbolConfiguration(pointSize: 15, weight: .medium)
            let styled = sym.withSymbolConfiguration(cfg) ?? sym
            styled.isTemplate = true
            iv.image = styled
        }
        self.iconView = iv

        let lbl = NSTextField(labelWithString: title)
        lbl.font = .systemFont(ofSize: 11, weight: .medium)
        lbl.alignment = .center
        lbl.lineBreakMode = .byTruncatingTail
        lbl.translatesAutoresizingMaskIntoConstraints = false
        self.titleLabel = lbl

        super.init(frame: .zero)
        wantsLayer = true
        translatesAutoresizingMaskIntoConstraints = false
        setAccessibilityRole(.radioButton)
        setAccessibilityLabel(title)

        let stack = NSStackView(views: [iv, lbl])
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 3
        stack.translatesAutoresizingMaskIntoConstraints = false
        addSubview(stack)

        NSLayoutConstraint.activate([
            heightAnchor.constraint(equalToConstant: 44),
            iv.heightAnchor.constraint(equalToConstant: 18),
            stack.centerXAnchor.constraint(equalTo: centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: centerYAnchor),
            stack.leadingAnchor.constraint(greaterThanOrEqualTo: leadingAnchor, constant: 6),
            stack.trailingAnchor.constraint(lessThanOrEqualTo: trailingAnchor, constant: -6)
        ])
        applySelectedStyle(false)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    func setSelected(_ selected: Bool) {
        isSelectedTab = selected
        applySelectedStyle(selected)
        needsDisplay = true
    }

    private func applySelectedStyle(_ selected: Bool) {
        iconView.contentTintColor = selected ? .controlAccentColor : .secondaryLabelColor
        titleLabel.textColor = selected ? .controlAccentColor : .secondaryLabelColor
        titleLabel.font = .systemFont(ofSize: 11, weight: selected ? .semibold : .medium)
    }

    override func updateLayer() {
        effectiveAppearance.performAsCurrentDrawingAppearance {
            layer?.cornerRadius = 9.0
            if isSelectedTab {
                layer?.backgroundColor = PrefsPalette.activeTabFillColor(for: effectiveAppearance).cgColor
                layer?.borderWidth = 1.0
                layer?.borderColor = PrefsPalette.activeTabBorderColor(for: effectiveAppearance).cgColor
            } else {
                layer?.backgroundColor = NSColor.clear.cgColor
                layer?.borderWidth = 0.0
                layer?.borderColor = nil
            }
        }
    }

    override func mouseDown(with event: NSEvent) {
        sendAction(action, to: target)
    }
}

// MARK: - Modern 4-Tab Grouped-Card Preferences Window (`540 × 470`)

/// Modern macOS Sonoma/Sequoia System-Settings-inspired 4-tab grouped-card Preferences window.
public final class PreferencesWindowController: NSWindowController, NSWindowDelegate {
    public enum TabID: String, CaseIterable {
        case appearance = "appearance"
        case interaction = "interaction"
        case windowObs = "window_obs"
        case general = "general"

        /// Accepts legacy tab names (e.g. `"system"`, `"obs"`, `"window"`) cleanly.
        public static func parse(_ raw: String) -> TabID? {
            switch raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() {
            case "appearance": return .appearance
            case "interaction": return .interaction
            case "window_obs", "window", "obs": return .windowObs
            case "general", "system": return .general
            default: return nil
            }
        }
    }

    public struct Actions {
        // Tab 1: Appearance
        public var selectBreedID: (String) -> Void
        public var importCustomPackPanel: () -> Void
        public var importPackURLs: ([URL]) -> Void
        public var deleteActiveCustomSkin: () -> Void
        public var openSkinWorkshop: () -> Void
        public var setShowPeripherals: (Bool) -> Void
        public var selectKbThemeID: (String) -> Void
        public var setScale: (CGFloat) -> Void
        public var resetScaleTo100: () -> Void
        public var flushScalePersistence: () -> Void
        public var setWindowOpacity: (Double) -> Void
        public var setHorizontalFlip: (Bool) -> Void

        // Tab 2: Interaction
        public var setShowBubbles: (Bool) -> Void
        public var setMouseClickBubbles: (Bool) -> Void
        public var setSoundEnabled: (Bool) -> Void
        public var setAutoHeadphonesOnMusic: (Bool) -> Void
        public var setFrisbeeEnabled: (Bool) -> Void
        public var throwFrisbeeNow: () -> Void

        // Tab 3: Window & OBS
        public var setAlwaysOnTop: (Bool) -> Void
        public var setClickThrough: (Bool) -> Void
        public var setAutoHideFullscreen: (Bool) -> Void
        public var selectBackdropMode: (ObsBackdropMode) -> Void

        // Tab 4: General
        public var setLaunchAtLogin: (Bool) -> Void
        public var selectLanguage: (AppLanguage) -> Void
        public var openPermissionSettings: () -> Void
        public var openGitHubHomepage: () -> Void
        public var resetAllDefaults: () -> Void

        public init(
            selectBreedID: @escaping (String) -> Void,
            importCustomPackPanel: @escaping () -> Void,
            importPackURLs: @escaping ([URL]) -> Void,
            deleteActiveCustomSkin: @escaping () -> Void,
            openSkinWorkshop: @escaping () -> Void,
            setShowPeripherals: @escaping (Bool) -> Void,
            selectKbThemeID: @escaping (String) -> Void,
            setScale: @escaping (CGFloat) -> Void,
            resetScaleTo100: @escaping () -> Void,
            flushScalePersistence: @escaping () -> Void,
            setWindowOpacity: @escaping (Double) -> Void,
            setHorizontalFlip: @escaping (Bool) -> Void,
            setShowBubbles: @escaping (Bool) -> Void,
            setMouseClickBubbles: @escaping (Bool) -> Void,
            setSoundEnabled: @escaping (Bool) -> Void,
            setAutoHeadphonesOnMusic: @escaping (Bool) -> Void,
            setFrisbeeEnabled: @escaping (Bool) -> Void,
            throwFrisbeeNow: @escaping () -> Void,
            setAlwaysOnTop: @escaping (Bool) -> Void,
            setClickThrough: @escaping (Bool) -> Void,
            setAutoHideFullscreen: @escaping (Bool) -> Void,
            selectBackdropMode: @escaping (ObsBackdropMode) -> Void,
            setLaunchAtLogin: @escaping (Bool) -> Void,
            selectLanguage: @escaping (AppLanguage) -> Void,
            openPermissionSettings: @escaping () -> Void,
            openGitHubHomepage: @escaping () -> Void,
            resetAllDefaults: @escaping () -> Void
        ) {
            self.selectBreedID = selectBreedID
            self.importCustomPackPanel = importCustomPackPanel
            self.importPackURLs = importPackURLs
            self.deleteActiveCustomSkin = deleteActiveCustomSkin
            self.openSkinWorkshop = openSkinWorkshop
            self.setShowPeripherals = setShowPeripherals
            self.selectKbThemeID = selectKbThemeID
            self.setScale = setScale
            self.resetScaleTo100 = resetScaleTo100
            self.flushScalePersistence = flushScalePersistence
            self.setWindowOpacity = setWindowOpacity
            self.setHorizontalFlip = setHorizontalFlip
            self.setShowBubbles = setShowBubbles
            self.setMouseClickBubbles = setMouseClickBubbles
            self.setSoundEnabled = setSoundEnabled
            self.setAutoHeadphonesOnMusic = setAutoHeadphonesOnMusic
            self.setFrisbeeEnabled = setFrisbeeEnabled
            self.throwFrisbeeNow = throwFrisbeeNow
            self.setAlwaysOnTop = setAlwaysOnTop
            self.setClickThrough = setClickThrough
            self.setAutoHideFullscreen = setAutoHideFullscreen
            self.selectBackdropMode = selectBackdropMode
            self.setLaunchAtLogin = setLaunchAtLogin
            self.selectLanguage = selectLanguage
            self.openPermissionSettings = openPermissionSettings
            self.openGitHubHomepage = openGitHubHomepage
            self.resetAllDefaults = resetAllDefaults
        }
    }

    public struct StateProvider {
        // Tab 1: Appearance
        public var currentBreedID: () -> String
        public var currentBreedDisplayName: () -> String
        public var customSkins: () -> [CustomSkinSummary]
        public var isShowPeripherals: () -> Bool
        public var currentKbThemeID: () -> String
        public var customKbThemes: () -> [CustomKbThemeSummary]
        public var currentScale: () -> CGFloat
        public var currentWindowOpacity: () -> Double
        public var isHorizontalFlip: () -> Bool

        // Tab 2: Interaction
        public var isShowBubbles: () -> Bool
        public var isMouseClickBubbles: () -> Bool
        public var isSoundEnabled: () -> Bool
        public var isAutoHeadphonesOnMusic: () -> Bool
        public var isFrisbeeEnabled: () -> Bool
        public var isFrisbeeSupported: () -> Bool

        // Tab 3: Window & OBS
        public var isAlwaysOnTop: () -> Bool
        public var isClickThrough: () -> Bool
        public var isAutoHideFullscreen: () -> Bool
        public var currentBackdropMode: () -> ObsBackdropMode

        // Tab 4: General
        public var isLaunchAtLogin: () -> Bool
        public var launchAtLoginNote: () -> String?
        public var currentLanguage: () -> AppLanguage
        public var permissionSnapshot: () -> InputPermissionSnapshot
        public var appVersionString: () -> String

        public init(
            currentBreedID: @escaping () -> String,
            currentBreedDisplayName: @escaping () -> String,
            customSkins: @escaping () -> [CustomSkinSummary],
            isShowPeripherals: @escaping () -> Bool,
            currentKbThemeID: @escaping () -> String,
            customKbThemes: @escaping () -> [CustomKbThemeSummary],
            currentScale: @escaping () -> CGFloat,
            currentWindowOpacity: @escaping () -> Double,
            isHorizontalFlip: @escaping () -> Bool,
            isShowBubbles: @escaping () -> Bool,
            isMouseClickBubbles: @escaping () -> Bool,
            isSoundEnabled: @escaping () -> Bool,
            isAutoHeadphonesOnMusic: @escaping () -> Bool,
            isFrisbeeEnabled: @escaping () -> Bool,
            isFrisbeeSupported: @escaping () -> Bool,
            isAlwaysOnTop: @escaping () -> Bool,
            isClickThrough: @escaping () -> Bool,
            isAutoHideFullscreen: @escaping () -> Bool,
            currentBackdropMode: @escaping () -> ObsBackdropMode,
            isLaunchAtLogin: @escaping () -> Bool,
            launchAtLoginNote: @escaping () -> String?,
            currentLanguage: @escaping () -> AppLanguage,
            permissionSnapshot: @escaping () -> InputPermissionSnapshot,
            appVersionString: @escaping () -> String = {
                (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "1.0.0"
            }
        ) {
            self.currentBreedID = currentBreedID
            self.currentBreedDisplayName = currentBreedDisplayName
            self.customSkins = customSkins
            self.isShowPeripherals = isShowPeripherals
            self.currentKbThemeID = currentKbThemeID
            self.customKbThemes = customKbThemes
            self.currentScale = currentScale
            self.currentWindowOpacity = currentWindowOpacity
            self.isHorizontalFlip = isHorizontalFlip
            self.isShowBubbles = isShowBubbles
            self.isMouseClickBubbles = isMouseClickBubbles
            self.isSoundEnabled = isSoundEnabled
            self.isAutoHeadphonesOnMusic = isAutoHeadphonesOnMusic
            self.isFrisbeeEnabled = isFrisbeeEnabled
            self.isFrisbeeSupported = isFrisbeeSupported
            self.isAlwaysOnTop = isAlwaysOnTop
            self.isClickThrough = isClickThrough
            self.isAutoHideFullscreen = isAutoHideFullscreen
            self.currentBackdropMode = currentBackdropMode
            self.isLaunchAtLogin = isLaunchAtLogin
            self.launchAtLoginNote = launchAtLoginNote
            self.currentLanguage = currentLanguage
            self.permissionSnapshot = permissionSnapshot
            self.appVersionString = appVersionString
        }
    }

    public static let windowContentSize = NSSize(width: 540, height: 470)

    private let actions: Actions
    private let state: StateProvider
    private let l10n: LocalizationManager
    private let appIconProvider: (() -> NSImage?)?

    private let breedOrder = Breed.allCases
    private let kbThemes = KeyboardTheme.allCases
    private let backdropModes = ObsBackdropMode.allCases
    private let selectableLanguages: [AppLanguage] = [.zhHans, .en, .ru]

    public private(set) var selectedTabID: TabID = .appearance

    private var tabButtons: [TabID: TabPillButton] = [:]
    private var tabPanels: [TabID: NSView] = [:]

    // Tab 1: Appearance controls
    private var brandSummaryLabel: NSTextField!
    private var skinCardView: GroupedCardView!
    private var breedPopup: NSPopUpButton!
    private var deleteCustomSkinButton: NSButton!
    private var showPeripheralsSwitch: NSSwitch!
    private var kbThemePopup: NSPopUpButton!
    private var scaleSlider: NSSlider!
    private var scaleValueLabel: NSTextField!
    private var opacitySlider: NSSlider!
    private var opacityValueLabel: NSTextField!
    private var horizontalFlipSwitch: NSSwitch!

    // Tab 2: Interaction controls
    private var showBubblesSwitch: NSSwitch!
    private var mouseBubblesSwitch: NSSwitch!
    private var mechSoundSwitch: NSSwitch!
    private var autoHeadphonesSwitch: NSSwitch!
    private var frisbeeSwitch: NSSwitch!
    private var throwNowButton: NSButton!

    // Tab 3: Window & OBS controls
    private var alwaysOnTopSwitch: NSSwitch!
    private var clickThroughSwitch: NSSwitch!
    private var edgeDodgeSwitch: NSSwitch!
    private var backdropModePopup: NSPopUpButton!

    // Tab 4: General controls
    private var launchAtLoginSwitch: NSSwitch!
    private var launchAtLoginSubLabel: NSTextField!
    private var languagePopup: NSPopUpButton!
    private var permissionDot: StatusDotView!
    private var permissionStatusLabel: NSTextField!
    private var openSettingsButton: NSButton!
    private var versionBadgePill: ValuePillView!

    public init(
        actions: Actions,
        state: StateProvider,
        l10n: LocalizationManager = .shared,
        appIconProvider: (() -> NSImage?)? = nil
    ) {
        self.actions = actions
        self.state = state
        self.l10n = l10n
        self.appIconProvider = appIconProvider

        let win = NSWindow(
            contentRect: NSRect(origin: .zero, size: Self.windowContentSize),
            styleMask: [.titled, .closable],
            backing: .buffered,
            defer: false
        )
        win.title = l10n.string(.prefsWindowTitle)
        win.isReleasedWhenClosed = false
        win.level = .floating
        win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]

        super.init(window: win)
        win.delegate = self
        buildUI()
        selectTab(.appearance)
        refresh()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    public func present(tab: TabID? = nil) {
        if let tab {
            selectTab(tab)
        }
        refresh()
        window?.center()
        NSApp.activate(ignoringOtherApps: true)
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
        window?.orderFrontRegardless()
    }

    public func selectTab(_ tab: TabID) {
        selectedTabID = tab
        for (id, btn) in tabButtons {
            btn.setSelected(id == tab)
        }
        for (id, panel) in tabPanels {
            panel.isHidden = (id != tab)
        }
        window?.contentView?.layoutSubtreeIfNeeded()
    }

    public func selectTab(named raw: String) {
        if let tab = TabID.parse(raw) {
            selectTab(tab)
        }
    }

    public func rebuildLocalizedUI() {
        window?.title = l10n.string(.prefsWindowTitle)
        buildUI()
        selectTab(selectedTabID)
        refresh()
    }

    public func refresh() {
        // Tab 1: Appearance
        rebuildBreedPopup()
        rebuildKbThemePopup()

        let activeBreedID = state.currentBreedID()
        let isCustomSkinActive = (Breed(rawValue: activeBreedID) == nil)
        deleteCustomSkinButton.isHidden = !isCustomSkinActive

        let kbLabel = activeKbThemeDisplayName()
        brandSummaryLabel.stringValue = "\(state.currentBreedDisplayName()) · \(kbLabel)"

        showPeripheralsSwitch.state = state.isShowPeripherals() ? .on : .off
        updateScaleDisplay(state.currentScale())
        updateOpacityDisplay(state.currentWindowOpacity())
        horizontalFlipSwitch.state = state.isHorizontalFlip() ? .on : .off

        // Tab 2: Interaction
        showBubblesSwitch.state = state.isShowBubbles() ? .on : .off
        mouseBubblesSwitch.state = state.isMouseClickBubbles() ? .on : .off
        mechSoundSwitch.state = state.isSoundEnabled() ? .on : .off
        autoHeadphonesSwitch.state = state.isAutoHeadphonesOnMusic() ? .on : .off
        let frisbeeOn = state.isFrisbeeEnabled()
        frisbeeSwitch.state = frisbeeOn ? .on : .off
        throwNowButton.isEnabled = frisbeeOn && state.isFrisbeeSupported()

        // Tab 3: Window & OBS
        alwaysOnTopSwitch.state = state.isAlwaysOnTop() ? .on : .off
        clickThroughSwitch.state = state.isClickThrough() ? .on : .off
        edgeDodgeSwitch.state = state.isAutoHideFullscreen() ? .on : .off
        if let idx = backdropModes.firstIndex(of: state.currentBackdropMode()) {
            backdropModePopup.selectItem(at: idx)
        }

        // Tab 4: General
        launchAtLoginSwitch.state = state.isLaunchAtLogin() ? .on : .off
        if let note = state.launchAtLoginNote(), !note.isEmpty {
            launchAtLoginSubLabel.stringValue = note
        } else {
            launchAtLoginSubLabel.stringValue = l10n.string(.prefsRowLaunchAtLoginSub)
        }

        let resolvedLang = state.currentLanguage().resolved()
        let langSelection: AppLanguage = {
            switch resolvedLang {
            case .zhHans: return .zhHans
            case .en: return .en
            case .ru: return .ru
            }
        }()
        if let idx = selectableLanguages.firstIndex(of: langSelection) {
            languagePopup.selectItem(at: idx)
        }

        let perm = state.permissionSnapshot()
        let permReady = !perm.shouldShowSettingsAction
        permissionDot.dotColor = permReady ? .systemGreen : .systemOrange
        if perm.needsRestartToApply {
            permissionStatusLabel.stringValue = l10n.string(.prefsPermRowNeedsRestart)
            openSettingsButton.title = l10n.string(.permActionRelaunch)
        } else if permReady {
            permissionStatusLabel.stringValue = l10n.string(.prefsPermRowGranted)
            openSettingsButton.title = l10n.string(.prefsPermOpenSettingsEllipsis)
        } else {
            permissionStatusLabel.stringValue = l10n.string(.prefsPermRowNeedsAuth)
            openSettingsButton.title = l10n.string(.prefsPermOpenSettingsEllipsis)
        }

        versionBadgePill.label.stringValue = "PotePup v\(state.appVersionString())"
    }

    /// Lightweight scale-only sync for external scale changes (scroll wheel) without rebuilding menus.
    public func updateScaleDisplay(_ rawScale: CGFloat) {
        let clamped = WindowSizePreset.clampSliderScale(rawScale)
        if abs(scaleSlider.doubleValue - Double(clamped)) > 0.0005 {
            scaleSlider.doubleValue = Double(clamped)
        }
        let text = "\(Int((clamped * 100).rounded()))%"
        if scaleValueLabel.stringValue != text {
            scaleValueLabel.stringValue = text
        }
    }

    private func updateOpacityDisplay(_ rawOpacity: Double) {
        let clamped = min(1.0, max(0.30, rawOpacity))
        if abs(opacitySlider.doubleValue - clamped) > 0.0005 {
            opacitySlider.doubleValue = clamped
        }
        let text = "\(Int((clamped * 100).rounded()))%"
        if opacityValueLabel.stringValue != text {
            opacityValueLabel.stringValue = text
        }
    }

    /// Exposes the currently visible tab container view for automated layout & snapshot verification.
    public var activeTabContentView: NSView? {
        tabPanels[selectedTabID]
    }

    /// Exposes whether the conditional custom-skin Delete button is currently visible (for tests).
    public var isDeleteCustomSkinButtonVisible: Bool {
        !(deleteCustomSkinButton?.isHidden ?? true)
    }

    // MARK: - NSWindowDelegate

    public func windowWillClose(_ notification: Notification) {
        actions.flushScalePersistence()
    }

    // MARK: - UI Construction

    private func buildUI() {
        guard let win = window else { return }

        tabButtons.removeAll()
        tabPanels.removeAll()

        let root = PackDropContainerView(frame: NSRect(origin: .zero, size: Self.windowContentSize))
        root.translatesAutoresizingMaskIntoConstraints = false
        root.onDropPackURLs = { [weak self] urls in
            self?.actions.importPackURLs(urls)
        }
        root.onDragHighlightChanged = { [weak self] active in
            self?.skinCardView?.isDropHighlighted = active
        }

        // Top 4-Tab Segmented/Toolbar Switcher
        let headerBar = TabHeaderBarView()
        headerBar.translatesAutoresizingMaskIntoConstraints = false

        let tabSpecs: [(TabID, String, L10nKey)] = [
            (.appearance, "paintbrush.fill", .prefsTabAppearance),
            (.interaction, "hand.tap.fill", .prefsTabInteraction),
            (.windowObs, "macwindow", .prefsTabWindowObs),
            (.general, "gearshape.fill", .prefsTabGeneral)
        ]

        var pills: [NSView] = []
        for (id, symbol, titleKey) in tabSpecs {
            let btn = TabPillButton(tabID: id, symbolName: symbol, title: l10n.string(titleKey))
            btn.target = self
            btn.action = #selector(handleTabButtonClicked(_:))
            tabButtons[id] = btn
            pills.append(btn)
        }

        let tabStack = NSStackView(views: pills)
        tabStack.orientation = .horizontal
        tabStack.alignment = .centerY
        tabStack.distribution = .fillEqually
        tabStack.spacing = 8
        tabStack.translatesAutoresizingMaskIntoConstraints = false
        headerBar.addSubview(tabStack)

        let headerDivider = HairlineDividerView()

        // Tab content host
        let contentHost = NSView()
        contentHost.translatesAutoresizingMaskIntoConstraints = false

        let tabViews: [(TabID, NSView)] = [
            (.appearance, buildAppearanceTab()),
            (.interaction, buildInteractionTab()),
            (.windowObs, buildWindowObsTab()),
            (.general, buildGeneralTab())
        ]

        for (id, view) in tabViews {
            view.translatesAutoresizingMaskIntoConstraints = false
            view.isHidden = (id != selectedTabID)
            contentHost.addSubview(view)
            NSLayoutConstraint.activate([
                view.topAnchor.constraint(equalTo: contentHost.topAnchor),
                view.leadingAnchor.constraint(equalTo: contentHost.leadingAnchor),
                view.trailingAnchor.constraint(equalTo: contentHost.trailingAnchor),
                view.bottomAnchor.constraint(equalTo: contentHost.bottomAnchor)
            ])
            tabPanels[id] = view
        }

        root.addSubview(headerBar)
        root.addSubview(headerDivider)
        root.addSubview(contentHost)

        NSLayoutConstraint.activate([
            root.widthAnchor.constraint(equalToConstant: Self.windowContentSize.width),
            root.heightAnchor.constraint(equalToConstant: Self.windowContentSize.height),

            headerBar.topAnchor.constraint(equalTo: root.topAnchor),
            headerBar.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            headerBar.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            headerBar.heightAnchor.constraint(equalToConstant: 60),

            tabStack.leadingAnchor.constraint(equalTo: headerBar.leadingAnchor, constant: 18),
            tabStack.trailingAnchor.constraint(equalTo: headerBar.trailingAnchor, constant: -18),
            tabStack.centerYAnchor.constraint(equalTo: headerBar.centerYAnchor),

            headerDivider.topAnchor.constraint(equalTo: headerBar.bottomAnchor),
            headerDivider.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            headerDivider.trailingAnchor.constraint(equalTo: root.trailingAnchor),

            contentHost.topAnchor.constraint(equalTo: headerDivider.bottomAnchor),
            contentHost.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            contentHost.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            contentHost.bottomAnchor.constraint(equalTo: root.bottomAnchor)
        ])

        win.contentView = root
        win.setContentSize(Self.windowContentSize)
        root.layoutSubtreeIfNeeded()
    }

    // MARK: - Tab 1: Appearance

    private func buildAppearanceTab() -> NSView {
        // 1. Brand Strip Card
        let brandCard = GroupedCardView()
        brandCard.translatesAutoresizingMaskIntoConstraints = false

        let iconView = NSImageView()
        iconView.translatesAutoresizingMaskIntoConstraints = false
        iconView.imageScaling = .scaleProportionallyUpOrDown
        iconView.image = loadOfficialAppIcon()
        iconView.wantsLayer = true
        iconView.layer?.cornerRadius = 9.0
        iconView.layer?.masksToBounds = true
        NSLayoutConstraint.activate([
            iconView.widthAnchor.constraint(equalToConstant: 38),
            iconView.heightAnchor.constraint(equalToConstant: 38)
        ])

        let appTitle = NSTextField(labelWithString: l10n.string(.appName))
        appTitle.font = .systemFont(ofSize: 13.5, weight: .semibold)
        appTitle.textColor = .labelColor
        appTitle.lineBreakMode = .byTruncatingTail

        let summaryLbl = NSTextField(labelWithString: "")
        summaryLbl.font = .systemFont(ofSize: 11.5, weight: .regular)
        summaryLbl.textColor = .secondaryLabelColor
        summaryLbl.lineBreakMode = .byTruncatingTail
        brandSummaryLabel = summaryLbl

        let brandTextStack = NSStackView(views: [appTitle, summaryLbl])
        brandTextStack.orientation = .vertical
        brandTextStack.alignment = .leading
        brandTextStack.spacing = 1
        brandTextStack.translatesAutoresizingMaskIntoConstraints = false
        brandTextStack.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)

        let workshopBtn = makeActionButton(
            title: l10n.string(.prefsBrandWorkshopButton),
            action: #selector(handleOpenSkinWorkshop),
            controlSize: .regular
        )

        let brandRow = NSStackView(views: [iconView, brandTextStack, makeSpacer(), workshopBtn])
        brandRow.orientation = .horizontal
        brandRow.alignment = .centerY
        brandRow.spacing = 10
        brandRow.translatesAutoresizingMaskIntoConstraints = false
        brandCard.addSubview(brandRow)
        NSLayoutConstraint.activate([
            brandRow.leadingAnchor.constraint(equalTo: brandCard.leadingAnchor, constant: 12),
            brandRow.trailingAnchor.constraint(equalTo: brandCard.trailingAnchor, constant: -12),
            brandRow.topAnchor.constraint(equalTo: brandCard.topAnchor, constant: 8),
            brandRow.bottomAnchor.constraint(equalTo: brandCard.bottomAnchor, constant: -8)
        ])

        // 2. Dog Skin Card (with drop highlight + conditional Delete button)
        let breedPop = NSPopUpButton(frame: .zero, pullsDown: false)
        breedPop.controlSize = .regular
        breedPop.target = self
        breedPop.action = #selector(handleBreedPopupChanged(_:))
        breedPop.translatesAutoresizingMaskIntoConstraints = false
        breedPop.widthAnchor.constraint(equalToConstant: 128).isActive = true
        breedPopup = breedPop

        let importSkinBtn = makeActionButton(
            title: l10n.string(.prefsImportShort),
            action: #selector(handleImportCustomPack),
            controlSize: .small
        )

        let deleteBtn = makeActionButton(
            title: l10n.string(.prefsDeleteShort),
            action: #selector(handleDeleteActiveCustomSkin),
            controlSize: .small
        )
        deleteBtn.hasDestructiveAction = true
        deleteBtn.isHidden = true
        deleteCustomSkinButton = deleteBtn

        let skinRightStack = NSStackView(views: [breedPop, importSkinBtn, deleteBtn])
        skinRightStack.orientation = .horizontal
        skinRightStack.alignment = .centerY
        skinRightStack.spacing = 6
        skinRightStack.translatesAutoresizingMaskIntoConstraints = false

        let skinCard = makeGroupedCard(rows: [
            makeRow(
                title: l10n.string(.prefsRowCurrentSkin),
                subtitle: l10n.string(.prefsRowCurrentSkinSubtitle),
                trailing: skinRightStack,
                verticalPadding: 7
            )
        ])
        skinCardView = skinCard

        // 3. Mechanical Keyboard & Peripherals Card
        let periphSw = makeSwitch(action: #selector(handleShowPeripheralsChanged(_:)))
        showPeripheralsSwitch = periphSw

        let kbPop = NSPopUpButton(frame: .zero, pullsDown: false)
        kbPop.controlSize = .regular
        kbPop.target = self
        kbPop.action = #selector(handleKbThemeChanged(_:))
        kbPop.translatesAutoresizingMaskIntoConstraints = false
        kbPop.widthAnchor.constraint(equalToConstant: 122).isActive = true
        kbThemePopup = kbPop

        let importKbBtn = makeActionButton(
            title: l10n.string(.prefsImportKbPack),
            action: #selector(handleImportCustomPack),
            controlSize: .small
        )

        let kbRightStack = NSStackView(views: [kbPop, importKbBtn])
        kbRightStack.orientation = .horizontal
        kbRightStack.alignment = .centerY
        kbRightStack.spacing = 6
        kbRightStack.translatesAutoresizingMaskIntoConstraints = false

        let keyboardCard = makeGroupedCard(rows: [
            makeRow(
                title: l10n.string(.prefsRowShowKbMouse),
                subtitle: nil,
                trailing: periphSw,
                verticalPadding: 6
            ),
            makeRow(
                title: l10n.string(.prefsRowKbTheme),
                subtitle: nil,
                trailing: kbRightStack,
                verticalPadding: 6
            )
        ])

        // 4. Size & Orientation Card
        let sSlider = NSSlider(
            value: 1.0,
            minValue: Double(WindowSizePreset.minScale),
            maxValue: Double(WindowSizePreset.sliderMaxScale),
            target: self,
            action: #selector(handleScaleChanged(_:))
        )
        sSlider.isContinuous = true
        sSlider.controlSize = .small
        sSlider.translatesAutoresizingMaskIntoConstraints = false
        sSlider.widthAnchor.constraint(equalToConstant: 136).isActive = true
        scaleSlider = sSlider

        let sLabel = NSTextField(labelWithString: "100%")
        sLabel.font = .monospacedDigitSystemFont(ofSize: 12, weight: .medium)
        sLabel.textColor = .secondaryLabelColor
        sLabel.alignment = .right
        sLabel.translatesAutoresizingMaskIntoConstraints = false
        sLabel.widthAnchor.constraint(equalToConstant: 40).isActive = true
        scaleValueLabel = sLabel

        let resetScaleBtn = makeActionButton(
            title: "\(l10n.string(.commonReset)) 100%",
            action: #selector(handleResetScaleTo100),
            controlSize: .small
        )

        let scaleTrailing = NSStackView(views: [sSlider, sLabel, resetScaleBtn])
        scaleTrailing.orientation = .horizontal
        scaleTrailing.alignment = .centerY
        scaleTrailing.spacing = 8
        scaleTrailing.translatesAutoresizingMaskIntoConstraints = false

        let opSlider = NSSlider(
            value: 1.0,
            minValue: 0.30,
            maxValue: 1.00,
            target: self,
            action: #selector(handleOpacityChanged(_:))
        )
        opSlider.isContinuous = true
        opSlider.controlSize = .small
        opSlider.translatesAutoresizingMaskIntoConstraints = false
        opSlider.widthAnchor.constraint(equalToConstant: 136).isActive = true
        opacitySlider = opSlider

        let opLabel = NSTextField(labelWithString: "100%")
        opLabel.font = .monospacedDigitSystemFont(ofSize: 12, weight: .medium)
        opLabel.textColor = .secondaryLabelColor
        opLabel.alignment = .right
        opLabel.translatesAutoresizingMaskIntoConstraints = false
        opLabel.widthAnchor.constraint(equalToConstant: 40).isActive = true
        opacityValueLabel = opLabel

        let opacityTrailing = NSStackView(views: [opSlider, opLabel])
        opacityTrailing.orientation = .horizontal
        opacityTrailing.alignment = .centerY
        opacityTrailing.spacing = 8
        opacityTrailing.translatesAutoresizingMaskIntoConstraints = false

        let flipSw = makeSwitch(action: #selector(handleHorizontalFlipChanged(_:)))
        horizontalFlipSwitch = flipSw

        let sizeCard = makeGroupedCard(rows: [
            makeRow(
                title: l10n.string(.prefsRowPetScale),
                subtitle: nil,
                trailing: scaleTrailing,
                verticalPadding: 6
            ),
            makeRow(
                title: l10n.string(.prefsRowOpacity),
                subtitle: nil,
                trailing: opacityTrailing,
                verticalPadding: 6
            ),
            makeRow(
                title: l10n.string(.prefsRowMirrorFlip),
                subtitle: nil,
                trailing: flipSw,
                verticalPadding: 6
            )
        ])

        return wrapTabSections([
            brandCard,
            makeSection(title: l10n.string(.prefsCardDogSkin), card: skinCard),
            makeSection(title: l10n.string(.prefsCardKeyboard), card: keyboardCard),
            makeSection(title: l10n.string(.prefsCardSizeOrientation), card: sizeCard)
        ], sectionSpacing: 9, topInset: 11)
    }

    // MARK: - Tab 2: Interaction

    private func buildInteractionTab() -> NSView {
        // 1. Keyboard & Mouse Feedback Card
        let keyBubblesSw = makeSwitch(action: #selector(handleShowBubblesChanged(_:)))
        showBubblesSwitch = keyBubblesSw

        let mouseBubblesSw = makeSwitch(action: #selector(handleMouseBubblesChanged(_:)))
        mouseBubblesSwitch = mouseBubblesSw

        let soundSw = makeSwitch(action: #selector(handleMechSoundChanged(_:)))
        mechSoundSwitch = soundSw

        let feedbackCard = makeGroupedCard(rows: [
            makeRow(
                title: l10n.string(.prefsRowKeyBubbles),
                subtitle: l10n.string(.prefsRowKeyBubblesSub),
                trailing: keyBubblesSw,
                verticalPadding: 9
            ),
            makeRow(
                title: l10n.string(.prefsRowMouseBubbles),
                subtitle: l10n.string(.prefsRowMouseBubblesSub),
                trailing: mouseBubblesSw,
                verticalPadding: 9
            ),
            makeRow(
                title: l10n.string(.prefsRowMechAudio),
                subtitle: l10n.string(.prefsRowMechAudioSub),
                trailing: soundSw,
                verticalPadding: 9
            )
        ])

        // 2. Smart Companion Card
        let hpSw = makeSwitch(action: #selector(handleAutoHeadphonesChanged(_:)))
        autoHeadphonesSwitch = hpSw

        let throwBtn = makeActionButton(
            title: l10n.string(.prefsThrowNowButton),
            action: #selector(handleThrowFrisbeeNow),
            controlSize: .small
        )
        throwNowButton = throwBtn

        let frisbeeSw = makeSwitch(action: #selector(handleFrisbeeEnabledChanged(_:)))
        frisbeeSwitch = frisbeeSw

        let frisbeeTrailing = NSStackView(views: [throwBtn, frisbeeSw])
        frisbeeTrailing.orientation = .horizontal
        frisbeeTrailing.alignment = .centerY
        frisbeeTrailing.spacing = 10
        frisbeeTrailing.translatesAutoresizingMaskIntoConstraints = false

        let companionCard = makeGroupedCard(rows: [
            makeRow(
                title: l10n.string(.prefsRowAutoHeadphones),
                subtitle: l10n.string(.prefsRowAutoHeadphonesSub),
                trailing: hpSw,
                verticalPadding: 9
            ),
            makeRow(
                title: l10n.string(.prefsRowFrisbee),
                subtitle: l10n.string(.prefsRowFrisbeeSub),
                trailing: frisbeeTrailing,
                verticalPadding: 9
            )
        ])

        return wrapTabSections([
            makeSection(title: l10n.string(.prefsCardKeyMouseFeedback), card: feedbackCard),
            makeSection(title: l10n.string(.prefsCardSmartCompanion), card: companionCard)
        ], sectionSpacing: 14, topInset: 16)
    }

    // MARK: - Tab 3: Window & OBS

    private func buildWindowObsTab() -> NSView {
        // 1. Overlay Window Behavior Card
        let topSw = makeSwitch(action: #selector(handleAlwaysOnTopChanged(_:)))
        alwaysOnTopSwitch = topSw

        let lockSw = makeSwitch(action: #selector(handleClickThroughChanged(_:)))
        clickThroughSwitch = lockSw

        let dodgeSw = makeSwitch(action: #selector(handleEdgeDodgeChanged(_:)))
        edgeDodgeSwitch = dodgeSw

        let behaviorCard = makeGroupedCard(rows: [
            makeRow(
                title: l10n.string(.prefsRowAlwaysOnTop),
                subtitle: l10n.string(.prefsRowAlwaysOnTopSub),
                trailing: topSw,
                verticalPadding: 9
            ),
            makeRow(
                title: l10n.string(.prefsRowLockClickThrough),
                subtitle: l10n.string(.prefsRowLockClickThroughSub),
                trailing: lockSw,
                verticalPadding: 9
            ),
            makeRow(
                title: l10n.string(.prefsRowEdgeDodge),
                subtitle: l10n.string(.prefsRowEdgeDodgeSub),
                trailing: dodgeSw,
                verticalPadding: 9
            )
        ])

        // 2. OBS Streaming & Chroma Key Card
        let backdropPop = NSPopUpButton(frame: .zero, pullsDown: false)
        backdropPop.addItems(withTitles: backdropModes.map { localizedBackdropMode($0) })
        backdropPop.target = self
        backdropPop.action = #selector(handleBackdropModeChanged(_:))
        backdropPop.translatesAutoresizingMaskIntoConstraints = false
        backdropPop.widthAnchor.constraint(equalToConstant: 214).isActive = true
        backdropModePopup = backdropPop

        let hintLbl = NSTextField(wrappingLabelWithString: l10n.string(.prefsObsHintLine))
        hintLbl.font = .systemFont(ofSize: 11, weight: .regular)
        hintLbl.textColor = .secondaryLabelColor
        hintLbl.maximumNumberOfLines = 2
        hintLbl.lineBreakMode = .byWordWrapping
        hintLbl.translatesAutoresizingMaskIntoConstraints = false

        let hintRow = NSView()
        hintRow.translatesAutoresizingMaskIntoConstraints = false
        hintRow.addSubview(hintLbl)
        NSLayoutConstraint.activate([
            hintLbl.leadingAnchor.constraint(equalTo: hintRow.leadingAnchor, constant: 14),
            hintLbl.trailingAnchor.constraint(equalTo: hintRow.trailingAnchor, constant: -14),
            hintLbl.topAnchor.constraint(equalTo: hintRow.topAnchor, constant: 8),
            hintLbl.bottomAnchor.constraint(equalTo: hintRow.bottomAnchor, constant: -9)
        ])

        let obsCard = makeGroupedCard(rows: [
            makeRow(
                title: l10n.string(.prefsRowBackdropMode),
                subtitle: nil,
                trailing: backdropPop,
                verticalPadding: 9
            ),
            hintRow
        ])

        return wrapTabSections([
            makeSection(title: l10n.string(.prefsCardWindowBehavior), card: behaviorCard),
            makeSection(title: l10n.string(.prefsCardObsChroma), card: obsCard)
        ], sectionSpacing: 14, topInset: 16)
    }

    // MARK: - Tab 4: General

    private func buildGeneralTab() -> NSView {
        // 1. System & Language Card
        let loginSw = makeSwitch(action: #selector(handleLaunchAtLoginChanged(_:)))
        launchAtLoginSwitch = loginSw

        let loginRow = makeRowWithExposedSubtitle(
            title: l10n.string(.prefsRowLaunchAtLogin),
            subtitle: l10n.string(.prefsRowLaunchAtLoginSub),
            trailing: loginSw,
            verticalPadding: 9
        )
        launchAtLoginSubLabel = loginRow.subtitleLabel

        let langPop = NSPopUpButton(frame: .zero, pullsDown: false)
        langPop.addItems(withTitles: selectableLanguages.map { localizedLanguage($0) })
        langPop.target = self
        langPop.action = #selector(handleLanguageChanged(_:))
        langPop.translatesAutoresizingMaskIntoConstraints = false
        langPop.widthAnchor.constraint(equalToConstant: 152).isActive = true
        languagePopup = langPop

        let systemCard = makeGroupedCard(rows: [
            loginRow.view,
            makeRow(
                title: l10n.string(.prefsRowLanguage),
                subtitle: l10n.string(.prefsRowLanguageSub),
                trailing: langPop,
                verticalPadding: 9
            )
        ])

        // 2. System Permissions Card (single crisp status row + green/amber dot + 1 button)
        let dot = StatusDotView()
        permissionDot = dot

        let permLbl = NSTextField(labelWithString: l10n.string(.prefsPermRowGranted))
        permLbl.font = .systemFont(ofSize: 13, weight: .medium)
        permLbl.textColor = .labelColor
        permLbl.lineBreakMode = .byTruncatingTail
        permLbl.translatesAutoresizingMaskIntoConstraints = false
        permLbl.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        permissionStatusLabel = permLbl

        let settingsBtn = makeActionButton(
            title: l10n.string(.prefsPermOpenSettingsEllipsis),
            action: #selector(handleOpenPermissionSettings),
            controlSize: .regular
        )
        openSettingsButton = settingsBtn

        let permRowView = NSView()
        permRowView.translatesAutoresizingMaskIntoConstraints = false
        let permRowStack = NSStackView(views: [dot, permLbl, makeSpacer(), settingsBtn])
        permRowStack.orientation = .horizontal
        permRowStack.alignment = .centerY
        permRowStack.spacing = 9
        permRowStack.translatesAutoresizingMaskIntoConstraints = false
        permRowView.addSubview(permRowStack)
        NSLayoutConstraint.activate([
            permRowStack.leadingAnchor.constraint(equalTo: permRowView.leadingAnchor, constant: 14),
            permRowStack.trailingAnchor.constraint(equalTo: permRowView.trailingAnchor, constant: -14),
            permRowStack.topAnchor.constraint(equalTo: permRowView.topAnchor, constant: 10),
            permRowStack.bottomAnchor.constraint(equalTo: permRowView.bottomAnchor, constant: -10)
        ])

        let permCard = makeGroupedCard(rows: [permRowView])

        // 3. About & Reset Footer Strip Card
        let verPill = ValuePillView(text: "PotePup v1.0.0", monospaced: true)
        versionBadgePill = verPill

        let ghBtn = makeActionButton(
            title: l10n.string(.prefsGithubHomepage),
            action: #selector(handleOpenGitHubHomepage),
            controlSize: .small
        )

        let resetBtn = makeActionButton(
            title: l10n.string(.prefsResetDefaultsButton),
            action: #selector(handleResetAllDefaults),
            controlSize: .small
        )

        let footerRowView = NSView()
        footerRowView.translatesAutoresizingMaskIntoConstraints = false
        let footerStack = NSStackView(views: [verPill, makeSpacer(), ghBtn, resetBtn])
        footerStack.orientation = .horizontal
        footerStack.alignment = .centerY
        footerStack.spacing = 8
        footerStack.translatesAutoresizingMaskIntoConstraints = false
        footerRowView.addSubview(footerStack)
        NSLayoutConstraint.activate([
            footerStack.leadingAnchor.constraint(equalTo: footerRowView.leadingAnchor, constant: 14),
            footerStack.trailingAnchor.constraint(equalTo: footerRowView.trailingAnchor, constant: -14),
            footerStack.topAnchor.constraint(equalTo: footerRowView.topAnchor, constant: 10),
            footerStack.bottomAnchor.constraint(equalTo: footerRowView.bottomAnchor, constant: -10)
        ])

        let footerCard = makeGroupedCard(rows: [footerRowView])

        return wrapTabSections([
            makeSection(title: l10n.string(.prefsCardSystemLang), card: systemCard),
            makeSection(title: l10n.string(.prefsCardPermissions), card: permCard),
            footerCard
        ], sectionSpacing: 16, topInset: 16)
    }

    // MARK: - Layout Builders

    private func makeSection(title: String, card: GroupedCardView) -> NSView {
        let header = NSTextField(labelWithString: title)
        header.font = .systemFont(ofSize: 11.5, weight: .semibold)
        header.textColor = .secondaryLabelColor
        header.lineBreakMode = .byTruncatingTail
        header.translatesAutoresizingMaskIntoConstraints = false

        let headerWrap = NSView()
        headerWrap.translatesAutoresizingMaskIntoConstraints = false
        headerWrap.addSubview(header)
        NSLayoutConstraint.activate([
            header.leadingAnchor.constraint(equalTo: headerWrap.leadingAnchor, constant: 6),
            header.trailingAnchor.constraint(lessThanOrEqualTo: headerWrap.trailingAnchor, constant: -6),
            header.topAnchor.constraint(equalTo: headerWrap.topAnchor),
            header.bottomAnchor.constraint(equalTo: headerWrap.bottomAnchor)
        ])

        let stack = NSStackView(views: [headerWrap, card])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 4
        stack.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            headerWrap.widthAnchor.constraint(equalTo: stack.widthAnchor),
            card.widthAnchor.constraint(equalTo: stack.widthAnchor)
        ])
        return stack
    }

    private func makeGroupedCard(rows: [NSView]) -> GroupedCardView {
        let card = GroupedCardView()
        card.translatesAutoresizingMaskIntoConstraints = false

        var arranged: [NSView] = []
        for (idx, row) in rows.enumerated() {
            if idx > 0 {
                let divWrap = NSView()
                divWrap.translatesAutoresizingMaskIntoConstraints = false
                let div = HairlineDividerView()
                divWrap.addSubview(div)
                NSLayoutConstraint.activate([
                    div.leadingAnchor.constraint(equalTo: divWrap.leadingAnchor, constant: 14),
                    div.trailingAnchor.constraint(equalTo: divWrap.trailingAnchor, constant: -14),
                    div.topAnchor.constraint(equalTo: divWrap.topAnchor),
                    div.bottomAnchor.constraint(equalTo: divWrap.bottomAnchor)
                ])
                arranged.append(divWrap)
            }
            arranged.append(row)
        }

        let stack = NSStackView(views: arranged)
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 0
        stack.translatesAutoresizingMaskIntoConstraints = false
        card.addSubview(stack)

        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: card.topAnchor),
            stack.leadingAnchor.constraint(equalTo: card.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: card.trailingAnchor),
            stack.bottomAnchor.constraint(equalTo: card.bottomAnchor)
        ])
        for item in arranged {
            item.widthAnchor.constraint(equalTo: stack.widthAnchor).isActive = true
        }
        return card
    }

    private func makeRow(
        title: String,
        subtitle: String?,
        trailing: NSView,
        verticalPadding: CGFloat
    ) -> NSView {
        makeRowWithExposedSubtitle(
            title: title,
            subtitle: subtitle,
            trailing: trailing,
            verticalPadding: verticalPadding
        ).view
    }

    private func makeRowWithExposedSubtitle(
        title: String,
        subtitle: String?,
        trailing: NSView,
        verticalPadding: CGFloat
    ) -> (view: NSView, subtitleLabel: NSTextField) {
        let row = NSView()
        row.translatesAutoresizingMaskIntoConstraints = false

        let titleLbl = NSTextField(labelWithString: title)
        titleLbl.font = .systemFont(ofSize: 13, weight: .regular)
        titleLbl.textColor = .labelColor
        titleLbl.lineBreakMode = .byTruncatingTail
        titleLbl.translatesAutoresizingMaskIntoConstraints = false
        titleLbl.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)

        let subLbl = NSTextField(labelWithString: subtitle ?? "")
        subLbl.font = .systemFont(ofSize: 11, weight: .regular)
        subLbl.textColor = .secondaryLabelColor
        subLbl.lineBreakMode = .byTruncatingTail
        subLbl.translatesAutoresizingMaskIntoConstraints = false
        subLbl.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)

        let leftView: NSView
        if let subtitle, !subtitle.isEmpty {
            let textStack = NSStackView(views: [titleLbl, subLbl])
            textStack.orientation = .vertical
            textStack.alignment = .leading
            textStack.spacing = 1.5
            textStack.translatesAutoresizingMaskIntoConstraints = false
            textStack.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
            leftView = textStack
        } else {
            leftView = titleLbl
        }

        trailing.translatesAutoresizingMaskIntoConstraints = false
        trailing.setContentHuggingPriority(.required, for: .horizontal)
        trailing.setContentCompressionResistancePriority(.required, for: .horizontal)

        let hStack = NSStackView(views: [leftView, makeSpacer(), trailing])
        hStack.orientation = .horizontal
        hStack.alignment = .centerY
        hStack.spacing = 10
        hStack.translatesAutoresizingMaskIntoConstraints = false

        row.addSubview(hStack)
        NSLayoutConstraint.activate([
            hStack.leadingAnchor.constraint(equalTo: row.leadingAnchor, constant: 14),
            hStack.trailingAnchor.constraint(equalTo: row.trailingAnchor, constant: -14),
            hStack.topAnchor.constraint(equalTo: row.topAnchor, constant: verticalPadding),
            hStack.bottomAnchor.constraint(equalTo: row.bottomAnchor, constant: -verticalPadding)
        ])

        return (row, subLbl)
    }

    private func wrapTabSections(
        _ sections: [NSView],
        sectionSpacing: CGFloat,
        topInset: CGFloat
    ) -> NSView {
        let container = NSView()
        container.translatesAutoresizingMaskIntoConstraints = false

        let stack = NSStackView(views: sections)
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = sectionSpacing
        stack.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(stack)

        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: container.topAnchor, constant: topInset),
            stack.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 20),
            stack.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -20),
            stack.bottomAnchor.constraint(lessThanOrEqualTo: container.bottomAnchor, constant: -14)
        ])
        for section in sections {
            section.widthAnchor.constraint(equalTo: stack.widthAnchor).isActive = true
        }
        return container
    }

    private func makeSwitch(action: Selector) -> NSSwitch {
        let sw = NSSwitch()
        sw.controlSize = .small
        sw.target = self
        sw.action = action
        sw.translatesAutoresizingMaskIntoConstraints = false
        return sw
    }

    private func makeActionButton(title: String, action: Selector, controlSize: NSControl.ControlSize) -> NSButton {
        let btn = NSButton(title: title, target: self, action: action)
        btn.bezelStyle = .rounded
        btn.controlSize = controlSize
        btn.font = .systemFont(ofSize: controlSize == .small ? 11.5 : 12.5, weight: .medium)
        btn.translatesAutoresizingMaskIntoConstraints = false
        btn.setContentHuggingPriority(.required, for: .horizontal)
        btn.setContentCompressionResistancePriority(.required, for: .horizontal)
        return btn
    }

    private func makeSpacer() -> NSView {
        let spacer = NSView()
        spacer.translatesAutoresizingMaskIntoConstraints = false
        spacer.setContentHuggingPriority(.init(1), for: .horizontal)
        spacer.setContentCompressionResistancePriority(.init(1), for: .horizontal)
        return spacer
    }

    // MARK: - Popup Builders & Localization Helpers

    private func rebuildBreedPopup() {
        guard let popup = breedPopup else { return }
        let menu = NSMenu()
        for breed in breedOrder {
            let item = NSMenuItem(title: l10n.breedName(breed), action: nil, keyEquivalent: "")
            item.representedObject = breed.rawValue
            menu.addItem(item)
        }
        let customs = state.customSkins()
        if !customs.isEmpty {
            menu.addItem(.separator())
            for skin in customs {
                let item = NSMenuItem(
                    title: skin.localizedDisplayName(for: l10n.resolvedLanguage),
                    action: nil,
                    keyEquivalent: ""
                )
                item.representedObject = skin.id
                menu.addItem(item)
            }
        }
        popup.menu = menu
        let activeID = state.currentBreedID()
        if let matched = menu.items.first(where: { ($0.representedObject as? String) == activeID }) {
            popup.select(matched)
        } else if let first = menu.items.first {
            popup.select(first)
        }
    }

    private func rebuildKbThemePopup() {
        guard let popup = kbThemePopup else { return }
        let menu = NSMenu()
        for theme in kbThemes {
            let item = NSMenuItem(title: localizedKbTheme(theme), action: nil, keyEquivalent: "")
            item.representedObject = theme.rawValue
            menu.addItem(item)
        }
        let customs = state.customKbThemes()
        if !customs.isEmpty {
            menu.addItem(.separator())
            for theme in customs {
                let item = NSMenuItem(
                    title: theme.localizedDisplayName(for: l10n.resolvedLanguage),
                    action: nil,
                    keyEquivalent: ""
                )
                item.representedObject = theme.id
                menu.addItem(item)
            }
        }
        popup.menu = menu
        let activeID = state.currentKbThemeID()
        if let matched = menu.items.first(where: { ($0.representedObject as? String) == activeID }) {
            popup.select(matched)
        } else if let first = menu.items.first {
            popup.select(first)
        }
    }

    private func activeKbThemeDisplayName() -> String {
        let activeID = state.currentKbThemeID()
        if let builtin = KeyboardTheme(rawValue: activeID) {
            return localizedKbTheme(builtin)
        }
        if let custom = state.customKbThemes().first(where: { $0.id == activeID }) {
            return custom.localizedDisplayName(for: l10n.resolvedLanguage)
        }
        return activeID
    }

    private func localizedKbTheme(_ theme: KeyboardTheme) -> String {
        switch theme {
        case .cream: return l10n.string(.kbThemeCream)
        case .espresso: return l10n.string(.kbThemeEspresso)
        case .sakura: return l10n.string(.kbThemeSakura)
        case .mint: return l10n.string(.kbThemeMint)
        }
    }

    private func localizedBackdropMode(_ mode: ObsBackdropMode) -> String {
        switch mode {
        case .transparent: return l10n.string(.prefsBackdropTransparent)
        case .greenScreen: return l10n.string(.prefsBackdropGreenScreen)
        case .warmCream: return l10n.string(.prefsBackdropWarmCream)
        case .pureWhite: return l10n.string(.prefsBackdropPureWhite)
        }
    }

    private func localizedLanguage(_ lang: AppLanguage) -> String {
        switch lang {
        case .system: return l10n.string(.languageSystem)
        case .zhHans: return l10n.string(.languageZhHans)
        case .en: return l10n.string(.languageEn)
        case .ru: return l10n.string(.languageRu)
        }
    }

    /// Resolves the official headset-Samoyed `AppIcon` from the app bundle or repository resources.
    private func loadOfficialAppIcon() -> NSImage? {
        if let provided = appIconProvider?() {
            return provided
        }
        if let bundled = Bundle.main.image(forResource: "AppIcon") {
            return bundled
        }
        if let resURL = Bundle.main.resourceURL {
            let icnsURL = resURL.appendingPathComponent("AppIcon.icns")
            if let img = NSImage(contentsOf: icnsURL) {
                return img
            }
        }
        // Walk upward from this source file to locate native/macos/Resources/AppIcon.icns or app icon PNG in dev/test runs.
        var dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        for _ in 0..<6 {
            let icnsCandidate = dir.appendingPathComponent("Resources/AppIcon.icns")
            if FileManager.default.fileExists(atPath: icnsCandidate.path),
               let img = NSImage(contentsOf: icnsCandidate) {
                return img
            }
            let pngCandidate = dir.appendingPathComponent("app/renderer/assets/potepup-app-icon-1024.png")
            if FileManager.default.fileExists(atPath: pngCandidate.path),
               let img = NSImage(contentsOf: pngCandidate) {
                return img
            }
            let parent = dir.deletingLastPathComponent()
            if parent.path == dir.path { break }
            dir = parent
        }
        return NSApp?.applicationIconImage ?? NSImage(systemSymbolName: "pawprint.fill", accessibilityDescription: "PotePup")
    }

    // MARK: - Actions

    @objc private func handleTabButtonClicked(_ sender: TabPillButton) {
        selectTab(sender.tabID)
    }

    @objc private func handleBreedPopupChanged(_ sender: NSPopUpButton) {
        guard let raw = sender.selectedItem?.representedObject as? String, !raw.isEmpty else { return }
        actions.selectBreedID(raw)
    }

    @objc private func handleImportCustomPack() { actions.importCustomPackPanel() }
    @objc private func handleDeleteActiveCustomSkin() { actions.deleteActiveCustomSkin() }
    @objc private func handleOpenSkinWorkshop() { actions.openSkinWorkshop() }

    @objc private func handleShowPeripheralsChanged(_ sender: NSSwitch) {
        actions.setShowPeripherals(sender.state == .on)
    }

    @objc private func handleKbThemeChanged(_ sender: NSPopUpButton) {
        guard let raw = sender.selectedItem?.representedObject as? String, !raw.isEmpty else { return }
        actions.selectKbThemeID(raw)
    }

    @objc private func handleScaleChanged(_ sender: NSSlider) {
        let clamped = WindowSizePreset.clampSliderScale(CGFloat(sender.doubleValue))
        updateScaleDisplay(clamped)
        actions.setScale(clamped)
    }

    @objc private func handleResetScaleTo100() {
        updateScaleDisplay(1.0)
        actions.resetScaleTo100()
    }

    @objc private func handleOpacityChanged(_ sender: NSSlider) {
        let clamped = min(1.0, max(0.30, sender.doubleValue))
        updateOpacityDisplay(clamped)
        actions.setWindowOpacity(clamped)
    }

    @objc private func handleHorizontalFlipChanged(_ sender: NSSwitch) {
        actions.setHorizontalFlip(sender.state == .on)
    }

    @objc private func handleShowBubblesChanged(_ sender: NSSwitch) {
        actions.setShowBubbles(sender.state == .on)
    }

    @objc private func handleMouseBubblesChanged(_ sender: NSSwitch) {
        actions.setMouseClickBubbles(sender.state == .on)
    }

    @objc private func handleMechSoundChanged(_ sender: NSSwitch) {
        actions.setSoundEnabled(sender.state == .on)
    }

    @objc private func handleAutoHeadphonesChanged(_ sender: NSSwitch) {
        actions.setAutoHeadphonesOnMusic(sender.state == .on)
    }

    @objc private func handleFrisbeeEnabledChanged(_ sender: NSSwitch) {
        actions.setFrisbeeEnabled(sender.state == .on)
        refresh()
    }

    @objc private func handleThrowFrisbeeNow() {
        actions.throwFrisbeeNow()
    }

    @objc private func handleAlwaysOnTopChanged(_ sender: NSSwitch) {
        actions.setAlwaysOnTop(sender.state == .on)
    }

    @objc private func handleClickThroughChanged(_ sender: NSSwitch) {
        actions.setClickThrough(sender.state == .on)
    }

    @objc private func handleEdgeDodgeChanged(_ sender: NSSwitch) {
        actions.setAutoHideFullscreen(sender.state == .on)
    }

    @objc private func handleBackdropModeChanged(_ sender: NSPopUpButton) {
        let idx = sender.indexOfSelectedItem
        guard idx >= 0 && idx < backdropModes.count else { return }
        actions.selectBackdropMode(backdropModes[idx])
    }

    @objc private func handleLaunchAtLoginChanged(_ sender: NSSwitch) {
        actions.setLaunchAtLogin(sender.state == .on)
        refresh()
    }

    @objc private func handleLanguageChanged(_ sender: NSPopUpButton) {
        let idx = sender.indexOfSelectedItem
        guard idx >= 0 && idx < selectableLanguages.count else { return }
        actions.selectLanguage(selectableLanguages[idx])
    }

    @objc private func handleOpenPermissionSettings() {
        actions.openPermissionSettings()
    }

    @objc private func handleOpenGitHubHomepage() {
        actions.openGitHubHomepage()
    }

    @objc private func handleResetAllDefaults() {
        actions.resetAllDefaults()
    }
}
