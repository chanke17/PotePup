#pragma once

#include "core_logic.h"

#include <atomic>
#include <condition_variable>
#include <functional>
#include <mutex>
#include <thread>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif

namespace potepup::win {

#ifdef _WIN32

/// Zero-recording, zero-permission WASAPI render session / peak meter monitor.
/// Polls `IAudioSessionManager2` and `IAudioMeterInformation` on the default render
/// endpoint and applies the 1.5s sustained-on debouncer before notifying the UI thread.
class AudioMonitor {
public:
    AudioMonitor();
    ~AudioMonitor();

    AudioMonitor(const AudioMonitor&) = delete;
    AudioMonitor& operator=(const AudioMonitor&) = delete;

    void start(HWND notifyHwnd, UINT notifyMsg, bool enabled);
    void setEnabled(bool enabled);
    void stop();

private:
    void workerLoop();
    static bool probeWasapiRenderOutputActive();

    HWND notifyHwnd_ = nullptr;
    UINT notifyMsg_ = 0;
    std::atomic<bool> enabled_{true};
    std::atomic<bool> running_{false};
    std::mutex mutex_;
    std::condition_variable cv_;
    std::thread worker_;
};

#endif // _WIN32

} // namespace potepup::win
