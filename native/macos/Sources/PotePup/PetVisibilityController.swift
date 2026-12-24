import Foundation
import AppKit
import PotePupCore

/// Descriptor for the optional global toggle-visibility hotkey (default `⌥⌘H`, keyCode `4`).
struct GlobalVisibilityShortcut: Equatable {
    let keyCode: UInt16
    let modifiers: NSEvent.ModifierFlags

    static let defaultToggle = GlobalVisibilityShortcut(
        keyCode: 4, // 'H' on ANSI virtual keycode map
        modifiers: [.option, .command]
    )

    func matches(keyCode: UInt16, modifiers: NSEvent.ModifierFlags) -> Bool {
        guard keyCode == self.keyCode else { return false }
        let relevant: NSEvent.ModifierFlags = [.command, .option, .control, .shift]
        return modifiers.intersection(relevant) == self.modifiers.intersection(relevant)
    }
}

/// Manages orthogonal manual hide/show, fullscreen auto-hide, smooth fade transitions,
/// and global wake-up hotkey matching for the PotePup floating overlay window.
final class PetVisibilityController {
    private let defaults: UserDefaults
    private weak var window: NSWindow?
    private var stateMachine: PetVisibilityStateMachine
    private let fadeDuration: TimeInterval

    /// Optional global shortcut (`⌥⌘H` by default) to hide or recall the pet without opening menus.
    var toggleShortcut: GlobalVisibilityShortcut = .defaultToggle
    var isGlobalShortcutEnabled: Bool = true
    /// Desired alpha when the pet overlay is visible (`0.30...1.00`).
    var targetVisibleAlpha: CGFloat = 1.0

    /// Invoked whenever the effective visibility state changes (update menus & preferences).
    var onVisibilityChanged: ((PetVisibilityTransition) -> Void)?

    /// Invoked when the user manually requests showing the pet while a fullscreen app is still
    /// covering the pet's screen (`overrideCurrentFullscreen == false`), so the host can surface a hint.
    var onStillInFullscreenNotice: (() -> Void)?

    /// Invoked to pause (`true`) or resume (`false`) renderer updates when hidden off-screen.
    /// Never requests pause while OBS desktop-tuck capture is active.
    var onPauseRenderingRequested: ((Bool) -> Void)?

    /// Invoked after showing the window so `PetOverlayPanel` restores its dynamic click-through state.
    var onRestoreInteractiveState: (() -> Void)?

    var isManuallyHidden: Bool { stateMachine.isManuallyHidden }
    var isHiddenByFullscreen: Bool { stateMachine.isEffectivelyHiddenByFullscreen }
    var autoHideFullscreenEnabled: Bool { stateMachine.autoHideFullscreenEnabled }
    var shouldShowOnDesktop: Bool { stateMachine.shouldShowOnDesktop }
    var currentReason: PetVisibilityReason { stateMachine.reason }

    init(
        defaults: UserDefaults = .standard,
        fadeDuration: TimeInterval = 0.16
    ) {
        self.defaults = defaults
        self.fadeDuration = max(0, fadeDuration)

        let manualHidden = defaults.bool(forKey: PetVisibilityStateMachine.manuallyHiddenDefaultsKey)
        let autoHideFS: Bool
        if defaults.object(forKey: PetVisibilityStateMachine.autoHideFullscreenDefaultsKey) != nil {
            autoHideFS = defaults.bool(forKey: PetVisibilityStateMachine.autoHideFullscreenDefaultsKey)
        } else {
            autoHideFS = true
        }
        self.stateMachine = PetVisibilityStateMachine(
            isManuallyHidden: manualHidden,
            autoHideFullscreenEnabled: autoHideFS
        )
    }

    func attach(window: NSWindow) {
        self.window = window
        applyWindowVisibility(shouldShow: stateMachine.shouldShowOnDesktop, animated: false)
    }

    /// Manually hides or shows the pet.
    /// - Parameter overrideCurrentFullscreen: Pass `true` to temporarily reveal the pet even over
    ///   the current fullscreen session until fullscreen ends; pass `false` to clear manual hide
    ///   while respecting fullscreen auto-hide and triggering `onStillInFullscreenNotice`.
    @discardableResult
    func setManuallyHidden(
        _ hidden: Bool,
        overrideCurrentFullscreen: Bool = false,
        animated: Bool = true
    ) -> PetVisibilityTransition {
        let transition = stateMachine.setManuallyHidden(
            hidden,
            overrideCurrentFullscreen: overrideCurrentFullscreen
        )
        defaults.set(stateMachine.isManuallyHidden, forKey: PetVisibilityStateMachine.manuallyHiddenDefaultsKey)
        handleTransition(transition, animated: animated)
        return transition
    }

    /// Toggles manual hide/show. If currently hidden (manually or by fullscreen), reveals/clears hide.
    @discardableResult
    func toggleManualVisibility(
        overrideCurrentFullscreen: Bool = false,
        animated: Bool = true
    ) -> PetVisibilityTransition {
        let targetHidden = !stateMachine.isManuallyHidden
        return setManuallyHidden(
            targetHidden,
            overrideCurrentFullscreen: overrideCurrentFullscreen,
            animated: animated
        )
    }

    @discardableResult
    func setAutoHideFullscreenEnabled(_ enabled: Bool, animated: Bool = true) -> PetVisibilityTransition {
        let transition = stateMachine.setAutoHideFullscreenEnabled(enabled)
        defaults.set(enabled, forKey: PetVisibilityStateMachine.autoHideFullscreenDefaultsKey)
        handleTransition(transition, animated: animated)
        return transition
    }

    /// Receives debounced coverage updates from `FullscreenAutoHideController`.
    @discardableResult
    func updateFullscreenCovered(_ covered: Bool, animated: Bool = true) -> PetVisibilityTransition {
        let transition = stateMachine.updateFullscreenCovered(covered)
        handleTransition(transition, animated: animated)
        return transition
    }

    /// Synchronizes OBS desktop-tuck capture state from `ObsCaptureController`.
    @discardableResult
    func setObsDesktopTuckActive(_ active: Bool, animated: Bool = false) -> PetVisibilityTransition {
        let transition = stateMachine.setObsDesktopTuckActive(active)
        handleTransition(transition, animated: animated)
        return transition
    }

    /// Checks a global keyDown `(keyCode, modifiers)` against `toggleShortcut` and toggles visibility if matched.
    @discardableResult
    func handlePotentialHotkey(
        keyCode: UInt16,
        modifiers: NSEvent.ModifierFlags,
        overrideCurrentFullscreen: Bool = true
    ) -> Bool {
        guard isGlobalShortcutEnabled, toggleShortcut.matches(keyCode: keyCode, modifiers: modifiers) else {
            return false
        }
        toggleManualVisibility(overrideCurrentFullscreen: overrideCurrentFullscreen, animated: true)
        return true
    }

    // MARK: - Window Presentation

    private func handleTransition(_ transition: PetVisibilityTransition, animated: Bool) {
        if transition.didChangeDesktopVisibility {
            applyWindowVisibility(shouldShow: transition.shouldShowOnDesktop, animated: animated)
        }
        onVisibilityChanged?(transition)
        if transition.shouldNotifyStillInFullscreen {
            onStillInFullscreenNotice?()
        }
    }

    private func applyWindowVisibility(shouldShow: Bool, animated: Bool) {
        guard let window else { return }

        let effectiveAnimated = animated
            && fadeDuration > 0
            && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion

        if shouldShow {
            onPauseRenderingRequested?(false)
            if !stateMachine.isObsDesktopTuckActive {
                window.orderFrontRegardless()
            }
            let visibleAlpha = min(1.0, max(0.30, targetVisibleAlpha))
            if effectiveAnimated {
                NSAnimationContext.runAnimationGroup { ctx in
                    ctx.duration = fadeDuration
                    ctx.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
                    window.animator().alphaValue = visibleAlpha
                } completionHandler: { [weak self] in
                    self?.onRestoreInteractiveState?()
                }
            } else {
                window.alphaValue = visibleAlpha
                onRestoreInteractiveState?()
            }
        } else {
            window.ignoresMouseEvents = true
            let shouldPauseRenderer = !stateMachine.isObsDesktopTuckActive
            if effectiveAnimated {
                NSAnimationContext.runAnimationGroup { ctx in
                    ctx.duration = fadeDuration
                    ctx.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
                    window.animator().alphaValue = 0.0
                } completionHandler: { [weak self] in
                    guard let self, !self.stateMachine.shouldShowOnDesktop else { return }
                    self.onPauseRenderingRequested?(shouldPauseRenderer)
                }
            } else {
                window.alphaValue = 0.0
                onPauseRenderingRequested?(shouldPauseRenderer)
            }
        }
    }
}
