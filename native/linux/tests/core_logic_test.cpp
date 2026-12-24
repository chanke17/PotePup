#include "bridge.h"
#include "config.h"
#include "core_logic.h"
#include "ui_model.h"
#include "webkit_loader.h"

#include <cmath>
#include <filesystem>
#include <iostream>
#include <string>

using namespace potepup::linux_host;

namespace {

int g_passed = 0;
int g_failed = 0;

void expect(bool cond, const char* expr, int line) {
    if (cond) {
        ++g_passed;
    } else {
        ++g_failed;
        std::cerr << "[FAIL] line " << line << ": " << expr << "\n";
    }
}

bool approx(double a, double b, double eps = 1e-4) {
    return std::abs(a - b) <= eps;
}

#define CHECK(expr) expect((expr), #expr, __LINE__)

void testEvdevAndX11KeyMapping() {
    // X11 keycode = evdev + 8
    auto esc = mapX11KeyCode(9);
    CHECK(esc.has_value() && esc->code == "Escape");

    auto kA = mapX11KeyCode(30 + 8);
    CHECK(kA.has_value() && kA->code == "KeyA" && kA->label == "A");

    auto space = mapX11KeyCode(57 + 8);
    CHECK(space.has_value() && space->code == "Space");

    auto lShift = mapLinuxEvdevKeyCode(42);
    auto rShift = mapLinuxEvdevKeyCode(54);
    CHECK(lShift.has_value() && lShift->code == "ShiftLeft");
    CHECK(rShift.has_value() && rShift->code == "ShiftRight");

    auto lCtrl = mapLinuxEvdevKeyCode(29);
    auto rCtrl = mapLinuxEvdevKeyCode(97);
    CHECK(lCtrl.has_value() && lCtrl->code == "ControlLeft");
    CHECK(rCtrl.has_value() && rCtrl->code == "ControlRight");

    auto up = mapLinuxEvdevKeyCode(103);
    auto left = mapLinuxEvdevKeyCode(105);
    auto right = mapLinuxEvdevKeyCode(106);
    auto down = mapLinuxEvdevKeyCode(108);
    CHECK(up.has_value() && up->code == "ArrowUp");
    CHECK(left.has_value() && left->code == "ArrowLeft");
    CHECK(right.has_value() && right->code == "ArrowRight");
    CHECK(down.has_value() && down->code == "ArrowDown");

    auto f11 = mapLinuxEvdevKeyCode(87);
    auto f12 = mapLinuxEvdevKeyCode(88);
    CHECK(f11.has_value() && f11->code == "F11");
    CHECK(f12.has_value() && f12->code == "F12");

    auto metaL = mapLinuxEvdevKeyCode(125);
    CHECK(metaL.has_value() && metaL->code == "MetaLeft");

    // Invalid X11 keycode < 8 rejected
    CHECK(!mapX11KeyCode(5).has_value());
}

void testDisplayServerDetection() {
    CHECK(detectDisplayServer("x11", "", ":0") == DisplayServerKind::X11);
    CHECK(detectDisplayServer("wayland", "wayland-0", ":0") == DisplayServerKind::WaylandWithXWayland);
    CHECK(detectDisplayServer("wayland", "wayland-0", "") == DisplayServerKind::WaylandOnly);
    CHECK(detectDisplayServer("", "", "") == DisplayServerKind::Unknown);
}

void testPipeWirePulseAudioParsersAndDebouncer() {
    const std::string activePactl = R"(
Sink Input #42
	Driver: PipeWire
	State: RUNNING
	Mute: no
	Corked: no
)";
    const std::string corkedPactl = R"(
Sink Input #43
	Driver: PipeWire
	Mute: no
	Corked: yes
)";
    const std::string mutedPactl = R"(
Sink Input #44
	Driver: PipeWire
	Mute: yes
	Corked: no
)";
    CHECK(parsePactlSinkInputsActive(activePactl));
    CHECK(!parsePactlSinkInputsActive(corkedPactl));
    CHECK(!parsePactlSinkInputsActive(mutedPactl));
    CHECK(!parsePactlSinkInputsActive(""));

    CHECK(parseProcAsoundStatusActive("state: RUNNING\nowner_pid : 1234\n"));
    CHECK(!parseProcAsoundStatusActive("closed\n"));

    // 1.5s sustained-on debounce
    AudioPlaybackDebouncer deb(1.5);
    CHECK(!deb.evaluate(true, 1.0).has_value());
    CHECK(!deb.evaluate(true, 2.0).has_value());
    auto on = deb.evaluate(true, 2.5);
    CHECK(on.has_value() && *on == true);
    CHECK(!deb.evaluate(true, 3.0).has_value());
    auto off = deb.evaluate(false, 3.5);
    CHECK(off.has_value() && *off == false);
}

void testEyeAnchorAndEnvelopeGeometry() {
    const Rect2D visible{200.0, 150.0, 360.0, 315.0};
    const Size2D screen{1920.0, 1080.0};
    const double eyeX = visible.x + visible.width * 0.56;
    const double eyeY = visible.y + visible.height * 0.28;

    const auto atEye = normalizeCursorRelativeToPet({eyeX, eyeY}, visible, screen);
    CHECK(approx(atEye.nx, 0.0) && approx(atEye.ny, 0.0));

    const auto farRightDown = normalizeCursorRelativeToPet({4000.0, 4000.0}, visible, screen);
    CHECK(approx(farRightDown.nx, 1.0) && approx(farRightDown.ny, 1.0));

    const Rect2D env{0.0, 0.0, 540.0, 472.0};
    CHECK(isPointInDeskFrisbeePropInEnvelope({186.0, 426.0}, env, 1.5));
    CHECK(!isPointInInteractiveCoreInEnvelope({10.0, 10.0}, env, 0.75));
    CHECK(isPointInInteractiveCoreInEnvelope({270.0, 236.0}, env, 0.75));

    // Frisbee arena layout zero-jump desk mapping
    const Rect2D home{1300.0, 500.0, 540.0, 472.0};
    const Rect2D work{0.0, 0.0, 1920.0, 1040.0};
    const auto layout = buildActiveFrisbeeLayout(home, work, visualRatioForScale(1.0));
    CHECK(layout.active);
    CHECK(approx(layout.deskX, 1570.0) && approx(layout.deskY, 736.0));
    const auto target = pickFrisbeeThrowTarget(layout, "midair");
    CHECK(target.targetX < layout.deskX); // more room on left side
    CHECK(target.targetY >= 84.0 && target.targetY <= 1040.0 - 84.0);
}

void testConfigAndXdgAutostart() {
    AppConfig orig;
    orig.breed = Breed::Husky;
    orig.scale = 0.75;
    orig.opacity = 0.88;
    orig.eyeScale = 1.40;
    orig.windowX = 960;
    orig.windowY = 520;
    orig.hasSavedPosition = true;
    orig.clickThrough = true;
    orig.alwaysOnTop = false;
    orig.showBubbles = false;
    orig.mouseClickBubbles = false;
    orig.soundEnabled = true;
    orig.soundProfile = "blue";
    orig.soundVolume = 0.55;
    orig.showPeripherals = true;
    orig.idleAutoPant = false;
    orig.autoHeadphonesOnMusic = true;
    orig.hidden = false;
    orig.obsGreenScreen = true;
    orig.greenScreen = true;
    orig.horizontalFlip = true;
    orig.stickerOutline = true;
    orig.enableHeadPat = false;
    orig.enableLiftReaction = false;
    orig.enableIdleNap = false;
    orig.enableFastTypingMood = false;
    orig.launchAtLogin = true;
    orig.rgbMode = "breathing";
    orig.kbTheme = "mint";
    orig.accessory = "collar";
    orig.language = "ru";
    orig.customSkinPath = "/home/user/demo.potepup";

    const std::string json = serializeConfigToJson(orig);
    const AppConfig parsed = deserializeConfigFromJson(json);
    CHECK(parsed == orig);

    const auto tmpFile = std::filesystem::temp_directory_path() / "potepup_linux_test_cfg.json";
    CHECK(saveConfigToFile(tmpFile.string(), orig));
    const AppConfig loaded = loadConfigFromFile(tmpFile.string());
    CHECK(loaded == orig);
    std::error_code ec;
    std::filesystem::remove(tmpFile, ec);

    const std::string desktop = generateAutostartDesktopEntry("/usr/bin/potepup");
    CHECK(desktop.find("[Desktop Entry]") != std::string::npos);
    CHECK(desktop.find("Exec=/usr/bin/potepup") != std::string::npos);
    CHECK(desktop.find("X-GNOME-Autostart-enabled=true") != std::string::npos);

    // Official 6th built-in breed (German Shepherd / shepherd) round-trip
    CHECK(breedToId(Breed::Shepherd) == "shepherd");
    CHECK(breedFromId("shepherd") == Breed::Shepherd);
    CHECK(std::string(breedDisplayNameUtf8(Breed::Shepherd)) == "\xE5\xBE\xB7\xE7\x89\xA7");
    AppConfig shepherdCfg;
    shepherdCfg.breed = Breed::Shepherd;
    const AppConfig shepherdParsed = deserializeConfigFromJson(serializeConfigToJson(shepherdCfg));
    CHECK(shepherdParsed.breed == Breed::Shepherd);
}

void testBridgeScriptsAndMessages() {
    InputBatch batch;
    batch.mouseMove = NormalizedPoint{-0.4, 0.75};
    batch.events.push_back({DiscreteInputEvent::Kind::KeyDown, "Space", " ", MouseButton::Left});
    batch.events.push_back({DiscreteInputEvent::Kind::KeyUp, "Space", "", MouseButton::Left});
    const std::string js = BridgeScriptBuilder::buildBatchInput(batch);
    CHECK(js.find("batchInput") != std::string::npos);
    CHECK(js.find("\"Space\"") != std::string::npos);

    const std::string scaleJs = BridgeScriptBuilder::buildSetScale(1.0, visualRatioForScale(1.0));
    CHECK(scaleJs.find("b.setScale(1.0000,0.66667)") != std::string::npos);

    AppConfig optCfg;
    optCfg.kbTheme = "espresso";
    optCfg.rgbMode = "rainbow";
    optCfg.soundProfile = "brown";
    optCfg.soundVolume = 0.45;
    optCfg.mouseClickBubbles = false;
    optCfg.horizontalFlip = true;
    optCfg.stickerOutline = true;
    optCfg.greenScreen = true;
    optCfg.enableHeadPat = true;
    optCfg.enableLiftReaction = false;
    optCfg.enableIdleNap = true;
    optCfg.enableFastTypingMood = false;
    const std::string optJs = BridgeScriptBuilder::buildSetOptions(optCfg, false);
    CHECK(optJs.find("\"kbTheme\":\"espresso\"") != std::string::npos);
    CHECK(optJs.find("\"rgbMode\":\"rainbow\"") != std::string::npos);
    CHECK(optJs.find("\"soundProfile\":\"brown\"") != std::string::npos);
    CHECK(optJs.find("\"soundVolume\":0.45") != std::string::npos);
    CHECK(optJs.find("\"mouseClickBubbles\":false") != std::string::npos);
    CHECK(optJs.find("\"horizontalFlip\":true") != std::string::npos);
    CHECK(optJs.find("\"stickerOutline\":true") != std::string::npos);
    CHECK(optJs.find("\"greenScreen\":true") != std::string::npos);
    CHECK(optJs.find("\"enableHeadPat\":true") != std::string::npos);
    CHECK(optJs.find("\"enableLiftReaction\":false") != std::string::npos);
    CHECK(optJs.find("\"enableIdleNap\":true") != std::string::npos);
    CHECK(optJs.find("\"enableFastTypingMood\":false") != std::string::npos);
    CHECK(optJs.find("keyboardTheme") == std::string::npos);
    CHECK(optJs.find("rgbEnabled") == std::string::npos);

    const auto msg = parseRendererMessage("{\"type\":\"frisbeeFinished\"}");
    CHECK(msg.type == "frisbeeFinished");

    const std::string errShim = BridgeScriptBuilder::buildErrorTrapScript(true);
    CHECK(errShim.find("JSON.stringify") != std::string::npos);

    const std::string importJs = BridgeScriptBuilder::buildImportPackFromBase64("shep.potepup", "UEsDBA==");
    CHECK(importJs.find("PotePupSkinLoader") != std::string::npos);
    CHECK(importJs.find("shep.potepup") != std::string::npos);
}

void testStreamlinedTraySettingsUosPathsAndWebKitFallback() {
    // 4-tab Settings model
    const auto zhTabs = buildSettingsTabs("zh-Hans");
    CHECK(zhTabs.size() == 4);
    CHECK(zhTabs[0].title == "\xE5\xA4\x96\xE8\xA7\x82");
    CHECK(zhTabs[1].title == "\xE4\xBA\x92\xE5\x8A\xA8");
    CHECK(zhTabs[2].title == "\xE7\xAA\x97\xE5\x8F\xA3\xE4\xB8\x8E\xE7\x9B\xB4\xE6\x92\xAD");
    CHECK(zhTabs[3].title == "\xE9\x80\x9A\xE7\x94\xA8");

    const auto enTabs = buildSettingsTabs("en");
    CHECK(enTabs.size() == 4 && enTabs[2].title == "Window & Live");

    const auto ruTabs = buildSettingsTabs("ru");
    CHECK(ruTabs.size() == 4 && !ruTabs[3].title.empty());

    // Streamlined tray menu holds ONLY fast daily items (7 items + 2 separators = 9)
    AppConfig cfg;
    cfg.breed = Breed::Shepherd;
    cfg.clickThrough = true;
    cfg.hidden = false;
    cfg.language = "zh-Hans";

    const auto tray = buildStreamlinedTraySpec(cfg);
    CHECK(tray.size() == 9);
    CHECK(tray[0].kind == TrayItemKind::ToggleHidden);
    CHECK(tray[1].kind == TrayItemKind::ToggleClickThrough && tray[1].checked == true);
    CHECK(tray[2].kind == TrayItemKind::BreedSubmenu && tray[2].breeds.size() == 6);
    CHECK(tray[2].breeds[5].breed == Breed::Shepherd && tray[2].breeds[5].checked == true);
    CHECK(tray[3].kind == TrayItemKind::ThrowFrisbee);
    CHECK(tray[4].kind == TrayItemKind::Separator);
    CHECK(tray[5].kind == TrayItemKind::OpenSettings);
    CHECK(tray[6].kind == TrayItemKind::OpenWorkshop);
    CHECK(tray[7].kind == TrayItemKind::Separator);
    CHECK(tray[8].kind == TrayItemKind::Quit);

    // WebKit2GTK runtime dlopen fallback order (4.1 -> 4.0)
    const auto wkLibs = webkitLibraryCandidates();
    CHECK(wkLibs.size() >= 2);
    CHECK(std::string(wkLibs[0].webkitSo) == "libwebkit2gtk-4.1.so.0");
    CHECK(std::string(wkLibs[1].webkitSo) == "libwebkit2gtk-4.0.so.37");

    // Resource lookup paths include ../share/potepup, UOS /opt/apps/com.chanke.potepup, and /usr/share/potepup
    const auto rPaths = buildRendererSearchCandidates("/opt/apps/com.chanke.potepup/files/bin/potepup");
    bool hasRelativeShare = false, hasUosShare = false, hasUsrShare = false;
    for (const auto& p : rPaths) {
        if (p == "/opt/apps/com.chanke.potepup/files/share/potepup/renderer") {
            hasRelativeShare = true;
            hasUosShare = true;
        }
        if (p == "/usr/share/potepup/renderer") hasUsrShare = true;
    }
    CHECK(hasRelativeShare && hasUosShare && hasUsrShare);

    const auto wPaths = buildWorkshopSearchCandidates("/usr/bin/potepup");
    bool hasWsUos = false, hasWsUsr = false;
    for (const auto& p : wPaths) {
        if (p == "/opt/apps/com.chanke.potepup/files/share/potepup/workshop") hasWsUos = true;
        if (p == "/usr/share/potepup/workshop") hasWsUsr = true;
    }
    CHECK(hasWsUos && hasWsUsr);
}

} // namespace

int main() {
    testEvdevAndX11KeyMapping();
    testDisplayServerDetection();
    testPipeWirePulseAudioParsersAndDebouncer();
    testEyeAnchorAndEnvelopeGeometry();
    testConfigAndXdgAutostart();
    testBridgeScriptsAndMessages();
    testStreamlinedTraySettingsUosPathsAndWebKitFallback();

    std::cout << "PotePup Linux core_logic_test: " << g_passed << " passed, " << g_failed << " failed.\n";
    return g_failed == 0 ? 0 : 1;
}
