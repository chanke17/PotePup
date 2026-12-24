import Foundation
import AppKit
import QuartzCore
import WebKit
import PotePupCore

/// Transparent `WKWebView` subclass that disables background drawing and supports:
/// - Smooth dragging without triggering WebView text selection
/// - Scroll-wheel zoom (`±3.5%` per step, centered without drift)
/// - Right-click native context menu
final class TransparentWebView: WKWebView {
    var onDragStateChanged: ((Bool) -> Void)?
    var onDragMotion: ((Bool, Double, Double) -> Void)?
    var onWindowMoved: ((CGPoint) -> Void)?
    var proposedOriginTransformer: ((CGPoint) -> CGPoint)?
    var onScrollZoomDelta: ((CGFloat) -> Void)?
    var onBoundsSizeChanged: ((CGSize) -> Void)?
    var contextMenuProvider: (() -> NSMenu)?
    /// Returns `true` when a left mouse press at the given screen point hits an interactive
    /// in-page prop (e.g. desk mini-frisbee) or during fullscreen grab aiming, and must pass
    /// `mouseDown/Dragged/Up` verbatim to `WKWebView` instead of dragging the floating window.
    var shouldPassMouseToWebView: ((CGPoint) -> Bool)?
    /// Returns `true` while the panel is in fullscreen frisbee `grabbing` phase (hitTest covers
    /// entire screen and all pointer events pass verbatim to `WKWebView` with zero window drag).
    var isGrabbingFrisbee: (() -> Bool)?
    var onWebViewPointerTrackingChanged: ((Bool) -> Void)?

    private let dragThreshold: CGFloat = 3.5
    private var lastReportedBoundsSize: CGSize = .zero
    private var isPassingMouseToWebView: Bool = false

    func resetPointerTracking() {
        isPassingMouseToWebView = false
    }

    override var isOpaque: Bool { false }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool {
        true
    }

    override func hitTest(_ point: NSPoint) -> NSView? {
        if isGrabbingFrisbee?() == true {
            let local = convert(point, from: superview)
            if bounds.contains(local) {
                return super.hitTest(point) ?? self
            }
        }
        return super.hitTest(point)
    }

    override func setFrameSize(_ newSize: NSSize) {
        let prev = bounds.size
        super.setFrameSize(newSize)
        if lastReportedBoundsSize != .zero && bounds.size != prev {
            onBoundsSizeChanged?(bounds.size)
        }
        lastReportedBoundsSize = bounds.size
    }

    override func setBoundsSize(_ newSize: NSSize) {
        let prev = bounds.size
        super.setBoundsSize(newSize)
        if lastReportedBoundsSize != .zero && bounds.size != prev {
            onBoundsSizeChanged?(bounds.size)
        }
        lastReportedBoundsSize = bounds.size
    }

    func configureTransparency() {
        setValue(false, forKey: "drawsBackground")
        allowsMagnification = false
        enclosingScrollView?.drawsBackground = false
        enclosingScrollView?.hasHorizontalScroller = false
        enclosingScrollView?.hasVerticalScroller = false
        if #available(macOS 12.0, *) {
            underPageBackgroundColor = .clear
        }
        wantsLayer = true
        layerContentsRedrawPolicy = .never
        layer?.backgroundColor = NSColor.clear.cgColor
        layer?.isOpaque = false
        lastReportedBoundsSize = bounds.size

        // Prevent WebKit from falsely treating a transparent non-activating overlay panel
        // as occluded/backgrounded and throttling requestAnimationFrame to 30fps.
        let occlusionSetter = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
        if responds(to: occlusionSetter) {
            setValue(false, forKey: "windowOcclusionDetectionEnabled")
        }
    }

    override func mouseDown(with event: NSEvent) {
        guard let window = self.window else {
            super.mouseDown(with: event)
            return
        }

        let startScreen = NSEvent.mouseLocation
        let startOrigin = window.frame.origin
        let forceImmediateDrag = event.modifierFlags.contains(.option)

        // Stage 1 fullscreen frisbee grab: NEVER drag the expanded window; pass mouseDown/Dragged/Up
        // verbatim to WKWebView across the entire screen so the user can freely aim and fling!
        if isGrabbingFrisbee?() == true {
            isPassingMouseToWebView = true
            onWebViewPointerTrackingChanged?(true)
            super.mouseDown(with: event)
            return
        }

        // When clicking or drag-flicking the desk mini-frisbee prop (without Option override),
        // pass mouseDown / mouseDragged / mouseUp verbatim to WKWebView so frontend triggers
        // `frisbeeGrabStarted` / `requestFrisbeeThrow` instead of dragging the floating pet window.
        if !forceImmediateDrag, shouldPassMouseToWebView?(startScreen) == true {
            isPassingMouseToWebView = true
            onWebViewPointerTrackingChanged?(true)
            super.mouseDown(with: event)
            return
        }

        var isDragging = forceImmediateDrag
        var lastScreen = startScreen
        var lastTime = ProcessInfo.processInfo.systemUptime
        var lastEmitTime: TimeInterval = 0

        if isDragging {
            onDragStateChanged?(true)
            onDragMotion?(true, 0, 0)
            NSCursor.closedHand.push()
        }

        defer {
            if isDragging {
                NSCursor.pop()
                onDragMotion?(false, 0, 0)
                onDragStateChanged?(false)
                onWindowMoved?(window.frame.origin)
            }
        }

        while let next = window.nextEvent(matching: [.leftMouseDragged, .leftMouseUp]) {
            if next.type == .leftMouseUp {
                if !isDragging {
                    super.mouseDown(with: event)
                    super.mouseUp(with: next)
                }
                return
            }

            let currentScreen = NSEvent.mouseLocation
            let dx = currentScreen.x - startScreen.x
            let dy = currentScreen.y - startScreen.y
            let now = ProcessInfo.processInfo.systemUptime

            if !isDragging && hypot(dx, dy) >= dragThreshold {
                isDragging = true
                onDragStateChanged?(true)
                onDragMotion?(true, 0, 0)
                lastScreen = currentScreen
                lastTime = now
                lastEmitTime = now
                NSCursor.closedHand.push()
            }

            if isDragging {
                let rawOrigin = NSPoint(x: startOrigin.x + dx, y: startOrigin.y + dy)
                let clampedOrigin = proposedOriginTransformer?(rawOrigin) ?? rawOrigin
                window.setFrameOrigin(clampedOrigin)

                let dt = max(0.008, now - lastTime)
                let vx = Double((currentScreen.x - lastScreen.x) / CGFloat(dt))
                let vy = Double(-(currentScreen.y - lastScreen.y) / CGFloat(dt))
                lastScreen = currentScreen
                lastTime = now
                if (now - lastEmitTime) >= (1.0 / 60.0) {
                    lastEmitTime = now
                    onDragMotion?(true, vx, vy)
                }
            }
        }
    }

    override func mouseDragged(with event: NSEvent) {
        super.mouseDragged(with: event)
    }

    override func mouseUp(with event: NSEvent) {
        if isPassingMouseToWebView {
            isPassingMouseToWebView = false
            onWebViewPointerTrackingChanged?(false)
        }
        super.mouseUp(with: event)
    }

    override func scrollWheel(with event: NSEvent) {
        if isGrabbingFrisbee?() == true {
            return
        }
        let delta = event.scrollingDeltaY
        guard abs(delta) > 0.15 else { return }
        let factor: CGFloat = delta > 0 ? 1.035 : 0.965
        onScrollZoomDelta?(factor)
    }

    override func rightMouseDown(with event: NSEvent) {
        if isGrabbingFrisbee?() == true {
            super.rightMouseDown(with: event)
            return
        }
        if let menu = contextMenuProvider?() {
            NSMenu.popUpContextMenu(menu, with: event, for: self)
            return
        }
        super.rightMouseDown(with: event)
    }

    override func menu(for event: NSEvent) -> NSMenu? {
        contextMenuProvider?()
    }

    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) {
        // Suppress WKWebView's built-in Reload / Inspect Element items completely.
        menu.removeAllItems()
        if let custom = contextMenuProvider?() {
            for item in custom.items {
                custom.removeItem(item)
                menu.addItem(item)
            }
        }
    }
}

/// Transparent, borderless, non-activating floating desktop pet panel locked to the fixed `1.5×`
/// maximum envelope (`540 × 472 pt`) for zero `NSWindow` / `WKWebView` `IOSurface` reallocation:
/// - `level = .floating`, all Spaces & fullscreen auxiliary, never steals focus
/// - Dynamic click-through hit-testing on the centered scaled visible pet rect (`75% ~ 150%`);
///   outer transparent envelope margins are 100% click-through at every scale
/// - Visible-rect screen-edge clamping & flush docking (even at `75%` / `100%`)
/// - Center-anchored GPU `scale3d` scaling via slider & scroll wheel (`50% ~ 150%`)
final class PetOverlayPanel: NSPanel {
    let webView: TransparentWebView

    private let preferences: PreferencesStore
    private var clickThroughLocked: Bool = false
    private var optionKeyHeld: Bool = false
    private var isDraggingWindow: Bool = false
    private var isTrackingWebViewProp: Bool = false
    private var isInitialized: Bool = false
    private var screenObserver: NSObjectProtocol?
    private var hitTestTimer: Timer?

    private(set) var currentScale: CGFloat
    private(set) var windowSizeChangeCount: Int = 0
    private(set) var webViewBoundsChangeCount: Int = 0
    private(set) var savedFrisbeeHomeFrame: CGRect?

    /// Three-phase frisbee arena interaction mode:
    /// - `.idle`: Compact `540 × 472` envelope with dynamic scaled `hitTest`
    /// - `.grabbing`: Fullscreen expanded arena with `ignoresMouseEvents == false` and fullscreen WebView passthrough
    /// - `.chasing`: Fullscreen expanded arena with 100% click-through (`ignoresMouseEvents == true`)
    private(set) var frisbeeArenaMode: FrisbeeArenaMode = .idle {
        didSet {
            if frisbeeArenaMode != .grabbing {
                webView.resetPointerTracking()
            }
            refreshMousePassThrough()
        }
    }

    /// True whenever the panel is expanded to fullscreen (`grabbing` or `chasing`).
    var frisbeeArenaActive: Bool {
        frisbeeArenaMode.isExpanded
    }

    var onOptionDragStateChanged: ((Bool) -> Void)?
    /// Fired when window dragging starts, moves, or ends: `(isDragging, vx, vy)`.
    var onDragMotion: ((Bool, Double, Double) -> Void)?
    /// Fired whenever scale updates: `(clampedScale, shouldSyncPreferencesUI)`.
    var onScaleChanged: ((CGFloat, Bool) -> Void)?
    /// Fired when display configuration changes so host can safely cancel an active fullscreen arena.
    var onScreenParametersChanged: (() -> Void)?

    /// Current visible scaled desktop-pet rect centered inside the fixed `540 × 472` envelope panel.
    /// During fullscreen frisbee chase, stays anchored to `savedFrisbeeHomeFrame` so eye gaze never drifts.
    var visiblePetFrame: CGRect {
        let referenceFrame = savedFrisbeeHomeFrame ?? frame
        return CoordinateNormalizer.visiblePetFrame(in: referenceFrame, scale: currentScale)
    }

    /// Preferred visible display bounds (`panel.screen ?? NSScreen.main`) for the fullscreen frisbee stage.
    var preferredArenaVisibleFrame: CGRect {
        screen?.visibleFrame
            ?? NSScreen.main?.visibleFrame
            ?? NSScreen.screens.first?.visibleFrame
            ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
    }

    init(webViewConfiguration: WKWebViewConfiguration, preferences: PreferencesStore = .shared) {
        self.preferences = preferences
        let initialScale = WindowSizePreset.clampSliderScale(preferences.scale)
        self.currentScale = initialScale

        let envelopeSize = WindowSizePreset.envelopeSize
        let visibleFrames = NSScreen.screens.map(\.visibleFrame)
        let primaryVisible = NSScreen.main?.visibleFrame
            ?? visibleFrames.first
            ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
        let initialPlacement = CoordinateNormalizer.validatedEnvelopeOrigin(
            savedVisibleOrigin: preferences.savedWindowOrigin,
            scale: initialScale,
            envelopeSize: envelopeSize,
            visibleFrames: visibleFrames,
            primaryVisibleFrame: primaryVisible
        )

        self.webView = TransparentWebView(
            frame: CGRect(origin: .zero, size: envelopeSize),
            configuration: webViewConfiguration
        )

        super.init(
            contentRect: CGRect(origin: initialPlacement.envelopeOrigin, size: envelopeSize),
            styleMask: [.borderless, .nonactivatingPanel],
            backing: .buffered,
            defer: false
        )

        title = "PotePup"
        isOpaque = false
        backgroundColor = .clear
        hasShadow = false
        isMovable = false
        isMovableByWindowBackground = false
        canHide = false
        isReleasedWhenClosed = false
        displaysWhenScreenProfileChanges = true
        sharingType = .readOnly
        hidesOnDeactivate = false
        becomesKeyOnlyIfNeeded = true
        acceptsMouseMovedEvents = true

        // Fixed 1.5× max-envelope window size (540 × 472 pt) — never resized during scaling!
        level = preferences.alwaysOnTop ? .floating : .normal
        alphaValue = CGFloat(preferences.windowOpacity)
        contentAspectRatio = WindowSizePreset.logicalCanvasSize
        contentMinSize = envelopeSize
        contentMaxSize = envelopeSize
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]

        webView.configureTransparency()
        webView.autoresizingMask = []
        webView.onBoundsSizeChanged = { [weak self] _ in
            guard let self, self.isInitialized else { return }
            self.webViewBoundsChangeCount += 1
        }
        webView.onDragStateChanged = { [weak self] dragging in
            guard let self else { return }
            self.isDraggingWindow = dragging
            self.refreshMousePassThrough()
        }
        webView.onDragMotion = { [weak self] dragging, vx, vy in
            self?.onDragMotion?(dragging, vx, vy)
        }
        webView.isGrabbingFrisbee = { [weak self] in
            self?.frisbeeArenaMode == .grabbing
        }
        webView.shouldPassMouseToWebView = { [weak self] screenPoint in
            guard let self else { return false }
            switch self.frisbeeArenaMode {
            case .grabbing:
                return self.frame.contains(screenPoint)
            case .chasing:
                return false
            case .idle:
                return self.hitTestDeskFrisbeeProp(at: screenPoint)
            }
        }
        webView.onWebViewPointerTrackingChanged = { [weak self] tracking in
            guard let self else { return }
            self.isTrackingWebViewProp = tracking
            self.refreshMousePassThrough()
        }
        webView.proposedOriginTransformer = { [weak self] proposedOrigin in
            guard let self else { return proposedOrigin }
            let screens = NSScreen.screens.map(\.visibleFrame)
            let primary = self.screen?.visibleFrame
                ?? NSScreen.main?.visibleFrame
                ?? screens.first
                ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
            return CoordinateNormalizer.clampDraggedEnvelopeOrigin(
                proposedOrigin,
                scale: self.currentScale,
                envelopeSize: self.frame.size,
                visibleFrames: screens,
                primaryVisibleFrame: primary
            ).envelopeOrigin
        }
        webView.onWindowMoved = { [weak self] _ in
            guard let self else { return }
            self.ensureOnVisibleScreen()
            self.preferences.savedWindowOrigin = self.visiblePetFrame.origin
        }
        webView.onScrollZoomDelta = { [weak self] factor in
            guard let self else { return }
            let nextScale = WindowSizePreset.clampSliderScale(self.currentScale * factor)
            self.applyScale(nextScale, persistImmediately: false, notifyPreferencesUI: true)
        }
        contentView = webView

        clickThroughLocked = preferences.clickThrough
        isInitialized = true
        refreshMousePassThrough()
        startHitTestTimer()

        screenObserver = NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.onScreenParametersChanged?()
            self?.ensureOnVisibleScreen()
        }
    }

    deinit {
        hitTestTimer?.invalidate()
        if let obs = screenObserver {
            NotificationCenter.default.removeObserver(obs)
        }
    }

    /// Allows transparent outer envelope margins to extend past Dock/menu-bar/screen edges so
    /// scaled-down pets (`75%`, `100%`) can dock flush against any screen boundary.
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect {
        frameRect
    }

    override func setFrame(_ frameRect: NSRect, display flag: Bool) {
        if isInitialized && (abs(frameRect.size.width - frame.size.width) > 0.01 || abs(frameRect.size.height - frame.size.height) > 0.01) {
            windowSizeChangeCount += 1
        }
        super.setFrame(frameRect, display: flag)
    }

    override func setFrame(_ frameRect: NSRect, display displayFlag: Bool, animate animateFlag: Bool) {
        if isInitialized && (abs(frameRect.size.width - frame.size.width) > 0.01 || abs(frameRect.size.height - frame.size.height) > 0.01) {
            windowSizeChangeCount += 1
        }
        super.setFrame(frameRect, display: displayFlag, animate: animateFlag)
    }

    func resetSizeChangeCounters() {
        windowSizeChangeCount = 0
        webViewBoundsChangeCount = 0
    }

    /// Evaluates whether a screen coordinate hits the interactive area:
    /// - `.grabbing`: fullscreen hit across the entire expanded arena frame
    /// - `.chasing`: always `false` (100% fullscreen click-through)
    /// - `.idle`: dynamic scaled interactive core + desk mini-frisbee prop (`outer 1.5× margin` is `false`)
    func hitTestInteractiveCore(at screenPoint: CGPoint) -> Bool {
        switch frisbeeArenaMode {
        case .grabbing:
            return frame.contains(screenPoint)
        case .chasing:
            return false
        case .idle:
            return CoordinateNormalizer.isPointInInteractiveCore(
                cursor: screenPoint,
                envelopeFrame: frame,
                scale: currentScale
            )
        }
    }

    /// Evaluates whether a screen coordinate hits the desk resting mini-frisbee prop
    /// at the current visual scale (`75% / 100% / 150%` and continuous zoom).
    func hitTestDeskFrisbeeProp(at screenPoint: CGPoint) -> Bool {
        CoordinateNormalizer.isPointInDeskFrisbeeProp(
            cursor: screenPoint,
            envelopeFrame: frame,
            scale: currentScale
        )
    }

    func setClickThroughLocked(_ locked: Bool) {
        clickThroughLocked = locked
        preferences.clickThrough = locked
        refreshMousePassThrough()
    }

    func setAlwaysOnTop(_ enabled: Bool) {
        preferences.alwaysOnTop = enabled
        syncAlwaysOnTopLevel()
    }

    func syncAlwaysOnTopLevel() {
        level = preferences.alwaysOnTop ? .floating : .normal
    }

    func setWindowOpacity(_ opacity: Double, isCurrentlyVisible: Bool) {
        let clamped = min(1.0, max(0.30, opacity))
        preferences.windowOpacity = clamped
        if isCurrentlyVisible {
            alphaValue = CGFloat(clamped)
        }
    }

    func setOptionKeyHeld(_ held: Bool) {
        guard optionKeyHeld != held else { return }
        optionKeyHeld = held
        refreshMousePassThrough()
        onOptionDragStateChanged?(clickThroughLocked && optionKeyHeld)
    }

    var isOptionDragActive: Bool {
        clickThroughLocked && optionKeyHeld
    }

    /// Atomically expands the panel into the fullscreen transparent frisbee arena in either:
    /// - `.grabbing` (`ignoresMouseEvents == false`, fullscreen drag passthrough to `WKWebView`), or
    /// - `.chasing` (`ignoresMouseEvents == true`, 100% fullscreen click-through),
    /// with zero CoreAnimation implicit animations.
    func enterFrisbeeArena(
        mode: FrisbeeArenaMode = .chasing,
        arenaFrame: CGRect,
        homeFrame: CGRect,
        sameFrameBridgeDispatch: (() -> Void)? = nil
    ) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        contentMinSize = NSSize(width: 1, height: 1)
        contentMaxSize = NSSize(width: CGFloat.greatestFiniteMagnitude, height: CGFloat.greatestFiniteMagnitude)
        resizeIncrements = NSSize(width: 1, height: 1)
        savedFrisbeeHomeFrame = homeFrame
        frisbeeArenaMode = mode
        setFrame(arenaFrame, display: true)
        webView.frame = CGRect(origin: .zero, size: arenaFrame.size)
        orderFrontRegardless()
        sameFrameBridgeDispatch?()
        CATransaction.commit()
    }

    /// Transitions between `.grabbing` (`ignoresMouseEvents = false`) and `.chasing` (`ignoresMouseEvents = true`)
    /// while already expanded in fullscreen WITHOUT redundant `setFrame` calls.
    func transitionFrisbeeArenaMode(to mode: FrisbeeArenaMode) {
        guard frisbeeArenaMode != mode else { return }
        frisbeeArenaMode = mode
    }

    /// Atomically collapses the fullscreen frisbee arena back to `homeFrame` (`540 × 472 pt`),
    /// restores fixed-envelope constraints, and immediately re-enables dynamic scaled `hitTest`.
    func exitFrisbeeArena(
        homeFrame: CGRect,
        sameFrameBridgeDispatch: (() -> Void)? = nil
    ) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        sameFrameBridgeDispatch?()
        let envelopeSize = WindowSizePreset.envelopeSize
        setFrame(homeFrame, display: true)
        webView.frame = CGRect(origin: .zero, size: homeFrame.size)
        contentAspectRatio = WindowSizePreset.logicalCanvasSize
        contentMinSize = envelopeSize
        contentMaxSize = envelopeSize
        savedFrisbeeHomeFrame = nil
        isTrackingWebViewProp = false
        frisbeeArenaMode = .idle
        CATransaction.commit()
    }

    func applySizePreset(_ preset: WindowSizePreset) {
        applyScale(preset.scale, persistImmediately: true, notifyPreferencesUI: true)
    }

    /// Applies GPU visual scaling inside the fixed `540 × 472` transparent envelope without ever
    /// changing `NSWindow.frame.size` or `WKWebView.bounds.size` (0 `IOSurface` reallocations).
    func applyScale(
        _ rawScale: CGFloat,
        persistImmediately: Bool = false,
        notifyPreferencesUI: Bool = true
    ) {
        let clamped = WindowSizePreset.clampSliderScale(rawScale)
        currentScale = clamped

        if frisbeeArenaActive {
            // While chasing in fullscreen arena, update visualRatio & persistence cleanly
            // without touching `savedFrisbeeHomeFrame` or shifting the fullscreen window origin.
            let refHome = savedFrisbeeHomeFrame ?? CGRect(origin: frame.origin, size: WindowSizePreset.envelopeSize)
            let visibleOrigin = CoordinateNormalizer.visiblePetFrame(in: refHome, scale: clamped).origin
            if persistImmediately {
                preferences.scale = clamped
                preferences.savedWindowOrigin = visibleOrigin
            } else {
                preferences.setScaleDebounced(clamped, visibleOrigin: visibleOrigin)
            }
            refreshMousePassThrough()
            onScaleChanged?(clamped, notifyPreferencesUI)
            return
        }

        let visibleFrames = NSScreen.screens.map(\.visibleFrame)
        let primaryVisible = screen?.visibleFrame
            ?? NSScreen.main?.visibleFrame
            ?? visibleFrames.first
            ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
        let placement = CoordinateNormalizer.clampedEnvelopeOriginForScaleChange(
            currentEnvelopeFrame: frame,
            newScale: clamped,
            visibleFrames: visibleFrames,
            primaryVisibleFrame: primaryVisible
        )

        // Only shift window origin if growing near a screen edge pushed the visible pet off-screen;
        // never resize the window or WebView!
        if placement.didMove {
            setFrameOrigin(placement.envelopeOrigin)
        }

        if persistImmediately {
            preferences.scale = clamped
            preferences.savedWindowOrigin = placement.visibleOrigin
        } else {
            preferences.setScaleDebounced(clamped, visibleOrigin: placement.visibleOrigin)
        }

        refreshMousePassThrough()
        onScaleChanged?(clamped, notifyPreferencesUI)
    }

    func resetPosition() {
        let primaryVisible = NSScreen.main?.visibleFrame
            ?? NSScreen.screens.first?.visibleFrame
            ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
        let placement = CoordinateNormalizer.defaultEnvelopeOrigin(
            scale: currentScale,
            in: primaryVisible,
            envelopeSize: frame.size
        )
        setFrameOrigin(placement.envelopeOrigin)
        preferences.savedWindowOrigin = placement.visibleOrigin
        refreshMousePassThrough()
    }

    func ensureOnVisibleScreen() {
        guard !frisbeeArenaActive else { return }
        let visibleFrames = NSScreen.screens.map(\.visibleFrame)
        let primaryVisible = NSScreen.main?.visibleFrame
            ?? visibleFrames.first
            ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
        let currentVisible = visiblePetFrame
        let placement = CoordinateNormalizer.validatedEnvelopeOrigin(
            savedVisibleOrigin: currentVisible.origin,
            scale: currentScale,
            envelopeSize: frame.size,
            visibleFrames: visibleFrames,
            primaryVisibleFrame: primaryVisible
        )
        if abs(placement.envelopeOrigin.x - frame.origin.x) > 0.5 || abs(placement.envelopeOrigin.y - frame.origin.y) > 0.5 {
            setFrameOrigin(placement.envelopeOrigin)
            preferences.savedWindowOrigin = placement.visibleOrigin
        }
    }

    /// Re-evaluates interactive pass-through state after visibility reveal or OBS mode restore.
    func syncInteractivePassThroughAfterReveal() {
        refreshMousePassThrough()
    }

    private func refreshMousePassThrough() {
        switch frisbeeArenaMode {
        case .chasing:
            isTrackingWebViewProp = false
            if !ignoresMouseEvents {
                ignoresMouseEvents = true
            }
            return
        case .grabbing:
            if ignoresMouseEvents {
                ignoresMouseEvents = false
            }
            return
        case .idle:
            break
        }

        if isDraggingWindow || isTrackingWebViewProp {
            if ignoresMouseEvents { ignoresMouseEvents = false }
            return
        }

        let cursor = NSEvent.mouseLocation
        let inCore = hitTestInteractiveCore(at: cursor)

        if clickThroughLocked {
            let shouldIgnore = !(optionKeyHeld && inCore)
            if ignoresMouseEvents != shouldIgnore {
                ignoresMouseEvents = shouldIgnore
            }
            return
        }

        // Dynamic scaled hit-test: outer transparent 1.5× envelope always passes clicks through;
        // only the centered scaled pet core accepts dragging & right-click menu.
        let shouldIgnore = !inCore
        if ignoresMouseEvents != shouldIgnore {
            ignoresMouseEvents = shouldIgnore
        }
    }

    /// Lightweight 30Hz timer that keeps dynamic scaled edges transparent and Option-drag responsive
    /// even before Accessibility permission is granted (negligible CPU overhead).
    private func startHitTestTimer() {
        hitTestTimer?.invalidate()
        let timer = Timer(timeInterval: 1.0 / 30.0, repeats: true) { [weak self] _ in
            guard let self else { return }
            if self.isTrackingWebViewProp && (NSEvent.pressedMouseButtons & 1) == 0 {
                self.isTrackingWebViewProp = false
            }
            let optHeld = NSEvent.modifierFlags.contains(.option)
            if optHeld != self.optionKeyHeld {
                self.optionKeyHeld = optHeld
                self.onOptionDragStateChanged?(self.clickThroughLocked && optHeld)
            }
            self.refreshMousePassThrough()
        }
        timer.tolerance = 0.015
        RunLoop.main.add(timer, forMode: .common)
        hitTestTimer = timer
    }
}
