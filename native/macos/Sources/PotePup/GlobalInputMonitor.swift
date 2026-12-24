import Foundation
import AppKit
import ApplicationServices
import CoreGraphics
import IOKit
import IOKit.hid
import PotePupCore

/// System power & lock lifecycle events observed by `GlobalInputMonitor` for
/// zero-FPS pause and App Nap keep-alive token release/restore.
enum PowerLifecycleEvent {
    case screenLocked
    case screenUnlocked
    case screenAsleep
    case screenAwake
    case systemAsleep
    case systemAwake
    case sessionResigned
    case sessionBecameActive
}

/// Dual-layer global keyboard & mouse capture engine for macOS:
/// - **Layer 1 (`IOHIDManager`)**: Kernel hardware HID keyboard/keypad capture (`kHIDPage_GenericDesktop` +
///   `kHIDUsage_GD_Keyboard` / `kHIDUsage_GD_Keypad`). Penetrates Chinese IME composition states & arbitrary app focus
///   with zero plaintext inspection (maps physical USB HID Usage IDs only).
/// - **Layer 2 (`CGEventTap`, `.listenOnly`)**: Global mouse movement, button clicks (`left`/`right`/`middle`),
///   scroll wheel, Option-drag tracking, and seamless keyboard fallback when HID is unavailable/denied.
/// - **Layer 3 (`NSEvent` local/global fallback)**: Guarantees local window interaction and degraded global mouse
///   tracking before Input Monitoring / Accessibility permissions are granted.
/// - **Deduplication & Hygiene**: `DualLayerKeyDeduplicator` guarantees a single keystroke never fires twice across
///   HID + CGEventTap, enforces `>= 75ms` OS auto-repeat throttling without affecting distinct keys or `keyUp`,
///   `0.2s` stuck-key reconciliation, O(1) mouse forwarding into 120Hz `InputBatchCoalescer`, `1.5s` permission
///   hot-recovery watchdog (relaxed to `4.5s` once dual-layer is healthy), and 0 Hz lock/sleep pause.
final class GlobalInputMonitor {
    // Provides the current pet panel frame in AppKit screen coordinates for relative gaze projection.
    var windowFrameProvider: (() -> CGRect)?

    // Callbacks (delivered on the main thread)
    var onKeyDown: ((KeyDescriptor) -> Void)?
    var onKeyUp: ((KeyDescriptor) -> Void)?
    var onMouseMove: ((NormalizedPoint) -> Void)?
    var onMouseDown: ((WebMouseButton) -> Void)?
    var onMouseUp: ((WebMouseButton) -> Void)?
    var onMouseClickBubble: ((MouseClickBubbleEvent) -> Void)?
    var onGlobalHotkeyCheck: ((UInt16, NSEvent.ModifierFlags) -> Bool)?
    var onOptionModifierChanged: ((Bool) -> Void)?
    var onPermissionChanged: ((InputPermissionSnapshot) -> Void)?
    var onPauseStateChanged: ((Bool) -> Void)?
    var onIdleStateChanged: ((Bool) -> Void)?
    var onPowerLifecycleEvent: ((PowerLifecycleEvent) -> Void)?

    private(set) var isInputMonitoringGranted: Bool = false
    private(set) var isAccessibilityGranted: Bool = false
    private(set) var isHIDActive: Bool = false
    private(set) var isEventTapActive: Bool = false
    private(set) var isPaused: Bool = false
    private(set) var isIdle: Bool = false

    var permissionSnapshot: InputPermissionSnapshot {
        InputPermissionSnapshot(
            inputMonitoringGranted: isInputMonitoringGranted,
            accessibilityGranted: isAccessibilityGranted,
            isHIDActive: isHIDActive,
            isEventTapActive: isEventTapActive
        )
    }

    var hasGlobalKeyboardPermission: Bool {
        permissionSnapshot.hasGlobalKeyboardPermission
    }

    private var hidManager: IOHIDManager?
    private var eventTap: CFMachPort?
    private var eventTapRunLoopSource: CFRunLoopSource?

    private var localKeyMonitor: Any?
    private var localMouseMonitor: Any?
    private var globalFallbackMonitor: Any?

    private var permissionWatchdogTimer: Timer?
    private var reconcileTimer: Timer?
    private var screenObserver: NSObjectProtocol?
    private var workspaceObservers: [NSObjectProtocol] = []
    private var distributedObservers: [NSObjectProtocol] = []

    private var cachedScreenFrames: [CGRect] = []
    private var primaryScreenFrame: CGRect = CGRect(x: 0, y: 0, width: 1440, height: 900)
    private var primaryScreenZeroHeight: CGFloat = 900

    private let idleAfterSeconds: TimeInterval = InputBatchCoalescer.defaultIdleAfterSeconds
    private let activityDeadzone: Double = InputBatchCoalescer.defaultDeadzone
    private var lastActivityTime: TimeInterval?
    private var lastTrackedMouse: NormalizedPoint?
    private var lastPermissionCheckTime: TimeInterval = 0

    private var keyDeduplicator = DualLayerKeyDeduplicator(
        minRepeatInterval: 0.075,
        hidEchoSuppressionWindow: 0.045
    )

    private var activeModifierKeyCodes = Set<UInt16>()
    private var lastOptionHeld: Bool = false

    private let keyLayoutProvider = KeyLayoutProvider()
    var mouseBubblePolicy = MouseClickBubblePolicy()

    var dynamicKeyLayoutEnabled: Bool {
        get { keyLayoutProvider.isEnabled }
        set { keyLayoutProvider.isEnabled = newValue }
    }

    func start() {
        refreshScreenFrames()
        keyLayoutProvider.start()
        installSystemObservers()
        installLocalMonitors()
        installGlobalFallbackMonitor()

        refreshPermissionsAndEngines(notifyAlways: true)
        startWatchdogs()
    }

    func stop() {
        keyLayoutProvider.stop()
        permissionWatchdogTimer?.invalidate()
        permissionWatchdogTimer = nil
        reconcileTimer?.invalidate()
        reconcileTimer = nil

        if let obs = screenObserver {
            NotificationCenter.default.removeObserver(obs)
            screenObserver = nil
        }
        let wsCenter = NSWorkspace.shared.notificationCenter
        for obs in workspaceObservers {
            wsCenter.removeObserver(obs)
        }
        workspaceObservers.removeAll()

        let distCenter = DistributedNotificationCenter.default()
        for obs in distributedObservers {
            distCenter.removeObserver(obs)
        }
        distributedObservers.removeAll()

        stopHID()
        stopEventTap()

        if let m = localKeyMonitor {
            NSEvent.removeMonitor(m)
            localKeyMonitor = nil
        }
        if let m = localMouseMonitor {
            NSEvent.removeMonitor(m)
            localMouseMonitor = nil
        }
        if let m = globalFallbackMonitor {
            NSEvent.removeMonitor(m)
            globalFallbackMonitor = nil
        }
        releaseAllActiveKeys()
    }

    /// Manually re-checks Input Monitoring + Accessibility permissions and hot-mounts engines.
    @discardableResult
    func recheckPermissions() -> InputPermissionSnapshot {
        refreshPermissionsAndEngines(notifyAlways: true)
        return permissionSnapshot
    }

    /// Requests macOS Input Monitoring permission and opens Privacy & Security -> Input Monitoring.
    func openInputMonitoringSettings(triggerSystemPrompt: Bool = true) {
        if triggerSystemPrompt {
            _ = CGRequestListenEventAccess()
            _ = IOHIDRequestAccess(kIOHIDRequestTypeListenEvent)
        }
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent") {
            NSWorkspace.shared.open(url)
        }
    }

    /// Opens Privacy & Security -> Accessibility without triggering a redundant TCC prompt modal.
    /// PotePup only requires Input Monitoring (for both IOHIDManager and listenOnly CGEventTap);
    /// Accessibility is accepted passively as a degraded fallback if previously granted.
    func openAccessibilitySettings(triggerSystemPrompt: Bool = false) {
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") {
            NSWorkspace.shared.open(url)
        }
    }

    /// Opens the single required System Settings pane: Privacy & Security -> Input Monitoring.
    /// Input Monitoring alone enables both Layer 1 (`IOHIDManager`, penetrates Chinese IME) and
    /// Layer 2 (`CGEventTap` `.listenOnly`), avoiding double-permission prompts.
    func openRecommendedPermissionSettings(triggerSystemPrompt: Bool = true) {
        refreshPermissionFlags()
        openInputMonitoringSettings(triggerSystemPrompt: triggerSystemPrompt && !isInputMonitoringGranted)
    }

    func resetThrottle() {
        lastActivityTime = nil
        lastTrackedMouse = nil
    }

    // MARK: - Verification Hooks (Exercises real dual-layer deduplicator -> bridge pipeline)

    /// Injects a physical HID usage event through the exact same mapping & deduplication path as `IOHIDManager`.
    func injectSimulatedHIDKey(
        usagePage: UInt32 = KeyCodeMapper.hidPageKeyboardOrKeypad,
        usage: UInt32,
        isDown: Bool,
        assumeHIDActive: Bool = true
    ) {
        guard !isPaused else { return }
        guard let descriptor = KeyCodeMapper.map(hidUsagePage: usagePage, usage: usage) else { return }
        let now = ProcessInfo.processInfo.systemUptime
        processKeyEvent(
            descriptor: descriptor,
            isDown: isDown,
            channel: .hid,
            isRepeat: false,
            hidActiveOverride: assumeHIDActive,
            at: now
        )
    }

    /// Injects a CGEvent virtual keyCode through the exact same mapping & deduplication path as `CGEventTap`.
    func injectSimulatedCGKey(
        keyCode: UInt16,
        isDown: Bool,
        isRepeat: Bool = false,
        hidActiveOverride: Bool? = nil
    ) {
        guard !isPaused else { return }
        guard let descriptor = KeyCodeMapper.map(keyCode: keyCode) else { return }
        let now = ProcessInfo.processInfo.systemUptime
        processKeyEvent(
            descriptor: descriptor,
            isDown: isDown,
            channel: .eventTap,
            isRepeat: isRepeat,
            hidActiveOverride: hidActiveOverride,
            at: now
        )
    }

    // MARK: - Permission & Dual-Engine Lifecycle

    private func refreshPermissionFlags() {
        let hidAccess = IOHIDCheckAccess(kIOHIDRequestTypeListenEvent) == kIOHIDAccessTypeGranted
        let cgListen = CGPreflightListenEventAccess()
        isInputMonitoringGranted = hidAccess || cgListen
        isAccessibilityGranted = AXIsProcessTrusted()
    }

    private func refreshPermissionsAndEngines(notifyAlways: Bool = false) {
        let prevSnapshot = permissionSnapshot
        refreshPermissionFlags()

        if isPaused {
            if isHIDActive { stopHID() }
            if isEventTapActive { stopEventTap() }
        } else {
            // Layer 1: Hardware HID requires Input Monitoring permission
            if isInputMonitoringGranted {
                if !isHIDActive {
                    tryStartHID()
                }
            } else if isHIDActive {
                stopHID()
            }

            // Layer 2: Listen-only CGEventTap works with Input Monitoring or Accessibility
            if hasGlobalKeyboardPermission {
                if let tap = eventTap, !CFMachPortIsValid(tap) {
                    stopEventTap()
                }
                if !isEventTapActive {
                    tryStartEventTap()
                } else if let tap = eventTap, !CGEvent.tapIsEnabled(tap: tap) {
                    CGEvent.tapEnable(tap: tap, enable: true)
                    if !CGEvent.tapIsEnabled(tap: tap) {
                        stopEventTap()
                    }
                }
            } else if isEventTapActive {
                stopEventTap()
            }
        }

        let currentSnapshot = permissionSnapshot
        if notifyAlways || currentSnapshot != prevSnapshot {
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.onPermissionChanged?(self.permissionSnapshot)
            }
        }
    }

    private func startWatchdogs() {
        // 1.5s hot-recovery permission watchdog: immediately mounts IOHIDManager / CGEventTap on grant,
        // and relaxes TCC queries to 4.5s once both channels are healthy (avoiding unnecessary tccd IPC).
        permissionWatchdogTimer?.invalidate()
        lastPermissionCheckTime = ProcessInfo.processInfo.systemUptime
        let permTimer = Timer(timeInterval: 1.5, repeats: true) { [weak self] _ in
            guard let self else { return }
            let now = ProcessInfo.processInfo.systemUptime
            self.evaluateIdleState(now: now)
            if self.isHIDActive && self.isEventTapActive && (now - self.lastPermissionCheckTime) < 4.5 {
                return
            }
            self.lastPermissionCheckTime = now
            self.refreshPermissionsAndEngines(notifyAlways: false)
        }
        permTimer.tolerance = 0.35
        RunLoop.main.add(permTimer, forMode: .common)
        permissionWatchdogTimer = permTimer

        // 0.2s stuck-key reconciliation timer
        reconcileTimer?.invalidate()
        let stuckTimer = Timer(timeInterval: 0.2, repeats: true) { [weak self] _ in
            self?.reconcileStuckKeys(now: ProcessInfo.processInfo.systemUptime, force: false)
        }
        stuckTimer.tolerance = 0.05
        RunLoop.main.add(stuckTimer, forMode: .common)
        reconcileTimer = stuckTimer
    }

    // MARK: - Layer 1: IOHIDManager (Primary Hardware Keyboard & Keypad Channel)

    private func tryStartHID() {
        guard !isHIDActive, !isPaused, isInputMonitoringGranted else { return }

        let manager = IOHIDManagerCreate(kCFAllocatorDefault, IOOptionBits(kIOHIDOptionsTypeNone))
        let matches: [[String: Any]] = [
            [
                kIOHIDDeviceUsagePageKey as String: kHIDPage_GenericDesktop,
                kIOHIDDeviceUsageKey as String: kHIDUsage_GD_Keyboard
            ],
            [
                kIOHIDDeviceUsagePageKey as String: kHIDPage_GenericDesktop,
                kIOHIDDeviceUsageKey as String: kHIDUsage_GD_Keypad
            ]
        ]
        IOHIDManagerSetDeviceMatchingMultiple(manager, matches as CFArray)

        let context = Unmanaged.passUnretained(self).toOpaque()
        IOHIDManagerRegisterInputValueCallback(manager, { ctx, _, _, value in
            guard let ctx else { return }
            let monitor = Unmanaged<GlobalInputMonitor>.fromOpaque(ctx).takeUnretainedValue()
            monitor.handleHIDValue(value)
        }, context)

        IOHIDManagerScheduleWithRunLoop(manager, CFRunLoopGetMain(), CFRunLoopMode.commonModes.rawValue)
        let openResult = IOHIDManagerOpen(manager, IOOptionBits(kIOHIDOptionsTypeNone))
        if openResult == kIOReturnSuccess {
            hidManager = manager
            isHIDActive = true
        } else {
            IOHIDManagerUnscheduleFromRunLoop(manager, CFRunLoopGetMain(), CFRunLoopMode.commonModes.rawValue)
            isHIDActive = false
        }
    }

    private func stopHID() {
        if let manager = hidManager {
            IOHIDManagerUnscheduleFromRunLoop(manager, CFRunLoopGetMain(), CFRunLoopMode.commonModes.rawValue)
            IOHIDManagerClose(manager, IOOptionBits(kIOHIDOptionsTypeNone))
            hidManager = nil
        }
        isHIDActive = false
        let released = keyDeduplicator.clearChannel(.hid)
        for descriptor in released {
            onKeyUp?(descriptor)
        }
    }

    private func handleHIDValue(_ value: IOHIDValue) {
        guard !isPaused else { return }

        let element = IOHIDValueGetElement(value)
        let usagePage = IOHIDElementGetUsagePage(element)
        let usage = IOHIDElementGetUsage(element)
        let intVal = IOHIDValueGetIntegerValue(value)

        // Strictly accept Keyboard/Keypad page (0x07) and Apple vendor Fn (0xFF:0x03).
        // Privacy redline: never extract characters or IME strings.
        guard let rawDescriptor = KeyCodeMapper.map(hidUsagePage: usagePage, usage: usage) else {
            return
        }
        let descriptor = keyLayoutProvider.resolve(rawDescriptor, nativeKeyCode: nil)

        let isDown = (intVal != 0)
        let now = ProcessInfo.processInfo.systemUptime

        // Sync Option-key state for click-through temporary dragging
        if descriptor.code == "AltLeft" || descriptor.code == "AltRight" {
            let optionHeld = isDown || keyDeduplicator.isActive(code: descriptor.code == "AltLeft" ? "AltRight" : "AltLeft")
            updateOptionState(held: optionHeld)
        }

        // Check global visibility hotkey (e.g. ⌥⌘H) even when HID fires first
        if isDown,
           let cgCode = KeyCodeMapper.cgKeyCodes(forWebCode: descriptor.code).first {
            let flags = NSEvent.modifierFlags
            if !flags.intersection([.command, .option, .control]).isEmpty,
               onGlobalHotkeyCheck?(cgCode, flags) == true {
                return
            }
        }

        processKeyEvent(
            descriptor: descriptor,
            isDown: isDown,
            channel: .hid,
            isRepeat: false,
            hidActiveOverride: nil,
            at: now
        )
    }

    // MARK: - Layer 2: CGEventTap (Mouse + Scroll + Keyboard Fallback)

    private func tryStartEventTap() {
        guard !isEventTapActive, !isPaused else { return }
        guard hasGlobalKeyboardPermission else { return }

        var mask: CGEventMask = 0
        let eventTypes: [CGEventType] = [
            .keyDown, .keyUp, .flagsChanged,
            .mouseMoved, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged,
            .leftMouseDown, .leftMouseUp,
            .rightMouseDown, .rightMouseUp,
            .otherMouseDown, .otherMouseUp,
            .scrollWheel
        ]
        for type in eventTypes {
            mask |= (1 << type.rawValue)
        }

        let context = Unmanaged.passUnretained(self).toOpaque()
        guard let tap = CGEvent.tapCreate(
            tap: .cgSessionEventTap,
            place: .headInsertEventTap,
            options: .listenOnly,
            eventsOfInterest: mask,
            callback: { _, type, event, ctx in
                guard let ctx else { return Unmanaged.passUnretained(event) }
                let monitor = Unmanaged<GlobalInputMonitor>.fromOpaque(ctx).takeUnretainedValue()
                monitor.handleCGEvent(type: type, event: event)
                return Unmanaged.passUnretained(event)
            },
            userInfo: context
        ) else {
            isEventTapActive = false
            return
        }

        let source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, tap, 0)
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        CGEvent.tapEnable(tap: tap, enable: true)

        eventTap = tap
        eventTapRunLoopSource = source
        isEventTapActive = true
    }

    private func stopEventTap() {
        if let tap = eventTap {
            CGEvent.tapEnable(tap: tap, enable: false)
        }
        if let source = eventTapRunLoopSource {
            CFRunLoopRemoveSource(CFRunLoopGetMain(), source, .commonModes)
        }
        if let tap = eventTap {
            CFMachPortInvalidate(tap)
        }
        eventTap = nil
        eventTapRunLoopSource = nil
        isEventTapActive = false
        activeModifierKeyCodes.removeAll()
        let released = keyDeduplicator.clearChannel(.eventTap)
        for descriptor in released {
            onKeyUp?(descriptor)
        }
    }

    private func handleCGEvent(type: CGEventType, event: CGEvent) {
        if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
            if !isPaused, let tap = eventTap {
                CGEvent.tapEnable(tap: tap, enable: true)
            }
            DispatchQueue.main.async { [weak self] in
                self?.reconcileStuckKeys(now: ProcessInfo.processInfo.systemUptime, force: true)
            }
            return
        }
        guard !isPaused else { return }

        let now = ProcessInfo.processInfo.systemUptime

        switch type {
        case .keyDown:
            let isRepeat = event.getIntegerValueField(.keyboardEventAutorepeat) != 0
            let keyCode = UInt16(event.getIntegerValueField(.keyboardEventKeycode))
            if !isRepeat {
                let nsFlags = Self.modifierFlags(from: event.flags)
                if !nsFlags.intersection([.command, .option, .control]).isEmpty,
                   onGlobalHotkeyCheck?(keyCode, nsFlags) == true {
                    return
                }
            }
            handleCGKeyDown(keyCode: keyCode, isRepeat: isRepeat, channel: .eventTap, at: now)

        case .keyUp:
            let keyCode = UInt16(event.getIntegerValueField(.keyboardEventKeycode))
            handleCGKeyUp(keyCode: keyCode, channel: .eventTap, at: now)

        case .flagsChanged:
            let keyCode = UInt16(event.getIntegerValueField(.keyboardEventKeycode))
            handleFlagsChanged(keyCode: keyCode, flagsRaw: event.flags.rawValue, channel: .eventTap, at: now)

        case .mouseMoved, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged:
            // Convert CGEvent Quartz coordinates directly to AppKit screen coordinates in O(1),
            // avoiding synchronous WindowServer queries (`NSEvent.mouseLocation`) at 500-1000Hz.
            let q = event.location
            let cocoaPoint = CGPoint(x: q.x, y: primaryScreenZeroHeight - q.y)
            handleMouseLocationUpdate(cocoaPoint: cocoaPoint, at: now)

        case .leftMouseDown, .rightMouseDown, .otherMouseDown:
            let buttonNum = event.getIntegerValueField(.mouseEventButtonNumber)
            if let button = WebMouseButton.from(cgEventType: type, buttonNumber: buttonNum) {
                emitMouseDown(button, at: now)
            }

        case .leftMouseUp, .rightMouseUp, .otherMouseUp:
            let buttonNum = event.getIntegerValueField(.mouseEventButtonNumber)
            if let button = WebMouseButton.from(cgEventType: type, buttonNumber: buttonNum) {
                markActive(at: now)
                onMouseUp?(button)
            }

        case .scrollWheel:
            markActive(at: now)
            let q = event.location
            let cocoaPoint = CGPoint(x: q.x, y: primaryScreenZeroHeight - q.y)
            handleMouseLocationUpdate(cocoaPoint: cocoaPoint, at: now)

        default:
            break
        }
    }

    // MARK: - Layer 3: Local & Degraded Global Fallback Monitors

    private func installLocalMonitors() {
        localKeyMonitor = NSEvent.addLocalMonitorForEvents(matching: [.keyDown, .keyUp, .flagsChanged]) { [weak self] event in
            guard let self, !self.isPaused else { return event }
            if !self.isHIDActive && !self.isEventTapActive {
                let now = ProcessInfo.processInfo.systemUptime
                switch event.type {
                case .keyDown:
                    if !event.isARepeat,
                       !event.modifierFlags.intersection([.command, .option, .control]).isEmpty,
                       self.onGlobalHotkeyCheck?(event.keyCode, event.modifierFlags) == true {
                        return event
                    }
                    self.handleCGKeyDown(keyCode: event.keyCode, isRepeat: event.isARepeat, channel: .local, at: now)
                case .keyUp:
                    self.handleCGKeyUp(keyCode: event.keyCode, channel: .local, at: now)
                case .flagsChanged:
                    self.handleFlagsChanged(keyCode: event.keyCode, flagsRaw: UInt64(event.modifierFlags.rawValue), channel: .local, at: now)
                default:
                    break
                }
            }
            return event
        }

        let mouseMask: NSEvent.EventTypeMask = [
            .mouseMoved, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged,
            .leftMouseDown, .leftMouseUp, .rightMouseDown, .rightMouseUp, .otherMouseDown, .otherMouseUp,
            .scrollWheel
        ]
        localMouseMonitor = NSEvent.addLocalMonitorForEvents(matching: mouseMask) { [weak self] event in
            guard let self, !self.isPaused else { return event }
            if !self.isEventTapActive {
                self.handleNSEventMouse(event)
            }
            return event
        }
    }

    private func installGlobalFallbackMonitor() {
        // Degraded mode when CGEventTap is inactive: global mouse gaze, clicks, scroll & Option drag stay live.
        let fallbackMask: NSEvent.EventTypeMask = [
            .mouseMoved, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged,
            .leftMouseDown, .leftMouseUp, .rightMouseDown, .rightMouseUp, .otherMouseDown, .otherMouseUp,
            .scrollWheel, .flagsChanged
        ]
        globalFallbackMonitor = NSEvent.addGlobalMonitorForEvents(matching: fallbackMask) { [weak self] event in
            guard let self, !self.isPaused, !self.isEventTapActive else { return }
            if event.type == .flagsChanged {
                self.updateOptionState(flagsRaw: UInt64(event.modifierFlags.rawValue))
            } else {
                self.handleNSEventMouse(event)
            }
        }
    }

    private func handleNSEventMouse(_ event: NSEvent) {
        let now = ProcessInfo.processInfo.systemUptime
        switch event.type {
        case .mouseMoved, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged:
            handleMouseLocationUpdate(cocoaPoint: NSEvent.mouseLocation, at: now)
        case .scrollWheel:
            markActive(at: now)
            handleMouseLocationUpdate(cocoaPoint: NSEvent.mouseLocation, at: now)
        case .leftMouseDown:
            emitMouseDown(.left, at: now)
        case .leftMouseUp:
            markActive(at: now)
            onMouseUp?(.left)
        case .rightMouseDown:
            emitMouseDown(.right, at: now)
        case .rightMouseUp:
            markActive(at: now)
            onMouseUp?(.right)
        case .otherMouseDown:
            emitMouseDown(.middle, at: now)
        case .otherMouseUp:
            markActive(at: now)
            onMouseUp?(.middle)
        default:
            break
        }
    }

    private func emitMouseDown(_ button: WebMouseButton, at now: TimeInterval) {
        markActive(at: now)
        onMouseDown?(button)
        if let bubbleEvent = mouseBubblePolicy.evaluateClick(
            button: button,
            at: now,
            language: LocalizationManager.shared.resolvedLanguage
        ) {
            onMouseClickBubble?(bubbleEvent)
        }
    }

    private static func modifierFlags(from cgFlags: CGEventFlags) -> NSEvent.ModifierFlags {
        var flags: NSEvent.ModifierFlags = []
        if cgFlags.contains(.maskCommand) { flags.insert(.command) }
        if cgFlags.contains(.maskAlternate) { flags.insert(.option) }
        if cgFlags.contains(.maskControl) { flags.insert(.control) }
        if cgFlags.contains(.maskShift) { flags.insert(.shift) }
        return flags
    }

    // MARK: - Unified Deduplicated Keyboard Dispatch

    private func handleCGKeyDown(keyCode: UInt16, isRepeat: Bool, channel: InputChannel, at timestamp: TimeInterval) {
        guard let rawDescriptor = KeyCodeMapper.map(keyCode: keyCode) else { return }
        let descriptor = keyLayoutProvider.resolve(rawDescriptor, nativeKeyCode: keyCode)

        // Guard against macOS Chinese IME / auto-pairing editors injecting synthetic CGEvent keyDowns
        // without a matching keyUp while hardware HID is active and the key isn't physically held.
        if channel == .eventTap && !isRepeat && isHIDActive
            && !keyDeduplicator.isHIDPressed(code: descriptor.code)
            && !isKeyPhysicallyDown(webCode: descriptor.code) {
            return
        }

        processKeyEvent(
            descriptor: descriptor,
            isDown: true,
            channel: channel,
            isRepeat: isRepeat,
            hidActiveOverride: nil,
            at: timestamp
        )
    }

    private func handleCGKeyUp(keyCode: UInt16, channel: InputChannel, at timestamp: TimeInterval) {
        guard let rawDescriptor = KeyCodeMapper.map(keyCode: keyCode) else { return }
        let descriptor = keyLayoutProvider.resolve(rawDescriptor, nativeKeyCode: keyCode)
        activeModifierKeyCodes.remove(keyCode)
        processKeyEvent(
            descriptor: descriptor,
            isDown: false,
            channel: channel,
            isRepeat: false,
            hidActiveOverride: nil,
            at: timestamp
        )
    }

    private func handleFlagsChanged(keyCode: UInt16, flagsRaw: UInt64, channel: InputChannel, at timestamp: TimeInterval) {
        updateOptionState(flagsRaw: flagsRaw)

        if let descriptor = KeyCodeMapper.map(keyCode: keyCode),
           let isDown = KeyCodeMapper.isModifierDown(keyCode: keyCode, flagsRaw: flagsRaw) {
            if keyCode == 57 {
                // CapsLock is a lock toggle in CGEventFlags; HID tracks true physical press/release.
                // Only synthesize a crisp tap when HID is inactive.
                if !isHIDActive {
                    processKeyEvent(descriptor: descriptor, isDown: true, channel: channel, isRepeat: false, hidActiveOverride: nil, at: timestamp)
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.08) { [weak self] in
                        guard let self else { return }
                        self.processKeyEvent(
                            descriptor: descriptor,
                            isDown: false,
                            channel: channel,
                            isRepeat: false,
                            hidActiveOverride: nil,
                            at: ProcessInfo.processInfo.systemUptime
                        )
                    }
                }
            } else if isDown {
                activeModifierKeyCodes.insert(keyCode)
                processKeyEvent(descriptor: descriptor, isDown: true, channel: channel, isRepeat: false, hidActiveOverride: nil, at: timestamp)
            } else {
                activeModifierKeyCodes.remove(keyCode)
                processKeyEvent(descriptor: descriptor, isDown: false, channel: channel, isRepeat: false, hidActiveOverride: nil, at: timestamp)
            }
        }

        let released = KeyCodeMapper.releasedModifiers(flagsRaw: flagsRaw, activeModifiers: activeModifierKeyCodes)
        for staleCode in released {
            activeModifierKeyCodes.remove(staleCode)
            if let descriptor = KeyCodeMapper.map(keyCode: staleCode) {
                processKeyEvent(descriptor: descriptor, isDown: false, channel: channel, isRepeat: false, hidActiveOverride: nil, at: timestamp)
            }
        }
    }

    private func processKeyEvent(
        descriptor: KeyDescriptor,
        isDown: Bool,
        channel: InputChannel,
        isRepeat: Bool,
        hidActiveOverride: Bool?,
        at timestamp: TimeInterval
    ) {
        let effectiveHIDActive = hidActiveOverride ?? isHIDActive
        let transition: KeyTransition
        if isDown {
            transition = keyDeduplicator.processKeyDown(
                descriptor,
                channel: channel,
                isRepeat: isRepeat,
                isHIDActive: effectiveHIDActive,
                at: timestamp
            )
        } else {
            transition = keyDeduplicator.processKeyUp(
                descriptor,
                channel: channel,
                isHIDActive: effectiveHIDActive,
                at: timestamp
            )
        }

        switch transition {
        case .none:
            break
        case .keyDown(let emitted):
            markActive(at: timestamp)
            onKeyDown?(emitted)
        case .keyUp(let emitted):
            onKeyUp?(emitted)
        }
    }

    private func updateOptionState(flagsRaw: UInt64) {
        let optionMask: UInt64 = 0x00080000 // CGEventFlags.maskAlternate
        updateOptionState(held: (flagsRaw & optionMask) != 0)
    }

    private func updateOptionState(held: Bool) {
        if held != lastOptionHeld {
            lastOptionHeld = held
            onOptionModifierChanged?(held)
        }
    }

    private func handleMouseLocationUpdate(cocoaPoint: CGPoint, at timestamp: TimeInterval) {
        if cachedScreenFrames.isEmpty {
            refreshScreenFrames()
        }
        let windowFrame = windowFrameProvider?() ?? CGRect(origin: .zero, size: WindowSizePreset.baseSize)
        let relative = CoordinateNormalizer.normalizeRelativeToPet(
            cursor: cocoaPoint,
            windowFrame: windowFrame,
            screenFrames: cachedScreenFrames,
            primaryScreenFrame: primaryScreenFrame
        )
        if let prev = lastTrackedMouse {
            if abs(relative.nx - prev.nx) >= activityDeadzone || abs(relative.ny - prev.ny) >= activityDeadzone {
                lastTrackedMouse = relative
                markActive(at: timestamp)
            }
        } else {
            lastTrackedMouse = relative
            markActive(at: timestamp)
        }
        onMouseMove?(relative)
    }

    private func markActive(at timestamp: TimeInterval) {
        lastActivityTime = timestamp
        if isIdle {
            isIdle = false
            onIdleStateChanged?(false)
        }
    }

    private func evaluateIdleState(now: TimeInterval) {
        guard !isPaused else { return }
        let nowIdle: Bool
        if let last = lastActivityTime {
            nowIdle = (now - last) >= idleAfterSeconds
        } else {
            nowIdle = false
        }
        if nowIdle != isIdle {
            isIdle = nowIdle
            onIdleStateChanged?(nowIdle)
        }
    }

    // MARK: - Stuck-Key Reconciliation (0.2s cadence)

    private func isKeyPhysicallyDown(webCode: String) -> Bool {
        if webCode == "Fn" {
            return CGEventSource.flagsState(.hidSystemState).contains(.maskSecondaryFn)
                && CGEventSource.flagsState(.combinedSessionState).contains(.maskSecondaryFn)
        }
        if webCode == "CapsLock" {
            return CGEventSource.keyState(.hidSystemState, key: 57)
                && CGEventSource.keyState(.combinedSessionState, key: 57)
        }
        let codes = KeyCodeMapper.cgKeyCodes(forWebCode: webCode)
        guard !codes.isEmpty else { return false }
        return codes.contains { code in
            CGEventSource.keyState(.hidSystemState, key: CGKeyCode(code))
                && CGEventSource.keyState(.combinedSessionState, key: CGKeyCode(code))
        }
    }

    private func reconcileStuckKeys(now: TimeInterval, force: Bool) {
        let minHold: TimeInterval = force ? 0.05 : 0.20
        let stale = keyDeduplicator.reconcileStuckKeys(
            now: now,
            minHoldDuration: minHold,
            isPhysicallyDown: { [weak self] code in
                self?.isKeyPhysicallyDown(webCode: code) ?? false
            }
        )
        guard !stale.isEmpty else { return }
        for descriptor in stale {
            for cgCode in KeyCodeMapper.cgKeyCodes(forWebCode: descriptor.code) {
                activeModifierKeyCodes.remove(cgCode)
            }
            onKeyUp?(descriptor)
        }
    }

    private func releaseAllActiveKeys() {
        activeModifierKeyCodes.removeAll()
        let released = keyDeduplicator.resetAll()
        for descriptor in released {
            onKeyUp?(descriptor)
        }
        updateOptionState(held: false)
    }

    // MARK: - Screen Lock / Sleep Pause & Wake Recovery

    private func setPaused(_ paused: Bool) {
        guard isPaused != paused else { return }
        isPaused = paused
        if paused {
            releaseAllActiveKeys()
            stopHID()
            stopEventTap()
            onPauseStateChanged?(true)
        } else {
            refreshScreenFrames()
            resetThrottle()
            refreshPermissionsAndEngines(notifyAlways: false)
            onPauseStateChanged?(false)
        }
    }

    private func refreshScreenFrames() {
        cachedScreenFrames = NSScreen.screens.map(\.frame)
        primaryScreenFrame = NSScreen.main?.frame
            ?? cachedScreenFrames.first
            ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
        // NSScreen.screens[0] is always the display defining Quartz (0,0) global coordinate space.
        primaryScreenZeroHeight = cachedScreenFrames.first?.height ?? primaryScreenFrame.height
    }

    private func installSystemObservers() {
        screenObserver = NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.refreshScreenFrames()
        }

        let wsCenter = NSWorkspace.shared.notificationCenter
        let pauseBindings: [(NSNotification.Name, PowerLifecycleEvent)] = [
            (NSWorkspace.willSleepNotification, .systemAsleep),
            (NSWorkspace.screensDidSleepNotification, .screenAsleep),
            (NSWorkspace.sessionDidResignActiveNotification, .sessionResigned)
        ]
        for (name, lifecycleEvent) in pauseBindings {
            let obs = wsCenter.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                self?.onPowerLifecycleEvent?(lifecycleEvent)
                self?.setPaused(true)
            }
            workspaceObservers.append(obs)
        }

        let wakeBindings: [(NSNotification.Name, PowerLifecycleEvent)] = [
            (NSWorkspace.didWakeNotification, .systemAwake),
            (NSWorkspace.screensDidWakeNotification, .screenAwake),
            (NSWorkspace.sessionDidBecomeActiveNotification, .sessionBecameActive)
        ]
        for (name, lifecycleEvent) in wakeBindings {
            let obs = wsCenter.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                self?.onPowerLifecycleEvent?(lifecycleEvent)
                self?.setPaused(false)
            }
            workspaceObservers.append(obs)
        }

        let reconcileNames: [NSNotification.Name] = [
            NSWorkspace.didActivateApplicationNotification,
            NSWorkspace.activeSpaceDidChangeNotification
        ]
        for name in reconcileNames {
            let obs = wsCenter.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
                self?.reconcileStuckKeys(now: ProcessInfo.processInfo.systemUptime, force: true)
            }
            workspaceObservers.append(obs)
        }

        // Distributed notifications for macOS Screen Lock / Unlock (0 FPS on lock, resume on unlock)
        let distCenter = DistributedNotificationCenter.default()
        let lockObs = distCenter.addObserver(
            forName: NSNotification.Name("com.apple.screenIsLocked"),
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.onPowerLifecycleEvent?(.screenLocked)
            self?.setPaused(true)
        }
        let unlockObs = distCenter.addObserver(
            forName: NSNotification.Name("com.apple.screenIsUnlocked"),
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.onPowerLifecycleEvent?(.screenUnlocked)
            self?.setPaused(false)
        }
        distributedObservers.append(contentsOf: [lockObs, unlockObs])
    }
}
