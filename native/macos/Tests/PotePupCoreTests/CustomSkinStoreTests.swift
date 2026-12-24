import XCTest
@testable import PotePupCore

final class CustomSkinStoreTests: XCTestCase {

    private var tempDir: URL!
    private var store: CustomSkinStore!

    override func setUpWithError() throws {
        try super.setUpWithError()
        tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("PotePupCustomSkinTests-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        store = CustomSkinStore(baseDirectory: tempDir)
    }

    override func tearDownWithError() throws {
        if let tempDir {
            try? FileManager.default.removeItem(at: tempDir)
        }
        store = nil
        tempDir = nil
        try super.tearDownWithError()
    }

    // MARK: - Helpers

    private var repoRootURL: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent() // PotePupCoreTests
            .deletingLastPathComponent() // Tests
            .deletingLastPathComponent() // native/macos
            .deletingLastPathComponent() // native
            .deletingLastPathComponent() // repo root
    }

    private var sampleTemplateDir: URL {
        repoRootURL.appendingPathComponent("examples/sample-skin-template", isDirectory: true)
    }

    /// Reads `examples/sample-skin-template/manifest.json` and inlines its real RGBA PNG parts as base64 data URIs.
    private func makeSampleInlineSkinObject(id: String = "corgi_mocha", name: String = "摩卡柯基") throws -> [String: Any] {
        let manifestURL = sampleTemplateDir.appendingPathComponent("manifest.json")
        let manifestData = try Data(contentsOf: manifestURL)
        var obj = try XCTUnwrap(JSONSerialization.jsonObject(with: manifestData) as? [String: Any])
        obj["id"] = id
        obj["name"] = name
        obj["nameEn"] = "Mocha Corgi"

        var parts: [String: Any] = [:]
        for key in ["core", "tail", "earLeft", "earRight"] {
            let pngURL = sampleTemplateDir.appendingPathComponent("parts/\(key).png")
            let pngData = try Data(contentsOf: pngURL)
            parts[key] = "data:image/png;base64,\(pngData.base64EncodedString())"
        }
        obj["parts"] = parts
        return obj
    }

    private func jsonData(from obj: [String: Any]) throws -> Data {
        try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
    }

    /// Minimal pure-Swift Store ZIP builder (method 0) for testing valid archives, path traversal, and symlinks.
    private struct RawZipEntry {
        let name: String
        let data: Data
        let unixMode: UInt32 // e.g., 0o100644 regular file, 0o120777 symlink
    }

    private func buildRawStoreZip(entries: [RawZipEntry]) -> Data {
        var localParts = Data()
        var centralParts = Data()
        var offsets: [UInt32] = []

        func appendU16LE(_ target: inout Data, _ value: UInt16) {
            var le = value.littleEndian
            target.append(Data(bytes: &le, count: 2))
        }
        func appendU32LE(_ target: inout Data, _ value: UInt32) {
            var le = value.littleEndian
            target.append(Data(bytes: &le, count: 4))
        }

        for entry in entries {
            let nameData = Data(entry.name.utf8)
            let localOffset = UInt32(localParts.count)
            offsets.append(localOffset)

            // Local file header (30 bytes + name + payload)
            appendU32LE(&localParts, 0x0403_4b50)
            appendU16LE(&localParts, 20) // version needed
            appendU16LE(&localParts, 0)  // flags
            appendU16LE(&localParts, 0)  // method: Store
            appendU16LE(&localParts, 0)  // mod time
            appendU16LE(&localParts, 0)  // mod date
            appendU32LE(&localParts, 0)  // crc32 (unused by reader)
            appendU32LE(&localParts, UInt32(entry.data.count))
            appendU32LE(&localParts, UInt32(entry.data.count))
            appendU16LE(&localParts, UInt16(nameData.count))
            appendU16LE(&localParts, 0)  // extra len
            localParts.append(nameData)
            localParts.append(entry.data)

            // Central directory header (46 bytes + name)
            appendU32LE(&centralParts, 0x0201_4b50)
            appendU16LE(&centralParts, (3 << 8) | 20) // Unix made-by (3)
            appendU16LE(&centralParts, 20) // version needed
            appendU16LE(&centralParts, 0)  // flags
            appendU16LE(&centralParts, 0)  // method: Store
            appendU16LE(&centralParts, 0)  // mod time
            appendU16LE(&centralParts, 0)  // mod date
            appendU32LE(&centralParts, 0)  // crc32
            appendU32LE(&centralParts, UInt32(entry.data.count))
            appendU32LE(&centralParts, UInt32(entry.data.count))
            appendU16LE(&centralParts, UInt16(nameData.count))
            appendU16LE(&centralParts, 0)  // extra len
            appendU16LE(&centralParts, 0)  // comment len
            appendU16LE(&centralParts, 0)  // disk start
            appendU16LE(&centralParts, 0)  // internal attr
            appendU32LE(&centralParts, entry.unixMode << 16)
            appendU32LE(&centralParts, localOffset)
            centralParts.append(nameData)
        }

        let cdOffset = UInt32(localParts.count)
        let cdSize = UInt32(centralParts.count)
        var eocd = Data()
        appendU32LE(&eocd, 0x0605_4b50)
        appendU16LE(&eocd, 0)
        appendU16LE(&eocd, 0)
        appendU16LE(&eocd, UInt16(entries.count))
        appendU16LE(&eocd, UInt16(entries.count))
        appendU32LE(&eocd, cdSize)
        appendU32LE(&eocd, cdOffset)
        appendU16LE(&eocd, 0)

        var zip = Data()
        zip.append(localParts)
        zip.append(centralParts)
        zip.append(eocd)
        return zip
    }

    // MARK: - 1. Valid Imports, Cold-Start Persistence & Deletion Fallback

    func testImportValidJSONSkinBundlePersistsReloadsAndDeletesCleanly() throws {
        let skinObj = try makeSampleInlineSkinObject(id: "shiba_doudou", name: "豆豆柴犬")
        let data = try jsonData(from: skinObj)

        let imported = try store.importPack(data: data, fileName: "shiba_doudou.potepup")
        guard case .skin(let summary, let bundleJSON) = imported else {
            return XCTFail("Expected .skin import result")
        }
        XCTAssertEqual(summary.id, "shiba_doudou")
        XCTAssertEqual(summary.name, "豆豆柴犬")
        XCTAssertEqual(summary.sizeClass, "M")
        XCTAssertFalse(summary.hasFrisbeeSprites)
        XCTAssertTrue(bundleJSON.contains("data:image/png;base64,"))

        // Simulate app restart with a fresh store pointing to the same directory
        let reloadedStore = CustomSkinStore(baseDirectory: tempDir)
        let skins = reloadedStore.listSkins()
        XCTAssertEqual(skins.count, 1)
        XCTAssertEqual(skins.first?.id, "shiba_doudou")
        XCTAssertEqual(reloadedStore.resolveActiveBreedID("shiba_doudou"), "shiba_doudou")
        XCTAssertNotNil(reloadedStore.skinBundleJSON(id: "shiba_doudou"))

        // Delete and verify automatic fallback to "golden"
        let deleted = try reloadedStore.deleteSkin(id: "shiba_doudou")
        XCTAssertTrue(deleted)
        XCTAssertTrue(reloadedStore.listSkins().isEmpty)
        XCTAssertEqual(reloadedStore.resolveActiveBreedID("shiba_doudou"), "golden")
        XCTAssertEqual(reloadedStore.resolveActiveBreedID("husky"), "husky")
    }

    func testImportRealDeflatedAndStoredPotepupZipArchive() throws {
        // 1. Real Deflate-compressed .potepup ZIP created by /usr/bin/zip from examples/sample-skin-template
        let zipOutURL = tempDir.appendingPathComponent("sample_deflate.potepup")
        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: "/usr/bin/zip")
        proc.currentDirectoryURL = sampleTemplateDir
        proc.arguments = ["-q", "-r", zipOutURL.path, "manifest.json", "parts/"]
        try proc.run()
        proc.waitUntilExit()
        XCTAssertEqual(proc.terminationStatus, 0, "Failed to build real Deflate ZIP test archive")

        let importedDeflate = try store.importPack(from: zipOutURL)
        guard case .skin(let summary, let bundleJSON) = importedDeflate else {
            return XCTFail("Expected .skin result from Deflate ZIP")
        }
        XCTAssertEqual(summary.id, "my_pup_template")
        XCTAssertTrue(bundleJSON.contains("\"packType\":\"skin\""))
        XCTAssertTrue(bundleJSON.contains("data:image/png;base64,"))

        // Verify persisted JSON bundle is readable after restart
        let reloaded = CustomSkinStore(baseDirectory: tempDir)
        XCTAssertEqual(reloaded.listSkins().map(\.id), ["my_pup_template"])

        // 2. Store-method (uncompressed) ZIP archive with custom ID
        let manifestData = try Data(contentsOf: sampleTemplateDir.appendingPathComponent("manifest.json"))
        var mObj = try XCTUnwrap(JSONSerialization.jsonObject(with: manifestData) as? [String: Any])
        mObj["id"] = "stored_zip_pup"
        mObj["name"] = "无压缩测试犬"
        let customManifest = try jsonData(from: mObj)

        let rawZip = buildRawStoreZip(entries: [
            RawZipEntry(name: "manifest.json", data: customManifest, unixMode: 0o100644),
            RawZipEntry(name: "parts/core.png", data: try Data(contentsOf: sampleTemplateDir.appendingPathComponent("parts/core.png")), unixMode: 0o100644),
            RawZipEntry(name: "parts/tail.png", data: try Data(contentsOf: sampleTemplateDir.appendingPathComponent("parts/tail.png")), unixMode: 0o100644),
            RawZipEntry(name: "parts/earLeft.png", data: try Data(contentsOf: sampleTemplateDir.appendingPathComponent("parts/earLeft.png")), unixMode: 0o100644),
            RawZipEntry(name: "parts/earRight.png", data: try Data(contentsOf: sampleTemplateDir.appendingPathComponent("parts/earRight.png")), unixMode: 0o100644)
        ])
        let importedStore = try store.importPack(data: rawZip, fileName: "stored_zip_pup.potepup")
        guard case .skin(let storedSummary, _) = importedStore else {
            return XCTFail("Expected .skin result from Store ZIP")
        }
        XCTAssertEqual(storedSummary.id, "stored_zip_pup")
        XCTAssertEqual(Set(reloaded.listSkins().map(\.id)), Set(["my_pup_template", "stored_zip_pup"]))
    }

    func testImportValidKeyboardThemePacksAndDeleteFallbackToCream() throws {
        let sunsetURL = sampleTemplateDir.appendingPathComponent("sunset-kb.json")
        let cyberURL = sampleTemplateDir.appendingPathComponent("cyber-mint-kb.json")

        let res1 = try store.importPack(from: sunsetURL)
        guard case .keyboardTheme(let s1, let j1) = res1 else {
            return XCTFail("Expected .keyboardTheme for sunset-kb.json")
        }
        XCTAssertEqual(s1.id, "sunset_amber_kb")
        XCTAssertEqual(s1.name, "落日琥珀")
        XCTAssertTrue(j1.contains("#FDE8D7"))

        let res2 = try store.importPack(from: cyberURL)
        guard case .keyboardTheme(let s2, _) = res2 else {
            return XCTFail("Expected .keyboardTheme for cyber-mint-kb.json")
        }
        XCTAssertEqual(s2.id, "cyber_mint_kb")

        // Reload across fresh instance
        let reloaded = CustomSkinStore(baseDirectory: tempDir)
        XCTAssertEqual(Set(reloaded.listKbThemes().map(\.id)), Set(["sunset_amber_kb", "cyber_mint_kb"]))
        XCTAssertEqual(reloaded.resolveActiveKbThemeID("sunset_amber_kb"), "sunset_amber_kb")

        // Delete active custom kb theme -> falls back to "cream"
        XCTAssertTrue(try reloaded.deleteKbTheme(id: "sunset_amber_kb"))
        XCTAssertEqual(reloaded.resolveActiveKbThemeID("sunset_amber_kb"), "cream")
        XCTAssertEqual(reloaded.resolveActiveKbThemeID("espresso"), "espresso")
    }

    // MARK: - 2. Security & Malicious Pack Rejection

    func testRejectsZipPathTraversalAndSymlinkEntries() throws {
        let traversalZip = buildRawStoreZip(entries: [
            RawZipEntry(name: "../escape.png", data: Data([0x89, 0x50, 0x4E, 0x47]), unixMode: 0o100644)
        ])
        XCTAssertThrowsError(try store.importPack(data: traversalZip, fileName: "evil.potepup")) { error in
            guard case CustomSkinError.pathTraversal = error else {
                return XCTFail("Expected pathTraversal, got \(error)")
            }
        }

        let symlinkZip = buildRawStoreZip(entries: [
            RawZipEntry(name: "parts/core.png", data: Data("/etc/passwd".utf8), unixMode: 0o120777)
        ])
        XCTAssertThrowsError(try store.importPack(data: symlinkZip, fileName: "symlink.potepup")) { error in
            guard case CustomSkinError.symlinkForbidden = error else {
                return XCTFail("Expected symlinkForbidden, got \(error)")
            }
        }
    }

    func testRejectsBuiltinIDCollisionAndInvalidIDs() throws {
        // Built-in dog breed collision
        for builtin in ["golden", "samoyed", "husky", "malamute", "jack_russell", "shepherd"] {
            let obj = try makeSampleInlineSkinObject(id: builtin)
            XCTAssertThrowsError(try store.importPack(data: try jsonData(from: obj), fileName: "bad.potepup")) { error in
                guard case CustomSkinError.builtinIDCollision = error else {
                    return XCTFail("Expected builtinIDCollision for \(builtin), got \(error)")
                }
            }
        }

        // Invalid ID format
        let badIdObj = try makeSampleInlineSkinObject(id: "Invalid ID!")
        XCTAssertThrowsError(try store.importPack(data: try jsonData(from: badIdObj), fileName: "bad_id.potepup")) { error in
            guard case CustomSkinError.invalidID = error else {
                return XCTFail("Expected invalidID, got \(error)")
            }
        }

        // Built-in keyboard theme collision
        let sunsetData = try Data(contentsOf: sampleTemplateDir.appendingPathComponent("sunset-kb.json"))
        for reserved in ["cream", "espresso", "sakura", "mint", "default"] {
            var kbObj = try XCTUnwrap(JSONSerialization.jsonObject(with: sunsetData) as? [String: Any])
            kbObj["id"] = reserved
            XCTAssertThrowsError(try store.importPack(data: try jsonData(from: kbObj), fileName: "bad.potepup-kb")) { error in
                guard case CustomSkinError.builtinIDCollision = error else {
                    return XCTFail("Expected builtinIDCollision for kb \(reserved), got \(error)")
                }
            }
        }
    }

    func testRejectsSpoofedPNGAndOpaquePNGWithoutAlpha() throws {
        // 1. Plain text spoofed as data:image/png
        var spoofObj = try makeSampleInlineSkinObject(id: "spoof_pup")
        var spoofParts = try XCTUnwrap(spoofObj["parts"] as? [String: Any])
        spoofParts["core"] = "data:image/png;base64,\(Data("NOT_A_PNG_AT_ALL".utf8).base64EncodedString())"
        spoofObj["parts"] = spoofParts
        XCTAssertThrowsError(try store.importPack(data: try jsonData(from: spoofObj), fileName: "spoof.potepup")) { error in
            guard case CustomSkinError.invalidImage = error else {
                return XCTFail("Expected invalidImage for spoofed PNG, got \(error)")
            }
        }

        // 2. Valid minimal RGB-only PNG (colorType = 2, no alpha, no tRNS)
        let opaquePNG = makeMinimalPNG(colorType: 2)
        var opaqueObj = try makeSampleInlineSkinObject(id: "opaque_pup")
        var opaqueParts = try XCTUnwrap(opaqueObj["parts"] as? [String: Any])
        opaqueParts["core"] = "data:image/png;base64,\(opaquePNG.base64EncodedString())"
        opaqueObj["parts"] = opaqueParts
        XCTAssertThrowsError(try store.importPack(data: try jsonData(from: opaqueObj), fileName: "opaque.potepup")) { error in
            guard case CustomSkinError.missingAlphaChannel = error else {
                return XCTFail("Expected missingAlphaChannel for RGB PNG, got \(error)")
            }
        }
    }

    func testRejectsXSSExternalURLsSVGDataURIAndPrototypePollution() throws {
        let attacks: [(field: String, value: String)] = [
            ("name", "<script>alert(1)</script>"),
            ("description", "Visit https://evil.example/payload.js"),
            ("author", "javascript:alert(1)"),
            ("description", "img onerror=alert(1)"),
            ("description", "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=")
        ]
        for (idx, attack) in attacks.enumerated() {
            var obj = try makeSampleInlineSkinObject(id: "xss_test_\(idx)")
            obj[attack.field] = attack.value
            XCTAssertThrowsError(try store.importPack(data: try jsonData(from: obj), fileName: "xss.potepup")) { error in
                guard case CustomSkinError.forbiddenContent = error else {
                    return XCTFail("Expected forbiddenContent for \(attack.value), got \(error)")
                }
            }
        }

        // Prototype pollution key
        var protoObj = try makeSampleInlineSkinObject(id: "proto_pup")
        protoObj["__proto__"] = ["polluted": true]
        XCTAssertThrowsError(try store.importPack(data: try jsonData(from: protoObj), fileName: "proto.potepup")) { error in
            guard case CustomSkinError.forbiddenContent = error else {
                return XCTFail("Expected forbiddenContent for __proto__, got \(error)")
            }
        }

        // CSS injection in keyboard theme color
        let sunsetData = try Data(contentsOf: sampleTemplateDir.appendingPathComponent("sunset-kb.json"))
        var kbObj = try XCTUnwrap(JSONSerialization.jsonObject(with: sunsetData) as? [String: Any])
        var caseObj = try XCTUnwrap(kbObj["case"] as? [String: Any])
        caseObj["border"] = "expression(alert(1))"
        kbObj["case"] = caseObj
        XCTAssertThrowsError(try store.importPack(data: try jsonData(from: kbObj), fileName: "css.potepup-kb")) { error in
            guard case CustomSkinError.forbiddenContent = error else {
                return XCTFail("Expected forbiddenContent for CSS expression(), got \(error)")
            }
        }
    }

    func testRejectsOversizedPackExceeding8MB() {
        let hugeData = Data(repeating: 0x41, count: CustomSkinStore.Limits.maxPackBytes + 16)
        XCTAssertThrowsError(try store.importPack(data: hugeData, fileName: "huge.potepup")) { error in
            guard case CustomSkinError.fileTooLarge = error else {
                return XCTFail("Expected fileTooLarge, got \(error)")
            }
        }
    }

    // MARK: - 3. Preferences Persistence, Bridge Script Order & Workshop Locator

    func testPreferencesStorePersistsCustomBreedAndKbThemeIDsWithoutBreakingBuiltinAPI() throws {
        let suite = "com.potepup.tests.customprefs.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suite)!
        defer { defaults.removePersistentDomain(forName: suite) }

        let prefs = PreferencesStore(defaults: defaults)
        prefs.activeBreedID = "corgi_mocha"
        prefs.activeKbThemeID = "sunset_amber_kb"

        XCTAssertEqual(prefs.activeBreedID, "corgi_mocha")
        XCTAssertEqual(prefs.activeKbThemeID, "sunset_amber_kb")
        // Legacy enum properties still safely fall back instead of crashing
        XCTAssertEqual(prefs.breed, .golden)
        XCTAssertEqual(prefs.kbTheme, .cream)

        // Setting built-in enum writes through to the same keys
        prefs.breed = .samoyed
        prefs.kbTheme = .sakura
        XCTAssertEqual(prefs.activeBreedID, "samoyed")
        XCTAssertEqual(prefs.activeKbThemeID, "sakura")
    }

    func testInitialSyncScriptRegistersCustomPacksBeforeSelectingBreedAndOptions() {
        let state = HostBridgeState(
            breed: .golden,
            activeBreedID: "corgi_mocha",
            activeBreedDisplayName: "摩卡柯基",
            showBubbles: true,
            scale: 1.0,
            clickThrough: false,
            optionDragActive: false,
            idleAutoPant: true,
            showPeripherals: true,
            kbTheme: "sunset_amber_kb",
            accessibilityGranted: true,
            rendererDescription: "test"
        )
        let script = BridgeScriptBuilder.initialSyncScript(
            state: state,
            customSkinJSONs: ["{\"id\":\"corgi_mocha\"}"],
            customKbThemeJSONs: ["{\"id\":\"sunset_amber_kb\"}"]
        )

        let regSkinRange = script.range(of: "registerCustomSkin")
        let regKbRange = script.range(of: "registerCustomKbTheme")
        let setBreedRange = script.range(of: "setBreed?.(\"corgi_mocha\")")
        let setOptionsRange = script.range(of: "\"kbTheme\":\"sunset_amber_kb\"")

        XCTAssertNotNil(regSkinRange)
        XCTAssertNotNil(regKbRange)
        XCTAssertNotNil(setBreedRange)
        XCTAssertNotNil(setOptionsRange)
        XCTAssertLessThan(regSkinRange!.lowerBound, setBreedRange!.lowerBound)
        XCTAssertLessThan(regKbRange!.lowerBound, setOptionsRange!.lowerBound)
    }

    func testWorkshopLocatorPrefersBundledResourceOverRepoRelative() {
        let fakeBundle = URL(fileURLWithPath: "/Applications/PotePup.app/Contents/Resources", isDirectory: true)
        let fakeExec = URL(fileURLWithPath: "/repo/native/macos/dist/PotePup.app/Contents/MacOS/PotePup")
        let bundledTarget = "/Applications/PotePup.app/Contents/Resources/workshop/index.html"
        let repoTarget = "/repo/workshop/index.html"

        // Priority 1: bundled Contents/Resources/workshop/index.html
        let resolved1 = WorkshopLocator.resolve(
            bundleResourceURL: fakeBundle,
            executableURL: fakeExec,
            currentDirectoryURL: URL(fileURLWithPath: "/tmp", isDirectory: true),
            fileExists: { $0 == bundledTarget || $0 == repoTarget }
        )
        XCTAssertEqual(resolved1?.path, bundledTarget)

        // Priority 2: repo-relative workshop/index.html when not bundled
        let resolved2 = WorkshopLocator.resolve(
            bundleResourceURL: fakeBundle,
            executableURL: fakeExec,
            currentDirectoryURL: URL(fileURLWithPath: "/tmp", isDirectory: true),
            fileExists: { $0 == repoTarget }
        )
        XCTAssertEqual(resolved2?.path, repoTarget)
    }

    // MARK: - 4. diyZones 2.5D Stereoscopic Muzzle & Multi-Zone DIY Whitelist / Sanitization Tests

    func testDiyZonesWhitelistedSanitizedAndPreservedAcrossImportAndReload() throws {
        var skinObj = try makeSampleInlineSkinObject(id: "gs_diy_pup", name: "黑口套铁包金德牧")
        skinObj["diyZones"] = [
            "enabled": true,
            "furZonesBaked": true,
            "extraUnwhitelistedField": "dropped_safely",
            "muzzle": [
                "style": "soft_mask",
                "color": "#2A221F",
                "bridgeColor": "#463933",
                "opacity": 0.92,
                "rx": 28,
                "ry": 22,
                "offsetX": 0,
                "offsetY": 4,
                "feather": 0.45,
                "parallax": 1.18,
                "syncLipCover": true
            ],
            "brows": [
                "style": "pip_dots",
                "color": "#E8B474",
                "size": 1.0,
                "offsetX": 0,
                "offsetY": 0,
                "opacity": 0.92
            ],
            "cheeks": [
                "style": "soft_blush",
                "color": "#F29B9B",
                "size": 1.0,
                "opacity": 0.55
            ],
            "eyes": [
                "leftColor": "#4DB8FF",
                "rightColor": NSNull()
            ],
            "pawSocks": [
                "enabled": true,
                "color": "#FFFDF9",
                "length": 0.34
            ],
            "furZones": [
                "crown": ["enabled": true, "color": "#3B302B", "strength": 0.85],
                "faceBase": ["enabled": true, "color": "#E5B37A", "strength": 0.85],
                "backSaddle": ["enabled": true, "color": "#332925", "strength": 0.90, "depth": 0.52],
                "chestBelly": ["enabled": true, "color": "#ECC08B", "strength": 0.85],
                "hindLeg": ["enabled": true, "color": "#E4B278", "strength": 0.85],
                "earsOuter": ["enabled": true, "color": "#352B27", "strength": 0.88],
                "earsInner": ["enabled": true, "color": "#E6A98A", "strength": 0.82],
                "tailBase": ["enabled": true, "color": "#352B27", "strength": 0.88],
                "tailTip": ["enabled": false, "color": "#FFF9F0", "strength": 0.88, "ratio": 0.38]
            ]
        ]

        let imported = try store.importPack(data: try jsonData(from: skinObj), fileName: "gs_diy_pup.potepup")
        guard case .skin(let summary, let bundleJSON) = imported else {
            return XCTFail("Expected .skin import result for diyZones skin")
        }
        XCTAssertEqual(summary.id, "gs_diy_pup")
        XCTAssertFalse(bundleJSON.contains("extraUnwhitelistedField"), "Sanitizer must strip unwhitelisted keys inside diyZones")

        let reloaded = CustomSkinStore(baseDirectory: tempDir)
        let persistedJSON = try XCTUnwrap(reloaded.skinBundleJSON(id: "gs_diy_pup"))
        let persistedObj = try XCTUnwrap(
            JSONSerialization.jsonObject(with: Data(persistedJSON.utf8)) as? [String: Any]
        )
        let diy = try XCTUnwrap(persistedObj["diyZones"] as? [String: Any])
        XCTAssertEqual(diy["enabled"] as? Bool, true)
        XCTAssertEqual(diy["furZonesBaked"] as? Bool, true)

        let muz = try XCTUnwrap(diy["muzzle"] as? [String: Any])
        XCTAssertEqual(muz["style"] as? String, "soft_mask")
        XCTAssertEqual(muz["color"] as? String, "#2A221F")
        XCTAssertEqual(muz["parallax"] as? Double, 1.18)

        let brows = try XCTUnwrap(diy["brows"] as? [String: Any])
        XCTAssertEqual(brows["style"] as? String, "pip_dots")

        let eyes = try XCTUnwrap(diy["eyes"] as? [String: Any])
        XCTAssertEqual(eyes["leftColor"] as? String, "#4DB8FF")
        XCTAssertTrue(eyes["rightColor"] is NSNull)

        let socks = try XCTUnwrap(diy["pawSocks"] as? [String: Any])
        XCTAssertEqual(socks["enabled"] as? Bool, true)
        XCTAssertEqual(socks["length"] as? Double, 0.34)

        let fz = try XCTUnwrap(diy["furZones"] as? [String: Any])
        let saddle = try XCTUnwrap(fz["backSaddle"] as? [String: Any])
        XCTAssertEqual(saddle["depth"] as? Double, 0.52)
    }

    func testRejectsInvalidDiyZonesEnumsRangesColorsAndUnknownFurZones() throws {
        // 1. Invalid muzzle style enum
        var badEnum = try makeSampleInlineSkinObject(id: "bad_diy_enum")
        badEnum["diyZones"] = ["muzzle": ["style": "evil_style"]]
        XCTAssertThrowsError(try store.importPack(data: try jsonData(from: badEnum), fileName: "bad1.potepup")) { error in
            guard case CustomSkinError.missingRequiredField = error else {
                return XCTFail("Expected missingRequiredField for invalid muzzle.style, got \(error)")
            }
        }

        // 2. Out-of-range parallax
        var badRange = try makeSampleInlineSkinObject(id: "bad_diy_range")
        badRange["diyZones"] = ["muzzle": ["style": "soft_mask", "parallax": 8.0]]
        XCTAssertThrowsError(try store.importPack(data: try jsonData(from: badRange), fileName: "bad2.potepup")) { error in
            guard case CustomSkinError.outOfRange = error else {
                return XCTFail("Expected outOfRange for parallax=8.0, got \(error)")
            }
        }

        // 3. Non-strict color in furZones
        var badCol = try makeSampleInlineSkinObject(id: "bad_diy_col")
        badCol["diyZones"] = ["furZones": ["crown": ["enabled": true, "color": "red", "strength": 0.8]]]
        XCTAssertThrowsError(try store.importPack(data: try jsonData(from: badCol), fileName: "bad3.potepup")) { error in
            guard case CustomSkinError.invalidColor = error else {
                return XCTFail("Expected invalidColor for named color, got \(error)")
            }
        }

        // 4. Unknown furZones key
        var badZoneKey = try makeSampleInlineSkinObject(id: "bad_diy_key")
        badZoneKey["diyZones"] = ["furZones": ["wings": ["enabled": true, "color": "#332925", "strength": 0.8]]]
        XCTAssertThrowsError(try store.importPack(data: try jsonData(from: badZoneKey), fileName: "bad4.potepup")) { error in
            guard case CustomSkinError.missingRequiredField = error else {
                return XCTFail("Expected missingRequiredField for unknown furZone key, got \(error)")
            }
        }
    }

    func testAcceptsAlmondEyeStyleAndPreservesIrisColor() throws {
        var almondObj = try makeSampleInlineSkinObject(id: "almond_amber_pup")
        almondObj["eyeStyle"] = "almond"
        almondObj["irisColor"] = "#A8581E"
        if var comp = almondObj["components"] as? [String: Any] {
            comp["eyeStyle"] = "almond"
            comp["irisColor"] = "#A8581E"
            almondObj["components"] = comp
        }

        let imported = try store.importPack(data: try jsonData(from: almondObj), fileName: "almond_amber_pup.potepup")
        guard case .skin(let summary, let bundleJSON) = imported else {
            return XCTFail("Expected .skin import result for eyeStyle=almond")
        }
        XCTAssertEqual(summary.id, "almond_amber_pup")
        let persisted = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(bundleJSON.utf8)) as? [String: Any])
        XCTAssertEqual(persisted["eyeStyle"] as? String, "almond")
        XCTAssertEqual(persisted["irisColor"] as? String, "#A8581E")

        // Default irisColor (#9E531D) populated when eyeStyle == "almond" without explicit irisColor
        var defaultIrisObj = try makeSampleInlineSkinObject(id: "almond_default_iris")
        defaultIrisObj["eyeStyle"] = "almond"
        if var comp = defaultIrisObj["components"] as? [String: Any] {
            comp["eyeStyle"] = "almond"
            defaultIrisObj["components"] = comp
        }
        let importedDef = try store.importPack(data: try jsonData(from: defaultIrisObj), fileName: "almond_default_iris.potepup")
        guard case .skin(_, let defJSON) = importedDef else {
            return XCTFail("Expected .skin import result")
        }
        let persistedDef = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(defJSON.utf8)) as? [String: Any])
        XCTAssertEqual(persistedDef["eyeStyle"] as? String, "almond")
        XCTAssertEqual(persistedDef["irisColor"] as? String, "#9E531D")

        // Invalid irisColor rejected
        var badIrisObj = try makeSampleInlineSkinObject(id: "almond_bad_iris")
        badIrisObj["eyeStyle"] = "almond"
        badIrisObj["irisColor"] = "not-a-color"
        if var comp = badIrisObj["components"] as? [String: Any] {
            comp["eyeStyle"] = "almond"
            badIrisObj["components"] = comp
        }
        XCTAssertThrowsError(try store.importPack(data: try jsonData(from: badIrisObj), fileName: "bad_iris.potepup")) { error in
            guard case CustomSkinError.invalidColor = error else {
                return XCTFail("Expected invalidColor for malformed irisColor, got \(error)")
            }
        }
    }

    // MARK: - Minimal Valid PNG Builder for Unit Tests

    private func makeMinimalPNG(colorType: UInt8) -> Data {
        func chunk(type: String, payload: Data) -> Data {
            var out = Data()
            var len = UInt32(payload.count).bigEndian
            out.append(Data(bytes: &len, count: 4))
            out.append(Data(type.utf8))
            out.append(payload)
            var crc: UInt32 = 0 // CRC not validated by structural header inspector
            out.append(Data(bytes: &crc, count: 4))
            return out
        }

        var png = Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
        var ihdr = Data()
        var w = UInt32(4).bigEndian
        var h = UInt32(4).bigEndian
        ihdr.append(Data(bytes: &w, count: 4))
        ihdr.append(Data(bytes: &h, count: 4))
        ihdr.append(contentsOf: [8, colorType, 0, 0, 0]) // 8-bit, colorType, deflate, filter 0, non-interlaced
        png.append(chunk(type: "IHDR", payload: ihdr))
        png.append(chunk(type: "IDAT", payload: Data([0x78, 0x9C, 0x63, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01])))
        png.append(chunk(type: "IEND", payload: Data()))
        return png
    }
}
