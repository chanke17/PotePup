#ifdef __linux__

#include "audio_monitor.h"
#include "bridge.h"
#include "config.h"
#include "core_logic.h"
#include "input_monitor.h"
#include "overlay_window.h"
#include "settings_dialog.h"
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

std::string parseInitialPackArg(int argc, char** argv) {
    for (int i = 1; i < argc; ++i) {
        if (!argv[i] || argv[i][0] == '-') continue;
        std::filesystem::path p(argv[i]);
        const std::string ext = p.extension().string();
        if (ext == ".potepup" || ext == ".potepup-kb" || ext == ".json" || ext == ".zip") {
            std::error_code ec;
            if (std::filesystem::is_regular_file(p, ec)) {
                return std::filesystem::weakly_canonical(p, ec).string();
            }
        }
    }
    return "";
}

void openUriInDefaultBrowser(GtkWindow* parent, const std::string& uri) {
    GError* err = nullptr;
    if (!gtk_show_uri_on_window(parent, uri.c_str(), GDK_CURRENT_TIME, &err)) {
        if (err) g_error_free(err);
        // Fallback for minimal environments without gvfs
        std::string cmd = "xdg-open '" + uri + "' >/dev/null 2>&1 &";
        int rc = std::system(cmd.c_str());
        (void)rc;
    }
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

    const std::string cliPack = parseInitialPackArg(argc, argv);
    if (!cliPack.empty()) {
        config.customSkinPath = cliPack;
    }

    InputMonitor inputMonitor;
    AudioMonitor audioMonitor;
    TrayMenu trayMenu;
    SettingsDialog settingsDialog;
    WebKitBridge bridge;
    OverlayWindow window;

    auto persistAndRefresh = [&]() {
        saveConfigToFile(configPath, config);
        trayMenu.refresh(config);
        settingsDialog.syncFromConfig(config);
    };

    auto applyScale = [&](double nextScale) {
        config.scale = clampScale(nextScale);
        window.setScale(config.scale);
        bridge.sendScale(config.scale, visualRatioForScale(config.scale));
        persistAndRefresh();
    };

    auto openWorkshop = [&]() {
        const std::string wsHtml = locateWorkshopIndexHtml(exePath);
        if (!wsHtml.empty()) {
            gchar* uri = g_filename_to_uri(wsHtml.c_str(), nullptr, nullptr);
            if (uri) {
                openUriInDefaultBrowser(GTK_WINDOW(window.widget()), uri);
                g_free(uri);
                return;
            }
        }
        openUriInDefaultBrowser(GTK_WINDOW(window.widget()), "https://chanke17.github.io/PotePup/workshop/");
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

    auto checkUpdates = [&]() {
        GtkWidget* dlg = gtk_message_dialog_new(
            GTK_WINDOW(window.widget()),
            GTK_DIALOG_DESTROY_WITH_PARENT,
            GTK_MESSAGE_INFO,
            GTK_BUTTONS_OK,
            "PotePup Linux / UOS v0.2.0\n\n%s\n%s\n\n\xE8\xAF\xB7\xE5\x89\x8D\xE5\xBE\x80 GitHub Releases \xE6\x9F\xA5\xE7\x9C\x8B\xE6\x9C\x80\xE6\x96\xB0\xE7\x89\x88\xE6\x9C\xAC\xE3\x80\x82",
            inputMonitor.statusSummary().c_str(),
            bridge.runtimeSummary().c_str());
        gtk_dialog_run(GTK_DIALOG(dlg));
        gtk_widget_destroy(dlg);
    };

    auto openSettings = [&]() {
        SettingsCallbacks cbs;
        cbs.onSelectBreed = [&](Breed b) {
            config.breed = b;
            bridge.sendBreed(b);
            persistAndRefresh();
        };
        cbs.onImportSkinPack = [&](const std::string& path) {
            if (bridge.sendImportPackFile(path)) {
                config.customSkinPath = path;
                persistAndRefresh();
            }
        };
        cbs.onOpenWorkshop = openWorkshop;
        cbs.onChangeScale = [&](double s) { applyScale(s); };
        cbs.onChangeOpacity = [&](double op) {
            config.opacity = clampOpacity(op);
            window.setOpacity(config.opacity);
            persistAndRefresh();
        };
        cbs.onToggleHorizontalFlip = [&](bool v) {
            config.horizontalFlip = v;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleStickerOutline = [&](bool v) {
            config.stickerOutline = v;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleShowPeripherals = [&](bool v) {
            config.showPeripherals = v;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onSelectKbTheme = [&](const std::string& theme) {
            config.kbTheme = theme;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onSelectRgbMode = [&](const std::string& mode) {
            config.rgbMode = mode;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onSelectAccessory = [&](const std::string& acc) {
            config.accessory = acc;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleShowBubbles = [&](bool v) {
            config.showBubbles = v;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleMouseBubbles = [&](bool v) {
            config.mouseClickBubbles = v;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onSelectSoundProfile = [&](const std::string& profile) {
            config.soundProfile = profile;
            config.soundEnabled = (profile != "off");
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onChangeSoundVolume = [&](double vol) {
            config.soundVolume = clampDouble(vol, 0.0, 1.0);
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleAutoHeadphones = [&](bool v) {
            config.autoHeadphonesOnMusic = v;
            audioMonitor.setEnabled(config.autoHeadphonesOnMusic);
            if (!config.autoHeadphonesOnMusic) bridge.sendMusicPlaying(false);
            persistAndRefresh();
        };
        cbs.onToggleIdleAutoPant = [&](bool v) {
            config.idleAutoPant = v;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleHeadPat = [&](bool v) {
            config.enableHeadPat = v;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleLiftReaction = [&](bool v) {
            config.enableLiftReaction = v;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleIdleNap = [&](bool v) {
            config.enableIdleNap = v;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleFastTypingMood = [&](bool v) {
            config.enableFastTypingMood = v;
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onThrowFrisbee = [&](const std::string& mode) {
            triggerFrisbeeThrow(mode, std::nullopt, std::nullopt);
        };
        cbs.onToggleAlwaysOnTop = [&](bool v) {
            config.alwaysOnTop = v;
            window.setAlwaysOnTop(config.alwaysOnTop);
            persistAndRefresh();
        };
        cbs.onToggleClickThrough = [&](bool v) {
            config.clickThrough = v;
            window.setClickThrough(config.clickThrough);
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleHidden = [&](bool v) {
            config.hidden = v;
            window.setHidden(config.hidden);
            inputMonitor.setPaused(config.hidden);
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onResetPosition = [&]() { window.resetPosition(); };
        cbs.onToggleObsGreenScreen = [&](bool v) {
            config.obsGreenScreen = v;
            config.greenScreen = v;
            window.setObsGreenScreen(config.obsGreenScreen);
            bridge.setObsGreenScreen(config.obsGreenScreen);
            bridge.sendOptions(config, config.hidden);
            persistAndRefresh();
        };
        cbs.onToggleLaunchAtLogin = [&](bool v) {
            config.launchAtLogin = v;
            setXdgAutostartEnabled(config.launchAtLogin, exePath);
            persistAndRefresh();
        };
        cbs.onSelectLanguage = [&](const std::string& lang) {
            config.language = normalizeLanguage(lang);
            persistAndRefresh();
        };
        cbs.onCheckUpdates = checkUpdates;

        const std::string summary = inputMonitor.statusSummary() + " · " + bridge.runtimeSummary();
        settingsDialog.show(config, summary, std::move(cbs));
    };

    BridgeCallbacks bridgeCbs;
    bridgeCbs.onReady = [&]() {
        if (!config.customSkinPath.empty()) {
            bridge.sendImportPackFile(config.customSkinPath);
        }
    };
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
    if (!webView) {
        if (lockFd >= 0) close(lockFd);
        return 1;
    }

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
    trayCbs.onSelectBreed = [&](Breed b) {
        config.breed = b;
        bridge.sendBreed(b);
        persistAndRefresh();
    };
    trayCbs.onThrowFrisbee = [&]() {
        triggerFrisbeeThrow("auto", std::nullopt, std::nullopt);
    };
    trayCbs.onOpenSettings = openSettings;
    trayCbs.onOpenWorkshop = openWorkshop;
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
    settingsDialog.close();
    audioMonitor.stop();
    inputMonitor.stop();
    trayMenu.uninstall();
    bridge.shutdown();
    window.destroy();
    if (lockFd >= 0) close(lockFd);
    return 0;
}

#endif // __linux__
