#include "tray_menu.h"

#ifdef __linux__

#if defined(POTEPUP_HAVE_AYATANA_APPINDICATOR)
#include <libayatana-appindicator/app-indicator.h>
#elif defined(POTEPUP_HAVE_APPINDICATOR)
#include <libappindicator/app-indicator.h>
#endif

#include <cmath>

namespace potepup::linux_host {

namespace {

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
GtkWidget* makeCheckItem(const char* label, bool active, Fn fn) {
    GtkWidget* item = gtk_check_menu_item_new_with_label(label);
    gtk_check_menu_item_set_active(GTK_CHECK_MENU_ITEM(item), active ? TRUE : FALSE);
    connectActivate(item, std::move(fn));
    return item;
}

template <typename Fn>
GtkWidget* makeActionItem(const char* label, Fn fn) {
    GtkWidget* item = gtk_menu_item_new_with_label(label);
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

#if defined(POTEPUP_HAVE_AYATANA_APPINDICATOR) || defined(POTEPUP_HAVE_APPINDICATOR)
    AppIndicator* ind = app_indicator_new("potepup-tray", "potepup",
                                          APP_INDICATOR_CATEGORY_APPLICATION_STATUS);
    if (ind) {
        app_indicator_set_status(ind, APP_INDICATOR_STATUS_ACTIVE);
        app_indicator_set_title(ind, "PotePup");
        app_indicator_set_menu(ind, GTK_MENU(menu_));
        indicator_ = ind;
        return;
    }
#endif

    // Graceful GtkStatusIcon fallback for XFCE / LXDE / Deepin / UOS / Kylin / minimal WMs
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wdeprecated-declarations"
    GtkStatusIcon* icon = gtk_status_icon_new_from_icon_name("potepup");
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

#if defined(POTEPUP_HAVE_AYATANA_APPINDICATOR) || defined(POTEPUP_HAVE_APPINDICATOR)
    if (indicator_) {
        app_indicator_set_menu(static_cast<AppIndicator*>(indicator_), GTK_MENU(menu_));
    }
#endif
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
#if defined(POTEPUP_HAVE_AYATANA_APPINDICATOR) || defined(POTEPUP_HAVE_APPINDICATOR)
    if (indicator_) {
        g_object_unref(indicator_);
        indicator_ = nullptr;
    }
#endif
    if (statusIcon_) {
        g_object_unref(statusIcon_);
        statusIcon_ = nullptr;
    }
}

GtkWidget* TrayMenu::buildMenu(const AppConfig& cfg) {
    GtkWidget* menu = gtk_menu_new();

    // 6 Breeds submenu
    GtkWidget* breedRoot = gtk_menu_item_new_with_label("\xE5\x88\x87\xE6\x8D\xA2\xE7\x8A\xAC\xE7\xA7\x8D");
    GtkWidget* breedSub = gtk_menu_new();
    const struct { Breed b; const char* label; } breeds[] = {
        {Breed::Golden,      "\xE9\x87\x91\xE6\xAF\x9B (Golden)"},
        {Breed::Samoyed,     "\xE8\x90\xA8\xE6\x91\xA9\xE8\x80\xB6 (Samoyed)"},
        {Breed::Husky,       "\xE5\x93\x88\xE5\xA3\xAB\xE5\xA5\x87 (Husky)"},
        {Breed::Malamute,    "\xE9\x98\xBF\xE6\x8B\x89\xE6\x96\xAF\xE5\x8A\xA0 (Malamute)"},
        {Breed::JackRussell, "\xE6\x9D\xB0\xE5\x85\x8B\xE7\xBD\x97\xE7\xB4\xA0\xE6\xA2\x97 (Jack Russell)"},
        {Breed::Shepherd,    "\xE5\xBE\xB7\xE7\x89\xA7 (German Shepherd)"}
    };
    for (const auto& entry : breeds) {
        gtk_menu_shell_append(GTK_MENU_SHELL(breedSub),
                              makeCheckItem(entry.label, cfg.breed == entry.b, [this, b = entry.b]() {
                                  if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(b);
                              }));
    }
    gtk_menu_item_set_submenu(GTK_MENU_ITEM(breedRoot), breedSub);
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), breedRoot);

    // Scale submenu
    GtkWidget* scaleRoot = gtk_menu_item_new_with_label("\xE7\xBC\xA9\xE6\x94\xBE\xE5\xA4\xA7\xE5\xB0\x8F");
    GtkWidget* scaleSub = gtk_menu_new();
    const struct { double s; const char* label; } scales[] = {
        {0.75, "\xE5\xB0\x8F \xC2\xB7 75%"},
        {1.00, "\xE4\xB8\xAD \xC2\xB7 100%"},
        {1.25, "\xE5\xA4\xA7 \xC2\xB7 125%"},
        {1.50, "\xE7\x89\xB9\xE5\xA4\xA7 \xC2\xB7 150%"}
    };
    for (const auto& entry : scales) {
        gtk_menu_shell_append(GTK_MENU_SHELL(scaleSub),
                              makeCheckItem(entry.label, std::abs(cfg.scale - entry.s) < 0.04, [this, s = entry.s]() {
                                  if (callbacks_.onSelectScale) callbacks_.onSelectScale(s);
                              }));
    }
    gtk_menu_item_set_submenu(GTK_MENU_ITEM(scaleRoot), scaleSub);
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), scaleRoot);

    // Frisbee submenu
    GtkWidget* frisbeeRoot = gtk_menu_item_new_with_label("\xE6\x89\x94\xE9\xA3\x9E\xE7\x9B\x98\xE4\xBA\x92\xE5\x8A\xA8");
    GtkWidget* frisbeeSub = gtk_menu_new();
    gtk_menu_shell_append(GTK_MENU_SHELL(frisbeeSub),
                          makeActionItem("\xE6\x89\x94\xE9\xA3\x9E\xE7\x9B\x98\xEF\xBC\x88\xE9\x9A\x8F\xE6\x9C\xBA\xEF\xBC\x89", [this]() {
                              if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("auto");
                          }));
    gtk_menu_shell_append(GTK_MENU_SHELL(frisbeeSub),
                          makeActionItem("\xE5\x8D\x8A\xE9\x80\x94\xE9\xA3\x9E\xE6\x89\x91\xE6\x88\xAA\xE8\x83\xA1", [this]() {
                              if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("midair");
                          }));
    gtk_menu_shell_append(GTK_MENU_SHELL(frisbeeSub),
                          makeActionItem("\xE5\xB9\xB3\xE9\xA3\x9E\xE6\xBB\x91\xE5\x81\x9C\xE6\x8D\xA1\xE5\x9B\x9E", [this]() {
                              if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("ground");
                          }));
    gtk_menu_item_set_submenu(GTK_MENU_ITEM(frisbeeRoot), frisbeeSub);
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), frisbeeRoot);

    // Keyboard Theme submenu
    GtkWidget* themeRoot = gtk_menu_item_new_with_label("\xE9\x94\xAE\xE7\x9B\x98\xE4\xB8\xBB\xE9\xA2\x98");
    GtkWidget* themeSub = gtk_menu_new();
    const struct { const char* id; const char* label; } themes[] = {
        {"cream",    "\xE6\x9A\x96\xE5\xA5\xB6\xE6\xB2\xB9"},
        {"espresso", "\xE8\x83\xA1\xE6\xA1\x83\xE9\xBB\x91"},
        {"sakura",   "\xE6\xA8\xB1\xE7\xB2\x89\xE5\xA5\xB6"},
        {"mint",     "\xE8\x96\x84\xE8\x8D\xB7\xE9\x9D\x92"}
    };
    for (const auto& entry : themes) {
        gtk_menu_shell_append(GTK_MENU_SHELL(themeSub),
                              makeCheckItem(entry.label, cfg.kbTheme == entry.id, [this, id = std::string(entry.id)]() {
                                  if (callbacks_.onSelectKeyboardTheme) callbacks_.onSelectKeyboardTheme(id);
                              }));
    }
    gtk_menu_item_set_submenu(GTK_MENU_ITEM(themeRoot), themeSub);
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), themeRoot);

    // Accessories submenu
    GtkWidget* accRoot = gtk_menu_item_new_with_label("\xE8\x90\x8C\xE7\x8A\xAC\xE9\x85\x8D\xE9\xA5\xB0");
    GtkWidget* accSub = gtk_menu_new();
    const struct { const char* id; const char* label; } accs[] = {
        {"none",       "\xE6\x97\xA0\xE9\x85\x8D\xE9\xA5\xB0"},
        {"sunglasses", "\xE9\x85\xB7\xE5\xA2\xA8\xE9\x95\x9C"},
        {"bowtie",     "\xE5\xB0\x8F\xE9\xA2\x86\xE7\xBB\x93"},
        {"collar",     "\xE7\xBA\xA2\xE9\xA1\xB9\xE5\x9C\x88"}
    };
    for (const auto& entry : accs) {
        gtk_menu_shell_append(GTK_MENU_SHELL(accSub),
                              makeCheckItem(entry.label, cfg.accessory == entry.id, [this, id = std::string(entry.id)]() {
                                  if (callbacks_.onSelectAccessory) callbacks_.onSelectAccessory(id);
                              }));
    }
    gtk_menu_item_set_submenu(GTK_MENU_ITEM(accRoot), accSub);
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), accRoot);

    gtk_menu_shell_append(GTK_MENU_SHELL(menu), gtk_separator_menu_item_new());
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeCheckItem("\xE6\x8C\x89\xE9\x94\xAE\xE6\xB0\x94\xE6\xB3\xA1", cfg.showBubbles, [this]() {
        if (callbacks_.onToggleBubbles) callbacks_.onToggleBubbles();
    }));
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeCheckItem("\xE8\xBD\xBB\xE8\xA7\xA6\xE6\x8C\x89\xE9\x94\xAE\xE9\x9F\xB3\xE6\x95\x88", cfg.soundEnabled, [this]() {
        if (callbacks_.onToggleSound) callbacks_.onToggleSound();
    }));
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeCheckItem("\xE6\x98\xBE\xE7\xA4\xBA\xE6\x9C\xBA\xE6\xA2\xB0\xE9\x94\xAE\xE9\xBC\xA0", cfg.showPeripherals, [this]() {
        if (callbacks_.onTogglePeripherals) callbacks_.onTogglePeripherals();
    }));
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeCheckItem("RGB \xE9\x94\xAE\xE7\x9B\x98\xE6\xB5\x81\xE5\x85\x89", cfg.rgbMode != "off", [this]() {
        if (callbacks_.onToggleRgb) callbacks_.onToggleRgb();
    }));
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeCheckItem("\xE5\x90\xAC\xE6\xAD\x8C\xE8\x87\xAA\xE5\x8A\xA8\xE6\x88\xB4\xE8\x80\xB3\xE6\x9C\xBA", cfg.autoHeadphonesOnMusic, [this]() {
        if (callbacks_.onToggleAutoHeadphones) callbacks_.onToggleAutoHeadphones();
    }));

    gtk_menu_shell_append(GTK_MENU_SHELL(menu), gtk_separator_menu_item_new());
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeCheckItem("\xE9\x9A\x90\xE8\x97\x8F\xE6\xA1\x8C\xE5\xAE\xA0", cfg.hidden, [this]() {
        if (callbacks_.onToggleHidden) callbacks_.onToggleHidden();
    }));
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeCheckItem("\xE9\x94\x81\xE5\xAE\x9A\xE9\xBC\xA0\xE6\xA0\x87\xE7\xA9\xBF\xE9\x80\x8F (\xE6\x8C\x89\xE4\xBD\x8F Alt \xE6\x8B\x96\xE6\x8B\xBD)", cfg.clickThrough, [this]() {
        if (callbacks_.onToggleClickThrough) callbacks_.onToggleClickThrough();
    }));
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeCheckItem("OBS \xE7\xBB\xBF\xE5\xB9\x95\xE6\x8D\x95\xE8\x8E\xB7\xE6\xA8\xA1\xE5\xBC\x8F", cfg.obsGreenScreen, [this]() {
        if (callbacks_.onToggleObsGreenScreen) callbacks_.onToggleObsGreenScreen();
    }));
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeCheckItem("\xE5\xBC\x80\xE6\x9C\xBA\xE8\x87\xAA\xE5\x8A\xA8\xE5\x90\xAF\xE5\x8A\xA8", cfg.launchAtLogin, [this]() {
        if (callbacks_.onToggleLaunchAtLogin) callbacks_.onToggleLaunchAtLogin();
    }));

    gtk_menu_shell_append(GTK_MENU_SHELL(menu), gtk_separator_menu_item_new());
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeActionItem("\xE9\x87\x8D\xE7\xBD\xAE\xE6\xA1\x8C\xE5\xAE\xA0\xE4\xBD\x8D\xE7\xBD\xAE", [this]() {
        if (callbacks_.onResetPosition) callbacks_.onResetPosition();
    }));
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeActionItem("\xE6\xA3\x80\xE6\x9F\xA5\xE6\x9B\xB4\xE6\x96\xB0\xE2\x80\xA6", [this]() {
        if (callbacks_.onCheckUpdates) callbacks_.onCheckUpdates();
    }));
    gtk_menu_shell_append(GTK_MENU_SHELL(menu), makeActionItem("\xE9\x80\x80\xE5\x87\xBA PotePup", [this]() {
        if (callbacks_.onQuit) callbacks_.onQuit();
    }));

    gtk_widget_show_all(menu);
    return menu;
}

} // namespace potepup::linux_host

#endif // __linux__
