#pragma once

#include "config.h"
#include "core_logic.h"

#include <functional>
#include <string>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>
#endif

namespace potepup::win {

#ifdef _WIN32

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

class TrayMenu {
public:
    TrayMenu();
    ~TrayMenu();

    bool install(HWND ownerHwnd, UINT callbackMsg, TrayCallbacks callbacks);
    void uninstall();
    void handleTrayMessage(WPARAM wParam, LPARAM lParam, const AppConfig& cfg);
    void showContextMenu(const AppConfig& cfg, int screenX, int screenY);

private:
    static HICON createWarmPawIcon();

    HWND ownerHwnd_ = nullptr;
    NOTIFYICONDATAW nid_{};
    HICON icon_ = nullptr;
    bool installed_ = false;
    TrayCallbacks callbacks_;
};

#endif // _WIN32

} // namespace potepup::win
