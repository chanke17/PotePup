import XCTest
import Foundation
@testable import PotePupCore

final class UpdateCheckerTests: XCTestCase {

    // MARK: - SemVer & Tag Safety

    func testSemVerComparisonOrdering() {
        XCTAssertTrue(UpdateChecker.isNewer("0.2.0", than: "0.1.0"))
        XCTAssertTrue(UpdateChecker.isNewer("v0.10.0", than: "v0.2.0"))
        XCTAssertTrue(UpdateChecker.isNewer("1.0.0", than: "0.99.99"))
        XCTAssertTrue(UpdateChecker.isNewer("0.1.1", than: "0.1"))
        XCTAssertFalse(UpdateChecker.isNewer("0.1.0", than: "0.1"))
        XCTAssertFalse(UpdateChecker.isNewer("0.1.0", than: "0.1.0"))
        XCTAssertFalse(UpdateChecker.isNewer("0.1.0", than: "0.2.0"))

        // SemVer pre-release precedence
        XCTAssertTrue(UpdateChecker.isNewer("1.0.0", than: "1.0.0-beta.1"))
        XCTAssertFalse(UpdateChecker.isNewer("1.0.0-beta.1", than: "1.0.0"))
        XCTAssertTrue(UpdateChecker.isNewer("1.0.0-beta.2", than: "1.0.0-beta.1"))
        XCTAssertTrue(UpdateChecker.isNewer("1.0.0-rc.1", than: "1.0.0-beta.9"))
        XCTAssertFalse(UpdateChecker.isNewer("1.0.0-beta.1", than: "1.0.0-beta.1"))
    }

    func testVersionTagSafetyRejectsTraversalAndGarbage() {
        XCTAssertTrue(UpdateChecker.isSafeVersionTag("v0.1.0"))
        XCTAssertTrue(UpdateChecker.isSafeVersionTag("1.2.3"))
        XCTAssertTrue(UpdateChecker.isSafeVersionTag("v1.2.3-beta.1"))
        XCTAssertFalse(UpdateChecker.isSafeVersionTag("../v1.0.0"))
        XCTAssertFalse(UpdateChecker.isSafeVersionTag("v1.0.0/evil"))
        XCTAssertFalse(UpdateChecker.isSafeVersionTag("v1.0.0?foo=1"))
        XCTAssertFalse(UpdateChecker.isSafeVersionTag(""))
        XCTAssertFalse(UpdateChecker.isSafeVersionTag("latest"))
    }

    // MARK: - Asset Matching & Release JSON Parsing

    func testGitHubReleaseParsingMatchesMacOSDMGAndInlineDigest() throws {
        let dmgSHA = String(repeating: "a", count: 64)
        let json = """
        {
          "tag_name": "v0.2.0",
          "html_url": "https://github.com/chanke17/PotePup/releases/tag/v0.2.0",
          "body": "- Universal macOS build\\r\\n- In-app verified updater",
          "assets": [
            {
              "name": "PotePup-v0.2.0-Windows-x64.exe",
              "browser_download_url": "https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-v0.2.0-Windows-x64.exe",
              "size": 1200000
            },
            {
              "name": "PotePup-v0.2.0-macOS.dmg",
              "browser_download_url": "https://github.com/chanke17/PotePup/releases/download/v0.2.0/PotePup-v0.2.0-macOS.dmg",
              "digest": "sha256:\(dmgSHA)",
              "size": 2950000
            },
            {
              "name": "SHA256SUMS.txt",
              "browser_download_url": "https://github.com/chanke17/PotePup/releases/download/v0.2.0/SHA256SUMS.txt",
              "size": 256
            }
          ]
        }
        """

        let info = try UpdateChecker.parseGitHubReleaseJSON(Data(json.utf8))
        XCTAssertEqual(info.tagName, "v0.2.0")
        XCTAssertEqual(info.normalizedVersion, "0.2.0")
        XCTAssertEqual(info.asset?.name, "PotePup-v0.2.0-macOS.dmg")
        XCTAssertEqual(info.expectedSHA256, dmgSHA)
        XCTAssertTrue(info.canAutoInstall)
        XCTAssertEqual(info.downloadURLs.count, 3)
        XCTAssertEqual(info.downloadURLs[0].host, "github.com")
        XCTAssertTrue(info.downloadURLs[1].absoluteString.hasPrefix("https://gh-proxy.com/https://github.com/"))
        XCTAssertEqual(info.notes, "- Universal macOS build\n- In-app verified updater")

        let status = UpdateChecker.evaluateUpdate(currentVersion: "0.1.0", release: info)
        XCTAssertEqual(status, .updateAvailable(info))
        let sameStatus = UpdateChecker.evaluateUpdate(currentVersion: "0.2.0", release: info)
        XCTAssertEqual(sameStatus, .upToDate(currentVersion: "0.2.0", latestVersion: "0.2.0"))
    }

    func testAssetMatchingPrefersDMGOverZipAndSkipsNonMac() {
        let assets = [
            UpdateReleaseAsset(name: "SHA256SUMS.txt", downloadURL: URL(string: "https://github.com/a/b/SHA256SUMS.txt")!),
            UpdateReleaseAsset(name: "PotePup-v0.2.0-Linux-amd64.deb", downloadURL: URL(string: "https://github.com/a/b/PotePup.deb")!),
            UpdateReleaseAsset(name: "PotePup-v0.2.0-macOS-universal.zip", downloadURL: URL(string: "https://github.com/a/b/PotePup.zip")!),
            UpdateReleaseAsset(name: "PotePup-v0.2.0-macOS.dmg", downloadURL: URL(string: "https://github.com/a/b/PotePup.dmg")!)
        ]
        XCTAssertEqual(UpdateChecker.matchMacOSAsset(in: assets)?.name, "PotePup-v0.2.0-macOS.dmg")

        let zipOnly = assets.filter { !$0.isDMG }
        XCTAssertEqual(UpdateChecker.matchMacOSAsset(in: zipOnly)?.name, "PotePup-v0.2.0-macOS-universal.zip")
    }

    // MARK: - SHA256SUMS Parsing & Verification

    func testSHA256SumsParsingAndTamperDetection() {
        let payload = Data("PotePup-verified-release-bytes".utf8)
        let validHash = UpdateChecker.sha256Hex(of: payload)
        let otherHash = String(repeating: "f", count: 64)

        let sumsText = """
        # Release checksums
        \(otherHash)  PotePup-v0.2.0-Windows-x64.exe
        \(validHash.uppercased()) *dist/PotePup-v0.2.0-macOS.dmg
        not-a-valid-hash  broken.dmg
        """

        let parsed = UpdateChecker.parseSHA256Sums(sumsText)
        XCTAssertEqual(parsed["PotePup-v0.2.0-macOS.dmg"], validHash)
        XCTAssertEqual(parsed["dist/PotePup-v0.2.0-macOS.dmg"], validHash)
        XCTAssertEqual(parsed["PotePup-v0.2.0-Windows-x64.exe"], otherHash)
        XCTAssertNil(parsed["broken.dmg"])

        // Valid payload matches (case-insensitive expected hash)
        XCTAssertTrue(UpdateChecker.verifySHA256(of: payload, expected: validHash.uppercased()))

        // 1-byte tampered payload MUST fail
        var tampered = payload
        tampered[0] ^= 0x01
        XCTAssertFalse(UpdateChecker.verifySHA256(of: tampered, expected: validHash))

        // Invalid / empty expected hash MUST fail closed
        XCTAssertFalse(UpdateChecker.verifySHA256(of: payload, expected: ""))
        XCTAssertFalse(UpdateChecker.verifySHA256(of: payload, expected: "deadbeef"))
    }

    // MARK: - China Mirror Fallback (Release JSON + SHA256SUMS)

    func testFetchLatestReleaseFallsBackToMirrorForAPIAndChecksums() async throws {
        let expectedHash = String(repeating: "c", count: 64)
        let releaseJSON = """
        {
          "tag_name": "v0.3.0",
          "html_url": "https://github.com/chanke17/PotePup/releases/tag/v0.3.0",
          "body": "Mirror fallback test",
          "assets": [
            {
              "name": "PotePup-v0.3.0-macOS.dmg",
              "browser_download_url": "https://github.com/chanke17/PotePup/releases/download/v0.3.0/PotePup-v0.3.0-macOS.dmg"
            },
            {
              "name": "SHA256SUMS.txt",
              "browser_download_url": "https://github.com/chanke17/PotePup/releases/download/v0.3.0/SHA256SUMS.txt"
            }
          ]
        }
        """
        let checksumsBody = "\(expectedHash)  PotePup-v0.3.0-macOS.dmg\n"

        final class FetchTracker: @unchecked Sendable {
            var requestedURLs: [String] = []
        }
        let tracker = FetchTracker()

        let info = try await UpdateChecker.fetchLatestRelease(config: .default) { url in
            tracker.requestedURLs.append(url.absoluteString)
            // Simulate direct GitHub API and direct GitHub release asset being blocked in China
            if url.host == "api.github.com" || url.host == "github.com" {
                throw URLError(.timedOut)
            }
            if url.absoluteString.contains("releases/latest") {
                return Data(releaseJSON.utf8)
            }
            if url.absoluteString.contains("SHA256SUMS.txt") {
                return Data(checksumsBody.utf8)
            }
            throw URLError(.fileDoesNotExist)
        }

        XCTAssertEqual(info.tagName, "v0.3.0")
        XCTAssertEqual(info.expectedSHA256, expectedHash)
        XCTAssertTrue(info.canAutoInstall)
        XCTAssertEqual(tracker.requestedURLs.count, 4)
        XCTAssertTrue(tracker.requestedURLs[0].hasPrefix("https://api.github.com/"))
        XCTAssertTrue(tracker.requestedURLs[1].hasPrefix("https://gh-proxy.com/https://api.github.com/"))
        XCTAssertTrue(tracker.requestedURLs[2].hasPrefix("https://github.com/"))
        XCTAssertTrue(tracker.requestedURLs[3].hasPrefix("https://gh-proxy.com/https://github.com/"))
    }

    // MARK: - What's New Trigger Policy

    func testWhatsNewTriggerPolicy() {
        // Fresh install without prior version
        XCTAssertFalse(WhatsNewPolicy.shouldPresentWhatsNew(currentVersion: "0.1.0", lastSeenVersion: nil))
        XCTAssertTrue(WhatsNewPolicy.shouldPresentWhatsNew(currentVersion: "0.1.0", lastSeenVersion: nil, showOnFirstLaunch: true))

        // Same version -> do not pop again
        XCTAssertFalse(WhatsNewPolicy.shouldPresentWhatsNew(currentVersion: "0.2.0", lastSeenVersion: "0.2.0"))
        XCTAssertFalse(WhatsNewPolicy.shouldPresentWhatsNew(currentVersion: "v0.2.0", lastSeenVersion: "0.2.0"))

        // Upgraded version -> present What's New
        XCTAssertTrue(WhatsNewPolicy.shouldPresentWhatsNew(currentVersion: "0.2.0", lastSeenVersion: "0.1.0"))
        XCTAssertTrue(WhatsNewPolicy.shouldPresentWhatsNew(currentVersion: "0.10.0", lastSeenVersion: "0.2.0"))

        // Downgrade -> do not show What's New
        XCTAssertFalse(WhatsNewPolicy.shouldPresentWhatsNew(currentVersion: "0.1.0", lastSeenVersion: "0.2.0"))

        // Persistence round-trip using isolated suite
        let suiteName = "com.chanke.potepup.tests.whatsnew.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suiteName)!
        defer { defaults.removePersistentDomain(forName: suiteName) }

        XCTAssertNil(WhatsNewPolicy.lastSeenVersion(defaults: defaults))
        WhatsNewPolicy.markVersionSeen("v0.1.0", defaults: defaults)
        XCTAssertEqual(WhatsNewPolicy.lastSeenVersion(defaults: defaults), "0.1.0")
        XCTAssertTrue(WhatsNewPolicy.shouldPresentWhatsNew(currentVersion: "0.2.0", lastSeenVersion: WhatsNewPolicy.lastSeenVersion(defaults: defaults)))
        XCTAssertFalse(WhatsNewPolicy.shouldPresentWhatsNew(currentVersion: "0.1.0", lastSeenVersion: WhatsNewPolicy.lastSeenVersion(defaults: defaults)))
    }
}
