import Foundation
import WebKit
import PotePupCore

/// Manages `WKWebView` renderer loading, `potepup` cold-start `ready` handshake,
/// pre-ready buffering, anti-throttling WebKit configuration, and 120Hz frame-coalesced
/// zero-blocking IPC against `window.PotePupBridge`.
final class BridgeController: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
    /// Frozen WKScriptMessageHandler name per Spec Section 3.2:
    /// `window.webkit.messageHandlers.potepup.postMessage(...)`
    static let messageHandlerName = "potepup"

    private weak var webView: WKWebView?
    private var isPageLoaded: Bool = false
    private(set) var isBridgeReady: Bool = false
    private var pendingScripts: [String] = []
    private var readyFallbackWorkItem: DispatchWorkItem?
    private var currentState: HostBridgeState

    // 120Hz (~8.33ms) frame-coalesced input batcher + in-flight backpressure gate
    private var inputCoalescer = InputBatchCoalescer(
        activeInterval: InputBatchCoalescer.defaultActiveInterval,
        idleInterval: InputBatchCoalescer.defaultIdleInterval,
        idleAfterSeconds: InputBatchCoalescer.defaultIdleAfterSeconds,
        deadzone: InputBatchCoalescer.defaultDeadzone
    )
    private var inputFlushTimer: Timer?

    // 120Hz (~8.33ms) scale coalescer + maxInFlight <= 1 backpressure gate
    private var scaleCoalescer = ScaleCoalescer(
        activeInterval: ScaleCoalescer.defaultActiveInterval,
        epsilon: ScaleCoalescer.defaultEpsilon,
        maxScale: WindowSizePreset.envelopeScale
    )
    private var scaleFlushTimer: Timer?

    var onRequestOpenAccessibilitySettings: (() -> Void)?
    var onRequestRecheckPermissions: (() -> Void)?
    var onFrisbeeGrabStarted: (() -> Void)?
    var onFrisbeeThrown: (() -> Void)?
    var onFrisbeeGrabCancelled: (() -> Void)?
    var onRequestFrisbeeThrow: ((FrisbeeThrowMode, Double?, Double?) -> Void)?
    var onFrisbeeFinished: (() -> Void)?
    var onStatsUpdated: ((Int?, Int?, Int?, String?) -> Void)?
    var onRendererReady: ((String, Bool) -> Void)?
    var customSkinBundlesProvider: (() -> [String])?
    var customKbThemeBundlesProvider: (() -> [String])?

    private(set) var activeRendererDescription: String = "built-in-fallback"
    private(set) var didReceiveReadyHandshake: Bool = false
    private(set) var jsErrors: [String] = []

    /// Current IPC coalescing & backpressure telemetry snapshot.
    var inputTelemetry: InputBatchTelemetry {
        inputCoalescer.telemetry
    }

    /// Current 120Hz scale IPC coalescing & backpressure telemetry snapshot.
    var scaleTelemetry: ScaleCoalescerTelemetry {
        scaleCoalescer.telemetry
    }

    /// True while a coalesced input `evaluateJavaScript` call is currently in-flight.
    var isEvaluatingInputJS: Bool {
        inputCoalescer.isInFlight
    }

    init(initialState: HostBridgeState) {
        self.currentState = initialState
        super.init()
    }

    func makeWebViewConfiguration() -> WKWebViewConfiguration {
        let config = WKWebViewConfiguration()
        config.suppressesIncrementalRendering = false

        let contentController = WKUserContentController()
        contentController.add(self, name: Self.messageHandlerName)

        // Lightweight error telemetry so automated smoke/capture checks can assert zero JS errors.
        let errorTrapJS = """
        (function(){
          function report(msg){
            try {
              window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.potepup &&
              window.webkit.messageHandlers.potepup.postMessage({ type: "jsError", message: String(msg || "unknown") });
            } catch(_) {}
          }
          window.addEventListener("error", function(ev){
            report((ev && ev.message ? ev.message : "window.error") + (ev && ev.filename ? " @" + ev.filename + ":" + ev.lineno : ""));
          });
          window.addEventListener("unhandledrejection", function(ev){
            report("unhandledrejection: " + (ev && ev.reason ? (ev.reason.message || ev.reason) : "unknown"));
          });
        })();
        """
        let errorScript = WKUserScript(source: errorTrapJS, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        contentController.addUserScript(errorScript)

        // Pre-paint initial GPU scale transform at document end to avoid any 150% -> savedScale cold-start jump.
        let initialRatio = Double(WindowSizePreset.visualRatio(forScale: CGFloat(currentState.scale)))
        let initialScaleJS = BridgeScriptBuilder.initialScaleUserScript(
            scale: currentState.scale,
            visualRatio: initialRatio
        )
        let initialScaleScript = WKUserScript(
            source: initialScaleJS,
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true
        )
        contentController.addUserScript(initialScaleScript)

        config.userContentController = contentController

        let allowDevTools = ProcessInfo.processInfo.environment["POTEPUP_DEVTOOLS"] == "1"
        config.preferences.setValue(allowDevTools, forKey: "developerExtrasEnabled")

        // Disable WebKit background/unfocused App Nap & rAF/timer throttling for the floating pet overlay,
        // and ensure hardware-accelerated compositing/drawing stay enabled. Guarded by responds(to:).
        let prefs = config.preferences
        let prefSettings: [(selector: String, key: String, value: Bool)] = [
            ("_setAppNapEnabled:", "appNapEnabled", false),
            ("_setHiddenPageDOMTimerThrottlingEnabled:", "hiddenPageDOMTimerThrottlingEnabled", false),
            ("_setHiddenPageDOMTimerThrottlingAutoIncreases:", "hiddenPageDOMTimerThrottlingAutoIncreases", false),
            ("_setPageVisibilityBasedProcessSuppressionEnabled:", "pageVisibilityBasedProcessSuppressionEnabled", false),
            ("_setDOMTimersThrottlingEnabled:", "DOMTimersThrottlingEnabled", false),
            ("_setAcceleratedCompositingEnabled:", "acceleratedCompositingEnabled", true),
            ("_setAcceleratedDrawingEnabled:", "acceleratedDrawingEnabled", true),
            ("_setCanvasUsesAcceleratedDrawing:", "canvasUsesAcceleratedDrawing", true)
        ]
        for entry in prefSettings {
            if prefs.responds(to: NSSelectorFromString(entry.selector)) {
                prefs.setValue(entry.value, forKey: entry.key)
            }
        }
        if config.responds(to: NSSelectorFromString("_setClientNavigationsRunAtForegroundPriority:")) {
            config.setValue(true, forKey: "clientNavigationsRunAtForegroundPriority")
        }

        return config
    }

    func attach(webView: WKWebView) {
        self.webView = webView
        webView.navigationDelegate = self
    }

    func loadRenderer(source: RendererSource) {
        guard let webView else { return }
        readyFallbackWorkItem?.cancel()
        readyFallbackWorkItem = nil
        cancelInputFlushTimer()
        cancelScaleFlushTimer()
        inputCoalescer.reset(clearTelemetry: false)
        scaleCoalescer.reset(clearTelemetry: false)
        isPageLoaded = false
        isBridgeReady = false
        didReceiveReadyHandshake = false
        pendingScripts.removeAll()

        switch source {
        case .localFile(let htmlURL, let readAccessDirectory):
            activeRendererDescription = htmlURL.absoluteString
            webView.loadFileURL(htmlURL, allowingReadAccessTo: readAccessDirectory)
        case .builtInFallback:
            activeRendererDescription = "built-in-fallback"
            webView.loadHTMLString(FallbackRendererHTML.html, baseURL: nil)
        }
    }

    func updateHostState(_ state: HostBridgeState, sendOptions: Bool = true) {
        currentState = state
        if sendOptions {
            evaluate(BridgeScriptBuilder.setOptions(state.optionsPatch) + BridgeScriptBuilder.setHostState(state))
        } else {
            evaluate(BridgeScriptBuilder.setHostState(state))
        }
    }

    func sendBreed(_ breed: Breed, updatedState: HostBridgeState) {
        sendBreedID(breed.rawValue, updatedState: updatedState)
    }

    func sendBreedID(_ breedID: String, updatedState: HostBridgeState) {
        currentState = updatedState
        evaluate(BridgeScriptBuilder.setBreed(id: breedID) + BridgeScriptBuilder.setHostState(updatedState))
    }

    func sendRegisterCustomSkin(bundleJSON: String) {
        evaluate(BridgeScriptBuilder.registerCustomSkin(bundleJSON: bundleJSON))
    }

    func sendRemoveCustomSkin(id: String) {
        evaluate(BridgeScriptBuilder.removeCustomSkin(id: id))
    }

    func sendRegisterCustomKbTheme(bundleJSON: String) {
        evaluate(BridgeScriptBuilder.registerCustomKbTheme(bundleJSON: bundleJSON))
    }

    func sendRemoveCustomKbTheme(id: String) {
        evaluate(BridgeScriptBuilder.removeCustomKbTheme(id: id))
    }

    func sendOptions(_ patch: BridgeOptionsPatch, updatedState: HostBridgeState) {
        currentState = updatedState
        evaluate(BridgeScriptBuilder.setOptions(patch) + BridgeScriptBuilder.setHostState(updatedState))
    }

    func sendMusicPlaying(_ playing: Bool, updatedState: HostBridgeState) {
        currentState = updatedState
        guard isBridgeReady else { return }
        evaluate(BridgeScriptBuilder.setMusicPlaying(playing) + BridgeScriptBuilder.setHostState(updatedState))
    }

    func sendSetDragging(_ active: Bool, vx: Double = 0, vy: Double = 0) {
        guard isBridgeReady else { return }
        evaluate(BridgeScriptBuilder.setDragging(active, vx: vx, vy: vy))
    }

    func sendLoadStats(_ snapshot: DailyStatsSnapshot) {
        evaluate(BridgeScriptBuilder.loadStats(snapshot))
    }

    func sendResetStats() {
        evaluate(BridgeScriptBuilder.resetStats())
    }

    // MARK: - Fullscreen Frisbee Arena Atomic Bridge Dispatch

    func sendArenaLayout(_ layout: FrisbeeArenaLayout) {
        guard isBridgeReady else { return }
        evaluate(BridgeScriptBuilder.setArenaLayout(layout))
    }

    func sendFrisbeeExpandAndThrow(layout: FrisbeeArenaLayout, target: FrisbeeThrowTarget) {
        guard isBridgeReady else { return }
        evaluate(BridgeScriptBuilder.expandAndThrowFrisbee(layout: layout, target: target))
    }

    func sendFrisbeeCollapse(layout: FrisbeeArenaLayout, scale: CGFloat) {
        let clamped = WindowSizePreset.clampScale(scale)
        currentState = currentState.withScale(Double(clamped))
        guard isBridgeReady else { return }
        cancelScaleFlushTimer()
        scaleCoalescer.markSynced(scale: clamped)
        evaluate(BridgeScriptBuilder.collapseFrisbeeArena(layout: layout, scale: Double(clamped)))
    }

    func syncStoredScaleWithoutStageTransform(_ rawScale: CGFloat) {
        let clamped = WindowSizePreset.clampScale(rawScale)
        currentState = currentState.withScale(Double(clamped))
        cancelScaleFlushTimer()
        scaleCoalescer.markSynced(scale: clamped)
    }

    // MARK: - 120Hz Coalesced GPU Scale Pipeline (Zero-Blocking In-Flight Backpressure)

    /// Coalesces continuous slider / scroll-wheel scale changes at up to 120Hz with `maxInFlight <= 1`
    /// backpressure, driving compositor-only GPU `scale3d` inside the fixed `1.5×` WKWebView envelope.
    func sendScale(_ rawScale: CGFloat) {
        let clamped = WindowSizePreset.clampScale(rawScale)
        currentState = currentState.withScale(Double(clamped))
        guard isBridgeReady else { return }
        let now = ProcessInfo.processInfo.systemUptime
        if scaleCoalescer.enqueue(scale: clamped, at: now) {
            scheduleOrFlushScale(at: now)
        }
    }

    func resetScaleTelemetry() {
        cancelScaleFlushTimer()
        scaleCoalescer.reset(clearTelemetry: true)
    }

    private func scheduleOrFlushScale(at now: TimeInterval) {
        guard isBridgeReady, webView != nil else { return }
        guard let delay = scaleCoalescer.nextFlushDelay(at: now) else {
            return
        }
        if delay <= 0.0005 {
            cancelScaleFlushTimer()
            flushNextScale(at: now)
        } else if scaleFlushTimer == nil {
            let timer = Timer(timeInterval: delay, repeats: false) { [weak self] _ in
                guard let self else { return }
                self.scaleFlushTimer = nil
                self.flushNextScale(at: ProcessInfo.processInfo.systemUptime)
            }
            timer.tolerance = 0.0005
            // `.common` mode ensures 120Hz scale flushes keep firing smoothly during modal NSSlider tracking.
            RunLoop.main.add(timer, forMode: .common)
            scaleFlushTimer = timer
        }
    }

    private func flushNextScale(at now: TimeInterval) {
        guard isBridgeReady, let webView else { return }
        guard let next = scaleCoalescer.popReadyScale(at: now, force: true) else { return }
        let script = BridgeScriptBuilder.setScale(Double(next.scale), visualRatio: Double(next.visualRatio))
        webView.evaluateJavaScript(script) { [weak self] _, _ in
            guard let self else { return }
            self.scaleCoalescer.completeInFlight()
            self.scheduleOrFlushScale(at: ProcessInfo.processInfo.systemUptime)
        }
    }

    private func cancelScaleFlushTimer() {
        scaleFlushTimer?.invalidate()
        scaleFlushTimer = nil
    }

    // MARK: - 120Hz Coalesced Input Pipeline (Zero-Blocking In-Flight Backpressure)

    func sendKeyDown(_ descriptor: KeyDescriptor) {
        guard isBridgeReady else { return }
        let now = ProcessInfo.processInfo.systemUptime
        inputCoalescer.enqueueKeyDown(descriptor, at: now)
        scheduleOrFlushInput(at: now)
    }

    func sendKeyUp(_ descriptor: KeyDescriptor) {
        guard isBridgeReady else { return }
        let now = ProcessInfo.processInfo.systemUptime
        inputCoalescer.enqueueKeyUp(descriptor, at: now)
        scheduleOrFlushInput(at: now)
    }

    func sendMouseMove(_ point: NormalizedPoint) {
        guard isBridgeReady else { return }
        let now = ProcessInfo.processInfo.systemUptime
        if inputCoalescer.enqueueMouseMove(point, at: now) {
            scheduleOrFlushInput(at: now)
        }
    }

    func sendMouseDown(_ button: WebMouseButton) {
        guard isBridgeReady else { return }
        let now = ProcessInfo.processInfo.systemUptime
        inputCoalescer.enqueueMouseDown(button, at: now)
        scheduleOrFlushInput(at: now)
    }

    func sendMouseUp(_ button: WebMouseButton) {
        guard isBridgeReady else { return }
        let now = ProcessInfo.processInfo.systemUptime
        inputCoalescer.enqueueMouseUp(button, at: now)
        scheduleOrFlushInput(at: now)
    }

    func setInputPaused(_ paused: Bool) {
        if paused {
            cancelInputFlushTimer()
        }
        inputCoalescer.setPaused(paused)
    }

    func resetInputTelemetry() {
        inputCoalescer.reset(clearTelemetry: true)
        cancelInputFlushTimer()
    }

    private func scheduleOrFlushInput(at now: TimeInterval) {
        guard isBridgeReady, webView != nil else { return }
        guard let delay = inputCoalescer.nextFlushDelay(at: now) else {
            return
        }
        if delay <= 0.0005 {
            cancelInputFlushTimer()
            flushNextInputBatch(at: now)
        } else if inputFlushTimer == nil {
            let timer = Timer(timeInterval: delay, repeats: false) { [weak self] _ in
                guard let self else { return }
                self.inputFlushTimer = nil
                self.flushNextInputBatch(at: ProcessInfo.processInfo.systemUptime)
            }
            timer.tolerance = 0.0005
            RunLoop.main.add(timer, forMode: .common)
            inputFlushTimer = timer
        }
    }

    private func flushNextInputBatch(at now: TimeInterval) {
        guard isBridgeReady, let webView else { return }
        guard let batch = inputCoalescer.popReadyBatch(at: now, force: true) else { return }
        let script = BridgeScriptBuilder.batchInput(batch)
        guard !script.isEmpty else {
            inputCoalescer.completeInFlight()
            return
        }

        webView.evaluateJavaScript(script) { [weak self] _, _ in
            guard let self else { return }
            self.inputCoalescer.completeInFlight()
            self.scheduleOrFlushInput(at: ProcessInfo.processInfo.systemUptime)
        }
    }

    private func cancelInputFlushTimer() {
        inputFlushTimer?.invalidate()
        inputFlushTimer = nil
    }

    // MARK: - Queries & Raw Eval

    func queryRendererState(completion: @escaping ([String: Any]?) -> Void) {
        guard let webView else {
            completion(nil)
            return
        }
        let script = """
        (function(){
          if (!window.PotePupBridge || typeof window.PotePupBridge.getState !== "function") return null;
          return window.PotePupBridge.getState();
        })();
        """
        webView.evaluateJavaScript(script) { result, _ in
            completion(result as? [String: Any])
        }
    }

    func evaluateRaw(_ script: String, completion: ((Any?, Error?) -> Void)? = nil) {
        webView?.evaluateJavaScript(script, completionHandler: completion)
    }

    private func evaluate(_ script: String) {
        guard let webView else { return }
        if !isBridgeReady {
            if pendingScripts.count < 32 {
                pendingScripts.append(script)
            }
            return
        }
        webView.evaluateJavaScript(script, completionHandler: nil)
    }

    private func completeHandshake(viaReadySignal: Bool) {
        guard !isBridgeReady, let webView else { return }
        readyFallbackWorkItem?.cancel()
        readyFallbackWorkItem = nil
        isBridgeReady = true
        didReceiveReadyHandshake = viaReadySignal

        let syncState = currentState.withRendererDescription(activeRendererDescription)
        currentState = syncState

        let skinBundles = customSkinBundlesProvider?() ?? []
        let kbBundles = customKbThemeBundlesProvider?() ?? []
        webView.evaluateJavaScript(
            BridgeScriptBuilder.initialSyncScript(
                state: syncState,
                customSkinJSONs: skinBundles,
                customKbThemeJSONs: kbBundles
            ),
            completionHandler: nil
        )
        scaleCoalescer.markSynced(scale: CGFloat(syncState.scale))

        if !pendingScripts.isEmpty {
            let queued = pendingScripts
            pendingScripts.removeAll()
            for script in queued {
                webView.evaluateJavaScript(script, completionHandler: nil)
            }
        }

        onRendererReady?(activeRendererDescription, viaReadySignal)
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isPageLoaded = true
        // Wait briefly for the renderer's `{ type: 'ready' }` message; if a custom page
        // doesn't send `ready`, gracefully fall back after 400ms so initial state still syncs.
        if !isBridgeReady {
            let work = DispatchWorkItem { [weak self] in
                self?.completeHandshake(viaReadySignal: false)
            }
            readyFallbackWorkItem?.cancel()
            readyFallbackWorkItem = work
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: work)
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        fallbackIfExternalLoadFailed(webView: webView, error: error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        fallbackIfExternalLoadFailed(webView: webView, error: error)
    }

    private func fallbackIfExternalLoadFailed(webView: WKWebView, error: Error) {
        guard activeRendererDescription != "built-in-fallback" else { return }
        fputs("[PotePup] Renderer load failed (\(error.localizedDescription)); falling back to built-in HTML.\n", stderr)
        activeRendererDescription = "built-in-fallback"
        webView.loadHTMLString(FallbackRendererHTML.html, baseURL: nil)
    }

    // MARK: - WKScriptMessageHandler (`potepup`)

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == Self.messageHandlerName,
              let body = message.body as? [String: Any] else {
            return
        }
        let msgType = (body["type"] as? String) ?? (body["action"] as? String)
        switch msgType {
        case "ready":
            completeHandshake(viaReadySignal: true)
        case "openAccessibilitySettings":
            onRequestOpenAccessibilitySettings?()
        case "recheckPermissions":
            onRequestRecheckPermissions?()
        case "frisbeeGrabStarted":
            onFrisbeeGrabStarted?()
        case "frisbeeThrown":
            // Renderer drives its own fling trajectory; optional payload fields (mode/vx/vy/etc.) are accepted silently.
            onFrisbeeThrown?()
        case "frisbeeGrabCancelled":
            onFrisbeeGrabCancelled?()
        case "requestFrisbeeThrow":
            let mode = FrisbeeThrowMode(rawOrDefault: body["mode"] as? String)
            let vx = Self.finiteDouble(from: body["vx"])
            let vy = Self.finiteDouble(from: body["vy"])
            onRequestFrisbeeThrow?(mode, vx, vy)
        case "frisbeeFinished":
            onFrisbeeFinished?()
        case "statsUpdated":
            let statsObj = (body["stats"] as? [String: Any]) ?? body
            let todayKeys = Self.nonNegativeInt(from: statsObj["todayKeystrokes"] ?? body["todayKeystrokes"])
            let peakKpm = Self.nonNegativeInt(from: statsObj["peakKpm"] ?? body["peakKpm"])
            let headPats = Self.nonNegativeInt(from: statsObj["headPats"] ?? body["headPats"])
            let dayKey = (statsObj["dateKey"] as? String) ?? (body["dateKey"] as? String)
            onStatsUpdated?(todayKeys, peakKpm, headPats, dayKey)
        case "jsError":
            let detail = (body["message"] as? String) ?? "unknown"
            jsErrors.append(detail)
            fputs("[PotePup JS Error] \(detail)\n", stderr)
        default:
            break
        }
    }

    private static func finiteDouble(from raw: Any?) -> Double? {
        if let value = raw as? Double {
            return value.isFinite ? value : nil
        }
        if let number = raw as? NSNumber {
            // Avoid interpreting JSON booleans (`CFBoolean`) as 0/1 numeric velocities.
            if CFGetTypeID(number) == CFBooleanGetTypeID() {
                return nil
            }
            let d = number.doubleValue
            return d.isFinite ? d : nil
        }
        return nil
    }

    private static func nonNegativeInt(from raw: Any?) -> Int? {
        if let value = raw as? Int {
            return max(0, value)
        }
        if let number = raw as? NSNumber {
            if CFGetTypeID(number) == CFBooleanGetTypeID() {
                return nil
            }
            return max(0, number.intValue)
        }
        return nil
    }

    func detach() {
        readyFallbackWorkItem?.cancel()
        readyFallbackWorkItem = nil
        cancelInputFlushTimer()
        cancelScaleFlushTimer()
        inputCoalescer.reset(clearTelemetry: false)
        scaleCoalescer.reset(clearTelemetry: false)
        webView?.configuration.userContentController.removeScriptMessageHandler(forName: Self.messageHandlerName)
    }
}
