import Foundation
import PotePupCore

/// Command-line launch options for PotePup.
struct LaunchOptions {
    let rendererOverridePath: String?
    let noPermissionPrompt: Bool
    let smokeTestSeconds: TimeInterval?
    let verifyBreeds: Bool
    let verifyBridgeE2E: Bool
    let verifySmoothness: Bool
    let verifyScaleSmoothness: Bool
    let verifyFrisbeeArena: Bool
    let openPreferencesOnLaunch: Bool
    let initialPreferencesTab: String?
    let languageOverride: AppLanguage?
    let openAboutOnLaunch: Bool
    let initialBreedOverride: String?
    let importPackPaths: [String]
    let captureUIDirectory: String?
    let capturePreferencesPath: String?
    let captureFrisbeeFullscreenPath: String?

    static func parse(arguments: [String] = CommandLine.arguments) -> LaunchOptions {
        var rendererPath: String?
        var noPrompt = false
        var smokeSeconds: TimeInterval?
        var verifyBreeds = false
        var verifyBridgeE2E = false
        var verifySmoothness = false
        var verifyScaleSmoothness = false
        var verifyFrisbeeArena = false
        var openPrefs = false
        var prefTab: String?
        var langOverride: AppLanguage?
        var openAbout = false
        var breedOverride: String?
        var importPacks: [String] = []
        var captureDir: String?
        var capturePrefsPath: String?
        var captureFrisbeePath: String?

        var idx = 1
        while idx < arguments.count {
            let arg = arguments[idx]
            if arg == "--renderer", idx + 1 < arguments.count {
                rendererPath = arguments[idx + 1]
                idx += 2
                continue
            }
            if arg.hasPrefix("--renderer=") {
                rendererPath = String(arg.dropFirst("--renderer=".count))
                idx += 1
                continue
            }
            if arg == "--no-permission-prompt" {
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--open-preferences" {
                openPrefs = true
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--pref-tab", idx + 1 < arguments.count {
                prefTab = arguments[idx + 1].lowercased()
                idx += 2
                continue
            }
            if arg.hasPrefix("--pref-tab=") {
                prefTab = String(arg.dropFirst("--pref-tab=".count)).lowercased()
                idx += 1
                continue
            }
            if arg == "--lang", idx + 1 < arguments.count {
                langOverride = AppLanguage(rawValue: arguments[idx + 1])
                idx += 2
                continue
            }
            if arg.hasPrefix("--lang=") {
                let raw = String(arg.dropFirst("--lang=".count))
                langOverride = AppLanguage(rawValue: raw)
                idx += 1
                continue
            }
            if arg == "--open-about" {
                openAbout = true
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--verify-breeds" {
                verifyBreeds = true
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--verify-bridge-e2e" {
                verifyBridgeE2E = true
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--verify-smoothness" {
                verifySmoothness = true
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--verify-scale-smoothness" {
                verifyScaleSmoothness = true
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--verify-frisbee-arena" {
                verifyFrisbeeArena = true
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--breed", idx + 1 < arguments.count {
                let raw = arguments[idx + 1].trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                if !raw.isEmpty {
                    breedOverride = raw
                }
                idx += 2
                continue
            }
            if arg.hasPrefix("--breed=") {
                let raw = String(arg.dropFirst("--breed=".count)).trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                if !raw.isEmpty {
                    breedOverride = raw
                }
                idx += 1
                continue
            }
            if arg == "--import-pack", idx + 1 < arguments.count {
                let path = arguments[idx + 1]
                if !path.isEmpty {
                    importPacks.append(path)
                }
                idx += 2
                continue
            }
            if arg.hasPrefix("--import-pack=") {
                let path = String(arg.dropFirst("--import-pack=".count))
                if !path.isEmpty {
                    importPacks.append(path)
                }
                idx += 1
                continue
            }
            if arg == "--capture-ui", idx + 1 < arguments.count {
                captureDir = arguments[idx + 1]
                noPrompt = true
                idx += 2
                continue
            }
            if arg.hasPrefix("--capture-ui=") {
                captureDir = String(arg.dropFirst("--capture-ui=".count))
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--capture-preferences", idx + 1 < arguments.count {
                capturePrefsPath = arguments[idx + 1]
                noPrompt = true
                idx += 2
                continue
            }
            if arg.hasPrefix("--capture-preferences=") {
                capturePrefsPath = String(arg.dropFirst("--capture-preferences=".count))
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--capture-frisbee-fullscreen", idx + 1 < arguments.count {
                captureFrisbeePath = arguments[idx + 1]
                noPrompt = true
                idx += 2
                continue
            }
            if arg.hasPrefix("--capture-frisbee-fullscreen=") {
                captureFrisbeePath = String(arg.dropFirst("--capture-frisbee-fullscreen=".count))
                noPrompt = true
                idx += 1
                continue
            }
            if arg == "--smoke-test" {
                noPrompt = true
                if idx + 1 < arguments.count, let parsed = Double(arguments[idx + 1]), parsed > 0 {
                    smokeSeconds = parsed
                    idx += 2
                } else {
                    smokeSeconds = 2.5
                    idx += 1
                }
                continue
            }
            if arg.hasPrefix("--smoke-test=") {
                noPrompt = true
                let raw = String(arg.dropFirst("--smoke-test=".count))
                smokeSeconds = Double(raw).flatMap { $0 > 0 ? $0 : nil } ?? 2.5
                idx += 1
                continue
            }
            idx += 1
        }

        return LaunchOptions(
            rendererOverridePath: rendererPath,
            noPermissionPrompt: noPrompt,
            smokeTestSeconds: smokeSeconds,
            verifyBreeds: verifyBreeds,
            verifyBridgeE2E: verifyBridgeE2E,
            verifySmoothness: verifySmoothness,
            verifyScaleSmoothness: verifyScaleSmoothness,
            verifyFrisbeeArena: verifyFrisbeeArena,
            openPreferencesOnLaunch: openPrefs,
            initialPreferencesTab: prefTab,
            languageOverride: langOverride,
            openAboutOnLaunch: openAbout,
            initialBreedOverride: breedOverride,
            importPackPaths: importPacks,
            captureUIDirectory: captureDir,
            capturePreferencesPath: capturePrefsPath,
            captureFrisbeeFullscreenPath: captureFrisbeePath
        )
    }
}
