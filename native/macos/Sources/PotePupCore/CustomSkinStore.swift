import Foundation
import Compression

/// Kind of imported custom pack stored in `CustomSkinStore`.
public enum CustomPackKind: String, Codable, Equatable, Sendable {
    case skin = "skin"
    case keyboardTheme = "keyboard-theme"
}

/// Lightweight metadata summary for an installed custom dog skin pack (`.potepup`).
public struct CustomSkinSummary: Codable, Equatable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let nameEn: String
    public let author: String
    public let sizeClass: String
    public let hasFrisbeeSprites: Bool
    public let installedAt: Date

    public init(
        id: String,
        name: String,
        nameEn: String = "",
        author: String = "",
        sizeClass: String = "M",
        hasFrisbeeSprites: Bool = false,
        installedAt: Date = Date()
    ) {
        self.id = id
        self.name = name
        self.nameEn = nameEn
        self.author = author
        self.sizeClass = sizeClass
        self.hasFrisbeeSprites = hasFrisbeeSprites
        self.installedAt = installedAt
    }

    public func localizedDisplayName(for language: ResolvedLanguage) -> String {
        if language == .en, !nameEn.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return nameEn
        }
        return name
    }
}

/// Lightweight metadata summary for an installed custom keyboard theme pack (`.potepup-kb`).
public struct CustomKbThemeSummary: Codable, Equatable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let nameEn: String
    public let author: String
    public let installedAt: Date

    public init(
        id: String,
        name: String,
        nameEn: String = "",
        author: String = "",
        installedAt: Date = Date()
    ) {
        self.id = id
        self.name = name
        self.nameEn = nameEn
        self.author = author
        self.installedAt = installedAt
    }

    public func localizedDisplayName(for language: ResolvedLanguage) -> String {
        if language == .en, !nameEn.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return nameEn
        }
        return name
    }
}

/// Result returned by `CustomSkinStore.importPack`.
public enum ImportedCustomPack: Equatable, Sendable {
    case skin(summary: CustomSkinSummary, bundleJSON: String)
    case keyboardTheme(summary: CustomKbThemeSummary, bundleJSON: String)
}

/// Strict validation and storage errors for `.potepup` and `.potepup-kb` custom packs.
public enum CustomSkinError: Error, LocalizedError, Equatable, Sendable {
    case fileTooLarge(maxBytes: Int)
    case invalidArchive(String)
    case pathTraversal(String)
    case symlinkForbidden(String)
    case missingManifest
    case invalidJSON(String)
    case invalidSchemaVersion
    case invalidPackType(String)
    case invalidID(String)
    case builtinIDCollision(String)
    case invalidName
    case missingRequiredField(String)
    case outOfRange(String)
    case invalidColor(String)
    case invalidImage(String)
    case imageTooLarge(String)
    case missingAlphaChannel(String)
    case imageDimensionsExceeded(String)
    case forbiddenContent(String)
    case storageFailure(String)

    public var errorDescription: String? {
        switch self {
        case .fileTooLarge(let maxBytes):
            return "Pack exceeds maximum allowed size (\(maxBytes / (1024 * 1024)) MB)."
        case .invalidArchive(let detail):
            return "Invalid .potepup archive: \(detail)"
        case .pathTraversal(let path):
            return "Rejected unsafe path traversal entry: \(path)"
        case .symlinkForbidden(let path):
            return "Symlink entries are forbidden in custom packs: \(path)"
        case .missingManifest:
            return "Archive is missing root manifest.json."
        case .invalidJSON(let detail):
            return "Invalid JSON content: \(detail)"
        case .invalidSchemaVersion:
            return "Unsupported schemaVersion (expected 1)."
        case .invalidPackType(let raw):
            return "Unsupported packType: \(raw)"
        case .invalidID(let raw):
            return "Invalid pack id \"\(raw)\" (must match ^[a-z0-9_-]{2,32}$)."
        case .builtinIDCollision(let raw):
            return "Pack id \"\(raw)\" conflicts with a built-in preset."
        case .invalidName:
            return "Pack name must be a non-empty string (<= 64 characters)."
        case .missingRequiredField(let field):
            return "Missing or invalid required field: \(field)"
        case .outOfRange(let field):
            return "Numeric value out of valid range: \(field)"
        case .invalidColor(let field):
            return "Invalid color format at \(field) (strict #RGB/#RRGGBB/#RRGGBBAA/rgba only)."
        case .invalidImage(let detail):
            return "Invalid image asset: \(detail)"
        case .imageTooLarge(let field):
            return "Image asset exceeds 2 MB limit: \(field)"
        case .missingAlphaChannel(let field):
            return "Image asset must contain an alpha/transparency channel: \(field)"
        case .imageDimensionsExceeded(let field):
            return "Image dimensions exceed 2048x2048 limit: \(field)"
        case .forbiddenContent(let detail):
            return "Blocked disallowed content: \(detail)"
        case .storageFailure(let detail):
            return "Failed to save custom pack: \(detail)"
        }
    }
}

/// Offline security-hardened custom skin (`.potepup`) & keyboard theme (`.potepup-kb`) store.
/// Validates ZIP/JSON offline in memory, normalizes assets into inline base64 JSON bundles,
/// and persists atomically under `~/Library/Application Support/PotePup/CustomPacks/`.
public final class CustomSkinStore {
    public static let shared = CustomSkinStore()

    public enum Limits {
        public static let schemaVersion = 1
        public static let maxImageBytes = 2 * 1024 * 1024
        public static let maxPackBytes = 8 * 1024 * 1024
        public static let maxManifestBytes = 512 * 1024
        public static let maxImageDimension = 2048
        public static let maxZipEntries = 64
        public static let maxDepth = 20
        public static let canvasSize: Double = 416
        public static let stageWidth: Double = 540
        public static let stageHeight: Double = 472
        public static let builtinBreeds: Set<String> = Set(Breed.allCases.map(\.rawValue))
        public static let reservedKbThemes: Set<String> = Set(
            KeyboardTheme.allCases.map(\.rawValue) + ["default", "warm_cream", "builtin"]
        )
        public static let supportedFileExtensions: Set<String> = ["potepup", "potepup-kb", "json", "zip"]
    }

    private static let idRegex = try! NSRegularExpression(pattern: "^[a-z0-9_-]{2,32}$")
    private static let hexColorRegex = try! NSRegularExpression(pattern: "^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$")
    private static let rgbaColorRegex = try! NSRegularExpression(pattern: "^rgba\\(\\s*(\\d{1,3})\\s*,\\s*(\\d{1,3})\\s*,\\s*(\\d{1,3})\\s*,\\s*(0|1|0?\\.\\d+|1\\.0+)\\s*\\)$")
    private static let dataImageRegex = try! NSRegularExpression(pattern: "^data:image/(png|webp);base64,([A-Za-z0-9+/=\\r\\n]+)$")
    private static let poisonKeys: Set<String> = ["__proto__", "constructor", "prototype"]
    private static let validSizeClasses: Set<String> = ["S", "M", "L"]
    private static let validEyeStyles: Set<String> = ["bean", "almond", "almond_whale"]
    private static let validRgbModes: Set<String> = ["off", "static", "breathe", "wave", "reactive", "rainbow"]
    private static let validDiyMuzzleStyles: Set<String> = ["none", "soft_mask", "snout_patch", "bridge_mask"]
    private static let validDiyBrowStyles: Set<String> = ["none", "pip_dots", "arch_brows"]
    private static let validDiyCheekStyles: Set<String> = ["none", "soft_blush", "cheek_patch"]
    private static let validDiyFurZones: Set<String> = [
        "crown", "faceBase", "backSaddle", "chestBelly", "hindLeg",
        "earsOuter", "earsInner", "tailBase", "tailTip"
    ]

    private static let forbiddenPatterns: [(regex: NSRegularExpression, label: String)] = [
        (try! NSRegularExpression(pattern: "\\bhttps?://", options: [.caseInsensitive]), "external HTTP(S) URL"),
        (try! NSRegularExpression(pattern: "\\bftp://", options: [.caseInsensitive]), "external FTP URL"),
        (try! NSRegularExpression(pattern: "\\bfile://", options: [.caseInsensitive]), "local file:// URL"),
        (try! NSRegularExpression(pattern: "^\\s*//"), "protocol-relative URL"),
        (try! NSRegularExpression(pattern: "\\bjavascript\\s*:", options: [.caseInsensitive]), "javascript: URI"),
        (try! NSRegularExpression(pattern: "\\bvbscript\\s*:", options: [.caseInsensitive]), "vbscript: URI"),
        (try! NSRegularExpression(pattern: "data\\s*:\\s*(?:text/html|application/javascript|text/javascript)", options: [.caseInsensitive]), "executable data: URI"),
        (try! NSRegularExpression(pattern: "data\\s*:\\s*image/svg\\+xml", options: [.caseInsensitive]), "data:image/svg+xml URI"),
        (try! NSRegularExpression(pattern: "<\\s*/?\\s*(?:script|iframe|object|embed|svg|style|link|meta)\\b", options: [.caseInsensitive]), "disallowed HTML/SVG tag"),
        (try! NSRegularExpression(pattern: "\\bon[a-z]{2,20}\\s*=", options: [.caseInsensitive]), "inline event handler"),
        (try! NSRegularExpression(pattern: "\\bexpression\\s*\\(", options: [.caseInsensitive]), "CSS expression()"),
        (try! NSRegularExpression(pattern: "@import\\b", options: [.caseInsensitive]), "CSS @import")
    ]

    public let baseDirectory: URL
    private let skinsDirectory: URL
    private let keyboardsDirectory: URL
    private let fileManager: FileManager
    private let lock = NSLock()

    public init(
        baseDirectory: URL? = nil,
        fileManager: FileManager = .default
    ) {
        self.fileManager = fileManager
        let resolvedBase: URL
        if let baseDirectory {
            resolvedBase = baseDirectory.standardizedFileURL
        } else {
            let appSupport = fileManager.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
                ?? URL(fileURLWithPath: NSHomeDirectory(), isDirectory: true)
                    .appendingPathComponent("Library/Application Support", isDirectory: true)
            resolvedBase = appSupport
                .appendingPathComponent("PotePup", isDirectory: true)
                .appendingPathComponent("CustomPacks", isDirectory: true)
        }
        self.baseDirectory = resolvedBase
        self.skinsDirectory = resolvedBase.appendingPathComponent("skins", isDirectory: true)
        self.keyboardsDirectory = resolvedBase.appendingPathComponent("keyboards", isDirectory: true)
    }

    public static func isSupportedFileURL(_ url: URL) -> Bool {
        Limits.supportedFileExtensions.contains(url.pathExtension.lowercased())
    }

    // MARK: - Public Import / Query / Delete API

    @discardableResult
    public func importPack(from url: URL) throws -> ImportedCustomPack {
        guard url.isFileURL else {
            throw CustomSkinError.invalidArchive("Only local files can be imported.")
        }
        let attrs = try? fileManager.attributesOfItem(atPath: url.path)
        if let fileSize = attrs?[.size] as? Int, fileSize > Limits.maxPackBytes {
            throw CustomSkinError.fileTooLarge(maxBytes: Limits.maxPackBytes)
        }
        let data: Data
        do {
            data = try Data(contentsOf: url)
        } catch {
            throw CustomSkinError.invalidArchive("Could not read file: \(error.localizedDescription)")
        }
        return try importPack(data: data, fileName: url.lastPathComponent)
    }

    @discardableResult
    public func importPack(data: Data, fileName: String) throws -> ImportedCustomPack {
        if data.count > Limits.maxPackBytes {
            throw CustomSkinError.fileTooLarge(maxBytes: Limits.maxPackBytes)
        }
        let lowerName = fileName.lowercased()
        let isZipMagic = data.count >= 4 && readU32LE(data, at: 0) == 0x0403_4b50

        if isZipMagic || lowerName.hasSuffix(".zip") {
            let entries = try parseZipArchiveInMemory(data)
            guard let manifestData = entries["manifest.json"] else {
                throw CustomSkinError.missingManifest
            }
            if manifestData.count > Limits.maxManifestBytes {
                throw CustomSkinError.fileTooLarge(maxBytes: Limits.maxManifestBytes)
            }
            let manifestObj = try parseSafeJSONObject(manifestData)
            let bundled = try resolveZipAssetsIntoManifest(manifestObj, entries: entries)
            return try validateAndPersistSkin(bundled)
        }

        // Single JSON bundle (.potepup JSON, .potepup-kb, or .json)
        let obj = try parseSafeJSONObject(data)
        let kind: CustomPackKind
        if lowerName.hasSuffix(".potepup-kb") {
            kind = .keyboardTheme
        } else {
            kind = try detectPackKind(obj)
        }

        switch kind {
        case .skin:
            return try validateAndPersistSkin(obj)
        case .keyboardTheme:
            return try validateAndPersistKbTheme(obj)
        }
    }

    public func listSkins() -> [CustomSkinSummary] {
        lock.lock()
        defer { lock.unlock() }
        return loadAllSkinEntriesLocked().map(\.summary)
    }

    public func listKbThemes() -> [CustomKbThemeSummary] {
        lock.lock()
        defer { lock.unlock() }
        return loadAllKbEntriesLocked().map(\.summary)
    }

    public func skinSummary(id: String) -> CustomSkinSummary? {
        guard Self.matchesID(id) else { return nil }
        return listSkins().first(where: { $0.id == id })
    }

    public func kbThemeSummary(id: String) -> CustomKbThemeSummary? {
        guard Self.matchesID(id) else { return nil }
        return listKbThemes().first(where: { $0.id == id })
    }

    public func skinBundleJSON(id: String) -> String? {
        guard Self.matchesID(id) else { return nil }
        lock.lock()
        defer { lock.unlock() }
        let fileURL = skinsDirectory.appendingPathComponent("\(id).json", isDirectory: false)
        return try? String(contentsOf: fileURL, encoding: .utf8)
    }

    public func kbThemeBundleJSON(id: String) -> String? {
        guard Self.matchesID(id) else { return nil }
        lock.lock()
        defer { lock.unlock() }
        let fileURL = keyboardsDirectory.appendingPathComponent("\(id).json", isDirectory: false)
        return try? String(contentsOf: fileURL, encoding: .utf8)
    }

    public func allSkinBundleJSONs() -> [(summary: CustomSkinSummary, json: String)] {
        lock.lock()
        defer { lock.unlock() }
        return loadAllSkinEntriesLocked()
    }

    public func allKbThemeBundleJSONs() -> [(summary: CustomKbThemeSummary, json: String)] {
        lock.lock()
        defer { lock.unlock() }
        return loadAllKbEntriesLocked()
    }

    @discardableResult
    public func deleteSkin(id: String) throws -> Bool {
        guard Self.matchesID(id), !Limits.builtinBreeds.contains(id) else {
            return false
        }
        lock.lock()
        defer { lock.unlock() }
        let fileURL = skinsDirectory.appendingPathComponent("\(id).json", isDirectory: false)
        guard fileManager.fileExists(atPath: fileURL.path) else {
            return false
        }
        do {
            try fileManager.removeItem(at: fileURL)
            return true
        } catch {
            throw CustomSkinError.storageFailure(error.localizedDescription)
        }
    }

    @discardableResult
    public func deleteKbTheme(id: String) throws -> Bool {
        guard Self.matchesID(id), !Limits.reservedKbThemes.contains(id) else {
            return false
        }
        lock.lock()
        defer { lock.unlock() }
        let fileURL = keyboardsDirectory.appendingPathComponent("\(id).json", isDirectory: false)
        guard fileManager.fileExists(atPath: fileURL.path) else {
            return false
        }
        do {
            try fileManager.removeItem(at: fileURL)
            return true
        } catch {
            throw CustomSkinError.storageFailure(error.localizedDescription)
        }
    }

    /// Resolves a persisted breed ID: returns `candidate` if built-in or installed custom skin, else `"golden"`.
    public func resolveActiveBreedID(_ candidate: String) -> String {
        if Limits.builtinBreeds.contains(candidate) {
            return candidate
        }
        if Self.matchesID(candidate), skinSummary(id: candidate) != nil {
            return candidate
        }
        return Breed.golden.rawValue
    }

    /// Resolves a persisted keyboard theme ID: returns `candidate` if built-in or installed custom theme, else `"cream"`.
    public func resolveActiveKbThemeID(_ candidate: String) -> String {
        if KeyboardTheme(rawValue: candidate) != nil {
            return candidate
        }
        if Self.matchesID(candidate), kbThemeSummary(id: candidate) != nil {
            return candidate
        }
        return KeyboardTheme.cream.rawValue
    }

    // MARK: - Persistence Helpers

    private func ensureDirectoriesLocked() throws {
        do {
            try fileManager.createDirectory(at: skinsDirectory, withIntermediateDirectories: true)
            try fileManager.createDirectory(at: keyboardsDirectory, withIntermediateDirectories: true)
        } catch {
            throw CustomSkinError.storageFailure(error.localizedDescription)
        }
    }

    private func loadAllSkinEntriesLocked() -> [(summary: CustomSkinSummary, json: String)] {
        guard let files = try? fileManager.contentsOfDirectory(
            at: skinsDirectory,
            includingPropertiesForKeys: [.contentModificationDateKey],
            options: [.skipsHiddenFiles]
        ) else {
            return []
        }

        var items: [(summary: CustomSkinSummary, json: String)] = []
        for url in files where url.pathExtension.lowercased() == "json" {
            guard let data = try? Data(contentsOf: url),
                  let jsonStr = String(data: data, encoding: .utf8),
                  let obj = try? parseSafeJSONObject(data),
                  let id = obj["id"] as? String,
                  Self.matchesID(id),
                  !Limits.builtinBreeds.contains(id),
                  let name = obj["name"] as? String else {
                continue
            }
            let modDate = (try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? Date()
            let hasFrisbee = Self.hasValidFrisbeePoses(obj)
            let summary = CustomSkinSummary(
                id: id,
                name: name,
                nameEn: (obj["nameEn"] as? String) ?? "",
                author: (obj["author"] as? String) ?? "",
                sizeClass: (obj["sizeClass"] as? String) ?? "M",
                hasFrisbeeSprites: hasFrisbee,
                installedAt: modDate
            )
            items.append((summary: summary, json: jsonStr))
        }
        items.sort {
            if $0.summary.installedAt != $1.summary.installedAt {
                return $0.summary.installedAt > $1.summary.installedAt
            }
            return $0.summary.id < $1.summary.id
        }
        return items
    }

    private func loadAllKbEntriesLocked() -> [(summary: CustomKbThemeSummary, json: String)] {
        guard let files = try? fileManager.contentsOfDirectory(
            at: keyboardsDirectory,
            includingPropertiesForKeys: [.contentModificationDateKey],
            options: [.skipsHiddenFiles]
        ) else {
            return []
        }

        var items: [(summary: CustomKbThemeSummary, json: String)] = []
        for url in files where url.pathExtension.lowercased() == "json" {
            guard let data = try? Data(contentsOf: url),
                  let jsonStr = String(data: data, encoding: .utf8),
                  let obj = try? parseSafeJSONObject(data),
                  let id = obj["id"] as? String,
                  Self.matchesID(id),
                  !Limits.reservedKbThemes.contains(id),
                  let name = obj["name"] as? String else {
                continue
            }
            let modDate = (try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? Date()
            let summary = CustomKbThemeSummary(
                id: id,
                name: name,
                nameEn: (obj["nameEn"] as? String) ?? "",
                author: (obj["author"] as? String) ?? "",
                installedAt: modDate
            )
            items.append((summary: summary, json: jsonStr))
        }
        items.sort {
            if $0.summary.installedAt != $1.summary.installedAt {
                return $0.summary.installedAt > $1.summary.installedAt
            }
            return $0.summary.id < $1.summary.id
        }
        return items
    }

    // MARK: - Skin & Keyboard Validation + Normalization

    private func validateAndPersistSkin(_ rawObj: [String: Any]) throws -> ImportedCustomPack {
        try scanSecurityTree(rawObj, path: "$", depth: 0) { fieldPath in
            fieldPath.hasPrefix("$.parts.") || fieldPath.hasPrefix("$.frisbee.poses.")
        }

        guard let sv = intValue(rawObj["schemaVersion"]), sv == Limits.schemaVersion else {
            throw CustomSkinError.invalidSchemaVersion
        }
        if let packType = rawObj["packType"] as? String, packType != "skin" {
            throw CustomSkinError.invalidPackType(packType)
        } else if rawObj["packType"] != nil && !(rawObj["packType"] is String) {
            throw CustomSkinError.invalidPackType(String(describing: rawObj["packType"]!))
        }

        guard let id = rawObj["id"] as? String, Self.matchesID(id) else {
            throw CustomSkinError.invalidID((rawObj["id"] as? String) ?? "")
        }
        if Limits.builtinBreeds.contains(id) {
            throw CustomSkinError.builtinIDCollision(id)
        }

        guard let name = rawObj["name"] as? String,
              !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              name.count <= 64 else {
            throw CustomSkinError.invalidName
        }

        if let badge = rawObj["badgeColor"] {
            try validateColorField(badge, path: "$.badgeColor", nullable: false)
        }

        guard let sizeClass = rawObj["sizeClass"] as? String,
              Self.validSizeClasses.contains(sizeClass) else {
            throw CustomSkinError.missingRequiredField("$.sizeClass")
        }

        let compDict = rawObj["components"] as? [String: Any]
        let topEye = rawObj["eyeStyle"] as? String
        let compEye = compDict?["eyeStyle"] as? String
        let resolvedEyeStyle = topEye ?? compEye
        guard let eyeStyle = resolvedEyeStyle, Self.validEyeStyles.contains(eyeStyle) else {
            throw CustomSkinError.missingRequiredField("$.eyeStyle")
        }
        if let topEye, let compEye, topEye != compEye {
            throw CustomSkinError.missingRequiredField("$.components.eyeStyle")
        }
        if let topIris = rawObj["irisColor"] {
            try validateColorField(topIris, path: "$.irisColor", nullable: true)
        }
        if let compIris = compDict?["irisColor"] {
            try validateColorField(compIris, path: "$.components.irisColor", nullable: true)
        }

        // Proportions
        guard let pr = rawObj["proportions"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.proportions")
        }
        try validateNum(pr["bodyScale"], min: 0.4, max: 1.8, path: "$.proportions.bodyScale")
        try validateNum(pr["headScale"], min: 0.5, max: 1.8, path: "$.proportions.headScale")
        try validateNum(pr["pawWidthScale"], min: 0.5, max: 1.8, path: "$.proportions.pawWidthScale")
        try validateNum(pr["fluffiness"], min: 0.0, max: 1.5, path: "$.proportions.fluffiness")
        try validateNum(pr["maxReachNear"], min: 80, max: 360, path: "$.proportions.maxReachNear")
        try validateNum(pr["maxReachFar"], min: 80, max: 360, path: "$.proportions.maxReachFar")
        if let bo = pr["bodyOffset"] {
            try validatePoint(bo, xMin: -200, xMax: 200, yMin: -200, yMax: 200, path: "$.proportions.bodyOffset", nullable: false)
        }
        if let mo = pr["mouseOffset"] {
            try validatePoint(mo, xMin: -120, xMax: 120, yMin: -120, yMax: 120, path: "$.proportions.mouseOffset", nullable: false)
        }
        if let lss = pr["legStrokeScale"] {
            try validateNum(lss, min: 0.5, max: 2.0, path: "$.proportions.legStrokeScale")
        }

        // Parts (inline base64 PNG/WebP)
        guard let parts = rawObj["parts"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.parts")
        }
        var totalImageBytes = 0
        guard let coreVal = parts["core"], !(coreVal is NSNull) else {
            throw CustomSkinError.missingRequiredField("$.parts.core")
        }
        totalImageBytes += try validateInlineImageDataURI(coreVal, path: "$.parts.core")

        guard let tailVal = parts["tail"], !(tailVal is NSNull) else {
            throw CustomSkinError.missingRequiredField("$.parts.tail")
        }
        totalImageBytes += try validateInlineImageDataURI(tailVal, path: "$.parts.tail")

        var hasEarLeft = false
        if let elVal = parts["earLeft"], !(elVal is NSNull) {
            hasEarLeft = true
            totalImageBytes += try validateInlineImageDataURI(elVal, path: "$.parts.earLeft")
        }
        var hasEarRight = false
        if let erVal = parts["earRight"], !(erVal is NSNull) {
            hasEarRight = true
            totalImageBytes += try validateInlineImageDataURI(erVal, path: "$.parts.earRight")
        }

        // Optional frisbee poses
        if let frisbeeVal = rawObj["frisbee"], !(frisbeeVal is NSNull) {
            guard let frisbeeObj = frisbeeVal as? [String: Any] else {
                throw CustomSkinError.missingRequiredField("$.frisbee")
            }
            if let refW = frisbeeObj["refWidth"] {
                try validateNum(refW, min: 32, max: 1024, path: "$.frisbee.refWidth")
            }
            if let posesVal = frisbeeObj["poses"] {
                guard let poses = posesVal as? [String: Any] else {
                    throw CustomSkinError.missingRequiredField("$.frisbee.poses")
                }
                for (poseKey, poseImg) in poses {
                    guard Self.matchesID(poseKey) else {
                        throw CustomSkinError.invalidID(poseKey)
                    }
                    totalImageBytes += try validateInlineImageDataURI(poseImg, path: "$.frisbee.poses.\(poseKey)")
                }
            }
        }

        if totalImageBytes > Limits.maxPackBytes {
            throw CustomSkinError.fileTooLarge(maxBytes: Limits.maxPackBytes)
        }

        // Anchors
        guard let anchors = rawObj["anchors"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.anchors")
        }
        try validatePoint(anchors["tailPivot"], xMin: -50, xMax: 466, yMin: -50, yMax: 466, path: "$.anchors.tailPivot", nullable: false)
        try validatePoint(anchors["bodyBase"], xMin: 0, xMax: 416, yMin: 100, yMax: 466, path: "$.anchors.bodyBase", nullable: false)
        try validatePoint(anchors["neckPivot"], xMin: 40, xMax: 380, yMin: 20, yMax: 320, path: "$.anchors.neckPivot", nullable: false)
        try validatePoint(anchors["nearShoulder"], xMin: 40, xMax: 400, yMin: 80, yMax: 416, path: "$.anchors.nearShoulder", nullable: false)
        try validatePoint(anchors["farShoulder"], xMin: 40, xMax: 416, yMin: 80, yMax: 416, path: "$.anchors.farShoulder", nullable: false)
        try validatePoint(anchors["leftEarPivot"], xMin: 0, xMax: 416, yMin: 0, yMax: 416, path: "$.anchors.leftEarPivot", nullable: !hasEarLeft)
        try validatePoint(anchors["rightEarPivot"], xMin: 0, xMax: 416, yMin: 0, yMax: 416, path: "$.anchors.rightEarPivot", nullable: !hasEarRight)
        try validateEye(anchors["leftEye"], path: "$.anchors.leftEye")
        try validateEye(anchors["rightEye"], path: "$.anchors.rightEye")
        try validatePoint(anchors["muzzleAnchor"], xMin: 0, xMax: 416, yMin: 0, yMax: 416, path: "$.anchors.muzzleAnchor", nullable: false)
        try validatePoint(anchors["nearRestStage"], xMin: 0, xMax: Limits.stageWidth, yMin: 0, yMax: Limits.stageHeight, path: "$.anchors.nearRestStage", nullable: false)
        try validatePoint(anchors["farRestStage"], xMin: 0, xMax: Limits.stageWidth, yMin: 0, yMax: Limits.stageHeight, path: "$.anchors.farRestStage", nullable: false)
        if let noseGeom = anchors["noseGeom"], !(noseGeom is NSNull) {
            try validateEye(noseGeom, path: "$.anchors.noseGeom")
        }

        // Palette
        guard let palette = rawObj["palette"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.palette")
        }
        let requiredPaletteKeys = [
            "ink", "furPrimary", "furSecondary", "furShade", "furHighlight",
            "maskLight", "legPrimary", "legShade", "earInner", "nose",
            "tongueTop", "tongueBottom", "oralCavity", "eyeFill"
        ]
        for key in requiredPaletteKeys {
            try validateColorField(palette[key], path: "$.palette.\(key)", nullable: false)
        }
        if let eyeAccent = palette["eyeAccent"] {
            try validateColorField(eyeAccent, path: "$.palette.eyeAccent", nullable: true)
        }
        if let palIris = palette["irisColor"] {
            try validateColorField(palIris, path: "$.palette.irisColor", nullable: true)
        }

        // Physics
        guard let physics = rawObj["physics"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.physics")
        }
        guard let earSpring = physics["earSpring"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.physics.earSpring")
        }
        try validateNum(earSpring["omega"], min: 2, max: 40, path: "$.physics.earSpring.omega")
        try validateNum(earSpring["zeta"], min: 0.5, max: 3.0, path: "$.physics.earSpring.zeta")
        try validateNum(earSpring["maxDeg"], min: 0, max: 45, path: "$.physics.earSpring.maxDeg")
        try validateNum(earSpring["pitchDroopGain"], min: -10, max: 10, path: "$.physics.earSpring.pitchDroopGain")

        guard let tailPhys = physics["tail"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.physics.tail")
        }
        try validateNum(tailPhys["idleHz"], min: 0.1, max: 5, path: "$.physics.tail.idleHz")
        try validateNum(tailPhys["fastHz"], min: 0.5, max: 12, path: "$.physics.tail.fastHz")
        try validateNum(tailPhys["idleAmpDeg"], min: 0, max: 45, path: "$.physics.tail.idleAmpDeg")
        try validateNum(tailPhys["fastAmpDeg"], min: 0, max: 60, path: "$.physics.tail.fastAmpDeg")
        try validateNum(tailPhys["skewRatio"], min: 0, max: 1, path: "$.physics.tail.skewRatio")

        guard let headPhys = physics["head"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.physics.head")
        }
        try validateNum(headPhys["maxYawDeg"], min: 0, max: 45, path: "$.physics.head.maxYawDeg")
        try validateNum(headPhys["maxPitchDownDeg"], min: 0, max: 45, path: "$.physics.head.maxPitchDownDeg")
        try validateNum(headPhys["maxPitchUpDeg"], min: 0, max: 45, path: "$.physics.head.maxPitchUpDeg")
        try validateNum(headPhys["rollGain"], min: 0, max: 30, path: "$.physics.head.rollGain")
        try validateNum(headPhys["typingRollGain"], min: 0, max: 20, path: "$.physics.head.typingRollGain")

        guard let pers = physics["personality"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.physics.personality")
        }
        try validateNum(pers["closedSmileLift"], min: -5, max: 5, path: "$.physics.personality.closedSmileLift")
        try validateNum(pers["idlePantMinSec"], min: 0, max: 10_000, path: "$.physics.personality.idlePantMinSec")
        try validateNum(pers["idlePantMaxSec"], min: 0, max: 10_000, path: "$.physics.personality.idlePantMaxSec")
        try validateNum(pers["idlePantDurSec"], min: 0, max: 30, path: "$.physics.personality.idlePantDurSec")
        guard boolValue(pers["idleEarTwitch"]) != nil else {
            throw CustomSkinError.missingRequiredField("$.physics.personality.idleEarTwitch")
        }
        guard boolValue(pers["earSweepOnExcite"]) != nil else {
            throw CustomSkinError.missingRequiredField("$.physics.personality.earSweepOnExcite")
        }
        try validateNum(pers["heavyPawSquash"], min: 0.5, max: 2.0, path: "$.physics.personality.heavyPawSquash")

        // Placements
        guard let placements = rawObj["placements"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.placements")
        }
        try validatePlacement(placements["tail"], path: "$.placements.tail", nullable: false)
        try validatePlacement(placements["earLeft"], path: "$.placements.earLeft", nullable: !hasEarLeft)
        try validatePlacement(placements["earRight"], path: "$.placements.earRight", nullable: !hasEarRight)

        // neckWarp
        guard let neckWarp = rawObj["neckWarp"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.neckWarp")
        }
        let yTop = try validateNum(neckWarp["yTop"], min: 0, max: Limits.canvasSize, path: "$.neckWarp.yTop")
        let yBot = try validateNum(neckWarp["yBot"], min: 0, max: Limits.canvasSize, path: "$.neckWarp.yBot")
        if yTop >= yBot {
            throw CustomSkinError.outOfRange("$.neckWarp")
        }

        // nearMaskY
        guard let nearMask = rawObj["nearMaskY"] as? [Any], nearMask.count == 2 else {
            throw CustomSkinError.missingRequiredField("$.nearMaskY")
        }
        let nm0 = try validateNum(nearMask[0], min: 0, max: Limits.canvasSize, path: "$.nearMaskY[0]")
        let nm1 = try validateNum(nearMask[1], min: 0, max: Limits.canvasSize, path: "$.nearMaskY[1]")
        if nm0 >= nm1 {
            throw CustomSkinError.outOfRange("$.nearMaskY")
        }

        // mouth
        guard let mouth = rawObj["mouth"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.mouth")
        }
        for mk in ["lx", "ly", "mx", "my", "rx", "ry", "tipX", "tipY", "tonguePivotX", "tonguePivotY"] {
            try validateNum(mouth[mk], min: 0, max: Limits.canvasSize, path: "$.mouth.\(mk)")
        }
        guard let lipColors = mouth["lipCoverColors"] as? [Any], lipColors.count == 3 else {
            throw CustomSkinError.missingRequiredField("$.mouth.lipCoverColors")
        }
        for (idx, col) in lipColors.enumerated() {
            try validateColorField(col, path: "$.mouth.lipCoverColors[\(idx)]", nullable: false)
        }

        // Optional headphoneSpec
        if let hpVal = rawObj["headphoneSpec"], !(hpVal is NSNull) {
            guard let hp = hpVal as? [String: Any] else {
                throw CustomSkinError.missingRequiredField("$.headphoneSpec")
            }
            try validateNum(hp["uCenter"], min: -120, max: 120, path: "$.headphoneSpec.uCenter")
            try validateNum(hp["vCup"], min: -120, max: 120, path: "$.headphoneSpec.vCup")
            try validateNum(hp["halfSpan"], min: 20, max: 160, path: "$.headphoneSpec.halfSpan")
            try validateNum(hp["archV"], min: 10, max: 160, path: "$.headphoneSpec.archV")
        }

        // Optional diyZones (2.5D Stereoscopic Muzzle + Multi-Zone DIY Coat Markings)
        var sanitizedDiyZones: [String: Any]?
        if let diyVal = rawObj["diyZones"], !(diyVal is NSNull) {
            sanitizedDiyZones = try validateAndSanitizeDiyZones(diyVal, path: "$.diyZones")
        }

        // Normalize and persist atomically as single-file inline JSON bundle
        var normalized = rawObj
        normalized["packType"] = "skin"
        normalized["eyeStyle"] = eyeStyle
        let resolvedIrisColor = (rawObj["irisColor"] as? String)
            ?? (compDict?["irisColor"] as? String)
            ?? (palette["irisColor"] as? String)
            ?? (eyeStyle == "almond" ? "#9E531D" : nil)
        if let resolvedIrisColor {
            normalized["irisColor"] = resolvedIrisColor
            if var compOut = normalized["components"] as? [String: Any] {
                compOut["irisColor"] = resolvedIrisColor
                normalized["components"] = compOut
            }
            if var palOut = normalized["palette"] as? [String: Any] {
                palOut["irisColor"] = resolvedIrisColor
                normalized["palette"] = palOut
            }
        }
        if let sanitizedDiyZones {
            normalized["diyZones"] = sanitizedDiyZones
        }
        let bundleData = try serializeCanonicalJSON(normalized)
        guard let bundleJSON = String(data: bundleData, encoding: .utf8) else {
            throw CustomSkinError.storageFailure("Failed to encode UTF-8 bundle JSON.")
        }

        lock.lock()
        defer { lock.unlock() }
        try ensureDirectoriesLocked()
        let dstURL = skinsDirectory.appendingPathComponent("\(id).json", isDirectory: false)
        do {
            try bundleData.write(to: dstURL, options: [.atomic])
        } catch {
            throw CustomSkinError.storageFailure(error.localizedDescription)
        }

        let summary = CustomSkinSummary(
            id: id,
            name: name,
            nameEn: (normalized["nameEn"] as? String) ?? "",
            author: (normalized["author"] as? String) ?? "",
            sizeClass: sizeClass,
            hasFrisbeeSprites: Self.hasValidFrisbeePoses(normalized),
            installedAt: Date()
        )
        return .skin(summary: summary, bundleJSON: bundleJSON)
    }

    private func validateAndPersistKbTheme(_ rawObj: [String: Any]) throws -> ImportedCustomPack {
        try scanSecurityTree(rawObj, path: "$", depth: 0) { _ in false }

        guard let sv = intValue(rawObj["schemaVersion"]), sv == Limits.schemaVersion else {
            throw CustomSkinError.invalidSchemaVersion
        }
        if let packType = rawObj["packType"] as? String, packType != "keyboard-theme" {
            throw CustomSkinError.invalidPackType(packType)
        } else if rawObj["packType"] != nil && !(rawObj["packType"] is String) {
            throw CustomSkinError.invalidPackType(String(describing: rawObj["packType"]!))
        }

        guard let id = rawObj["id"] as? String, Self.matchesID(id) else {
            throw CustomSkinError.invalidID((rawObj["id"] as? String) ?? "")
        }
        if Limits.reservedKbThemes.contains(id) {
            throw CustomSkinError.builtinIDCollision(id)
        }

        guard let name = rawObj["name"] as? String,
              !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              name.count <= 64 else {
            throw CustomSkinError.invalidName
        }

        guard let kbCase = rawObj["case"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.case")
        }
        try validateColorOrGradient(kbCase["top"], path: "$.case.top")
        try validateColorOrGradient(kbCase["wallLeft"], path: "$.case.wallLeft")
        try validateColorOrGradient(kbCase["wallFront"], path: "$.case.wallFront")
        try validateColorField(kbCase["border"], path: "$.case.border", nullable: false)
        if let feet = kbCase["feet"] { try validateColorField(feet, path: "$.case.feet", nullable: false) }
        if let usb = kbCase["usbPort"] { try validateColorField(usb, path: "$.case.usbPort", nullable: false) }

        guard let plate = rawObj["plate"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.plate")
        }
        try validateColorOrGradient(plate["fill"], path: "$.plate.fill")
        if let pBorder = plate["border"] { try validateColorField(pBorder, path: "$.plate.border", nullable: false) }

        guard let keycaps = rawObj["keycaps"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.keycaps")
        }
        let capKeys = ["top", "topLit", "leftWall", "frontWall", "wallLit", "legend", "legendLit"]
        for group in ["alpha", "mod", "accent", "space"] {
            if group == "space" && keycaps[group] == nil { continue }
            guard let gObj = keycaps[group] as? [String: Any] else {
                throw CustomSkinError.missingRequiredField("$.keycaps.\(group)")
            }
            for ck in capKeys {
                try validateColorField(gObj[ck], path: "$.keycaps.\(group).\(ck)", nullable: false)
            }
            if let hi = gObj["hi"] {
                try validateColorField(hi, path: "$.keycaps.\(group).hi", nullable: false)
            }
        }

        guard let rgb = rawObj["rgb"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.rgb")
        }
        guard let defMode = rgb["defaultMode"] as? String, Self.validRgbModes.contains(defMode) else {
            throw CustomSkinError.missingRequiredField("$.rgb.defaultMode")
        }
        try validateColorField(rgb["glowColor"], path: "$.rgb.glowColor", nullable: false)
        if let sec = rgb["glowSecondary"] { try validateColorField(sec, path: "$.rgb.glowSecondary", nullable: false) }
        if let br = rgb["brightness"] { try validateNum(br, min: 0, max: 1, path: "$.rgb.brightness") }
        if let spd = rgb["speed"] { try validateNum(spd, min: 0.1, max: 5, path: "$.rgb.speed") }

        guard let mouse = rawObj["mouse"] as? [String: Any] else {
            throw CustomSkinError.missingRequiredField("$.mouse")
        }
        try validateColorOrGradient(mouse["top"], path: "$.mouse.top")
        try validateColorOrGradient(mouse["skirt"], path: "$.mouse.skirt")
        try validateColorOrGradient(mouse["wheel"], path: "$.mouse.wheel")
        try validateColorField(mouse["border"], path: "$.mouse.border", nullable: false)
        if let aura = mouse["aura"] { try validateColorField(aura, path: "$.mouse.aura", nullable: false) }

        if let bubblesVal = rawObj["bubbles"] {
            guard let bubbles = bubblesVal as? [String: Any] else {
                throw CustomSkinError.missingRequiredField("$.bubbles")
            }
            for bg in ["alpha", "mod", "accent", "mouse"] {
                guard let boVal = bubbles[bg] else { continue }
                guard let bo = boVal as? [String: Any] else {
                    throw CustomSkinError.missingRequiredField("$.bubbles.\(bg)")
                }
                for bk in ["face", "skirt", "stroke", "text", "hi"] {
                    if let val = bo[bk] {
                        try validateColorOrGradient(val, path: "$.bubbles.\(bg).\(bk)")
                    }
                }
            }
        }

        var normalized = rawObj
        normalized["packType"] = "keyboard-theme"
        if var kc = normalized["keycaps"] as? [String: Any], kc["space"] == nil, let alpha = kc["alpha"] {
            kc["space"] = alpha
            normalized["keycaps"] = kc
        }

        let bundleData = try serializeCanonicalJSON(normalized)
        guard let bundleJSON = String(data: bundleData, encoding: .utf8) else {
            throw CustomSkinError.storageFailure("Failed to encode UTF-8 keyboard theme JSON.")
        }

        lock.lock()
        defer { lock.unlock() }
        try ensureDirectoriesLocked()
        let dstURL = keyboardsDirectory.appendingPathComponent("\(id).json", isDirectory: false)
        do {
            try bundleData.write(to: dstURL, options: [.atomic])
        } catch {
            throw CustomSkinError.storageFailure(error.localizedDescription)
        }

        let summary = CustomKbThemeSummary(
            id: id,
            name: name,
            nameEn: (normalized["nameEn"] as? String) ?? "",
            author: (normalized["author"] as? String) ?? "",
            installedAt: Date()
        )
        return .keyboardTheme(summary: summary, bundleJSON: bundleJSON)
    }

    // MARK: - In-Memory Hardened ZIP Reader (Zero Disk Extraction, Anti-Traversal, Anti-Symlink, Anti-Bomb)

    private func parseZipArchiveInMemory(_ data: Data) throws -> [String: Data] {
        guard data.count >= 22 else {
            throw CustomSkinError.invalidArchive("Archive too small to be a valid ZIP.")
        }
        guard data.count <= Limits.maxPackBytes else {
            throw CustomSkinError.fileTooLarge(maxBytes: Limits.maxPackBytes)
        }

        let maxComment = min(65_535, data.count - 22)
        var eocdOffset = -1
        let minOffset = data.count - 22 - maxComment
        var off = data.count - 22
        while off >= minOffset {
            if readU32LE(data, at: off) == 0x0605_4b50 {
                eocdOffset = off
                break
            }
            off -= 1
        }
        guard eocdOffset >= 0 else {
            throw CustomSkinError.invalidArchive("ZIP end-of-central-directory record not found.")
        }

        let totalEntries = Int(readU16LE(data, at: eocdOffset + 10))
        let cdSize = Int(readU32LE(data, at: eocdOffset + 12))
        let cdOffset = Int(readU32LE(data, at: eocdOffset + 16))

        if totalEntries > Limits.maxZipEntries {
            throw CustomSkinError.invalidArchive("Archive exceeds maximum entry count (\(Limits.maxZipEntries)).")
        }
        if cdOffset < 0 || cdSize < 0 || cdOffset + cdSize > eocdOffset {
            throw CustomSkinError.invalidArchive("ZIP central directory out of bounds.")
        }

        var entries: [String: Data] = [:]
        var ptr = cdOffset
        var totalUncompressed = 0

        for _ in 0..<totalEntries {
            guard ptr + 46 <= cdOffset + cdSize,
                  readU32LE(data, at: ptr) == 0x0201_4b50 else {
                throw CustomSkinError.invalidArchive("Corrupted ZIP central directory entry.")
            }

            let versionMadeBy = readU16LE(data, at: ptr + 4)
            let flags = readU16LE(data, at: ptr + 8)
            let method = readU16LE(data, at: ptr + 10)
            let compSize = Int(readU32LE(data, at: ptr + 20))
            let uncompSize = Int(readU32LE(data, at: ptr + 24))
            let nameLen = Int(readU16LE(data, at: ptr + 28))
            let extraLen = Int(readU16LE(data, at: ptr + 30))
            let commentLen = Int(readU16LE(data, at: ptr + 32))
            let extAttr = readU32LE(data, at: ptr + 38)
            let localOff = Int(readU32LE(data, at: ptr + 42))

            let nameEnd = ptr + 46 + nameLen
            guard nameEnd <= cdOffset + cdSize else {
                throw CustomSkinError.invalidArchive("Truncated ZIP entry filename.")
            }
            let rawNameData = data.subdata(in: (ptr + 46)..<nameEnd)
            guard let rawName = String(data: rawNameData, encoding: .utf8) else {
                throw CustomSkinError.invalidArchive("Non-UTF8 ZIP entry filename.")
            }
            ptr = nameEnd + extraLen + commentLen

            // Reject Unix symlinks strictly
            let unixMode = (extAttr >> 16) & 0o170000
            if (versionMadeBy >> 8) == 3 && unixMode == 0o120000 {
                throw CustomSkinError.symlinkForbidden(rawName)
            }

            // Skip macOS resource fork metadata entries if present, still validating traversal first
            if rawName.contains("..") || rawName.hasPrefix("/") || rawName.contains("\\") || rawName.contains("\0") {
                throw CustomSkinError.pathTraversal(rawName)
            }
            if rawName.hasPrefix("__MACOSX/") || rawName.hasSuffix("/.DS_Store") || rawName == ".DS_Store" {
                continue
            }
            if rawName.hasSuffix("/") {
                continue
            }

            let isManifest = rawName == "manifest.json"
            let safeName = try validateSafeRelativePath(rawName, allowManifest: isManifest)

            if (flags & 1) != 0 {
                throw CustomSkinError.invalidArchive("Encrypted ZIP entries are not supported: \(safeName)")
            }
            if method != 0 && method != 8 {
                throw CustomSkinError.invalidArchive("Unsupported ZIP compression method \(method) for \(safeName)")
            }

            let maxEntryBytes = isManifest ? Limits.maxManifestBytes : Limits.maxImageBytes
            if uncompSize > maxEntryBytes {
                throw CustomSkinError.imageTooLarge(safeName)
            }
            guard localOff + 30 <= data.count,
                  readU32LE(data, at: localOff) == 0x0403_4b50 else {
                throw CustomSkinError.invalidArchive("Invalid local file header for \(safeName)")
            }

            let lNameLen = Int(readU16LE(data, at: localOff + 26))
            let lExtraLen = Int(readU16LE(data, at: localOff + 28))
            let dStart = localOff + 30 + lNameLen + lExtraLen
            let dEnd = dStart + compSize
            guard dStart >= 0, dEnd <= data.count, dEnd >= dStart else {
                throw CustomSkinError.invalidArchive("Compressed payload out of bounds for \(safeName)")
            }
            let compressedSlice = data.subdata(in: dStart..<dEnd)

            let payload: Data
            if method == 0 {
                if compressedSlice.count > maxEntryBytes {
                    throw CustomSkinError.imageTooLarge(safeName)
                }
                payload = compressedSlice
            } else {
                payload = try inflateRawDeflate(compressedSlice, maxOutputBytes: maxEntryBytes, label: safeName)
            }

            totalUncompressed += payload.count
            if totalUncompressed > Limits.maxPackBytes {
                throw CustomSkinError.fileTooLarge(maxBytes: Limits.maxPackBytes)
            }
            entries[safeName] = payload
        }

        return entries
    }

    private func inflateRawDeflate(_ compressed: Data, maxOutputBytes: Int, label: String) throws -> Data {
        if compressed.isEmpty {
            return Data()
        }
        let dummy = UnsafeMutablePointer<UInt8>.allocate(capacity: 1)
        defer { dummy.deallocate() }
        var stream = compression_stream(
            dst_ptr: dummy,
            dst_size: 0,
            src_ptr: UnsafePointer(dummy),
            src_size: 0,
            state: nil
        )
        let initStatus = compression_stream_init(&stream, COMPRESSION_STREAM_DECODE, COMPRESSION_ZLIB)
        guard initStatus != COMPRESSION_STATUS_ERROR else {
            throw CustomSkinError.invalidArchive("Failed to initialize deflate decoder for \(label).")
        }
        defer { compression_stream_destroy(&stream) }

        var output = Data()
        let chunkSize = 65_536
        let dstBuffer = UnsafeMutablePointer<UInt8>.allocate(capacity: chunkSize)
        defer { dstBuffer.deallocate() }

        try compressed.withUnsafeBytes { rawBuf in
            guard let base = rawBuf.bindMemory(to: UInt8.self).baseAddress else { return }
            stream.src_ptr = base
            stream.src_size = compressed.count

            while true {
                stream.dst_ptr = dstBuffer
                stream.dst_size = chunkSize
                let flags = Int32(COMPRESSION_STREAM_FINALIZE.rawValue)
                let status = compression_stream_process(&stream, flags)
                let produced = chunkSize - stream.dst_size
                if produced > 0 {
                    if output.count + produced > maxOutputBytes {
                        throw CustomSkinError.imageTooLarge(label)
                    }
                    output.append(dstBuffer, count: produced)
                }
                switch status {
                case COMPRESSION_STATUS_OK:
                    continue
                case COMPRESSION_STATUS_END:
                    return
                default:
                    throw CustomSkinError.invalidArchive("Deflate decompression failed for \(label).")
                }
            }
        }
        return output
    }

    private func resolveZipAssetsIntoManifest(
        _ manifest: [String: Any],
        entries: [String: Data]
    ) throws -> [String: Any] {
        var result = manifest

        func resolveOne(_ rawValue: Any, fieldPath: String) throws -> Any {
            guard let str = rawValue as? String else { return rawValue }
            if str.trimmingCharacters(in: .whitespaces).lowercased().hasPrefix("data:") {
                return str
            }
            let safeRel = try validateSafeRelativePath(str, allowManifest: false)
            let bytes: Data
            if let exact = entries[safeRel] {
                bytes = exact
            } else {
                let baseName = (safeRel as NSString).lastPathComponent
                if let fallback = entries[baseName] {
                    bytes = fallback
                } else {
                    throw CustomSkinError.invalidImage("Archive missing referenced image \"\(safeRel)\" at \(fieldPath).")
                }
            }
            let expectedFormat = safeRel.lowercased().hasSuffix(".webp") ? "webp" : "png"
            let format = try inspectImageBytes(bytes, expectedFormat: expectedFormat, path: fieldPath)
            let mime = format == "webp" ? "image/webp" : "image/png"
            return "data:\(mime);base64,\(bytes.base64EncodedString())"
        }

        if var parts = result["parts"] as? [String: Any] {
            for pk in ["core", "tail", "earLeft", "earRight"] {
                if let val = parts[pk], !(val is NSNull) {
                    parts[pk] = try resolveOne(val, fieldPath: "$.parts.\(pk)")
                }
            }
            result["parts"] = parts
        }

        if var frisbee = result["frisbee"] as? [String: Any],
           var poses = frisbee["poses"] as? [String: Any] {
            for (fk, val) in poses {
                poses[fk] = try resolveOne(val, fieldPath: "$.frisbee.poses.\(fk)")
            }
            frisbee["poses"] = poses
            result["frisbee"] = frisbee
        }

        return result
    }

    // MARK: - Low-Level Security & Binary Image Validators

    private func parseSafeJSONObject(_ data: Data) throws -> [String: Any] {
        guard let rawText = String(data: data, encoding: .utf8) else {
            throw CustomSkinError.invalidJSON("File is not valid UTF-8.")
        }
        if rawText.contains("\0") {
            throw CustomSkinError.forbiddenContent("Null byte in JSON.")
        }
        let parsed: Any
        do {
            parsed = try JSONSerialization.jsonObject(with: data, options: [])
        } catch {
            throw CustomSkinError.invalidJSON(error.localizedDescription)
        }
        guard let dict = parsed as? [String: Any] else {
            throw CustomSkinError.invalidJSON("Top-level JSON must be an object.")
        }
        return dict
    }

    private func serializeCanonicalJSON(_ obj: [String: Any]) throws -> Data {
        do {
            return try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys, .withoutEscapingSlashes])
        } catch {
            throw CustomSkinError.storageFailure("Failed to serialize normalized JSON: \(error.localizedDescription)")
        }
    }

    private func detectPackKind(_ obj: [String: Any]) throws -> CustomPackKind {
        if let packType = obj["packType"] as? String {
            if packType == "keyboard-theme" { return .keyboardTheme }
            if packType == "skin" { return .skin }
            throw CustomSkinError.invalidPackType(packType)
        }
        if obj["keycaps"] != nil && obj["case"] != nil && obj["plate"] != nil {
            return .keyboardTheme
        }
        if obj["parts"] != nil || obj["anchors"] != nil || obj["placements"] != nil || obj["neckWarp"] != nil {
            return .skin
        }
        throw CustomSkinError.invalidPackType("unknown")
    }

    private func scanSecurityTree(
        _ node: Any,
        path: String,
        depth: Int,
        allowImagePredicate: (String) -> Bool
    ) throws {
        if depth > Limits.maxDepth {
            throw CustomSkinError.forbiddenContent("Object nesting exceeds max depth at \(path).")
        }
        if let str = node as? String {
            if str.contains("\0") {
                throw CustomSkinError.forbiddenContent("Null byte at \(path).")
            }
            let trimmedLower = str.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            if trimmedLower.hasPrefix("data:") {
                guard allowImagePredicate(path) else {
                    throw CustomSkinError.forbiddenContent("data: URI is only allowed on image part fields (\(path)).")
                }
                guard Self.matches(Self.dataImageRegex, str) else {
                    throw CustomSkinError.forbiddenContent("Unsafe data: URI at \(path).")
                }
                return
            }
            let range = NSRange(str.startIndex..<str.endIndex, in: str)
            for rule in Self.forbiddenPatterns {
                if rule.regex.firstMatch(in: str, options: [], range: range) != nil {
                    throw CustomSkinError.forbiddenContent("\(rule.label) at \(path)")
                }
            }
            return
        }
        if let arr = node as? [Any] {
            for (idx, item) in arr.enumerated() {
                try scanSecurityTree(item, path: "\(path)[\(idx)]", depth: depth + 1, allowImagePredicate: allowImagePredicate)
            }
            return
        }
        if let dict = node as? [String: Any] {
            for (key, value) in dict {
                if Self.poisonKeys.contains(key) {
                    throw CustomSkinError.forbiddenContent("Forbidden key \"\(key)\" at \(path).")
                }
                try scanSecurityTree(value, path: "\(path).\(key)", depth: depth + 1, allowImagePredicate: allowImagePredicate)
            }
        }
    }

    private func validateSafeRelativePath(_ relPath: String, allowManifest: Bool) throws -> String {
        if relPath.isEmpty || relPath.count > 240 {
            throw CustomSkinError.pathTraversal(relPath)
        }
        if relPath.contains("\0") || relPath.contains("\\") {
            throw CustomSkinError.pathTraversal(relPath)
        }
        if relPath.hasPrefix("/") || relPath.hasPrefix("~") {
            throw CustomSkinError.pathTraversal(relPath)
        }
        if relPath.count >= 2 {
            let second = relPath[relPath.index(after: relPath.startIndex)]
            if second == ":" && relPath.first?.isLetter == true {
                throw CustomSkinError.pathTraversal(relPath)
            }
        }
        if relPath.contains("://") {
            throw CustomSkinError.forbiddenContent("URI scheme in path: \(relPath)")
        }
        let segments = relPath.split(separator: "/", omittingEmptySubsequences: false)
        for seg in segments {
            if seg.isEmpty || seg == "." || seg == ".." {
                throw CustomSkinError.pathTraversal(relPath)
            }
        }
        let lower = relPath.lowercased()
        if !allowManifest && !lower.hasSuffix(".png") && !lower.hasSuffix(".webp") {
            throw CustomSkinError.invalidImage("Only .png and .webp files are allowed: \(relPath)")
        }
        return segments.map(String.init).joined(separator: "/")
    }

    private func validateInlineImageDataURI(_ rawValue: Any, path: String) throws -> Int {
        guard let uri = rawValue as? String, !uri.isEmpty else {
            throw CustomSkinError.invalidImage("Missing inline base64 image URI at \(path).")
        }
        let fullRange = NSRange(uri.startIndex..<uri.endIndex, in: uri)
        guard let match = Self.dataImageRegex.firstMatch(in: uri, options: [], range: fullRange),
              match.numberOfRanges == 3,
              let fmtRange = Range(match.range(at: 1), in: uri),
              let b64Range = Range(match.range(at: 2), in: uri) else {
            if uri.contains("..") || uri.hasPrefix("/") || uri.contains("\\") {
                throw CustomSkinError.pathTraversal(uri)
            }
            if uri.lowercased().hasPrefix("http://") || uri.lowercased().hasPrefix("https://") {
                throw CustomSkinError.forbiddenContent("External image URL at \(path)")
            }
            throw CustomSkinError.invalidImage("Expected base64 PNG/WebP data URI at \(path).")
        }

        let format = String(uri[fmtRange]).lowercased()
        let b64 = String(uri[b64Range])
        guard let bytes = Data(base64Encoded: b64, options: [.ignoreUnknownCharacters]), !bytes.isEmpty else {
            throw CustomSkinError.invalidImage("Malformed base64 image payload at \(path).")
        }
        _ = try inspectImageBytes(bytes, expectedFormat: format, path: path)
        return bytes.count
    }

    private func inspectImageBytes(_ data: Data, expectedFormat: String?, path: String) throws -> String {
        if data.isEmpty {
            throw CustomSkinError.invalidImage("Empty image at \(path).")
        }
        if data.count > Limits.maxImageBytes {
            throw CustomSkinError.imageTooLarge(path)
        }

        // PNG magic: 89 50 4E 47 0D 0A 1A 0A
        if data.count >= 33,
           data[0] == 0x89, data[1] == 0x50, data[2] == 0x4E, data[3] == 0x47,
           data[4] == 0x0D, data[5] == 0x0A, data[6] == 0x1A, data[7] == 0x0A {
            if let expected = expectedFormat, expected != "png" {
                throw CustomSkinError.invalidImage("Format mismatch at \(path): expected \(expected), got png.")
            }
            let ihdrLen = readU32BE(data, at: 8)
            let ihdrType = ascii(data, at: 12, count: 4)
            guard ihdrLen == 13, ihdrType == "IHDR" else {
                throw CustomSkinError.invalidImage("Missing valid PNG IHDR chunk at \(path).")
            }
            let width = Int(readU32BE(data, at: 16))
            let height = Int(readU32BE(data, at: 20))
            let bitDepth = data[24]
            let colorType = data[25]
            let comp = data[26]
            let filt = data[27]
            let interlace = data[28]

            let validColorType = [0, 2, 3, 4, 6].contains(Int(colorType))
            let validBitDepth = [1, 2, 4, 8, 16].contains(Int(bitDepth))
            guard validColorType, validBitDepth, comp == 0, filt == 0, interlace <= 1 else {
                throw CustomSkinError.invalidImage("Invalid PNG IHDR parameters at \(path).")
            }
            if width < 1 || height < 1 || width > Limits.maxImageDimension || height > Limits.maxImageDimension {
                throw CustomSkinError.imageDimensionsExceeded("\(path) (\(width)x\(height))")
            }

            var offset = 8
            var hasTRNS = false
            var hasIDAT = false
            var hasIEND = false
            while offset + 12 <= data.count {
                let cLen = Int(readU32BE(data, at: offset))
                let cType = ascii(data, at: offset + 4, count: 4)
                let next = offset + 12 + cLen
                if cLen < 0 || next > data.count {
                    throw CustomSkinError.invalidImage("Truncated PNG chunk at \(path).")
                }
                if cType == "tRNS" { hasTRNS = true }
                if cType == "IDAT" { hasIDAT = true }
                if cType == "IEND" {
                    hasIEND = true
                    break
                }
                offset = next
            }
            guard hasIDAT, hasIEND else {
                throw CustomSkinError.invalidImage("PNG missing IDAT or IEND chunk at \(path).")
            }
            if colorType != 4 && colorType != 6 && !hasTRNS {
                throw CustomSkinError.missingAlphaChannel(path)
            }
            return "png"
        }

        // WebP magic: RIFF....WEBP
        if data.count >= 20, ascii(data, at: 0, count: 4) == "RIFF", ascii(data, at: 8, count: 4) == "WEBP" {
            if let expected = expectedFormat, expected != "webp" {
                throw CustomSkinError.invalidImage("Format mismatch at \(path): expected \(expected), got webp.")
            }
            let chunk = ascii(data, at: 12, count: 4)
            let width: Int
            let height: Int
            let hasAlpha: Bool

            if chunk == "VP8X" {
                guard data.count >= 30 else {
                    throw CustomSkinError.invalidImage("Truncated WebP VP8X header at \(path).")
                }
                hasAlpha = (data[20] & 0x10) != 0
                width = 1 + (Int(data[24]) | (Int(data[25]) << 8) | (Int(data[26]) << 16))
                height = 1 + (Int(data[27]) | (Int(data[28]) << 8) | (Int(data[29]) << 16))
            } else if chunk == "VP8L" {
                guard data.count >= 25, data[20] == 0x2F else {
                    throw CustomSkinError.invalidImage("Invalid WebP VP8L header at \(path).")
                }
                width = 1 + (Int(data[21]) | ((Int(data[22]) & 0x3F) << 8))
                height = 1 + (((Int(data[22]) & 0xC0) >> 6) | (Int(data[23]) << 2) | ((Int(data[24]) & 0x0F) << 10))
                hasAlpha = true
            } else if chunk == "VP8 " {
                throw CustomSkinError.missingAlphaChannel(path)
            } else {
                throw CustomSkinError.invalidImage("Unsupported WebP chunk at \(path).")
            }

            if width < 1 || height < 1 || width > Limits.maxImageDimension || height > Limits.maxImageDimension {
                throw CustomSkinError.imageDimensionsExceeded("\(path) (\(width)x\(height))")
            }
            if !hasAlpha {
                throw CustomSkinError.missingAlphaChannel(path)
            }
            return "webp"
        }

        throw CustomSkinError.invalidImage("Invalid or spoofed image magic bytes at \(path).")
    }

    // MARK: - Primitive Validators

    private static func matches(_ regex: NSRegularExpression, _ value: String) -> Bool {
        let range = NSRange(value.startIndex..<value.endIndex, in: value)
        return regex.firstMatch(in: value, options: [], range: range) != nil
    }

    public static func matchesID(_ value: String) -> Bool {
        matches(idRegex, value)
    }

    public static func isStrictColor(_ value: String) -> Bool {
        guard value.count <= 48 else { return false }
        if matches(hexColorRegex, value) { return true }
        let range = NSRange(value.startIndex..<value.endIndex, in: value)
        guard let m = rgbaColorRegex.firstMatch(in: value, options: [], range: range),
              m.numberOfRanges == 5,
              let rRange = Range(m.range(at: 1), in: value),
              let gRange = Range(m.range(at: 2), in: value),
              let bRange = Range(m.range(at: 3), in: value),
              let aRange = Range(m.range(at: 4), in: value),
              let r = Int(value[rRange]),
              let g = Int(value[gRange]),
              let b = Int(value[bRange]),
              let a = Double(value[aRange]) else {
            return false
        }
        return (0...255).contains(r) && (0...255).contains(g) && (0...255).contains(b) && a.isFinite && a >= 0.0 && a <= 1.0
    }

    private func validateColorField(_ raw: Any?, path: String, nullable: Bool) throws {
        if raw is NSNull && nullable { return }
        guard let str = raw as? String, Self.isStrictColor(str) else {
            throw CustomSkinError.invalidColor(path)
        }
    }

    private func validateColorOrGradient(_ raw: Any?, path: String) throws {
        if let str = raw as? String {
            try validateColorField(str, path: path, nullable: false)
            return
        }
        if let arr = raw as? [Any], arr.count >= 2 && arr.count <= 5 {
            for (i, item) in arr.enumerated() {
                try validateColorField(item, path: "\(path)[\(i)]", nullable: false)
            }
            return
        }
        throw CustomSkinError.invalidColor(path)
    }

    @discardableResult
    private func validateNum(_ raw: Any?, min: Double, max: Double, path: String) throws -> Double {
        guard let val = doubleValue(raw), val.isFinite, val >= min, val <= max else {
            throw CustomSkinError.outOfRange(path)
        }
        return val
    }

    private func validatePoint(
        _ raw: Any?,
        xMin: Double,
        xMax: Double,
        yMin: Double,
        yMax: Double,
        path: String,
        nullable: Bool
    ) throws {
        if (raw == nil || raw is NSNull) && nullable { return }
        guard let pt = raw as? [String: Any] else {
            throw CustomSkinError.missingRequiredField(path)
        }
        try validateNum(pt["x"], min: xMin, max: xMax, path: "\(path).x")
        try validateNum(pt["y"], min: yMin, max: yMax, path: "\(path).y")
    }

    private func validateEye(_ raw: Any?, path: String) throws {
        guard let eye = raw as? [String: Any] else {
            throw CustomSkinError.missingRequiredField(path)
        }
        try validateNum(eye["cx"], min: 0, max: Limits.canvasSize, path: "\(path).cx")
        try validateNum(eye["cy"], min: 0, max: Limits.canvasSize, path: "\(path).cy")
        try validateNum(eye["rx"], min: 1, max: 60, path: "\(path).rx")
        try validateNum(eye["ry"], min: 1, max: 60, path: "\(path).ry")
        if let pr = eye["pupilR"] { try validateNum(pr, min: 0.5, max: 40, path: "\(path).pupilR") }
        if let ix = eye["irisScaleX"] { try validateNum(ix, min: 0.2, max: 2.5, path: "\(path).irisScaleX") }
        if let iy = eye["irisScaleY"] { try validateNum(iy, min: 0.2, max: 2.5, path: "\(path).irisScaleY") }
        if let tilt = eye["tiltDeg"] { try validateNum(tilt, min: -60, max: 60, path: "\(path).tiltDeg") }
    }

    private func validatePlacement(_ raw: Any?, path: String, nullable: Bool) throws {
        if (raw == nil || raw is NSNull) && nullable { return }
        guard let pl = raw as? [String: Any] else {
            throw CustomSkinError.missingRequiredField(path)
        }
        try validateNum(pl["x"], min: -200, max: 600, path: "\(path).x")
        try validateNum(pl["y"], min: -200, max: 600, path: "\(path).y")
        try validateNum(pl["w"], min: 1, max: 500, path: "\(path).w")
        try validateNum(pl["h"], min: 1, max: 500, path: "\(path).h")
        try validateNum(pl["cx"], min: -200, max: 600, path: "\(path).cx")
        try validateNum(pl["cy"], min: -200, max: 600, path: "\(path).cy")
        if let rot = pl["rotDeg"] { try validateNum(rot, min: -180, max: 180, path: "\(path).rotDeg") }
    }

    private func validateAndSanitizeDiyZones(_ raw: Any, path: String) throws -> [String: Any] {
        guard let diy = raw as? [String: Any] else {
            throw CustomSkinError.missingRequiredField(path)
        }
        var out: [String: Any] = [:]

        if let en = diy["enabled"] {
            guard let b = boolValue(en) else { throw CustomSkinError.missingRequiredField("\(path).enabled") }
            out["enabled"] = b
        } else {
            out["enabled"] = true
        }

        if let baked = diy["furZonesBaked"] {
            guard let b = boolValue(baked) else { throw CustomSkinError.missingRequiredField("\(path).furZonesBaked") }
            out["furZonesBaked"] = b
        } else {
            out["furZonesBaked"] = false
        }

        if let muzVal = diy["muzzle"], !(muzVal is NSNull) {
            guard let mz = muzVal as? [String: Any] else {
                throw CustomSkinError.missingRequiredField("\(path).muzzle")
            }
            var mOut: [String: Any] = [:]
            if let stVal = mz["style"] {
                guard let st = stVal as? String, Self.validDiyMuzzleStyles.contains(st) else {
                    throw CustomSkinError.missingRequiredField("\(path).muzzle.style")
                }
                mOut["style"] = st
            } else {
                mOut["style"] = "none"
            }
            if let col = mz["color"] {
                try validateColorField(col, path: "\(path).muzzle.color", nullable: false)
                mOut["color"] = col
            }
            if let bCol = mz["bridgeColor"] {
                try validateColorField(bCol, path: "\(path).muzzle.bridgeColor", nullable: true)
                mOut["bridgeColor"] = bCol
            }
            if let op = mz["opacity"] { mOut["opacity"] = try validateNum(op, min: 0, max: 1, path: "\(path).muzzle.opacity") }
            if let rx = mz["rx"] { mOut["rx"] = try validateNum(rx, min: 2, max: 160, path: "\(path).muzzle.rx") }
            if let ry = mz["ry"] { mOut["ry"] = try validateNum(ry, min: 2, max: 160, path: "\(path).muzzle.ry") }
            if let ox = mz["offsetX"] { mOut["offsetX"] = try validateNum(ox, min: -160, max: 160, path: "\(path).muzzle.offsetX") }
            if let oy = mz["offsetY"] { mOut["offsetY"] = try validateNum(oy, min: -160, max: 160, path: "\(path).muzzle.offsetY") }
            if let ft = mz["feather"] { mOut["feather"] = try validateNum(ft, min: 0, max: 1, path: "\(path).muzzle.feather") }
            if let px = mz["parallax"] { mOut["parallax"] = try validateNum(px, min: 0, max: 3, path: "\(path).muzzle.parallax") }
            if let slc = mz["syncLipCover"] {
                guard let b = boolValue(slc) else { throw CustomSkinError.missingRequiredField("\(path).muzzle.syncLipCover") }
                mOut["syncLipCover"] = b
            }
            out["muzzle"] = mOut
        }

        if let brVal = diy["brows"], !(brVal is NSNull) {
            guard let br = brVal as? [String: Any] else {
                throw CustomSkinError.missingRequiredField("\(path).brows")
            }
            var bOut: [String: Any] = [:]
            if let stVal = br["style"] {
                guard let st = stVal as? String, Self.validDiyBrowStyles.contains(st) else {
                    throw CustomSkinError.missingRequiredField("\(path).brows.style")
                }
                bOut["style"] = st
            } else {
                bOut["style"] = "none"
            }
            if let col = br["color"] {
                try validateColorField(col, path: "\(path).brows.color", nullable: false)
                bOut["color"] = col
            }
            if let sz = br["size"] { bOut["size"] = try validateNum(sz, min: 0.2, max: 4.0, path: "\(path).brows.size") }
            if let ox = br["offsetX"] { bOut["offsetX"] = try validateNum(ox, min: -120, max: 120, path: "\(path).brows.offsetX") }
            if let oy = br["offsetY"] { bOut["offsetY"] = try validateNum(oy, min: -120, max: 120, path: "\(path).brows.offsetY") }
            if let op = br["opacity"] { bOut["opacity"] = try validateNum(op, min: 0, max: 1, path: "\(path).brows.opacity") }
            out["brows"] = bOut
        }

        if let ckVal = diy["cheeks"], !(ckVal is NSNull) {
            guard let ck = ckVal as? [String: Any] else {
                throw CustomSkinError.missingRequiredField("\(path).cheeks")
            }
            var cOut: [String: Any] = [:]
            if let stVal = ck["style"] {
                guard let st = stVal as? String, Self.validDiyCheekStyles.contains(st) else {
                    throw CustomSkinError.missingRequiredField("\(path).cheeks.style")
                }
                cOut["style"] = st
            } else {
                cOut["style"] = "none"
            }
            if let col = ck["color"] {
                try validateColorField(col, path: "\(path).cheeks.color", nullable: false)
                cOut["color"] = col
            }
            if let sz = ck["size"] { cOut["size"] = try validateNum(sz, min: 0.2, max: 4.0, path: "\(path).cheeks.size") }
            if let ox = ck["offsetX"] { cOut["offsetX"] = try validateNum(ox, min: -120, max: 120, path: "\(path).cheeks.offsetX") }
            if let oy = ck["offsetY"] { cOut["offsetY"] = try validateNum(oy, min: -120, max: 120, path: "\(path).cheeks.offsetY") }
            if let op = ck["opacity"] { cOut["opacity"] = try validateNum(op, min: 0, max: 1, path: "\(path).cheeks.opacity") }
            out["cheeks"] = cOut
        }

        if let eyVal = diy["eyes"], !(eyVal is NSNull) {
            guard let ey = eyVal as? [String: Any] else {
                throw CustomSkinError.missingRequiredField("\(path).eyes")
            }
            var eOut: [String: Any] = [:]
            if let lc = ey["leftColor"] {
                try validateColorField(lc, path: "\(path).eyes.leftColor", nullable: true)
                eOut["leftColor"] = lc
            }
            if let rc = ey["rightColor"] {
                try validateColorField(rc, path: "\(path).eyes.rightColor", nullable: true)
                eOut["rightColor"] = rc
            }
            out["eyes"] = eOut
        }

        if let psVal = diy["pawSocks"], !(psVal is NSNull) {
            guard let ps = psVal as? [String: Any] else {
                throw CustomSkinError.missingRequiredField("\(path).pawSocks")
            }
            var pOut: [String: Any] = [:]
            if let en = ps["enabled"] {
                guard let b = boolValue(en) else { throw CustomSkinError.missingRequiredField("\(path).pawSocks.enabled") }
                pOut["enabled"] = b
            }
            if let col = ps["color"] {
                try validateColorField(col, path: "\(path).pawSocks.color", nullable: false)
                pOut["color"] = col
            }
            if let ln = ps["length"] { pOut["length"] = try validateNum(ln, min: 0, max: 1, path: "\(path).pawSocks.length") }
            out["pawSocks"] = pOut
        }

        if let fzVal = diy["furZones"], !(fzVal is NSNull) {
            guard let fzMap = fzVal as? [String: Any] else {
                throw CustomSkinError.missingRequiredField("\(path).furZones")
            }
            var fMapOut: [String: Any] = [:]
            for (fk, entryVal) in fzMap {
                let fPath = "\(path).furZones.\(fk)"
                guard Self.validDiyFurZones.contains(fk),
                      let entry = entryVal as? [String: Any] else {
                    throw CustomSkinError.missingRequiredField(fPath)
                }
                var zOut: [String: Any] = [:]
                if let en = entry["enabled"] {
                    guard let b = boolValue(en) else { throw CustomSkinError.missingRequiredField("\(fPath).enabled") }
                    zOut["enabled"] = b
                }
                if let col = entry["color"] {
                    try validateColorField(col, path: "\(fPath).color", nullable: false)
                    zOut["color"] = col
                }
                if let st = entry["strength"] {
                    zOut["strength"] = try validateNum(st, min: 0, max: 1, path: "\(fPath).strength")
                }
                if fk == "backSaddle", let dp = entry["depth"] {
                    zOut["depth"] = try validateNum(dp, min: 0, max: 1, path: "\(fPath).depth")
                }
                if fk == "tailTip", let rt = entry["ratio"] {
                    zOut["ratio"] = try validateNum(rt, min: 0, max: 1, path: "\(fPath).ratio")
                }
                fMapOut[fk] = zOut
            }
            out["furZones"] = fMapOut
        }

        return out
    }

    private func doubleValue(_ raw: Any?) -> Double? {
        guard let num = raw as? NSNumber else { return nil }
        if CFGetTypeID(num) == CFBooleanGetTypeID() { return nil }
        return num.doubleValue
    }

    private func intValue(_ raw: Any?) -> Int? {
        guard let num = raw as? NSNumber else { return nil }
        if CFGetTypeID(num) == CFBooleanGetTypeID() { return nil }
        let d = num.doubleValue
        guard d.isFinite, floor(d) == d else { return nil }
        return num.intValue
    }

    private func boolValue(_ raw: Any?) -> Bool? {
        guard let num = raw as? NSNumber else { return nil }
        if CFGetTypeID(num) == CFBooleanGetTypeID() { return num.boolValue }
        return nil
    }

    private static func hasValidFrisbeePoses(_ obj: [String: Any]) -> Bool {
        guard let frisbee = obj["frisbee"] as? [String: Any],
              let poses = frisbee["poses"] as? [String: Any],
              poses["run_extend"] != nil else {
            return false
        }
        return true
    }

    private func readU16LE(_ data: Data, at offset: Int) -> UInt16 {
        UInt16(data[offset]) | (UInt16(data[offset + 1]) << 8)
    }

    private func readU32LE(_ data: Data, at offset: Int) -> UInt32 {
        UInt32(data[offset])
            | (UInt32(data[offset + 1]) << 8)
            | (UInt32(data[offset + 2]) << 16)
            | (UInt32(data[offset + 3]) << 24)
    }

    private func readU32BE(_ data: Data, at offset: Int) -> UInt32 {
        (UInt32(data[offset]) << 24)
            | (UInt32(data[offset + 1]) << 16)
            | (UInt32(data[offset + 2]) << 8)
            | UInt32(data[offset + 3])
    }

    private func ascii(_ data: Data, at offset: Int, count: Int) -> String {
        let sub = data.subdata(in: offset..<(offset + count))
        return String(data: sub, encoding: .ascii) ?? ""
    }
}
