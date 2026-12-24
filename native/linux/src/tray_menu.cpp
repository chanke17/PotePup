#include "tray_menu.h"

#ifdef __linux__

#include <cmath>
#include <dlfcn.h>

namespace potepup::linux_host {

namespace {

struct AppIndicatorRuntimeApi {
    void* handle = nullptr;
    void* (*indicator_new)(const gchar*, const gchar*, int) = nullptr;
    void (*set_status)(void*, int) = nullptr;
    void (*set_title)(void*, const gchar*) = nullptr;
    void (*set_menu)(void*, GtkMenu*) = nullptr;
    void (*set_icon_theme_path)(void*, const gchar*) = nullptr;
};

const AppIndicatorRuntimeApi& loadAppIndicatorRuntime() {
    static AppIndicatorRuntimeApi api;
    static bool attempted = false;
    if (attempted) return api;
    attempted = true;

    const char* libs[] = {
        "libayatana-appindicator3.so.1",
        "libappindicator3.so.1"
    };
    for (const char* so : libs) {
        void* h = dlopen(so, RTLD_LAZY);
        if (!h) continue;
        auto fnNew = reinterpret_cast<void* (*)(const gchar*, const gchar*, int)>(dlsym(h, "app_indicator_new"));
        auto fnStatus = reinterpret_cast<void (*)(void*, int)>(dlsym(h, "app_indicator_set_status"));
        auto fnTitle = reinterpret_cast<void (*)(void*, const gchar*)>(dlsym(h, "app_indicator_set_title"));
        auto fnMenu = reinterpret_cast<void (*)(void*, GtkMenu*)>(dlsym(h, "app_indicator_set_menu"));
        auto fnTheme = reinterpret_cast<void (*)(void*, const gchar*)>(dlsym(h, "app_indicator_set_icon_theme_path"));
        if (fnNew && fnStatus && fnMenu) {
            api.handle = h;
            api.indicator_new = fnNew;
            api.set_status = fnStatus;
            api.set_title = fnTitle;
            api.set_menu = fnMenu;
            api.set_icon_theme_path = fnTheme;
            return api;
        }
        dlclose(h);
    }
    return api;
}

template <typename Fn>
void connectActivate(GtkWidget* item, Fn fn) {
    auto* heapFn = new std::function<void()>(std::move(fn));
    g_signal_connect_data(
        item,
        "activate",
        G_CALLBACK(+[](GtkMenuItem*, gpointer userData) {
            auto* f = static_cast<std::function<void()>*>(userData);
            if (f && *f) (*f)();
        }),
        heapFn,
        +[](gpointer data, GClosure*) {
            delete static_cast<std::function<void()>*>(data);
        },
        static_cast<GConnectFlags>(0));
}

template <typename Fn>
GtkWidget* makeCheckItem(const std::string& label, bool active, Fn fn) {
    GtkWidget* item = gtk_check_menu_item_new_with_label(label.c_str());
    gtk_check_menu_item_set_active(GTK_CHECK_MENU_ITEM(item), active ? TRUE : FALSE);
    connectActivate(item, std::move(fn));
    return item;
}

template <typename Fn>
GtkWidget* makeActionItem(const std::string& label, Fn fn) {
    GtkWidget* item = gtk_menu_item_new_with_label(label.c_str());
    connectActivate(item, std::move(fn));
    return item;
}

} // namespace

TrayMenu::TrayMenu() = default;

TrayMenu::~TrayMenu() {
    uninstall();
}

void TrayMenu::install(const AppConfig& initialCfg, TrayCallbacks callbacks) {
    callbacks_ = std::move(callbacks);
    cachedCfg_ = initialCfg;
    menu_ = buildMenu(cachedCfg_);

    const auto& indApi = loadAppIndicatorRuntime();
    if (indApi.handle && indApi.indicator_new) {
        // APP_INDICATOR_CATEGORY_APPLICATION_STATUS = 0, APP_INDICATOR_STATUS_ACTIVE = 1
        void* ind = indApi.indicator_new("potepup-tray", "potepup", 0);
        if (ind) {
            if (indApi.set_icon_theme_path) {
                indApi.set_icon_theme_path(ind, "/opt/apps/com.chanke.potepup/entries/icons");
            }
            indApi.set_status(ind, 1);
            if (indApi.set_title) indApi.set_title(ind, "PotePup");
            indApi.set_menu(ind, GTK_MENU(menu_));
            indicator_ = ind;
            return;
        }
    }

    // Graceful GtkStatusIcon fallback for Deepin / UOS DDE / Kylin UKUI / XFCE / LXDE
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wdeprecated-declarations"
    GtkStatusIcon* icon = gtk_status_icon_new_from_icon_name("com.chanke.potepup");
    if (!icon) icon = gtk_status_icon_new_from_icon_name("potepup");
    if (!icon) icon = gtk_status_icon_new_from_icon_name("applications-games");
    gtk_status_icon_set_tooltip_text(icon, "PotePup \xE6\xA1\x8C\xE5\xAE\xA0");
    gtk_status_icon_set_visible(icon, TRUE);

    g_signal_connect(icon, "popup-menu", G_CALLBACK(+[](GtkStatusIcon*, guint button, guint activateTime, gpointer userData) {
        auto* self = static_cast<TrayMenu*>(userData);
        if (!self) return;
        self->refresh(self->cachedCfg_);
        if (self->menu_) {
            gtk_menu_popup_at_pointer(GTK_MENU(self->menu_), nullptr);
        }
        (void)button;
        (void)activateTime;
    }), this);

    g_signal_connect(icon, "activate", G_CALLBACK(+[](GtkStatusIcon*, gpointer userData) {
        auto* self = static_cast<TrayMenu*>(userData);
        if (!self) return;
        self->refresh(self->cachedCfg_);
        if (self->menu_) {
            gtk_menu_popup_at_pointer(GTK_MENU(self->menu_), nullptr);
        }
    }), this);

    statusIcon_ = icon;
#pragma GCC diagnostic pop
}

void TrayMenu::refresh(const AppConfig& cfg) {
    cachedCfg_ = cfg;
    GtkWidget* newMenu = buildMenu(cfg);
    if (menu_) {
        gtk_widget_destroy(menu_);
    }
    menu_ = newMenu;

    const auto& indApi = loadAppIndicatorRuntime();
    if (indicator_ && indApi.set_menu) {
        indApi.set_menu(indicator_, GTK_MENU(menu_));
    }
}

void TrayMenu::popupAtEvent(const AppConfig& cfg, GdkEventButton* event) {
    refresh(cfg);
    if (menu_) {
        gtk_menu_popup_at_pointer(GTK_MENU(menu_), reinterpret_cast<GdkEvent*>(event));
    }
}

void TrayMenu::uninstall() {
    if (menu_) {
        gtk_widget_destroy(menu_);
        menu_ = nullptr;
    }
    if (indicator_) {
        g_object_unref(indicator_);
        indicator_ = nullptr;
    }
    if (statusIcon_) {
        g_object_unref(statusIcon_);
        statusIcon_ = nullptr;
    }
}

GtkWidget* TrayMenu::buildMenu(const AppConfig& cfg) {
    GtkWidget* menu = gtk_menu_new();
    const auto spec = buildStreamlinedTraySpec(cfg);

    for (const auto& item : spec) {
        switch (item.kind) {
            case TrayItemKind::ToggleHidden:
                gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeActionItem(item.label, [this]() {
                    if (callbacks_.onToggleHidden) callbacks_.onToggleHidden();
                }));
                break;

            case TrayItemKind::ToggleClickThrough:
                gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeCheckItem(item.label, item.checked, [this]() {
                    if (callbacks_.onToggleClickThrough) callbacks_.onToggleClickThrough();
                }));
                break;

            case TrayItemKind::BreedSubmenu: {
                GtkWidget* breedRoot = gtk_menu_item_new_with_label(item.label.c_str());
                GtkWidget* breedSub = gtk_menu_new();
                for (const auto& entry : item.breeds) {
                    gtk_menu_shell_append(GTK_MENU_SHELL(breedSub),
                                          makeCheckItem(entry.label, entry.checked, [this, b = entry.breed]() {
                                              if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(b);
                                          }));
                }
                gtk_menu_item_set_submenu(GTK_MENU_ITEM(breedRoot), breedSub);
                gtk_menu_shell_append(GTK_MENU_SHELL(menu), breedRoot);
                break;
            }

            case TrayItemKind::ThrowFrisbee:
                gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeActionItem(item.label, [this]() {
                    if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee();
                }));
                break;

            case TrayItemKind::Separator:
                gtk_menu_shell_append(GTK_MENU_SHELL(menu), gtk_separator_menu_item_new());
                break;

            case TrayItemKind::OpenSettings:
                gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeActionItem(item.label, [this]() {
                    if (callbacks_.onOpenSettings) callbacks_.onOpenSettings();
                }));
                break;

            case TrayItemKind::OpenWorkshop:
                gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeActionItem(item.label, [this]() {
                    if (callbacks_.onOpenWorkshop) callbacks_.onOpenWorkshop();
                }));
                break;

            case TrayItemKind::Quit:
                gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeActionItem(item.label, [this]() {
                    if (callbacks_.onQuit) callbacks_.onQuit();
                }));
                break;
        }
    }

    gtk_widget_show_all(menu);
    return menu;
}

} // namespace potepup::linux_host

#endif // __linux__
