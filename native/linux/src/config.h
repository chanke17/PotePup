#pragma once

#include "core_logic.h"

#include <string>

namespace potepup::linux_host {

struct AppConfig {
    Breed breed = Breed::Golden;
    double scale = 1.0;
    double eyeScale = StageConstants::kDefaultEyeScale;
    int windowX = 0;
    int windowY = 0;
    bool hasSavedPosition = false;
    bool clickThrough = false;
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

    bool operator==(const AppConfig& o) const {
        return breed == o.breed &&
               std::abs(scale - o.scale) < 1e-4 &&
               std::abs(eyeScale - o.eyeScale) < 1e-4 &&
               windowX == o.windowX &&
               windowY == o.windowY &&
               hasSavedPosition == o.hasSavedPosition &&
               clickThrough == o.clickThrough &&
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
               accessory == o.accessory;
    }
};

std::string serializeConfigToJson(const AppConfig& cfg);
AppConfig deserializeConfigFromJson(const std::string& jsonText);

std::string defaultConfigFilePath();
std::string defaultAutostartDesktopPath();
std::string generateAutostartDesktopEntry(const std::string& execPath);

AppConfig loadConfigFromFile(const std::string& path);
bool saveConfigToFile(const std::string& path, const AppConfig& cfg);

bool setXdgAutostartEnabled(bool enabled, const std::string& execPath);
bool isXdgAutostartEnabled();

} // namespace potepup::linux_host
