#pragma once

#include "config.h"
#include "core_logic.h"

#include <functional>
#include <string>

#ifdef __linux__
#include <gtk/gtk.h>
#endif

namespace potepup::linux_host {

#ifdef __linux__

struct TrayCallbacks {
    std::function<void(Breed)> onSelectBreed;
    std::function<void(double)> onSelectScale;
    std::function<void(const std::string& mode)> onThrowFrisbee;
    std::function<void(const std::string& theme)> onSelectKeyboardTheme;
    std::function<void(const std::string& accessory)> onSelectAccessory;
    std::function<void()> onToggleBubbles;
    std::function<void()> onToggleSound;
    std::function<void()> onTogglePeripherals;
    std::function<void()> onToggleRgb;
    std::function<void()> onToggleAutoHeadphones;
    std::function<void()> onToggleHidden;
    std::function<void()> onToggleClickThrough;
    std::function<void()> onToggleObsGreenScreen;
    std::function<void()> onToggleLaunchAtLogin;
    std::function<void()> onResetPosition;
    std::function<void()> onCheckUpdates;
    std::function<void()> onQuit;
};

/// System tray menu supporting AppIndicator3 (Ayatana or legacy) with GtkStatusIcon
/// fallback and right-click context popup support.
class TrayMenu {
public:
    TrayMenu();
    ~TrayMenu();

    void install(const AppConfig& initialCfg, TrayCallbacks callbacks);
    void refresh(const AppConfig& cfg);
    void popupAtEvent(const AppConfig& cfg, GdkEventButton* event);
    void uninstall();

private:
    GtkWidget* buildMenu(const AppConfig& cfg);

    TrayCallbacks callbacks_;
    AppConfig cachedCfg_;
    GtkWidget* menu_ = nullptr;
    void* indicator_ = nullptr;
    void* statusIcon_ = nullptr;
};

#endif // __linux__

} // namespace potepup::linux_host
