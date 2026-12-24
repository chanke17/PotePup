#include "config.h"

#include <cctype>
#include <cstdio>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <locale>
#include <sstream>
#include <unordered_map>

namespace potepup::linux_host {

namespace {

std::string jsonEscape(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 2);
    out.push_back('"');
    for (unsigned char c : s) {
        switch (c) {
            case '\\': out += "\\\\"; break;
            case '"':  out += "\\\""; break;
            case '\n': out += "\\n";  break;
            case '\r': out += "\\r";  break;
            case '\t': out += "\\t";  break;
            default:
                if (c < 0x20) {
                    char buf[8];
                    std::snprintf(buf, sizeof(buf), "\\u%04x", static_cast<unsigned>(c));
                    out += buf;
                } else {
                    out.push_back(static_cast<char>(c));
                }
                break;
        }
    }
    out.push_back('"');
    return out;
}

class MiniJsonParser {
public:
    explicit MiniJsonParser(const std::string& src) : s_(src) {}

    bool parseObject(std::unordered_map<std::string, std::string>& rawValues) {
        skipWs();
        if (!consume('{')) return false;
        skipWs();
        if (peek() == '}') {
            ++pos_;
            return true;
        }
        while (pos_ < s_.size()) {
            skipWs();
            std::string key;
            if (!parseString(key)) return false;
            skipWs();
            if (!consume(':')) return false;
            skipWs();
            std::string val;
            if (!parseRawValue(val)) return false;
            rawValues[key] = val;
            skipWs();
            if (consume(',')) continue;
            if (consume('}')) return true;
            return false;
        }
        return false;
    }

    static bool unquoteString(const std::string& raw, std::string& out) {
        MiniJsonParser p(raw);
        return p.parseString(out);
    }

private:
    const std::string& s_;
    size_t pos_ = 0;

    char peek() const { return pos_ < s_.size() ? s_[pos_] : '\0'; }

    void skipWs() {
        while (pos_ < s_.size() && std::isspace(static_cast<unsigned char>(s_[pos_]))) {
            ++pos_;
        }
    }

    bool consume(char ch) {
        if (peek() == ch) {
            ++pos_;
            return true;
        }
        return false;
    }

    bool parseString(std::string& out) {
        if (!consume('"')) return false;
        out.clear();
        while (pos_ < s_.size()) {
            char c = s_[pos_++];
            if (c == '"') return true;
            if (c == '\\') {
                if (pos_ >= s_.size()) return false;
                char esc = s_[pos_++];
                switch (esc) {
                    case '"':  out.push_back('"');  break;
                    case '\\': out.push_back('\\'); break;
                    case '/':  out.push_back('/');  break;
                    case 'n':  out.push_back('\n'); break;
                    case 'r':  out.push_back('\r'); break;
                    case 't':  out.push_back('\t'); break;
                    default:   out.push_back(esc);  break;
                }
            } else {
                out.push_back(c);
            }
        }
        return false;
    }

    bool parseRawValue(std::string& out) {
        size_t start = pos_;
        char c = peek();
        if (c == '"') {
            std::string dummy;
            if (!parseString(dummy)) return false;
            out = s_.substr(start, pos_ - start);
            return true;
        }
        if (c == '{' || c == '[') {
            int depth = 0;
            bool inStr = false;
            while (pos_ < s_.size()) {
                char cur = s_[pos_++];
                if (inStr) {
                    if (cur == '\\' && pos_ < s_.size()) { ++pos_; continue; }
                    if (cur == '"') inStr = false;
                } else {
                    if (cur == '"') inStr = true;
                    else if (cur == '{' || cur == '[') ++depth;
                    else if (cur == '}' || cur == ']') {
                        if (--depth == 0) {
                            out = s_.substr(start, pos_ - start);
                            return true;
                        }
                    }
                }
            }
            return false;
        }
        while (pos_ < s_.size()) {
            char cur = s_[pos_];
            if (cur == ',' || cur == '}' || cur == ']' || std::isspace(static_cast<unsigned char>(cur))) {
                break;
            }
            ++pos_;
        }
        if (pos_ == start) return false;
        out = s_.substr(start, pos_ - start);
        return true;
    }
};

bool parseBool(const std::string& raw, bool fallback) {
    if (raw == "true") return true;
    if (raw == "false") return false;
    return fallback;
}

double parseDouble(const std::string& raw, double fallback) {
    char* end = nullptr;
    const double val = std::strtod(raw.c_str(), &end);
    if (end == raw.c_str() || !std::isfinite(val)) return fallback;
    return val;
}

int parseInt(const std::string& raw, int fallback) {
    char* end = nullptr;
    const long val = std::strtol(raw.c_str(), &end, 10);
    if (end == raw.c_str()) return fallback;
    return static_cast<int>(val);
}

std::string xdgConfigHome() {
    const char* xdg = std::getenv("XDG_CONFIG_HOME");
    if (xdg && *xdg) return xdg;
    const char* home = std::getenv("HOME");
    if (home && *home) return std::string(home) + "/.config";
    return ".";
}

} // namespace

std::string serializeConfigToJson(const AppConfig& cfg) {
    std::ostringstream oss;
    oss.imbue(std::locale::classic());
    oss << std::fixed << std::setprecision(4);
    oss << "{\n";
    oss << "  \"breed\": " << jsonEscape(breedToId(cfg.breed)) << ",\n";
    oss << "  \"scale\": " << clampScale(cfg.scale) << ",\n";
    oss << "  \"opacity\": " << clampOpacity(cfg.opacity) << ",\n";
    oss << "  \"eyeScale\": " << clampDouble(cfg.eyeScale, 0.75, 1.65) << ",\n";
    oss << "  \"windowX\": " << cfg.windowX << ",\n";
    oss << "  \"windowY\": " << cfg.windowY << ",\n";
    oss << "  \"hasSavedPosition\": " << (cfg.hasSavedPosition ? "true" : "false") << ",\n";
    oss << "  \"clickThrough\": " << (cfg.clickThrough ? "true" : "false") << ",\n";
    oss << "  \"alwaysOnTop\": " << (cfg.alwaysOnTop ? "true" : "false") << ",\n";
    oss << "  \"showBubbles\": " << (cfg.showBubbles ? "true" : "false") << ",\n";
    oss << "  \"mouseClickBubbles\": " << (cfg.mouseClickBubbles ? "true" : "false") << ",\n";
    oss << "  \"soundEnabled\": " << (cfg.soundEnabled ? "true" : "false") << ",\n";
    oss << "  \"soundProfile\": " << jsonEscape(cfg.soundProfile) << ",\n";
    oss << "  \"soundVolume\": " << clampDouble(cfg.soundVolume, 0.0, 1.0) << ",\n";
    oss << "  \"showPeripherals\": " << (cfg.showPeripherals ? "true" : "false") << ",\n";
    oss << "  \"idleAutoPant\": " << (cfg.idleAutoPant ? "true" : "false") << ",\n";
    oss << "  \"autoHeadphonesOnMusic\": " << (cfg.autoHeadphonesOnMusic ? "true" : "false") << ",\n";
    oss << "  \"hidden\": " << (cfg.hidden ? "true" : "false") << ",\n";
    oss << "  \"obsGreenScreen\": " << (cfg.obsGreenScreen ? "true" : "false") << ",\n";
    oss << "  \"greenScreen\": " << (cfg.greenScreen ? "true" : "false") << ",\n";
    oss << "  \"horizontalFlip\": " << (cfg.horizontalFlip ? "true" : "false") << ",\n";
    oss << "  \"stickerOutline\": " << (cfg.stickerOutline ? "true" : "false") << ",\n";
    oss << "  \"enableHeadPat\": " << (cfg.enableHeadPat ? "true" : "false") << ",\n";
    oss << "  \"enableLiftReaction\": " << (cfg.enableLiftReaction ? "true" : "false") << ",\n";
    oss << "  \"enableIdleNap\": " << (cfg.enableIdleNap ? "true" : "false") << ",\n";
    oss << "  \"enableFastTypingMood\": " << (cfg.enableFastTypingMood ? "true" : "false") << ",\n";
    oss << "  \"launchAtLogin\": " << (cfg.launchAtLogin ? "true" : "false") << ",\n";
    oss << "  \"rgbMode\": " << jsonEscape(cfg.rgbMode) << ",\n";
    oss << "  \"kbTheme\": " << jsonEscape(cfg.kbTheme) << ",\n";
    oss << "  \"accessory\": " << jsonEscape(cfg.accessory) << ",\n";
    oss << "  \"language\": " << jsonEscape(normalizeLanguage(cfg.language)) << ",\n";
    oss << "  \"customSkinPath\": " << jsonEscape(cfg.customSkinPath) << "\n";
    oss << "}\n";
    return oss.str();
}

AppConfig deserializeConfigFromJson(const std::string& jsonText) {
    AppConfig cfg;
    std::unordered_map<std::string, std::string> kv;
    MiniJsonParser parser(jsonText);
    if (!parser.parseObject(kv)) return cfg;

    auto readStr = [&](const char* key, std::string& target) {
        auto it = kv.find(key);
        if (it != kv.end()) {
            std::string unquoted;
            if (MiniJsonParser::unquoteString(it->second, unquoted)) {
                target = unquoted;
            }
        }
    };

    std::string breedStr;
    readStr("breed", breedStr);
    if (!breedStr.empty()) cfg.breed = breedFromId(breedStr);

    if (auto it = kv.find("scale"); it != kv.end()) cfg.scale = clampScale(parseDouble(it->second, cfg.scale));
    if (auto it = kv.find("opacity"); it != kv.end()) cfg.opacity = clampOpacity(parseDouble(it->second, cfg.opacity));
    if (auto it = kv.find("eyeScale"); it != kv.end()) cfg.eyeScale = clampDouble(parseDouble(it->second, cfg.eyeScale), 0.75, 1.65);
    if (auto it = kv.find("windowX"); it != kv.end()) cfg.windowX = parseInt(it->second, cfg.windowX);
    if (auto it = kv.find("windowY"); it != kv.end()) cfg.windowY = parseInt(it->second, cfg.windowY);
    if (auto it = kv.find("hasSavedPosition"); it != kv.end()) cfg.hasSavedPosition = parseBool(it->second, cfg.hasSavedPosition);
    if (auto it = kv.find("clickThrough"); it != kv.end()) cfg.clickThrough = parseBool(it->second, cfg.clickThrough);
    if (auto it = kv.find("alwaysOnTop"); it != kv.end()) cfg.alwaysOnTop = parseBool(it->second, cfg.alwaysOnTop);
    if (auto it = kv.find("showBubbles"); it != kv.end()) cfg.showBubbles = parseBool(it->second, cfg.showBubbles);
    if (auto it = kv.find("mouseClickBubbles"); it != kv.end()) cfg.mouseClickBubbles = parseBool(it->second, cfg.mouseClickBubbles);
    if (auto it = kv.find("soundEnabled"); it != kv.end()) cfg.soundEnabled = parseBool(it->second, cfg.soundEnabled);
    readStr("soundProfile", cfg.soundProfile);
    if (auto it = kv.find("soundVolume"); it != kv.end()) cfg.soundVolume = clampDouble(parseDouble(it->second, cfg.soundVolume), 0.0, 1.0);
    if (auto it = kv.find("showPeripherals"); it != kv.end()) cfg.showPeripherals = parseBool(it->second, cfg.showPeripherals);
    if (auto it = kv.find("idleAutoPant"); it != kv.end()) cfg.idleAutoPant = parseBool(it->second, cfg.idleAutoPant);
    if (auto it = kv.find("autoHeadphonesOnMusic"); it != kv.end()) cfg.autoHeadphonesOnMusic = parseBool(it->second, cfg.autoHeadphonesOnMusic);
    if (auto it = kv.find("hidden"); it != kv.end()) cfg.hidden = parseBool(it->second, cfg.hidden);
    if (auto it = kv.find("obsGreenScreen"); it != kv.end()) cfg.obsGreenScreen = parseBool(it->second, cfg.obsGreenScreen);
    if (auto it = kv.find("greenScreen"); it != kv.end()) cfg.greenScreen = parseBool(it->second, cfg.greenScreen);
    if (auto it = kv.find("horizontalFlip"); it != kv.end()) cfg.horizontalFlip = parseBool(it->second, cfg.horizontalFlip);
    if (auto it = kv.find("stickerOutline"); it != kv.end()) cfg.stickerOutline = parseBool(it->second, cfg.stickerOutline);
    if (auto it = kv.find("enableHeadPat"); it != kv.end()) cfg.enableHeadPat = parseBool(it->second, cfg.enableHeadPat);
    if (auto it = kv.find("enableLiftReaction"); it != kv.end()) cfg.enableLiftReaction = parseBool(it->second, cfg.enableLiftReaction);
    if (auto it = kv.find("enableIdleNap"); it != kv.end()) cfg.enableIdleNap = parseBool(it->second, cfg.enableIdleNap);
    if (auto it = kv.find("enableFastTypingMood"); it != kv.end()) cfg.enableFastTypingMood = parseBool(it->second, cfg.enableFastTypingMood);
    if (auto it = kv.find("launchAtLogin"); it != kv.end()) cfg.launchAtLogin = parseBool(it->second, cfg.launchAtLogin);
    if (auto it = kv.find("rgbEnabled"); it != kv.end()) cfg.rgbMode = parseBool(it->second, false) ? "breathing" : "off";
    readStr("rgbMode", cfg.rgbMode);
    if (cfg.rgbMode != "off" && cfg.rgbMode != "breathing" && cfg.rgbMode != "rainbow") {
        cfg.rgbMode = "off";
    }
    readStr("keyboardTheme", cfg.kbTheme);
    readStr("kbTheme", cfg.kbTheme);
    readStr("accessory", cfg.accessory);
    std::string langStr;
    readStr("language", langStr);
    if (!langStr.empty()) cfg.language = normalizeLanguage(langStr);
    readStr("customSkinPath", cfg.customSkinPath);
    return cfg;
}

std::vector<std::string> buildRendererSearchCandidates(const std::string& exePath,
                                                       const std::string& envOverride) {
    namespace fs = std::filesystem;
    std::vector<std::string> out;
    if (!envOverride.empty()) {
        out.push_back(envOverride);
    }
    const fs::path exeDir = fs::path(exePath).parent_path();
    out.push_back((exeDir / "renderer").lexically_normal().string());
    out.push_back((exeDir / ".." / "share" / "potepup" / "renderer").lexically_normal().string());
    out.push_back("/opt/apps/com.chanke.potepup/files/share/potepup/renderer");
    out.push_back("/usr/share/potepup/renderer");
    out.push_back((exeDir / "app" / "renderer").lexically_normal().string());
    out.push_back((exeDir.parent_path() / "app" / "renderer").lexically_normal().string());
    out.push_back((exeDir.parent_path().parent_path() / "app" / "renderer").lexically_normal().string());
    out.push_back((exeDir.parent_path().parent_path().parent_path() / "app" / "renderer").lexically_normal().string());
    return out;
}

std::vector<std::string> buildWorkshopSearchCandidates(const std::string& exePath,
                                                       const std::string& envOverride) {
    namespace fs = std::filesystem;
    std::vector<std::string> out;
    if (!envOverride.empty()) {
        out.push_back(envOverride);
    }
    const fs::path exeDir = fs::path(exePath).parent_path();
    out.push_back((exeDir / "workshop").lexically_normal().string());
    out.push_back((exeDir / ".." / "share" / "potepup" / "workshop").lexically_normal().string());
    out.push_back("/opt/apps/com.chanke.potepup/files/share/potepup/workshop");
    out.push_back("/usr/share/potepup/workshop");
    out.push_back((exeDir.parent_path() / "workshop").lexically_normal().string());
    out.push_back((exeDir.parent_path().parent_path() / "workshop").lexically_normal().string());
    out.push_back((exeDir.parent_path().parent_path().parent_path() / "workshop").lexically_normal().string());
    return out;
}

std::string locateRendererDirectory(const std::string& exePath) {
    namespace fs = std::filesystem;
    const char* envDir = std::getenv("POTEPUP_RENDERER_DIR");
    const auto candidates = buildRendererSearchCandidates(exePath, envDir ? std::string(envDir) : "");
    for (const auto& dirStr : candidates) {
        const fs::path dir(dirStr);
        std::error_code ec;
        if (fs::is_regular_file(dir / "index.html", ec)) {
            return fs::weakly_canonical(dir, ec).string();
        }
    }
    return "/usr/share/potepup/renderer";
}

std::string locateWorkshopIndexHtml(const std::string& exePath) {
    namespace fs = std::filesystem;
    const char* envDir = std::getenv("POTEPUP_WORKSHOP_DIR");
    const auto candidates = buildWorkshopSearchCandidates(exePath, envDir ? std::string(envDir) : "");
    for (const auto& dirStr : candidates) {
        const fs::path idx = fs::path(dirStr) / "index.html";
        std::error_code ec;
        if (fs::is_regular_file(idx, ec)) {
            return fs::weakly_canonical(idx, ec).string();
        }
    }
    return "";
}

std::string defaultConfigFilePath() {
    return (std::filesystem::path(xdgConfigHome()) / "potepup" / "config.json").string();
}

std::string defaultAutostartDesktopPath() {
    return (std::filesystem::path(xdgConfigHome()) / "autostart" / "potepup.desktop").string();
}

std::string generateAutostartDesktopEntry(const std::string& execPath) {
    std::ostringstream oss;
    oss << "[Desktop Entry]\n"
        << "Type=Application\n"
        << "Version=1.0\n"
        << "Name=PotePup\n"
        << "Comment=PotePup original desktop dog companion\n"
        << "Exec=" << execPath << "\n"
        << "Icon=potepup\n"
        << "Terminal=false\n"
        << "Categories=Utility;Amusement;\n"
        << "X-GNOME-Autostart-enabled=true\n";
    return oss.str();
}

AppConfig loadConfigFromFile(const std::string& path) {
    std::ifstream ifs(path, std::ios::binary);
    if (!ifs.is_open()) return AppConfig{};
    std::ostringstream oss;
    oss << ifs.rdbuf();
    return deserializeConfigFromJson(oss.str());
}

bool saveConfigToFile(const std::string& path, const AppConfig& cfg) {
    try {
        const std::filesystem::path filePath(path);
        if (filePath.has_parent_path()) {
            std::filesystem::create_directories(filePath.parent_path());
        }
        const std::filesystem::path tmpPath(path + ".tmp");
        {
            std::ofstream ofs(tmpPath, std::ios::binary | std::ios::trunc);
            if (!ofs.is_open()) return false;
            const std::string json = serializeConfigToJson(cfg);
            ofs.write(json.data(), static_cast<std::streamsize>(json.size()));
            ofs.flush();
            if (!ofs.good()) return false;
        }
        std::filesystem::rename(tmpPath, filePath);
        return true;
    } catch (...) {
        return false;
    }
}

bool setXdgAutostartEnabled(bool enabled, const std::string& execPath) {
    try {
        const std::filesystem::path desktopPath(defaultAutostartDesktopPath());
        if (!enabled) {
            std::error_code ec;
            std::filesystem::remove(desktopPath, ec);
            return true;
        }
        if (desktopPath.has_parent_path()) {
            std::filesystem::create_directories(desktopPath.parent_path());
        }
        std::ofstream ofs(desktopPath, std::ios::binary | std::ios::trunc);
        if (!ofs.is_open()) return false;
        ofs << generateAutostartDesktopEntry(execPath);
        return ofs.good();
    } catch (...) {
        return false;
    }
}

bool isXdgAutostartEnabled() {
    std::error_code ec;
    return std::filesystem::is_regular_file(defaultAutostartDesktopPath(), ec);
}

} // namespace potepup::linux_host
