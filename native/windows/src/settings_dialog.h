#pragma once

#include "config.h"
#include "core_logic.h"
#include "ui_model.h"

#include <functional>
#include <string>
#include <vector>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif

namespace potepup::win {

#ifdef _WIN32

struct SettingsCallbacks {
    std::function<void(Breed)> onSelectBreed;
    std::function<void(const std::string& filePath)> onImportSkinPack;
    std::function<void()> onOpenWorkshop;
    std::function<void(double)> onChangeScale;
    std::function<void(double)> onChangeOpacity;
    std::function<void(bool)> onToggleHorizontalFlip;
    std::function<void(bool)> onToggleStickerOutline;
    std::function<void(bool)> onToggleShowPeripherals;
    std::function<void(const std::string&)> onSelectKbTheme;
    std::function<void(const std::string&)> onSelectRgbMode;
    std::function<void(const std::string&)> onSelectAccessory;

    std::function<void(bool)> onToggleShowBubbles;
    std::function<void(bool)> onToggleMouseBubbles;
    std::function<void(const std::string&)> onSelectSoundProfile;
    std::function<void(double)> onChangeSoundVolume;
    std::function<void(bool)> onToggleAutoHeadphones;
    std::function<void(bool)> onToggleIdleAutoPant;
    std::function<void(bool)> onToggleHeadPat;
    std::function<void(bool)> onToggleLiftReaction;
    std::function<void(bool)> onToggleIdleNap;
    std::function<void(bool)> onToggleFastTypingMood;
    std::function<void(const std::string& mode)> onThrowFrisbee;

    std::function<void(bool)> onToggleAlwaysOnTop;
    std::function<void(bool)> onToggleClickThrough;
    std::function<void(bool)> onToggleHidden;
    std::function<void()> onResetPosition;
    std::function<void(bool)> onToggleObsGreenScreen;

    std::function<void(bool)> onToggleLaunchAtLogin;
    std::function<void(const std::string&)> onSelectLanguage;
    std::function<void()> onCheckUpdates;
};

class SettingsDialog {
public:
    SettingsDialog();
    ~SettingsDialog();

    SettingsDialog(const SettingsDialog&) = delete;
    SettingsDialog& operator=(const SettingsDialog&) = delete;

    void show(HINSTANCE hInstance, HWND ownerHwnd, const AppConfig& cfg, SettingsCallbacks callbacks);
    void syncFromConfig(const AppConfig& cfg);
    void close();
    bool isOpen() const { return hwnd_ != nullptr && IsWindow(hwnd_); }

private:
    static LRESULT CALLBACK staticWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam);
    LRESULT handleMessage(UINT msg, WPARAM wParam, LPARAM lParam);

    void buildControls();
    void destroyControls();
    void switchTab(int tabIndex);
    void populateControls(const AppConfig& cfg);
    void handleCommand(WORD id, WORD notifyCode);
    void handleTrackBar(HWND sliderHwnd);
    void openImportFileDialog();
    int sx(int px) const;

    HINSTANCE hInstance_ = nullptr;
    HWND ownerHwnd_ = nullptr;
    HWND hwnd_ = nullptr;
    HFONT uiFont_ = nullptr;
    HFONT boldFont_ = nullptr;
    HBRUSH bgBrush_ = nullptr;
    int dpi_ = 96;
    int currentTab_ = 0;
    bool syncing_ = false;

    AppConfig config_;
    SettingsCallbacks callbacks_;

    HWND tabCtrl_ = nullptr;
    HWND closeBtn_ = nullptr;

    std::vector<HWND> tabPages_[4];

    // Tab 0: Appearance
    HWND cmbBreed_ = nullptr;
    HWND sldScale_ = nullptr;
    HWND lblScaleVal_ = nullptr;
    HWND sldOpacity_ = nullptr;
    HWND lblOpacityVal_ = nullptr;
    HWND chkFlip_ = nullptr;
    HWND chkSticker_ = nullptr;
    HWND chkPeripherals_ = nullptr;
    HWND cmbKbTheme_ = nullptr;
    HWND cmbRgbMode_ = nullptr;
    HWND cmbAccessory_ = nullptr;

    // Tab 1: Interaction
    HWND chkBubbles_ = nullptr;
    HWND chkMouseBubbles_ = nullptr;
    HWND cmbSoundProfile_ = nullptr;
    HWND sldVolume_ = nullptr;
    HWND lblVolumeVal_ = nullptr;
    HWND chkHeadphones_ = nullptr;
    HWND chkAutoPant_ = nullptr;
    HWND chkHeadPat_ = nullptr;
    HWND chkLift_ = nullptr;
    HWND chkIdleNap_ = nullptr;
    HWND chkFastMood_ = nullptr;

    // Tab 2: Window & Live
    HWND chkAlwaysOnTop_ = nullptr;
    HWND chkClickThrough_ = nullptr;
    HWND chkHidden_ = nullptr;
    HWND chkObsGreen_ = nullptr;

    // Tab 3: General
    HWND chkAutostart_ = nullptr;
    HWND cmbLanguage_ = nullptr;
};

#endif // _WIN32

} // namespace potepup::win
