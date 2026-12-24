import Foundation

/// Immutable snapshot of daily and cumulative local interaction statistics.
public struct DailyStatsSnapshot: Codable, Equatable, Sendable {
    public let dayKey: String
    public let todayKeystrokes: Int
    public let currentKPM: Int
    public let peakKPMToday: Int
    public let todayPetCount: Int
    public let totalPetCount: Int
    public let totalKeystrokesAllTime: Int

    public init(
        dayKey: String,
        todayKeystrokes: Int,
        currentKPM: Int,
        peakKPMToday: Int,
        todayPetCount: Int,
        totalPetCount: Int,
        totalKeystrokesAllTime: Int
    ) {
        self.dayKey = dayKey
        self.todayKeystrokes = todayKeystrokes
        self.currentKPM = currentKPM
        self.peakKPMToday = peakKPMToday
        self.todayPetCount = todayPetCount
        self.totalPetCount = totalPetCount
        self.totalKeystrokesAllTime = totalKeystrokesAllTime
    }
}

/// UserDefaults keys for `StatsStore`.
public enum StatsDefaultsKey {
    public static let dayKey = "PotePup.Stats.Day"
    public static let todayKeystrokes = "PotePup.Stats.TodayKeystrokes"
    public static let peakKPMToday = "PotePup.Stats.PeakKPMToday"
    public static let todayPetCount = "PotePup.Stats.TodayPetCount"
    public static let totalPetCount = "PotePup.Stats.TotalPetCount"
    public static let totalKeystrokesAllTime = "PotePup.Stats.TotalKeystrokesAllTime"
}

/// Local-only persistence store for today's keystrokes, real-time KPM, daily peak KPM,
/// and head-petting counts with automatic calendar-day rollover.
///
/// Privacy invariant: stores ONLY aggregate integer counters, never individual keys or text.
public final class StatsStore {
    public static let shared = StatsStore()
    public static let defaultKPMWindowSeconds: TimeInterval = 10.0
    public static let defaultPersistBatchSize: Int = 10

    private let defaults: UserDefaults
    private let calendar: Calendar
    private let kpmWindowSeconds: TimeInterval
    private let persistBatchSize: Int
    private let nowProvider: () -> Date
    private let monotonicNowProvider: () -> TimeInterval

    private var currentDayKey: String
    private var todayKeystrokes: Int
    private var peakKPMToday: Int
    private var todayPetCount: Int
    private var totalPetCount: Int
    private var totalKeystrokesAllTime: Int
    private var recentKeystrokeMonotonicTimes: [TimeInterval] = []
    private var unsavedKeystrokeCount: Int = 0

    /// Exposed for unit testing to verify batched disk-write throttling.
    public private(set) var diskFlushCount: Int = 0

    public init(
        defaults: UserDefaults = .standard,
        calendar: Calendar = .current,
        kpmWindowSeconds: TimeInterval = StatsStore.defaultKPMWindowSeconds,
        persistBatchSize: Int = StatsStore.defaultPersistBatchSize,
        nowProvider: @escaping () -> Date = Date.init,
        monotonicNowProvider: @escaping () -> TimeInterval = { ProcessInfo.processInfo.systemUptime }
    ) {
        self.defaults = defaults
        self.calendar = calendar
        self.kpmWindowSeconds = max(1.0, kpmWindowSeconds)
        self.persistBatchSize = max(1, persistBatchSize)
        self.nowProvider = nowProvider
        self.monotonicNowProvider = monotonicNowProvider

        let today = Self.dayKey(for: nowProvider(), calendar: calendar)
        let savedDay = defaults.string(forKey: StatsDefaultsKey.dayKey) ?? ""
        self.totalPetCount = max(0, defaults.integer(forKey: StatsDefaultsKey.totalPetCount))
        self.totalKeystrokesAllTime = max(0, defaults.integer(forKey: StatsDefaultsKey.totalKeystrokesAllTime))

        if savedDay == today {
            self.currentDayKey = today
            self.todayKeystrokes = max(0, defaults.integer(forKey: StatsDefaultsKey.todayKeystrokes))
            self.peakKPMToday = max(0, defaults.integer(forKey: StatsDefaultsKey.peakKPMToday))
            self.todayPetCount = max(0, defaults.integer(forKey: StatsDefaultsKey.todayPetCount))
        } else {
            self.currentDayKey = today
            self.todayKeystrokes = 0
            self.peakKPMToday = 0
            self.todayPetCount = 0
            persistAll()
        }
    }

    /// Formats a `Date` into a local calendar day string `"yyyy-MM-dd"`.
    public static func dayKey(for date: Date, calendar: Calendar = .current) -> String {
        let comps = calendar.dateComponents([.year, .month, .day], from: date)
        let y = comps.year ?? 1970
        let m = comps.month ?? 1
        let d = comps.day ?? 1
        return String(format: "%04d-%02d-%02d", y, m, d)
    }

    /// Records a single physical keystroke, rolling over automatically if the calendar day changed.
    @discardableResult
    public func recordKeystroke(
        at date: Date? = nil,
        monotonicNow: TimeInterval? = nil
    ) -> DailyStatsSnapshot {
        let resolvedDate = date ?? nowProvider()
        let mono = monotonicNow ?? monotonicNowProvider()

        rolloverIfNeeded(for: resolvedDate)

        todayKeystrokes += 1
        totalKeystrokesAllTime += 1
        recentKeystrokeMonotonicTimes.append(mono)
        pruneRecentKeystrokes(at: mono)

        let kpm = computeKPM(at: mono)
        if kpm > peakKPMToday {
            peakKPMToday = kpm
        }

        unsavedKeystrokeCount += 1
        if unsavedKeystrokeCount >= persistBatchSize {
            flush()
        }

        return DailyStatsSnapshot(
            dayKey: currentDayKey,
            todayKeystrokes: todayKeystrokes,
            currentKPM: kpm,
            peakKPMToday: peakKPMToday,
            todayPetCount: todayPetCount,
            totalPetCount: totalPetCount,
            totalKeystrokesAllTime: totalKeystrokesAllTime
        )
    }

    /// Records a head-petting interaction and immediately persists the updated counters.
    @discardableResult
    public func recordHeadPet(
        at date: Date? = nil,
        monotonicNow: TimeInterval? = nil
    ) -> DailyStatsSnapshot {
        let resolvedDate = date ?? nowProvider()
        let mono = monotonicNow ?? monotonicNowProvider()

        rolloverIfNeeded(for: resolvedDate)

        todayPetCount += 1
        totalPetCount += 1
        flush()

        return snapshot(at: resolvedDate, monotonicNow: mono)
    }

    /// Returns a fresh snapshot (rolling over automatically if midnight passed and pruning stale KPM samples).
    public func snapshot(
        at date: Date? = nil,
        monotonicNow: TimeInterval? = nil
    ) -> DailyStatsSnapshot {
        let resolvedDate = date ?? nowProvider()
        let mono = monotonicNow ?? monotonicNowProvider()

        rolloverIfNeeded(for: resolvedDate)
        pruneRecentKeystrokes(at: mono)

        return DailyStatsSnapshot(
            dayKey: currentDayKey,
            todayKeystrokes: todayKeystrokes,
            currentKPM: computeKPM(at: mono),
            peakKPMToday: peakKPMToday,
            todayPetCount: todayPetCount,
            totalPetCount: totalPetCount,
            totalKeystrokesAllTime: totalKeystrokesAllTime
        )
    }

    /// Returns live keystrokes-per-minute at `monotonicNow` without modifying counters.
    public func currentKPM(at monotonicNow: TimeInterval? = nil) -> Int {
        let mono = monotonicNow ?? monotonicNowProvider()
        pruneRecentKeystrokes(at: mono)
        return computeKPM(at: mono)
    }

    /// Flushes all in-memory counters to `UserDefaults` immediately (call on app termination / preferences close).
    public func flush() {
        persistAll()
        unsavedKeystrokeCount = 0
    }

    /// Resets today's counters (keeping all-time totals intact).
    public func resetToday(at date: Date? = nil) {
        let resolvedDate = date ?? nowProvider()
        currentDayKey = Self.dayKey(for: resolvedDate, calendar: calendar)
        todayKeystrokes = 0
        peakKPMToday = 0
        todayPetCount = 0
        recentKeystrokeMonotonicTimes.removeAll()
        flush()
    }

    /// Resets both today's and all-time counters.
    public func resetAll(at date: Date? = nil) {
        totalPetCount = 0
        totalKeystrokesAllTime = 0
        resetToday(at: date)
    }

    /// Merges aggregate integer counters reported by the renderer's `statsUpdated` bridge message
    /// (privacy invariant: integer counters only, never keystroke content).
    @discardableResult
    public func syncFromRenderer(
        todayKeystrokes incomingKeys: Int?,
        peakKPMToday incomingPeakKPM: Int?,
        todayPetCount incomingPets: Int?,
        dayKey incomingDayKey: String? = nil,
        at date: Date? = nil,
        monotonicNow: TimeInterval? = nil
    ) -> DailyStatsSnapshot {
        let resolvedDate = date ?? nowProvider()
        let mono = monotonicNow ?? monotonicNowProvider()
        rolloverIfNeeded(for: resolvedDate)

        if let incomingDayKey, !incomingDayKey.isEmpty, incomingDayKey != currentDayKey {
            return snapshot(at: resolvedDate, monotonicNow: mono)
        }

        var changed = false
        if let keys = incomingKeys, keys > todayKeystrokes {
            let delta = keys - todayKeystrokes
            todayKeystrokes = keys
            totalKeystrokesAllTime += delta
            changed = true
        }
        if let peak = incomingPeakKPM, peak > peakKPMToday {
            peakKPMToday = peak
            changed = true
        }
        if let pets = incomingPets, pets > todayPetCount {
            let delta = pets - todayPetCount
            todayPetCount = pets
            totalPetCount += delta
            changed = true
        }
        if changed {
            flush()
        }
        return snapshot(at: resolvedDate, monotonicNow: mono)
    }

    // MARK: - Internal Helpers

    private func rolloverIfNeeded(for date: Date) {
        let nextDay = Self.dayKey(for: date, calendar: calendar)
        guard nextDay != currentDayKey else { return }
        currentDayKey = nextDay
        todayKeystrokes = 0
        peakKPMToday = 0
        todayPetCount = 0
        recentKeystrokeMonotonicTimes.removeAll()
        flush()
    }

    private func pruneRecentKeystrokes(at now: TimeInterval) {
        let cutoff = now - kpmWindowSeconds
        if let firstValidIdx = recentKeystrokeMonotonicTimes.firstIndex(where: { $0 >= cutoff }) {
            if firstValidIdx > 0 {
                recentKeystrokeMonotonicTimes.removeFirst(firstValidIdx)
            }
        } else if !recentKeystrokeMonotonicTimes.isEmpty {
            recentKeystrokeMonotonicTimes.removeAll(keepingCapacity: true)
        }
    }

    private func computeKPM(at now: TimeInterval) -> Int {
        let cutoff = now - kpmWindowSeconds
        var count = 0
        for t in recentKeystrokeMonotonicTimes.reversed() {
            if t >= cutoff {
                count += 1
            } else {
                break
            }
        }
        guard count > 0 else { return 0 }
        let scaled = Double(count) * (60.0 / kpmWindowSeconds)
        return Int(scaled.rounded())
    }

    private func persistAll() {
        defaults.set(currentDayKey, forKey: StatsDefaultsKey.dayKey)
        defaults.set(todayKeystrokes, forKey: StatsDefaultsKey.todayKeystrokes)
        defaults.set(peakKPMToday, forKey: StatsDefaultsKey.peakKPMToday)
        defaults.set(todayPetCount, forKey: StatsDefaultsKey.todayPetCount)
        defaults.set(totalPetCount, forKey: StatsDefaultsKey.totalPetCount)
        defaults.set(totalKeystrokesAllTime, forKey: StatsDefaultsKey.totalKeystrokesAllTime)
        diskFlushCount += 1
    }
}

// MARK: - Diagnostic Snapshot Generator

/// Summary of a single display included in `DiagnosticSnapshot`.
public struct DiagnosticScreenInfo: Equatable, Sendable {
    public let index: Int
    public let width: Int
    public let height: Int
    public let scaleFactor: Double
    public let isPrimary: Bool
    public let hostsPet: Bool

    public init(
        index: Int,
        width: Int,
        height: Int,
        scaleFactor: Double,
        isPrimary: Bool,
        hostsPet: Bool
    ) {
        self.index = index
        self.width = width
        self.height = height
        self.scaleFactor = scaleFactor
        self.isPrimary = isPrimary
        self.hostsPet = hostsPet
    }
}

/// Privacy-safe diagnostic report snapshot for one-click copy in About / Preferences / GitHub Issues.
/// Never contains typed text, window titles, or personally identifiable content.
public struct DiagnosticSnapshot: Equatable, Sendable {
    public let appVersion: String
    public let buildNumber: String
    public let architecture: String
    public let macOSVersion: String
    public let bundlePath: String
    public let bundleIdentifier: String
    public let permissionSnapshot: InputPermissionSnapshot
    public let breed: Breed
    public let scalePercent: Int
    public let language: AppLanguage
    public let obsMode: ObsCaptureMode
    public let obsHideDesktop: Bool
    public let autoHideFullscreenEnabled: Bool
    public let screens: [DiagnosticScreenInfo]
    public let stats: DailyStatsSnapshot?
    public let generatedAtISO8601: String

    public init(
        appVersion: String,
        buildNumber: String,
        architecture: String = DiagnosticSnapshot.currentArchitecture(),
        macOSVersion: String = ProcessInfo.processInfo.operatingSystemVersionString,
        bundlePath: String,
        bundleIdentifier: String = "com.chanke.potepup",
        permissionSnapshot: InputPermissionSnapshot,
        breed: Breed,
        scalePercent: Int,
        language: AppLanguage = .system,
        obsMode: ObsCaptureMode = .off,
        obsHideDesktop: Bool = false,
        autoHideFullscreenEnabled: Bool = true,
        screens: [DiagnosticScreenInfo] = [],
        stats: DailyStatsSnapshot? = nil,
        generatedAtISO8601: String = DiagnosticSnapshot.iso8601String(from: Date())
    ) {
        self.appVersion = appVersion
        self.buildNumber = buildNumber
        self.architecture = architecture
        self.macOSVersion = macOSVersion
        self.bundlePath = bundlePath
        self.bundleIdentifier = bundleIdentifier
        self.permissionSnapshot = permissionSnapshot
        self.breed = breed
        self.scalePercent = scalePercent
        self.language = language
        self.obsMode = obsMode
        self.obsHideDesktop = obsHideDesktop
        self.autoHideFullscreenEnabled = autoHideFullscreenEnabled
        self.screens = screens
        self.stats = stats
        self.generatedAtISO8601 = generatedAtISO8601
    }

    public static func currentArchitecture() -> String {
        #if arch(arm64)
        return "arm64"
        #elseif arch(x86_64)
        return "x86_64"
        #else
        return "unknown"
        #endif
    }

    public static func iso8601String(from date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        return formatter.string(from: date)
    }

    /// Formats a clean, plain-text diagnostic block suitable for clipboard copy and bug reports.
    public func formattedReport(language overrideLanguage: ResolvedLanguage? = nil) -> String {
        let lang = overrideLanguage ?? language.resolved()
        func t(_ key: L10nKey) -> String {
            LocalizationManager.string(key, language: lang)
        }

        let obsText: String
        switch obsMode {
        case .off:
            obsText = t(.menuObsOff)
        case .transparentWindow:
            obsText = obsHideDesktop
                ? "\(t(.menuObsTransparent)) + \(t(.menuObsHideDesktop))"
                : t(.menuObsTransparent)
        case .greenScreen:
            obsText = obsHideDesktop
                ? "\(t(.menuObsGreenScreen)) + \(t(.menuObsHideDesktop))"
                : t(.menuObsGreenScreen)
        }

        let permModeText: String
        switch permissionSnapshot.captureMode {
        case .dualLayerActive, .hidOnly:
            permModeText = t(.permStatusReady)
        case .eventTapFallback:
            permModeText = permissionSnapshot.inputMonitoringGranted
                ? t(.permStatusReady)
                : t(.permStatusAccessibilityFallback)
        case .needsPermission:
            permModeText = t(.permStatusNeedsPermission)
        case .authorizedPending:
            permModeText = t(.permStatusNeedsRestart)
        }

        let permDetail = "\(permModeText) [mode=\(permissionSnapshot.captureMode.rawValue), inputMonitoring=\(permissionSnapshot.inputMonitoringGranted), hid=\(permissionSnapshot.isHIDActive), tap=\(permissionSnapshot.isEventTapActive)]"
        let breedName = LocalizationManager.breedName(breed, language: lang)
        let fsText = autoHideFullscreenEnabled ? t(.commonEnabled) : t(.commonDisabled)

        var lines: [String] = [
            "=== \(t(.diagHeader)) ===",
            "\(t(.diagVersion)): v\(appVersion) (build \(buildNumber))",
            "\(t(.diagArchitecture)): \(architecture)",
            "\(t(.diagMacOS)): \(macOSVersion)",
            "\(t(.diagBundlePath)): \(bundlePath) (\(bundleIdentifier))",
            "\(t(.diagPermission)): \(permDetail)",
            "\(t(.diagBreed)): \(breedName) (\(breed.rawValue))",
            "\(t(.diagScale)): \(scalePercent)%",
            "\(t(.diagObsMode)): \(obsText)",
            "\(t(.diagAutoHideFullscreen)): \(fsText)"
        ]

        if screens.isEmpty {
            lines.append("\(t(.diagScreens)): none")
        } else {
            let screenSummary = screens.map { s -> String in
                var tags: [String] = []
                if s.isPrimary { tags.append("primary") }
                if s.hostsPet { tags.append("pet") }
                let tagStr = tags.isEmpty ? "" : " [\(tags.joined(separator: ","))]"
                let scaleStr = String(format: "%.1fx", s.scaleFactor)
                return "#\(s.index) \(s.width)x\(s.height)@\(scaleStr)\(tagStr)"
            }.joined(separator: "; ")
            lines.append("\(t(.diagScreens)): \(screenSummary)")
        }

        if let stats {
            lines.append(
                "\(t(.diagTodayStats)): day=\(stats.dayKey), keys=\(stats.todayKeystrokes), kpm=\(stats.currentKPM), peakKpm=\(stats.peakKPMToday), pets=\(stats.todayPetCount)/\(stats.totalPetCount)"
            )
        }

        lines.append("Timestamp: \(generatedAtISO8601)")
        return lines.joined(separator: "\n")
    }
}
