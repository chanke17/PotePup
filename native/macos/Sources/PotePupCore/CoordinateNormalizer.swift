import Foundation
import CoreGraphics

/// Normalized relative gaze coordinate (`nx`, `ny` in `[-1.0, +1.0]`, right = `+nx`, down = `+ny`),
/// anchored at the desktop pet's eye center `(0.56, 0.28)` inside the overlay window.
public struct NormalizedPoint: Equatable, Sendable {
    public let nx: Double
    public let ny: Double

    public init(nx: Double, ny: Double) {
        self.nx = nx
        self.ny = ny
    }
}

/// Pure geometry helpers implementing the frozen PotePup V1 gaze projection,
/// smart hit-test region, and multi-display window boundary clamping.
public enum CoordinateNormalizer {
    /// Eye center horizontal fraction from left edge of the pet panel.
    public static let eyeAnchorXFraction: Double = 0.56
    /// Eye center vertical fraction from top edge of the pet panel.
    public static let eyeAnchorYFromTopFraction: Double = 0.28

    /// Desk resting mini-frisbee prop center in `540 × 472` top-down logical stage coordinates
    /// (aligned 1:1 with `DESK_DISC_X = 186, DESK_DISC_Y = 426` in `app/renderer/js/frisbee.js`).
    public static let deskFrisbeeCenterLogical = CGPoint(x: 186.0, y: 426.0)
    /// Elliptical hit radii in `540 × 472` logical coordinates covering the SVG hit target
    /// (`rx = 35, ry = 21`) plus `.desk-frisbee-hit:hover` lift/scale tolerance (`+3pt`).
    public static let deskFrisbeeHitRadiiLogical = CGSize(width: 38.0, height: 24.0)

    /// Computes relative normalized cursor coordinates `[-1.0, +1.0]` using the frozen V1 formula:
    /// - `eyeX = winX + winW * 0.56`
    /// - `eyeY = winY + winH * (1.0 - 0.28)` (AppKit bottom-left origin)
    /// - `rx = max(winW * 0.95, scrW * 0.35)`
    /// - `ry = max(winH * 0.95, scrH * 0.35)`
    /// - `nx = clamp((cursorX - eyeX) / rx, -1, 1)`
    /// - `ny = clamp((eyeY - cursorY) / ry, -1, 1)` (flipped Y: down is `+ny`)
    public static func normalizeRelativeToPet(
        cursor: CGPoint,
        windowFrame: CGRect,
        screenFrames: [CGRect],
        primaryScreenFrame: CGRect? = nil
    ) -> NormalizedPoint {
        let targetScreen = screenFrames.first(where: { $0.contains(cursor) })
            ?? primaryScreenFrame
            ?? screenFrames.first
            ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
        return normalizeRelativeToPet(
            cursor: cursor,
            windowFrame: windowFrame,
            screenSize: targetScreen.size
        )
    }

    /// Computes relative normalized cursor coordinates `[-1.0, +1.0]` for a known screen size.
    public static func normalizeRelativeToPet(
        cursor: CGPoint,
        windowFrame: CGRect,
        screenSize: CGSize
    ) -> NormalizedPoint {
        let winW = max(1.0, Double(windowFrame.width))
        let winH = max(1.0, Double(windowFrame.height))
        let scrW = max(1.0, Double(screenSize.width))
        let scrH = max(1.0, Double(screenSize.height))

        let eyeX = Double(windowFrame.origin.x) + winW * eyeAnchorXFraction
        let eyeY = Double(windowFrame.origin.y) + winH * (1.0 - eyeAnchorYFromTopFraction)

        let rx = max(winW * 0.95, scrW * 0.35)
        let ry = max(winH * 0.95, scrH * 0.35)

        let nx = clampSignedUnit((Double(cursor.x) - eyeX) / rx)
        let ny = clampSignedUnit((eyeY - Double(cursor.y)) / ry)
        return NormalizedPoint(nx: nx, ny: ny)
    }

    /// Smart hit-test region inside the pet window (`x ∈ [0.04, 0.96], y ∈ [0.03, 0.98]`),
    /// generously covering the enlarged keyboard along the bottom, the desk mini-frisbee prop,
    /// and ears/bubbles near the top while letting outer transparent edges pass clicks through
    /// when click-through lock is off.
    public static func isPointInInteractiveCore(
        cursor: CGPoint,
        windowFrame: CGRect
    ) -> Bool {
        guard windowFrame.width > 0, windowFrame.height > 0, windowFrame.contains(cursor) else {
            return false
        }
        if isPointInDeskFrisbeeProp(cursor: cursor, windowFrame: windowFrame) {
            return true
        }
        let u = (cursor.x - windowFrame.minX) / windowFrame.width
        // Flip Y into top-down normalized coordinates (`v = 0` at top, `v = 1` at bottom)
        let v = 1.0 - (cursor.y - windowFrame.minY) / windowFrame.height
        return u >= 0.04 && u <= 0.96 && v >= 0.03 && v <= 0.98
    }

    /// Returns the screen-space center of the desk resting mini-frisbee prop inside `windowFrame`
    /// (AppKit bottom-left coordinate space).
    public static func deskFrisbeeCenter(in windowFrame: CGRect) -> CGPoint {
        let stageW = max(1.0, WindowSizePreset.logicalCanvasSize.width)
        let stageH = max(1.0, WindowSizePreset.logicalCanvasSize.height)
        let u = deskFrisbeeCenterLogical.x / stageW
        let v = deskFrisbeeCenterLogical.y / stageH
        return CGPoint(
            x: windowFrame.minX + windowFrame.width * u,
            y: windowFrame.minY + windowFrame.height * (1.0 - v)
        )
    }

    /// Returns the screen-space bounding box of the desk resting mini-frisbee prop hit ellipse
    /// inside `windowFrame` (AppKit bottom-left coordinate space).
    public static func deskFrisbeeHitRect(in windowFrame: CGRect) -> CGRect {
        let stageW = max(1.0, WindowSizePreset.logicalCanvasSize.width)
        let stageH = max(1.0, WindowSizePreset.logicalCanvasSize.height)
        let center = deskFrisbeeCenter(in: windowFrame)
        let rx = windowFrame.width * (deskFrisbeeHitRadiiLogical.width / stageW)
        let ry = windowFrame.height * (deskFrisbeeHitRadiiLogical.height / stageH)
        return CGRect(x: center.x - rx, y: center.y - ry, width: rx * 2.0, height: ry * 2.0)
    }

    /// Evaluates whether a screen coordinate hits the desk resting mini-frisbee prop ellipse inside
    /// `windowFrame`, so clicks and flick-drags pass straight through to `WKWebView` instead of
    /// triggering panel dragging.
    public static func isPointInDeskFrisbeeProp(
        cursor: CGPoint,
        windowFrame: CGRect
    ) -> Bool {
        guard windowFrame.width > 0, windowFrame.height > 0, windowFrame.contains(cursor) else {
            return false
        }
        let stageW = WindowSizePreset.logicalCanvasSize.width
        let stageH = WindowSizePreset.logicalCanvasSize.height
        let lx = ((cursor.x - windowFrame.minX) / windowFrame.width) * stageW
        let ly = (1.0 - (cursor.y - windowFrame.minY) / windowFrame.height) * stageH
        let dx = (lx - deskFrisbeeCenterLogical.x) / deskFrisbeeHitRadiiLogical.width
        let dy = (ly - deskFrisbeeCenterLogical.y) / deskFrisbeeHitRadiiLogical.height
        return (dx * dx + dy * dy) <= 1.0
    }

    /// Validates a persisted window origin against current visible screen frames.
    /// Prevents the window from being stranded off-screen after disconnecting an external monitor.
    public static func validatedWindowOrigin(
        savedOrigin: CGPoint?,
        windowSize: CGSize,
        visibleFrames: [CGRect],
        primaryVisibleFrame: CGRect
    ) -> CGPoint {
        let frames = visibleFrames.isEmpty ? [primaryVisibleFrame] : visibleFrames
        guard let saved = savedOrigin else {
            return defaultOrigin(windowSize: windowSize, in: primaryVisibleFrame)
        }

        let candidate = CGRect(origin: saved, size: windowSize)
        let minVisibleW = min(48, windowSize.width * 0.5)
        let minVisibleH = min(48, windowSize.height * 0.5)

        if let matchingScreen = frames.first(where: { frame in
            let overlap = frame.intersection(candidate)
            return !overlap.isNull && overlap.width >= minVisibleW && overlap.height >= minVisibleH
        }) {
            return clampOrigin(saved, windowSize: windowSize, to: matchingScreen)
        }

        return defaultOrigin(windowSize: windowSize, in: primaryVisibleFrame)
    }

    /// Default bottom-right initial docking position `(maxX - width - 28, minY + 24)` per Spec 3.3.
    public static func defaultOrigin(
        windowSize: CGSize,
        in primaryVisibleFrame: CGRect,
        rightMargin: CGFloat = 28,
        bottomMargin: CGFloat = 24
    ) -> CGPoint {
        let x = primaryVisibleFrame.maxX - windowSize.width - rightMargin
        let y = primaryVisibleFrame.minY + bottomMargin
        return clampOrigin(CGPoint(x: x, y: y), windowSize: windowSize, to: primaryVisibleFrame)
    }

    /// Scales a frame around its center point so scroll-wheel zooming does not drift.
    public static func centeredScaledOrigin(
        currentFrame: CGRect,
        newSize: CGSize,
        visibleFrames: [CGRect],
        primaryVisibleFrame: CGRect
    ) -> CGPoint {
        let centered = CGPoint(
            x: (currentFrame.midX - newSize.width * 0.5).rounded(),
            y: (currentFrame.midY - newSize.height * 0.5).rounded()
        )
        return validatedWindowOrigin(
            savedOrigin: centered,
            windowSize: newSize,
            visibleFrames: visibleFrames,
            primaryVisibleFrame: primaryVisibleFrame
        )
    }

    /// Computes the centered visible desktop-pet rectangle inside a fixed max-envelope panel frame
    /// when scaled via GPU `scale3d(ratio, ratio, 1)` around the panel center.
    public static func visiblePetFrame(
        in envelopeFrame: CGRect,
        scale: CGFloat,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> CGRect {
        let ratio = WindowSizePreset.visualRatio(forScale: scale, maxScale: maxScale)
        let visibleW = envelopeFrame.width * ratio
        let visibleH = envelopeFrame.height * ratio
        return CGRect(
            x: envelopeFrame.midX - visibleW * 0.5,
            y: envelopeFrame.midY - visibleH * 0.5,
            width: visibleW,
            height: visibleH
        )
    }

    /// Computes the fixed-envelope window origin such that the scaled visible pet rect sits at `visibleOrigin`.
    public static func envelopeOrigin(
        forVisibleOrigin visibleOrigin: CGPoint,
        scale: CGFloat,
        envelopeSize: CGSize = WindowSizePreset.envelopeSize,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> CGPoint {
        let visibleSize = WindowSizePreset.visiblePetSize(
            forScale: scale,
            envelopeSize: envelopeSize,
            maxScale: maxScale
        )
        return CGPoint(
            x: (visibleOrigin.x - (envelopeSize.width - visibleSize.width) * 0.5).rounded(),
            y: (visibleOrigin.y - (envelopeSize.height - visibleSize.height) * 0.5).rounded()
        )
    }

    /// Computes relative normalized cursor coordinates `[-1.0, +1.0]` anchored at the eye `(0.56, 0.28)`
    /// of the centered visible scaled pet rect inside a fixed-envelope window.
    public static func normalizeRelativeToPet(
        cursor: CGPoint,
        envelopeFrame: CGRect,
        scale: CGFloat,
        screenFrames: [CGRect],
        primaryScreenFrame: CGRect? = nil,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> NormalizedPoint {
        let visible = visiblePetFrame(in: envelopeFrame, scale: scale, maxScale: maxScale)
        return normalizeRelativeToPet(
            cursor: cursor,
            windowFrame: visible,
            screenFrames: screenFrames,
            primaryScreenFrame: primaryScreenFrame
        )
    }

    /// Dynamic click-through hit-test for a fixed-envelope window scaled to `scale`:
    /// outer transparent envelope margins are 100% click-through (`false`); only the scaled
    /// inner pet core (`u ∈ [0.04, 0.96], v ∈ [0.03, 0.98]` of `visiblePetFrame`) and desk
    /// mini-frisbee prop return `true`.
    public static func isPointInInteractiveCore(
        cursor: CGPoint,
        envelopeFrame: CGRect,
        scale: CGFloat,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> Bool {
        let visible = visiblePetFrame(in: envelopeFrame, scale: scale, maxScale: maxScale)
        return isPointInInteractiveCore(cursor: cursor, windowFrame: visible)
    }

    /// Screen-space center of the desk mini-frisbee prop inside a fixed-envelope window at `scale`.
    public static func deskFrisbeeCenter(
        in envelopeFrame: CGRect,
        scale: CGFloat,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> CGPoint {
        let visible = visiblePetFrame(in: envelopeFrame, scale: scale, maxScale: maxScale)
        return deskFrisbeeCenter(in: visible)
    }

    /// Screen-space bounding box of the desk mini-frisbee prop hit zone inside a fixed-envelope window at `scale`.
    public static func deskFrisbeeHitRect(
        in envelopeFrame: CGRect,
        scale: CGFloat,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> CGRect {
        let visible = visiblePetFrame(in: envelopeFrame, scale: scale, maxScale: maxScale)
        return deskFrisbeeHitRect(in: visible)
    }

    /// Dynamic desk mini-frisbee prop hit-test for a fixed-envelope window scaled to `scale` (`50% ~ 150%`).
    public static func isPointInDeskFrisbeeProp(
        cursor: CGPoint,
        envelopeFrame: CGRect,
        scale: CGFloat,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> Bool {
        let visible = visiblePetFrame(in: envelopeFrame, scale: scale, maxScale: maxScale)
        return isPointInDeskFrisbeeProp(cursor: cursor, windowFrame: visible)
    }

    /// Default bottom-right initial docking position computed against the visible scaled pet rect,
    /// allowing the transparent outer envelope margin to extend cleanly past screen/Dock edges.
    public static func defaultEnvelopeOrigin(
        scale: CGFloat,
        in primaryVisibleFrame: CGRect,
        envelopeSize: CGSize = WindowSizePreset.envelopeSize,
        rightMargin: CGFloat = 28,
        bottomMargin: CGFloat = 24,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> (envelopeOrigin: CGPoint, visibleOrigin: CGPoint) {
        let visibleSize = WindowSizePreset.visiblePetSize(
            forScale: scale,
            envelopeSize: envelopeSize,
            maxScale: maxScale
        )
        let visibleOrigin = defaultOrigin(
            windowSize: visibleSize,
            in: primaryVisibleFrame,
            rightMargin: rightMargin,
            bottomMargin: bottomMargin
        )
        let envOrigin = envelopeOrigin(
            forVisibleOrigin: visibleOrigin,
            scale: scale,
            envelopeSize: envelopeSize,
            maxScale: maxScale
        )
        return (envOrigin, visibleOrigin)
    }

    /// Validates a persisted visible-pet origin against current visible screen frames and returns
    /// both the clamped visible origin and the corresponding fixed-envelope window origin.
    public static func validatedEnvelopeOrigin(
        savedVisibleOrigin: CGPoint?,
        scale: CGFloat,
        envelopeSize: CGSize = WindowSizePreset.envelopeSize,
        visibleFrames: [CGRect],
        primaryVisibleFrame: CGRect,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> (envelopeOrigin: CGPoint, visibleOrigin: CGPoint) {
        let visibleSize = WindowSizePreset.visiblePetSize(
            forScale: scale,
            envelopeSize: envelopeSize,
            maxScale: maxScale
        )
        let validVisible = validatedWindowOrigin(
            savedOrigin: savedVisibleOrigin,
            windowSize: visibleSize,
            visibleFrames: visibleFrames,
            primaryVisibleFrame: primaryVisibleFrame
        )
        let envOrigin = envelopeOrigin(
            forVisibleOrigin: validVisible,
            scale: scale,
            envelopeSize: envelopeSize,
            maxScale: maxScale
        )
        return (envOrigin, validVisible)
    }

    /// Clamps a dragged fixed-envelope origin using the visible scaled pet rectangle so users at
    /// `75%` or `100%` can dock the pet flush against any screen edge or Dock without being blocked
    /// by the invisible `1.5×` envelope margins. On multi-screen setups, allows crossing screen seams
    /// freely during active drags while keeping the visible pet within the union display area.
    public static func clampDraggedEnvelopeOrigin(
        _ proposedEnvelopeOrigin: CGPoint,
        scale: CGFloat,
        envelopeSize: CGSize = WindowSizePreset.envelopeSize,
        visibleFrames: [CGRect],
        primaryVisibleFrame: CGRect,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> (envelopeOrigin: CGPoint, visibleOrigin: CGPoint) {
        let frames = visibleFrames.isEmpty ? [primaryVisibleFrame] : visibleFrames
        let proposedEnvelope = CGRect(origin: proposedEnvelopeOrigin, size: envelopeSize)
        let proposedVisible = visiblePetFrame(in: proposedEnvelope, scale: scale, maxScale: maxScale)

        if frames.count == 1 {
            let clampedVisible = clampOrigin(proposedVisible.origin, windowSize: proposedVisible.size, to: frames[0])
            let envOrigin = envelopeOrigin(
                forVisibleOrigin: clampedVisible,
                scale: scale,
                envelopeSize: envelopeSize,
                maxScale: maxScale
            )
            return (envOrigin, clampedVisible)
        }

        let center = CGPoint(x: proposedVisible.midX, y: proposedVisible.midY)
        if let containing = frames.first(where: { $0.contains(center) }) {
            // Allow crossing shared seams between adjacent displays while clamping outer screen edges.
            let unionBounds = frames.dropFirst().reduce(frames[0]) { $0.union($1) }
            let clampedX = min(max(proposedVisible.origin.x, unionBounds.minX), max(unionBounds.minX, unionBounds.maxX - proposedVisible.width))
            let clampedY = min(max(proposedVisible.origin.y, containing.minY), max(containing.minY, containing.maxY - proposedVisible.height))
            let clampedVisible = CGPoint(x: clampedX, y: clampedY)
            let envOrigin = envelopeOrigin(
                forVisibleOrigin: clampedVisible,
                scale: scale,
                envelopeSize: envelopeSize,
                maxScale: maxScale
            )
            return (envOrigin, clampedVisible)
        }

        return validatedEnvelopeOrigin(
            savedVisibleOrigin: proposedVisible.origin,
            scale: scale,
            envelopeSize: envelopeSize,
            visibleFrames: frames,
            primaryVisibleFrame: primaryVisibleFrame,
            maxScale: maxScale
        )
    }

    /// Keeps the fixed-envelope window stationary (pure center-anchored scaling) whenever the newly
    /// scaled visible pet stays inside the active screen. Only shifts `origin` (never size) if
    /// enlarging the pet near a screen edge would push the visible pet off-screen.
    public static func clampedEnvelopeOriginForScaleChange(
        currentEnvelopeFrame: CGRect,
        newScale: CGFloat,
        visibleFrames: [CGRect],
        primaryVisibleFrame: CGRect,
        maxScale: CGFloat = WindowSizePreset.envelopeScale
    ) -> (envelopeOrigin: CGPoint, visibleOrigin: CGPoint, didMove: Bool) {
        let frames = visibleFrames.isEmpty ? [primaryVisibleFrame] : visibleFrames
        let visibleRect = visiblePetFrame(in: currentEnvelopeFrame, scale: newScale, maxScale: maxScale)
        let center = CGPoint(x: visibleRect.midX, y: visibleRect.midY)

        let targetScreen: CGRect
        if let hit = frames.first(where: { $0.contains(center) }) {
            targetScreen = hit
        } else if let best = frames.max(by: {
            let a = $0.intersection(visibleRect)
            let b = $1.intersection(visibleRect)
            let areaA = a.isNull ? 0 : a.width * a.height
            let areaB = b.isNull ? 0 : b.width * b.height
            return areaA < areaB
        }), !best.intersection(visibleRect).isNull {
            targetScreen = best
        } else {
            targetScreen = primaryVisibleFrame
        }

        let clampedVisible = clampOrigin(visibleRect.origin, windowSize: visibleRect.size, to: targetScreen)
        let dx = abs(clampedVisible.x - visibleRect.origin.x)
        let dy = abs(clampedVisible.y - visibleRect.origin.y)
        if dx <= 0.5 && dy <= 0.5 {
            return (currentEnvelopeFrame.origin, visibleRect.origin, false)
        }

        let envOrigin = envelopeOrigin(
            forVisibleOrigin: clampedVisible,
            scale: newScale,
            envelopeSize: currentEnvelopeFrame.size,
            maxScale: maxScale
        )
        return (envOrigin, clampedVisible, true)
    }

    /// Clamps a window origin so the window stays within `bounds`.
    public static func clampOrigin(
        _ origin: CGPoint,
        windowSize: CGSize,
        to bounds: CGRect
    ) -> CGPoint {
        let maxX = max(bounds.minX, bounds.maxX - windowSize.width)
        let maxY = max(bounds.minY, bounds.maxY - windowSize.height)
        let clampedX = min(max(origin.x, bounds.minX), maxX)
        let clampedY = min(max(origin.y, bounds.minY), maxY)
        return CGPoint(x: clampedX, y: clampedY)
    }

    private static func clampSignedUnit(_ value: Double) -> Double {
        if value.isNaN || value.isInfinite { return 0.0 }
        return min(1.0, max(-1.0, value))
    }
}
