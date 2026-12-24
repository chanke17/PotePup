#pragma once

#include "core_logic.h"

#include <string>

namespace potepup::win {

inline double clampOpacity(double opacity) {
    return clampDouble(opacity, 0.30, 1.00);
}

inline std::string normalizeLanguage(const std::string& lang) {
    if (lang == "en" || lang == "en-US" || lang == "en_US") return "en";
    if (lang == "ru" || lang == "ru-RU" || lang == "ru_RU") return "ru";
    return "zh-Hans";
}

struct AppConfig {
    Breed breed = Breed::Golden;
    double scale = 1.0;
    double opacity = 1.0;
    double eyeScale = StageConstants::kDefaultEyeScale;
    int windowX = 0;
    int windowY = 0;
    bool hasSavedPosition = false;
    bool clickThrough = false;
    bool alwaysOnTop = true;
    bool showBubbles = true;
    bool mouseClickBubbles = true;
    bool soundEnabled = false;
    std::string soundProfile = "off";
    double soundVolume = 0.65;
    bool showPeripherals = true;
    bool idleAutoPant = true;
    bool autoHeadphonesOnMusic = true;
    bool hidden = false;
    bool obsGreenScreen = false;
    bool greenScreen = false;
    bool horizontalFlip = false;
    bool stickerOutline = false;
    bool enableHeadPat = true;
    bool enableLiftReaction = true;
    bool enableIdleNap = true;
    bool enableFastTypingMood = true;
    bool launchAtLogin = false;
    std::string rgbMode = "off";
    std::string kbTheme = "cream";
    std::string accessory = "none";
    std::string language = "zh-Hans";
    std::string customSkinPath;

    bool operator==(const AppConfig& o) const {
        return breed == o.breed &&
               std::abs(scale - o.scale) < 1e-4 &&
               std::abs(opacity - o.opacity) < 1e-4 &&
               std::abs(eyeScale - o.eyeScale) < 1e-4 &&
               windowX == o.windowX &&
               windowY == o.windowY &&
               hasSavedPosition == o.hasSavedPosition &&
               clickThrough == o.clickThrough &&
               alwaysOnTop == o.alwaysOnTop &&
               showBubbles == o.showBubbles &&
               mouseClickBubbles == o.mouseClickBubbles &&
               soundEnabled == o.soundEnabled &&
               soundProfile == o.soundProfile &&
               std::abs(soundVolume - o.soundVolume) < 1e-4 &&
               showPeripherals == o.showPeripherals &&
               idleAutoPant == o.idleAutoPant &&
               autoHeadphonesOnMusic == o.autoHeadphonesOnMusic &&
               hidden == o.hidden &&
               obsGreenScreen == o.obsGreenScreen &&
               greenScreen == o.greenScreen &&
               horizontalFlip == o.horizontalFlip &&
               stickerOutline == o.stickerOutline &&
               enableHeadPat == o.enableHeadPat &&
               enableLiftReaction == o.enableLiftReaction &&
               enableIdleNap == o.enableIdleNap &&
               enableFastTypingMood == o.enableFastTypingMood &&
               launchAtLogin == o.launchAtLogin &&
               rgbMode == o.rgbMode &&
               kbTheme == o.kbTheme &&
               accessory == o.accessory &&
               language == o.language &&
               customSkinPath == o.customSkinPath;
    }
};

// Pure C++17 JSON serialization & parsing (cross-platform, zero external deps)
std::string serializeConfigToJson(const AppConfig& cfg);
AppConfig deserializeConfigFromJson(const std::string& jsonText);

// File persistence helpers (Windows uses %APPDATA%\PotePup\config.json)
std::string defaultConfigFilePath();
AppConfig loadConfigFromFile(const std::string& path);
bool saveConfigToFile(const std::string& path, const AppConfig& cfg);

// Windows HKCU\Software\Microsoft\Windows\CurrentVersion\Run autostart
bool setWindowsLaunchAtLogin(bool enabled, const std::wstring& exePath);
bool isWindowsLaunchAtLoginEnabled();

} // namespace potepup::win
