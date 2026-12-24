#include "bridge.h"
#include "ui_model.h"

#include <atomic>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <locale>
#include <sstream>

#if defined(_WIN32) && !defined(POTEPUP_PURE_LOGIC_TEST)
#include <objbase.h>
#include <WebView2.h>
#endif

namespace potepup::win {

// ---------------------------------------------------------------------------
// Pure C++17 BridgeScriptBuilder
// ---------------------------------------------------------------------------

std::string BridgeScriptBuilder::jsString(const std::string& value) {
    std::string out;
    out.reserve(value.size() + 2);
    out.push_back('"');
    for (unsigned char c : value) {
        switch (c) {
            case '\\': out += "\\\\"; break;
            case '"':  out += "\\\""; break;
            case '\n': out += "\\n";  break;
            case '\r': out += "\\r";  break;
            case '\t': out += "\\t";  break;
            default:
                if (c < 0x20) {
                    char buf[8];
                    std::snprintf(buf, sizeof(buf), "\\u%04x", static_cast<unsigned>(c));
                    out += buf;
                } else {
                    out.push_back(static_cast<char>(c));
                }
                break;
        }
    }
    out.push_back('"');
    return out;
}

std::string BridgeScriptBuilder::buildBatchInput(const InputBatch& batch) {
    if (batch.isEmpty()) return "";

    std::ostringstream payload;
    payload.imbue(std::locale::classic());
    payload << std::fixed << std::setprecision(4);

    std::ostringstream fallback;
    fallback.imbue(std::locale::classic());
    fallback << std::fixed << std::setprecision(4);

    payload << "{";
    bool needComma = false;
    if (batch.mouseMove.has_value()) {
        payload << "\"mouse\":{\"nx\":" << batch.mouseMove->nx
                << ",\"ny\":" << batch.mouseMove->ny << "}";
        fallback << "b.onMouseMove?.(" << batch.mouseMove->nx << "," << batch.mouseMove->ny << ");";
        needComma = true;
    }

    if (needComma) payload << ",";
    payload << "\"events\":[";
    for (size_t i = 0; i < batch.events.size(); ++i) {
        if (i > 0) payload << ",";
        const auto& ev = batch.events[i];
        switch (ev.kind) {
            case DiscreteInputEvent::Kind::KeyDown: {
                const std::string c = jsString(ev.code);
                if (!ev.label.empty()) {
                    const std::string l = jsString(ev.label);
                    payload << "{\"t\":\"keyDown\",\"code\":" << c << ",\"label\":" << l << "}";
                    fallback << "b.onKeyDown?.(" << c << "," << l << ");";
                } else {
                    payload << "{\"t\":\"keyDown\",\"code\":" << c << "}";
                    fallback << "b.onKeyDown?.(" << c << ");";
                }
                break;
            }
            case DiscreteInputEvent::Kind::KeyUp: {
                const std::string c = jsString(ev.code);
                payload << "{\"t\":\"keyUp\",\"code\":" << c << "}";
                fallback << "b.onKeyUp?.(" << c << ");";
                break;
            }
            case DiscreteInputEvent::Kind::MouseDown: {
                const std::string b = jsString(mouseButtonToString(ev.button));
                payload << "{\"t\":\"mouseDown\",\"button\":" << b << "}";
                fallback << "b.onMouseDown?.(" << b << ");";
                break;
            }
            case DiscreteInputEvent::Kind::MouseUp: {
                const std::string b = jsString(mouseButtonToString(ev.button));
                payload << "{\"t\":\"mouseUp\",\"button\":" << b << "}";
                fallback << "b.onMouseUp?.(" << b << ");";
                break;
            }
        }
    }
    payload << "]}";

    return "(function(b){if(!b)return;if(b.batchInput){b.batchInput(" +
           payload.str() + ");}else{" + fallback.str() + "}})(window.PotePupBridge);";
}

std::string BridgeScriptBuilder::buildSetBreed(Breed breed) {
    return "window.PotePupBridge?.setBreed?.(" + jsString(breedToId(breed)) + ");";
}

std::string BridgeScriptBuilder::buildSetScale(double scale, double visualRatio) {
    const double clampedScale = clampScale(scale);
    const double clampedRatio = clampDouble(visualRatio, 0.1, 1.0);
    std::ostringstream oss;
    oss.imbue(std::locale::classic());
    oss << std::fixed;
    oss << "(function(b){var st=document.getElementById(\"pet-stage\");"
           "if(b&&typeof b.setScale===\"function\"){if(st&&st.dataset&&st.dataset.ppFallbackScale===\"1\")"
           "{st.style.transform=\"\";delete st.dataset.ppFallbackScale;}b.setScale("
        << std::setprecision(4) << clampedScale << ","
        << std::setprecision(5) << clampedRatio
        << ");return;}var el=st||document.getElementById(\"pet-scale-box\")||document.body;"
           "if(el){if(el.dataset)el.dataset.ppFallbackScale=\"1\";el.style.transition=\"none\";"
           "el.style.transformOrigin=\"center center\";el.style.willChange=\"transform\";"
           "el.style.transform=\"translate3d(0,0,0) scale3d("
        << std::setprecision(5) << clampedRatio << "," << clampedRatio
        << ",1)\";}})(window.PotePupBridge);";
    return oss.str();
}

std::string BridgeScriptBuilder::buildSetMusicPlaying(bool playing) {
    return std::string("window.PotePupBridge?.setMusicPlaying?.(") + (playing ? "true" : "false") + ");";
}

std::string BridgeScriptBuilder::buildSetOptions(const AppConfig& cfg, bool paused) {
    std::ostringstream oss;
    oss.imbue(std::locale::classic());
    oss << std::fixed << std::setprecision(3);
    const bool gs = cfg.greenScreen || cfg.obsGreenScreen;
    oss << "window.PotePupBridge?.setOptions?.({"
        << "\"showBubbles\":" << (cfg.showBubbles ? "true" : "false") << ","
        << "\"mouseClickBubbles\":" << (cfg.mouseClickBubbles ? "true" : "false") << ","
        << "\"scale\":1.000,"
        << "\"eyeScale\":" << std::setprecision(2) << clampDouble(cfg.eyeScale, 0.75, 1.65) << ","
        << "\"clickThrough\":" << (cfg.clickThrough ? "true" : "false") << ","
        << "\"idleAutoPant\":" << (cfg.idleAutoPant ? "true" : "false") << ","
        << "\"showPeripherals\":" << (cfg.showPeripherals ? "true" : "false") << ","
        << "\"soundEnabled\":" << (cfg.soundEnabled ? "true" : "false") << ","
        << "\"soundProfile\":" << jsString(cfg.soundProfile) << ","
        << "\"soundVolume\":" << std::setprecision(2) << clampDouble(cfg.soundVolume, 0.0, 1.0) << ","
        << "\"horizontalFlip\":" << (cfg.horizontalFlip ? "true" : "false") << ","
        << "\"stickerOutline\":" << (cfg.stickerOutline ? "true" : "false") << ","
        << "\"greenScreen\":" << (gs ? "true" : "false") << ","
        << "\"enableHeadPat\":" << (cfg.enableHeadPat ? "true" : "false") << ","
        << "\"enableLiftReaction\":" << (cfg.enableLiftReaction ? "true" : "false") << ","
        << "\"enableIdleNap\":" << (cfg.enableIdleNap ? "true" : "false") << ","
        << "\"enableFastTypingMood\":" << (cfg.enableFastTypingMood ? "true" : "false") << ","
        << "\"paused\":" << (paused ? "true" : "false") << ","
        << "\"kbTheme\":" << jsString(cfg.kbTheme) << ","
        << "\"rgbMode\":" << jsString(cfg.rgbMode) << ","
        << "\"accessory\":" << jsString(cfg.accessory)
        << "});";
    return oss.str();
}

std::string BridgeScriptBuilder::buildThrowFrisbee(const FrisbeeThrowTarget& target) {
    std::ostringstream oss;
    oss.imbue(std::locale::classic());
    oss << std::fixed << std::setprecision(2);
    oss << "window.PotePupBridge?.throwFrisbee?.({\"mode\":" << jsString(target.mode)
        << ",\"targetX\":" << target.targetX
        << ",\"targetY\":" << target.targetY;
    if (target.vx.has_value() && std::isfinite(*target.vx)) {
        oss << ",\"vx\":" << *target.vx;
    }
    if (target.vy.has_value() && std::isfinite(*target.vy)) {
        oss << ",\"vy\":" << *target.vy;
    }
    oss << "});";
    return oss.str();
}

std::string BridgeScriptBuilder::buildSetArenaLayout(const FrisbeeArenaLayout& layout) {
    std::ostringstream oss;
    oss.imbue(std::locale::classic());
    oss << std::fixed;
    oss << "window.PotePupBridge?.setArenaLayout?.({"
        << "\"active\":" << (layout.active ? "true" : "false") << ","
        << "\"arenaWidth\":" << std::setprecision(2) << std::max(1.0, layout.arenaWidth) << ","
        << "\"arenaHeight\":" << std::setprecision(2) << std::max(1.0, layout.arenaHeight) << ","
        << "\"deskX\":" << std::setprecision(2) << layout.deskX << ","
        << "\"deskY\":" << std::setprecision(2) << layout.deskY << ","
        << "\"visualRatio\":" << std::setprecision(5) << clampDouble(layout.visualRatio, 0.1, 1.0)
        << "});";
    return oss.str();
}

std::string BridgeScriptBuilder::buildSetDragging(bool dragging) {
    return std::string("window.PotePupBridge?.setDragging?.(") + (dragging ? "true" : "false") + ");";
}

std::string BridgeScriptBuilder::buildObsGreenScreen(bool enabled) {
    if (enabled) {
        return "(function(){"
               "document.documentElement.style.setProperty('background','#00FF00','important');"
               "if(document.body)document.body.style.setProperty('background','#00FF00','important');"
               "})();";
    }
    return "(function(){"
           "document.documentElement.style.setProperty('background','transparent','important');"
           "if(document.body)document.body.style.setProperty('background','transparent','important');"
           "})();";
}

std::string BridgeScriptBuilder::buildInitialSync(const AppConfig& cfg, bool musicPlaying) {
    const double ratio = visualRatioForScale(cfg.scale);
    return "(function(){"
           "function apply(){"
           "if(!window.PotePupBridge)return false;" +
           buildSetBreed(cfg.breed) +
           buildSetOptions(cfg, cfg.hidden) +
           buildSetScale(cfg.scale, ratio) +
           buildSetMusicPlaying(musicPlaying) +
           buildObsGreenScreen(cfg.obsGreenScreen) +
           "return true;}"
           "if(!apply()){var n=0;var t=setInterval(function(){if(apply()||++n>=40)clearInterval(t);},25);}"
           "})();";
}

std::string BridgeScriptBuilder::buildWebView2BridgeShim() {
    // Bridges WebKit's `window.webkit.messageHandlers.potepup.postMessage` to WebView2's
    // `window.chrome.webview.postMessage` so app/renderer/ runs 100% unmodified.
    return "(function(){"
           "if(!window.webkit)window.webkit={};"
           "if(!window.webkit.messageHandlers)window.webkit.messageHandlers={};"
           "window.webkit.messageHandlers.potepup={"
           "postMessage:function(msg){"
           "try{if(window.chrome&&window.chrome.webview){window.chrome.webview.postMessage(JSON.stringify(msg));}}catch(_){}"
           "}};"
           "window.addEventListener('error',function(ev){"
           "try{window.webkit.messageHandlers.potepup.postMessage({type:'jsError',message:String(ev&&ev.message||'window.error')});}catch(_){}"
           "});"
           "})();";
}

std::string BridgeScriptBuilder::buildImportPackFromBase64(const std::string& fileName,
                                                           const std::string& base64Payload) {
    return "(function(){"
           "var loader=window.PotePupSkinLoader,bridge=window.PotePupBridge;"
           "if(!loader||!bridge||typeof loader.parseDroppedFiles!=='function')return;"
           "var b64=" + jsString(base64Payload) + ";"
           "var bin=atob(b64),u8=new Uint8Array(bin.length);"
           "for(var i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);"
           "var f={name:" + jsString(fileName) + ",size:u8.length,arrayBuffer:function(){return Promise.resolve(u8.buffer);}};"
           "loader.parseDroppedFiles([f]).then(function(res){"
           "if(!res||!res.ok||!res.pack)return;"
           "if(res.kind==='skin'){"
           "var reg=bridge.registerCustomSkin(res.pack);"
           "if(reg&&reg.ok){if(loader.saveCustomPack)loader.saveCustomPack(res.pack);bridge.setBreed(reg.id);}"
           "}else if(res.kind==='kb'){"
           "var regKb=bridge.registerCustomKbTheme(res.pack);"
           "if(regKb&&regKb.ok){if(loader.saveCustomPack)loader.saveCustomPack(res.pack);bridge.setOptions({kbTheme:regKb.id});}"
           "}"
           "});"
           "})();";
}

// ---------------------------------------------------------------------------
// Minimal JSON Renderer Message Parser
// ---------------------------------------------------------------------------

namespace {

std::optional<std::string> extractJsonStringField(const std::string& json, const std::string& key) {
    const std::string needle = "\"" + key + "\"";
    const size_t kpos = json.find(needle);
    if (kpos == std::string::npos) return std::nullopt;
    size_t pos = json.find(':', kpos + needle.size());
    if (pos == std::string::npos) return std::nullopt;
    ++pos;
    while (pos < json.size() && (json[pos] == ' ' || json[pos] == '\t' || json[pos] == '\n' || json[pos] == '\r')) ++pos;
    if (pos >= json.size() || json[pos] != '"') return std::nullopt;
    ++pos;
    std::string out;
    while (pos < json.size()) {
        char c = json[pos++];
        if (c == '"') return out;
        if (c == '\\' && pos < json.size()) {
            char esc = json[pos++];
            switch (esc) {
                case '"':  out.push_back('"');  break;
                case '\\': out.push_back('\\'); break;
                case 'n':  out.push_back('\n'); break;
                case 'r':  out.push_back('\r'); break;
                case 't':  out.push_back('\t'); break;
                default:   out.push_back(esc);  break;
            }
        } else {
            out.push_back(c);
        }
    }
    return std::nullopt;
}

std::optional<double> extractJsonNumberField(const std::string& json, const std::string& key) {
    const std::string needle = "\"" + key + "\"";
    const size_t kpos = json.find(needle);
    if (kpos == std::string::npos) return std::nullopt;
    size_t pos = json.find(':', kpos + needle.size());
    if (pos == std::string::npos) return std::nullopt;
    ++pos;
    while (pos < json.size() && (json[pos] == ' ' || json[pos] == '\t' || json[pos] == '\n' || json[pos] == '\r')) ++pos;
    if (pos >= json.size()) return std::nullopt;
    char* end = nullptr;
    const double val = std::strtod(json.c_str() + pos, &end);
    if (end == json.c_str() + pos || !std::isfinite(val)) return std::nullopt;
    return val;
}

} // namespace

RendererMessage parseRendererMessage(const std::string& json) {
    RendererMessage msg;
    if (auto t = extractJsonStringField(json, "type")) {
        msg.type = *t;
    } else if (auto a = extractJsonStringField(json, "action")) {
        msg.type = *a;
    }
    if (auto m = extractJsonStringField(json, "mode")) msg.mode = *m;
    if (auto s = extractJsonStringField(json, "message")) msg.message = *s;
    msg.vx = extractJsonNumberField(json, "vx");
    msg.vy = extractJsonNumberField(json, "vy");
    return msg;
}

// ---------------------------------------------------------------------------
// Windows WebView2 Host Implementation
// ---------------------------------------------------------------------------

#if defined(_WIN32) && !defined(POTEPUP_PURE_LOGIC_TEST)

namespace {

std::wstring utf8ToWide(const std::string& utf8) {
    if (utf8.empty()) return L"";
    const int len = MultiByteToWideChar(CP_UTF8, 0, utf8.data(), static_cast<int>(utf8.size()), nullptr, 0);
    if (len <= 0) return L"";
    std::wstring out(static_cast<size_t>(len), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, utf8.data(), static_cast<int>(utf8.size()), out.data(), len);
    return out;
}

std::string wideToUtf8(const wchar_t* wstr) {
    if (!wstr || !*wstr) return "";
    const int len = WideCharToMultiByte(CP_UTF8, 0, wstr, -1, nullptr, 0, nullptr, nullptr);
    if (len <= 1) return "";
    std::string out(static_cast<size_t>(len - 1), '\0');
    WideCharToMultiByte(CP_UTF8, 0, wstr, -1, out.data(), len, nullptr, nullptr);
    return out;
}

// Lightweight zero-WRL COM callback adapter for WebView2 handler interfaces
template <typename Interface, typename... Args>
class SimpleComCallback final : public Interface {
public:
    using Fn = std::function<HRESULT(Args...)>;

    explicit SimpleComCallback(Fn fn) : fn_(std::move(fn)) {}

    ULONG STDMETHODCALLTYPE AddRef() override {
        return static_cast<ULONG>(refCount_.fetch_add(1, std::memory_order_relaxed) + 1);
    }

    ULONG STDMETHODCALLTYPE Release() override {
        const ULONG next = static_cast<ULONG>(refCount_.fetch_sub(1, std::memory_order_acq_rel) - 1);
        if (next == 0) delete this;
        return next;
    }

    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (IsEqualIID(riid, IID_IUnknown) || IsEqualIID(riid, __uuidof(Interface))) {
            *ppv = static_cast<Interface*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = nullptr;
        return E_NOINTERFACE;
    }

    HRESULT STDMETHODCALLTYPE Invoke(Args... args) override {
        return fn_ ? fn_(args...) : S_OK;
    }

private:
    std::atomic<long> refCount_{1};
    Fn fn_;
};

std::wstring buildUserDataFolder() {
    wchar_t buf[MAX_PATH] = {};
    if (GetEnvironmentVariableW(L"LOCALAPPDATA", buf, MAX_PATH) > 0) {
        return std::wstring(buf) + L"\\PotePup\\WebView2";
    }
    return L"PotePup.WebView2";
}

} // namespace

WebView2Bridge::WebView2Bridge() = default;

WebView2Bridge::~WebView2Bridge() {
    shutdown();
}

bool WebView2Bridge::initialize(HWND hostHwnd,
                                const std::wstring& rendererDir,
                                const AppConfig& initialConfig,
                                BridgeCallbacks callbacks) {
    hostHwnd_ = hostHwnd;
    rendererDir_ = rendererDir;
    currentConfig_ = initialConfig;
    obsGreenScreen_ = initialConfig.obsGreenScreen;
    callbacks_ = std::move(callbacks);

    const std::wstring userData = buildUserDataFolder();
    auto alive = alive_;
    auto* envHandler = new SimpleComCallback<
        ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler,
        HRESULT,
        ICoreWebView2Environment*
    >([this, alive](HRESULT hr, ICoreWebView2Environment* env) -> HRESULT {
        if (!alive->load(std::memory_order_acquire)) return S_OK;
        onEnvironmentCreated(hr, env);
        return S_OK;
    });

    const HRESULT hr = CreateCoreWebView2EnvironmentWithOptions(
        nullptr, userData.c_str(), nullptr, envHandler);
    envHandler->Release();
    return SUCCEEDED(hr);
}

void WebView2Bridge::onEnvironmentCreated(HRESULT result, ICoreWebView2Environment* env) {
    if (FAILED(result) || !env || !hostHwnd_) return;
    env_ = env;
    env_->AddRef();

    auto alive = alive_;
    auto* ctrlHandler = new SimpleComCallback<
        ICoreWebView2CreateCoreWebView2ControllerCompletedHandler,
        HRESULT,
        ICoreWebView2Controller*
    >([this, alive](HRESULT hr, ICoreWebView2Controller* controller) -> HRESULT {
        if (!alive->load(std::memory_order_acquire)) return S_OK;
        onControllerCreated(hr, controller);
        return S_OK;
    });

    env_->CreateCoreWebView2Controller(hostHwnd_, ctrlHandler);
    ctrlHandler->Release();
}

void WebView2Bridge::onControllerCreated(HRESULT result, ICoreWebView2Controller* controller) {
    if (FAILED(result) || !controller) return;
    controller_ = controller;
    controller_->AddRef();
    controller_->get_CoreWebView2(&webview_);
    if (!webview_) return;

    // Configure transparent (or OBS #00FF00) background on ICoreWebView2Controller2
    applyBackgroundColor();

    RECT bounds{};
    GetClientRect(hostHwnd_, &bounds);
    controller_->put_Bounds(bounds);
    controller_->put_IsVisible(TRUE);

    ICoreWebView2Settings* settings = nullptr;
    if (SUCCEEDED(webview_->get_Settings(&settings)) && settings) {
        settings->put_IsScriptEnabled(TRUE);
        settings->put_IsWebMessageEnabled(TRUE);
        settings->put_AreDefaultContextMenusEnabled(FALSE);
        settings->put_IsStatusBarEnabled(FALSE);
        settings->put_IsZoomControlEnabled(FALSE);
        settings->put_AreDevToolsEnabled(GetEnvironmentVariableW(L"POTEPUP_DEVTOOLS", nullptr, 0) > 0 ? TRUE : FALSE);
        settings->Release();
    }

    // Inject webkit.messageHandlers.potepup shim + initial GPU scale before page scripts run
    const std::string shimScript = BridgeScriptBuilder::buildWebView2BridgeShim();
    webview_->AddScriptToExecuteOnDocumentCreated(utf8ToWide(shimScript).c_str(), nullptr);

    EventRegistrationToken msgToken{};
    auto alive = alive_;
    auto* msgHandler = new SimpleComCallback<
        ICoreWebView2WebMessageReceivedEventHandler,
        ICoreWebView2*,
        ICoreWebView2WebMessageReceivedEventArgs*
    >([this, alive](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
        if (!alive->load(std::memory_order_acquire) || !args) return S_OK;
        LPWSTR raw = nullptr;
        if (SUCCEEDED(args->TryGetWebMessageAsString(&raw)) && raw) {
            handleWebMessage(wideToUtf8(raw));
            CoTaskMemFree(raw);
        } else if (SUCCEEDED(args->get_WebMessageAsJson(&raw)) && raw) {
            handleWebMessage(wideToUtf8(raw));
            CoTaskMemFree(raw);
        }
        return S_OK;
    });
    webview_->add_WebMessageReceived(msgHandler, &msgToken);
    msgHandler->Release();

    // Map renderer folder to a virtual origin (zero file:// CORS/module restrictions)
    ICoreWebView2_3* webview3 = nullptr;
    if (SUCCEEDED(webview_->QueryInterface(IID_PPV_ARGS(&webview3))) && webview3) {
        webview3->SetVirtualHostNameToFolderMapping(
            L"potepup.local",
            rendererDir_.c_str(),
            COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_ALLOW);
        webview3->Release();
        webview_->Navigate(L"https://potepup.local/index.html?native=1");
    } else {
        std::wstring fileUrl = L"file:///" + rendererDir_ + L"/index.html?native=1";
        std::replace(fileUrl.begin(), fileUrl.end(), L'\\', L'/');
        webview_->Navigate(fileUrl.c_str());
    }
}

void WebView2Bridge::applyBackgroundColor() {
    if (!controller_) return;
    ICoreWebView2Controller2* ctrl2 = nullptr;
    if (SUCCEEDED(controller_->QueryInterface(IID_PPV_ARGS(&ctrl2))) && ctrl2) {
        COREWEBVIEW2_COLOR color = obsGreenScreen_
            ? COREWEBVIEW2_COLOR{255, 0, 255, 0}  // Opaque #00FF00 OBS green screen
            : COREWEBVIEW2_COLOR{0, 0, 0, 0};     // Fully transparent overlay
        ctrl2->put_DefaultBackgroundColor(color);
        ctrl2->Release();
    }
}

void WebView2Bridge::handleWebMessage(const std::string& jsonText) {
    const RendererMessage msg = parseRendererMessage(jsonText);
    if (msg.type == "ready") {
        if (!ready_) {
            ready_ = true;
            executeScript(BridgeScriptBuilder::buildInitialSync(currentConfig_, musicPlaying_));
            auto queued = std::move(pendingScripts_);
            pendingScripts_.clear();
            for (const auto& s : queued) {
                executeScript(s);
            }
            if (callbacks_.onReady) callbacks_.onReady();
        }
    } else if (msg.type == "frisbeeGrabStarted") {
        if (callbacks_.onFrisbeeGrabStarted) callbacks_.onFrisbeeGrabStarted();
    } else if (msg.type == "frisbeeThrown") {
        if (callbacks_.onFrisbeeThrown) callbacks_.onFrisbeeThrown();
    } else if (msg.type == "frisbeeGrabCancelled") {
        if (callbacks_.onFrisbeeGrabCancelled) callbacks_.onFrisbeeGrabCancelled();
    } else if (msg.type == "requestFrisbeeThrow") {
        if (callbacks_.onRequestFrisbeeThrow) {
            callbacks_.onRequestFrisbeeThrow(msg.mode.empty() ? "auto" : msg.mode, msg.vx, msg.vy);
        }
    } else if (msg.type == "frisbeeFinished") {
        if (callbacks_.onFrisbeeFinished) callbacks_.onFrisbeeFinished();
    } else if (msg.type == "jsError") {
        if (callbacks_.onJsError) callbacks_.onJsError(msg.message);
    }
}

void WebView2Bridge::executeScript(const std::string& utf8Script, std::function<void()> onComplete) {
    if (utf8Script.empty()) {
        if (onComplete) onComplete();
        return;
    }
    if (!webview_ || !ready_) {
        if (pendingScripts_.size() < 32) {
            pendingScripts_.push_back(utf8Script);
        }
        if (onComplete) onComplete();
        return;
    }
    const std::wstring wscript = utf8ToWide(utf8Script);
    if (onComplete) {
        auto alive = alive_;
        auto* cb = new SimpleComCallback<
            ICoreWebView2ExecuteScriptCompletedHandler,
            HRESULT,
            LPCWSTR
        >([fn = std::move(onComplete), alive](HRESULT, LPCWSTR) -> HRESULT {
            if (alive->load(std::memory_order_acquire)) fn();
            return S_OK;
        });
        webview_->ExecuteScript(wscript.c_str(), cb);
        cb->Release();
    } else {
        webview_->ExecuteScript(wscript.c_str(), nullptr);
    }
}

void WebView2Bridge::resizeToHost(int width, int height) {
    if (!controller_) return;
    RECT bounds{0, 0, width, height};
    controller_->put_Bounds(bounds);
}

void WebView2Bridge::setVisible(bool visible) {
    if (controller_) {
        controller_->put_IsVisible(visible ? TRUE : FALSE);
    }
}

void WebView2Bridge::setObsGreenScreen(bool enabled) {
    obsGreenScreen_ = enabled;
    currentConfig_.obsGreenScreen = enabled;
    applyBackgroundColor();
    executeScript(BridgeScriptBuilder::buildObsGreenScreen(enabled));
}

void WebView2Bridge::sendBatchInput(const InputBatch& batch, std::function<void()> onComplete) {
    executeScript(BridgeScriptBuilder::buildBatchInput(batch), std::move(onComplete));
}

void WebView2Bridge::sendBreed(Breed breed) {
    currentConfig_.breed = breed;
    executeScript(BridgeScriptBuilder::buildSetBreed(breed));
}

void WebView2Bridge::sendScale(double scale, double visualRatio) {
    currentConfig_.scale = clampScale(scale);
    executeScript(BridgeScriptBuilder::buildSetScale(scale, visualRatio));
}

void WebView2Bridge::sendMusicPlaying(bool playing) {
    musicPlaying_ = playing;
    if (!ready_) return;
    executeScript(BridgeScriptBuilder::buildSetMusicPlaying(playing));
}

void WebView2Bridge::sendOptions(const AppConfig& cfg, bool paused) {
    currentConfig_ = cfg;
    executeScript(BridgeScriptBuilder::buildSetOptions(cfg, paused));
}

void WebView2Bridge::sendSetDragging(bool dragging) {
    executeScript(BridgeScriptBuilder::buildSetDragging(dragging));
}

void WebView2Bridge::sendArenaLayout(const FrisbeeArenaLayout& layout) {
    executeScript(BridgeScriptBuilder::buildSetArenaLayout(layout));
}

void WebView2Bridge::sendThrowFrisbee(const FrisbeeThrowTarget& target) {
    executeScript(BridgeScriptBuilder::buildThrowFrisbee(target));
}

void WebView2Bridge::sendExpandAndThrowFrisbee(const FrisbeeArenaLayout& layout,
                                               const FrisbeeThrowTarget& target) {
    executeScript(BridgeScriptBuilder::buildSetArenaLayout(layout) +
                  BridgeScriptBuilder::buildThrowFrisbee(target));
}

void WebView2Bridge::sendCollapseFrisbeeArena(const FrisbeeArenaLayout& layout, double scale) {
    currentConfig_.scale = clampScale(scale);
    executeScript(BridgeScriptBuilder::buildSetArenaLayout(layout) +
                  BridgeScriptBuilder::buildSetScale(scale, layout.visualRatio));
}

bool WebView2Bridge::sendImportPackFile(const std::string& filePath) {
    constexpr size_t kMaxPackBytes = 8 * 1024 * 1024;
    std::error_code ec;
    const auto p = std::filesystem::u8path(filePath);
    if (!std::filesystem::is_regular_file(p, ec)) return false;
    const auto fsize = std::filesystem::file_size(p, ec);
    if (ec || fsize == 0 || fsize > kMaxPackBytes) return false;

    std::ifstream ifs(p, std::ios::binary);
    if (!ifs.is_open()) return false;
    std::vector<uint8_t> bytes(static_cast<size_t>(fsize));
    ifs.read(reinterpret_cast<char*>(bytes.data()), static_cast<std::streamsize>(bytes.size()));
    if (!ifs) return false;

    const std::string b64 = encodeBase64(bytes.data(), bytes.size());
    executeScript(BridgeScriptBuilder::buildImportPackFromBase64(p.filename().u8string(), b64));
    return true;
}

void WebView2Bridge::shutdown() {
    alive_->store(false, std::memory_order_release);
    ready_ = false;
    pendingScripts_.clear();
    if (webview_) {
        webview_->Release();
        webview_ = nullptr;
    }
    if (controller_) {
        controller_->Close();
        controller_->Release();
        controller_ = nullptr;
    }
    if (env_) {
        env_->Release();
        env_ = nullptr;
    }
    hostHwnd_ = nullptr;
}

#endif // _WIN32 && !POTEPUP_PURE_LOGIC_TEST

} // namespace potepup::win
