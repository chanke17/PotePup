import Foundation
import CoreGraphics

/// Typed wrapper around `UserDefaults` using the `PotePup.*` namespace.
public final class PreferencesStore {
    public static let shared = PreferencesStore()

    private let defaults: UserDefaults
    private var cachedScale: CGFloat?
    private var cachedWindowOrigin: CGPoint?
    private var hasCachedWindowOrigin: Bool = false
    private var scaleDebouncer = ScalePersistenceDebouncer()
    private var scalePersistTimer: Timer?

    /// Total number of actual `UserDefaults` writes performed for scale persistence
    /// (verified `== 0` during continuous 1.5s slider drags and `== 1` after 250ms debounce flush).
    public private(set) var scaleDiskWriteCount: Int = 0

    public var hasPendingScalePersistence: Bool {
        scaleDebouncer.hasPendingWrite
    }

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    deinit {
        scalePersistTimer?.invalidate()
        scalePersistTimer = nil
    }

    public func resetScaleDiskWriteCount() {
        scaleDiskWriteCount = 0
    }

    public var breed: Breed {
        get {
            guard let raw = defaults.string(forKey: PotePupDefaultsKey.breed),
                  let parsed = Breed(rawValue: raw) else {
                return .golden
            }
            return parsed
        }
        set {
            defaults.set(newValue.rawValue, forKey: PotePupDefaultsKey.breed)
        }
    }

    /// Persisted active breed identifier: may be a built-in `Breed.rawValue` or an installed custom skin `id`.
    public var activeBreedID: String {
        get {
            guard let raw = defaults.string(forKey: PotePupDefaultsKey.breed)?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !raw.isEmpty else {
                return Breed.golden.rawValue
            }
            return raw
        }
        set {
            let trimmed = newValue.trimmingCharacters(in: .whitespacesAndNewlines)
            defaults.set(trimmed.isEmpty ? Breed.golden.rawValue : trimmed, forKey: PotePupDefaultsKey.breed)
        }
    }

    public var scale: CGFloat {
        get {
            if let cached = cachedScale {
                return cached
            }
            let resolved: CGFloat
            if defaults.object(forKey: PotePupDefaultsKey.scale) != nil {
                let raw = defaults.double(forKey: PotePupDefaultsKey.scale)
                resolved = WindowSizePreset.clampSliderScale(CGFloat(raw))
            } else if let presetRaw = defaults.string(forKey: PotePupDefaultsKey.windowSizePreset),
                      let preset = WindowSizePreset(rawValue: presetRaw) {
                resolved = preset.scale
            } else {
                resolved = WindowSizePreset.medium.scale
            }
            cachedScale = resolved
            return resolved
        }
        set {
            let clamped = WindowSizePreset.clampSliderScale(newValue)
            cachedScale = clamped
            scalePersistTimer?.invalidate()
            scalePersistTimer = nil
            scaleDebouncer.cancelPending()
            writeScaleToDefaults(clamped, visibleOrigin: nil)
        }
    }

    /// Updates the live in-memory scale (and optional visible origin) immediately with ZERO
    /// synchronous disk I/O, deferring `UserDefaults` persistence by `delay` (default `250ms`).
    public func setScaleDebounced(
        _ newScale: CGFloat,
        visibleOrigin: CGPoint? = nil,
        delay: TimeInterval = ScalePersistenceDebouncer.defaultDelay
    ) {
        let clamped = WindowSizePreset.clampSliderScale(newScale)
        cachedScale = clamped
        if let visibleOrigin {
            cachedWindowOrigin = visibleOrigin
            hasCachedWindowOrigin = true
        }

        let effectiveDelay = max(0.0, delay)
        if scaleDebouncer.delay != effectiveDelay {
            scaleDebouncer = ScalePersistenceDebouncer(delay: effectiveDelay)
        }
        let now = ProcessInfo.processInfo.systemUptime
        _ = scaleDebouncer.schedule(scale: clamped, visibleOrigin: visibleOrigin, at: now)

        scalePersistTimer?.invalidate()
        let timer = Timer(timeInterval: effectiveDelay, repeats: false) { [weak self] _ in
            self?.flushPendingScalePersistence()
        }
        timer.tolerance = min(0.025, effectiveDelay * 0.1)
        RunLoop.main.add(timer, forMode: .common)
        scalePersistTimer = timer
    }

    /// Immediately flushes any pending debounced `(scale, visibleOrigin)` write to `UserDefaults`.
    /// Call on Preferences window close or `applicationWillTerminate`.
    @discardableResult
    public func flushPendingScalePersistence() -> Bool {
        scalePersistTimer?.invalidate()
        scalePersistTimer = nil
        guard let pending = scaleDebouncer.flushNow() else {
            return false
        }
        writeScaleToDefaults(pending.scale, visibleOrigin: pending.visibleOrigin)
        return true
    }

    private func writeScaleToDefaults(_ clampedScale: CGFloat, visibleOrigin: CGPoint?) {
        defaults.set(Double(clampedScale), forKey: PotePupDefaultsKey.scale)
        defaults.set(WindowSizePreset.nearest(toScale: clampedScale).rawValue, forKey: PotePupDefaultsKey.windowSizePreset)
        if let point = visibleOrigin {
            defaults.set(Double(point.x), forKey: PotePupDefaultsKey.windowOriginX)
            defaults.set(Double(point.y), forKey: PotePupDefaultsKey.windowOriginY)
        }
        scaleDiskWriteCount += 1
    }

    public var windowSizePreset: WindowSizePreset {
        get { WindowSizePreset.nearest(toScale: scale) }
        set { scale = newValue.scale }
    }

    public var savedWindowOrigin: CGPoint? {
        get {
            if hasCachedWindowOrigin {
                return cachedWindowOrigin
            }
            guard defaults.object(forKey: PotePupDefaultsKey.windowOriginX) != nil,
                  defaults.object(forKey: PotePupDefaultsKey.windowOriginY) != nil else {
                hasCachedWindowOrigin = true
                cachedWindowOrigin = nil
                return nil
            }
            let pt = CGPoint(
                x: defaults.double(forKey: PotePupDefaultsKey.windowOriginX),
                y: defaults.double(forKey: PotePupDefaultsKey.windowOriginY)
            )
            cachedWindowOrigin = pt
            hasCachedWindowOrigin = true
            return pt
        }
        set {
            cachedWindowOrigin = newValue
            hasCachedWindowOrigin = true
            if let point = newValue {
                defaults.set(Double(point.x), forKey: PotePupDefaultsKey.windowOriginX)
                defaults.set(Double(point.y), forKey: PotePupDefaultsKey.windowOriginY)
            } else {
                defaults.removeObject(forKey: PotePupDefaultsKey.windowOriginX)
                defaults.removeObject(forKey: PotePupDefaultsKey.windowOriginY)
            }
        }
    }

    public var clickThrough: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.clickThrough) as? Bool ?? false }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.clickThrough) }
    }

    public var showBubbles: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.showBubbles) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.showBubbles) }
    }

    public var idleAutoPant: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.idleAutoPant) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.idleAutoPant) }
    }

    public var showPeripherals: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.showPeripherals) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.showPeripherals) }
    }

    public var soundEnabled: Bool {
        get { soundProfile != .off }
        set {
            defaults.set(newValue, forKey: PotePupDefaultsKey.soundEnabled)
            if newValue && soundProfile == .off {
                soundProfile = .soft
            } else if !newValue {
                soundProfile = .off
            }
        }
    }

    public var soundProfile: MechSoundProfile {
        get {
            if let raw = defaults.string(forKey: PotePupDefaultsKey.soundProfile),
               let parsed = MechSoundProfile(rawValue: raw) {
                return parsed
            }
            if defaults.object(forKey: PotePupDefaultsKey.soundEnabled) as? Bool == true {
                return .soft
            }
            return .off
        }
        set {
            defaults.set(newValue.rawValue, forKey: PotePupDefaultsKey.soundProfile)
            defaults.set(newValue != .off, forKey: PotePupDefaultsKey.soundEnabled)
        }
    }

    public var soundVolume: Double {
        get {
            guard defaults.object(forKey: PotePupDefaultsKey.soundVolume) != nil else { return 0.65 }
            return min(1.0, max(0.0, defaults.double(forKey: PotePupDefaultsKey.soundVolume)))
        }
        set {
            defaults.set(min(1.0, max(0.0, newValue)), forKey: PotePupDefaultsKey.soundVolume)
        }
    }

    public var mouseClickBubbles: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.mouseClickBubbles) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.mouseClickBubbles) }
    }

    public var horizontalFlip: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.horizontalFlip) as? Bool ?? false }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.horizontalFlip) }
    }

    public var stickerOutline: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.stickerOutline) as? Bool ?? false }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.stickerOutline) }
    }

    public var greenScreen: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.greenScreen) as? Bool ?? false }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.greenScreen) }
    }

    public var kbTheme: KeyboardTheme {
        get {
            guard let raw = defaults.string(forKey: PotePupDefaultsKey.kbTheme),
                  let parsed = KeyboardTheme(rawValue: raw) else {
                return .cream
            }
            return parsed
        }
        set { defaults.set(newValue.rawValue, forKey: PotePupDefaultsKey.kbTheme) }
    }

    /// Persisted active keyboard theme identifier: may be a built-in `KeyboardTheme.rawValue` or a custom `.potepup-kb` `id`.
    public var activeKbThemeID: String {
        get {
            guard let raw = defaults.string(forKey: PotePupDefaultsKey.kbTheme)?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !raw.isEmpty else {
                return KeyboardTheme.cream.rawValue
            }
            return raw
        }
        set {
            let trimmed = newValue.trimmingCharacters(in: .whitespacesAndNewlines)
            defaults.set(trimmed.isEmpty ? KeyboardTheme.cream.rawValue : trimmed, forKey: PotePupDefaultsKey.kbTheme)
        }
    }

    public var rgbMode: RgbBacklightMode {
        get {
            guard let raw = defaults.string(forKey: PotePupDefaultsKey.rgbMode),
                  let parsed = RgbBacklightMode(rawValue: raw) else {
                return .off
            }
            return parsed
        }
        set { defaults.set(newValue.rawValue, forKey: PotePupDefaultsKey.rgbMode) }
    }

    public var accessory: PetAccessory {
        get {
            guard let raw = defaults.string(forKey: PotePupDefaultsKey.accessory),
                  let parsed = PetAccessory(rawValue: raw) else {
                return .none
            }
            return parsed
        }
        set { defaults.set(newValue.rawValue, forKey: PotePupDefaultsKey.accessory) }
    }

    public var enableHeadPat: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.enableHeadPat) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.enableHeadPat) }
    }

    public var enableLiftReaction: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.enableLiftReaction) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.enableLiftReaction) }
    }

    public var enableIdleNap: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.enableIdleNap) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.enableIdleNap) }
    }

    public var enableFastTypingMood: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.enableFastTypingMood) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.enableFastTypingMood) }
    }

    public var dynamicKeyLayout: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.dynamicKeyLayout) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.dynamicKeyLayout) }
    }

    public var autoCheckUpdates: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.autoCheckUpdates) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.autoCheckUpdates) }
    }

    public var autoHeadphonesOnMusic: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.autoHeadphonesOnMusic) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.autoHeadphonesOnMusic) }
    }

    public var launchAtLoginPreference: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.launchAtLogin) as? Bool ?? false }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.launchAtLogin) }
    }

    public var hasPromptedAccessibility: Bool {
        get { defaults.bool(forKey: PotePupDefaultsKey.hasPromptedAccessibility) }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.hasPromptedAccessibility) }
    }

    /// Floating pet window opacity (`0.30...1.00`, default `1.00`).
    public var windowOpacity: Double {
        get {
            guard defaults.object(forKey: PotePupDefaultsKey.windowOpacity) != nil else { return 1.0 }
            return min(1.0, max(0.30, defaults.double(forKey: PotePupDefaultsKey.windowOpacity)))
        }
        set {
            defaults.set(min(1.0, max(0.30, newValue)), forKey: PotePupDefaultsKey.windowOpacity)
        }
    }

    /// Enables interactive desktop frisbee throwing (default `true`).
    public var frisbeeEnabled: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.frisbeeEnabled) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.frisbeeEnabled) }
    }

    /// Keeps the floating pet window pinned above standard app windows (default `true`).
    public var alwaysOnTop: Bool {
        get { defaults.object(forKey: PotePupDefaultsKey.alwaysOnTop) as? Bool ?? true }
        set { defaults.set(newValue, forKey: PotePupDefaultsKey.alwaysOnTop) }
    }

    /// Studio / OBS capture backdrop preset persisted under `PotePup.BackdropMode`.
    public var backdropMode: ObsBackdropMode {
        get {
            if let raw = defaults.string(forKey: PotePupDefaultsKey.backdropMode),
               let parsed = ObsBackdropMode(rawValue: raw) {
                return parsed
            }
            return greenScreen ? .greenScreen : .transparent
        }
        set {
            defaults.set(newValue.rawValue, forKey: PotePupDefaultsKey.backdropMode)
            defaults.set(newValue == .greenScreen, forKey: PotePupDefaultsKey.greenScreen)
        }
    }

    /// Resets user-facing preferences back to factory defaults without removing installed custom packs.
    public func resetToDefaults() {
        scalePersistTimer?.invalidate()
        scalePersistTimer = nil
        scaleDebouncer.cancelPending()
        cachedScale = nil
        cachedWindowOrigin = nil
        hasCachedWindowOrigin = false

        let keys: [String] = [
            PotePupDefaultsKey.breed,
            PotePupDefaultsKey.windowSizePreset,
            PotePupDefaultsKey.scale,
            PotePupDefaultsKey.windowOriginX,
            PotePupDefaultsKey.windowOriginY,
            PotePupDefaultsKey.clickThrough,
            PotePupDefaultsKey.showBubbles,
            PotePupDefaultsKey.idleAutoPant,
            PotePupDefaultsKey.showPeripherals,
            PotePupDefaultsKey.soundEnabled,
            PotePupDefaultsKey.soundProfile,
            PotePupDefaultsKey.soundVolume,
            PotePupDefaultsKey.mouseClickBubbles,
            PotePupDefaultsKey.horizontalFlip,
            PotePupDefaultsKey.stickerOutline,
            PotePupDefaultsKey.greenScreen,
            PotePupDefaultsKey.kbTheme,
            PotePupDefaultsKey.rgbMode,
            PotePupDefaultsKey.accessory,
            PotePupDefaultsKey.enableHeadPat,
            PotePupDefaultsKey.enableLiftReaction,
            PotePupDefaultsKey.enableIdleNap,
            PotePupDefaultsKey.enableFastTypingMood,
            PotePupDefaultsKey.dynamicKeyLayout,
            PotePupDefaultsKey.autoHeadphonesOnMusic,
            PotePupDefaultsKey.windowOpacity,
            PotePupDefaultsKey.frisbeeEnabled,
            PotePupDefaultsKey.alwaysOnTop,
            PotePupDefaultsKey.backdropMode
        ]
        for key in keys {
            defaults.removeObject(forKey: key)
        }
    }
}
