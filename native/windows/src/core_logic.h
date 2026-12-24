#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <optional>
#include <string>
#include <unordered_map>
#include <vector>

namespace potepup::win {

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
        case Breed::Golden:      return "\xE9\x87\x91\xE6\xAF\x9B";                         // 金毛
        case Breed::Samoyed:     return "\xE8\x90\xA8\xE6\x91\xA9\xE8\x80\xB6";             // 萨摩耶
        case Breed::Husky:       return "\xE5\x93\x88\xE5\xA3\xAB\xE5\xA5\x87";             // 哈士奇
        case Breed::Malamute:    return "\xE9\x98\xBF\xE6\x8B\x89\xE6\x96\xAF\xE5\x8A\xA0"; // 阿拉斯加
        case Breed::JackRussell: return "\xE6\x9D\xB0\xE5\x85\x8B\xE7\xBD\x97\xE7\xB4\xA0\xE6\xA2\x97"; // 杰克罗素梗
        case Breed::Shepherd:    return "\xE5\xBE\xB7\xE7\x89\xA7";                         // 德牧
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

    // Frozen V1 eye anchor inside visible pet frame (top-left origin)
    static constexpr double kEyeAnchorX          = 0.56;
    static constexpr double kEyeAnchorY          = 0.28;

    // Desk resting mini-frisbee prop in 540x472 top-down logical coordinates
    static constexpr double kDeskFrisbeeX        = 186.0;
    static constexpr double kDeskFrisbeeY        = 426.0;
    static constexpr double kDeskFrisbeeRx       = 38.0;
    static constexpr double kDeskFrisbeeRy       = 24.0;
};

// ---------------------------------------------------------------------------
// Basic Geometry (Top-Down Screen Coordinates for Win32)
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
    const double clamped = clampScale(scale);
    return clampDouble(clamped / safeMax, 0.01, 1.0);
}

inline Size2D envelopeSize(double dpiScale = 1.0) {
    const double safeDpi = std::max(0.5, dpiScale);
    return {
        std::round(StageConstants::kLogicalCanvasWidth * safeDpi),
        std::round(StageConstants::kLogicalCanvasHeight * safeDpi)
    };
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
                                              const Size2D& envSize,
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

/// Normalizes cursor position relative to the desktop pet's eye anchor `(0.56, 0.28)`
/// in Win32 top-down screen coordinates into `[-1.0, +1.0]` (`+nx` = right, `+ny` = down).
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

inline bool isPointInDeskFrisbeeProp(const Point2D& cursor,
                                     const Rect2D& visiblePet) {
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

inline bool isPointInInteractiveCore(const Point2D& cursor,
                                     const Rect2D& visiblePet) {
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

    void markActivity(double nowSec) {
        lastActivityTime_ = nowSec;
    }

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
        const double required = currentInterval(nowSec);
        if (lastEmitTime_.has_value() && (nowSec - *lastEmitTime_) < required) {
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

enum class MouseButton {
    Left,
    Right,
    Middle
};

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

    bool isEmpty() const {
        return !mouseMove.has_value() && events.empty();
    }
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

    bool hasPendingWork() const {
        return pendingMouse_.has_value() || !pendingEvents_.empty();
    }

    bool isInFlight() const { return inFlight_; }
    bool isPaused() const { return paused_; }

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
            const double elapsed = nowSec - *lastFlushTime_;
            if (elapsed < currentInterval(nowSec) - 1e-6) {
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

    void completeInFlight() {
        inFlight_ = false;
    }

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
// 1.5s Sustained-On Audio Playback Debouncer (WASAPI -> Auto Headphones)
// ---------------------------------------------------------------------------

class AudioPlaybackDebouncer {
public:
    explicit AudioPlaybackDebouncer(double sustainedOnSeconds = 1.5)
        : sustainedOnSeconds_(std::max(0.0, sustainedOnSeconds)) {}

    bool isPlaying() const { return isPlaying_; }

    /// Returns a transition value only when `isPlaying` changes (`false->true` or `true->false`).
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

// ---------------------------------------------------------------------------
// Key Repeat Throttler (>= 75ms per key)
// ---------------------------------------------------------------------------

class KeyRepeatThrottler {
public:
    explicit KeyRepeatThrottler(double minRepeatIntervalSec = 0.075)
        : minRepeatInterval_(std::max(0.0, minRepeatIntervalSec)) {}

    bool shouldAllowKeyDown(const std::string& code, double nowSec) {
        auto it = pressedKeys_.find(code);
        if (it == pressedKeys_.end()) {
            pressedKeys_[code] = nowSec;
            return true;
        }
        if ((nowSec - it->second) < minRepeatInterval_) {
            return false;
        }
        it->second = nowSec;
        return true;
    }

    void markKeyUp(const std::string& code) {
        pressedKeys_.erase(code);
    }

    bool isKeyDown(const std::string& code) const {
        return pressedKeys_.find(code) != pressedKeys_.end();
    }

    void reset() {
        pressedKeys_.clear();
    }

private:
    double minRepeatInterval_;
    std::unordered_map<std::string, double> pressedKeys_;
};

// ---------------------------------------------------------------------------
// Windows Raw Input Hardware Scancode + Virtual Key -> W3C KeyboardEvent.code
// Privacy invariant: maps ONLY physical hardware scan codes / VKeys, NEVER
// calls ToUnicode or reads IME text.
// ---------------------------------------------------------------------------

struct RawKeyFlags {
    static constexpr uint16_t kBreak = 0x01; // RI_KEY_BREAK
    static constexpr uint16_t kE0    = 0x02; // RI_KEY_E0
    static constexpr uint16_t kE1    = 0x04; // RI_KEY_E1
};

inline std::optional<KeyDescriptor> mapWindowsVirtualKey(uint16_t vkey, bool isExtended) {
    if (vkey >= 'A' && vkey <= 'Z') {
        const char ch = static_cast<char>(vkey);
        return KeyDescriptor{std::string("Key") + ch, std::string(1, ch)};
    }
    if (vkey >= '0' && vkey <= '9') {
        const char ch = static_cast<char>(vkey);
        return KeyDescriptor{std::string("Digit") + ch, std::string(1, ch)};
    }
    if (vkey >= 0x70 && vkey <= 0x7B) { // VK_F1..VK_F12
        const int n = static_cast<int>(vkey - 0x70 + 1);
        const std::string f = "F" + std::to_string(n);
        return KeyDescriptor{f, f};
    }
    if (vkey >= 0x60 && vkey <= 0x69) { // VK_NUMPAD0..VK_NUMPAD9
        const char d = static_cast<char>('0' + (vkey - 0x60));
        return KeyDescriptor{std::string("Numpad") + d, std::string(1, d)};
    }
    switch (vkey) {
        case 0x08: return KeyDescriptor{"Backspace", "\xE2\x8C\xAB"};
        case 0x09: return KeyDescriptor{"Tab", "\xE2\x87\xA5"};
        case 0x0D: return isExtended ? KeyDescriptor{"NumpadEnter", "\xE2\x86\xB5"} : KeyDescriptor{"Enter", "\xE2\x86\xB5"};
        case 0x10: return KeyDescriptor{"ShiftLeft", "\xE2\x87\xA7"};
        case 0x11: return isExtended ? KeyDescriptor{"ControlRight", "Ctrl"} : KeyDescriptor{"ControlLeft", "Ctrl"};
        case 0x12: return isExtended ? KeyDescriptor{"AltRight", "Alt"} : KeyDescriptor{"AltLeft", "Alt"};
        case 0x14: return KeyDescriptor{"CapsLock", "\xE2\x87\xAA"};
        case 0x1B: return KeyDescriptor{"Escape", "ESC"};
        case 0x20: return KeyDescriptor{"Space", "\xE2\x90\xA3"};
        case 0x21: return KeyDescriptor{"PageUp", "PgUp"};
        case 0x22: return KeyDescriptor{"PageDown", "PgDn"};
        case 0x23: return KeyDescriptor{"End", "End"};
        case 0x24: return KeyDescriptor{"Home", "Home"};
        case 0x25: return KeyDescriptor{"ArrowLeft", "\xE2\x86\x90"};
        case 0x26: return KeyDescriptor{"ArrowUp", "\xE2\x86\x91"};
        case 0x27: return KeyDescriptor{"ArrowRight", "\xE2\x86\x92"};
        case 0x28: return KeyDescriptor{"ArrowDown", "\xE2\x86\x93"};
        case 0x2D: return KeyDescriptor{"Insert", "Ins"};
        case 0x2E: return KeyDescriptor{"Delete", "Del"};
        case 0x5B: return KeyDescriptor{"MetaLeft", "Win"};
        case 0x5C: return KeyDescriptor{"MetaRight", "Win"};
        case 0x5D: return KeyDescriptor{"ContextMenu", "Menu"};
        case 0xA0: return KeyDescriptor{"ShiftLeft", "\xE2\x87\xA7"};
        case 0xA1: return KeyDescriptor{"ShiftRight", "\xE2\x87\xA7"};
        case 0xA2: return KeyDescriptor{"ControlLeft", "Ctrl"};
        case 0xA3: return KeyDescriptor{"ControlRight", "Ctrl"};
        case 0xA4: return KeyDescriptor{"AltLeft", "Alt"};
        case 0xA5: return KeyDescriptor{"AltRight", "Alt"};
        case 0xBA: return KeyDescriptor{"Semicolon", ";"};
        case 0xBB: return KeyDescriptor{"Equal", "="};
        case 0xBC: return KeyDescriptor{"Comma", ","};
        case 0xBD: return KeyDescriptor{"Minus", "-"};
        case 0xBE: return KeyDescriptor{"Period", "."};
        case 0xBF: return KeyDescriptor{"Slash", "/"};
        case 0xC0: return KeyDescriptor{"Backquote", "`"};
        case 0xDB: return KeyDescriptor{"BracketLeft", "["};
        case 0xDC: return KeyDescriptor{"Backslash", "\\"};
        case 0xDD: return KeyDescriptor{"BracketRight", "]"};
        case 0xDE: return KeyDescriptor{"Quote", "'"};
        default:   return std::nullopt;
    }
}

/// Maps Win32 `RAWKEYBOARD` `(MakeCode, Flags, VKey)` to W3C `KeyboardEvent.code` & static label.
inline std::optional<KeyDescriptor> mapWindowsRawKey(uint16_t makeCode,
                                                     uint16_t flags,
                                                     uint16_t vkey) {
    const bool isE0 = (flags & RawKeyFlags::kE0) != 0;
    const bool isE1 = (flags & RawKeyFlags::kE1) != 0;

    // Ignore fake shift / overrun sentinel from PS/2 Set 1
    if (vkey == 0xFF || makeCode == 0xFF) {
        return std::nullopt;
    }

    if (isE1) {
        if (makeCode == 0x1D) return KeyDescriptor{"Pause", "Pause"};
        return std::nullopt;
    }

    if (isE0) {
        switch (makeCode) {
            case 0x1C: return KeyDescriptor{"NumpadEnter", "\xE2\x86\xB5"};
            case 0x1D: return KeyDescriptor{"ControlRight", "Ctrl"};
            case 0x35: return KeyDescriptor{"NumpadDivide", "/"};
            case 0x37: return KeyDescriptor{"PrintScreen", "PrtSc"};
            case 0x38: return KeyDescriptor{"AltRight", "Alt"};
            case 0x47: return KeyDescriptor{"Home", "Home"};
            case 0x48: return KeyDescriptor{"ArrowUp", "\xE2\x86\x91"};
            case 0x49: return KeyDescriptor{"PageUp", "PgUp"};
            case 0x4B: return KeyDescriptor{"ArrowLeft", "\xE2\x86\x90"};
            case 0x4D: return KeyDescriptor{"ArrowRight", "\xE2\x86\x92"};
            case 0x4F: return KeyDescriptor{"End", "End"};
            case 0x50: return KeyDescriptor{"ArrowDown", "\xE2\x86\x93"};
            case 0x51: return KeyDescriptor{"PageDown", "PgDn"};
            case 0x52: return KeyDescriptor{"Insert", "Ins"};
            case 0x53: return KeyDescriptor{"Delete", "Del"};
            case 0x5B: return KeyDescriptor{"MetaLeft", "Win"};
            case 0x5C: return KeyDescriptor{"MetaRight", "Win"};
            case 0x5D: return KeyDescriptor{"ContextMenu", "Menu"};
            default:   return mapWindowsVirtualKey(vkey, true);
        }
    }

    switch (makeCode) {
        case 0x01: return KeyDescriptor{"Escape", "ESC"};
        case 0x02: return KeyDescriptor{"Digit1", "1"};
        case 0x03: return KeyDescriptor{"Digit2", "2"};
        case 0x04: return KeyDescriptor{"Digit3", "3"};
        case 0x05: return KeyDescriptor{"Digit4", "4"};
        case 0x06: return KeyDescriptor{"Digit5", "5"};
        case 0x07: return KeyDescriptor{"Digit6", "6"};
        case 0x08: return KeyDescriptor{"Digit7", "7"};
        case 0x09: return KeyDescriptor{"Digit8", "8"};
        case 0x0A: return KeyDescriptor{"Digit9", "9"};
        case 0x0B: return KeyDescriptor{"Digit0", "0"};
        case 0x0C: return KeyDescriptor{"Minus", "-"};
        case 0x0D: return KeyDescriptor{"Equal", "="};
        case 0x0E: return KeyDescriptor{"Backspace", "\xE2\x8C\xAB"};
        case 0x0F: return KeyDescriptor{"Tab", "\xE2\x87\xA5"};
        case 0x10: return KeyDescriptor{"KeyQ", "Q"};
        case 0x11: return KeyDescriptor{"KeyW", "W"};
        case 0x12: return KeyDescriptor{"KeyE", "E"};
        case 0x13: return KeyDescriptor{"KeyR", "R"};
        case 0x14: return KeyDescriptor{"KeyT", "T"};
        case 0x15: return KeyDescriptor{"KeyY", "Y"};
        case 0x16: return KeyDescriptor{"KeyU", "U"};
        case 0x17: return KeyDescriptor{"KeyI", "I"};
        case 0x18: return KeyDescriptor{"KeyO", "O"};
        case 0x19: return KeyDescriptor{"KeyP", "P"};
        case 0x1A: return KeyDescriptor{"BracketLeft", "["};
        case 0x1B: return KeyDescriptor{"BracketRight", "]"};
        case 0x1C: return KeyDescriptor{"Enter", "\xE2\x86\xB5"};
        case 0x1D: return KeyDescriptor{"ControlLeft", "Ctrl"};
        case 0x1E: return KeyDescriptor{"KeyA", "A"};
        case 0x1F: return KeyDescriptor{"KeyS", "S"};
        case 0x20: return KeyDescriptor{"KeyD", "D"};
        case 0x21: return KeyDescriptor{"KeyF", "F"};
        case 0x22: return KeyDescriptor{"KeyG", "G"};
        case 0x23: return KeyDescriptor{"KeyH", "H"};
        case 0x24: return KeyDescriptor{"KeyJ", "J"};
        case 0x25: return KeyDescriptor{"KeyK", "K"};
        case 0x26: return KeyDescriptor{"KeyL", "L"};
        case 0x27: return KeyDescriptor{"Semicolon", ";"};
        case 0x28: return KeyDescriptor{"Quote", "'"};
        case 0x29: return KeyDescriptor{"Backquote", "`"};
        case 0x2A: return KeyDescriptor{"ShiftLeft", "\xE2\x87\xA7"};
        case 0x2B: return KeyDescriptor{"Backslash", "\\"};
        case 0x2C: return KeyDescriptor{"KeyZ", "Z"};
        case 0x2D: return KeyDescriptor{"KeyX", "X"};
        case 0x2E: return KeyDescriptor{"KeyC", "C"};
        case 0x2F: return KeyDescriptor{"KeyV", "V"};
        case 0x30: return KeyDescriptor{"KeyB", "B"};
        case 0x31: return KeyDescriptor{"KeyN", "N"};
        case 0x32: return KeyDescriptor{"KeyM", "M"};
        case 0x33: return KeyDescriptor{"Comma", ","};
        case 0x34: return KeyDescriptor{"Period", "."};
        case 0x35: return KeyDescriptor{"Slash", "/"};
        case 0x36: return KeyDescriptor{"ShiftRight", "\xE2\x87\xA7"};
        case 0x37: return KeyDescriptor{"NumpadMultiply", "*"};
        case 0x38: return KeyDescriptor{"AltLeft", "Alt"};
        case 0x39: return KeyDescriptor{"Space", "\xE2\x90\xA3"};
        case 0x3A: return KeyDescriptor{"CapsLock", "\xE2\x87\xAA"};
        case 0x3B: return KeyDescriptor{"F1", "F1"};
        case 0x3C: return KeyDescriptor{"F2", "F2"};
        case 0x3D: return KeyDescriptor{"F3", "F3"};
        case 0x3E: return KeyDescriptor{"F4", "F4"};
        case 0x3F: return KeyDescriptor{"F5", "F5"};
        case 0x40: return KeyDescriptor{"F6", "F6"};
        case 0x41: return KeyDescriptor{"F7", "F7"};
        case 0x42: return KeyDescriptor{"F8", "F8"};
        case 0x43: return KeyDescriptor{"F9", "F9"};
        case 0x44: return KeyDescriptor{"F10", "F10"};
        case 0x45: return KeyDescriptor{"NumLock", "Num"};
        case 0x46: return KeyDescriptor{"ScrollLock", "ScrLk"};
        case 0x47: return KeyDescriptor{"Numpad7", "7"};
        case 0x48: return KeyDescriptor{"Numpad8", "8"};
        case 0x49: return KeyDescriptor{"Numpad9", "9"};
        case 0x4A: return KeyDescriptor{"NumpadSubtract", "-"};
        case 0x4B: return KeyDescriptor{"Numpad4", "4"};
        case 0x4C: return KeyDescriptor{"Numpad5", "5"};
        case 0x4D: return KeyDescriptor{"Numpad6", "6"};
        case 0x4E: return KeyDescriptor{"NumpadAdd", "+"};
        case 0x4F: return KeyDescriptor{"Numpad1", "1"};
        case 0x50: return KeyDescriptor{"Numpad2", "2"};
        case 0x51: return KeyDescriptor{"Numpad3", "3"};
        case 0x52: return KeyDescriptor{"Numpad0", "0"};
        case 0x53: return KeyDescriptor{"NumpadDecimal", "."};
        case 0x56: return KeyDescriptor{"IntlBackslash", "\\"};
        case 0x57: return KeyDescriptor{"F11", "F11"};
        case 0x58: return KeyDescriptor{"F12", "F12"};
        default:   return mapWindowsVirtualKey(vkey, false);
    }
}

// ---------------------------------------------------------------------------
// Fullscreen Frisbee Arena Geometry & State Machine (Top-Down Coordinates)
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

inline FrisbeeArenaLayout buildInactiveFrisbeeLayout(const Rect2D& homeRect,
                                                     double visualRatio) {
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

} // namespace potepup::win
