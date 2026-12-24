#include "input_monitor.h"

#ifdef __linux__

#include <X11/Xlib.h>
#ifdef POTEPUP_HAVE_XRECORD
#include <X11/extensions/record.h>
#include <dlfcn.h>
#endif

#include <array>
#include <chrono>
#include <cstdio>
#include <cstdlib>

namespace potepup::linux_host {

namespace {

std::string getEnvStr(const char* name) {
    const char* v = std::getenv(name);
    return v ? std::string(v) : std::string();
}

#ifdef POTEPUP_HAVE_XRECORD
struct XRecordRuntimeApi {
    void* handle = nullptr;
    Status (*queryVersion)(Display*, int*, int*) = nullptr;
    XRecordRange* (*allocRange)() = nullptr;
    XRecordContext (*createContext)(Display*, int, XRecordClientSpec*, int, XRecordRange**, int) = nullptr;
    Status (*enableContext)(Display*, XRecordContext, XRecordInterceptProc, XPointer) = nullptr;
    Status (*disableContext)(Display*, XRecordContext) = nullptr;
    Status (*freeContext)(Display*, XRecordContext) = nullptr;
    void (*freeData)(XRecordInterceptData*) = nullptr;
};

const XRecordRuntimeApi& loadXRecordRuntime() {
    static XRecordRuntimeApi api;
    static bool attempted = false;
    if (attempted) return api;
    attempted = true;

    void* h = dlopen("libXtst.so.6", RTLD_LAZY);
    if (!h) h = dlopen("libXtst.so", RTLD_LAZY);
    if (!h) return api;

    api.queryVersion   = reinterpret_cast<decltype(api.queryVersion)>(dlsym(h, "XRecordQueryVersion"));
    api.allocRange     = reinterpret_cast<decltype(api.allocRange)>(dlsym(h, "XRecordAllocRange"));
    api.createContext  = reinterpret_cast<decltype(api.createContext)>(dlsym(h, "XRecordCreateContext"));
    api.enableContext  = reinterpret_cast<decltype(api.enableContext)>(dlsym(h, "XRecordEnableContext"));
    api.disableContext = reinterpret_cast<decltype(api.disableContext)>(dlsym(h, "XRecordDisableContext"));
    api.freeContext    = reinterpret_cast<decltype(api.freeContext)>(dlsym(h, "XRecordFreeContext"));
    api.freeData       = reinterpret_cast<decltype(api.freeData)>(dlsym(h, "XRecordFreeData"));

    if (api.queryVersion && api.allocRange && api.createContext && api.enableContext &&
        api.disableContext && api.freeContext && api.freeData) {
        api.handle = h;
    } else {
        dlclose(h);
        api = {};
    }
    return api;
}
#endif

} // namespace

InputMonitor::InputMonitor() = default;

InputMonitor::~InputMonitor() {
    stop();
}

double InputMonitor::monotonicSeconds() {
    using clock = std::chrono::steady_clock;
    return std::chrono::duration<double>(clock::now().time_since_epoch()).count();
}

bool InputMonitor::start(InputMonitorCallbacks callbacks) {
    stop();
    callbacks_ = std::move(callbacks);
    displayServer_ = detectDisplayServer(
        getEnvStr("XDG_SESSION_TYPE"),
        getEnvStr("WAYLAND_DISPLAY"),
        getEnvStr("DISPLAY"));

    Display* probe = XOpenDisplay(nullptr);
    if (!probe) {
        waylandDegraded_.store(true, std::memory_order_relaxed);
        std::fprintf(stderr,
                     "[PotePup] Wayland/headless display detected without X11 global hook; "
                     "running in graceful local-interaction mode without crashing.\n");
        return false;
    }
    XCloseDisplay(probe);

    if (displayServer_ == DisplayServerKind::WaylandWithXWayland) {
        std::fprintf(stderr,
                     "[PotePup] Wayland session with XWayland detected: global input works "
                     "best under X11 or XWayland apps.\n");
    }

    waylandDegraded_.store(false, std::memory_order_relaxed);
    running_.store(true, std::memory_order_release);

#ifdef POTEPUP_HAVE_XRECORD
    xrecordThread_ = std::thread(&InputMonitor::xrecordLoop, this);
#endif
    pollThread_ = std::thread(&InputMonitor::x11PollLoop, this);
    return true;
}

void InputMonitor::stop() {
    running_.store(false, std::memory_order_release);
#ifdef POTEPUP_HAVE_XRECORD
    unsigned long ctxCopy = 0;
    {
        std::lock_guard<std::mutex> lk(recordMutex_);
        ctxCopy = recordContext_;
    }
    if (ctxCopy != 0) {
        const auto& xr = loadXRecordRuntime();
        Display* stopDisp = xr.handle ? XOpenDisplay(nullptr) : nullptr;
        if (stopDisp) {
            xr.disableContext(stopDisp, static_cast<XRecordContext>(ctxCopy));
            XSync(stopDisp, False);
            XCloseDisplay(stopDisp);
        }
    }
    if (xrecordThread_.joinable()) {
        xrecordThread_.join();
    }
#endif
    if (pollThread_.joinable()) {
        pollThread_.join();
    }
    std::lock_guard<std::mutex> lk(mutex_);
    mouseThrottler_.reset();
    coalescer_.reset();
}

#ifdef POTEPUP_HAVE_XRECORD
void InputMonitor::xrecordLoop() {
    const auto& xr = loadXRecordRuntime();
    if (!xr.handle) return;

    Display* ctrlDisp = XOpenDisplay(nullptr);
    Display* dataDisp = XOpenDisplay(nullptr);
    if (!ctrlDisp || !dataDisp) {
        if (ctrlDisp) XCloseDisplay(ctrlDisp);
        if (dataDisp) XCloseDisplay(dataDisp);
        return;
    }

    int major = 0, minor = 0;
    if (!xr.queryVersion(ctrlDisp, &major, &minor)) {
        XCloseDisplay(ctrlDisp);
        XCloseDisplay(dataDisp);
        return;
    }

    XRecordRange* range = xr.allocRange();
    if (!range) {
        XCloseDisplay(ctrlDisp);
        XCloseDisplay(dataDisp);
        return;
    }
    range->device_events.first = KeyPress;
    range->device_events.last = ButtonRelease;

    XRecordClientSpec clients = XRecordAllClients;
    XRecordContext ctx = xr.createContext(ctrlDisp, 0, &clients, 1, &range, 1);
    XFree(range);
    if (!ctx) {
        XCloseDisplay(ctrlDisp);
        XCloseDisplay(dataDisp);
        return;
    }

    {
        std::lock_guard<std::mutex> lk(recordMutex_);
        recordContext_ = static_cast<unsigned long>(ctx);
    }
    xrecordActive_.store(true, std::memory_order_release);

    auto callback = [](XPointer closure, XRecordInterceptData* data) {
        auto* self = reinterpret_cast<InputMonitor*>(closure);
        const auto& xrCb = loadXRecordRuntime();
        if (!data) return;
        if (data->category == XRecordFromServer && data->data && data->data_len >= 1) {
            const unsigned char* bytes = reinterpret_cast<const unsigned char*>(data->data);
            const unsigned char type = bytes[0] & 0x7F;
            const unsigned char detail = bytes[1];
            const double nowSec = InputMonitor::monotonicSeconds();

            std::lock_guard<std::mutex> lk(self->mutex_);
            if (type == KeyPress) {
                if (auto mapped = mapX11KeyCode(static_cast<int>(detail))) {
                    self->mouseThrottler_.markActivity(nowSec);
                    self->coalescer_.enqueueKeyDown(*mapped, nowSec);
                }
            } else if (type == KeyRelease) {
                if (auto mapped = mapX11KeyCode(static_cast<int>(detail))) {
                    self->coalescer_.enqueueKeyUp(mapped->code);
                }
            } else if (type == ButtonPress) {
                if (detail == 1) self->coalescer_.enqueueMouseDown(MouseButton::Left, nowSec);
                else if (detail == 2) self->coalescer_.enqueueMouseDown(MouseButton::Middle, nowSec);
                else if (detail == 3) self->coalescer_.enqueueMouseDown(MouseButton::Right, nowSec);
            } else if (type == ButtonRelease) {
                if (detail == 1) self->coalescer_.enqueueMouseUp(MouseButton::Left, nowSec);
                else if (detail == 2) self->coalescer_.enqueueMouseUp(MouseButton::Middle, nowSec);
                else if (detail == 3) self->coalescer_.enqueueMouseUp(MouseButton::Right, nowSec);
            }
        }
        if (xrCb.freeData) xrCb.freeData(data);
    };

    xr.enableContext(dataDisp, ctx, callback, reinterpret_cast<XPointer>(this));

    xrecordActive_.store(false, std::memory_order_release);
    {
        std::lock_guard<std::mutex> lk(recordMutex_);
        recordContext_ = 0;
    }
    xr.freeContext(ctrlDisp, ctx);
    XCloseDisplay(dataDisp);
    XCloseDisplay(ctrlDisp);
}
#endif

void InputMonitor::x11PollLoop() {
    Display* disp = XOpenDisplay(nullptr);
    if (!disp) return;

    Window root = DefaultRootWindow(disp);
    std::array<char, 32> prevKeys{};
    unsigned int prevMask = 0;
    bool initialized = false;

    while (running_.load(std::memory_order_acquire)) {
        const double nowSec = monotonicSeconds();

        Window retRoot = 0, retChild = 0;
        int rootX = 0, rootY = 0, winX = 0, winY = 0;
        unsigned int mask = 0;
        if (XQueryPointer(disp, root, &retRoot, &retChild, &rootX, &rootY, &winX, &winY, &mask)) {
            altPressed_.store((mask & Mod1Mask) != 0, std::memory_order_relaxed);

            if (callbacks_.getEnvelopeRect && callbacks_.getScreenSize && callbacks_.getScale) {
                const Rect2D env = callbacks_.getEnvelopeRect();
                const Size2D scr = callbacks_.getScreenSize();
                const double scale = callbacks_.getScale();
                const NormalizedPoint norm = normalizeCursorInEnvelope(
                    {static_cast<double>(rootX), static_cast<double>(rootY)}, env, scale, scr);

                std::lock_guard<std::mutex> lk(mutex_);
                if (auto emitted = mouseThrottler_.shouldEmit(norm, nowSec)) {
                    coalescer_.enqueueMouseMove(*emitted, nowSec);
                }
            }

            // Fallback mouse button tracking when XRecord is unavailable
            if (!xrecordActive_.load(std::memory_order_acquire) && initialized) {
                auto checkBtn = [&](unsigned int bit, MouseButton btn) {
                    const bool wasDown = (prevMask & bit) != 0;
                    const bool isDown = (mask & bit) != 0;
                    if (!wasDown && isDown) {
                        std::lock_guard<std::mutex> lk(mutex_);
                        mouseThrottler_.markActivity(nowSec);
                        coalescer_.enqueueMouseDown(btn, nowSec);
                    } else if (wasDown && !isDown) {
                        std::lock_guard<std::mutex> lk(mutex_);
                        coalescer_.enqueueMouseUp(btn, nowSec);
                    }
                };
                checkBtn(Button1Mask, MouseButton::Left);
                checkBtn(Button2Mask, MouseButton::Middle);
                checkBtn(Button3Mask, MouseButton::Right);
            }
            prevMask = mask;
        }

        // Fallback keyboard diff via XQueryKeymap when XRecord is not active
        if (!xrecordActive_.load(std::memory_order_acquire)) {
            std::array<char, 32> curKeys{};
            XQueryKeymap(disp, curKeys.data());
            if (initialized) {
                std::lock_guard<std::mutex> lk(mutex_);
                for (int byteIdx = 0; byteIdx < 32; ++byteIdx) {
                    const unsigned char diff = static_cast<unsigned char>(curKeys[byteIdx] ^ prevKeys[byteIdx]);
                    if (diff == 0) continue;
                    for (int bit = 0; bit < 8; ++bit) {
                        if (!(diff & (1u << bit))) continue;
                        const int keycode = byteIdx * 8 + bit;
                        const bool isDown = (static_cast<unsigned char>(curKeys[byteIdx]) & (1u << bit)) != 0;
                        if (auto mapped = mapX11KeyCode(keycode)) {
                            if (isDown) {
                                mouseThrottler_.markActivity(nowSec);
                                coalescer_.enqueueKeyDown(*mapped, nowSec);
                            } else {
                                coalescer_.enqueueKeyUp(mapped->code);
                            }
                        }
                    }
                }
            }
            prevKeys = curKeys;
        }

        initialized = true;

        bool idleNow = false;
        {
            std::lock_guard<std::mutex> lk(mutex_);
            idleNow = mouseThrottler_.isIdle(nowSec);
        }
        std::this_thread::sleep_for(std::chrono::milliseconds(idleNow ? 66 : 16));
    }

    XCloseDisplay(disp);
}

std::optional<InputBatch> InputMonitor::popReadyBatch(double nowSec) {
    std::lock_guard<std::mutex> lk(mutex_);
    return coalescer_.popReadyBatch(nowSec, false);
}

void InputMonitor::completeInFlight() {
    std::lock_guard<std::mutex> lk(mutex_);
    coalescer_.completeInFlight();
}

void InputMonitor::setPaused(bool paused) {
    std::lock_guard<std::mutex> lk(mutex_);
    coalescer_.setPaused(paused);
}

std::string InputMonitor::statusSummary() const {
    if (waylandDegraded_.load(std::memory_order_relaxed)) {
        return "Wayland (local-only degraded mode)";
    }
    if (xrecordActive_.load(std::memory_order_relaxed)) {
        return "X11 XRecord + XQueryPointer";
    }
    return "X11 XQueryKeymap + XQueryPointer";
}

} // namespace potepup::linux_host

#endif // __linux__
