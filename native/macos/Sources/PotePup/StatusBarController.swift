import Foundation
import AppKit
import PotePupCore

/// Controls the macOS menu bar (`NSStatusItem`) using a standard system SF Symbol
/// and provides a restrained native trilingual menu shared with the pet right-click menu.
final class StatusBarController: NSObject, NSMenuDelegate {
    struct Actions {
        var throwFrisbee: (FrisbeeThrowMode) -> Void
        var selectBreedID: (String) -> Void
        var importCustomPack: () -> Void
        var openSkinWorkshop: () -> Void
        var selectSizePreset: (WindowSizePreset) -> Void
        var resetWindowPosition: () -> Void
        var togglePetVisibility: () -> Void
        var toggleAutoHideFullscreen: () -> Void
        var selectObsMode: (ObsCaptureMode) -> Void
        var toggleObsHideDesktop: () -> Void
        var selectLanguage: (AppLanguage) -> Void
        var toggleClickThrough: () -> Void
        var toggleShowBubbles: () -> Void
        var toggleShowMouseBubbles: () -> Void
        var toggleShowPeripherals: () -> Void
        var toggleAutoHeadphonesOnMusic: () -> Void
        var toggleLaunchAtLogin: () -> Void
        var openPreferences: () -> Void
        var openPermissionAction: () -> Void
        var checkForUpdates: () -> Void
        var installAvailableUpdate: () -> Void
        var openWhatsNew: () -> Void
        var copyDiagnostics: () -> Void
        var openAbout: () -> Void
        var relaunchApp: () -> Void
        var quitApp: () -> Void
    }

    struct StateProvider {
        var currentBreedID: () -> String
        var currentBreedDisplayName: () -> String
        var customSkins: () -> [CustomSkinSummary]
        var isFrisbeeSupported: () -> Bool
        var currentScale: () -> CGFloat
        var isManuallyHidden: () -> Bool
        var isHiddenByFullscreen: () -> Bool
        var isAutoHideFullscreen: () -> Bool
        var obsMode: () -> ObsCaptureMode
        var isObsHideDesktop: () -> Bool
        var currentLanguage: () -> AppLanguage
        var isClickThrough: () -> Bool
        var isShowBubbles: () -> Bool
        var isShowMouseBubbles: () -> Bool
        var isShowPeripherals: () -> Bool
        var isAutoHeadphonesOnMusic: () -> Bool
        var isLaunchAtLogin: () -> Bool
        var launchAtLoginNote: () -> String?
        var permissionSnapshot: () -> InputPermissionSnapshot
        var statsSnapshot: () -> DailyStatsSnapshot
        var updaterState: () -> UpdaterState
    }

    private var statusItem: NSStatusItem?
    private let actions: Actions
    private let state: StateProvider

    init(actions: Actions, state: StateProvider) {
        self.actions = actions
        self.state = state
        super.init()
    }

    func install() {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = item.button {
            if let symbol = NSImage(systemSymbolName: "pawprint.fill", accessibilityDescription: "PotePup") {
                symbol.isTemplate = true
                button.image = symbol
                button.imagePosition = .imageOnly
            } else {
                button.title = "PotePup"
            }
            button.toolTip = "PotePup"
        }
        let menu = NSMenu()
        menu.autoenablesItems = false
        menu.delegate = self
        item.menu = menu
        statusItem = item
        populateMenu(menu)
        updateToolTip()
    }

    func buildContextMenu() -> NSMenu {
        let menu = NSMenu()
        menu.autoenablesItems = false
        populateMenu(menu)
        return menu
    }

    func refresh() {
        if let menu = statusItem?.menu {
            populateMenu(menu)
        }
        updateToolTip()
    }

    // MARK: - NSMenuDelegate

    func menuNeedsUpdate(_ menu: NSMenu) {
        populateMenu(menu)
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

    private func updateToolTip() {
        guard let button = statusItem?.button else { return }
        let l10n = LocalizationManager.shared
        let breed = state.currentBreedDisplayName()
        let permText = localizedPermissionStatus(state.permissionSnapshot(), l10n: l10n)
        button.toolTip = "\(l10n.string(.appName)) · \(breed) · \(permText)"
    }

    // MARK: - Clean Native Menu

    private func populateMenu(_ menu: NSMenu) {
        menu.removeAllItems()

        let l10n = LocalizationManager.shared
        let currentBreedID = state.currentBreedID()
        let breedLabel = state.currentBreedDisplayName()
        let customSkins = state.customSkins()
        let frisbeeSupported = state.isFrisbeeSupported()
        let scalePct = Int((state.currentScale() * 100).rounded())
        let manuallyHidden = state.isManuallyHidden()
        let hiddenByFullscreen = state.isHiddenByFullscreen()
        let autoHideFullscreen = state.isAutoHideFullscreen()
        let obsMode = state.obsMode()
        let obsHideDesktop = state.isObsHideDesktop()
        let currentLang = state.currentLanguage()
        let clickThrough = state.isClickThrough()
        let showBubbles = state.isShowBubbles()
        let showMouseBubbles = state.isShowMouseBubbles()
        let showPeripherals = state.isShowPeripherals()
        let autoHeadphonesOnMusic = state.isAutoHeadphonesOnMusic()
        let launchAtLogin = state.isLaunchAtLogin()
        let perm = state.permissionSnapshot()
        let stats = state.statsSnapshot()
        let updaterState = state.updaterState()

        // 1. Minimal text-only status line + today's stats summary
        let permStatusText = localizedPermissionStatus(perm, l10n: l10n)
        let hiddenSuffix = (manuallyHidden || hiddenByFullscreen) ? " · \(l10n.string(.menuPetHiddenBadge))" : ""
        let statusLine = NSMenuItem(
            title: "\(breedLabel) · \(permStatusText)\(hiddenSuffix)",
            action: nil,
            keyEquivalent: ""
        )
        statusLine.isEnabled = false
        menu.addItem(statusLine)

        let statsLine = NSMenuItem(
            title: l10n.format(.menuStatsSummary, stats.todayKeystrokes, stats.currentKPM, stats.todayPetCount),
            action: nil,
            keyEquivalent: ""
        )
        statsLine.isEnabled = false
        menu.addItem(statsLine)

        menu.addItem(.separator())

        // 2. Frisbee fetch shortcuts (gracefully disabled for custom skins without frisbee sprites)
        let throwAutoItem = NSMenuItem(
            title: l10n.string(frisbeeSupported ? .menuThrowFrisbee : .menuThrowFrisbeeUnsupported),
            action: frisbeeSupported ? #selector(handleThrowFrisbeeAuto) : nil,
            keyEquivalent: ""
        )
        throwAutoItem.target = self
        throwAutoItem.isEnabled = frisbeeSupported
        menu.addItem(throwAutoItem)

        let throwMidairItem = NSMenuItem(
            title: l10n.string(.menuThrowFrisbeeMidair),
            action: frisbeeSupported ? #selector(handleThrowFrisbeeMidair) : nil,
            keyEquivalent: ""
        )
        throwMidairItem.target = self
        throwMidairItem.isEnabled = frisbeeSupported
        menu.addItem(throwMidairItem)

        menu.addItem(.separator())

        // 3. Hide / Show pet (⌥⌘H) + Auto-Hide in Fullscreen
        let visibilityItem = NSMenuItem(
            title: l10n.string(manuallyHidden ? .menuShowPet : .menuHidePet),
            action: #selector(handleTogglePetVisibility),
            keyEquivalent: "h"
        )
        visibilityItem.keyEquivalentModifierMask = [.option, .command]
        visibilityItem.target = self
        menu.addItem(visibilityItem)

        let autoHideFSItem = NSMenuItem(
            title: l10n.string(.menuAutoHideFullscreen),
            action: #selector(handleToggleAutoHideFullscreen),
            keyEquivalent: ""
        )
        autoHideFSItem.target = self
        autoHideFSItem.state = autoHideFullscreen ? .on : .off
        menu.addItem(autoHideFSItem)

        menu.addItem(.separator())

        // 4. Breed submenu (pure text: 5 built-in breeds + custom skins + import / workshop)
        let breedMenu = NSMenu()
        breedMenu.autoenablesItems = false
        for breed in Breed.allCases {
            let item = NSMenuItem(
                title: l10n.breedName(breed),
                action: #selector(handleSelectBreed(_:)),
                keyEquivalent: ""
            )
            item.target = self
            item.representedObject = breed.rawValue
            item.state = (breed.rawValue == currentBreedID) ? .on : .off
            breedMenu.addItem(item)
        }
        if !customSkins.isEmpty {
            breedMenu.addItem(.separator())
            for skin in customSkins {
                let item = NSMenuItem(
                    title: skin.localizedDisplayName(for: l10n.resolvedLanguage),
                    action: #selector(handleSelectBreed(_:)),
                    keyEquivalent: ""
                )
                item.target = self
                item.representedObject = skin.id
                item.state = (skin.id == currentBreedID) ? .on : .off
                if !skin.author.isEmpty {
                    item.toolTip = skin.author
                }
                breedMenu.addItem(item)
            }
        }
        breedMenu.addItem(.separator())
        let importSkinItem = NSMenuItem(
            title: l10n.string(.menuImportCustomPack),
            action: #selector(handleImportCustomPack),
            keyEquivalent: ""
        )
        importSkinItem.target = self
        breedMenu.addItem(importSkinItem)

        let workshopItem = NSMenuItem(
            title: l10n.string(.menuOpenWorkshop),
            action: #selector(handleOpenSkinWorkshop),
            keyEquivalent: ""
        )
        workshopItem.target = self
        breedMenu.addItem(workshopItem)

        let breedRoot = NSMenuItem(
            title: l10n.format(.menuBreedSubmenu, breedLabel),
            action: nil,
            keyEquivalent: ""
        )
        breedRoot.submenu = breedMenu
        menu.addItem(breedRoot)

        // 5. Size submenu
        let sizeMenu = NSMenu()
        sizeMenu.autoenablesItems = false
        for preset in WindowSizePreset.allCases {
            let presetPct = Int((preset.scale * 100).rounded())
            let item = NSMenuItem(
                title: "\(presetPct)%",
                action: #selector(handleSelectSize(_:)),
                keyEquivalent: ""
            )
            item.target = self
            item.representedObject = preset.rawValue
            item.state = (abs(scalePct - presetPct) <= 1) ? .on : .off
            sizeMenu.addItem(item)
        }
        sizeMenu.addItem(.separator())
        let resetPosItem = NSMenuItem(
            title: l10n.string(.menuResetPosition),
            action: #selector(handleResetPosition),
            keyEquivalent: ""
        )
        resetPosItem.target = self
        sizeMenu.addItem(resetPosItem)

        let sizeRoot = NSMenuItem(
            title: l10n.format(.menuSizeSubmenu, scalePct),
            action: nil,
            keyEquivalent: ""
        )
        sizeRoot.submenu = sizeMenu
        menu.addItem(sizeRoot)

        // 6. OBS Capture Mode submenu
        let obsMenu = NSMenu()
        obsMenu.autoenablesItems = false
        let obsChoices: [(ObsCaptureMode, L10nKey)] = [
            (.off, .menuObsOff),
            (.transparentWindow, .menuObsTransparent),
            (.greenScreen, .menuObsGreenScreen)
        ]
        for (mode, key) in obsChoices {
            let item = NSMenuItem(
                title: l10n.string(key),
                action: #selector(handleSelectObsMode(_:)),
                keyEquivalent: ""
            )
            item.target = self
            item.tag = mode.rawValue
            item.state = (obsMode == mode) ? .on : .off
            obsMenu.addItem(item)
        }
        obsMenu.addItem(.separator())
        let obsHideItem = NSMenuItem(
            title: l10n.string(.menuObsHideDesktop),
            action: #selector(handleToggleObsHideDesktop),
            keyEquivalent: ""
        )
        obsHideItem.target = self
        obsHideItem.state = obsHideDesktop ? .on : .off
        obsHideItem.isEnabled = obsMode.isActive
        obsMenu.addItem(obsHideItem)

        let obsRoot = NSMenuItem(title: l10n.string(.menuObsSubmenu), action: nil, keyEquivalent: "")
        obsRoot.submenu = obsMenu
        menu.addItem(obsRoot)

        // 7. Language submenu
        let langMenu = NSMenu()
        langMenu.autoenablesItems = false
        let langChoices: [(AppLanguage, L10nKey)] = [
            (.system, .languageSystem),
            (.zhHans, .languageZhHans),
            (.en, .languageEn),
            (.ru, .languageRu)
        ]
        for (lang, key) in langChoices {
            let item = NSMenuItem(
                title: l10n.string(key),
                action: #selector(handleSelectLanguage(_:)),
                keyEquivalent: ""
            )
            item.target = self
            item.representedObject = lang.rawValue
            item.state = (currentLang == lang) ? .on : .off
            langMenu.addItem(item)
        }
        let langRoot = NSMenuItem(title: l10n.string(.menuLanguageSubmenu), action: nil, keyEquivalent: "")
        langRoot.submenu = langMenu
        menu.addItem(langRoot)

        menu.addItem(.separator())

        // 8. Core toggles
        let bubbleItem = NSMenuItem(title: l10n.string(.menuShowBubbles), action: #selector(handleToggleShowBubbles), keyEquivalent: "")
        bubbleItem.target = self
        bubbleItem.state = showBubbles ? .on : .off
        menu.addItem(bubbleItem)

        let mouseBubbleItem = NSMenuItem(title: l10n.string(.menuShowMouseBubbles), action: #selector(handleToggleShowMouseBubbles), keyEquivalent: "")
        mouseBubbleItem.target = self
        mouseBubbleItem.state = showMouseBubbles ? .on : .off
        menu.addItem(mouseBubbleItem)

        let periphItem = NSMenuItem(title: l10n.string(.menuShowPeripherals), action: #selector(handleToggleShowPeripherals), keyEquivalent: "")
        periphItem.target = self
        periphItem.state = showPeripherals ? .on : .off
        menu.addItem(periphItem)

        let autoHeadphonesItem = NSMenuItem(title: l10n.string(.menuAutoHeadphones), action: #selector(handleToggleAutoHeadphonesOnMusic), keyEquivalent: "")
        autoHeadphonesItem.target = self
        autoHeadphonesItem.state = autoHeadphonesOnMusic ? .on : .off
        menu.addItem(autoHeadphonesItem)

        let clickThroughItem = NSMenuItem(title: l10n.string(.menuClickThrough), action: #selector(handleToggleClickThrough), keyEquivalent: "")
        clickThroughItem.target = self
        clickThroughItem.state = clickThrough ? .on : .off
        menu.addItem(clickThroughItem)

        let loginBase = l10n.string(.menuLaunchAtLogin)
        let loginNote = state.launchAtLoginNote()
        let loginTitle = loginNote.map { "\(loginBase) (\($0))" } ?? loginBase
        let loginItem = NSMenuItem(title: loginTitle, action: #selector(handleToggleLaunchAtLogin), keyEquivalent: "")
        loginItem.target = self
        loginItem.state = launchAtLogin ? .on : .off
        menu.addItem(loginItem)

        menu.addItem(.separator())

        // 9. Preferences & Single Input Monitoring permission shortcut
        let prefsItem = NSMenuItem(title: l10n.string(.menuPreferences), action: #selector(handleOpenPreferences), keyEquivalent: ",")
        prefsItem.target = self
        menu.addItem(prefsItem)

        if perm.needsRestartToApply {
            let restartPermItem = NSMenuItem(
                title: l10n.string(.menuRestartForInputMonitoring),
                action: #selector(handleOpenPermissionAction),
                keyEquivalent: ""
            )
            restartPermItem.target = self
            menu.addItem(restartPermItem)
        } else if !perm.inputMonitoringGranted {
            let imItem = NSMenuItem(
                title: l10n.string(.menuOpenInputMonitoring),
                action: #selector(handleOpenPermissionAction),
                keyEquivalent: ""
            )
            imItem.target = self
            menu.addItem(imItem)
        }

        menu.addItem(.separator())

        // 10. Updates, What's New & Diagnostics
        let updateItem: NSMenuItem
        switch updaterState {
        case .idle:
            updateItem = NSMenuItem(title: l10n.string(.menuCheckUpdates), action: #selector(handleCheckForUpdates), keyEquivalent: "")
            updateItem.target = self
        case .checking:
            updateItem = NSMenuItem(title: l10n.string(.updateChecking), action: nil, keyEquivalent: "")
            updateItem.isEnabled = false
        case .updateAvailable(let info):
            updateItem = NSMenuItem(
                title: l10n.format(.updateAvailableTitle, info.normalizedVersion),
                action: #selector(handleInstallAvailableUpdate),
                keyEquivalent: ""
            )
            updateItem.target = self
        case .downloading:
            updateItem = NSMenuItem(title: l10n.string(.updateDownloading), action: nil, keyEquivalent: "")
            updateItem.isEnabled = false
        case .installing:
            updateItem = NSMenuItem(title: l10n.string(.updateVerifying), action: nil, keyEquivalent: "")
            updateItem.isEnabled = false
        }
        menu.addItem(updateItem)

        let whatsNewItem = NSMenuItem(title: l10n.string(.menuWhatsNew), action: #selector(handleOpenWhatsNew), keyEquivalent: "")
        whatsNewItem.target = self
        menu.addItem(whatsNewItem)

        let diagItem = NSMenuItem(title: l10n.string(.menuCopyDiagnostics), action: #selector(handleCopyDiagnostics), keyEquivalent: "")
        diagItem.target = self
        menu.addItem(diagItem)

        menu.addItem(.separator())

        // 11. About, Relaunch & Quit
        let aboutItem = NSMenuItem(title: l10n.string(.menuAbout), action: #selector(handleOpenAbout), keyEquivalent: "")
        aboutItem.target = self
        menu.addItem(aboutItem)

        let relaunchItem = NSMenuItem(title: l10n.string(.menuRelaunch), action: #selector(handleRelaunch), keyEquivalent: "")
        relaunchItem.target = self
        menu.addItem(relaunchItem)

        let quitItem = NSMenuItem(title: l10n.string(.menuQuit), action: #selector(handleQuit), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)
    }

    // MARK: - Actions

    @objc private func handleThrowFrisbeeAuto() { actions.throwFrisbee(.auto) }
    @objc private func handleThrowFrisbeeMidair() { actions.throwFrisbee(.midair) }

    @objc private func handleSelectBreed(_ sender: NSMenuItem) {
        guard let raw = sender.representedObject as? String, !raw.isEmpty else { return }
        actions.selectBreedID(raw)
    }

    @objc private func handleImportCustomPack() { actions.importCustomPack() }
    @objc private func handleOpenSkinWorkshop() { actions.openSkinWorkshop() }

    @objc private func handleSelectSize(_ sender: NSMenuItem) {
        guard let raw = sender.representedObject as? String,
              let preset = WindowSizePreset(rawValue: raw) else { return }
        actions.selectSizePreset(preset)
    }

    @objc private func handleResetPosition() { actions.resetWindowPosition() }
    @objc private func handleTogglePetVisibility() { actions.togglePetVisibility() }
    @objc private func handleToggleAutoHideFullscreen() { actions.toggleAutoHideFullscreen() }

    @objc private func handleSelectObsMode(_ sender: NSMenuItem) {
        guard let mode = ObsCaptureMode(rawValue: sender.tag) else { return }
        actions.selectObsMode(mode)
    }

    @objc private func handleToggleObsHideDesktop() { actions.toggleObsHideDesktop() }

    @objc private func handleSelectLanguage(_ sender: NSMenuItem) {
        guard let raw = sender.representedObject as? String,
              let lang = AppLanguage(rawValue: raw) else { return }
        actions.selectLanguage(lang)
    }

    @objc private func handleToggleClickThrough() { actions.toggleClickThrough() }
    @objc private func handleToggleShowBubbles() { actions.toggleShowBubbles() }
    @objc private func handleToggleShowMouseBubbles() { actions.toggleShowMouseBubbles() }
    @objc private func handleToggleShowPeripherals() { actions.toggleShowPeripherals() }
    @objc private func handleToggleAutoHeadphonesOnMusic() { actions.toggleAutoHeadphonesOnMusic() }
    @objc private func handleToggleLaunchAtLogin() { actions.toggleLaunchAtLogin() }
    @objc private func handleOpenPreferences() { actions.openPreferences() }
    @objc private func handleOpenPermissionAction() { actions.openPermissionAction() }
    @objc private func handleCheckForUpdates() { actions.checkForUpdates() }
    @objc private func handleInstallAvailableUpdate() { actions.installAvailableUpdate() }
    @objc private func handleOpenWhatsNew() { actions.openWhatsNew() }
    @objc private func handleCopyDiagnostics() { actions.copyDiagnostics() }
    @objc private func handleOpenAbout() { actions.openAbout() }
    @objc private func handleRelaunch() { actions.relaunchApp() }
    @objc private func handleQuit() { actions.quitApp() }
}
