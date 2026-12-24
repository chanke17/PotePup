#pragma once

#include "bridge.h"
#include "config.h"
#include "core_logic.h"

#include <functional>
#include <string>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif

namespace potepup::win {

#ifdef _WIN32

inline constexpr UINT WM_POTEPUP_TRAY         = WM_APP + 100;
inline constexpr UINT WM_POTEPUP_AUDIO_STATE  = WM_APP + 101;

struct OverlayCallbacks {
    std::function<void(LPARAM lParam)> onRawInput;
    std::function<void(WPARAM wParam, LPARAM lParam)> onTrayMessage;
    std::function<void(bool isPlaying)> onAudioStateChanged;
    std::function<void(double newScale)> onWheelZoom;
    std::function<void(int newVisibleX, int newVisibleY)> onPositionChanged;
    std::function<void(int newWidth, int newHeight)> onSizeChanged;
    std::function<void(bool dragging)> onDragStateChanged;
    std::function<void()> onTimerTick;
    std::function<void()> onDestroy;
};

class OverlayWindow {
public:
    OverlayWindow();
    ~OverlayWindow();

    OverlayWindow(const OverlayWindow&) = delete;
    OverlayWindow& operator=(const OverlayWindow&) = delete;

    bool create(HINSTANCE hInstance, const AppConfig& cfg, OverlayCallbacks callbacks);
    void destroy();

    HWND hwnd() const { return hwnd_; }
    double dpiScale() const { return dpiScale_; }
    Rect2D envelopeRect() const;
    Rect2D currentMonitorWorkArea() const;
    Size2D currentMonitorSize() const;

    void setScale(double scale);
    void setOpacity(double opacity);
    void setAlwaysOnTop(bool alwaysOnTop);
    void setClickThrough(bool enabled);
    void setHidden(bool hidden);
    void setObsGreenScreen(bool enabled);
    void resetPosition();

    // Drag & frisbee arena lifecycle
    bool tryBeginDrag(const Point2D& screenCursor, bool altPressed);
    void updateDrag(const Point2D& screenCursor);
    void endDrag();
    bool isDragging() const { return dragging_; }

    void expandFrisbeeArena(bool grabbing);
    void setFrisbeeChasingClickThrough();
    void collapseFrisbeeArena();
    bool isFrisbeeArenaExpanded() const { return arenaExpanded_; }

    void updateSmartClickThrough();

private:
    static LRESULT CALLBACK staticWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam);
    LRESULT handleMessage(UINT msg, WPARAM wParam, LPARAM lParam);

    void applyWindowStyles(bool transparentForInput);
    void applyPosition(int envX, int envY, int width, int height);

    HINSTANCE hInstance_ = nullptr;
    HWND hwnd_ = nullptr;
    OverlayCallbacks callbacks_;
    double dpiScale_ = 1.0;
    double scale_ = 1.0;
    double opacity_ = 1.0;
    bool alwaysOnTop_ = true;
    bool clickThrough_ = false;
    bool hidden_ = false;
    bool obsGreenScreen_ = false;
    bool currentlyClickThrough_ = false;

    bool dragging_ = false;
    Point2D dragStartCursor_{};
    Point2D dragStartWindow_{};

    bool arenaExpanded_ = false;
    bool arenaChasing_ = false;
    Rect2D savedHomeEnvelope_{};
};

#endif // _WIN32

} // namespace potepup::win
