import Foundation

/// Logical keyboard zone used to dispatch left/right paw animations without inspecting text content.
public enum KeyZone: String, Equatable, Hashable, Sendable {
    case left
    case right
    case space
}

/// Mapped Web `KeyboardEvent.code` and human-readable keycap label.
public struct KeyDescriptor: Equatable, Hashable, Sendable {
    public let code: String
    public let label: String

    public init(code: String, label: String) {
        self.code = code
        self.label = label
    }

    public var zone: KeyZone {
        KeyCodeMapper.zone(forWebCode: code)
    }
}

/// Pure physical-key mapper from:
/// 1. USB HID Usage Page (`0x07` Keyboard/Keypad & Apple vendor `0xFF:0x03` Fn) — primary hardware channel
/// 2. macOS virtual `CGKeyCode` (`UInt16`) — CGEventTap / NSEvent fallback channel
/// to Web standard `KeyboardEvent.code` and static keycap labels.
///
/// Privacy invariant: maps ONLY physical hardware usage IDs / virtual keycodes,
/// never inspecting IME composition text or typed characters.
public enum KeyCodeMapper {
    public static let hidPageKeyboardOrKeypad: UInt32 = 0x07
    public static let hidPageAppleVendorTopCase: UInt32 = 0xFF
    public static let hidUsageAppleTopCaseFn: UInt32 = 0x03

    /// Maps a USB HID `(usagePage, usage)` pair to a Web `KeyDescriptor`.
    public static func map(hidUsagePage: UInt32, usage: UInt32) -> KeyDescriptor? {
        if hidUsagePage == hidPageKeyboardOrKeypad {
            return map(hidUsage: usage)
        }
        if hidUsagePage == hidPageAppleVendorTopCase && usage == hidUsageAppleTopCaseFn {
            return KeyDescriptor(code: "Fn", label: "Fn")
        }
        return nil
    }

    /// Complete USB HID Usage Page `0x07` (`kHIDPage_KeyboardOrKeypad`) lookup table.
    /// Explicitly rejects pseudo-error usages `0x00...0x03` (NoEvent, ErrorRollOver, POSTFail, ErrorUndefined).
    public static func map(hidUsage: UInt32) -> KeyDescriptor? {
        guard hidUsage >= 0x04 else { return nil }
        switch hidUsage {
        // Letters A-Z (0x04 - 0x1D)
        case 0x04: return KeyDescriptor(code: "KeyA", label: "A")
        case 0x05: return KeyDescriptor(code: "KeyB", label: "B")
        case 0x06: return KeyDescriptor(code: "KeyC", label: "C")
        case 0x07: return KeyDescriptor(code: "KeyD", label: "D")
        case 0x08: return KeyDescriptor(code: "KeyE", label: "E")
        case 0x09: return KeyDescriptor(code: "KeyF", label: "F")
        case 0x0A: return KeyDescriptor(code: "KeyG", label: "G")
        case 0x0B: return KeyDescriptor(code: "KeyH", label: "H")
        case 0x0C: return KeyDescriptor(code: "KeyI", label: "I")
        case 0x0D: return KeyDescriptor(code: "KeyJ", label: "J")
        case 0x0E: return KeyDescriptor(code: "KeyK", label: "K")
        case 0x0F: return KeyDescriptor(code: "KeyL", label: "L")
        case 0x10: return KeyDescriptor(code: "KeyM", label: "M")
        case 0x11: return KeyDescriptor(code: "KeyN", label: "N")
        case 0x12: return KeyDescriptor(code: "KeyO", label: "O")
        case 0x13: return KeyDescriptor(code: "KeyP", label: "P")
        case 0x14: return KeyDescriptor(code: "KeyQ", label: "Q")
        case 0x15: return KeyDescriptor(code: "KeyR", label: "R")
        case 0x16: return KeyDescriptor(code: "KeyS", label: "S")
        case 0x17: return KeyDescriptor(code: "KeyT", label: "T")
        case 0x18: return KeyDescriptor(code: "KeyU", label: "U")
        case 0x19: return KeyDescriptor(code: "KeyV", label: "V")
        case 0x1A: return KeyDescriptor(code: "KeyW", label: "W")
        case 0x1B: return KeyDescriptor(code: "KeyX", label: "X")
        case 0x1C: return KeyDescriptor(code: "KeyY", label: "Y")
        case 0x1D: return KeyDescriptor(code: "KeyZ", label: "Z")

        // Top-row Digits 1-9, 0 (0x1E - 0x27)
        case 0x1E: return KeyDescriptor(code: "Digit1", label: "1")
        case 0x1F: return KeyDescriptor(code: "Digit2", label: "2")
        case 0x20: return KeyDescriptor(code: "Digit3", label: "3")
        case 0x21: return KeyDescriptor(code: "Digit4", label: "4")
        case 0x22: return KeyDescriptor(code: "Digit5", label: "5")
        case 0x23: return KeyDescriptor(code: "Digit6", label: "6")
        case 0x24: return KeyDescriptor(code: "Digit7", label: "7")
        case 0x25: return KeyDescriptor(code: "Digit8", label: "8")
        case 0x26: return KeyDescriptor(code: "Digit9", label: "9")
        case 0x27: return KeyDescriptor(code: "Digit0", label: "0")

        // Control & Whitespace (0x28 - 0x2C)
        case 0x28: return KeyDescriptor(code: "Enter", label: "↵")
        case 0x29: return KeyDescriptor(code: "Escape", label: "ESC")
        case 0x2A: return KeyDescriptor(code: "Backspace", label: "⌫")
        case 0x2B: return KeyDescriptor(code: "Tab", label: "⇥")
        case 0x2C: return KeyDescriptor(code: "Space", label: "␣")

        // Punctuation & Symbols (0x2D - 0x39)
        case 0x2D: return KeyDescriptor(code: "Minus", label: "-")
        case 0x2E: return KeyDescriptor(code: "Equal", label: "=")
        case 0x2F: return KeyDescriptor(code: "BracketLeft", label: "[")
        case 0x30: return KeyDescriptor(code: "BracketRight", label: "]")
        case 0x31, 0x32: return KeyDescriptor(code: "Backslash", label: "\\")
        case 0x33: return KeyDescriptor(code: "Semicolon", label: ";")
        case 0x34: return KeyDescriptor(code: "Quote", label: "'")
        case 0x35: return KeyDescriptor(code: "Backquote", label: "`")
        case 0x36: return KeyDescriptor(code: "Comma", label: ",")
        case 0x37: return KeyDescriptor(code: "Period", label: ".")
        case 0x38: return KeyDescriptor(code: "Slash", label: "/")
        case 0x39: return KeyDescriptor(code: "CapsLock", label: "⇪")

        // Function Keys F1-F12 (0x3A - 0x45)
        case 0x3A: return KeyDescriptor(code: "F1", label: "F1")
        case 0x3B: return KeyDescriptor(code: "F2", label: "F2")
        case 0x3C: return KeyDescriptor(code: "F3", label: "F3")
        case 0x3D: return KeyDescriptor(code: "F4", label: "F4")
        case 0x3E: return KeyDescriptor(code: "F5", label: "F5")
        case 0x3F: return KeyDescriptor(code: "F6", label: "F6")
        case 0x40: return KeyDescriptor(code: "F7", label: "F7")
        case 0x41: return KeyDescriptor(code: "F8", label: "F8")
        case 0x42: return KeyDescriptor(code: "F9", label: "F9")
        case 0x43: return KeyDescriptor(code: "F10", label: "F10")
        case 0x44: return KeyDescriptor(code: "F11", label: "F11")
        case 0x45: return KeyDescriptor(code: "F12", label: "F12")

        // System, Editing & Navigation (0x46 - 0x52)
        case 0x46: return KeyDescriptor(code: "PrintScreen", label: "PrtSc")
        case 0x47: return KeyDescriptor(code: "ScrollLock", label: "ScrLk")
        case 0x48: return KeyDescriptor(code: "Pause", label: "Pause")
        case 0x49: return KeyDescriptor(code: "Insert", label: "Ins")
        case 0x4A: return KeyDescriptor(code: "Home", label: "↖")
        case 0x4B: return KeyDescriptor(code: "PageUp", label: "⇞")
        case 0x4C: return KeyDescriptor(code: "Delete", label: "⌦")
        case 0x4D: return KeyDescriptor(code: "End", label: "↘")
        case 0x4E: return KeyDescriptor(code: "PageDown", label: "⇟")
        case 0x4F: return KeyDescriptor(code: "ArrowRight", label: "→")
        case 0x50: return KeyDescriptor(code: "ArrowLeft", label: "←")
        case 0x51: return KeyDescriptor(code: "ArrowDown", label: "↓")
        case 0x52: return KeyDescriptor(code: "ArrowUp", label: "↑")

        // Numpad (0x53 - 0x67)
        case 0x53: return KeyDescriptor(code: "NumLock", label: "Num")
        case 0x54: return KeyDescriptor(code: "NumpadDivide", label: "/")
        case 0x55: return KeyDescriptor(code: "NumpadMultiply", label: "*")
        case 0x56: return KeyDescriptor(code: "NumpadSubtract", label: "-")
        case 0x57: return KeyDescriptor(code: "NumpadAdd", label: "+")
        case 0x58: return KeyDescriptor(code: "NumpadEnter", label: "↵")
        case 0x59: return KeyDescriptor(code: "Numpad1", label: "1")
        case 0x5A: return KeyDescriptor(code: "Numpad2", label: "2")
        case 0x5B: return KeyDescriptor(code: "Numpad3", label: "3")
        case 0x5C: return KeyDescriptor(code: "Numpad4", label: "4")
        case 0x5D: return KeyDescriptor(code: "Numpad5", label: "5")
        case 0x5E: return KeyDescriptor(code: "Numpad6", label: "6")
        case 0x5F: return KeyDescriptor(code: "Numpad7", label: "7")
        case 0x60: return KeyDescriptor(code: "Numpad8", label: "8")
        case 0x61: return KeyDescriptor(code: "Numpad9", label: "9")
        case 0x62: return KeyDescriptor(code: "Numpad0", label: "0")
        case 0x63: return KeyDescriptor(code: "NumpadDecimal", label: ".")
        case 0x64: return KeyDescriptor(code: "IntlBackslash", label: "§")
        case 0x65: return KeyDescriptor(code: "ContextMenu", label: "Menu")
        case 0x67: return KeyDescriptor(code: "NumpadEqual", label: "=")

        // Extended Function Keys F13-F20 (0x68 - 0x6F)
        case 0x68: return KeyDescriptor(code: "F13", label: "F13")
        case 0x69: return KeyDescriptor(code: "F14", label: "F14")
        case 0x6A: return KeyDescriptor(code: "F15", label: "F15")
        case 0x6B: return KeyDescriptor(code: "F16", label: "F16")
        case 0x6C: return KeyDescriptor(code: "F17", label: "F17")
        case 0x6D: return KeyDescriptor(code: "F18", label: "F18")
        case 0x6E: return KeyDescriptor(code: "F19", label: "F19")
        case 0x6F: return KeyDescriptor(code: "F20", label: "F20")

        // Left & Right Modifiers (0xE0 - 0xE7)
        case 0xE0: return KeyDescriptor(code: "ControlLeft", label: "⌃")
        case 0xE1: return KeyDescriptor(code: "ShiftLeft", label: "⇧")
        case 0xE2: return KeyDescriptor(code: "AltLeft", label: "⌥")
        case 0xE3: return KeyDescriptor(code: "MetaLeft", label: "⌘")
        case 0xE4: return KeyDescriptor(code: "ControlRight", label: "⌃")
        case 0xE5: return KeyDescriptor(code: "ShiftRight", label: "⇧")
        case 0xE6: return KeyDescriptor(code: "AltRight", label: "⌥")
        case 0xE7: return KeyDescriptor(code: "MetaRight", label: "⌘")

        default:
            return nil
        }
    }

    /// Complete macOS ANSI/ISO virtual keycode lookup table.
    public static func map(keyCode: UInt16) -> KeyDescriptor? {
        switch keyCode {
        // Letters (ANSI layout virtual keycodes)
        case 0: return KeyDescriptor(code: "KeyA", label: "A")
        case 1: return KeyDescriptor(code: "KeyS", label: "S")
        case 2: return KeyDescriptor(code: "KeyD", label: "D")
        case 3: return KeyDescriptor(code: "KeyF", label: "F")
        case 4: return KeyDescriptor(code: "KeyH", label: "H")
        case 5: return KeyDescriptor(code: "KeyG", label: "G")
        case 6: return KeyDescriptor(code: "KeyZ", label: "Z")
        case 7: return KeyDescriptor(code: "KeyX", label: "X")
        case 8: return KeyDescriptor(code: "KeyC", label: "C")
        case 9: return KeyDescriptor(code: "KeyV", label: "V")
        case 11: return KeyDescriptor(code: "KeyB", label: "B")
        case 12: return KeyDescriptor(code: "KeyQ", label: "Q")
        case 13: return KeyDescriptor(code: "KeyW", label: "W")
        case 14: return KeyDescriptor(code: "KeyE", label: "E")
        case 15: return KeyDescriptor(code: "KeyR", label: "R")
        case 16: return KeyDescriptor(code: "KeyY", label: "Y")
        case 17: return KeyDescriptor(code: "KeyT", label: "T")
        case 31: return KeyDescriptor(code: "KeyO", label: "O")
        case 32: return KeyDescriptor(code: "KeyU", label: "U")
        case 34: return KeyDescriptor(code: "KeyI", label: "I")
        case 35: return KeyDescriptor(code: "KeyP", label: "P")
        case 37: return KeyDescriptor(code: "KeyL", label: "L")
        case 38: return KeyDescriptor(code: "KeyJ", label: "J")
        case 40: return KeyDescriptor(code: "KeyK", label: "K")
        case 45: return KeyDescriptor(code: "KeyN", label: "N")
        case 46: return KeyDescriptor(code: "KeyM", label: "M")

        // Top-row Digits
        case 18: return KeyDescriptor(code: "Digit1", label: "1")
        case 19: return KeyDescriptor(code: "Digit2", label: "2")
        case 20: return KeyDescriptor(code: "Digit3", label: "3")
        case 21: return KeyDescriptor(code: "Digit4", label: "4")
        case 23: return KeyDescriptor(code: "Digit5", label: "5")
        case 22: return KeyDescriptor(code: "Digit6", label: "6")
        case 26: return KeyDescriptor(code: "Digit7", label: "7")
        case 28: return KeyDescriptor(code: "Digit8", label: "8")
        case 25: return KeyDescriptor(code: "Digit9", label: "9")
        case 29: return KeyDescriptor(code: "Digit0", label: "0")

        // Punctuation & Symbols
        case 10: return KeyDescriptor(code: "IntlBackslash", label: "§")
        case 24: return KeyDescriptor(code: "Equal", label: "=")
        case 27: return KeyDescriptor(code: "Minus", label: "-")
        case 30: return KeyDescriptor(code: "BracketRight", label: "]")
        case 33: return KeyDescriptor(code: "BracketLeft", label: "[")
        case 39: return KeyDescriptor(code: "Quote", label: "'")
        case 41: return KeyDescriptor(code: "Semicolon", label: ";")
        case 42: return KeyDescriptor(code: "Backslash", label: "\\")
        case 43: return KeyDescriptor(code: "Comma", label: ",")
        case 44: return KeyDescriptor(code: "Slash", label: "/")
        case 47: return KeyDescriptor(code: "Period", label: ".")
        case 50: return KeyDescriptor(code: "Backquote", label: "`")

        // Whitespace, Editing & Control
        case 36: return KeyDescriptor(code: "Enter", label: "↵")
        case 48: return KeyDescriptor(code: "Tab", label: "⇥")
        case 49: return KeyDescriptor(code: "Space", label: "␣")
        case 51: return KeyDescriptor(code: "Backspace", label: "⌫")
        case 53: return KeyDescriptor(code: "Escape", label: "ESC")
        case 117: return KeyDescriptor(code: "Delete", label: "⌦")

        // Modifiers
        case 54: return KeyDescriptor(code: "MetaRight", label: "⌘")
        case 55: return KeyDescriptor(code: "MetaLeft", label: "⌘")
        case 56: return KeyDescriptor(code: "ShiftLeft", label: "⇧")
        case 57: return KeyDescriptor(code: "CapsLock", label: "⇪")
        case 58: return KeyDescriptor(code: "AltLeft", label: "⌥")
        case 59: return KeyDescriptor(code: "ControlLeft", label: "⌃")
        case 60: return KeyDescriptor(code: "ShiftRight", label: "⇧")
        case 61: return KeyDescriptor(code: "AltRight", label: "⌥")
        case 62: return KeyDescriptor(code: "ControlRight", label: "⌃")
        case 63: return KeyDescriptor(code: "Fn", label: "Fn")

        // Navigation & Arrows
        case 115: return KeyDescriptor(code: "Home", label: "↖")
        case 116: return KeyDescriptor(code: "PageUp", label: "⇞")
        case 119: return KeyDescriptor(code: "End", label: "↘")
        case 121: return KeyDescriptor(code: "PageDown", label: "⇟")
        case 123: return KeyDescriptor(code: "ArrowLeft", label: "←")
        case 124: return KeyDescriptor(code: "ArrowRight", label: "→")
        case 125: return KeyDescriptor(code: "ArrowDown", label: "↓")
        case 126: return KeyDescriptor(code: "ArrowUp", label: "↑")

        // Function Keys (F1 - F20)
        case 122: return KeyDescriptor(code: "F1", label: "F1")
        case 120: return KeyDescriptor(code: "F2", label: "F2")
        case 99: return KeyDescriptor(code: "F3", label: "F3")
        case 118: return KeyDescriptor(code: "F4", label: "F4")
        case 96: return KeyDescriptor(code: "F5", label: "F5")
        case 97: return KeyDescriptor(code: "F6", label: "F6")
        case 98: return KeyDescriptor(code: "F7", label: "F7")
        case 100: return KeyDescriptor(code: "F8", label: "F8")
        case 101: return KeyDescriptor(code: "F9", label: "F9")
        case 109: return KeyDescriptor(code: "F10", label: "F10")
        case 103: return KeyDescriptor(code: "F11", label: "F11")
        case 111: return KeyDescriptor(code: "F12", label: "F12")
        case 105: return KeyDescriptor(code: "F13", label: "F13")
        case 107: return KeyDescriptor(code: "F14", label: "F14")
        case 113: return KeyDescriptor(code: "F15", label: "F15")
        case 106: return KeyDescriptor(code: "F16", label: "F16")
        case 64: return KeyDescriptor(code: "F17", label: "F17")
        case 79: return KeyDescriptor(code: "F18", label: "F18")
        case 80: return KeyDescriptor(code: "F19", label: "F19")
        case 90: return KeyDescriptor(code: "F20", label: "F20")

        // Numpad
        case 65: return KeyDescriptor(code: "NumpadDecimal", label: ".")
        case 67: return KeyDescriptor(code: "NumpadMultiply", label: "*")
        case 69: return KeyDescriptor(code: "NumpadAdd", label: "+")
        case 71: return KeyDescriptor(code: "NumLock", label: "Num")
        case 75: return KeyDescriptor(code: "NumpadDivide", label: "/")
        case 76: return KeyDescriptor(code: "NumpadEnter", label: "↵")
        case 78: return KeyDescriptor(code: "NumpadSubtract", label: "-")
        case 81: return KeyDescriptor(code: "NumpadEqual", label: "=")
        case 82: return KeyDescriptor(code: "Numpad0", label: "0")
        case 83: return KeyDescriptor(code: "Numpad1", label: "1")
        case 84: return KeyDescriptor(code: "Numpad2", label: "2")
        case 85: return KeyDescriptor(code: "Numpad3", label: "3")
        case 86: return KeyDescriptor(code: "Numpad4", label: "4")
        case 87: return KeyDescriptor(code: "Numpad5", label: "5")
        case 88: return KeyDescriptor(code: "Numpad6", label: "6")
        case 89: return KeyDescriptor(code: "Numpad7", label: "7")
        case 91: return KeyDescriptor(code: "Numpad8", label: "8")
        case 92: return KeyDescriptor(code: "Numpad9", label: "9")

        default:
            return nil
        }
    }

    private static let webCodeToCGKeyCodes: [String: [UInt16]] = {
        var map: [String: [UInt16]] = [:]
        for raw: UInt16 in 0..<128 {
            if let desc = KeyCodeMapper.map(keyCode: raw) {
                map[desc.code, default: []].append(raw)
            }
        }
        return map
    }()

    /// Reverse lookup from canonical Web `KeyboardEvent.code` to macOS virtual `CGKeyCode`s
    /// for stuck-key physical state reconciliation.
    public static func cgKeyCodes(forWebCode code: String) -> [UInt16] {
        webCodeToCGKeyCodes[code] ?? []
    }

    private static let leftZoneCodes: Set<String> = [
        "Escape", "Backquote", "IntlBackslash",
        "Digit1", "Digit2", "Digit3", "Digit4", "Digit5",
        "Tab", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT",
        "CapsLock", "KeyA", "KeyS", "KeyD", "KeyF", "KeyG",
        "ShiftLeft", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB",
        "ControlLeft", "AltLeft", "MetaLeft", "Fn",
        "F1", "F2", "F3", "F4", "F5"
    ]

    /// Maps a Web `KeyboardEvent.code` to its physical paw zone (`left` / `right` / `space`).
    public static func zone(forWebCode code: String) -> KeyZone {
        if code == "Space" { return .space }
        return leftZoneCodes.contains(code) ? .left : .right
    }

    // Standard CGEventFlags bitmasks (device-independent + Apple NX device-dependent side bits)
    private static let maskAlphaShift: UInt64 = 0x00010000
    private static let maskShift: UInt64      = 0x00020000
    private static let maskControl: UInt64    = 0x00040000
    private static let maskAlternate: UInt64  = 0x00080000
    private static let maskCommand: UInt64    = 0x00100000
    private static let maskSecondaryFn: UInt64 = 0x00800000

    /// Determines whether a modifier keyCode is currently pressed given raw `CGEventFlags.rawValue`.
    /// Supports left/right modifier disambiguation via Apple NX device-dependent modifier bits.
    public static func isModifierDown(keyCode: UInt16, flagsRaw: UInt64) -> Bool? {
        switch keyCode {
        case 56: // ShiftLeft
            guard (flagsRaw & maskShift) != 0 else { return false }
            return (flagsRaw & 0x0006) != 0 ? (flagsRaw & 0x0002) != 0 : true
        case 60: // ShiftRight
            guard (flagsRaw & maskShift) != 0 else { return false }
            return (flagsRaw & 0x0006) != 0 ? (flagsRaw & 0x0004) != 0 : true
        case 59: // ControlLeft
            guard (flagsRaw & maskControl) != 0 else { return false }
            return (flagsRaw & 0x2001) != 0 ? (flagsRaw & 0x0001) != 0 : true
        case 62: // ControlRight
            guard (flagsRaw & maskControl) != 0 else { return false }
            return (flagsRaw & 0x2001) != 0 ? (flagsRaw & 0x2000) != 0 : true
        case 58: // AltLeft
            guard (flagsRaw & maskAlternate) != 0 else { return false }
            return (flagsRaw & 0x0060) != 0 ? (flagsRaw & 0x0020) != 0 : true
        case 61: // AltRight
            guard (flagsRaw & maskAlternate) != 0 else { return false }
            return (flagsRaw & 0x0060) != 0 ? (flagsRaw & 0x0040) != 0 : true
        case 55: // MetaLeft
            guard (flagsRaw & maskCommand) != 0 else { return false }
            return (flagsRaw & 0x0018) != 0 ? (flagsRaw & 0x0008) != 0 : true
        case 54: // MetaRight
            guard (flagsRaw & maskCommand) != 0 else { return false }
            return (flagsRaw & 0x0018) != 0 ? (flagsRaw & 0x0010) != 0 : true
        case 57: // CapsLock
            return (flagsRaw & maskAlphaShift) != 0
        case 63: // Fn
            return (flagsRaw & maskSecondaryFn) != 0
        default:
            return nil
        }
    }

    /// Returns modifier key codes in `activeModifiers` that are no longer held according to `flagsRaw`.
    public static func releasedModifiers(flagsRaw: UInt64, activeModifiers: Set<UInt16>) -> [UInt16] {
        var released: [UInt16] = []
        for code in activeModifiers {
            if let down = isModifierDown(keyCode: code, flagsRaw: flagsRaw), !down {
                released.append(code)
            }
        }
        return released
    }
}
