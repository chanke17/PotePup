import Foundation
import CoreGraphics

/// Throw behavior mode aligned 1:1 with `window.PotePupBridge.throwFrisbee({ mode, targetX, targetY })`.
public enum FrisbeeThrowMode: String, CaseIterable, Equatable, Sendable {
    case auto = "auto"
    case midair = "midair"
    case ground = "ground"

    public init(rawOrDefault raw: String?) {
        let normalized = raw?
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .lowercased()
        switch normalized {
        case "midair":
            self = .midair
        case "ground":
            self = .ground
        default:
            self = .auto
        }
    }
}

/// Arena layout payload aligned 1:1 with
/// `window.PotePupBridge?.setArenaLayout?.({ active, arenaWidth, arenaHeight, deskX, deskY, visualRatio })`.
public struct FrisbeeArenaLayout: Equatable, Sendable {
    public let active: Bool
    public let arenaWidth: Double
    public let arenaHeight: Double
    public let deskX: Double
    public let deskY: Double
    public let visualRatio: Double

    public init(
        active: Bool,
        arenaWidth: Double,
        arenaHeight: Double,
        deskX: Double,
        deskY: Double,
        visualRatio: Double
    ) {
        self.active = active
        self.arenaWidth = arenaWidth
        self.arenaHeight = arenaHeight
        self.deskX = deskX
        self.deskY = deskY
        self.visualRatio = visualRatio
    }
}

/// Throw target payload aligned 1:1 with
/// `window.PotePupBridge?.throwFrisbee?.({ mode, targetX, targetY })` (with optional `vx`/`vy` passthrough).
public struct FrisbeeThrowTarget: Equatable, Sendable {
    public let mode: FrisbeeThrowMode
    public let targetX: Double
    public let targetY: Double
    public let vx: Double?
    public let vy: Double?

    public init(
        mode: FrisbeeThrowMode,
        targetX: Double,
        targetY: Double,
        vx: Double? = nil,
        vy: Double? = nil
    ) {
        self.mode = mode
        self.targetX = targetX
        self.targetY = targetY
        self.vx = vx
        self.vy = vy
    }
}

/// Pure AppKit <-> Web zero-pixel-jump coordinate mapping and far-throw target selection
/// for the fullscreen transparent frisbee chase stage.
public enum FrisbeeArenaGeometry {
    public static let defaultHorizontalMargin: Double = 96.0
    public static let defaultTopMargin: Double = 84.0
    public static let defaultBottomMargin: Double = 84.0

    /// Converts the compact `homeFrame` (`540 × 472 pt` envelope, AppKit bottom-left origin)
    /// into Web top-left DOM coordinates inside `arenaFrame` (`screen.visibleFrame`, supporting
    /// multi-display negative coordinates) so the pet & keyboard stay anchored with 0 px jump:
    /// - `deskX = homeFrame.midX - arenaFrame.minX`
    /// - `deskY = arenaFrame.maxY - homeFrame.midY`
    /// - `arenaWidth = arenaFrame.width`, `arenaHeight = arenaFrame.height`
    public static func activeLayout(
        homeFrame: CGRect,
        arenaFrame: CGRect,
        visualRatio: CGFloat
    ) -> FrisbeeArenaLayout {
        let clampedRatio = min(1.0, max(0.1, Double(visualRatio)))
        return FrisbeeArenaLayout(
            active: true,
            arenaWidth: max(1.0, Double(arenaFrame.width)),
            arenaHeight: max(1.0, Double(arenaFrame.height)),
            deskX: Double(homeFrame.midX - arenaFrame.minX),
            deskY: Double(arenaFrame.maxY - homeFrame.midY),
            visualRatio: clampedRatio
        )
    }

    /// Builds the collapsed compact-window layout (`active: false`) centered inside `homeFrame`.
    public static func inactiveLayout(
        homeFrame: CGRect,
        visualRatio: CGFloat
    ) -> FrisbeeArenaLayout {
        let width = max(1.0, Double(homeFrame.width))
        let height = max(1.0, Double(homeFrame.height))
        let clampedRatio = min(1.0, max(0.1, Double(visualRatio)))
        return FrisbeeArenaLayout(
            active: false,
            arenaWidth: width,
            arenaHeight: height,
            deskX: width * 0.5,
            deskY: height * 0.5,
            visualRatio: clampedRatio
        )
    }

    /// Picks a far-throw target `(targetX, targetY)` inside the visible safe margins of `layout`:
    /// - By default, compares available space on both sides of `deskX` and throws toward the most spacious side.
    /// - When a meaningful `vx` flick vector is supplied by the renderer, respects its horizontal direction.
    /// - Clamps `(targetX, targetY)` strictly within safe screen margins so the frisbee never leaves the desktop.
    public static func pickThrowTarget(
        layout: FrisbeeArenaLayout,
        mode: FrisbeeThrowMode,
        vx: Double? = nil,
        vy: Double? = nil,
        horizontalMargin: Double = defaultHorizontalMargin,
        topMargin: Double = defaultTopMargin,
        bottomMargin: Double = defaultBottomMargin
    ) -> FrisbeeThrowTarget {
        let width = max(1.0, layout.arenaWidth)
        let height = max(1.0, layout.arenaHeight)

        let safeMarginX = min(max(0.0, horizontalMargin), width * 0.22)
        let safeTop = min(max(0.0, topMargin), height * 0.20)
        let safeBottom = min(max(0.0, bottomMargin), height * 0.20)

        let minX = safeMarginX
        let maxX = max(minX, width - safeMarginX)
        let minY = safeTop
        let maxY = max(minY, height - safeBottom)

        let cleanVx: Double? = vx.flatMap { $0.isFinite ? $0 : nil }
        let cleanVy: Double? = vy.flatMap { $0.isFinite ? $0 : nil }

        let clampedDeskX = min(max(layout.deskX, 0.0), width)
        let leftSpace = max(0.0, clampedDeskX - minX)
        let rightSpace = max(0.0, maxX - clampedDeskX)

        let hasMeaningfulVx = cleanVx.map { abs($0) > 0.05 } ?? false
        let dirX: Double
        if let vxVal = cleanVx, hasMeaningfulVx {
            dirX = vxVal > 0 ? 1.0 : -1.0
        } else {
            dirX = (leftSpace >= rightSpace) ? -1.0 : 1.0
        }

        let sideSpace = dirX < 0 ? leftSpace : rightSpace
        let spanFraction: Double
        if let vxVal = cleanVx, hasMeaningfulVx {
            let absVx = abs(vxVal)
            let strength: Double
            if absVx <= 2.0 {
                strength = min(1.0, max(0.35, absVx))
            } else {
                strength = min(1.0, max(0.35, absVx / 900.0))
            }
            spanFraction = 0.45 + 0.40 * strength
        } else {
            spanFraction = 0.72
        }

        let rawTargetX = clampedDeskX + dirX * (sideSpace * spanFraction)
        let targetX = min(max(rawTargetX, minX), maxX)

        let clampedDeskY = min(max(layout.deskY, 0.0), height)
        let baseTargetY: Double
        switch mode {
        case .midair:
            baseTargetY = min(clampedDeskY - height * 0.24, height * 0.42)
        case .ground:
            baseTargetY = clampedDeskY + min(24.0, height * 0.04)
        case .auto:
            baseTargetY = clampedDeskY - height * 0.12
        }

        let verticalOffset: Double
        if let vyVal = cleanVy, abs(vyVal) > 0.05 {
            let absVy = abs(vyVal)
            if absVy <= 2.0 {
                verticalOffset = vyVal * (height * 0.28)
            } else {
                verticalOffset = min(height * 0.36, max(-height * 0.36, vyVal * 0.28))
            }
        } else {
            verticalOffset = 0.0
        }

        let targetY = min(max(baseTargetY + verticalOffset, minY), maxY)
        return FrisbeeThrowTarget(
            mode: mode,
            targetX: targetX,
            targetY: targetY,
            vx: cleanVx,
            vy: cleanVy
        )
    }
}

/// Interaction & click-through mode of the fullscreen frisbee arena panel:
/// - `idle`: Compact `540 × 472` envelope with dynamic scaled `hitTest` (including desk mini-frisbee prop)
/// - `grabbing`: Fullscreen expanded arena with `ignoresMouseEvents == false` and fullscreen mouse passthrough to `WKWebView`
/// - `chasing`: Fullscreen expanded arena with 100% click-through (`ignoresMouseEvents == true`)
public enum FrisbeeArenaMode: String, Equatable, Sendable {
    case idle
    case grabbing
    case chasing

    /// True whenever the panel is expanded to fullscreen (`grabbing` or `chasing`).
    public var isExpanded: Bool {
        self != .idle
    }

    /// True only in `chasing` phase when 100% fullscreen click-through must be enforced.
    public var forcesClickThrough: Bool {
        self == .chasing
    }

    /// True only in `grabbing` phase when fullscreen pointer events hit and pass verbatim to `WKWebView`.
    public var passesFullscreenDragToWebView: Bool {
        self == .grabbing
    }
}

/// Deterministic three-phase lifecycle state machine for the fullscreen transparent frisbee arena:
/// - `idle` -> `grabbing(Session)` (fullscreen grab & aim, `ignoresMouseEvents == false`, `10.0s` grab timeout)
/// - `grabbing(Session)` -> `chasing(Session)` (fullscreen 100% click-through, fresh `18.0s` chase watchdog from throw time)
/// - Direct menu / legacy `requestFrisbeeThrow`: `idle` -> `chasing(Session)` (`18.0s` chase watchdog)
/// - Strict re-entry protection: NEVER overwrites `savedHomeFrame` or `arenaFrame` while expanded
/// - Safe collapse on `frisbeeFinished`, `frisbeeGrabCancelled`, grab/chase timeouts, screen lock/sleep, display change, or reset
public struct FrisbeeArenaStateMachine: Equatable, Sendable {
    /// Independent safety timeout while holding/aiming the frisbee before release.
    public static let defaultGrabTimeout: TimeInterval = 10.0
    /// Chase safety watchdog timeout starting from the exact moment the frisbee is thrown.
    public static let defaultChaseTimeout: TimeInterval = 18.0
    /// Backward-compatible alias for the chase watchdog timeout (`18.0s`).
    public static let defaultSafetyTimeout: TimeInterval = defaultChaseTimeout

    public enum CollapseReason: String, Equatable, Sendable {
        case rendererFinished
        case grabCancelled
        case grabTimeout
        case safetyTimeout
        case screenLocked
        case displayAsleep
        case systemAsleep
        case sessionResigned
        case resetPosition
        case screenParametersChanged
        case appTerminating
    }

    public struct Session: Equatable, Sendable {
        public let homeFrame: CGRect
        public let arenaFrame: CGRect
        public let startedAt: TimeInterval
        public var phaseStartedAt: TimeInterval
        public var deadline: TimeInterval
        public var visualRatio: CGFloat
        public var throwCount: Int

        public init(
            homeFrame: CGRect,
            arenaFrame: CGRect,
            startedAt: TimeInterval,
            phaseStartedAt: TimeInterval? = nil,
            deadline: TimeInterval,
            visualRatio: CGFloat,
            throwCount: Int
        ) {
            self.homeFrame = homeFrame
            self.arenaFrame = arenaFrame
            self.startedAt = startedAt
            self.phaseStartedAt = phaseStartedAt ?? startedAt
            self.deadline = deadline
            self.visualRatio = visualRatio
            self.throwCount = throwCount
        }
    }

    public enum Phase: Equatable, Sendable {
        case idle
        case grabbing(Session)
        case chasing(Session)
    }

    public enum GrabCommand: Equatable, Sendable {
        case expandForGrab(
            homeFrame: CGRect,
            arenaFrame: CGRect,
            layout: FrisbeeArenaLayout,
            timeout: TimeInterval
        )
        case refreshGrabInActiveArena(
            layout: FrisbeeArenaLayout,
            timeout: TimeInterval
        )
    }

    public enum RendererThrownCommand: Equatable, Sendable {
        /// Already expanded in `grabbing` (or `chasing`): switch immediately to 100% click-through
        /// and start a fresh `18.0s` chase watchdog WITHOUT calling `setFrame` or overriding trajectory.
        case switchToChasing(timeout: TimeInterval)
        /// Defensive fallback if renderer posts `frisbeeThrown` directly from `idle`.
        case expandToChasing(
            homeFrame: CGRect,
            arenaFrame: CGRect,
            layout: FrisbeeArenaLayout,
            timeout: TimeInterval
        )
    }

    public enum ThrowCommand: Equatable, Sendable {
        case expandAndThrow(
            homeFrame: CGRect,
            arenaFrame: CGRect,
            layout: FrisbeeArenaLayout,
            target: FrisbeeThrowTarget,
            timeout: TimeInterval
        )
        case rethrowInActiveArena(
            layout: FrisbeeArenaLayout,
            target: FrisbeeThrowTarget,
            timeout: TimeInterval
        )
    }

    public struct CollapseCommand: Equatable, Sendable {
        public let homeFrame: CGRect
        public let layout: FrisbeeArenaLayout
        public let reason: CollapseReason

        public init(homeFrame: CGRect, layout: FrisbeeArenaLayout, reason: CollapseReason) {
            self.homeFrame = homeFrame
            self.layout = layout
            self.reason = reason
        }
    }

    public let grabTimeout: TimeInterval
    public let chaseTimeout: TimeInterval
    public var safetyTimeout: TimeInterval { chaseTimeout }
    public private(set) var phase: Phase = .idle

    public init(
        grabTimeout: TimeInterval = defaultGrabTimeout,
        chaseTimeout: TimeInterval = defaultChaseTimeout
    ) {
        self.grabTimeout = max(0.5, grabTimeout)
        self.chaseTimeout = max(0.5, chaseTimeout)
    }

    public init(safetyTimeout: TimeInterval) {
        self.grabTimeout = max(0.5, Self.defaultGrabTimeout)
        self.chaseTimeout = max(0.5, safetyTimeout)
    }

    public var mode: FrisbeeArenaMode {
        switch phase {
        case .idle:
            return .idle
        case .grabbing:
            return .grabbing
        case .chasing:
            return .chasing
        }
    }

    public var isActive: Bool {
        mode.isExpanded
    }

    public var isGrabbing: Bool {
        mode == .grabbing
    }

    public var isChasing: Bool {
        mode == .chasing
    }

    public var shouldIgnoreMouseEvents: Bool {
        mode.forcesClickThrough
    }

    public var currentSession: Session? {
        switch phase {
        case .idle:
            return nil
        case .grabbing(let session), .chasing(let session):
            return session
        }
    }

    public var savedHomeFrame: CGRect? {
        currentSession?.homeFrame
    }

    public var activeArenaFrame: CGRect? {
        currentSession?.arenaFrame
    }

    public func remainingTimeout(at now: TimeInterval) -> TimeInterval? {
        guard let session = currentSession else { return nil }
        return max(0.0, session.deadline - now)
    }

    /// Stage 1 (`frisbeeGrabStarted`): expands to fullscreen in `grabbing` mode (`ignoresMouseEvents == false`)
    /// with an independent `10.0s` grab timeout, never overwriting `savedHomeFrame` on re-entry.
    public mutating func beginGrab(
        homeFrame: CGRect,
        arenaFrame: CGRect,
        visualRatio: CGFloat,
        at now: TimeInterval
    ) -> GrabCommand {
        let clampedRatio = min(1.0, max(0.1, visualRatio))
        switch phase {
        case .idle:
            let session = Session(
                homeFrame: homeFrame,
                arenaFrame: arenaFrame,
                startedAt: now,
                phaseStartedAt: now,
                deadline: now + grabTimeout,
                visualRatio: clampedRatio,
                throwCount: 0
            )
            phase = .grabbing(session)
            let layout = FrisbeeArenaGeometry.activeLayout(
                homeFrame: homeFrame,
                arenaFrame: arenaFrame,
                visualRatio: clampedRatio
            )
            return .expandForGrab(
                homeFrame: homeFrame,
                arenaFrame: arenaFrame,
                layout: layout,
                timeout: grabTimeout
            )

        case .grabbing(var session), .chasing(var session):
            // Re-entry protection: NEVER overwrite `session.homeFrame` or `session.arenaFrame`!
            session.visualRatio = clampedRatio
            session.phaseStartedAt = now
            session.deadline = now + grabTimeout
            phase = .grabbing(session)
            let layout = FrisbeeArenaGeometry.activeLayout(
                homeFrame: session.homeFrame,
                arenaFrame: session.arenaFrame,
                visualRatio: clampedRatio
            )
            return .refreshGrabInActiveArena(
                layout: layout,
                timeout: grabTimeout
            )
        }
    }

    /// Stage 2 (`frisbeeThrown`): transitions from `grabbing` -> `chasing` with immediate 100%
    /// click-through and a fresh `18.0s` chase watchdog starting from `now` (excluding grab duration),
    /// without redundant `setFrame` or overriding the renderer's own fling trajectory.
    public mutating func handleRendererThrown(
        homeFrame: CGRect,
        arenaFrame: CGRect,
        visualRatio: CGFloat,
        at now: TimeInterval
    ) -> RendererThrownCommand {
        let clampedRatio = min(1.0, max(0.1, visualRatio))
        switch phase {
        case .grabbing(var session), .chasing(var session):
            // Re-entry protection: preserve savedHomeFrame & arenaFrame, restart fresh 18.0s chase watchdog!
            session.visualRatio = clampedRatio
            session.phaseStartedAt = now
            session.deadline = now + chaseTimeout
            session.throwCount += 1
            phase = .chasing(session)
            return .switchToChasing(timeout: chaseTimeout)

        case .idle:
            let session = Session(
                homeFrame: homeFrame,
                arenaFrame: arenaFrame,
                startedAt: now,
                phaseStartedAt: now,
                deadline: now + chaseTimeout,
                visualRatio: clampedRatio,
                throwCount: 1
            )
            phase = .chasing(session)
            let layout = FrisbeeArenaGeometry.activeLayout(
                homeFrame: homeFrame,
                arenaFrame: arenaFrame,
                visualRatio: clampedRatio
            )
            return .expandToChasing(
                homeFrame: homeFrame,
                arenaFrame: arenaFrame,
                layout: layout,
                timeout: chaseTimeout
            )
        }
    }

    /// Direct menu throw or legacy `requestFrisbeeThrow`: starts a fullscreen `chasing` session
    /// when idle, or refreshes the active session without ever overwriting `savedHomeFrame`.
    public mutating func beginThrow(
        mode: FrisbeeThrowMode,
        homeFrame: CGRect,
        arenaFrame: CGRect,
        visualRatio: CGFloat,
        vx: Double? = nil,
        vy: Double? = nil,
        at now: TimeInterval
    ) -> ThrowCommand {
        let clampedRatio = min(1.0, max(0.1, visualRatio))
        switch phase {
        case .idle:
            let session = Session(
                homeFrame: homeFrame,
                arenaFrame: arenaFrame,
                startedAt: now,
                phaseStartedAt: now,
                deadline: now + chaseTimeout,
                visualRatio: clampedRatio,
                throwCount: 1
            )
            phase = .chasing(session)
            let layout = FrisbeeArenaGeometry.activeLayout(
                homeFrame: homeFrame,
                arenaFrame: arenaFrame,
                visualRatio: clampedRatio
            )
            let target = FrisbeeArenaGeometry.pickThrowTarget(
                layout: layout,
                mode: mode,
                vx: vx,
                vy: vy
            )
            return .expandAndThrow(
                homeFrame: homeFrame,
                arenaFrame: arenaFrame,
                layout: layout,
                target: target,
                timeout: chaseTimeout
            )

        case .grabbing(var session), .chasing(var session):
            // Re-entry protection: NEVER overwrite `session.homeFrame` or `session.arenaFrame`!
            session.visualRatio = clampedRatio
            session.phaseStartedAt = now
            session.deadline = now + chaseTimeout
            session.throwCount += 1
            phase = .chasing(session)
            let layout = FrisbeeArenaGeometry.activeLayout(
                homeFrame: session.homeFrame,
                arenaFrame: session.arenaFrame,
                visualRatio: clampedRatio
            )
            let target = FrisbeeArenaGeometry.pickThrowTarget(
                layout: layout,
                mode: mode,
                vx: vx,
                vy: vy
            )
            return .rethrowInActiveArena(
                layout: layout,
                target: target,
                timeout: chaseTimeout
            )
        }
    }

    /// Updates `visualRatio` during an active grab or chase without touching `savedHomeFrame`.
    public mutating func updateVisualRatio(_ visualRatio: CGFloat) -> FrisbeeArenaLayout? {
        let clampedRatio = min(1.0, max(0.1, visualRatio))
        switch phase {
        case .idle:
            return nil
        case .grabbing(var session):
            session.visualRatio = clampedRatio
            phase = .grabbing(session)
            return FrisbeeArenaGeometry.activeLayout(
                homeFrame: session.homeFrame,
                arenaFrame: session.arenaFrame,
                visualRatio: clampedRatio
            )
        case .chasing(var session):
            session.visualRatio = clampedRatio
            phase = .chasing(session)
            return FrisbeeArenaGeometry.activeLayout(
                homeFrame: session.homeFrame,
                arenaFrame: session.arenaFrame,
                visualRatio: clampedRatio
            )
        }
    }

    /// Normal completion triggered when the renderer posts `{ type: 'frisbeeFinished' }`.
    public mutating func handleRendererFinished() -> CollapseCommand? {
        collapse(reason: .rendererFinished)
    }

    /// Grab cancellation triggered when the renderer posts `{ type: 'frisbeeGrabCancelled' }`.
    public mutating func handleGrabCancelled() -> CollapseCommand? {
        collapse(reason: .grabCancelled)
    }

    /// Deterministic time-based timeout check (returns collapse command when `now >= deadline`).
    public mutating func handleTimeoutIfDue(at now: TimeInterval) -> CollapseCommand? {
        switch phase {
        case .idle:
            return nil
        case .grabbing(let session):
            guard now >= session.deadline else { return nil }
            return collapse(reason: .grabTimeout)
        case .chasing(let session):
            guard now >= session.deadline else { return nil }
            return collapse(reason: .safetyTimeout)
        }
    }

    /// Timer-callback trigger for the `10.0s` grab timeout (no-op if already transitioned to `chasing` or `idle`).
    public mutating func handleGrabTimeoutFired() -> CollapseCommand? {
        guard case .grabbing = phase else { return nil }
        return collapse(reason: .grabTimeout)
    }

    /// Timer-callback trigger for the `18.0s` chase watchdog (no-op if not currently `chasing`).
    public mutating func handleChaseTimeoutFired() -> CollapseCommand? {
        guard case .chasing = phase else { return nil }
        return collapse(reason: .safetyTimeout)
    }

    /// Generic timer-callback timeout trigger for whichever active phase is current.
    public mutating func handleTimeoutFired() -> CollapseCommand? {
        switch phase {
        case .idle:
            return nil
        case .grabbing:
            return collapse(reason: .grabTimeout)
        case .chasing:
            return collapse(reason: .safetyTimeout)
        }
    }

    /// Forced safe cancellation (screen lock, display/system sleep, reset position, display change, quit).
    public mutating func cancel(reason: CollapseReason) -> CollapseCommand? {
        collapse(reason: reason)
    }

    private mutating func collapse(reason: CollapseReason) -> CollapseCommand? {
        guard let session = currentSession else { return nil }
        phase = .idle
        let layout = FrisbeeArenaGeometry.inactiveLayout(
            homeFrame: session.homeFrame,
            visualRatio: session.visualRatio
        )
        return CollapseCommand(
            homeFrame: session.homeFrame,
            layout: layout,
            reason: reason
        )
    }
}
