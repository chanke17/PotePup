import Foundation
import AppKit
import CoreGraphics
import PotePupCore

/// Periodically and reactively detects whether another foreground app covers the display currently
/// hosting PotePup in fullscreen mode, using privacy-safe read-only `CGWindowListCopyWindowInfo`.
///
/// Privacy & TCC guarantee:
/// - Reads ONLY `kCGWindowOwnerPID`, `kCGWindowLayer`, `kCGWindowAlpha`, `kCGWindowBounds`, and
///   `kCGWindowIsOnscreen`. Never reads `kCGWindowName` or window titles, and never requests
///   Screen Recording permission.
final class FullscreenAutoHideController {
    var petWindowFrameProvider: (() -> CGRect)?
    var onFullscreenCoverageChanged: ((Bool) -> Void)?

    var scope: FullscreenDetectionScope {
        didSet {
            if scope != oldValue {
                triggerImmediateCheck()
            }
        }
    }

    var isEnabled: Bool {
        didSet {
            guard isEnabled != oldValue else { return }
            if !isEnabled {
                resetCoverageIfNeeded()
            } else {
                triggerImmediateCheck()
            }
        }
    }

    /// Suppresses fullscreen auto-hide checks while OBS background desktop-tuck capture is active
    /// so OBS Window Capture continues receiving live frames uninterrupted.
    var isSuppressedForObsBackgroundCapture: Bool = false {
        didSet {
            guard isSuppressedForObsBackgroundCapture != oldValue else { return }
            if isSuppressedForObsBackgroundCapture {
                resetCoverageIfNeeded()
            } else if isEnabled {
                triggerImmediateCheck()
            }
        }
    }

    private(set) var isCoveredByFullscreen: Bool = false

    private let pollInterval: TimeInterval
    private let checkQueue = DispatchQueue(label: "com.chanke.potepup.fullscreen-check", qos: .utility)
    private var debouncer: FullscreenAutoHideDebouncer
    private var pollTimer: Timer?
    private var checkInFlight: Bool = false
    private var workspaceObservers: [NSObjectProtocol] = []
    private var screenObserver: NSObjectProtocol?

    init(
        isEnabled: Bool = true,
        scope: FullscreenDetectionScope = .petDisplay,
        pollInterval: TimeInterval = 0.50,
        enterDelay: TimeInterval = 0.30,
        exitDelay: TimeInterval = 0.45
    ) {
        self.isEnabled = isEnabled
        self.scope = scope
        self.pollInterval = max(0.20, pollInterval)
        self.debouncer = FullscreenAutoHideDebouncer(enterDelay: enterDelay, exitDelay: exitDelay)
    }

    deinit {
        stop()
    }

    func start() {
        stop()

        let wsCenter = NSWorkspace.shared.notificationCenter
        let reactiveEvents: [NSNotification.Name] = [
            NSWorkspace.didActivateApplicationNotification,
            NSWorkspace.activeSpaceDidChangeNotification
        ]
        for name in reactiveEvents {
            let observer = wsCenter.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                self?.triggerImmediateCheck()
            }
            workspaceObservers.append(observer)
        }

        screenObserver = NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.triggerImmediateCheck()
        }

        let timer = Timer(timeInterval: pollInterval, repeats: true) { [weak self] _ in
            self?.scheduleCheck()
        }
        timer.tolerance = min(0.15, pollInterval * 0.3)
        RunLoop.main.add(timer, forMode: .common)
        pollTimer = timer

        if isEnabled && !isSuppressedForObsBackgroundCapture {
            scheduleCheck()
        }
    }

    func stop() {
        pollTimer?.invalidate()
        pollTimer = nil

        let wsCenter = NSWorkspace.shared.notificationCenter
        for observer in workspaceObservers {
            wsCenter.removeObserver(observer)
        }
        workspaceObservers.removeAll()

        if let observer = screenObserver {
            NotificationCenter.default.removeObserver(observer)
            screenObserver = nil
        }
    }

    func triggerImmediateCheck() {
        guard isEnabled, !isSuppressedForObsBackgroundCapture else { return }
        scheduleCheck()
    }

    // MARK: - Private Polling & Evaluation

    private func resetCoverageIfNeeded() {
        let wasCovered = isCoveredByFullscreen
        debouncer.forceReset()
        isCoveredByFullscreen = false
        if wasCovered {
            onFullscreenCoverageChanged?(false)
        }
    }

    private func scheduleCheck() {
        guard isEnabled, !isSuppressedForObsBackgroundCapture else { return }
        guard !checkInFlight else { return }

        guard let frontApp = NSWorkspace.shared.frontmostApplication else {
            applyRawSample(false)
            return
        }

        let frontPID = frontApp.processIdentifier
        let frontBundleID = frontApp.bundleIdentifier
        let selfPID = ProcessInfo.processInfo.processIdentifier
        let selfBundleID = Bundle.main.bundleIdentifier

        if FullscreenGeometry.shouldIgnoreApplication(
            pid: frontPID,
            bundleIdentifier: frontBundleID,
            selfPID: selfPID,
            selfBundleIdentifier: selfBundleID
        ) {
            applyRawSample(false)
            return
        }

        let petAppKitFrame = petWindowFrameProvider?() ?? .zero
        let currentScope = scope
        checkInFlight = true

        checkQueue.async { [weak self] in
            let rawCovered = Self.queryFullscreenCoverageOffMain(
                frontmostPID: frontPID,
                frontmostBundleID: frontBundleID,
                selfPID: selfPID,
                selfBundleID: selfBundleID,
                petAppKitFrame: petAppKitFrame,
                scope: currentScope
            )
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.checkInFlight = false
                guard self.isEnabled, !self.isSuppressedForObsBackgroundCapture else { return }
                self.applyRawSample(rawCovered)
            }
        }
    }

    private func applyRawSample(_ rawCovered: Bool) {
        let now = ProcessInfo.processInfo.systemUptime
        if let committed = debouncer.sample(rawCovered: rawCovered, at: now) {
            isCoveredByFullscreen = committed
            onFullscreenCoverageChanged?(committed)
        }
    }

    private static func queryFullscreenCoverageOffMain(
        frontmostPID: pid_t,
        frontmostBundleID: String?,
        selfPID: pid_t,
        selfBundleID: String?,
        petAppKitFrame: CGRect,
        scope: FullscreenDetectionScope
    ) -> Bool {
        var displayCount: UInt32 = 0
        guard CGGetActiveDisplayList(0, nil, &displayCount) == .success, displayCount > 0 else {
            return false
        }
        var displayIDs = [CGDirectDisplayID](repeating: 0, count: Int(displayCount))
        guard CGGetActiveDisplayList(displayCount, &displayIDs, &displayCount) == .success else {
            return false
        }

        let mainDisplayID = CGMainDisplayID()
        let primaryBounds = CGDisplayBounds(mainDisplayID)
        let displays: [DisplayDescriptor] = displayIDs.prefix(Int(displayCount)).map { id in
            DisplayDescriptor(
                id: id,
                bounds: CGDisplayBounds(id),
                isPrimary: id == mainDisplayID
            )
        }

        let petQuartzBounds: CGRect
        if petAppKitFrame.isEmpty {
            petQuartzBounds = primaryBounds
        } else {
            petQuartzBounds = FullscreenGeometry.appKitToQuartz(
                petAppKitFrame,
                primaryDisplayHeight: primaryBounds.height
            )
        }

        guard let rawList = CGWindowListCopyWindowInfo(
            [.optionOnScreenOnly, .excludeDesktopElements],
            kCGNullWindowID
        ) as? [[String: Any]] else {
            return false
        }

        var observedWindows: [ObservedWindowInfo] = []
        observedWindows.reserveCapacity(rawList.count)
        for entry in rawList {
            // Strictly filter by ownerPID and geometry metadata only (NEVER read kCGWindowName).
            guard let ownerPID = entry[kCGWindowOwnerPID as String] as? pid_t,
                  ownerPID == frontmostPID,
                  let layer = entry[kCGWindowLayer as String] as? Int,
                  let boundsDict = entry[kCGWindowBounds as String] as? [String: Any],
                  let bounds = CGRect(dictionaryRepresentation: boundsDict as CFDictionary) else {
                continue
            }
            let alpha = entry[kCGWindowAlpha as String] as? Double ?? 1.0
            let isOnScreen = (entry[kCGWindowIsOnscreen as String] as? Bool) ?? true
            observedWindows.append(
                ObservedWindowInfo(
                    ownerPID: ownerPID,
                    layer: layer,
                    alpha: alpha,
                    bounds: bounds,
                    isOnScreen: isOnScreen
                )
            )
        }

        let evaluation = FullscreenGeometry.evaluateFullscreenCoverage(
            frontmostPID: frontmostPID,
            frontmostBundleIdentifier: frontmostBundleID,
            selfPID: selfPID,
            selfBundleIdentifier: selfBundleID,
            windows: observedWindows,
            displays: displays,
            petWindowBounds: petQuartzBounds,
            scope: scope
        )
        return evaluation.isCovered
    }
}
