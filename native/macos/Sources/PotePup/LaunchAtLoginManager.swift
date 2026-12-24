import Foundation
import ServiceManagement
import PotePupCore

/// Manages macOS Launch-at-Login using `SMAppService.mainApp` on macOS 13+ when bundled,
/// with a safe LaunchAgent fallback for ad-hoc/development builds so toggling never crashes.
final class LaunchAtLoginManager {
    enum Backend {
        case smAppService
        case launchAgent
        case disabled
    }

    static let shared = LaunchAtLoginManager()

    private let bundleIdentifier: String
    private let preferences: PreferencesStore

    init(
        bundleIdentifier: String = Bundle.main.bundleIdentifier ?? "com.chanke.potepup",
        preferences: PreferencesStore = .shared
    ) {
        self.bundleIdentifier = bundleIdentifier
        self.preferences = preferences
    }

    private var launchAgentURL: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Library/LaunchAgents", isDirectory: true)
            .appendingPathComponent("\(bundleIdentifier).plist")
    }

    private var isBundledApp: Bool {
        Bundle.main.bundleURL.pathExtension.lowercased() == "app"
    }

    var activeBackend: Backend {
        if #available(macOS 13.0, *), isBundledApp {
            let status = SMAppService.mainApp.status
            if status == .enabled || status == .requiresApproval {
                return .smAppService
            }
        }
        if FileManager.default.fileExists(atPath: launchAgentURL.path) {
            return .launchAgent
        }
        return .disabled
    }

    var isEnabled: Bool {
        activeBackend != .disabled
    }

    var statusNote: String? {
        if #available(macOS 13.0, *), isBundledApp, SMAppService.mainApp.status == .requiresApproval {
            return "需在系统设置中允许"
        }
        return nil
    }

    @discardableResult
    func setEnabled(_ enable: Bool) -> (success: Bool, message: String?) {
        if enable {
            if #available(macOS 13.0, *), isBundledApp {
                do {
                    try SMAppService.mainApp.register()
                    removeLaunchAgentIfPresent()
                    preferences.launchAtLoginPreference = true
                    let note = (SMAppService.mainApp.status == .requiresApproval)
                        ? "已提交系统登录项，请在“系统设置 → 通用 → 登录项”中允许。"
                        : nil
                    return (true, note)
                } catch {
                    // Common for ad-hoc signed / local builds: fall back to LaunchAgent plist safely.
                    if writeLaunchAgentPlist() {
                        preferences.launchAtLoginPreference = true
                        return (true, "开发/临时签名下已通过 LaunchAgent 启用开机自启。")
                    }
                    preferences.launchAtLoginPreference = false
                    return (false, "无法启用开机自启：\(error.localizedDescription)")
                }
            }

            if writeLaunchAgentPlist() {
                preferences.launchAtLoginPreference = true
                return (true, nil)
            }
            preferences.launchAtLoginPreference = false
            return (false, "无法写入 LaunchAgent 配置文件。")
        } else {
            var smError: Error?
            if #available(macOS 13.0, *), isBundledApp {
                let status = SMAppService.mainApp.status
                if status == .enabled || status == .requiresApproval {
                    do {
                        try SMAppService.mainApp.unregister()
                    } catch {
                        smError = error
                    }
                }
            }
            let removedAgent = removeLaunchAgentIfPresent()
            preferences.launchAtLoginPreference = false
            if let smError, !removedAgent {
                return (false, "取消开机自启时遇到系统提示：\(smError.localizedDescription)")
            }
            return (true, nil)
        }
    }

    /// Keeps LaunchAgent path synced if the user moved `PotePup.app` into `/Applications`.
    func refreshLaunchAgentPathIfNeeded() {
        if activeBackend == .launchAgent {
            _ = writeLaunchAgentPlist()
        }
    }

    private func writeLaunchAgentPlist() -> Bool {
        let fm = FileManager.default
        let url = launchAgentURL
        do {
            try fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            let programArguments: [String]
            if isBundledApp {
                programArguments = ["/usr/bin/open", "-a", Bundle.main.bundlePath]
            } else if let execPath = Bundle.main.executablePath {
                programArguments = [execPath]
            } else {
                return false
            }

            let plist: [String: Any] = [
                "Label": bundleIdentifier,
                "ProgramArguments": programArguments,
                "RunAtLoad": true,
                "KeepAlive": false
            ]
            let data = try PropertyListSerialization.data(fromPropertyList: plist, format: .xml, options: 0)
            try data.write(to: url, options: .atomic)
            return true
        } catch {
            return false
        }
    }

    @discardableResult
    private func removeLaunchAgentIfPresent() -> Bool {
        let fm = FileManager.default
        let url = launchAgentURL
        guard fm.fileExists(atPath: url.path) else { return true }
        do {
            try fm.removeItem(at: url)
            return true
        } catch {
            return false
        }
    }
}
