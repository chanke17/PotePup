import XCTest
import CoreGraphics
@testable import PotePupCore

final class NativeEnhancementsTests: XCTestCase {

    // MARK: - #8 Carbon UCKeyTranslate Dynamic Key Layout & Mouse Click Bubbles

    func testKeyLayoutTranslatorTranslatesPrintableKeysAcrossAlternateLayouts() {
        // Simulate Dvorak: physical KeyS (CGKeyCode 1) -> "o", KeyD (2) -> "e", Semicolon (41) -> "s"
        let dvorakMap: [UInt16: String] = [
            1: "o",
            2: "e",
            41: "s",
            12: "'", // physical Q -> '
            0: "a"
        ]

        let keyS = KeyCodeMapper.map(keyCode: 1)!
        let resolvedS = KeyLayoutTranslator.resolveDescriptor(for: keyS, nativeKeyCode: 1) { dvorakMap[$0] }
        XCTAssertEqual(resolvedS.code, "KeyS", "Physical Web code must stay canonical for paw zone & key highlight")
        XCTAssertEqual(resolvedS.label, "O", "Display label must follow Dvorak layout")
        XCTAssertEqual(resolvedS.zone, .left)

        let keySemi = KeyCodeMapper.map(hidUsagePage: 0x07, usage: 0x33)! // Semicolon
        let resolvedSemi = KeyLayoutTranslator.resolveDescriptor(for: keySemi) { dvorakMap[$0] }
        XCTAssertEqual(resolvedSemi.code, "Semicolon")
        XCTAssertEqual(resolvedSemi.label, "S")

        // Simulate Russian Cyrillic (ЙЦУКЕН): KeyQ (12) -> "й", KeyW (13) -> "ц", KeyA (0) -> "ф"
        let russianMap: [UInt16: String] = [12: "й", 13: "ц", 0: "ф"]
        let keyA = KeyCodeMapper.map(keyCode: 0)!
        let resolvedCyrillic = KeyLayoutTranslator.resolveDescriptor(for: keyA, nativeKeyCode: 0) { russianMap[$0] }
        XCTAssertEqual(resolvedCyrillic.code, "KeyA")
        XCTAssertEqual(resolvedCyrillic.label, "Ф")

        // Simulate French AZERTY: Digit1 (18) -> "&", Digit2 (19) -> "é"
        let azertyMap: [UInt16: String] = [18: "&", 19: "é"]
        let digit2 = KeyCodeMapper.map(keyCode: 19)!
        let resolvedAzerty = KeyLayoutTranslator.resolveDescriptor(for: digit2, nativeKeyCode: 19) { azertyMap[$0] }
        XCTAssertEqual(resolvedAzerty.code, "Digit2")
        XCTAssertEqual(resolvedAzerty.label, "É")
    }

    func testKeyLayoutTranslatorNeverOverridesFunctionalOrModifierKeys() {
        let nonTranslatableCodes: [UInt16] = [
            49,  // Space -> ␣
            36,  // Enter -> ↵
            53,  // Escape -> ESC
            51,  // Backspace -> ⌫
            48,  // Tab -> ⇥
            55,  // MetaLeft -> ⌘
            56,  // ShiftLeft -> ⇧
            58,  // AltLeft -> ⌥
            59,  // ControlLeft -> ⌃
            63,  // Fn -> Fn
            122, // F1 -> F1
            126, // ArrowUp -> ↑
            83   // Numpad1 -> 1
        ]

        var callbackInvoked = false
        for code in nonTranslatableCodes {
            let base = try! XCTUnwrap(KeyCodeMapper.map(keyCode: code))
            XCTAssertFalse(
                KeyLayoutTranslator.isTranslatablePrintableKey(base),
                "Functional key \(base.code) should not be translated"
            )
            let resolved = KeyLayoutTranslator.resolveDescriptor(for: base, nativeKeyCode: code) { _ in
                callbackInvoked = true
                return "X"
            }
            XCTAssertEqual(resolved, base, "Functional badge for \(base.code) must remain unchanged")
        }
        XCTAssertFalse(callbackInvoked, "Translator closure should never be called for non-printable keys")
    }

    func testKeyLayoutTranslatorNormalizesAndFallsBackGracefullyOnInvalidData() {
        XCTAssertNil(KeyLayoutTranslator.normalizeTranslatedLabel(nil))
        XCTAssertNil(KeyLayoutTranslator.normalizeTranslatedLabel(""))
        XCTAssertNil(KeyLayoutTranslator.normalizeTranslatedLabel("   \n\t "))
        XCTAssertNil(KeyLayoutTranslator.normalizeTranslatedLabel("\u{0007}")) // BEL control char
        XCTAssertNil(KeyLayoutTranslator.normalizeTranslatedLabel("\u{001B}")) // ESC control char
        XCTAssertNil(KeyLayoutTranslator.normalizeTranslatedLabel("\u{007F}")) // DEL control char
        XCTAssertNil(KeyLayoutTranslator.normalizeTranslatedLabel("\u{F700}")) // macOS private-use arrow sentinel
        XCTAssertNil(KeyLayoutTranslator.normalizeTranslatedLabel("\u{FFFD}")) // replacement char
        XCTAssertNil(KeyLayoutTranslator.normalizeTranslatedLabel("TOOLONG"))  // > 4 chars
        XCTAssertEqual(KeyLayoutTranslator.normalizeTranslatedLabel(" ä "), "Ä")
        XCTAssertEqual(KeyLayoutTranslator.normalizeTranslatedLabel("ß"), "SS")

        let keyF = KeyCodeMapper.map(keyCode: 3)!
        // Failure / nil / control char falls back cleanly to static KeyCodeMapper label "F"
        XCTAssertEqual(
            KeyLayoutTranslator.resolveDescriptor(for: keyF, nativeKeyCode: 3) { _ in nil },
            keyF
        )
        XCTAssertEqual(
            KeyLayoutTranslator.resolveDescriptor(for: keyF, nativeKeyCode: 3) { _ in "\u{001B}" },
            keyF
        )
        XCTAssertEqual(
            KeyLayoutTranslator.resolveDescriptor(for: keyF, nativeKeyCode: 3, resolver: nil),
            keyF
        )

        #if canImport(Carbon)
        // Corrupt/empty UCKeyboardLayout bytes must return nil without crashing
        XCTAssertNil(KeyLayoutTranslator.translate(virtualKeyCode: 0, layoutData: Data(), keyboardType: 40))
        XCTAssertNil(KeyLayoutTranslator.translate(virtualKeyCode: 0, layoutData: Data(repeating: 0xFF, count: 128), keyboardType: 40))
        #endif
    }

    func testMouseClickBubblePolicyGatingLocalizationAndThrottling() {
        var policy = MouseClickBubblePolicy(
            showBubbles: true,
            showMouseClickBubbles: true,
            minRepeatInterval: 0.05,
            useLocalizedLabels: false
        )

        let ev1 = policy.evaluateClick(button: .left, at: 1.00, language: .en)
        XCTAssertEqual(ev1, MouseClickBubbleEvent(button: .left, label: "LMB", timestamp: 1.00))

        // Within micro-bounce window -> suppressed for same button, allowed for right button
        XCTAssertNil(policy.evaluateClick(button: .left, at: 1.02, language: .en))
        let evRight = policy.evaluateClick(button: .right, at: 1.02, language: .en)
        XCTAssertEqual(evRight?.label, "RMB")

        // After interval -> emits again
        XCTAssertNotNil(policy.evaluateClick(button: .left, at: 1.06, language: .en))

        // Localized labels across zh-Hans / en / ru
        policy.useLocalizedLabels = true
        XCTAssertEqual(policy.badgeLabel(for: .left, language: .zhHans), "左键")
        XCTAssertEqual(policy.badgeLabel(for: .right, language: .zhHans), "右键")
        XCTAssertEqual(policy.badgeLabel(for: .middle, language: .zhHans), "中键")
        XCTAssertEqual(policy.badgeLabel(for: .left, language: .ru), "ЛКМ")
        XCTAssertEqual(policy.badgeLabel(for: .right, language: .ru), "ПКМ")
        XCTAssertEqual(policy.badgeLabel(for: .middle, language: .ru), "СКМ")

        // Master switch or mouse toggle off suppresses bubbles
        policy.showMouseClickBubbles = false
        XCTAssertNil(policy.evaluateClick(button: .middle, at: 2.0, language: .en))
        policy.showMouseClickBubbles = true
        policy.showBubbles = false
        XCTAssertNil(policy.evaluateClick(button: .middle, at: 2.5, language: .en))
    }

    // MARK: - #3 Multi-Screen Fullscreen Auto-Hide & Orthogonal Visibility State Machine

    func testFullscreenGeometryMultiScreenLargestOverlapAndExclusions() {
        let primary = DisplayDescriptor(id: 1, bounds: CGRect(x: 0, y: 0, width: 1920, height: 1080), isPrimary: true)
        let secondary = DisplayDescriptor(id: 2, bounds: CGRect(x: 1920, y: 0, width: 2560, height: 1440), isPrimary: false)
        let displays = [primary, secondary]

        let petOnPrimary = CGRect(x: 1350, y: 580, width: 540, height: 472)
        let petOnSecondary = CGRect(x: 3900, y: 900, width: 540, height: 472)

        // Fullscreen video on secondary display (layer 3, exact secondary bounds)
        let fullscreenOnSecondary = ObservedWindowInfo(
            ownerPID: 500,
            layer: 3,
            alpha: 1.0,
            bounds: secondary.bounds,
            isOnScreen: true
        )

        // Pet is on primary -> petDisplay scope should NOT hide
        let evalPrimaryPet = FullscreenGeometry.evaluateFullscreenCoverage(
            frontmostPID: 500,
            frontmostBundleIdentifier: "com.apple.Safari",
            selfPID: 100,
            windows: [fullscreenOnSecondary],
            displays: displays,
            petWindowBounds: petOnPrimary,
            scope: .petDisplay
        )
        XCTAssertFalse(evalPrimaryPet.isCovered)
        XCTAssertEqual(evalPrimaryPet.petDisplayID, 1)

        // Pet is on secondary -> petDisplay scope MUST hide
        let evalSecondaryPet = FullscreenGeometry.evaluateFullscreenCoverage(
            frontmostPID: 500,
            frontmostBundleIdentifier: "com.apple.Safari",
            selfPID: 100,
            windows: [fullscreenOnSecondary],
            displays: displays,
            petWindowBounds: petOnSecondary,
            scope: .petDisplay
        )
        XCTAssertTrue(evalSecondaryPet.isCovered)
        XCTAssertEqual(evalSecondaryPet.coveringDisplayID, 2)
        XCTAssertEqual(evalSecondaryPet.petDisplayID, 2)
        XCTAssertEqual(evalSecondaryPet.overlapRatio, 1.0, accuracy: 0.0001)

        // anyDisplay scope hides even when pet is on primary
        let evalAny = FullscreenGeometry.evaluateFullscreenCoverage(
            frontmostPID: 500,
            frontmostBundleIdentifier: "com.apple.Safari",
            selfPID: 100,
            windows: [fullscreenOnSecondary],
            displays: displays,
            petWindowBounds: petOnPrimary,
            scope: .anyDisplay
        )
        XCTAssertTrue(evalAny.isCovered)

        // Normal maximized window leaving 25pt macOS menu bar must NOT trigger fullscreen
        let normalZoomedWindow = ObservedWindowInfo(
            ownerPID: 500,
            layer: 0,
            alpha: 1.0,
            bounds: CGRect(x: 0, y: 25, width: 1920, height: 1055),
            isOnScreen: true
        )
        XCTAssertFalse(
            FullscreenGeometry.evaluateFullscreenCoverage(
                frontmostPID: 500,
                frontmostBundleIdentifier: "com.apple.Safari",
                selfPID: 100,
                windows: [normalZoomedWindow],
                displays: displays,
                petWindowBounds: petOnPrimary,
                scope: .petDisplay
            ).isCovered
        )

        // Exclusions: Finder, self PID, desktop wallpaper (layer < 0), invisible window (alpha == 0)
        let fullPrimaryWin = ObservedWindowInfo(ownerPID: 500, layer: 0, alpha: 1.0, bounds: primary.bounds)
        XCTAssertFalse(
            FullscreenGeometry.evaluateFullscreenCoverage(
                frontmostPID: 500,
                frontmostBundleIdentifier: "com.apple.finder",
                selfPID: 100,
                windows: [fullPrimaryWin],
                displays: displays,
                petWindowBounds: petOnPrimary
            ).isCovered
        )
        XCTAssertFalse(
            FullscreenGeometry.evaluateFullscreenCoverage(
                frontmostPID: 100,
                frontmostBundleIdentifier: "com.chanke.potepup",
                selfPID: 100,
                windows: [ObservedWindowInfo(ownerPID: 100, layer: 0, alpha: 1.0, bounds: primary.bounds)],
                displays: displays,
                petWindowBounds: petOnPrimary
            ).isCovered
        )
        XCTAssertFalse(
            FullscreenGeometry.evaluateFullscreenCoverage(
                frontmostPID: 500,
                frontmostBundleIdentifier: "com.apple.Safari",
                selfPID: 100,
                windows: [
                    ObservedWindowInfo(ownerPID: 500, layer: -2147483623, alpha: 1.0, bounds: primary.bounds),
                    ObservedWindowInfo(ownerPID: 500, layer: 0, alpha: 0.0, bounds: primary.bounds)
                ],
                displays: displays,
                petWindowBounds: petOnPrimary
            ).isCovered
        )
    }

    func testAppKitToQuartzCoordinateConversion() {
        // Primary display 1920x1080: AppKit origin (100, 50) height 472 -> Quartz y = 1080 - (50 + 472) = 558
        let appKitRect = CGRect(x: 100, y: 50, width: 540, height: 472)
        let quartz = FullscreenGeometry.appKitToQuartz(appKitRect, primaryDisplayHeight: 1080)
        XCTAssertEqual(quartz, CGRect(x: 100, y: 558, width: 540, height: 472))
    }

    func testFullscreenDebouncerSuppressesSpaceTransitionFlicker() {
        var debouncer = FullscreenAutoHideDebouncer(enterDelay: 0.30, exitDelay: 0.45)

        // Single brief blip during Space slide -> ignored
        XCTAssertNil(debouncer.sample(rawCovered: true, at: 10.00))
        XCTAssertNil(debouncer.sample(rawCovered: true, at: 10.20))
        XCTAssertNil(debouncer.sample(rawCovered: false, at: 10.25))
        XCTAssertFalse(debouncer.isCovered)

        // Sustained fullscreen entry >= 0.30s -> commits true
        XCTAssertNil(debouncer.sample(rawCovered: true, at: 11.00))
        XCTAssertEqual(debouncer.sample(rawCovered: true, at: 11.35), true)
        XCTAssertTrue(debouncer.isCovered)

        // Brief exit blip < 0.45s -> stays hidden
        XCTAssertNil(debouncer.sample(rawCovered: false, at: 12.00))
        XCTAssertNil(debouncer.sample(rawCovered: false, at: 12.30))
        XCTAssertNil(debouncer.sample(rawCovered: true, at: 12.35))
        XCTAssertTrue(debouncer.isCovered)

        // Sustained exit >= 0.45s -> commits false
        XCTAssertNil(debouncer.sample(rawCovered: false, at: 13.00))
        XCTAssertEqual(debouncer.sample(rawCovered: false, at: 13.50), false)
        XCTAssertFalse(debouncer.isCovered)
    }

    func testPetVisibilityStateMachineManualAndFullscreenOrthogonality() {
        var sm = PetVisibilityStateMachine(isManuallyHidden: false, autoHideFullscreenEnabled: true)
        XCTAssertTrue(sm.shouldShowOnDesktop)
        XCTAssertEqual(sm.reason, .visible)

        // 1. User manually hides pet -> fullscreen enters -> fullscreen exits -> pet MUST stay hidden!
        let t1 = sm.setManuallyHidden(true)
        XCTAssertFalse(t1.shouldShowOnDesktop)
        XCTAssertTrue(t1.didChangeDesktopVisibility)
        XCTAssertEqual(t1.reason, .manuallyHidden)

        let t2 = sm.updateFullscreenCovered(true)
        XCTAssertFalse(t2.shouldShowOnDesktop)
        XCTAssertFalse(t2.didChangeDesktopVisibility)
        XCTAssertEqual(t2.reason, .hiddenByBoth)

        let t3 = sm.updateFullscreenCovered(false)
        XCTAssertFalse(t3.shouldShowOnDesktop, "Exiting fullscreen must NEVER pop pet back out when manually hidden")
        XCTAssertFalse(t3.didChangeDesktopVisibility)
        XCTAssertEqual(t3.reason, .manuallyHidden)

        // 2. Fullscreen active while manually hidden; user clicks "Show Pet" without override
        sm.updateFullscreenCovered(true)
        let t4 = sm.setManuallyHidden(false, overrideCurrentFullscreen: false)
        XCTAssertFalse(sm.isManuallyHidden)
        XCTAssertFalse(t4.shouldShowOnDesktop, "Fullscreen auto-hide stays consistent until fullscreen exits")
        XCTAssertTrue(t4.shouldNotifyStillInFullscreen, "Should signal gentle notice to user")
        XCTAssertEqual(t4.reason, .hiddenByFullscreen)

        // Once fullscreen exits, pet appears automatically!
        let t5 = sm.updateFullscreenCovered(false)
        XCTAssertTrue(t5.shouldShowOnDesktop)
        XCTAssertTrue(t5.didChangeDesktopVisibility)
        XCTAssertEqual(t5.reason, .visible)

        // 3. Explicit override during fullscreen reveals pet until that fullscreen session ends
        sm.updateFullscreenCovered(true)
        XCTAssertFalse(sm.shouldShowOnDesktop)
        let t6 = sm.setManuallyHidden(false, overrideCurrentFullscreen: true)
        XCTAssertTrue(t6.shouldShowOnDesktop)
        XCTAssertFalse(t6.shouldNotifyStillInFullscreen)
        // Next fullscreen cycle hides again once previous fullscreen ends
        sm.updateFullscreenCovered(false)
        let t7 = sm.updateFullscreenCovered(true)
        XCTAssertFalse(t7.shouldShowOnDesktop)

        // 4. OBS desktop tuck suppresses fullscreen alpha-hiding so OBS keeps capturing
        let t8 = sm.setObsDesktopTuckActive(true)
        XCTAssertTrue(t8.shouldShowOnDesktop)
        XCTAssertTrue(t8.didChangeDesktopVisibility)
    }

    // MARK: - StatsStore & DiagnosticSnapshot

    func testStatsStoreBatchPersistenceKPMAndNaturalDayRollover() {
        let suite = "com.potepup.tests.stats.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }

        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        let day1 = calendar.date(from: DateComponents(year: 2026, month: 12, day: 23, hour: 23, minute: 59, second: 50))!
        let day2 = calendar.date(from: DateComponents(year: 2026, month: 12, day: 24, hour: 0, minute: 0, second: 5))!

        var currentDate = day1
        var currentMono: TimeInterval = 100.0

        let store = StatsStore(
            defaults: defaults,
            calendar: calendar,
            kpmWindowSeconds: 10.0,
            persistBatchSize: 5,
            nowProvider: { currentDate },
            monotonicNowProvider: { currentMono }
        )
        let initialFlushes = store.diskFlushCount

        // 4 keystrokes -> no batch flush yet
        for i in 0..<4 {
            currentMono = 100.0 + Double(i) * 0.5
            store.recordKeystroke()
        }
        XCTAssertEqual(store.diskFlushCount, initialFlushes)

        // 5th keystroke triggers batch flush; 5 keys in 10s window = 30 KPM
        currentMono = 102.0
        let snap1 = store.recordKeystroke()
        XCTAssertEqual(store.diskFlushCount, initialFlushes + 1)
        XCTAssertEqual(snap1.dayKey, "2026-12-23")
        XCTAssertEqual(snap1.todayKeystrokes, 5)
        XCTAssertEqual(snap1.totalKeystrokesAllTime, 5)
        XCTAssertEqual(snap1.currentKPM, 30)
        XCTAssertEqual(snap1.peakKPMToday, 30)

        // Head pets persist immediately
        let snapPet = store.recordHeadPet()
        XCTAssertEqual(snapPet.todayPetCount, 1)
        XCTAssertEqual(snapPet.totalPetCount, 1)

        // After 11s idle -> live KPM decays to 0 while peak stays 30
        currentMono = 115.0
        let idleSnap = store.snapshot()
        XCTAssertEqual(idleSnap.currentKPM, 0)
        XCTAssertEqual(idleSnap.peakKPMToday, 30)

        // Reloading from same UserDefaults on the same day restores persisted counters
        let reloaded = StatsStore(
            defaults: defaults,
            calendar: calendar,
            kpmWindowSeconds: 10.0,
            nowProvider: { day1 },
            monotonicNowProvider: { 120.0 }
        )
        XCTAssertEqual(reloaded.snapshot().todayKeystrokes, 5)
        XCTAssertEqual(reloaded.snapshot().peakKPMToday, 30)
        XCTAssertEqual(reloaded.snapshot().todayPetCount, 1)
        XCTAssertEqual(reloaded.snapshot().totalPetCount, 1)

        // Calendar day rollover resets today's counters while preserving all-time totals
        currentDate = day2
        currentMono = 130.0
        let day2Snap = store.recordKeystroke()
        XCTAssertEqual(day2Snap.dayKey, "2026-12-24")
        XCTAssertEqual(day2Snap.todayKeystrokes, 1)
        XCTAssertEqual(day2Snap.todayPetCount, 0)
        XCTAssertEqual(day2Snap.peakKPMToday, 6)
        XCTAssertEqual(day2Snap.totalKeystrokesAllTime, 6)
        XCTAssertEqual(day2Snap.totalPetCount, 1)
    }

    func testDiagnosticSnapshotFormattedReportAcrossLanguages() {
        let perm = InputPermissionSnapshot(
            inputMonitoringGranted: true,
            accessibilityGranted: false,
            isHIDActive: true,
            isEventTapActive: true
        )
        let stats = DailyStatsSnapshot(
            dayKey: "2026-12-23",
            todayKeystrokes: 420,
            currentKPM: 96,
            peakKPMToday: 180,
            todayPetCount: 7,
            totalPetCount: 42,
            totalKeystrokesAllTime: 9001
        )
        let diag = DiagnosticSnapshot(
            appVersion: "0.2.0",
            buildNumber: "12",
            architecture: "arm64",
            macOSVersion: "Version 15.2",
            bundlePath: "/Applications/PotePup.app",
            permissionSnapshot: perm,
            breed: .jackRussell,
            scalePercent: 100,
            language: .en,
            obsMode: .greenScreen,
            obsHideDesktop: true,
            autoHideFullscreenEnabled: true,
            screens: [
                DiagnosticScreenInfo(index: 1, width: 1920, height: 1080, scaleFactor: 2.0, isPrimary: true, hostsPet: true)
            ],
            stats: stats,
            generatedAtISO8601: "2026-12-23T04:00:00Z"
        )

        for lang in ResolvedLanguage.allCases {
            let report = diag.formattedReport(language: lang)
            XCTAssertTrue(report.contains("v0.2.0 (build 12)"))
            XCTAssertTrue(report.contains("arm64"))
            XCTAssertTrue(report.contains("/Applications/PotePup.app"))
            XCTAssertTrue(report.contains("dualLayerActive"))
            XCTAssertTrue(report.contains("jack_russell"))
            XCTAssertTrue(report.contains("1920x1080@2.0x [primary,pet]"))
            XCTAssertTrue(report.contains("keys=420"))
            XCTAssertTrue(report.contains("2026-12-23T04:00:00Z"))
        }
    }

    // MARK: - #9 Trilingual i18n (zh-Hans / en / ru) & InfoPlist.strings

    func testLocalizationTablesHaveExactKeyParityAndNoEmptyStrings() {
        let issues = LocalizationManager.validateTables()
        XCTAssertTrue(issues.isEmpty, "Localization table validation failed:\n\(issues.joined(separator: "\n"))")

        let allKeys = Set(L10nKey.allCases)
        let zhKeys = Set(LocalizationManager.zhHansTable.keys)
        let enKeys = Set(LocalizationManager.enTable.keys)
        let ruKeys = Set(LocalizationManager.ruTable.keys)

        XCTAssertEqual(zhKeys, allKeys, "zh-Hans keys must match L10nKey.allCases exactly")
        XCTAssertEqual(enKeys, allKeys, "en keys must match L10nKey.allCases exactly")
        XCTAssertEqual(ruKeys, allKeys, "ru keys must match L10nKey.allCases exactly")
        XCTAssertEqual(zhKeys, enKeys)
        XCTAssertEqual(enKeys, ruKeys)

        for lang in ResolvedLanguage.allCases {
            let dict = LocalizationManager.table(for: lang)
            for (key, value) in dict {
                XCTAssertFalse(
                    value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                    "Empty string for key \(key.rawValue) in \(lang.rawValue)"
                )
            }
        }
    }

    func testLocalizationSystemDetectionAndPersistence() {
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["zh-Hans-CN", "en-US"]), .zhHans)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["zh-Hant-TW"]), .zhHans)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["ru-RU", "en-US"]), .ru)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["en-GB", "zh-Hans"]), .en)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["fr-FR", "ru-RU"]), .ru)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: ["ja-JP"]), .en)
        XCTAssertEqual(AppLanguage.system.resolved(preferredLanguages: []), .en)

        let suite = "com.potepup.tests.l10n.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }

        let manager = LocalizationManager(
            defaults: defaults,
            preferredLanguagesProvider: { ["ru-RU"] }
        )
        XCTAssertEqual(manager.language, .system)
        XCTAssertEqual(manager.resolvedLanguage, .ru)
        XCTAssertEqual(manager.string(.prefsTabAppearance), "Внешний вид")

        let exp = expectation(description: "Language change notification")
        let token = NotificationCenter.default.addObserver(
            forName: LocalizationManager.didChangeLanguageNotification,
            object: manager,
            queue: nil
        ) { _ in
            exp.fulfill()
        }
        defer { NotificationCenter.default.removeObserver(token) }

        manager.language = .zhHans
        wait(for: [exp], timeout: 1.0)
        XCTAssertEqual(manager.resolvedLanguage, .zhHans)
        XCTAssertEqual(manager.string(.prefsTabAppearance), "外观")

        let reloaded = LocalizationManager(
            defaults: defaults,
            preferredLanguagesProvider: { ["en-US"] }
        )
        XCTAssertEqual(reloaded.language, .zhHans)
        XCTAssertEqual(reloaded.resolvedLanguage, .zhHans)
    }

    func testLocalizedInfoPlistStringsExistAndStaySinglePermission() throws {
        // Locate native/macos/Resources relative to this test file
        let testFileURL = URL(fileURLWithPath: #filePath)
        let macosRoot = testFileURL
            .deletingLastPathComponent() // PotePupCoreTests
            .deletingLastPathComponent() // Tests
            .deletingLastPathComponent() // native/macos
        let resourcesDir = macosRoot.appendingPathComponent("Resources", isDirectory: true)

        for locale in ["zh-Hans", "en", "ru"] {
            let fileURL = resourcesDir
                .appendingPathComponent("\(locale).lproj", isDirectory: true)
                .appendingPathComponent("InfoPlist.strings")
            XCTAssertTrue(
                FileManager.default.fileExists(atPath: fileURL.path),
                "Missing InfoPlist.strings for \(locale) at \(fileURL.path)"
            )
            let content = try String(contentsOf: fileURL, encoding: .utf8)
            XCTAssertTrue(
                content.contains("\"NSInputMonitoringUsageDescription\""),
                "\(locale).lproj/InfoPlist.strings must define NSInputMonitoringUsageDescription"
            )
            XCTAssertFalse(
                content.contains("NSAccessibilityUsageDescription"),
                "\(locale).lproj/InfoPlist.strings must NOT declare NSAccessibilityUsageDescription"
            )
        }
    }
}
