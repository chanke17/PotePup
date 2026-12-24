import XCTest
import CoreGraphics
@testable import PotePupCore

final class PotePupCoreTests: XCTestCase {
    // MARK: - KeyCodeMapper

    func testKeyCodeMapperCoversCoreLettersDigitsAndControls() {
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 0), KeyDescriptor(code: "KeyA", label: "A"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 13), KeyDescriptor(code: "KeyW", label: "W"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 46), KeyDescriptor(code: "KeyM", label: "M"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 18), KeyDescriptor(code: "Digit1", label: "1"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 29), KeyDescriptor(code: "Digit0", label: "0"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 49), KeyDescriptor(code: "Space", label: "␣"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 36), KeyDescriptor(code: "Enter", label: "↵"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 51), KeyDescriptor(code: "Backspace", label: "⌫"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 48), KeyDescriptor(code: "Tab", label: "⇥"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 53), KeyDescriptor(code: "Escape", label: "ESC"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 126), KeyDescriptor(code: "ArrowUp", label: "↑"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 125), KeyDescriptor(code: "ArrowDown", label: "↓"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 123), KeyDescriptor(code: "ArrowLeft", label: "←"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 124), KeyDescriptor(code: "ArrowRight", label: "→"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 122), KeyDescriptor(code: "F1", label: "F1"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 111), KeyDescriptor(code: "F12", label: "F12"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 55), KeyDescriptor(code: "MetaLeft", label: "⌘"))
        XCTAssertEqual(KeyCodeMapper.map(keyCode: 54), KeyDescriptor(code: "MetaRight", label: "⌘"))
        XCTAssertNil(KeyCodeMapper.map(keyCode: 65535))
    }

    func testModifierSideDisambiguationAndRelease() {
        let leftShiftFlags: UInt64 = 0x00020000 | 0x0002
        XCTAssertEqual(KeyCodeMapper.isModifierDown(keyCode: 56, flagsRaw: leftShiftFlags), true)
        XCTAssertEqual(KeyCodeMapper.isModifierDown(keyCode: 60, flagsRaw: leftShiftFlags), false)

        let rightCmdFlags: UInt64 = 0x00100000 | 0x0010
        XCTAssertEqual(KeyCodeMapper.isModifierDown(keyCode: 54, flagsRaw: rightCmdFlags), true)
        XCTAssertEqual(KeyCodeMapper.isModifierDown(keyCode: 55, flagsRaw: rightCmdFlags), false)

        let released = KeyCodeMapper.releasedModifiers(flagsRaw: 0, activeModifiers: [56, 54])
        XCTAssertEqual(Set(released), Set([56, 54]))
    }

    // MARK: - Frozen Window Size & Ratio (360x315 @ 100%, 540:472)

    func testWindowSizePresetsMatchFrozenAspectRatio() {
        XCTAssertEqual(WindowSizePreset.medium.windowSize, CGSize(width: 360, height: 315))
        XCTAssertEqual(WindowSizePreset.small.windowSize, CGSize(width: 270, height: 236))
        XCTAssertEqual(WindowSizePreset.large.windowSize, CGSize(width: 450, height: 393))
        XCTAssertEqual(WindowSizePreset.extraLarge.windowSize, CGSize(width: 540, height: 472))
    }

    // MARK: - Frozen Eye-Anchor Relative Coordinate Projection ([-1, +1])

    func testEyeAnchorExactFormulaAndYFlip() {
        let winFrame = CGRect(x: 1000, y: 100, width: 360, height: 315)
        let screen = CGRect(x: 0, y: 0, width: 1440, height: 900)

        // eyeX = 1000 + 360 * 0.56 = 1201.6
        // eyeY = 100 + 315 * (1 - 0.28) = 100 + 226.8 = 326.8
        // rx = max(360 * 0.95 = 342, 1440 * 0.35 = 504) = 504
        // ry = max(315 * 0.95 = 299.25, 900 * 0.35 = 315) = 315
        let atEye = CoordinateNormalizer.normalizeRelativeToPet(
            cursor: CGPoint(x: 1201.6, y: 326.8),
            windowFrame: winFrame,
            screenFrames: [screen]
        )
        XCTAssertEqual(atEye.nx, 0.0, accuracy: 1e-6)
        XCTAssertEqual(atEye.ny, 0.0, accuracy: 1e-6)

        // Cursor to the right (+252px) and below (-157.5px in AppKit bottom-left) -> (+0.5, +0.5)
        let rightBelow = CoordinateNormalizer.normalizeRelativeToPet(
            cursor: CGPoint(x: 1201.6 + 252.0, y: 326.8 - 157.5),
            windowFrame: winFrame,
            screenFrames: [screen]
        )
        XCTAssertEqual(rightBelow.nx, 0.5, accuracy: 1e-6)
        XCTAssertEqual(rightBelow.ny, 0.5, accuracy: 1e-6)

        // Cursor far left and far above -> clamped to (-1.0, -1.0)
        let farTopLeft = CoordinateNormalizer.normalizeRelativeToPet(
            cursor: CGPoint(x: 0, y: 900),
            windowFrame: winFrame,
            screenFrames: [screen]
        )
        XCTAssertEqual(farTopLeft.nx, -1.0, accuracy: 1e-6)
        XCTAssertEqual(farTopLeft.ny, -1.0, accuracy: 1e-6)
    }

    func testSmartHitTestCoreBoundaries() {
        let frame = CGRect(x: 100, y: 200, width: 360, height: 315)
        // Center is inside interactive core
        XCTAssertTrue(CoordinateNormalizer.isPointInInteractiveCore(
            cursor: CGPoint(x: 280, y: 357.5),
            windowFrame: frame
        ))
        // Transparent outer edge (x fraction 0.02) passes through
        XCTAssertFalse(CoordinateNormalizer.isPointInInteractiveCore(
            cursor: CGPoint(x: 100 + 360 * 0.02, y: 357.5),
            windowFrame: frame
        ))
        // Transparent top strip (v fraction 0.01 -> y near maxY) passes through
        XCTAssertFalse(CoordinateNormalizer.isPointInInteractiveCore(
            cursor: CGPoint(x: 280, y: 200 + 315 * 0.99),
            windowFrame: frame
        ))
    }

    func testOffScreenOriginFallsBackToDefaultBottomRight() {
        let primary = CGRect(x: 0, y: 25, width: 1440, height: 875)
        let size = WindowSizePreset.medium.windowSize // 360 x 315
        let disconnectedOrigin = CGPoint(x: 2800, y: 400)

        let validated = CoordinateNormalizer.validatedWindowOrigin(
            savedOrigin: disconnectedOrigin,
            windowSize: size,
            visibleFrames: [primary],
            primaryVisibleFrame: primary
        )
        XCTAssertEqual(validated, CGPoint(x: 1440 - 360 - 28, y: 25 + 24))
    }

    // MARK: - Adaptive 60Hz / 15Hz Throttling, 0.002 Deadzone & 75ms Key Repeat Throttle

    func testMouseThrottlerActiveIdleAndDeadzone() {
        var throttler = MouseMoveThrottler(
            activeInterval: 1.0 / 60.0,
            idleInterval: 1.0 / 15.0,
            idleAfterSeconds: 3.0,
            deadzone: 0.002
        )

        // First move emits immediately
        let p0 = NormalizedPoint(nx: 0.100, ny: -0.200)
        XCTAssertEqual(throttler.shouldEmit(point: p0, at: 10.0), p0)

        // Within 60Hz window (5ms later) -> throttled
        let p1 = NormalizedPoint(nx: 0.250, ny: -0.200)
        XCTAssertNil(throttler.shouldEmit(point: p1, at: 10.005))

        // After 17ms with delta < 0.002 on both axes -> deadzone skipped
        let tiny = NormalizedPoint(nx: 0.1015, ny: -0.1985)
        XCTAssertNil(throttler.shouldEmit(point: tiny, at: 10.020))

        // After 17ms with delta >= 0.002 -> emitted at active 60Hz
        XCTAssertEqual(throttler.shouldEmit(point: p1, at: 10.020), p1)

        // After 3.5s idle -> enters 15Hz idle mode
        XCTAssertTrue(throttler.isIdle(at: 13.52))
        XCTAssertEqual(throttler.currentInterval(at: 13.52), 1.0 / 15.0, accuracy: 1e-6)

        // First move after idle emits and immediately wakes back to active 60Hz
        let p2 = NormalizedPoint(nx: 0.400, ny: 0.100)
        XCTAssertEqual(throttler.shouldEmit(point: p2, at: 13.52), p2)
        XCTAssertFalse(throttler.isIdle(at: 13.54))
        let p3 = NormalizedPoint(nx: 0.450, ny: 0.120)
        XCTAssertEqual(throttler.shouldEmit(point: p3, at: 13.54), p3)
    }

    func testKeyRepeatThrottlerEnforces75ms() {
        var throttler = KeyRepeatThrottler(minRepeatInterval: 0.075)
        XCTAssertTrue(throttler.shouldAllowKeyDown(keyCode: 0, isRepeat: false, at: 1.000))
        XCTAssertFalse(throttler.shouldAllowKeyDown(keyCode: 0, isRepeat: true, at: 1.030))
        XCTAssertFalse(throttler.shouldAllowKeyDown(keyCode: 0, isRepeat: true, at: 1.070))
        XCTAssertTrue(throttler.shouldAllowKeyDown(keyCode: 0, isRepeat: true, at: 1.080))
        throttler.markKeyUp(keyCode: 0)
        XCTAssertTrue(throttler.shouldAllowKeyDown(keyCode: 0, isRepeat: false, at: 1.090))
    }

    // MARK: - RendererLocator & ?native=1

    func testRendererLocatorPriorityAndNativeQuery() {
        let existing: Set<String> = [
            "/custom/index.html",
            "/App.app/Contents/Resources/renderer/index.html",
            "/repo/app/renderer/index.html"
        ]
        let exists: (String) -> Bool = { existing.contains($0) }

        // 1. CLI override wins and gets ?native=1
        let cli = RendererLocator.resolve(
            cliOverridePath: "/custom/index.html",
            environment: [:],
            bundleResourceURL: URL(fileURLWithPath: "/App.app/Contents/Resources"),
            executableURL: URL(fileURLWithPath: "/repo/native/macos/.build/release/PotePup"),
            currentDirectoryURL: URL(fileURLWithPath: "/repo/native/macos"),
            fileExists: exists
        )
        if case .localFile(let url, let dir) = cli {
            XCTAssertEqual(url.path, "/custom/index.html")
            XCTAssertEqual(url.query, "native=1")
            XCTAssertEqual(dir.path, "/custom")
        } else {
            XCTFail("Expected CLI localFile source")
        }

        // 2. Bundled Resources/renderer/index.html?native=1
        let bundled = RendererLocator.resolve(
            cliOverridePath: nil,
            environment: [:],
            bundleResourceURL: URL(fileURLWithPath: "/App.app/Contents/Resources"),
            executableURL: URL(fileURLWithPath: "/repo/native/macos/.build/release/PotePup"),
            currentDirectoryURL: URL(fileURLWithPath: "/repo/native/macos"),
            fileExists: exists
        )
        if case .localFile(let url, _) = bundled {
            XCTAssertEqual(url.path, "/App.app/Contents/Resources/renderer/index.html")
            XCTAssertEqual(url.query, "native=1")
        } else {
            XCTFail("Expected bundled localFile source")
        }

        // 3. Repo-relative app/renderer/index.html?native=1
        let repo = RendererLocator.resolve(
            cliOverridePath: nil,
            environment: [:],
            bundleResourceURL: URL(fileURLWithPath: "/Empty.app/Contents/Resources"),
            executableURL: URL(fileURLWithPath: "/repo/native/macos/.build/release/PotePup"),
            currentDirectoryURL: URL(fileURLWithPath: "/repo/native/macos"),
            fileExists: exists
        )
        if case .localFile(let url, _) = repo {
            XCTAssertEqual(url.path, "/repo/app/renderer/index.html")
            XCTAssertEqual(url.query, "native=1")
        } else {
            XCTFail("Expected repo localFile source")
        }

        // 4. Built-in fallback when none exist
        let fallback = RendererLocator.resolve(
            cliOverridePath: nil,
            environment: [:],
            bundleResourceURL: URL(fileURLWithPath: "/Empty.app/Contents/Resources"),
            executableURL: URL(fileURLWithPath: "/tmp/PotePup"),
            currentDirectoryURL: URL(fileURLWithPath: "/tmp"),
            fileExists: { _ in false }
        )
        XCTAssertEqual(fallback, .builtInFallback)
    }

    // MARK: - Frozen BridgeScriptBuilder Contract

    func testBridgeScriptsUseStringMouseButtonsAndSetOptions() {
        XCTAssertEqual(
            BridgeScriptBuilder.onMouseDown(button: .left),
            "window.PotePupBridge?.onMouseDown?.(\"left\");"
        )
        XCTAssertEqual(
            BridgeScriptBuilder.onMouseUp(button: .right),
            "window.PotePupBridge?.onMouseUp?.(\"right\");"
        )
        XCTAssertEqual(
            BridgeScriptBuilder.onMouseDown(button: .middle),
            "window.PotePupBridge?.onMouseDown?.(\"middle\");"
        )
        XCTAssertEqual(
            BridgeScriptBuilder.onKeyDown(code: "Quote", label: "'"),
            "window.PotePupBridge?.onKeyDown?.(\"Quote\",\"'\");"
        )
        XCTAssertEqual(
            BridgeScriptBuilder.onKeyDown(code: "Backslash", label: "\\"),
            "window.PotePupBridge?.onKeyDown?.(\"Backslash\",\"\\\\\");"
        )

        let patch = BridgeOptionsPatch(
            showBubbles: true,
            scale: 1.0,
            eyeScale: 1.28,
            clickThrough: false,
            idleAutoPant: true,
            showPeripherals: true,
            paused: false
        )
        let js = BridgeScriptBuilder.setOptions(patch)
        XCTAssertTrue(js.contains("window.PotePupBridge?.setOptions?.({"))
        XCTAssertTrue(js.contains("\"showBubbles\":true"))
        XCTAssertTrue(js.contains("\"eyeScale\":1.28"))
        XCTAssertTrue(js.contains("\"clickThrough\":false"))
        XCTAssertTrue(js.contains("\"idleAutoPant\":true"))
        XCTAssertTrue(js.contains("\"showPeripherals\":true"))
        XCTAssertTrue(js.contains("\"paused\":false"))
    }

    func testHostBridgeStatePreservesEyeScale128AndAvoidsDoubleScalingWebView() {
        let state = HostBridgeState(
            breed: .malamute,
            showBubbles: true,
            scale: 1.50,
            clickThrough: false,
            optionDragActive: false,
            idleAutoPant: true,
            showPeripherals: true,
            accessibilityGranted: true,
            rendererDescription: "bundled"
        )
        XCTAssertEqual(state.eyeScale, 1.28, accuracy: 1e-6)
        XCTAssertEqual(state.optionsPatch.eyeScale, 1.28)
        XCTAssertEqual(state.optionsPatch.scale, 1.0)

        let syncJS = BridgeScriptBuilder.initialSyncScript(state: state)
        XCTAssertTrue(syncJS.contains("setBreed?.(\"malamute\")"))
        XCTAssertTrue(syncJS.contains("\"eyeScale\":1.28"))
        XCTAssertTrue(syncJS.contains("\"scale\":1.000"))
    }

    func testBreedMetadataCoversAllFiveBreedsIncludingJackRussell() throws {
        XCTAssertEqual(Breed.allCases, [.golden, .samoyed, .husky, .malamute, .jackRussell, .shepherd])
        XCTAssertEqual(
            Breed.allCases.map(\.displayName),
            ["金毛", "萨摩耶", "哈士奇", "阿拉斯加", "杰克罗素梗", "德牧"]
        )
        XCTAssertEqual(Breed.jackRussell.rawValue, "jack_russell")
        XCTAssertEqual(Breed.jackRussell.displayName, "杰克罗素梗")
        XCTAssertEqual(Breed.jackRussell.englishName, "Jack Russell")
        XCTAssertEqual(Breed.shepherd.rawValue, "shepherd")
        XCTAssertEqual(Breed.shepherd.displayName, "德牧")
        XCTAssertEqual(Breed.shepherd.englishName, "German Shepherd")
        XCTAssertEqual(Breed.shepherd.sizeLabel, "大型")
        XCTAssertEqual(LocalizationManager.breedName(.shepherd, language: .en), "German Shepherd")
        XCTAssertEqual(LocalizationManager.breedName(.shepherd, language: .ru), "Немецкая овчарка")
        XCTAssertEqual(Breed.golden.sizeLabel, "中型")
        XCTAssertEqual(Breed.malamute.sizeLabel, "大型")
        XCTAssertEqual(Breed.jackRussell.sizeLabel, "小型")
        XCTAssertEqual(
            BridgeScriptBuilder.setBreed(.jackRussell),
            "window.PotePupBridge?.setBreed?.(\"jack_russell\");"
        )
        XCTAssertEqual(
            BridgeScriptBuilder.setBreed(.shepherd),
            "window.PotePupBridge?.setBreed?.(\"shepherd\");"
        )

        // Codable round-trip for Jack Russell & German Shepherd persistence
        let encoded = try JSONEncoder().encode(Breed.jackRussell)
        XCTAssertEqual(String(data: encoded, encoding: .utf8), "\"jack_russell\"")
        let decoded = try JSONDecoder().decode(Breed.self, from: encoded)
        XCTAssertEqual(decoded, .jackRussell)

        let shepherdEncoded = try JSONEncoder().encode(Breed.shepherd)
        XCTAssertEqual(String(data: shepherdEncoded, encoding: .utf8), "\"shepherd\"")
        XCTAssertEqual(try JSONDecoder().decode(Breed.self, from: shepherdEncoded), .shepherd)

        for breed in Breed.allCases {
            XCTAssertFalse(breed.displayName.isEmpty)
            XCTAssertFalse(breed.traitLabel.isEmpty)
        }
    }

    func testPreferencesStorePersistsJackRussellAndAutoHeadphonesDefaultTrue() {
        let suiteName = "com.potepup.tests.\(UUID().uuidString)"
        guard let defaults = UserDefaults(suiteName: suiteName) else {
            XCTFail("Failed to create isolated UserDefaults suite")
            return
        }
        defer { defaults.removePersistentDomain(forName: suiteName) }

        let store = PreferencesStore(defaults: defaults)
        // Verify defaults before any write
        XCTAssertEqual(store.breed, .golden)
        XCTAssertTrue(store.autoHeadphonesOnMusic)

        // Persist 5th breed and autoHeadphonesOnMusic = false
        store.breed = .jackRussell
        store.autoHeadphonesOnMusic = false

        XCTAssertEqual(defaults.string(forKey: PotePupDefaultsKey.breed), "jack_russell")
        XCTAssertEqual(defaults.object(forKey: PotePupDefaultsKey.autoHeadphonesOnMusic) as? Bool, false)

        // Re-read via fresh store instance backed by the same UserDefaults suite
        let reloaded = PreferencesStore(defaults: defaults)
        XCTAssertEqual(reloaded.breed, .jackRussell)
        XCTAssertFalse(reloaded.autoHeadphonesOnMusic)

        reloaded.autoHeadphonesOnMusic = true
        XCTAssertTrue(PreferencesStore(defaults: defaults).autoHeadphonesOnMusic)
    }

    // MARK: - MusicPlaybackDebouncer & setMusicPlaying Bridge Script

    func testMusicPlaybackDebouncerFiltersBriefDingsAndActivatesAfterSustainedOutput() {
        var debouncer = MusicPlaybackDebouncer(sustainedOnSeconds: 1.5)
        XCTAssertFalse(debouncer.isPlaying)

        // Brief notification ding (< 1.5s) must be filtered out
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: true, at: 10.00))
        XCTAssertFalse(debouncer.isPlaying)
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: true, at: 11.00))
        XCTAssertFalse(debouncer.isPlaying)
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: true, at: 11.49))
        XCTAssertFalse(debouncer.isPlaying)
        // Stops before threshold -> timer resets, stays false with no redundant event
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: false, at: 11.50))
        XCTAssertFalse(debouncer.isPlaying)

        // Continuous playback >= 1.5s activates once and suppresses redundant true signals
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: true, at: 20.00))
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: true, at: 21.00))
        XCTAssertEqual(debouncer.evaluate(isAudioOutputRunning: true, at: 21.50), true)
        XCTAssertTrue(debouncer.isPlaying)
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: true, at: 22.50))
        XCTAssertTrue(debouncer.isPlaying)

        // Playback stops -> emits false once and suppresses redundant false signals
        XCTAssertEqual(debouncer.evaluate(isAudioOutputRunning: false, at: 23.50), false)
        XCTAssertFalse(debouncer.isPlaying)
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: false, at: 24.50))
        XCTAssertFalse(debouncer.isPlaying)
    }

    func testMusicPlaybackDebouncerResetDropsImmediatelyToFalse() {
        var debouncer = MusicPlaybackDebouncer(sustainedOnSeconds: 1.5)

        // Activate playback
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: true, at: 1.0))
        XCTAssertEqual(debouncer.evaluate(isAudioOutputRunning: true, at: 2.5), true)
        XCTAssertTrue(debouncer.isPlaying)

        // Toggle switch off -> reset() immediately drops to false and signals transition once
        XCTAssertEqual(debouncer.reset(), false)
        XCTAssertFalse(debouncer.isPlaying)
        XCTAssertNil(debouncer.reset())

        // Reset during pending (< 1.5s) window clears accumulated duration
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: true, at: 10.0))
        XCTAssertNil(debouncer.reset())
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: true, at: 11.0))
        XCTAssertNil(debouncer.evaluate(isAudioOutputRunning: true, at: 12.0))
        XCTAssertEqual(debouncer.evaluate(isAudioOutputRunning: true, at: 12.5), true)
    }

    func testBridgeScriptBuilderSetMusicPlayingUsesOptionalChaining() {
        XCTAssertEqual(
            BridgeScriptBuilder.setMusicPlaying(true),
            "window.PotePupBridge?.setMusicPlaying?.(true);"
        )
        XCTAssertEqual(
            BridgeScriptBuilder.setMusicPlaying(false),
            "window.PotePupBridge?.setMusicPlaying?.(false);"
        )

        let state = HostBridgeState(
            breed: .jackRussell,
            showBubbles: true,
            scale: 1.0,
            clickThrough: false,
            optionDragActive: false,
            idleAutoPant: true,
            showPeripherals: true,
            musicPlaying: true,
            accessibilityGranted: true,
            rendererDescription: "bundled"
        )
        let syncJS = BridgeScriptBuilder.initialSyncScript(state: state)
        XCTAssertTrue(syncJS.contains("window.PotePupBridge?.setBreed?.(\"jack_russell\");"))
        XCTAssertTrue(syncJS.contains("window.PotePupBridge?.setMusicPlaying?.(true);"))
        XCTAssertTrue(syncJS.contains("\"musicPlaying\":true"))
    }

    // MARK: - Complete USB HID Usage ID Mapping (Letters, Digits, Punctuation, Controls, Modifiers, Numpad, Fn)

    func testHIDUsageMapperCoversFullKeyboardZonesAndRejectsErrorUsages() {
        // Error / rollover pseudo-usages 0x00..0x03 must be ignored
        for errUsage: UInt32 in 0x00...0x03 {
            XCTAssertNil(KeyCodeMapper.map(hidUsage: errUsage))
        }

        // All 26 letters A-Z (0x04..0x1D)
        let alphabet = Array("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
        for (offset, ch) in alphabet.enumerated() {
            let usage = UInt32(0x04 + offset)
            let mapped = KeyCodeMapper.map(hidUsage: usage)
            XCTAssertEqual(mapped, KeyDescriptor(code: "Key\(ch)", label: String(ch)))
        }

        // Top-row digits 1-9, 0 (0x1E..0x27)
        let digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]
        for (offset, d) in digits.enumerated() {
            let usage = UInt32(0x1E + offset)
            XCTAssertEqual(KeyCodeMapper.map(hidUsage: usage), KeyDescriptor(code: "Digit\(d)", label: d))
        }

        // Whitespace, controls, editing, punctuation
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x28), KeyDescriptor(code: "Enter", label: "↵"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x29), KeyDescriptor(code: "Escape", label: "ESC"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x2A), KeyDescriptor(code: "Backspace", label: "⌫"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x2B), KeyDescriptor(code: "Tab", label: "⇥"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x2C), KeyDescriptor(code: "Space", label: "␣"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x2D), KeyDescriptor(code: "Minus", label: "-"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x2E), KeyDescriptor(code: "Equal", label: "="))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x2F), KeyDescriptor(code: "BracketLeft", label: "["))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x30), KeyDescriptor(code: "BracketRight", label: "]"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x31), KeyDescriptor(code: "Backslash", label: "\\"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x33), KeyDescriptor(code: "Semicolon", label: ";"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x34), KeyDescriptor(code: "Quote", label: "'"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x35), KeyDescriptor(code: "Backquote", label: "`"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x36), KeyDescriptor(code: "Comma", label: ","))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x37), KeyDescriptor(code: "Period", label: "."))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x38), KeyDescriptor(code: "Slash", label: "/"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x39), KeyDescriptor(code: "CapsLock", label: "⇪"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x4C), KeyDescriptor(code: "Delete", label: "⌦"))

        // Function keys F1-F12
        for n in 1...12 {
            let usage = UInt32(0x39 + n)
            XCTAssertEqual(KeyCodeMapper.map(hidUsage: usage), KeyDescriptor(code: "F\(n)", label: "F\(n)"))
        }

        // Arrows & navigation
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x4A), KeyDescriptor(code: "Home", label: "↖"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x4B), KeyDescriptor(code: "PageUp", label: "⇞"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x4D), KeyDescriptor(code: "End", label: "↘"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x4E), KeyDescriptor(code: "PageDown", label: "⇟"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x4F), KeyDescriptor(code: "ArrowRight", label: "→"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x50), KeyDescriptor(code: "ArrowLeft", label: "←"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x51), KeyDescriptor(code: "ArrowDown", label: "↓"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x52), KeyDescriptor(code: "ArrowUp", label: "↑"))

        // Left & Right Modifiers (0xE0..0xE7)
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0xE0), KeyDescriptor(code: "ControlLeft", label: "⌃"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0xE1), KeyDescriptor(code: "ShiftLeft", label: "⇧"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0xE2), KeyDescriptor(code: "AltLeft", label: "⌥"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0xE3), KeyDescriptor(code: "MetaLeft", label: "⌘"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0xE4), KeyDescriptor(code: "ControlRight", label: "⌃"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0xE5), KeyDescriptor(code: "ShiftRight", label: "⇧"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0xE6), KeyDescriptor(code: "AltRight", label: "⌥"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0xE7), KeyDescriptor(code: "MetaRight", label: "⌘"))

        // Numpad
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x54), KeyDescriptor(code: "NumpadDivide", label: "/"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x55), KeyDescriptor(code: "NumpadMultiply", label: "*"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x56), KeyDescriptor(code: "NumpadSubtract", label: "-"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x57), KeyDescriptor(code: "NumpadAdd", label: "+"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x58), KeyDescriptor(code: "NumpadEnter", label: "↵"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x59), KeyDescriptor(code: "Numpad1", label: "1"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x62), KeyDescriptor(code: "Numpad0", label: "0"))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x63), KeyDescriptor(code: "NumpadDecimal", label: "."))
        XCTAssertEqual(KeyCodeMapper.map(hidUsage: 0x67), KeyDescriptor(code: "NumpadEqual", label: "="))

        // Apple Vendor Fn (0xFF:0x03)
        XCTAssertEqual(
            KeyCodeMapper.map(hidUsagePage: KeyCodeMapper.hidPageAppleVendorTopCase, usage: KeyCodeMapper.hidUsageAppleTopCaseFn),
            KeyDescriptor(code: "Fn", label: "Fn")
        )
        XCTAssertNil(KeyCodeMapper.map(hidUsagePage: 0x09, usage: 0x01))

        // Left / Right / Space physical zones & reverse CGKeyCode lookup
        XCTAssertEqual(KeyDescriptor(code: "KeyA", label: "A").zone, .left)
        XCTAssertEqual(KeyDescriptor(code: "ShiftLeft", label: "⇧").zone, .left)
        XCTAssertEqual(KeyDescriptor(code: "KeyJ", label: "J").zone, .right)
        XCTAssertEqual(KeyDescriptor(code: "Enter", label: "↵").zone, .right)
        XCTAssertEqual(KeyDescriptor(code: "Space", label: "␣").zone, .space)
        XCTAssertEqual(KeyCodeMapper.cgKeyCodes(forWebCode: "KeyA"), [0])
        XCTAssertEqual(KeyCodeMapper.cgKeyCodes(forWebCode: "Space"), [49])
    }

    // MARK: - Dual-Layer Key Deduplicator (HID + CGEventTap)

    func testDualLayerDeduplicatorPreventsDoubleTriggerInEitherOrderAndLateEcho() {
        var dedup = DualLayerKeyDeduplicator(minRepeatInterval: 0.075, hidEchoSuppressionWindow: 0.045)
        let keyA = KeyDescriptor(code: "KeyA", label: "A")
        let keyJ = KeyDescriptor(code: "KeyJ", label: "J")

        // 1. HID arrives first, then CGEventTap 2ms later -> ONLY ONE keyDown
        XCTAssertEqual(dedup.processKeyDown(keyA, channel: .hid, isHIDActive: true, at: 1.000), .keyDown(keyA))
        XCTAssertEqual(dedup.processKeyDown(keyA, channel: .eventTap, isHIDActive: true, at: 1.002), .none)
        // HID releases first (clears tap state too), then CGEventTap up -> ONLY ONE keyUp
        XCTAssertEqual(dedup.processKeyUp(keyA, channel: .hid, isHIDActive: true, at: 1.060), .keyUp(keyA))
        XCTAssertEqual(dedup.processKeyUp(keyA, channel: .eventTap, isHIDActive: true, at: 1.063), .none)

        // 2. EventTap arrives before HID -> still ONLY ONE keyDown and ONE keyUp
        XCTAssertEqual(dedup.processKeyDown(keyJ, channel: .eventTap, isHIDActive: true, at: 2.000), .keyDown(keyJ))
        XCTAssertEqual(dedup.processKeyDown(keyJ, channel: .hid, isHIDActive: true, at: 2.002), .none)
        XCTAssertEqual(dedup.processKeyUp(keyJ, channel: .hid, isHIDActive: true, at: 2.050), .keyUp(keyJ))
        XCTAssertEqual(dedup.processKeyUp(keyJ, channel: .eventTap, isHIDActive: true, at: 2.053), .none)

        // 3. Fast physical tap: HID down + HID up completes BEFORE delayed EventTap down arrives -> suppressed!
        XCTAssertEqual(dedup.processKeyDown(keyA, channel: .hid, isHIDActive: true, at: 3.000), .keyDown(keyA))
        XCTAssertEqual(dedup.processKeyUp(keyA, channel: .hid, isHIDActive: true, at: 3.025), .keyUp(keyA))
        XCTAssertEqual(dedup.processKeyDown(keyA, channel: .eventTap, isHIDActive: true, at: 3.030), .none)
        XCTAssertEqual(dedup.processKeyUp(keyA, channel: .eventTap, isHIDActive: true, at: 3.035), .none)
    }

    func testDualLayerDeduplicatorFallbackRepeatThrottlingAndStuckKeyReconcile() {
        var dedup = DualLayerKeyDeduplicator(minRepeatInterval: 0.075, hidEchoSuppressionWindow: 0.045)
        let keyW = KeyDescriptor(code: "KeyW", label: "W")

        // Fallback mode: HID inactive, EventTap handles down/repeat/up seamlessly
        XCTAssertEqual(dedup.processKeyDown(keyW, channel: .eventTap, isRepeat: false, isHIDActive: false, at: 10.000), .keyDown(keyW))
        // Repeat at +30ms (<75ms) blocked
        XCTAssertEqual(dedup.processKeyDown(keyW, channel: .eventTap, isRepeat: true, isHIDActive: false, at: 10.030), .none)
        // Repeat at +80ms (>=75ms) allowed
        XCTAssertEqual(dedup.processKeyDown(keyW, channel: .eventTap, isRepeat: true, isHIDActive: false, at: 10.080), .keyDown(keyW))
        // Stuck-key reconciliation releases key if held >= 0.20s and hardware state is false
        let stillHeld = dedup.reconcileStuckKeys(now: 10.150, minHoldDuration: 0.20, isPhysicallyDown: { _ in false })
        XCTAssertTrue(stillHeld.isEmpty)
        let released = dedup.reconcileStuckKeys(now: 10.250, minHoldDuration: 0.20, isPhysicallyDown: { _ in false })
        XCTAssertEqual(released, [keyW])
        XCTAssertTrue(dedup.activeCodes.isEmpty)
        // Stale repeat after release is ignored
        XCTAssertEqual(dedup.processKeyDown(keyW, channel: .eventTap, isRepeat: true, isHIDActive: false, at: 10.350), .none)
    }

    // MARK: - Dual-Permission State Machine

    func testInputPermissionStateMachineTransitions() {
        let none = InputPermissionSnapshot(inputMonitoringGranted: false, accessibilityGranted: false, isHIDActive: false, isEventTapActive: false)
        XCTAssertEqual(none.captureMode, .needsPermission)
        XCTAssertFalse(none.hasGlobalKeyboardPermission)
        XCTAssertTrue(none.shouldShowSettingsAction)
        XCTAssertFalse(none.needsRestartToApply)
        XCTAssertEqual(none.actionButtonTitle, "前往系统设置")

        let axFallback = InputPermissionSnapshot(inputMonitoringGranted: false, accessibilityGranted: true, isHIDActive: false, isEventTapActive: true)
        XCTAssertEqual(axFallback.captureMode, .eventTapFallback)
        XCTAssertTrue(axFallback.hasGlobalKeyboardPermission)
        XCTAssertTrue(axFallback.needsInputMonitoring)
        XCTAssertTrue(axFallback.shouldShowSettingsAction)
        XCTAssertFalse(axFallback.needsRestartToApply)

        let hidOnly = InputPermissionSnapshot(inputMonitoringGranted: true, accessibilityGranted: false, isHIDActive: true, isEventTapActive: false)
        XCTAssertEqual(hidOnly.captureMode, .hidOnly)
        XCTAssertFalse(hidOnly.shouldShowSettingsAction)
        XCTAssertFalse(hidOnly.needsRestartToApply)

        // Single-permission optimal state: Input Monitoring alone activates both IOHIDManager + listenOnly CGEventTap
        let singlePermDual = InputPermissionSnapshot(inputMonitoringGranted: true, accessibilityGranted: false, isHIDActive: true, isEventTapActive: true)
        XCTAssertEqual(singlePermDual.captureMode, .dualLayerActive)
        XCTAssertFalse(singlePermDual.shouldShowSettingsAction)
        XCTAssertFalse(singlePermDual.needsRestartToApply)
        XCTAssertEqual(singlePermDual.shortStatusText, "输入监控已就绪")

        let dual = InputPermissionSnapshot(inputMonitoringGranted: true, accessibilityGranted: true, isHIDActive: true, isEventTapActive: true)
        XCTAssertEqual(dual.captureMode, .dualLayerActive)
        XCTAssertFalse(dual.shouldShowSettingsAction)
        XCTAssertFalse(dual.needsRestartToApply)

        let pending = InputPermissionSnapshot(inputMonitoringGranted: true, accessibilityGranted: false, isHIDActive: false, isEventTapActive: false)
        XCTAssertEqual(pending.captureMode, .authorizedPending)
        XCTAssertTrue(pending.shouldShowSettingsAction)
        XCTAssertTrue(pending.needsRestartToApply)
        XCTAssertEqual(pending.actionButtonTitle, "重启 PotePup")
    }

    func testAppVersionComparatorSemanticOrdering() {
        XCTAssertTrue(AppVersionComparator.isVersion("0.2.0", newerThan: "0.1.9"))
        XCTAssertTrue(AppVersionComparator.isVersion("1.0.0", newerThan: "0.9.9"))
        XCTAssertTrue(AppVersionComparator.isVersion("v0.1.1", newerThan: "0.1.0"))
        XCTAssertTrue(AppVersionComparator.isVersion("0.1.0.1", newerThan: "0.1.0"))
        XCTAssertFalse(AppVersionComparator.isVersion("0.1.0", newerThan: "0.1.0"))
        XCTAssertFalse(AppVersionComparator.isVersion("0.1.0", newerThan: "0.1.1"))
    }

    // MARK: - 540x472 Logical Canvas Ratio & Enlarged Keyboard Hit-Test

    func testLogicalCanvas540x472AlignmentAndBottomKeyboardHitTest() {
        XCTAssertEqual(WindowSizePreset.logicalCanvasSize, CGSize(width: 540, height: 472))
        XCTAssertEqual(WindowSizePreset.stageAspectRatio, 472.0 / 540.0, accuracy: 1e-6)
        XCTAssertEqual(WindowSizePreset.extraLarge.windowSize, WindowSizePreset.logicalCanvasSize)

        let frame = CGRect(x: 100, y: 200, width: 360, height: 315)
        // Enlarged keyboard near bottom (v = 0.96 -> y = minY + height * 0.04) stays interactive
        XCTAssertTrue(CoordinateNormalizer.isPointInInteractiveCore(
            cursor: CGPoint(x: 280, y: 200 + 315 * 0.04),
            windowFrame: frame
        ))
    }

    // MARK: - 120Hz InputBatchCoalescer (Mouse Overwrite, Zero-Loss Order, Backpressure, Idle/Pause)

    func testInputBatchCoalescer500HzMouseOverwriteAndFineDeadzone() {
        var coalescer = InputBatchCoalescer(
            activeInterval: 1.0 / 120.0,
            idleInterval: 1.0 / 15.0,
            idleAfterSeconds: 3.0,
            deadzone: 0.0008
        )

        // First move at t=10.000 flushes immediately
        XCTAssertTrue(coalescer.enqueueMouseMove(NormalizedPoint(nx: 0.1000, ny: 0.2000), at: 10.000))
        XCTAssertEqual(coalescer.nextFlushDelay(at: 10.000), 0)
        let first = coalescer.popReadyBatch(at: 10.000)
        XCTAssertEqual(first, InputBatch(mouseMove: NormalizedPoint(nx: 0.1000, ny: 0.2000), events: []))
        coalescer.completeInFlight()

        // Sub-deadzone micro jitter (< 0.0008) is filtered out
        XCTAssertFalse(coalescer.enqueueMouseMove(NormalizedPoint(nx: 0.1004, ny: 0.2003), at: 10.002))
        XCTAssertFalse(coalescer.hasPendingWork)

        // Gradual accumulation past 0.0008 relative to lastDispatchedMouse IS accepted (no staircase loss)
        XCTAssertTrue(coalescer.enqueueMouseMove(NormalizedPoint(nx: 0.1009, ny: 0.2003), at: 10.004))

        // Simulate 500Hz burst within one 8.33ms frame (t=10.002..10.008) -> O(1) overwrites to latest point only
        XCTAssertTrue(coalescer.enqueueMouseMove(NormalizedPoint(nx: 0.1200, ny: 0.2200), at: 10.005))
        XCTAssertTrue(coalescer.enqueueMouseMove(NormalizedPoint(nx: 0.1500, ny: 0.2500), at: 10.006))
        XCTAssertTrue(coalescer.enqueueMouseMove(NormalizedPoint(nx: 0.1800, ny: 0.2800), at: 10.007))
        // Before 8.33ms elapses, batch is NOT popped yet
        XCTAssertNil(coalescer.popReadyBatch(at: 10.007))
        let remaining = coalescer.nextFlushDelay(at: 10.007) ?? -1
        XCTAssertGreaterThan(remaining, 0.0)
        XCTAssertLessThan(remaining, 1.0 / 120.0)

        // At t=10.0084 (>= 8.333ms), pops ONLY the single latest mouse point
        let second = coalescer.popReadyBatch(at: 10.0084)
        XCTAssertEqual(second, InputBatch(mouseMove: NormalizedPoint(nx: 0.1800, ny: 0.2800), events: []))
        coalescer.completeInFlight()

        XCTAssertEqual(coalescer.telemetry.rawMouseMoves, 6)
        XCTAssertEqual(coalescer.telemetry.flushedBatches, 2)
        XCTAssertEqual(coalescer.telemetry.maxInFlight, 1)
        XCTAssertGreaterThan(coalescer.telemetry.reductionRatio, 0.65)
    }

    func testInputBatchCoalescerPreservesAllDiscreteEventsInOrderUnderBackpressure() {
        var coalescer = InputBatchCoalescer()
        let keyA = KeyDescriptor(code: "KeyA", label: "A")
        let keyJ = KeyDescriptor(code: "KeyJ", label: "J")
        let keySpace = KeyDescriptor(code: "Space", label: "␣")

        // Kick off first batch and keep it in-flight (simulating busy WebContent process)
        coalescer.enqueueMouseMove(NormalizedPoint(nx: 0.05, ny: 0.05), at: 1.000)
        let b1 = coalescer.popReadyBatch(at: 1.000)
        XCTAssertNotNil(b1)
        XCTAssertTrue(coalescer.isInFlight)
        XCTAssertEqual(coalescer.telemetry.currentInFlight, 1)

        // While in-flight, flood 10 mouse moves + 4 key events + 2 mouse clicks
        for i in 1...10 {
            coalescer.enqueueMouseMove(NormalizedPoint(nx: Double(i) * 0.05, ny: -Double(i) * 0.02), at: 1.000 + Double(i) * 0.002)
        }
        coalescer.enqueueKeyDown(keyA, at: 1.005)
        coalescer.enqueueKeyDown(keyJ, at: 1.007)
        coalescer.enqueueMouseDown(.left, at: 1.009)
        coalescer.enqueueKeyUp(keyA, at: 1.012)
        coalescer.enqueueMouseUp(.left, at: 1.014)
        coalescer.enqueueKeyDown(keySpace, at: 1.016)
        coalescer.enqueueKeyUp(keyJ, at: 1.018)
        coalescer.enqueueKeyUp(keySpace, at: 1.020)

        // Backpressure MUST block any second concurrent flush
        XCTAssertNil(coalescer.nextFlushDelay(at: 1.025))
        XCTAssertNil(coalescer.popReadyBatch(at: 1.025, force: true))
        XCTAssertEqual(coalescer.telemetry.maxInFlight, 1)

        // Release in-flight gate -> next batch pops immediately with latest mouse + ALL 8 discrete events in exact order
        coalescer.completeInFlight()
        XCTAssertFalse(coalescer.isInFlight)
        XCTAssertEqual(coalescer.nextFlushDelay(at: 1.025), 0)

        let b2 = coalescer.popReadyBatch(at: 1.025)
        XCTAssertEqual(b2?.mouseMove, NormalizedPoint(nx: 0.50, ny: -0.20))
        XCTAssertEqual(b2?.events, [
            .keyDown(code: "KeyA", label: "A"),
            .keyDown(code: "KeyJ", label: "J"),
            .mouseDown(button: .left),
            .keyUp(code: "KeyA"),
            .mouseUp(button: .left),
            .keyDown(code: "Space", label: "␣"),
            .keyUp(code: "KeyJ"),
            .keyUp(code: "Space")
        ])
        XCTAssertEqual(coalescer.telemetry.maxInFlight, 1)
        XCTAssertEqual(coalescer.telemetry.flushedBatches, 2)
        XCTAssertEqual(coalescer.telemetry.rawEvents, 19)
        coalescer.completeInFlight()
    }

    func testInputBatchCoalescerIdle15HzAndPause0Hz() {
        var coalescer = InputBatchCoalescer(
            activeInterval: 1.0 / 120.0,
            idleInterval: 1.0 / 15.0,
            idleAfterSeconds: 3.0,
            deadzone: 0.0008
        )

        coalescer.enqueueMouseMove(NormalizedPoint(nx: 0.1, ny: 0.1), at: 10.0)
        _ = coalescer.popReadyBatch(at: 10.0)
        coalescer.completeInFlight()

        // After 3.5s without activity -> idle at 15Hz
        XCTAssertTrue(coalescer.isIdle(at: 13.5))
        XCTAssertEqual(coalescer.currentInterval(at: 13.5), 1.0 / 15.0, accuracy: 1e-6)

        // Pause (screen lock) -> 0Hz and drops pending work
        coalescer.enqueueKeyDown(KeyDescriptor(code: "KeyA", label: "A"), at: 13.51)
        coalescer.setPaused(true)
        XCTAssertFalse(coalescer.hasPendingWork)
        coalescer.enqueueMouseMove(NormalizedPoint(nx: 0.5, ny: 0.5), at: 13.55)
        XCTAssertNil(coalescer.popReadyBatch(at: 13.55, force: true))

        // Resume -> active 120Hz again immediately
        coalescer.setPaused(false)
        coalescer.enqueueMouseMove(NormalizedPoint(nx: 0.6, ny: 0.4), at: 14.0)
        XCTAssertEqual(coalescer.nextFlushDelay(at: 14.0), 0)
        XCTAssertEqual(coalescer.popReadyBatch(at: 14.0)?.mouseMove, NormalizedPoint(nx: 0.6, ny: 0.4))
        coalescer.completeInFlight()
    }

    // MARK: - Forward & Backward Compatible batchInput Bridge Script

    func testBridgeScriptBuilderBatchInputForwardAndBackwardCompatibility() {
        XCTAssertEqual(BridgeScriptBuilder.batchInput(InputBatch()), "")

        let batch = InputBatch(
            mouseMove: NormalizedPoint(nx: 0.1234, ny: -0.5678),
            events: [
                .keyDown(code: "KeyA", label: "A"),
                .keyDown(code: "Backslash", label: "\\"),
                .keyUp(code: "KeyA"),
                .mouseDown(button: .left),
                .mouseUp(button: .right)
            ]
        )
        let js = BridgeScriptBuilder.batchInput(batch)
        // Single IIFE targeting window.PotePupBridge
        XCTAssertTrue(js.hasPrefix("(function(b){if(!b)return;if(b.batchInput){b.batchInput("))
        XCTAssertTrue(js.hasSuffix("})(window.PotePupBridge);"))
        // Fast path payload
        XCTAssertTrue(js.contains("\"mouse\":{\"nx\":0.1234,\"ny\":-0.5678}"))
        XCTAssertTrue(js.contains("{\"t\":\"keyDown\",\"code\":\"KeyA\",\"label\":\"A\"}"))
        XCTAssertTrue(js.contains("{\"t\":\"keyDown\",\"code\":\"Backslash\",\"label\":\"\\\\\"}"))
        XCTAssertTrue(js.contains("{\"t\":\"keyUp\",\"code\":\"KeyA\"}"))
        XCTAssertTrue(js.contains("{\"t\":\"mouseDown\",\"button\":\"left\"}"))
        XCTAssertTrue(js.contains("{\"t\":\"mouseUp\",\"button\":\"right\"}"))
        // Backward-compatible fallback branch in the exact same single evaluateJavaScript
        XCTAssertTrue(js.contains("}else{b.onMouseMove?.(0.1234,-0.5678);b.onKeyDown?.(\"KeyA\",\"A\");b.onKeyDown?.(\"Backslash\",\"\\\\\");b.onKeyUp?.(\"KeyA\");b.onMouseDown?.(\"left\");b.onMouseUp?.(\"right\");}}"))
    }

    // MARK: - Anti-App-Nap Activity Keep-Alive State Machine

    func testActivityKeepAliveStateMachineTransitionsAndOverlap() {
        var sm = ActivityKeepAliveStateMachine()
        XCTAssertFalse(sm.shouldHoldActivity)
        XCTAssertFalse(sm.isHoldingActivity)

        // Start acquires once; duplicate start is no-op
        XCTAssertEqual(sm.start(), .acquire)
        XCTAssertTrue(sm.isHoldingActivity)
        XCTAssertEqual(sm.start(), .noChange)

        // Screen lock releases immediately
        XCTAssertEqual(sm.setScreenLocked(true), .release)
        XCTAssertFalse(sm.isHoldingActivity)

        // Overlapping display sleep while already locked is no-op
        XCTAssertEqual(sm.setScreenAsleep(true), .noChange)
        XCTAssertFalse(sm.shouldHoldActivity)

        // Unlocking while display is still asleep stays released
        XCTAssertEqual(sm.setScreenLocked(false), .noChange)
        XCTAssertFalse(sm.isHoldingActivity)

        // Display wakes -> immediately re-acquires keep-alive
        XCTAssertEqual(sm.setScreenAsleep(false), .acquire)
        XCTAssertTrue(sm.isHoldingActivity)

        // System sleep & wake
        XCTAssertEqual(sm.setSystemAsleep(true), .release)
        XCTAssertEqual(sm.setSystemAsleep(false), .acquire)

        // Session resign & become active
        XCTAssertEqual(sm.setSessionResigned(true), .release)
        XCTAssertEqual(sm.setSessionResigned(false), .acquire)

        // App termination releases cleanly
        XCTAssertEqual(sm.stop(), .release)
        XCTAssertFalse(sm.isHoldingActivity)
        XCTAssertEqual(sm.stop(), .noChange)
    }

    func testFastTypingDistinctKeysAndRapidDoubleTapHaveZeroThrottling() {
        var dedup = DualLayerKeyDeduplicator(minRepeatInterval: 0.075, hidEchoSuppressionWindow: 0.045)
        let keys = [
            KeyDescriptor(code: "KeyA", label: "A"),
            KeyDescriptor(code: "KeyS", label: "S"),
            KeyDescriptor(code: "KeyD", label: "D"),
            KeyDescriptor(code: "KeyF", label: "F"),
            KeyDescriptor(code: "KeyJ", label: "J")
        ]

        // 5 distinct keys pressed 5ms apart (200 keys/sec) -> zero drops, zero throttling
        for (idx, k) in keys.enumerated() {
            let t = 5.000 + Double(idx) * 0.005
            XCTAssertEqual(dedup.processKeyDown(k, channel: .hid, isHIDActive: true, at: t), .keyDown(k))
        }
        // Immediate keyUps -> zero delay pass-through
        for (idx, k) in keys.enumerated() {
            let t = 5.030 + Double(idx) * 0.004
            XCTAssertEqual(dedup.processKeyUp(k, channel: .hid, isHIDActive: true, at: t), .keyUp(k))
        }
        // Rapid double-tap on the same key (15ms apart) -> both taps fire cleanly
        let keyO = KeyDescriptor(code: "KeyO", label: "O")
        XCTAssertEqual(dedup.processKeyDown(keyO, channel: .hid, isHIDActive: true, at: 6.000), .keyDown(keyO))
        XCTAssertEqual(dedup.processKeyUp(keyO, channel: .hid, isHIDActive: true, at: 6.010), .keyUp(keyO))
        XCTAssertEqual(dedup.processKeyDown(keyO, channel: .hid, isHIDActive: true, at: 6.015), .keyDown(keyO))
        XCTAssertEqual(dedup.processKeyUp(keyO, channel: .hid, isHIDActive: true, at: 6.025), .keyUp(keyO))
    }

    // MARK: - Zero-IOSurface Fixed 1.5x Envelope Scaling (Visible Rect, Dynamic Hit-Test, Clamping, Eye Anchor)

    func testFixedEnvelopeVisiblePetRectAndDynamicHitTestAcrossAllScales() {
        XCTAssertEqual(WindowSizePreset.maxScale, 1.50, accuracy: 1e-6)
        XCTAssertEqual(WindowSizePreset.envelopeSize, CGSize(width: 540, height: 472))

        let envelope = CGRect(x: 400, y: 200, width: 540, height: 472)
        let cases: [(scale: CGFloat, expectedRatio: CGFloat, expectedW: CGFloat, expectedH: CGFloat)] = [
            (0.75, 0.50, 270, 236),
            (1.00, 2.0 / 3.0, 360, 472.0 * (2.0 / 3.0)),
            (1.25, 5.0 / 6.0, 450, 472.0 * (5.0 / 6.0)),
            (1.50, 1.00, 540, 472)
        ]

        for c in cases {
            XCTAssertEqual(WindowSizePreset.visualRatio(forScale: c.scale), c.expectedRatio, accuracy: 1e-6)
            let vis = CoordinateNormalizer.visiblePetFrame(in: envelope, scale: c.scale)
            XCTAssertEqual(vis.width, c.expectedW, accuracy: 1e-4)
            XCTAssertEqual(vis.height, c.expectedH, accuracy: 1e-4)
            // Always strictly center-anchored inside the fixed envelope
            XCTAssertEqual(vis.midX, envelope.midX, accuracy: 1e-4)
            XCTAssertEqual(vis.midY, envelope.midY, accuracy: 1e-4)

            // Center of pet always hits interactive core
            XCTAssertTrue(CoordinateNormalizer.isPointInInteractiveCore(
                cursor: CGPoint(x: envelope.midX, y: envelope.midY),
                envelopeFrame: envelope,
                scale: c.scale
            ))

            // Outer transparent margin (just inside envelope left/top edge) passes through whenever scale < 1.50
            if c.scale < 1.50 {
                let outerLeft = CGPoint(x: envelope.minX + 12, y: envelope.midY)
                let outerTop = CGPoint(x: envelope.midX, y: envelope.maxY - 12)
                let outerBottomRight = CGPoint(x: envelope.maxX - 12, y: envelope.minY + 12)
                XCTAssertFalse(CoordinateNormalizer.isPointInInteractiveCore(cursor: outerLeft, envelopeFrame: envelope, scale: c.scale))
                XCTAssertFalse(CoordinateNormalizer.isPointInInteractiveCore(cursor: outerTop, envelopeFrame: envelope, scale: c.scale))
                XCTAssertFalse(CoordinateNormalizer.isPointInInteractiveCore(cursor: outerBottomRight, envelopeFrame: envelope, scale: c.scale))
            }
        }

        // At 75%, a point inside envelope at x = minX + 100 (outside [135..405]) MUST pass through,
        // while a point at x = minX + 200 (inside [135..405]) MUST hit.
        XCTAssertFalse(CoordinateNormalizer.isPointInInteractiveCore(
            cursor: CGPoint(x: envelope.minX + 100, y: envelope.midY),
            envelopeFrame: envelope,
            scale: 0.75
        ))
        XCTAssertTrue(CoordinateNormalizer.isPointInInteractiveCore(
            cursor: CGPoint(x: envelope.minX + 200, y: envelope.midY),
            envelopeFrame: envelope,
            scale: 0.75
        ))
    }

    func testFixedEnvelopeAllowsFlushEdgeDockingAndCenterAnchoredScaling() {
        let screen = CGRect(x: 0, y: 60, width: 1440, height: 840) // Dock occupies y=0..60

        // At 75% (visible 270x236 inside 540x472 envelope), dragging toward bottom-right corner
        // must allow the visible pet to touch (maxX=1440, minY=60) even though envelope overhangs.
        let farBottomRightEnvelope = CGPoint(x: 1300, y: -200)
        let clamped75 = CoordinateNormalizer.clampDraggedEnvelopeOrigin(
            farBottomRightEnvelope,
            scale: 0.75,
            visibleFrames: [screen],
            primaryVisibleFrame: screen
        )
        XCTAssertEqual(clamped75.visibleOrigin.x, 1440 - 270, accuracy: 1e-4)
        XCTAssertEqual(clamped75.visibleOrigin.y, 60, accuracy: 1e-4)
        // Envelope origin extends cleanly into the transparent overhang (-135, -118)
        XCTAssertEqual(clamped75.envelopeOrigin.x, (1440 - 270) - 135, accuracy: 1e-4)
        XCTAssertEqual(clamped75.envelopeOrigin.y, 60 - 118, accuracy: 1e-4)

        // Scaling in the center of the screen keeps envelope stationary (didMove == false, 0 drift)
        let midEnvelope = CGRect(x: 450, y: 240, width: 540, height: 472)
        let stayCentered = CoordinateNormalizer.clampedEnvelopeOriginForScaleChange(
            currentEnvelopeFrame: midEnvelope,
            newScale: 1.25,
            visibleFrames: [screen],
            primaryVisibleFrame: screen
        )
        XCTAssertFalse(stayCentered.didMove)
        XCTAssertEqual(stayCentered.envelopeOrigin, midEnvelope.origin)

        // Growing from flush-docked 75% to 150% shifts origin ONLY (never size) so pet stays fully inside screen
        let docked75Frame = CGRect(origin: clamped75.envelopeOrigin, size: WindowSizePreset.envelopeSize)
        let grown150 = CoordinateNormalizer.clampedEnvelopeOriginForScaleChange(
            currentEnvelopeFrame: docked75Frame,
            newScale: 1.50,
            visibleFrames: [screen],
            primaryVisibleFrame: screen
        )
        XCTAssertTrue(grown150.didMove)
        XCTAssertEqual(grown150.visibleOrigin.x, 1440 - 540, accuracy: 1e-4)
        XCTAssertEqual(grown150.visibleOrigin.y, 60, accuracy: 1e-4)
        XCTAssertEqual(grown150.envelopeOrigin, grown150.visibleOrigin)
    }

    func testEyeAnchorPrecisionAcrossAllScalesInFixedEnvelope() {
        let screen = CGRect(x: 0, y: 0, width: 1440, height: 900)
        let envelope = CGRect(x: 500, y: 180, width: 540, height: 472)

        for scale: CGFloat in [0.75, 1.00, 1.25, 1.50] {
            let vis = CoordinateNormalizer.visiblePetFrame(in: envelope, scale: scale)
            let exactEye = CGPoint(
                x: vis.minX + vis.width * CoordinateNormalizer.eyeAnchorXFraction,
                y: vis.minY + vis.height * (1.0 - CoordinateNormalizer.eyeAnchorYFromTopFraction)
            )
            let gazeAtEye = CoordinateNormalizer.normalizeRelativeToPet(
                cursor: exactEye,
                envelopeFrame: envelope,
                scale: scale,
                screenFrames: [screen]
            )
            XCTAssertEqual(gazeAtEye.nx, 0.0, accuracy: 1e-6, "nx mismatch at scale \(scale)")
            XCTAssertEqual(gazeAtEye.ny, 0.0, accuracy: 1e-6, "ny mismatch at scale \(scale)")

            // Offset right (+rx/2) and down (-ry/2 in AppKit Y) -> (+0.5, +0.5)
            let rx = max(Double(vis.width) * 0.95, Double(screen.width) * 0.35)
            let ry = max(Double(vis.height) * 0.95, Double(screen.height) * 0.35)
            let gazeOffset = CoordinateNormalizer.normalizeRelativeToPet(
                cursor: CGPoint(x: Double(exactEye.x) + rx * 0.5, y: Double(exactEye.y) - ry * 0.5),
                envelopeFrame: envelope,
                scale: scale,
                screenFrames: [screen]
            )
            XCTAssertEqual(gazeOffset.nx, 0.5, accuracy: 1e-6, "offset nx mismatch at scale \(scale)")
            XCTAssertEqual(gazeOffset.ny, 0.5, accuracy: 1e-6, "offset ny mismatch at scale \(scale)")
        }
    }

    // MARK: - 120Hz ScaleCoalescer & 250ms UserDefaults Debounce Persistence

    func testScaleCoalescer120HzOverwriteAndMaxInFlightBackpressure() {
        var coalescer = ScaleCoalescer(activeInterval: 1.0 / 120.0, epsilon: 0.0004)

        // First scale update flushes immediately
        XCTAssertTrue(coalescer.enqueue(scale: 0.80, at: 10.000))
        XCTAssertEqual(coalescer.nextFlushDelay(at: 10.000), 0)
        let first = coalescer.popReadyScale(at: 10.000)
        XCTAssertNotNil(first)
        XCTAssertEqual(Double(first?.scale ?? 0), 0.80, accuracy: 1e-6)
        XCTAssertEqual(Double(first?.visualRatio ?? 0), 0.80 / 1.50, accuracy: 1e-6)
        XCTAssertTrue(coalescer.isInFlight)
        XCTAssertEqual(coalescer.telemetry.maxInFlight, 1)

        // While in-flight, rapid slider ticks O(1)-overwrite to latest scale; backpressure blocks 2nd flush
        XCTAssertTrue(coalescer.enqueue(scale: 0.95, at: 10.002))
        XCTAssertTrue(coalescer.enqueue(scale: 1.12, at: 10.004))
        XCTAssertTrue(coalescer.enqueue(scale: 1.35, at: 10.006))
        XCTAssertNil(coalescer.nextFlushDelay(at: 10.015))
        XCTAssertNil(coalescer.popReadyScale(at: 10.015, force: true))
        XCTAssertEqual(coalescer.telemetry.maxInFlight, 1)

        // Release in-flight gate -> next flush pops ONLY latest 1.35
        coalescer.completeInFlight()
        XCTAssertEqual(coalescer.nextFlushDelay(at: 10.015), 0)
        let second = coalescer.popReadyScale(at: 10.015)
        XCTAssertEqual(Double(second?.scale ?? 0), 1.35, accuracy: 1e-6)
        XCTAssertEqual(Double(second?.visualRatio ?? 0), 0.90, accuracy: 1e-6)
        coalescer.completeInFlight()

        // Sub-epsilon redundant update is ignored
        XCTAssertFalse(coalescer.enqueue(scale: 1.3502, at: 10.030))
        XCTAssertEqual(coalescer.telemetry.rawUpdates, 5)
        XCTAssertEqual(coalescer.telemetry.flushedUpdates, 2)
        XCTAssertEqual(coalescer.telemetry.maxInFlight, 1)
    }

    func testScalePersistenceDebouncerAndPreferencesStore250msFlush() {
        // 1. Deterministic state-machine verification (zero sleeps)
        var debouncer = ScalePersistenceDebouncer(delay: 0.250)
        XCTAssertFalse(debouncer.hasPendingWrite)

        // 90 rapid updates every 16ms across 1.44s -> ZERO flushes during drag
        for i in 0..<90 {
            let t = 1.0 + Double(i) * 0.016
            let s = CGFloat(0.75 + Double(i) * (0.60 / 89.0))
            debouncer.schedule(scale: s, visibleOrigin: CGPoint(x: 900 + i, y: 80), at: t)
            XCTAssertNil(debouncer.popIfDue(at: t + 0.015))
        }
        XCTAssertEqual(debouncer.flushCount, 0)
        XCTAssertTrue(debouncer.hasPendingWrite)

        let lastTick = 1.0 + 89.0 * 0.016
        XCTAssertNil(debouncer.popIfDue(at: lastTick + 0.240))
        let due = debouncer.popIfDue(at: lastTick + 0.251)
        XCTAssertNotNil(due)
        XCTAssertEqual(Double(due?.scale ?? 0), 1.35, accuracy: 1e-3)
        XCTAssertEqual(debouncer.flushCount, 1)
        XCTAssertFalse(debouncer.hasPendingWrite)

        // Force flush (e.g. preferences window close / app terminate) writes immediately before 250ms
        debouncer.schedule(scale: 1.10, visibleOrigin: CGPoint(x: 700, y: 120), at: 10.0)
        let forced = debouncer.flushNow()
        XCTAssertEqual(Double(forced?.scale ?? 0), 1.10, accuracy: 1e-6)
        XCTAssertEqual(forced?.visibleOrigin, CGPoint(x: 700, y: 120))
        XCTAssertEqual(debouncer.flushCount, 2)
        XCTAssertNil(debouncer.flushNow())

        // 2. Real PreferencesStore debounced write + forced flush against isolated UserDefaults suite
        let suiteName = "com.potepup.tests.scale.\(UUID().uuidString)"
        guard let defaults = UserDefaults(suiteName: suiteName) else {
            XCTFail("Failed to create isolated UserDefaults suite")
            return
        }
        defer { defaults.removePersistentDomain(forName: suiteName) }

        let store = PreferencesStore(defaults: defaults)
        store.resetScaleDiskWriteCount()
        for step in 0..<30 {
            let s = CGFloat(0.75 + Double(step) * 0.02)
            store.setScaleDebounced(s, visibleOrigin: CGPoint(x: 820, y: 90), delay: 0.250)
        }
        // In-memory scale reflects latest immediately while disk writes remain 0
        XCTAssertEqual(store.scale, 1.33, accuracy: 1e-4)
        XCTAssertEqual(store.scaleDiskWriteCount, 0)
        XCTAssertNil(defaults.object(forKey: PotePupDefaultsKey.scale))

        // Force flush persists exactly once to UserDefaults
        XCTAssertTrue(store.flushPendingScalePersistence())
        XCTAssertEqual(store.scaleDiskWriteCount, 1)
        XCTAssertEqual(defaults.double(forKey: PotePupDefaultsKey.scale), 1.33, accuracy: 1e-4)
        XCTAssertEqual(defaults.double(forKey: PotePupDefaultsKey.windowOriginX), 820, accuracy: 1e-4)
        XCTAssertEqual(defaults.double(forKey: PotePupDefaultsKey.windowOriginY), 90, accuracy: 1e-4)
        // Second flush is a no-op
        XCTAssertFalse(store.flushPendingScalePersistence())
        XCTAssertEqual(store.scaleDiskWriteCount, 1)
    }

    // MARK: - BridgeScriptBuilder Forward & Backward Compatible GPU setScale

    func testBridgeScriptBuilderSetScaleForwardAndBackwardCompatibility() {
        let js = BridgeScriptBuilder.setScale(1.00, visualRatio: 1.00 / 1.50)
        // Forward-compatible fast path when renderer implements PotePupBridge.setScale(scale, ratio),
        // clearing any pre-paint fallback transform to prevent double-scaling.
        XCTAssertTrue(js.contains("if(b&&typeof b.setScale===\"function\")"))
        XCTAssertTrue(js.contains("b.setScale(1.0000,0.66667);return;"))
        XCTAssertTrue(js.contains("ppFallbackScale"))
        // Backward-compatible GPU compositor-only scale3d fallback on #pet-stage with transition:none
        XCTAssertTrue(js.contains("document.getElementById(\"pet-stage\")"))
        XCTAssertTrue(js.contains("el.style.transition=\"none\""))
        XCTAssertTrue(js.contains("el.style.transformOrigin=\"center center\""))
        XCTAssertTrue(js.contains("el.style.transform=\"translate3d(0,0,0) scale3d(0.66667,0.66667,1)\""))

        // Initial sync script also applies initial visual ratio after setOptions
        let state = HostBridgeState(
            breed: .golden,
            showBubbles: true,
            scale: 0.75,
            clickThrough: false,
            optionDragActive: false,
            idleAutoPant: true,
            showPeripherals: true,
            accessibilityGranted: true,
            rendererDescription: "bundled"
        )
        let syncJS = BridgeScriptBuilder.initialSyncScript(state: state)
        XCTAssertTrue(syncJS.contains("b.setScale(0.7500,0.50000)"))
        XCTAssertTrue(syncJS.contains("scale3d(0.50000,0.50000,1)"))
    }

    // MARK: - Fullscreen Transparent Frisbee Arena Geometry (Zero-Jump AppKit <-> Web)

    func testFrisbeeArenaGeometryZeroPixelJumpAcrossPrimaryDockAndNegativeMultiDisplay() {
        // 1. Primary screen (no insets)
        let primaryArena = CGRect(x: 0, y: 0, width: 1440, height: 900)
        let home1 = CGRect(x: 872, y: 24, width: 540, height: 472) // mid = (1142, 260)
        let layout1 = FrisbeeArenaGeometry.activeLayout(
            homeFrame: home1,
            arenaFrame: primaryArena,
            visualRatio: 2.0 / 3.0
        )
        XCTAssertTrue(layout1.active)
        XCTAssertEqual(layout1.arenaWidth, 1440, accuracy: 1e-6)
        XCTAssertEqual(layout1.arenaHeight, 900, accuracy: 1e-6)
        XCTAssertEqual(layout1.deskX, 1142, accuracy: 1e-6)
        XCTAssertEqual(layout1.deskY, 900 - 260, accuracy: 1e-6)
        XCTAssertEqual(layout1.visualRatio, 2.0 / 3.0, accuracy: 1e-6)

        // 2. Visible frame with bottom Dock (68pt) + top menu bar (38pt on notch Mac)
        let notchVisible = CGRect(x: 0, y: 68, width: 1512, height: 876) // maxY = 944
        let home2 = CGRect(x: 920, y: 92, width: 540, height: 472) // mid = (1190, 328)
        let layout2 = FrisbeeArenaGeometry.activeLayout(
            homeFrame: home2,
            arenaFrame: notchVisible,
            visualRatio: 0.50
        )
        XCTAssertEqual(layout2.arenaWidth, 1512, accuracy: 1e-6)
        XCTAssertEqual(layout2.arenaHeight, 876, accuracy: 1e-6)
        XCTAssertEqual(layout2.deskX, 1190, accuracy: 1e-6)
        XCTAssertEqual(layout2.deskY, 944 - 328, accuracy: 1e-6)
        // Verify inverse AppKit screen coordinate matches home2 center with 0.000pt error
        let reconstructedAppKitX = notchVisible.minX + CGFloat(layout2.deskX)
        let reconstructedAppKitY = notchVisible.maxY - CGFloat(layout2.deskY)
        XCTAssertEqual(reconstructedAppKitX, home2.midX, accuracy: 1e-6)
        XCTAssertEqual(reconstructedAppKitY, home2.midY, accuracy: 1e-6)

        // 3. Secondary external monitor positioned at negative X & negative Y coordinates
        let leftNegativeArena = CGRect(x: -1920, y: -120, width: 1920, height: 1055) // maxY = 935
        let home3 = CGRect(x: -700, y: 40, width: 540, height: 472) // mid = (-430, 276)
        let layout3 = FrisbeeArenaGeometry.activeLayout(
            homeFrame: home3,
            arenaFrame: leftNegativeArena,
            visualRatio: 1.0
        )
        XCTAssertEqual(layout3.deskX, -430 - (-1920), accuracy: 1e-6) // 1490
        XCTAssertEqual(layout3.deskY, 935 - 276, accuracy: 1e-6)      // 659
        XCTAssertEqual(leftNegativeArena.minX + CGFloat(layout3.deskX), home3.midX, accuracy: 1e-6)
        XCTAssertEqual(leftNegativeArena.maxY - CGFloat(layout3.deskY), home3.midY, accuracy: 1e-6)

        // 4. Collapsed compact layout (`active: false`)
        let collapsed = FrisbeeArenaGeometry.inactiveLayout(homeFrame: home1, visualRatio: 0.75)
        XCTAssertFalse(collapsed.active)
        XCTAssertEqual(collapsed.arenaWidth, 540, accuracy: 1e-6)
        XCTAssertEqual(collapsed.arenaHeight, 472, accuracy: 1e-6)
        XCTAssertEqual(collapsed.deskX, 270, accuracy: 1e-6)
        XCTAssertEqual(collapsed.deskY, 236, accuracy: 1e-6)
        XCTAssertEqual(collapsed.visualRatio, 0.75, accuracy: 1e-6)
    }

    func testFrisbeePickThrowTargetSpaciousSideVelocityRespectAndSafeClamping() {
        let arena = CGRect(x: 0, y: 40, width: 1440, height: 860)

        // 1. Pet docked near right edge -> automatically throws far to the spacious LEFT side
        let rightDockedHome = CGRect(x: 880, y: 64, width: 540, height: 472) // deskX = 1150
        let rightLayout = FrisbeeArenaGeometry.activeLayout(homeFrame: rightDockedHome, arenaFrame: arena, visualRatio: 0.67)
        let autoLeft = FrisbeeArenaGeometry.pickThrowTarget(layout: rightLayout, mode: .auto)
        XCTAssertLessThan(autoLeft.targetX, rightLayout.deskX - 350.0)
        XCTAssertGreaterThanOrEqual(autoLeft.targetX, FrisbeeArenaGeometry.defaultHorizontalMargin)
        XCTAssertLessThanOrEqual(autoLeft.targetX, 1440 - FrisbeeArenaGeometry.defaultHorizontalMargin)
        XCTAssertGreaterThanOrEqual(autoLeft.targetY, FrisbeeArenaGeometry.defaultTopMargin)
        XCTAssertLessThanOrEqual(autoLeft.targetY, 860 - FrisbeeArenaGeometry.defaultBottomMargin)
        XCTAssertNil(autoLeft.vx)
        XCTAssertNil(autoLeft.vy)

        // 2. Pet docked near left edge -> automatically throws far to the spacious RIGHT side
        let leftDockedHome = CGRect(x: 20, y: 64, width: 540, height: 472) // deskX = 290
        let leftLayout = FrisbeeArenaGeometry.activeLayout(homeFrame: leftDockedHome, arenaFrame: arena, visualRatio: 0.67)
        let autoRight = FrisbeeArenaGeometry.pickThrowTarget(layout: leftLayout, mode: .auto)
        XCTAssertGreaterThan(autoRight.targetX, leftLayout.deskX + 350.0)
        XCTAssertLessThanOrEqual(autoRight.targetX, 1440 - FrisbeeArenaGeometry.defaultHorizontalMargin)

        // 3. Respects explicit vx/vy flick direction even when opposite of spacious side
        let centerHome = CGRect(x: 450, y: 120, width: 540, height: 472) // deskX = 720
        let centerLayout = FrisbeeArenaGeometry.activeLayout(homeFrame: centerHome, arenaFrame: arena, visualRatio: 0.80)
        let flickRightUp = FrisbeeArenaGeometry.pickThrowTarget(
            layout: centerLayout,
            mode: .auto,
            vx: 650.0,
            vy: -320.0
        )
        let flickLeftDown = FrisbeeArenaGeometry.pickThrowTarget(
            layout: centerLayout,
            mode: .auto,
            vx: -650.0,
            vy: 320.0
        )
        XCTAssertGreaterThan(flickRightUp.targetX, centerLayout.deskX)
        XCTAssertLessThan(flickLeftDown.targetX, centerLayout.deskX)
        XCTAssertLessThan(flickRightUp.targetY, flickLeftDown.targetY)
        XCTAssertEqual(flickRightUp.vx ?? 0, 650.0, accuracy: 1e-6)
        XCTAssertEqual(flickRightUp.vy ?? 0, -320.0, accuracy: 1e-6)

        // 4. Midair target sits higher (smaller Web Y) than ground target
        let midairTarget = FrisbeeArenaGeometry.pickThrowTarget(layout: rightLayout, mode: .midair)
        let groundTarget = FrisbeeArenaGeometry.pickThrowTarget(layout: rightLayout, mode: .ground)
        XCTAssertLessThan(midairTarget.targetY, groundTarget.targetY)

        // 5. Extreme velocity & NaN/Inf clamping strictly stays within safe screen margins
        let extreme = FrisbeeArenaGeometry.pickThrowTarget(
            layout: centerLayout,
            mode: .midair,
            vx: -999999.0,
            vy: -999999.0
        )
        XCTAssertGreaterThanOrEqual(extreme.targetX, FrisbeeArenaGeometry.defaultHorizontalMargin)
        XCTAssertLessThanOrEqual(extreme.targetX, 1440 - FrisbeeArenaGeometry.defaultHorizontalMargin)
        XCTAssertGreaterThanOrEqual(extreme.targetY, FrisbeeArenaGeometry.defaultTopMargin)
        XCTAssertLessThanOrEqual(extreme.targetY, 860 - FrisbeeArenaGeometry.defaultBottomMargin)

        let nanSafe = FrisbeeArenaGeometry.pickThrowTarget(
            layout: rightLayout,
            mode: .auto,
            vx: .nan,
            vy: .infinity
        )
        XCTAssertNil(nanSafe.vx)
        XCTAssertNil(nanSafe.vy)
        XCTAssertTrue(nanSafe.targetX.isFinite)
        XCTAssertTrue(nanSafe.targetY.isFinite)
    }

    // MARK: - Fullscreen Frisbee Arena State Machine (Re-entry, Timeout, Lock/Reset Collapse)

    func testFrisbeeArenaStateMachineExpandRethrowVisualRatioAndNormalFinish() {
        var sm = FrisbeeArenaStateMachine(safetyTimeout: 8.0)
        XCTAssertFalse(sm.isActive)
        XCTAssertNil(sm.savedHomeFrame)

        let compactHome = CGRect(x: 860, y: 80, width: 540, height: 472)
        let arenaFrame = CGRect(x: 0, y: 40, width: 1440, height: 860)

        // 1. Initial throw expands to fullscreen and saves compact `homeFrame`
        let cmd1 = sm.beginThrow(
            mode: .auto,
            homeFrame: compactHome,
            arenaFrame: arenaFrame,
            visualRatio: 2.0 / 3.0,
            at: 100.0
        )
        guard case .expandAndThrow(let h1, let a1, let l1, let t1, let to1) = cmd1 else {
            return XCTFail("Expected expandAndThrow on idle state")
        }
        XCTAssertEqual(h1, compactHome)
        XCTAssertEqual(a1, arenaFrame)
        XCTAssertTrue(l1.active)
        XCTAssertEqual(t1.mode, .auto)
        XCTAssertEqual(to1, 8.0, accuracy: 1e-6)
        XCTAssertTrue(sm.isActive)
        XCTAssertEqual(sm.savedHomeFrame, compactHome)
        XCTAssertEqual(sm.currentSession?.deadline ?? 0, 108.0, accuracy: 1e-6)
        XCTAssertEqual(sm.currentSession?.throwCount, 1)

        // 2. Re-entry throw while active (even if caller passes the fullscreen `arenaFrame` as `homeFrame`!)
        //    MUST NEVER overwrite `savedHomeFrame`, and MUST refresh the 8.0s watchdog deadline.
        let cmd2 = sm.beginThrow(
            mode: .midair,
            homeFrame: arenaFrame, // intentionally pass fullscreen frame to verify protection
            arenaFrame: arenaFrame,
            visualRatio: 2.0 / 3.0,
            vx: -300,
            vy: -120,
            at: 104.5
        )
        guard case .rethrowInActiveArena(let l2, let t2, let to2) = cmd2 else {
            return XCTFail("Expected rethrowInActiveArena during active session")
        }
        XCTAssertEqual(to2, 8.0, accuracy: 1e-6)
        XCTAssertEqual(t2.mode, .midair)
        XCTAssertEqual(sm.savedHomeFrame, compactHome) // NOT polluted!
        XCTAssertEqual(l2.deskX, Double(compactHome.midX - arenaFrame.minX), accuracy: 1e-6)
        XCTAssertEqual(l2.deskY, Double(arenaFrame.maxY - compactHome.midY), accuracy: 1e-6)
        XCTAssertEqual(sm.currentSession?.deadline ?? 0, 112.5, accuracy: 1e-6)
        XCTAssertEqual(sm.currentSession?.throwCount, 2)

        // 3. User drags scale slider mid-chase -> updates `visualRatio` without polluting `savedHomeFrame`
        let updatedLayout = sm.updateVisualRatio(0.90)
        XCTAssertNotNil(updatedLayout)
        XCTAssertEqual(updatedLayout?.visualRatio ?? 0, 0.90, accuracy: 1e-6)
        XCTAssertEqual(sm.savedHomeFrame, compactHome)

        // 4. Renderer posts `frisbeeFinished` -> collapses cleanly to original `compactHome` with latest `visualRatio`
        let finish = sm.handleRendererFinished()
        XCTAssertNotNil(finish)
        XCTAssertEqual(finish?.homeFrame, compactHome)
        XCTAssertEqual(finish?.reason, .rendererFinished)
        XCTAssertEqual(finish?.layout.active, false)
        XCTAssertEqual(finish?.layout.arenaWidth ?? 0, 540, accuracy: 1e-6)
        XCTAssertEqual(finish?.layout.arenaHeight ?? 0, 472, accuracy: 1e-6)
        XCTAssertEqual(finish?.layout.deskX ?? 0, 270, accuracy: 1e-6)
        XCTAssertEqual(finish?.layout.deskY ?? 0, 236, accuracy: 1e-6)
        XCTAssertEqual(finish?.layout.visualRatio ?? 0, 0.90, accuracy: 1e-6)
        XCTAssertFalse(sm.isActive)
        XCTAssertNil(sm.savedHomeFrame)
        // Duplicate finish is a safe no-op
        XCTAssertNil(sm.handleRendererFinished())
    }

    func testFrisbeeArenaStateMachineSafetyTimeoutAndForcedCancelTransitions() {
        var sm = FrisbeeArenaStateMachine(safetyTimeout: 8.0)
        let compactHome = CGRect(x: 700, y: 120, width: 540, height: 472)
        let arenaFrame = CGRect(x: 0, y: 0, width: 1440, height: 900)

        // 1. 8.0s native safety timeout fallback
        _ = sm.beginThrow(mode: .ground, homeFrame: compactHome, arenaFrame: arenaFrame, visualRatio: 0.75, at: 50.0)
        XCTAssertNil(sm.handleTimeoutIfDue(at: 57.99))
        XCTAssertTrue(sm.isActive)

        let timedOut = sm.handleTimeoutIfDue(at: 58.00)
        XCTAssertNotNil(timedOut)
        XCTAssertEqual(timedOut?.reason, .safetyTimeout)
        XCTAssertEqual(timedOut?.homeFrame, compactHome)
        XCTAssertEqual(timedOut?.layout.active, false)
        XCTAssertFalse(sm.isActive)

        // 2. Screen lock / display sleep / reset position forced safe collapse
        let cancelReasons: [FrisbeeArenaStateMachine.CollapseReason] = [
            .screenLocked,
            .displayAsleep,
            .systemAsleep,
            .sessionResigned,
            .resetPosition,
            .screenParametersChanged
        ]
        for (idx, reason) in cancelReasons.enumerated() {
            _ = sm.beginThrow(
                mode: .auto,
                homeFrame: compactHome,
                arenaFrame: arenaFrame,
                visualRatio: 0.67,
                at: 200.0 + Double(idx) * 10.0
            )
            XCTAssertTrue(sm.isActive)
            let collapsed = sm.cancel(reason: reason)
            XCTAssertEqual(collapsed?.reason, reason)
            XCTAssertEqual(collapsed?.homeFrame, compactHome)
            XCTAssertEqual(collapsed?.layout.active, false)
            XCTAssertFalse(sm.isActive)
            // Cancelling while already idle returns nil
            XCTAssertNil(sm.cancel(reason: reason))
        }
    }

    // MARK: - BridgeScriptBuilder Frisbee Optional-Chaining Scripts

    func testBridgeScriptBuilderFrisbeeArenaAndThrowUseOptionalChaining() {
        XCTAssertEqual(FrisbeeThrowMode(rawOrDefault: nil), .auto)
        XCTAssertEqual(FrisbeeThrowMode(rawOrDefault: "MIDAIR"), .midair)
        XCTAssertEqual(FrisbeeThrowMode(rawOrDefault: "ground"), .ground)
        XCTAssertEqual(FrisbeeThrowMode(rawOrDefault: "unknown"), .auto)

        let activeLayout = FrisbeeArenaLayout(
            active: true,
            arenaWidth: 1440,
            arenaHeight: 875,
            deskX: 1142,
            deskY: 555,
            visualRatio: 2.0 / 3.0
        )
        let layoutJS = BridgeScriptBuilder.setArenaLayout(activeLayout)
        XCTAssertTrue(layoutJS.hasPrefix("window.PotePupBridge?.setArenaLayout?.({"))
        XCTAssertTrue(layoutJS.contains("\"active\":true"))
        XCTAssertTrue(layoutJS.contains("\"arenaWidth\":1440.00"))
        XCTAssertTrue(layoutJS.contains("\"arenaHeight\":875.00"))
        XCTAssertTrue(layoutJS.contains("\"deskX\":1142.00"))
        XCTAssertTrue(layoutJS.contains("\"deskY\":555.00"))
        XCTAssertTrue(layoutJS.contains("\"visualRatio\":0.66667"))

        // Menu throw (no vx/vy)
        let menuTarget = FrisbeeThrowTarget(mode: .midair, targetX: 340.5, targetY: 220.25)
        let menuThrowJS = BridgeScriptBuilder.throwFrisbee(menuTarget)
        XCTAssertEqual(
            menuThrowJS,
            "window.PotePupBridge?.throwFrisbee?.({\"mode\":\"midair\",\"targetX\":340.50,\"targetY\":220.25});"
        )

        // Renderer flick throw (with vx/vy passthrough)
        let flickTarget = FrisbeeThrowTarget(mode: .auto, targetX: 280.0, targetY: 310.0, vx: -520.5, vy: -140.0)
        let flickThrowJS = BridgeScriptBuilder.throwFrisbee(flickTarget)
        XCTAssertTrue(flickThrowJS.hasPrefix("window.PotePupBridge?.throwFrisbee?.({"))
        XCTAssertTrue(flickThrowJS.contains("\"mode\":\"auto\""))
        XCTAssertTrue(flickThrowJS.contains("\"targetX\":280.00"))
        XCTAssertTrue(flickThrowJS.contains("\"targetY\":310.00"))
        XCTAssertTrue(flickThrowJS.contains("\"vx\":-520.50"))
        XCTAssertTrue(flickThrowJS.contains("\"vy\":-140.00"))

        // Atomic expand + throw & atomic collapse + scale resync
        let atomicExpand = BridgeScriptBuilder.expandAndThrowFrisbee(layout: activeLayout, target: menuTarget)
        XCTAssertEqual(atomicExpand, layoutJS + menuThrowJS)

        let inactiveLayout = FrisbeeArenaGeometry.inactiveLayout(
            homeFrame: CGRect(x: 872, y: 84, width: 540, height: 472),
            visualRatio: 2.0 / 3.0
        )
        let atomicCollapse = BridgeScriptBuilder.collapseFrisbeeArena(layout: inactiveLayout, scale: 1.0)
        XCTAssertTrue(atomicCollapse.contains("window.PotePupBridge?.setArenaLayout?.({\"active\":false,\"arenaWidth\":540.00,\"arenaHeight\":472.00,\"deskX\":270.00,\"deskY\":236.00,\"visualRatio\":0.66667});"))
        XCTAssertTrue(atomicCollapse.contains("b.setScale(1.0000,0.66667)"))
    }

    // MARK: - Desk Mini-Frisbee Prop Hit Zone & Window-Drag Non-Conflict (75% / 100% / 150%)

    func testDeskFrisbeePropHitZoneAndDragPassthroughAcross75_100_150Scales() {
        let envelope = CGRect(x: 860, y: 80, width: 540, height: 472)
        let stageW = WindowSizePreset.logicalCanvasSize.width
        let stageH = WindowSizePreset.logicalCanvasSize.height

        for scale: CGFloat in [0.75, 1.00, 1.50] {
            let visible = CoordinateNormalizer.visiblePetFrame(in: envelope, scale: scale)
            let center = CoordinateNormalizer.deskFrisbeeCenter(in: envelope, scale: scale)
            let hitRect = CoordinateNormalizer.deskFrisbeeHitRect(in: envelope, scale: scale)

            // Exact center of desk mini-frisbee (logical 186, 426) MUST hit BOTH interactive core and prop passthrough
            XCTAssertTrue(
                CoordinateNormalizer.isPointInInteractiveCore(cursor: center, envelopeFrame: envelope, scale: scale),
                "Desk frisbee center must be inside interactive core at scale \(scale)"
            )
            XCTAssertTrue(
                CoordinateNormalizer.isPointInDeskFrisbeeProp(cursor: center, envelopeFrame: envelope, scale: scale),
                "Desk frisbee center must pass mouse events to WebView at scale \(scale)"
            )

            // All 4 cardinal points of the SVG hit ellipse (rx=35, ry=21) MUST be 100% covered
            let svgRxPts = visible.width * (35.0 / stageW)
            let svgRyPts = visible.height * (21.0 / stageH)
            let samplePoints: [CGPoint] = [
                CGPoint(x: center.x - svgRxPts, y: center.y),
                CGPoint(x: center.x + svgRxPts, y: center.y),
                CGPoint(x: center.x, y: center.y - svgRyPts),
                CGPoint(x: center.x, y: center.y + svgRyPts),
                CGPoint(x: center.x - svgRxPts * 0.68, y: center.y + svgRyPts * 0.68),
                CGPoint(x: center.x + svgRxPts * 0.68, y: center.y - svgRyPts * 0.68)
            ]
            for pt in samplePoints {
                XCTAssertTrue(hitRect.contains(pt), "Sample point must sit inside deskFrisbeeHitRect at scale \(scale)")
                XCTAssertTrue(
                    CoordinateNormalizer.isPointInInteractiveCore(cursor: pt, envelopeFrame: envelope, scale: scale),
                    "Desk frisbee edge \(pt) must sit inside interactive core at scale \(scale)"
                )
                XCTAssertTrue(
                    CoordinateNormalizer.isPointInDeskFrisbeeProp(cursor: pt, envelopeFrame: envelope, scale: scale),
                    "Desk frisbee edge \(pt) must pass mouse to WebView at scale \(scale)"
                )
            }

            // Dog body center (logical 270, 220) MUST hit interactive core (for window drag)
            // and MUST NOT trigger frisbee prop passthrough!
            let dogBodyCenter = CGPoint(
                x: visible.minX + visible.width * (270.0 / stageW),
                y: visible.minY + visible.height * (1.0 - 220.0 / stageH)
            )
            XCTAssertTrue(
                CoordinateNormalizer.isPointInInteractiveCore(cursor: dogBodyCenter, envelopeFrame: envelope, scale: scale),
                "Dog body must stay inside interactive core at scale \(scale)"
            )
            XCTAssertFalse(
                CoordinateNormalizer.isPointInDeskFrisbeeProp(cursor: dogBodyCenter, envelopeFrame: envelope, scale: scale),
                "Dog body must keep native window drag behavior at scale \(scale)"
            )

            // Outer transparent margin (outside visiblePetFrame) MUST remain click-through (false) for 75% & 100%
            if scale < 1.49 {
                let outerLeft = CGPoint(x: envelope.minX + 18, y: envelope.midY)
                let outerBottomLeft = CGPoint(x: envelope.minX + 18, y: envelope.minY + 18)
                XCTAssertFalse(
                    CoordinateNormalizer.isPointInInteractiveCore(cursor: outerLeft, envelopeFrame: envelope, scale: scale),
                    "Outer transparent margin must pass through at scale \(scale)"
                )
                XCTAssertFalse(
                    CoordinateNormalizer.isPointInDeskFrisbeeProp(cursor: outerLeft, envelopeFrame: envelope, scale: scale),
                    "Outer transparent margin must not hit frisbee prop at scale \(scale)"
                )
                XCTAssertFalse(
                    CoordinateNormalizer.isPointInInteractiveCore(cursor: outerBottomLeft, envelopeFrame: envelope, scale: scale),
                    "Outer transparent bottom-left corner must pass through at scale \(scale)"
                )
            }
        }
    }

    // MARK: - Two-Stage Grab -> Fling -> Chase Lifecycle & 10s / 18s Dual Watchdog Tests

    func testFrisbeeThreePhaseLifecycleGrabbingNoClickThroughThenChasingFullClickThroughAndIdle() {
        var sm = FrisbeeArenaStateMachine()
        XCTAssertEqual(FrisbeeArenaStateMachine.defaultGrabTimeout, 10.0, accuracy: 1e-6)
        XCTAssertEqual(FrisbeeArenaStateMachine.defaultChaseTimeout, 18.0, accuracy: 1e-6)
        XCTAssertEqual(FrisbeeArenaStateMachine.defaultSafetyTimeout, 18.0, accuracy: 1e-6)
        XCTAssertEqual(sm.mode, .idle)
        XCTAssertFalse(sm.isActive)
        XCTAssertFalse(sm.isGrabbing)
        XCTAssertFalse(sm.isChasing)
        XCTAssertFalse(sm.shouldIgnoreMouseEvents)
        XCTAssertFalse(sm.mode.passesFullscreenDragToWebView)

        let compactHome = CGRect(x: 860, y: 80, width: 540, height: 472)
        let arenaFrame = CGRect(x: 0, y: 40, width: 1440, height: 860)

        // Stage 1: frisbeeGrabStarted -> idle -> grabbing (ignoresMouseEvents == false, fullscreen drag passthrough, 10.0s timeout)
        let grabCmd = sm.beginGrab(
            homeFrame: compactHome,
            arenaFrame: arenaFrame,
            visualRatio: 2.0 / 3.0,
            at: 100.0
        )
        guard case .expandForGrab(let h, let a, let layout, let grabTimeout) = grabCmd else {
            return XCTFail("Expected expandForGrab on idle state")
        }
        XCTAssertEqual(h, compactHome)
        XCTAssertEqual(a, arenaFrame)
        XCTAssertTrue(layout.active)
        XCTAssertEqual(layout.deskX, Double(compactHome.midX - arenaFrame.minX), accuracy: 1e-6)
        XCTAssertEqual(layout.deskY, Double(arenaFrame.maxY - compactHome.midY), accuracy: 1e-6)
        XCTAssertEqual(grabTimeout, 10.0, accuracy: 1e-6)
        XCTAssertEqual(sm.mode, .grabbing)
        XCTAssertTrue(sm.isActive)
        XCTAssertTrue(sm.isGrabbing)
        XCTAssertFalse(sm.isChasing)
        XCTAssertFalse(sm.shouldIgnoreMouseEvents, "grabbing phase MUST keep ignoresMouseEvents == false")
        XCTAssertTrue(sm.mode.passesFullscreenDragToWebView, "grabbing phase MUST pass fullscreen drag to WKWebView without dragging window")
        XCTAssertEqual(sm.savedHomeFrame, compactHome)
        XCTAssertEqual(sm.currentSession?.deadline ?? 0, 110.0, accuracy: 1e-6)
        XCTAssertEqual(sm.currentSession?.throwCount, 0)

        // Stage 2: frisbeeThrown at t=104.5 -> grabbing -> chasing (IMMEDIATELY ignoresMouseEvents == true, NO redundant setFrame, fresh 18.0s watchdog from t=104.5!)
        let thrownCmd = sm.handleRendererThrown(
            homeFrame: arenaFrame, // intentionally pass fullscreen frame to verify re-entry protection
            arenaFrame: arenaFrame,
            visualRatio: 2.0 / 3.0,
            at: 104.5
        )
        XCTAssertEqual(thrownCmd, .switchToChasing(timeout: 18.0))
        XCTAssertEqual(sm.mode, .chasing)
        XCTAssertTrue(sm.isActive)
        XCTAssertFalse(sm.isGrabbing)
        XCTAssertTrue(sm.isChasing)
        XCTAssertTrue(sm.shouldIgnoreMouseEvents, "chasing phase MUST immediately enforce ignoresMouseEvents == true")
        XCTAssertFalse(sm.mode.passesFullscreenDragToWebView)
        XCTAssertEqual(sm.savedHomeFrame, compactHome, "savedHomeFrame must never be overwritten on grab -> chase transition")
        XCTAssertEqual(sm.currentSession?.phaseStartedAt ?? 0, 104.5, accuracy: 1e-6)
        XCTAssertEqual(sm.currentSession?.deadline ?? 0, 122.5, accuracy: 1e-6) // 104.5 + 18.0, excluding 4.5s grab time!
        XCTAssertEqual(sm.currentSession?.throwCount, 1)

        // Stale grab timeout callback firing after entering chasing MUST be a safe no-op
        XCTAssertNil(sm.handleGrabTimeoutFired())
        XCTAssertTrue(sm.isChasing)

        // Stage 3: frisbeeFinished -> chasing -> idle (restores compact homeFrame & normal hitTest)
        let finishCmd = sm.handleRendererFinished()
        XCTAssertNotNil(finishCmd)
        XCTAssertEqual(finishCmd?.reason, .rendererFinished)
        XCTAssertEqual(finishCmd?.homeFrame, compactHome)
        XCTAssertEqual(finishCmd?.layout.active, false)
        XCTAssertEqual(finishCmd?.layout.arenaWidth ?? 0, 540, accuracy: 1e-6)
        XCTAssertEqual(finishCmd?.layout.arenaHeight ?? 0, 472, accuracy: 1e-6)
        XCTAssertEqual(finishCmd?.layout.deskX ?? 0, 270, accuracy: 1e-6)
        XCTAssertEqual(finishCmd?.layout.deskY ?? 0, 236, accuracy: 1e-6)
        XCTAssertEqual(sm.mode, .idle)
        XCTAssertFalse(sm.isActive)
        XCTAssertFalse(sm.shouldIgnoreMouseEvents)
        XCTAssertNil(sm.savedHomeFrame)
    }

    func testFrisbeeIndependent10sGrabTimeoutAnd18sChaseWatchdogNeverPrematurelyCutsAt8sOr12s() {
        var sm = FrisbeeArenaStateMachine()
        let compactHome = CGRect(x: 800, y: 100, width: 540, height: 472)
        let arenaFrame = CGRect(x: 0, y: 0, width: 1512, height: 944)

        // 1. Grab phase independent 10.0s timeout
        _ = sm.beginGrab(homeFrame: compactHome, arenaFrame: arenaFrame, visualRatio: 0.67, at: 50.0)
        XCTAssertNil(sm.handleTimeoutIfDue(at: 58.00), "Grab phase must not time out at 8.0s")
        XCTAssertNil(sm.handleTimeoutIfDue(at: 59.99), "Grab phase must not time out at 9.99s")
        XCTAssertTrue(sm.isGrabbing)
        // Chase timeout callback firing erroneously during grab must be ignored
        XCTAssertNil(sm.handleChaseTimeoutFired())
        XCTAssertTrue(sm.isGrabbing)

        let grabExpired = sm.handleTimeoutIfDue(at: 60.00)
        XCTAssertNotNil(grabExpired)
        XCTAssertEqual(grabExpired?.reason, .grabTimeout)
        XCTAssertEqual(grabExpired?.homeFrame, compactHome)
        XCTAssertEqual(grabExpired?.layout.active, false)
        XCTAssertEqual(sm.mode, .idle)

        // 2. Hold for 6.0s during grab, then throw at t=206.0 -> 18.0s chase watchdog MUST start fresh from 206.0 (deadline = 224.0)!
        _ = sm.beginGrab(homeFrame: compactHome, arenaFrame: arenaFrame, visualRatio: 0.67, at: 200.0)
        XCTAssertNil(sm.handleTimeoutIfDue(at: 205.9))
        let switched = sm.handleRendererThrown(homeFrame: arenaFrame, arenaFrame: arenaFrame, visualRatio: 0.67, at: 206.0)
        XCTAssertEqual(switched, .switchToChasing(timeout: 18.0))
        XCTAssertTrue(sm.isChasing)

        // At +8.0s (214.0), +12.0s (218.0), and +17.99s (223.99) after throw -> MUST NEVER cut off!
        XCTAssertNil(sm.handleTimeoutIfDue(at: 214.0), "18s chase watchdog must NOT cut off at 8.0s")
        XCTAssertNil(sm.handleTimeoutIfDue(at: 218.0), "18s chase watchdog must NOT cut off at 12.0s")
        XCTAssertNil(sm.handleTimeoutIfDue(at: 223.99), "18s chase watchdog must NOT cut off at 17.99s")
        XCTAssertTrue(sm.isChasing)
        XCTAssertEqual(sm.remainingTimeout(at: 218.0) ?? -1, 6.0, accuracy: 1e-6)

        // At exact +18.0s (224.0) -> safely collapses back to compact homeFrame
        let chaseExpired = sm.handleTimeoutIfDue(at: 224.0)
        XCTAssertNotNil(chaseExpired)
        XCTAssertEqual(chaseExpired?.reason, .safetyTimeout)
        XCTAssertEqual(chaseExpired?.homeFrame, compactHome)
        XCTAssertEqual(chaseExpired?.layout.active, false)
        XCTAssertEqual(sm.mode, .idle)
    }

    func testFrisbeeGrabCancelledReentryProtectionLockResetAndLegacyThrowCompatibility() {
        var sm = FrisbeeArenaStateMachine()
        let compactHome = CGRect(x: 900, y: 60, width: 540, height: 472)
        let arenaFrame = CGRect(x: 0, y: 40, width: 1440, height: 860)

        // 1. frisbeeGrabCancelled collapses cleanly from grabbing
        _ = sm.beginGrab(homeFrame: compactHome, arenaFrame: arenaFrame, visualRatio: 0.50, at: 10.0)
        XCTAssertTrue(sm.isGrabbing)
        let cancelled = sm.handleGrabCancelled()
        XCTAssertEqual(cancelled?.reason, .grabCancelled)
        XCTAssertEqual(cancelled?.homeFrame, compactHome)
        XCTAssertEqual(cancelled?.layout.active, false)
        XCTAssertEqual(sm.mode, .idle)
        XCTAssertNil(sm.handleGrabCancelled())

        // 2. Re-entering beginGrab while already grabbing NEVER overwrites savedHomeFrame
        _ = sm.beginGrab(homeFrame: compactHome, arenaFrame: arenaFrame, visualRatio: 0.50, at: 20.0)
        let regrab = sm.beginGrab(homeFrame: arenaFrame, arenaFrame: arenaFrame, visualRatio: 0.75, at: 23.0)
        guard case .refreshGrabInActiveArena(let regrabLayout, let regrabTimeout) = regrab else {
            return XCTFail("Expected refreshGrabInActiveArena on re-entrant grab")
        }
        XCTAssertEqual(regrabTimeout, 10.0, accuracy: 1e-6)
        XCTAssertEqual(regrabLayout.visualRatio, 0.75, accuracy: 1e-6)
        XCTAssertEqual(sm.savedHomeFrame, compactHome)
        XCTAssertEqual(sm.currentSession?.deadline ?? 0, 33.0, accuracy: 1e-6)

        // 3. Updating visualRatio during grabbing preserves savedHomeFrame and keeps grabbing mode
        let ratioLayout = sm.updateVisualRatio(0.90)
        XCTAssertEqual(ratioLayout?.visualRatio ?? 0, 0.90, accuracy: 1e-6)
        XCTAssertTrue(sm.isGrabbing)
        XCTAssertEqual(sm.savedHomeFrame, compactHome)

        // 4. Screen lock / display sleep / reset position forcibly collapse during grabbing
        let cancelReasons: [FrisbeeArenaStateMachine.CollapseReason] = [
            .screenLocked, .displayAsleep, .systemAsleep, .sessionResigned, .resetPosition, .screenParametersChanged
        ]
        for (idx, reason) in cancelReasons.enumerated() {
            if !sm.isActive {
                _ = sm.beginGrab(homeFrame: compactHome, arenaFrame: arenaFrame, visualRatio: 0.67, at: 40.0 + Double(idx) * 5.0)
            }
            XCTAssertTrue(sm.isGrabbing)
            let forced = sm.cancel(reason: reason)
            XCTAssertEqual(forced?.reason, reason)
            XCTAssertEqual(forced?.homeFrame, compactHome)
            XCTAssertEqual(sm.mode, .idle)
        }

        // 5. Menu / legacy requestFrisbeeThrow from idle enters chasing directly with 18.0s watchdog
        let menuCmd = sm.beginThrow(
            mode: .midair,
            homeFrame: compactHome,
            arenaFrame: arenaFrame,
            visualRatio: 2.0 / 3.0,
            vx: -420,
            vy: -110,
            at: 300.0
        )
        guard case .expandAndThrow(let mh, let ma, let ml, let mt, let mto) = menuCmd else {
            return XCTFail("Expected expandAndThrow for direct menu / legacy requestFrisbeeThrow")
        }
        XCTAssertEqual(mh, compactHome)
        XCTAssertEqual(ma, arenaFrame)
        XCTAssertTrue(ml.active)
        XCTAssertEqual(mt.mode, .midair)
        XCTAssertEqual(mto, 18.0, accuracy: 1e-6)
        XCTAssertTrue(sm.isChasing)
        XCTAssertTrue(sm.shouldIgnoreMouseEvents)
        XCTAssertNil(sm.handleTimeoutIfDue(at: 312.0), "Direct menu throw must honor 18.0s watchdog")
        XCTAssertNotNil(sm.handleTimeoutIfDue(at: 318.0))

        // 6. Menu throw while in grabbing switches cleanly to chasing without overwriting savedHomeFrame
        _ = sm.beginGrab(homeFrame: compactHome, arenaFrame: arenaFrame, visualRatio: 2.0 / 3.0, at: 400.0)
        let upgradeCmd = sm.beginThrow(
            mode: .auto,
            homeFrame: arenaFrame,
            arenaFrame: arenaFrame,
            visualRatio: 2.0 / 3.0,
            at: 402.0
        )
        guard case .rethrowInActiveArena(_, _, let uto) = upgradeCmd else {
            return XCTFail("Expected rethrowInActiveArena when menu throw happens during grabbing")
        }
        XCTAssertEqual(uto, 18.0, accuracy: 1e-6)
        XCTAssertTrue(sm.isChasing)
        XCTAssertTrue(sm.shouldIgnoreMouseEvents)
        XCTAssertEqual(sm.savedHomeFrame, compactHome)
        XCTAssertNotNil(sm.handleRendererFinished())

        // 7. Defensive fallback: bare frisbeeThrown directly from idle expands into chasing with 18.0s watchdog
        let bareThrown = sm.handleRendererThrown(
            homeFrame: compactHome,
            arenaFrame: arenaFrame,
            visualRatio: 2.0 / 3.0,
            at: 500.0
        )
        guard case .expandToChasing(let bh, let ba, let bl, let bto) = bareThrown else {
            return XCTFail("Expected expandToChasing for bare frisbeeThrown from idle")
        }
        XCTAssertEqual(bh, compactHome)
        XCTAssertEqual(ba, arenaFrame)
        XCTAssertTrue(bl.active)
        XCTAssertEqual(bto, 18.0, accuracy: 1e-6)
        XCTAssertTrue(sm.isChasing)
        XCTAssertTrue(sm.shouldIgnoreMouseEvents)
        XCTAssertNotNil(sm.handleChaseTimeoutFired())
        XCTAssertEqual(sm.mode, .idle)
    }

    func testV2PreferencesBridgeAndStatsSync() {
        let suiteName = "com.potepup.test.v2.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suiteName)!
        defer { defaults.removePersistentDomain(forName: suiteName) }

        let store = PreferencesStore(defaults: defaults)
        XCTAssertEqual(store.kbTheme, .cream)
        XCTAssertEqual(store.rgbMode, .off)
        XCTAssertEqual(store.accessory, .none)
        XCTAssertEqual(store.soundProfile, .off)
        XCTAssertEqual(store.soundVolume, 0.65, accuracy: 1e-6)
        XCTAssertTrue(store.mouseClickBubbles)
        XCTAssertTrue(store.dynamicKeyLayout)
        XCTAssertTrue(store.enableHeadPat)
        XCTAssertTrue(store.enableLiftReaction)
        XCTAssertTrue(store.enableIdleNap)
        XCTAssertTrue(store.enableFastTypingMood)
        XCTAssertFalse(store.horizontalFlip)
        XCTAssertFalse(store.stickerOutline)
        XCTAssertFalse(store.greenScreen)

        store.kbTheme = .sakura
        store.rgbMode = .rainbow
        store.accessory = .sunglasses
        store.soundProfile = .brown
        store.soundVolume = 0.80
        store.mouseClickBubbles = false
        store.horizontalFlip = true
        store.stickerOutline = true
        store.greenScreen = true
        store.enableHeadPat = false
        store.enableLiftReaction = false
        store.enableIdleNap = false
        store.enableFastTypingMood = false
        store.dynamicKeyLayout = false

        let reloaded = PreferencesStore(defaults: defaults)
        XCTAssertEqual(reloaded.kbTheme, .sakura)
        XCTAssertEqual(reloaded.rgbMode, .rainbow)
        XCTAssertEqual(reloaded.accessory, .sunglasses)
        XCTAssertEqual(reloaded.soundProfile, .brown)
        XCTAssertTrue(reloaded.soundEnabled)
        XCTAssertEqual(reloaded.soundVolume, 0.80, accuracy: 1e-6)
        XCTAssertFalse(reloaded.mouseClickBubbles)
        XCTAssertTrue(reloaded.horizontalFlip)
        XCTAssertTrue(reloaded.stickerOutline)
        XCTAssertTrue(reloaded.greenScreen)
        XCTAssertFalse(reloaded.enableHeadPat)
        XCTAssertFalse(reloaded.enableLiftReaction)
        XCTAssertFalse(reloaded.enableIdleNap)
        XCTAssertFalse(reloaded.enableFastTypingMood)
        XCTAssertFalse(reloaded.dynamicKeyLayout)

        let state = HostBridgeState(
            breed: .golden,
            showBubbles: true,
            mouseClickBubbles: false,
            scale: 1.0,
            clickThrough: false,
            optionDragActive: false,
            idleAutoPant: true,
            showPeripherals: true,
            soundEnabled: true,
            soundProfile: "brown",
            soundVolume: 0.80,
            horizontalFlip: true,
            stickerOutline: true,
            greenScreen: true,
            kbTheme: "sakura",
            rgbMode: "rainbow",
            accessory: "sunglasses",
            enableHeadPat: false,
            enableLiftReaction: false,
            enableIdleNap: false,
            enableFastTypingMood: false,
            accessibilityGranted: true,
            rendererDescription: "test"
        )
        let optJS = BridgeScriptBuilder.setOptions(state.optionsPatch)
        XCTAssertTrue(optJS.contains("\"kbTheme\":\"sakura\""))
        XCTAssertTrue(optJS.contains("\"rgbMode\":\"rainbow\""))
        XCTAssertTrue(optJS.contains("\"accessory\":\"sunglasses\""))
        XCTAssertTrue(optJS.contains("\"soundProfile\":\"brown\""))
        XCTAssertTrue(optJS.contains("\"soundVolume\":0.80"))
        XCTAssertTrue(optJS.contains("\"mouseClickBubbles\":false"))
        XCTAssertTrue(optJS.contains("\"horizontalFlip\":true"))
        XCTAssertTrue(optJS.contains("\"stickerOutline\":true"))
        XCTAssertTrue(optJS.contains("\"greenScreen\":true"))
        XCTAssertTrue(optJS.contains("\"enableHeadPat\":false"))
        XCTAssertTrue(optJS.contains("\"enableLiftReaction\":false"))
        XCTAssertTrue(optJS.contains("\"enableIdleNap\":false"))
        XCTAssertTrue(optJS.contains("\"enableFastTypingMood\":false"))

        let dragJS = BridgeScriptBuilder.setDragging(true, vx: 120.5, vy: -45.0)
        XCTAssertEqual(dragJS, "window.PotePupBridge?.setDragging?.(true,120.5,-45.0);")

        let stats = StatsStore(defaults: defaults)
        let synced = stats.syncFromRenderer(todayKeystrokes: 42, peakKPMToday: 180, todayPetCount: 5)
        XCTAssertEqual(synced.todayKeystrokes, 42)
        XCTAssertEqual(synced.peakKPMToday, 180)
        XCTAssertEqual(synced.todayPetCount, 5)
        let loadJS = BridgeScriptBuilder.loadStats(synced)
        XCTAssertTrue(loadJS.contains("\"todayKeystrokes\":42"))
        XCTAssertTrue(loadJS.contains("\"headPats\":5"))
        XCTAssertEqual(BridgeScriptBuilder.resetStats(), "window.PotePupBridge?.resetStats?.();")
    }
}
