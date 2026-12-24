import Foundation
import CoreAudio
import PotePupCore

/// Lightweight CoreAudio system-wide hardware output monitor.
///
/// Queries `kAudioHardwarePropertyDevices` on a `.utility` background queue every `1.0s`,
/// filters devices with at least one output channel (`kAudioDevicePropertyStreamConfiguration`
/// + `kAudioDevicePropertyScopeOutput`), and checks `kAudioDevicePropertyDeviceIsRunningSomewhere`.
/// Zero audio sampling, zero microphone permission, and no player whitelist required.
final class MusicPlaybackMonitor {
    private let pollInterval: TimeInterval
    private let probeQueue = DispatchQueue(label: "com.potepup.coreaudio.music-monitor", qos: .utility)

    private var debouncer: MusicPlaybackDebouncer
    private var pollTimer: Timer?
    private var isProbeInFlight: Bool = false
    private var generation: UInt64 = 0

    private(set) var isEnabled: Bool = true
    private(set) var isSuspended: Bool = false

    var isMusicPlaying: Bool {
        debouncer.isPlaying
    }

    /// Invoked on the main thread whenever the debounced music playback state changes.
    var onMusicPlayingChanged: ((Bool) -> Void)?

    init(pollInterval: TimeInterval = 1.0, sustainedOnSeconds: TimeInterval = 1.5) {
        self.pollInterval = max(0.25, pollInterval)
        self.debouncer = MusicPlaybackDebouncer(sustainedOnSeconds: sustainedOnSeconds)
    }

    deinit {
        stop()
    }

    func start(enabled: Bool) {
        isEnabled = enabled
        generation &+= 1
        _ = debouncer.reset()
        updatePollingSchedule(runImmediateProbe: true)
    }

    func stop() {
        generation &+= 1
        stopPollingTimer()
        _ = debouncer.reset()
    }

    /// Enables or disables CoreAudio polling.
    /// When disabled, immediately invalidates the timer and resets internal debounce state.
    func setEnabled(_ enabled: Bool) {
        guard isEnabled != enabled else { return }
        isEnabled = enabled
        generation &+= 1
        if !enabled {
            stopPollingTimer()
            _ = debouncer.reset()
        } else {
            _ = debouncer.reset()
            updatePollingSchedule(runImmediateProbe: true)
        }
    }

    /// Pauses polling during screen lock / system sleep and resumes on wake if enabled.
    func setSuspended(_ suspended: Bool) {
        guard isSuspended != suspended else { return }
        isSuspended = suspended
        generation &+= 1
        if suspended {
            stopPollingTimer()
            if debouncer.reset() == false {
                onMusicPlayingChanged?(false)
            }
        } else {
            _ = debouncer.reset()
            updatePollingSchedule(runImmediateProbe: true)
        }
    }

    private func updatePollingSchedule(runImmediateProbe: Bool) {
        guard isEnabled, !isSuspended else {
            stopPollingTimer()
            return
        }
        startPollingTimer()
        if runImmediateProbe {
            triggerProbe()
        }
    }

    private func startPollingTimer() {
        stopPollingTimer()
        let timer = Timer(timeInterval: pollInterval, repeats: true) { [weak self] _ in
            self?.triggerProbe()
        }
        timer.tolerance = 0.15
        RunLoop.main.add(timer, forMode: .common)
        pollTimer = timer
    }

    private func stopPollingTimer() {
        pollTimer?.invalidate()
        pollTimer = nil
    }

    private func triggerProbe() {
        guard isEnabled, !isSuspended, !isProbeInFlight else { return }
        isProbeInFlight = true
        let expectedGeneration = generation
        let sampleTime = ProcessInfo.processInfo.systemUptime

        probeQueue.async { [weak self] in
            let running = Self.isAnyAudioOutputRunning()
            DispatchQueue.main.async { [weak self] in
                guard let self else { return }
                self.isProbeInFlight = false
                guard expectedGeneration == self.generation, self.isEnabled, !self.isSuspended else {
                    return
                }
                if let changed = self.debouncer.evaluate(isAudioOutputRunning: running, at: sampleTime) {
                    self.onMusicPlayingChanged?(changed)
                }
            }
        }
    }

    // MARK: - CoreAudio Hardware Output Query

    /// Returns `true` if any macOS audio output device (built-in speakers, AirPods/Bluetooth,
    /// USB audio interface, multi-output/virtual device) is currently running output audio.
    static func isAnyAudioOutputRunning() -> Bool {
        func deviceHasOutputAndRunning(_ deviceID: AudioDeviceID) -> Bool {
            var streamConfigSize: UInt32 = 0
            var streamConfigAddress = AudioObjectPropertyAddress(
                mSelector: kAudioDevicePropertyStreamConfiguration,
                mScope: kAudioDevicePropertyScopeOutput,
                mElement: kAudioObjectPropertyElementMain
            )
            guard AudioObjectGetPropertyDataSize(deviceID, &streamConfigAddress, 0, nil, &streamConfigSize) == noErr,
                  streamConfigSize > 0 else {
                return false
            }

            let rawBuffer = UnsafeMutableRawPointer.allocate(
                byteCount: Int(streamConfigSize),
                alignment: MemoryLayout<AudioBufferList>.alignment
            )
            defer { rawBuffer.deallocate() }

            var outputChannels: UInt32 = 0
            if AudioObjectGetPropertyData(deviceID, &streamConfigAddress, 0, nil, &streamConfigSize, rawBuffer) == noErr {
                let bufferList = UnsafeMutableAudioBufferListPointer(
                    rawBuffer.assumingMemoryBound(to: AudioBufferList.self)
                )
                for buffer in bufferList {
                    outputChannels += buffer.mNumberChannels
                }
            }
            guard outputChannels > 0 else { return false }

            var isRunning: UInt32 = 0
            var runningSize = UInt32(MemoryLayout<UInt32>.size)
            var runningAddress = AudioObjectPropertyAddress(
                mSelector: kAudioDevicePropertyDeviceIsRunningSomewhere,
                mScope: kAudioObjectPropertyScopeGlobal,
                mElement: kAudioObjectPropertyElementMain
            )
            guard AudioObjectGetPropertyData(deviceID, &runningAddress, 0, nil, &runningSize, &isRunning) == noErr else {
                return false
            }
            return isRunning != 0
        }

        // Enumerate all CoreAudio hardware devices so built-in speakers, AirPods/Bluetooth,
        // USB DACs, and secondary output routes are all covered.
        var propertySize: UInt32 = 0
        var devicesAddress = AudioObjectPropertyAddress(
            mSelector: kAudioHardwarePropertyDevices,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        if AudioObjectGetPropertyDataSize(
            AudioObjectID(kAudioObjectSystemObject),
            &devicesAddress,
            0,
            nil,
            &propertySize
        ) == noErr, propertySize >= UInt32(MemoryLayout<AudioDeviceID>.size) {
            let count = Int(propertySize) / MemoryLayout<AudioDeviceID>.size
            var devices = [AudioDeviceID](repeating: AudioDeviceID(kAudioObjectUnknown), count: count)
            if AudioObjectGetPropertyData(
                AudioObjectID(kAudioObjectSystemObject),
                &devicesAddress,
                0,
                nil,
                &propertySize,
                &devices
            ) == noErr {
                for deviceID in devices where deviceID != kAudioObjectUnknown {
                    if deviceHasOutputAndRunning(deviceID) {
                        return true
                    }
                }
                return false
            }
        }

        // Fallback: inspect default output device directly if enumeration fails.
        var defaultDeviceID = AudioDeviceID(kAudioObjectUnknown)
        var defaultDeviceSize = UInt32(MemoryLayout<AudioDeviceID>.size)
        var defaultDeviceAddress = AudioObjectPropertyAddress(
            mSelector: kAudioHardwarePropertyDefaultOutputDevice,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )
        guard AudioObjectGetPropertyData(
            AudioObjectID(kAudioObjectSystemObject),
            &defaultDeviceAddress,
            0,
            nil,
            &defaultDeviceSize,
            &defaultDeviceID
        ) == noErr, defaultDeviceID != kAudioObjectUnknown else {
            return false
        }
        return deviceHasOutputAndRunning(defaultDeviceID)
    }
}
