import Foundation
import CoreGraphics

/// Supported original dog breeds for PotePup (`docs/v1-original-breeds-native-spec.md`).
public enum Breed: String, CaseIterable, Codable, Equatable, Sendable {
    case golden = "golden"
    case samoyed = "samoyed"
    case husky = "husky"
    case malamute = "malamute"
    case jackRussell = "jack_russell"
    case shepherd = "shepherd"

    public var displayName: String {
        switch self {
        case .golden: return "金毛"
        case .samoyed: return "萨摩耶"
        case .husky: return "哈士奇"
        case .malamute: return "阿拉斯加"
        case .jackRussell: return "杰克罗素梗"
        case .shepherd: return "德牧"
        }
    }

    public var englishName: String {
        switch self {
        case .golden: return "Golden"
        case .samoyed: return "Samoyed"
        case .husky: return "Husky"
        case .malamute: return "Malamute"
        case .jackRussell: return "Jack Russell"
        case .shepherd: return "German Shepherd"
        }
    }

    public var sizeLabel: String {
        switch self {
        case .golden, .samoyed, .husky: return "中型"
        case .malamute, .shepherd: return "大型"
        case .jackRussell: return "小型"
        }
    }

    public var traitLabel: String {
        switch self {
        case .golden: return "暖心垂耳 · 温柔治愈"
        case .samoyed: return "蓬松云团 · 微笑天使"
        case .husky: return "三火立耳 · 机灵俏皮"
        case .malamute: return "桃心面具 · 憨厚大熊"
        case .jackRussell: return "白棕折耳 · 机敏元气"
        case .shepherd: return "铁包金立耳 · 忠诚敏锐"
        }
    }
}

/// Default enlarged glossy-eye scale finalized on main `app/renderer/`.
public enum PotePupRendererDefaults {
    public static let eyeScale: Double = 1.28
}

/// Window size & logical zoom presets strictly locked to the 540:472 stage ratio
/// (100% = 360 × 315 pt, zoom range 50% ~ 150%, fixed max-envelope canvas = 540 × 472 pt @ 150%).
public enum WindowSizePreset: String, CaseIterable, Equatable, Sendable {
    case small = "small"
    case medium = "medium"
    case large = "large"
    case extraLarge = "extraLarge"

    public static let logicalCanvasSize = CGSize(width: 540, height: 472)
    public static let baseSize = CGSize(width: 360, height: 315)
    public static let stageAspectRatio: CGFloat = logicalCanvasSize.height / logicalCanvasSize.width
    public static let minScale: CGFloat = 0.50
    public static let maxScale: CGFloat = 1.50
    /// Extended interactive slider range (`50%–180%`) exposed in the macOS Preferences window.
    public static let sliderMaxScale: CGFloat = 1.80
    /// Fixed host panel & WKWebView envelope scale (`1.5×`, `540 × 472 pt`) for zero-IOSurface-reallocation GPU scaling.
    public static let envelopeScale: CGFloat = maxScale
    /// Fixed host panel & WKWebView envelope size (`540 × 472 pt`).
    public static var envelopeSize: CGSize {
        windowSize(forScale: envelopeScale)
    }

    public var scale: CGFloat {
        switch self {
        case .small: return 0.75
        case .medium: return 1.00
        case .large: return 1.25
        case .extraLarge: return 1.50
        }
    }

    public var displayName: String {
        switch self {
        case .small: return "小 · 75%"
        case .medium: return "中 · 100%"
        case .large: return "大 · 125%"
        case .extraLarge: return "特大 · 150%"
        }
    }

    public var windowSize: CGSize {
        Self.windowSize(forScale: scale)
    }

    public static func clampScale(_ scale: CGFloat) -> CGFloat {
        min(maxScale, max(minScale, scale))
    }

    public static func clampSliderScale(_ scale: CGFloat) -> CGFloat {
        min(sliderMaxScale, max(minScale, scale))
    }

    /// Visual GPU scale ratio (`currentScale / envelopeScale`, strictly in `(0, 1.0]`) applied inside the fixed `1.5×` canvas.
    public static func visualRatio(
        forScale scale: CGFloat,
        maxScale: CGFloat = envelopeScale
    ) -> CGFloat {
        let safeMax = max(0.01, maxScale)
        let clamped = clampScale(scale)
        return min(1.0, max(0.01, clamped / safeMax))
    }

    /// Visible rendered desktop-pet dimensions inside the fixed `envelopeSize` at `scale`.
    public static func visiblePetSize(
        forScale scale: CGFloat,
        envelopeSize: CGSize = envelopeSize,
        maxScale: CGFloat = envelopeScale
    ) -> CGSize {
        let ratio = visualRatio(forScale: scale, maxScale: maxScale)
        return CGSize(
            width: envelopeSize.width * ratio,
            height: envelopeSize.height * ratio
        )
    }

    public static func windowSize(forScale scale: CGFloat) -> CGSize {
        let clamped = clampScale(scale)
        let width = (baseSize.width * clamped).rounded()
        let height = (width * stageAspectRatio).rounded()
        return CGSize(width: width, height: height)
    }

    public static func nearest(toScale scale: CGFloat) -> WindowSizePreset {
        allCases.min(by: { abs($0.scale - scale) < abs($1.scale - scale) }) ?? .medium
    }
}

/// Canonical UserDefaults keys persisted under the `PotePup.*` namespace.
public enum PotePupDefaultsKey {
    public static let breed = "PotePup.Breed"
    public static let windowSizePreset = "PotePup.WindowSizePreset"
    public static let scale = "PotePup.Scale"
    public static let windowOriginX = "PotePup.OriginX"
    public static let windowOriginY = "PotePup.OriginY"
    public static let clickThrough = "PotePup.ClickThrough"
    public static let showBubbles = "PotePup.ShowBubbles"
    public static let idleAutoPant = "PotePup.IdleAutoPant"
    public static let showPeripherals = "PotePup.ShowPeripherals"
    public static let soundEnabled = "PotePup.SoundEnabled"
    public static let soundProfile = "PotePup.SoundProfile"
    public static let soundVolume = "PotePup.SoundVolume"
    public static let mouseClickBubbles = "PotePup.MouseClickBubbles"
    public static let horizontalFlip = "PotePup.HorizontalFlip"
    public static let stickerOutline = "PotePup.StickerOutline"
    public static let greenScreen = "PotePup.GreenScreen"
    public static let kbTheme = "PotePup.KbTheme"
    public static let rgbMode = "PotePup.RgbMode"
    public static let accessory = "PotePup.Accessory"
    public static let enableHeadPat = "PotePup.EnableHeadPat"
    public static let enableLiftReaction = "PotePup.EnableLiftReaction"
    public static let enableIdleNap = "PotePup.EnableIdleNap"
    public static let enableFastTypingMood = "PotePup.EnableFastTypingMood"
    public static let dynamicKeyLayout = "PotePup.DynamicKeyLayout"
    public static let autoCheckUpdates = "PotePup.AutoCheckUpdates"
    public static let autoHeadphonesOnMusic = "PotePup.AutoHeadphonesOnMusic"
    public static let launchAtLogin = "PotePup.LaunchAtLogin"
    public static let hasPromptedAccessibility = "PotePup.HasPromptedAccessibility"
    public static let windowOpacity = "PotePup.WindowOpacity"
    public static let frisbeeEnabled = "PotePup.FrisbeeEnabled"
    public static let alwaysOnTop = "PotePup.AlwaysOnTop"
    public static let backdropMode = "PotePup.BackdropMode"
}

/// Studio / OBS capture backdrop presets for the floating pet overlay.
public enum ObsBackdropMode: String, CaseIterable, Codable, Equatable, Hashable, Sendable {
    case transparent = "transparent"
    case greenScreen = "greenScreen"
    case warmCream = "warmCream"
    case pureWhite = "pureWhite"
}

/// Mechanical keyboard + wireless mouse colorway themes (`app/renderer/js/customization.js`).
public enum KeyboardTheme: String, CaseIterable, Codable, Equatable, Sendable {
    case cream = "cream"
    case espresso = "espresso"
    case sakura = "sakura"
    case mint = "mint"
}

/// Mechanical keyboard switch-plate crevice RGB backlight modes.
public enum RgbBacklightMode: String, CaseIterable, Codable, Equatable, Sendable {
    case off = "off"
    case breathing = "breathing"
    case rainbow = "rainbow"
}

/// Lightweight per-breed dog accessories (`app/renderer/js/customization.js`).
public enum PetAccessory: String, CaseIterable, Codable, Equatable, Sendable {
    case none = "none"
    case sunglasses = "sunglasses"
    case bowtie = "bowtie"
    case collar = "collar"
}

/// WebAudio synthesized mechanical switch sound profiles (`app/renderer/js/audio_mech.js`).
public enum MechSoundProfile: String, CaseIterable, Codable, Equatable, Sendable {
    case off = "off"
    case soft = "soft"
    case red = "red"
    case brown = "brown"
    case blue = "blue"
}

/// Frozen `window.PotePupBridge` mouse button string enum (`'left' | 'right' | 'middle'`).
public enum WebMouseButton: String, Equatable, Sendable {
    case left = "left"
    case right = "right"
    case middle = "middle"

    /// Maps a CoreGraphics mouse event type to `'left' | 'right' | 'middle'`.
    public static func from(cgEventType: CGEventType, buttonNumber: Int64 = 0) -> WebMouseButton? {
        switch cgEventType {
        case .leftMouseDown, .leftMouseUp:
            return .left
        case .rightMouseDown, .rightMouseUp:
            return .right
        case .otherMouseDown, .otherMouseUp:
            _ = buttonNumber
            return .middle
        default:
            return nil
        }
    }
}
