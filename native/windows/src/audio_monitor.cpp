#include "audio_monitor.h"

#ifdef _WIN32

#include <audiopolicy.h>
#include <chrono>
#include <endpointvolume.h>
#include <mmdeviceapi.h>

namespace potepup::win {

namespace {
constexpr float kAudioPeakThreshold = 0.001f;
constexpr auto kPollInterval = std::chrono::milliseconds(250);
} // namespace

AudioMonitor::AudioMonitor() = default;

AudioMonitor::~AudioMonitor() {
    stop();
}

void AudioMonitor::start(HWND notifyHwnd, UINT notifyMsg, bool enabled) {
    stop();
    notifyHwnd_ = notifyHwnd;
    notifyMsg_ = notifyMsg;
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
    const HRESULT comHr = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    const bool comOwned = SUCCEEDED(comHr);

    AudioPlaybackDebouncer debouncer(1.5);
    using clock = std::chrono::steady_clock;

    while (running_.load(std::memory_order_acquire)) {
        const double nowSec = std::chrono::duration<double>(clock::now().time_since_epoch()).count();
        std::optional<bool> transition;

        if (!enabled_.load(std::memory_order_relaxed)) {
            transition = debouncer.reset();
        } else {
            const bool active = probeWasapiRenderOutputActive();
            transition = debouncer.evaluate(active, nowSec);
        }

        if (transition.has_value() && notifyHwnd_) {
            PostMessageW(notifyHwnd_, notifyMsg_, *transition ? 1 : 0, 0);
        }

        std::unique_lock<std::mutex> lk(mutex_);
        cv_.wait_for(lk, kPollInterval, [this]() {
            return !running_.load(std::memory_order_acquire);
        });
    }

    if (comOwned) {
        CoUninitialize();
    }
}

bool AudioMonitor::probeWasapiRenderOutputActive() {
    IMMDeviceEnumerator* enumerator = nullptr;
    HRESULT hr = CoCreateInstance(
        __uuidof(MMDeviceEnumerator),
        nullptr,
        CLSCTX_ALL,
        __uuidof(IMMDeviceEnumerator),
        reinterpret_cast<void**>(&enumerator));
    if (FAILED(hr) || !enumerator) return false;

    IMMDevice* device = nullptr;
    hr = enumerator->GetDefaultAudioEndpoint(eRender, eConsole, &device);
    enumerator->Release();
    if (FAILED(hr) || !device) return false;

    bool active = false;

    // Primary check: endpoint master peak meter (zero audio capture, reflects real audible playback)
    IAudioMeterInformation* masterMeter = nullptr;
    if (SUCCEEDED(device->Activate(__uuidof(IAudioMeterInformation), CLSCTX_ALL, nullptr,
                                   reinterpret_cast<void**>(&masterMeter))) && masterMeter) {
        float peak = 0.0f;
        if (SUCCEEDED(masterMeter->GetPeakValue(&peak)) && peak > kAudioPeakThreshold) {
            active = true;
        }
        masterMeter->Release();
    }

    // Secondary check: IAudioSessionManager2 per-session active state + session peak meter
    if (!active) {
        IAudioSessionManager2* mgr = nullptr;
        if (SUCCEEDED(device->Activate(__uuidof(IAudioSessionManager2), CLSCTX_ALL, nullptr,
                                       reinterpret_cast<void**>(&mgr))) && mgr) {
            IAudioSessionEnumerator* sessions = nullptr;
            if (SUCCEEDED(mgr->GetSessionEnumerator(&sessions)) && sessions) {
                int count = 0;
                if (SUCCEEDED(sessions->GetCount(&count))) {
                    for (int i = 0; i < count && !active; ++i) {
                        IAudioSessionControl* ctrl = nullptr;
                        if (FAILED(sessions->GetSession(i, &ctrl)) || !ctrl) continue;

                        AudioSessionState state = AudioSessionStateInactive;
                        if (SUCCEEDED(ctrl->GetState(&state)) && state == AudioSessionStateActive) {
                            IAudioMeterInformation* sessionMeter = nullptr;
                            if (SUCCEEDED(ctrl->QueryInterface(__uuidof(IAudioMeterInformation),
                                                               reinterpret_cast<void**>(&sessionMeter))) && sessionMeter) {
                                float sPeak = 0.0f;
                                if (SUCCEEDED(sessionMeter->GetPeakValue(&sPeak)) && sPeak > kAudioPeakThreshold) {
                                    active = true;
                                }
                                sessionMeter->Release();
                            }
                        }
                        ctrl->Release();
                    }
                }
                sessions->Release();
            }
            mgr->Release();
        }
    }

    device->Release();
    return active;
}

} // namespace potepup::win

#endif // _WIN32
