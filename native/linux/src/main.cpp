#ifdef __linux__

#include "audio_monitor.h"
#include "bridge.h"
#include "config.h"
#include "core_logic.h"
#include "input_monitor.h"
#include "overlay_window.h"
#include "tray_menu.h"

#include <X11/Xlib.h>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <fcntl.h>
#include <filesystem>
#include <gtk/gtk.h>
#include <string>
#include <sys/file.h>
#include <unistd.h>
#include <vector>

namespace {

using namespace potepup::linux_host;

std::string getExecutablePath() {
    char buf[4096] = {};
    const ssize_t len = readlink("/proc/self/exe", buf, sizeof(buf) - 1);
    if (len > 0) return std::string(buf, static_cast<size_t>(len));
    return "/usr/bin/potepup";
}

std::string locateRendererDirectory(const std::string& exePath) {
    namespace fs = std::filesystem;
    std::vector<fs::path> candidates;

    if (const char* envDir = std::getenv("POTEPUP_RENDERER_DIR"); envDir && *envDir) {
        candidates.emplace_back(envDir);
    }
    const fs::path exeDir = fs::path(exePath).parent_path();
    candidates.push_back(exeDir / "renderer");
    candidates.push_back("/usr/share/potepup/renderer");
    candidates.push_back(exeDir / "app" / "renderer");
    candidates.push_back(exeDir.parent_path() / "app" / "renderer");
    candidates.push_back(exeDir.parent_path().parent_path() / "app" / "renderer");
    candidates.push_back(exeDir.parent_path().parent_path().parent_path() / "app" / "renderer");

    for (const auto& dir : candidates) {
        std::error_code ec;
        if (fs::is_regular_file(dir / "index.html", ec)) {
            return fs::weakly_canonical(dir, ec).string();
        }
    }
    return "/usr/share/potepup/renderer";
}

double monotonicNow() {
    using clock = std::chrono::steady_clock;
    return std::chrono::duration<double>(clock::now().time_since_epoch()).count();
}

int acquireSingleInstanceLock() {
    const char* runtimeDir = std::getenv("XDG_RUNTIME_DIR");
    std::string lockPath = (runtimeDir && *runtimeDir)
        ? (std::string(runtimeDir) + "/potepup.lock")
        : ("/tmp/potepup-" + std::to_string(static_cast<unsigned>(getuid())) + ".lock");
    int fd = open(lockPath.c_str(), O_CREAT | O_RDWR, 0600);
    if (fd < 0) return -1;
    if (flock(fd, LOCK_EX | LOCK_NB) != 0) {
        close(fd);
        return -2;
    }
    return fd;
}

} // namespace

int main(int argc, char** argv) {
    const int lockFd = acquireSingleInstanceLock();
    if (lockFd == -2) {
        std::fprintf(stderr, "[PotePup] Another instance is already running.\n");
        return 0;
    }

    XInitThreads();
    gtk_init(&argc, &argv);

    const std::string exePath = getExecutablePath();
    const std::string rendererDir = locateRendererDirectory(exePath);
    const std::string configPath = defaultConfigFilePath();
    AppConfig config = loadConfigFromFile(configPath);
    config.launchAtLogin = isXdgAutostartEnabled();

    InputMonitor inputMonitor;
    AudioMonitor audioMonitor;
    TrayMenu trayMenu;
    WebKitBridge bridge;
    OverlayWindow window;

    auto persistAndRefresh = [&]() {
        saveConfigToFile(configPath, config);
        trayMenu.refresh(config);
    };

    auto applyScale = [&](double nextScale) {
        config.scale = clampScale(nextScale);
        window.setScale(config.scale);
        bridge.sendScale(config.scale, visualRatioForScale(config.scale));
        persistAndRefresh();
    };

    auto triggerFrisbeeThrow = [&](const std::string& mode,
                                   std::optional<double> vx,
                                   std::optional<double> vy) {
        const Rect2D home = window.envelopeRect();
        const Rect2D work = window.currentMonitorWorkArea();
        const double ratio = visualRatioForScale(config.scale);
        window.expandFrisbeeArena(false);
        const FrisbeeArenaLayout layout = buildActiveFrisbeeLayout(home, work, ratio);
        const FrisbeeThrowTarget target = pickFrisbeeThrowTarget(layout, mode, vx, vy);
        bridge.sendExpandAndThrowFrisbee(layout, target);
    };

    BridgeCallbacks bridgeCbs;
    bridgeCbs.onFrisbeeGrabStarted = [&]() {
        const Rect2D home = window.envelopeRect();
        const Rect2D work = window.currentMonitorWorkArea();
        window.expandFrisbeeArena(true);
        bridge.sendArenaLayout(buildActiveFrisbeeLayout(home, work, visualRatioForScale(config.scale)));
    };
    bridgeCbs.onFrisbeeThrown = [&]() {
        window.setFrisbeeChasingClickThrough();
    };
    bridgeCbs.onFrisbeeGrabCancelled = [&]() {
        window.collapseFrisbeeArena();
        const Rect2D home = window.envelopeRect();
        bridge.sendCollapseFrisbeeArena(
            buildInactiveFrisbeeLayout(home, visualRatioForScale(config.scale)), config.scale);
    };
    bridgeCbs.onRequestFrisbeeThrow = [&](const std::string& mode, std::optional<double> vx, std::optional<double> vy) {
        triggerFrisbeeThrow(mode, vx, vy);
    };
    bridgeCbs.onFrisbeeFinished = [&]() {
        window.collapseFrisbeeArena();
        const Rect2D home = window.envelopeRect();
        bridge.sendCollapseFrisbeeArena(
            buildInactiveFrisbeeLayout(home, visualRatioForScale(config.scale)), config.scale);
    };
    bridgeCbs.onJsError = [](const std::string& msg) {
        std::fprintf(stderr, "[PotePup JS Error] %s\n", msg.c_str());
    };

    GtkWidget* webView = bridge.createWebView(rendererDir, config, std::move(bridgeCbs));

    OverlayCallbacks winCbs;
    winCbs.onWheelZoom = [&](double nextScale) { applyScale(nextScale); };
    winCbs.onPositionChanged = [&](int x, int y) {
        config.windowX = x;
        config.windowY = y;
        config.hasSavedPosition = true;
        saveConfigToFile(configPath, config);
    };
    winCbs.onDragStateChanged = [&](bool dragging) { bridge.sendSetDragging(dragging); };
    winCbs.onRightClick = [&](GdkEventButton* ev) { trayMenu.popupAtEvent(config, ev); };
    winCbs.onDestroy = [&]() { gtk_main_quit(); };

    if (!window.create(config, webView, std::move(winCbs))) {
        if (lockFd >= 0) close(lockFd);
        return 1;
    }

    InputMonitorCallbacks inputCbs;
    inputCbs.getEnvelopeRect = [&]() { return window.envelopeRect(); };
    inputCbs.getScreenSize = [&]() { return window.currentMonitorSize(); };
    inputCbs.getScale = [&]() { return config.scale; };
    inputMonitor.start(std::move(inputCbs));

    audioMonitor.start(config.autoHeadphonesOnMusic, [&](bool playing) {
        if (config.autoHeadphonesOnMusic) {
            bridge.sendMusicPlaying(playing);
        }
    });

    TrayCallbacks trayCbs;
    trayCbs.onSelectBreed = [&](Breed b) {
        config.breed = b;
        bridge.sendBreed(b);
        persistAndRefresh();
    };
    trayCbs.onSelectScale = [&](double s) { applyScale(s); };
    trayCbs.onThrowFrisbee = [&](const std::string& mode) {
        triggerFrisbeeThrow(mode, std::nullopt, std::nullopt);
    };
    trayCbs.onSelectKeyboardTheme = [&](const std::string& theme) {
        config.kbTheme = theme;
        bridge.sendOptions(config, config.hidden);
        persistAndRefresh();
    };
    trayCbs.onSelectAccessory = [&](const std::string& acc) {
        config.accessory = acc;
        bridge.sendOptions(config, config.hidden);
        persistAndRefresh();
    };
    trayCbs.onToggleBubbles = [&]() {
        config.showBubbles = !config.showBubbles;
        bridge.sendOptions(config, config.hidden);
        persistAndRefresh();
    };
    trayCbs.onToggleSound = [&]() {
        config.soundEnabled = !config.soundEnabled;
        config.soundProfile = config.soundEnabled ? "soft" : "off";
        bridge.sendOptions(config, config.hidden);
        persistAndRefresh();
    };
    trayCbs.onTogglePeripherals = [&]() {
        config.showPeripherals = !config.showPeripherals;
        bridge.sendOptions(config, config.hidden);
        persistAndRefresh();
    };
    trayCbs.onToggleRgb = [&]() {
        if (config.rgbMode == "off") config.rgbMode = "breathing";
        else if (config.rgbMode == "breathing") config.rgbMode = "rainbow";
        else config.rgbMode = "off";
        bridge.sendOptions(config, config.hidden);
        persistAndRefresh();
    };
    trayCbs.onToggleAutoHeadphones = [&]() {
        config.autoHeadphonesOnMusic = !config.autoHeadphonesOnMusic;
        audioMonitor.setEnabled(config.autoHeadphonesOnMusic);
        if (!config.autoHeadphonesOnMusic) bridge.sendMusicPlaying(false);
        persistAndRefresh();
    };
    trayCbs.onToggleHidden = [&]() {
        config.hidden = !config.hidden;
        window.setHidden(config.hidden);
        inputMonitor.setPaused(config.hidden);
        bridge.sendOptions(config, config.hidden);
        persistAndRefresh();
    };
    trayCbs.onToggleClickThrough = [&]() {
        config.clickThrough = !config.clickThrough;
        window.setClickThrough(config.clickThrough);
        bridge.sendOptions(config, config.hidden);
        persistAndRefresh();
    };
    trayCbs.onToggleObsGreenScreen = [&]() {
        config.obsGreenScreen = !config.obsGreenScreen;
        config.greenScreen = config.obsGreenScreen;
        window.setObsGreenScreen(config.obsGreenScreen);
        bridge.setObsGreenScreen(config.obsGreenScreen);
        bridge.sendOptions(config, config.hidden);
        persistAndRefresh();
    };
    trayCbs.onToggleLaunchAtLogin = [&]() {
        config.launchAtLogin = !config.launchAtLogin;
        setXdgAutostartEnabled(config.launchAtLogin, exePath);
        persistAndRefresh();
    };
    trayCbs.onResetPosition = [&]() { window.resetPosition(); };
    trayCbs.onCheckUpdates = [&]() {
        GtkWidget* dlg = gtk_message_dialog_new(
            GTK_WINDOW(window.widget()),
            GTK_DIALOG_DESTROY_WITH_PARENT,
            GTK_MESSAGE_INFO,
            GTK_BUTTONS_OK,
            "PotePup Linux v0.2.0\n\n%s\n\xE8\xAF\xB7\xE5\x89\x8D\xE5\xBE\x80 GitHub Releases \xE6\x9F\xA5\xE7\x9C\x8B\xE6\x9C\x80\xE6\x96\xB0\xE7\x89\x88\xE6\x9C\xAC\xE3\x80\x82",
            inputMonitor.statusSummary().c_str());
        gtk_dialog_run(GTK_DIALOG(dlg));
        gtk_widget_destroy(dlg);
    };
    trayCbs.onQuit = [&]() {
        saveConfigToFile(configPath, config);
        gtk_main_quit();
    };
    trayMenu.install(config, std::move(trayCbs));

    // 60Hz GTK main-loop pump for coalesced input batches + Alt drag-unlock polling
    struct PumpContext {
        WebKitBridge* bridge;
        InputMonitor* input;
        OverlayWindow* window;
        AppConfig* cfg;
    } pumpCtx{&bridge, &inputMonitor, &window, &config};

    const guint pumpTimerId = g_timeout_add(16, +[](gpointer data) -> gboolean {
        auto* ctx = static_cast<PumpContext*>(data);
        ctx->window->setAltModifierPressed(ctx->input->isAltPressed());
        if (ctx->bridge->isReady() && !ctx->cfg->hidden) {
            if (auto batch = ctx->input->popReadyBatch(monotonicNow())) {
                ctx->bridge->sendBatchInput(*batch, [input = ctx->input]() {
                    input->completeInFlight();
                });
            }
        }
        return G_SOURCE_CONTINUE;
    }, &pumpCtx);

    gtk_main();

    g_source_remove(pumpTimerId);
    audioMonitor.stop();
    inputMonitor.stop();
    trayMenu.uninstall();
    bridge.shutdown();
    window.destroy();
    if (lockFd >= 0) close(lockFd);
    return 0;
}

#endif // __linux__
