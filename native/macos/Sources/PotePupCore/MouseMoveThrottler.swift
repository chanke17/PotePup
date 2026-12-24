import Foundation

/// Adaptive 60Hz (active) / 15Hz (idle >= 3s) mouse-move throttler with `0.002` axis deadzone
/// per frozen Spec Section 3.2 & 3.6.
public struct MouseMoveThrottler: Sendable {
    public let activeInterval: TimeInterval
    public let idleInterval: TimeInterval
    public let idleAfterSeconds: TimeInterval
    public let deadzone: Double

    private var lastEmitTime: TimeInterval?
    private var lastEmittedPoint: NormalizedPoint?
    private var lastActivityTime: TimeInterval?

    public init(
        activeInterval: TimeInterval = 1.0 / 60.0,
        idleInterval: TimeInterval = 1.0 / 15.0,
        idleAfterSeconds: TimeInterval = 3.0,
        deadzone: Double = 0.002
    ) {
        self.activeInterval = activeInterval
        self.idleInterval = idleInterval
        self.idleAfterSeconds = idleAfterSeconds
        self.deadzone = deadzone
    }

    /// Marks non-mouse input activity (e.g., keystroke or mouse click) to keep active 60Hz cadence.
    public mutating func markActivity(at timestamp: TimeInterval) {
        lastActivityTime = timestamp
    }

    /// Whether the input stream has been idle for at least `idleAfterSeconds`.
    public func isIdle(at timestamp: TimeInterval) -> Bool {
        guard let last = lastActivityTime else { return false }
        return (timestamp - last) >= idleAfterSeconds
    }

    /// Current minimum sampling interval (`activeInterval` when active, `idleInterval` when idle).
    public func currentInterval(at timestamp: TimeInterval) -> TimeInterval {
        isIdle(at: timestamp) ? idleInterval : activeInterval
    }

    /// Evaluates whether `point` at `timestamp` should be dispatched to the renderer.
    /// Skips dispatch when `abs(nx - lastNx) < deadzone && abs(ny - lastNy) < deadzone`,
    /// or when elapsed time since last dispatch is below the active/idle interval.
    public mutating func shouldEmit(
        point: NormalizedPoint,
        at timestamp: TimeInterval
    ) -> NormalizedPoint? {
        if let prev = lastEmittedPoint {
            if abs(point.nx - prev.nx) < deadzone && abs(point.ny - prev.ny) < deadzone {
                return nil
            }
        }

        let requiredInterval = currentInterval(at: timestamp)
        if let lastTime = lastEmitTime, (timestamp - lastTime) < requiredInterval {
            return nil
        }

        lastEmitTime = timestamp
        lastEmittedPoint = point
        lastActivityTime = timestamp
        return point
    }

    /// Resets throttle state (e.g. after renderer reload or wake from sleep).
    public mutating func reset() {
        lastEmitTime = nil
        lastEmittedPoint = nil
        lastActivityTime = nil
    }
}

/// Enforces `>= 75ms` minimum interval for OS auto-repeat `keyDown` events of the same key
/// to prevent IPC flooding while still allowing deliberate held-key animation rhythm.
public struct KeyRepeatThrottler: Sendable {
    public let minRepeatInterval: TimeInterval
    private var lastKeyDownTime: [UInt16: TimeInterval] = [:]

    public init(minRepeatInterval: TimeInterval = 0.075) {
        self.minRepeatInterval = minRepeatInterval
    }

    /// Returns `true` if a key-down event should be forwarded.
    /// Fresh (non-repeat) key presses always pass and record their timestamp.
    /// Repeat presses only pass when at least `minRepeatInterval` (`75ms`) has elapsed.
    public mutating func shouldAllowKeyDown(
        keyCode: UInt16,
        isRepeat: Bool,
        at timestamp: TimeInterval
    ) -> Bool {
        if !isRepeat {
            lastKeyDownTime[keyCode] = timestamp
            return true
        }
        if let last = lastKeyDownTime[keyCode], (timestamp - last) < minRepeatInterval {
            return false
        }
        lastKeyDownTime[keyCode] = timestamp
        return true
    }

    public mutating func markKeyUp(keyCode: UInt16) {
        lastKeyDownTime.removeValue(forKey: keyCode)
    }

    public mutating func reset() {
        lastKeyDownTime.removeAll()
    }
}
