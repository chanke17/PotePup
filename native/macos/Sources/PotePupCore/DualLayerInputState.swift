import Foundation

/// Input channel producing a physical keyboard event.
public enum InputChannel: Equatable, Hashable, Sendable {
    /// Primary kernel hardware channel (`IOHIDManager`). Works across Chinese IME & all focused apps.
    case hid
    /// Complementary / fallback channel (`CGEventTap`).
    case eventTap
    /// Local app window fallback (`NSEvent` local monitor).
    case local
}

/// Output action produced by `DualLayerKeyDeduplicator` after merging channels.
public enum KeyTransition: Equatable, Sendable {
    case none
    case keyDown(KeyDescriptor)
    case keyUp(KeyDescriptor)
}

/// Captures macOS dual-permission (`Input Monitoring` + `Accessibility`) and active engine state.
public enum InputCaptureMode: String, Equatable, Sendable {
    /// Both `IOHIDManager` and `CGEventTap` are active (optimal full-state hardware capture).
    case dualLayerActive
    /// `IOHIDManager` hardware keyboard channel is active (EventTap inactive).
    case hidOnly
    /// `IOHIDManager` unavailable; smoothly degraded to `CGEventTap` keyboard capture.
    case eventTapFallback
    /// Neither Input Monitoring nor Accessibility is granted.
    case needsPermission
    /// Permission appears granted, awaiting engine attach or restart.
    case authorizedPending
}

/// Immutable snapshot of permission grants and live input capture channels.
public struct InputPermissionSnapshot: Equatable, Sendable {
    public let inputMonitoringGranted: Bool
    public let accessibilityGranted: Bool
    public let isHIDActive: Bool
    public let isEventTapActive: Bool

    public init(
        inputMonitoringGranted: Bool,
        accessibilityGranted: Bool,
        isHIDActive: Bool,
        isEventTapActive: Bool
    ) {
        self.inputMonitoringGranted = inputMonitoringGranted
        self.accessibilityGranted = accessibilityGranted
        self.isHIDActive = isHIDActive
        self.isEventTapActive = isEventTapActive
    }

    public var hasGlobalKeyboardPermission: Bool {
        inputMonitoringGranted || accessibilityGranted
    }

    public var isAnyGlobalCaptureActive: Bool {
        isHIDActive || isEventTapActive
    }

    /// True when the recommended primary Input Monitoring permission is still missing.
    public var needsInputMonitoring: Bool {
        !inputMonitoringGranted
    }

    public var captureMode: InputCaptureMode {
        guard hasGlobalKeyboardPermission else {
            return .needsPermission
        }
        if isHIDActive && isEventTapActive {
            return .dualLayerActive
        }
        if isHIDActive {
            return .hidOnly
        }
        if isEventTapActive {
            return .eventTapFallback
        }
        return .authorizedPending
    }

    /// True when macOS reports permission granted, but capture handles could not start yet
    /// (typically requires a one-click app relaunch after toggling Input Monitoring).
    public var needsRestartToApply: Bool {
        captureMode == .authorizedPending
    }

    /// Concise single-line Chinese status suitable for minimal native preferences & menu bar.
    public var shortStatusText: String {
        switch captureMode {
        case .dualLayerActive, .hidOnly:
            return "输入监控已就绪"
        case .eventTapFallback:
            return inputMonitoringGranted ? "输入监控已就绪" : "仅辅助功能（建议改开输入监控）"
        case .needsPermission:
            return "未授权（需输入监控）"
        case .authorizedPending:
            return "已授权，重启 PotePup 生效"
        }
    }

    /// Whether the Preferences window should display the one-click action button.
    public var shouldShowSettingsAction: Bool {
        switch captureMode {
        case .dualLayerActive, .hidOnly:
            return false
        case .eventTapFallback:
            return !inputMonitoringGranted
        case .needsPermission, .authorizedPending:
            return true
        }
    }

    /// Primary button label paired with `shouldShowSettingsAction`.
    public var actionButtonTitle: String {
        needsRestartToApply ? "重启 PotePup" : "前往系统设置"
    }
}

/// Numeric dot-version comparator (e.g. `"0.1.1"` > `"0.1.0"`) used for newest-copy single-instance resolution.
public enum AppVersionComparator {
    public static func isVersion(_ lhs: String, newerThan rhs: String) -> Bool {
        let a = parse(lhs)
        let b = parse(rhs)
        let count = max(a.count, b.count)
        for i in 0..<count {
            let av = i < a.count ? a[i] : 0
            let bv = i < b.count ? b[i] : 0
            if av != bv {
                return av > bv
            }
        }
        return false
    }

    private static func parse(_ raw: String) -> [Int] {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        let withoutPrefix = trimmed.hasPrefix("v") || trimmed.hasPrefix("V")
            ? String(trimmed.dropFirst())
            : trimmed
        let mainPart = withoutPrefix.split(separator: "-", maxSplits: 1).first.map(String.init) ?? withoutPrefix
        return mainPart.split(separator: ".").map { Int($0) ?? 0 }
    }
}

/// Stateful, pure-Swift deduplicator merging `IOHIDManager` (Layer 1) and `CGEventTap`/`NSEvent` (Layer 2/3)
/// keyed by canonical Web `KeyboardEvent.code`.
///
/// Guarantees:
/// - Single physical keystroke NEVER triggers double `onKeyDown` or double `onKeyUp` even when
///   both HID and EventTap report the key (in either arrival order, or with late EventTap echo).
/// - OS auto-repeat events while a key is held are throttled to `>= minRepeatInterval` (`75ms`).
/// - Smooth automatic fallback when HID is inactive (`isHIDActive == false`).
/// - Per-key stuck-key reconciliation (`reconcileStuckKeys`) and clean full release (`resetAll`).
public struct DualLayerKeyDeduplicator: Sendable {
    public let minRepeatInterval: TimeInterval
    public let hidEchoSuppressionWindow: TimeInterval

    private var hidPressedCodes = Set<String>()
    private var tapPressedCodes = Set<String>()
    private var activeDescriptors: [String: KeyDescriptor] = [:]
    private var keyDownTimes: [String: TimeInterval] = [:]
    private var lastEmittedDownTimes: [String: TimeInterval] = [:]
    private var lastHIDUpTimes: [String: TimeInterval] = [:]

    public init(
        minRepeatInterval: TimeInterval = 0.075,
        hidEchoSuppressionWindow: TimeInterval = 0.045
    ) {
        self.minRepeatInterval = minRepeatInterval
        self.hidEchoSuppressionWindow = hidEchoSuppressionWindow
    }

    public var activeCodes: Set<String> {
        hidPressedCodes.union(tapPressedCodes)
    }

    public func isHIDPressed(code: String) -> Bool {
        hidPressedCodes.contains(code)
    }

    public func isActive(code: String) -> Bool {
        hidPressedCodes.contains(code) || tapPressedCodes.contains(code)
    }

    /// Processes a key-down event from `channel` and returns the deduplicated bridge transition.
    public mutating func processKeyDown(
        _ descriptor: KeyDescriptor,
        channel: InputChannel,
        isRepeat: Bool = false,
        isHIDActive: Bool,
        at timestamp: TimeInterval
    ) -> KeyTransition {
        let code = descriptor.code

        // Handle OS auto-repeat events (emitted by CGEventTap / NSEvent while a key is held).
        if isRepeat {
            guard isActive(code: code) else { return .none }
            if let lastEmit = lastEmittedDownTimes[code], (timestamp - lastEmit) < minRepeatInterval {
                return .none
            }
            lastEmittedDownTimes[code] = timestamp
            return .keyDown(descriptor)
        }

        // Suppress delayed EventTap/Local down echoes arriving right after HID already saw the physical release.
        if channel != .hid && isHIDActive {
            if let lastHIDUp = lastHIDUpTimes[code],
               timestamp >= lastHIDUp,
               (timestamp - lastHIDUp) <= hidEchoSuppressionWindow {
                return .none
            }
        }

        let wasActive = isActive(code: code)
        switch channel {
        case .hid:
            hidPressedCodes.insert(code)
        case .eventTap, .local:
            tapPressedCodes.insert(code)
        }

        guard !wasActive else {
            return .none
        }

        activeDescriptors[code] = descriptor
        keyDownTimes[code] = timestamp
        lastEmittedDownTimes[code] = timestamp
        return .keyDown(descriptor)
    }

    /// Processes a key-up event from `channel` and returns the deduplicated bridge transition.
    public mutating func processKeyUp(
        _ descriptor: KeyDescriptor,
        channel: InputChannel,
        isHIDActive: Bool,
        at timestamp: TimeInterval
    ) -> KeyTransition {
        let code = descriptor.code
        let wasActive = isActive(code: code)

        switch channel {
        case .hid:
            hidPressedCodes.remove(code)
            // HID is ground truth for physical release; clear any lingering tap/IME state immediately.
            tapPressedCodes.remove(code)
            lastHIDUpTimes[code] = timestamp
        case .eventTap, .local:
            tapPressedCodes.remove(code)
            if !isHIDActive {
                hidPressedCodes.remove(code)
            }
        }

        let isNowActive = isActive(code: code)
        if wasActive && !isNowActive {
            let emitted = activeDescriptors.removeValue(forKey: code) ?? descriptor
            keyDownTimes.removeValue(forKey: code)
            lastEmittedDownTimes.removeValue(forKey: code)
            return .keyUp(emitted)
        }

        return .none
    }

    /// Clears channel-specific state when a capture backend stops, returning any keys that became released.
    public mutating func clearChannel(_ channel: InputChannel) -> [KeyDescriptor] {
        let previous = activeCodes
        switch channel {
        case .hid:
            hidPressedCodes.removeAll()
        case .eventTap, .local:
            tapPressedCodes.removeAll()
        }
        let remaining = activeCodes
        let releasedCodes = previous.subtracting(remaining)
        return finalizeReleased(codes: releasedCodes)
    }

    /// Reconciles keys held longer than `minHoldDuration` whose physical hardware state is no longer down.
    public mutating func reconcileStuckKeys(
        now: TimeInterval,
        minHoldDuration: TimeInterval = 0.20,
        isPhysicallyDown: (String) -> Bool
    ) -> [KeyDescriptor] {
        guard !activeCodes.isEmpty else { return [] }
        var stale: [String] = []
        for code in activeCodes {
            let heldFor = now - (keyDownTimes[code] ?? 0)
            let capsLockTimeout = (code == "CapsLock" && heldFor > 0.45)
            if capsLockTimeout || (heldFor >= minHoldDuration && !isPhysicallyDown(code)) {
                stale.append(code)
            }
        }
        guard !stale.isEmpty else { return [] }
        for code in stale {
            hidPressedCodes.remove(code)
            tapPressedCodes.remove(code)
        }
        return finalizeReleased(codes: stale)
    }

    /// Releases every currently active key and clears internal timestamps (e.g. sleep / screen lock / stop).
    public mutating func resetAll() -> [KeyDescriptor] {
        let codes = Array(activeCodes)
        hidPressedCodes.removeAll()
        tapPressedCodes.removeAll()
        lastHIDUpTimes.removeAll()
        return finalizeReleased(codes: codes)
    }

    private mutating func finalizeReleased<S: Sequence>(codes: S) -> [KeyDescriptor] where S.Element == String {
        var released: [KeyDescriptor] = []
        for code in codes {
            keyDownTimes.removeValue(forKey: code)
            lastEmittedDownTimes.removeValue(forKey: code)
            if let desc = activeDescriptors.removeValue(forKey: code) {
                released.append(desc)
            }
        }
        return released.sorted { $0.code < $1.code }
    }
}
