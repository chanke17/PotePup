import Foundation

/// Partial options patch matching the frozen `window.PotePupBridge.setOptions(options)` contract
/// (`docs/v1-original-breeds-native-spec.md` Section 3.2).
public struct BridgeOptionsPatch: Equatable, Sendable {
    public var showBubbles: Bool?
    public var mouseClickBubbles: Bool?
    public var scale: Double?
    public var eyeScale: Double?
    public var clickThrough: Bool?
    public var idleAutoPant: Bool?
    public var showPeripherals: Bool?
    public var soundEnabled: Bool?
    public var soundProfile: String?
    public var soundVolume: Double?
    public var horizontalFlip: Bool?
    public var stickerOutline: Bool?
    public var greenScreen: Bool?
    public var kbTheme: String?
    public var rgbMode: String?
    public var accessory: String?
    public var enableHeadPat: Bool?
    public var enableLiftReaction: Bool?
    public var enableIdleNap: Bool?
    public var enableFastTypingMood: Bool?
    public var reducedMotion: Bool?
    public var paused: Bool?

    public init(
        showBubbles: Bool? = nil,
        mouseClickBubbles: Bool? = nil,
        scale: Double? = nil,
        eyeScale: Double? = nil,
        clickThrough: Bool? = nil,
        idleAutoPant: Bool? = nil,
        showPeripherals: Bool? = nil,
        soundEnabled: Bool? = nil,
        soundProfile: String? = nil,
        soundVolume: Double? = nil,
        horizontalFlip: Bool? = nil,
        stickerOutline: Bool? = nil,
        greenScreen: Bool? = nil,
        kbTheme: String? = nil,
        rgbMode: String? = nil,
        accessory: String? = nil,
        enableHeadPat: Bool? = nil,
        enableLiftReaction: Bool? = nil,
        enableIdleNap: Bool? = nil,
        enableFastTypingMood: Bool? = nil,
        reducedMotion: Bool? = nil,
        paused: Bool? = nil
    ) {
        self.showBubbles = showBubbles
        self.mouseClickBubbles = mouseClickBubbles
        self.scale = scale
        self.eyeScale = eyeScale
        self.clickThrough = clickThrough
        self.idleAutoPant = idleAutoPant
        self.showPeripherals = showPeripherals
        self.soundEnabled = soundEnabled
        self.soundProfile = soundProfile
        self.soundVolume = soundVolume
        self.horizontalFlip = horizontalFlip
        self.stickerOutline = stickerOutline
        self.greenScreen = greenScreen
        self.kbTheme = kbTheme
        self.rgbMode = rgbMode
        self.accessory = accessory
        self.enableHeadPat = enableHeadPat
        self.enableLiftReaction = enableLiftReaction
        self.enableIdleNap = enableIdleNap
        self.enableFastTypingMood = enableFastTypingMood
        self.reducedMotion = reducedMotion
        self.paused = paused
    }
}

/// Complete host snapshot synced to the renderer on `ready` and when host preferences/status change.
public struct HostBridgeState: Equatable, Sendable {
    public let breed: Breed
    public let activeBreedID: String
    public let activeBreedDisplayName: String
    public let showBubbles: Bool
    public let mouseClickBubbles: Bool
    public let scale: Double
    public let eyeScale: Double
    public let clickThrough: Bool
    public let optionDragActive: Bool
    public let idleAutoPant: Bool
    public let showPeripherals: Bool
    public let soundEnabled: Bool
    public let soundProfile: String
    public let soundVolume: Double
    public let horizontalFlip: Bool
    public let stickerOutline: Bool
    public let greenScreen: Bool
    public let kbTheme: String
    public let rgbMode: String
    public let accessory: String
    public let enableHeadPat: Bool
    public let enableLiftReaction: Bool
    public let enableIdleNap: Bool
    public let enableFastTypingMood: Bool
    public let reducedMotion: Bool
    public let paused: Bool
    public let musicPlaying: Bool
    public let accessibilityGranted: Bool
    public let rendererDescription: String

    public init(
        breed: Breed,
        activeBreedID: String? = nil,
        activeBreedDisplayName: String? = nil,
        showBubbles: Bool,
        mouseClickBubbles: Bool = true,
        scale: Double,
        eyeScale: Double = PotePupRendererDefaults.eyeScale,
        clickThrough: Bool,
        optionDragActive: Bool,
        idleAutoPant: Bool,
        showPeripherals: Bool,
        soundEnabled: Bool = false,
        soundProfile: String = MechSoundProfile.off.rawValue,
        soundVolume: Double = 0.65,
        horizontalFlip: Bool = false,
        stickerOutline: Bool = false,
        greenScreen: Bool = false,
        kbTheme: String = KeyboardTheme.cream.rawValue,
        rgbMode: String = RgbBacklightMode.off.rawValue,
        accessory: String = PetAccessory.none.rawValue,
        enableHeadPat: Bool = true,
        enableLiftReaction: Bool = true,
        enableIdleNap: Bool = true,
        enableFastTypingMood: Bool = true,
        reducedMotion: Bool = false,
        paused: Bool = false,
        musicPlaying: Bool = false,
        accessibilityGranted: Bool,
        rendererDescription: String
    ) {
        self.breed = breed
        self.activeBreedID = activeBreedID ?? breed.rawValue
        self.activeBreedDisplayName = activeBreedDisplayName ?? breed.displayName
        self.showBubbles = showBubbles
        self.mouseClickBubbles = mouseClickBubbles
        self.scale = scale
        self.eyeScale = eyeScale
        self.clickThrough = clickThrough
        self.optionDragActive = optionDragActive
        self.idleAutoPant = idleAutoPant
        self.showPeripherals = showPeripherals
        self.soundEnabled = soundEnabled
        self.soundProfile = soundProfile
        self.soundVolume = soundVolume
        self.horizontalFlip = horizontalFlip
        self.stickerOutline = stickerOutline
        self.greenScreen = greenScreen
        self.kbTheme = kbTheme
        self.rgbMode = rgbMode
        self.accessory = accessory
        self.enableHeadPat = enableHeadPat
        self.enableLiftReaction = enableLiftReaction
        self.enableIdleNap = enableIdleNap
        self.enableFastTypingMood = enableFastTypingMood
        self.reducedMotion = reducedMotion
        self.paused = paused
        self.musicPlaying = musicPlaying
        self.accessibilityGranted = accessibilityGranted
        self.rendererDescription = rendererDescription
    }

    public func withScale(_ newScale: Double) -> HostBridgeState {
        HostBridgeState(
            breed: breed,
            activeBreedID: activeBreedID,
            activeBreedDisplayName: activeBreedDisplayName,
            showBubbles: showBubbles,
            mouseClickBubbles: mouseClickBubbles,
            scale: newScale,
            eyeScale: eyeScale,
            clickThrough: clickThrough,
            optionDragActive: optionDragActive,
            idleAutoPant: idleAutoPant,
            showPeripherals: showPeripherals,
            soundEnabled: soundEnabled,
            soundProfile: soundProfile,
            soundVolume: soundVolume,
            horizontalFlip: horizontalFlip,
            stickerOutline: stickerOutline,
            greenScreen: greenScreen,
            kbTheme: kbTheme,
            rgbMode: rgbMode,
            accessory: accessory,
            enableHeadPat: enableHeadPat,
            enableLiftReaction: enableLiftReaction,
            enableIdleNap: enableIdleNap,
            enableFastTypingMood: enableFastTypingMood,
            reducedMotion: reducedMotion,
            paused: paused,
            musicPlaying: musicPlaying,
            accessibilityGranted: accessibilityGranted,
            rendererDescription: rendererDescription
        )
    }

    public func withRendererDescription(_ desc: String) -> HostBridgeState {
        HostBridgeState(
            breed: breed,
            activeBreedID: activeBreedID,
            activeBreedDisplayName: activeBreedDisplayName,
            showBubbles: showBubbles,
            mouseClickBubbles: mouseClickBubbles,
            scale: scale,
            eyeScale: eyeScale,
            clickThrough: clickThrough,
            optionDragActive: optionDragActive,
            idleAutoPant: idleAutoPant,
            showPeripherals: showPeripherals,
            soundEnabled: soundEnabled,
            soundProfile: soundProfile,
            soundVolume: soundVolume,
            horizontalFlip: horizontalFlip,
            stickerOutline: stickerOutline,
            greenScreen: greenScreen,
            kbTheme: kbTheme,
            rgbMode: rgbMode,
            accessory: accessory,
            enableHeadPat: enableHeadPat,
            enableLiftReaction: enableLiftReaction,
            enableIdleNap: enableIdleNap,
            enableFastTypingMood: enableFastTypingMood,
            reducedMotion: reducedMotion,
            paused: paused,
            musicPlaying: musicPlaying,
            accessibilityGranted: accessibilityGranted,
            rendererDescription: desc
        )
    }

    /// Renderer options patch sent to `window.PotePupBridge.setOptions(...)`.
    /// Note: The native macOS panel uses a fixed `1.5×` max-envelope canvas and drives smooth
    /// GPU scaling via `BridgeScriptBuilder.setScale(scale:visualRatio:)`, so `options.scale`
    /// stays `1.0` to avoid double-scaling `#pet-scale-box`, while `eyeScale` stays at `1.28`.
    public var optionsPatch: BridgeOptionsPatch {
        BridgeOptionsPatch(
            showBubbles: showBubbles,
            mouseClickBubbles: mouseClickBubbles,
            scale: 1.0,
            eyeScale: eyeScale,
            clickThrough: clickThrough,
            idleAutoPant: idleAutoPant,
            showPeripherals: showPeripherals,
            soundEnabled: soundEnabled,
            soundProfile: soundProfile,
            soundVolume: soundVolume,
            horizontalFlip: horizontalFlip,
            stickerOutline: stickerOutline,
            greenScreen: greenScreen,
            kbTheme: kbTheme,
            rgbMode: rgbMode,
            accessory: accessory,
            enableHeadPat: enableHeadPat,
            enableLiftReaction: enableLiftReaction,
            enableIdleNap: enableIdleNap,
            enableFastTypingMood: enableFastTypingMood,
            reducedMotion: reducedMotion,
            paused: paused
        )
    }
}

/// Builds safe, properly escaped JavaScript calls against the frozen `window.PotePupBridge` contract.
public enum BridgeScriptBuilder {
    public static func onKeyDown(code: String, label: String?) -> String {
        if let label, !label.isEmpty {
            return "window.PotePupBridge?.onKeyDown?.(\(jsString(code)),\(jsString(label)));"
        }
        return "window.PotePupBridge?.onKeyDown?.(\(jsString(code)));"
    }

    public static func onKeyUp(code: String) -> String {
        "window.PotePupBridge?.onKeyUp?.(\(jsString(code)));"
    }

    public static func onMouseMove(nx: Double, ny: Double) -> String {
        let fx = String(format: "%.4f", nx)
        let fy = String(format: "%.4f", ny)
        return "window.PotePupBridge?.onMouseMove?.(\(fx),\(fy));"
    }

    public static func onMouseDown(button: WebMouseButton) -> String {
        "window.PotePupBridge?.onMouseDown?.(\(jsString(button.rawValue)));"
    }

    public static func onMouseUp(button: WebMouseButton) -> String {
        "window.PotePupBridge?.onMouseUp?.(\(jsString(button.rawValue)));"
    }

    /// Builds a single frame-coalesced JS bridge invocation that is both forward- and backward-compatible:
    /// - Fast path: invokes `b.batchInput({ mouse, events })` when supported by the renderer.
    /// - Fallback path: replays the coalesced mouse coordinate and ordered discrete events against
    ///   the frozen `onMouseMove` / `onKeyDown` / `onKeyUp` / `onMouseDown` / `onMouseUp` contract
    ///   inside the SAME single `evaluateJavaScript` XPC call.
    public static func batchInput(_ batch: InputBatch) -> String {
        guard !batch.isEmpty else { return "" }

        var payloadFields: [String] = []
        var fallbackCalls: [String] = []
        fallbackCalls.reserveCapacity((batch.mouseMove != nil ? 1 : 0) + batch.events.count)

        if let mouse = batch.mouseMove {
            let fx = String(format: "%.4f", mouse.nx)
            let fy = String(format: "%.4f", mouse.ny)
            payloadFields.append("\"mouse\":{\"nx\":\(fx),\"ny\":\(fy)}")
            fallbackCalls.append("b.onMouseMove?.(\(fx),\(fy));")
        }

        if !batch.events.isEmpty {
            var jsonEvents: [String] = []
            jsonEvents.reserveCapacity(batch.events.count)
            for event in batch.events {
                switch event {
                case .keyDown(let code, let label):
                    let codeLit = jsString(code)
                    if let label, !label.isEmpty {
                        let labelLit = jsString(label)
                        jsonEvents.append("{\"t\":\"keyDown\",\"code\":\(codeLit),\"label\":\(labelLit)}")
                        fallbackCalls.append("b.onKeyDown?.(\(codeLit),\(labelLit));")
                    } else {
                        jsonEvents.append("{\"t\":\"keyDown\",\"code\":\(codeLit)}")
                        fallbackCalls.append("b.onKeyDown?.(\(codeLit));")
                    }
                case .keyUp(let code):
                    let codeLit = jsString(code)
                    jsonEvents.append("{\"t\":\"keyUp\",\"code\":\(codeLit)}")
                    fallbackCalls.append("b.onKeyUp?.(\(codeLit));")
                case .mouseDown(let button):
                    let btnLit = jsString(button.rawValue)
                    jsonEvents.append("{\"t\":\"mouseDown\",\"button\":\(btnLit)}")
                    fallbackCalls.append("b.onMouseDown?.(\(btnLit));")
                case .mouseUp(let button):
                    let btnLit = jsString(button.rawValue)
                    jsonEvents.append("{\"t\":\"mouseUp\",\"button\":\(btnLit)}")
                    fallbackCalls.append("b.onMouseUp?.(\(btnLit));")
                }
            }
            payloadFields.append("\"events\":[\(jsonEvents.joined(separator: ","))]")
        } else {
            payloadFields.append("\"events\":[]")
        }

        let payload = "{\(payloadFields.joined(separator: ","))}"
        let fallback = fallbackCalls.joined()
        return "(function(b){if(!b)return;if(b.batchInput){b.batchInput(\(payload));}else{\(fallback)}})(window.PotePupBridge);"
    }

    public static func setBreed(_ breed: Breed) -> String {
        setBreed(id: breed.rawValue)
    }

    public static func setBreed(id: String) -> String {
        "window.PotePupBridge?.setBreed?.(\(jsString(id)));"
    }

    public static func registerCustomSkin(bundleJSON: String) -> String {
        "window.PotePupBridge?.registerCustomSkin?.(\(jsString(bundleJSON)));"
    }

    public static func removeCustomSkin(id: String) -> String {
        "window.PotePupBridge?.removeCustomSkin?.(\(jsString(id)));"
    }

    public static func registerCustomKbTheme(bundleJSON: String) -> String {
        "window.PotePupBridge?.registerCustomKbTheme?.(\(jsString(bundleJSON)));"
    }

    public static func removeCustomKbTheme(id: String) -> String {
        "window.PotePupBridge?.removeCustomKbTheme?.(\(jsString(id)));"
    }

    public static func setMusicPlaying(_ playing: Bool) -> String {
        "window.PotePupBridge?.setMusicPlaying?.(\(playing ? "true" : "false"));"
    }

    /// Invokes `window.PotePupBridge?.setArenaLayout?.({ active, arenaWidth, arenaHeight, deskX, deskY, visualRatio })`
    /// using optional chaining so older renderers remain 100% error-free.
    public static func setArenaLayout(_ layout: FrisbeeArenaLayout) -> String {
        let activeStr = layout.active ? "true" : "false"
        let widthStr = String(format: "%.2f", max(1.0, layout.arenaWidth))
        let heightStr = String(format: "%.2f", max(1.0, layout.arenaHeight))
        let deskXStr = String(format: "%.2f", layout.deskX)
        let deskYStr = String(format: "%.2f", layout.deskY)
        let ratioStr = String(format: "%.5f", min(1.0, max(0.1, layout.visualRatio)))
        return "window.PotePupBridge?.setArenaLayout?.({\"active\":\(activeStr),\"arenaWidth\":\(widthStr),\"arenaHeight\":\(heightStr),\"deskX\":\(deskXStr),\"deskY\":\(deskYStr),\"visualRatio\":\(ratioStr)});"
    }

    /// Invokes `window.PotePupBridge?.throwFrisbee?.({ mode, targetX, targetY[, vx, vy] })`
    /// using optional chaining so older renderers remain 100% error-free.
    public static func throwFrisbee(_ target: FrisbeeThrowTarget) -> String {
        var fields: [String] = [
            "\"mode\":\(jsString(target.mode.rawValue))",
            "\"targetX\":\(String(format: "%.2f", target.targetX))",
            "\"targetY\":\(String(format: "%.2f", target.targetY))"
        ]
        if let vx = target.vx, vx.isFinite {
            fields.append("\"vx\":\(String(format: "%.2f", vx))")
        }
        if let vy = target.vy, vy.isFinite {
            fields.append("\"vy\":\(String(format: "%.2f", vy))")
        }
        return "window.PotePupBridge?.throwFrisbee?.({\(fields.joined(separator: ","))});"
    }

    /// Same-frame atomic expand + throw dispatch (`setArenaLayout` immediately followed by `throwFrisbee`).
    public static func expandAndThrowFrisbee(
        layout: FrisbeeArenaLayout,
        target: FrisbeeThrowTarget
    ) -> String {
        setArenaLayout(layout) + throwFrisbee(target)
    }

    /// Same-frame atomic collapse + scale resync (`setArenaLayout(active: false, ...)` + `setScale`).
    public static func collapseFrisbeeArena(
        layout: FrisbeeArenaLayout,
        scale: Double
    ) -> String {
        setArenaLayout(layout) + setScale(scale, visualRatio: layout.visualRatio)
    }

    /// Builds a forward- and backward-compatible GPU scale invocation for the fixed `1.5×` envelope canvas:
    /// - Fast path: invokes `window.PotePupBridge.setScale(scale, ratio)` when provided by the renderer.
    /// - Fallback path: directly applies compositor-only `translate3d(0,0,0) scale3d(r,r,1)` on `#pet-stage`
    ///   (or `#pet-scale-box` / `.stage` / `document.body`) with `transition: none`, guaranteeing zero DOM
    ///   reflow, zero WebGL canvas reallocation, and crisp 1:1 / supersampled Retina rendering.
    public static func setScale(_ scale: Double, visualRatio: Double) -> String {
        let clampedScale = Double(WindowSizePreset.clampScale(CGFloat(scale)))
        let clampedRatio = min(1.0, max(0.1, visualRatio))
        let sStr = String(format: "%.4f", clampedScale)
        let rStr = String(format: "%.5f", clampedRatio)
        return "(function(b){var st=document.getElementById(\"pet-stage\");if(b&&typeof b.setScale===\"function\"){if(st&&st.dataset&&st.dataset.ppFallbackScale===\"1\"){st.style.transform=\"\";delete st.dataset.ppFallbackScale;}b.setScale(\(sStr),\(rStr));return;}var el=st||document.getElementById(\"pet-scale-box\")||document.querySelector(\".stage\")||document.body;if(el){if(el.dataset)el.dataset.ppFallbackScale=\"1\";el.style.transition=\"none\";el.style.transformOrigin=\"center center\";el.style.willChange=\"transform\";el.style.transform=\"translate3d(0,0,0) scale3d(\(rStr),\(rStr),1)\";}})(window.PotePupBridge);"
    }

    /// Pre-paint user script injected at `.atDocumentEnd` to position the GPU scale transform
    /// on the very first painted frame without any `150% -> savedScale` startup jump.
    public static func initialScaleUserScript(scale: Double, visualRatio: Double) -> String {
        setScale(scale, visualRatio: visualRatio)
    }

    public static func setOptions(_ patch: BridgeOptionsPatch) -> String {
        var fields: [String] = []
        if let v = patch.showBubbles { fields.append("\"showBubbles\":\(v ? "true" : "false")") }
        if let v = patch.mouseClickBubbles { fields.append("\"mouseClickBubbles\":\(v ? "true" : "false")") }
        if let v = patch.scale { fields.append("\"scale\":\(String(format: "%.3f", v))") }
        if let v = patch.eyeScale { fields.append("\"eyeScale\":\(String(format: "%.2f", v))") }
        if let v = patch.clickThrough { fields.append("\"clickThrough\":\(v ? "true" : "false")") }
        if let v = patch.idleAutoPant { fields.append("\"idleAutoPant\":\(v ? "true" : "false")") }
        if let v = patch.showPeripherals { fields.append("\"showPeripherals\":\(v ? "true" : "false")") }
        if let v = patch.soundEnabled { fields.append("\"soundEnabled\":\(v ? "true" : "false")") }
        if let v = patch.soundProfile { fields.append("\"soundProfile\":\(jsString(v))") }
        if let v = patch.soundVolume { fields.append("\"soundVolume\":\(String(format: "%.2f", min(1.0, max(0.0, v))))") }
        if let v = patch.horizontalFlip { fields.append("\"horizontalFlip\":\(v ? "true" : "false")") }
        if let v = patch.stickerOutline { fields.append("\"stickerOutline\":\(v ? "true" : "false")") }
        if let v = patch.greenScreen { fields.append("\"greenScreen\":\(v ? "true" : "false")") }
        if let v = patch.kbTheme { fields.append("\"kbTheme\":\(jsString(v))") }
        if let v = patch.rgbMode { fields.append("\"rgbMode\":\(jsString(v))") }
        if let v = patch.accessory { fields.append("\"accessory\":\(jsString(v))") }
        if let v = patch.enableHeadPat { fields.append("\"enableHeadPat\":\(v ? "true" : "false")") }
        if let v = patch.enableLiftReaction { fields.append("\"enableLiftReaction\":\(v ? "true" : "false")") }
        if let v = patch.enableIdleNap { fields.append("\"enableIdleNap\":\(v ? "true" : "false")") }
        if let v = patch.enableFastTypingMood { fields.append("\"enableFastTypingMood\":\(v ? "true" : "false")") }
        if let v = patch.reducedMotion { fields.append("\"reducedMotion\":\(v ? "true" : "false")") }
        if let v = patch.paused { fields.append("\"paused\":\(v ? "true" : "false")") }
        return "window.PotePupBridge?.setOptions?.({\(fields.joined(separator: ","))});"
    }

    public static func setDragging(_ active: Bool, vx: Double = 0, vy: Double = 0) -> String {
        let safeVx = vx.isFinite ? vx : 0
        let safeVy = vy.isFinite ? vy : 0
        let fx = String(format: "%.1f", safeVx)
        let fy = String(format: "%.1f", safeVy)
        return "window.PotePupBridge?.setDragging?.(\(active ? "true" : "false"),\(fx),\(fy));"
    }

    public static func loadStats(_ snapshot: DailyStatsSnapshot) -> String {
        let payload = "{\"dateKey\":\(jsString(snapshot.dayKey)),\"todayKeystrokes\":\(max(0, snapshot.todayKeystrokes)),\"kpm\":\(max(0, snapshot.currentKPM)),\"peakKpm\":\(max(0, snapshot.peakKPMToday)),\"headPats\":\(max(0, snapshot.todayPetCount))}"
        return "window.PotePupBridge?.loadStats?.(\(payload));"
    }

    public static func resetStats() -> String {
        "window.PotePupBridge?.resetStats?.();"
    }

    /// Optional extended telemetry consumed by the built-in fallback page (no-op on production renderer).
    public static func setHostState(_ state: HostBridgeState) -> String {
        let payload = """
        {"breed":\(jsString(state.activeBreedID)),"breedName":\(jsString(state.activeBreedDisplayName)),"showBubbles":\(state.showBubbles ? "true" : "false"),"scale":\(String(format: "%.3f", state.scale)),"clickThrough":\(state.clickThrough ? "true" : "false"),"optionDragActive":\(state.optionDragActive ? "true" : "false"),"idleAutoPant":\(state.idleAutoPant ? "true" : "false"),"showPeripherals":\(state.showPeripherals ? "true" : "false"),"reducedMotion":\(state.reducedMotion ? "true" : "false"),"paused":\(state.paused ? "true" : "false"),"musicPlaying":\(state.musicPlaying ? "true" : "false"),"accessibilityGranted":\(state.accessibilityGranted ? "true" : "false"),"renderer":\(jsString(state.rendererDescription))}
        """
        return "window.PotePupBridge?.setHostState?.(\(payload));"
    }

    /// Generates the cold-start sync script run immediately after receiving `{ type: 'ready' }`
    /// (or on fallback timer after `didFinish`), registering all installed custom skins & keyboard themes
    /// first, then delivering `setBreed`, `setOptions`, `setScale`, and `setMusicPlaying`.
    public static func initialSyncScript(
        state: HostBridgeState,
        customSkinJSONs: [String] = [],
        customKbThemeJSONs: [String] = []
    ) -> String {
        let customSkinCalls = customSkinJSONs.map { registerCustomSkin(bundleJSON: $0) }.joined(separator: "\n            ")
        let customKbCalls = customKbThemeJSONs.map { registerCustomKbTheme(bundleJSON: $0) }.joined(separator: "\n            ")
        let breedCall = setBreed(id: state.activeBreedID)
        let optionsCall = setOptions(state.optionsPatch)
        let ratio = Double(WindowSizePreset.visualRatio(forScale: CGFloat(state.scale)))
        let scaleCall = setScale(state.scale, visualRatio: ratio)
        let musicCall = setMusicPlaying(state.musicPlaying)
        let hostCall = setHostState(state)
        return """
        (function(){
          function apply(){
            if (!window.PotePupBridge) return false;
            \(customSkinCalls)
            \(customKbCalls)
            \(breedCall)
            \(optionsCall)
            \(scaleCall)
            \(musicCall)
            \(hostCall)
            return true;
          }
          if (!apply()) {
            var tries = 0;
            var timer = setInterval(function(){
              tries++;
              if (apply() || tries >= 40) clearInterval(timer);
            }, 25);
          }
        })();
        """
    }

    /// Safely quotes a Swift `String` as a JavaScript string literal.
    public static func jsString(_ value: String) -> String {
        var out = "\""
        out.reserveCapacity(value.count + 2)
        for scalar in value.unicodeScalars {
            switch scalar {
            case "\\": out.append("\\\\")
            case "\"": out.append("\\\"")
            case "\n": out.append("\\n")
            case "\r": out.append("\\r")
            case "\t": out.append("\\t")
            case "\u{2028}": out.append("\\u2028")
            case "\u{2029}": out.append("\\u2029")
            default:
                if scalar.value < 0x20 {
                    out.append(String(format: "\\u%04x", scalar.value))
                } else {
                    out.unicodeScalars.append(scalar)
                }
            }
        }
        out.append("\"")
        return out
    }
}
