import Foundation

/// User-selected interface language persisted in `UserDefaults` under `AppLanguage.defaultsKey`.
public enum AppLanguage: String, CaseIterable, Codable, Equatable, Hashable, Sendable {
    case system = "system"
    case zhHans = "zh-Hans"
    case en = "en"
    case ru = "ru"

    public static let defaultsKey = "PotePup.Language"

    /// Resolves `.system` against `preferredLanguages` (defaults to `Locale.preferredLanguages`).
    public func resolved(preferredLanguages: [String] = Locale.preferredLanguages) -> ResolvedLanguage {
        switch self {
        case .zhHans: return .zhHans
        case .en: return .en
        case .ru: return .ru
        case .system:
            return Self.detectSystemLanguage(from: preferredLanguages)
        }
    }

    /// Detects the best supported language from an ordered BCP-47 language list.
    public static func detectSystemLanguage(from preferredLanguages: [String]) -> ResolvedLanguage {
        for raw in preferredLanguages {
            let lower = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            if lower.hasPrefix("zh") {
                return .zhHans
            }
            if lower.hasPrefix("ru") {
                return .ru
            }
            if lower.hasPrefix("en") {
                return .en
            }
        }
        return .en
    }
}

/// Concrete localized language backed by full string tables.
public enum ResolvedLanguage: String, CaseIterable, Codable, Equatable, Hashable, Sendable {
    case zhHans = "zh-Hans"
    case en = "en"
    case ru = "ru"
}

/// Complete, semantically grouped localization keys for all PotePup macOS UI surfaces:
/// menu bar, right-click menu, 3-tab Preferences window, About window, Updater dialogs,
/// Input Monitoring permission guides, OBS/Fullscreen notices, and Diagnostics export.
public enum L10nKey: String, CaseIterable, Equatable, Hashable, Sendable {
    // MARK: App & Common
    case appName = "app.name"
    case commonOk = "common.ok"
    case commonCancel = "common.cancel"
    case commonClose = "common.close"
    case commonEnabled = "common.enabled"
    case commonDisabled = "common.disabled"
    case commonReset = "common.reset"

    // MARK: Breeds
    case breedGolden = "breed.golden"
    case breedSamoyed = "breed.samoyed"
    case breedHusky = "breed.husky"
    case breedMalamute = "breed.malamute"
    case breedJackRussell = "breed.jackRussell"
    case breedShepherd = "breed.shepherd"
    case breedTraitGolden = "breed.trait.golden"
    case breedTraitSamoyed = "breed.trait.samoyed"
    case breedTraitHusky = "breed.trait.husky"
    case breedTraitMalamute = "breed.trait.malamute"
    case breedTraitJackRussell = "breed.trait.jackRussell"
    case breedTraitShepherd = "breed.trait.shepherd"

    // MARK: Language Picker
    case languageSystem = "language.system"
    case languageZhHans = "language.zhHans"
    case languageEn = "language.en"
    case languageRu = "language.ru"

    // MARK: Menu Bar & Context Menu
    case menuThrowFrisbee = "menu.throwFrisbee"
    case menuThrowFrisbeeMidair = "menu.throwFrisbeeMidair"
    case menuHidePet = "menu.hidePet"
    case menuShowPet = "menu.showPet"
    case menuPetHiddenBadge = "menu.petHiddenBadge"
    case menuBreedSubmenu = "menu.breedSubmenu"
    case menuSizeSubmenu = "menu.sizeSubmenu"
    case menuResetPosition = "menu.resetPosition"
    case menuShowBubbles = "menu.showBubbles"
    case menuShowMouseBubbles = "menu.showMouseBubbles"
    case menuShowPeripherals = "menu.showPeripherals"
    case menuAutoHeadphones = "menu.autoHeadphones"
    case menuClickThrough = "menu.clickThrough"
    case menuAutoHideFullscreen = "menu.autoHideFullscreen"
    case menuLaunchAtLogin = "menu.launchAtLogin"
    case menuObsSubmenu = "menu.obsSubmenu"
    case menuObsOff = "menu.obsOff"
    case menuObsTransparent = "menu.obsTransparent"
    case menuObsGreenScreen = "menu.obsGreenScreen"
    case menuObsHideDesktop = "menu.obsHideDesktop"
    case menuLanguageSubmenu = "menu.languageSubmenu"
    case menuStatsSummary = "menu.statsSummary"
    case menuPreferences = "menu.preferences"
    case menuCheckUpdates = "menu.checkUpdates"
    case menuWhatsNew = "menu.whatsNew"
    case menuOpenInputMonitoring = "menu.openInputMonitoring"
    case menuRestartForInputMonitoring = "menu.restartForInputMonitoring"
    case menuCopyDiagnostics = "menu.copyDiagnostics"
    case menuAbout = "menu.about"
    case menuRelaunch = "menu.relaunch"
    case menuQuit = "menu.quit"

    // MARK: Preferences Window (3 Tabs: Appearance / Interaction / System)
    case prefsWindowTitle = "prefs.windowTitle"
    case prefsTabAppearance = "prefs.tab.appearance"
    case prefsTabInteraction = "prefs.tab.interaction"
    case prefsTabSystem = "prefs.tab.system"

    // Tab 1: Appearance
    case prefsBreedLabel = "prefs.appearance.breed"
    case prefsSizeLabel = "prefs.appearance.size"
    case prefsKbThemeLabel = "prefs.appearance.kbTheme"
    case prefsRgbModeLabel = "prefs.appearance.rgbMode"
    case prefsAccessoryLabel = "prefs.appearance.accessory"
    case prefsShowPeripherals = "prefs.appearance.showPeripherals"
    case prefsFlipHorizontal = "prefs.appearance.flipHorizontal"
    case prefsWhiteOutline = "prefs.appearance.whiteOutline"
    case prefsObsSection = "prefs.appearance.obsSection"
    case prefsObsModeLabel = "prefs.appearance.obsMode"
    case prefsObsHideDesktop = "prefs.appearance.obsHideDesktop"
    case prefsObsHideDesktopHint = "prefs.appearance.obsHideDesktopHint"

    // Customization values
    case kbThemeCream = "kbTheme.cream"
    case kbThemeEspresso = "kbTheme.espresso"
    case kbThemeSakura = "kbTheme.sakura"
    case kbThemeMint = "kbTheme.mint"
    case rgbOff = "rgb.off"
    case rgbBreathing = "rgb.breathing"
    case rgbRainbow = "rgb.rainbow"
    case accNone = "acc.none"
    case accSunglasses = "acc.sunglasses"
    case accBowtie = "acc.bowtie"
    case accCollar = "acc.collar"
    case soundOff = "sound.off"
    case soundSoft = "sound.soft"
    case soundRed = "sound.red"
    case soundBrown = "sound.brown"
    case soundBlue = "sound.blue"

    // Tab 2: Interaction
    case prefsBubblesSection = "prefs.interaction.bubblesSection"
    case prefsShowKeyBubbles = "prefs.interaction.showKeyBubbles"
    case prefsDynamicKeyLayout = "prefs.interaction.dynamicKeyLayout"
    case prefsShowMouseBubbles = "prefs.interaction.showMouseBubbles"
    case prefsBehaviorSection = "prefs.interaction.behaviorSection"
    case prefsIdleAutoPant = "prefs.interaction.idleAutoPant"
    case prefsAutoHeadphones = "prefs.interaction.autoHeadphones"
    case prefsAutoHeadphonesHint = "prefs.interaction.autoHeadphonesHint"
    case prefsKeySound = "prefs.interaction.keySound"
    case prefsSoundProfileLabel = "prefs.interaction.soundProfile"
    case prefsSoundVolumeLabel = "prefs.interaction.soundVolume"
    case prefsHeadPetting = "prefs.interaction.headPetting"
    case prefsLiftReaction = "prefs.interaction.liftReaction"
    case prefsIdleNap = "prefs.interaction.idleNap"
    case prefsFastTypingMood = "prefs.interaction.fastTypingMood"
    case prefsStatsSection = "prefs.interaction.statsSection"
    case prefsStatsTodayKeys = "prefs.interaction.statsTodayKeys"
    case prefsStatsCurrentKpm = "prefs.interaction.statsCurrentKpm"
    case prefsStatsPeakKpm = "prefs.interaction.statsPeakKpm"
    case prefsStatsTodayPets = "prefs.interaction.statsTodayPets"
    case prefsStatsResetToday = "prefs.interaction.statsResetToday"

    // Tab 3: System
    case prefsWindowSection = "prefs.system.windowSection"
    case prefsClickThrough = "prefs.system.clickThrough"
    case prefsClickThroughHint = "prefs.system.clickThroughHint"
    case prefsAutoHideFullscreen = "prefs.system.autoHideFullscreen"
    case prefsAutoHideFullscreenHint = "prefs.system.autoHideFullscreenHint"
    case prefsHidePet = "prefs.system.hidePet"
    case prefsLaunchAtLogin = "prefs.system.launchAtLogin"
    case prefsLanguageLabel = "prefs.system.language"
    case prefsPermissionLabel = "prefs.system.permission"
    case prefsUpdatesSection = "prefs.system.updatesSection"
    case prefsAutoCheckUpdates = "prefs.system.autoCheckUpdates"
    case prefsCheckUpdatesNow = "prefs.system.checkUpdatesNow"
    case prefsWhatsNew = "prefs.system.whatsNew"
    case prefsDiagnosticsSection = "prefs.system.diagnosticsSection"
    case prefsCopyDiagnostics = "prefs.system.copyDiagnostics"

    // MARK: Visibility & Fullscreen Notices
    case noticeStillInFullscreenTitle = "notice.stillInFullscreen.title"
    case noticeStillInFullscreenBody = "notice.stillInFullscreen.body"

    // MARK: Permission Status & Guides
    case permStatusReady = "perm.status.ready"
    case permStatusAccessibilityFallback = "perm.status.accessibilityFallback"
    case permStatusNeedsPermission = "perm.status.needsPermission"
    case permStatusNeedsRestart = "perm.status.needsRestart"
    case permActionOpenSettings = "perm.action.openSettings"
    case permActionRelaunch = "perm.action.relaunch"
    case permGuideTitle = "perm.guide.title"
    case permGuideBody = "perm.guide.body"
    case permGuideLater = "perm.guide.later"
    case permRelaunchTitle = "perm.relaunch.title"
    case permRelaunchBody = "perm.relaunch.body"

    // MARK: Updates
    case updateChecking = "update.checking"
    case updateUpToDateTitle = "update.upToDate.title"
    case updateUpToDateBody = "update.upToDate.body"
    case updateAvailableTitle = "update.available.title"
    case updateAvailableBody = "update.available.body"
    case updateInstallNow = "update.installNow"
    case updateOpenReleasePage = "update.openReleasePage"
    case updateLater = "update.later"
    case updateDownloading = "update.downloading"
    case updateVerifying = "update.verifying"
    case updateFailedTitle = "update.failed.title"
    case updateFailedBody = "update.failed.body"
    case updateWhatsNewTitle = "update.whatsNew.title"

    // MARK: About Window
    case aboutWindowTitle = "about.windowTitle"
    case aboutVersionFormat = "about.versionFormat"
    case aboutDescription = "about.description"
    case aboutShortcuts = "about.shortcuts"
    case aboutPrivacyNote = "about.privacyNote"
    case aboutCopyDiagnostics = "about.copyDiagnostics"
    case aboutCheckUpdates = "about.checkUpdates"

    // MARK: Diagnostics
    case diagHeader = "diag.header"
    case diagVersion = "diag.version"
    case diagArchitecture = "diag.architecture"
    case diagMacOS = "diag.macOS"
    case diagBundlePath = "diag.bundlePath"
    case diagPermission = "diag.permission"
    case diagBreed = "diag.breed"
    case diagScale = "diag.scale"
    case diagObsMode = "diag.obsMode"
    case diagAutoHideFullscreen = "diag.autoHideFullscreen"
    case diagScreens = "diag.screens"
    case diagTodayStats = "diag.todayStats"
    case diagCopiedTitle = "diag.copied.title"
    case diagCopiedBody = "diag.copied.body"

    // MARK: Mouse Click Bubble Badges
    case mouseLeft = "mouse.left"
    case mouseRight = "mouse.right"
    case mouseMiddle = "mouse.middle"

    // MARK: Custom Skins & Skin Workshop
    case menuImportCustomPack = "menu.importCustomPack"
    case menuOpenWorkshop = "menu.openWorkshop"
    case menuThrowFrisbeeUnsupported = "menu.throwFrisbeeUnsupported"
    case prefsCustomPackLabel = "prefs.appearance.customPackLabel"
    case prefsImportPack = "prefs.appearance.importPack"
    case prefsDeleteCustom = "prefs.appearance.deleteCustom"
    case prefsOpenWorkshop = "prefs.appearance.openWorkshop"
    case prefsDropPackHint = "prefs.appearance.dropPackHint"
    case importPanelTitle = "customPack.importPanelTitle"
    case importPanelPrompt = "customPack.importPanelPrompt"
    case importSuccessTitle = "customPack.importSuccessTitle"
    case importSuccessSkinBody = "customPack.importSuccessSkinBody"
    case importSuccessKbBody = "customPack.importSuccessKbBody"
    case importFailedTitle = "customPack.importFailedTitle"
    case deleteCustomConfirmTitle = "customPack.deleteConfirmTitle"
    case deleteCustomConfirmBody = "customPack.deleteConfirmBody"
    case deleteCustomConfirmAction = "customPack.deleteConfirmAction"
    case workshopNotFoundTitle = "customPack.workshopNotFoundTitle"
    case workshopNotFoundBody = "customPack.workshopNotFoundBody"
}

/// Centralized, thread-safe trilingual localization manager (`zh-Hans` / `en` / `ru`).
public final class LocalizationManager {
    public static let shared = LocalizationManager()
    public static let didChangeLanguageNotification = Notification.Name("PotePup.DidChangeLanguage")

    private let defaults: UserDefaults
    private let lock = NSLock()
    private var preferredLanguagesProvider: () -> [String]
    private var cachedLanguage: AppLanguage

    public init(
        defaults: UserDefaults = .standard,
        preferredLanguagesProvider: @escaping () -> [String] = { Locale.preferredLanguages }
    ) {
        self.defaults = defaults
        self.preferredLanguagesProvider = preferredLanguagesProvider
        if let raw = defaults.string(forKey: AppLanguage.defaultsKey),
           let parsed = AppLanguage(rawValue: raw) {
            self.cachedLanguage = parsed
        } else {
            self.cachedLanguage = .system
        }
    }

    public var language: AppLanguage {
        get {
            lock.lock()
            defer { lock.unlock() }
            return cachedLanguage
        }
        set {
            let changed: Bool
            lock.lock()
            changed = (cachedLanguage != newValue)
            cachedLanguage = newValue
            lock.unlock()
            defaults.set(newValue.rawValue, forKey: AppLanguage.defaultsKey)
            if changed {
                NotificationCenter.default.post(name: Self.didChangeLanguageNotification, object: self)
            }
        }
    }

    public var resolvedLanguage: ResolvedLanguage {
        lock.lock()
        let lang = cachedLanguage
        let preferred = preferredLanguagesProvider()
        lock.unlock()
        return lang.resolved(preferredLanguages: preferred)
    }

    public func string(_ key: L10nKey) -> String {
        Self.string(key, language: resolvedLanguage)
    }

    public func format(_ key: L10nKey, _ arguments: CVarArg...) -> String {
        let template = string(key)
        return String(format: template, arguments: arguments)
    }

    public func breedName(_ breed: Breed) -> String {
        Self.breedName(breed, language: resolvedLanguage)
    }

    public func breedTrait(_ breed: Breed) -> String {
        Self.breedTrait(breed, language: resolvedLanguage)
    }

    // MARK: - Static Lookups

    public static func string(_ key: L10nKey, language: ResolvedLanguage) -> String {
        let table = table(for: language)
        if let value = table[key], !value.isEmpty {
            return value
        }
        return enTable[key] ?? zhHansTable[key] ?? key.rawValue
    }

    public static func breedName(_ breed: Breed, language: ResolvedLanguage) -> String {
        switch breed {
        case .golden: return string(.breedGolden, language: language)
        case .samoyed: return string(.breedSamoyed, language: language)
        case .husky: return string(.breedHusky, language: language)
        case .malamute: return string(.breedMalamute, language: language)
        case .jackRussell: return string(.breedJackRussell, language: language)
        case .shepherd: return string(.breedShepherd, language: language)
        }
    }

    public static func breedTrait(_ breed: Breed, language: ResolvedLanguage) -> String {
        switch breed {
        case .golden: return string(.breedTraitGolden, language: language)
        case .samoyed: return string(.breedTraitSamoyed, language: language)
        case .husky: return string(.breedTraitHusky, language: language)
        case .malamute: return string(.breedTraitMalamute, language: language)
        case .jackRussell: return string(.breedTraitJackRussell, language: language)
        case .shepherd: return string(.breedTraitShepherd, language: language)
        }
    }

    public static func table(for language: ResolvedLanguage) -> [L10nKey: String] {
        switch language {
        case .zhHans: return zhHansTable
        case .en: return enTable
        case .ru: return ruTable
        }
    }

    /// Validates that all three language tables cover 100% of `L10nKey.allCases` with identical key sets
    /// and zero empty or whitespace-only values. Returns a list of diagnostic issues (empty == valid).
    public static func validateTables() -> [String] {
        var issues: [String] = []
        let expectedKeys = Set(L10nKey.allCases)
        for lang in ResolvedLanguage.allCases {
            let dict = table(for: lang)
            let actualKeys = Set(dict.keys)
            let missing = expectedKeys.subtracting(actualKeys)
            for key in missing.sorted(by: { $0.rawValue < $1.rawValue }) {
                issues.append("[\(lang.rawValue)] missing key: \(key.rawValue)")
            }
            let extra = actualKeys.subtracting(expectedKeys)
            for key in extra.sorted(by: { $0.rawValue < $1.rawValue }) {
                issues.append("[\(lang.rawValue)] unexpected key: \(key.rawValue)")
            }
            for (key, value) in dict {
                if value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    issues.append("[\(lang.rawValue)] empty value for key: \(key.rawValue)")
                }
            }
        }
        return issues
    }

    // MARK: - Complete Trilingual Dictionaries

    public static let zhHansTable: [L10nKey: String] = [
        // App & Common
        .appName: "PotePup",
        .commonOk: "好",
        .commonCancel: "取消",
        .commonClose: "关闭",
        .commonEnabled: "已开启",
        .commonDisabled: "已关闭",
        .commonReset: "重置",

        // Breeds
        .breedGolden: "金毛",
        .breedSamoyed: "萨摩耶",
        .breedHusky: "哈士奇",
        .breedMalamute: "阿拉斯加",
        .breedJackRussell: "杰克罗素梗",
        .breedShepherd: "德牧",
        .breedTraitGolden: "暖心垂耳 · 温柔治愈",
        .breedTraitSamoyed: "蓬松云团 · 微笑天使",
        .breedTraitHusky: "三火立耳 · 机灵俏皮",
        .breedTraitMalamute: "桃心面具 · 憨厚大熊",
        .breedTraitJackRussell: "白棕折耳 · 机敏元气",
        .breedTraitShepherd: "铁包金立耳 · 忠诚敏锐",

        // Language Picker
        .languageSystem: "跟随系统",
        .languageZhHans: "简体中文",
        .languageEn: "English",
        .languageRu: "Русский",

        // Menu Bar & Context Menu
        .menuThrowFrisbee: "扔飞盘 🥏",
        .menuThrowFrisbeeMidair: "扔飞盘（半空飞扑接盘）",
        .menuHidePet: "隐藏桌宠",
        .menuShowPet: "显示桌宠",
        .menuPetHiddenBadge: "已隐藏",
        .menuBreedSubmenu: "犬种（%@）",
        .menuSizeSubmenu: "大小（%d%%）",
        .menuResetPosition: "重置位置",
        .menuShowBubbles: "显示按键气泡",
        .menuShowMouseBubbles: "显示鼠标点击气泡",
        .menuShowPeripherals: "显示键盘与鼠标",
        .menuAutoHeadphones: "听歌自动戴耳机",
        .menuClickThrough: "锁定鼠标穿透",
        .menuAutoHideFullscreen: "全屏应用时自动隐藏",
        .menuLaunchAtLogin: "开机自动启动",
        .menuObsSubmenu: "OBS 直播捕获",
        .menuObsOff: "关闭（常规透明浮窗）",
        .menuObsTransparent: "透明窗口捕获",
        .menuObsGreenScreen: "绿幕模式（#00FF00）",
        .menuObsHideDesktop: "桌面隐藏（仅 OBS 后台捕获）",
        .menuLanguageSubmenu: "语言 / Language",
        .menuStatsSummary: "今日 %d 键 · %d KPM · 摸头 %d 次",
        .menuPreferences: "设置…",
        .menuCheckUpdates: "检查更新…",
        .menuWhatsNew: "更新内容…",
        .menuOpenInputMonitoring: "开启输入监控权限…",
        .menuRestartForInputMonitoring: "已授权 · 重启 PotePup 以启用输入监控",
        .menuCopyDiagnostics: "复制诊断信息",
        .menuAbout: "关于 PotePup",
        .menuRelaunch: "重启 PotePup",
        .menuQuit: "退出 PotePup",

        // Preferences Window
        .prefsWindowTitle: "PotePup 设置",
        .prefsTabAppearance: "外观",
        .prefsTabInteraction: "互动",
        .prefsTabSystem: "系统",

        // Tab 1: Appearance
        .prefsBreedLabel: "犬种",
        .prefsSizeLabel: "大小",
        .prefsKbThemeLabel: "键盘配色",
        .prefsRgbModeLabel: "RGB 背光",
        .prefsAccessoryLabel: "轻配饰",
        .prefsShowPeripherals: "显示机械键盘与鼠标",
        .prefsFlipHorizontal: "水平镜像翻转",
        .prefsWhiteOutline: "贴纸白色外描边",
        .prefsObsSection: "直播与录屏（OBS）",
        .prefsObsModeLabel: "OBS 捕获",
        .prefsObsHideDesktop: "桌面隐藏（仅 OBS 后台捕获）",
        .prefsObsHideDesktopHint: "将窗口收纳至桌面底层但继续渲染，方便直播时不在本机屏幕遮挡工作区",

        // Customization values
        .kbThemeCream: "暖奶油",
        .kbThemeEspresso: "胡桃黑",
        .kbThemeSakura: "樱粉奶",
        .kbThemeMint: "薄荷青",
        .rgbOff: "关闭",
        .rgbBreathing: "呼吸灯",
        .rgbRainbow: "彩虹流光",
        .accNone: "无配饰",
        .accSunglasses: "酷墨镜",
        .accBowtie: "小领结",
        .accCollar: "红项圈",
        .soundOff: "关闭",
        .soundSoft: "轻触",
        .soundRed: "红轴",
        .soundBrown: "茶轴",
        .soundBlue: "青轴",

        // Tab 2: Interaction
        .prefsBubblesSection: "按键与点击气泡",
        .prefsShowKeyBubbles: "显示按键气泡",
        .prefsDynamicKeyLayout: "按系统键盘布局动态显示字符",
        .prefsShowMouseBubbles: "显示鼠标点击气泡（左/右/中键）",
        .prefsBehaviorSection: "宠物反应与音效",
        .prefsIdleAutoPant: "空闲时自动微笑吐舌哈气",
        .prefsAutoHeadphones: "听歌自动戴耳机",
        .prefsAutoHeadphonesHint: "检测到系统持续播放音乐或视频时，自动为小狗戴上耳机",
        .prefsKeySound: "开启按键轻触音效",
        .prefsSoundProfileLabel: "机械轴音效",
        .prefsSoundVolumeLabel: "音量",
        .prefsHeadPetting: "摸头互动",
        .prefsLiftReaction: "拎起弹性反应",
        .prefsIdleNap: "闲置打瞌睡（趴睡）",
        .prefsFastTypingMood: "快打兴奋情绪",
        .prefsStatsSection: "今日互动统计（纯本地）",
        .prefsStatsTodayKeys: "今日击键",
        .prefsStatsCurrentKpm: "实时手速（KPM）",
        .prefsStatsPeakKpm: "今日峰值（KPM）",
        .prefsStatsTodayPets: "今日摸头",
        .prefsStatsResetToday: "清零统计",

        // Tab 3: System
        .prefsWindowSection: "窗口与行为",
        .prefsClickThrough: "锁定鼠标穿透",
        .prefsClickThroughHint: "开启后不遮挡下方窗口，按住 Option (⌥) 键可临时拖动小狗",
        .prefsAutoHideFullscreen: "全屏应用时自动隐藏",
        .prefsAutoHideFullscreenHint: "小狗所在屏幕有全屏视频、游戏或演示文稿时自动隐藏，退出全屏后恢复",
        .prefsHidePet: "暂时隐藏桌宠",
        .prefsLaunchAtLogin: "开机自动启动",
        .prefsLanguageLabel: "界面语言",
        .prefsPermissionLabel: "输入权限",
        .prefsUpdatesSection: "软件更新",
        .prefsAutoCheckUpdates: "启动时自动检查更新",
        .prefsCheckUpdatesNow: "检查更新…",
        .prefsWhatsNew: "更新内容…",
        .prefsDiagnosticsSection: "排障与诊断",
        .prefsCopyDiagnostics: "复制诊断信息",

        // Visibility & Fullscreen Notices
        .noticeStillInFullscreenTitle: "已取消手动隐藏",
        .noticeStillInFullscreenBody: "当前屏幕正运行全屏应用，退出全屏后 PotePup 会自动恢复显示。",

        // Permission Status & Guides
        .permStatusReady: "输入监控已就绪",
        .permStatusAccessibilityFallback: "仅辅助功能（建议改开输入监控）",
        .permStatusNeedsPermission: "未授权（需输入监控）",
        .permStatusNeedsRestart: "已授权，重启 PotePup 生效",
        .permActionOpenSettings: "前往系统设置",
        .permActionRelaunch: "重启 PotePup",
        .permGuideTitle: "开启「输入监控」以唤醒小狗实时反应",
        .permGuideBody: "PotePup 只需这 1 项「输入监控」权限，即可在任意应用和中文输入法下实时同步敲击与鼠标动作。所有输入仅在本地内存处理，绝不记录或上传。",
        .permGuideLater: "稍后再说",
        .permRelaunchTitle: "重启 PotePup 以使输入监控生效",
        .permRelaunchBody: "macOS 显示已授予「输入监控」权限，重启应用即可立即启用完整硬件键鼠联动。",

        // Updates
        .updateChecking: "正在检查更新…",
        .updateUpToDateTitle: "已是最新版本",
        .updateUpToDateBody: "当前 PotePup v%@ 已是最新版本。",
        .updateAvailableTitle: "发现新版本 v%@",
        .updateAvailableBody: "有新的 PotePup 版本可供更新（当前 v%@）。更新将校验 SHA-256 与签名一致性以保留您的输入监控权限。",
        .updateInstallNow: "立即更新并重启",
        .updateOpenReleasePage: "查看发布页面",
        .updateLater: "以后提醒",
        .updateDownloading: "正在下载更新…",
        .updateVerifying: "正在校验文件完整性与代码签名…",
        .updateFailedTitle: "更新检查失败",
        .updateFailedBody: "暂时无法获取更新信息：%@",
        .updateWhatsNewTitle: "PotePup 已更新至 v%@",

        // About Window
        .aboutWindowTitle: "关于 PotePup",
        .aboutVersionFormat: "版本 v%@",
        .aboutDescription: "macOS 原生桌面键鼠萌犬桌宠（金毛 / 萨摩耶 / 哈士奇 / 阿拉斯加 / 杰克罗素梗 / 德牧）。所有输入仅在本地实时驱动动画，绝不记录或上传。",
        .aboutShortcuts: "⌘, 设置 · 滚轮缩放 · 按住 ⌥ 拖动穿透窗口",
        .aboutPrivacyNote: "隐私承诺：零联网遥测，零键鼠内容记录。",
        .aboutCopyDiagnostics: "复制诊断信息",
        .aboutCheckUpdates: "检查更新…",

        // Diagnostics
        .diagHeader: "PotePup 诊断信息",
        .diagVersion: "应用版本",
        .diagArchitecture: "构建架构",
        .diagMacOS: "系统版本",
        .diagBundlePath: "安装路径",
        .diagPermission: "输入权限",
        .diagBreed: "当前犬种",
        .diagScale: "当前缩放",
        .diagObsMode: "OBS 捕获模式",
        .diagAutoHideFullscreen: "全屏自动隐藏",
        .diagScreens: "显示器信息",
        .diagTodayStats: "今日统计",
        .diagCopiedTitle: "诊断信息已复制",
        .diagCopiedBody: "已将不包含任何按键内容的排障信息复制到剪贴板，可直接粘贴至 GitHub Issue。",

        // Mouse Click Bubble Badges
        .mouseLeft: "左键",
        .mouseRight: "右键",
        .mouseMiddle: "中键",

        // Custom Skins & Skin Workshop
        .menuImportCustomPack: "导入自定义皮肤…",
        .menuOpenWorkshop: "打开皮肤工坊…",
        .menuThrowFrisbeeUnsupported: "扔飞盘（当前自定义皮肤不支持）",
        .prefsCustomPackLabel: "皮肤工坊",
        .prefsImportPack: "导入皮肤包…",
        .prefsDeleteCustom: "删除当前自定义",
        .prefsOpenWorkshop: "打开皮肤工坊…",
        .prefsDropPackHint: "支持直接将 .potepup / .potepup-kb 文件拖入此窗口导入",
        .importPanelTitle: "选择自定义皮肤包或键盘主题包",
        .importPanelPrompt: "导入",
        .importSuccessTitle: "导入成功",
        .importSuccessSkinBody: "已导入自定义狗狗「%@」并立即切换。",
        .importSuccessKbBody: "已导入自定义键盘配色「%@」并立即应用。",
        .importFailedTitle: "无法导入皮肤包",
        .deleteCustomConfirmTitle: "删除自定义外观",
        .deleteCustomConfirmBody: "确定要移除「%@」吗？移除后将自动切回内置默认外观。",
        .deleteCustomConfirmAction: "删除",
        .workshopNotFoundTitle: "未找到本地皮肤工坊",
        .workshopNotFoundBody: "未在应用资源目录或仓库中找到 workshop/index.html。"
    ]

    public static let enTable: [L10nKey: String] = [
        // App & Common
        .appName: "PotePup",
        .commonOk: "OK",
        .commonCancel: "Cancel",
        .commonClose: "Close",
        .commonEnabled: "Enabled",
        .commonDisabled: "Disabled",
        .commonReset: "Reset",

        // Breeds
        .breedGolden: "Golden",
        .breedSamoyed: "Samoyed",
        .breedHusky: "Husky",
        .breedMalamute: "Malamute",
        .breedJackRussell: "Jack Russell",
        .breedShepherd: "German Shepherd",
        .breedTraitGolden: "Warm Floppy Ears · Gentle Companion",
        .breedTraitSamoyed: "Fluffy Cloud · Smiling Angel",
        .breedTraitHusky: "Pointed Ears · Playful Spirit",
        .breedTraitMalamute: "Heart Mask · Gentle Giant",
        .breedTraitJackRussell: "Folded Ears · Lively Sidekick",
        .breedTraitShepherd: "Black & Tan · Loyal Guardian",

        // Language Picker
        .languageSystem: "Follow System",
        .languageZhHans: "简体中文",
        .languageEn: "English",
        .languageRu: "Русский",

        // Menu Bar & Context Menu
        .menuThrowFrisbee: "Throw Frisbee 🥏",
        .menuThrowFrisbeeMidair: "Throw Frisbee (Midair Catch)",
        .menuHidePet: "Hide Pet",
        .menuShowPet: "Show Pet",
        .menuPetHiddenBadge: "Hidden",
        .menuBreedSubmenu: "Breed (%@)",
        .menuSizeSubmenu: "Size (%d%%)",
        .menuResetPosition: "Reset Position",
        .menuShowBubbles: "Show Key Bubbles",
        .menuShowMouseBubbles: "Show Mouse Click Bubbles",
        .menuShowPeripherals: "Show Keyboard & Mouse",
        .menuAutoHeadphones: "Auto Headphones on Music",
        .menuClickThrough: "Click-Through Lock",
        .menuAutoHideFullscreen: "Auto-Hide in Fullscreen Apps",
        .menuLaunchAtLogin: "Launch at Login",
        .menuObsSubmenu: "OBS Capture Mode",
        .menuObsOff: "Off (Standard Floating Overlay)",
        .menuObsTransparent: "Transparent Window Capture",
        .menuObsGreenScreen: "Green Screen (#00FF00)",
        .menuObsHideDesktop: "Hide on Desktop (OBS Background Only)",
        .menuLanguageSubmenu: "Language / 语言",
        .menuStatsSummary: "Today: %d keys · %d KPM · %d pets",
        .menuPreferences: "Settings…",
        .menuCheckUpdates: "Check for Updates…",
        .menuWhatsNew: "What's New…",
        .menuOpenInputMonitoring: "Enable Input Monitoring…",
        .menuRestartForInputMonitoring: "Authorized · Restart PotePup to Activate",
        .menuCopyDiagnostics: "Copy Diagnostics",
        .menuAbout: "About PotePup",
        .menuRelaunch: "Restart PotePup",
        .menuQuit: "Quit PotePup",

        // Preferences Window
        .prefsWindowTitle: "PotePup Settings",
        .prefsTabAppearance: "Appearance",
        .prefsTabInteraction: "Interaction",
        .prefsTabSystem: "System",

        // Tab 1: Appearance
        .prefsBreedLabel: "Breed",
        .prefsSizeLabel: "Size",
        .prefsKbThemeLabel: "Keyboard",
        .prefsRgbModeLabel: "RGB Glow",
        .prefsAccessoryLabel: "Accessory",
        .prefsShowPeripherals: "Show Mechanical Keyboard & Mouse",
        .prefsFlipHorizontal: "Flip Horizontally",
        .prefsWhiteOutline: "White Sticker Outline",
        .prefsObsSection: "Streaming & Recording (OBS)",
        .prefsObsModeLabel: "OBS Mode",
        .prefsObsHideDesktop: "Hide on Desktop (OBS Background Only)",
        .prefsObsHideDesktopHint: "Tucks the window behind your desktop while keeping live frames available for OBS Window Capture",

        // Customization values
        .kbThemeCream: "Warm Cream",
        .kbThemeEspresso: "Espresso",
        .kbThemeSakura: "Sakura Milk",
        .kbThemeMint: "Mint Cyan",
        .rgbOff: "Off",
        .rgbBreathing: "Breathing",
        .rgbRainbow: "Rainbow",
        .accNone: "None",
        .accSunglasses: "Sunglasses",
        .accBowtie: "Bowtie",
        .accCollar: "Red Collar",
        .soundOff: "Off",
        .soundSoft: "Soft Tap",
        .soundRed: "Red Switch",
        .soundBrown: "Brown Switch",
        .soundBlue: "Blue Switch",

        // Tab 2: Interaction
        .prefsBubblesSection: "Key & Click Bubbles",
        .prefsShowKeyBubbles: "Show Key Press Bubbles",
        .prefsDynamicKeyLayout: "Follow System Keyboard Layout",
        .prefsShowMouseBubbles: "Show Mouse Click Bubbles (LMB / RMB / MMB)",
        .prefsBehaviorSection: "Pet Reactions & Audio",
        .prefsIdleAutoPant: "Idle Happy Panting",
        .prefsAutoHeadphones: "Auto Headphones on Music",
        .prefsAutoHeadphonesHint: "Automatically puts headphones on your pup while system audio or music is playing",
        .prefsKeySound: "Soft Key Tap Sound",
        .prefsSoundProfileLabel: "Switch Audio",
        .prefsSoundVolumeLabel: "Volume",
        .prefsHeadPetting: "Head Petting",
        .prefsLiftReaction: "Lift & Drag Elasticity",
        .prefsIdleNap: "Idle Yawn & Nap",
        .prefsFastTypingMood: "Fast-Typing Excited Mood",
        .prefsStatsSection: "Today's Stats (Local Only)",
        .prefsStatsTodayKeys: "Keys Today",
        .prefsStatsCurrentKpm: "Live Speed (KPM)",
        .prefsStatsPeakKpm: "Peak Today (KPM)",
        .prefsStatsTodayPets: "Head Pets Today",
        .prefsStatsResetToday: "Reset Stats",

        // Tab 3: System
        .prefsWindowSection: "Window & Behavior",
        .prefsClickThrough: "Click-Through Lock",
        .prefsClickThroughHint: "Lets clicks pass through to windows underneath. Hold Option (⌥) to drag the pup",
        .prefsAutoHideFullscreen: "Auto-Hide in Fullscreen Apps",
        .prefsAutoHideFullscreenHint: "Automatically hides PotePup while a fullscreen video, game, or slideshow covers the pup's screen",
        .prefsHidePet: "Hide Pet Temporarily",
        .prefsLaunchAtLogin: "Launch at Login",
        .prefsLanguageLabel: "Language",
        .prefsPermissionLabel: "Input Access",
        .prefsUpdatesSection: "Software Updates",
        .prefsAutoCheckUpdates: "Check for Updates on Launch",
        .prefsCheckUpdatesNow: "Check Updates…",
        .prefsWhatsNew: "What's New…",
        .prefsDiagnosticsSection: "Troubleshooting",
        .prefsCopyDiagnostics: "Copy Diagnostics",

        // Visibility & Fullscreen Notices
        .noticeStillInFullscreenTitle: "Manual Hide Cleared",
        .noticeStillInFullscreenBody: "A fullscreen app is currently covering this display. PotePup will reappear automatically when you exit fullscreen.",

        // Permission Status & Guides
        .permStatusReady: "Input Monitoring Ready",
        .permStatusAccessibilityFallback: "Accessibility Only (Switch to Input Monitoring)",
        .permStatusNeedsPermission: "Permission Needed (Input Monitoring)",
        .permStatusNeedsRestart: "Authorized — Restart PotePup to Apply",
        .permActionOpenSettings: "Open System Settings",
        .permActionRelaunch: "Restart PotePup",
        .permGuideTitle: "Enable Input Monitoring to Animate Your Pup",
        .permGuideBody: "PotePup only needs Input Monitoring permission to mirror your typing and mouse activity across all apps and IMEs. Everything stays in local memory and is never logged or uploaded.",
        .permGuideLater: "Later",
        .permRelaunchTitle: "Restart PotePup to Finish Setup",
        .permRelaunchBody: "macOS reports Input Monitoring is granted. Restart PotePup once to activate full hardware keyboard and mouse tracking.",

        // Updates
        .updateChecking: "Checking for updates…",
        .updateUpToDateTitle: "You're Up to Date",
        .updateUpToDateBody: "PotePup v%@ is currently the latest version.",
        .updateAvailableTitle: "Update Available: v%@",
        .updateAvailableBody: "A newer version of PotePup is available (you have v%@). Updates verify SHA-256 and code signature to keep your Input Monitoring permission intact.",
        .updateInstallNow: "Update & Restart",
        .updateOpenReleasePage: "Open Release Page",
        .updateLater: "Remind Me Later",
        .updateDownloading: "Downloading update…",
        .updateVerifying: "Verifying checksum and code signature…",
        .updateFailedTitle: "Update Check Failed",
        .updateFailedBody: "Could not retrieve update information: %@",
        .updateWhatsNewTitle: "PotePup Updated to v%@",

        // About Window
        .aboutWindowTitle: "About PotePup",
        .aboutVersionFormat: "Version v%@",
        .aboutDescription: "Native macOS desktop dog companion (Golden, Samoyed, Husky, Malamute, Jack Russell, German Shepherd). All input animates your pup locally and is never logged or uploaded.",
        .aboutShortcuts: "⌘, Settings · Scroll to Zoom · Hold ⌥ to Drag When Locked",
        .aboutPrivacyNote: "Privacy first: zero telemetry, zero keystroke logging.",
        .aboutCopyDiagnostics: "Copy Diagnostics",
        .aboutCheckUpdates: "Check for Updates…",

        // Diagnostics
        .diagHeader: "PotePup Diagnostics",
        .diagVersion: "App Version",
        .diagArchitecture: "Architecture",
        .diagMacOS: "macOS Version",
        .diagBundlePath: "Bundle Path",
        .diagPermission: "Input Permission",
        .diagBreed: "Breed",
        .diagScale: "Scale",
        .diagObsMode: "OBS Capture Mode",
        .diagAutoHideFullscreen: "Fullscreen Auto-Hide",
        .diagScreens: "Displays",
        .diagTodayStats: "Today's Stats",
        .diagCopiedTitle: "Diagnostics Copied",
        .diagCopiedBody: "Troubleshooting details (with zero typed content) have been copied to your clipboard.",

        // Mouse Click Bubble Badges
        .mouseLeft: "LMB",
        .mouseRight: "RMB",
        .mouseMiddle: "MMB",

        // Custom Skins & Skin Workshop
        .menuImportCustomPack: "Import Custom Skin…",
        .menuOpenWorkshop: "Open Skin Workshop…",
        .menuThrowFrisbeeUnsupported: "Throw Frisbee (Not Supported by Custom Skin)",
        .prefsCustomPackLabel: "Workshop",
        .prefsImportPack: "Import Pack…",
        .prefsDeleteCustom: "Delete Custom",
        .prefsOpenWorkshop: "Open Workshop…",
        .prefsDropPackHint: "Drop .potepup or .potepup-kb files into this window to import",
        .importPanelTitle: "Choose Custom Skin or Keyboard Theme Pack",
        .importPanelPrompt: "Import",
        .importSuccessTitle: "Import Succeeded",
        .importSuccessSkinBody: "Imported custom pup \"%@\" and switched to it.",
        .importSuccessKbBody: "Imported custom keyboard theme \"%@\" and applied it.",
        .importFailedTitle: "Could Not Import Pack",
        .deleteCustomConfirmTitle: "Delete Custom Pack",
        .deleteCustomConfirmBody: "Remove \"%@\"? PotePup will switch back to the built-in default.",
        .deleteCustomConfirmAction: "Delete",
        .workshopNotFoundTitle: "Skin Workshop Not Found",
        .workshopNotFoundBody: "Could not locate workshop/index.html in the app bundle or repository."
    ]

    public static let ruTable: [L10nKey: String] = [
        // App & Common
        .appName: "PotePup",
        .commonOk: "ОК",
        .commonCancel: "Отмена",
        .commonClose: "Закрыть",
        .commonEnabled: "Вкл.",
        .commonDisabled: "Выкл.",
        .commonReset: "Сбросить",

        // Breeds
        .breedGolden: "Золотистый ретривер",
        .breedSamoyed: "Самоед",
        .breedHusky: "Хаски",
        .breedMalamute: "Маламут",
        .breedJackRussell: "Джек-рассел",
        .breedShepherd: "Немецкая овчарка",
        .breedTraitGolden: "Мягкие ушки · Ласковый друг",
        .breedTraitSamoyed: "Пушистое облако · Улыбчивый ангел",
        .breedTraitHusky: "Острые ушки · Игривый характер",
        .breedTraitMalamute: "Маска-сердечко · Добрый великан",
        .breedTraitJackRussell: "Висячие ушки · Энергичный напарник",
        .breedTraitShepherd: "Чёрно-подпалая · Верный страж",

        // Language Picker
        .languageSystem: "Как в системе",
        .languageZhHans: "简体中文",
        .languageEn: "English",
        .languageRu: "Русский",

        // Menu Bar & Context Menu
        .menuThrowFrisbee: "Бросить фрисби 🥏",
        .menuThrowFrisbeeMidair: "Бросить фрисби (ловля в прыжке)",
        .menuHidePet: "Скрыть питомца",
        .menuShowPet: "Показать питомца",
        .menuPetHiddenBadge: "Скрыт",
        .menuBreedSubmenu: "Порода (%@)",
        .menuSizeSubmenu: "Размер (%d%%)",
        .menuResetPosition: "Сбросить позицию",
        .menuShowBubbles: "Показывать пузырьки клавиш",
        .menuShowMouseBubbles: "Показывать клики мыши",
        .menuShowPeripherals: "Показывать клавиатуру и мышь",
        .menuAutoHeadphones: "Наушники при музыке",
        .menuClickThrough: "Пропускать клики мыши",
        .menuAutoHideFullscreen: "Скрывать в полноэкранных приложениях",
        .menuLaunchAtLogin: "Запускать при входе в систему",
        .menuObsSubmenu: "Режим захвата OBS",
        .menuObsOff: "Выкл. (обычный прозрачный оверлей)",
        .menuObsTransparent: "Захват прозрачного окна",
        .menuObsGreenScreen: "Хромакей (#00FF00)",
        .menuObsHideDesktop: "Скрыть на рабочем столе (только для OBS)",
        .menuLanguageSubmenu: "Язык / Language",
        .menuStatsSummary: "Сегодня: %d кл. · %d KPM · поглажен %d раз",
        .menuPreferences: "Настройки…",
        .menuCheckUpdates: "Проверить обновления…",
        .menuWhatsNew: "Что нового…",
        .menuOpenInputMonitoring: "Включить «Мониторинг ввода»…",
        .menuRestartForInputMonitoring: "Доступ выдан · Перезапустите PotePup",
        .menuCopyDiagnostics: "Скопировать диагностику",
        .menuAbout: "О PotePup",
        .menuRelaunch: "Перезапустить PotePup",
        .menuQuit: "Выйти из PotePup",

        // Preferences Window
        .prefsWindowTitle: "Настройки PotePup",
        .prefsTabAppearance: "Внешний вид",
        .prefsTabInteraction: "Интерактив",
        .prefsTabSystem: "Система",

        // Tab 1: Appearance
        .prefsBreedLabel: "Порода",
        .prefsSizeLabel: "Размер",
        .prefsKbThemeLabel: "Клавиатура",
        .prefsRgbModeLabel: "Подсветка",
        .prefsAccessoryLabel: "Аксессуар",
        .prefsShowPeripherals: "Показывать механическую клавиатуру и мышь",
        .prefsFlipHorizontal: "Отразить по горизонтали",
        .prefsWhiteOutline: "Белая обводка стикера",
        .prefsObsSection: "Стриминг и запись (OBS)",
        .prefsObsModeLabel: "Режим OBS",
        .prefsObsHideDesktop: "Скрыть на экране (только для OBS)",
        .prefsObsHideDesktopHint: "Убирает окно за рабочий стол, сохраняя живой рендер для «Захвата окна» в OBS",

        // Customization values
        .kbThemeCream: "Тёплый крем",
        .kbThemeEspresso: "Эспрессо",
        .kbThemeSakura: "Сакура",
        .kbThemeMint: "Мята",
        .rgbOff: "Выкл.",
        .rgbBreathing: "Дыхание",
        .rgbRainbow: "Радуга",
        .accNone: "Без аксессуара",
        .accSunglasses: "Очки",
        .accBowtie: "Бабочка",
        .accCollar: "Ошейник",
        .soundOff: "Выкл.",
        .soundSoft: "Мягкий",
        .soundRed: "Red",
        .soundBrown: "Brown",
        .soundBlue: "Blue",

        // Tab 2: Interaction
        .prefsBubblesSection: "Пузырьки клавиш и мыши",
        .prefsShowKeyBubbles: "Показывать пузырьки нажатий клавиш",
        .prefsDynamicKeyLayout: "Следовать текущей раскладке клавиатуры",
        .prefsShowMouseBubbles: "Показывать клики мыши (ЛКМ / ПКМ / СКМ)",
        .prefsBehaviorSection: "Реакции питомца и звук",
        .prefsIdleAutoPant: "Дыхание и улыбка в простое",
        .prefsAutoHeadphones: "Автоматические наушники при музыке",
        .prefsAutoHeadphonesHint: "Надевает наушники на пёсика, когда в системе играет музыка или видео",
        .prefsKeySound: "Мягкий звук нажатий клавиш",
        .prefsSoundProfileLabel: "Звук клавиш",
        .prefsSoundVolumeLabel: "Громкость",
        .prefsHeadPetting: "Поглаживание по голове",
        .prefsLiftReaction: "Реакция при перетаскивании",
        .prefsIdleNap: "Дрёма в простое",
        .prefsFastTypingMood: "Восторг при быстром наборе",
        .prefsStatsSection: "Статистика за сегодня (локально)",
        .prefsStatsTodayKeys: "Нажатий сегодня",
        .prefsStatsCurrentKpm: "Скорость (KPM)",
        .prefsStatsPeakKpm: "Пик сегодня (KPM)",
        .prefsStatsTodayPets: "Поглаживаний сегодня",
        .prefsStatsResetToday: "Сбросить",

        // Tab 3: System
        .prefsWindowSection: "Окно и поведение",
        .prefsClickThrough: "Пропускать клики мыши",
        .prefsClickThroughHint: "Клики проходят к окнам под питомцем. Удерживайте Option (⌥), чтобы перетащить пёсика",
        .prefsAutoHideFullscreen: "Автоскрытие в полноэкранном режиме",
        .prefsAutoHideFullscreenHint: "Автоматически скрывает PotePup, если экран питомца занят полноэкранным видео, игрой или презентацией",
        .prefsHidePet: "Временно скрыть питомца",
        .prefsLaunchAtLogin: "Запускать при входе в систему",
        .prefsLanguageLabel: "Язык интерфейса",
        .prefsPermissionLabel: "Доступ к вводу",
        .prefsUpdatesSection: "Обновления",
        .prefsAutoCheckUpdates: "Проверять обновления при запуске",
        .prefsCheckUpdatesNow: "Обновления…",
        .prefsWhatsNew: "Что нового…",
        .prefsDiagnosticsSection: "Диагностика",
        .prefsCopyDiagnostics: "Скопировать диагностику",

        // Visibility & Fullscreen Notices
        .noticeStillInFullscreenTitle: "Ручное скрытие снято",
        .noticeStillInFullscreenBody: "Этот экран сейчас занят полноэкранным приложением. PotePup появится автоматически после выхода из полноэкранного режима.",

        // Permission Status & Guides
        .permStatusReady: "Мониторинг ввода активен",
        .permStatusAccessibilityFallback: "Только «Универсальный доступ» (лучше «Мониторинг ввода»)",
        .permStatusNeedsPermission: "Нужен доступ к «Мониторингу ввода»",
        .permStatusNeedsRestart: "Доступ выдан — перезапустите PotePup",
        .permActionOpenSettings: "Открыть Системные настройки",
        .permActionRelaunch: "Перезапустить PotePup",
        .permGuideTitle: "Включите «Мониторинг ввода», чтобы оживить пёсика",
        .permGuideBody: "PotePup требуется только разрешение «Мониторинг ввода» для синхронной анимации клавиатуры и мыши во всех приложениях и раскладках IME. Ввод обрабатывается локально и никогда не записывается.",
        .permGuideLater: "Позже",
        .permRelaunchTitle: "Перезапустите PotePup для применения доступа",
        .permRelaunchBody: "macOS сообщает, что доступ к «Мониторингу ввода» выдан. Перезапустите PotePup один раз, чтобы активировать аппаратный захват.",

        // Updates
        .updateChecking: "Проверка обновлений…",
        .updateUpToDateTitle: "Установлена последняя версия",
        .updateUpToDateBody: "У вас уже установлена актуальная версия PotePup v%@.",
        .updateAvailableTitle: "Доступно обновление v%@",
        .updateAvailableBody: "Вышла новая версия PotePup (у вас v%@). Перед установкой проверяются SHA-256 и подпись кода, чтобы сохранить доступ к «Мониторингу ввода».",
        .updateInstallNow: "Обновить и перезапустить",
        .updateOpenReleasePage: "Открыть страницу релиза",
        .updateLater: "Напомнить позже",
        .updateDownloading: "Загрузка обновления…",
        .updateVerifying: "Проверка контрольной суммы и подписи…",
        .updateFailedTitle: "Не удалось проверить обновления",
        .updateFailedBody: "Ошибка получения сведений об обновлении: %@",
        .updateWhatsNewTitle: "PotePup обновлён до v%@",

        // About Window
        .aboutWindowTitle: "О PotePup",
        .aboutVersionFormat: "Версия v%@",
        .aboutDescription: "Нативный настольный питомец для macOS (золотистый ретривер, самоед, хаски, маламут, джек-рассел, немецкая овчарка). Весь ввод используется только локально для анимации и никогда не сохраняется.",
        .aboutShortcuts: "⌘, Настройки · Колёсико — масштаб · ⌥ — перетащить при пропуске кликов",
        .aboutPrivacyNote: "Приватность: никакой телеметрии и никакой записи нажатий.",
        .aboutCopyDiagnostics: "Скопировать диагностику",
        .aboutCheckUpdates: "Проверить обновления…",

        // Diagnostics
        .diagHeader: "Диагностика PotePup",
        .diagVersion: "Версия приложения",
        .diagArchitecture: "Архитектура",
        .diagMacOS: "Версия macOS",
        .diagBundlePath: "Путь к пакету",
        .diagPermission: "Доступ к вводу",
        .diagBreed: "Порода",
        .diagScale: "Масштаб",
        .diagObsMode: "Режим OBS",
        .diagAutoHideFullscreen: "Автоскрытие в полноэкранном режиме",
        .diagScreens: "Мониторы",
        .diagTodayStats: "Статистика за сегодня",
        .diagCopiedTitle: "Диагностика скопирована",
        .diagCopiedBody: "Технические данные (без содержимого нажатий) скопированы в буфер обмена.",

        // Mouse Click Bubble Badges
        .mouseLeft: "ЛКМ",
        .mouseRight: "ПКМ",
        .mouseMiddle: "СКМ",

        // Custom Skins & Skin Workshop
        .menuImportCustomPack: "Импортировать скин…",
        .menuOpenWorkshop: "Открыть мастерскую скинов…",
        .menuThrowFrisbeeUnsupported: "Бросить фрисби (не поддерживается скином)",
        .prefsCustomPackLabel: "Мастерская",
        .prefsImportPack: "Импорт пакета…",
        .prefsDeleteCustom: "Удалить скин",
        .prefsOpenWorkshop: "Мастерская…",
        .prefsDropPackHint: "Перетащите файлы .potepup или .potepup-kb в это окно",
        .importPanelTitle: "Выберите пакет скина или темы клавиатуры",
        .importPanelPrompt: "Импортировать",
        .importSuccessTitle: "Импорт выполнен",
        .importSuccessSkinBody: "Скин «%@» импортирован и сразу применён.",
        .importSuccessKbBody: "Тема клавиатуры «%@» импортирована и применена.",
        .importFailedTitle: "Не удалось импортировать пакет",
        .deleteCustomConfirmTitle: "Удалить пользовательский пакет",
        .deleteCustomConfirmBody: "Удалить «%@»? PotePup вернётся к встроенному оформлению.",
        .deleteCustomConfirmAction: "Удалить",
        .workshopNotFoundTitle: "Мастерская скинов не найдена",
        .workshopNotFoundBody: "Не удалось найти workshop/index.html в пакете приложения или репозитории."
    ]
}
