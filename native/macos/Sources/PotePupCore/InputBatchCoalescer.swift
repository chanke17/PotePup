import Foundation

/// Ordered discrete keyboard or mouse button event queued inside a frame-coalesced IPC batch.
public enum DiscreteInputEvent: Equatable, Sendable {
    case keyDown(code: String, label: String?)
    case keyUp(code: String)
    case mouseDown(button: WebMouseButton)
    case mouseUp(button: WebMouseButton)
}

/// Single frame-coalesced IPC payload combining at most one latest normalized pointer coordinate
/// with every discrete key/click event captured during that frame in strict chronological order.
public struct InputBatch: Equatable, Sendable {
    public let mouseMove: NormalizedPoint?
    public let events: [DiscreteInputEvent]

    public init(mouseMove: NormalizedPoint? = nil, events: [DiscreteInputEvent] = []) {
        self.mouseMove = mouseMove
        self.events = events
    }

    public var isEmpty: Bool {
        mouseMove == nil && events.isEmpty
    }
}

/// Runtime telemetry counters for verifying IPC coalescing ratio and `maxInFlight <= 1` backpressure.
public struct InputBatchTelemetry: Equatable, Sendable {
    public var rawEvents: Int = 0
    public var rawMouseMoves: Int = 0
    public var rawDiscreteEvents: Int = 0
    public var flushedBatches: Int = 0
    public var maxInFlight: Int = 0
    public var currentInFlight: Int = 0

    public init(
        rawEvents: Int = 0,
        rawMouseMoves: Int = 0,
        rawDiscreteEvents: Int = 0,
        flushedBatches: Int = 0,
        maxInFlight: Int = 0,
        currentInFlight: Int = 0
    ) {
        self.rawEvents = rawEvents
        self.rawMouseMoves = rawMouseMoves
        self.rawDiscreteEvents = rawDiscreteEvents
        self.flushedBatches = flushedBatches
        self.maxInFlight = maxInFlight
        self.currentInFlight = currentInFlight
    }

    /// Fraction of raw events eliminated from cross-process IPC (`0.0` .. `1.0`).
    public var reductionRatio: Double {
        guard rawEvents > 0 else { return 0 }
        let saved = max(0, rawEvents - flushedBatches)
        return Double(saved) / Double(rawEvents)
    }
}

/// 120Hz (`~8.33ms`) frame-coalesced input batcher with fine deadzone, idle power-saving cadence,
/// zero-loss discrete event ordering, and in-flight IPC backpressure protection.
///
/// Design invariants:
/// - High-polling-rate mice (500–1000Hz) only perform O(1) overwrite of `pendingMouse` in memory.
/// - Fine `0.0008` deadzone is measured against `lastDispatchedMouse` so gradual micro-movements
///   accumulate cleanly without staircase stepping.
/// - Every `keyDown`, `keyUp`, `mouseDown`, `mouseUp` is preserved in exact arrival order (0 drops).
/// - While `isInFlight == true` (previous `evaluateJavaScript` has not completed), no new batch is
///   popped; new mouse moves overwrite `pendingMouse` and new discrete events continue queuing until
///   `completeInFlight()` releases backpressure.
/// - Idle (`>= 3.0s` without activity) drops pointer-only pacing to `15Hz`; paused/locked drops to `0Hz`.
public struct InputBatchCoalescer: Sendable {
    public static let defaultActiveInterval: TimeInterval = 1.0 / 120.0
    public static let defaultIdleInterval: TimeInterval = 1.0 / 15.0
    public static let defaultIdleAfterSeconds: TimeInterval = 3.0
    public static let defaultDeadzone: Double = 0.0008

    public let activeInterval: TimeInterval
    public let idleInterval: TimeInterval
    public let idleAfterSeconds: TimeInterval
    public let deadzone: Double

    public private(set) var pendingMouse: NormalizedPoint?
    public private(set) var lastDispatchedMouse: NormalizedPoint?
    public private(set) var pendingEvents: [DiscreteInputEvent] = []
    public private(set) var isInFlight: Bool = false
    public private(set) var isPaused: Bool = false
    public private(set) var lastFlushTime: TimeInterval?
    public private(set) var lastActivityTime: TimeInterval?
    public private(set) var telemetry = InputBatchTelemetry()

    public init(
        activeInterval: TimeInterval = InputBatchCoalescer.defaultActiveInterval,
        idleInterval: TimeInterval = InputBatchCoalescer.defaultIdleInterval,
        idleAfterSeconds: TimeInterval = InputBatchCoalescer.defaultIdleAfterSeconds,
        deadzone: Double = InputBatchCoalescer.defaultDeadzone
    ) {
        self.activeInterval = activeInterval
        self.idleInterval = idleInterval
        self.idleAfterSeconds = idleAfterSeconds
        self.deadzone = deadzone
    }

    public var hasPendingWork: Bool {
        pendingMouse != nil || !pendingEvents.isEmpty
    }

    /// Whether the input stream has been idle for at least `idleAfterSeconds` with no pending discrete events.
    public func isIdle(at timestamp: TimeInterval) -> Bool {
        guard pendingEvents.isEmpty else { return false }
        guard let last = lastActivityTime else { return false }
        return (timestamp - last) >= idleAfterSeconds
    }

    /// Current pacing interval (`activeInterval` ~8.33ms when active or discrete events pending; `idleInterval` ~66.7ms when idle).
    public func currentInterval(at timestamp: TimeInterval) -> TimeInterval {
        if !pendingEvents.isEmpty {
            return activeInterval
        }
        return isIdle(at: timestamp) ? idleInterval : activeInterval
    }

    /// Records a pointer coordinate in O(1), coalescing high-rate samples onto the latest value
    /// while skipping sub-deadzone jitter relative to the last dispatched coordinate.
    @discardableResult
    public mutating func enqueueMouseMove(_ point: NormalizedPoint, at timestamp: TimeInterval) -> Bool {
        telemetry.rawEvents += 1
        telemetry.rawMouseMoves += 1
        guard !isPaused else { return false }

        if let lastSent = lastDispatchedMouse {
            if abs(point.nx - lastSent.nx) < deadzone && abs(point.ny - lastSent.ny) < deadzone {
                // If pointer drifted away and returned within deadzone before flush, drop stale pending move.
                pendingMouse = nil
                return false
            }
        }

        pendingMouse = point
        lastActivityTime = timestamp
        return true
    }

    public mutating func enqueueKeyDown(_ descriptor: KeyDescriptor, at timestamp: TimeInterval) {
        telemetry.rawEvents += 1
        telemetry.rawDiscreteEvents += 1
        guard !isPaused else { return }
        pendingEvents.append(.keyDown(code: descriptor.code, label: descriptor.label))
        lastActivityTime = timestamp
    }

    public mutating func enqueueKeyUp(_ descriptor: KeyDescriptor, at timestamp: TimeInterval) {
        telemetry.rawEvents += 1
        telemetry.rawDiscreteEvents += 1
        guard !isPaused else { return }
        pendingEvents.append(.keyUp(code: descriptor.code))
    }

    public mutating func enqueueMouseDown(_ button: WebMouseButton, at timestamp: TimeInterval) {
        telemetry.rawEvents += 1
        telemetry.rawDiscreteEvents += 1
        guard !isPaused else { return }
        pendingEvents.append(.mouseDown(button: button))
        lastActivityTime = timestamp
    }

    public mutating func enqueueMouseUp(_ button: WebMouseButton, at timestamp: TimeInterval) {
        telemetry.rawEvents += 1
        telemetry.rawDiscreteEvents += 1
        guard !isPaused else { return }
        pendingEvents.append(.mouseUp(button: button))
        lastActivityTime = timestamp
    }

    /// Marks external activity (e.g., scroll wheel) without queueing an IPC event.
    public mutating func markActivity(at timestamp: TimeInterval) {
        lastActivityTime = timestamp
    }

    /// Returns the time remaining before the next batch should be flushed, `0` when ready immediately,
    /// or `nil` when paused, already in-flight, or nothing is pending.
    public func nextFlushDelay(at timestamp: TimeInterval) -> TimeInterval? {
        guard !isPaused, !isInFlight, hasPendingWork else { return nil }
        guard let lastFlush = lastFlushTime else { return 0 }
        let required = currentInterval(at: timestamp)
        let elapsed = timestamp - lastFlush
        if elapsed >= required - 1e-6 {
            return 0
        }
        return max(0, required - elapsed)
    }

    /// Pops a single coalesced batch if ready (or immediately when `force == true` after a timer fires)
    /// and marks the bridge as in-flight until `completeInFlight()` is called.
    public mutating func popReadyBatch(at timestamp: TimeInterval, force: Bool = false) -> InputBatch? {
        guard !isPaused, !isInFlight, hasPendingWork else { return nil }
        if !force {
            guard let delay = nextFlushDelay(at: timestamp), delay <= 1e-6 else {
                return nil
            }
        }

        let mouse = pendingMouse
        let events = pendingEvents
        pendingMouse = nil
        pendingEvents.removeAll(keepingCapacity: true)

        if let mouse {
            lastDispatchedMouse = mouse
        }

        isInFlight = true
        lastFlushTime = timestamp
        telemetry.flushedBatches += 1
        telemetry.currentInFlight += 1
        if telemetry.currentInFlight > telemetry.maxInFlight {
            telemetry.maxInFlight = telemetry.currentInFlight
        }

        return InputBatch(mouseMove: mouse, events: events)
    }

    /// Releases the in-flight backpressure gate when `WKWebView.evaluateJavaScript` completes.
    public mutating func completeInFlight() {
        isInFlight = false
        telemetry.currentInFlight = max(0, telemetry.currentInFlight - 1)
    }

    /// Pauses (0 Hz on screen lock/sleep) or resumes input coalescing.
    public mutating func setPaused(_ paused: Bool) {
        isPaused = paused
        if paused {
            pendingMouse = nil
            pendingEvents.removeAll(keepingCapacity: true)
        } else {
            lastFlushTime = nil
        }
    }

    /// Resets queued and pacing state (e.g., on renderer reload or wake).
    public mutating func reset(clearTelemetry: Bool = false) {
        pendingMouse = nil
        lastDispatchedMouse = nil
        pendingEvents.removeAll(keepingCapacity: true)
        isInFlight = false
        lastFlushTime = nil
        lastActivityTime = nil
        if clearTelemetry {
            telemetry = InputBatchTelemetry()
        } else {
            telemetry.currentInFlight = 0
        }
    }
}
