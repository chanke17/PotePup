import Foundation
import CoreGraphics

/// Telemetry for verifying 120Hz scale coalescing and `maxInFlight <= 1` backpressure.
public struct ScaleCoalescerTelemetry: Equatable, Sendable {
    public var rawUpdates: Int = 0
    public var flushedUpdates: Int = 0
    public var maxInFlight: Int = 0
    public var currentInFlight: Int = 0

    public init(
        rawUpdates: Int = 0,
        flushedUpdates: Int = 0,
        maxInFlight: Int = 0,
        currentInFlight: Int = 0
    ) {
        self.rawUpdates = rawUpdates
        self.flushedUpdates = flushedUpdates
        self.maxInFlight = maxInFlight
        self.currentInFlight = currentInFlight
    }

    public var reductionRatio: Double {
        guard rawUpdates > 0 else { return 0 }
        let saved = max(0, rawUpdates - flushedUpdates)
        return Double(saved) / Double(rawUpdates)
    }
}

/// 120Hz (`~8.33ms`) scale-event coalescer with O(1) latest-value overwrite and strict
/// `maxInFlight <= 1` backpressure protection for zero-queue `WKWebView.evaluateJavaScript` scaling.
public struct ScaleCoalescer: Sendable {
    public static let defaultActiveInterval: TimeInterval = 1.0 / 120.0
    public static let defaultEpsilon: CGFloat = 0.0004

    public let activeInterval: TimeInterval
    public let epsilon: CGFloat
    public let maxScale: CGFloat

    public private(set) var pendingScale: CGFloat?
    public private(set) var lastDispatchedScale: CGFloat?
    public private(set) var isInFlight: Bool = false
    public private(set) var lastFlushTime: TimeInterval?
    public private(set) var telemetry = ScaleCoalescerTelemetry()

    public init(
        activeInterval: TimeInterval = ScaleCoalescer.defaultActiveInterval,
        epsilon: CGFloat = ScaleCoalescer.defaultEpsilon,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) {
        self.activeInterval = activeInterval
        self.epsilon = epsilon
        self.maxScale = maxScale
    }

    public var hasPendingWork: Bool {
        pendingScale != nil
    }

    /// Records the latest requested scale in O(1), coalescing high-rate slider/wheel events
    /// and dropping redundant updates within `epsilon` of the last dispatched scale.
    @discardableResult
    public mutating func enqueue(scale rawScale: CGFloat, at timestamp: TimeInterval) -> Bool {
        _ = timestamp
        telemetry.rawUpdates += 1
        let clamped = WindowSizePreset.clampScale(rawScale)
        if let last = lastDispatchedScale, abs(clamped - last) < epsilon {
            pendingScale = nil
            return false
        }
        pendingScale = clamped
        return true
    }

    /// Returns the delay before the next scale IPC should flush, `0` when ready immediately,
    /// or `nil` when already in-flight or nothing is pending.
    public func nextFlushDelay(at timestamp: TimeInterval) -> TimeInterval? {
        guard !isInFlight, pendingScale != nil else { return nil }
        guard let lastFlush = lastFlushTime else { return 0 }
        let elapsed = timestamp - lastFlush
        if elapsed >= activeInterval - 1e-6 {
            return 0
        }
        return max(0, activeInterval - elapsed)
    }

    /// Pops the latest coalesced `(scale, visualRatio)` if ready (or immediately when `force == true`)
    /// and engages the `isInFlight` backpressure gate until `completeInFlight()` is called.
    public mutating func popReadyScale(
        at timestamp: TimeInterval,
        force: Bool = false
    ) -> (scale: CGFloat, visualRatio: CGFloat)? {
        guard !isInFlight, let scale = pendingScale else { return nil }
        if !force {
            guard let delay = nextFlushDelay(at: timestamp), delay <= 1e-6 else {
                return nil
            }
        }

        pendingScale = nil
        lastDispatchedScale = scale
        isInFlight = true
        lastFlushTime = timestamp
        telemetry.flushedUpdates += 1
        telemetry.currentInFlight += 1
        if telemetry.currentInFlight > telemetry.maxInFlight {
            telemetry.maxInFlight = telemetry.currentInFlight
        }

        let ratio = WindowSizePreset.visualRatio(forScale: scale, maxScale: maxScale)
        return (scale, ratio)
    }

    /// Releases the in-flight gate when `evaluateJavaScript` completes.
    public mutating func completeInFlight() {
        isInFlight = false
        telemetry.currentInFlight = max(0, telemetry.currentInFlight - 1)
    }

    /// Seeds `lastDispatchedScale` after an external initial sync without consuming an IPC slot.
    public mutating func markSynced(scale: CGFloat) {
        lastDispatchedScale = WindowSizePreset.clampScale(scale)
        if let pending = pendingScale, abs(pending - (lastDispatchedScale ?? pending)) < epsilon {
            pendingScale = nil
        }
    }

    public mutating func reset(clearTelemetry: Bool = false) {
        pendingScale = nil
        lastDispatchedScale = nil
        isInFlight = false
        lastFlushTime = nil
        if clearTelemetry {
            telemetry = ScaleCoalescerTelemetry()
        } else {
            telemetry.currentInFlight = 0
        }
    }
}

/// Pure, deterministic `250ms` debounce state machine for deferring `UserDefaults` disk writes
/// while the user continuously drags the scale slider or scrolls to zoom, with immediate force-flush
/// on window close or app termination.
public struct ScalePersistenceDebouncer: Sendable {
    public static let defaultDelay: TimeInterval = 0.250

    public let delay: TimeInterval
    public private(set) var pendingScale: CGFloat?
    public private(set) var pendingOrigin: CGPoint?
    public private(set) var deadline: TimeInterval?
    public private(set) var flushCount: Int = 0

    public init(delay: TimeInterval = ScalePersistenceDebouncer.defaultDelay) {
        self.delay = delay
    }

    public var hasPendingWrite: Bool {
        pendingScale != nil
    }

    /// Coalesces a scale (and optional visible origin) write and pushes the flush deadline out by `delay`.
    @discardableResult
    public mutating func schedule(
        scale: CGFloat,
        visibleOrigin: CGPoint? = nil,
        at now: TimeInterval
    ) -> TimeInterval {
        pendingScale = WindowSizePreset.clampScale(scale)
        if let visibleOrigin {
            pendingOrigin = visibleOrigin
        }
        deadline = now + delay
        return delay
    }

    /// Pops the pending write only when `now >= deadline`.
    public mutating func popIfDue(at now: TimeInterval) -> (scale: CGFloat, visibleOrigin: CGPoint?)? {
        guard let due = deadline, now >= due - 1e-6 else { return nil }
        return flushNow()
    }

    /// Immediately pops any pending write regardless of deadline (used on window close / app terminate).
    public mutating func flushNow() -> (scale: CGFloat, visibleOrigin: CGPoint?)? {
        guard let scale = pendingScale else { return nil }
        let origin = pendingOrigin
        pendingScale = nil
        pendingOrigin = nil
        deadline = nil
        flushCount += 1
        return (scale, origin)
    }

    /// Discards any pending debounced write (e.g. when superseded by an immediate direct write).
    public mutating func cancelPending() {
        pendingScale = nil
        pendingOrigin = nil
        deadline = nil
    }
}
