#pragma once

#include "core_logic.h"

#include <atomic>
#include <functional>
#include <mutex>
#include <string>
#include <thread>

namespace potepup::linux_host {

#ifdef __linux__

struct InputMonitorCallbacks {
    std::function<Rect2D()> getEnvelopeRect;
    std::function<Size2D()> getScreenSize;
    std::function<double()> getScale;
};

/// Pure in-memory global keyboard & mouse listener for Linux.
/// - Prefers X11 XRecord (when Xtst is available) with automatic fallback to
///   XQueryKeymap + XQueryPointer polling.
/// - On pure Wayland sessions without X11, degrades gracefully without crashing.
/// - Never inspects IME text, never writes to disk, never transmits over network.
class InputMonitor {
public:
    InputMonitor();
    ~InputMonitor();

    InputMonitor(const InputMonitor&) = delete;
    InputMonitor& operator=(const InputMonitor&) = delete;

    bool start(InputMonitorCallbacks callbacks);
    void stop();

    std::optional<InputBatch> popReadyBatch(double nowSec);
    void completeInFlight();
    void setPaused(bool paused);

    bool isAltPressed() const { return altPressed_.load(std::memory_order_relaxed); }
    bool isWaylandDegraded() const { return waylandDegraded_.load(std::memory_order_relaxed); }
    DisplayServerKind displayServerKind() const { return displayServer_; }
    std::string statusSummary() const;

private:
    static double monotonicSeconds();
    void x11PollLoop();
#ifdef POTEPUP_HAVE_XRECORD
    void xrecordLoop();
#endif

    InputMonitorCallbacks callbacks_;
    DisplayServerKind displayServer_ = DisplayServerKind::Unknown;
    std::atomic<bool> running_{false};
    std::atomic<bool> waylandDegraded_{false};
    std::atomic<bool> altPressed_{false};
    std::atomic<bool> xrecordActive_{false};

    mutable std::mutex mutex_;
    MouseMoveThrottler mouseThrottler_;
    InputBatchCoalescer coalescer_;

    std::thread pollThread_;
#ifdef POTEPUP_HAVE_XRECORD
    std::thread xrecordThread_;
    std::mutex recordMutex_;
    unsigned long recordContext_ = 0;
#endif
};

#endif // __linux__

} // namespace potepup::linux_host
