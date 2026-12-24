#pragma once

#include <string>
#include <utility>
#include <vector>

#if defined(__linux__) && !defined(POTEPUP_PURE_LOGIC_TEST)
#include <gtk/gtk.h>
#endif

namespace potepup::linux_host {

/// Ordered WebKit2GTK runtime SONAME fallback list (pure C++17 testable):
/// 1. libwebkit2gtk-4.1.so.0  (Ubuntu 24.04 / Debian 13 / modern Fedora)
/// 2. libwebkit2gtk-4.0.so.37 (UnionTech UOS 20 / Kylin V10 / Deepin 20-23 / Debian 10-12 / Ubuntu 20.04-22.04)
struct WebKitLibraryPair {
    const char* webkitSo;
    const char* jscSo;
};

inline std::vector<WebKitLibraryPair> webkitLibraryCandidates() {
    return {
        {"libwebkit2gtk-4.1.so.0",  "libjavascriptcoregtk-4.1.so.0"},
        {"libwebkit2gtk-4.0.so.37", "libjavascriptcoregtk-4.0.so.18"},
        {"libwebkit2gtk-4.1.so",    "libjavascriptcoregtk-4.1.so"},
        {"libwebkit2gtk-4.0.so",    "libjavascriptcoregtk-4.0.so"}
    };
}

#if defined(__linux__) && !defined(POTEPUP_PURE_LOGIC_TEST)

// ABI-stable opaque handles & enum constants shared identically across WebKit2GTK 4.0 & 4.1
using WebKitWebViewHandle            = void;
using WebKitUserContentManagerHandle = void;
using WebKitUserScriptHandle         = void;
using WebKitSettingsHandle           = void;
using WebKitJavascriptResultHandle   = void;
using JSCValueHandle                 = void;

inline constexpr int kWebKitInjectAllFrames       = 0;
inline constexpr int kWebKitInjectTopFrame        = 1;
inline constexpr int kWebKitInjectAtDocumentStart = 0;
inline constexpr int kWebKitInjectAtDocumentEnd   = 1;
inline constexpr int kWebKitLoadFinished          = 3;

struct WebKitRuntimeApi {
    void* webkitHandle = nullptr;
    void* jscHandle = nullptr;
    std::string loadedLibrary;
    std::string errorMessage;

    WebKitUserContentManagerHandle* (*user_content_manager_new)() = nullptr;
    gboolean (*user_content_manager_register_script_message_handler)(WebKitUserContentManagerHandle*, const gchar*) = nullptr;
    WebKitUserScriptHandle* (*user_script_new)(const gchar*, int, int, const gchar* const*, const gchar* const*) = nullptr;
    void (*user_content_manager_add_script)(WebKitUserContentManagerHandle*, WebKitUserScriptHandle*) = nullptr;
    void (*user_script_unref)(WebKitUserScriptHandle*) = nullptr;

    GtkWidget* (*web_view_new_with_user_content_manager)(WebKitUserContentManagerHandle*) = nullptr;
    void (*web_view_set_background_color)(WebKitWebViewHandle*, const GdkRGBA*) = nullptr;
    WebKitSettingsHandle* (*web_view_get_settings)(WebKitWebViewHandle*) = nullptr;
    void (*settings_set_enable_javascript)(WebKitSettingsHandle*, gboolean) = nullptr;
    void (*settings_set_enable_webgl)(WebKitSettingsHandle*, gboolean) = nullptr;
    void (*settings_set_allow_file_access_from_file_urls)(WebKitSettingsHandle*, gboolean) = nullptr;
    void (*settings_set_allow_universal_access_from_file_urls)(WebKitSettingsHandle*, gboolean) = nullptr;
    void (*settings_set_enable_developer_extras)(WebKitSettingsHandle*, gboolean) = nullptr;
    void (*web_view_load_uri)(WebKitWebViewHandle*, const gchar*) = nullptr;

    JSCValueHandle* (*javascript_result_get_js_value)(WebKitJavascriptResultHandle*) = nullptr;
    void (*javascript_result_unref)(WebKitJavascriptResultHandle*) = nullptr;
    gchar* (*jsc_value_to_json)(JSCValueHandle*, guint) = nullptr;
    gchar* (*jsc_value_to_string)(JSCValueHandle*) = nullptr;

    // WebKit2GTK >= 2.40 (optional preferred path)
    void (*web_view_evaluate_javascript)(WebKitWebViewHandle*, const char*, gssize,
                                         const char*, const char*, GCancellable*,
                                         GAsyncReadyCallback, gpointer) = nullptr;
    JSCValueHandle* (*web_view_evaluate_javascript_finish)(WebKitWebViewHandle*, GAsyncResult*, GError**) = nullptr;

    // WebKit2GTK 2.0 .. 2.44 (universal fallback)
    void (*web_view_run_javascript)(WebKitWebViewHandle*, const gchar*, GCancellable*,
                                    GAsyncReadyCallback, gpointer) = nullptr;
    WebKitJavascriptResultHandle* (*web_view_run_javascript_finish)(WebKitWebViewHandle*, GAsyncResult*, GError**) = nullptr;

    bool isLoaded() const { return webkitHandle != nullptr; }
    bool hasModernEval() const {
        return web_view_evaluate_javascript != nullptr && web_view_evaluate_javascript_finish != nullptr;
    }
    bool needsJsStringifyShim() const { return jsc_value_to_json == nullptr; }
};

/// Loads libwebkit2gtk-4.1.so.0 or falls back to libwebkit2gtk-4.0.so.37 at runtime via dlopen.
const WebKitRuntimeApi& loadWebKitRuntime();

#endif // __linux__ && !POTEPUP_PURE_LOGIC_TEST

} // namespace potepup::linux_host
