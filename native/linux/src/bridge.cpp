#include "bridge.h"
#include "ui_model.h"

#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <locale>
#include <sstream>

namespace potepup::linux_host {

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
    if (target.vx.has_value() && std::isfinite(*target.vx)) oss << ",\"vx\":" << *target.vx;
    if (target.vy.has_value() && std::isfinite(*target.vy)) oss << ",\"vy\":" << *target.vy;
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

std::string BridgeScriptBuilder::buildErrorTrapScript(bool stringifyMessages) {
    std::string out = "(function(){";
    if (stringifyMessages) {
        out += "try{var h=window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.potepup;"
               "if(h&&typeof h.postMessage==='function'){var orig=h.postMessage.bind(h);"
               "h.postMessage=function(m){orig(typeof m==='string'?m:JSON.stringify(m));};}}catch(_){}";
    }
    out += "window.addEventListener('error',function(ev){"
           "try{window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.potepup&&"
           "window.webkit.messageHandlers.potepup.postMessage({type:'jsError',message:String(ev&&ev.message||'window.error')});}catch(_){}"
           "});"
           "})();";
    return out;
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
    if (auto t = extractJsonStringField(json, "type")) msg.type = *t;
    else if (auto a = extractJsonStringField(json, "action")) msg.type = *a;
    if (auto m = extractJsonStringField(json, "mode")) msg.mode = *m;
    if (auto s = extractJsonStringField(json, "message")) msg.message = *s;
    msg.vx = extractJsonNumberField(json, "vx");
    msg.vy = extractJsonNumberField(json, "vy");
    return msg;
}

// ---------------------------------------------------------------------------
// Linux WebKit2GTK Host Implementation (Runtime dlopen: 4.1 -> 4.0 fallback)
// ---------------------------------------------------------------------------

#if defined(__linux__) && !defined(POTEPUP_PURE_LOGIC_TEST)

namespace {
struct EvalCallbackData {
    std::shared_ptr<std::atomic<bool>> alive;
    std::function<void()> fn;
};
} // namespace

WebKitBridge::WebKitBridge() = default;

WebKitBridge::~WebKitBridge() {
    shutdown();
}

std::string WebKitBridge::runtimeSummary() const {
    const auto& wk = loadWebKitRuntime();
    if (!wk.isLoaded()) return "WebKit2GTK: unavailable";
    return "WebKit2GTK: " + wk.loadedLibrary + (wk.hasModernEval() ? " (modern)" : " (compat)");
}

GtkWidget* WebKitBridge::createWebView(const std::string& rendererDir,
                                       const AppConfig& initialConfig,
                                       BridgeCallbacks callbacks) {
    currentConfig_ = initialConfig;
    obsGreenScreen_ = initialConfig.obsGreenScreen;
    callbacks_ = std::move(callbacks);

    const auto& wk = loadWebKitRuntime();
    if (!wk.isLoaded()) {
        GtkWidget* dlg = gtk_message_dialog_new(
            nullptr,
            GTK_DIALOG_MODAL,
            GTK_MESSAGE_ERROR,
            GTK_BUTTONS_OK,
            "PotePup requires WebKit2GTK (libwebkit2gtk-4.1-0 or libwebkit2gtk-4.0-37).\n\n%s",
            wk.errorMessage.c_str());
        gtk_dialog_run(GTK_DIALOG(dlg));
        gtk_widget_destroy(dlg);
        return nullptr;
    }

    WebKitUserContentManagerHandle* ucm = wk.user_content_manager_new();
    wk.user_content_manager_register_script_message_handler(ucm, "potepup");
    g_signal_connect(ucm, "script-message-received::potepup",
                     G_CALLBACK(&WebKitBridge::onScriptMessageReceived), this);

    const std::string errTrap = BridgeScriptBuilder::buildErrorTrapScript(wk.needsJsStringifyShim());
    WebKitUserScriptHandle* errScript = wk.user_script_new(
        errTrap.c_str(),
        kWebKitInjectTopFrame,
        kWebKitInjectAtDocumentStart,
        nullptr, nullptr);
    wk.user_content_manager_add_script(ucm, errScript);
    wk.user_script_unref(errScript);

    const std::string preScale = BridgeScriptBuilder::buildSetScale(
        initialConfig.scale, visualRatioForScale(initialConfig.scale));
    WebKitUserScriptHandle* scaleScript = wk.user_script_new(
        preScale.c_str(),
        kWebKitInjectTopFrame,
        kWebKitInjectAtDocumentEnd,
        nullptr, nullptr);
    wk.user_content_manager_add_script(ucm, scaleScript);
    wk.user_script_unref(scaleScript);

    GtkWidget* widget = wk.web_view_new_with_user_content_manager(ucm);
    g_object_unref(ucm);

    webView_ = static_cast<WebKitWebViewHandle*>(widget);
    applyBackgroundColor();

    WebKitSettingsHandle* settings = wk.web_view_get_settings(webView_);
    wk.settings_set_enable_javascript(settings, TRUE);
    wk.settings_set_enable_webgl(settings, TRUE);
    wk.settings_set_allow_file_access_from_file_urls(settings, TRUE);
    wk.settings_set_allow_universal_access_from_file_urls(settings, TRUE);
    const char* devTools = std::getenv("POTEPUP_DEVTOOLS");
    wk.settings_set_enable_developer_extras(settings, (devTools && std::string(devTools) == "1") ? TRUE : FALSE);

    g_signal_connect(webView_, "load-changed", G_CALLBACK(&WebKitBridge::onLoadChanged), this);

    // Disable default WebKit context menu so our native GTK menu can handle right clicks
    g_signal_connect(webView_, "context-menu", G_CALLBACK(+[](gpointer, gpointer, GdkEvent*, gpointer, gpointer) -> gboolean {
        return TRUE;
    }), nullptr);

    const std::string indexPath = rendererDir + "/index.html";
    gchar* fileUri = g_filename_to_uri(indexPath.c_str(), nullptr, nullptr);
    if (fileUri) {
        const std::string uri = std::string(fileUri) + "?native=1";
        g_free(fileUri);
        wk.web_view_load_uri(webView_, uri.c_str());
    }
    return widget;
}

void WebKitBridge::applyBackgroundColor() {
    if (!webView_) return;
    const auto& wk = loadWebKitRuntime();
    if (!wk.isLoaded()) return;
    GdkRGBA bg = obsGreenScreen_
        ? GdkRGBA{0.0, 1.0, 0.0, 1.0}
        : GdkRGBA{0.0, 0.0, 0.0, 0.0};
    wk.web_view_set_background_color(webView_, &bg);
}

void WebKitBridge::onScriptMessageReceived(WebKitUserContentManagerHandle*,
                                           WebKitJavascriptResultHandle* jsResult,
                                           gpointer userData) {
    auto* self = static_cast<WebKitBridge*>(userData);
    const auto& wk = loadWebKitRuntime();
    if (!self || !jsResult || !wk.isLoaded()) return;

    JSCValueHandle* val = wk.javascript_result_get_js_value(jsResult);
    if (!val) return;
    gchar* json = nullptr;
    if (wk.jsc_value_to_json) {
        json = wk.jsc_value_to_json(val, 0);
    } else if (wk.jsc_value_to_string) {
        json = wk.jsc_value_to_string(val);
    }
    if (json) {
        self->handleMessageJson(json);
        g_free(json);
    }
}

void WebKitBridge::onLoadChanged(WebKitWebViewHandle*, int loadEvent, gpointer userData) {
    auto* self = static_cast<WebKitBridge*>(userData);
    if (!self) return;
    if (loadEvent == kWebKitLoadFinished && !self->ready_) {
        if (self->fallbackTimerId_ != 0) {
            g_source_remove(self->fallbackTimerId_);
        }
        self->fallbackTimerId_ = g_timeout_add(400, &WebKitBridge::onReadyFallbackTimeout, self);
    }
}

gboolean WebKitBridge::onReadyFallbackTimeout(gpointer userData) {
    auto* self = static_cast<WebKitBridge*>(userData);
    if (self) {
        self->fallbackTimerId_ = 0;
        self->completeHandshake();
    }
    return G_SOURCE_REMOVE;
}

void WebKitBridge::handleMessageJson(const std::string& jsonText) {
    const RendererMessage msg = parseRendererMessage(jsonText);
    if (msg.type == "ready") {
        completeHandshake();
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

void WebKitBridge::completeHandshake() {
    if (ready_) return;
    if (fallbackTimerId_ != 0) {
        g_source_remove(fallbackTimerId_);
        fallbackTimerId_ = 0;
    }
    ready_ = true;
    executeScript(BridgeScriptBuilder::buildInitialSync(currentConfig_, musicPlaying_));
    auto queued = std::move(pendingScripts_);
    pendingScripts_.clear();
    for (const auto& s : queued) {
        executeScript(s);
    }
    if (callbacks_.onReady) callbacks_.onReady();
}

void WebKitBridge::onEvalFinished(GObject* sourceObject, GAsyncResult* res, gpointer userData) {
    auto* data = static_cast<EvalCallbackData*>(userData);
    const auto& wk = loadWebKitRuntime();
    GError* err = nullptr;
    if (wk.isLoaded()) {
        if (wk.hasModernEval()) {
            JSCValueHandle* val = wk.web_view_evaluate_javascript_finish(sourceObject, res, &err);
            if (val) g_object_unref(val);
        } else if (wk.web_view_run_javascript_finish) {
            WebKitJavascriptResultHandle* val = wk.web_view_run_javascript_finish(sourceObject, res, &err);
            if (val && wk.javascript_result_unref) wk.javascript_result_unref(val);
        }
    }
    if (err) g_error_free(err);
    if (data) {
        if (data->alive && data->alive->load(std::memory_order_acquire) && data->fn) {
            data->fn();
        }
        delete data;
    }
}

void WebKitBridge::executeScript(const std::string& script, std::function<void()> onComplete) {
    if (script.empty()) {
        if (onComplete) onComplete();
        return;
    }
    const auto& wk = loadWebKitRuntime();
    if (!webView_ || !ready_ || !wk.isLoaded()) {
        if (pendingScripts_.size() < 32) {
            pendingScripts_.push_back(script);
        }
        if (onComplete) onComplete();
        return;
    }
    auto* heapCb = onComplete ? new EvalCallbackData{alive_, std::move(onComplete)} : nullptr;
    if (wk.hasModernEval()) {
        wk.web_view_evaluate_javascript(
            webView_,
            script.c_str(),
            static_cast<gssize>(script.size()),
            nullptr,
            nullptr,
            nullptr,
            heapCb ? &WebKitBridge::onEvalFinished : nullptr,
            heapCb);
    } else if (wk.web_view_run_javascript) {
        wk.web_view_run_javascript(
            webView_,
            script.c_str(),
            nullptr,
            heapCb ? &WebKitBridge::onEvalFinished : nullptr,
            heapCb);
    } else if (heapCb) {
        delete heapCb;
    }
}

void WebKitBridge::setObsGreenScreen(bool enabled) {
    obsGreenScreen_ = enabled;
    currentConfig_.obsGreenScreen = enabled;
    applyBackgroundColor();
    executeScript(BridgeScriptBuilder::buildObsGreenScreen(enabled));
}

void WebKitBridge::sendBatchInput(const InputBatch& batch, std::function<void()> onComplete) {
    executeScript(BridgeScriptBuilder::buildBatchInput(batch), std::move(onComplete));
}

void WebKitBridge::sendBreed(Breed breed) {
    currentConfig_.breed = breed;
    executeScript(BridgeScriptBuilder::buildSetBreed(breed));
}

void WebKitBridge::sendScale(double scale, double visualRatio) {
    currentConfig_.scale = clampScale(scale);
    executeScript(BridgeScriptBuilder::buildSetScale(scale, visualRatio));
}

void WebKitBridge::sendMusicPlaying(bool playing) {
    musicPlaying_ = playing;
    if (!ready_) return;
    executeScript(BridgeScriptBuilder::buildSetMusicPlaying(playing));
}

void WebKitBridge::sendOptions(const AppConfig& cfg, bool paused) {
    currentConfig_ = cfg;
    executeScript(BridgeScriptBuilder::buildSetOptions(cfg, paused));
}

void WebKitBridge::sendSetDragging(bool dragging) {
    executeScript(BridgeScriptBuilder::buildSetDragging(dragging));
}

void WebKitBridge::sendArenaLayout(const FrisbeeArenaLayout& layout) {
    executeScript(BridgeScriptBuilder::buildSetArenaLayout(layout));
}

void WebKitBridge::sendThrowFrisbee(const FrisbeeThrowTarget& target) {
    executeScript(BridgeScriptBuilder::buildThrowFrisbee(target));
}

void WebKitBridge::sendExpandAndThrowFrisbee(const FrisbeeArenaLayout& layout,
                                             const FrisbeeThrowTarget& target) {
    executeScript(BridgeScriptBuilder::buildSetArenaLayout(layout) +
                  BridgeScriptBuilder::buildThrowFrisbee(target));
}

void WebKitBridge::sendCollapseFrisbeeArena(const FrisbeeArenaLayout& layout, double scale) {
    currentConfig_.scale = clampScale(scale);
    executeScript(BridgeScriptBuilder::buildSetArenaLayout(layout) +
                  BridgeScriptBuilder::buildSetScale(scale, layout.visualRatio));
}

bool WebKitBridge::sendImportPackFile(const std::string& filePath) {
    constexpr size_t kMaxPackBytes = 8 * 1024 * 1024;
    std::error_code ec;
    const std::filesystem::path p(filePath);
    if (!std::filesystem::is_regular_file(p, ec)) return false;
    const auto fsize = std::filesystem::file_size(p, ec);
    if (ec || fsize == 0 || fsize > kMaxPackBytes) return false;

    std::ifstream ifs(p, std::ios::binary);
    if (!ifs.is_open()) return false;
    std::vector<uint8_t> bytes(static_cast<size_t>(fsize));
    ifs.read(reinterpret_cast<char*>(bytes.data()), static_cast<std::streamsize>(bytes.size()));
    if (!ifs) return false;

    const std::string b64 = encodeBase64(bytes.data(), bytes.size());
    executeScript(BridgeScriptBuilder::buildImportPackFromBase64(p.filename().string(), b64));
    return true;
}

void WebKitBridge::shutdown() {
    alive_->store(false, std::memory_order_release);
    if (fallbackTimerId_ != 0) {
        g_source_remove(fallbackTimerId_);
        fallbackTimerId_ = 0;
    }
    ready_ = false;
    pendingScripts_.clear();
    webView_ = nullptr;
}

#endif // __linux__ && !POTEPUP_PURE_LOGIC_TEST

} // namespace potepup::linux_host
