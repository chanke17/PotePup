#include "audio_monitor.h"

#ifdef __linux__

#include <chrono>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <gtk/gtk.h>
#include <sstream>

namespace potepup::linux_host {

namespace {
constexpr auto kPollInterval = std::chrono::milliseconds(350);

struct IdleDispatch {
    std::function<void(bool)> fn;
    bool state;
};

gboolean dispatchAudioOnMain(gpointer data) {
    auto* payload = static_cast<IdleDispatch*>(data);
    if (payload) {
        if (payload->fn) payload->fn(payload->state);
        delete payload;
    }
    return G_SOURCE_REMOVE;
}
} // namespace

AudioMonitor::AudioMonitor() = default;

AudioMonitor::~AudioMonitor() {
    stop();
}

void AudioMonitor::start(bool enabled, std::function<void(bool isPlaying)> onChangedOnMainThread) {
    stop();
    callback_ = std::move(onChangedOnMainThread);
    enabled_.store(enabled, std::memory_order_relaxed);
    running_.store(true, std::memory_order_release);
    worker_ = std::thread(&AudioMonitor::workerLoop, this);
}

void AudioMonitor::setEnabled(bool enabled) {
    enabled_.store(enabled, std::memory_order_relaxed);
    cv_.notify_all();
}

void AudioMonitor::stop() {
    running_.store(false, std::memory_order_release);
    cv_.notify_all();
    if (worker_.joinable()) {
        worker_.join();
    }
}

void AudioMonitor::workerLoop() {
    AudioPlaybackDebouncer debouncer(1.5);
    using clock = std::chrono::steady_clock;

    while (running_.load(std::memory_order_acquire)) {
        const double nowSec = std::chrono::duration<double>(clock::now().time_since_epoch()).count();
        std::optional<bool> transition;

        if (!enabled_.load(std::memory_order_relaxed)) {
            transition = debouncer.reset();
        } else {
            const bool active = probeSystemAudioOutputActive();
            transition = debouncer.evaluate(active, nowSec);
        }

        if (transition.has_value() && callback_) {
            auto* payload = new IdleDispatch{callback_, *transition};
            g_idle_add(&dispatchAudioOnMain, payload);
        }

        std::unique_lock<std::mutex> lk(mutex_);
        cv_.wait_for(lk, kPollInterval, [this]() {
            return !running_.load(std::memory_order_acquire);
        });
    }
}

bool AudioMonitor::probeSystemAudioOutputActive() {
    // Prefer PulseAudio / PipeWire (`pipewire-pulse`) sink-inputs check; falls back to ALSA procfs.
    if (probePactlSinkInputs()) return true;
    return probeProcAsound();
}

bool AudioMonitor::probePactlSinkInputs() {
    FILE* pipe = popen("LC_ALL=C pactl list sink-inputs 2>/dev/null", "r");
    if (!pipe) return false;

    std::string output;
    char buf[512];
    while (std::fgets(buf, sizeof(buf), pipe) != nullptr) {
        output += buf;
        if (output.size() > 65536) break;
    }
    const int status = pclose(pipe);
    if (status != 0) return false;
    return parsePactlSinkInputsActive(output);
}

bool AudioMonitor::probeProcAsound() {
    namespace fs = std::filesystem;
    std::error_code ec;
    const fs::path root("/proc/asound");
    if (!fs::is_directory(root, ec)) return false;

    for (const auto& cardEntry : fs::directory_iterator(root, ec)) {
        const std::string name = cardEntry.path().filename().string();
        if (name.rfind("card", 0) != 0 || !cardEntry.is_directory(ec)) continue;
        for (const auto& pcmEntry : fs::directory_iterator(cardEntry.path(), ec)) {
            const std::string pcmName = pcmEntry.path().filename().string();
            // Only playback streams (`pcm*p`), never capture/microphone streams (`pcm*c`)
            if (pcmName.rfind("pcm", 0) != 0 || pcmName.empty() || pcmName.back() != 'p') continue;
            for (const auto& subEntry : fs::directory_iterator(pcmEntry.path(), ec)) {
                const fs::path statusFile = subEntry.path() / "status";
                if (!fs::is_regular_file(statusFile, ec)) continue;
                std::ifstream ifs(statusFile);
                if (!ifs.is_open()) continue;
                std::ostringstream oss;
                oss << ifs.rdbuf();
                if (parseProcAsoundStatusActive(oss.str())) return true;
            }
        }
    }
    return false;
}

} // namespace potepup::linux_host

#endif // __linux__
