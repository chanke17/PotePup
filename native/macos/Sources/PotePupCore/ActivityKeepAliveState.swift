import Foundation

/// Action emitted by `ActivityKeepAliveStateMachine` instructing the AppKit host
/// whether to call `ProcessInfo.beginActivity` or `ProcessInfo.endActivity`.
public enum ActivityKeepAliveTransition: Equatable, Sendable {
    case acquire
    case release
    case noChange
}

/// Pure-Swift, deterministic state machine controlling the macOS App Nap keep-alive
/// `ProcessInfo` latency-critical activity token.
///
/// Policy:
/// - Hold `[.userInitiatedAllowingIdleSystemSleep, .latencyCritical]` whenever the app is
///   running and the user's display/session is awake & unlocked so macOS never throttles
///   the unfocused `LSUIElement` overlay or its `WKWebView` `requestAnimationFrame` loop.
/// - Immediately release the activity token on screen lock, display sleep, system sleep,
///   fast-user-switch session resign, or app termination to preserve battery.
/// - Immediately re-acquire the token once all sleep/lock reasons clear.
public struct ActivityKeepAliveStateMachine: Equatable, Sendable {
    public private(set) var isStarted: Bool = false
    public private(set) var isScreenLocked: Bool = false
    public private(set) var isScreenAsleep: Bool = false
    public private(set) var isSystemAsleep: Bool = false
    public private(set) var isSessionResigned: Bool = false
    public private(set) var isTerminating: Bool = false
    public private(set) var isHoldingActivity: Bool = false

    public init() {}

    /// Whether the process should actively hold a latency-critical anti-App-Nap activity token.
    public var shouldHoldActivity: Bool {
        isStarted
            && !isTerminating
            && !isScreenLocked
            && !isScreenAsleep
            && !isSystemAsleep
            && !isSessionResigned
    }

    @discardableResult
    public mutating func start() -> ActivityKeepAliveTransition {
        isStarted = true
        isTerminating = false
        return evaluateTransition()
    }

    @discardableResult
    public mutating func setScreenLocked(_ locked: Bool) -> ActivityKeepAliveTransition {
        isScreenLocked = locked
        return evaluateTransition()
    }

    @discardableResult
    public mutating func setScreenAsleep(_ asleep: Bool) -> ActivityKeepAliveTransition {
        isScreenAsleep = asleep
        return evaluateTransition()
    }

    @discardableResult
    public mutating func setSystemAsleep(_ asleep: Bool) -> ActivityKeepAliveTransition {
        isSystemAsleep = asleep
        return evaluateTransition()
    }

    @discardableResult
    public mutating func setSessionResigned(_ resigned: Bool) -> ActivityKeepAliveTransition {
        isSessionResigned = resigned
        return evaluateTransition()
    }

    @discardableResult
    public mutating func stop() -> ActivityKeepAliveTransition {
        isTerminating = true
        isStarted = false
        return evaluateTransition()
    }

    private mutating func evaluateTransition() -> ActivityKeepAliveTransition {
        let desired = shouldHoldActivity
        if desired && !isHoldingActivity {
            isHoldingActivity = true
            return .acquire
        }
        if !desired && isHoldingActivity {
            isHoldingActivity = false
            return .release
        }
        return .noChange
    }
}
