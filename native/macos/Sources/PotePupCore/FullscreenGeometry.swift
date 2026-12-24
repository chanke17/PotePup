import Foundation
import CoreGraphics

/// Display bounds descriptor in Quartz global coordinates (origin top-left of primary display, Y downward).
public struct DisplayDescriptor: Equatable, Hashable, Sendable {
    public let id: UInt32
    public let bounds: CGRect
    public let isPrimary: Bool

    public init(id: UInt32, bounds: CGRect, isPrimary: Bool = false) {
        self.id = id
        self.bounds = bounds
        self.isPrimary = isPrimary
    }
}

/// Privacy-safe window geometry metadata extracted from `CGWindowListCopyWindowInfo`.
/// Intentionally omits `kCGWindowName` / window titles so Screen Recording permission is NEVER triggered.
public struct ObservedWindowInfo: Equatable, Sendable {
    public let ownerPID: Int32
    public let layer: Int
    public let alpha: Double
    public let bounds: CGRect
    public let isOnScreen: Bool

    public init(
        ownerPID: Int32,
        layer: Int,
        alpha: Double = 1.0,
        bounds: CGRect,
        isOnScreen: Bool = true
    ) {
        self.ownerPID = ownerPID
        self.layer = layer
        self.alpha = alpha
        self.bounds = bounds
        self.isOnScreen = isOnScreen
    }
}

/// Controls which display(s) trigger fullscreen auto-hide.
public enum FullscreenDetectionScope: String, Codable, Equatable, Sendable {
    /// Hide only when the display currently hosting PotePup is covered by a fullscreen app.
    case petDisplay
    /// Hide when either the pet's display or the primary display is covered by a fullscreen app.
    case petOrMainDisplay
    /// Hide when any connected display is covered by a fullscreen app.
    case anyDisplay
}

/// Result of evaluating whether a fullscreen foreground window covers a target display.
public struct FullscreenEvaluationResult: Equatable, Sendable {
    public let isCovered: Bool
    public let coveringDisplayID: UInt32?
    public let petDisplayID: UInt32?
    public let overlapRatio: CGFloat

    public init(
        isCovered: Bool,
        coveringDisplayID: UInt32? = nil,
        petDisplayID: UInt32? = nil,
        overlapRatio: CGFloat = 0
    ) {
        self.isCovered = isCovered
        self.coveringDisplayID = coveringDisplayID
        self.petDisplayID = petDisplayID
        self.overlapRatio = overlapRatio
    }

    public static let notCovered = FullscreenEvaluationResult(isCovered: false)
}

/// Pure multi-screen fullscreen detection geometry.
public enum FullscreenGeometry {
    /// System / desktop shell processes that must never trigger fullscreen auto-hide.
    public static let ignoredBundleIdentifiers: Set<String> = [
        "com.apple.finder",
        "com.apple.dock",
        "com.apple.WindowManager",
        "com.apple.controlcenter",
        "com.apple.notificationcenterui",
        "com.apple.Spotlight",
        "com.apple.loginwindow",
        "com.apple.SystemUIServer"
    ]

    /// Converts an AppKit screen rect (origin bottom-left of primary screen, Y upward)
    /// into Quartz global display coordinates (origin top-left of primary screen, Y downward).
    public static func appKitToQuartz(_ rect: CGRect, primaryDisplayHeight: CGFloat) -> CGRect {
        CGRect(
            x: rect.origin.x,
            y: primaryDisplayHeight - (rect.origin.y + rect.size.height),
            width: rect.size.width,
            height: rect.size.height
        )
    }

    /// Returns `true` if the frontmost application should be excluded from fullscreen auto-hide checks.
    public static func shouldIgnoreApplication(
        pid: Int32,
        bundleIdentifier: String?,
        selfPID: Int32,
        selfBundleIdentifier: String? = nil
    ) -> Bool {
        if pid == selfPID { return true }
        if let bundleIdentifier {
            if let selfBundleIdentifier, bundleIdentifier == selfBundleIdentifier {
                return true
            }
            if ignoredBundleIdentifiers.contains(bundleIdentifier) {
                return true
            }
        }
        return false
    }

    /// Computes `intersectionArea / displayArea` clamped to `[0, 1]`.
    public static func overlapRatio(window: CGRect, display: CGRect) -> CGFloat {
        let displayArea = display.width * display.height
        guard displayArea > 0 else { return 0 }
        let intersection = window.intersection(display)
        guard !intersection.isNull && !intersection.isEmpty else { return 0 }
        let overlapArea = intersection.width * intersection.height
        return min(1.0, max(0.0, overlapArea / displayArea))
    }

    /// Returns the display having the largest intersection area with `rect`.
    /// Falls back to display containing `rect`'s center, then primary display, then first display.
    public static func displayWithLargestOverlap(
        for rect: CGRect,
        displays: [DisplayDescriptor]
    ) -> (display: DisplayDescriptor, overlapArea: CGFloat)? {
        guard !displays.isEmpty else { return nil }
        var best: DisplayDescriptor?
        var bestArea: CGFloat = 0
        for display in displays {
            let intersection = rect.intersection(display.bounds)
            guard !intersection.isNull && !intersection.isEmpty else { continue }
            let area = intersection.width * intersection.height
            if area > bestArea {
                bestArea = area
                best = display
            }
        }
        if let best {
            return (best, bestArea)
        }
        let center = CGPoint(x: rect.midX, y: rect.midY)
        if let containing = displays.first(where: { $0.bounds.contains(center) }) {
            return (containing, 0)
        }
        if let primary = displays.first(where: \.isPrimary) ?? displays.first {
            return (primary, 0)
        }
        return nil
    }

    /// Determines whether `window` fills `display` in fullscreen mode.
    /// Requires all four display edges to be covered within `edgeTolerance` (preventing false positives
    /// on standard zoomed windows that leave the macOS menu bar visible) and an overlap ratio `>= minOverlapRatio`.
    public static func isWindowFullscreenOnDisplay(
        _ window: CGRect,
        display: CGRect,
        edgeTolerance: CGFloat = 2.0,
        minOverlapRatio: CGFloat = 0.98
    ) -> Bool {
        guard display.width > 0, display.height > 0, window.width > 0, window.height > 0 else {
            return false
        }
        let edgesCovered =
            window.minX <= display.minX + edgeTolerance &&
            window.minY <= display.minY + edgeTolerance &&
            window.maxX >= display.maxX - edgeTolerance &&
            window.maxY >= display.maxY - edgeTolerance
        guard edgesCovered else { return false }
        return overlapRatio(window: window, display: display) >= minOverlapRatio
    }

    /// Evaluates whether any on-screen foreground window of `frontmostPID` covers the target display(s).
    public static func evaluateFullscreenCoverage(
        frontmostPID: Int32,
        frontmostBundleIdentifier: String?,
        selfPID: Int32,
        selfBundleIdentifier: String? = nil,
        windows: [ObservedWindowInfo],
        displays: [DisplayDescriptor],
        petWindowBounds: CGRect,
        scope: FullscreenDetectionScope = .petDisplay,
        edgeTolerance: CGFloat = 2.0,
        minOverlapRatio: CGFloat = 0.98
    ) -> FullscreenEvaluationResult {
        guard !displays.isEmpty else { return .notCovered }
        guard !shouldIgnoreApplication(
            pid: frontmostPID,
            bundleIdentifier: frontmostBundleIdentifier,
            selfPID: selfPID,
            selfBundleIdentifier: selfBundleIdentifier
        ) else {
            return .notCovered
        }

        let petDisplayID = displayWithLargestOverlap(for: petWindowBounds, displays: displays)?.display.id
        let primaryDisplayID = (displays.first(where: \.isPrimary) ?? displays.first)?.id

        for win in windows {
            guard win.ownerPID == frontmostPID,
                  win.isOnScreen,
                  win.layer >= 0,
                  win.alpha > 0.01,
                  win.bounds.width > 0,
                  win.bounds.height > 0 else {
                continue
            }

            guard let match = displayWithLargestOverlap(for: win.bounds, displays: displays),
                  match.overlapArea > 0 else {
                continue
            }

            let targetDisplay = match.display
            guard isWindowFullscreenOnDisplay(
                win.bounds,
                display: targetDisplay.bounds,
                edgeTolerance: edgeTolerance,
                minOverlapRatio: minOverlapRatio
            ) else {
                continue
            }

            let matchesScope: Bool
            switch scope {
            case .petDisplay:
                matchesScope = (petDisplayID == nil) || (targetDisplay.id == petDisplayID)
            case .petOrMainDisplay:
                matchesScope = (targetDisplay.id == petDisplayID) || (targetDisplay.id == primaryDisplayID)
            case .anyDisplay:
                matchesScope = true
            }

            if matchesScope {
                let ratio = overlapRatio(window: win.bounds, display: targetDisplay.bounds)
                return FullscreenEvaluationResult(
                    isCovered: true,
                    coveringDisplayID: targetDisplay.id,
                    petDisplayID: petDisplayID,
                    overlapRatio: ratio
                )
            }
        }

        return FullscreenEvaluationResult(
            isCovered: false,
            coveringDisplayID: nil,
            petDisplayID: petDisplayID,
            overlapRatio: 0
        )
    }
}

/// Time-based anti-flicker debouncer for fullscreen enter/exit transitions
/// (prevents brief Space slide animations from flashing the pet).
public struct FullscreenAutoHideDebouncer: Equatable, Sendable {
    public let enterDelay: TimeInterval
    public let exitDelay: TimeInterval

    public private(set) var isCovered: Bool = false
    private var pendingState: Bool?
    private var pendingSince: TimeInterval?

    public init(enterDelay: TimeInterval = 0.30, exitDelay: TimeInterval = 0.45) {
        self.enterDelay = max(0, enterDelay)
        self.exitDelay = max(0, exitDelay)
    }

    /// Feeds a new raw detection sample at monotonic timestamp `now`.
    /// Returns the new committed `Bool` ONLY when a debounced transition occurs; otherwise `nil`.
    @discardableResult
    public mutating func sample(rawCovered: Bool, at now: TimeInterval) -> Bool? {
        if rawCovered == isCovered {
            pendingState = nil
            pendingSince = nil
            return nil
        }

        if pendingState != rawCovered {
            pendingState = rawCovered
            pendingSince = now
        }

        let required = rawCovered ? enterDelay : exitDelay
        let elapsed = now - (pendingSince ?? now)
        if elapsed >= required {
            isCovered = rawCovered
            pendingState = nil
            pendingSince = nil
            return isCovered
        }
        return nil
    }

    public mutating func forceReset() {
        isCovered = false
        pendingState = nil
        pendingSince = nil
    }
}

/// OBS capture mode persisted under `PotePup.OBSCaptureMode`.
public enum ObsCaptureMode: Int, CaseIterable, Codable, Equatable, Hashable, Sendable {
    /// Normal transparent floating desktop pet panel.
    case off = 0
    /// OBS-capturable transparent window mode.
    case transparentWindow = 1
    /// OBS-capturable `#00FF00` chroma-key green screen mode.
    case greenScreen = 2

    public static let modeDefaultsKey = "PotePup.OBSCaptureMode"
    public static let hideDesktopDefaultsKey = "PotePup.OBSHideDesktop"

    public var isActive: Bool { self != .off }
    public var usesGreenScreen: Bool { self == .greenScreen }
}

/// High-level reason explaining the current pet desktop visibility state.
public enum PetVisibilityReason: Equatable, Sendable {
    case visible
    case manuallyHidden
    case hiddenByFullscreen
    case hiddenByBoth
}

/// Snapshot returned after every state transition of `PetVisibilityStateMachine`.
public struct PetVisibilityTransition: Equatable, Sendable {
    public let shouldShowOnDesktop: Bool
    public let didChangeDesktopVisibility: Bool
    public let reason: PetVisibilityReason
    /// `true` when the user manually requested showing the pet while fullscreen auto-hide is currently active
    /// and `overrideCurrentFullscreen == false`, signaling the UI to display a gentle hint.
    public let shouldNotifyStillInFullscreen: Bool

    public init(
        shouldShowOnDesktop: Bool,
        didChangeDesktopVisibility: Bool,
        reason: PetVisibilityReason,
        shouldNotifyStillInFullscreen: Bool = false
    ) {
        self.shouldShowOnDesktop = shouldShowOnDesktop
        self.didChangeDesktopVisibility = didChangeDesktopVisibility
        self.reason = reason
        self.shouldNotifyStillInFullscreen = shouldNotifyStillInFullscreen
    }
}

/// Orthogonal state machine separating manual hide, fullscreen auto-hide, and OBS desktop-tuck capture.
///
/// Guarantees:
/// 1. Exiting fullscreen NEVER reveals the pet if the user manually hid it.
/// 2. Manually showing the pet while a fullscreen app covers the screen either keeps fullscreen auto-hide
///    consistent with `shouldNotifyStillInFullscreen == true`, or temporarily overrides the current
///    fullscreen session until fullscreen exits (when `overrideCurrentFullscreen == true`).
/// 3. Active OBS background desktop-tuck capture suppresses fullscreen alpha-hiding so OBS keeps capturing.
public struct PetVisibilityStateMachine: Equatable, Sendable {
    public static let manuallyHiddenDefaultsKey = "PotePup.ManuallyHidden"
    public static let autoHideFullscreenDefaultsKey = "PotePup.AutoHideFullscreen"

    public private(set) var isManuallyHidden: Bool
    public private(set) var autoHideFullscreenEnabled: Bool
    public private(set) var isFullscreenCovered: Bool = false
    public private(set) var isObsDesktopTuckActive: Bool = false
    public private(set) var overridingCurrentFullscreen: Bool = false

    public init(
        isManuallyHidden: Bool = false,
        autoHideFullscreenEnabled: Bool = true
    ) {
        self.isManuallyHidden = isManuallyHidden
        self.autoHideFullscreenEnabled = autoHideFullscreenEnabled
    }

    public var isEffectivelyHiddenByFullscreen: Bool {
        autoHideFullscreenEnabled
            && isFullscreenCovered
            && !isObsDesktopTuckActive
            && !overridingCurrentFullscreen
    }

    public var shouldShowOnDesktop: Bool {
        !isManuallyHidden && !isEffectivelyHiddenByFullscreen
    }

    public var reason: PetVisibilityReason {
        let fsHidden = isEffectivelyHiddenByFullscreen
        switch (isManuallyHidden, fsHidden) {
        case (false, false): return .visible
        case (true, false): return .manuallyHidden
        case (false, true): return .hiddenByFullscreen
        case (true, true): return .hiddenByBoth
        }
    }

    @discardableResult
    public mutating func setManuallyHidden(
        _ hidden: Bool,
        overrideCurrentFullscreen: Bool = false
    ) -> PetVisibilityTransition {
        let prevVisible = shouldShowOnDesktop
        isManuallyHidden = hidden
        var notifyStillFullscreen = false

        if hidden {
            overridingCurrentFullscreen = false
        } else if autoHideFullscreenEnabled && isFullscreenCovered && !isObsDesktopTuckActive {
            if overrideCurrentFullscreen {
                overridingCurrentFullscreen = true
            } else {
                notifyStillFullscreen = true
            }
        }

        let nowVisible = shouldShowOnDesktop
        return PetVisibilityTransition(
            shouldShowOnDesktop: nowVisible,
            didChangeDesktopVisibility: nowVisible != prevVisible,
            reason: reason,
            shouldNotifyStillInFullscreen: notifyStillFullscreen
        )
    }

    @discardableResult
    public mutating func setAutoHideFullscreenEnabled(_ enabled: Bool) -> PetVisibilityTransition {
        let prevVisible = shouldShowOnDesktop
        autoHideFullscreenEnabled = enabled
        if !enabled {
            overridingCurrentFullscreen = false
        }
        let nowVisible = shouldShowOnDesktop
        return PetVisibilityTransition(
            shouldShowOnDesktop: nowVisible,
            didChangeDesktopVisibility: nowVisible != prevVisible,
            reason: reason
        )
    }

    @discardableResult
    public mutating func updateFullscreenCovered(_ covered: Bool) -> PetVisibilityTransition {
        let prevVisible = shouldShowOnDesktop
        isFullscreenCovered = covered
        if !covered {
            // Once the user exits fullscreen, clear any one-shot override so future fullscreen sessions hide normally.
            overridingCurrentFullscreen = false
        }
        let nowVisible = shouldShowOnDesktop
        return PetVisibilityTransition(
            shouldShowOnDesktop: nowVisible,
            didChangeDesktopVisibility: nowVisible != prevVisible,
            reason: reason
        )
    }

    @discardableResult
    public mutating func setObsDesktopTuckActive(_ active: Bool) -> PetVisibilityTransition {
        let prevVisible = shouldShowOnDesktop
        isObsDesktopTuckActive = active
        let nowVisible = shouldShowOnDesktop
        return PetVisibilityTransition(
            shouldShowOnDesktop: nowVisible,
            didChangeDesktopVisibility: nowVisible != prevVisible,
            reason: reason
        )
    }
}
