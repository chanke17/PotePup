#ifdef _WIN32

#include "audio_monitor.h"
#include "bridge.h"
#include "config.h"
#include "core_logic.h"
#include "input_monitor.h"
#include "overlay_window.h"
#include "tray_menu.h"

#include <chrono>
#include <filesystem>
#include <objbase.h>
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

double monotonicNow() {
    using clock = std::chrono::steady_clock;
    return std::chrono::duration<double>(clock::now().time_since_epoch()).count();
}

} // namespace

int WINAPI wWinMain(HINSTANCE hInstance, HINSTANCE, PWSTR, int) {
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

    InputMonitor inputMonitor;
    AudioMonitor audioMonitor;
    TrayMenu trayMenu;
    WebView2Bridge bridge;
    OverlayWindow window;

    auto persistConfig = [&]() {
        saveConfigToFile(configPath, config);
    };

    auto applyScale = [&](double nextScale) {
        config.scale = clampScale(nextScale);
        window.setScale(config.scale);
        bridge.sendScale(config.scale, visualRatioForScale(config.scale));
        persistConfig();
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
        persistConfig();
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
    trayCbs.onSelectBreed = [&](Breed b) {
        config.breed = b;
        bridge.sendBreed(b);
        persistConfig();
    };
    trayCbs.onSelectScale = [&](double s) { applyScale(s); };
    trayCbs.onThrowFrisbee = [&](const std::string& mode) {
        triggerFrisbeeThrow(mode, std::nullopt, std::nullopt);
    };
    trayCbs.onSelectKeyboardTheme = [&](const std::string& theme) {
        config.kbTheme = theme;
        bridge.sendOptions(config, config.hidden);
        persistConfig();
    };
    trayCbs.onSelectAccessory = [&](const std::string& acc) {
        config.accessory = acc;
        bridge.sendOptions(config, config.hidden);
        persistConfig();
    };
    trayCbs.onToggleBubbles = [&]() {
        config.showBubbles = !config.showBubbles;
        bridge.sendOptions(config, config.hidden);
        persistConfig();
    };
    trayCbs.onToggleSound = [&]() {
        config.soundEnabled = !config.soundEnabled;
        config.soundProfile = config.soundEnabled ? "soft" : "off";
        bridge.sendOptions(config, config.hidden);
        persistConfig();
    };
    trayCbs.onTogglePeripherals = [&]() {
        config.showPeripherals = !config.showPeripherals;
        bridge.sendOptions(config, config.hidden);
        persistConfig();
    };
    trayCbs.onToggleRgb = [&]() {
        if (config.rgbMode == "off") config.rgbMode = "breathing";
        else if (config.rgbMode == "breathing") config.rgbMode = "rainbow";
        else config.rgbMode = "off";
        bridge.sendOptions(config, config.hidden);
        persistConfig();
    };
    trayCbs.onToggleAutoHeadphones = [&]() {
        config.autoHeadphonesOnMusic = !config.autoHeadphonesOnMusic;
        audioMonitor.setEnabled(config.autoHeadphonesOnMusic);
        if (!config.autoHeadphonesOnMusic) bridge.sendMusicPlaying(false);
        persistConfig();
    };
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
    trayCbs.onToggleObsGreenScreen = [&]() {
        config.obsGreenScreen = !config.obsGreenScreen;
        config.greenScreen = config.obsGreenScreen;
        window.setObsGreenScreen(config.obsGreenScreen);
        bridge.setObsGreenScreen(config.obsGreenScreen);
        bridge.sendOptions(config, config.hidden);
        persistConfig();
    };
    trayCbs.onToggleLaunchAtLogin = [&]() {
        config.launchAtLogin = !config.launchAtLogin;
        setWindowsLaunchAtLogin(config.launchAtLogin, exePath);
        persistConfig();
    };
    trayCbs.onResetPosition = [&]() { window.resetPosition(); };
    trayCbs.onCheckUpdates = [&]() {
        MessageBoxW(
            window.hwnd(),
            L"PotePup Windows v0.2.0\n\n\x8BF7\x524D\x5F80 GitHub Releases \x67E5\x770B\x6700\x65B0\x7248\x672C\xFF08\x5E94\x7528\x5185\x81EA\x52A8\x66F4\x65B0\x5360\x4F4D\xFF09\x3002",
            L"PotePup \x68C0\x67E5\x66F4\x65B0",
            MB_OK | MB_ICONINFORMATION);
    };
    trayCbs.onQuit = [&]() {
        persistConfig();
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
