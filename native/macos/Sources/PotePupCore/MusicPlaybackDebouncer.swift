import Foundation

/// Pure-logic debouncer for CoreAudio hardware audio output polling.
/// - Requires continuous output for `sustainedOnSeconds` (default `1.5s`) before transitioning to `true`,
///   filtering out transient macOS UI/notification dings.
/// - Returns to `false` once audio output stops.
/// - Emits a non-nil transition value only when `isPlaying` actually changes to avoid redundant JS calls.
public struct MusicPlaybackDebouncer: Equatable, Sendable {
    public let sustainedOnSeconds: TimeInterval
    public private(set) var isPlaying: Bool = false

    private var sustainedOnSince: TimeInterval?

    public init(sustainedOnSeconds: TimeInterval = 1.5) {
        self.sustainedOnSeconds = max(0, sustainedOnSeconds)
    }

    /// Evaluates a hardware audio output probe sample at monotonic timestamp `now`.
    /// - Returns: The new `isPlaying` value only when state changes (`false -> true` or `true -> false`), or `nil` if unchanged.
    @discardableResult
    public mutating func evaluate(isAudioOutputRunning: Bool, at now: TimeInterval) -> Bool? {
        guard isAudioOutputRunning else {
            sustainedOnSince = nil
            if isPlaying {
                isPlaying = false
                return false
            }
            return nil
        }

        if let start = sustainedOnSince {
            if now < start {
                sustainedOnSince = now
            }
        } else {
            sustainedOnSince = now
        }

        guard let start = sustainedOnSince else { return nil }
        let nextPlaying = isPlaying || ((now - start) >= sustainedOnSeconds)
        if nextPlaying != isPlaying {
            isPlaying = nextPlaying
            return nextPlaying
        }
        return nil
    }

    /// Immediately clears any pending sustain timer and falls back to `false`.
    /// - Returns: `false` if `isPlaying` transitioned from `true` to `false`; `nil` if already `false`.
    @discardableResult
    public mutating func reset() -> Bool? {
        sustainedOnSince = nil
        if isPlaying {
            isPlaying = false
            return false
        }
        return nil
    }
}
