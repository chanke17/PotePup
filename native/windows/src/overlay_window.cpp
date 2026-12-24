#include "overlay_window.h"
#include "resource.h"

#ifdef _WIN32

#include <dwmapi.h>
#include <windowsx.h>

namespace potepup::win {

namespace {
constexpr wchar_t kOverlayClassName[] = L"PotePupOverlayWindowClass";
constexpr UINT_PTR kSmartHitTimerId = 1;
constexpr UINT kSmartHitTimerMs = 16; // ~60Hz smart hit-test + coalesced batch flush tick
} // namespace

OverlayWindow::OverlayWindow() = default;

OverlayWindow::~OverlayWindow() {
    destroy();
}

bool OverlayWindow::create(HINSTANCE hInstance, const AppConfig& cfg, OverlayCallbacks callbacks) {
    hInstance_ = hInstance;
    callbacks_ = std::move(callbacks);
    scale_ = clampScale(cfg.scale);
    opacity_ = clampOpacity(cfg.opacity);
    alwaysOnTop_ = cfg.alwaysOnTop;
    clickThrough_ = cfg.clickThrough;
    hidden_ = cfg.hidden;
    obsGreenScreen_ = cfg.obsGreenScreen;

    WNDCLASSEXW wc{};
    wc.cbSize = sizeof(wc);
    wc.style = CS_HREDRAW | CS_VREDRAW;
    wc.lpfnWndProc = &OverlayWindow::staticWndProc;
    wc.hInstance = hInstance_;
    wc.hIcon = static_cast<HICON>(LoadImageW(hInstance_, MAKEINTRESOURCEW(IDI_POTEPUP_ICON), IMAGE_ICON, 32, 32, LR_DEFAULTCOLOR));
    wc.hIconSm = static_cast<HICON>(LoadImageW(hInstance_, MAKEINTRESOURCEW(IDI_POTEPUP_ICON), IMAGE_ICON, 16, 16, LR_DEFAULTCOLOR));
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.hbrBackground = nullptr;
    wc.lpszClassName = kOverlayClassName;
    RegisterClassExW(&wc);

    // Query primary monitor DPI & work area
    const HDC screenDc = GetDC(nullptr);
    if (screenDc) {
        const int dpiX = GetDeviceCaps(screenDc, LOGPIXELSX);
        if (dpiX > 0) dpiScale_ = static_cast<double>(dpiX) / 96.0;
        ReleaseDC(nullptr, screenDc);
    }

    RECT workRect{};
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &workRect, 0);
    const Rect2D workArea{
        static_cast<double>(workRect.left),
        static_cast<double>(workRect.top),
        static_cast<double>(workRect.right - workRect.left),
        static_cast<double>(workRect.bottom - workRect.top)
    };

    const Size2D envSz = envelopeSize(dpiScale_);
    const double ratio = visualRatioForScale(scale_);
    const Size2D visSz{envSz.width * ratio, envSz.height * ratio};

    Point2D visOrigin = cfg.hasSavedPosition
        ? clampOriginToBounds({static_cast<double>(cfg.windowX), static_cast<double>(cfg.windowY)}, visSz, workArea)
        : defaultVisibleOriginBottomRight(visSz, workArea);
    Point2D envOrigin = envelopeOriginForVisibleOrigin(visOrigin, scale_, envSz);

    DWORD exStyle = WS_EX_LAYERED;
    if (alwaysOnTop_) {
        exStyle |= WS_EX_TOPMOST;
    }
    if (!obsGreenScreen_) {
        exStyle |= WS_EX_TOOLWINDOW;
    }

    hwnd_ = CreateWindowExW(
        exStyle,
        kOverlayClassName,
        L"PotePup",
        WS_POPUP,
        static_cast<int>(envOrigin.x),
        static_cast<int>(envOrigin.y),
        static_cast<int>(envSz.width),
        static_cast<int>(envSz.height),
        nullptr,
        nullptr,
        hInstance_,
        this
    );
    if (!hwnd_) return false;

    // Enable per-pixel DWM alpha sheet so WebView2 transparent background composites cleanly
    SetLayeredWindowAttributes(hwnd_, 0, static_cast<BYTE>(std::round(opacity_ * 255.0)), LWA_ALPHA);
    MARGINS glassMargins{-1, -1, -1, -1};
    DwmExtendFrameIntoClientArea(hwnd_, &glassMargins);

    ShowWindow(hwnd_, hidden_ ? SW_HIDE : SW_SHOWNOACTIVATE);
    UpdateWindow(hwnd_);
    SetTimer(hwnd_, kSmartHitTimerId, kSmartHitTimerMs, nullptr);
    updateSmartClickThrough();
    return true;
}

void OverlayWindow::destroy() {
    if (hwnd_) {
        KillTimer(hwnd_, kSmartHitTimerId);
        DestroyWindow(hwnd_);
        hwnd_ = nullptr;
    }
}

Rect2D OverlayWindow::envelopeRect() const {
    if (!hwnd_) return {};
    RECT rc{};
    GetWindowRect(hwnd_, &rc);
    return {
        static_cast<double>(rc.left),
        static_cast<double>(rc.top),
        static_cast<double>(rc.right - rc.left),
        static_cast<double>(rc.bottom - rc.top)
    };
}

Rect2D OverlayWindow::currentMonitorWorkArea() const {
    HMONITOR mon = hwnd_
        ? MonitorFromWindow(hwnd_, MONITOR_DEFAULTTONEAREST)
        : MonitorFromPoint(POINT{0, 0}, MONITOR_DEFAULTTOPRIMARY);
    MONITORINFO mi{};
    mi.cbSize = sizeof(mi);
    if (GetMonitorInfoW(mon, &mi)) {
        return {
            static_cast<double>(mi.rcWork.left),
            static_cast<double>(mi.rcWork.top),
            static_cast<double>(mi.rcWork.right - mi.rcWork.left),
            static_cast<double>(mi.rcWork.bottom - mi.rcWork.top)
        };
    }
    return {0.0, 0.0, 1920.0, 1040.0};
}

Size2D OverlayWindow::currentMonitorSize() const {
    HMONITOR mon = hwnd_
        ? MonitorFromWindow(hwnd_, MONITOR_DEFAULTTONEAREST)
        : MonitorFromPoint(POINT{0, 0}, MONITOR_DEFAULTTOPRIMARY);
    MONITORINFO mi{};
    mi.cbSize = sizeof(mi);
    if (GetMonitorInfoW(mon, &mi)) {
        return {
            static_cast<double>(mi.rcMonitor.right - mi.rcMonitor.left),
            static_cast<double>(mi.rcMonitor.bottom - mi.rcMonitor.top)
        };
    }
    return {1920.0, 1080.0};
}

void OverlayWindow::setScale(double scale) {
    scale_ = clampScale(scale);
    if (!hwnd_ || arenaExpanded_) return;

    // Keep fixed 1.5x envelope window size stationary; only clamp origin if enlarging pushes
    // the visible scaled pet past the monitor work area.
    const Rect2D curEnv = envelopeRect();
    const Rect2D vis = visiblePetRect(curEnv, scale_);
    const Rect2D work = currentMonitorWorkArea();
    const Point2D clampedVis = clampOriginToBounds({vis.x, vis.y}, {vis.width, vis.height}, work);

    if (std::abs(clampedVis.x - vis.x) > 0.5 || std::abs(clampedVis.y - vis.y) > 0.5) {
        const Point2D newEnv = envelopeOriginForVisibleOrigin(clampedVis, scale_, {curEnv.width, curEnv.height});
        applyPosition(static_cast<int>(newEnv.x), static_cast<int>(newEnv.y),
                      static_cast<int>(curEnv.width), static_cast<int>(curEnv.height));
        if (callbacks_.onPositionChanged) {
            callbacks_.onPositionChanged(static_cast<int>(std::round(clampedVis.x)),
                                         static_cast<int>(std::round(clampedVis.y)));
        }
    }
    updateSmartClickThrough();
}

void OverlayWindow::setOpacity(double opacity) {
    opacity_ = clampOpacity(opacity);
    if (!hwnd_) return;
    SetLayeredWindowAttributes(hwnd_, 0, static_cast<BYTE>(std::round(opacity_ * 255.0)), LWA_ALPHA);
}

void OverlayWindow::setAlwaysOnTop(bool alwaysOnTop) {
    alwaysOnTop_ = alwaysOnTop;
    if (!hwnd_) return;
    applyWindowStyles(currentlyClickThrough_);
}

void OverlayWindow::setClickThrough(bool enabled) {
    clickThrough_ = enabled;
    updateSmartClickThrough();
}

void OverlayWindow::setHidden(bool hidden) {
    hidden_ = hidden;
    if (!hwnd_) return;
    ShowWindow(hwnd_, hidden_ ? SW_HIDE : SW_SHOWNOACTIVATE);
}

void OverlayWindow::setObsGreenScreen(bool enabled) {
    obsGreenScreen_ = enabled;
    if (!hwnd_) return;
    updateSmartClickThrough();
    InvalidateRect(hwnd_, nullptr, TRUE);
}

void OverlayWindow::resetPosition() {
    if (!hwnd_) return;
    if (arenaExpanded_) collapseFrisbeeArena();

    const Rect2D work = currentMonitorWorkArea();
    const Size2D envSz = envelopeSize(dpiScale_);
    const double ratio = visualRatioForScale(scale_);
    const Size2D visSz{envSz.width * ratio, envSz.height * ratio};
    const Point2D visOrigin = defaultVisibleOriginBottomRight(visSz, work);
    const Point2D envOrigin = envelopeOriginForVisibleOrigin(visOrigin, scale_, envSz);

    applyPosition(static_cast<int>(envOrigin.x), static_cast<int>(envOrigin.y),
                  static_cast<int>(envSz.width), static_cast<int>(envSz.height));
    if (callbacks_.onPositionChanged) {
        callbacks_.onPositionChanged(static_cast<int>(std::round(visOrigin.x)),
                                     static_cast<int>(std::round(visOrigin.y)));
    }
}

bool OverlayWindow::tryBeginDrag(const Point2D& screenCursor, bool altPressed) {
    if (!hwnd_ || hidden_ || arenaExpanded_) return false;
    if (clickThrough_ && !altPressed) return false;

    const Rect2D env = envelopeRect();
    if (!isPointInInteractiveCoreInEnvelope(screenCursor, env, scale_)) return false;

    // Pass desk mini-frisbee clicks straight to WebView2 unless Alt is held for forced drag
    if (!altPressed && isPointInDeskFrisbeePropInEnvelope(screenCursor, env, scale_)) {
        return false;
    }

    dragging_ = true;
    dragStartCursor_ = screenCursor;
    dragStartWindow_ = {env.x, env.y};
    if (callbacks_.onDragStateChanged) callbacks_.onDragStateChanged(true);
    return true;
}

void OverlayWindow::updateDrag(const Point2D& screenCursor) {
    if (!dragging_ || !hwnd_) return;
    const Rect2D curEnv = envelopeRect();
    const double dx = screenCursor.x - dragStartCursor_.x;
    const double dy = screenCursor.y - dragStartCursor_.y;
    const Rect2D proposedEnv{dragStartWindow_.x + dx, dragStartWindow_.y + dy, curEnv.width, curEnv.height};
    const Rect2D proposedVis = visiblePetRect(proposedEnv, scale_);
    const Rect2D work = currentMonitorWorkArea();
    const Point2D clampedVis = clampOriginToBounds({proposedVis.x, proposedVis.y},
                                                   {proposedVis.width, proposedVis.height}, work);
    const Point2D clampedEnv = envelopeOriginForVisibleOrigin(clampedVis, scale_, {curEnv.width, curEnv.height});
    applyPosition(static_cast<int>(clampedEnv.x), static_cast<int>(clampedEnv.y),
                  static_cast<int>(curEnv.width), static_cast<int>(curEnv.height));
}

void OverlayWindow::endDrag() {
    if (!dragging_) return;
    dragging_ = false;
    const Rect2D vis = visiblePetRect(envelopeRect(), scale_);
    if (callbacks_.onDragStateChanged) callbacks_.onDragStateChanged(false);
    if (callbacks_.onPositionChanged) {
        callbacks_.onPositionChanged(static_cast<int>(std::round(vis.x)),
                                     static_cast<int>(std::round(vis.y)));
    }
}

void OverlayWindow::expandFrisbeeArena(bool grabbing) {
    if (!hwnd_) return;
    if (!arenaExpanded_) {
        savedHomeEnvelope_ = envelopeRect();
        arenaExpanded_ = true;
    }
    arenaChasing_ = !grabbing;
    const Rect2D work = currentMonitorWorkArea();
    applyPosition(static_cast<int>(work.x), static_cast<int>(work.y),
                  static_cast<int>(work.width), static_cast<int>(work.height));
    updateSmartClickThrough();
}

void OverlayWindow::setFrisbeeChasingClickThrough() {
    if (!arenaExpanded_) return;
    arenaChasing_ = true;
    updateSmartClickThrough();
}

void OverlayWindow::collapseFrisbeeArena() {
    if (!hwnd_ || !arenaExpanded_) return;
    arenaExpanded_ = false;
    arenaChasing_ = false;
    applyPosition(static_cast<int>(savedHomeEnvelope_.x), static_cast<int>(savedHomeEnvelope_.y),
                  static_cast<int>(savedHomeEnvelope_.width), static_cast<int>(savedHomeEnvelope_.height));
    updateSmartClickThrough();
}

void OverlayWindow::updateSmartClickThrough() {
    if (!hwnd_ || hidden_) return;

    bool wantTransparent = false;
    if (arenaExpanded_) {
        wantTransparent = arenaChasing_;
    } else if (obsGreenScreen_) {
        wantTransparent = false;
    } else {
        POINT pt{};
        GetCursorPos(&pt);
        const Point2D cursor{static_cast<double>(pt.x), static_cast<double>(pt.y)};
        const bool altDown = (GetAsyncKeyState(VK_MENU) & 0x8000) != 0;
        const bool inCore = isPointInInteractiveCoreInEnvelope(cursor, envelopeRect(), scale_);

        if (dragging_) {
            wantTransparent = false;
        } else if (clickThrough_) {
            // Alt temporarily unlocks click-through while cursor is over the pet
            wantTransparent = !(altDown && inCore);
        } else {
            // Outer transparent envelope margins remain 100% click-through
            wantTransparent = !inCore;
        }
    }

    applyWindowStyles(wantTransparent);
}

void OverlayWindow::applyWindowStyles(bool transparentForInput) {
    if (!hwnd_) return;
    LONG_PTR ex = GetWindowLongPtrW(hwnd_, GWL_EXSTYLE);
    LONG_PTR desired = (ex | WS_EX_LAYERED);
    if (alwaysOnTop_ || arenaExpanded_) {
        desired |= WS_EX_TOPMOST;
    } else {
        desired &= ~static_cast<LONG_PTR>(WS_EX_TOPMOST);
    }
    if (obsGreenScreen_) {
        desired &= ~static_cast<LONG_PTR>(WS_EX_TOOLWINDOW);
    } else {
        desired |= WS_EX_TOOLWINDOW;
    }
    if (transparentForInput) {
        desired |= WS_EX_TRANSPARENT;
    } else {
        desired &= ~static_cast<LONG_PTR>(WS_EX_TRANSPARENT);
    }

    const HWND zOrder = (alwaysOnTop_ || arenaExpanded_) ? HWND_TOPMOST : HWND_NOTOPMOST;
    if (desired != ex) {
        SetWindowLongPtrW(hwnd_, GWL_EXSTYLE, desired);
    }
    SetWindowPos(hwnd_, zOrder, 0, 0, 0, 0,
                 SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED);
    currentlyClickThrough_ = transparentForInput;
}

void OverlayWindow::applyPosition(int envX, int envY, int width, int height) {
    if (!hwnd_) return;
    const HWND zOrder = (alwaysOnTop_ || arenaExpanded_) ? HWND_TOPMOST : HWND_NOTOPMOST;
    SetWindowPos(hwnd_, zOrder, envX, envY, width, height, SWP_NOACTIVATE);
}

LRESULT CALLBACK OverlayWindow::staticWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    OverlayWindow* self = nullptr;
    if (msg == WM_NCCREATE) {
        auto* cs = reinterpret_cast<CREATESTRUCTW*>(lParam);
        self = static_cast<OverlayWindow*>(cs->lpCreateParams);
        SetWindowLongPtrW(hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(self));
        self->hwnd_ = hwnd;
    } else {
        self = reinterpret_cast<OverlayWindow*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
    }

    if (self) {
        return self->handleMessage(msg, wParam, lParam);
    }
    return DefWindowProcW(hwnd, msg, wParam, lParam);
}

LRESULT OverlayWindow::handleMessage(UINT msg, WPARAM wParam, LPARAM lParam) {
    switch (msg) {
        case WM_INPUT:
            if (callbacks_.onRawInput) callbacks_.onRawInput(lParam);
            return 0;

        case WM_POTEPUP_TRAY:
            if (callbacks_.onTrayMessage) callbacks_.onTrayMessage(wParam, lParam);
            return 0;

        case WM_POTEPUP_AUDIO_STATE:
            if (callbacks_.onAudioStateChanged) callbacks_.onAudioStateChanged(wParam != 0);
            return 0;

        case WM_TIMER:
            if (wParam == kSmartHitTimerId) {
                updateSmartClickThrough();
                if (callbacks_.onTimerTick) callbacks_.onTimerTick();
            }
            return 0;

        case WM_SIZE:
            if (callbacks_.onSizeChanged) {
                callbacks_.onSizeChanged(LOWORD(lParam), HIWORD(lParam));
            }
            return 0;

        case WM_DPICHANGED: {
            const UINT newDpi = HIWORD(wParam);
            if (newDpi > 0) {
                dpiScale_ = static_cast<double>(newDpi) / 96.0;
                if (!arenaExpanded_) {
                    const auto* suggested = reinterpret_cast<const RECT*>(lParam);
                    const Size2D envSz = envelopeSize(dpiScale_);
                    applyPosition(suggested->left, suggested->top,
                                  static_cast<int>(envSz.width), static_cast<int>(envSz.height));
                }
            }
            return 0;
        }

        case WM_ERASEBKGND:
            if (obsGreenScreen_) {
                HDC hdc = reinterpret_cast<HDC>(wParam);
                RECT rc{};
                GetClientRect(hwnd_, &rc);
                HBRUSH brush = CreateSolidBrush(RGB(0, 255, 0));
                FillRect(hdc, &rc, brush);
                DeleteObject(brush);
                return 1;
            }
            return 1;

        case WM_MOUSEWHEEL: {
            const int delta = GET_WHEEL_DELTA_WPARAM(wParam);
            if (delta != 0 && callbacks_.onWheelZoom) {
                const double step = (delta > 0 ? 0.05 : -0.05);
                callbacks_.onWheelZoom(clampScale(scale_ + step));
            }
            return 0;
        }

        case WM_DESTROY:
            KillTimer(hwnd_, kSmartHitTimerId);
            if (callbacks_.onDestroy) callbacks_.onDestroy();
            PostQuitMessage(0);
            return 0;

        default:
            return DefWindowProcW(hwnd_, msg, wParam, lParam);
    }
}

} // namespace potepup::win

#endif // _WIN32
