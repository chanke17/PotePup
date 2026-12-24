import XCTest
import AppKit
@testable import PotePupCore
@testable import PotePupUI

final class PreferencesSnapshotTests: XCTestCase {

    private static let snapshotOutputDir = URL(fileURLWithPath: "/tmp/potepup-settings-323", isDirectory: true)

    private func makeIsolatedSuite() -> (suiteName: String, defaults: UserDefaults) {
        let suite = "com.chanke.potepup.snapshot.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        return (suite, defaults)
    }

    // MARK: - 1. Streamlined StatusBar & Context Menu Contract (zh-Hans / en / ru)

    @MainActor
    func testStreamlinedStatusBarMenuHasOnlyDailyQuickActionsAcrossAllLanguages() {
        let (suite, defaults) = makeIsolatedSuite()
        defer { defaults.removePersistentDomain(forName: suite) }

        let l10n = LocalizationManager(defaults: defaults, preferredLanguagesProvider: { ["zh-Hans-CN"] })
        var activeBreed = Breed.samoyed.rawValue
        var manuallyHidden = false
        var clickThrough = true

        let customSkin = CustomSkinSummary(
            id: "mocha_corgi",
            name: "摩卡柯基",
            nameEn: "Mocha Corgi",
            author: "Workshop",
            sizeClass: "M",
            hasFrisbeeSprites: false
        )

        let controller = StatusBarController(
            actions: StatusBarController.Actions(
                togglePetVisibility: { manuallyHidden.toggle() },
                toggleClickThrough: { clickThrough.toggle() },
                selectBreedID: { activeBreed = $0 },
                throwFrisbee: { _ in },
                openPreferences: {},
                openSkinWorkshop: {},
                quitApp: {}
            ),
            state: StatusBarController.StateProvider(
                currentBreedID: { activeBreed },
                currentBreedDisplayName: { Breed(rawValue: activeBreed)?.displayName ?? customSkin.name },
                customSkins: { [customSkin] },
                isFrisbeeSupported: { Breed(rawValue: activeBreed) != nil },
                isFrisbeeEnabled: { true },
                isManuallyHidden: { manuallyHidden },
                isClickThrough: { clickThrough }
            ),
            l10n: l10n
        )

        for lang in [AppLanguage.zhHans, .en, .ru] {
            l10n.language = lang
            let menu = controller.buildContextMenu()
            // Exact 9 entries: 4 actions + sep + 2 actions + sep + quit
            XCTAssertEqual(menu.items.count, 9, "Expected exactly 9 menu items for \(lang.rawValue)")
            XCTAssertFalse(menu.items[0].isSeparatorItem)
            XCTAssertEqual(menu.items[1].state, .on)
            XCTAssertNotNil(menu.items[2].submenu, "Item 3 must be the quick switch breed submenu")
            XCTAssertTrue(menu.items[4].isSeparatorItem)
            XCTAssertEqual(menu.items[5].keyEquivalent, ",")
            XCTAssertTrue(menu.items[7].isSeparatorItem)
            XCTAssertEqual(menu.items[8].keyEquivalent, "q")

            // Clean breed submenu: 6 built-in breeds + separator + 1 custom skin = 8 items (zero clutter)
            let breedItems = menu.items[2].submenu?.items ?? []
            XCTAssertEqual(breedItems.count, 8)
            XCTAssertTrue(breedItems[6].isSeparatorItem)
            XCTAssertEqual(breedItems[1].state, .on, "Samoyed should be checked")
        }
    }

    // MARK: - 2. Isolated 4-Tab Grouped Card Preferences Snapshot & Layout Audit (Light & Dark)

    @MainActor
    func testPreferencesFourTabsRenderCleanRetinaSnapshotsInLightAndDark() throws {
        _ = NSApplication.shared
        try FileManager.default.createDirectory(at: Self.snapshotOutputDir, withIntermediateDirectories: true)

        let (suite, defaults) = makeIsolatedSuite()
        defer { defaults.removePersistentDomain(forName: suite) }

        let prefs = PreferencesStore(defaults: defaults)
        // Verify factory defaults on a fresh isolated suite before overriding anything
        XCTAssertTrue(prefs.showPeripherals, "showPeripherals must default to true")
        XCTAssertTrue(prefs.showBubbles, "showBubbles must default to true")
        XCTAssertTrue(prefs.mouseClickBubbles, "mouseClickBubbles must default to true")
        XCTAssertTrue(prefs.alwaysOnTop, "alwaysOnTop must default to true")
        XCTAssertTrue(prefs.autoHeadphonesOnMusic, "autoHeadphonesOnMusic must default to true")
        XCTAssertTrue(prefs.frisbeeEnabled, "frisbeeEnabled must default to true")
        XCTAssertFalse(prefs.horizontalFlip, "horizontalFlip must default to false")
        XCTAssertFalse(prefs.clickThrough, "clickThrough must default to false")
        XCTAssertEqual(prefs.scale, 1.00, accuracy: 1e-4)
        XCTAssertEqual(prefs.windowOpacity, 1.00, accuracy: 1e-4)
        XCTAssertEqual(prefs.backdropMode, .transparent)

        prefs.activeBreedID = Breed.samoyed.rawValue
        prefs.activeKbThemeID = KeyboardTheme.cream.rawValue
        prefs.soundEnabled = true

        let l10n = LocalizationManager(defaults: defaults, preferredLanguagesProvider: { ["zh-Hans-CN"] })
        l10n.language = .zhHans

        let customSkin = CustomSkinSummary(
            id: "mocha_corgi",
            name: "摩卡柯基",
            nameEn: "Mocha Corgi",
            author: "Workshop",
            sizeClass: "M",
            hasFrisbeeSprites: false
        )

        var autoHideFullscreen = true
        var launchAtLogin = false
        let permGranted = InputPermissionSnapshot(
            inputMonitoringGranted: true,
            accessibilityGranted: false,
            isHIDActive: true,
            isEventTapActive: true
        )

        let controller = PreferencesWindowController(
            actions: PreferencesWindowController.Actions(
                selectBreedID: { prefs.activeBreedID = $0 },
                importCustomPackPanel: {},
                importPackURLs: { _ in },
                deleteActiveCustomSkin: {},
                openSkinWorkshop: {},
                setShowPeripherals: { prefs.showPeripherals = $0 },
                selectKbThemeID: { prefs.activeKbThemeID = $0 },
                setScale: { prefs.scale = $0 },
                resetScaleTo100: { prefs.scale = 1.0 },
                flushScalePersistence: { prefs.flushPendingScalePersistence() },
                setWindowOpacity: { prefs.windowOpacity = $0 },
                setHorizontalFlip: { prefs.horizontalFlip = $0 },
                setShowBubbles: { prefs.showBubbles = $0 },
                setMouseClickBubbles: { prefs.mouseClickBubbles = $0 },
                setSoundEnabled: { prefs.soundEnabled = $0 },
                setAutoHeadphonesOnMusic: { prefs.autoHeadphonesOnMusic = $0 },
                setFrisbeeEnabled: { prefs.frisbeeEnabled = $0 },
                throwFrisbeeNow: {},
                setAlwaysOnTop: { prefs.alwaysOnTop = $0 },
                setClickThrough: { prefs.clickThrough = $0 },
                setAutoHideFullscreen: { autoHideFullscreen = $0 },
                selectBackdropMode: { prefs.backdropMode = $0 },
                setLaunchAtLogin: { launchAtLogin = $0 },
                selectLanguage: { l10n.language = $0 },
                openPermissionSettings: {},
                openGitHubHomepage: {},
                resetAllDefaults: { prefs.resetToDefaults() }
            ),
            state: PreferencesWindowController.StateProvider(
                currentBreedID: { prefs.activeBreedID },
                currentBreedDisplayName: {
                    if let builtin = Breed(rawValue: prefs.activeBreedID) {
                        return l10n.breedName(builtin)
                    }
                    return customSkin.localizedDisplayName(for: l10n.resolvedLanguage)
                },
                customSkins: { [customSkin] },
                isShowPeripherals: { prefs.showPeripherals },
                currentKbThemeID: { prefs.activeKbThemeID },
                customKbThemes: { [] },
                currentScale: { prefs.scale },
                currentWindowOpacity: { prefs.windowOpacity },
                isHorizontalFlip: { prefs.horizontalFlip },
                isShowBubbles: { prefs.showBubbles },
                isMouseClickBubbles: { prefs.mouseClickBubbles },
                isSoundEnabled: { prefs.soundEnabled },
                isAutoHeadphonesOnMusic: { prefs.autoHeadphonesOnMusic },
                isFrisbeeEnabled: { prefs.frisbeeEnabled },
                isFrisbeeSupported: { Breed(rawValue: prefs.activeBreedID) != nil },
                isAlwaysOnTop: { prefs.alwaysOnTop },
                isClickThrough: { prefs.clickThrough },
                isAutoHideFullscreen: { autoHideFullscreen },
                currentBackdropMode: { prefs.backdropMode },
                isLaunchAtLogin: { launchAtLogin },
                launchAtLoginNote: { nil },
                currentLanguage: { l10n.language },
                permissionSnapshot: { permGranted },
                appVersionString: { "0.2.0" }
            ),
            l10n: l10n
        )

        let window = try XCTUnwrap(controller.window)
        let contentView = try XCTUnwrap(window.contentView)
        XCTAssertEqual(contentView.bounds.size.width, 540, accuracy: 0.5)
        XCTAssertEqual(contentView.bounds.size.height, 470, accuracy: 0.5)

        // Conditional Delete button MUST be hidden for built-in breed and shown ONLY for custom skin
        XCTAssertFalse(controller.isDeleteCustomSkinButtonVisible, "Delete button must be hidden for built-in breeds")
        prefs.activeBreedID = customSkin.id
        controller.refresh()
        XCTAssertTrue(controller.isDeleteCustomSkinButtonVisible, "Delete button must appear when custom skin is active")
        prefs.activeBreedID = Breed.samoyed.rawValue
        controller.refresh()
        XCTAssertFalse(controller.isDeleteCustomSkinButtonVisible)

        // Verify actual NSSwitch states across all 4 tabs (AppKit draws inactive offscreen switches grey,
        // so assert the underlying control state explicitly).
        let expectedSwitchStates: [(PreferencesWindowController.TabID, [NSControl.StateValue])] = [
            (.appearance, [.on, .off]),                      // showPeripherals=ON, horizontalFlip=OFF
            (.interaction, [.on, .on, .on, .on, .on]),       // keyBubbles, mouseBubbles, sound, autoHeadphones, frisbee = ON
            (.windowObs, [.on, .off, .on]),                  // alwaysOnTop=ON, clickThrough=OFF, autoHideFullscreen=ON
            (.general, [.off])                               // launchAtLogin=OFF
        ]
        for (tab, expected) in expectedSwitchStates {
            controller.selectTab(tab)
            controller.refresh()
            let visibleSwitches = collectVisibleSwitches(in: contentView)
            XCTAssertEqual(
                visibleSwitches.map(\.state),
                expected,
                "Unexpected NSSwitch states on tab \(tab.rawValue)"
            )
        }

        let lightAppearance = try XCTUnwrap(NSAppearance(named: .aqua))
        let darkAppearance = try XCTUnwrap(NSAppearance(named: .darkAqua))

        let lightCaptures: [(PreferencesWindowController.TabID, String)] = [
            (.appearance, "macos-tab1-appearance.png"),
            (.interaction, "macos-tab2-interaction.png"),
            (.windowObs, "macos-tab3-obs.png"),
            (.general, "macos-tab4-general.png")
        ]

        for (tab, fileName) in lightCaptures {
            controller.selectTab(tab)
            controller.refresh()
            try renderSnapshot(
                window: window,
                contentView: contentView,
                appearance: lightAppearance,
                to: Self.snapshotOutputDir.appendingPathComponent(fileName)
            )
            assertNoClippedVisibleLabels(in: contentView, context: "\(fileName)")
        }

        // Render Tab 1 in Dark Mode
        controller.selectTab(.appearance)
        controller.refresh()
        try renderSnapshot(
            window: window,
            contentView: contentView,
            appearance: darkAppearance,
            to: Self.snapshotOutputDir.appendingPathComponent("macos-tab1-dark.png")
        )
        assertNoClippedVisibleLabels(in: contentView, context: "macos-tab1-dark.png")

        // Verify resetToDefaults restores clean factory values on the isolated suite
        prefs.scale = 1.65
        prefs.windowOpacity = 0.60
        prefs.alwaysOnTop = false
        prefs.backdropMode = .greenScreen
        prefs.resetToDefaults()
        XCTAssertEqual(prefs.scale, 1.0, accuracy: 1e-4)
        XCTAssertEqual(prefs.windowOpacity, 1.0, accuracy: 1e-4)
        XCTAssertTrue(prefs.alwaysOnTop)
        XCTAssertEqual(prefs.backdropMode, .transparent)
    }

    // MARK: - Snapshot & Layout Helpers

    @MainActor
    private func renderSnapshot(
        window: NSWindow,
        contentView: NSView,
        appearance: NSAppearance,
        to url: URL
    ) throws {
        window.appearance = appearance
        contentView.appearance = appearance
        contentView.layoutSubtreeIfNeeded()
        forceLayerUpdateRecursively(contentView)

        let bounds = contentView.bounds
        let scale: CGFloat = 2.0
        let rep = try XCTUnwrap(
            NSBitmapImageRep(
                bitmapDataPlanes: nil,
                pixelsWide: Int((bounds.width * scale).rounded()),
                pixelsHigh: Int((bounds.height * scale).rounded()),
                bitsPerSample: 8,
                samplesPerPixel: 4,
                hasAlpha: true,
                isPlanar: false,
                colorSpaceName: .deviceRGB,
                bytesPerRow: 0,
                bitsPerPixel: 0
            )
        )
        rep.size = bounds.size

        appearance.performAsCurrentDrawingAppearance {
            contentView.cacheDisplay(in: bounds, to: rep)
        }

        let pngData = try XCTUnwrap(rep.representation(using: .png, properties: [:]))
        XCTAssertGreaterThan(pngData.count, 4_000, "Snapshot PNG \(url.lastPathComponent) unexpectedly tiny")
        try pngData.write(to: url, options: .atomic)
    }

    private func forceLayerUpdateRecursively(_ view: NSView) {
        view.needsDisplay = true
        for sub in view.subviews {
            forceLayerUpdateRecursively(sub)
        }
    }

    private func collectVisibleSwitches(in root: NSView) -> [NSSwitch] {
        var result: [NSSwitch] = []
        func walk(_ view: NSView) {
            if view.isHidden { return }
            if let sw = view as? NSSwitch {
                result.append(sw)
                return
            }
            for sub in view.subviews {
                walk(sub)
            }
        }
        walk(root)
        return result
    }

    private func assertNoClippedVisibleLabels(in root: NSView, context: String) {
        let rootBounds = root.bounds
        var stack: [NSView] = [root]
        while let current = stack.popLast() {
            if current.isHidden { continue }
            if let field = current as? NSTextField, !field.stringValue.isEmpty {
                let rectInRoot = field.convert(field.bounds, to: root)
                XCTAssertGreaterThan(rectInRoot.width, 4, "[\(context)] Zero-width label: \(field.stringValue)")
                XCTAssertGreaterThan(rectInRoot.height, 8, "[\(context)] Zero-height label: \(field.stringValue)")
                XCTAssertGreaterThanOrEqual(rectInRoot.minX, rootBounds.minX - 1, "[\(context)] Left clipped: \(field.stringValue)")
                XCTAssertLessThanOrEqual(rectInRoot.maxX, rootBounds.maxX + 1, "[\(context)] Right clipped: \(field.stringValue)")
                XCTAssertGreaterThanOrEqual(rectInRoot.minY, rootBounds.minY - 1, "[\(context)] Bottom clipped: \(field.stringValue)")
                XCTAssertLessThanOrEqual(rectInRoot.maxY, rootBounds.maxY + 1, "[\(context)] Top clipped: \(field.stringValue)")
            }
            stack.append(contentsOf: current.subviews)
        }
    }
}
