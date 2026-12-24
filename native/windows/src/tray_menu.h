#pragma once

#include "config.h"
#include "core_logic.h"
#include "ui_model.h"

#include <functional>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>
#endif

namespace potepup::win {

#ifdef _WIN32

struct TrayCallbacks {
    std::function<void()> onToggleHidden;
    std::function<void()> onToggleClickThrough;
    std::function<void(Breed)> onSelectBreed;
    std::function<void()> onThrowFrisbee;
    std::function<void()> onOpenSettings;
    std::function<void()> onOpenWorkshop;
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
    static HICON loadAppIconOrFallback();
    static HICON createWarmPawIcon();

    HWND ownerHwnd_ = nullptr;
    NOTIFYICONDATAW nid_{};
    HICON icon_ = nullptr;
    bool installed_ = false;
    TrayCallbacks callbacks_;
};

#endif // _WIN32

} // namespace potepup::win
