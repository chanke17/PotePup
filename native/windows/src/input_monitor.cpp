#include "input_monitor.h"

#ifdef _WIN32

#include <chrono>
#include <vector>

namespace potepup::win {

InputMonitor::InputMonitor() = default;

InputMonitor::~InputMonitor() {
    stop();
}

double InputMonitor::monotonicSeconds() {
    using clock = std::chrono::steady_clock;
    return std::chrono::duration<double>(clock::now().time_since_epoch()).count();
}

bool InputMonitor::start(HWND targetHwnd, InputMonitorCallbacks callbacks) {
    targetHwnd_ = targetHwnd;
    callbacks_ = std::move(callbacks);

    RAWINPUTDEVICE devices[2]{};
    // Generic Desktop Controls -> Keyboard (Usage Page 0x01, Usage 0x06)
    devices[0].usUsagePage = 0x01;
    devices[0].usUsage = 0x06;
    devices[0].dwFlags = RIDEV_INPUTSINK;
    devices[0].hwndTarget = targetHwnd_;

    // Generic Desktop Controls -> Mouse (Usage Page 0x01, Usage 0x02)
    devices[1].usUsagePage = 0x01;
    devices[1].usUsage = 0x02;
    devices[1].dwFlags = RIDEV_INPUTSINK;
    devices[1].hwndTarget = targetHwnd_;

    registered_ = (RegisterRawInputDevices(devices, 2, sizeof(RAWINPUTDEVICE)) == TRUE);
    return registered_;
}

void InputMonitor::stop() {
    if (registered_) {
        RAWINPUTDEVICE devices[2]{};
        devices[0].usUsagePage = 0x01;
        devices[0].usUsage = 0x06;
        devices[0].dwFlags = RIDEV_REMOVE;
        devices[0].hwndTarget = nullptr;

        devices[1].usUsagePage = 0x01;
        devices[1].usUsage = 0x02;
        devices[1].dwFlags = RIDEV_REMOVE;
        devices[1].hwndTarget = nullptr;

        RegisterRawInputDevices(devices, 2, sizeof(RAWINPUTDEVICE));
        registered_ = false;
    }
    draggingWindow_ = false;
    repeatThrottler_.reset();
    mouseThrottler_.reset();
    coalescer_.reset();
}

void InputMonitor::handleRawInputMessage(LPARAM lParam) {
    UINT size = 0;
    if (GetRawInputData(reinterpret_cast<HRAWINPUT>(lParam), RID_INPUT,
                        nullptr, &size, sizeof(RAWINPUTHEADER)) != 0 || size == 0) {
        return;
    }

    alignas(RAWINPUT) uint8_t stackBuf[256];
    std::vector<uint8_t> heapBuf;
    uint8_t* ptr = stackBuf;
    if (size > sizeof(stackBuf)) {
        heapBuf.resize(size);
        ptr = heapBuf.data();
    }

    if (GetRawInputData(reinterpret_cast<HRAWINPUT>(lParam), RID_INPUT,
                        ptr, &size, sizeof(RAWINPUTHEADER)) != size) {
        return;
    }

    const auto* raw = reinterpret_cast<const RAWINPUT*>(ptr);
    const double nowSec = monotonicSeconds();
    if (raw->header.dwType == RIM_TYPEKEYBOARD) {
        handleRawKeyboard(raw->data.keyboard, nowSec);
    } else if (raw->header.dwType == RIM_TYPEMOUSE) {
        handleRawMouse(raw->data.mouse, nowSec);
    }
}

void InputMonitor::handleRawKeyboard(const RAWKEYBOARD& kb, double nowSec) {
    const auto mapped = mapWindowsRawKey(kb.MakeCode, kb.Flags, kb.VKey);
    if (!mapped.has_value()) return;

    const bool isKeyUp = (kb.Flags & RI_KEY_BREAK) != 0;
    if (isKeyUp) {
        repeatThrottler_.markKeyUp(mapped->code);
        coalescer_.enqueueKeyUp(mapped->code);
    } else {
        if (repeatThrottler_.shouldAllowKeyDown(mapped->code, nowSec)) {
            mouseThrottler_.markActivity(nowSec);
            coalescer_.enqueueKeyDown(*mapped, nowSec);
        }
    }
}

void InputMonitor::handleRawMouse(const RAWMOUSE& mouse, double nowSec) {
    POINT pt{};
    GetCursorPos(&pt);
    const Point2D screenCursor{static_cast<double>(pt.x), static_cast<double>(pt.y)};
    const bool altDown = (GetAsyncKeyState(VK_MENU) & 0x8000) != 0;

    const USHORT bf = mouse.usButtonFlags;
    if (bf & RI_MOUSE_LEFT_BUTTON_DOWN) {
        if (callbacks_.onTryBeginDrag && callbacks_.onTryBeginDrag(screenCursor, altDown)) {
            draggingWindow_ = true;
        }
        mouseThrottler_.markActivity(nowSec);
        coalescer_.enqueueMouseDown(MouseButton::Left, nowSec);
    }
    if (bf & RI_MOUSE_LEFT_BUTTON_UP) {
        if (draggingWindow_) {
            draggingWindow_ = false;
            if (callbacks_.onDragEnd) callbacks_.onDragEnd();
        }
        mouseThrottler_.markActivity(nowSec);
        coalescer_.enqueueMouseUp(MouseButton::Left, nowSec);
    }
    if (bf & RI_MOUSE_RIGHT_BUTTON_DOWN) {
        mouseThrottler_.markActivity(nowSec);
        coalescer_.enqueueMouseDown(MouseButton::Right, nowSec);
    }
    if (bf & RI_MOUSE_RIGHT_BUTTON_UP) {
        mouseThrottler_.markActivity(nowSec);
        coalescer_.enqueueMouseUp(MouseButton::Right, nowSec);
        if (callbacks_.onRightClickOverPet && callbacks_.getEnvelopeRect && callbacks_.getScale) {
            if (isPointInInteractiveCoreInEnvelope(screenCursor, callbacks_.getEnvelopeRect(), callbacks_.getScale())) {
                callbacks_.onRightClickOverPet(screenCursor);
            }
        }
    }
    if (bf & RI_MOUSE_MIDDLE_BUTTON_DOWN) {
        mouseThrottler_.markActivity(nowSec);
        coalescer_.enqueueMouseDown(MouseButton::Middle, nowSec);
    }
    if (bf & RI_MOUSE_MIDDLE_BUTTON_UP) {
        mouseThrottler_.markActivity(nowSec);
        coalescer_.enqueueMouseUp(MouseButton::Middle, nowSec);
    }

    if (bf & RI_MOUSE_WHEEL) {
        const SHORT wheelDelta = static_cast<SHORT>(mouse.usButtonData);
        if (wheelDelta != 0 && callbacks_.onWheelOverPet && callbacks_.getEnvelopeRect && callbacks_.getScale) {
            if (isPointInInteractiveCoreInEnvelope(screenCursor, callbacks_.getEnvelopeRect(), callbacks_.getScale())) {
                callbacks_.onWheelOverPet(wheelDelta > 0 ? 0.05 : -0.05);
            }
        }
    }

    if (draggingWindow_ && callbacks_.onDragMove) {
        callbacks_.onDragMove(screenCursor);
    }

    if (mouse.lLastX != 0 || mouse.lLastY != 0) {
        if (callbacks_.getEnvelopeRect && callbacks_.getScreenSize && callbacks_.getScale) {
            const Rect2D env = callbacks_.getEnvelopeRect();
            const Size2D scr = callbacks_.getScreenSize();
            const double scale = callbacks_.getScale();
            const NormalizedPoint norm = normalizeCursorInEnvelope(screenCursor, env, scale, scr);
            if (auto emitted = mouseThrottler_.shouldEmit(norm, nowSec)) {
                coalescer_.enqueueMouseMove(*emitted, nowSec);
            }
        }
    }
}

std::optional<InputBatch> InputMonitor::popReadyBatch(double nowSec) {
    return coalescer_.popReadyBatch(nowSec, false);
}

void InputMonitor::completeInFlight() {
    coalescer_.completeInFlight();
}

void InputMonitor::setPaused(bool paused) {
    coalescer_.setPaused(paused);
}

} // namespace potepup::win

#endif // _WIN32
