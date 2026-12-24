#include "bridge.h"
#include "config.h"
#include "core_logic.h"
#include "ui_model.h"

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <iostream>
#include <string>

using namespace potepup::win;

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

void testKeyCodeMapping() {
    // Standard letters & digits (PS/2 Set 1 scancodes)
    auto kA = mapWindowsRawKey(0x1E, 0, 'A');
    CHECK(kA.has_value() && kA->code == "KeyA" && kA->label == "A");

    auto kZ = mapWindowsRawKey(0x2C, 0, 'Z');
    CHECK(kZ.has_value() && kZ->code == "KeyZ" && kZ->label == "Z");

    auto d1 = mapWindowsRawKey(0x02, 0, '1');
    CHECK(d1.has_value() && d1->code == "Digit1" && d1->label == "1");

    auto space = mapWindowsRawKey(0x39, 0, 0x20);
    CHECK(space.has_value() && space->code == "Space");

    // Left vs Right modifiers via scancode & E0 flag
    auto lShift = mapWindowsRawKey(0x2A, 0, 0x10);
    auto rShift = mapWindowsRawKey(0x36, 0, 0x10);
    CHECK(lShift.has_value() && lShift->code == "ShiftLeft");
    CHECK(rShift.has_value() && rShift->code == "ShiftRight");

    auto lCtrl = mapWindowsRawKey(0x1D, 0, 0x11);
    auto rCtrl = mapWindowsRawKey(0x1D, RawKeyFlags::kE0, 0x11);
    CHECK(lCtrl.has_value() && lCtrl->code == "ControlLeft");
    CHECK(rCtrl.has_value() && rCtrl->code == "ControlRight");

    auto lAlt = mapWindowsRawKey(0x38, 0, 0x12);
    auto rAlt = mapWindowsRawKey(0x38, RawKeyFlags::kE0, 0x12);
    CHECK(lAlt.has_value() && lAlt->code == "AltLeft");
    CHECK(rAlt.has_value() && rAlt->code == "AltRight");

    // Extended arrow keys vs numpad digits
    auto arrowUp = mapWindowsRawKey(0x48, RawKeyFlags::kE0, 0x26);
    auto num8 = mapWindowsRawKey(0x48, 0, 0x68);
    CHECK(arrowUp.has_value() && arrowUp->code == "ArrowUp");
    CHECK(num8.has_value() && num8->code == "Numpad8");

    auto numEnter = mapWindowsRawKey(0x1C, RawKeyFlags::kE0, 0x0D);
    auto mainEnter = mapWindowsRawKey(0x1C, 0, 0x0D);
    CHECK(numEnter.has_value() && numEnter->code == "NumpadEnter");
    CHECK(mainEnter.has_value() && mainEnter->code == "Enter");

    // F1-F12 & Windows keys
    auto f12 = mapWindowsRawKey(0x58, 0, 0x7B);
    CHECK(f12.has_value() && f12->code == "F12");
    auto metaL = mapWindowsRawKey(0x5B, RawKeyFlags::kE0, 0x5B);
    CHECK(metaL.has_value() && metaL->code == "MetaLeft");

    // Fake shift / overrun sentinel rejected
    CHECK(!mapWindowsRawKey(0xFF, 0, 0xFF).has_value());

    // Virtual key fallback when makeCode == 0
    auto vkFallback = mapWindowsRawKey(0x00, 0, 'K');
    CHECK(vkFallback.has_value() && vkFallback->code == "KeyK");
}

void testEyeAnchorNormalizationAndEnvelope() {
    // Fixed 1.5x envelope at 100% DPI -> 540 x 472
    const Size2D envSz = envelopeSize(1.0);
    CHECK(approx(envSz.width, 540.0) && approx(envSz.height, 472.0));

    // visualRatio for 100% scale = 1.0 / 1.5 = 0.66666...
    CHECK(approx(visualRatioForScale(1.0), 1.0 / 1.5, 1e-4));
    CHECK(approx(visualRatioForScale(1.5), 1.0, 1e-4));
    CHECK(approx(visualRatioForScale(0.2), 0.5 / 1.5, 1e-4)); // clamped to 0.50

    const Rect2D visible{100.0, 200.0, 360.0, 315.0};
    const Size2D screen{1920.0, 1080.0};

    // Cursor directly on eye anchor (0.56, 0.28) -> (0, 0)
    const double eyeX = visible.x + visible.width * 0.56;
    const double eyeY = visible.y + visible.height * 0.28;
    const auto center = normalizeCursorRelativeToPet({eyeX, eyeY}, visible, screen);
    CHECK(approx(center.nx, 0.0) && approx(center.ny, 0.0));

    // Cursor right & below eye -> (+nx, +ny)
    const auto downRight = normalizeCursorRelativeToPet({eyeX + 300.0, eyeY + 200.0}, visible, screen);
    CHECK(downRight.nx > 0.0 && downRight.nx <= 1.0);
    CHECK(downRight.ny > 0.0 && downRight.ny <= 1.0);

    // Cursor far left & above eye -> clamped to (-1, -1)
    const auto extremeUpLeft = normalizeCursorRelativeToPet({-5000.0, -5000.0}, visible, screen);
    CHECK(approx(extremeUpLeft.nx, -1.0) && approx(extremeUpLeft.ny, -1.0));

    // Desk mini-frisbee hit-test at logical (186, 426) inside 540x472 envelope at scale=1.5
    const Rect2D envRect{0.0, 0.0, 540.0, 472.0};
    CHECK(isPointInDeskFrisbeePropInEnvelope({186.0, 426.0}, envRect, 1.5));
    CHECK(!isPointInDeskFrisbeePropInEnvelope({50.0, 50.0}, envRect, 1.5));

    // Outer transparent envelope margin at scale=0.75 is NOT interactive core
    CHECK(!isPointInInteractiveCoreInEnvelope({5.0, 5.0}, envRect, 0.75));
    CHECK(isPointInInteractiveCoreInEnvelope({270.0, 236.0}, envRect, 0.75));
}

void testMouseThrottleAndCoalescer() {
    MouseMoveThrottler throttler(1.0 / 60.0, 1.0 / 15.0, 3.0, 0.002);

    // First sample passes
    CHECK(throttler.shouldEmit({0.10, 0.20}, 1.000).has_value());
    // Sub-deadzone micro-jitter suppressed
    CHECK(!throttler.shouldEmit({0.101, 0.201}, 1.050).has_value());
    // Too soon (< 1/60s) suppressed
    CHECK(!throttler.shouldEmit({0.30, 0.20}, 1.005).has_value());
    // After active interval (1/60s ~ 0.0167s) passes
    CHECK(throttler.shouldEmit({0.30, 0.20}, 1.020).has_value());
    // After >= 3s idle, requires 1/15s (~66.7ms)
    CHECK(throttler.isIdle(4.100));
    CHECK(throttler.shouldEmit({0.50, 0.20}, 4.100).has_value());
    CHECK(!throttler.shouldEmit({0.60, 0.20}, 4.105).has_value());

    // Coalescer preserves discrete event order and enforces max-1 in-flight
    InputBatchCoalescer coalescer(1.0 / 60.0, 1.0 / 15.0, 3.0, 0.0008);
    coalescer.enqueueMouseMove({0.1, 0.1}, 10.000);
    coalescer.enqueueMouseMove({0.2, 0.3}, 10.001); // overwrites previous mouse
    coalescer.enqueueKeyDown({"KeyA", "A"}, 10.002);
    coalescer.enqueueKeyUp("KeyA");
    auto b1 = coalescer.popReadyBatch(10.002);
    CHECK(b1.has_value());
    CHECK(b1->mouseMove.has_value() && approx(b1->mouseMove->nx, 0.2) && approx(b1->mouseMove->ny, 0.3));
    CHECK(b1->events.size() == 2);
    // While in-flight, cannot pop next batch
    coalescer.enqueueMouseDown(MouseButton::Left, 10.020);
    CHECK(!coalescer.popReadyBatch(10.050).has_value());
    coalescer.completeInFlight();
    auto b2 = coalescer.popReadyBatch(10.050);
    CHECK(b2.has_value() && b2->events.size() == 1);
}

void testAudioDebouncer1500ms() {
    AudioPlaybackDebouncer deb(1.5);
    CHECK(!deb.isPlaying());

    // Transient 0.8s notification sound must NOT trigger headphones
    CHECK(!deb.evaluate(true, 10.0).has_value());
    CHECK(!deb.evaluate(true, 10.8).has_value());
    CHECK(!deb.evaluate(false, 11.0).has_value());
    CHECK(!deb.isPlaying());

    // Sustained >= 1.5s playback triggers exactly once
    CHECK(!deb.evaluate(true, 20.0).has_value());
    CHECK(!deb.evaluate(true, 21.4).has_value());
    auto onTransition = deb.evaluate(true, 21.5);
    CHECK(onTransition.has_value() && *onTransition == true);
    CHECK(deb.isPlaying());
    // Subsequent active polls do not re-emit
    CHECK(!deb.evaluate(true, 22.0).has_value());

    // Audio stops -> immediately emits false once
    auto offTransition = deb.evaluate(false, 22.5);
    CHECK(offTransition.has_value() && *offTransition == false);
    CHECK(!deb.isPlaying());
    CHECK(!deb.evaluate(false, 23.0).has_value());
}

void testConfigJsonSerialization() {
    AppConfig orig;
    orig.breed = Breed::JackRussell;
    orig.scale = 1.25;
    orig.opacity = 0.85;
    orig.eyeScale = 1.35;
    orig.windowX = 1420;
    orig.windowY = 640;
    orig.hasSavedPosition = true;
    orig.clickThrough = true;
    orig.alwaysOnTop = false;
    orig.showBubbles = false;
    orig.mouseClickBubbles = false;
    orig.soundEnabled = true;
    orig.soundProfile = "brown";
    orig.soundVolume = 0.80;
    orig.showPeripherals = false;
    orig.idleAutoPant = false;
    orig.autoHeadphonesOnMusic = false;
    orig.hidden = true;
    orig.obsGreenScreen = true;
    orig.greenScreen = true;
    orig.horizontalFlip = true;
    orig.stickerOutline = true;
    orig.enableHeadPat = false;
    orig.enableLiftReaction = false;
    orig.enableIdleNap = false;
    orig.enableFastTypingMood = false;
    orig.launchAtLogin = true;
    orig.rgbMode = "rainbow";
    orig.kbTheme = "espresso";
    orig.accessory = "sunglasses";
    orig.language = "en";
    orig.customSkinPath = "C:/Skins/demo.potepup";

    const std::string json = serializeConfigToJson(orig);
    const AppConfig parsed = deserializeConfigFromJson(json);
    CHECK(parsed == orig);

    // File round-trip
    const auto tmpFile = std::filesystem::temp_directory_path() / "potepup_win_test_cfg.json";
    CHECK(saveConfigToFile(tmpFile.string(), orig));
    const AppConfig loaded = loadConfigFromFile(tmpFile.string());
    CHECK(loaded == orig);
    std::error_code ec;
    std::filesystem::remove(tmpFile, ec);

    // Malformed JSON gracefully returns defaults
    const AppConfig fallback = deserializeConfigFromJson("{ broken json !!!");
    CHECK(fallback.breed == Breed::Golden && approx(fallback.scale, 1.0));

    // Official 6th built-in breed (German Shepherd / shepherd) round-trip
    CHECK(breedToId(Breed::Shepherd) == "shepherd");
    CHECK(breedFromId("shepherd") == Breed::Shepherd);
    CHECK(std::string(breedDisplayNameUtf8(Breed::Shepherd)) == "\xE5\xBE\xB7\xE7\x89\xA7");
    AppConfig shepherdCfg;
    shepherdCfg.breed = Breed::Shepherd;
    const AppConfig shepherdParsed = deserializeConfigFromJson(serializeConfigToJson(shepherdCfg));
    CHECK(shepherdParsed.breed == Breed::Shepherd);
}

void testBridgeScriptsAndMessageParsing() {
    InputBatch batch;
    batch.mouseMove = NormalizedPoint{0.25, -0.5};
    batch.events.push_back({DiscreteInputEvent::Kind::KeyDown, "KeyW", "W", MouseButton::Left});
    batch.events.push_back({DiscreteInputEvent::Kind::MouseDown, "", "", MouseButton::Right});
    const std::string js = BridgeScriptBuilder::buildBatchInput(batch);
    CHECK(js.find("batchInput") != std::string::npos);
    CHECK(js.find("\"KeyW\"") != std::string::npos);
    CHECK(js.find("\"right\"") != std::string::npos);

    const std::string dragJs = BridgeScriptBuilder::buildSetDragging(true);
    CHECK(dragJs == "window.PotePupBridge?.setDragging?.(true);");

    AppConfig optCfg;
    optCfg.kbTheme = "sakura";
    optCfg.rgbMode = "breathing";
    optCfg.soundProfile = "red";
    optCfg.soundVolume = 0.72;
    optCfg.mouseClickBubbles = false;
    optCfg.horizontalFlip = true;
    optCfg.stickerOutline = true;
    optCfg.greenScreen = true;
    optCfg.enableHeadPat = false;
    optCfg.enableLiftReaction = true;
    optCfg.enableIdleNap = false;
    optCfg.enableFastTypingMood = true;
    const std::string optJs = BridgeScriptBuilder::buildSetOptions(optCfg, false);
    CHECK(optJs.find("\"kbTheme\":\"sakura\"") != std::string::npos);
    CHECK(optJs.find("\"rgbMode\":\"breathing\"") != std::string::npos);
    CHECK(optJs.find("\"soundProfile\":\"red\"") != std::string::npos);
    CHECK(optJs.find("\"soundVolume\":0.72") != std::string::npos);
    CHECK(optJs.find("\"mouseClickBubbles\":false") != std::string::npos);
    CHECK(optJs.find("\"horizontalFlip\":true") != std::string::npos);
    CHECK(optJs.find("\"stickerOutline\":true") != std::string::npos);
    CHECK(optJs.find("\"greenScreen\":true") != std::string::npos);
    CHECK(optJs.find("\"enableHeadPat\":false") != std::string::npos);
    CHECK(optJs.find("\"enableLiftReaction\":true") != std::string::npos);
    CHECK(optJs.find("\"enableIdleNap\":false") != std::string::npos);
    CHECK(optJs.find("\"enableFastTypingMood\":true") != std::string::npos);
    CHECK(optJs.find("keyboardTheme") == std::string::npos);
    CHECK(optJs.find("rgbEnabled") == std::string::npos);

    const std::string shim = BridgeScriptBuilder::buildWebView2BridgeShim();
    CHECK(shim.find("webkit.messageHandlers.potepup") != std::string::npos);
    CHECK(shim.find("chrome.webview.postMessage") != std::string::npos);

    const auto readyMsg = parseRendererMessage("{\"type\":\"ready\",\"version\":\"1.0\"}");
    CHECK(readyMsg.type == "ready");

    const auto throwMsg = parseRendererMessage("{\"type\":\"requestFrisbeeThrow\",\"mode\":\"midair\",\"vx\":-420.5,\"vy\":-180.0}");
    CHECK(throwMsg.type == "requestFrisbeeThrow" && throwMsg.mode == "midair");
    CHECK(throwMsg.vx.has_value() && approx(*throwMsg.vx, -420.5));
    CHECK(throwMsg.vy.has_value() && approx(*throwMsg.vy, -180.0));

    const std::string importJs = BridgeScriptBuilder::buildImportPackFromBase64("demo.potepup", "UEsDBA==");
    CHECK(importJs.find("PotePupSkinLoader") != std::string::npos);
    CHECK(importJs.find("registerCustomSkin") != std::string::npos);
    CHECK(importJs.find("demo.potepup") != std::string::npos);
}

void testStreamlinedTrayAndFourTabSettingsModel() {
    // 4-Tab Settings model in zh-Hans, en, ru
    const auto zhTabs = buildSettingsTabs("zh-Hans");
    CHECK(zhTabs.size() == 4);
    CHECK(zhTabs[0].title == "\xE5\xA4\x96\xE8\xA7\x82");
    CHECK(zhTabs[1].title == "\xE4\xBA\x92\xE5\x8A\xA8");
    CHECK(zhTabs[2].title == "\xE7\xAA\x97\xE5\x8F\xA3\xE4\xB8\x8E\xE7\x9B\xB4\xE6\x92\xAD");
    CHECK(zhTabs[3].title == "\xE9\x80\x9A\xE7\x94\xA8");

    const auto enTabs = buildSettingsTabs("en");
    CHECK(enTabs.size() == 4 && enTabs[0].title == "Appearance" && enTabs[3].title == "General");

    const auto ruTabs = buildSettingsTabs("ru");
    CHECK(ruTabs.size() == 4 && !ruTabs[0].title.empty() && !ruTabs[2].title.empty());

    // Streamlined tray menu must hold ONLY the 9 fast daily items (7 actions/submenus + 2 separators)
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

    // Hidden state flips tray label from Hide -> Show
    cfg.hidden = true;
    const auto trayHidden = buildStreamlinedTraySpec(cfg);
    CHECK(trayHidden[0].label != tray[0].label);

    // Opacity clamping & language normalization & base64 encoding
    CHECK(approx(clampOpacity(0.1), 0.30));
    CHECK(approx(clampOpacity(1.5), 1.00));
    CHECK(normalizeLanguage("en-US") == "en");
    CHECK(normalizeLanguage("ru_RU") == "ru");
    CHECK(normalizeLanguage("unknown") == "zh-Hans");
    const uint8_t sample[] = {'P', 'K', 3, 4};
    CHECK(encodeBase64(sample, sizeof(sample)) == "UEsDBA==");
}

} // namespace

int main() {
    testKeyCodeMapping();
    testEyeAnchorNormalizationAndEnvelope();
    testMouseThrottleAndCoalescer();
    testAudioDebouncer1500ms();
    testConfigJsonSerialization();
    testBridgeScriptsAndMessageParsing();
    testStreamlinedTrayAndFourTabSettingsModel();

    std::cout << "PotePup Windows core_logic_test: " << g_passed << " passed, " << g_failed << " failed.\n";
    return g_failed == 0 ? 0 : 1;
}
