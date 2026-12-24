#include "tray_menu.h"
#include "resource.h"

#ifdef _WIN32

#include <cmath>
#include <cwchar>
#include <string>
#include <vector>

namespace potepup::win {

namespace {

enum MenuCmdId : UINT {
    kCmdToggleHidden     = 1001,
    kCmdToggleClickThru  = 1002,
    kCmdThrowFrisbee     = 1003,
    kCmdOpenSettings     = 1004,
    kCmdOpenWorkshop     = 1005,
    kCmdQuit             = 1006,

    kCmdBreedGolden      = 1100,
    kCmdBreedSamoyed     = 1101,
    kCmdBreedHusky       = 1102,
    kCmdBreedMalamute    = 1103,
    kCmdBreedJackRussell = 1104,
    kCmdBreedShepherd    = 1105
};

UINT breedToCmdId(Breed b) {
    switch (b) {
        case Breed::Golden:      return kCmdBreedGolden;
        case Breed::Samoyed:     return kCmdBreedSamoyed;
        case Breed::Husky:       return kCmdBreedHusky;
        case Breed::Malamute:    return kCmdBreedMalamute;
        case Breed::JackRussell: return kCmdBreedJackRussell;
        case Breed::Shepherd:    return kCmdBreedShepherd;
    }
    return kCmdBreedGolden;
}

std::wstring utf8ToWide(const std::string& utf8) {
    if (utf8.empty()) return L"";
    const int len = MultiByteToWideChar(CP_UTF8, 0, utf8.data(), static_cast<int>(utf8.size()), nullptr, 0);
    if (len <= 0) return L"";
    std::wstring out(static_cast<size_t>(len), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, utf8.data(), static_cast<int>(utf8.size()), out.data(), len);
    return out;
}

} // namespace

TrayMenu::TrayMenu() = default;

TrayMenu::~TrayMenu() {
    uninstall();
}

HICON TrayMenu::loadAppIconOrFallback() {
    HICON icon = static_cast<HICON>(LoadImageW(
        GetModuleHandleW(nullptr),
        MAKEINTRESOURCEW(IDI_POTEPUP_ICON),
        IMAGE_ICON,
        GetSystemMetrics(SM_CXSMICON),
        GetSystemMetrics(SM_CYSMICON),
        LR_DEFAULTCOLOR));
    if (icon) return icon;
    return createWarmPawIcon();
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
                argb = (r >= 12.6) ? 0xFF4A3424u : 0xFFFEE3C4u;
            }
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
    icon_ = loadAppIconOrFallback();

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
    if (lParam == WM_LBUTTONDBLCLK) {
        if (callbacks_.onOpenSettings) callbacks_.onOpenSettings();
        return;
    }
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

    const auto checkedFlag = [](bool v) -> UINT { return v ? (MF_STRING | MF_CHECKED) : MF_STRING; };
    const auto spec = buildStreamlinedTraySpec(cfg);

    for (const auto& item : spec) {
        switch (item.kind) {
            case TrayItemKind::ToggleHidden:
                AppendMenuW(menu, MF_STRING, kCmdToggleHidden, utf8ToWide(item.label).c_str());
                break;

            case TrayItemKind::ToggleClickThrough:
                AppendMenuW(menu, checkedFlag(item.checked), kCmdToggleClickThru, utf8ToWide(item.label).c_str());
                break;

            case TrayItemKind::BreedSubmenu: {
                HMENU breedMenu = CreatePopupMenu();
                for (const auto& b : item.breeds) {
                    AppendMenuW(breedMenu, checkedFlag(b.checked), breedToCmdId(b.breed), utf8ToWide(b.label).c_str());
                }
                AppendMenuW(menu, MF_POPUP, reinterpret_cast<UINT_PTR>(breedMenu), utf8ToWide(item.label).c_str());
                break;
            }

            case TrayItemKind::ThrowFrisbee:
                AppendMenuW(menu, MF_STRING, kCmdThrowFrisbee, utf8ToWide(item.label).c_str());
                break;

            case TrayItemKind::Separator:
                AppendMenuW(menu, MF_SEPARATOR, 0, nullptr);
                break;

            case TrayItemKind::OpenSettings:
                AppendMenuW(menu, MF_STRING, kCmdOpenSettings, utf8ToWide(item.label).c_str());
                break;

            case TrayItemKind::OpenWorkshop:
                AppendMenuW(menu, MF_STRING, kCmdOpenWorkshop, utf8ToWide(item.label).c_str());
                break;

            case TrayItemKind::Quit:
                AppendMenuW(menu, MF_STRING, kCmdQuit, utf8ToWide(item.label).c_str());
                break;
        }
    }

    SetForegroundWindow(ownerHwnd_);
    const UINT cmd = TrackPopupMenu(menu, TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_NONOTIFY,
                                    screenX, screenY, 0, ownerHwnd_, nullptr);
    DestroyMenu(menu);

    switch (cmd) {
        case kCmdToggleHidden:     if (callbacks_.onToggleHidden) callbacks_.onToggleHidden(); break;
        case kCmdToggleClickThru:  if (callbacks_.onToggleClickThrough) callbacks_.onToggleClickThrough(); break;
        case kCmdBreedGolden:      if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::Golden); break;
        case kCmdBreedSamoyed:     if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::Samoyed); break;
        case kCmdBreedHusky:       if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::Husky); break;
        case kCmdBreedMalamute:    if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::Malamute); break;
        case kCmdBreedJackRussell: if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::JackRussell); break;
        case kCmdBreedShepherd:    if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(Breed::Shepherd); break;
        case kCmdThrowFrisbee:     if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee(); break;
        case kCmdOpenSettings:     if (callbacks_.onOpenSettings) callbacks_.onOpenSettings(); break;
        case kCmdOpenWorkshop:     if (callbacks_.onOpenWorkshop) callbacks_.onOpenWorkshop(); break;
        case kCmdQuit:             if (callbacks_.onQuit) callbacks_.onQuit(); break;
        default: break;
    }
}

} // namespace potepup::win

#endif // _WIN32
