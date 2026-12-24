#include "settings_dialog.h"
#include "resource.h"

#ifdef _WIN32

#include <commctrl.h>
#include <commdlg.h>
#include <cmath>
#include <cstdio>

namespace potepup::win {

namespace {

constexpr wchar_t kSettingsClassName[] = L"PotePupSettingsDialogClass";

enum CtrlId : WORD {
    kIdTabControl       = 2000,
    kIdCloseBtn         = 2001,

    // Tab 0: Appearance
    kIdBreedCombo       = 2101,
    kIdImportPackBtn    = 2102,
    kIdWorkshopBtn      = 2103,
    kIdScaleSlider      = 2104,
    kIdOpacitySlider    = 2105,
    kIdFlipCheck        = 2106,
    kIdStickerCheck     = 2107,
    kIdPeripheralsCheck = 2108,
    kIdKbThemeCombo     = 2109,
    kIdRgbModeCombo     = 2110,
    kIdAccessoryCombo   = 2111,

    // Tab 1: Interaction
    kIdBubblesCheck     = 2201,
    kIdMouseBubblesChk  = 2202,
    kIdSoundCombo       = 2203,
    kIdVolumeSlider     = 2204,
    kIdHeadphonesCheck  = 2205,
    kIdAutoPantCheck    = 2206,
    kIdHeadPatCheck     = 2207,
    kIdLiftCheck        = 2208,
    kIdIdleNapCheck     = 2209,
    kIdFastMoodCheck    = 2210,
    kIdFrisbeeAutoBtn   = 2211,
    kIdFrisbeeMidairBtn = 2212,
    kIdFrisbeeGroundBtn = 2213,

    // Tab 2: Window & Live
    kIdAlwaysOnTopCheck = 2301,
    kIdClickThruCheck   = 2302,
    kIdHiddenCheck      = 2303,
    kIdResetPosBtn      = 2304,
    kIdObsGreenCheck    = 2305,

    // Tab 3: General
    kIdAutostartCheck   = 2401,
    kIdLanguageCombo    = 2402,
    kIdWorkshopBtnGen   = 2403,
    kIdCheckUpdatesBtn  = 2404
};

std::wstring utf8ToWide(const std::string& utf8) {
    if (utf8.empty()) return L"";
    const int len = MultiByteToWideChar(CP_UTF8, 0, utf8.data(), static_cast<int>(utf8.size()), nullptr, 0);
    if (len <= 0) return L"";
    std::wstring out(static_cast<size_t>(len), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, utf8.data(), static_cast<int>(utf8.size()), out.data(), len);
    return out;
}

std::string wideToUtf8(const wchar_t* wstr) {
    if (!wstr || !*wstr) return "";
    const int len = WideCharToMultiByte(CP_UTF8, 0, wstr, -1, nullptr, 0, nullptr, nullptr);
    if (len <= 1) return "";
    std::string out(static_cast<size_t>(len - 1), '\0');
    WideCharToMultiByte(CP_UTF8, 0, wstr, -1, out.data(), len, nullptr, nullptr);
    return out;
}

int comboIndexOf(const std::vector<std::string>& ids, const std::string& target) {
    for (size_t i = 0; i < ids.size(); ++i) {
        if (ids[i] == target) return static_cast<int>(i);
    }
    return 0;
}

const std::vector<std::string> kKbThemeIds = {"cream", "espresso", "sakura", "mint"};
const std::vector<std::string> kRgbModeIds = {"off", "breathing", "rainbow"};
const std::vector<std::string> kAccessoryIds = {"none", "sunglasses", "bowtie", "collar"};
const std::vector<std::string> kSoundProfileIds = {"off", "soft", "red", "brown", "blue"};
const std::vector<std::string> kLanguageIds = {"zh-Hans", "en", "ru"};

std::vector<std::string> kbThemeLabels(const std::string& lang) {
    const std::string l = normalizeLanguage(lang);
    if (l == "en") return {"Warm Cream", "Walnut Espresso", "Sakura Milk", "Mint Green"};
    if (l == "ru") return {"\xD0\xA2\xD0\xB5\xD0\xBF\xD0\xBB\xD1\x8B\xD0\xB9 \xD0\xBA\xD1\x80\xD0\xB5\xD0\xBC", "\xD0\xAD\xD1\x81\xD0\xBF\xD1\x80\xD0\xB5\xD1\x81\xD1\x81\xD0\xBE", "\xD0\xA1\xD0\xB0\xD0\xBA\xD1\x83\xD1\x80\xD0\xB0", "\xD0\x9C\xD1\x8F\xD1\x82\xD0\xB0"};
    return {"\xE6\x9A\x96\xE5\xA5\xB6\xE6\xB2\xB9 (Cream)", "\xE8\x83\xA1\xE6\xA1\x83\xE9\xBB\x91 (Espresso)", "\xE6\xA8\xB1\xE7\xB2\x89\xE5\xA5\xB6 (Sakura)", "\xE8\x96\x84\xE8\x8D\xB7\xE9\x9D\x92 (Mint)"};
}

std::vector<std::string> rgbModeLabels(const std::string& lang) {
    const std::string l = normalizeLanguage(lang);
    if (l == "en") return {"Off", "Breathing Glow", "Rainbow Wave"};
    if (l == "ru") return {"\xD0\x92\xD1\x8B\xD0\xBA\xD0\xBB.", "\xD0\x94\xD1\x8B\xD1\x85\xD0\xB0\xD0\xBD\xD0\xB8\xD0\xB5", "\xD0\xA0\xD0\xB0\xD0\xB4\xD1\x83\xD0\xB3\xD0\xB0"};
    return {"\xE5\x85\xB3\xE9\x97\xAD", "\xE5\x91\xBC\xE5\x90\xB8\xE6\xB5\x81\xE5\x85\x89", "\xE5\xBD\xA9\xE8\x99\xB9\xE6\xB3\xA2\xE6\xB5\xAA"};
}

std::vector<std::string> accessoryLabels(const std::string& lang) {
    const std::string l = normalizeLanguage(lang);
    if (l == "en") return {"None", "Cool Sunglasses", "Bow Tie", "Red Collar"};
    if (l == "ru") return {"\xD0\x9D\xD0\xB5\xD1\x82", "\xD0\x9E\xD1\x87\xD0\xBA\xD0\xB8", "\xD0\x91\xD0\xB0\xD0\xB1\xD0\xBE\xD1\x87\xD0\xBA\xD0\xB0", "\xD0\x9E\xD1\x88\xD0\xB5\xD0\xB9\xD0\xBD\xD0\xB8\xD0\xBA"};
    return {"\xE6\x97\xA0\xE9\x85\x8D\xE9\xA5\xB0", "\xE9\x85\xB7\xE5\xA2\xA8\xE9\x95\x9C", "\xE5\xB0\x8F\xE9\xA2\x86\xE7\xBB\x93", "\xE7\xBA\xA2\xE9\xA1\xB9\xE5\x9C\x88"};
}

std::vector<std::string> soundProfileLabels(const std::string& lang) {
    const std::string l = normalizeLanguage(lang);
    if (l == "en") return {"Off", "Soft Thock", "Linear Red", "Tactile Brown", "Clicky Blue"};
    if (l == "ru") return {"\xD0\x92\xD1\x8B\xD0\xBA\xD0\xBB.", "\xD0\x9C\xD1\x8F\xD0\xB3\xD0\xBA\xD0\xB8\xD0\xB9", "\xD0\x9A\xD1\x80\xD0\xB0\xD1\x81\xD0\xBD\xD1\x8B\xD0\xB9", "\xD0\x9A\xD0\xBE\xD1\x80\xD0\xB8\xD1\x87\xD0\xBD\xD0\xB5\xD0\xB2\xD1\x8B\xD0\xB9", "\xD0\xA1\xD0\xB8\xD0\xBD\xD0\xB8\xD0\xB9"};
    return {"\xE5\x85\xB3\xE9\x97\xAD", "\xE8\xBD\xBB\xE6\x9F\x94\xE9\xBA\xBB\xE5\xB0\x86\xE9\x9F\xB3", "\xE7\xBA\xBF\xE6\x80\xA7\xE7\xBA\xA2\xE8\xBD\xB4", "\xE6\xAE\xB5\xE8\x90\xBD\xE8\x8C\xB6\xE8\xBD\xB4", "\xE6\xB8\x85\xE8\x84\x86\xE9\x9D\x92\xE8\xBD\xB4"};
}

std::vector<std::string> languageLabels() {
    return {"\xE7\xAE\x80\xE4\xBD\x93\xE4\xB8\xAD\xE6\x96\x87 (zh-Hans)", "English (en)", "\xD0\xA0\xD1\x83\xD1\x81\xD1\x81\xD0\xBA\xD0\xB8\xD0\xB9 (ru)"};
}

} // namespace

SettingsDialog::SettingsDialog() = default;

SettingsDialog::~SettingsDialog() {
    close();
}

int SettingsDialog::sx(int px) const {
    return MulDiv(px, dpi_, 96);
}

void SettingsDialog::show(HINSTANCE hInstance, HWND ownerHwnd, const AppConfig& cfg, SettingsCallbacks callbacks) {
    hInstance_ = hInstance;
    ownerHwnd_ = ownerHwnd;
    config_ = cfg;
    callbacks_ = std::move(callbacks);

    if (isOpen()) {
        syncFromConfig(cfg);
        ShowWindow(hwnd_, SW_SHOWNORMAL);
        SetForegroundWindow(hwnd_);
        return;
    }

    INITCOMMONCONTROLSEX icex{};
    icex.dwSize = sizeof(icex);
    icex.dwICC = ICC_TAB_CLASSES | ICC_BAR_CLASSES | ICC_STANDARD_CLASSES;
    InitCommonControlsEx(&icex);

    if (!bgBrush_) {
        bgBrush_ = CreateSolidBrush(RGB(249, 248, 246));
    }

    WNDCLASSEXW wc{};
    wc.cbSize = sizeof(wc);
    wc.style = CS_HREDRAW | CS_VREDRAW;
    wc.lpfnWndProc = &SettingsDialog::staticWndProc;
    wc.hInstance = hInstance_;
    wc.hIcon = static_cast<HICON>(LoadImageW(hInstance_, MAKEINTRESOURCEW(IDI_POTEPUP_ICON), IMAGE_ICON, 32, 32, LR_DEFAULTCOLOR));
    wc.hIconSm = static_cast<HICON>(LoadImageW(hInstance_, MAKEINTRESOURCEW(IDI_POTEPUP_ICON), IMAGE_ICON, 16, 16, LR_DEFAULTCOLOR));
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.hbrBackground = bgBrush_;
    wc.lpszClassName = kSettingsClassName;
    RegisterClassExW(&wc);

    HDC screenDc = GetDC(nullptr);
    if (screenDc) {
        dpi_ = GetDeviceCaps(screenDc, LOGPIXELSX);
        if (dpi_ <= 0) dpi_ = 96;
        ReleaseDC(nullptr, screenDc);
    }

    const int winW = sx(560);
    const int winH = sx(492);
    const int screenW = GetSystemMetrics(SM_CXSCREEN);
    const int screenH = GetSystemMetrics(SM_CYSCREEN);
    const int posX = (screenW - winW) / 2;
    const int posY = (screenH - winH) / 2;

    const UiStrings s = getUiStrings(config_.language);
    hwnd_ = CreateWindowExW(
        WS_EX_DLGMODALFRAME,
        kSettingsClassName,
        utf8ToWide(s.settingsWindowTitle).c_str(),
        WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_CLIPCHILDREN,
        posX, posY, winW, winH,
        nullptr, nullptr, hInstance_, this
    );
    if (!hwnd_) return;

    buildControls();
    populateControls(config_);
    switchTab(currentTab_);

    ShowWindow(hwnd_, SW_SHOWNORMAL);
    UpdateWindow(hwnd_);
    SetForegroundWindow(hwnd_);
}

void SettingsDialog::close() {
    if (hwnd_ && IsWindow(hwnd_)) {
        DestroyWindow(hwnd_);
    }
    hwnd_ = nullptr;
    if (uiFont_) { DeleteObject(uiFont_); uiFont_ = nullptr; }
    if (boldFont_) { DeleteObject(boldFont_); boldFont_ = nullptr; }
    if (bgBrush_) { DeleteObject(bgBrush_); bgBrush_ = nullptr; }
}

void SettingsDialog::destroyControls() {
    if (!hwnd_) return;
    HWND child = GetWindow(hwnd_, GW_CHILD);
    while (child) {
        HWND next = GetWindow(child, GW_HWNDNEXT);
        DestroyWindow(child);
        child = next;
    }
    for (auto& page : tabPages_) page.clear();
    tabCtrl_ = nullptr;
    closeBtn_ = nullptr;
}

void SettingsDialog::buildControls() {
    destroyControls();
    if (!hwnd_) return;

    const UiStrings s = getUiStrings(config_.language);
    SetWindowTextW(hwnd_, utf8ToWide(s.settingsWindowTitle).c_str());

    if (uiFont_) DeleteObject(uiFont_);
    if (boldFont_) DeleteObject(boldFont_);
    const wchar_t* face = (normalizeLanguage(config_.language) == "zh-Hans") ? L"Microsoft YaHei UI" : L"Segoe UI";
    uiFont_ = CreateFontW(-MulDiv(9, dpi_, 72), 0, 0, 0, FW_NORMAL, FALSE, FALSE, FALSE,
                          DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY,
                          DEFAULT_PITCH | FF_SWISS, face);
    boldFont_ = CreateFontW(-MulDiv(9, dpi_, 72), 0, 0, 0, FW_SEMIBOLD, FALSE, FALSE, FALSE,
                            DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, CLEARTYPE_QUALITY,
                            DEFAULT_PITCH | FF_SWISS, face);

    RECT rcClient{};
    GetClientRect(hwnd_, &rcClient);
    const int cw = rcClient.right - rcClient.left;
    const int ch = rcClient.bottom - rcClient.top;

    const int pad = sx(14);
    const int footerH = sx(44);
    tabCtrl_ = CreateWindowExW(
        0, WC_TABCONTROLW, L"",
        WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS | TCS_TABS,
        pad, pad, cw - pad * 2, ch - pad * 2 - footerH,
        hwnd_, reinterpret_cast<HMENU>(static_cast<UINT_PTR>(kIdTabControl)), hInstance_, nullptr);
    SendMessageW(tabCtrl_, WM_SETFONT, reinterpret_cast<WPARAM>(uiFont_), TRUE);

    const auto tabs = buildSettingsTabs(config_.language);
    for (int i = 0; i < static_cast<int>(tabs.size()); ++i) {
        std::wstring title = utf8ToWide(tabs[i].title);
        TCITEMW tie{};
        tie.mask = TCIF_TEXT;
        tie.pszText = title.data();
        TabCtrl_InsertItem(tabCtrl_, i, &tie);
    }
    TabCtrl_SetCurSel(tabCtrl_, currentTab_);

    closeBtn_ = CreateWindowExW(
        0, L"BUTTON", utf8ToWide(s.btnClose).c_str(),
        WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON | WS_TABSTOP,
        cw - pad - sx(92), ch - pad - sx(30), sx(92), sx(30),
        hwnd_, reinterpret_cast<HMENU>(static_cast<UINT_PTR>(kIdCloseBtn)), hInstance_, nullptr);
    SendMessageW(closeBtn_, WM_SETFONT, reinterpret_cast<WPARAM>(uiFont_), TRUE);

    // Content area inside the tab control
    RECT tabRc{pad, pad, cw - pad, ch - pad - footerH};
    TabCtrl_AdjustRect(tabCtrl_, FALSE, &tabRc);
    const int cx = tabRc.left + sx(10);
    const int cy = tabRc.top + sx(8);
    const int contentW = (tabRc.right - tabRc.left) - sx(20);

    auto addCtrl = [&](int page, const wchar_t* cls, const std::string& textUtf8, DWORD style,
                       int x, int y, int w, int h, WORD id, bool bold = false) -> HWND {
        HWND ctrl = CreateWindowExW(
            0, cls, utf8ToWide(textUtf8).c_str(),
            WS_CHILD | style,
            x, y, w, h,
            hwnd_, id ? reinterpret_cast<HMENU>(static_cast<UINT_PTR>(id)) : nullptr, hInstance_, nullptr);
        SendMessageW(ctrl, WM_SETFONT, reinterpret_cast<WPARAM>(bold ? boldFont_ : uiFont_), TRUE);
        tabPages_[page].push_back(ctrl);
        return ctrl;
    };

    auto addCombo = [&](int page, int x, int y, int w, int h, WORD id, const std::vector<std::string>& items) -> HWND {
        HWND cmb = CreateWindowExW(
            0, L"COMBOBOX", L"",
            WS_CHILD | CBS_DROPDOWNLIST | WS_VSCROLL | WS_TABSTOP,
            x, y, w, h,
            hwnd_, reinterpret_cast<HMENU>(static_cast<UINT_PTR>(id)), hInstance_, nullptr);
        SendMessageW(cmb, WM_SETFONT, reinterpret_cast<WPARAM>(uiFont_), TRUE);
        for (const auto& item : items) {
            SendMessageW(cmb, CB_ADDSTRING, 0, reinterpret_cast<LPARAM>(utf8ToWide(item).c_str()));
        }
        tabPages_[page].push_back(cmb);
        return cmb;
    };

    auto addSlider = [&](int page, int x, int y, int w, int h, WORD id, int lo, int hi) -> HWND {
        HWND sld = CreateWindowExW(
            0, TRACKBAR_CLASSW, L"",
            WS_CHILD | TBS_HORZ | TBS_AUTOTICKS | WS_TABSTOP,
            x, y, w, h,
            hwnd_, reinterpret_cast<HMENU>(static_cast<UINT_PTR>(id)), hInstance_, nullptr);
        SendMessageW(sld, TBM_SETRANGE, TRUE, MAKELPARAM(lo, hi));
        SendMessageW(sld, TBM_SETTICFREQ, 10, 0);
        tabPages_[page].push_back(sld);
        return sld;
    };

    const int grpPad = sx(14);
    const int lblW = sx(118);
    const int ctrlX = cx + grpPad + lblW;
    const int ctrlW = contentW - grpPad * 2 - lblW;

    // -----------------------------------------------------------------------
    // Tab 0: Appearance (外观)
    // -----------------------------------------------------------------------
    {
        int y = cy;
        const int g1H = sx(94);
        addCtrl(0, L"BUTTON", s.grpBreedAndSkin, BS_GROUPBOX, cx, y, contentW, g1H, 0, true);
        addCtrl(0, L"STATIC", s.lblBreed, SS_LEFT | SS_CENTERIMAGE, cx + grpPad, y + sx(24), lblW - sx(8), sx(24), 0);

        std::vector<std::string> breedLabels;
        const Breed allBreeds[] = {Breed::Golden, Breed::Samoyed, Breed::Husky, Breed::Malamute, Breed::JackRussell, Breed::Shepherd};
        for (Breed b : allBreeds) breedLabels.push_back(localizedBreedLabel(b, config_.language));
        cmbBreed_ = addCombo(0, ctrlX, y + sx(24), ctrlW, sx(200), kIdBreedCombo, breedLabels);

        const int halfBtnW = (contentW - grpPad * 2 - sx(10)) / 2;
        addCtrl(0, L"BUTTON", s.btnImportPack, BS_PUSHBUTTON | WS_TABSTOP, cx + grpPad, y + sx(56), halfBtnW, sx(27), kIdImportPackBtn);
        addCtrl(0, L"BUTTON", s.btnOpenWorkshop, BS_PUSHBUTTON | WS_TABSTOP, cx + grpPad + halfBtnW + sx(10), y + sx(56), halfBtnW, sx(27), kIdWorkshopBtn);

        y += g1H + sx(10);
        const int g2H = sx(122);
        addCtrl(0, L"BUTTON", s.grpVisuals, BS_GROUPBOX, cx, y, contentW, g2H, 0, true);
        addCtrl(0, L"STATIC", s.lblScale, SS_LEFT | SS_CENTERIMAGE, cx + grpPad, y + sx(22), lblW - sx(8), sx(24), 0);
        sldScale_ = addSlider(0, ctrlX, y + sx(22), ctrlW - sx(54), sx(26), kIdScaleSlider, 50, 150);
        lblScaleVal_ = addCtrl(0, L"STATIC", "100%", SS_RIGHT | SS_CENTERIMAGE, ctrlX + ctrlW - sx(50), y + sx(22), sx(50), sx(24), 0);

        addCtrl(0, L"STATIC", s.lblOpacity, SS_LEFT | SS_CENTERIMAGE, cx + grpPad, y + sx(52), lblW - sx(8), sx(24), 0);
        sldOpacity_ = addSlider(0, ctrlX, y + sx(52), ctrlW - sx(54), sx(26), kIdOpacitySlider, 30, 100);
        lblOpacityVal_ = addCtrl(0, L"STATIC", "100%", SS_RIGHT | SS_CENTERIMAGE, ctrlX + ctrlW - sx(50), y + sx(52), sx(50), sx(24), 0);

        const int colW = (contentW - grpPad * 2) / 3;
        chkFlip_ = addCtrl(0, L"BUTTON", s.chkHorizontalFlip, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(86), colW, sx(22), kIdFlipCheck);
        chkSticker_ = addCtrl(0, L"BUTTON", s.chkStickerOutline, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad + colW, y + sx(86), colW, sx(22), kIdStickerCheck);
        chkPeripherals_ = addCtrl(0, L"BUTTON", s.chkShowPeripherals, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad + colW * 2, y + sx(86), colW + sx(8), sx(22), kIdPeripheralsCheck);

        y += g2H + sx(10);
        const int g3H = sx(118);
        addCtrl(0, L"BUTTON", s.grpKeyboardAndAcc, BS_GROUPBOX, cx, y, contentW, g3H, 0, true);
        addCtrl(0, L"STATIC", s.lblKbTheme, SS_LEFT | SS_CENTERIMAGE, cx + grpPad, y + sx(24), lblW - sx(8), sx(24), 0);
        cmbKbTheme_ = addCombo(0, ctrlX, y + sx(24), ctrlW, sx(160), kIdKbThemeCombo, kbThemeLabels(config_.language));

        addCtrl(0, L"STATIC", s.lblRgbMode, SS_LEFT | SS_CENTERIMAGE, cx + grpPad, y + sx(54), lblW - sx(8), sx(24), 0);
        cmbRgbMode_ = addCombo(0, ctrlX, y + sx(54), ctrlW, sx(140), kIdRgbModeCombo, rgbModeLabels(config_.language));

        addCtrl(0, L"STATIC", s.lblAccessory, SS_LEFT | SS_CENTERIMAGE, cx + grpPad, y + sx(84), lblW - sx(8), sx(24), 0);
        cmbAccessory_ = addCombo(0, ctrlX, y + sx(84), ctrlW, sx(160), kIdAccessoryCombo, accessoryLabels(config_.language));
    }

    // -----------------------------------------------------------------------
    // Tab 1: Interaction (互动)
    // -----------------------------------------------------------------------
    {
        int y = cy;
        const int g1H = sx(122);
        addCtrl(1, L"BUTTON", s.grpBubblesAndSound, BS_GROUPBOX, cx, y, contentW, g1H, 0, true);
        const int halfW = (contentW - grpPad * 2) / 2;
        chkBubbles_ = addCtrl(1, L"BUTTON", s.chkShowBubbles, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(24), halfW, sx(22), kIdBubblesCheck);
        chkMouseBubbles_ = addCtrl(1, L"BUTTON", s.chkMouseBubbles, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad + halfW, y + sx(24), halfW, sx(22), kIdMouseBubblesChk);

        addCtrl(1, L"STATIC", s.lblSoundProfile, SS_LEFT | SS_CENTERIMAGE, cx + grpPad, y + sx(54), lblW - sx(8), sx(24), 0);
        cmbSoundProfile_ = addCombo(1, ctrlX, y + sx(54), ctrlW, sx(180), kIdSoundCombo, soundProfileLabels(config_.language));

        addCtrl(1, L"STATIC", s.lblSoundVolume, SS_LEFT | SS_CENTERIMAGE, cx + grpPad, y + sx(86), lblW - sx(8), sx(24), 0);
        sldVolume_ = addSlider(1, ctrlX, y + sx(86), ctrlW - sx(54), sx(26), kIdVolumeSlider, 0, 100);
        lblVolumeVal_ = addCtrl(1, L"STATIC", "65%", SS_RIGHT | SS_CENTERIMAGE, ctrlX + ctrlW - sx(50), y + sx(86), sx(50), sx(24), 0);

        y += g1H + sx(12);
        const int g2H = sx(210);
        addCtrl(1, L"BUTTON", s.grpReactionsAndPlay, BS_GROUPBOX, cx, y, contentW, g2H, 0, true);
        chkHeadphones_ = addCtrl(1, L"BUTTON", s.chkAutoHeadphones, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(24), contentW - grpPad * 2, sx(22), kIdHeadphonesCheck);
        chkAutoPant_ = addCtrl(1, L"BUTTON", s.chkIdleAutoPant, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(52), halfW, sx(22), kIdAutoPantCheck);
        chkHeadPat_ = addCtrl(1, L"BUTTON", s.chkHeadPat, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad + halfW, y + sx(52), halfW, sx(22), kIdHeadPatCheck);
        chkLift_ = addCtrl(1, L"BUTTON", s.chkLiftReaction, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(80), halfW, sx(22), kIdLiftCheck);
        chkIdleNap_ = addCtrl(1, L"BUTTON", s.chkIdleNap, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad + halfW, y + sx(80), halfW, sx(22), kIdIdleNapCheck);
        chkFastMood_ = addCtrl(1, L"BUTTON", s.chkFastTypingMood, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(108), contentW - grpPad * 2, sx(22), kIdFastMoodCheck);

        const int thirdW = (contentW - grpPad * 2 - sx(16)) / 3;
        addCtrl(1, L"BUTTON", s.btnFrisbeeAuto, BS_PUSHBUTTON | WS_TABSTOP, cx + grpPad, y + sx(152), thirdW, sx(30), kIdFrisbeeAutoBtn);
        addCtrl(1, L"BUTTON", s.btnFrisbeeMidair, BS_PUSHBUTTON | WS_TABSTOP, cx + grpPad + thirdW + sx(8), y + sx(152), thirdW, sx(30), kIdFrisbeeMidairBtn);
        addCtrl(1, L"BUTTON", s.btnFrisbeeGround, BS_PUSHBUTTON | WS_TABSTOP, cx + grpPad + (thirdW + sx(8)) * 2, y + sx(152), thirdW, sx(30), kIdFrisbeeGroundBtn);
    }

    // -----------------------------------------------------------------------
    // Tab 2: Window & Live (窗口与直播)
    // -----------------------------------------------------------------------
    {
        int y = cy;
        const int g1H = sx(158);
        addCtrl(2, L"BUTTON", s.grpWindowBehavior, BS_GROUPBOX, cx, y, contentW, g1H, 0, true);
        chkAlwaysOnTop_ = addCtrl(2, L"BUTTON", s.chkAlwaysOnTop, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(26), contentW - grpPad * 2, sx(22), kIdAlwaysOnTopCheck);
        chkClickThrough_ = addCtrl(2, L"BUTTON", s.chkClickThrough, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(56), contentW - grpPad * 2, sx(22), kIdClickThruCheck);
        chkHidden_ = addCtrl(2, L"BUTTON", s.chkHidden, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(86), contentW - grpPad * 2, sx(22), kIdHiddenCheck);
        addCtrl(2, L"BUTTON", s.btnResetPosition, BS_PUSHBUTTON | WS_TABSTOP, cx + grpPad, y + sx(118), sx(170), sx(28), kIdResetPosBtn);

        y += g1H + sx(14);
        const int g2H = sx(112);
        addCtrl(2, L"BUTTON", s.grpObsCapture, BS_GROUPBOX, cx, y, contentW, g2H, 0, true);
        chkObsGreen_ = addCtrl(2, L"BUTTON", s.chkObsGreenScreen, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(28), contentW - grpPad * 2, sx(22), kIdObsGreenCheck);
        addCtrl(2, L"STATIC", s.lblObsHint, SS_LEFT, cx + grpPad, y + sx(58), contentW - grpPad * 2, sx(40), 0);
    }

    // -----------------------------------------------------------------------
    // Tab 3: General (通用)
    // -----------------------------------------------------------------------
    {
        int y = cy;
        const int g1H = sx(102);
        addCtrl(3, L"BUTTON", s.grpSystemAndLang, BS_GROUPBOX, cx, y, contentW, g1H, 0, true);
        chkAutostart_ = addCtrl(3, L"BUTTON", s.chkLaunchAtLogin, BS_AUTOCHECKBOX | WS_TABSTOP, cx + grpPad, y + sx(26), contentW - grpPad * 2, sx(22), kIdAutostartCheck);
        addCtrl(3, L"STATIC", s.lblLanguage, SS_LEFT | SS_CENTERIMAGE, cx + grpPad, y + sx(60), lblW - sx(8), sx(24), 0);
        cmbLanguage_ = addCombo(3, ctrlX, y + sx(60), ctrlW, sx(140), kIdLanguageCombo, languageLabels());

        y += g1H + sx(14);
        const int g2H = sx(116);
        addCtrl(3, L"BUTTON", s.grpAboutAndTools, BS_GROUPBOX, cx, y, contentW, g2H, 0, true);
        addCtrl(3, L"STATIC", s.lblAboutSummary, SS_LEFT, cx + grpPad, y + sx(28), contentW - grpPad * 2, sx(36), 0);

        const int halfBtnW = (contentW - grpPad * 2 - sx(10)) / 2;
        addCtrl(3, L"BUTTON", s.btnOpenWorkshop, BS_PUSHBUTTON | WS_TABSTOP, cx + grpPad, y + sx(72), halfBtnW, sx(28), kIdWorkshopBtnGen);
        addCtrl(3, L"BUTTON", s.btnCheckUpdates, BS_PUSHBUTTON | WS_TABSTOP, cx + grpPad + halfBtnW + sx(10), y + sx(72), halfBtnW, sx(28), kIdCheckUpdatesBtn);
    }
}

void SettingsDialog::switchTab(int tabIndex) {
    if (tabIndex < 0 || tabIndex >= 4) tabIndex = 0;
    currentTab_ = tabIndex;
    if (tabCtrl_) {
        TabCtrl_SetCurSel(tabCtrl_, currentTab_);
    }
    for (int p = 0; p < 4; ++p) {
        const int cmd = (p == currentTab_) ? SW_SHOW : SW_HIDE;
        for (HWND ctrl : tabPages_[p]) {
            if (ctrl) ShowWindow(ctrl, cmd);
        }
    }
    if (hwnd_) {
        InvalidateRect(hwnd_, nullptr, TRUE);
    }
}

void SettingsDialog::syncFromConfig(const AppConfig& cfg) {
    config_ = cfg;
    if (isOpen()) {
        populateControls(cfg);
    }
}

void SettingsDialog::populateControls(const AppConfig& cfg) {
    syncing_ = true;

    const auto setCheck = [](HWND h, bool v) {
        if (h) SendMessageW(h, BM_SETCHECK, v ? BST_CHECKED : BST_UNCHECKED, 0);
    };

    if (cmbBreed_) SendMessageW(cmbBreed_, CB_SETCURSEL, static_cast<WPARAM>(cfg.breed), 0);

    const int scalePct = static_cast<int>(std::round(clampScale(cfg.scale) * 100.0));
    if (sldScale_) SendMessageW(sldScale_, TBM_SETPOS, TRUE, scalePct);
    if (lblScaleVal_) SetWindowTextW(lblScaleVal_, (std::to_wstring(scalePct) + L"%").c_str());

    const int opacityPct = static_cast<int>(std::round(clampOpacity(cfg.opacity) * 100.0));
    if (sldOpacity_) SendMessageW(sldOpacity_, TBM_SETPOS, TRUE, opacityPct);
    if (lblOpacityVal_) SetWindowTextW(lblOpacityVal_, (std::to_wstring(opacityPct) + L"%").c_str());

    setCheck(chkFlip_, cfg.horizontalFlip);
    setCheck(chkSticker_, cfg.stickerOutline);
    setCheck(chkPeripherals_, cfg.showPeripherals);

    if (cmbKbTheme_) SendMessageW(cmbKbTheme_, CB_SETCURSEL, comboIndexOf(kKbThemeIds, cfg.kbTheme), 0);
    if (cmbRgbMode_) SendMessageW(cmbRgbMode_, CB_SETCURSEL, comboIndexOf(kRgbModeIds, cfg.rgbMode), 0);
    if (cmbAccessory_) SendMessageW(cmbAccessory_, CB_SETCURSEL, comboIndexOf(kAccessoryIds, cfg.accessory), 0);

    setCheck(chkBubbles_, cfg.showBubbles);
    setCheck(chkMouseBubbles_, cfg.mouseClickBubbles);
    if (cmbSoundProfile_) SendMessageW(cmbSoundProfile_, CB_SETCURSEL, comboIndexOf(kSoundProfileIds, cfg.soundProfile), 0);

    const int volPct = static_cast<int>(std::round(clampDouble(cfg.soundVolume, 0.0, 1.0) * 100.0));
    if (sldVolume_) SendMessageW(sldVolume_, TBM_SETPOS, TRUE, volPct);
    if (lblVolumeVal_) SetWindowTextW(lblVolumeVal_, (std::to_wstring(volPct) + L"%").c_str());

    setCheck(chkHeadphones_, cfg.autoHeadphonesOnMusic);
    setCheck(chkAutoPant_, cfg.idleAutoPant);
    setCheck(chkHeadPat_, cfg.enableHeadPat);
    setCheck(chkLift_, cfg.enableLiftReaction);
    setCheck(chkIdleNap_, cfg.enableIdleNap);
    setCheck(chkFastMood_, cfg.enableFastTypingMood);

    setCheck(chkAlwaysOnTop_, cfg.alwaysOnTop);
    setCheck(chkClickThrough_, cfg.clickThrough);
    setCheck(chkHidden_, cfg.hidden);
    setCheck(chkObsGreen_, cfg.obsGreenScreen);

    setCheck(chkAutostart_, cfg.launchAtLogin);
    if (cmbLanguage_) SendMessageW(cmbLanguage_, CB_SETCURSEL, comboIndexOf(kLanguageIds, normalizeLanguage(cfg.language)), 0);

    syncing_ = false;
}

void SettingsDialog::openImportFileDialog() {
    wchar_t fileBuf[MAX_PATH] = {};
    OPENFILENAMEW ofn{};
    ofn.lStructSize = sizeof(ofn);
    ofn.hwndOwner = hwnd_;
    ofn.lpstrFile = fileBuf;
    ofn.nMaxFile = MAX_PATH;
    ofn.lpstrFilter = L"PotePup Packs (*.potepup;*.potepup-kb;*.json;*.zip)\0*.potepup;*.potepup-kb;*.json;*.zip\0All Files (*.*)\0*.*\0";
    ofn.nFilterIndex = 1;
    ofn.Flags = OFN_PATHMUSTEXIST | OFN_FILEMUSTEXIST | OFN_NOCHANGEDIR;
    if (GetOpenFileNameW(&ofn)) {
        const std::string path = wideToUtf8(fileBuf);
        if (!path.empty() && callbacks_.onImportSkinPack) {
            callbacks_.onImportSkinPack(path);
        }
    }
}

void SettingsDialog::handleTrackBar(HWND sliderHwnd) {
    if (syncing_ || !sliderHwnd) return;
    if (sliderHwnd == sldScale_) {
        const int pct = static_cast<int>(SendMessageW(sldScale_, TBM_GETPOS, 0, 0));
        if (lblScaleVal_) SetWindowTextW(lblScaleVal_, (std::to_wstring(pct) + L"%").c_str());
        config_.scale = clampScale(pct / 100.0);
        if (callbacks_.onChangeScale) callbacks_.onChangeScale(config_.scale);
    } else if (sliderHwnd == sldOpacity_) {
        const int pct = static_cast<int>(SendMessageW(sldOpacity_, TBM_GETPOS, 0, 0));
        if (lblOpacityVal_) SetWindowTextW(lblOpacityVal_, (std::to_wstring(pct) + L"%").c_str());
        config_.opacity = clampOpacity(pct / 100.0);
        if (callbacks_.onChangeOpacity) callbacks_.onChangeOpacity(config_.opacity);
    } else if (sliderHwnd == sldVolume_) {
        const int pct = static_cast<int>(SendMessageW(sldVolume_, TBM_GETPOS, 0, 0));
        if (lblVolumeVal_) SetWindowTextW(lblVolumeVal_, (std::to_wstring(pct) + L"%").c_str());
        config_.soundVolume = clampDouble(pct / 100.0, 0.0, 1.0);
        if (callbacks_.onChangeSoundVolume) callbacks_.onChangeSoundVolume(config_.soundVolume);
    }
}

void SettingsDialog::handleCommand(WORD id, WORD notifyCode) {
    if (syncing_) return;

    const auto isChecked = [](HWND h) -> bool {
        return h && SendMessageW(h, BM_GETCHECK, 0, 0) == BST_CHECKED;
    };

    switch (id) {
        case kIdCloseBtn:
            DestroyWindow(hwnd_);
            break;

        case kIdBreedCombo:
            if (notifyCode == CBN_SELCHANGE && cmbBreed_) {
                const int idx = static_cast<int>(SendMessageW(cmbBreed_, CB_GETCURSEL, 0, 0));
                if (idx >= 0 && idx <= static_cast<int>(Breed::Shepherd)) {
                    config_.breed = static_cast<Breed>(idx);
                    if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(config_.breed);
                }
            }
            break;

        case kIdImportPackBtn:
            if (notifyCode == BN_CLICKED) openImportFileDialog();
            break;

        case kIdWorkshopBtn:
        case kIdWorkshopBtnGen:
            if (notifyCode == BN_CLICKED && callbacks_.onOpenWorkshop) callbacks_.onOpenWorkshop();
            break;

        case kIdFlipCheck:
            config_.horizontalFlip = isChecked(chkFlip_);
            if (callbacks_.onToggleHorizontalFlip) callbacks_.onToggleHorizontalFlip(config_.horizontalFlip);
            break;

        case kIdStickerCheck:
            config_.stickerOutline = isChecked(chkSticker_);
            if (callbacks_.onToggleStickerOutline) callbacks_.onToggleStickerOutline(config_.stickerOutline);
            break;

        case kIdPeripheralsCheck:
            config_.showPeripherals = isChecked(chkPeripherals_);
            if (callbacks_.onToggleShowPeripherals) callbacks_.onToggleShowPeripherals(config_.showPeripherals);
            break;

        case kIdKbThemeCombo:
            if (notifyCode == CBN_SELCHANGE && cmbKbTheme_) {
                const int idx = static_cast<int>(SendMessageW(cmbKbTheme_, CB_GETCURSEL, 0, 0));
                if (idx >= 0 && idx < static_cast<int>(kKbThemeIds.size())) {
                    config_.kbTheme = kKbThemeIds[idx];
                    if (callbacks_.onSelectKbTheme) callbacks_.onSelectKbTheme(config_.kbTheme);
                }
            }
            break;

        case kIdRgbModeCombo:
            if (notifyCode == CBN_SELCHANGE && cmbRgbMode_) {
                const int idx = static_cast<int>(SendMessageW(cmbRgbMode_, CB_GETCURSEL, 0, 0));
                if (idx >= 0 && idx < static_cast<int>(kRgbModeIds.size())) {
                    config_.rgbMode = kRgbModeIds[idx];
                    if (callbacks_.onSelectRgbMode) callbacks_.onSelectRgbMode(config_.rgbMode);
                }
            }
            break;

        case kIdAccessoryCombo:
            if (notifyCode == CBN_SELCHANGE && cmbAccessory_) {
                const int idx = static_cast<int>(SendMessageW(cmbAccessory_, CB_GETCURSEL, 0, 0));
                if (idx >= 0 && idx < static_cast<int>(kAccessoryIds.size())) {
                    config_.accessory = kAccessoryIds[idx];
                    if (callbacks_.onSelectAccessory) callbacks_.onSelectAccessory(config_.accessory);
                }
            }
            break;

        case kIdBubblesCheck:
            config_.showBubbles = isChecked(chkBubbles_);
            if (callbacks_.onToggleShowBubbles) callbacks_.onToggleShowBubbles(config_.showBubbles);
            break;

        case kIdMouseBubblesChk:
            config_.mouseClickBubbles = isChecked(chkMouseBubbles_);
            if (callbacks_.onToggleMouseBubbles) callbacks_.onToggleMouseBubbles(config_.mouseClickBubbles);
            break;

        case kIdSoundCombo:
            if (notifyCode == CBN_SELCHANGE && cmbSoundProfile_) {
                const int idx = static_cast<int>(SendMessageW(cmbSoundProfile_, CB_GETCURSEL, 0, 0));
                if (idx >= 0 && idx < static_cast<int>(kSoundProfileIds.size())) {
                    config_.soundProfile = kSoundProfileIds[idx];
                    config_.soundEnabled = (config_.soundProfile != "off");
                    if (callbacks_.onSelectSoundProfile) callbacks_.onSelectSoundProfile(config_.soundProfile);
                }
            }
            break;

        case kIdHeadphonesCheck:
            config_.autoHeadphonesOnMusic = isChecked(chkHeadphones_);
            if (callbacks_.onToggleAutoHeadphones) callbacks_.onToggleAutoHeadphones(config_.autoHeadphonesOnMusic);
            break;

        case kIdAutoPantCheck:
            config_.idleAutoPant = isChecked(chkAutoPant_);
            if (callbacks_.onToggleIdleAutoPant) callbacks_.onToggleIdleAutoPant(config_.idleAutoPant);
            break;

        case kIdHeadPatCheck:
            config_.enableHeadPat = isChecked(chkHeadPat_);
            if (callbacks_.onToggleHeadPat) callbacks_.onToggleHeadPat(config_.enableHeadPat);
            break;

        case kIdLiftCheck:
            config_.enableLiftReaction = isChecked(chkLift_);
            if (callbacks_.onToggleLiftReaction) callbacks_.onToggleLiftReaction(config_.enableLiftReaction);
            break;

        case kIdIdleNapCheck:
            config_.enableIdleNap = isChecked(chkIdleNap_);
            if (callbacks_.onToggleIdleNap) callbacks_.onToggleIdleNap(config_.enableIdleNap);
            break;

        case kIdFastMoodCheck:
            config_.enableFastTypingMood = isChecked(chkFastMood_);
            if (callbacks_.onToggleFastTypingMood) callbacks_.onToggleFastTypingMood(config_.enableFastTypingMood);
            break;

        case kIdFrisbeeAutoBtn:
            if (notifyCode == BN_CLICKED && callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("auto");
            break;
        case kIdFrisbeeMidairBtn:
            if (notifyCode == BN_CLICKED && callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("midair");
            break;
        case kIdFrisbeeGroundBtn:
            if (notifyCode == BN_CLICKED && callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("ground");
            break;

        case kIdAlwaysOnTopCheck:
            config_.alwaysOnTop = isChecked(chkAlwaysOnTop_);
            if (callbacks_.onToggleAlwaysOnTop) callbacks_.onToggleAlwaysOnTop(config_.alwaysOnTop);
            break;

        case kIdClickThruCheck:
            config_.clickThrough = isChecked(chkClickThrough_);
            if (callbacks_.onToggleClickThrough) callbacks_.onToggleClickThrough(config_.clickThrough);
            break;

        case kIdHiddenCheck:
            config_.hidden = isChecked(chkHidden_);
            if (callbacks_.onToggleHidden) callbacks_.onToggleHidden(config_.hidden);
            break;

        case kIdResetPosBtn:
            if (notifyCode == BN_CLICKED && callbacks_.onResetPosition) callbacks_.onResetPosition();
            break;

        case kIdObsGreenCheck:
            config_.obsGreenScreen = isChecked(chkObsGreen_);
            config_.greenScreen = config_.obsGreenScreen;
            if (callbacks_.onToggleObsGreenScreen) callbacks_.onToggleObsGreenScreen(config_.obsGreenScreen);
            break;

        case kIdAutostartCheck:
            config_.launchAtLogin = isChecked(chkAutostart_);
            if (callbacks_.onToggleLaunchAtLogin) callbacks_.onToggleLaunchAtLogin(config_.launchAtLogin);
            break;

        case kIdLanguageCombo:
            if (notifyCode == CBN_SELCHANGE && cmbLanguage_) {
                const int idx = static_cast<int>(SendMessageW(cmbLanguage_, CB_GETCURSEL, 0, 0));
                if (idx >= 0 && idx < static_cast<int>(kLanguageIds.size())) {
                    config_.language = kLanguageIds[idx];
                    if (callbacks_.onSelectLanguage) callbacks_.onSelectLanguage(config_.language);
                    buildControls();
                    populateControls(config_);
                    switchTab(currentTab_);
                }
            }
            break;

        case kIdCheckUpdatesBtn:
            if (notifyCode == BN_CLICKED && callbacks_.onCheckUpdates) callbacks_.onCheckUpdates();
            break;

        default:
            break;
    }
}

LRESULT CALLBACK SettingsDialog::staticWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    SettingsDialog* self = nullptr;
    if (msg == WM_NCCREATE) {
        auto* cs = reinterpret_cast<CREATESTRUCTW*>(lParam);
        self = static_cast<SettingsDialog*>(cs->lpCreateParams);
        SetWindowLongPtrW(hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(self));
        self->hwnd_ = hwnd;
    } else {
        self = reinterpret_cast<SettingsDialog*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
    }

    if (self) {
        return self->handleMessage(msg, wParam, lParam);
    }
    return DefWindowProcW(hwnd, msg, wParam, lParam);
}

LRESULT SettingsDialog::handleMessage(UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
        case WM_NOTIFY: {
            auto* nm = reinterpret_cast<NMHDR*>(lParam);
            if (nm && nm->hwndFrom == tabCtrl_ && nm->code == TCN_SELCHANGE) {
                const int sel = TabCtrl_GetCurSel(tabCtrl_);
                switchTab(sel);
            }
            return 0;
        }

        case WM_COMMAND:
            handleCommand(LOWORD(wParam), HIWORD(wParam));
            return 0;

        case WM_HSCROLL:
            handleTrackBar(reinterpret_cast<HWND>(lParam));
            return 0;

        case WM_CTLCOLORSTATIC:
        case WM_CTLCOLORBTN: {
            HDC hdc = reinterpret_cast<HDC>(wParam);
            SetBkMode(hdc, TRANSPARENT);
            SetTextColor(hdc, RGB(34, 30, 26));
            return reinterpret_cast<LRESULT>(bgBrush_ ? bgBrush_ : GetStockObject(WHITE_BRUSH));
        }

        case WM_CLOSE:
            DestroyWindow(hwnd_);
            return 0;

        case WM_DESTROY:
            for (auto& page : tabPages_) page.clear();
            tabCtrl_ = nullptr;
            closeBtn_ = nullptr;
            hwnd_ = nullptr;
            return 0;

        default:
            return DefWindowProcW(hwnd_, msg, wParam, lParam);
    }
}

} // namespace potepup::win

#endif // _WIN32
