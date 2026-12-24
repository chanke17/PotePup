import Foundation
#if canImport(Carbon)
import Carbon.HIToolbox
#endif

/// Protocol implemented by a live platform keyboard-layout resolver (e.g. `KeyLayoutProvider`
/// backed by Carbon `TISCopyCurrentKeyboardLayoutInputSource` + `UCKeyTranslate`).
public protocol KeyLayoutResolving {
    /// Stable identifier of the currently active keyboard layout (for diagnostics / cache invalidation).
    var currentLayoutIdentifier: String { get }

    /// Translates a macOS virtual `CGKeyCode` (`UInt16`) into the unshifted display character
    /// for the active keyboard layout, returning `nil` if unavailable.
    func translate(virtualKeyCode: UInt16) -> String?
}

/// Mouse-click floating bubble descriptor emitted when mouse-click bubbles are enabled.
public struct MouseClickBubbleEvent: Equatable, Hashable, Sendable {
    public let button: WebMouseButton
    public let label: String
    public let timestamp: TimeInterval

    public init(button: WebMouseButton, label: String, timestamp: TimeInterval) {
        self.button = button
        self.label = label
        self.timestamp = timestamp
    }
}

/// Pure policy controlling mouse-click bubble passthrough & localized badge formatting.
public struct MouseClickBubblePolicy: Equatable, Sendable {
    public static let defaultsKey = "PotePup.ShowMouseBubbles"

    /// Master switch for floating bubbles (`PreferencesStore.showBubbles`).
    public var showBubbles: Bool
    /// Independent toggle for mouse-click bubbles (`LMB` / `RMB` / `MMB`).
    public var showMouseClickBubbles: Bool
    /// Optional micro-bounce suppression interval (in seconds). `0` emits every click immediately.
    public var minRepeatInterval: TimeInterval
    /// Whether to show compact ASCII badges (`LMB`/`RMB`/`MMB`) or localized labels (`左键`/`LMB`/`ЛКМ`).
    public var useLocalizedLabels: Bool

    private var lastEmittedTimeByButton: [WebMouseButton: TimeInterval] = [:]

    public init(
        showBubbles: Bool = true,
        showMouseClickBubbles: Bool = true,
        minRepeatInterval: TimeInterval = 0.04,
        useLocalizedLabels: Bool = false
    ) {
        self.showBubbles = showBubbles
        self.showMouseClickBubbles = showMouseClickBubbles
        self.minRepeatInterval = max(0, minRepeatInterval)
        self.useLocalizedLabels = useLocalizedLabels
    }

    /// Returns the display badge string for a mouse button, or `nil` when mouse bubbles are suppressed.
    public func badgeLabel(
        for button: WebMouseButton,
        language: ResolvedLanguage = .en
    ) -> String? {
        guard showBubbles && showMouseClickBubbles else { return nil }
        if useLocalizedLabels {
            switch button {
            case .left:
                return LocalizationManager.string(.mouseLeft, language: language)
            case .right:
                return LocalizationManager.string(.mouseRight, language: language)
            case .middle:
                return LocalizationManager.string(.mouseMiddle, language: language)
            }
        }
        switch button {
        case .left: return "LMB"
        case .right: return "RMB"
        case .middle: return "MMB"
        }
    }

    /// Evaluates a mouse-down click at `timestamp` and returns a `MouseClickBubbleEvent` if it should display.
    public mutating func evaluateClick(
        button: WebMouseButton,
        at timestamp: TimeInterval,
        language: ResolvedLanguage = .en
    ) -> MouseClickBubbleEvent? {
        guard let label = badgeLabel(for: button, language: language) else {
            return nil
        }
        if minRepeatInterval > 0,
           let last = lastEmittedTimeByButton[button],
           timestamp >= last,
           (timestamp - last) < minRepeatInterval {
            return nil
        }
        lastEmittedTimeByButton[button] = timestamp
        return MouseClickBubbleEvent(button: button, label: label, timestamp: timestamp)
    }

    public mutating func reset() {
        lastEmittedTimeByButton.removeAll()
    }
}

/// Pure-Swift dynamic keyboard layout translator & label normalizer.
///
/// Adapts macOS virtual keycodes via Carbon `UCKeyTranslate` for ordinary printable keys
/// (Dvorak, Colemak, AZERTY, QWERTZ, Cyrillic ЙЦУКЕН, etc.) while preserving standard
/// compact badges for functional/modifier/navigation keys (`Space`, `Enter`, `Shift`, `Esc`,
/// `Cmd`, arrows, F-keys, numpad) and falling back safely to `KeyCodeMapper` on any error.
public enum KeyLayoutTranslator {
    /// Web `KeyboardEvent.code` values eligible for dynamic layout badge translation.
    /// Strictly limited to main-block printable letters, top-row digits, and punctuation keys.
    public static let translatableWebCodes: Set<String> = [
        // Letters A-Z
        "KeyA", "KeyB", "KeyC", "KeyD", "KeyE", "KeyF", "KeyG", "KeyH", "KeyI", "KeyJ",
        "KeyK", "KeyL", "KeyM", "KeyN", "KeyO", "KeyP", "KeyQ", "KeyR", "KeyS", "KeyT",
        "KeyU", "KeyV", "KeyW", "KeyX", "KeyY", "KeyZ",
        // Top-row digits (e.g. AZERTY maps Digit1 -> "&", Digit2 -> "É")
        "Digit0", "Digit1", "Digit2", "Digit3", "Digit4",
        "Digit5", "Digit6", "Digit7", "Digit8", "Digit9",
        // Main-block punctuation & ISO section key
        "Minus", "Equal", "BracketLeft", "BracketRight", "Backslash",
        "Semicolon", "Quote", "Backquote", "Comma", "Period", "Slash",
        "IntlBackslash"
    ]

    /// Returns `true` iff `code` represents a main-block printable key whose displayed keycap
    /// badge should follow the user's active OS keyboard layout.
    public static func isTranslatableWebCode(_ code: String) -> Bool {
        translatableWebCodes.contains(code)
    }

    /// Returns `true` iff `descriptor` should be dynamically translated by keyboard layout.
    public static func isTranslatablePrintableKey(_ descriptor: KeyDescriptor) -> Bool {
        isTranslatableWebCode(descriptor.code)
    }

    /// Normalizes a raw translated keycap string for compact bubble display:
    /// - Trims whitespace/newlines
    /// - Rejects empty strings, control characters, replacement chars (`U+FFFD`), or oversized output
    /// - Uppercases letters cleanly for consistent keycap badge aesthetics
    public static func normalizeTranslatedLabel(_ raw: String?) -> String? {
        guard let raw else { return nil }
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }

        for scalar in trimmed.unicodeScalars {
            if CharacterSet.controlCharacters.contains(scalar) {
                return nil
            }
            if scalar.value == 0xFFFD || scalar.value == 0x7F {
                return nil
            }
            // Reject private-use area (macOS function-key sentinels 0xF700...0xF8FF)
            if scalar.value >= 0xE000 && scalar.value <= 0xF8FF {
                return nil
            }
        }

        let uppercased = trimmed.uppercased()
        guard uppercased.count <= 4 else { return nil }
        return uppercased
    }

    /// Resolves a `KeyDescriptor` using a custom translation closure, preserving canonical `code`
    /// (for physical paw zone & keyboard highlight) while updating `label` for printable keys.
    /// Falls back cleanly to `descriptor` if non-printable or translation fails.
    public static func resolveDescriptor(
        for descriptor: KeyDescriptor,
        nativeKeyCode: UInt16? = nil,
        translate: (UInt16) -> String?
    ) -> KeyDescriptor {
        guard isTranslatablePrintableKey(descriptor) else {
            return descriptor
        }
        guard let cgKeyCode = nativeKeyCode ?? KeyCodeMapper.cgKeyCodes(forWebCode: descriptor.code).first else {
            return descriptor
        }
        guard let translated = normalizeTranslatedLabel(translate(cgKeyCode)) else {
            return descriptor
        }
        if translated == descriptor.label {
            return descriptor
        }
        return KeyDescriptor(code: descriptor.code, label: translated)
    }

    /// Convenience overload using an optional `KeyLayoutResolving` provider.
    public static func resolveDescriptor(
        for descriptor: KeyDescriptor,
        nativeKeyCode: UInt16? = nil,
        resolver: KeyLayoutResolving?
    ) -> KeyDescriptor {
        guard let resolver else { return descriptor }
        return resolveDescriptor(for: descriptor, nativeKeyCode: nativeKeyCode) { keyCode in
            resolver.translate(virtualKeyCode: keyCode)
        }
    }

    /// Maps a USB HID `(usagePage, usage)` pair through `KeyCodeMapper` and applies layout translation.
    public static func mapAndResolve(
        hidUsagePage: UInt32,
        usage: UInt32,
        resolver: KeyLayoutResolving?
    ) -> KeyDescriptor? {
        guard let base = KeyCodeMapper.map(hidUsagePage: hidUsagePage, usage: usage) else {
            return nil
        }
        return resolveDescriptor(for: base, nativeKeyCode: nil, resolver: resolver)
    }

    /// Maps a macOS virtual `CGKeyCode` through `KeyCodeMapper` and applies layout translation.
    public static func mapAndResolve(
        keyCode: UInt16,
        resolver: KeyLayoutResolving?
    ) -> KeyDescriptor? {
        guard let base = KeyCodeMapper.map(keyCode: keyCode) else {
            return nil
        }
        return resolveDescriptor(for: base, nativeKeyCode: keyCode, resolver: resolver)
    }

    #if canImport(Carbon)
    /// Pure, thread-safe Carbon `UCKeyTranslate` wrapper operating on an immutable `Data` copy of
    /// `kTISPropertyUnicodeKeyLayoutData`. Validates header format before invoking `UCKeyTranslate`
    /// so corrupt or truncated buffers never crash.
    public static func translate(
        virtualKeyCode: UInt16,
        layoutData: Data,
        keyboardType: UInt32
    ) -> String? {
        guard layoutData.count >= MemoryLayout<UCKeyboardLayout>.size else {
            return nil
        }

        return layoutData.withUnsafeBytes { rawBuffer -> String? in
            guard let baseAddress = rawBuffer.baseAddress else { return nil }
            let layout = baseAddress.assumingMemoryBound(to: UCKeyboardLayout.self)
            // Validate UCKeyboardLayout header magic (kUCKeyLayoutHeaderFormat = 0x1002)
            guard layout.pointee.keyLayoutHeaderFormat == UInt16(kUCKeyLayoutHeaderFormat),
                  layout.pointee.keyboardTypeCount > 0 else {
                return nil
            }

            var deadKeyState: UInt32 = 0
            var actualLength: Int = 0
            var chars = [UniChar](repeating: 0, count: 8)
            let status = UCKeyTranslate(
                layout,
                virtualKeyCode,
                UInt16(kUCKeyActionDisplay),
                0,
                keyboardType,
                OptionBits(1 << kUCKeyTranslateNoDeadKeysBit),
                &deadKeyState,
                chars.count,
                &actualLength,
                &chars
            )
            guard status == noErr, actualLength > 0 else {
                return nil
            }
            let decoded = String(decoding: chars.prefix(actualLength), as: UTF16.self)
            return normalizeTranslatedLabel(decoded)
        }
    }
    #endif
}
