#include "tray_menu.h"

#ifdef _WIN32

#include <cmath>
#include <cwchar>
#include <vector>

namespace potepup::win {

namespace {

enum MenuCmdId : UINT {
    kCmdBreedGolden       = 1001,
    kCmdBreedSamoyed      = 1002,
    kCmdBreedHusky        = 1003,
    kCmdBreedMalamute     = 1004,
    kCmdBreedJackRussell  = 1005,
    kCmdBreedShepherd     = 1006,

    kCmdScale75           = 1010,
    kCmdScale100          = 1011,
    kCmdScale125          = 1012,
    kCmdScale150          = 1013,

    kCmdFrisbeeAuto       = 1020,
    kCmdFrisbeeMidair     = 1021,
    kCmdFrisbeeGround     = 1022,

    kCmdThemeClassic      = 1030,
    kCmdThemeMilkTea      = 1031,
    kCmdThemeMidnight     = 1032,
    kCmdThemeMatcha       = 1033,

    kCmdAccNone           = 1040,
    kCmdAccCollar         = 1041,
    kCmdAccSunglasses     = 1042,
    kCmdAccBeanie         = 1043,

    kCmdToggleBubbles     = 1050,
    kCmdToggleSound       = 1051,
    kCmdTogglePeripherals = 1052,
    kCmdToggleRgb         = 1053,
    kCmdToggleHeadphones  = 1054,
    kCmdToggleHidden      = 1055,
    kCmdToggleClickThru   = 1056,
    kCmdToggleObs         = 1057,
    kCmdToggleAutostart   = 1058,
    kCmdResetPos          = 1059,
    kCmdCheckUpdates      = 1060,
    kCmdQuit              = 1061
};

} // namespace

TrayMenu::TrayMenu() = default;

TrayMenu::~TrayMenu() {
    uninstall();
}

HICON TrayMenu::createWarmPawIcon() {
    constexpr int W = 32;
    constexpr int H = 32;
    BITMAPV5HEADER bi{};
    bi.bV5Size = sizeof(bi);
    bi.bV5Width = W;
    bi.bV5Height = -H;
    bi.bV5Planes = 1;
    bi.bV5BitCount = 32;
    bi.bV5Compression = BI_BITFIELDS;
    bi.bV5RedMask   = 0x00FF0000;
    bi.bV5GreenMask = 0x0000FF00;
    bi.bV5BlueMask  = 0x000000FF;
    bi.bV5AlphaMask = 0xFF000000;

    void* bits = nullptr;
    HDC hdc = GetDC(nullptr);
    HBITMAP colorBmp = CreateDIBSection(hdc, reinterpret_cast<BITMAPINFO*>(&bi),
                                        DIB_RGB_COLORS, &bits, nullptr, 0);
    ReleaseDC(nullptr, hdc);
    if (!colorBmp || !bits) {
        return LoadIconW(nullptr, IDI_APPLICATION);
    }

    auto* px = static_cast<uint32_t*>(bits);
    for (int y = 0; y < H; ++y) {
        for (int x = 0; x < W; ++x) {
            const double dx = x - 15.5;
            const double dy = y - 15.5;
            const double r = std::hypot(dx, dy);
            uint32_t argb = 0x00000000;
            if (r <= 14.5) {
                argb = (r >= 12.6) ? 0xFF4A3424u : 0xFFFEE3C4u; // Ink outline + golden cream
            }
            // Two glossy eyes + nose dot
            if (std::hypot(x - 11.2, y - 13.5) <= 2.2 || std::hypot(x - 19.8, y - 13.5) <= 2.2) {
                argb = 0xFF16110Du;
            }
            if (std::hypot(x - 15.5, y - 18.2) <= 2.0) {
                argb = 0xFF3A261Bu;
            }
            px[y * W + x] = argb;
        }
    }

    HBITMAP maskBmp = CreateBitmap(W, H, 1, 1, nullptr);
    ICONINFO ii{};
    ii.fIcon = TRUE;
    ii.hbmMask = maskBmp;
    ii.hbmColor = colorBmp;
    HICON icon = CreateIconIndirect(&ii);
    DeleteObject(colorBmp);
    DeleteObject(maskBmp);
    return icon ? icon : LoadIconW(nullptr, IDI_APPLICATION);
}

bool TrayMenu::install(HWND ownerHwnd, UINT callbackMsg, TrayCallbacks callbacks) {
    ownerHwnd_ = ownerHwnd;
    callbacks_ = std::move(callbacks);
    icon_ = createWarmPawIcon();

    nid_ = {};
    nid_.cbSize = sizeof(nid_);
    nid_.hWnd = ownerHwnd_;
    nid_.uID = 1;
    nid_.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
    nid_.uCallbackMessage = callbackMsg;
    nid_.hIcon = icon_;
    std::wcsncpy(nid_.szTip, L"PotePup \x684C\x5BA0", sizeof(nid_.szTip) / sizeof(wchar_t) - 1);
    nid_.szTip[sizeof(nid_.szTip) / sizeof(wchar_t) - 1] = L'\0';

    installed_ = (Shell_NotifyIconW(NIM_ADD, &nid_) == TRUE);
    return installed_;
}

void TrayMenu::uninstall() {
    if (installed_) {
        Shell_NotifyIconW(NIM_DELETE, &nid_);
        installed_ = false;
    }
    if (icon_) {
        DestroyIcon(icon_);
        icon_ = nullptr;
    }
}

void TrayMenu::handleTrayMessage(WPARAM, LPARAM lParam, const AppConfig& cfg) {
    if (lParam == WM_RBUTTONUP || lParam == WM_CONTEXTMENU || lParam == WM_LBUTTONUP) {
        POINT pt{};
        GetCursorPos(&pt);
        showContextMenu(cfg, pt.x, pt.y);
    }
}

void TrayMenu::showContextMenu(const AppConfig& cfg, int screenX, int screenY) {
    if (!ownerHwnd_) return;
    HMENU menu = CreatePopupMenu();
    if (!menu) return;

    auto checkedFlag = [](bool v) -> UINT { return v ? (MF_STRING | MF_CHECKED) : MF_STRING; };

    // 6 Breeds submenu
    HMENU breedMenu = CreatePopupMenu();
    AppendMenuW(breedMenu, checkedFlag(cfg.breed == Breed::Golden),      kCmdBreedGolden,      L"\x91D1\x6BDB (Golden)");
    AppendMenuW(breedMenu, checkedFlag(cfg.breed == Breed::Samoyed),     kCmdBreedSamoyed,     L"\x8428\x6469\x8036 (Samoyed)");
    AppendMenuW(breedMenu, checkedFlag(cfg.breed == Breed::Husky),       kCmdBreedHusky,       L"\x54C8\x58EB\x5947 (Husky)");
    AppendMenuW(breedMenu, checkedFlag(cfg.breed == Breed::Malamute),    kCmdBreedMalamute,    L"\x963F\x62C9\x65AF\x52A0 (Malamute)");
    AppendMenuW(breedMenu, checkedFlag(cfg.breed == Breed::JackRussell), kCmdBreedJackRussell, L"\x6770\x514B\x7F57\x7D20\x6897 (Jack Russell)");
    AppendMenuW(breedMenu, checkedFlag(cfg.breed == Breed::Shepherd),    kCmdBreedShepherd,    L"\x5FB7\x7267 (German Shepherd)");
    AppendMenuW(menu, MF_POPUP, reinterpret_cast<UINT_PTR>(breedMenu), L"\x5207\x6362\x72AC\x79CD"); // 切换犬种

    // Scale submenu
    HMENU scaleMenu = CreatePopupMenu();
    AppendMenuW(scaleMenu, checkedFlag(std::abs(cfg.scale - 0.75) < 0.04), kCmdScale75,  L"\x5C0F \x00B7 75%");
    AppendMenuW(scaleMenu, checkedFlag(std::abs(cfg.scale - 1.00) < 0.04), kCmdScale100, L"\x4E2D \x00B7 100%");
    AppendMenuW(scaleMenu, checkedFlag(std::abs(cfg.scale - 1.25) < 0.04), kCmdScale125, L"\x5927 \x00B7 125%");
    AppendMenuW(scaleMenu, checkedFlag(std::abs(cfg.scale - 1.50) < 0.04), kCmdScale150, L"\x7279\x5927 \x00B7 150%");
    AppendMenuW(menu, MF_POPUP, reinterpret_cast<UINT_PTR>(scaleMenu), L"\x7F29\x653E\x5927\x5C0F (\x6EDA\x8F6E\x53EF\x65E0\x7EA7\x8C03\x8282)");

    // Frisbee submenu
    HMENU frisbeeMenu = CreatePopupMenu();
    AppendMenuW(frisbeeMenu, MF_STRING, kCmdFrisbeeAuto,   L"\x6254\x98DE\x76D8\xFF08\x968F\x673A\xFF09");
    AppendMenuW(frisbeeMenu, MF_STRING, kCmdFrisbeeMidair, L"\x534A\x9014\x98DE\x6251\x622A\x80E1");
    AppendMenuW(frisbeeMenu, MF_STRING, kCmdFrisbeeGround, L"\x5E73\x98DE\x6ED1\x505C\x6361\x56DE");
    AppendMenuW(menu, MF_POPUP, reinterpret_cast<UINT_PTR>(frisbeeMenu), L"\x6254\x98DE\x76D8\x4E92\x52A8");

    // Keyboard theme submenu
    HMENU themeMenu = CreatePopupMenu();
    AppendMenuW(themeMenu, checkedFlag(cfg.kbTheme == "cream"),    kCmdThemeClassic,  L"\x6696\x5976\x6CB9");
    AppendMenuW(themeMenu, checkedFlag(cfg.kbTheme == "espresso"), kCmdThemeMilkTea,  L"\x80E1\x6843\x9ED1");
    AppendMenuW(themeMenu, checkedFlag(cfg.kbTheme == "sakura"),   kCmdThemeMidnight, L"\x6A31\x7C89\x5976");
    AppendMenuW(themeMenu, checkedFlag(cfg.kbTheme == "mint"),     kCmdThemeMatcha,   L"\x8584\x8377\x9752");
    AppendMenuW(menu, MF_POPUP, reinterpret_cast<UINT_PTR>(themeMenu), L"\x952E\x76D8\x4E3B\x9898");

    // Accessories submenu
    HMENU accMenu = CreatePopupMenu();
    AppendMenuW(accMenu, checkedFlag(cfg.accessory == "none"),       kCmdAccNone,       L"\x65E0\x914D\x9970");
    AppendMenuW(accMenu, checkedFlag(cfg.accessory == "sunglasses"), kCmdAccSunglasses, L"\x9177\x58A8\x955C");
    AppendMenuW(accMenu, checkedFlag(cfg.accessory == "bowtie"),     kCmdAccBeanie,     L"\x5C0F\x9886\x7ED3");
    AppendMenuW(accMenu, checkedFlag(cfg.accessory == "collar"),     kCmdAccCollar,     L"\x7EA2\x9879\x5708");
    AppendMenuW(menu, MF_POPUP, reinterpret_cast<UINT_PTR>(accMenu), L"\x840C\x72AC\x914D\x9970");

    AppendMenuW(menu, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(menu, checkedFlag(cfg.showBubbles),           kCmdToggleBubbles,     L"\x6309\x952E\x6C14\x6CE1");
    AppendMenuW(menu, checkedFlag(cfg.soundEnabled),          kCmdToggleSound,       L"\x8F7B\x89E6\x6309\x952E\x97F3\x6548");
    AppendMenuW(menu, checkedFlag(cfg.showPeripherals),       kCmdTogglePeripherals, L"\x663E\x793A\x673A\x68B0\x952E\x9F20");
    AppendMenuW(menu, checkedFlag(cfg.rgbMode != "off"),      kCmdToggleRgb,         L"RGB \x952E\x76D8\x6D41\x5149");
    AppendMenuW(menu, checkedFlag(cfg.autoHeadphonesOnMusic), kCmdToggleHeadphones,  L"\x542C\x6B4C\x81EA\x52A8\x6234\x8033\x673A");

    AppendMenuW(menu, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(menu, checkedFlag(cfg.hidden),         kCmdToggleHidden,    L"\x9690\x85CF\x684C\x5BA0");
    AppendMenuW(menu, checkedFlag(cfg.clickThrough),   kCmdToggleClickThru, L"\x9501\x5B9A\x9F20\x6807\x7A7F\x900F (\x6309\x4F4F Alt \x62D6\x62FD)");
    AppendMenuW(menu, checkedFlag(cfg.obsGreenScreen), kCmdToggleObs,       L"OBS \x7EFF\x5E55\x6355\x83B7\x6A21\x5F0F");
    AppendMenuW(menu, checkedFlag(cfg.launchAtLogin),  kCmdToggleAutostart, L"\x5F00\x673A\x81EA\x52A8\x542F\x52A8");

    AppendMenuW(menu, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(menu, MF_STRING, kCmdResetPos,     L"\x91CD\x7F6E\x684C\x5BA0\x4F4D\x7F6E");
    AppendMenuW(menu, MF_STRING, kCmdCheckUpdates, L"\x68C0\x67E5\x66F4\x65B0\x2026");
    AppendMenuW(menu, MF_STRING, kCmdQuit,         L"\x9000\x51FA PotePup");

    SetForegroundWindow(ownerHwnd_);
    const UINT cmd = TrackPopupMenu(menu, TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_NONOTIFY,
                                    screenX, screenY, 0, ownerHwnd_, nullptr);
    DestroyMenu(menu);

    switch (cmd) {
        case kCmdBreedGolden:       if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::Golden); break;
        case kCmdBreedSamoyed:      if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::Samoyed); break;
        case kCmdBreedHusky:        if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::Husky); break;
        case kCmdBreedMalamute:     if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::Malamute); break;
        case kCmdBreedJackRussell:  if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::JackRussell); break;
        case kCmdBreedShepherd:     if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::Shepherd); break;
        case kCmdScale75:           if (callbacks_.onSelectScale) callbacks_.onSelectScale(0.75); break;
        case kCmdScale100:          if (callbacks_.onSelectScale) callbacks_.onSelectScale(1.00); break;
        case kCmdScale125:          if (callbacks_.onSelectScale) callbacks_.onSelectScale(1.25); break;
        case kCmdScale150:          if (callbacks_.onSelectScale) callbacks_.onSelectScale(1.50); break;
        case kCmdFrisbeeAuto:       if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("auto"); break;
        case kCmdFrisbeeMidair:     if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("midair"); break;
        case kCmdFrisbeeGround:     if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("ground"); break;
        case kCmdThemeClassic:      if (callbacks_.onSelectKeyboardTheme) callbacks_.onSelectKeyboardTheme("cream"); break;
        case kCmdThemeMilkTea:      if (callbacks_.onSelectKeyboardTheme) callbacks_.onSelectKeyboardTheme("espresso"); break;
        case kCmdThemeMidnight:     if (callbacks_.onSelectKeyboardTheme) callbacks_.onSelectKeyboardTheme("sakura"); break;
        case kCmdThemeMatcha:       if (callbacks_.onSelectKeyboardTheme) callbacks_.onSelectKeyboardTheme("mint"); break;
        case kCmdAccNone:           if (callbacks_.onSelectAccessory) callbacks_.onSelectAccessory("none"); break;
        case kCmdAccCollar:         if (callbacks_.onSelectAccessory) callbacks_.onSelectAccessory("collar"); break;
        case kCmdAccSunglasses:     if (callbacks_.onSelectAccessory) callbacks_.onSelectAccessory("sunglasses"); break;
        case kCmdAccBeanie:         if (callbacks_.onSelectAccessory) callbacks_.onSelectAccessory("bowtie"); break;
        case kCmdToggleBubbles:     if (callbacks_.onToggleBubbles) callbacks_.onToggleBubbles(); break;
        case kCmdToggleSound:       if (callbacks_.onToggleSound) callbacks_.onToggleSound(); break;
        case kCmdTogglePeripherals: if (callbacks_.onTogglePeripherals) callbacks_.onTogglePeripherals(); break;
        case kCmdToggleRgb:         if (callbacks_.onToggleRgb) callbacks_.onToggleRgb(); break;
        case kCmdToggleHeadphones:  if (callbacks_.onToggleAutoHeadphones) callbacks_.onToggleAutoHeadphones(); break;
        case kCmdToggleHidden:      if (callbacks_.onToggleHidden) callbacks_.onToggleHidden(); break;
        case kCmdToggleClickThru:   if (callbacks_.onToggleClickThrough) callbacks_.onToggleClickThrough(); break;
        case kCmdToggleObs:         if (callbacks_.onToggleObsGreenScreen) callbacks_.onToggleObsGreenScreen(); break;
        case kCmdToggleAutostart:   if (callbacks_.onToggleLaunchAtLogin) callbacks_.onToggleLaunchAtLogin(); break;
        case kCmdResetPos:          if (callbacks_.onResetPosition) callbacks_.onResetPosition(); break;
        case kCmdCheckUpdates:      if (callbacks_.onCheckUpdates) callbacks_.onCheckUpdates(); break;
        case kCmdQuit:              if (callbacks_.onQuit) callbacks_.onQuit(); break;
        default: break;
    }
}

} // namespace potepup::win

#endif // _WIN32
