import Foundation
import AppKit
import PotePupCore

/// Streamlined macOS menu bar (`NSStatusItem`) & pet right-click context menu.
/// Keeps only daily quick actions; all detailed configuration lives in the 4-tab Preferences window.
public final class StatusBarController: NSObject, NSMenuDelegate {
    public struct Actions {
        public var togglePetVisibility: () -> Void
        public var toggleClickThrough: () -> Void
        public var selectBreedID: (String) -> Void
        public var throwFrisbee: (FrisbeeThrowMode) -> Void
        public var openPreferences: () -> Void
        public var openSkinWorkshop: () -> Void
        public var quitApp: () -> Void

        public init(
            togglePetVisibility: @escaping () -> Void,
            toggleClickThrough: @escaping () -> Void,
            selectBreedID: @escaping (String) -> Void,
            throwFrisbee: @escaping (FrisbeeThrowMode) -> Void,
            openPreferences: @escaping () -> Void,
            openSkinWorkshop: @escaping () -> Void,
            quitApp: @escaping () -> Void
        ) {
            self.togglePetVisibility = togglePetVisibility
            self.toggleClickThrough = toggleClickThrough
            self.selectBreedID = selectBreedID
            self.throwFrisbee = throwFrisbee
            self.openPreferences = openPreferences
            self.openSkinWorkshop = openSkinWorkshop
            self.quitApp = quitApp
        }
    }

    public struct StateProvider {
        public var currentBreedID: () -> String
        public var currentBreedDisplayName: () -> String
        public var customSkins: () -> [CustomSkinSummary]
        public var isFrisbeeSupported: () -> Bool
        public var isFrisbeeEnabled: () -> Bool
        public var isManuallyHidden: () -> Bool
        public var isClickThrough: () -> Bool

        public init(
            currentBreedID: @escaping () -> String,
            currentBreedDisplayName: @escaping () -> String,
            customSkins: @escaping () -> [CustomSkinSummary],
            isFrisbeeSupported: @escaping () -> Bool,
            isFrisbeeEnabled: @escaping () -> Bool = { true },
            isManuallyHidden: @escaping () -> Bool,
            isClickThrough: @escaping () -> Bool
        ) {
            self.currentBreedID = currentBreedID
            self.currentBreedDisplayName = currentBreedDisplayName
            self.customSkins = customSkins
            self.isFrisbeeSupported = isFrisbeeSupported
            self.isFrisbeeEnabled = isFrisbeeEnabled
            self.isManuallyHidden = isManuallyHidden
            self.isClickThrough = isClickThrough
        }
    }

    private var statusItem: NSStatusItem?
    private let actions: Actions
    private let state: StateProvider
    private let l10n: LocalizationManager

    public init(actions: Actions, state: StateProvider, l10n: LocalizationManager = .shared) {
        self.actions = actions
        self.state = state
        self.l10n = l10n
        super.init()
    }

    public func install() {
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

    public func buildContextMenu() -> NSMenu {
        let menu = NSMenu()
        menu.autoenablesItems = false
        populateMenu(menu)
        return menu
    }

    public func refresh() {
        if let menu = statusItem?.menu {
            populateMenu(menu)
        }
        updateToolTip()
    }

    // MARK: - NSMenuDelegate

    public func menuNeedsUpdate(_ menu: NSMenu) {
        populateMenu(menu)
    }

    private func updateToolTip() {
        guard let button = statusItem?.button else { return }
        let breed = state.currentBreedDisplayName()
        button.toolTip = "\(l10n.string(.appName)) · \(breed)"
    }

    // MARK: - Streamlined Daily Quick Menu

    private func populateMenu(_ menu: NSMenu) {
        menu.removeAllItems()

        let currentBreedID = state.currentBreedID()
        let customSkins = state.customSkins()
        let frisbeeSupported = state.isFrisbeeSupported()
        let frisbeeEnabled = state.isFrisbeeEnabled()
        let manuallyHidden = state.isManuallyHidden()
        let clickThrough = state.isClickThrough()

        // 1. Show / Hide Pet (⌥⌘H)
        let visibilityItem = NSMenuItem(
            title: l10n.string(manuallyHidden ? .menuShowPet : .menuHidePet),
            action: #selector(handleTogglePetVisibility),
            keyEquivalent: "h"
        )
        visibilityItem.keyEquivalentModifierMask = [.option, .command]
        visibilityItem.image = menuSymbol(manuallyHidden ? "eye" : "eye.slash")
        visibilityItem.target = self
        menu.addItem(visibilityItem)

        // 2. Lock Position (Click-Through)
        let lockItem = NSMenuItem(
            title: l10n.string(.menuLockPosition),
            action: #selector(handleToggleClickThrough),
            keyEquivalent: ""
        )
        lockItem.image = menuSymbol(clickThrough ? "lock.fill" : "lock.open")
        lockItem.target = self
        lockItem.state = clickThrough ? .on : .off
        menu.addItem(lockItem)

        // 3. Quick Switch Breed ▸ (clean single submenu of built-in + custom breeds)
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
        let breedRoot = NSMenuItem(
            title: l10n.string(.menuQuickSwitchBreed),
            action: nil,
            keyEquivalent: ""
        )
        breedRoot.image = menuSymbol("pawprint")
        breedRoot.submenu = breedMenu
        menu.addItem(breedRoot)

        // 4. Throw Frisbee
        let canThrow = frisbeeSupported && frisbeeEnabled
        let frisbeeItem = NSMenuItem(
            title: l10n.string(frisbeeSupported ? .menuThrowFrisbeeQuick : .menuThrowFrisbeeUnsupported),
            action: canThrow ? #selector(handleThrowFrisbee) : nil,
            keyEquivalent: ""
        )
        frisbeeItem.image = menuSymbol("paperplane")
        frisbeeItem.target = self
        frisbeeItem.isEnabled = canThrow
        menu.addItem(frisbeeItem)

        // 5. Separator
        menu.addItem(.separator())

        // 6. Preferences… (⌘,)
        let prefsItem = NSMenuItem(
            title: l10n.string(.menuPreferencesEllipsis),
            action: #selector(handleOpenPreferences),
            keyEquivalent: ","
        )
        prefsItem.image = menuSymbol("gearshape")
        prefsItem.target = self
        menu.addItem(prefsItem)

        // 7. Open DIY Skin Workshop…
        let workshopItem = NSMenuItem(
            title: l10n.string(.menuOpenDiyWorkshop),
            action: #selector(handleOpenSkinWorkshop),
            keyEquivalent: ""
        )
        workshopItem.image = menuSymbol("paintbrush")
        workshopItem.target = self
        menu.addItem(workshopItem)

        // 8. Separator
        menu.addItem(.separator())

        // 9. Quit PotePup (⌘Q)
        let quitItem = NSMenuItem(
            title: l10n.string(.menuQuit),
            action: #selector(handleQuit),
            keyEquivalent: "q"
        )
        quitItem.image = menuSymbol("power")
        quitItem.target = self
        menu.addItem(quitItem)
    }

    private func menuSymbol(_ name: String) -> NSImage? {
        guard let img = NSImage(systemSymbolName: name, accessibilityDescription: nil) else { return nil }
        let cfg = NSImage.SymbolConfiguration(pointSize: 13, weight: .regular)
        let styled = img.withSymbolConfiguration(cfg) ?? img
        styled.isTemplate = true
        return styled
    }

    // MARK: - Actions

    @objc private func handleTogglePetVisibility() { actions.togglePetVisibility() }
    @objc private func handleToggleClickThrough() { actions.toggleClickThrough() }

    @objc private func handleSelectBreed(_ sender: NSMenuItem) {
        guard let raw = sender.representedObject as? String, !raw.isEmpty else { return }
        actions.selectBreedID(raw)
    }

    @objc private func handleThrowFrisbee() { actions.throwFrisbee(.auto) }
    @objc private func handleOpenPreferences() { actions.openPreferences() }
    @objc private func handleOpenSkinWorkshop() { actions.openSkinWorkshop() }
    @objc private func handleQuit() { actions.quitApp() }
}
