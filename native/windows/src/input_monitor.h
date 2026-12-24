#pragma once

#include "core_logic.h"

#include <functional>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif

namespace potepup::win {

#ifdef _WIN32

struct InputMonitorCallbacks {
    std::function<Rect2D()> getEnvelopeRect;
    std::function<Size2D()> getScreenSize;
    std::function<double()> getScale;
    std::function<bool(const Point2D& screenCursor, bool altPressed)> onTryBeginDrag;
    std::function<void(const Point2D& screenCursor)> onDragMove;
    std::function<void()> onDragEnd;
    std::function<void(double deltaScale)> onWheelOverPet;
    std::function<void(const Point2D& screenCursor)> onRightClickOverPet;
};

/// Pure in-memory global keyboard & mouse listener using Win32 Raw Input (`WM_INPUT`).
/// - Penetrates CJK IME composition because it reads hardware scan codes directly.
/// - Never inspects text, never writes to disk, never transmits over the network.
class InputMonitor {
public:
    InputMonitor();
    ~InputMonitor();

    bool start(HWND targetHwnd, InputMonitorCallbacks callbacks);
    void stop();

    void handleRawInputMessage(LPARAM lParam);
    std::optional<InputBatch> popReadyBatch(double nowSec);
    void completeInFlight();
    void setPaused(bool paused);

private:
    static double monotonicSeconds();
    void handleRawKeyboard(const RAWKEYBOARD& kb, double nowSec);
    void handleRawMouse(const RAWMOUSE& mouse, double nowSec);

    HWND targetHwnd_ = nullptr;
    bool registered_ = false;
    bool draggingWindow_ = false;
    InputMonitorCallbacks callbacks_;
    MouseMoveThrottler mouseThrottler_;
    KeyRepeatThrottler repeatThrottler_;
    InputBatchCoalescer coalescer_;
};

#endif // _WIN32

} // namespace potepup::win
