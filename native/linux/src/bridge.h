#pragma once

#include "config.h"
#include "core_logic.h"
#include "webkit_loader.h"

#include <atomic>
#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <vector>

#if defined(__linux__) && !defined(POTEPUP_PURE_LOGIC_TEST)
#include <gtk/gtk.h>
#endif

namespace potepup::linux_host {

struct RendererMessage {
    std::string type;
    std::string mode;
    std::optional<double> vx;
    std::optional<double> vy;
    std::string message;
};

struct BridgeScriptBuilder {
    static std::string jsString(const std::string& value);
    static std::string buildBatchInput(const InputBatch& batch);
    static std::string buildSetBreed(Breed breed);
    static std::string buildSetScale(double scale, double visualRatio);
    static std::string buildSetMusicPlaying(bool playing);
    static std::string buildSetOptions(const AppConfig& cfg, bool paused = false);
    static std::string buildThrowFrisbee(const FrisbeeThrowTarget& target);
    static std::string buildSetArenaLayout(const FrisbeeArenaLayout& layout);
    static std::string buildSetDragging(bool dragging);
    static std::string buildObsGreenScreen(bool enabled);
    static std::string buildInitialSync(const AppConfig& cfg, bool musicPlaying);
    static std::string buildErrorTrapScript(bool stringifyMessages = false);
    static std::string buildImportPackFromBase64(const std::string& fileName, const std::string& base64Payload);
};

RendererMessage parseRendererMessage(const std::string& json);

#if defined(__linux__) && !defined(POTEPUP_PURE_LOGIC_TEST)

struct BridgeCallbacks {
    std::function<void()> onReady;
    std::function<void()> onFrisbeeGrabStarted;
    std::function<void()> onFrisbeeThrown;
    std::function<void()> onFrisbeeGrabCancelled;
    std::function<void(const std::string& mode, std::optional<double> vx, std::optional<double> vy)> onRequestFrisbeeThrow;
    std::function<void()> onFrisbeeFinished;
    std::function<void(const std::string& msg)> onJsError;
};

class WebKitBridge {
public:
    WebKitBridge();
    ~WebKitBridge();

    WebKitBridge(const WebKitBridge&) = delete;
    WebKitBridge& operator=(const WebKitBridge&) = delete;

    GtkWidget* createWebView(const std::string& rendererDir,
                             const AppConfig& initialConfig,
                             BridgeCallbacks callbacks);
    void shutdown();

    std::string runtimeSummary() const;
    void setObsGreenScreen(bool enabled);
    void sendBatchInput(const InputBatch& batch, std::function<void()> onComplete = nullptr);
    void sendBreed(Breed breed);
    void sendScale(double scale, double visualRatio);
    void sendMusicPlaying(bool playing);
    void sendOptions(const AppConfig& cfg, bool paused = false);
    void sendSetDragging(bool dragging);
    void sendArenaLayout(const FrisbeeArenaLayout& layout);
    void sendThrowFrisbee(const FrisbeeThrowTarget& target);
    void sendExpandAndThrowFrisbee(const FrisbeeArenaLayout& layout, const FrisbeeThrowTarget& target);
    void sendCollapseFrisbeeArena(const FrisbeeArenaLayout& layout, double scale);
    bool sendImportPackFile(const std::string& filePath);

    bool isReady() const { return ready_; }

private:
    static void onScriptMessageReceived(WebKitUserContentManagerHandle* manager,
                                        WebKitJavascriptResultHandle* jsResult,
                                        gpointer userData);
    static void onLoadChanged(WebKitWebViewHandle* webView,
                              int loadEvent,
                              gpointer userData);
    static gboolean onReadyFallbackTimeout(gpointer userData);
    static void onEvalFinished(GObject* sourceObject, GAsyncResult* res, gpointer userData);

    void handleMessageJson(const std::string& jsonText);
    void completeHandshake();
    void executeScript(const std::string& script, std::function<void()> onComplete = nullptr);
    void applyBackgroundColor();

    WebKitWebViewHandle* webView_ = nullptr;
    AppConfig currentConfig_;
    BridgeCallbacks callbacks_;
    bool obsGreenScreen_ = false;
    bool musicPlaying_ = false;
    bool ready_ = false;
    std::shared_ptr<std::atomic<bool>> alive_ = std::make_shared<std::atomic<bool>>(true);
    guint fallbackTimerId_ = 0;
    std::vector<std::string> pendingScripts_;
};

#endif // __linux__ && !POTEPUP_PURE_LOGIC_TEST

} // namespace potepup::linux_host
