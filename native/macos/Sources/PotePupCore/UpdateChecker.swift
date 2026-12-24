import Foundation
import CryptoKit

/// A downloadable asset attached to a GitHub Release.
public struct UpdateReleaseAsset: Equatable, Sendable {
    public let name: String
    public let downloadURL: URL
    /// Optional SHA-256 hex digest published directly by GitHub's `assets[].digest` (`sha256:...`).
    public let digestSHA256: String?
    public let size: Int?

    public init(name: String, downloadURL: URL, digestSHA256: String? = nil, size: Int? = nil) {
        self.name = name
        self.downloadURL = downloadURL
        self.digestSHA256 = digestSHA256
        self.size = size
    }

    public var isDMG: Bool {
        name.lowercased().hasSuffix(".dmg")
    }

    public var isZip: Bool {
        name.lowercased().hasSuffix(".zip")
    }
}

/// Parsed release metadata ready for update comparison, checksum verification, and download.
public struct UpdateReleaseInfo: Equatable, Sendable {
    public let tagName: String
    public let normalizedVersion: String
    public let releasePageURL: URL
    public let notes: String?
    public let asset: UpdateReleaseAsset?
    public let checksumsAssetURL: URL?
    public let expectedSHA256: String?
    public let downloadURLs: [URL]

    public init(
        tagName: String,
        normalizedVersion: String,
        releasePageURL: URL,
        notes: String? = nil,
        asset: UpdateReleaseAsset? = nil,
        checksumsAssetURL: URL? = nil,
        expectedSHA256: String? = nil,
        downloadURLs: [URL] = []
    ) {
        self.tagName = tagName
        self.normalizedVersion = normalizedVersion
        self.releasePageURL = releasePageURL
        self.notes = notes
        self.asset = asset
        self.checksumsAssetURL = checksumsAssetURL
        self.expectedSHA256 = expectedSHA256
        self.downloadURLs = downloadURLs
    }

    /// True only when both a downloadable asset URL and a valid 64-char SHA-256 checksum exist.
    public var canAutoInstall: Bool {
        guard let expectedSHA256, UpdateChecker.isValidSHA256Hex(expectedSHA256) else {
            return false
        }
        return !downloadURLs.isEmpty
    }

    public func withExpectedSHA256(_ sha256: String?) -> UpdateReleaseInfo {
        UpdateReleaseInfo(
            tagName: tagName,
            normalizedVersion: normalizedVersion,
            releasePageURL: releasePageURL,
            notes: notes,
            asset: asset,
            checksumsAssetURL: checksumsAssetURL,
            expectedSHA256: sha256,
            downloadURLs: downloadURLs
        )
    }
}

/// Configurable GitHub Releases endpoints and optional China mirror fallbacks.
public struct UpdateEndpointConfig: Equatable, Sendable {
    public let owner: String
    public let repo: String
    public let releaseAPIEndpoints: [URL]
    public let downloadMirrorPrefixes: [String]
    public let fallbackReleasePageURL: URL

    public init(
        owner: String,
        repo: String,
        releaseAPIEndpoints: [URL],
        downloadMirrorPrefixes: [String],
        fallbackReleasePageURL: URL
    ) {
        self.owner = owner
        self.repo = repo
        self.releaseAPIEndpoints = releaseAPIEndpoints
        self.downloadMirrorPrefixes = downloadMirrorPrefixes
        self.fallbackReleasePageURL = fallbackReleasePageURL
    }

    public static let `default` = UpdateEndpointConfig(
        owner: "chanke17",
        repo: "PotePup",
        releaseAPIEndpoints: [
            URL(string: "https://api.github.com/repos/chanke17/PotePup/releases/latest")!,
            URL(string: "https://gh-proxy.com/https://api.github.com/repos/chanke17/PotePup/releases/latest")!,
            URL(string: "https://mirror.ghproxy.com/https://api.github.com/repos/chanke17/PotePup/releases/latest")!
        ],
        downloadMirrorPrefixes: [
            "https://gh-proxy.com/",
            "https://mirror.ghproxy.com/"
        ],
        fallbackReleasePageURL: URL(string: "https://github.com/chanke17/PotePup/releases/latest")!
    )
}

/// Result of comparing the running app version with the latest release.
public enum UpdateCheckStatus: Equatable, Sendable {
    case upToDate(currentVersion: String, latestVersion: String)
    case updateAvailable(UpdateReleaseInfo)
}

/// Typed errors emitted during update metadata parsing, fetching, and verification.
public enum UpdateCheckerError: Error, Equatable, Sendable {
    case invalidResponse
    case invalidVersionTag(String)
    case noMatchingAsset
    case missingChecksum
    case checksumMismatch(expected: String, actual: String)
    case allEndpointsFailed
}

/// Controls when the post-update "What's New" window should be presented.
public enum WhatsNewPolicy {
    public static let lastSeenVersionKey = "PotePup.LastSeenVersion"
    public static let suppressAutoUpdatePromptKey = "PotePup.SuppressAutoUpdatePrompt"

    /// Determines whether to show "What's New" for `currentVersion` given the previously persisted `lastSeenVersion`.
    /// - When `lastSeenVersion` is nil/empty (fresh install), returns `showOnFirstLaunch` (default `false`).
    /// - Otherwise returns `true` only when `currentVersion` is strictly newer than `lastSeenVersion`.
    public static func shouldPresentWhatsNew(
        currentVersion: String,
        lastSeenVersion: String?,
        showOnFirstLaunch: Bool = false
    ) -> Bool {
        let trimmedCurrent = UpdateChecker.normalizeVersion(currentVersion)
        guard !trimmedCurrent.isEmpty else { return false }
        guard let rawLast = lastSeenVersion?.trimmingCharacters(in: .whitespacesAndNewlines),
              !rawLast.isEmpty else {
            return showOnFirstLaunch
        }
        return UpdateChecker.isNewer(trimmedCurrent, than: rawLast)
    }

    public static func lastSeenVersion(defaults: UserDefaults = .standard) -> String? {
        defaults.string(forKey: lastSeenVersionKey)
    }

    public static func markVersionSeen(_ version: String, defaults: UserDefaults = .standard) {
        let normalized = UpdateChecker.normalizeVersion(version)
        guard !normalized.isEmpty else { return }
        defaults.set(normalized, forKey: lastSeenVersionKey)
    }

    public static func isAutoUpdatePromptSuppressed(defaults: UserDefaults = .standard) -> Bool {
        defaults.bool(forKey: suppressAutoUpdatePromptKey)
    }

    public static func setAutoUpdatePromptSuppressed(_ suppressed: Bool, defaults: UserDefaults = .standard) {
        defaults.set(suppressed, forKey: suppressAutoUpdatePromptKey)
    }
}

/// Pure-Swift update checker: SemVer comparison, GitHub Releases JSON parsing,
/// macOS asset matching, `SHA256SUMS.txt` parsing, SHA-256 validation, and mirror fallback.
public enum UpdateChecker {
    private static let safeTagPattern = #"^[vV]?[0-9]+(\.[0-9]+){1,3}(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$"#
    private static let sha256Pattern = #"^[0-9a-f]{64}$"#

    // MARK: - SemVer & Tag Validation

    /// Validates that a version tag is safe for display and URL paths (no traversal, spaces, or control chars).
    public static func isSafeVersionTag(_ tag: String) -> Bool {
        let trimmed = tag.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed.count <= 32 else { return false }
        return trimmed.range(of: safeTagPattern, options: .regularExpression) != nil
    }

    /// Strips any leading `v`/`V` prefix and surrounding whitespace.
    public static func normalizeVersion(_ raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.hasPrefix("v") || trimmed.hasPrefix("V") {
            return String(trimmed.dropFirst())
        }
        return trimmed
    }

    /// SemVer comparator supporting numeric core (`1.2.3`) and optional pre-release identifiers (`1.2.3-beta.2`).
    /// Reuses numeric core ordering consistent with `AppVersionComparator` while honoring SemVer pre-release precedence.
    public static func isNewer(_ candidate: String, than current: String) -> Bool {
        let lhs = parseSemVer(candidate)
        let rhs = parseSemVer(current)

        // Compare numeric core components first.
        let count = max(lhs.core.count, rhs.core.count)
        for i in 0..<count {
            let a = i < lhs.core.count ? lhs.core[i] : 0
            let b = i < rhs.core.count ? rhs.core[i] : 0
            if a != b {
                return a > b
            }
        }

        // Core versions are equal; stable release > pre-release.
        switch (lhs.prerelease, rhs.prerelease) {
        case (nil, nil):
            return false
        case (nil, .some):
            return true
        case (.some, nil):
            return false
        case (.some(let lParts), .some(let rParts)):
            let limit = min(lParts.count, rParts.count)
            for i in 0..<limit {
                if lParts[i] == rParts[i] { continue }
                if let ln = Int(lParts[i]), let rn = Int(rParts[i]) {
                    return ln > rn
                }
                if Int(lParts[i]) != nil { return false } // numeric < non-numeric per SemVer 2.0
                if Int(rParts[i]) != nil { return true }
                return lParts[i] > rParts[i]
            }
            return lParts.count > rParts.count
        }
    }

    private struct ParsedSemVer {
        let core: [Int]
        let prerelease: [String]?
    }

    private static func parseSemVer(_ raw: String) -> ParsedSemVer {
        let normalized = normalizeVersion(raw)
        // Strip build metadata (+...) if present.
        let noBuild = normalized.split(separator: "+", maxSplits: 1).first.map(String.init) ?? normalized
        let parts = noBuild.split(separator: "-", maxSplits: 1)
        let coreStr = parts.first.map(String.init) ?? ""
        let core = coreStr.split(separator: ".").map { Int($0) ?? 0 }
        let prerelease: [String]? = parts.count > 1
            ? parts[1].split(separator: ".").map(String.init)
            : nil
        return ParsedSemVer(core: core, prerelease: prerelease)
    }

    // MARK: - SHA-256 Utilities

    public static func isValidSHA256Hex(_ hex: String) -> Bool {
        let normalized = hex.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return normalized.range(of: sha256Pattern, options: .regularExpression) != nil
    }

    public static func sha256Hex(of data: Data) -> String {
        let digest = SHA256.hash(data: data)
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    /// Returns true iff `expectedHex` is a valid 64-character hex digest and matches `SHA256(data)`.
    public static func verifySHA256(of data: Data, expected expectedHex: String) -> Bool {
        let normalized = expectedHex.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard isValidSHA256Hex(normalized) else { return false }
        return sha256Hex(of: data) == normalized
    }

    /// Parses standard `shasum -a 256` / `sha256sum` text (`<64-hex>  <filename>` or `<64-hex> *<filename>`).
    /// Keys are stored by both exact filename and basename for resilient lookup.
    public static func parseSHA256Sums(_ text: String) -> [String: String] {
        var result: [String: String] = [:]
        for rawLine in text.components(separatedBy: .newlines) {
            let line = rawLine.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !line.isEmpty, !line.hasPrefix("#") else { continue }
            let tokens = line.split(maxSplits: 1, omittingEmptySubsequences: true, whereSeparator: { $0.isWhitespace })
            guard tokens.count == 2 else { continue }
            let hash = String(tokens[0]).lowercased()
            guard isValidSHA256Hex(hash) else { continue }
            var filename = String(tokens[1]).trimmingCharacters(in: .whitespacesAndNewlines)
            if filename.hasPrefix("*") {
                filename.removeFirst()
            }
            guard !filename.isEmpty else { continue }
            result[filename] = hash
            let base = (filename as NSString).lastPathComponent
            if !base.isEmpty {
                result[base] = hash
            }
        }
        return result
    }

    // MARK: - Asset Matching & Mirror Candidates

    /// Selects the preferred macOS release asset (`.dmg` preferred over `.zip`, ignoring Windows/Linux/checksums).
    public static func matchMacOSAsset(in assets: [UpdateReleaseAsset]) -> UpdateReleaseAsset? {
        func isMacAsset(_ asset: UpdateReleaseAsset) -> Bool {
            let lower = asset.name.lowercased()
            if lower.contains("sha256") || lower.hasSuffix(".txt") || lower.hasSuffix(".sig") {
                return false
            }
            if lower.contains("windows") || lower.contains("linux") || lower.hasSuffix(".exe") || lower.hasSuffix(".deb") {
                return false
            }
            return lower.hasSuffix(".dmg") || (lower.contains("macos") && lower.hasSuffix(".zip"))
        }

        let candidates = assets.filter(isMacAsset)
        if let macDMG = candidates.first(where: { $0.name.lowercased().contains("macos") && $0.isDMG }) {
            return macDMG
        }
        if let anyDMG = candidates.first(where: { $0.isDMG }) {
            return anyDMG
        }
        return candidates.first(where: { $0.isZip })
    }

    /// Finds the `SHA256SUMS.txt` asset (case-insensitive) if attached to the release.
    public static func matchChecksumsAsset(in assets: [UpdateReleaseAsset]) -> UpdateReleaseAsset? {
        assets.first { asset in
            let lower = asset.name.lowercased()
            return lower == "sha256sums.txt" || lower == "sha256sums" || lower.hasSuffix("sha256sums.txt")
        }
    }

    /// Builds ordered download URL candidates: primary GitHub URL first, followed by configured mirror prefixes.
    public static func buildDownloadCandidates(primaryURL: URL, mirrorPrefixes: [String]) -> [URL] {
        var urls: [URL] = [primaryURL]
        guard primaryURL.scheme?.lowercased() == "https",
              let host = primaryURL.host?.lowercased(),
              host == "github.com" || host == "objects.githubusercontent.com" || host == "release-assets.githubusercontent.com" else {
            return urls
        }
        for rawPrefix in mirrorPrefixes {
            let prefix = rawPrefix.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !prefix.isEmpty else { continue }
            let joined = prefix.hasSuffix("/") ? (prefix + primaryURL.absoluteString) : (prefix + "/" + primaryURL.absoluteString)
            if let mirrorURL = URL(string: joined), !urls.contains(mirrorURL) {
                urls.append(mirrorURL)
            }
        }
        return urls
    }

    // MARK: - GitHub Releases JSON Parsing

    public static func parseGitHubReleaseJSON(
        _ data: Data,
        config: UpdateEndpointConfig = .default,
        checksumsText: String? = nil
    ) throws -> UpdateReleaseInfo {
        guard let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let rawTag = root["tag_name"] as? String else {
            throw UpdateCheckerError.invalidResponse
        }
        let tag = rawTag.trimmingCharacters(in: .whitespacesAndNewlines)
        guard isSafeVersionTag(tag) else {
            throw UpdateCheckerError.invalidVersionTag(tag)
        }

        let pageURL: URL
        if let htmlStr = root["html_url"] as? String,
           let parsed = URL(string: htmlStr),
           parsed.scheme?.lowercased() == "https" {
            pageURL = parsed
        } else {
            pageURL = URL(string: "https://github.com/\(config.owner)/\(config.repo)/releases/tag/\(tag)")
                ?? config.fallbackReleasePageURL
        }

        var parsedAssets: [UpdateReleaseAsset] = []
        if let rawAssets = root["assets"] as? [[String: Any]] {
            for item in rawAssets {
                guard let name = item["name"] as? String,
                      let urlStr = item["browser_download_url"] as? String,
                      let url = URL(string: urlStr),
                      url.scheme?.lowercased() == "https" else {
                    continue
                }
                var digestSHA: String?
                if let rawDigest = (item["digest"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(),
                   rawDigest.hasPrefix("sha256:") {
                    let hex = String(rawDigest.dropFirst("sha256:".count))
                    if isValidSHA256Hex(hex) {
                        digestSHA = hex
                    }
                }
                let size = item["size"] as? Int
                parsedAssets.append(UpdateReleaseAsset(name: name, downloadURL: url, digestSHA256: digestSHA, size: size))
            }
        }

        let macAsset = matchMacOSAsset(in: parsedAssets)
        let checksumsAsset = matchChecksumsAsset(in: parsedAssets)

        var expectedSHA = macAsset?.digestSHA256
        if expectedSHA == nil, let macAsset, let checksumsText {
            let map = parseSHA256Sums(checksumsText)
            expectedSHA = map[macAsset.name]
        }

        let downloadURLs: [URL]
        if let macAsset {
            downloadURLs = buildDownloadCandidates(
                primaryURL: macAsset.downloadURL,
                mirrorPrefixes: config.downloadMirrorPrefixes
            )
        } else {
            downloadURLs = []
        }

        let notes = clampReleaseNotes(root["body"] as? String)
        return UpdateReleaseInfo(
            tagName: tag,
            normalizedVersion: normalizeVersion(tag),
            releasePageURL: pageURL,
            notes: notes,
            asset: macAsset,
            checksumsAssetURL: checksumsAsset?.downloadURL,
            expectedSHA256: expectedSHA,
            downloadURLs: downloadURLs
        )
    }

    /// Fetches the latest GitHub Release trying primary API endpoint first and falling back to mirrors.
    /// When the matched asset lacks an inline GitHub `digest`, fetches `SHA256SUMS.txt` (also with mirror fallback).
    public static func fetchLatestRelease(
        config: UpdateEndpointConfig = .default,
        fetchData: @escaping (URL) async throws -> Data
    ) async throws -> UpdateReleaseInfo {
        var parsedRelease: UpdateReleaseInfo?
        for endpoint in config.releaseAPIEndpoints {
            do {
                let data = try await fetchData(endpoint)
                let release = try parseGitHubReleaseJSON(data, config: config)
                parsedRelease = release
                break
            } catch {
                continue
            }
        }
        guard var release = parsedRelease else {
            throw UpdateCheckerError.allEndpointsFailed
        }

        if release.expectedSHA256 == nil,
           let asset = release.asset,
           let checksumsURL = release.checksumsAssetURL {
            let checksumCandidates = buildDownloadCandidates(
                primaryURL: checksumsURL,
                mirrorPrefixes: config.downloadMirrorPrefixes
            )
            for candidateURL in checksumCandidates {
                if let sumsData = try? await fetchData(candidateURL),
                   let sumsText = String(data: sumsData, encoding: .utf8) {
                    let map = parseSHA256Sums(sumsText)
                    if let sha = map[asset.name], isValidSHA256Hex(sha) {
                        release = release.withExpectedSHA256(sha)
                        break
                    }
                }
            }
        }

        return release
    }

    public static func evaluateUpdate(currentVersion: String, release: UpdateReleaseInfo) -> UpdateCheckStatus {
        if isNewer(release.normalizedVersion, than: currentVersion) {
            return .updateAvailable(release)
        }
        return .upToDate(currentVersion: normalizeVersion(currentVersion), latestVersion: release.normalizedVersion)
    }

    /// Sanitizes and clamps release notes for display in macOS update / What's New dialogs.
    public static func clampReleaseNotes(_ raw: String?, maxLines: Int = 20, maxChars: Int = 1600) -> String? {
        guard let raw else { return nil }
        let normalized = raw
            .replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\r", with: "\n")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard !normalized.isEmpty else { return nil }

        var lines = normalized.components(separatedBy: "\n")
        var truncated = false
        if lines.count > maxLines {
            lines = Array(lines.prefix(maxLines))
            truncated = true
        }
        var joined = lines.joined(separator: "\n")
        if joined.count > maxChars {
            joined = String(joined.prefix(maxChars)).trimmingCharacters(in: .whitespacesAndNewlines)
            truncated = true
        }
        return truncated ? (joined + "…") : joined
    }
}
