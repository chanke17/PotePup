#pragma once

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdint>
#include <optional>
#include <sstream>
#include <string>
#include <unordered_map>
#include <vector>

namespace potepup::linux_host {

// ---------------------------------------------------------------------------
// Breeds & Renderer Constants (aligned 1:1 with app/renderer/ & macOS)
// ---------------------------------------------------------------------------

enum class Breed {
    Golden,
    Samoyed,
    Husky,
    Malamute,
    JackRussell,
    Shepherd
};

inline std::string breedToId(Breed breed) {
    switch (breed) {
        case Breed::Golden:      return "golden";
        case Breed::Samoyed:     return "samoyed";
        case Breed::Husky:       return "husky";
        case Breed::Malamute:    return "malamute";
        case Breed::JackRussell: return "jack_russell";
        case Breed::Shepherd:    return "shepherd";
    }
    return "golden";
}

inline Breed breedFromId(const std::string& id) {
    if (id == "samoyed")      return Breed::Samoyed;
    if (id == "husky")        return Breed::Husky;
    if (id == "malamute")     return Breed::Malamute;
    if (id == "jack_russell") return Breed::JackRussell;
    if (id == "shepherd")     return Breed::Shepherd;
    return Breed::Golden;
}

inline const char* breedDisplayNameUtf8(Breed breed) {
    switch (breed) {
        case Breed::Golden:      return "\xE9\x87\x91\xE6\xAF\x9B";
        case Breed::Samoyed:     return "\xE8\x90\xA8\xE6\x91\xA9\xE8\x80\xB6";
        case Breed::Husky:       return "\xE5\x93\x88\xE5\xA3\xAB\xE5\xA5\x87";
        case Breed::Malamute:    return "\xE9\x98\xBF\xE6\x8B\x89\xE6\x96\xAF\xE5\x8A\xA0";
        case Breed::JackRussell: return "\xE6\x9D\xB0\xE5\x85\x8B\xE7\xBD\x97\xE7\xB4\xA0\xE6\xA2\x97";
        case Breed::Shepherd:    return "\xE5\xBE\xB7\xE7\x89\xA7";
    }
    return "\xE9\x87\x91\xE6\xAF\x9B";
}

struct StageConstants {
    static constexpr double kLogicalCanvasWidth  = 540.0;
    static constexpr double kLogicalCanvasHeight = 472.0;
    static constexpr double kBaseWidth           = 360.0;
    static constexpr double kBaseHeight          = 315.0;
    static constexpr double kMinScale            = 0.50;
    static constexpr double kMaxScale            = 1.50;
    static constexpr double kEnvelopeScale       = 1.50;
    static constexpr double kDefaultEyeScale     = 1.28;

    static constexpr double kEyeAnchorX          = 0.56;
    static constexpr double kEyeAnchorY          = 0.28;

    static constexpr double kDeskFrisbeeX        = 186.0;
    static constexpr double kDeskFrisbeeY        = 426.0;
    static constexpr double kDeskFrisbeeRx       = 38.0;
    static constexpr double kDeskFrisbeeRy       = 24.0;
};

// ---------------------------------------------------------------------------
// Basic Geometry (Top-Down Screen Coordinates for GTK3/X11)
// ---------------------------------------------------------------------------

struct Point2D {
    double x = 0.0;
    double y = 0.0;
};

struct Size2D {
    double width = 0.0;
    double height = 0.0;
};

struct Rect2D {
    double x = 0.0;
    double y = 0.0;
    double width = 0.0;
    double height = 0.0;

    double left() const { return x; }
    double top() const { return y; }
    double right() const { return x + width; }
    double bottom() const { return y + height; }
    double midX() const { return x + width * 0.5; }
    double midY() const { return y + height * 0.5; }

    bool contains(const Point2D& pt) const {
        return pt.x >= x && pt.x <= right() && pt.y >= y && pt.y <= bottom();
    }
};

struct NormalizedPoint {
    double nx = 0.0;
    double ny = 0.0;

    bool operator==(const NormalizedPoint& rhs) const {
        return nx == rhs.nx && ny == rhs.ny;
    }
};

inline double clampDouble(double v, double lo, double hi) {
    if (!std::isfinite(v)) return lo;
    return v < lo ? lo : (v > hi ? hi : v);
}

inline double clampScale(double scale) {
    return clampDouble(scale, StageConstants::kMinScale, StageConstants::kMaxScale);
}

inline double visualRatioForScale(double scale, double maxScale = StageConstants::kEnvelopeScale) {
    const double safeMax = std::max(0.01, maxScale);
    return clampDouble(clampScale(scale) / safeMax, 0.01, 1.0);
}

inline Size2D envelopeSize() {
    return {StageConstants::kLogicalCanvasWidth, StageConstants::kLogicalCanvasHeight};
}

inline Rect2D visiblePetRect(const Rect2D& envelopeRect,
                             double scale,
                             double maxScale = StageConstants::kEnvelopeScale) {
    const double ratio = visualRatioForScale(scale, maxScale);
    const double visW = envelopeRect.width * ratio;
    const double visH = envelopeRect.height * ratio;
    return {
        envelopeRect.midX() - visW * 0.5,
        envelopeRect.midY() - visH * 0.5,
        visW,
        visH
    };
}

inline Point2D envelopeOriginForVisibleOrigin(const Point2D& visibleOrigin,
                                              double scale,
                                              const Size2D& envSize = envelopeSize(),
                                              double maxScale = StageConstants::kEnvelopeScale) {
    const double ratio = visualRatioForScale(scale, maxScale);
    const double visW = envSize.width * ratio;
    const double visH = envSize.height * ratio;
    return {
        std::round(visibleOrigin.x - (envSize.width - visW) * 0.5),
        std::round(visibleOrigin.y - (envSize.height - visH) * 0.5)
    };
}

inline Point2D clampOriginToBounds(const Point2D& origin,
                                   const Size2D& windowSize,
                                   const Rect2D& bounds) {
    const double maxX = std::max(bounds.left(), bounds.right() - windowSize.width);
    const double maxY = std::max(bounds.top(), bounds.bottom() - windowSize.height);
    return {
        clampDouble(origin.x, bounds.left(), maxX),
        clampDouble(origin.y, bounds.top(), maxY)
    };
}

inline Point2D defaultVisibleOriginBottomRight(const Size2D& visibleSize,
                                               const Rect2D& workArea,
                                               double rightMargin = 28.0,
                                               double bottomMargin = 24.0) {
    const Point2D raw{
        workArea.right() - visibleSize.width - rightMargin,
        workArea.bottom() - visibleSize.height - bottomMargin
    };
    return clampOriginToBounds(raw, visibleSize, workArea);
}

inline NormalizedPoint normalizeCursorRelativeToPet(const Point2D& cursor,
                                                    const Rect2D& visiblePet,
                                                    const Size2D& screenSize) {
    const double winW = std::max(1.0, visiblePet.width);
    const double winH = std::max(1.0, visiblePet.height);
    const double scrW = std::max(1.0, screenSize.width);
    const double scrH = std::max(1.0, screenSize.height);

    const double eyeX = visiblePet.x + winW * StageConstants::kEyeAnchorX;
    const double eyeY = visiblePet.y + winH * StageConstants::kEyeAnchorY;
    const double rx = std::max(winW * 0.95, scrW * 0.35);
    const double ry = std::max(winH * 0.95, scrH * 0.35);

    return {
        clampDouble((cursor.x - eyeX) / rx, -1.0, 1.0),
        clampDouble((cursor.y - eyeY) / ry, -1.0, 1.0)
    };
}

inline NormalizedPoint normalizeCursorInEnvelope(const Point2D& cursor,
                                                 const Rect2D& envelopeRect,
                                                 double scale,
                                                 const Size2D& screenSize) {
    return normalizeCursorRelativeToPet(cursor, visiblePetRect(envelopeRect, scale), screenSize);
}

inline bool isPointInDeskFrisbeeProp(const Point2D& cursor, const Rect2D& visiblePet) {
    if (visiblePet.width <= 0.0 || visiblePet.height <= 0.0 || !visiblePet.contains(cursor)) {
        return false;
    }
    const double lx = ((cursor.x - visiblePet.x) / visiblePet.width) * StageConstants::kLogicalCanvasWidth;
    const double ly = ((cursor.y - visiblePet.y) / visiblePet.height) * StageConstants::kLogicalCanvasHeight;
    const double dx = (lx - StageConstants::kDeskFrisbeeX) / StageConstants::kDeskFrisbeeRx;
    const double dy = (ly - StageConstants::kDeskFrisbeeY) / StageConstants::kDeskFrisbeeRy;
    return (dx * dx + dy * dy) <= 1.0;
}

inline bool isPointInDeskFrisbeePropInEnvelope(const Point2D& cursor,
                                               const Rect2D& envelopeRect,
                                               double scale) {
    return isPointInDeskFrisbeeProp(cursor, visiblePetRect(envelopeRect, scale));
}

inline bool isPointInInteractiveCore(const Point2D& cursor, const Rect2D& visiblePet) {
    if (visiblePet.width <= 0.0 || visiblePet.height <= 0.0 || !visiblePet.contains(cursor)) {
        return false;
    }
    if (isPointInDeskFrisbeeProp(cursor, visiblePet)) {
        return true;
    }
    const double u = (cursor.x - visiblePet.x) / visiblePet.width;
    const double v = (cursor.y - visiblePet.y) / visiblePet.height;
    return u >= 0.04 && u <= 0.96 && v >= 0.03 && v <= 0.98;
}

inline bool isPointInInteractiveCoreInEnvelope(const Point2D& cursor,
                                               const Rect2D& envelopeRect,
                                               double scale) {
    return isPointInInteractiveCore(cursor, visiblePetRect(envelopeRect, scale));
}

// ---------------------------------------------------------------------------
// Adaptive Mouse Throttler (60Hz Active / 15Hz Idle) & Frame Input Coalescer
// ---------------------------------------------------------------------------

class MouseMoveThrottler {
public:
    explicit MouseMoveThrottler(double activeIntervalSec = 1.0 / 60.0,
                                double idleIntervalSec = 1.0 / 15.0,
                                double idleAfterSec = 3.0,
                                double deadzone = 0.002)
        : activeInterval_(activeIntervalSec),
          idleInterval_(idleIntervalSec),
          idleAfter_(idleAfterSec),
          deadzone_(deadzone) {}

    void markActivity(double nowSec) { lastActivityTime_ = nowSec; }

    bool isIdle(double nowSec) const {
        if (!lastActivityTime_.has_value()) return false;
        return (nowSec - *lastActivityTime_) >= idleAfter_;
    }

    double currentInterval(double nowSec) const {
        return isIdle(nowSec) ? idleInterval_ : activeInterval_;
    }

    std::optional<NormalizedPoint> shouldEmit(const NormalizedPoint& pt, double nowSec) {
        if (lastEmittedPoint_.has_value()) {
            if (std::abs(pt.nx - lastEmittedPoint_->nx) < deadzone_ &&
                std::abs(pt.ny - lastEmittedPoint_->ny) < deadzone_) {
                return std::nullopt;
            }
        }
        if (lastEmitTime_.has_value() && (nowSec - *lastEmitTime_) < currentInterval(nowSec)) {
            return std::nullopt;
        }
        lastEmitTime_ = nowSec;
        lastEmittedPoint_ = pt;
        lastActivityTime_ = nowSec;
        return pt;
    }

    void reset() {
        lastEmitTime_.reset();
        lastEmittedPoint_.reset();
        lastActivityTime_.reset();
    }

private:
    double activeInterval_;
    double idleInterval_;
    double idleAfter_;
    double deadzone_;
    std::optional<double> lastEmitTime_;
    std::optional<NormalizedPoint> lastEmittedPoint_;
    std::optional<double> lastActivityTime_;
};

enum class MouseButton { Left, Right, Middle };

inline const char* mouseButtonToString(MouseButton btn) {
    switch (btn) {
        case MouseButton::Left:   return "left";
        case MouseButton::Right:  return "right";
        case MouseButton::Middle: return "middle";
    }
    return "left";
}

struct KeyDescriptor {
    std::string code;
    std::string label;

    bool operator==(const KeyDescriptor& rhs) const {
        return code == rhs.code && label == rhs.label;
    }
};

struct DiscreteInputEvent {
    enum class Kind { KeyDown, KeyUp, MouseDown, MouseUp };
    Kind kind = Kind::KeyDown;
    std::string code;
    std::string label;
    MouseButton button = MouseButton::Left;
};

struct InputBatch {
    std::optional<NormalizedPoint> mouseMove;
    std::vector<DiscreteInputEvent> events;

    bool isEmpty() const { return !mouseMove.has_value() && events.empty(); }
};

class InputBatchCoalescer {
public:
    explicit InputBatchCoalescer(double activeIntervalSec = 1.0 / 60.0,
                                 double idleIntervalSec = 1.0 / 15.0,
                                 double idleAfterSec = 3.0,
                                 double deadzone = 0.0008)
        : activeInterval_(activeIntervalSec),
          idleInterval_(idleIntervalSec),
          idleAfter_(idleAfterSec),
          deadzone_(deadzone) {}

    bool hasPendingWork() const { return pendingMouse_.has_value() || !pendingEvents_.empty(); }

    bool enqueueMouseMove(const NormalizedPoint& pt, double nowSec) {
        if (paused_) return false;
        if (lastDispatchedMouse_.has_value()) {
            if (std::abs(pt.nx - lastDispatchedMouse_->nx) < deadzone_ &&
                std::abs(pt.ny - lastDispatchedMouse_->ny) < deadzone_) {
                pendingMouse_.reset();
                return false;
            }
        }
        pendingMouse_ = pt;
        lastActivityTime_ = nowSec;
        return true;
    }

    void enqueueKeyDown(const KeyDescriptor& key, double nowSec) {
        if (paused_) return;
        pendingEvents_.push_back({DiscreteInputEvent::Kind::KeyDown, key.code, key.label, MouseButton::Left});
        lastActivityTime_ = nowSec;
    }

    void enqueueKeyUp(const std::string& code) {
        if (paused_) return;
        pendingEvents_.push_back({DiscreteInputEvent::Kind::KeyUp, code, "", MouseButton::Left});
    }

    void enqueueMouseDown(MouseButton btn, double nowSec) {
        if (paused_) return;
        pendingEvents_.push_back({DiscreteInputEvent::Kind::MouseDown, "", "", btn});
        lastActivityTime_ = nowSec;
    }

    void enqueueMouseUp(MouseButton btn, double nowSec) {
        if (paused_) return;
        pendingEvents_.push_back({DiscreteInputEvent::Kind::MouseUp, "", "", btn});
        lastActivityTime_ = nowSec;
    }

    bool isIdle(double nowSec) const {
        if (!pendingEvents_.empty() || !lastActivityTime_.has_value()) return false;
        return (nowSec - *lastActivityTime_) >= idleAfter_;
    }

    double currentInterval(double nowSec) const {
        if (!pendingEvents_.empty()) return activeInterval_;
        return isIdle(nowSec) ? idleInterval_ : activeInterval_;
    }

    std::optional<InputBatch> popReadyBatch(double nowSec, bool force = false) {
        if (paused_ || inFlight_ || !hasPendingWork()) return std::nullopt;
        if (!force && lastFlushTime_.has_value()) {
            if ((nowSec - *lastFlushTime_) < currentInterval(nowSec) - 1e-6) {
                return std::nullopt;
            }
        }
        InputBatch batch;
        batch.mouseMove = pendingMouse_;
        batch.events.swap(pendingEvents_);
        pendingMouse_.reset();
        if (batch.mouseMove.has_value()) {
            lastDispatchedMouse_ = batch.mouseMove;
        }
        inFlight_ = true;
        lastFlushTime_ = nowSec;
        return batch;
    }

    void completeInFlight() { inFlight_ = false; }

    void setPaused(bool paused) {
        paused_ = paused;
        if (paused_) {
            pendingMouse_.reset();
            pendingEvents_.clear();
        } else {
            lastFlushTime_.reset();
        }
    }

    void reset() {
        pendingMouse_.reset();
        lastDispatchedMouse_.reset();
        pendingEvents_.clear();
        inFlight_ = false;
        lastFlushTime_.reset();
        lastActivityTime_.reset();
    }

private:
    double activeInterval_;
    double idleInterval_;
    double idleAfter_;
    double deadzone_;
    std::optional<NormalizedPoint> pendingMouse_;
    std::optional<NormalizedPoint> lastDispatchedMouse_;
    std::vector<DiscreteInputEvent> pendingEvents_;
    bool inFlight_ = false;
    bool paused_ = false;
    std::optional<double> lastFlushTime_;
    std::optional<double> lastActivityTime_;
};

// ---------------------------------------------------------------------------
// 1.5s Sustained-On Audio Playback Debouncer + PulseAudio/PipeWire/ALSA Parsers
// ---------------------------------------------------------------------------

class AudioPlaybackDebouncer {
public:
    explicit AudioPlaybackDebouncer(double sustainedOnSeconds = 1.5)
        : sustainedOnSeconds_(std::max(0.0, sustainedOnSeconds)) {}

    bool isPlaying() const { return isPlaying_; }

    std::optional<bool> evaluate(bool audioOutputActive, double nowSec) {
        if (!audioOutputActive) {
            sustainedSince_.reset();
            if (isPlaying_) {
                isPlaying_ = false;
                return false;
            }
            return std::nullopt;
        }
        if (!sustainedSince_.has_value() || nowSec < *sustainedSince_) {
            sustainedSince_ = nowSec;
        }
        const bool next = isPlaying_ || ((nowSec - *sustainedSince_) >= sustainedOnSeconds_);
        if (next != isPlaying_) {
            isPlaying_ = next;
            return next;
        }
        return std::nullopt;
    }

    std::optional<bool> reset() {
        sustainedSince_.reset();
        if (isPlaying_) {
            isPlaying_ = false;
            return false;
        }
        return std::nullopt;
    }

private:
    double sustainedOnSeconds_;
    bool isPlaying_ = false;
    std::optional<double> sustainedSince_;
};

/// Parses `pactl list sink-inputs` output (works on both PipeWire `pipewire-pulse` and PulseAudio).
/// Returns true if at least one sink-input stream is uncorked and unmuted.
inline bool parsePactlSinkInputsActive(const std::string& pactlOutput) {
    if (pactlOutput.empty()) return false;
    std::istringstream iss(pactlOutput);
    std::string line;
    bool inBlock = false;
    bool corked = true;
    bool muted = false;

    auto flushBlock = [&]() -> bool {
        return inBlock && !corked && !muted;
    };

    while (std::getline(iss, line)) {
        // Trim leading whitespace
        size_t first = 0;
        while (first < line.size() && std::isspace(static_cast<unsigned char>(line[first]))) ++first;
        const std::string trimmed = line.substr(first);

        if (trimmed.rfind("Sink Input #", 0) == 0) {
            if (flushBlock()) return true;
            inBlock = true;
            corked = true;
            muted = false;
            continue;
        }
        if (!inBlock) continue;

        if (trimmed.rfind("Corked:", 0) == 0) {
            if (trimmed.find("no") != std::string::npos) corked = false;
            else if (trimmed.find("yes") != std::string::npos) corked = true;
        } else if (trimmed.rfind("Mute:", 0) == 0) {
            if (trimmed.find("yes") != std::string::npos) muted = true;
            else if (trimmed.find("no") != std::string::npos) muted = false;
        }
    }
    return flushBlock();
}

/// Parses `/proc/asound/card*/pcm*p/sub*/status` text (zero-fork lightweight fallback).
inline bool parseProcAsoundStatusActive(const std::string& statusText) {
    return statusText.find("state: RUNNING") != std::string::npos;
}

// ---------------------------------------------------------------------------
// Display Server Detection (X11 vs Wayland Graceful Degradation)
// ---------------------------------------------------------------------------

enum class DisplayServerKind {
    X11,
    WaylandWithXWayland,
    WaylandOnly,
    Unknown
};

inline DisplayServerKind detectDisplayServer(const std::string& xdgSessionType,
                                             const std::string& waylandDisplay,
                                             const std::string& x11Display) {
    std::string lowerSession = xdgSessionType;
    for (char& c : lowerSession) {
        c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    }
    const bool hasWayland = !waylandDisplay.empty() || lowerSession == "wayland";
    const bool hasX11 = !x11Display.empty();

    if (hasWayland) {
        return hasX11 ? DisplayServerKind::WaylandWithXWayland : DisplayServerKind::WaylandOnly;
    }
    if (hasX11 || lowerSession == "x11") {
        return DisplayServerKind::X11;
    }
    return DisplayServerKind::Unknown;
}

// ---------------------------------------------------------------------------
// Linux evdev / X11 Keycode -> W3C KeyboardEvent.code Mapper
// Privacy invariant: maps ONLY hardware evdev/X11 keycodes, never IME text.
// ---------------------------------------------------------------------------

inline std::optional<KeyDescriptor> mapLinuxEvdevKeyCode(int evdevCode) {
    switch (evdevCode) {
        case 1:   return KeyDescriptor{"Escape", "ESC"};
        case 2:   return KeyDescriptor{"Digit1", "1"};
        case 3:   return KeyDescriptor{"Digit2", "2"};
        case 4:   return KeyDescriptor{"Digit3", "3"};
        case 5:   return KeyDescriptor{"Digit4", "4"};
        case 6:   return KeyDescriptor{"Digit5", "5"};
        case 7:   return KeyDescriptor{"Digit6", "6"};
        case 8:   return KeyDescriptor{"Digit7", "7"};
        case 9:   return KeyDescriptor{"Digit8", "8"};
        case 10:  return KeyDescriptor{"Digit9", "9"};
        case 11:  return KeyDescriptor{"Digit0", "0"};
        case 12:  return KeyDescriptor{"Minus", "-"};
        case 13:  return KeyDescriptor{"Equal", "="};
        case 14:  return KeyDescriptor{"Backspace", "\xE2\x8C\xAB"};
        case 15:  return KeyDescriptor{"Tab", "\xE2\x87\xA5"};
        case 16:  return KeyDescriptor{"KeyQ", "Q"};
        case 17:  return KeyDescriptor{"KeyW", "W"};
        case 18:  return KeyDescriptor{"KeyE", "E"};
        case 19:  return KeyDescriptor{"KeyR", "R"};
        case 20:  return KeyDescriptor{"KeyT", "T"};
        case 21:  return KeyDescriptor{"KeyY", "Y"};
        case 22:  return KeyDescriptor{"KeyU", "U"};
        case 23:  return KeyDescriptor{"KeyI", "I"};
        case 24:  return KeyDescriptor{"KeyO", "O"};
        case 25:  return KeyDescriptor{"KeyP", "P"};
        case 26:  return KeyDescriptor{"BracketLeft", "["};
        case 27:  return KeyDescriptor{"BracketRight", "]"};
        case 28:  return KeyDescriptor{"Enter", "\xE2\x86\xB5"};
        case 29:  return KeyDescriptor{"ControlLeft", "Ctrl"};
        case 30:  return KeyDescriptor{"KeyA", "A"};
        case 31:  return KeyDescriptor{"KeyS", "S"};
        case 32:  return KeyDescriptor{"KeyD", "D"};
        case 33:  return KeyDescriptor{"KeyF", "F"};
        case 34:  return KeyDescriptor{"KeyG", "G"};
        case 35:  return KeyDescriptor{"KeyH", "H"};
        case 36:  return KeyDescriptor{"KeyJ", "J"};
        case 37:  return KeyDescriptor{"KeyK", "K"};
        case 38:  return KeyDescriptor{"KeyL", "L"};
        case 39:  return KeyDescriptor{"Semicolon", ";"};
        case 40:  return KeyDescriptor{"Quote", "'"};
        case 41:  return KeyDescriptor{"Backquote", "`"};
        case 42:  return KeyDescriptor{"ShiftLeft", "\xE2\x87\xA7"};
        case 43:  return KeyDescriptor{"Backslash", "\\"};
        case 44:  return KeyDescriptor{"KeyZ", "Z"};
        case 45:  return KeyDescriptor{"KeyX", "X"};
        case 46:  return KeyDescriptor{"KeyC", "C"};
        case 47:  return KeyDescriptor{"KeyV", "V"};
        case 48:  return KeyDescriptor{"KeyB", "B"};
        case 49:  return KeyDescriptor{"KeyN", "N"};
        case 50:  return KeyDescriptor{"KeyM", "M"};
        case 51:  return KeyDescriptor{"Comma", ","};
        case 52:  return KeyDescriptor{"Period", "."};
        case 53:  return KeyDescriptor{"Slash", "/"};
        case 54:  return KeyDescriptor{"ShiftRight", "\xE2\x87\xA7"};
        case 55:  return KeyDescriptor{"NumpadMultiply", "*"};
        case 56:  return KeyDescriptor{"AltLeft", "Alt"};
        case 57:  return KeyDescriptor{"Space", "\xE2\x90\xA3"};
        case 58:  return KeyDescriptor{"CapsLock", "\xE2\x87\xAA"};
        case 59:  return KeyDescriptor{"F1", "F1"};
        case 60:  return KeyDescriptor{"F2", "F2"};
        case 61:  return KeyDescriptor{"F3", "F3"};
        case 62:  return KeyDescriptor{"F4", "F4"};
        case 63:  return KeyDescriptor{"F5", "F5"};
        case 64:  return KeyDescriptor{"F6", "F6"};
        case 65:  return KeyDescriptor{"F7", "F7"};
        case 66:  return KeyDescriptor{"F8", "F8"};
        case 67:  return KeyDescriptor{"F9", "F9"};
        case 68:  return KeyDescriptor{"F10", "F10"};
        case 69:  return KeyDescriptor{"NumLock", "Num"};
        case 70:  return KeyDescriptor{"ScrollLock", "ScrLk"};
        case 71:  return KeyDescriptor{"Numpad7", "7"};
        case 72:  return KeyDescriptor{"Numpad8", "8"};
        case 73:  return KeyDescriptor{"Numpad9", "9"};
        case 74:  return KeyDescriptor{"NumpadSubtract", "-"};
        case 75:  return KeyDescriptor{"Numpad4", "4"};
        case 76:  return KeyDescriptor{"Numpad5", "5"};
        case 77:  return KeyDescriptor{"Numpad6", "6"};
        case 78:  return KeyDescriptor{"NumpadAdd", "+"};
        case 79:  return KeyDescriptor{"Numpad1", "1"};
        case 80:  return KeyDescriptor{"Numpad2", "2"};
        case 81:  return KeyDescriptor{"Numpad3", "3"};
        case 82:  return KeyDescriptor{"Numpad0", "0"};
        case 83:  return KeyDescriptor{"NumpadDecimal", "."};
        case 86:  return KeyDescriptor{"IntlBackslash", "\\"};
        case 87:  return KeyDescriptor{"F11", "F11"};
        case 88:  return KeyDescriptor{"F12", "F12"};
        case 96:  return KeyDescriptor{"NumpadEnter", "\xE2\x86\xB5"};
        case 97:  return KeyDescriptor{"ControlRight", "Ctrl"};
        case 98:  return KeyDescriptor{"NumpadDivide", "/"};
        case 99:  return KeyDescriptor{"PrintScreen", "PrtSc"};
        case 100: return KeyDescriptor{"AltRight", "Alt"};
        case 102: return KeyDescriptor{"Home", "Home"};
        case 103: return KeyDescriptor{"ArrowUp", "\xE2\x86\x91"};
        case 104: return KeyDescriptor{"PageUp", "PgUp"};
        case 105: return KeyDescriptor{"ArrowLeft", "\xE2\x86\x90"};
        case 106: return KeyDescriptor{"ArrowRight", "\xE2\x86\x92"};
        case 107: return KeyDescriptor{"End", "End"};
        case 108: return KeyDescriptor{"ArrowDown", "\xE2\x86\x93"};
        case 109: return KeyDescriptor{"PageDown", "PgDn"};
        case 110: return KeyDescriptor{"Insert", "Ins"};
        case 111: return KeyDescriptor{"Delete", "Del"};
        case 119: return KeyDescriptor{"Pause", "Pause"};
        case 125: return KeyDescriptor{"MetaLeft", "Super"};
        case 126: return KeyDescriptor{"MetaRight", "Super"};
        case 127: return KeyDescriptor{"ContextMenu", "Menu"};
        default:  return std::nullopt;
    }
}

/// Maps X11 evdev keycode (`x11KeyCode = evdev + 8`) to W3C `KeyboardEvent.code`.
inline std::optional<KeyDescriptor> mapX11KeyCode(int x11KeyCode) {
    if (x11KeyCode < 8) return std::nullopt;
    return mapLinuxEvdevKeyCode(x11KeyCode - 8);
}

// ---------------------------------------------------------------------------
// Fullscreen Frisbee Arena Geometry (Top-Down Coordinates)
// ---------------------------------------------------------------------------

struct FrisbeeArenaLayout {
    bool active = false;
    double arenaWidth = StageConstants::kLogicalCanvasWidth;
    double arenaHeight = StageConstants::kLogicalCanvasHeight;
    double deskX = StageConstants::kLogicalCanvasWidth * 0.5;
    double deskY = StageConstants::kLogicalCanvasHeight * 0.5;
    double visualRatio = 1.0;
};

struct FrisbeeThrowTarget {
    std::string mode = "auto";
    double targetX = 0.0;
    double targetY = 0.0;
    std::optional<double> vx;
    std::optional<double> vy;
};

inline FrisbeeArenaLayout buildActiveFrisbeeLayout(const Rect2D& homeRect,
                                                   const Rect2D& arenaRect,
                                                   double visualRatio) {
    return {
        true,
        std::max(1.0, arenaRect.width),
        std::max(1.0, arenaRect.height),
        homeRect.midX() - arenaRect.x,
        homeRect.midY() - arenaRect.y,
        clampDouble(visualRatio, 0.1, 1.0)
    };
}

inline FrisbeeArenaLayout buildInactiveFrisbeeLayout(const Rect2D& homeRect, double visualRatio) {
    const double w = std::max(1.0, homeRect.width);
    const double h = std::max(1.0, homeRect.height);
    return {false, w, h, w * 0.5, h * 0.5, clampDouble(visualRatio, 0.1, 1.0)};
}

inline FrisbeeThrowTarget pickFrisbeeThrowTarget(const FrisbeeArenaLayout& layout,
                                                 const std::string& mode,
                                                 std::optional<double> vx = std::nullopt,
                                                 std::optional<double> vy = std::nullopt) {
    const double w = std::max(1.0, layout.arenaWidth);
    const double h = std::max(1.0, layout.arenaHeight);
    const double safeX = std::min(96.0, w * 0.22);
    const double safeTop = std::min(84.0, h * 0.20);
    const double safeBottom = std::min(84.0, h * 0.20);

    const double minX = safeX;
    const double maxX = std::max(minX, w - safeX);
    const double minY = safeTop;
    const double maxY = std::max(minY, h - safeBottom);

    const double deskX = clampDouble(layout.deskX, 0.0, w);
    const double deskY = clampDouble(layout.deskY, 0.0, h);
    const double leftSpace = std::max(0.0, deskX - minX);
    const double rightSpace = std::max(0.0, maxX - deskX);

    const bool hasVx = vx.has_value() && std::isfinite(*vx) && std::abs(*vx) > 0.05;
    const double dirX = hasVx ? (*vx > 0.0 ? 1.0 : -1.0) : (leftSpace >= rightSpace ? -1.0 : 1.0);
    const double sideSpace = dirX < 0.0 ? leftSpace : rightSpace;
    double span = 0.72;
    if (hasVx) {
        const double av = std::abs(*vx);
        const double strength = (av <= 2.0) ? clampDouble(av, 0.35, 1.0) : clampDouble(av / 900.0, 0.35, 1.0);
        span = 0.45 + 0.40 * strength;
    }

    const double targetX = clampDouble(deskX + dirX * sideSpace * span, minX, maxX);
    double baseY = deskY - h * 0.12;
    if (mode == "midair") {
        baseY = std::min(deskY - h * 0.24, h * 0.42);
    } else if (mode == "ground") {
        baseY = deskY + std::min(24.0, h * 0.04);
    }
    double offsetY = 0.0;
    if (vy.has_value() && std::isfinite(*vy) && std::abs(*vy) > 0.05) {
        offsetY = (std::abs(*vy) <= 2.0)
            ? (*vy * h * 0.28)
            : clampDouble(*vy * 0.28, -h * 0.36, h * 0.36);
    }
    const double targetY = clampDouble(baseY + offsetY, minY, maxY);

    return {mode.empty() ? "auto" : mode, targetX, targetY, vx, vy};
}

} // namespace potepup::linux_host
