import Foundation
import AppKit
import PotePupCore

/// Root drop-receiving container view for the Preferences window so users can drag
/// `.potepup` / `.potepup-kb` / `.json` / `.zip` files directly into Preferences to import.
private final class PackDropContainerView: NSView {
    var onDropPackURLs: (([URL]) -> Void)?

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        registerForDraggedTypes([.fileURL])
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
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
        layer?.borderWidth = active ? 2.0 : 0.0
        layer?.borderColor = active ? NSColor.controlAccentColor.cgColor : nil
        layer?.cornerRadius = active ? 8.0 : 0.0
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

/// Minimal, pure-text 3-tab native macOS preferences window built strictly with standard AppKit controls.
/// Zero custom dog avatars, zero decorative cards, restrained KuroCat-inspired form layout.
final class PreferencesWindowController: NSWindowController, NSWindowDelegate {
    enum TabID: String, CaseIterable {
        case appearance = "appearance"
        case interaction = "interaction"
        case system = "system"
    }

    struct Actions {
        // Appearance
        var selectBreedID: (String) -> Void
        var setScale: (CGFloat) -> Void
        var flushScalePersistence: () -> Void
        var resetWindowPosition: () -> Void
        var selectKbThemeID: (String) -> Void
        var selectRgbMode: (RgbBacklightMode) -> Void
        var selectAccessory: (PetAccessory) -> Void
        var importCustomPackPanel: () -> Void
        var importPackURLs: ([URL]) -> Void
        var deleteActiveCustomPack: () -> Void
        var openSkinWorkshop: () -> Void
        var setShowPeripherals: (Bool) -> Void
        var setHorizontalFlip: (Bool) -> Void
        var setStickerOutline: (Bool) -> Void
        var selectObsMode: (ObsCaptureMode) -> Void
        var setObsHideDesktop: (Bool) -> Void

        // Interaction
        var setShowBubbles: (Bool) -> Void
        var setDynamicKeyLayout: (Bool) -> Void
        var setMouseClickBubbles: (Bool) -> Void
        var setAutoHeadphonesOnMusic: (Bool) -> Void
        var setIdleAutoPant: (Bool) -> Void
        var selectSoundProfile: (MechSoundProfile) -> Void
        var setSoundVolume: (Double) -> Void
        var setEnableHeadPat: (Bool) -> Void
        var setEnableLiftReaction: (Bool) -> Void
        var setEnableIdleNap: (Bool) -> Void
        var setEnableFastTypingMood: (Bool) -> Void
        var resetTodayStats: () -> Void

        // System
        var setClickThrough: (Bool) -> Void
        var setAutoHideFullscreen: (Bool) -> Void
        var setManuallyHidden: (Bool) -> Void
        var setLaunchAtLogin: (Bool) -> Void
        var selectLanguage: (AppLanguage) -> Void
        var openPermissionSettings: () -> Void
        var setAutoCheckUpdates: (Bool) -> Void
        var checkForUpdates: () -> Void
        var openWhatsNew: () -> Void
        var copyDiagnostics: () -> Void
    }

    struct StateProvider {
        // Appearance
        var currentBreedID: () -> String
        var customSkins: () -> [CustomSkinSummary]
        var currentScale: () -> CGFloat
        var currentKbThemeID: () -> String
        var customKbThemes: () -> [CustomKbThemeSummary]
        var canDeleteActiveCustom: () -> Bool
        var currentRgbMode: () -> RgbBacklightMode
        var currentAccessory: () -> PetAccessory
        var isShowPeripherals: () -> Bool
        var isHorizontalFlip: () -> Bool
        var isStickerOutline: () -> Bool
        var obsMode: () -> ObsCaptureMode
        var isObsHideDesktop: () -> Bool

        // Interaction
        var isShowBubbles: () -> Bool
        var isDynamicKeyLayout: () -> Bool
        var isMouseClickBubbles: () -> Bool
        var isAutoHeadphonesOnMusic: () -> Bool
        var isIdleAutoPant: () -> Bool
        var currentSoundProfile: () -> MechSoundProfile
        var currentSoundVolume: () -> Double
        var isEnableHeadPat: () -> Bool
        var isEnableLiftReaction: () -> Bool
        var isEnableIdleNap: () -> Bool
        var isEnableFastTypingMood: () -> Bool
        var statsSnapshot: () -> DailyStatsSnapshot

        // System
        var isClickThrough: () -> Bool
        var isAutoHideFullscreen: () -> Bool
        var isManuallyHidden: () -> Bool
        var isLaunchAtLogin: () -> Bool
        var launchAtLoginNote: () -> String?
        var currentLanguage: () -> AppLanguage
        var permissionSnapshot: () -> InputPermissionSnapshot
        var isAutoCheckUpdates: () -> Bool
    }

    private let actions: Actions
    private let state: StateProvider

    private let breedOrder = Breed.allCases
    private let kbThemes = KeyboardTheme.allCases
    private let rgbModes = RgbBacklightMode.allCases
    private let accessories = PetAccessory.allCases
    private let obsModes: [ObsCaptureMode] = [.off, .transparentWindow, .greenScreen]
    private let soundProfiles = MechSoundProfile.allCases
    private let languages = AppLanguage.allCases

    private var tabView: NSTabView!
    private var selectedTabID: TabID = .appearance

    // Tab 1: Appearance controls
    private var breedPopup: NSPopUpButton!
    private var scaleSlider: NSSlider!
    private var scalePercentLabel: NSTextField!
    private var kbThemePopup: NSPopUpButton!
    private var rgbModePopup: NSPopUpButton!
    private var accessoryPopup: NSPopUpButton!
    private var importPackButton: NSButton!
    private var deleteCustomButton: NSButton!
    private var openWorkshopButton: NSButton!
    private var showPeripheralsCheckbox: NSButton!
    private var horizontalFlipCheckbox: NSButton!
    private var stickerOutlineCheckbox: NSButton!
    private var obsModePopup: NSPopUpButton!
    private var obsHideDesktopCheckbox: NSButton!

    // Tab 2: Interaction controls
    private var showBubblesCheckbox: NSButton!
    private var dynamicKeyLayoutCheckbox: NSButton!
    private var mouseBubblesCheckbox: NSButton!
    private var autoHeadphonesCheckbox: NSButton!
    private var idleAutoPantCheckbox: NSButton!
    private var soundProfilePopup: NSPopUpButton!
    private var soundVolumeSlider: NSSlider!
    private var soundVolumeLabel: NSTextField!
    private var headPatCheckbox: NSButton!
    private var liftReactionCheckbox: NSButton!
    private var idleNapCheckbox: NSButton!
    private var fastTypingMoodCheckbox: NSButton!
    private var statsSummaryLabel: NSTextField!

    // Tab 3: System controls
    private var clickThroughCheckbox: NSButton!
    private var autoHideFullscreenCheckbox: NSButton!
    private var hidePetCheckbox: NSButton!
    private var launchAtLoginCheckbox: NSButton!
    private var languagePopup: NSPopUpButton!
    private var permissionStatusLabel: NSTextField!
    private var openSettingsButton: NSButton!
    private var autoCheckUpdatesCheckbox: NSButton!

    private static let panelWidth: CGFloat = 556
    private static let labelColumnWidth: CGFloat = 96
    private static let controlColumnWidth: CGFloat = 352

    init(actions: Actions, state: StateProvider) {
        self.actions = actions
        self.state = state

        let win = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: Self.panelWidth, height: 420),
            styleMask: [.titled, .closable],
            backing: .buffered,
            defer: false
        )
        win.title = LocalizationManager.shared.string(.prefsWindowTitle)
        win.isReleasedWhenClosed = false
        win.level = .floating
        win.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]

        super.init(window: win)
        win.delegate = self
        buildUI()
        refresh()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func present(tab: TabID? = nil) {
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

    func selectTab(_ tab: TabID) {
        selectedTabID = tab
        tabView?.selectTabViewItem(withIdentifier: tab.rawValue)
    }

    func selectTab(named raw: String) {
        if let tab = TabID(rawValue: raw.lowercased()) {
            selectTab(tab)
        }
    }

    func rebuildLocalizedUI() {
        if let id = tabView?.selectedTabViewItem?.identifier as? String,
           let parsed = TabID(rawValue: id) {
            selectedTabID = parsed
        }
        window?.title = LocalizationManager.shared.string(.prefsWindowTitle)
        buildUI()
        selectTab(selectedTabID)
        refresh()
    }

    func refresh() {
        let l10n = LocalizationManager.shared

        // Tab 1: Appearance
        rebuildBreedPopup(l10n: l10n)
        updateScaleDisplay(state.currentScale())
        rebuildKbThemePopup(l10n: l10n)
        if let idx = rgbModes.firstIndex(of: state.currentRgbMode()) {
            rgbModePopup.selectItem(at: idx)
        }
        if let idx = accessories.firstIndex(of: state.currentAccessory()) {
            accessoryPopup.selectItem(at: idx)
        }
        deleteCustomButton.isEnabled = state.canDeleteActiveCustom()
        showPeripheralsCheckbox.state = state.isShowPeripherals() ? .on : .off
        horizontalFlipCheckbox.state = state.isHorizontalFlip() ? .on : .off
        stickerOutlineCheckbox.state = state.isStickerOutline() ? .on : .off

        let obs = state.obsMode()
        if let idx = obsModes.firstIndex(of: obs) {
            obsModePopup.selectItem(at: idx)
        }
        obsHideDesktopCheckbox.state = state.isObsHideDesktop() ? .on : .off
        obsHideDesktopCheckbox.isEnabled = obs.isActive

        // Tab 2: Interaction
        showBubblesCheckbox.state = state.isShowBubbles() ? .on : .off
        dynamicKeyLayoutCheckbox.state = state.isDynamicKeyLayout() ? .on : .off
        mouseBubblesCheckbox.state = state.isMouseClickBubbles() ? .on : .off
        autoHeadphonesCheckbox.state = state.isAutoHeadphonesOnMusic() ? .on : .off
        idleAutoPantCheckbox.state = state.isIdleAutoPant() ? .on : .off

        let prof = state.currentSoundProfile()
        if let idx = soundProfiles.firstIndex(of: prof) {
            soundProfilePopup.selectItem(at: idx)
        }
        let vol = min(1.0, max(0.0, state.currentSoundVolume()))
        if abs(soundVolumeSlider.doubleValue - vol) > 0.005 {
            soundVolumeSlider.doubleValue = vol
        }
        soundVolumeLabel.stringValue = "\(Int((vol * 100).rounded()))%"
        soundVolumeSlider.isEnabled = (prof != .off)

        headPatCheckbox.state = state.isEnableHeadPat() ? .on : .off
        liftReactionCheckbox.state = state.isEnableLiftReaction() ? .on : .off
        idleNapCheckbox.state = state.isEnableIdleNap() ? .on : .off
        fastTypingMoodCheckbox.state = state.isEnableFastTypingMood() ? .on : .off

        let snap = state.statsSnapshot()
        statsSummaryLabel.stringValue =
            "\(l10n.string(.prefsStatsTodayKeys)): \(snap.todayKeystrokes)   ·   " +
            "\(l10n.string(.prefsStatsCurrentKpm)): \(snap.currentKPM)\n" +
            "\(l10n.string(.prefsStatsPeakKpm)): \(snap.peakKPMToday)   ·   " +
            "\(l10n.string(.prefsStatsTodayPets)): \(snap.todayPetCount)"

        // Tab 3: System
        clickThroughCheckbox.state = state.isClickThrough() ? .on : .off
        autoHideFullscreenCheckbox.state = state.isAutoHideFullscreen() ? .on : .off
        hidePetCheckbox.state = state.isManuallyHidden() ? .on : .off
        launchAtLoginCheckbox.state = state.isLaunchAtLogin() ? .on : .off
        let loginBase = l10n.string(.prefsLaunchAtLogin)
        if let note = state.launchAtLoginNote() {
            launchAtLoginCheckbox.title = "\(loginBase) (\(note))"
        } else {
            launchAtLoginCheckbox.title = loginBase
        }
        if let idx = languages.firstIndex(of: state.currentLanguage()) {
            languagePopup.selectItem(at: idx)
        }
        autoCheckUpdatesCheckbox.state = state.isAutoCheckUpdates() ? .on : .off

        let perm = state.permissionSnapshot()
        permissionStatusLabel.stringValue = localizedPermissionStatus(perm, l10n: l10n)
        permissionStatusLabel.textColor = perm.shouldShowSettingsAction ? .secondaryLabelColor : .labelColor
        openSettingsButton.title = perm.needsRestartToApply
            ? l10n.string(.permActionRelaunch)
            : l10n.string(.permActionOpenSettings)
        openSettingsButton.isHidden = !perm.shouldShowSettingsAction
    }

    /// Lightweight scale-only sync for external scale changes (scroll wheel / menu presets)
    /// without re-laying out unrelated controls or fighting an active slider drag.
    func updateScaleDisplay(_ rawScale: CGFloat) {
        let clamped = WindowSizePreset.clampScale(rawScale)
        if abs(scaleSlider.doubleValue - Double(clamped)) > 0.0005 {
            scaleSlider.doubleValue = Double(clamped)
        }
        let text = "\(Int((clamped * 100).rounded()))%"
        if scalePercentLabel.stringValue != text {
            scalePercentLabel.stringValue = text
        }
    }

    // MARK: - NSWindowDelegate

    func windowWillClose(_ notification: Notification) {
        actions.flushScalePersistence()
    }

    // MARK: - Native Layout Construction (Pure-Text 3-Tab NSTabView)

    private func buildUI() {
        guard let win = window else { return }
        let l10n = LocalizationManager.shared

        let root = PackDropContainerView()
        root.translatesAutoresizingMaskIntoConstraints = false
        root.onDropPackURLs = { [weak self] urls in
            self?.actions.importPackURLs(urls)
        }

        let tabs = NSTabView()
        tabs.tabViewType = .topTabsBezelBorder
        tabs.translatesAutoresizingMaskIntoConstraints = false
        tabView = tabs

        let appearanceView = buildAppearanceTab(l10n: l10n)
        let interactionView = buildInteractionTab(l10n: l10n)
        let systemView = buildSystemTab(l10n: l10n)

        let tabItems: [(TabID, L10nKey, NSView)] = [
            (.appearance, .prefsTabAppearance, appearanceView),
            (.interaction, .prefsTabInteraction, interactionView),
            (.system, .prefsTabSystem, systemView)
        ]

        var maxTabHeight: CGFloat = 300
        for (id, key, view) in tabItems {
            view.layoutSubtreeIfNeeded()
            let fit = view.fittingSize.height
            if fit > maxTabHeight {
                maxTabHeight = fit
            }
            let item = NSTabViewItem(identifier: id.rawValue)
            item.label = l10n.string(key)
            item.view = view
            tabs.addTabViewItem(item)
        }

        root.addSubview(tabs)
        let tabContentHeight = max(336, maxTabHeight.rounded(.up) + 22)
        NSLayoutConstraint.activate([
            root.widthAnchor.constraint(equalToConstant: Self.panelWidth),
            tabs.topAnchor.constraint(equalTo: root.topAnchor, constant: 12),
            tabs.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 14),
            tabs.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -14),
            tabs.bottomAnchor.constraint(equalTo: root.bottomAnchor, constant: -14),
            tabs.heightAnchor.constraint(equalToConstant: tabContentHeight + 36)
        ])

        win.contentView = root
        root.layoutSubtreeIfNeeded()
        let fitted = root.fittingSize
        win.setContentSize(NSSize(width: Self.panelWidth, height: max(360, fitted.height.rounded(.up))))
    }

    private func buildAppearanceTab(l10n: LocalizationManager) -> NSView {
        let container = NSView()
        container.translatesAutoresizingMaskIntoConstraints = false

        // 1. Breed (pure-text native NSPopUpButton: built-in 5 breeds + separator + custom skins, ZERO dog avatars)
        let breedPop = NSPopUpButton(frame: .zero, pullsDown: false)
        breedPop.target = self
        breedPop.action = #selector(handleBreedPopupChanged(_:))
        breedPop.translatesAutoresizingMaskIntoConstraints = false
        breedPopup = breedPop
        rebuildBreedPopup(l10n: l10n)

        // 2. Scale slider + percentage + Reset Position
        let slider = NSSlider(
            value: Double(WindowSizePreset.medium.scale),
            minValue: Double(WindowSizePreset.minScale),
            maxValue: Double(WindowSizePreset.maxScale),
            target: self,
            action: #selector(handleScaleChanged(_:))
        )
        slider.isContinuous = true
        slider.translatesAutoresizingMaskIntoConstraints = false
        slider.setContentHuggingPriority(.defaultLow, for: .horizontal)
        scaleSlider = slider

        let pctLabel = NSTextField(labelWithString: "100%")
        pctLabel.font = .monospacedDigitSystemFont(ofSize: NSFont.systemFontSize, weight: .regular)
        pctLabel.textColor = .secondaryLabelColor
        pctLabel.alignment = .right
        pctLabel.translatesAutoresizingMaskIntoConstraints = false
        pctLabel.widthAnchor.constraint(equalToConstant: 42).isActive = true
        scalePercentLabel = pctLabel

        let resetBtn = NSButton(title: l10n.string(.menuResetPosition), target: self, action: #selector(handleResetPosition))
        resetBtn.bezelStyle = .rounded
        resetBtn.controlSize = .small
        resetBtn.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        resetBtn.translatesAutoresizingMaskIntoConstraints = false
        resetBtn.setContentHuggingPriority(.required, for: .horizontal)
        resetBtn.setContentCompressionResistancePriority(.required, for: .horizontal)

        let sizeRow = NSStackView(views: [slider, pctLabel, resetBtn])
        sizeRow.orientation = .horizontal
        sizeRow.alignment = .centerY
        sizeRow.spacing = 8
        sizeRow.translatesAutoresizingMaskIntoConstraints = false

        // 3. Keyboard Theme (built-in 4 + custom .potepup-kb), RGB Glow, Accessory popups
        let kbPopup = NSPopUpButton(frame: .zero, pullsDown: false)
        kbPopup.target = self
        kbPopup.action = #selector(handleKbThemeChanged(_:))
        kbPopup.translatesAutoresizingMaskIntoConstraints = false
        kbThemePopup = kbPopup
        rebuildKbThemePopup(l10n: l10n)

        let rgbPopup = makePopUp(
            titles: rgbModes.map { localizedRgbMode($0, l10n: l10n) },
            action: #selector(handleRgbModeChanged(_:))
        )
        rgbModePopup = rgbPopup

        let accPopup = makePopUp(
            titles: accessories.map { localizedAccessory($0, l10n: l10n) },
            action: #selector(handleAccessoryChanged(_:))
        )
        accessoryPopup = accPopup

        // 3b. Restrained pure-text Skin Workshop & Custom Pack controls (zero avatars)
        let importBtn = NSButton(title: l10n.string(.prefsImportPack), target: self, action: #selector(handleImportCustomPack))
        importBtn.bezelStyle = .rounded
        importBtn.controlSize = .small
        importBtn.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        importBtn.setContentHuggingPriority(.required, for: .horizontal)
        importBtn.setContentCompressionResistancePriority(.required, for: .horizontal)
        importPackButton = importBtn

        let deleteBtn = NSButton(title: l10n.string(.prefsDeleteCustom), target: self, action: #selector(handleDeleteActiveCustom))
        deleteBtn.bezelStyle = .rounded
        deleteBtn.controlSize = .small
        deleteBtn.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        deleteBtn.setContentHuggingPriority(.required, for: .horizontal)
        deleteBtn.setContentCompressionResistancePriority(.required, for: .horizontal)
        deleteCustomButton = deleteBtn

        let workshopBtn = NSButton(title: l10n.string(.prefsOpenWorkshop), target: self, action: #selector(handleOpenSkinWorkshop))
        workshopBtn.bezelStyle = .rounded
        workshopBtn.controlSize = .small
        workshopBtn.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        workshopBtn.setContentHuggingPriority(.required, for: .horizontal)
        workshopBtn.setContentCompressionResistancePriority(.required, for: .horizontal)
        openWorkshopButton = workshopBtn

        let customBtnRow = NSStackView(views: [importBtn, deleteBtn, workshopBtn])
        customBtnRow.orientation = .horizontal
        customBtnRow.alignment = .centerY
        customBtnRow.spacing = 6
        customBtnRow.translatesAutoresizingMaskIntoConstraints = false

        let dropHint = NSTextField(wrappingLabelWithString: l10n.string(.prefsDropPackHint))
        dropHint.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        dropHint.textColor = .tertiaryLabelColor
        dropHint.maximumNumberOfLines = 2
        dropHint.lineBreakMode = .byWordWrapping
        dropHint.preferredMaxLayoutWidth = Self.controlColumnWidth - 4
        dropHint.translatesAutoresizingMaskIntoConstraints = false
        dropHint.widthAnchor.constraint(equalToConstant: Self.controlColumnWidth - 4).isActive = true

        let customPackStack = NSStackView(views: [customBtnRow, dropHint])
        customPackStack.orientation = .vertical
        customPackStack.alignment = .leading
        customPackStack.spacing = 4
        customPackStack.translatesAutoresizingMaskIntoConstraints = false

        // 4. Visual checkboxes
        let periphChk = NSButton(checkboxWithTitle: l10n.string(.prefsShowPeripherals), target: self, action: #selector(handleShowPeripheralsChanged(_:)))
        showPeripheralsCheckbox = periphChk

        let flipChk = NSButton(checkboxWithTitle: l10n.string(.prefsFlipHorizontal), target: self, action: #selector(handleHorizontalFlipChanged(_:)))
        horizontalFlipCheckbox = flipChk

        let outlineChk = NSButton(checkboxWithTitle: l10n.string(.prefsWhiteOutline), target: self, action: #selector(handleStickerOutlineChanged(_:)))
        stickerOutlineCheckbox = outlineChk

        let visualStack = NSStackView(views: [periphChk, flipChk, outlineChk])
        visualStack.orientation = .vertical
        visualStack.alignment = .leading
        visualStack.spacing = 6
        visualStack.translatesAutoresizingMaskIntoConstraints = false

        // 5. OBS Capture Mode + OBS Hide Desktop
        let obsPopup = makePopUp(
            titles: obsModes.map { localizedObsMode($0, l10n: l10n) },
            action: #selector(handleObsModeChanged(_:))
        )
        obsPopup.widthAnchor.constraint(equalToConstant: Self.controlColumnWidth).isActive = true
        obsModePopup = obsPopup

        let obsHideChk = NSButton(checkboxWithTitle: l10n.string(.prefsObsHideDesktop), target: self, action: #selector(handleObsHideDesktopChanged(_:)))
        obsHideChk.toolTip = l10n.string(.prefsObsHideDesktopHint)
        obsHideDesktopCheckbox = obsHideChk

        let obsStack = NSStackView(views: [obsPopup, obsHideChk])
        obsStack.orientation = .vertical
        obsStack.alignment = .leading
        obsStack.spacing = 6
        obsStack.translatesAutoresizingMaskIntoConstraints = false

        let divider = makeSeparator()

        let grid = NSGridView(views: [
            [makeFormLabel(l10n.string(.prefsBreedLabel)), breedPop],
            [makeFormLabel(l10n.string(.prefsSizeLabel)), sizeRow],
            [makeFormLabel(l10n.string(.prefsKbThemeLabel)), kbPopup],
            [makeFormLabel(l10n.string(.prefsRgbModeLabel)), rgbPopup],
            [makeFormLabel(l10n.string(.prefsAccessoryLabel)), accPopup],
            [makeFormLabel(l10n.string(.prefsCustomPackLabel)), customPackStack],
            [makeFormLabel(""), visualStack],
            [divider],
            [makeFormLabel(l10n.string(.prefsObsModeLabel)), obsStack]
        ])
        configureFormGrid(grid)
        grid.row(at: 5).yPlacement = .top
        grid.row(at: 6).yPlacement = .top
        grid.row(at: 7).mergeCells(in: NSRange(location: 0, length: 2))
        grid.row(at: 8).yPlacement = .top

        return wrapTabGrid(grid, in: container)
    }

    private func rebuildBreedPopup(l10n: LocalizationManager) {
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

    private func rebuildKbThemePopup(l10n: LocalizationManager) {
        guard let popup = kbThemePopup else { return }
        let menu = NSMenu()
        for theme in kbThemes {
            let item = NSMenuItem(title: localizedKbTheme(theme, l10n: l10n), action: nil, keyEquivalent: "")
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

    private func buildInteractionTab(l10n: LocalizationManager) -> NSView {
        let container = NSView()
        container.translatesAutoresizingMaskIntoConstraints = false

        // 1. Bubbles & key layout
        let keyBubbleChk = NSButton(checkboxWithTitle: l10n.string(.prefsShowKeyBubbles), target: self, action: #selector(handleBubblesChanged(_:)))
        showBubblesCheckbox = keyBubbleChk

        let dynLayoutChk = NSButton(checkboxWithTitle: l10n.string(.prefsDynamicKeyLayout), target: self, action: #selector(handleDynamicKeyLayoutChanged(_:)))
        dynamicKeyLayoutCheckbox = dynLayoutChk

        let mouseBubbleChk = NSButton(checkboxWithTitle: l10n.string(.prefsShowMouseBubbles), target: self, action: #selector(handleMouseBubblesChanged(_:)))
        mouseBubblesCheckbox = mouseBubbleChk

        let bubblesStack = NSStackView(views: [keyBubbleChk, dynLayoutChk, mouseBubbleChk])
        bubblesStack.orientation = .vertical
        bubblesStack.alignment = .leading
        bubblesStack.spacing = 6
        bubblesStack.translatesAutoresizingMaskIntoConstraints = false

        // 2. Mechanical switch sound + volume slider
        let soundPopup = makePopUp(
            titles: soundProfiles.map { localizedSoundProfile($0, l10n: l10n) },
            action: #selector(handleSoundProfileChanged(_:))
        )
        soundPopup.widthAnchor.constraint(equalToConstant: 124).isActive = true
        soundProfilePopup = soundPopup

        let volSlider = NSSlider(value: 0.65, minValue: 0.0, maxValue: 1.0, target: self, action: #selector(handleSoundVolumeChanged(_:)))
        volSlider.isContinuous = true
        volSlider.translatesAutoresizingMaskIntoConstraints = false
        volSlider.setContentHuggingPriority(.defaultLow, for: .horizontal)
        soundVolumeSlider = volSlider

        let volLbl = NSTextField(labelWithString: "65%")
        volLbl.font = .monospacedDigitSystemFont(ofSize: NSFont.smallSystemFontSize, weight: .regular)
        volLbl.textColor = .secondaryLabelColor
        volLbl.alignment = .right
        volLbl.translatesAutoresizingMaskIntoConstraints = false
        volLbl.widthAnchor.constraint(equalToConstant: 38).isActive = true
        soundVolumeLabel = volLbl

        let audioRow = NSStackView(views: [soundPopup, volSlider, volLbl])
        audioRow.orientation = .horizontal
        audioRow.alignment = .centerY
        audioRow.spacing = 8
        audioRow.translatesAutoresizingMaskIntoConstraints = false
        audioRow.widthAnchor.constraint(equalToConstant: Self.controlColumnWidth).isActive = true

        // 3. Pet reactions (2 compact columns so window height stays sleek)
        let headphonesChk = NSButton(checkboxWithTitle: l10n.string(.prefsAutoHeadphones), target: self, action: #selector(handleAutoHeadphonesChanged(_:)))
        headphonesChk.toolTip = l10n.string(.prefsAutoHeadphonesHint)
        autoHeadphonesCheckbox = headphonesChk

        let pantChk = NSButton(checkboxWithTitle: l10n.string(.prefsIdleAutoPant), target: self, action: #selector(handleIdleAutoPantChanged(_:)))
        idleAutoPantCheckbox = pantChk

        let headPatChk = NSButton(checkboxWithTitle: l10n.string(.prefsHeadPetting), target: self, action: #selector(handleHeadPatChanged(_:)))
        headPatCheckbox = headPatChk

        let liftChk = NSButton(checkboxWithTitle: l10n.string(.prefsLiftReaction), target: self, action: #selector(handleLiftReactionChanged(_:)))
        liftReactionCheckbox = liftChk

        let napChk = NSButton(checkboxWithTitle: l10n.string(.prefsIdleNap), target: self, action: #selector(handleIdleNapChanged(_:)))
        idleNapCheckbox = napChk

        let fastMoodChk = NSButton(checkboxWithTitle: l10n.string(.prefsFastTypingMood), target: self, action: #selector(handleFastTypingMoodChanged(_:)))
        fastTypingMoodCheckbox = fastMoodChk

        let reactionStack = NSStackView(views: [headphonesChk, pantChk, headPatChk, liftChk, napChk, fastMoodChk])
        reactionStack.orientation = .vertical
        reactionStack.alignment = .leading
        reactionStack.spacing = 6
        reactionStack.translatesAutoresizingMaskIntoConstraints = false

        // 4. Today's local stats + Reset button
        let statsLbl = NSTextField(wrappingLabelWithString: "")
        statsLbl.font = .monospacedDigitSystemFont(ofSize: NSFont.smallSystemFontSize, weight: .regular)
        statsLbl.textColor = .secondaryLabelColor
        statsLbl.maximumNumberOfLines = 2
        statsLbl.preferredMaxLayoutWidth = 250
        statsLbl.translatesAutoresizingMaskIntoConstraints = false
        statsLbl.setContentHuggingPriority(.defaultLow, for: .horizontal)
        statsSummaryLabel = statsLbl

        let resetStatsBtn = NSButton(title: l10n.string(.prefsStatsResetToday), target: self, action: #selector(handleResetTodayStats))
        resetStatsBtn.bezelStyle = .rounded
        resetStatsBtn.controlSize = .small
        resetStatsBtn.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        resetStatsBtn.translatesAutoresizingMaskIntoConstraints = false
        resetStatsBtn.setContentHuggingPriority(.required, for: .horizontal)
        resetStatsBtn.setContentCompressionResistancePriority(.required, for: .horizontal)

        let statsRow = NSStackView(views: [statsLbl, resetStatsBtn])
        statsRow.orientation = .horizontal
        statsRow.alignment = .centerY
        statsRow.spacing = 10
        statsRow.translatesAutoresizingMaskIntoConstraints = false
        statsRow.widthAnchor.constraint(equalToConstant: Self.controlColumnWidth).isActive = true

        let div1 = makeSeparator()
        let div2 = makeSeparator()

        let grid = NSGridView(views: [
            [makeFormLabel(l10n.resolvedLanguage == .zhHans ? "气泡" : (l10n.resolvedLanguage == .ru ? "Пузырьки" : "Bubbles")), bubblesStack],
            [makeFormLabel(l10n.string(.prefsSoundProfileLabel)), audioRow],
            [div1],
            [makeFormLabel(l10n.resolvedLanguage == .zhHans ? "反应" : (l10n.resolvedLanguage == .ru ? "Реакции" : "Reactions")), reactionStack],
            [div2],
            [makeFormLabel(l10n.resolvedLanguage == .zhHans ? "今日统计" : (l10n.resolvedLanguage == .ru ? "Статистика" : "Stats")), statsRow]
        ])
        configureFormGrid(grid)
        grid.row(at: 0).yPlacement = .top
        grid.row(at: 2).mergeCells(in: NSRange(location: 0, length: 2))
        grid.row(at: 3).yPlacement = .top
        grid.row(at: 4).mergeCells(in: NSRange(location: 0, length: 2))
        grid.row(at: 5).yPlacement = .center

        return wrapTabGrid(grid, in: container)
    }

    private func buildSystemTab(l10n: LocalizationManager) -> NSView {
        let container = NSView()
        container.translatesAutoresizingMaskIntoConstraints = false

        // 1. Window & Behavior checkboxes
        let clickThroughChk = NSButton(checkboxWithTitle: l10n.string(.prefsClickThrough), target: self, action: #selector(handleClickThroughChanged(_:)))
        clickThroughChk.toolTip = l10n.string(.prefsClickThroughHint)
        clickThroughCheckbox = clickThroughChk

        let clickHint = NSTextField(wrappingLabelWithString: l10n.string(.prefsClickThroughHint))
        clickHint.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        clickHint.textColor = .tertiaryLabelColor
        clickHint.maximumNumberOfLines = 3
        clickHint.lineBreakMode = .byWordWrapping
        clickHint.preferredMaxLayoutWidth = Self.controlColumnWidth - 8
        clickHint.translatesAutoresizingMaskIntoConstraints = false
        clickHint.widthAnchor.constraint(equalToConstant: Self.controlColumnWidth - 8).isActive = true

        let autoHideFSChk = NSButton(checkboxWithTitle: l10n.string(.prefsAutoHideFullscreen), target: self, action: #selector(handleAutoHideFullscreenChanged(_:)))
        autoHideFSChk.toolTip = l10n.string(.prefsAutoHideFullscreenHint)
        autoHideFullscreenCheckbox = autoHideFSChk

        let hidePetChk = NSButton(checkboxWithTitle: l10n.string(.prefsHidePet), target: self, action: #selector(handleHidePetChanged(_:)))
        hidePetCheckbox = hidePetChk

        let loginChk = NSButton(checkboxWithTitle: l10n.string(.prefsLaunchAtLogin), target: self, action: #selector(handleLaunchAtLoginChanged(_:)))
        launchAtLoginCheckbox = loginChk

        let behaviorStack = NSStackView(views: [clickThroughChk, clickHint, autoHideFSChk, hidePetChk, loginChk])
        behaviorStack.orientation = .vertical
        behaviorStack.alignment = .leading
        behaviorStack.spacing = 6
        behaviorStack.setCustomSpacing(3, after: clickThroughChk)
        behaviorStack.translatesAutoresizingMaskIntoConstraints = false

        // 2. Language popup
        let langPopup = makePopUp(
            titles: languages.map { localizedLanguage($0, l10n: l10n) },
            action: #selector(handleLanguageChanged(_:))
        )
        langPopup.widthAnchor.constraint(equalToConstant: 210).isActive = true
        languagePopup = langPopup

        // 3. Single Input Monitoring permission row
        let permStatus = NSTextField(labelWithString: "")
        permStatus.font = .systemFont(ofSize: 12.5)
        permStatus.textColor = .secondaryLabelColor
        permStatus.lineBreakMode = .byTruncatingTail
        permStatus.translatesAutoresizingMaskIntoConstraints = false
        permStatus.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        permissionStatusLabel = permStatus

        let settingsBtn = NSButton(title: l10n.string(.permActionOpenSettings), target: self, action: #selector(handleOpenPermissionSettings))
        settingsBtn.bezelStyle = .rounded
        settingsBtn.controlSize = .small
        settingsBtn.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        settingsBtn.translatesAutoresizingMaskIntoConstraints = false
        settingsBtn.setContentHuggingPriority(.required, for: .horizontal)
        settingsBtn.setContentCompressionResistancePriority(.required, for: .horizontal)
        openSettingsButton = settingsBtn

        let permRow = NSStackView(views: [permStatus, settingsBtn])
        permRow.orientation = .horizontal
        permRow.alignment = .centerY
        permRow.spacing = 8
        permRow.translatesAutoresizingMaskIntoConstraints = false

        // 4. Updates & What's New
        let autoUpdateChk = NSButton(checkboxWithTitle: l10n.string(.prefsAutoCheckUpdates), target: self, action: #selector(handleAutoCheckUpdatesChanged(_:)))
        autoCheckUpdatesCheckbox = autoUpdateChk

        let checkNowBtn = NSButton(title: l10n.string(.prefsCheckUpdatesNow), target: self, action: #selector(handleCheckForUpdates))
        checkNowBtn.bezelStyle = .rounded
        checkNowBtn.controlSize = .small

        let whatsNewBtn = NSButton(title: l10n.string(.prefsWhatsNew), target: self, action: #selector(handleOpenWhatsNew))
        whatsNewBtn.bezelStyle = .rounded
        whatsNewBtn.controlSize = .small

        let updateBtnRow = NSStackView(views: [checkNowBtn, whatsNewBtn])
        updateBtnRow.orientation = .horizontal
        updateBtnRow.alignment = .centerY
        updateBtnRow.spacing = 8

        let updateStack = NSStackView(views: [autoUpdateChk, updateBtnRow])
        updateStack.orientation = .vertical
        updateStack.alignment = .leading
        updateStack.spacing = 6
        updateStack.translatesAutoresizingMaskIntoConstraints = false

        // 5. Diagnostics
        let copyDiagBtn = NSButton(title: l10n.string(.prefsCopyDiagnostics), target: self, action: #selector(handleCopyDiagnostics))
        copyDiagBtn.bezelStyle = .rounded
        copyDiagBtn.controlSize = .small

        let div1 = makeSeparator()
        let div2 = makeSeparator()

        let grid = NSGridView(views: [
            [makeFormLabel(l10n.resolvedLanguage == .zhHans ? "窗口" : (l10n.resolvedLanguage == .ru ? "Окно" : "Window")), behaviorStack],
            [makeFormLabel(l10n.string(.prefsLanguageLabel)), langPopup],
            [div1],
            [makeFormLabel(l10n.string(.prefsPermissionLabel)), permRow],
            [div2],
            [makeFormLabel(l10n.resolvedLanguage == .zhHans ? "软件更新" : (l10n.resolvedLanguage == .ru ? "Обновления" : "Updates")), updateStack],
            [makeFormLabel(l10n.resolvedLanguage == .zhHans ? "诊断" : (l10n.resolvedLanguage == .ru ? "Диагностика" : "Diagnostics")), copyDiagBtn]
        ])
        configureFormGrid(grid)
        grid.row(at: 0).yPlacement = .top
        grid.cell(for: langPopup)?.xPlacement = .leading
        grid.row(at: 2).mergeCells(in: NSRange(location: 0, length: 2))
        grid.row(at: 4).mergeCells(in: NSRange(location: 0, length: 2))
        grid.row(at: 5).yPlacement = .top
        grid.cell(for: copyDiagBtn)?.xPlacement = .leading

        return wrapTabGrid(grid, in: container)
    }

    // MARK: - Helpers

    private func makeFormLabel(_ title: String) -> NSTextField {
        let text = title.isEmpty ? "" : "\(title)\(LocalizationManager.shared.resolvedLanguage == .zhHans ? "：" : ":")"
        let label = NSTextField(labelWithString: text)
        label.font = .systemFont(ofSize: NSFont.systemFontSize)
        label.textColor = .labelColor
        label.alignment = .right
        label.translatesAutoresizingMaskIntoConstraints = false
        label.widthAnchor.constraint(equalToConstant: Self.labelColumnWidth).isActive = true
        label.setContentHuggingPriority(.required, for: .horizontal)
        label.setContentCompressionResistancePriority(.required, for: .horizontal)
        return label
    }

    private func makePopUp(titles: [String], action: Selector) -> NSPopUpButton {
        let popup = NSPopUpButton(frame: .zero, pullsDown: false)
        popup.addItems(withTitles: titles)
        popup.target = self
        popup.action = action
        popup.translatesAutoresizingMaskIntoConstraints = false
        return popup
    }

    private func makeSeparator() -> NSBox {
        let box = NSBox()
        box.boxType = .separator
        box.translatesAutoresizingMaskIntoConstraints = false
        return box
    }

    private func configureFormGrid(_ grid: NSGridView) {
        grid.translatesAutoresizingMaskIntoConstraints = false
        grid.rowSpacing = 10
        grid.columnSpacing = 12
        grid.xPlacement = .fill
        grid.yPlacement = .center
        grid.column(at: 0).xPlacement = .trailing
        grid.column(at: 1).width = Self.controlColumnWidth
    }

    private func wrapTabGrid(_ grid: NSGridView, in container: NSView) -> NSView {
        container.addSubview(grid)
        NSLayoutConstraint.activate([
            grid.topAnchor.constraint(equalTo: container.topAnchor, constant: 14),
            grid.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 16),
            grid.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -16),
            grid.bottomAnchor.constraint(lessThanOrEqualTo: container.bottomAnchor, constant: -14)
        ])
        return container
    }

    private func localizedKbTheme(_ theme: KeyboardTheme, l10n: LocalizationManager) -> String {
        switch theme {
        case .cream: return l10n.string(.kbThemeCream)
        case .espresso: return l10n.string(.kbThemeEspresso)
        case .sakura: return l10n.string(.kbThemeSakura)
        case .mint: return l10n.string(.kbThemeMint)
        }
    }

    private func localizedRgbMode(_ mode: RgbBacklightMode, l10n: LocalizationManager) -> String {
        switch mode {
        case .off: return l10n.string(.rgbOff)
        case .breathing: return l10n.string(.rgbBreathing)
        case .rainbow: return l10n.string(.rgbRainbow)
        }
    }

    private func localizedAccessory(_ acc: PetAccessory, l10n: LocalizationManager) -> String {
        switch acc {
        case .none: return l10n.string(.accNone)
        case .sunglasses: return l10n.string(.accSunglasses)
        case .bowtie: return l10n.string(.accBowtie)
        case .collar: return l10n.string(.accCollar)
        }
    }

    private func localizedObsMode(_ mode: ObsCaptureMode, l10n: LocalizationManager) -> String {
        switch mode {
        case .off: return l10n.string(.menuObsOff)
        case .transparentWindow: return l10n.string(.menuObsTransparent)
        case .greenScreen: return l10n.string(.menuObsGreenScreen)
        }
    }

    private func localizedSoundProfile(_ profile: MechSoundProfile, l10n: LocalizationManager) -> String {
        switch profile {
        case .off: return l10n.string(.soundOff)
        case .soft: return l10n.string(.soundSoft)
        case .red: return l10n.string(.soundRed)
        case .brown: return l10n.string(.soundBrown)
        case .blue: return l10n.string(.soundBlue)
        }
    }

    private func localizedLanguage(_ lang: AppLanguage, l10n: LocalizationManager) -> String {
        switch lang {
        case .system: return l10n.string(.languageSystem)
        case .zhHans: return l10n.string(.languageZhHans)
        case .en: return l10n.string(.languageEn)
        case .ru: return l10n.string(.languageRu)
        }
    }

    private func localizedPermissionStatus(_ perm: InputPermissionSnapshot, l10n: LocalizationManager) -> String {
        switch perm.captureMode {
        case .dualLayerActive, .hidOnly:
            return l10n.string(.permStatusReady)
        case .eventTapFallback:
            return perm.inputMonitoringGranted
                ? l10n.string(.permStatusReady)
                : l10n.string(.permStatusAccessibilityFallback)
        case .needsPermission:
            return l10n.string(.permStatusNeedsPermission)
        case .authorizedPending:
            return l10n.string(.permStatusNeedsRestart)
        }
    }

    // MARK: - Actions

    @objc private func handleBreedPopupChanged(_ sender: NSPopUpButton) {
        guard let raw = sender.selectedItem?.representedObject as? String, !raw.isEmpty else { return }
        actions.selectBreedID(raw)
    }

    @objc private func handleScaleChanged(_ sender: NSSlider) {
        let clamped = WindowSizePreset.clampScale(CGFloat(sender.doubleValue))
        let text = "\(Int((clamped * 100).rounded()))%"
        if scalePercentLabel.stringValue != text {
            scalePercentLabel.stringValue = text
        }
        actions.setScale(clamped)
    }

    @objc private func handleResetPosition() { actions.resetWindowPosition() }

    @objc private func handleKbThemeChanged(_ sender: NSPopUpButton) {
        guard let raw = sender.selectedItem?.representedObject as? String, !raw.isEmpty else { return }
        actions.selectKbThemeID(raw)
    }

    @objc private func handleImportCustomPack() { actions.importCustomPackPanel() }
    @objc private func handleDeleteActiveCustom() { actions.deleteActiveCustomPack() }
    @objc private func handleOpenSkinWorkshop() { actions.openSkinWorkshop() }

    @objc private func handleRgbModeChanged(_ sender: NSPopUpButton) {
        let idx = sender.indexOfSelectedItem
        guard idx >= 0 && idx < rgbModes.count else { return }
        actions.selectRgbMode(rgbModes[idx])
    }

    @objc private func handleAccessoryChanged(_ sender: NSPopUpButton) {
        let idx = sender.indexOfSelectedItem
        guard idx >= 0 && idx < accessories.count else { return }
        actions.selectAccessory(accessories[idx])
    }

    @objc private func handleShowPeripheralsChanged(_ sender: NSButton) { actions.setShowPeripherals(sender.state == .on) }
    @objc private func handleHorizontalFlipChanged(_ sender: NSButton) { actions.setHorizontalFlip(sender.state == .on) }
    @objc private func handleStickerOutlineChanged(_ sender: NSButton) { actions.setStickerOutline(sender.state == .on) }

    @objc private func handleObsModeChanged(_ sender: NSPopUpButton) {
        let idx = sender.indexOfSelectedItem
        guard idx >= 0 && idx < obsModes.count else { return }
        actions.selectObsMode(obsModes[idx])
    }

    @objc private func handleObsHideDesktopChanged(_ sender: NSButton) { actions.setObsHideDesktop(sender.state == .on) }

    @objc private func handleBubblesChanged(_ sender: NSButton) { actions.setShowBubbles(sender.state == .on) }
    @objc private func handleDynamicKeyLayoutChanged(_ sender: NSButton) { actions.setDynamicKeyLayout(sender.state == .on) }
    @objc private func handleMouseBubblesChanged(_ sender: NSButton) { actions.setMouseClickBubbles(sender.state == .on) }
    @objc private func handleAutoHeadphonesChanged(_ sender: NSButton) { actions.setAutoHeadphonesOnMusic(sender.state == .on) }
    @objc private func handleIdleAutoPantChanged(_ sender: NSButton) { actions.setIdleAutoPant(sender.state == .on) }

    @objc private func handleSoundProfileChanged(_ sender: NSPopUpButton) {
        let idx = sender.indexOfSelectedItem
        guard idx >= 0 && idx < soundProfiles.count else { return }
        actions.selectSoundProfile(soundProfiles[idx])
    }

    @objc private func handleSoundVolumeChanged(_ sender: NSSlider) {
        let v = min(1.0, max(0.0, sender.doubleValue))
        soundVolumeLabel.stringValue = "\(Int((v * 100).rounded()))%"
        actions.setSoundVolume(v)
    }

    @objc private func handleHeadPatChanged(_ sender: NSButton) { actions.setEnableHeadPat(sender.state == .on) }
    @objc private func handleLiftReactionChanged(_ sender: NSButton) { actions.setEnableLiftReaction(sender.state == .on) }
    @objc private func handleIdleNapChanged(_ sender: NSButton) { actions.setEnableIdleNap(sender.state == .on) }
    @objc private func handleFastTypingMoodChanged(_ sender: NSButton) { actions.setEnableFastTypingMood(sender.state == .on) }
    @objc private func handleResetTodayStats() { actions.resetTodayStats() }

    @objc private func handleClickThroughChanged(_ sender: NSButton) { actions.setClickThrough(sender.state == .on) }
    @objc private func handleAutoHideFullscreenChanged(_ sender: NSButton) { actions.setAutoHideFullscreen(sender.state == .on) }
    @objc private func handleHidePetChanged(_ sender: NSButton) { actions.setManuallyHidden(sender.state == .on) }
    @objc private func handleLaunchAtLoginChanged(_ sender: NSButton) {
        actions.setLaunchAtLogin(sender.state == .on)
        refresh()
    }

    @objc private func handleLanguageChanged(_ sender: NSPopUpButton) {
        let idx = sender.indexOfSelectedItem
        guard idx >= 0 && idx < languages.count else { return }
        actions.selectLanguage(languages[idx])
    }

    @objc private func handleOpenPermissionSettings() { actions.openPermissionSettings() }
    @objc private func handleAutoCheckUpdatesChanged(_ sender: NSButton) { actions.setAutoCheckUpdates(sender.state == .on) }
    @objc private func handleCheckForUpdates() { actions.checkForUpdates() }
    @objc private func handleOpenWhatsNew() { actions.openWhatsNew() }
    @objc private func handleCopyDiagnostics() { actions.copyDiagnostics() }
}
