import Foundation

/// Resolved rendering source for `WKWebView`.
public enum RendererSource: Equatable, Sendable {
    /// Load a local HTML file (with `?native=1` query) and read access granted to `readAccessDirectory`.
    case localFile(htmlURL: URL, readAccessDirectory: URL)
    /// Built-in minimal transparent HTML/JS fallback page.
    case builtInFallback
}

/// Resolves the HTML renderer entry point according to the PotePup priority contract:
/// 1. Explicit override (`--renderer <path>` or `POTEPUP_RENDERER_PATH`)
/// 2. Bundled `.app` resource `Contents/Resources/renderer/index.html`
/// 3. Repository-relative `app/renderer/index.html` (auto-discovered by walking parent dirs)
/// 4. Built-in minimal transparent HTML/JS fallback
///
/// All resolved local file URLs automatically carry `?native=1` so the renderer hides browser
/// preview controls when hosted inside the native macOS app.
public enum RendererLocator {
    public static func resolve(
        cliOverridePath: String? = nil,
        environment: [String: String] = ProcessInfo.processInfo.environment,
        bundleResourceURL: URL? = Bundle.main.resourceURL,
        executableURL: URL? = Bundle.main.executableURL,
        currentDirectoryURL: URL = URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true),
        fileExists: (String) -> Bool = { FileManager.default.fileExists(atPath: $0) }
    ) -> RendererSource {
        // 1. CLI --renderer or POTEPUP_RENDERER_PATH override
        let rawOverride = nonEmpty(cliOverridePath) ?? nonEmpty(environment["POTEPUP_RENDERER_PATH"])
        if let overridePath = rawOverride {
            let expanded = (overridePath as NSString).expandingTildeInPath
            let url = URL(fileURLWithPath: expanded).standardizedFileURL
            if let resolved = resolveCandidatePath(url, fileExists: fileExists) {
                return resolved
            }
        }

        // 2. Bundled Contents/Resources/renderer/index.html
        if let resURL = bundleResourceURL {
            let bundledHTML = resURL
                .appendingPathComponent("renderer", isDirectory: true)
                .appendingPathComponent("index.html", isDirectory: false)
                .standardizedFileURL
            if fileExists(bundledHTML.path) {
                return .localFile(
                    htmlURL: appendNativeQuery(to: bundledHTML),
                    readAccessDirectory: bundledHTML.deletingLastPathComponent()
                )
            }
        }

        // 3. Repository-relative app/renderer/index.html (walk upward from executable & cwd)
        var searchSeeds: [URL] = []
        if let execDir = executableURL?.standardizedFileURL.deletingLastPathComponent() {
            searchSeeds.append(execDir)
        }
        searchSeeds.append(currentDirectoryURL.standardizedFileURL)

        for seed in searchSeeds {
            if let repoHTML = findRepoRenderer(startingAt: seed, maxAscent: 8, fileExists: fileExists) {
                return .localFile(
                    htmlURL: appendNativeQuery(to: repoHTML),
                    readAccessDirectory: repoHTML.deletingLastPathComponent()
                )
            }
        }

        // 4. Built-in fallback HTML
        return .builtInFallback
    }

    /// Ensures `?native=1` is present on a local renderer `file://` URL.
    public static func appendNativeQuery(to fileURL: URL) -> URL {
        guard var components = URLComponents(url: fileURL, resolvingAgainstBaseURL: false) else {
            return fileURL
        }
        var items = components.queryItems ?? []
        if !items.contains(where: { $0.name == "native" }) {
            items.append(URLQueryItem(name: "native", value: "1"))
            components.queryItems = items
        }
        return components.url ?? fileURL
    }

    private static func resolveCandidatePath(
        _ url: URL,
        fileExists: (String) -> Bool
    ) -> RendererSource? {
        let indexInsideDir = url.appendingPathComponent("index.html", isDirectory: false)
        if fileExists(indexInsideDir.path) {
            return .localFile(
                htmlURL: appendNativeQuery(to: indexInsideDir),
                readAccessDirectory: url
            )
        }
        if fileExists(url.path) {
            return .localFile(
                htmlURL: appendNativeQuery(to: url),
                readAccessDirectory: url.deletingLastPathComponent()
            )
        }
        return nil
    }

    private static func findRepoRenderer(
        startingAt startDir: URL,
        maxAscent: Int,
        fileExists: (String) -> Bool
    ) -> URL? {
        var dir = startDir
        for _ in 0...maxAscent {
            let candidate = dir
                .appendingPathComponent("app", isDirectory: true)
                .appendingPathComponent("renderer", isDirectory: true)
                .appendingPathComponent("index.html", isDirectory: false)
                .standardizedFileURL
            if fileExists(candidate.path) {
                return candidate
            }
            let parent = dir.deletingLastPathComponent()
            if parent.path == dir.path { break }
            dir = parent
        }
        return nil
    }

    private static func nonEmpty(_ value: String?) -> String? {
        guard let trimmed = value?.trimmingCharacters(in: .whitespacesAndNewlines), !trimmed.isEmpty else {
            return nil
        }
        return trimmed
    }
}

/// Locates the offline Skin Workshop HTML entry point:
/// 1. Bundled `.app` resource `Contents/Resources/workshop/index.html`
/// 2. Repository-relative `workshop/index.html` (walking upward from executable & cwd, covering `../../workshop/index.html`)
public enum WorkshopLocator {
    public static func resolve(
        bundleResourceURL: URL? = Bundle.main.resourceURL,
        executableURL: URL? = Bundle.main.executableURL,
        currentDirectoryURL: URL = URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true),
        fileExists: (String) -> Bool = { FileManager.default.fileExists(atPath: $0) }
    ) -> URL? {
        // 1. Bundled Contents/Resources/workshop/index.html
        if let resURL = bundleResourceURL {
            let bundled = resURL
                .appendingPathComponent("workshop", isDirectory: true)
                .appendingPathComponent("index.html", isDirectory: false)
                .standardizedFileURL
            if fileExists(bundled.path) {
                return bundled
            }
        }

        // 2. Repository-relative workshop/index.html (walks upward up to 8 levels)
        var seeds: [URL] = []
        if let execDir = executableURL?.standardizedFileURL.deletingLastPathComponent() {
            seeds.append(execDir)
        }
        seeds.append(currentDirectoryURL.standardizedFileURL)

        for seed in seeds {
            var dir = seed
            for _ in 0...8 {
                let candidate = dir
                    .appendingPathComponent("workshop", isDirectory: true)
                    .appendingPathComponent("index.html", isDirectory: false)
                    .standardizedFileURL
                if fileExists(candidate.path) {
                    return candidate
                }
                let parent = dir.deletingLastPathComponent()
                if parent.path == dir.path { break }
                dir = parent
            }
        }
        return nil
    }
}
