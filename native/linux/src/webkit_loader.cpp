#include "webkit_loader.h"

#if defined(__linux__) && !defined(POTEPUP_PURE_LOGIC_TEST)

#include <cstdio>
#include <dlfcn.h>

namespace potepup::linux_host {

namespace {

template <typename Fn>
bool resolveSym(void* primary, void* secondary, const char* name, Fn& out) {
    void* ptr = primary ? dlsym(primary, name) : nullptr;
    if (!ptr && secondary) {
        ptr = dlsym(secondary, name);
    }
    if (!ptr) {
        ptr = dlsym(RTLD_DEFAULT, name);
    }
    out = reinterpret_cast<Fn>(ptr);
    return ptr != nullptr;
}

} // namespace

const WebKitRuntimeApi& loadWebKitRuntime() {
    static WebKitRuntimeApi api;
    static bool attempted = false;
    if (attempted) return api;
    attempted = true;

    const auto candidates = webkitLibraryCandidates();
    std::string errors;

    for (const auto& pair : candidates) {
        void* wk = dlopen(pair.webkitSo, RTLD_LAZY | RTLD_GLOBAL);
        if (!wk) {
            const char* err = dlerror();
            errors += std::string(pair.webkitSo) + ": " + (err ? err : "not found") + "\n";
            continue;
        }
        void* jsc = dlopen(pair.jscSo, RTLD_LAZY | RTLD_GLOBAL);

        WebKitRuntimeApi candidate;
        candidate.webkitHandle = wk;
        candidate.jscHandle = jsc;
        candidate.loadedLibrary = pair.webkitSo;

        bool ok = true;
        ok &= resolveSym(wk, jsc, "webkit_user_content_manager_new", candidate.user_content_manager_new);
        ok &= resolveSym(wk, jsc, "webkit_user_content_manager_register_script_message_handler",
                         candidate.user_content_manager_register_script_message_handler);
        ok &= resolveSym(wk, jsc, "webkit_user_script_new", candidate.user_script_new);
        ok &= resolveSym(wk, jsc, "webkit_user_content_manager_add_script", candidate.user_content_manager_add_script);
        ok &= resolveSym(wk, jsc, "webkit_user_script_unref", candidate.user_script_unref);
        ok &= resolveSym(wk, jsc, "webkit_web_view_new_with_user_content_manager",
                         candidate.web_view_new_with_user_content_manager);
        ok &= resolveSym(wk, jsc, "webkit_web_view_set_background_color", candidate.web_view_set_background_color);
        ok &= resolveSym(wk, jsc, "webkit_web_view_get_settings", candidate.web_view_get_settings);
        ok &= resolveSym(wk, jsc, "webkit_settings_set_enable_javascript", candidate.settings_set_enable_javascript);
        ok &= resolveSym(wk, jsc, "webkit_settings_set_enable_webgl", candidate.settings_set_enable_webgl);
        ok &= resolveSym(wk, jsc, "webkit_settings_set_allow_file_access_from_file_urls",
                         candidate.settings_set_allow_file_access_from_file_urls);
        ok &= resolveSym(wk, jsc, "webkit_settings_set_allow_universal_access_from_file_urls",
                         candidate.settings_set_allow_universal_access_from_file_urls);
        ok &= resolveSym(wk, jsc, "webkit_settings_set_enable_developer_extras",
                         candidate.settings_set_enable_developer_extras);
        ok &= resolveSym(wk, jsc, "webkit_web_view_load_uri", candidate.web_view_load_uri);
        ok &= resolveSym(wk, jsc, "webkit_javascript_result_get_js_value", candidate.javascript_result_get_js_value);
        ok &= resolveSym(wk, jsc, "webkit_javascript_result_unref", candidate.javascript_result_unref);

        // Optional / version-dependent symbols
        resolveSym(jsc, wk, "jsc_value_to_json", candidate.jsc_value_to_json);
        resolveSym(jsc, wk, "jsc_value_to_string", candidate.jsc_value_to_string);
        resolveSym(wk, jsc, "webkit_web_view_evaluate_javascript", candidate.web_view_evaluate_javascript);
        resolveSym(wk, jsc, "webkit_web_view_evaluate_javascript_finish", candidate.web_view_evaluate_javascript_finish);
        resolveSym(wk, jsc, "webkit_web_view_run_javascript", candidate.web_view_run_javascript);
        resolveSym(wk, jsc, "webkit_web_view_run_javascript_finish", candidate.web_view_run_javascript_finish);

        const bool hasEval = candidate.hasModernEval() ||
                             (candidate.web_view_run_javascript != nullptr &&
                              candidate.web_view_run_javascript_finish != nullptr);
        const bool hasJscStr = (candidate.jsc_value_to_json != nullptr || candidate.jsc_value_to_string != nullptr);

        if (ok && hasEval && hasJscStr) {
            api = candidate;
            std::fprintf(stderr, "[PotePup] Loaded WebKit2GTK runtime: %s (%s)\n",
                         api.loadedLibrary.c_str(),
                         api.hasModernEval() ? "evaluate_javascript" : "run_javascript");
            return api;
        }

        errors += std::string(pair.webkitSo) + ": missing required WebKit2GTK symbols\n";
        if (jsc) dlclose(jsc);
        dlclose(wk);
    }

    api.errorMessage = "Unable to load WebKit2GTK (tried libwebkit2gtk-4.1.so.0 and libwebkit2gtk-4.0.so.37).\n" + errors;
    std::fprintf(stderr, "[PotePup ERROR] %s\n", api.errorMessage.c_str());
    return api;
}

} // namespace potepup::linux_host

#endif // __linux__ && !POTEPUP_PURE_LOGIC_TEST
