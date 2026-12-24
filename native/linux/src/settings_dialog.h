#pragma once

#include "config.h"
#include "core_logic.h"
#include "ui_model.h"

#include <functional>
#include <string>

#ifdef __linux__
#include <gtk/gtk.h>
#endif

namespace potepup::linux_host {

#ifdef __linux__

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

/// Modern GTK3 4-tab Settings window using GtkStack + GtkStackSwitcher
/// and rounded CSS group cards (crisp on GNOME, KDE, Deepin, UOS DDE, and Kylin UKUI).
class SettingsDialog {
public:
    SettingsDialog();
    ~SettingsDialog();

    SettingsDialog(const SettingsDialog&) = delete;
    SettingsDialog& operator=(const SettingsDialog&) = delete;

    void show(const AppConfig& cfg,
              const std::string& statusSummary,
              SettingsCallbacks callbacks);
    void syncFromConfig(const AppConfig& cfg);
    void close();
    bool isOpen() const { return window_ != nullptr; }

private:
    void installCssOnce();
    void rebuildContent();
    void syncWidgets(const AppConfig& cfg);
    void openImportFileChooser();

    GtkWidget* makeGroupCard(const std::string& title, GtkWidget*& outBody);
    GtkWidget* makeLabeledRow(const std::string& labelText, GtkWidget* control);

    GtkWidget* window_ = nullptr;
    GtkWidget* rootBox_ = nullptr;
    GtkWidget* stack_ = nullptr;
    std::string activeTabName_ = "appearance";
    std::string statusSummary_;
    AppConfig config_;
    SettingsCallbacks callbacks_;
    bool syncing_ = false;
    bool cssInstalled_ = false;

    // Tab 0: Appearance
    GtkWidget* cmbBreed_ = nullptr;
    GtkWidget* sldScale_ = nullptr;
    GtkWidget* lblScaleVal_ = nullptr;
    GtkWidget* sldOpacity_ = nullptr;
    GtkWidget* lblOpacityVal_ = nullptr;
    GtkWidget* chkFlip_ = nullptr;
    GtkWidget* chkSticker_ = nullptr;
    GtkWidget* chkPeripherals_ = nullptr;
    GtkWidget* cmbKbTheme_ = nullptr;
    GtkWidget* cmbRgbMode_ = nullptr;
    GtkWidget* cmbAccessory_ = nullptr;

    // Tab 1: Interaction
    GtkWidget* chkBubbles_ = nullptr;
    GtkWidget* chkMouseBubbles_ = nullptr;
    GtkWidget* cmbSoundProfile_ = nullptr;
    GtkWidget* sldVolume_ = nullptr;
    GtkWidget* lblVolumeVal_ = nullptr;
    GtkWidget* chkHeadphones_ = nullptr;
    GtkWidget* chkAutoPant_ = nullptr;
    GtkWidget* chkHeadPat_ = nullptr;
    GtkWidget* chkLift_ = nullptr;
    GtkWidget* chkIdleNap_ = nullptr;
    GtkWidget* chkFastMood_ = nullptr;

    // Tab 2: Window & Live
    GtkWidget* chkAlwaysOnTop_ = nullptr;
    GtkWidget* chkClickThrough_ = nullptr;
    GtkWidget* chkHidden_ = nullptr;
    GtkWidget* chkObsGreen_ = nullptr;

    // Tab 3: General
    GtkWidget* chkAutostart_ = nullptr;
    GtkWidget* cmbLanguage_ = nullptr;
};

#endif // __linux__

} // namespace potepup::linux_host
