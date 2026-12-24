#!/usr/bin/env swift
// Zero-dependency Swift/CoreGraphics fallback generator for PotePup 1024x1024 macOS App Icon PNG.
// Used by build.sh ONLY when app/renderer/assets/potepup-app-icon-1024.png is not present.

import Foundation
import AppKit

guard CommandLine.arguments.count >= 2 else {
    fputs("Usage: generate_fallback_icon.swift <output-png-path>\n", stderr)
    exit(2)
}

let outputPath = CommandLine.arguments[1]
let size: CGFloat = 1024

guard let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: Int(size),
    pixelsHigh: Int(size),
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: 0,
    bitsPerPixel: 0
) else {
    fputs("Failed to allocate bitmap context\n", stderr)
    exit(1)
}

NSGraphicsContext.saveGraphicsState()
guard let ctx = NSGraphicsContext(bitmapImageRep: rep) else {
    fputs("Failed to create graphics context\n", stderr)
    exit(1)
}
NSGraphicsContext.current = ctx
let cg = ctx.cgContext
cg.setAllowsAntialiasing(true)
cg.setShouldAntialias(true)

// Transparent background
NSColor.clear.setFill()
NSRect(x: 0, y: 0, width: size, height: size).fill()

// Big Sur / Sequoia squircle inset (824x824 centered inside 1024x1024)
let tile = NSRect(x: 100, y: 100, width: 824, height: 824)
let tilePath = NSBezierPath(roundedRect: tile, xRadius: 185, yRadius: 185)

// Soft drop shadow
cg.saveGState()
let shadow = NSShadow()
shadow.shadowColor = NSColor(srgbRed: 0.29, green: 0.20, blue: 0.14, alpha: 0.20)
shadow.shadowOffset = NSSize(width: 0, height: -18)
shadow.shadowBlurRadius = 36
shadow.set()
NSColor(srgbRed: 0.996, green: 0.935, blue: 0.845, alpha: 1.0).setFill()
tilePath.fill()
cg.restoreGState()

// Warm cream gradient fill
let grad = NSGradient(
    starting: NSColor(srgbRed: 1.000, green: 0.968, blue: 0.910, alpha: 1.0),
    ending:   NSColor(srgbRed: 0.955, green: 0.785, blue: 0.565, alpha: 1.0)
)
grad?.draw(in: tilePath, angle: -90)

// Warm golden paw + puppy emblem centered inside tile
let ink = NSColor(srgbRed: 0.290, green: 0.204, blue: 0.141, alpha: 1.0)
let coat = NSColor(srgbRed: 0.996, green: 0.890, blue: 0.769, alpha: 1.0)
let ear = NSColor(srgbRed: 0.945, green: 0.735, blue: 0.515, alpha: 1.0)

// Floppy golden ears
let leftEar = NSBezierPath(roundedRect: NSRect(x: 196, y: 315, width: 175, height: 320), xRadius: 86, yRadius: 86)
let rightEar = NSBezierPath(roundedRect: NSRect(x: 653, y: 315, width: 175, height: 320), xRadius: 86, yRadius: 86)
ear.setFill(); leftEar.fill(); rightEar.fill()
ink.setStroke(); leftEar.lineWidth = 22; rightEar.lineWidth = 22; leftEar.stroke(); rightEar.stroke()

// Chubby puppy head
let head = NSBezierPath(ovalIn: NSRect(x: 252, y: 240, width: 520, height: 486))
coat.setFill(); head.fill()
ink.setStroke(); head.lineWidth = 22; head.stroke()

// Enlarged 1.28x glossy bean eyes
let eyeFill = NSColor(srgbRed: 0.086, green: 0.067, blue: 0.051, alpha: 1.0)
for ex in [398.0, 626.0] as [CGFloat] {
    eyeFill.setFill()
    NSBezierPath(ovalIn: NSRect(x: ex - 44, y: 472, width: 88, height: 92)).fill()
    NSColor.white.setFill()
    NSBezierPath(ovalIn: NSRect(x: ex - 22, y: 522, width: 26, height: 26)).fill()
    NSBezierPath(ovalIn: NSRect(x: ex + 10, y: 494, width: 12, height: 12)).fill()
}

// Glossy oval nose
eyeFill.setFill()
NSBezierPath(roundedRect: NSRect(x: 462, y: 392, width: 100, height: 68), xRadius: 34, yRadius: 34).fill()
NSColor.white.withAlphaComponent(0.75).setFill()
NSBezierPath(ovalIn: NSRect(x: 482, y: 432, width: 28, height: 16)).fill()

// Warm closed smile
let smile = NSBezierPath()
smile.move(to: NSPoint(x: 434, y: 356))
smile.curve(to: NSPoint(x: 512, y: 322), controlPoint1: NSPoint(x: 452, y: 316), controlPoint2: NSPoint(x: 492, y: 316))
smile.curve(to: NSPoint(x: 590, y: 356), controlPoint1: NSPoint(x: 532, y: 316), controlPoint2: NSPoint(x: 572, y: 316))
ink.setStroke()
smile.lineWidth = 20
smile.lineCapStyle = .round
smile.stroke()

// Subtle inner rim highlight
NSColor.white.withAlphaComponent(0.45).setStroke()
let rim = NSBezierPath(roundedRect: tile.insetBy(dx: 4, dy: 4), xRadius: 181, yRadius: 181)
rim.lineWidth = 6
rim.stroke()

NSGraphicsContext.restoreGraphicsState()

guard let png = rep.representation(using: .png, properties: [:]) else {
    fputs("Failed to encode PNG\n", stderr)
    exit(1)
}

do {
    try png.write(to: URL(fileURLWithPath: outputPath))
} catch {
    fputs("Failed to write fallback icon PNG: \(error)\n", stderr)
    exit(1)
}
