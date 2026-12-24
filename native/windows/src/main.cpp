#ifdef _WIN32

#include "audio_monitor.h"
#include "bridge.h"
#include "config.h"
#include "core_logic.h"
#include "input_monitor.h"
#include "overlay_window.h"
#include "settings_dialog.h"
#include "tray_menu.h"

#include <chrono>
#include <filesystem>
#include <objbase.h>
#include <shellapi.h>
#include <string>
#include <vector>

namespace {

using namespace potepup::win;

std::wstring getExecutablePath() {
    wchar_t buf[MAX_PATH] = {};
    const DWORD len = GetModuleFileNameW(nullptr, buf, MAX_PATH);
    return len > 0 ? std::wstring(buf, len) : L"PotePup.exe";
}

std::wstring locateRendererDirectory(const std::wstring& exePath) {
    namespace fs = std::filesystem;
    std::vector<fs::path> candidates;

    wchar_t envBuf[1024] = {};
    if (GetEnvironmentVariableW(L"POTEPUP_RENDERER_DIR", envBuf, 1024) > 0) {
        candidates.emplace_back(envBuf);
    }

    const fs::path exeDir = fs::path(exePath).parent_path();
    candidates.push_back(exeDir / L"renderer");
    candidates.push_back(exeDir / L"app" / L"renderer");
    candidates.push_back(exeDir.parent_path() / L"app" / L"renderer");
    candidates.push_back(exeDir.parent_path().parent_path() / L"app" / L"renderer");
    candidates.push_back(exeDir.parent_path().parent_path().parent_path() / L"app" / L"renderer");

    for (const auto& dir : candidates) {
        std::error_code ec;
        if (fs::is_regular_file(dir / L"index.html", ec)) {
            return fs::weakly_canonical(dir, ec).wstring();
        }
    }
    return (exeDir / L"renderer").wstring();
}

std::wstring locateWorkshopIndexHtml(const std::wstring& exePath) {
    namespace fs = std::filesystem;
    std::vector<fs::path> candidates;

    wchar_t envBuf[1024] = {};
    if (GetEnvironmentVariableW(L"POTEPUP_WORKSHOP_DIR", envBuf, 1024) > 0) {
        candidates.emplace_back(envBuf);
    }

    const fs::path exeDir = fs::path(exePath).parent_path();
    candidates.push_back(exeDir / L"workshop");
    candidates.push_back(exeDir.parent_path() / L"workshop");
    candidates.push_back(exeDir.parent_path().parent_path() / L"workshop");
    candidates.push_back(exeDir.parent_path().parent_path().parent_path() / L"workshop");

    for (const auto& dir : candidates) {
        std::error_code ec;
        const fs::path idx = dir / L"index.html";
        if (fs::is_regular_file(idx, ec)) {
            return fs::weakly_canonical(idx, ec).wstring();
        }
    }
    return L"";
}

std::string wideToUtf8(const std::wstring& ws) {
    if (ws.empty()) return "";
    const int len = WideCharToMultiByte(CP_UTF8, 0, ws.data(), static_cast<int>(ws.size()), nullptr, 0, nullptr, nullptr);
    if (len <= 0) return "";
    std::string out(static_cast<size_t>(len), '\0');
    WideCharToMultiByte(CP_UTF8, 0, ws.data(), static_cast<int>(ws.size()), out.data(), len, nullptr, nullptr);
    return out;
}

std::string parseInitialPackArg(PWSTR cmdLine) {
    if (!cmdLine || !*cmdLine) return "";
    int argc = 0;
    LPWSTR* argv = CommandLineToArgvW(cmdLine, &argc);
    if (!argv) return "";
    std::string found;
    for (int i = 0; i < argc; ++i) {
        std::wstring arg(argv[i]);
        if (arg.size() > 4 && arg[0] != L'-') {
            std::filesystem::path p(arg);
            auto ext = p.extension().wstring();
            for (auto& ch : ext) ch = static_cast<wchar_t>(towlower(ch));
            if (ext == L".potepup" || ext == L".potepup-kb" || ext == L".json" || ext == L".zip") {
                std::error_code ec;
                if (std::filesystem::is_regular_file(p, ec)) {
                    found = wideToUtf8(p.wstring());
                    break;
                }
            }
        }
    }
    LocalFree(argv);
    return found;
}

double monotonicNow() {
    using clock = std::chrono::steady_clock;
    return std::chrono::duration<double>(clock::now().time_since_epoch()).count();
}

} // namespace

int WINAPI wWinMain(HINSTANCE hInstance, HINSTANCE, PWSTR lpCmdLine, int) {
    // Single-instance guard
    HANDLE singleInstanceMutex = CreateMutexW(nullptr, TRUE, L"Local\\PotePupWindowsSingleInstance");
    if (GetLastError() == ERROR_ALREADY_EXISTS) {
        if (singleInstanceMutex) CloseHandle(singleInstanceMutex);
        return 0;
    }

    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    const HRESULT comHr = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);

    const std::wstring exePath = getExecutablePath();
    const std::wstring rendererDir = locateRendererDirectory(exePath);
    const std::string configPath = defaultConfigFilePath();
    AppConfig config = loadConfigFromFile(configPath);
    config.launchAtLogin = isWindowsLaunchAtLoginEnabled();

    const std::string cliPackPath = parseInitialPackArg(lpCmdLine);
    if (!cliPackPath.empty()) {
        config.customSkinPath = cliPackPath;
    }

    InputMonitor inputMonitor;
    AudioMonitor audioMonitor;
    TrayMenu trayMenu;
    SettingsDialog settingsDialog;
    WebView2Bridge bridge;
    OverlayWindow window;

    auto persistConfig = [&]() {
        saveConfigToFile(configPath, config);
        settingsDialog.syncFromConfig(config);
    };

    auto applyScale = [&](double nextScale) {
        config.scale = clampScale(nextScale);
        window.setScale(config.scale);
        bridge.sendScale(config.scale, visualRatioForScale(config.scale));
        persistConfig();
    };

    auto openWorkshop = [&]() {
        const std::wstring wsPath = locateWorkshopIndexHtml(exePath);
        if (!wsPath.empty()) {
            ShellExecuteW(window.hwnd(), L"open", wsPath.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
        } else {
            ShellExecuteW(window.hwnd(), L"open", L"https://chanke17.github.io/PotePup/workshop/", nullptr, nullptr, SW_SHOWNORMAL);
        }
    };

    auto triggerFrisbeeThrow = [&](const std::string& mode,
                                   std::optional<double> vx,
                                   std::optional<double> vy) {
        const Rect2D home = window.envelopeRect();
        const Rect2D work = window.currentMonitorWorkArea();
        const double ratio = visualRatioForScale(config.scale);
        window.expandFrisbeeArena(false);
        bridge.resizeToHost(static_cast<int>(work.width), static_cast<int>(work.height));
        const FrisbeeArenaLayout layout = buildActiveFrisbeeLayout(home, work, ratio);
        const FrisbeeThrowTarget target = pickFrisbeeThrowTarget(layout, mode, vx, vy);
        bridge.sendExpandAndThrowFrisbee(layout, target);
    };

    auto checkUpdates = [&]() {
        MessageBoxW(
            window.hwnd(),
            L"PotePup Windows v0.2.0\n\n\x8BF7\x524D\x5F80 GitHub Releases \x67E5\x770B\x6700\x65B0\x7248\x672C\x3002",
            L"PotePup \x68C0\x67E5\x66F4\x65B0",
            MB_OK | MB_ICONINFORMATION);
    };

    auto openSettings = [&]() {
        SettingsCallbacks cbs;
        cbs.onSelectBreed = [&](Breed b) {
            config.breed = b;
            bridge.sendBreed(b);
            persistConfig();
        };
        cbs.onImportSkinPack = [&](const std::string& path) {
            if (bridge.sendImportPackFile(path)) {
                config.customSkinPath = path;
                persistConfig();
            }
        };
        cbs.onOpenWorkshop = openWorkshop;
        cbs.onChangeScale = [&](double s) { applyScale(s); };
        cbs.onChangeOpacity = [&](double op) {
            config.opacity = clampOpacity(op);
            window.setOpacity(config.opacity);
            persistConfig();
        };
        cbs.onToggleHorizontalFlip = [&](bool v) {
            config.horizontalFlip = v;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleStickerOutline = [&](bool v) {
            config.stickerOutline = v;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleShowPeripherals = [&](bool v) {
            config.showPeripherals = v;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onSelectKbTheme = [&](const std::string& theme) {
            config.kbTheme = theme;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onSelectRgbMode = [&](const std::string& mode) {
            config.rgbMode = mode;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onSelectAccessory = [&](const std::string& acc) {
            config.accessory = acc;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleShowBubbles = [&](bool v) {
            config.showBubbles = v;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleMouseBubbles = [&](bool v) {
            config.mouseClickBubbles = v;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onSelectSoundProfile = [&](const std::string& profile) {
            config.soundProfile = profile;
            config.soundEnabled = (profile != "off");
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onChangeSoundVolume = [&](double vol) {
            config.soundVolume = clampDouble(vol, 0.0, 1.0);
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleAutoHeadphones = [&](bool v) {
            config.autoHeadphonesOnMusic = v;
            audioMonitor.setEnabled(config.autoHeadphonesOnMusic);
            if (!config.autoHeadphonesOnMusic) bridge.sendMusicPlaying(false);
            persistConfig();
        };
        cbs.onToggleIdleAutoPant = [&](bool v) {
            config.idleAutoPant = v;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleHeadPat = [&](bool v) {
            config.enableHeadPat = v;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleLiftReaction = [&](bool v) {
            config.enableLiftReaction = v;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleIdleNap = [&](bool v) {
            config.enableIdleNap = v;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleFastTypingMood = [&](bool v) {
            config.enableFastTypingMood = v;
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onThrowFrisbee = [&](const std::string& mode) {
            triggerFrisbeeThrow(mode, std::nullopt, std::nullopt);
        };
        cbs.onToggleAlwaysOnTop = [&](bool v) {
            config.alwaysOnTop = v;
            window.setAlwaysOnTop(config.alwaysOnTop);
            persistConfig();
        };
        cbs.onToggleClickThrough = [&](bool v) {
            config.clickThrough = v;
            window.setClickThrough(config.clickThrough);
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleHidden = [&](bool v) {
            config.hidden = v;
            window.setHidden(config.hidden);
            bridge.setVisible(!config.hidden);
            inputMonitor.setPaused(config.hidden);
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onResetPosition = [&]() { window.resetPosition(); };
        cbs.onToggleObsGreenScreen = [&](bool v) {
            config.obsGreenScreen = v;
            config.greenScreen = v;
            window.setObsGreenScreen(config.obsGreenScreen);
            bridge.setObsGreenScreen(config.obsGreenScreen);
            bridge.sendOptions(config, config.hidden);
            persistConfig();
        };
        cbs.onToggleLaunchAtLogin = [&](bool v) {
            config.launchAtLogin = v;
            setWindowsLaunchAtLogin(config.launchAtLogin, exePath);
            persistConfig();
        };
        cbs.onSelectLanguage = [&](const std::string& lang) {
            config.language = normalizeLanguage(lang);
            persistConfig();
        };
        cbs.onCheckUpdates = checkUpdates;

        settingsDialog.show(hInstance, window.hwnd(), config, std::move(cbs));
    };

    OverlayCallbacks winCbs;
    winCbs.onRawInput = [&](LPARAM lParam) {
        inputMonitor.handleRawInputMessage(lParam);
    };
    winCbs.onTrayMessage = [&](WPARAM wp, LPARAM lp) {
        trayMenu.handleTrayMessage(wp, lp, config);
    };
    winCbs.onAudioStateChanged = [&](bool playing) {
        if (config.autoHeadphonesOnMusic) {
            bridge.sendMusicPlaying(playing);
        }
    };
    winCbs.onWheelZoom = [&](double nextScale) {
        applyScale(nextScale);
    };
    winCbs.onPositionChanged = [&](int x, int y) {
        config.windowX = x;
        config.windowY = y;
        config.hasSavedPosition = true;
        saveConfigToFile(configPath, config);
    };
    winCbs.onSizeChanged = [&](int w, int h) {
        bridge.resizeToHost(w, h);
    };
    winCbs.onDragStateChanged = [&](bool dragging) {
        bridge.sendSetDragging(dragging);
    };
    winCbs.onTimerTick = [&]() {
        if (!bridge.isReady() || config.hidden) return;
        if (auto batch = inputMonitor.popReadyBatch(monotonicNow())) {
            bridge.sendBatchInput(*batch, [&]() {
                inputMonitor.completeInFlight();
            });
        }
    };
    winCbs.onDestroy = [&]() {
        settingsDialog.close();
        audioMonitor.stop();
        inputMonitor.stop();
        trayMenu.uninstall();
        bridge.shutdown();
    };

    if (!window.create(hInstance, config, std::move(winCbs))) {
        if (SUCCEEDED(comHr)) CoUninitialize();
        if (singleInstanceMutex) CloseHandle(singleInstanceMutex);
        return 1;
    }

    BridgeCallbacks bridgeCbs;
    bridgeCbs.onReady = [&]() {
        const Rect2D env = window.envelopeRect();
        bridge.resizeToHost(static_cast<int>(env.width), static_cast<int>(env.height));
        if (!config.customSkinPath.empty()) {
            bridge.sendImportPackFile(config.customSkinPath);
        }
    };
    bridgeCbs.onFrisbeeGrabStarted = [&]() {
        const Rect2D home = window.envelopeRect();
        const Rect2D work = window.currentMonitorWorkArea();
        window.expandFrisbeeArena(true);
        bridge.resizeToHost(static_cast<int>(work.width), static_cast<int>(work.height));
        bridge.sendArenaLayout(buildActiveFrisbeeLayout(home, work, visualRatioForScale(config.scale)));
    };
    bridgeCbs.onFrisbeeThrown = [&]() {
        window.setFrisbeeChasingClickThrough();
    };
    bridgeCbs.onFrisbeeGrabCancelled = [&]() {
        window.collapseFrisbeeArena();
        const Rect2D home = window.envelopeRect();
        bridge.resizeToHost(static_cast<int>(home.width), static_cast<int>(home.height));
        bridge.sendCollapseFrisbeeArena(
            buildInactiveFrisbeeLayout(home, visualRatioForScale(config.scale)), config.scale);
    };
    bridgeCbs.onRequestFrisbeeThrow = [&](const std::string& mode, std::optional<double> vx, std::optional<double> vy) {
        triggerFrisbeeThrow(mode, vx, vy);
    };
    bridgeCbs.onFrisbeeFinished = [&]() {
        window.collapseFrisbeeArena();
        const Rect2D home = window.envelopeRect();
        bridge.resizeToHost(static_cast<int>(home.width), static_cast<int>(home.height));
        bridge.sendCollapseFrisbeeArena(
            buildInactiveFrisbeeLayout(home, visualRatioForScale(config.scale)), config.scale);
    };

    bridge.initialize(window.hwnd(), rendererDir, config, std::move(bridgeCbs));

    InputMonitorCallbacks inputCbs;
    inputCbs.getEnvelopeRect = [&]() { return window.envelopeRect(); };
    inputCbs.getScreenSize = [&]() { return window.currentMonitorSize(); };
    inputCbs.getScale = [&]() { return config.scale; };
    inputCbs.onTryBeginDrag = [&](const Point2D& pt, bool alt) { return window.tryBeginDrag(pt, alt); };
    inputCbs.onDragMove = [&](const Point2D& pt) { window.updateDrag(pt); };
    inputCbs.onDragEnd = [&]() { window.endDrag(); };
    inputCbs.onWheelOverPet = [&](double delta) { applyScale(config.scale + delta); };
    inputCbs.onRightClickOverPet = [&](const Point2D& pt) {
        trayMenu.showContextMenu(config, static_cast<int>(pt.x), static_cast<int>(pt.y));
    };
    inputMonitor.start(window.hwnd(), std::move(inputCbs));

    audioMonitor.start(window.hwnd(), WM_POTEPUP_AUDIO_STATE, config.autoHeadphonesOnMusic);

    TrayCallbacks trayCbs;
    trayCbs.onToggleHidden = [&]() {
        config.hidden = !config.hidden;
        window.setHidden(config.hidden);
        bridge.setVisible(!config.hidden);
        inputMonitor.setPaused(config.hidden);
        bridge.sendOptions(config, config.hidden);
        persistConfig();
    };
    trayCbs.onToggleClickThrough = [&]() {
        config.clickThrough = !config.clickThrough;
        window.setClickThrough(config.clickThrough);
        bridge.sendOptions(config, config.hidden);
        persistConfig();
    };
    trayCbs.onSelectBreed = [&](Breed b) {
        config.breed = b;
        bridge.sendBreed(b);
        persistConfig();
    };
    trayCbs.onThrowFrisbee = [&]() {
        triggerFrisbeeThrow("auto", std::nullopt, std::nullopt);
    };
    trayCbs.onOpenSettings = openSettings;
    trayCbs.onOpenWorkshop = openWorkshop;
    trayCbs.onQuit = [&]() {
        saveConfigToFile(configPath, config);
        PostMessageW(window.hwnd(), WM_CLOSE, 0, 0);
    };
    trayMenu.install(window.hwnd(), WM_POTEPUP_TRAY, std::move(trayCbs));

    MSG msg{};
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }

    if (SUCCEEDED(comHr)) CoUninitialize();
    if (singleInstanceMutex) CloseHandle(singleInstanceMutex);
    return static_cast<int>(msg.wParam);
}

#endif // _WIN32
