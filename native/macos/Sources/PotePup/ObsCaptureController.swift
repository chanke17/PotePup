import Foundation
import AppKit
import CoreGraphics
import WebKit
import PotePupCore

/// Manages seamless switching between PotePup's standard transparent floating overlay and
/// OBS Studio Window Capture modes (transparent capture / `#00FF00` chroma-key green screen,
/// plus optional desktop-tuck background capture).
///
/// Leaving OBS mode cleanly restores the exact original window level, collection behavior,
/// opacity, background color, position, WebView transparency, and click-through state.
final class ObsCaptureController {
    /// Standard chroma-key green (`#00FF00`) for OBS Chroma Key filter.
    static let chromaKeyGreenHex = "#00FF00"
    static let chromaKeyGreenColor = NSColor(srgbRed: 0.0, green: 1.0, blue: 0.0, alpha: 1.0)
    static let warmCreamBackdropColor = NSColor(srgbRed: 0.980, green: 0.953, blue: 0.906, alpha: 1.0)
    static let pureWhiteBackdropColor = NSColor.white

    private struct SavedWindowAppearance {
        let frame: CGRect
        let level: NSWindow.Level
        let collectionBehavior: NSWindow.CollectionBehavior
        let isOpaque: Bool
        let backgroundColor: NSColor?
        let hasShadow: Bool
        let ignoresMouseEvents: Bool
        let sharingType: NSWindow.SharingType
        let title: String
        let webViewDrawsBackground: Bool?
        let webViewLayerBackgroundColor: CGColor?
        let webViewLayerOpaque: Bool?
    }

    private let defaults: UserDefaults
    private weak var window: NSWindow?
    private weak var webView: WKWebView?
    private var savedAppearance: SavedWindowAppearance?

    /// When `true` (default), non-tucked OBS modes use `.normal` window level so every version of
    /// OBS macOS Window Capture reliably enumerates the `"PotePup"` window alongside standard apps.
    var useStandardWindowLevelForCapture: Bool = true

    /// Invoked with `"#00FF00"` in green-screen mode or `nil` in transparent/normal modes so the
    /// renderer can optionally synchronize page background CSS.
    var onBackgroundCSSHexChanged: ((String?) -> Void)?

    /// Invoked whenever desktop-tuck background capture becomes active/inactive so fullscreen
    /// auto-hide & visibility controllers stay synchronized.
    var onDesktopTuckStateChanged: ((Bool) -> Void)?

    /// Invoked after returning to `.off` so `PetOverlayPanel` can re-apply dynamic click-through.
    var onRestoreNormalWindowBehavior: (() -> Void)?

    /// Invoked whenever `mode` or `hideDesktop` changes (useful for refreshing menu & preferences).
    var onModeChanged: ((ObsCaptureMode, Bool) -> Void)?

    private(set) var mode: ObsCaptureMode
    private(set) var hideDesktop: Bool
    private(set) var solidBackdropColor: NSColor?

    /// `true` when OBS capture is active and tucked behind desktop icons so it stays live for OBS
    /// without occupying visible desktop space.
    var isDesktopTuckActive: Bool {
        mode.isActive && hideDesktop
    }

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        let rawMode = defaults.object(forKey: ObsCaptureMode.modeDefaultsKey) as? Int ?? 0
        self.mode = ObsCaptureMode(rawValue: rawMode) ?? .off
        self.hideDesktop = defaults.bool(forKey: ObsCaptureMode.hideDesktopDefaultsKey)
        if !self.mode.isActive {
            self.hideDesktop = false
        }
    }

    /// Attaches the controller to the host pet panel & WebView and applies any persisted OBS mode.
    func attach(window: NSWindow, webView: WKWebView?) {
        self.window = window
        self.webView = webView
        if mode.isActive {
            applyCurrentMode()
        }
    }

    func setMode(_ newMode: ObsCaptureMode) {
        let prevTuck = isDesktopTuckActive
        mode = newMode
        solidBackdropColor = nil
        if !newMode.isActive {
            hideDesktop = false
        }
        persist()
        applyCurrentMode()
        notifyTransitions(previousTuck: prevTuck)
    }

    func applyBackdropMode(_ backdrop: ObsBackdropMode) {
        let prevTuck = isDesktopTuckActive
        switch backdrop {
        case .transparent:
            mode = .off
            hideDesktop = false
            solidBackdropColor = nil
        case .greenScreen:
            mode = .greenScreen
            solidBackdropColor = nil
        case .warmCream:
            mode = .transparentWindow
            solidBackdropColor = Self.warmCreamBackdropColor
        case .pureWhite:
            mode = .transparentWindow
            solidBackdropColor = Self.pureWhiteBackdropColor
        }
        persist()
        applyCurrentMode()
        notifyTransitions(previousTuck: prevTuck)
    }

    func setHideDesktop(_ hidden: Bool) {
        let prevTuck = isDesktopTuckActive
        hideDesktop = mode.isActive ? hidden : false
        persist()
        applyCurrentMode()
        notifyTransitions(previousTuck: prevTuck)
    }

    func toggleHideDesktop() {
        guard mode.isActive else { return }
        setHideDesktop(!hideDesktop)
    }

    /// Re-applies the active OBS configuration (e.g. after a display change or renderer reload).
    func applyCurrentMode() {
        guard let window else { return }

        if mode == .off {
            restoreSavedAppearance(on: window)
            onBackgroundCSSHexChanged?(nil)
            onRestoreNormalWindowBehavior?()
            return
        }

        snapshotAppearanceIfNeeded(from: window)

        window.title = "PotePup"
        window.sharingType = .readOnly
        window.hasShadow = false

        if mode == .greenScreen {
            window.isOpaque = true
            window.backgroundColor = Self.chromaKeyGreenColor
            applyWebViewSolidBackground(Self.chromaKeyGreenColor)
            onBackgroundCSSHexChanged?(Self.chromaKeyGreenHex)
        } else if let solidColor = solidBackdropColor {
            window.isOpaque = true
            window.backgroundColor = solidColor
            applyWebViewSolidBackground(solidColor)
            onBackgroundCSSHexChanged?(nil)
        } else {
            window.isOpaque = false
            window.backgroundColor = .clear
            applyWebViewSolidBackground(nil)
            onBackgroundCSSHexChanged?(nil)
        }

        if hideDesktop {
            // Tuck behind desktop icons while keeping alphaValue == 1.0 so OBS Window Capture stays live.
            window.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) - 1)
            window.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
            window.ignoresMouseEvents = true
            if window.alphaValue < 0.99 {
                window.alphaValue = 1.0
            }
            window.orderBack(nil)
        } else {
            if useStandardWindowLevelForCapture {
                window.level = .normal
                window.collectionBehavior = [.canJoinAllSpaces, .stationary]
            } else if let saved = savedAppearance {
                window.level = saved.level
                window.collectionBehavior = saved.collectionBehavior
            }
            window.orderFrontRegardless()
        }

        window.contentView?.needsDisplay = true
    }

    // MARK: - Appearance Snapshot & Restore

    private func snapshotAppearanceIfNeeded(from window: NSWindow) {
        guard savedAppearance == nil else { return }
        let drawsBg = webView?.value(forKey: "drawsBackground") as? Bool
        savedAppearance = SavedWindowAppearance(
            frame: window.frame,
            level: window.level,
            collectionBehavior: window.collectionBehavior,
            isOpaque: window.isOpaque,
            backgroundColor: window.backgroundColor,
            hasShadow: window.hasShadow,
            ignoresMouseEvents: window.ignoresMouseEvents,
            sharingType: window.sharingType,
            title: window.title,
            webViewDrawsBackground: drawsBg,
            webViewLayerBackgroundColor: webView?.layer?.backgroundColor,
            webViewLayerOpaque: webView?.layer?.isOpaque
        )
    }

    private func restoreSavedAppearance(on window: NSWindow) {
        defer { savedAppearance = nil }
        applyWebViewSolidBackground(nil)

        guard let saved = savedAppearance else {
            window.isOpaque = false
            window.backgroundColor = .clear
            window.hasShadow = false
            window.level = .floating
            window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
            window.sharingType = .readOnly
            return
        }

        window.title = saved.title
        window.sharingType = saved.sharingType
        window.isOpaque = saved.isOpaque
        window.backgroundColor = saved.backgroundColor ?? .clear
        window.hasShadow = saved.hasShadow
        window.level = saved.level
        window.collectionBehavior = saved.collectionBehavior
        window.ignoresMouseEvents = saved.ignoresMouseEvents

        if let webView {
            if let drawsBg = saved.webViewDrawsBackground {
                webView.setValue(drawsBg, forKey: "drawsBackground")
            }
            if #available(macOS 12.0, *) {
                webView.underPageBackgroundColor = .clear
            }
            webView.layer?.backgroundColor = saved.webViewLayerBackgroundColor ?? NSColor.clear.cgColor
            webView.layer?.isOpaque = saved.webViewLayerOpaque ?? false
        }

        // Preserve user's current position if it stayed on-screen; fall back to saved frame if invalid.
        if window.frame.size != saved.frame.size {
            window.setFrame(saved.frame, display: true)
        }
        window.orderFrontRegardless()
        window.contentView?.needsDisplay = true
    }

    private func applyWebViewSolidBackground(_ color: NSColor?) {
        guard let webView else { return }
        webView.wantsLayer = true
        if let color {
            webView.setValue(false, forKey: "drawsBackground")
            if #available(macOS 12.0, *) {
                webView.underPageBackgroundColor = color
            }
            webView.layer?.backgroundColor = color.cgColor
            webView.layer?.isOpaque = true
        } else {
            webView.setValue(false, forKey: "drawsBackground")
            if #available(macOS 12.0, *) {
                webView.underPageBackgroundColor = .clear
            }
            webView.layer?.backgroundColor = NSColor.clear.cgColor
            webView.layer?.isOpaque = false
        }
    }

    private func persist() {
        defaults.set(mode.rawValue, forKey: ObsCaptureMode.modeDefaultsKey)
        defaults.set(hideDesktop, forKey: ObsCaptureMode.hideDesktopDefaultsKey)
    }

    private func notifyTransitions(previousTuck: Bool) {
        let currentTuck = isDesktopTuckActive
        if currentTuck != previousTuck {
            onDesktopTuckStateChanged?(currentTuck)
        }
        onModeChanged?(mode, hideDesktop)
    }
}
