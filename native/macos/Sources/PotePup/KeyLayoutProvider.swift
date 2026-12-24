import Foundation
import Carbon.HIToolbox
import PotePupCore

/// Thread-safe macOS keyboard-layout provider backed by Carbon `TISCopyCurrentKeyboardLayoutInputSource`
/// and `UCKeyTranslate`.
///
/// Design invariants:
/// - All Carbon Text Input Source (`TIS*`) queries run strictly on the main thread (HIToolbox requirement).
/// - Copies `kTISPropertyUnicodeKeyLayoutData` into an immutable `Data` snapshot guarded by `NSLock`
///   so background HID/EventTap callbacks translate keycodes in nanoseconds with zero blocking and zero
///   dangling `CFData`/`UCKeyboardLayout` pointers.
/// - Subscribes to `kTISNotifySelectedKeyboardInputSourceChanged` to refresh immediately when the user
///   switches keyboard layouts (Dvorak, Colemak, AZERTY, QWERTZ, Russian, IME, etc.).
final class KeyLayoutProvider: KeyLayoutResolving {
    private struct CachedLayout {
        let layoutID: String
        let layoutData: Data
        let keyboardType: UInt32
    }

    private let lock = NSLock()
    private var cachedLayout: CachedLayout?
    private var _isEnabled: Bool
    private var inputSourceObserver: NSObjectProtocol?

    var onLayoutChanged: ((String) -> Void)?

    /// Controls whether dynamic OS keyboard-layout translation is active.
    /// When `false`, `translate(virtualKeyCode:)` returns `nil` so callers fall back to static `KeyCodeMapper`.
    var isEnabled: Bool {
        get {
            lock.lock()
            defer { lock.unlock() }
            return _isEnabled
        }
        set {
            lock.lock()
            _isEnabled = newValue
            lock.unlock()
        }
    }

    var currentLayoutIdentifier: String {
        lock.lock()
        defer { lock.unlock() }
        return cachedLayout?.layoutID ?? "unknown"
    }

    init(isEnabled: Bool = true) {
        self._isEnabled = isEnabled
    }

    deinit {
        stop()
    }

    /// Starts observing keyboard input source changes and immediately populates the layout cache.
    func start() {
        stop()
        refreshCurrentLayout()

        let notificationName = Notification.Name(kTISNotifySelectedKeyboardInputSourceChanged as String)
        inputSourceObserver = DistributedNotificationCenter.default().addObserver(
            forName: notificationName,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.refreshCurrentLayout()
        }
    }

    /// Stops observing keyboard input source notifications.
    func stop() {
        if let observer = inputSourceObserver {
            DistributedNotificationCenter.default().removeObserver(observer)
            inputSourceObserver = nil
        }
    }

    /// Invalidates the cached layout and schedules an immediate main-thread refresh.
    func invalidateAndRefresh() {
        lock.lock()
        cachedLayout = nil
        lock.unlock()
        refreshCurrentLayout()
    }

    /// Refreshes the cached `UCKeyboardLayout` bytes on the main thread.
    func refreshCurrentLayout() {
        let work = { [weak self] in
            guard let self else { return }
            let snapshot = Self.captureCurrentLayoutSnapshotOnMainThread()
            self.lock.lock()
            let previousID = self.cachedLayout?.layoutID
            self.cachedLayout = snapshot
            self.lock.unlock()

            if let newID = snapshot?.layoutID, newID != previousID {
                self.onLayoutChanged?(newID)
            }
        }

        if Thread.isMainThread {
            work()
        } else {
            DispatchQueue.main.async(execute: work)
        }
    }

    /// Thread-safe, non-blocking translation from macOS virtual `CGKeyCode` to display character.
    func translate(virtualKeyCode: UInt16) -> String? {
        lock.lock()
        let enabled = _isEnabled
        let snapshot = cachedLayout
        lock.unlock()

        guard enabled, let snapshot else { return nil }
        return KeyLayoutTranslator.translate(
            virtualKeyCode: virtualKeyCode,
            layoutData: snapshot.layoutData,
            keyboardType: snapshot.keyboardType
        )
    }

    /// Convenience helper resolving a `KeyDescriptor` (preserving canonical `code` and functional badges).
    func resolve(_ descriptor: KeyDescriptor, nativeKeyCode: UInt16? = nil) -> KeyDescriptor {
        KeyLayoutTranslator.resolveDescriptor(
            for: descriptor,
            nativeKeyCode: nativeKeyCode,
            resolver: self
        )
    }

    // MARK: - Main-Thread Carbon TIS Extraction

    private static func captureCurrentLayoutSnapshotOnMainThread() -> CachedLayout? {
        // Priority chain handles both direct layouts (Dvorak/Colemak/AZERTY/Russian)
        // and IME input sources (Chinese/Japanese/Korean) whose layout data lives on the underlying layout source.
        let candidates: [TISInputSource?] = [
            TISCopyCurrentKeyboardLayoutInputSource()?.takeRetainedValue(),
            TISCopyCurrentKeyboardInputSource()?.takeRetainedValue(),
            TISCopyCurrentASCIICapableKeyboardLayoutInputSource()?.takeRetainedValue()
        ]

        let keyboardType = UInt32(LMGetKbdType())
        for candidate in candidates {
            guard let source = candidate else { continue }
            guard let rawLayoutPtr = TISGetInputSourceProperty(source, kTISPropertyUnicodeKeyLayoutData) else {
                continue
            }
            let cfData = Unmanaged<CFData>.fromOpaque(rawLayoutPtr).takeUnretainedValue()
            let length = CFDataGetLength(cfData)
            guard length > 0, let bytePtr = CFDataGetBytePtr(cfData) else {
                continue
            }
            let copiedData = Data(bytes: bytePtr, count: length)

            var layoutID = "unknown"
            if let rawIDPtr = TISGetInputSourceProperty(source, kTISPropertyInputSourceID) {
                layoutID = Unmanaged<CFString>.fromOpaque(rawIDPtr).takeUnretainedValue() as String
            }

            return CachedLayout(
                layoutID: layoutID,
                layoutData: copiedData,
                keyboardType: keyboardType
            )
        }
        return nil
    }
}
