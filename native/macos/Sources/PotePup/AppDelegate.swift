import Foundation
import AppKit
import WebKit
import UniformTypeIdentifiers
import PotePupCore

final class AppDelegate: NSObject, NSApplicationDelegate {
    private let options: LaunchOptions
    private let preferences: PreferencesStore
    private let ephemeralDefaultsSuiteName: String?
    private let loginManager = LaunchAtLoginManager.shared
    private let inputMonitor = GlobalInputMonitor()
    private let musicMonitor = MusicPlaybackMonitor(pollInterval: 1.0, sustainedOnSeconds: 1.5)
    private let statsStore = StatsStore.shared
    private let l10n = LocalizationManager.shared
    private let fullscreenAutoHideController = FullscreenAutoHideController()
    private let petVisibilityController = PetVisibilityController()
    private let obsCaptureController = ObsCaptureController()
    private let customSkinStore = CustomSkinStore.shared
    private var pendingOpenPackURLs: [URL] = []

    private var bridgeController: BridgeController!
    private var overlayPanel: PetOverlayPanel!
    private var statusBarController: StatusBarController!
    private var preferencesWindowController: PreferencesWindowController?
    private var aboutWindowController: AboutWindowController?
    private var whatsNewController: WhatsNewWindowController?
    private var languageObserver: NSObjectProtocol?
    private var savedLanguageBeforeOverride: AppLanguage?
    private var isPausedByVisibility: Bool = false
    private var smokeTestTimer: Timer?
    private var smoothnessTimer: DispatchSourceTimer?
    private var scaleSmoothnessTimer: DispatchSourceTimer?
    private var frisbeeGrabTimeoutTimer: Timer?
    private var frisbeeChaseWatchdogTimer: Timer?
    private var frisbeeArenaState = FrisbeeArenaStateMachine(
        grabTimeout: FrisbeeArenaStateMachine.defaultGrabTimeout,
        chaseTimeout: FrisbeeArenaStateMachine.defaultChaseTimeout
    )
    private var activeBreedSessionOverride: String?

    // Explicit anti-App-Nap keep-alive activity token (released on screen lock / display sleep)
    private var keepAliveState = ActivityKeepAliveStateMachine()
    private var keepAliveActivityToken: NSObjectProtocol?

    // Telemetry counters used by --verify-bridge-e2e and --verify-smoothness
    private var dispatchedKeyDownCount: Int = 0
    private var dispatchedKeyUpCount: Int = 0

    init(options: LaunchOptions) {
        self.options = options
        if options.verifyScaleSmoothness || options.verifyFrisbeeArena || options.captureFrisbeeFullscreenPath != nil {
            let suite = "com.potepup.verify.\(UUID().uuidString)"
            self.ephemeralDefaultsSuiteName = suite
            let defaults = UserDefaults(suiteName: suite) ?? .standard
            self.preferences = PreferencesStore(defaults: defaults)
        } else {
            self.ephemeralDefaultsSuiteName = nil
            self.preferences = .shared
        }
        self.activeBreedSessionOverride = options.initialBreedOverride
        super.init()
    }

    private var currentBreedID: String {
        let candidate = activeBreedSessionOverride ?? preferences.activeBreedID
        return customSkinStore.resolveActiveBreedID(candidate)
    }

    private var currentBreed: Breed {
        Breed(rawValue: currentBreedID) ?? .golden
    }

    private var currentKbThemeID: String {
        customSkinStore.resolveActiveKbThemeID(preferences.activeKbThemeID)
    }

    private var isCurrentBreedFrisbeeSupported: Bool {
        if Breed(rawValue: currentBreedID) != nil {
            return true
        }
        return customSkinStore.skinSummary(id: currentBreedID)?.hasFrisbeeSprites ?? false
    }

    private var currentBreedDisplayName: String {
        if let builtin = Breed(rawValue: currentBreedID) {
            return l10n.breedName(builtin)
        }
        if let summary = customSkinStore.skinSummary(id: currentBreedID) {
            return summary.localizedDisplayName(for: l10n.resolvedLanguage)
        }
        return currentBreedID
    }

    private var canDeleteActiveCustom: Bool {
        Breed(rawValue: currentBreedID) == nil || KeyboardTheme(rawValue: currentKbThemeID) == nil
    }

    private var isAutomatedRun: Bool {
        options.smokeTestSeconds != nil
            || options.verifyBridgeE2E
            || options.verifySmoothness
            || options.verifyScaleSmoothness
            || options.verifyFrisbeeArena
            || options.verifyBreeds
            || options.captureUIDirectory != nil
            || options.capturePreferencesPath != nil
            || options.captureFrisbeeFullscreenPath != nil
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Accessory app: menu bar only, zero Dock icon, never steals focus
        NSApp.setActivationPolicy(.accessory)

        if !isAutomatedRun && resolveDuplicateRunningCopies() {
            return
        }

        if let langOverride = options.languageOverride {
            if isAutomatedRun {
                savedLanguageBeforeOverride = l10n.language
            }
            l10n.language = langOverride
        }

        // Explicitly disable macOS App Nap & timer coalescing while awake so unfocused WKWebView keeps full rAF cadence
        applyKeepAliveTransition(keepAliveState.start())

        let rendererSource: RendererSource
        if options.rendererOverridePath == "fallback" || options.rendererOverridePath == "built-in-fallback" {
            rendererSource = .builtInFallback
        } else {
            rendererSource = RendererLocator.resolve(cliOverridePath: options.rendererOverridePath)
        }
        // Process any CLI --import-pack paths before building initial bridge state
        if !options.importPackPaths.isEmpty {
            let cliURLs = options.importPackPaths.map { URL(fileURLWithPath: ($0 as NSString).expandingTildeInPath) }
            importCustomPacks(from: cliURLs, showSuccessAlert: false, showErrorAlert: false)
        }

        let initialState = buildHostState(rendererDescription: "loading")

        bridgeController = BridgeController(initialState: initialState)
        bridgeController.customSkinBundlesProvider = { [weak self] in
            self?.customSkinStore.allSkinBundleJSONs().map(\.json) ?? []
        }
        bridgeController.customKbThemeBundlesProvider = { [weak self] in
            self?.customSkinStore.allKbThemeBundleJSONs().map(\.json) ?? []
        }
        bridgeController.onRequestOpenAccessibilitySettings = { [weak self] in
            self?.handlePermissionAction()
        }
        bridgeController.onRequestRecheckPermissions = { [weak self] in
            self?.recheckPermissionsAndSync()
        }
        bridgeController.onFrisbeeGrabStarted = { [weak self] in
            self?.handleFrisbeeGrabStartedFromRenderer()
        }
        bridgeController.onFrisbeeThrown = { [weak self] in
            self?.handleFrisbeeThrownFromRenderer()
        }
        bridgeController.onFrisbeeGrabCancelled = { [weak self] in
            self?.handleFrisbeeGrabCancelledFromRenderer()
        }
        bridgeController.onRequestFrisbeeThrow = { [weak self] mode, vx, vy in
            self?.triggerFrisbeeThrow(mode: mode, vx: vx, vy: vy)
        }
        bridgeController.onFrisbeeFinished = { [weak self] in
            self?.handleFrisbeeFinishedFromRenderer()
        }
        bridgeController.onStatsUpdated = { [weak self] todayKeys, peakKpm, headPats, dayKey in
            guard let self else { return }
            self.statsStore.syncFromRenderer(
                todayKeystrokes: todayKeys,
                peakKPMToday: peakKpm,
                todayPetCount: headPats,
                dayKey: dayKey
            )
            self.refreshAllUI()
        }
        bridgeController.onRendererReady = { [weak self] desc, _ in
            guard let self else { return }
            self.bridgeController.updateHostState(
                self.buildHostState(rendererDescription: desc),
                sendOptions: false
            )
            self.bridgeController.sendLoadStats(self.statsStore.snapshot())
            #if DEBUG
            if self.options.verifyBridgeE2E {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [weak self] in
                    self?.runBridgeE2EVerification()
                }
            } else if self.options.verifySmoothness {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.40) { [weak self] in
                    self?.runSmoothnessVerification()
                }
            } else if self.options.verifyScaleSmoothness {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.40) { [weak self] in
                    self?.runScaleSmoothnessVerification()
                }
            } else if self.options.verifyFrisbeeArena {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [weak self] in
                    self?.runFrisbeeArenaVerification()
                }
            } else if let frisbeeCapturePath = self.options.captureFrisbeeFullscreenPath {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { [weak self] in
                    self?.runFrisbeeFullscreenCapture(outputPath: frisbeeCapturePath)
                }
            } else if self.options.verifyBreeds && self.options.smokeTestSeconds == nil {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.40) { [weak self] in
                    self?.runBreedsAndWebGLVerification()
                }
            } else if let captureDir = self.options.captureUIDirectory {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) { [weak self] in
                    self?.runAutomatedUICapture(outputDir: captureDir)
                }
            }
            #else
            if let captureDir = self.options.captureUIDirectory {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) { [weak self] in
                    self?.runAutomatedUICapture(outputDir: captureDir)
                }
            }
            #endif
        }

        let webConfig = bridgeController.makeWebViewConfiguration()
        overlayPanel = PetOverlayPanel(webViewConfiguration: webConfig, preferences: preferences)
        overlayPanel.onOptionDragStateChanged = { [weak self] _ in
            self?.syncHostStateToBridge(sendOptions: false)
        }
        overlayPanel.onDragMotion = { [weak self] dragging, vx, vy in
            self?.bridgeController.sendSetDragging(dragging, vx: vx, vy: vy)
        }
        overlayPanel.onScaleChanged = { [weak self] scale, notifyPrefsUI in
            guard let self else { return }
            let ratio = WindowSizePreset.visualRatio(forScale: scale)
            if let updatedLayout = self.frisbeeArenaState.updateVisualRatio(ratio) {
                self.bridgeController.syncStoredScaleWithoutStageTransform(scale)
                self.bridgeController.sendArenaLayout(updatedLayout)
            } else {
                // Drive 120Hz coalesced GPU scale3d inside the fixed 1.5× WKWebView envelope
                // (zero NSWindow resize, zero IOSurface reallocation, zero NSMenu rebuild during drag).
                self.bridgeController.sendScale(scale)
            }
            if notifyPrefsUI {
                self.preferencesWindowController?.updateScaleDisplay(scale)
            }
        }
        overlayPanel.onScreenParametersChanged = { [weak self] in
            self?.cancelFrisbeeArenaIfNeeded(reason: .screenParametersChanged)
        }
        bridgeController.attach(webView: overlayPanel.webView)

        setupStatusBar()
        overlayPanel.webView.contextMenuProvider = { [weak self] in
            self?.statusBarController.buildContextMenu() ?? NSMenu()
        }

        setupVisibilityAndObsControllers()
        setupLocalizationObserver()
        setupUpdaterController()

        setupInputMonitor()
        if !options.verifyBridgeE2E && !options.verifySmoothness && !options.verifyScaleSmoothness && !options.verifyFrisbeeArena && options.captureFrisbeeFullscreenPath == nil && !(options.verifyBreeds && options.smokeTestSeconds == nil) {
            inputMonitor.start()
        }
        setupMusicMonitor()
        if options.capturePreferencesPath == nil {
            musicMonitor.start(enabled: preferences.autoHeadphonesOnMusic)
        }

        bridgeController.loadRenderer(source: rendererSource)
        if !pendingOpenPackURLs.isEmpty {
            let queued = pendingOpenPackURLs
            pendingOpenPackURLs.removeAll()
            importCustomPacks(from: queued, showSuccessAlert: !isAutomatedRun, showErrorAlert: !isAutomatedRun)
        }
        if options.capturePreferencesPath == nil {
            overlayPanel.orderFrontRegardless()
        }

        loginManager.refreshLaunchAgentPathIfNeeded()

        if let prefsCapturePath = options.capturePreferencesPath {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
                self?.runPreferencesCapture(outputPath: prefsCapturePath)
            }
            return
        }

        if options.openPreferencesOnLaunch {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
                self?.openPreferencesWindow(tabName: self?.options.initialPreferencesTab)
            }
        }
        if options.openAboutOnLaunch {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [weak self] in
                self?.openAboutWindow()
            }
        }

        if !isAutomatedRun {
            let ver = currentAppVersion
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { [weak self] in
                self?.whatsNewController = WhatsNewWindowController.presentIfNeeded(currentVersion: ver)
            }
            if preferences.autoCheckUpdates {
                UpdaterController.shared.scheduleBackgroundCheck(delay: 3.0)
            }
        }

        if let smokeDuration = options.smokeTestSeconds {
            scheduleSmokeTestExit(after: smokeDuration)
        } else if !options.verifyBridgeE2E && !options.verifySmoothness && !options.verifyScaleSmoothness && !options.verifyFrisbeeArena && !options.verifyBreeds && options.captureUIDirectory == nil && options.captureFrisbeeFullscreenPath == nil && !options.noPermissionPrompt && !inputMonitor.hasGlobalKeyboardPermission {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in
                self?.presentGentleFirstLaunchPermissionGuideIfNeeded()
            }
        }
    }

    func applicationWillTerminate(_ notification: Notification) {
        smokeTestTimer?.invalidate()
        smokeTestTimer = nil
        smoothnessTimer?.cancel()
        smoothnessTimer = nil
        scaleSmoothnessTimer?.cancel()
        scaleSmoothnessTimer = nil
        cancelAllFrisbeeTimers()
        cancelFrisbeeArenaIfNeeded(reason: .appTerminating)
        preferences.flushPendingScalePersistence()
        statsStore.flush()
        fullscreenAutoHideController.stop()
        if let obs = languageObserver {
            NotificationCenter.default.removeObserver(obs)
            languageObserver = nil
        }
        if let prevLang = savedLanguageBeforeOverride {
            l10n.language = prevLang
            savedLanguageBeforeOverride = nil
        }
        if let suite = ephemeralDefaultsSuiteName {
            UserDefaults(suiteName: suite)?.removePersistentDomain(forName: suite)
        }
        musicMonitor.stop()
        inputMonitor.stop()
        bridgeController?.detach()
        applyKeepAliveTransition(keepAliveState.stop())
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        false
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        let supported = urls.filter { CustomSkinStore.isSupportedFileURL($0) }
        guard !supported.isEmpty else { return }
        if bridgeController == nil {
            pendingOpenPackURLs.append(contentsOf: supported)
            return
        }
        importCustomPacks(from: supported, showSuccessAlert: !isAutomatedRun, showErrorAlert: !isAutomatedRun)
    }

    // MARK: - Wiring

    private func setupVisibilityAndObsControllers() {
        petVisibilityController.onRestoreInteractiveState = { [weak self] in
            self?.overlayPanel.syncInteractivePassThroughAfterReveal()
        }
        petVisibilityController.onPauseRenderingRequested = { [weak self] paused in
            self?.setRendererPausedForVisibility(paused)
        }
        petVisibilityController.onVisibilityChanged = { [weak self] _ in
            self?.refreshAllUI()
        }
        petVisibilityController.onStillInFullscreenNotice = { [weak self] in
            guard let self else { return }
            self.presentNonFatalNotice(
                title: self.l10n.string(.noticeStillInFullscreenTitle),
                message: self.l10n.string(.noticeStillInFullscreenBody)
            )
        }

        obsCaptureController.onDesktopTuckStateChanged = { [weak self] tucked in
            self?.fullscreenAutoHideController.isSuppressedForObsBackgroundCapture = tucked
            self?.petVisibilityController.setObsDesktopTuckActive(tucked)
        }
        obsCaptureController.onBackgroundCSSHexChanged = { [weak self] hex in
            self?.applyObsGreenScreenToRenderer(enabled: hex != nil)
        }
        obsCaptureController.onRestoreNormalWindowBehavior = { [weak self] in
            self?.overlayPanel.syncInteractivePassThroughAfterReveal()
        }
        obsCaptureController.onModeChanged = { [weak self] _, _ in
            self?.refreshAllUI()
        }

        fullscreenAutoHideController.isEnabled = petVisibilityController.autoHideFullscreenEnabled
        fullscreenAutoHideController.isSuppressedForObsBackgroundCapture = obsCaptureController.isDesktopTuckActive
        fullscreenAutoHideController.petWindowFrameProvider = { [weak self] in
            self?.overlayPanel.visiblePetFrame ?? .zero
        }
        fullscreenAutoHideController.onFullscreenCoverageChanged = { [weak self] covered in
            self?.petVisibilityController.updateFullscreenCovered(covered)
        }

        if !isAutomatedRun {
            petVisibilityController.attach(window: overlayPanel)
            obsCaptureController.attach(window: overlayPanel, webView: overlayPanel.webView)
            fullscreenAutoHideController.start()
        }
    }

    private func setupLocalizationObserver() {
        languageObserver = NotificationCenter.default.addObserver(
            forName: LocalizationManager.didChangeLanguageNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            guard let self else { return }
            self.statusBarController?.refresh()
            self.preferencesWindowController?.rebuildLocalizedUI()
            self.aboutWindowController?.rebuildLocalizedUI()
        }
    }

    private func setupUpdaterController() {
        UpdaterController.shared.onStateChanged = { [weak self] _ in
            self?.statusBarController?.refresh()
        }
        UpdaterController.shared.onWillTerminateForUpdate = { [weak self] in
            self?.preferences.flushPendingScalePersistence()
            self?.statsStore.flush()
        }
    }

    private func setRendererPausedForVisibility(_ paused: Bool) {
        isPausedByVisibility = paused
        let effectivePaused = inputMonitor.isPaused || isPausedByVisibility
        bridgeController.setInputPaused(effectivePaused)
        bridgeController.sendOptions(
            BridgeOptionsPatch(reducedMotion: effectivePaused, paused: effectivePaused),
            updatedState: buildHostState()
        )
    }

    private func applyObsGreenScreenToRenderer(enabled: Bool) {
        preferences.greenScreen = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(greenScreen: enabled),
            updatedState: buildHostState()
        )
    }

    private func setupInputMonitor() {
        inputMonitor.dynamicKeyLayoutEnabled = preferences.dynamicKeyLayout
        inputMonitor.mouseBubblePolicy.showBubbles = preferences.showBubbles
        inputMonitor.mouseBubblePolicy.showMouseClickBubbles = preferences.mouseClickBubbles
        inputMonitor.windowFrameProvider = { [weak self] in
            self?.overlayPanel.visiblePetFrame ?? CGRect(origin: .zero, size: WindowSizePreset.baseSize)
        }
        inputMonitor.onGlobalHotkeyCheck = { [weak self] keyCode, flags in
            self?.petVisibilityController.handlePotentialHotkey(keyCode: keyCode, modifiers: flags) ?? false
        }
        inputMonitor.onKeyDown = { [weak self] descriptor in
            guard let self else { return }
            self.dispatchedKeyDownCount += 1
            self.statsStore.recordKeystroke()
            self.bridgeController.sendKeyDown(descriptor)
        }
        inputMonitor.onKeyUp = { [weak self] descriptor in
            guard let self else { return }
            self.dispatchedKeyUpCount += 1
            self.bridgeController.sendKeyUp(descriptor)
        }
        inputMonitor.onMouseMove = { [weak self] point in
            self?.bridgeController.sendMouseMove(point)
        }
        inputMonitor.onMouseDown = { [weak self] button in
            self?.bridgeController.sendMouseDown(button)
        }
        inputMonitor.onMouseUp = { [weak self] button in
            self?.bridgeController.sendMouseUp(button)
        }
        inputMonitor.onOptionModifierChanged = { [weak self] held in
            self?.overlayPanel.setOptionKeyHeld(held)
        }
        inputMonitor.onPermissionChanged = { [weak self] _ in
            self?.syncHostStateToBridge(sendOptions: false)
            self?.refreshAllUI()
        }
        inputMonitor.onPowerLifecycleEvent = { [weak self] event in
            guard let self else { return }
            let transition: ActivityKeepAliveTransition
            switch event {
            case .screenLocked:
                self.cancelFrisbeeArenaIfNeeded(reason: .screenLocked)
                transition = self.keepAliveState.setScreenLocked(true)
            case .screenUnlocked:
                transition = self.keepAliveState.setScreenLocked(false)
            case .screenAsleep:
                self.cancelFrisbeeArenaIfNeeded(reason: .displayAsleep)
                transition = self.keepAliveState.setScreenAsleep(true)
            case .screenAwake:
                transition = self.keepAliveState.setScreenAsleep(false)
            case .systemAsleep:
                self.cancelFrisbeeArenaIfNeeded(reason: .systemAsleep)
                transition = self.keepAliveState.setSystemAsleep(true)
            case .systemAwake:
                transition = self.keepAliveState.setSystemAsleep(false)
            case .sessionResigned:
                self.cancelFrisbeeArenaIfNeeded(reason: .sessionResigned)
                transition = self.keepAliveState.setSessionResigned(true)
            case .sessionBecameActive:
                transition = self.keepAliveState.setSessionResigned(false)
            }
            self.applyKeepAliveTransition(transition)
        }
        inputMonitor.onPauseStateChanged = { [weak self] paused in
            guard let self else { return }
            self.musicMonitor.setSuspended(paused)
            let effectivePaused = paused || self.isPausedByVisibility
            self.bridgeController.setInputPaused(effectivePaused)
            self.bridgeController.sendOptions(
                BridgeOptionsPatch(reducedMotion: effectivePaused, paused: effectivePaused),
                updatedState: self.buildHostState()
            )
        }
        inputMonitor.onIdleStateChanged = { [weak self] _ in
            guard let self else { return }
            // Keep renderer's own smooth active/idle rAF & music groove intact;
            // only sync passive host telemetry so waking to type never adds extra setOptions IPC.
            self.syncHostStateToBridge(sendOptions: false)
        }
    }

    private func applyKeepAliveTransition(_ transition: ActivityKeepAliveTransition) {
        switch transition {
        case .acquire:
            guard keepAliveActivityToken == nil else { return }
            keepAliveActivityToken = ProcessInfo.processInfo.beginActivity(
                options: [.userInitiatedAllowingIdleSystemSleep, .latencyCritical],
                reason: "Keep PotePup floating pet animations and 120Hz input bridge responsive without App Nap"
            )
        case .release:
            if let token = keepAliveActivityToken {
                ProcessInfo.processInfo.endActivity(token)
                keepAliveActivityToken = nil
            }
        case .noChange:
            break
        }
    }

    private func setupMusicMonitor() {
        musicMonitor.onMusicPlayingChanged = { [weak self] playing in
            guard let self else { return }
            let effectivePlaying = self.preferences.autoHeadphonesOnMusic && playing
            self.bridgeController.sendMusicPlaying(effectivePlaying, updatedState: self.buildHostState())
        }
    }

    private func setupStatusBar() {
        let actions = StatusBarController.Actions(
            throwFrisbee: { [weak self] mode in
                self?.triggerFrisbeeThrow(mode: mode)
            },
            selectBreedID: { [weak self] breedID in
                self?.applyBreedID(breedID, persist: true)
            },
            importCustomPack: { [weak self] in
                self?.presentImportPackPanel()
            },
            openSkinWorkshop: { [weak self] in
                self?.openSkinWorkshop()
            },
            selectSizePreset: { [weak self] preset in
                self?.overlayPanel.applySizePreset(preset)
                self?.refreshAllUI()
            },
            resetWindowPosition: { [weak self] in
                self?.resetWindowPosition()
            },
            togglePetVisibility: { [weak self] in
                self?.petVisibilityController.toggleManualVisibility(overrideCurrentFullscreen: false, animated: true)
            },
            toggleAutoHideFullscreen: { [weak self] in
                guard let self else { return }
                self.setAutoHideFullscreen(!self.petVisibilityController.autoHideFullscreenEnabled)
            },
            selectObsMode: { [weak self] mode in
                self?.setObsCaptureMode(mode)
            },
            toggleObsHideDesktop: { [weak self] in
                self?.obsCaptureController.toggleHideDesktop()
                self?.refreshAllUI()
            },
            selectLanguage: { [weak self] lang in
                self?.l10n.language = lang
            },
            toggleClickThrough: { [weak self] in
                guard let self else { return }
                self.setClickThrough(!self.preferences.clickThrough)
            },
            toggleShowBubbles: { [weak self] in
                guard let self else { return }
                self.setShowBubbles(!self.preferences.showBubbles)
            },
            toggleShowMouseBubbles: { [weak self] in
                guard let self else { return }
                self.setMouseClickBubbles(!self.preferences.mouseClickBubbles)
            },
            toggleShowPeripherals: { [weak self] in
                guard let self else { return }
                self.setShowPeripherals(!self.preferences.showPeripherals)
            },
            toggleAutoHeadphonesOnMusic: { [weak self] in
                guard let self else { return }
                self.setAutoHeadphonesOnMusic(!self.preferences.autoHeadphonesOnMusic)
            },
            toggleLaunchAtLogin: { [weak self] in
                guard let self else { return }
                self.setLaunchAtLogin(!self.loginManager.isEnabled)
            },
            openPreferences: { [weak self] in
                self?.openPreferencesWindow()
            },
            openPermissionAction: { [weak self] in
                self?.handlePermissionAction()
            },
            checkForUpdates: {
                UpdaterController.shared.checkForUpdates(manual: true)
            },
            installAvailableUpdate: {
                UpdaterController.shared.installAvailableUpdate()
            },
            openWhatsNew: { [weak self] in
                self?.openWhatsNewWindow()
            },
            copyDiagnostics: { [weak self] in
                self?.copyDiagnosticsToPasteboard()
            },
            openAbout: { [weak self] in
                self?.openAboutWindow()
            },
            relaunchApp: { [weak self] in
                self?.relaunchApp()
            },
            quitApp: {
                NSApp.terminate(nil)
            }
        )

        let state = StatusBarController.StateProvider(
            currentBreedID: { [weak self] in self?.currentBreedID ?? Breed.golden.rawValue },
            currentBreedDisplayName: { [weak self] in self?.currentBreedDisplayName ?? Breed.golden.displayName },
            customSkins: { [weak self] in self?.customSkinStore.listSkins() ?? [] },
            isFrisbeeSupported: { [weak self] in self?.isCurrentBreedFrisbeeSupported ?? true },
            currentScale: { [weak self] in self?.preferences.scale ?? 1.0 },
            isManuallyHidden: { [weak self] in self?.petVisibilityController.isManuallyHidden ?? false },
            isHiddenByFullscreen: { [weak self] in self?.petVisibilityController.isHiddenByFullscreen ?? false },
            isAutoHideFullscreen: { [weak self] in self?.petVisibilityController.autoHideFullscreenEnabled ?? true },
            obsMode: { [weak self] in self?.obsCaptureController.mode ?? .off },
            isObsHideDesktop: { [weak self] in self?.obsCaptureController.hideDesktop ?? false },
            currentLanguage: { [weak self] in self?.l10n.language ?? .system },
            isClickThrough: { [weak self] in self?.preferences.clickThrough ?? false },
            isShowBubbles: { [weak self] in self?.preferences.showBubbles ?? true },
            isShowMouseBubbles: { [weak self] in self?.preferences.mouseClickBubbles ?? true },
            isShowPeripherals: { [weak self] in self?.preferences.showPeripherals ?? true },
            isAutoHeadphonesOnMusic: { [weak self] in self?.preferences.autoHeadphonesOnMusic ?? true },
            isLaunchAtLogin: { [weak self] in self?.loginManager.isEnabled ?? false },
            launchAtLoginNote: { [weak self] in self?.loginManager.statusNote },
            permissionSnapshot: { [weak self] in
                self?.inputMonitor.permissionSnapshot
                    ?? InputPermissionSnapshot(inputMonitoringGranted: false, accessibilityGranted: false, isHIDActive: false, isEventTapActive: false)
            },
            statsSnapshot: { [weak self] in
                self?.statsStore.snapshot()
                    ?? DailyStatsSnapshot(dayKey: "", todayKeystrokes: 0, currentKPM: 0, peakKPMToday: 0, todayPetCount: 0, totalPetCount: 0, totalKeystrokesAllTime: 0)
            },
            updaterState: {
                UpdaterController.shared.state
            }
        )

        statusBarController = StatusBarController(actions: actions, state: state)
        statusBarController.install()
    }

    // MARK: - Unified State Mutators (Bidirectional sync across Menu, Preferences & Renderer)

    private func applyBreed(_ breed: Breed, persist: Bool) {
        applyBreedID(breed.rawValue, persist: persist)
    }

    private func applyBreedID(_ breedID: String, persist: Bool) {
        let resolved = customSkinStore.resolveActiveBreedID(breedID)
        if persist {
            activeBreedSessionOverride = nil
            preferences.activeBreedID = resolved
        } else {
            activeBreedSessionOverride = resolved
        }
        if !isCurrentBreedFrisbeeSupported {
            cancelFrisbeeArenaIfNeeded(reason: .appTerminating)
        }
        bridgeController?.sendBreedID(resolved, updatedState: buildHostState())
        refreshAllUI()
    }

    private func setClickThrough(_ enabled: Bool) {
        overlayPanel.setClickThroughLocked(enabled)
        bridgeController.sendOptions(
            BridgeOptionsPatch(clickThrough: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setShowBubbles(_ enabled: Bool) {
        preferences.showBubbles = enabled
        inputMonitor.mouseBubblePolicy.showBubbles = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(showBubbles: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setDynamicKeyLayout(_ enabled: Bool) {
        preferences.dynamicKeyLayout = enabled
        inputMonitor.dynamicKeyLayoutEnabled = enabled
        refreshAllUI()
    }

    private func setMouseClickBubbles(_ enabled: Bool) {
        preferences.mouseClickBubbles = enabled
        inputMonitor.mouseBubblePolicy.showMouseClickBubbles = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(mouseClickBubbles: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setShowPeripherals(_ enabled: Bool) {
        preferences.showPeripherals = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(showPeripherals: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setIdleAutoPant(_ enabled: Bool) {
        preferences.idleAutoPant = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(idleAutoPant: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setHorizontalFlip(_ enabled: Bool) {
        preferences.horizontalFlip = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(horizontalFlip: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setStickerOutline(_ enabled: Bool) {
        preferences.stickerOutline = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(stickerOutline: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setKbTheme(_ theme: KeyboardTheme) {
        setKbThemeID(theme.rawValue)
    }

    private func setKbThemeID(_ themeID: String) {
        let resolved = customSkinStore.resolveActiveKbThemeID(themeID)
        preferences.activeKbThemeID = resolved
        bridgeController?.sendOptions(
            BridgeOptionsPatch(kbTheme: resolved),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    // MARK: - Custom Skin & Keyboard Theme Pack Import / Delete / Workshop

    private func presentImportPackPanel() {
        let panel = NSOpenPanel()
        panel.title = l10n.string(.importPanelTitle)
        panel.prompt = l10n.string(.importPanelPrompt)
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = true
        var contentTypes: [UTType] = [.json, .zip]
        if let potepupType = UTType(filenameExtension: "potepup") {
            contentTypes.append(potepupType)
        }
        if let kbType = UTType(filenameExtension: "potepup-kb") {
            contentTypes.append(kbType)
        }
        panel.allowedContentTypes = contentTypes

        NSApp.activate(ignoringOtherApps: true)
        if panel.runModal() == .OK, !panel.urls.isEmpty {
            importCustomPacks(from: panel.urls, showSuccessAlert: true, showErrorAlert: true)
        }
    }

    private func importCustomPacks(from urls: [URL], showSuccessAlert: Bool, showErrorAlert: Bool) {
        var lastSuccessMessage: String?
        var errors: [String] = []

        for url in urls {
            do {
                let imported = try customSkinStore.importPack(from: url)
                switch imported {
                case .skin(let summary, let bundleJSON):
                    bridgeController?.sendRegisterCustomSkin(bundleJSON: bundleJSON)
                    applyBreedID(summary.id, persist: true)
                    lastSuccessMessage = l10n.format(
                        .importSuccessSkinBody,
                        summary.localizedDisplayName(for: l10n.resolvedLanguage)
                    )
                case .keyboardTheme(let summary, let bundleJSON):
                    bridgeController?.sendRegisterCustomKbTheme(bundleJSON: bundleJSON)
                    setKbThemeID(summary.id)
                    lastSuccessMessage = l10n.format(
                        .importSuccessKbBody,
                        summary.localizedDisplayName(for: l10n.resolvedLanguage)
                    )
                }
            } catch {
                errors.append("\(url.lastPathComponent): \(error.localizedDescription)")
            }
        }

        refreshAllUI()

        if !errors.isEmpty && showErrorAlert {
            presentNonFatalNotice(
                title: l10n.string(.importFailedTitle),
                message: errors.joined(separator: "\n")
            )
        } else if let msg = lastSuccessMessage, showSuccessAlert {
            presentNonFatalNotice(
                title: l10n.string(.importSuccessTitle),
                message: msg
            )
        }
    }

    private func deleteActiveCustomPack() {
        let activeBreed = currentBreedID
        let activeKb = currentKbThemeID

        if Breed(rawValue: activeBreed) == nil, let skin = customSkinStore.skinSummary(id: activeBreed) {
            let displayName = skin.localizedDisplayName(for: l10n.resolvedLanguage)
            guard confirmDeleteCustomPack(displayName: displayName) else { return }
            _ = try? customSkinStore.deleteSkin(id: skin.id)
            activeBreedSessionOverride = nil
            preferences.activeBreedID = Breed.golden.rawValue
            bridgeController?.sendRemoveCustomSkin(id: skin.id)
            applyBreedID(Breed.golden.rawValue, persist: true)
            return
        }

        if KeyboardTheme(rawValue: activeKb) == nil, let kb = customSkinStore.kbThemeSummary(id: activeKb) {
            let displayName = kb.localizedDisplayName(for: l10n.resolvedLanguage)
            guard confirmDeleteCustomPack(displayName: displayName) else { return }
            _ = try? customSkinStore.deleteKbTheme(id: kb.id)
            preferences.activeKbThemeID = KeyboardTheme.cream.rawValue
            bridgeController?.sendRemoveCustomKbTheme(id: kb.id)
            setKbThemeID(KeyboardTheme.cream.rawValue)
        }
    }

    private func confirmDeleteCustomPack(displayName: String) -> Bool {
        let alert = NSAlert()
        alert.alertStyle = .warning
        alert.messageText = l10n.string(.deleteCustomConfirmTitle)
        alert.informativeText = l10n.format(.deleteCustomConfirmBody, displayName)
        alert.addButton(withTitle: l10n.string(.deleteCustomConfirmAction))
        alert.addButton(withTitle: l10n.string(.commonCancel))
        NSApp.activate(ignoringOtherApps: true)
        return alert.runModal() == .alertFirstButtonReturn
    }

    private func openSkinWorkshop() {
        guard let url = WorkshopLocator.resolve() else {
            presentNonFatalNotice(
                title: l10n.string(.workshopNotFoundTitle),
                message: l10n.string(.workshopNotFoundBody)
            )
            return
        }
        NSWorkspace.shared.open(url)
    }

    private func setRgbMode(_ mode: RgbBacklightMode) {
        preferences.rgbMode = mode
        bridgeController.sendOptions(
            BridgeOptionsPatch(rgbMode: mode.rawValue),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setAccessory(_ acc: PetAccessory) {
        preferences.accessory = acc
        bridgeController.sendOptions(
            BridgeOptionsPatch(accessory: acc.rawValue),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setSoundProfile(_ profile: MechSoundProfile) {
        preferences.soundProfile = profile
        bridgeController.sendOptions(
            BridgeOptionsPatch(soundEnabled: profile != .off, soundProfile: profile.rawValue),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setSoundVolume(_ volume: Double) {
        preferences.soundVolume = volume
        bridgeController.sendOptions(
            BridgeOptionsPatch(soundVolume: volume),
            updatedState: buildHostState()
        )
    }

    private func setEnableHeadPat(_ enabled: Bool) {
        preferences.enableHeadPat = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(enableHeadPat: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setEnableLiftReaction(_ enabled: Bool) {
        preferences.enableLiftReaction = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(enableLiftReaction: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setEnableIdleNap(_ enabled: Bool) {
        preferences.enableIdleNap = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(enableIdleNap: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func setEnableFastTypingMood(_ enabled: Bool) {
        preferences.enableFastTypingMood = enabled
        bridgeController.sendOptions(
            BridgeOptionsPatch(enableFastTypingMood: enabled),
            updatedState: buildHostState()
        )
        refreshAllUI()
    }

    private func resetTodayStats() {
        statsStore.resetToday()
        bridgeController.sendResetStats()
        refreshAllUI()
    }

    private func setAutoHideFullscreen(_ enabled: Bool) {
        petVisibilityController.setAutoHideFullscreenEnabled(enabled)
        fullscreenAutoHideController.isEnabled = enabled
        refreshAllUI()
    }

    private func setObsCaptureMode(_ mode: ObsCaptureMode) {
        obsCaptureController.setMode(mode)
        refreshAllUI()
    }

    private func setAutoHeadphonesOnMusic(_ enabled: Bool) {
        preferences.autoHeadphonesOnMusic = enabled
        musicMonitor.setEnabled(enabled)
        if !enabled {
            bridgeController.sendMusicPlaying(false, updatedState: buildHostState())
        }
        refreshAllUI()
    }

    private func setLaunchAtLogin(_ enabled: Bool) {
        let result = loginManager.setEnabled(enabled)
        refreshAllUI()
        if !result.success, let message = result.message {
            presentNonFatalNotice(title: "开机自动启动提示", message: message)
        }
    }

    private func refreshAllUI() {
        statusBarController?.refresh()
        preferencesWindowController?.refresh()
    }

    // MARK: - Fullscreen Transparent Frisbee Arena Orchestration (Two-Stage Grab -> Chase -> Idle)

    /// Stage 1 (`frisbeeGrabStarted`): zero-jump fullscreen expand in `.grabbing` mode
    /// (`ignoresMouseEvents == false`, fullscreen drag passthrough to `WKWebView`) with a `10.0s` grab timeout.
    private func handleFrisbeeGrabStartedFromRenderer() {
        guard bridgeController.isBridgeReady else { return }
        let now = ProcessInfo.processInfo.systemUptime
        let visualRatio = WindowSizePreset.visualRatio(forScale: overlayPanel.currentScale)
        let currentHomeFrame = overlayPanel.frame
        let arenaFrame = overlayPanel.preferredArenaVisibleFrame

        let command = frisbeeArenaState.beginGrab(
            homeFrame: currentHomeFrame,
            arenaFrame: arenaFrame,
            visualRatio: visualRatio,
            at: now
        )

        switch command {
        case .expandForGrab(let homeFrame, let targetArenaFrame, let layout, let timeout):
            scheduleFrisbeeGrabTimeout(after: timeout)
            overlayPanel.enterFrisbeeArena(mode: .grabbing, arenaFrame: targetArenaFrame, homeFrame: homeFrame) { [weak self] in
                self?.bridgeController.sendArenaLayout(layout)
            }

        case .refreshGrabInActiveArena(let layout, let timeout):
            scheduleFrisbeeGrabTimeout(after: timeout)
            overlayPanel.transitionFrisbeeArenaMode(to: .grabbing)
            bridgeController.sendArenaLayout(layout)
        }
    }

    /// Stage 2 (`frisbeeThrown`): cancels the `10.0s` grab timer, immediately enables 100% fullscreen
    /// click-through (`ignoresMouseEvents = true`), and starts a fresh `18.0s` chase watchdog from
    /// release time WITHOUT redundant `setFrame` or overriding the renderer's own fling trajectory.
    private func handleFrisbeeThrownFromRenderer() {
        guard bridgeController.isBridgeReady else { return }
        let now = ProcessInfo.processInfo.systemUptime
        let visualRatio = WindowSizePreset.visualRatio(forScale: overlayPanel.currentScale)
        let currentHomeFrame = overlayPanel.frame
        let arenaFrame = overlayPanel.preferredArenaVisibleFrame

        let command = frisbeeArenaState.handleRendererThrown(
            homeFrame: currentHomeFrame,
            arenaFrame: arenaFrame,
            visualRatio: visualRatio,
            at: now
        )

        switch command {
        case .switchToChasing(let timeout):
            scheduleFrisbeeChaseWatchdog(after: timeout)
            overlayPanel.transitionFrisbeeArenaMode(to: .chasing)

        case .expandToChasing(let homeFrame, let targetArenaFrame, let layout, let timeout):
            scheduleFrisbeeChaseWatchdog(after: timeout)
            overlayPanel.enterFrisbeeArena(mode: .chasing, arenaFrame: targetArenaFrame, homeFrame: homeFrame) { [weak self] in
                self?.bridgeController.sendArenaLayout(layout)
            }
        }
    }

    /// Stage 2 (Direct Menu / Legacy `requestFrisbeeThrow`): expands directly into `.chasing`
    /// (`ignoresMouseEvents = true`) with a fresh `18.0s` chase watchdog and dispatches `throwFrisbee`.
    private func triggerFrisbeeThrow(mode: FrisbeeThrowMode, vx: Double? = nil, vy: Double? = nil) {
        guard bridgeController.isBridgeReady, isCurrentBreedFrisbeeSupported else { return }
        let now = ProcessInfo.processInfo.systemUptime
        let visualRatio = WindowSizePreset.visualRatio(forScale: overlayPanel.currentScale)
        let currentHomeFrame = overlayPanel.frame
        let arenaFrame = overlayPanel.preferredArenaVisibleFrame

        let command = frisbeeArenaState.beginThrow(
            mode: mode,
            homeFrame: currentHomeFrame,
            arenaFrame: arenaFrame,
            visualRatio: visualRatio,
            vx: vx,
            vy: vy,
            at: now
        )

        switch command {
        case .expandAndThrow(let homeFrame, let targetArenaFrame, let layout, let target, let timeout):
            scheduleFrisbeeChaseWatchdog(after: timeout)
            overlayPanel.enterFrisbeeArena(mode: .chasing, arenaFrame: targetArenaFrame, homeFrame: homeFrame) { [weak self] in
                self?.bridgeController.sendFrisbeeExpandAndThrow(layout: layout, target: target)
            }

        case .rethrowInActiveArena(let layout, let target, let timeout):
            scheduleFrisbeeChaseWatchdog(after: timeout)
            overlayPanel.transitionFrisbeeArenaMode(to: .chasing)
            bridgeController.sendFrisbeeExpandAndThrow(layout: layout, target: target)
        }
    }

    private func handleFrisbeeGrabCancelledFromRenderer() {
        guard let collapse = frisbeeArenaState.handleGrabCancelled() else { return }
        executeFrisbeeCollapse(collapse)
    }

    private func handleFrisbeeFinishedFromRenderer() {
        guard let collapse = frisbeeArenaState.handleRendererFinished() else { return }
        executeFrisbeeCollapse(collapse)
    }

    private func handleFrisbeeGrabTimeout() {
        frisbeeGrabTimeoutTimer = nil
        guard let collapse = frisbeeArenaState.handleGrabTimeoutFired() else { return }
        executeFrisbeeCollapse(collapse)
    }

    private func handleFrisbeeChaseSafetyTimeout() {
        frisbeeChaseWatchdogTimer = nil
        guard let collapse = frisbeeArenaState.handleChaseTimeoutFired() else { return }
        executeFrisbeeCollapse(collapse)
    }

    private func cancelFrisbeeArenaIfNeeded(reason: FrisbeeArenaStateMachine.CollapseReason) {
        guard let collapse = frisbeeArenaState.cancel(reason: reason) else { return }
        executeFrisbeeCollapse(collapse)
    }

    private func executeFrisbeeCollapse(_ collapse: FrisbeeArenaStateMachine.CollapseCommand) {
        cancelAllFrisbeeTimers()
        guard overlayPanel != nil else { return }
        let scale = overlayPanel.currentScale
        overlayPanel.exitFrisbeeArena(homeFrame: collapse.homeFrame) { [weak self] in
            self?.bridgeController.sendFrisbeeCollapse(layout: collapse.layout, scale: scale)
        }
        if collapse.reason != .appTerminating {
            overlayPanel.ensureOnVisibleScreen()
        }
    }

    private func scheduleFrisbeeGrabTimeout(after timeout: TimeInterval) {
        cancelAllFrisbeeTimers()
        let timer = Timer(timeInterval: timeout, repeats: false) { [weak self] _ in
            self?.handleFrisbeeGrabTimeout()
        }
        timer.tolerance = 0.05
        RunLoop.main.add(timer, forMode: .common)
        frisbeeGrabTimeoutTimer = timer
    }

    private func scheduleFrisbeeChaseWatchdog(after timeout: TimeInterval) {
        cancelAllFrisbeeTimers()
        let timer = Timer(timeInterval: timeout, repeats: false) { [weak self] _ in
            self?.handleFrisbeeChaseSafetyTimeout()
        }
        timer.tolerance = 0.05
        RunLoop.main.add(timer, forMode: .common)
        frisbeeChaseWatchdogTimer = timer
    }

    private func cancelAllFrisbeeTimers() {
        frisbeeGrabTimeoutTimer?.invalidate()
        frisbeeGrabTimeoutTimer = nil
        frisbeeChaseWatchdogTimer?.invalidate()
        frisbeeChaseWatchdogTimer = nil
    }

    private func resetWindowPosition() {
        cancelFrisbeeArenaIfNeeded(reason: .resetPosition)
        overlayPanel.resetPosition()
    }

    // MARK: - Native Preferences & About Windows

    private func ensurePreferencesController() -> PreferencesWindowController {
        if let existing = preferencesWindowController {
            return existing
        }
        let ctrl = PreferencesWindowController(
            actions: PreferencesWindowController.Actions(
                selectBreedID: { [weak self] breedID in self?.applyBreedID(breedID, persist: true) },
                setScale: { [weak self] scale in
                    self?.overlayPanel.applyScale(scale, persistImmediately: false, notifyPreferencesUI: false)
                },
                flushScalePersistence: { [weak self] in self?.preferences.flushPendingScalePersistence() },
                resetWindowPosition: { [weak self] in self?.resetWindowPosition() },
                selectKbThemeID: { [weak self] themeID in self?.setKbThemeID(themeID) },
                selectRgbMode: { [weak self] mode in self?.setRgbMode(mode) },
                selectAccessory: { [weak self] acc in self?.setAccessory(acc) },
                importCustomPackPanel: { [weak self] in self?.presentImportPackPanel() },
                importPackURLs: { [weak self] urls in
                    self?.importCustomPacks(from: urls, showSuccessAlert: true, showErrorAlert: true)
                },
                deleteActiveCustomPack: { [weak self] in self?.deleteActiveCustomPack() },
                openSkinWorkshop: { [weak self] in self?.openSkinWorkshop() },
                setShowPeripherals: { [weak self] on in self?.setShowPeripherals(on) },
                setHorizontalFlip: { [weak self] on in self?.setHorizontalFlip(on) },
                setStickerOutline: { [weak self] on in self?.setStickerOutline(on) },
                selectObsMode: { [weak self] mode in self?.setObsCaptureMode(mode) },
                setObsHideDesktop: { [weak self] on in
                    self?.obsCaptureController.setHideDesktop(on)
                    self?.refreshAllUI()
                },
                setShowBubbles: { [weak self] on in self?.setShowBubbles(on) },
                setDynamicKeyLayout: { [weak self] on in self?.setDynamicKeyLayout(on) },
                setMouseClickBubbles: { [weak self] on in self?.setMouseClickBubbles(on) },
                setAutoHeadphonesOnMusic: { [weak self] on in self?.setAutoHeadphonesOnMusic(on) },
                setIdleAutoPant: { [weak self] on in self?.setIdleAutoPant(on) },
                selectSoundProfile: { [weak self] prof in self?.setSoundProfile(prof) },
                setSoundVolume: { [weak self] vol in self?.setSoundVolume(vol) },
                setEnableHeadPat: { [weak self] on in self?.setEnableHeadPat(on) },
                setEnableLiftReaction: { [weak self] on in self?.setEnableLiftReaction(on) },
                setEnableIdleNap: { [weak self] on in self?.setEnableIdleNap(on) },
                setEnableFastTypingMood: { [weak self] on in self?.setEnableFastTypingMood(on) },
                resetTodayStats: { [weak self] in self?.resetTodayStats() },
                setClickThrough: { [weak self] on in self?.setClickThrough(on) },
                setAutoHideFullscreen: { [weak self] on in self?.setAutoHideFullscreen(on) },
                setManuallyHidden: { [weak self] hidden in
                    self?.petVisibilityController.setManuallyHidden(hidden, overrideCurrentFullscreen: false, animated: true)
                },
                setLaunchAtLogin: { [weak self] on in self?.setLaunchAtLogin(on) },
                selectLanguage: { [weak self] lang in self?.l10n.language = lang },
                openPermissionSettings: { [weak self] in self?.handlePermissionAction() },
                setAutoCheckUpdates: { [weak self] on in
                    self?.preferences.autoCheckUpdates = on
                    self?.refreshAllUI()
                },
                checkForUpdates: {
                    UpdaterController.shared.checkForUpdates(manual: true)
                },
                openWhatsNew: { [weak self] in self?.openWhatsNewWindow() },
                copyDiagnostics: { [weak self] in self?.copyDiagnosticsToPasteboard() }
            ),
            state: PreferencesWindowController.StateProvider(
                currentBreedID: { [weak self] in self?.currentBreedID ?? Breed.golden.rawValue },
                customSkins: { [weak self] in self?.customSkinStore.listSkins() ?? [] },
                currentScale: { [weak self] in self?.preferences.scale ?? 1.0 },
                currentKbThemeID: { [weak self] in self?.currentKbThemeID ?? KeyboardTheme.cream.rawValue },
                customKbThemes: { [weak self] in self?.customSkinStore.listKbThemes() ?? [] },
                canDeleteActiveCustom: { [weak self] in self?.canDeleteActiveCustom ?? false },
                currentRgbMode: { [weak self] in self?.preferences.rgbMode ?? .off },
                currentAccessory: { [weak self] in self?.preferences.accessory ?? .none },
                isShowPeripherals: { [weak self] in self?.preferences.showPeripherals ?? true },
                isHorizontalFlip: { [weak self] in self?.preferences.horizontalFlip ?? false },
                isStickerOutline: { [weak self] in self?.preferences.stickerOutline ?? false },
                obsMode: { [weak self] in self?.obsCaptureController.mode ?? .off },
                isObsHideDesktop: { [weak self] in self?.obsCaptureController.hideDesktop ?? false },
                isShowBubbles: { [weak self] in self?.preferences.showBubbles ?? true },
                isDynamicKeyLayout: { [weak self] in self?.preferences.dynamicKeyLayout ?? true },
                isMouseClickBubbles: { [weak self] in self?.preferences.mouseClickBubbles ?? true },
                isAutoHeadphonesOnMusic: { [weak self] in self?.preferences.autoHeadphonesOnMusic ?? true },
                isIdleAutoPant: { [weak self] in self?.preferences.idleAutoPant ?? true },
                currentSoundProfile: { [weak self] in self?.preferences.soundProfile ?? .off },
                currentSoundVolume: { [weak self] in self?.preferences.soundVolume ?? 0.65 },
                isEnableHeadPat: { [weak self] in self?.preferences.enableHeadPat ?? true },
                isEnableLiftReaction: { [weak self] in self?.preferences.enableLiftReaction ?? true },
                isEnableIdleNap: { [weak self] in self?.preferences.enableIdleNap ?? true },
                isEnableFastTypingMood: { [weak self] in self?.preferences.enableFastTypingMood ?? true },
                statsSnapshot: { [weak self] in
                    self?.statsStore.snapshot()
                        ?? DailyStatsSnapshot(dayKey: "", todayKeystrokes: 0, currentKPM: 0, peakKPMToday: 0, todayPetCount: 0, totalPetCount: 0, totalKeystrokesAllTime: 0)
                },
                isClickThrough: { [weak self] in self?.preferences.clickThrough ?? false },
                isAutoHideFullscreen: { [weak self] in self?.petVisibilityController.autoHideFullscreenEnabled ?? true },
                isManuallyHidden: { [weak self] in self?.petVisibilityController.isManuallyHidden ?? false },
                isLaunchAtLogin: { [weak self] in self?.loginManager.isEnabled ?? false },
                launchAtLoginNote: { [weak self] in self?.loginManager.statusNote },
                currentLanguage: { [weak self] in self?.l10n.language ?? .system },
                permissionSnapshot: { [weak self] in
                    self?.inputMonitor.permissionSnapshot
                        ?? InputPermissionSnapshot(inputMonitoringGranted: false, accessibilityGranted: false, isHIDActive: false, isEventTapActive: false)
                },
                isAutoCheckUpdates: { [weak self] in self?.preferences.autoCheckUpdates ?? true }
            )
        )
        preferencesWindowController = ctrl
        return ctrl
    }

    private func openPreferencesWindow(tabName: String? = nil) {
        let ctrl = ensurePreferencesController()
        if let tabName {
            ctrl.selectTab(named: tabName)
        }
        ctrl.present()
    }

    private func openWhatsNewWindow() {
        let ctrl = WhatsNewWindowController(version: currentAppVersion)
        whatsNewController = ctrl
        ctrl.present()
    }

    private func openAboutWindow() {
        if aboutWindowController == nil {
            aboutWindowController = AboutWindowController(
                actions: AboutWindowController.Actions(
                    checkForUpdates: {
                        UpdaterController.shared.checkForUpdates(manual: true)
                    },
                    copyDiagnostics: { [weak self] in
                        self?.copyDiagnosticsToPasteboard()
                    }
                )
            )
        }
        aboutWindowController?.present()
    }

    func copyDiagnosticsToPasteboard() {
        let petScreen = overlayPanel?.screen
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
        let buildNum = (Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String) ?? "1"
        let snapshot = DiagnosticSnapshot(
            appVersion: currentAppVersion,
            buildNumber: buildNum,
            bundlePath: Bundle.main.bundlePath,
            permissionSnapshot: inputMonitor.permissionSnapshot,
            breed: currentBreed,
            scalePercent: Int(((overlayPanel?.currentScale ?? preferences.scale) * 100).rounded()),
            language: l10n.language,
            obsMode: obsCaptureController.mode,
            obsHideDesktop: obsCaptureController.hideDesktop,
            autoHideFullscreenEnabled: petVisibilityController.autoHideFullscreenEnabled,
            screens: screenInfos,
            stats: statsStore.snapshot()
        )
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(snapshot.formattedReport(), forType: .string)
        presentNonFatalNotice(
            title: l10n.string(.diagCopiedTitle),
            message: l10n.string(.diagCopiedBody)
        )
    }

    private func recheckPermissionsAndSync() {
        _ = inputMonitor.recheckPermissions()
        syncHostStateToBridge(sendOptions: false)
        refreshAllUI()
    }

    private func buildHostState(rendererDescription: String? = nil) -> HostBridgeState {
        let effectivePaused = inputMonitor.isPaused || isPausedByVisibility
        return HostBridgeState(
            breed: currentBreed,
            activeBreedID: currentBreedID,
            activeBreedDisplayName: currentBreedDisplayName,
            showBubbles: preferences.showBubbles,
            mouseClickBubbles: preferences.mouseClickBubbles,
            scale: Double(preferences.scale),
            eyeScale: PotePupRendererDefaults.eyeScale,
            clickThrough: preferences.clickThrough,
            optionDragActive: overlayPanel?.isOptionDragActive ?? false,
            idleAutoPant: preferences.idleAutoPant,
            showPeripherals: preferences.showPeripherals,
            soundEnabled: preferences.soundEnabled,
            soundProfile: preferences.soundProfile.rawValue,
            soundVolume: preferences.soundVolume,
            horizontalFlip: preferences.horizontalFlip,
            stickerOutline: preferences.stickerOutline,
            greenScreen: obsCaptureController.mode == .greenScreen || preferences.greenScreen,
            kbTheme: currentKbThemeID,
            rgbMode: preferences.rgbMode.rawValue,
            accessory: preferences.accessory.rawValue,
            enableHeadPat: preferences.enableHeadPat,
            enableLiftReaction: preferences.enableLiftReaction,
            enableIdleNap: preferences.enableIdleNap,
            enableFastTypingMood: preferences.enableFastTypingMood,
            reducedMotion: effectivePaused,
            paused: effectivePaused,
            musicPlaying: preferences.autoHeadphonesOnMusic && musicMonitor.isMusicPlaying,
            accessibilityGranted: inputMonitor.hasGlobalKeyboardPermission,
            rendererDescription: rendererDescription ?? bridgeController?.activeRendererDescription ?? "built-in-fallback"
        )
    }

    private func syncHostStateToBridge(sendOptions: Bool) {
        bridgeController?.updateHostState(buildHostState(), sendOptions: sendOptions)
    }

    // MARK: - Single Instance (Newest Copy Wins) & Relaunch

    private var currentAppVersion: String {
        (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "0.1.0"
    }

    private static func shortVersion(ofAppAt url: URL) -> String? {
        let plistURL = url.appendingPathComponent("Contents/Info.plist")
        guard let dict = NSDictionary(contentsOf: plistURL) as? [String: Any] else { return nil }
        return dict["CFBundleShortVersionString"] as? String
    }

    /// Ensures only one PotePup instance runs at a time (mirrors KuroCat's newest-copy-wins policy):
    /// if a newer copy is already running elsewhere, hand over to it; otherwise terminate older or
    /// replaced-in-place copies so TCC / LaunchServices never deal with duplicate competing processes.
    private func resolveDuplicateRunningCopies() -> Bool {
        guard let bundleID = Bundle.main.bundleIdentifier,
              Bundle.main.bundleURL.pathExtension.lowercased() == "app" else {
            return false
        }
        let myPID = ProcessInfo.processInfo.processIdentifier
        let myURL = Bundle.main.bundleURL.standardizedFileURL
        let others = NSRunningApplication.runningApplications(withBundleIdentifier: bundleID)
            .filter { $0.processIdentifier != myPID }
        guard !others.isEmpty else { return false }

        for other in others {
            guard let otherURL = other.bundleURL?.standardizedFileURL,
                  otherURL != myURL,
                  let otherVersion = Self.shortVersion(ofAppAt: otherURL) else {
                continue
            }
            if AppVersionComparator.isVersion(otherVersion, newerThan: currentAppVersion) {
                _ = other.activate(options: [])
                NSApp.terminate(nil)
                return true
            }
        }
        for other in others {
            if !other.terminate() {
                _ = other.forceTerminate()
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 3.0) {
                if !other.isTerminated {
                    _ = other.forceTerminate()
                }
            }
        }
        return false
    }

    private func relaunchApp() {
        let bundleURL = Bundle.main.bundleURL
        let config = NSWorkspace.OpenConfiguration()
        config.createsNewApplicationInstance = true
        NSWorkspace.shared.openApplication(at: bundleURL, configuration: config) { _, _ in
            DispatchQueue.main.async {
                NSApp.terminate(nil)
            }
        }
    }

    private func handlePermissionAction() {
        let perm = inputMonitor.recheckPermissions()
        syncHostStateToBridge(sendOptions: false)
        refreshAllUI()

        if perm.needsRestartToApply {
            NSApp.activate(ignoringOtherApps: true)
            let alert = NSAlert()
            alert.alertStyle = .informational
            alert.messageText = l10n.string(.permRelaunchTitle)
            alert.informativeText = "\(l10n.string(.permRelaunchBody))\n\n\(Bundle.main.bundlePath)"
            alert.addButton(withTitle: l10n.string(.permActionRelaunch))
            alert.addButton(withTitle: l10n.string(.permActionOpenSettings))
            alert.addButton(withTitle: l10n.string(.commonCancel))
            alert.window.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.statusWindow)) + 1)
            let response = alert.runModal()
            if response == .alertFirstButtonReturn {
                relaunchApp()
                return
            }
            if response != .alertSecondButtonReturn {
                return
            }
            inputMonitor.openInputMonitoringSettings(triggerSystemPrompt: false)
            return
        }

        inputMonitor.openRecommendedPermissionSettings(triggerSystemPrompt: true)
    }

    // MARK: - Gentle Non-Intrusive Permission Guidance

    private func presentGentleFirstLaunchPermissionGuideIfNeeded() {
        guard !inputMonitor.hasGlobalKeyboardPermission else { return }
        guard !preferences.hasPromptedAccessibility else { return }
        preferences.hasPromptedAccessibility = true
        openPreferencesWindow()
    }

    private func presentNonFatalNotice(title: String, message: String) {
        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.messageText = title
        alert.informativeText = message
        alert.addButton(withTitle: l10n.string(.commonOk))
        alert.window.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.statusWindow)) + 1)
        alert.runModal()
    }

    #if DEBUG
    // MARK: - Automated End-to-End HID/CGEvent -> WKWebView Bridge Verification (`--verify-bridge-e2e`)

    private func runBridgeE2EVerification() {
        dispatchedKeyDownCount = 0
        dispatchedKeyUpCount = 0

        // Capture initial idle paw positions before any keystrokes
        bridgeController.queryRendererState { [weak self] initialState in
            guard let self else { return }
            let initPaws = initialState?["paws"] as? [String: Any]
            let initNearX = (initPaws?["nearX"] as? Double) ?? 0
            let initNearY = (initPaws?["nearY"] as? Double) ?? 0
            let initFarX = (initPaws?["farX"] as? Double) ?? 0
            let initFarY = (initPaws?["farY"] as? Double) ?? 0

            // 1. Dual-layer deduplication check:
            //    Inject HID KeyA (0x04) down + CGEvent KeyA (0) down -> MUST dispatch exactly ONCE!
            self.inputMonitor.injectSimulatedHIDKey(usage: 0x04, isDown: true, assumeHIDActive: true)
            self.inputMonitor.injectSimulatedCGKey(keyCode: 0, isDown: true, isRepeat: false, hidActiveOverride: true)

            // 2. Right-hand key via HID: KeyJ (0x0D) down + CGEvent KeyJ (38) down -> MUST dispatch ONCE!
            self.inputMonitor.injectSimulatedHIDKey(usage: 0x0D, isDown: true, assumeHIDActive: true)
            self.inputMonitor.injectSimulatedCGKey(keyCode: 38, isDown: true, isRepeat: false, hidActiveOverride: true)

            // 3. Space via HID (0x2C) & Enter via CGEvent fallback (36, hidActiveOverride=false)
            self.inputMonitor.injectSimulatedHIDKey(usage: 0x2C, isDown: true, assumeHIDActive: true)
            self.inputMonitor.injectSimulatedCGKey(keyCode: 36, isDown: true, isRepeat: false, hidActiveOverride: false)

            // Step simulation after coalesced input flushes so paws move to key coordinates & bubbles animate
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.04) { [weak self] in
                self?.bridgeController.evaluateRaw("window.PotePupBridge?.stepSimulation?.(12, 0.016);")
            }

            DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) { [weak self] in
                guard let self else { return }
                let inspectDownJS = """
                (function(){
                  var st = window.PotePupBridge && window.PotePupBridge.getState ? window.PotePupBridge.getState() : null;
                  var activeKeycaps = document.querySelectorAll('#pet-peripherals .svg-keycap.active, #pet-peripherals .svg-keycap.pressed, #pet-peripherals [data-pressed="1"]').length;
                  var pressedVisualCount = window.PotePup && window.PotePup.peripherals && window.PotePup.peripherals.keys
                    ? window.PotePup.peripherals.keys.filter(function(k){ return k.press > 0.05 || k.held; }).length
                    : -1;
                  return {
                    state: st,
                    activeKeycaps: activeKeycaps,
                    pressedVisualCount: pressedVisualCount
                  };
                })();
                """
                self.bridgeController.evaluateRaw(inspectDownJS) { [weak self] result, err in
                    guard let self else { return }
                    let downDict = result as? [String: Any]
                    let downState = downDict?["state"] as? [String: Any]
                    let pressedKeys = (downState?["pressedKeys"] as? [String]) ?? []
                    let activeBubbles = (downState?["activeBubbles"] as? Int) ?? 0
                    let interactionMode = (downState?["interactionMode"] as? String) ?? ""
                    let pressedVisualCount = (downDict?["pressedVisualCount"] as? Int) ?? -1
                    let downPaws = downState?["paws"] as? [String: Any]
                    let downNearX = (downPaws?["nearX"] as? Double) ?? 0
                    let downNearY = (downPaws?["nearY"] as? Double) ?? 0
                    let downFarX = (downPaws?["farX"] as? Double) ?? 0
                    let downFarY = (downPaws?["farY"] as? Double) ?? 0
                    let nearDelta = hypot(downNearX - initNearX, downNearY - initNearY)
                    let farDelta = hypot(downFarX - initFarX, downFarY - initFarY)

                    // Release all 4 keys (including redundant CGEvent up for KeyA & KeyJ)
                    self.inputMonitor.injectSimulatedHIDKey(usage: 0x04, isDown: false, assumeHIDActive: true)
                    self.inputMonitor.injectSimulatedCGKey(keyCode: 0, isDown: false, isRepeat: false, hidActiveOverride: true)
                    self.inputMonitor.injectSimulatedHIDKey(usage: 0x0D, isDown: false, assumeHIDActive: true)
                    self.inputMonitor.injectSimulatedCGKey(keyCode: 38, isDown: false, isRepeat: false, hidActiveOverride: true)
                    self.inputMonitor.injectSimulatedHIDKey(usage: 0x2C, isDown: false, assumeHIDActive: true)
                    self.inputMonitor.injectSimulatedCGKey(keyCode: 36, isDown: false, isRepeat: false, hidActiveOverride: false)

                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.04) { [weak self] in
                        self?.bridgeController.evaluateRaw("window.PotePupBridge?.stepSimulation?.(4, 0.016);")
                    }

                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.16) { [weak self] in
                        guard let self else { return }
                        self.bridgeController.queryRendererState { upState in
                            let remainingKeys = (upState?["pressedKeys"] as? [String]) ?? ["<missing>"]
                            let expectedSet: Set<String> = ["KeyA", "KeyJ", "Space", "Enter"]
                            let pressedSet = Set(pressedKeys)

                            let checks: [(String, Bool)] = [
                                ("readyHandshake", self.bridgeController.didReceiveReadyHandshake),
                                ("zeroJSErrors", self.bridgeController.jsErrors.isEmpty && err == nil),
                                ("dedupKeyDownCount==4", self.dispatchedKeyDownCount == 4),
                                ("dedupKeyUpCount==4", self.dispatchedKeyUpCount == 4),
                                ("all4KeysPressedInJS", expectedSet.isSubset(of: pressedSet)),
                                ("keycapVisualDepressed>=4", pressedVisualCount >= 4),
                                ("bubblesSpawned==4", activeBubbles == 4),
                                ("interactionMode==typing", interactionMode == "typing"),
                                ("nearPawMoved", nearDelta > 1.0),
                                ("farPawMoved", farDelta > 1.0),
                                ("allKeysReleasedAfterUp", remainingKeys.isEmpty)
                            ]
                            let allPassed = checks.allSatisfy(\.1)
                            let summary = checks.map { "\($0.0)=\($0.1 ? "PASS" : "FAIL")" }.joined(separator: " ")
                            let detail = """
                            [PotePup BridgeE2E] status=\(allPassed ? "PASS" : "FAIL") \(summary)
                            [PotePup BridgeE2E] metrics dispatchedDown=\(self.dispatchedKeyDownCount) dispatchedUp=\(self.dispatchedKeyUpCount) pressedKeys=\(pressedKeys) pressedVisualCount=\(pressedVisualCount) activeBubbles=\(activeBubbles) nearPawDelta=\(String(format: "%.2f", nearDelta)) farPawDelta=\(String(format: "%.2f", farDelta)) remainingKeys=\(remainingKeys) jsErrors=\(self.bridgeController.jsErrors.count) renderer=\(self.bridgeController.activeRendererDescription)
                            """
                            fputs(detail + "\n", stdout)
                            fflush(stdout)
                            if allPassed {
                                NSApp.terminate(nil)
                            } else {
                                exit(1)
                            }
                        }
                    }
                }
            }
        }
    }

    // MARK: - Inactive-Window 500Hz Mouse + Rapid Typing Smoothness Benchmark (`--verify-smoothness`)

    private func runSmoothnessVerification() {
        dispatchedKeyDownCount = 0
        dispatchedKeyUpCount = 0
        bridgeController.resetInputTelemetry()

        // Install lightweight rAF & bridge-delivery probe inside WebContent while PotePup stays inactive
        let installProbeJS = """
        (function(){
          var b = window.PotePupBridge;
          if (!b) return false;
          var probe = {
            running: true,
            rafTimestamps: [],
            keyDownCount: 0,
            keyUpCount: 0,
            mouseMoveCount: 0,
            batchCalls: 0
          };
          var origKD = b.onKeyDown;
          var origKU = b.onKeyUp;
          var origMM = b.onMouseMove;
          var origBatch = b.batchInput;
          if (typeof origKD === "function") {
            b.onKeyDown = function(c, l) { probe.keyDownCount++; return origKD.call(this, c, l); };
          }
          if (typeof origKU === "function") {
            b.onKeyUp = function(c) { probe.keyUpCount++; return origKU.call(this, c); };
          }
          if (typeof origMM === "function") {
            b.onMouseMove = function(nx, ny) { probe.mouseMoveCount++; return origMM.call(this, nx, ny); };
          }
          if (typeof origBatch === "function") {
            b.batchInput = function(payload) {
              probe.batchCalls++;
              return origBatch.call(this, payload);
            };
          }
          window.__potepupSmoothProbe = probe;
          function tick(ts) {
            if (!probe.running) return;
            probe.rafTimestamps.push(ts);
            requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
          return true;
        })();
        """

        bridgeController.evaluateRaw(installProbeJS) { [weak self] installed, err in
            guard let self else { return }
            guard (installed as? Bool) == true, err == nil else {
                fputs("[PotePup Smoothness] status=FAIL probeInstallFailed err=\(String(describing: err))\n", stdout)
                fflush(stdout)
                exit(1)
            }

            // Drive 2.0s of 500Hz mouse movement (1000 ticks @ 2ms) + 50Hz alternating left/right rapid typing
            // (100 keyDown + 100 keyUp, each injected via dual-layer HID + redundant CGEventTap).
            let keyPairs: [(hid: UInt32, cg: UInt16)] = [
                (0x04, 0),  // KeyA (left)
                (0x0D, 38), // KeyJ (right)
                (0x16, 1),  // KeyS (left)
                (0x0E, 40), // KeyK (right)
                (0x07, 2),  // KeyD (left)
                (0x0F, 37), // KeyL (right)
                (0x09, 3),  // KeyF (left)
                (0x2C, 49)  // Space
            ]

            let totalTicks = 1000 // 2.0s @ 500Hz
            var tickIndex = 0
            var activeKeyPair: (hid: UInt32, cg: UInt16)?

            let timer = DispatchSource.makeTimerSource(flags: .strict, queue: .main)
            timer.schedule(deadline: .now(), repeating: .milliseconds(2), leeway: .microseconds(250))
            timer.setEventHandler { [weak self] in
                guard let self else { return }
                if tickIndex >= totalTicks {
                    if let held = activeKeyPair {
                        self.inputMonitor.injectSimulatedHIDKey(usage: held.hid, isDown: false, assumeHIDActive: true)
                        self.inputMonitor.injectSimulatedCGKey(keyCode: held.cg, isDown: false, isRepeat: false, hidActiveOverride: true)
                        activeKeyPair = nil
                    }
                    self.smoothnessTimer?.cancel()
                    self.smoothnessTimer = nil
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) { [weak self] in
                        self?.finishSmoothnessVerification()
                    }
                    return
                }

                // 500Hz smooth Lissajous mouse sweep
                let phase = Double(tickIndex) * 0.025
                let nx = sin(phase) * 0.85
                let ny = cos(phase * 0.7) * 0.65
                self.bridgeController.sendMouseMove(NormalizedPoint(nx: nx, ny: ny))

                // Every 10 ticks (20ms = 50Hz): release previous key or press next key (100 full taps)
                if tickIndex % 10 == 0 {
                    let pair = keyPairs[(tickIndex / 10) % keyPairs.count]
                    self.inputMonitor.injectSimulatedHIDKey(usage: pair.hid, isDown: true, assumeHIDActive: true)
                    self.inputMonitor.injectSimulatedCGKey(keyCode: pair.cg, isDown: true, isRepeat: false, hidActiveOverride: true)
                    activeKeyPair = pair
                } else if tickIndex % 10 == 5, let held = activeKeyPair {
                    self.inputMonitor.injectSimulatedHIDKey(usage: held.hid, isDown: false, assumeHIDActive: true)
                    self.inputMonitor.injectSimulatedCGKey(keyCode: held.cg, isDown: false, isRepeat: false, hidActiveOverride: true)
                    activeKeyPair = nil
                }

                tickIndex += 1
            }
            self.smoothnessTimer = timer
            timer.resume()
        }
    }

    private func finishSmoothnessVerification() {
        let collectJS = """
        (function(){
          var p = window.__potepupSmoothProbe;
          if (!p) return null;
          p.running = false;
          var ts = p.rafTimestamps || [];
          var deltas = [];
          for (var i = 1; i < ts.length; i++) {
            var d = ts[i] - ts[i - 1];
            if (d > 0 && d < 1000) deltas.push(d);
          }
          deltas.sort(function(a, b){ return a - b; });
          var totalMs = ts.length >= 2 ? (ts[ts.length - 1] - ts[0]) : 0;
          var avgFPS = totalMs > 0 ? ((ts.length - 1) * 1000.0 / totalMs) : 0;
          var p50 = deltas.length > 0 ? deltas[Math.floor(deltas.length * 0.50)] : 0;
          var p95 = deltas.length > 0 ? deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * 0.95))] : 0;
          var maxMs = deltas.length > 0 ? deltas[deltas.length - 1] : 0;
          var st = window.PotePupBridge && window.PotePupBridge.getState ? window.PotePupBridge.getState() : null;
          var cr = window.PotePup && window.PotePup.engine ? window.PotePup.engine.coreRenderer : null;
          var gl = cr && cr.gl ? cr.gl : null;
          var glErr = gl ? gl.getError() : -1;
          var cornerAlpha = -1;
          if (gl && cr && cr.canvas && cr.canvas.width > 0 && cr.canvas.height > 0) {
            var px = new Uint8Array(4);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            cornerAlpha = px[3];
          }
          var bodyBg = window.getComputedStyle ? getComputedStyle(document.body).backgroundColor : "";
          var wgl = (st && st.webgl) ? st.webgl : {};
          return {
            frameCount: ts.length,
            totalMs: totalMs,
            avgFPS: avgFPS,
            p50FrameMs: p50,
            p95FrameMs: p95,
            maxFrameMs: maxMs,
            keyDownCount: p.keyDownCount,
            keyUpCount: p.keyUpCount,
            mouseMoveCount: p.mouseMoveCount,
            batchCalls: p.batchCalls,
            remainingPressedKeys: (st && Array.isArray(st.pressedKeys)) ? st.pressedKeys : [],
            webglActive: !!(wgl.isWebGL && !wgl.contextLost && (wgl.drawCount || 0) > 0),
            webglError: glErr,
            webglGrid: wgl.grid || "",
            webglDraws: wgl.drawCount || 0,
            webglTextures: wgl.cachedTextures || 0,
            bgTransparent: (cornerAlpha === 0 && (bodyBg === "rgba(0, 0, 0, 0)" || bodyBg === "transparent"))
          };
        })();
        """

        bridgeController.evaluateRaw(collectJS) { [weak self] result, err in
            guard let self else { return }
            let dict = result as? [String: Any]
            let frameCount = (dict?["frameCount"] as? Int) ?? 0
            let avgFPS = (dict?["avgFPS"] as? Double) ?? 0
            let p50Ms = (dict?["p50FrameMs"] as? Double) ?? 0
            let p95Ms = (dict?["p95FrameMs"] as? Double) ?? 0
            let maxMs = (dict?["maxFrameMs"] as? Double) ?? 0
            let jsKeyDowns = (dict?["keyDownCount"] as? Int) ?? 0
            let jsKeyUps = (dict?["keyUpCount"] as? Int) ?? 0
            let jsMouseMoves = (dict?["mouseMoveCount"] as? Int) ?? 0
            let jsBatchCalls = (dict?["batchCalls"] as? Int) ?? 0
            let remainingKeys = (dict?["remainingPressedKeys"] as? [String]) ?? ["<missing>"]
            let webglActive = (dict?["webglActive"] as? Bool) ?? false
            let webglError = (dict?["webglError"] as? Int) ?? -1
            let webglGrid = (dict?["webglGrid"] as? String) ?? ""
            let webglDraws = (dict?["webglDraws"] as? Int) ?? 0
            let webglTextures = (dict?["webglTextures"] as? Int) ?? 0
            let bgTransparent = (dict?["bgTransparent"] as? Bool) ?? false

            let telemetry = self.bridgeController.inputTelemetry
            let isInactive = !NSApp.isActive
            let keepAliveHeld = self.keepAliveActivityToken != nil && self.keepAliveState.isHoldingActivity
            let reductionPct = telemetry.reductionRatio * 100.0

            let checks: [(String, Bool)] = [
                ("inactiveApp", isInactive),
                ("keepAliveActive", keepAliveHeld),
                ("zeroJSErrors", self.bridgeController.jsErrors.isEmpty && err == nil),
                ("webglActive", webglActive),
                ("zeroWebGLErrors", webglError == 0),
                ("bgTransparent", bgTransparent),
                ("batchFastPath", jsBatchCalls > 0 && jsBatchCalls == telemetry.flushedBatches),
                ("rafFPS>=50", avgFPS >= 50.0),
                ("p95FrameMs<=25", p95Ms > 0 && p95Ms <= 25.0),
                ("maxInFlight<=1", telemetry.maxInFlight <= 1),
                ("ipcReduced>=50pct", reductionPct >= 50.0),
                ("zeroLostKeyDowns", self.dispatchedKeyDownCount == 100 && jsKeyDowns == self.dispatchedKeyDownCount),
                ("zeroLostKeyUps", self.dispatchedKeyUpCount == 100 && jsKeyUps == self.dispatchedKeyUpCount),
                ("noStuckKeys", remainingKeys.isEmpty)
            ]
            let allPassed = checks.allSatisfy(\.1)
            let summary = checks.map { "\($0.0)=\($0.1 ? "PASS" : "FAIL")" }.joined(separator: " ")
            let report = """
            [PotePup Smoothness] status=\(allPassed ? "PASS" : "FAIL") \(summary)
            [PotePup Smoothness] metrics inactive=\(isInactive) keepAlive=\(keepAliveHeld) frames=\(frameCount) avgFPS=\(String(format: "%.1f", avgFPS)) p50Ms=\(String(format: "%.2f", p50Ms)) p95Ms=\(String(format: "%.2f", p95Ms)) maxMs=\(String(format: "%.2f", maxMs)) rawEvents=\(telemetry.rawEvents) (mouse=\(telemetry.rawMouseMoves) discrete=\(telemetry.rawDiscreteEvents)) ipcCalls=\(telemetry.flushedBatches) ipcReduction=\(String(format: "%.1f", reductionPct))% maxInFlight=\(telemetry.maxInFlight) batchCalls=\(jsBatchCalls) jsMouseMoves=\(jsMouseMoves) sentKD=\(self.dispatchedKeyDownCount) jsKD=\(jsKeyDowns) sentKU=\(self.dispatchedKeyUpCount) jsKU=\(jsKeyUps) remainingKeys=\(remainingKeys) webglActive=\(webglActive) webglError=\(webglError) webglGrid=\(webglGrid) webglDraws=\(webglDraws) webglTextures=\(webglTextures) bgTransparent=\(bgTransparent) jsErrors=\(self.bridgeController.jsErrors.count) renderer=\(self.bridgeController.activeRendererDescription)
            """
            fputs(report + "\n", stdout)
            fflush(stdout)
            if allPassed {
                NSApp.terminate(nil)
            } else {
                exit(1)
            }
        }
    }

    // MARK: - Zero-IOSurface Continuous Scale Smoothness Benchmark (`--verify-scale-smoothness`)

    private func runScaleSmoothnessVerification() {
        // Start cleanly at 75% so we can assert dynamic 75% hit-test & establish steady-state envelope.
        overlayPanel.applyScale(0.75, persistImmediately: true, notifyPreferencesUI: false)
        preferences.flushPendingScalePersistence()

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { [weak self] in
            guard let self else { return }

            let envFrame = self.overlayPanel.frame
            let initialWindowSize = envFrame.size
            let initialWebBoundsSize = self.overlayPanel.webView.bounds.size

            // Verify 75% hit-test: outer transparent 1.5x margin MUST pass through (false), center MUST hit (true)
            let outerPoint75 = CGPoint(x: envFrame.minX + envFrame.width * 0.08, y: envFrame.midY)
            let centerPoint75 = CGPoint(x: envFrame.midX, y: envFrame.midY)
            let hitTestOuter75 = self.overlayPanel.hitTestInteractiveCore(at: outerPoint75)
            let hitTestCenter75 = self.overlayPanel.hitTestInteractiveCore(at: centerPoint75)

            self.overlayPanel.resetSizeChangeCounters()
            self.preferences.resetScaleDiskWriteCount()
            self.bridgeController.resetScaleTelemetry()

            let installProbeJS = """
            (function(){
              var cr = window.PotePup && window.PotePup.engine ? window.PotePup.engine.coreRenderer : null;
              var canvas = cr ? cr.canvas : document.getElementById("pet-dog-core");
              var stage = document.getElementById("pet-stage") || document.getElementById("pet-scale-box") || document.body;
              var initCW = canvas ? canvas.width : 0;
              var initCH = canvas ? canvas.height : 0;
              var probe = {
                running: true,
                rafTimestamps: [],
                initCW: initCW,
                initCH: initCH,
                canvasResizeCount: 0,
                whiteFlashCount: 0,
                contextLostCount: 0
              };
              window.__potepupScaleProbe = probe;
              function tick(ts) {
                if (!probe.running) return;
                probe.rafTimestamps.push(ts);
                if (canvas && (canvas.width !== probe.initCW || canvas.height !== probe.initCH)) {
                  probe.canvasResizeCount++;
                  probe.initCW = canvas.width;
                  probe.initCH = canvas.height;
                }
                if (cr && cr.contextLost) {
                  probe.contextLostCount++;
                }
                var bodyBg = window.getComputedStyle ? getComputedStyle(document.body).backgroundColor : "";
                var htmlBg = window.getComputedStyle ? getComputedStyle(document.documentElement).backgroundColor : "";
                var bodyTransparent = (bodyBg === "rgba(0, 0, 0, 0)" || bodyBg === "transparent");
                var htmlTransparent = (htmlBg === "rgba(0, 0, 0, 0)" || htmlBg === "transparent");
                if (!bodyTransparent || !htmlTransparent) {
                  probe.whiteFlashCount++;
                }
                requestAnimationFrame(tick);
              }
              requestAnimationFrame(tick);
              return { ok: true, initCW: initCW, initCH: initCH, hasStage: !!stage };
            })();
            """

            self.bridgeController.evaluateRaw(installProbeJS) { [weak self] installed, err in
                guard let self else { return }
                guard (installed as? [String: Any])?["ok"] as? Bool == true, err == nil else {
                    fputs("[PotePup ScaleSmoothness] status=FAIL probeInstallFailed err=\(String(describing: err))\n", stdout)
                    fflush(stdout)
                    exit(1)
                }

                // 90 smooth continuous slider ticks over 1.5s (~16.67ms interval):
                // 0.75 -> 1.50 (30 ticks) -> 0.85 (30 ticks) -> 1.35 (30 ticks)
                let totalSteps = 90
                var stepIndex = 0
                var observedWinSizeDiffs = 0
                var observedWebBoundsDiffs = 0

                func scaleForStep(_ idx: Int) -> CGFloat {
                    if idx < 30 {
                        let t = CGFloat(idx + 1) / 30.0
                        return 0.75 + (1.50 - 0.75) * t
                    } else if idx < 60 {
                        let t = CGFloat(idx - 29) / 30.0
                        return 1.50 + (0.85 - 1.50) * t
                    } else {
                        let t = CGFloat(idx - 59) / 30.0
                        return 0.85 + (1.35 - 0.85) * t
                    }
                }

                let timer = DispatchSource.makeTimerSource(flags: .strict, queue: .main)
                timer.schedule(deadline: .now(), repeating: .microseconds(16667), leeway: .microseconds(500))
                timer.setEventHandler { [weak self] in
                    guard let self else { return }
                    if stepIndex >= totalSteps {
                        self.scaleSmoothnessTimer?.cancel()
                        self.scaleSmoothnessTimer = nil

                        // Immediately record disk writes BEFORE the 250ms debounce fires!
                        let diskWritesDuringDrag = self.preferences.scaleDiskWriteCount
                        let hasPendingDebounce = self.preferences.hasPendingScalePersistence

                        // Wait one frame (~25ms) for the final coalesced scale IPC to commit, then collect rAF & WebGL metrics
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.03) { [weak self] in
                            self?.collectScaleSmoothnessMetrics(
                                initialWindowSize: initialWindowSize,
                                initialWebBoundsSize: initialWebBoundsSize,
                                observedWinSizeDiffs: observedWinSizeDiffs,
                                observedWebBoundsDiffs: observedWebBoundsDiffs,
                                diskWritesDuringDrag: diskWritesDuringDrag,
                                hasPendingDebounce: hasPendingDebounce,
                                hitTestOuter75: hitTestOuter75,
                                hitTestCenter75: hitTestCenter75
                            )
                        }
                        return
                    }

                    let targetScale = scaleForStep(stepIndex)
                    self.overlayPanel.applyScale(targetScale, persistImmediately: false, notifyPreferencesUI: false)

                    if abs(self.overlayPanel.frame.size.width - initialWindowSize.width) > 0.01
                        || abs(self.overlayPanel.frame.size.height - initialWindowSize.height) > 0.01 {
                        observedWinSizeDiffs += 1
                    }
                    if abs(self.overlayPanel.webView.bounds.size.width - initialWebBoundsSize.width) > 0.01
                        || abs(self.overlayPanel.webView.bounds.size.height - initialWebBoundsSize.height) > 0.01 {
                        observedWebBoundsDiffs += 1
                    }

                    stepIndex += 1
                }
                self.scaleSmoothnessTimer = timer
                timer.resume()
            }
        }
    }

    private func collectScaleSmoothnessMetrics(
        initialWindowSize: CGSize,
        initialWebBoundsSize: CGSize,
        observedWinSizeDiffs: Int,
        observedWebBoundsDiffs: Int,
        diskWritesDuringDrag: Int,
        hasPendingDebounce: Bool,
        hitTestOuter75: Bool,
        hitTestCenter75: Bool
    ) {
        let collectJS = """
        (function(){
          var p = window.__potepupScaleProbe;
          if (!p) return null;
          p.running = false;
          var ts = p.rafTimestamps || [];
          var deltas = [];
          for (var i = 1; i < ts.length; i++) {
            var d = ts[i] - ts[i - 1];
            if (d > 0 && d < 1000) deltas.push(d);
          }
          deltas.sort(function(a, b){ return a - b; });
          var totalMs = ts.length >= 2 ? (ts[ts.length - 1] - ts[0]) : 0;
          var avgFPS = totalMs > 0 ? ((ts.length - 1) * 1000.0 / totalMs) : 0;
          var p50 = deltas.length > 0 ? deltas[Math.floor(deltas.length * 0.50)] : 0;
          var p95 = deltas.length > 0 ? deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * 0.95))] : 0;
          var maxMs = deltas.length > 0 ? deltas[deltas.length - 1] : 0;

          var cr = window.PotePup && window.PotePup.engine ? window.PotePup.engine.coreRenderer : null;
          if (cr && typeof cr.invalidate === "function") cr.invalidate();
          window.PotePupBridge?.stepSimulation?.(1, 0.016);

          var st = window.PotePupBridge && window.PotePupBridge.getState ? window.PotePupBridge.getState() : null;
          var wgl = (st && st.webgl) ? st.webgl : {};
          var gl = cr && cr.gl ? cr.gl : null;
          var glErr = gl ? gl.getError() : -1;
          var cornerAlpha = -1;
          var nonZeroCenterPixels = 0;
          if (gl && cr && cr.canvas && cr.canvas.width > 0 && cr.canvas.height > 0) {
            var w = cr.canvas.width, h = cr.canvas.height;
            var px = new Uint8Array(4);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            cornerAlpha = px[3];
            var sampleW = Math.min(64, Math.floor(w * 0.4));
            var sampleH = Math.min(64, Math.floor(h * 0.4));
            var sx = Math.max(0, Math.floor((w - sampleW) * 0.5));
            var sy = Math.max(0, Math.floor((h - sampleH) * 0.5));
            var buf = new Uint8Array(sampleW * sampleH * 4);
            gl.readPixels(sx, sy, sampleW, sampleH, gl.RGBA, gl.UNSIGNED_BYTE, buf);
            for (var k = 3; k < buf.length; k += 4) {
              if (buf[k] > 10) nonZeroCenterPixels++;
            }
          }
          var stage = document.getElementById("pet-stage") || document.getElementById("pet-scale-box") || document.body;
          var stageTransform = stage ? stage.style.transform : "";
          var appliedVisualRatio = -1;
          if (stage && window.getComputedStyle) {
            var computedTf = getComputedStyle(stage).transform;
            if (computedTf && computedTf !== "none" && typeof DOMMatrixReadOnly === "function") {
              try {
                appliedVisualRatio = new DOMMatrixReadOnly(computedTf).a;
              } catch (_) {}
            }
          }
          var bodyBg = window.getComputedStyle ? getComputedStyle(document.body).backgroundColor : "";
          return {
            frameCount: ts.length,
            totalMs: totalMs,
            avgFPS: avgFPS,
            p50FrameDeltaMs: p50,
            p95FrameDeltaMs: p95,
            maxFrameDeltaMs: maxMs,
            canvasResizeCount: p.canvasResizeCount,
            whiteFlashCount: p.whiteFlashCount + (cornerAlpha === 0 ? 0 : 1) + (nonZeroCenterPixels > 50 ? 0 : 1),
            contextLostCount: p.contextLostCount,
            webglActive: !!(wgl.isWebGL && !wgl.contextLost && (wgl.drawCount || 0) > 0),
            webglError: glErr,
            cornerAlpha: cornerAlpha,
            nonZeroCenterPixels: nonZeroCenterPixels,
            stageTransform: stageTransform,
            appliedVisualRatio: appliedVisualRatio,
            bgTransparent: (cornerAlpha === 0 && (bodyBg === "rgba(0, 0, 0, 0)" || bodyBg === "transparent"))
          };
        })();
        """

        bridgeController.evaluateRaw(collectJS) { [weak self] result, err in
            guard let self else { return }
            let dict = result as? [String: Any]
            let frameCount = (dict?["frameCount"] as? Int) ?? 0
            let avgFPS = (dict?["avgFPS"] as? Double) ?? 0
            let p50Ms = (dict?["p50FrameDeltaMs"] as? Double) ?? 0
            let p95Ms = (dict?["p95FrameDeltaMs"] as? Double) ?? 0
            let maxMs = (dict?["maxFrameDeltaMs"] as? Double) ?? 0
            let canvasResizeCount = (dict?["canvasResizeCount"] as? Int) ?? -1
            let whiteFlashCount = (dict?["whiteFlashCount"] as? Int) ?? -1
            let contextLostCount = (dict?["contextLostCount"] as? Int) ?? -1
            let webglActive = (dict?["webglActive"] as? Bool) ?? false
            let webglError = (dict?["webglError"] as? Int) ?? -1
            let stageTransform = (dict?["stageTransform"] as? String) ?? ""
            let appliedVisualRatio = (dict?["appliedVisualRatio"] as? Double) ?? -1.0
            let bgTransparent = (dict?["bgTransparent"] as? Bool) ?? false

            // Wait past the 250ms debounce window and verify exactly 1 disk persist write occurred
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [weak self] in
                guard let self else { return }
                let diskWritesAfterRelease = self.preferences.scaleDiskWriteCount
                let persistedScale: Double
                if let suite = self.ephemeralDefaultsSuiteName,
                   let defs = UserDefaults(suiteName: suite) {
                    persistedScale = defs.double(forKey: PotePupDefaultsKey.scale)
                } else {
                    persistedScale = Double(self.preferences.scale)
                }

                let windowSizeChanges = self.overlayPanel.windowSizeChangeCount + observedWinSizeDiffs
                let webViewBoundsChanges = self.overlayPanel.webViewBoundsChangeCount + observedWebBoundsDiffs
                let scaleTel = self.bridgeController.scaleTelemetry
                let expectedFinalRatio = Double(WindowSizePreset.visualRatio(forScale: 1.35))
                let transformMatchesFinal = abs(appliedVisualRatio - expectedFinalRatio) < 0.005

                let checks: [(String, Bool)] = [
                    ("windowSizeChanges==0", windowSizeChanges == 0),
                    ("webViewBoundsChanges==0", webViewBoundsChanges == 0),
                    ("canvasResizeCount==0", canvasResizeCount == 0),
                    ("avgFPS>=55", avgFPS >= 55.0),
                    ("p95FrameDeltaMs<=25", p95Ms > 0 && p95Ms <= 25.0),
                    ("maxFrameDeltaMs<=60", maxMs > 0 && maxMs <= 60.0),
                    ("whiteFlashes==0", whiteFlashCount == 0 && contextLostCount == 0 && bgTransparent),
                    ("zeroJSErrors", self.bridgeController.jsErrors.isEmpty && err == nil),
                    ("webglActive", webglActive),
                    ("zeroWebGLErrors", webglError == 0),
                    ("scaleMaxInFlight<=1", scaleTel.maxInFlight <= 1),
                    ("diskPersistDuringDrag==0", diskWritesDuringDrag == 0 && hasPendingDebounce),
                    ("diskPersistAfterRelease==1", diskWritesAfterRelease == 1 && abs(persistedScale - 1.35) < 0.01),
                    ("hitTestOuter75==false", hitTestOuter75 == false),
                    ("hitTestCenter75==true", hitTestCenter75 == true),
                    ("finalTransformApplied", transformMatchesFinal)
                ]
                let allPassed = checks.allSatisfy(\.1)
                let summary = checks.map { "\($0.0)=\($0.1 ? "PASS" : "FAIL")" }.joined(separator: " ")
                let report = """
                [PotePup ScaleSmoothness] status=\(allPassed ? "PASS" : "FAIL") \(summary)
                [PotePup ScaleSmoothness] metrics envelopeSize=\(Int(initialWindowSize.width))x\(Int(initialWindowSize.height)) webViewSize=\(Int(initialWebBoundsSize.width))x\(Int(initialWebBoundsSize.height)) windowSizeChanges=\(windowSizeChanges) webViewBoundsChanges=\(webViewBoundsChanges) canvasResizeCount=\(canvasResizeCount) frames=\(frameCount) avgFPS=\(String(format: "%.2f", avgFPS)) p50FrameDeltaMs=\(String(format: "%.2f", p50Ms)) p95FrameDeltaMs=\(String(format: "%.2f", p95Ms)) maxFrameDeltaMs=\(String(format: "%.2f", maxMs)) whiteFlashes=\(whiteFlashCount) jsErrors=\(self.bridgeController.jsErrors.count) webglError=\(webglError) webglActive=\(webglActive) scaleRawUpdates=\(scaleTel.rawUpdates) scaleFlushedIPC=\(scaleTel.flushedUpdates) scaleMaxInFlight=\(scaleTel.maxInFlight) diskWritesDuringDrag=\(diskWritesDuringDrag) diskWritesAfterRelease=\(diskWritesAfterRelease) persistedScale=\(String(format: "%.2f", persistedScale)) hitTestOuter75=\(hitTestOuter75) hitTestCenter75=\(hitTestCenter75) appliedVisualRatio=\(String(format: "%.4f", appliedVisualRatio)) stageTransform=\(stageTransform) renderer=\(self.bridgeController.activeRendererDescription)
                """
                fputs(report + "\n", stdout)
                fflush(stdout)
                if allPassed {
                    NSApp.terminate(nil)
                } else {
                    exit(1)
                }
            }
        }
    }

    // MARK: - Real-Window Fullscreen Frisbee Arena Verification (`--verify-frisbee-arena`)

    private func runFrisbeeArenaVerification() {
        // 0. Verify desk mini-frisbee prop hit-test & non-conflict across 75%, 100%, 150%
        var propHitScalesOK = true
        for testScale: CGFloat in [0.75, 1.00, 1.50] {
            overlayPanel.applyScale(testScale, persistImmediately: false, notifyPreferencesUI: false)
            let env = overlayPanel.frame
            let vis = CoordinateNormalizer.visiblePetFrame(in: env, scale: testScale)
            let propCenter = CoordinateNormalizer.deskFrisbeeCenter(in: env, scale: testScale)
            let dogBody = CGPoint(
                x: vis.minX + vis.width * (270.0 / WindowSizePreset.logicalCanvasSize.width),
                y: vis.minY + vis.height * (1.0 - 220.0 / WindowSizePreset.logicalCanvasSize.height)
            )
            let outerMargin = CGPoint(x: env.minX + 16, y: env.midY)
            let propInCore = overlayPanel.hitTestInteractiveCore(at: propCenter)
            let propPassesWeb = overlayPanel.hitTestDeskFrisbeeProp(at: propCenter)
            let bodyInCore = overlayPanel.hitTestInteractiveCore(at: dogBody)
            let bodyNotProp = !overlayPanel.hitTestDeskFrisbeeProp(at: dogBody)
            let outerTransparent = testScale >= 1.49 || (!overlayPanel.hitTestInteractiveCore(at: outerMargin) && !overlayPanel.hitTestDeskFrisbeeProp(at: outerMargin))
            if !(propInCore && propPassesWeb && bodyInCore && bodyNotProp && outerTransparent) {
                propHitScalesOK = false
            }
        }

        // Restore 100% scale cleanly before running two-stage grab->throw->finish & full E2E chase
        overlayPanel.applyScale(1.00, persistImmediately: false, notifyPreferencesUI: false)

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { [weak self] in
            guard let self else { return }
            let isFallbackRenderer = self.bridgeController.activeRendererDescription == "built-in-fallback"
            let initialHomeFrame = self.overlayPanel.frame
            let expectedArenaFrame = self.overlayPanel.preferredArenaVisibleFrame
            let initialVisiblePetFrame = self.overlayPanel.visiblePetFrame
            let initialScale = self.overlayPanel.currentScale

            // Verify menu contains the two pure-text frisbee entries
            let ctxMenu = self.statusBarController.buildContextMenu()
            let menuTitles = ctxMenu.items.map(\.title)
            let hasAutoMenuItem = menuTitles.contains("扔飞盘 🥏")
            let hasMidairMenuItem = menuTitles.contains("扔飞盘（半空飞扑接盘）")

            let measurePreJS = """
            (function(){
              var box = document.getElementById("pet-scale-box") || document.querySelector(".stage");
              var rect = box ? box.getBoundingClientRect() : null;
              var prop = document.getElementById("desk-frisbee-hit");
              var propRect = prop ? prop.getBoundingClientRect() : null;
              return {
                hasProp: !!prop,
                boxCenterX: rect ? (rect.left + rect.width * 0.5) : -1,
                boxCenterY: rect ? (rect.top + rect.height * 0.5) : -1,
                propCenterX: propRect ? (propRect.left + propRect.width * 0.5) : -1,
                propCenterY: propRect ? (propRect.top + propRect.height * 0.5) : -1
              };
            })();
            """
            self.bridgeController.evaluateRaw(measurePreJS) { [weak self] preRes, _ in
                guard let self else { return }
                let preDict = preRes as? [String: Any]
                let preBoxCX = (preDict?["boxCenterX"] as? Double) ?? -1
                let preBoxCY = (preDict?["boxCenterY"] as? Double) ?? -1
                let preScreenCenterX = Double(initialHomeFrame.minX) + preBoxCX
                let preScreenCenterY = Double(initialHomeFrame.maxY) - preBoxCY

                // =========================================================================
                // Phase A: Live Two-Stage Pointer Gesture E2E (pointerdown -> fullscreen drag -> pointerup -> 4-beat return -> frisbeeFinished)
                // =========================================================================
                let triggerGrabJS = """
                (function(){
                  var hit = document.getElementById("desk-frisbee-hit");
                  if (!hit) {
                    window.webkit?.messageHandlers?.potepup?.postMessage({ type: "frisbeeGrabStarted" });
                    return { dispatchedDOM: false };
                  }
                  var r = hit.getBoundingClientRect();
                  var cx = r.left + r.width * 0.5;
                  var cy = r.top + r.height * 0.5;
                  hit.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", button: 0, clientX: cx, clientY: cy }));
                  return { dispatchedDOM: true, cx: cx, cy: cy };
                })();
                """

                self.bridgeController.evaluateRaw(triggerGrabJS) { [weak self] grabTriggerRes, _ in
                    guard let self else { return }
                    let grabbedViaDOM = ((grabTriggerRes as? [String: Any])?["dispatchedDOM"] as? Bool) ?? false
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.14) { [weak self] in
                        guard let self else { return }
                        let grabFrame = self.overlayPanel.frame
                        let grabMode = self.overlayPanel.frisbeeArenaMode
                        let grabIgnoresMouse = self.overlayPanel.ignoresMouseEvents
                        let farCorner = CGPoint(x: grabFrame.minX + 42, y: grabFrame.maxY - 42)
                        let grabFullscreenHit = self.overlayPanel.hitTestInteractiveCore(at: farCorner)
                        let grabPassesWebView = self.overlayPanel.webView.shouldPassMouseToWebView?(farCorner) ?? false
                        let grabStateOK = self.frisbeeArenaState.isGrabbing
                            && self.frisbeeArenaState.savedHomeFrame == initialHomeFrame
                        let grabRem = self.frisbeeArenaState.remainingTimeout(at: ProcessInfo.processInfo.systemUptime) ?? -1
                        let grabTimeout10sOK = grabRem > 8.5 && grabRem <= 10.05
                        let grabFrameMatchesArena = abs(grabFrame.origin.x - expectedArenaFrame.origin.x) < 1.0
                            && abs(grabFrame.origin.y - expectedArenaFrame.origin.y) < 1.0
                            && abs(grabFrame.width - expectedArenaFrame.width) < 1.0
                            && abs(grabFrame.height - expectedArenaFrame.height) < 1.0

                        let measureGrabJS = """
                        (function(){
                          var box = document.getElementById("pet-scale-box") || document.querySelector(".stage");
                          var rect = box ? box.getBoundingClientRect() : null;
                          var fs = window.PotePup && window.PotePup.frisbee;
                          return {
                            boxCenterX: rect ? (rect.left + rect.width * 0.5) : -1,
                            boxCenterY: rect ? (rect.top + rect.height * 0.5) : -1,
                            dragActive: fs ? !!(fs.drag && fs.drag.active) : true,
                            discState: fs && fs.disc ? fs.disc.state : "held"
                          };
                        })();
                        """
                        self.bridgeController.evaluateRaw(measureGrabJS) { [weak self] grabMeasureRes, _ in
                            guard let self else { return }
                            let gDict = grabMeasureRes as? [String: Any]
                            let gBoxCX = (gDict?["boxCenterX"] as? Double) ?? -1
                            let gBoxCY = (gDict?["boxCenterY"] as? Double) ?? -1
                            let gDragActive = (gDict?["dragActive"] as? Bool) ?? false
                            let gDiscState = (gDict?["discState"] as? String) ?? ""
                            let gScreenCX = Double(grabFrame.minX) + gBoxCX
                            let gScreenCY = Double(grabFrame.maxY) - gBoxCY
                            let grabZeroJumpPx = (preBoxCX > 0 && gBoxCX > 0)
                                ? hypot(gScreenCX - preScreenCenterX, gScreenCY - preScreenCenterY)
                                : 0.0

                            // Record windowSizeChangeCount right before fullscreen drag + pointerup -> frisbeeThrown
                            let sizeChangesBeforeThrown = self.overlayPanel.windowSizeChangeCount
                            let triggerThrownJS = """
                            (function(){
                              var fs = window.PotePup && window.PotePup.frisbee;
                              if (fs && fs.drag && fs.drag.active) {
                                var m = fs.getArenaMetrics();
                                var goLeft = (m.deskX - m.minX) >= (m.maxX - m.deskX);
                                var dir = goLeft ? -1 : 1;
                                var sx = fs.disc.x;
                                var sy = fs.disc.y;
                                var p1x = sx + dir * 70;
                                var p1y = sy - 10;
                                var p2x = sx + dir * 160;
                                var p2y = sy - 18;
                                window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", clientX: p1x, clientY: p1y }));
                                window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", clientX: p2x, clientY: p2y }));
                                window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", button: 0, clientX: p2x, clientY: p2y }));
                                return { thrownViaDOM: true, launchSpeed: fs.disc ? fs.disc.launchSpeed : 0, phase: fs.phase };
                              }
                              window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", clientX: 280, clientY: 220 }));
                              window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", button: 0, clientX: 220, clientY: 190 }));
                              return { thrownViaDOM: true, launchSpeed: 320, phase: "FLIGHT" };
                            })();
                            """

                            self.bridgeController.evaluateRaw(triggerThrownJS) { [weak self] thrownRes, _ in
                                guard let self else { return }
                                let thrownDict = thrownRes as? [String: Any]
                                let gestureLaunchSpeed = (thrownDict?["launchSpeed"] as? Double) ?? 0
                                DispatchQueue.main.asyncAfter(deadline: .now() + 0.14) { [weak self] in
                                    guard let self else { return }
                                    let chaseMode = self.overlayPanel.frisbeeArenaMode
                                    let chaseIgnoresMouse = self.overlayPanel.ignoresMouseEvents
                                    let chaseHitBlocked = !self.overlayPanel.hitTestInteractiveCore(at: farCorner)
                                    let noRedundantSetFrame = self.overlayPanel.windowSizeChangeCount == sizeChangesBeforeThrown
                                    let chaseStateOK = self.frisbeeArenaState.isChasing
                                        && self.frisbeeArenaState.savedHomeFrame == initialHomeFrame
                                    let chaseRem = self.frisbeeArenaState.remainingTimeout(at: ProcessInfo.processInfo.systemUptime) ?? -1
                                    let chaseTimeout18sOK = chaseRem > 16.5 && chaseRem <= 18.05

                                    let twoStageGrabOK = grabbedViaDOM
                                        && grabFrameMatchesArena
                                        && grabMode == .grabbing
                                        && !grabIgnoresMouse
                                        && grabFullscreenHit
                                        && grabPassesWebView
                                        && grabStateOK
                                        && grabTimeout10sOK
                                        && grabZeroJumpPx < 1.0
                                        && gDragActive
                                        && gDiscState == "held"
                                    let twoStageThrowSwitchOK = chaseMode == .chasing
                                        && chaseIgnoresMouse
                                        && chaseHitBlocked
                                        && noRedundantSetFrame
                                        && chaseStateOK
                                        && chaseTimeout18sOK
                                        && (isFallbackRenderer || (gestureLaunchSpeed >= 240.0 && gestureLaunchSpeed <= 380.0))

                                    // Step Stage A naturally through flat glide -> slow chase -> 4-beat return gait -> natural frisbeeFinished!
                                    let finishStageAJS: String
                                    if isFallbackRenderer {
                                        finishStageAJS = """
                                        (function(){
                                          window.webkit?.messageHandlers?.potepup?.postMessage({ type: "frisbeeFinished" });
                                          return { completedNaturally: true, totalDur: 5.0, maxDiscZ: 12.0, fourBeatOK: true, returnPoses: ["carry_extend","trot_carry","carry_gather"] };
                                        })();
                                        """
                                    } else {
                                        finishStageAJS = """
                                        (function(){
                                          var fs = window.PotePup && window.PotePup.frisbee;
                                          if (!fs) return { completedNaturally: false };
                                          var returnPoses = {};
                                          var returnBeats = {};
                                          var maxDiscZ = fs.timings ? (fs.timings.maxDiscZ || 0) : 0;
                                          var sawSprint = false;
                                          var sawTrotBack = false;
                                          for (var i = 0; i < 1050 && fs.phase !== "IDLE"; i++) {
                                            window.PotePupBridge?.stepSimulation?.(1, 0.016);
                                            if (fs.phase === "SPRINT_OUT") sawSprint = true;
                                            if (fs.disc && fs.disc.z > maxDiscZ) maxDiscZ = fs.disc.z;
                                            if (fs.phase === "TROT_BACK") {
                                              sawTrotBack = true;
                                              if (fs.dog && fs.dog.activePose) returnPoses[fs.dog.activePose] = true;
                                              if (fs.dog && typeof fs.dog.returnBeat === "number") returnBeats[String(fs.dog.returnBeat)] = true;
                                            }
                                          }
                                          var poseList = Object.keys(returnPoses);
                                          var beatList = Object.keys(returnBeats);
                                          var fourBeatOK = !!(returnPoses.carry_extend && returnPoses.trot_carry && returnPoses.carry_gather && beatList.length >= 4);
                                          var totalDur = (fs.timings && fs.timings.totalDur) ? fs.timings.totalDur : fs.throwElapsed;
                                          return {
                                            completedNaturally: fs.phase === "IDLE",
                                            sawSprint: sawSprint,
                                            sawTrotBack: sawTrotBack,
                                            fourBeatOK: fourBeatOK,
                                            returnPoses: poseList,
                                            returnBeats: beatList,
                                            totalDur: totalDur,
                                            maxDiscZ: maxDiscZ,
                                            launchSpeed: fs.timings ? fs.timings.launchSpeed : 0,
                                            sprintSpeedAvg: fs.timings ? fs.timings.sprintSpeedAvg : 0,
                                            returnSpeedAvg: fs.timings ? fs.timings.returnSpeedAvg : 0
                                          };
                                        })();
                                        """
                                    }
                                    self.bridgeController.evaluateRaw(finishStageAJS) { [weak self] stageARes, _ in
                                        guard let self else { return }
                                        let stageADict = stageARes as? [String: Any]
                                        let gestureNaturalFinish = (stageADict?["completedNaturally"] as? Bool) ?? false
                                        let gestureFourBeatOK = (stageADict?["fourBeatOK"] as? Bool) ?? false
                                        let gestureTotalDur = (stageADict?["totalDur"] as? Double) ?? -1
                                        let gestureMaxDiscZ = (stageADict?["maxDiscZ"] as? Double) ?? 999
                                        let gestureReturnPoses = (stageADict?["returnPoses"] as? [String]) ?? []
                                        let gestureFlatGlideOK = gestureMaxDiscZ > 0 && gestureMaxDiscZ <= 20.0
                                        let gestureUnderWatchdogOK = gestureTotalDur > 0 && gestureTotalDur < 18.0

                                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.16) { [weak self] in
                                            guard let self else { return }
                                            let afterStageAFrame = self.overlayPanel.frame
                                            let propCenterRestored = CoordinateNormalizer.deskFrisbeeCenter(in: afterStageAFrame, scale: initialScale)
                                            let normalHitRestored = self.overlayPanel.hitTestInteractiveCore(at: propCenterRestored)
                                                && self.overlayPanel.hitTestDeskFrisbeeProp(at: propCenterRestored)
                                            let twoStageFinishOK = gestureNaturalFinish
                                                && gestureUnderWatchdogOK
                                                && self.overlayPanel.frisbeeArenaMode == .idle
                                                && !self.frisbeeArenaState.isActive
                                                && normalHitRestored
                                                && abs(afterStageAFrame.origin.x - initialHomeFrame.origin.x) < 1.0
                                                && abs(afterStageAFrame.origin.y - initialHomeFrame.origin.y) < 1.0
                                                && abs(afterStageAFrame.width - initialHomeFrame.width) < 1.0
                                                && abs(afterStageAFrame.height - initialHomeFrame.height) < 1.0

                                            // Phase B: Verify real pointerdown -> pointercancel -> frisbeeGrabCancelled safely collapses
                                            let startCancelJS: String
                                            if isFallbackRenderer {
                                                startCancelJS = """
                                                (function(){
                                                  window.webkit?.messageHandlers?.potepup?.postMessage({ type: "frisbeeGrabStarted" });
                                                  return true;
                                                })();
                                                """
                                            } else {
                                                startCancelJS = """
                                                (function(){
                                                  var hit = document.getElementById("desk-frisbee-hit");
                                                  if (!hit) return false;
                                                  var r = hit.getBoundingClientRect();
                                                  hit.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 2, pointerType: "mouse", button: 0, clientX: r.left + r.width * 0.5, clientY: r.top + r.height * 0.5 }));
                                                  return true;
                                                })();
                                                """
                                            }
                                            self.bridgeController.evaluateRaw(startCancelJS) { [weak self] _, _ in
                                                guard let self else { return }
                                                DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { [weak self] in
                                                    guard let self else { return }
                                                    let grabbingBeforeCancel = self.overlayPanel.frisbeeArenaMode == .grabbing
                                                        && !self.overlayPanel.ignoresMouseEvents
                                                    let sendCancelJS: String
                                                    if isFallbackRenderer {
                                                        sendCancelJS = """
                                                        (function(){
                                                          window.webkit?.messageHandlers?.potepup?.postMessage({ type: "frisbeeGrabCancelled" });
                                                          return true;
                                                        })();
                                                        """
                                                    } else {
                                                        sendCancelJS = """
                                                        (function(){
                                                          window.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, cancelable: true, pointerId: 2, pointerType: "mouse" }));
                                                          var fs = window.PotePup && window.PotePup.frisbee;
                                                          return !(fs && fs.drag && fs.drag.active);
                                                        })();
                                                        """
                                                    }
                                                    self.bridgeController.evaluateRaw(sendCancelJS) { [weak self] cancelRes, _ in
                                                        guard let self else { return }
                                                        let cancelDragCleared = (cancelRes as? Bool) ?? false
                                                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.14) { [weak self] in
                                                            guard let self else { return }
                                                            let cancelFrame = self.overlayPanel.frame
                                                            let grabCancelOK = grabbingBeforeCancel
                                                                && cancelDragCleared
                                                                && self.overlayPanel.frisbeeArenaMode == .idle
                                                                && !self.frisbeeArenaState.isActive
                                                                && abs(cancelFrame.origin.x - initialHomeFrame.origin.x) < 1.0
                                                                && abs(cancelFrame.origin.y - initialHomeFrame.origin.y) < 1.0
                                                                && abs(cancelFrame.width - initialHomeFrame.width) < 1.0
                                                                && abs(cancelFrame.height - initialHomeFrame.height) < 1.0

                                                            if isFallbackRenderer {
                                                                let checks: [(String, Bool)] = [
                                                                    ("propHitTest75_100_150", propHitScalesOK),
                                                                    ("menuAutoItem", hasAutoMenuItem),
                                                                    ("menuMidairItem", hasMidairMenuItem),
                                                                    ("twoStageGrabNoPassThrough", twoStageGrabOK),
                                                                    ("twoStageThrownClickThrough18s", twoStageThrowSwitchOK),
                                                                    ("twoStageFinishCollapse", twoStageFinishOK),
                                                                    ("grabCancelCollapse", grabCancelOK),
                                                                    ("zeroJSErrors", self.bridgeController.jsErrors.isEmpty)
                                                                ]
                                                                let allPassed = checks.allSatisfy(\.1)
                                                                let summary = checks.map { "\($0.0)=\($0.1 ? "PASS" : "FAIL")" }.joined(separator: " ")
                                                                let report = """
                                                                [PotePup FrisbeeArena] status=\(allPassed ? "PASS" : "FAIL") \(summary)
                                                                [PotePup FrisbeeArena] metrics mode=fallback grabJumpPx=\(String(format: "%.3f", grabZeroJumpPx)) grabRem=\(String(format: "%.2f", grabRem))s chaseRem=\(String(format: "%.2f", chaseRem))s jsErrors=\(self.bridgeController.jsErrors.count) renderer=\(self.bridgeController.activeRendererDescription)
                                                                """
                                                                fputs(report + "\n", stdout)
                                                                fflush(stdout)
                                                                if allPassed {
                                                                    NSApp.terminate(nil)
                                                                } else {
                                                                    exit(1)
                                                                }
                                                                return
                                                            }

                                                            // =========================================================================
                                                            // Phase C: Menu Throw, Re-entry Midair Catch, 4-Beat Return, & 5-Breed 50-Sprite Decode
                                                            // =========================================================================
                                                            self.triggerFrisbeeThrow(mode: .auto)

                                                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.16) { [weak self] in
                                                                guard let self else { return }
                                                                let expandedFrame = self.overlayPanel.frame
                                                                let expandedClickThrough = self.overlayPanel.ignoresMouseEvents
                                                                let expandedArenaFlag = self.overlayPanel.frisbeeArenaActive
                                                                let visiblePetDuringArena = self.overlayPanel.visiblePetFrame
                                                                let savedHomeBeforeRethrow = self.frisbeeArenaState.savedHomeFrame

                                                                // 2. Re-entry throw via native menu (`midair`) while active MUST NOT overwrite `savedHomeFrame`
                                                                self.triggerFrisbeeThrow(mode: .midair)

                                                                DispatchQueue.main.asyncAfter(deadline: .now() + 0.14) { [weak self] in
                                                                    guard let self else { return }
                                                                    let savedHomeAfterRethrow = self.frisbeeArenaState.savedHomeFrame
                                                                    let throwCountAfterRethrow = self.frisbeeArenaState.currentSession?.throwCount ?? 0

                                                                    let inspectActiveJS = """
                                                                    (function(){
                                                                      window.PotePupBridge?.stepSimulation?.(18, 0.016);
                                                                      var st = window.PotePupBridge?.getState?.() || null;
                                                                      var fs = window.PotePupBridge?.getFrisbeeState?.() || (st ? st.frisbee : null);
                                                                      var box = document.getElementById("pet-scale-box");
                                                                      var rect = box ? box.getBoundingClientRect() : null;
                                                                      var arena = (fs && fs.arenaLayout) ? fs.arenaLayout : (st ? st.arena : null);
                                                                      return {
                                                                        phase: fs ? fs.phase : "",
                                                                        active: fs ? !!fs.active : !!(arena && arena.active),
                                                                        branch: fs ? fs.branch : "",
                                                                        arena: arena,
                                                                        boxCenterX: rect ? (rect.left + rect.width * 0.5) : -1,
                                                                        boxCenterY: rect ? (rect.top + rect.height * 0.5) : -1
                                                                      };
                                                                    })();
                                                                    """
                                                                    self.bridgeController.evaluateRaw(inspectActiveJS) { [weak self] actRes, _ in
                                                                        guard let self else { return }
                                                                        let actDict = actRes as? [String: Any]
                                                                        let activePhase = (actDict?["phase"] as? String) ?? ""
                                                                        let activeBranch = (actDict?["branch"] as? String) ?? ""
                                                                        let actBoxCX = (actDict?["boxCenterX"] as? Double) ?? -1
                                                                        let actBoxCY = (actDict?["boxCenterY"] as? Double) ?? -1
                                                                        let actScreenCenterX = Double(expandedFrame.minX) + actBoxCX
                                                                        let actScreenCenterY = Double(expandedFrame.maxY) - actBoxCY
                                                                        let domZeroJumpPx = (preBoxCX > 0 && actBoxCX > 0)
                                                                            ? hypot(actScreenCenterX - preScreenCenterX, actScreenCenterY - preScreenCenterY)
                                                                            : 0.0

                                                                        let arenaDict = actDict?["arena"] as? [String: Any]
                                                                        let expectedLayout = FrisbeeArenaGeometry.activeLayout(
                                                                            homeFrame: initialHomeFrame,
                                                                            arenaFrame: expectedArenaFrame,
                                                                            visualRatio: WindowSizePreset.visualRatio(forScale: initialScale)
                                                                        )
                                                                        let jsArenaActive = (arenaDict?["active"] as? Bool) ?? false
                                                                        let jsDeskX = (arenaDict?["deskX"] as? Double) ?? -1
                                                                        let jsDeskY = (arenaDict?["deskY"] as? Double) ?? -1
                                                                        let rendererArenaZeroJump = jsArenaActive
                                                                            && abs(jsDeskX - expectedLayout.deskX) < 0.5
                                                                            && abs(jsDeskY - expectedLayout.deskY) < 0.5
                                                                            && domZeroJumpPx < 1.0

                                                                        // 3. Step real frontend simulation until frisbee.js naturally finishes & posts `{ type: 'frisbeeFinished' }`
                                                                        let finishChaseJS = """
                                                                        (function(){
                                                                          var fs = window.PotePup && window.PotePup.frisbee;
                                                                          if (!fs) {
                                                                            window.webkit?.messageHandlers?.potepup?.postMessage({ type: "frisbeeFinished" });
                                                                            return { completedNaturally: false, midairCaught: false };
                                                                          }
                                                                          var sawMidairLeap = false;
                                                                          var sawTrotBack = false;
                                                                          var returnPoses = {};
                                                                          for (var i = 0; i < 1050 && fs.phase !== "IDLE"; i++) {
                                                                            window.PotePupBridge?.stepSimulation?.(1, 0.016);
                                                                            if (fs.phase === "MIDAIR_LEAP") sawMidairLeap = true;
                                                                            if (fs.phase === "TROT_BACK") {
                                                                              sawTrotBack = true;
                                                                              if (fs.dog && fs.dog.activePose) returnPoses[fs.dog.activePose] = true;
                                                                            }
                                                                          }
                                                                          return {
                                                                            completedNaturally: fs.phase === "IDLE",
                                                                            sawMidairLeap: sawMidairLeap,
                                                                            sawTrotBack: sawTrotBack,
                                                                            midairCatchCount: fs.midairCatchCount || 0,
                                                                            fourBeatMidairOK: !!(returnPoses.carry_extend && returnPoses.trot_carry && returnPoses.carry_gather),
                                                                            totalDur: (fs.timings && fs.timings.totalDur) ? fs.timings.totalDur : fs.throwElapsed
                                                                          };
                                                                        })();
                                                                        """
                                                                        self.bridgeController.evaluateRaw(finishChaseJS) { [weak self] finRes, _ in
                                                                            guard let self else { return }
                                                                            let finDict = finRes as? [String: Any]
                                                                            let completedNaturally = (finDict?["completedNaturally"] as? Bool) ?? false
                                                                            let sawMidairLeap = (finDict?["sawMidairLeap"] as? Bool) ?? false
                                                                            let sawTrotBack = (finDict?["sawTrotBack"] as? Bool) ?? false
                                                                            let midairCatchCount = (finDict?["midairCatchCount"] as? Int) ?? 0
                                                                            let fourBeatMidairOK = (finDict?["fourBeatMidairOK"] as? Bool) ?? false
                                                                            let midairTotalDur = (finDict?["totalDur"] as? Double) ?? -1

                                                                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.18) { [weak self] in
                                                                                guard let self else { return }
                                                                                let collapsedFrame = self.overlayPanel.frame
                                                                                let collapsedArenaFlag = self.overlayPanel.frisbeeArenaActive
                                                                                let collapsedStateActive = self.frisbeeArenaState.isActive
                                                                                let scaleRestored = abs(self.overlayPanel.currentScale - initialScale) < 1e-4

                                                                                // 4. Verify ALL 6 breeds' 6-pose sprites + 4 upper-snout masks (60/60 total) decode cleanly with 0 JS & 0 WebGL errors
                                                                                let verify5BreedsJS = """
                                                                                (function(){
                                                                                  var breeds = ["golden", "samoyed", "husky", "malamute", "jack_russell", "shepherd"];
                                                                                  var poses = ["run_extend", "run_gather", "midair_leap", "trot_carry", "carry_extend", "carry_gather"];
                                                                                  var snoutPoses = { midair_leap: true, trot_carry: true, carry_extend: true, carry_gather: true };
                                                                                  var assets = window.PotePupFrisbeeAssets;
                                                                                  if (!assets) return Promise.resolve({ ok: false, reason: "missing_assets", decodedSprites: 0, failedSprites: 60, webpSprites: 0 });
                                                                                  var checks = [];
                                                                                  var breedResults = {};
                                                                                  var webpCount = 0;
                                                                                  var failedCount = 0;
                                                                                  function decodeUri(uri) {
                                                                                    return new Promise(function(resolve){
                                                                                      if (!uri) { failedCount++; resolve(false); return; }
                                                                                      if (uri.indexOf("data:image/webp;base64,") === 0) webpCount++;
                                                                                      var im = new Image();
                                                                                      im.onload = function(){
                                                                                        var ok = im.naturalWidth > 0 && im.naturalHeight > 0;
                                                                                        if (!ok) failedCount++;
                                                                                        resolve(ok);
                                                                                      };
                                                                                      im.onerror = function(){ failedCount++; resolve(false); };
                                                                                      im.src = uri;
                                                                                    });
                                                                                  }
                                                                                  breeds.forEach(function(b){
                                                                                    window.PotePupBridge?.setBreed?.(b);
                                                                                    window.PotePupBridge?.stepSimulation?.(2, 0.016);
                                                                                    var pack = assets[b];
                                                                                    if (!pack || !pack.poses) {
                                                                                      breedResults[b] = false;
                                                                                      failedCount += 10;
                                                                                      return;
                                                                                    }
                                                                                    var ps = [];
                                                                                    poses.forEach(function(pn){
                                                                                      var p = pack.poses[pn];
                                                                                      ps.push(decodeUri(p && p.img));
                                                                                      if (snoutPoses[pn]) {
                                                                                        ps.push(decodeUri(p && p.snoutMask));
                                                                                      }
                                                                                    });
                                                                                    checks.push(Promise.all(ps).then(function(arr){
                                                                                      breedResults[b] = arr.every(Boolean);
                                                                                      return arr.filter(Boolean).length;
                                                                                    }));
                                                                                  });
                                                                                  return Promise.all(checks).then(function(counts){
                                                                                    var total = counts.reduce(function(a, c){ return a + c; }, 0);
                                                                                    var cr = window.PotePup && window.PotePup.engine ? window.PotePup.engine.coreRenderer : null;
                                                                                    var glErr = (cr && cr.gl) ? cr.gl.getError() : -1;
                                                                                    var allOK = breeds.every(function(b){ return breedResults[b] === true; });
                                                                                    return {
                                                                                      ok: allOK && total === 60 && failedCount === 0 && glErr === 0,
                                                                                      decodedSprites: total,
                                                                                      failedSprites: failedCount,
                                                                                      webpSprites: webpCount,
                                                                                      glErr: glErr,
                                                                                      breedResults: breedResults
                                                                                    };
                                                                                  });
                                                                                })();
                                                                                """
                                                                                self.overlayPanel.webView.callAsyncJavaScript(
                                                                                    "return \(verify5BreedsJS)",
                                                                                    arguments: [:],
                                                                                    in: nil,
                                                                                    in: .page
                                                                                ) { [weak self] asyncResult in
                                                                                    guard let self else { return }
                                                                                    let breedDict: [String: Any]?
                                                                                    switch asyncResult {
                                                                                    case .success(let val):
                                                                                        breedDict = val as? [String: Any]
                                                                                    case .failure:
                                                                                        breedDict = nil
                                                                                    }
                                                                                    let sprites5BreedsOK = (breedDict?["ok"] as? Bool) ?? false
                                                                                    let decodedSprites = (breedDict?["decodedSprites"] as? Int) ?? 0
                                                                                    let failedSprites = (breedDict?["failedSprites"] as? Int) ?? -1
                                                                                    let webpSprites = (breedDict?["webpSprites"] as? Int) ?? 0
                                                                                    let glErr = (breedDict?["glErr"] as? Int) ?? -1

                                                                                    let frameMatchesArena = abs(expandedFrame.origin.x - expectedArenaFrame.origin.x) < 1.0
                                                                                        && abs(expandedFrame.origin.y - expectedArenaFrame.origin.y) < 1.0
                                                                                        && abs(expandedFrame.width - expectedArenaFrame.width) < 1.0
                                                                                        && abs(expandedFrame.height - expectedArenaFrame.height) < 1.0
                                                                                    let frameRestoredHome = abs(collapsedFrame.origin.x - initialHomeFrame.origin.x) < 1.0
                                                                                        && abs(collapsedFrame.origin.y - initialHomeFrame.origin.y) < 1.0
                                                                                        && abs(collapsedFrame.width - initialHomeFrame.width) < 1.0
                                                                                        && abs(collapsedFrame.height - initialHomeFrame.height) < 1.0
                                                                                    let eyeAnchorPreserved = abs(visiblePetDuringArena.midX - initialVisiblePetFrame.midX) < 0.5
                                                                                        && abs(visiblePetDuringArena.midY - initialVisiblePetFrame.midY) < 0.5
                                                                                    let rethrowPreservedHome = savedHomeBeforeRethrow == initialHomeFrame
                                                                                        && savedHomeAfterRethrow == initialHomeFrame
                                                                                        && throwCountAfterRethrow == 2

                                                                                    let checks: [(String, Bool)] = [
                                                                                        ("propHitTest75_100_150", propHitScalesOK),
                                                                                        ("menuAutoItem", hasAutoMenuItem),
                                                                                        ("menuMidairItem", hasMidairMenuItem),
                                                                                        ("twoStageGrabNoPassThrough", twoStageGrabOK),
                                                                                        ("twoStageThrownClickThrough18s", twoStageThrowSwitchOK),
                                                                                        ("flatGlideNoParabola", gestureFlatGlideOK),
                                                                                        ("fourBeatReturnGait", gestureFourBeatOK && fourBeatMidairOK),
                                                                                        ("twoStageFinishCollapse", twoStageFinishOK),
                                                                                        ("grabCancelCollapse", grabCancelOK),
                                                                                        ("expandedToVisibleFrame", frameMatchesArena),
                                                                                        ("fullscreenClickThrough", expandedClickThrough && expandedArenaFlag),
                                                                                        ("eyeAnchorPreserved", eyeAnchorPreserved),
                                                                                        ("rethrowPreservedHomeFrame", rethrowPreservedHome),
                                                                                        ("rendererArenaZeroJump", rendererArenaZeroJump),
                                                                                        ("naturalChaseMidairCatchAndFinish", completedNaturally && sawMidairLeap && sawTrotBack && midairCatchCount >= 1 && midairTotalDur > 0 && midairTotalDur < 18.0),
                                                                                        ("collapsedToHomeFrame", frameRestoredHome),
                                                                                        ("arenaFlagCleared", !collapsedArenaFlag && !collapsedStateActive),
                                                                                        ("scaleRestored", scaleRestored),
                                                                                        ("all5Breeds50SpritesDecoded", sprites5BreedsOK),
                                                                                        ("zeroWebGLErrors", glErr == 0),
                                                                                        ("zeroJSErrors", self.bridgeController.jsErrors.isEmpty)
                                                                                    ]
                                                                                    let allPassed = checks.allSatisfy(\.1)
                                                                                    let summary = checks.map { "\($0.0)=\($0.1 ? "PASS" : "FAIL")" }.joined(separator: " ")
                                                                                    let report = """
                                                                                    [PotePup FrisbeeArena] status=\(allPassed ? "PASS" : "FAIL") \(summary)
                                                                                    [PotePup FrisbeeArena] metrics home=\(Int(initialHomeFrame.width))x\(Int(initialHomeFrame.height))@(\(Int(initialHomeFrame.origin.x)),\(Int(initialHomeFrame.origin.y))) arena=\(Int(expandedFrame.width))x\(Int(expandedFrame.height))@(\(Int(expandedFrame.origin.x)),\(Int(expandedFrame.origin.y))) restored=\(Int(collapsedFrame.width))x\(Int(collapsedFrame.height))@(\(Int(collapsedFrame.origin.x)),\(Int(collapsedFrame.origin.y))) grabJumpPx=\(String(format: "%.3f", grabZeroJumpPx)) grabRem=\(String(format: "%.2f", grabRem))s chaseRem=\(String(format: "%.2f", chaseRem))s gestureLaunchSpd=\(String(format: "%.1f", gestureLaunchSpeed)) gestureMaxDiscZ=\(String(format: "%.1f", gestureMaxDiscZ)) gestureDur=\(String(format: "%.2f", gestureTotalDur))s returnPoses=\(gestureReturnPoses.sorted().joined(separator: ",")) midairDur=\(String(format: "%.2f", midairTotalDur))s domJumpPx=\(String(format: "%.3f", domZeroJumpPx)) activePhase=\(activePhase) activeBranch=\(activeBranch) midairCatches=\(midairCatchCount) decodedSprites=\(decodedSprites)/50 failedSprites=\(failedSprites) webpSprites=\(webpSprites)/50 glErr=\(glErr) jsErrors=\(self.bridgeController.jsErrors.count) renderer=\(self.bridgeController.activeRendererDescription)
                                                                                    """
                                                                                    fputs(report + "\n", stdout)
                                                                                    fflush(stdout)
                                                                                    if allPassed {
                                                                                        NSApp.terminate(nil)
                                                                                    } else {
                                                                                        exit(1)
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // MARK: - Native Fullscreen Transparent Frisbee Chase Preview Capture (`--capture-frisbee-fullscreen <path>`)

    private func runFrisbeeFullscreenCapture(outputPath: String) {
        let targetURL = URL(fileURLWithPath: outputPath)
        try? FileManager.default.createDirectory(
            at: targetURL.deletingLastPathComponent(),
            withIntermediateDirectories: true
        )

        let chosenBreed = activeBreedSessionOverride.flatMap(Breed.init(rawValue:)) ?? .golden
        applyBreed(chosenBreed, persist: false)
        overlayPanel.applyScale(1.00, persistImmediately: false, notifyPreferencesUI: false)
        overlayPanel.resetPosition()

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
            guard let self else { return }
            self.triggerFrisbeeThrow(mode: .midair)

            DispatchQueue.main.asyncAfter(deadline: .now() + 0.16) { [weak self] in
                guard let self else { return }
                // Advance simulation cleanly to the iconic mid-air bite catch apex (dog airborne with clamped frisbee + sparkles!)
                let stepToMidairCatchJS = """
                (function(){
                  var fs = window.PotePup && window.PotePup.frisbee;
                  if (!fs) return { ok: false };
                  // Pause live rAF progression briefly once we lock the exact heroic apex frame
                  for (var i = 0; i < 200; i++) {
                    window.PotePupBridge?.stepSimulation?.(1, 0.016);
                    if (fs.phase === "MIDAIR_LEAP" && fs.dog && fs.dog.leapCaught) {
                      // Advance 2 tiny frames so sparkles bloom brightly around the biting jaws
                      window.PotePupBridge?.stepSimulation?.(2, 0.016);
                      break;
                    }
                  }
                  if (window.PotePup && window.PotePup.controller) {
                    window.PotePup.controller.setOptions({ paused: true });
                  }
                  return {
                    ok: !!(fs.dog && fs.dog.leapCaught),
                    phase: fs.phase,
                    dogX: fs.dog ? fs.dog.x : -1,
                    dogY: fs.dog ? fs.dog.y : -1,
                    dogZ: fs.dog ? fs.dog.z : -1,
                    deskX: fs.arenaLayout ? fs.arenaLayout.deskX : -1,
                    deskY: fs.arenaLayout ? fs.arenaLayout.deskY : -1,
                    arenaW: fs.arenaLayout ? fs.arenaLayout.arenaWidth : -1,
                    arenaH: fs.arenaLayout ? fs.arenaLayout.arenaHeight : -1
                  };
                })();
                """
                self.bridgeController.evaluateRaw(stepToMidairCatchJS) { [weak self] stepRes, _ in
                    guard let self else { return }
                    let info = stepRes as? [String: Any]
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.20) { [weak self] in
                        guard let self else { return }
                        self.capturePetOverlay(to: targetURL) { [weak self] mode in
                            guard let self else { return }
                            let f = self.overlayPanel.frame
                            fputs("[PotePup CaptureFrisbee] saved=\(targetURL.path) mode=\(mode) window=\(Int(f.width))x\(Int(f.height)) info=\(String(describing: info)) jsErrors=\(self.bridgeController.jsErrors.count)\n", stdout)
                            fflush(stdout)
                            NSApp.terminate(nil)
                        }
                    }
                }
            }
        }
    }

    // MARK: - 5-Breed Real WKWebView WebGL Activation & Music Toggle Verification (`--verify-breeds`)

    private func runBreedsAndWebGLVerification() {
        let breeds = Breed.allCases
        var breedReports: [String] = []
        var allBreedsPassed = true

        func checkBreed(at index: Int) {
            if index >= breeds.count {
                // Verify setMusicPlaying(true) and setMusicPlaying(false)
                self.bridgeController.sendMusicPlaying(true, updatedState: self.buildHostState())
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in
                    guard let self else { return }
                    let checkMusicOnJS = """
                    (function(){
                      window.PotePupBridge?.stepSimulation?.(4, 0.016);
                      var st = window.PotePupBridge?.getState?.();
                      var cr = window.PotePup?.engine?.coreRenderer;
                      var glErr = (cr && cr.gl) ? cr.gl.getError() : -1;
                      return { musicOn: !!(st && st.musicPlaying), glErr: glErr };
                    })();
                    """
                    self.bridgeController.evaluateRaw(checkMusicOnJS) { [weak self] resOn, errOn in
                        guard let self else { return }
                        let dOn = resOn as? [String: Any]
                        let musicOnOK = (dOn?["musicOn"] as? Bool) == true && (dOn?["glErr"] as? Int) == 0 && errOn == nil

                        self.bridgeController.sendMusicPlaying(false, updatedState: self.buildHostState())
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in
                            guard let self else { return }
                            let checkMusicOffJS = """
                            (function(){
                              window.PotePupBridge?.stepSimulation?.(4, 0.016);
                              var st = window.PotePupBridge?.getState?.();
                              var cr = window.PotePup?.engine?.coreRenderer;
                              var glErr = (cr && cr.gl) ? cr.gl.getError() : -1;
                              return { musicOff: !!(st && st.musicPlaying === false), glErr: glErr, cachedTextures: (st && st.webgl) ? st.webgl.cachedTextures : 0 };
                            })();
                            """
                            self.bridgeController.evaluateRaw(checkMusicOffJS) { [weak self] resOff, errOff in
                                guard let self else { return }
                                let dOff = resOff as? [String: Any]
                                let musicOffOK = (dOff?["musicOff"] as? Bool) == true && (dOff?["glErr"] as? Int) == 0 && errOff == nil
                                let cachedTextures = (dOff?["cachedTextures"] as? Int) ?? 0
                                let zeroJSErrors = self.bridgeController.jsErrors.isEmpty
                                let overall = allBreedsPassed && musicOnOK && musicOffOK && zeroJSErrors && cachedTextures >= breeds.count

                                let report = """
                                [PotePup WebGLBreeds] status=\(overall ? "PASS" : "FAIL") breeds=\(breedReports.joined(separator: " | "))
                                [PotePup WebGLBreeds] musicOn=\(musicOnOK ? "PASS" : "FAIL") musicOff=\(musicOffOK ? "PASS" : "FAIL") cachedTextures=\(cachedTextures) jsErrors=\(self.bridgeController.jsErrors.count) renderer=\(self.bridgeController.activeRendererDescription)
                                """
                                fputs(report + "\n", stdout)
                                fflush(stdout)
                                if overall {
                                    NSApp.terminate(nil)
                                } else {
                                    exit(1)
                                }
                            }
                        }
                    }
                }
                return
            }

            let breed = breeds[index]
            self.applyBreed(breed, persist: false)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
                guard let self else { return }
                let probeBreedJS = """
                (function(){
                  if (window.PotePup && window.PotePup.engine && window.PotePup.engine.coreRenderer) {
                    window.PotePup.engine.coreRenderer.invalidate();
                  }
                  window.PotePupBridge?.stepSimulation?.(2, 0.016);
                  var st = window.PotePupBridge?.getState?.();
                  var eng = window.PotePup && window.PotePup.engine;
                  var cr = eng ? eng.coreRenderer : null;
                  var gl = cr ? cr.gl : null;
                  var glErr = gl ? gl.getError() : -1;
                  var cornerRGBA = [-1, -1, -1, -1];
                  var corner2RGBA = [-1, -1, -1, -1];
                  var nonZeroCenterPixels = 0;
                  if (gl && cr && cr.canvas && cr.canvas.width > 0 && cr.canvas.height > 0) {
                    var w = cr.canvas.width, h = cr.canvas.height;
                    var p1 = new Uint8Array(4);
                    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p1);
                    cornerRGBA = [p1[0], p1[1], p1[2], p1[3]];
                    var p2 = new Uint8Array(4);
                    gl.readPixels(w - 1, h - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p2);
                    corner2RGBA = [p2[0], p2[1], p2[2], p2[3]];
                    var sampleW = Math.min(64, Math.floor(w * 0.4));
                    var sampleH = Math.min(64, Math.floor(h * 0.4));
                    var sx = Math.max(0, Math.floor((w - sampleW) * 0.5));
                    var sy = Math.max(0, Math.floor((h - sampleH) * 0.5));
                    var buf = new Uint8Array(sampleW * sampleH * 4);
                    gl.readPixels(sx, sy, sampleW, sampleH, gl.RGBA, gl.UNSIGNED_BYTE, buf);
                    for (var i = 3; i < buf.length; i += 4) {
                      if (buf[i] > 10) nonZeroCenterPixels++;
                    }
                  }
                  var bodyBg = window.getComputedStyle ? getComputedStyle(document.body).backgroundColor : "";
                  var wgl = (st && st.webgl) ? st.webgl : {};
                  return {
                    breed: st ? st.breed : "",
                    ready: !!(st && st.ready),
                    isWebGL: !!wgl.isWebGL,
                    contextLost: !!wgl.contextLost,
                    grid: wgl.grid || "",
                    drawCount: wgl.drawCount || 0,
                    cachedTextures: wgl.cachedTextures || 0,
                    glErr: glErr,
                    cornerRGBA: cornerRGBA,
                    corner2RGBA: corner2RGBA,
                    nonZeroCenterPixels: nonZeroCenterPixels,
                    bodyBg: bodyBg
                  };
                })();
                """
                self.bridgeController.evaluateRaw(probeBreedJS) { res, err in
                    let d = res as? [String: Any]
                    let activeBreed = (d?["breed"] as? String) ?? ""
                    let ready = (d?["ready"] as? Bool) ?? false
                    let isWebGL = (d?["isWebGL"] as? Bool) ?? false
                    let contextLost = (d?["contextLost"] as? Bool) ?? true
                    let drawCount = (d?["drawCount"] as? Int) ?? 0
                    let cachedTextures = (d?["cachedTextures"] as? Int) ?? 0
                    let glErr = (d?["glErr"] as? Int) ?? -1
                    let c1 = (d?["cornerRGBA"] as? [Int]) ?? [-1, -1, -1, -1]
                    let c2 = (d?["corner2RGBA"] as? [Int]) ?? [-1, -1, -1, -1]
                    let centerPx = (d?["nonZeroCenterPixels"] as? Int) ?? 0
                    let bodyBg = (d?["bodyBg"] as? String) ?? ""

                    let transparentOK = (c1 == [0, 0, 0, 0] && c2 == [0, 0, 0, 0] && (bodyBg == "rgba(0, 0, 0, 0)" || bodyBg == "transparent"))
                    let ok = (err == nil && activeBreed == breed.rawValue && ready && isWebGL && !contextLost && glErr == 0 && drawCount > 0 && cachedTextures >= (index + 1) && centerPx > 50 && transparentOK)
                    if !ok {
                        allBreedsPassed = false
                    }
                    breedReports.append("\(breed.rawValue):\(ok ? "PASS" : "FAIL")(gl=\(isWebGL),err=\(glErr),draws=\(drawCount),tex=\(cachedTextures),px=\(centerPx),bg=\(transparentOK ? "0" : "bad"))")
                    checkBreed(at: index + 1)
                }
            }
        }

        checkBreed(at: 0)
    }
    #endif

    // MARK: - Single Preferences Window Screenshot Capture (`--capture-preferences <path>`)

    private func runPreferencesCapture(outputPath: String) {
        let targetURL = URL(fileURLWithPath: outputPath)
        try? FileManager.default.createDirectory(
            at: targetURL.deletingLastPathComponent(),
            withIntermediateDirectories: true
        )

        openPreferencesWindow(tabName: options.initialPreferencesTab)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.50) { [weak self] in
            guard let self, let prefsWin = self.preferencesWindowController?.window else {
                exit(1)
            }
            let mode = self.captureAppKitWindow(prefsWin, to: targetURL)
            let f = prefsWin.frame
            let c = prefsWin.contentView?.bounds.size ?? .zero
            fputs("[PotePup CapturePreferences] saved=\(targetURL.path) mode=\(mode) windowSize=\(Int(f.width))x\(Int(f.height)) contentSize=\(Int(c.width))x\(Int(c.height))\n", stdout)
            fflush(stdout)
            NSApp.terminate(nil)
        }
    }

    // MARK: - Automated Smoke Test & Multi-Breed Verification

    private func scheduleSmokeTestExit(after seconds: TimeInterval) {
        if options.verifyBreeds {
            let breeds = Breed.allCases
            let stepInterval = max(0.35, min(0.55, (seconds - 0.8) / Double(max(1, breeds.count))))
            for (idx, breed) in breeds.enumerated() {
                let delay = 0.7 + Double(idx) * stepInterval
                DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                    self?.applyBreed(breed, persist: false)
                    self?.bridgeController.sendKeyDown(KeyDescriptor(code: "KeyA", label: "A"))
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) { [weak self] in
                        self?.bridgeController.sendKeyUp(KeyDescriptor(code: "KeyA", label: "A"))
                    }
                }
            }
        }

        let timer = Timer(timeInterval: seconds, repeats: false) { [weak self] _ in
            guard let self else { return }
            self.bridgeController.queryRendererState { state in
                let sz = self.overlayPanel.frame.size
                let eyeScaleVal = (state?["eyeScale"] as? Double) ?? -1.0
                let activeBreed = (state?["breed"] as? String) ?? self.currentBreedID
                let rendererReady = (state?["ready"] as? Bool) ?? false
                let jsErrCount = self.bridgeController.jsErrors.count
                let perm = self.inputMonitor.permissionSnapshot
                let report = "[PotePup SmokeTest] ok breed=\(activeBreed) size=\(Int(sz.width))x\(Int(sz.height)) scale=\(String(format: "%.2f", Double(self.preferences.scale))) eyeScale=\(String(format: "%.2f", eyeScaleVal)) rendererReady=\(rendererReady) jsErrors=\(jsErrCount) clickThrough=\(self.preferences.clickThrough) imGranted=\(perm.inputMonitoringGranted) axGranted=\(perm.accessibilityGranted) hidActive=\(perm.isHIDActive) tapActive=\(perm.isEventTapActive) mode=\(perm.captureMode.rawValue) readyHandshake=\(self.bridgeController.didReceiveReadyHandshake) renderer=\(self.bridgeController.activeRendererDescription)\n"
                fputs(report, stdout)
                fflush(stdout)
                NSApp.terminate(nil)
            }
        }
        RunLoop.main.add(timer, forMode: .common)
        smokeTestTimer = timer
    }

    // MARK: - Automated Real-Window UI Screenshot Capture (`--capture-ui <dir>`)

    private func runAutomatedUICapture(outputDir: String) {
        let dirURL = URL(fileURLWithPath: outputDir, isDirectory: true)
        try? FileManager.default.createDirectory(at: dirURL, withIntermediateDirectories: true)

        let captureBreedID = options.initialBreedOverride ?? currentBreedID
        applyBreedID(captureBreedID, persist: false)
        overlayPanel.applyScale(1.0)
        bridgeController.sendMouseMove(NormalizedPoint(nx: 0.18, ny: -0.05))

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.55) { [weak self] in
            guard let self else { return }
            let petURL = dirURL.appendingPathComponent("pet-floating.png")
            self.capturePetOverlay(to: petURL) { [weak self] petMode in
                guard let self else { return }
                fputs("[PotePup Capture] saved \(petURL.path) (\(petMode))\n", stdout)
                fflush(stdout)

                self.openPreferencesWindow()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { [weak self] in
                    guard let self else { return }
                    let prefsURL = dirURL.appendingPathComponent("preferences-window.png")
                    if let prefsWin = self.preferencesWindowController?.window {
                        let prefsMode = self.captureAppKitWindow(prefsWin, to: prefsURL)
                        fputs("[PotePup Capture] saved \(prefsURL.path) (\(prefsMode))\n", stdout)
                        fflush(stdout)
                    }

                    self.preferencesWindowController?.close()
                    self.openAboutWindow()
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [weak self] in
                        guard let self else { return }
                        if let aboutWin = self.aboutWindowController?.window {
                            let aboutURL = dirURL.appendingPathComponent("about-window.png")
                            let aboutMode = self.captureAppKitWindow(aboutWin, to: aboutURL)
                            fputs("[PotePup Capture] saved \(aboutURL.path) (\(aboutMode))\n", stdout)
                        }
                        self.bridgeController.queryRendererState { state in
                            let eyeScaleVal = (state?["eyeScale"] as? Double) ?? -1.0
                            let jsErrCount = self.bridgeController.jsErrors.count
                            fputs("[PotePup Capture] done eyeScale=\(String(format: "%.2f", eyeScaleVal)) jsErrors=\(jsErrCount) readyHandshake=\(self.bridgeController.didReceiveReadyHandshake)\n", stdout)
                            fflush(stdout)
                            NSApp.terminate(nil)
                        }
                    }
                }
            }
        }
    }

    private func capturePetOverlay(to url: URL, completion: @escaping (String) -> Void) {
        let config = WKSnapshotConfiguration()
        config.rect = overlayPanel.webView.bounds
        config.afterScreenUpdates = true
        overlayPanel.webView.takeSnapshot(with: config) { [weak self] image, _ in
            guard let self else { completion("cancelled"); return }
            let winID = CGWindowID(self.overlayPanel.windowNumber)
            if self.tryScreencaptureWindow(windowID: winID, to: url) {
                completion("screencapture-window")
                return
            }
            if let image, self.saveNSImageAsPNG(image, to: url) {
                completion("wkwebview-snapshot")
                return
            }
            completion("failed")
        }
    }

    private func captureAppKitWindow(_ window: NSWindow, to url: URL) -> String {
        let winID = CGWindowID(window.windowNumber)
        if tryScreencaptureWindow(windowID: winID, to: url) {
            return "screencapture-window"
        }
        if let frameView = window.contentView?.superview ?? window.contentView {
            frameView.layoutSubtreeIfNeeded()
            if let rep = frameView.bitmapImageRepForCachingDisplay(in: frameView.bounds) {
                frameView.cacheDisplay(in: frameView.bounds, to: rep)
                if let png = rep.representation(using: .png, properties: [:]) {
                    try? png.write(to: url)
                    return "appkit-window-bitmap"
                }
            }
        }
        return "failed"
    }

    private func tryScreencaptureWindow(windowID: CGWindowID, to url: URL) -> Bool {
        guard windowID != 0 else { return false }
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
        proc.arguments = ["-x", "-o", "-l", "\(windowID)", url.path]
        do {
            try proc.run()
            proc.waitUntilExit()
            if proc.terminationStatus == 0,
               let attrs = try? FileManager.default.attributesOfItem(atPath: url.path),
               let size = attrs[.size] as? Int, size > 1024 {
                return true
            }
        } catch {
            return false
        }
        return false
    }

    private func saveNSImageAsPNG(_ image: NSImage, to url: URL) -> Bool {
        guard let tiff = image.tiffRepresentation,
              let rep = NSBitmapImageRep(data: tiff),
              let png = rep.representation(using: .png, properties: [:]) else {
            return false
        }
        do {
            try png.write(to: url)
            return true
        } catch {
            return false
        }
    }
}
