#pragma once

#include "core_logic.h"

#include <atomic>
#include <condition_variable>
#include <functional>
#include <mutex>
#include <thread>

namespace potepup::linux_host {

#ifdef __linux__

/// Zero-recording PipeWire / PulseAudio / ALSA playback output monitor.
/// Queries active sink-inputs (via `pactl list sink-inputs` with `/proc/asound` fallback)
/// and applies the 1.5s sustained-on debouncer before invoking `onChanged` on the GTK main loop.
class AudioMonitor {
public:
    AudioMonitor();
    ~AudioMonitor();

    AudioMonitor(const AudioMonitor&) = delete;
    AudioMonitor& operator=(const AudioMonitor&) = delete;

    void start(bool enabled, std::function<void(bool isPlaying)> onChangedOnMainThread);
    void setEnabled(bool enabled);
    void stop();

private:
    void workerLoop();
    static bool probeSystemAudioOutputActive();
    static bool probePactlSinkInputs();
    static bool probeProcAsound();

    std::atomic<bool> enabled_{true};
    std::atomic<bool> running_{false};
    std::function<void(bool)> callback_;
    std::mutex mutex_;
    std::condition_variable cv_;
    std::thread worker_;
};

#endif // __linux__

} // namespace potepup::linux_host
