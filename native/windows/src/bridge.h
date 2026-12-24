#pragma once

#include "config.h"
#include "core_logic.h"

#include <atomic>
#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <vector>

#if defined(_WIN32) && !defined(POTEPUP_PURE_LOGIC_TEST)
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <objbase.h>
interface ICoreWebView2;
interface ICoreWebView2Controller;
interface ICoreWebView2Environment;
#endif

namespace potepup::win {

// ---------------------------------------------------------------------------
// Pure C++17 Bridge Script Builder & Renderer Message Parser (Testable on all OS)
// ---------------------------------------------------------------------------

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
    static std::string buildWebView2BridgeShim();
    static std::string buildImportPackFromBase64(const std::string& fileName, const std::string& base64Payload);
};

RendererMessage parseRendererMessage(const std::string& json);

// ---------------------------------------------------------------------------
// Windows WebView2 Bridge Host
// ---------------------------------------------------------------------------

#if defined(_WIN32) && !defined(POTEPUP_PURE_LOGIC_TEST)

struct BridgeCallbacks {
    std::function<void()> onReady;
    std::function<void()> onFrisbeeGrabStarted;
    std::function<void()> onFrisbeeThrown;
    std::function<void()> onFrisbeeGrabCancelled;
    std::function<void(const std::string& mode, std::optional<double> vx, std::optional<double> vy)> onRequestFrisbeeThrow;
    std::function<void()> onFrisbeeFinished;
    std::function<void(const std::string& msg)> onJsError;
};

class WebView2Bridge {
public:
    WebView2Bridge();
    ~WebView2Bridge();

    WebView2Bridge(const WebView2Bridge&) = delete;
    WebView2Bridge& operator=(const WebView2Bridge&) = delete;

    bool initialize(HWND hostHwnd,
                    const std::wstring& rendererDir,
                    const AppConfig& initialConfig,
                    BridgeCallbacks callbacks);
    void shutdown();

    void resizeToHost(int width, int height);
    void setVisible(bool visible);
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
    void onEnvironmentCreated(HRESULT result, ICoreWebView2Environment* env);
    void onControllerCreated(HRESULT result, ICoreWebView2Controller* controller);
    void handleWebMessage(const std::string& jsonText);
    void executeScript(const std::string& utf8Script, std::function<void()> onComplete = nullptr);
    void applyBackgroundColor();

    HWND hostHwnd_ = nullptr;
    std::wstring rendererDir_;
    AppConfig currentConfig_;
    BridgeCallbacks callbacks_;
    bool obsGreenScreen_ = false;
    bool musicPlaying_ = false;
    bool ready_ = false;
    std::shared_ptr<std::atomic<bool>> alive_ = std::make_shared<std::atomic<bool>>(true);
    std::vector<std::string> pendingScripts_;

    ICoreWebView2Environment* env_ = nullptr;
    ICoreWebView2Controller* controller_ = nullptr;
    ICoreWebView2* webview_ = nullptr;
};

#endif // _WIN32 && !POTEPUP_PURE_LOGIC_TEST

} // namespace potepup::win
