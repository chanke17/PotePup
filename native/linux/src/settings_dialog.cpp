#include "settings_dialog.h"

#ifdef __linux__

#include <cmath>
#include <cstdio>

namespace potepup::linux_host {

namespace {

constexpr const char* kSettingsCss = R"CSS(
.pp-settings-window {
    background-color: #f6f4f0;
    color: #241f1b;
}
.pp-switcher-bar {
    padding: 10px 16px 8px 16px;
    background-color: #efebe4;
    border-bottom: 1px solid #ddd6cb;
}
.pp-switcher-bar button {
    border-radius: 8px;
    padding: 6px 14px;
    font-weight: 600;
}
.pp-card {
    background-color: #ffffff;
    border: 1px solid #e4ddd2;
    border-radius: 12px;
    padding: 12px 14px;
    margin-bottom: 10px;
}
.pp-card-title {
    font-weight: 700;
    font-size: 13px;
    color: #4b392c;
    margin-bottom: 6px;
}
.pp-row-label {
    color: #3a322c;
    font-size: 13px;
}
.pp-value-pill {
    font-weight: 600;
    color: #6b4e37;
    min-width: 44px;
}
.pp-hint {
    color: #70655b;
    font-size: 12px;
}
.pp-footer {
    padding: 10px 16px 12px 16px;
    border-top: 1px solid #e4ddd2;
    background-color: #f2eee8;
}
.pp-action-btn {
    border-radius: 8px;
    padding: 5px 12px;
}
)CSS";

template <typename Fn>
void connectSignal(gpointer instance, const char* signalName, Fn fn) {
    auto* heapFn = new std::function<void()>(std::move(fn));
    g_signal_connect_data(
        instance,
        signalName,
        G_CALLBACK(+[](GtkWidget*, gpointer userData) {
            auto* f = static_cast<std::function<void()>*>(userData);
            if (f && *f) (*f)();
        }),
        heapFn,
        +[](gpointer data, GClosure*) {
            delete static_cast<std::function<void()>*>(data);
        },
        static_cast<GConnectFlags>(0));
}

} // namespace

SettingsDialog::SettingsDialog() = default;

SettingsDialog::~SettingsDialog() {
    close();
}

void SettingsDialog::installCssOnce() {
    if (cssInstalled_) return;
    cssInstalled_ = true;

    GtkCssProvider* provider = gtk_css_provider_new();
    gtk_css_provider_load_from_data(provider, kSettingsCss, -1, nullptr);
    GdkScreen* screen = gdk_screen_get_default();
    if (screen) {
        gtk_style_context_add_provider_for_screen(
            screen,
            GTK_STYLE_PROVIDER(provider),
            GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
    }
    g_object_unref(provider);
}

void SettingsDialog::show(const AppConfig& cfg,
                          const std::string& statusSummary,
                          SettingsCallbacks callbacks) {
    config_ = cfg;
    statusSummary_ = statusSummary;
    callbacks_ = std::move(callbacks);

    if (window_) {
        syncFromConfig(cfg);
        gtk_window_present(GTK_WINDOW(window_));
        return;
    }

    installCssOnce();

    const UiStrings s = getUiStrings(config_.language);
    window_ = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    gtk_window_set_title(GTK_WINDOW(window_), s.settingsWindowTitle.c_str());
    gtk_window_set_default_size(GTK_WINDOW(window_), 560, 520);
    gtk_window_set_position(GTK_WINDOW(window_), GTK_WIN_POS_CENTER);
    gtk_window_set_resizable(GTK_WINDOW(window_), FALSE);
    gtk_window_set_icon_name(GTK_WINDOW(window_), "potepup");
    gtk_style_context_add_class(gtk_widget_get_style_context(window_), "pp-settings-window");

    g_signal_connect(window_, "destroy", G_CALLBACK(+[](GtkWidget*, gpointer userData) {
        auto* self = static_cast<SettingsDialog*>(userData);
        if (self) {
            self->window_ = nullptr;
            self->rootBox_ = nullptr;
            self->stack_ = nullptr;
        }
    }), this);

    rootBox_ = gtk_box_new(GTK_ORIENTATION_VERTICAL, 0);
    gtk_container_add(GTK_CONTAINER(window_), rootBox_);

    rebuildContent();
    gtk_widget_show_all(window_);
    gtk_window_present(GTK_WINDOW(window_));
}

void SettingsDialog::close() {
    if (window_) {
        GtkWidget* w = window_;
        window_ = nullptr;
        gtk_widget_destroy(w);
    }
}

void SettingsDialog::syncFromConfig(const AppConfig& cfg) {
    config_ = cfg;
    if (window_) {
        syncWidgets(cfg);
    }
}

GtkWidget* SettingsDialog::makeGroupCard(const std::string& title, GtkWidget*& outBody) {
    GtkWidget* card = gtk_box_new(GTK_ORIENTATION_VERTICAL, 6);
    gtk_style_context_add_class(gtk_widget_get_style_context(card), "pp-card");

    GtkWidget* lbl = gtk_label_new(title.c_str());
    gtk_widget_set_halign(lbl, GTK_ALIGN_START);
    gtk_style_context_add_class(gtk_widget_get_style_context(lbl), "pp-card-title");
    gtk_box_pack_start(GTK_BOX(card), lbl, FALSE, FALSE, 0);

    outBody = gtk_box_new(GTK_ORIENTATION_VERTICAL, 8);
    gtk_box_pack_start(GTK_BOX(card), outBody, TRUE, TRUE, 0);
    return card;
}

GtkWidget* SettingsDialog::makeLabeledRow(const std::string& labelText, GtkWidget* control) {
    GtkWidget* row = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 10);
    GtkWidget* lbl = gtk_label_new(labelText.c_str());
    gtk_widget_set_halign(lbl, GTK_ALIGN_START);
    gtk_widget_set_size_request(lbl, 130, -1);
    gtk_style_context_add_class(gtk_widget_get_style_context(lbl), "pp-row-label");
    gtk_box_pack_start(GTK_BOX(row), lbl, FALSE, FALSE, 0);
    gtk_box_pack_start(GTK_BOX(row), control, TRUE, TRUE, 0);
    return row;
}

void SettingsDialog::openImportFileChooser() {
    if (!window_) return;
    GtkWidget* dlg = gtk_file_chooser_dialog_new(
        "Import .potepup / .potepup-kb",
        GTK_WINDOW(window_),
        GTK_FILE_CHOOSER_ACTION_OPEN,
        "_Cancel", GTK_RESPONSE_CANCEL,
        "_Open", GTK_RESPONSE_ACCEPT,
        nullptr);

    GtkFileFilter* filter = gtk_file_filter_new();
    gtk_file_filter_set_name(filter, "PotePup Packs (*.potepup, *.potepup-kb, *.json, *.zip)");
    gtk_file_filter_add_pattern(filter, "*.potepup");
    gtk_file_filter_add_pattern(filter, "*.potepup-kb");
    gtk_file_filter_add_pattern(filter, "*.json");
    gtk_file_filter_add_pattern(filter, "*.zip");
    gtk_file_chooser_add_filter(GTK_FILE_CHOOSER(dlg), filter);

    if (gtk_dialog_run(GTK_DIALOG(dlg)) == GTK_RESPONSE_ACCEPT) {
        char* filename = gtk_file_chooser_get_filename(GTK_FILE_CHOOSER(dlg));
        if (filename) {
            const std::string path(filename);
            g_free(filename);
            if (callbacks_.onImportSkinPack) {
                callbacks_.onImportSkinPack(path);
            }
        }
    }
    gtk_widget_destroy(dlg);
}

void SettingsDialog::rebuildContent() {
    if (!window_ || !rootBox_) return;

    if (stack_) {
        const gchar* visible = gtk_stack_get_visible_child_name(GTK_STACK(stack_));
        if (visible && *visible) activeTabName_ = visible;
    }

    GList* children = gtk_container_get_children(GTK_CONTAINER(rootBox_));
    for (GList* it = children; it != nullptr; it = it->next) {
        gtk_widget_destroy(GTK_WIDGET(it->data));
    }
    g_list_free(children);

    const UiStrings s = getUiStrings(config_.language);
    gtk_window_set_title(GTK_WINDOW(window_), s.settingsWindowTitle.c_str());

    // Top GtkStackSwitcher header
    GtkWidget* headerBar = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 0);
    gtk_style_context_add_class(gtk_widget_get_style_context(headerBar), "pp-switcher-bar");
    GtkWidget* switcher = gtk_stack_switcher_new();
    gtk_widget_set_halign(switcher, GTK_ALIGN_CENTER);
    gtk_box_pack_start(GTK_BOX(headerBar), switcher, TRUE, FALSE, 0);
    gtk_box_pack_start(GTK_BOX(rootBox_), headerBar, FALSE, FALSE, 0);

    // 4-tab GtkStack
    stack_ = gtk_stack_new();
    gtk_stack_set_transition_type(GTK_STACK(stack_), GTK_STACK_TRANSITION_TYPE_CROSSFADE);
    gtk_stack_set_transition_duration(GTK_STACK(stack_), 140);
    gtk_stack_switcher_set_stack(GTK_STACK_SWITCHER(switcher), GTK_STACK(stack_));

    GtkWidget* scroll = gtk_scrolled_window_new(nullptr, nullptr);
    gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(scroll), GTK_POLICY_NEVER, GTK_POLICY_AUTOMATIC);
    gtk_container_add(GTK_CONTAINER(scroll), stack_);
    gtk_box_pack_start(GTK_BOX(rootBox_), scroll, TRUE, TRUE, 0);

    const auto makePage = [&]() -> GtkWidget* {
        GtkWidget* page = gtk_box_new(GTK_ORIENTATION_VERTICAL, 6);
        gtk_container_set_border_width(GTK_CONTAINER(page), 14);
        return page;
    };

    const auto tabs = buildSettingsTabs(config_.language);
    const std::string lang = normalizeLanguage(config_.language);

    // -----------------------------------------------------------------------
    // Page 0: Appearance (外观)
    // -----------------------------------------------------------------------
    {
        GtkWidget* page = makePage();

        GtkWidget* body1 = nullptr;
        gtk_box_pack_start(GTK_BOX(page), makeGroupCard(s.grpBreedAndSkin, body1), FALSE, FALSE, 0);

        cmbBreed_ = gtk_combo_box_text_new();
        const Breed allBreeds[] = {Breed::Golden, Breed::Samoyed, Breed::Husky, Breed::Malamute, Breed::JackRussell, Breed::Shepherd};
        for (Breed b : allBreeds) {
            gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbBreed_),
                                      breedToId(b).c_str(),
                                      localizedBreedLabel(b, lang).c_str());
        }
        connectSignal(cmbBreed_, "changed", [this]() {
            if (syncing_ || !cmbBreed_) return;
            const gchar* id = gtk_combo_box_get_active_id(GTK_COMBO_BOX(cmbBreed_));
            if (id && *id) {
                config_.breed = breedFromId(id);
                if (callbacks_.onSelectBreed) callbacks_.onSelectBreed(config_.breed);
            }
        });
        gtk_box_pack_start(GTK_BOX(body1), makeLabeledRow(s.lblBreed, cmbBreed_), FALSE, FALSE, 0);

        GtkWidget* skinBtns = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
        GtkWidget* btnImport = gtk_button_new_with_label(s.btnImportPack.c_str());
        gtk_style_context_add_class(gtk_widget_get_style_context(btnImport), "pp-action-btn");
        connectSignal(btnImport, "clicked", [this]() { openImportFileChooser(); });
        GtkWidget* btnWs = gtk_button_new_with_label(s.btnOpenWorkshop.c_str());
        gtk_style_context_add_class(gtk_widget_get_style_context(btnWs), "pp-action-btn");
        connectSignal(btnWs, "clicked", [this]() {
            if (callbacks_.onOpenWorkshop) callbacks_.onOpenWorkshop();
        });
        gtk_box_pack_start(GTK_BOX(skinBtns), btnImport, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(skinBtns), btnWs, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(body1), skinBtns, FALSE, FALSE, 0);

        // Card 2: Scale, Opacity, Flip/Sticker/Peripherals
        GtkWidget* body2 = nullptr;
        gtk_box_pack_start(GTK_BOX(page), makeGroupCard(s.grpVisuals, body2), FALSE, FALSE, 0);

        GtkWidget* scaleRow = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
        sldScale_ = gtk_scale_new_with_range(GTK_ORIENTATION_HORIZONTAL, 50.0, 150.0, 1.0);
        gtk_scale_set_draw_value(GTK_SCALE(sldScale_), FALSE);
        lblScaleVal_ = gtk_label_new("100%");
        gtk_style_context_add_class(gtk_widget_get_style_context(lblScaleVal_), "pp-value-pill");
        connectSignal(sldScale_, "value-changed", [this]() {
            if (syncing_ || !sldScale_) return;
            const int pct = static_cast<int>(std::round(gtk_range_get_value(GTK_RANGE(sldScale_))));
            if (lblScaleVal_) gtk_label_set_text(GTK_LABEL(lblScaleVal_), (std::to_string(pct) + "%").c_str());
            config_.scale = clampScale(pct / 100.0);
            if (callbacks_.onChangeScale) callbacks_.onChangeScale(config_.scale);
        });
        gtk_box_pack_start(GTK_BOX(scaleRow), sldScale_, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(scaleRow), lblScaleVal_, FALSE, FALSE, 0);
        gtk_box_pack_start(GTK_BOX(body2), makeLabeledRow(s.lblScale, scaleRow), FALSE, FALSE, 0);

        GtkWidget* opRow = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
        sldOpacity_ = gtk_scale_new_with_range(GTK_ORIENTATION_HORIZONTAL, 30.0, 100.0, 1.0);
        gtk_scale_set_draw_value(GTK_SCALE(sldOpacity_), FALSE);
        lblOpacityVal_ = gtk_label_new("100%");
        gtk_style_context_add_class(gtk_widget_get_style_context(lblOpacityVal_), "pp-value-pill");
        connectSignal(sldOpacity_, "value-changed", [this]() {
            if (syncing_ || !sldOpacity_) return;
            const int pct = static_cast<int>(std::round(gtk_range_get_value(GTK_RANGE(sldOpacity_))));
            if (lblOpacityVal_) gtk_label_set_text(GTK_LABEL(lblOpacityVal_), (std::to_string(pct) + "%").c_str());
            config_.opacity = clampOpacity(pct / 100.0);
            if (callbacks_.onChangeOpacity) callbacks_.onChangeOpacity(config_.opacity);
        });
        gtk_box_pack_start(GTK_BOX(opRow), sldOpacity_, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(opRow), lblOpacityVal_, FALSE, FALSE, 0);
        gtk_box_pack_start(GTK_BOX(body2), makeLabeledRow(s.lblOpacity, opRow), FALSE, FALSE, 0);

        GtkWidget* flagsRow = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 10);
        chkFlip_ = gtk_check_button_new_with_label(s.chkHorizontalFlip.c_str());
        connectSignal(chkFlip_, "toggled", [this]() {
            if (syncing_ || !chkFlip_) return;
            config_.horizontalFlip = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkFlip_)) != FALSE;
            if (callbacks_.onToggleHorizontalFlip) callbacks_.onToggleHorizontalFlip(config_.horizontalFlip);
        });
        chkSticker_ = gtk_check_button_new_with_label(s.chkStickerOutline.c_str());
        connectSignal(chkSticker_, "toggled", [this]() {
            if (syncing_ || !chkSticker_) return;
            config_.stickerOutline = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkSticker_)) != FALSE;
            if (callbacks_.onToggleStickerOutline) callbacks_.onToggleStickerOutline(config_.stickerOutline);
        });
        gtk_box_pack_start(GTK_BOX(flagsRow), chkFlip_, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(flagsRow), chkSticker_, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(body2), flagsRow, FALSE, FALSE, 0);

        chkPeripherals_ = gtk_check_button_new_with_label(s.chkShowPeripherals.c_str());
        connectSignal(chkPeripherals_, "toggled", [this]() {
            if (syncing_ || !chkPeripherals_) return;
            config_.showPeripherals = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkPeripherals_)) != FALSE;
            if (callbacks_.onToggleShowPeripherals) callbacks_.onToggleShowPeripherals(config_.showPeripherals);
        });
        gtk_box_pack_start(GTK_BOX(body2), chkPeripherals_, FALSE, FALSE, 0);

        // Card 3: Keyboard & Accessories
        GtkWidget* body3 = nullptr;
        gtk_box_pack_start(GTK_BOX(page), makeGroupCard(s.grpKeyboardAndAcc, body3), FALSE, FALSE, 0);

        cmbKbTheme_ = gtk_combo_box_text_new();
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbKbTheme_), "cream",    lang == "en" ? "Warm Cream" : "\xE6\x9A\x96\xE5\xA5\xB6\xE6\xB2\xB9 (Cream)");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbKbTheme_), "espresso", lang == "en" ? "Walnut Espresso" : "\xE8\x83\xA1\xE6\xA1\x83\xE9\xBB\x91 (Espresso)");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbKbTheme_), "sakura",   lang == "en" ? "Sakura Milk" : "\xE6\xA8\xB1\xE7\xB2\x89\xE5\xA5\xB6 (Sakura)");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbKbTheme_), "mint",     lang == "en" ? "Mint Green" : "\xE8\x96\x84\xE8\x8D\xB7\xE9\x9D\x92 (Mint)");
        connectSignal(cmbKbTheme_, "changed", [this]() {
            if (syncing_ || !cmbKbTheme_) return;
            const gchar* id = gtk_combo_box_get_active_id(GTK_COMBO_BOX(cmbKbTheme_));
            if (id && *id) {
                config_.kbTheme = id;
                if (callbacks_.onSelectKbTheme) callbacks_.onSelectKbTheme(config_.kbTheme);
            }
        });
        gtk_box_pack_start(GTK_BOX(body3), makeLabeledRow(s.lblKbTheme, cmbKbTheme_), FALSE, FALSE, 0);

        cmbRgbMode_ = gtk_combo_box_text_new();
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbRgbMode_), "off",       lang == "en" ? "Off" : "\xE5\x85\xB3\xE9\x97\xAD");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbRgbMode_), "breathing", lang == "en" ? "Breathing Glow" : "\xE5\x91\xBC\xE5\x90\xB8\xE6\xB5\x81\xE5\x85\x89");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbRgbMode_), "rainbow",   lang == "en" ? "Rainbow Wave" : "\xE5\xBD\xA9\xE8\x99\xB9\xE6\xB3\xA2\xE6\xB5\xAA");
        connectSignal(cmbRgbMode_, "changed", [this]() {
            if (syncing_ || !cmbRgbMode_) return;
            const gchar* id = gtk_combo_box_get_active_id(GTK_COMBO_BOX(cmbRgbMode_));
            if (id && *id) {
                config_.rgbMode = id;
                if (callbacks_.onSelectRgbMode) callbacks_.onSelectRgbMode(config_.rgbMode);
            }
        });
        gtk_box_pack_start(GTK_BOX(body3), makeLabeledRow(s.lblRgbMode, cmbRgbMode_), FALSE, FALSE, 0);

        cmbAccessory_ = gtk_combo_box_text_new();
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbAccessory_), "none",       lang == "en" ? "None" : "\xE6\x97\xA0\xE9\x85\x8D\xE9\xA5\xB0");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbAccessory_), "sunglasses", lang == "en" ? "Cool Sunglasses" : "\xE9\x85\xB7\xE5\xA2\xA8\xE9\x95\x9C");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbAccessory_), "bowtie",     lang == "en" ? "Bow Tie" : "\xE5\xB0\x8F\xE9\xA2\x86\xE7\xBB\x93");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbAccessory_), "collar",     lang == "en" ? "Red Collar" : "\xE7\xBA\xA2\xE9\xA1\xB9\xE5\x9C\x88");
        connectSignal(cmbAccessory_, "changed", [this]() {
            if (syncing_ || !cmbAccessory_) return;
            const gchar* id = gtk_combo_box_get_active_id(GTK_COMBO_BOX(cmbAccessory_));
            if (id && *id) {
                config_.accessory = id;
                if (callbacks_.onSelectAccessory) callbacks_.onSelectAccessory(config_.accessory);
            }
        });
        gtk_box_pack_start(GTK_BOX(body3), makeLabeledRow(s.lblAccessory, cmbAccessory_), FALSE, FALSE, 0);

        gtk_stack_add_titled(GTK_STACK(stack_), page, "appearance", tabs[0].title.c_str());
    }

    // -----------------------------------------------------------------------
    // Page 1: Interaction (互动)
    // -----------------------------------------------------------------------
    {
        GtkWidget* page = makePage();

        GtkWidget* body1 = nullptr;
        gtk_box_pack_start(GTK_BOX(page), makeGroupCard(s.grpBubblesAndSound, body1), FALSE, FALSE, 0);

        GtkWidget* bubRow = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 10);
        chkBubbles_ = gtk_check_button_new_with_label(s.chkShowBubbles.c_str());
        connectSignal(chkBubbles_, "toggled", [this]() {
            if (syncing_ || !chkBubbles_) return;
            config_.showBubbles = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkBubbles_)) != FALSE;
            if (callbacks_.onToggleShowBubbles) callbacks_.onToggleShowBubbles(config_.showBubbles);
        });
        chkMouseBubbles_ = gtk_check_button_new_with_label(s.chkMouseBubbles.c_str());
        connectSignal(chkMouseBubbles_, "toggled", [this]() {
            if (syncing_ || !chkMouseBubbles_) return;
            config_.mouseClickBubbles = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkMouseBubbles_)) != FALSE;
            if (callbacks_.onToggleMouseBubbles) callbacks_.onToggleMouseBubbles(config_.mouseClickBubbles);
        });
        gtk_box_pack_start(GTK_BOX(bubRow), chkBubbles_, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(bubRow), chkMouseBubbles_, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(body1), bubRow, FALSE, FALSE, 0);

        cmbSoundProfile_ = gtk_combo_box_text_new();
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbSoundProfile_), "off",   lang == "en" ? "Off" : "\xE5\x85\xB3\xE9\x97\xAD");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbSoundProfile_), "soft",  lang == "en" ? "Soft Thock" : "\xE8\xBD\xBB\xE6\x9F\x94\xE9\xBA\xBB\xE5\xB0\x86\xE9\x9F\xB3");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbSoundProfile_), "red",   lang == "en" ? "Linear Red" : "\xE7\xBA\xBF\xE6\x80\xA7\xE7\xBA\xA2\xE8\xBD\xB4");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbSoundProfile_), "brown", lang == "en" ? "Tactile Brown" : "\xE6\xAE\xB5\xE8\x90\xBD\xE8\x8C\xB6\xE8\xBD\xB4");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbSoundProfile_), "blue",  lang == "en" ? "Clicky Blue" : "\xE6\xB8\x85\xE8\x84\x86\xE9\x9D\x92\xE8\xBD\xB4");
        connectSignal(cmbSoundProfile_, "changed", [this]() {
            if (syncing_ || !cmbSoundProfile_) return;
            const gchar* id = gtk_combo_box_get_active_id(GTK_COMBO_BOX(cmbSoundProfile_));
            if (id && *id) {
                config_.soundProfile = id;
                config_.soundEnabled = (config_.soundProfile != "off");
                if (callbacks_.onSelectSoundProfile) callbacks_.onSelectSoundProfile(config_.soundProfile);
            }
        });
        gtk_box_pack_start(GTK_BOX(body1), makeLabeledRow(s.lblSoundProfile, cmbSoundProfile_), FALSE, FALSE, 0);

        GtkWidget* volRow = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
        sldVolume_ = gtk_scale_new_with_range(GTK_ORIENTATION_HORIZONTAL, 0.0, 100.0, 1.0);
        gtk_scale_set_draw_value(GTK_SCALE(sldVolume_), FALSE);
        lblVolumeVal_ = gtk_label_new("65%");
        gtk_style_context_add_class(gtk_widget_get_style_context(lblVolumeVal_), "pp-value-pill");
        connectSignal(sldVolume_, "value-changed", [this]() {
            if (syncing_ || !sldVolume_) return;
            const int pct = static_cast<int>(std::round(gtk_range_get_value(GTK_RANGE(sldVolume_))));
            if (lblVolumeVal_) gtk_label_set_text(GTK_LABEL(lblVolumeVal_), (std::to_string(pct) + "%").c_str());
            config_.soundVolume = clampDouble(pct / 100.0, 0.0, 1.0);
            if (callbacks_.onChangeSoundVolume) callbacks_.onChangeSoundVolume(config_.soundVolume);
        });
        gtk_box_pack_start(GTK_BOX(volRow), sldVolume_, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(volRow), lblVolumeVal_, FALSE, FALSE, 0);
        gtk_box_pack_start(GTK_BOX(body1), makeLabeledRow(s.lblSoundVolume, volRow), FALSE, FALSE, 0);

        // Card 2: Reactions & Frisbee
        GtkWidget* body2 = nullptr;
        gtk_box_pack_start(GTK_BOX(page), makeGroupCard(s.grpReactionsAndPlay, body2), FALSE, FALSE, 0);

        chkHeadphones_ = gtk_check_button_new_with_label(s.chkAutoHeadphones.c_str());
        connectSignal(chkHeadphones_, "toggled", [this]() {
            if (syncing_ || !chkHeadphones_) return;
            config_.autoHeadphonesOnMusic = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkHeadphones_)) != FALSE;
            if (callbacks_.onToggleAutoHeadphones) callbacks_.onToggleAutoHeadphones(config_.autoHeadphonesOnMusic);
        });
        gtk_box_pack_start(GTK_BOX(body2), chkHeadphones_, FALSE, FALSE, 0);

        GtkWidget* grid = gtk_grid_new();
        gtk_grid_set_row_spacing(GTK_GRID(grid), 6);
        gtk_grid_set_column_spacing(GTK_GRID(grid), 10);
        gtk_grid_set_column_homogeneous(GTK_GRID(grid), TRUE);

        chkAutoPant_ = gtk_check_button_new_with_label(s.chkIdleAutoPant.c_str());
        connectSignal(chkAutoPant_, "toggled", [this]() {
            if (syncing_ || !chkAutoPant_) return;
            config_.idleAutoPant = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkAutoPant_)) != FALSE;
            if (callbacks_.onToggleIdleAutoPant) callbacks_.onToggleIdleAutoPant(config_.idleAutoPant);
        });
        chkHeadPat_ = gtk_check_button_new_with_label(s.chkHeadPat.c_str());
        connectSignal(chkHeadPat_, "toggled", [this]() {
            if (syncing_ || !chkHeadPat_) return;
            config_.enableHeadPat = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkHeadPat_)) != FALSE;
            if (callbacks_.onToggleHeadPat) callbacks_.onToggleHeadPat(config_.enableHeadPat);
        });
        chkLift_ = gtk_check_button_new_with_label(s.chkLiftReaction.c_str());
        connectSignal(chkLift_, "toggled", [this]() {
            if (syncing_ || !chkLift_) return;
            config_.enableLiftReaction = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkLift_)) != FALSE;
            if (callbacks_.onToggleLiftReaction) callbacks_.onToggleLiftReaction(config_.enableLiftReaction);
        });
        chkIdleNap_ = gtk_check_button_new_with_label(s.chkIdleNap.c_str());
        connectSignal(chkIdleNap_, "toggled", [this]() {
            if (syncing_ || !chkIdleNap_) return;
            config_.enableIdleNap = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkIdleNap_)) != FALSE;
            if (callbacks_.onToggleIdleNap) callbacks_.onToggleIdleNap(config_.enableIdleNap);
        });
        gtk_grid_attach(GTK_GRID(grid), chkAutoPant_, 0, 0, 1, 1);
        gtk_grid_attach(GTK_GRID(grid), chkHeadPat_,  1, 0, 1, 1);
        gtk_grid_attach(GTK_GRID(grid), chkLift_,     0, 1, 1, 1);
        gtk_grid_attach(GTK_GRID(grid), chkIdleNap_,  1, 1, 1, 1);
        gtk_box_pack_start(GTK_BOX(body2), grid, FALSE, FALSE, 0);

        chkFastMood_ = gtk_check_button_new_with_label(s.chkFastTypingMood.c_str());
        connectSignal(chkFastMood_, "toggled", [this]() {
            if (syncing_ || !chkFastMood_) return;
            config_.enableFastTypingMood = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkFastMood_)) != FALSE;
            if (callbacks_.onToggleFastTypingMood) callbacks_.onToggleFastTypingMood(config_.enableFastTypingMood);
        });
        gtk_box_pack_start(GTK_BOX(body2), chkFastMood_, FALSE, FALSE, 0);

        GtkWidget* frisbeeRow = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
        GtkWidget* bAuto = gtk_button_new_with_label(s.btnFrisbeeAuto.c_str());
        GtkWidget* bMid  = gtk_button_new_with_label(s.btnFrisbeeMidair.c_str());
        GtkWidget* bGnd  = gtk_button_new_with_label(s.btnFrisbeeGround.c_str());
        gtk_style_context_add_class(gtk_widget_get_style_context(bAuto), "pp-action-btn");
        gtk_style_context_add_class(gtk_widget_get_style_context(bMid), "pp-action-btn");
        gtk_style_context_add_class(gtk_widget_get_style_context(bGnd), "pp-action-btn");
        connectSignal(bAuto, "clicked", [this]() { if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("auto"); });
        connectSignal(bMid,  "clicked", [this]() { if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("midair"); });
        connectSignal(bGnd,  "clicked", [this]() { if (callbacks_.onThrowFrisbee) callbacks_.onThrowFrisbee("ground"); });
        gtk_box_pack_start(GTK_BOX(frisbeeRow), bAuto, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(frisbeeRow), bMid,  TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(frisbeeRow), bGnd,  TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(body2), frisbeeRow, FALSE, FALSE, 4);

        gtk_stack_add_titled(GTK_STACK(stack_), page, "interaction", tabs[1].title.c_str());
    }

    // -----------------------------------------------------------------------
    // Page 2: Window & Live (窗口与直播)
    // -----------------------------------------------------------------------
    {
        GtkWidget* page = makePage();

        GtkWidget* body1 = nullptr;
        gtk_box_pack_start(GTK_BOX(page), makeGroupCard(s.grpWindowBehavior, body1), FALSE, FALSE, 0);

        chkAlwaysOnTop_ = gtk_check_button_new_with_label(s.chkAlwaysOnTop.c_str());
        connectSignal(chkAlwaysOnTop_, "toggled", [this]() {
            if (syncing_ || !chkAlwaysOnTop_) return;
            config_.alwaysOnTop = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkAlwaysOnTop_)) != FALSE;
            if (callbacks_.onToggleAlwaysOnTop) callbacks_.onToggleAlwaysOnTop(config_.alwaysOnTop);
        });
        chkClickThrough_ = gtk_check_button_new_with_label(s.chkClickThrough.c_str());
        connectSignal(chkClickThrough_, "toggled", [this]() {
            if (syncing_ || !chkClickThrough_) return;
            config_.clickThrough = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkClickThrough_)) != FALSE;
            if (callbacks_.onToggleClickThrough) callbacks_.onToggleClickThrough(config_.clickThrough);
        });
        chkHidden_ = gtk_check_button_new_with_label(s.chkHidden.c_str());
        connectSignal(chkHidden_, "toggled", [this]() {
            if (syncing_ || !chkHidden_) return;
            config_.hidden = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkHidden_)) != FALSE;
            if (callbacks_.onToggleHidden) callbacks_.onToggleHidden(config_.hidden);
        });
        GtkWidget* btnResetPos = gtk_button_new_with_label(s.btnResetPosition.c_str());
        gtk_widget_set_halign(btnResetPos, GTK_ALIGN_START);
        gtk_style_context_add_class(gtk_widget_get_style_context(btnResetPos), "pp-action-btn");
        connectSignal(btnResetPos, "clicked", [this]() {
            if (callbacks_.onResetPosition) callbacks_.onResetPosition();
        });

        gtk_box_pack_start(GTK_BOX(body1), chkAlwaysOnTop_, FALSE, FALSE, 0);
        gtk_box_pack_start(GTK_BOX(body1), chkClickThrough_, FALSE, FALSE, 0);
        gtk_box_pack_start(GTK_BOX(body1), chkHidden_, FALSE, FALSE, 0);
        gtk_box_pack_start(GTK_BOX(body1), btnResetPos, FALSE, FALSE, 4);

        GtkWidget* body2 = nullptr;
        gtk_box_pack_start(GTK_BOX(page), makeGroupCard(s.grpObsCapture, body2), FALSE, FALSE, 0);

        chkObsGreen_ = gtk_check_button_new_with_label(s.chkObsGreenScreen.c_str());
        connectSignal(chkObsGreen_, "toggled", [this]() {
            if (syncing_ || !chkObsGreen_) return;
            config_.obsGreenScreen = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkObsGreen_)) != FALSE;
            config_.greenScreen = config_.obsGreenScreen;
            if (callbacks_.onToggleObsGreenScreen) callbacks_.onToggleObsGreenScreen(config_.obsGreenScreen);
        });
        GtkWidget* obsHint = gtk_label_new(s.lblObsHint.c_str());
        gtk_label_set_line_wrap(GTK_LABEL(obsHint), TRUE);
        gtk_widget_set_halign(obsHint, GTK_ALIGN_START);
        gtk_style_context_add_class(gtk_widget_get_style_context(obsHint), "pp-hint");

        gtk_box_pack_start(GTK_BOX(body2), chkObsGreen_, FALSE, FALSE, 0);
        gtk_box_pack_start(GTK_BOX(body2), obsHint, FALSE, FALSE, 0);

        gtk_stack_add_titled(GTK_STACK(stack_), page, "window", tabs[2].title.c_str());
    }

    // -----------------------------------------------------------------------
    // Page 3: General (通用)
    // -----------------------------------------------------------------------
    {
        GtkWidget* page = makePage();

        GtkWidget* body1 = nullptr;
        gtk_box_pack_start(GTK_BOX(page), makeGroupCard(s.grpSystemAndLang, body1), FALSE, FALSE, 0);

        chkAutostart_ = gtk_check_button_new_with_label(s.chkLaunchAtLogin.c_str());
        connectSignal(chkAutostart_, "toggled", [this]() {
            if (syncing_ || !chkAutostart_) return;
            config_.launchAtLogin = gtk_toggle_button_get_active(GTK_TOGGLE_BUTTON(chkAutostart_)) != FALSE;
            if (callbacks_.onToggleLaunchAtLogin) callbacks_.onToggleLaunchAtLogin(config_.launchAtLogin);
        });
        gtk_box_pack_start(GTK_BOX(body1), chkAutostart_, FALSE, FALSE, 0);

        cmbLanguage_ = gtk_combo_box_text_new();
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbLanguage_), "zh-Hans", "\xE7\xAE\x80\xE4\xBD\x93\xE4\xB8\xAD\xE6\x96\x87 (zh-Hans)");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbLanguage_), "en",      "English (en)");
        gtk_combo_box_text_append(GTK_COMBO_BOX_TEXT(cmbLanguage_), "ru",      "\xD0\xA0\xD1\x83\xD1\x81\xD1\x81\xD0\xBA\xD0\xB8\xD0\xB9 (ru)");
        connectSignal(cmbLanguage_, "changed", [this]() {
            if (syncing_ || !cmbLanguage_) return;
            const gchar* id = gtk_combo_box_get_active_id(GTK_COMBO_BOX(cmbLanguage_));
            if (id && *id && config_.language != id) {
                config_.language = normalizeLanguage(id);
                if (callbacks_.onSelectLanguage) callbacks_.onSelectLanguage(config_.language);
                g_idle_add(+[](gpointer data) -> gboolean {
                    auto* self = static_cast<SettingsDialog*>(data);
                    if (self && self->window_) {
                        self->rebuildContent();
                        gtk_widget_show_all(self->window_);
                    }
                    return G_SOURCE_REMOVE;
                }, this);
            }
        });
        gtk_box_pack_start(GTK_BOX(body1), makeLabeledRow(s.lblLanguage, cmbLanguage_), FALSE, FALSE, 0);

        GtkWidget* body2 = nullptr;
        gtk_box_pack_start(GTK_BOX(page), makeGroupCard(s.grpAboutAndTools, body2), FALSE, FALSE, 0);

        GtkWidget* aboutLbl = gtk_label_new(s.lblAboutSummary.c_str());
        gtk_label_set_line_wrap(GTK_LABEL(aboutLbl), TRUE);
        gtk_widget_set_halign(aboutLbl, GTK_ALIGN_START);
        gtk_box_pack_start(GTK_BOX(body2), aboutLbl, FALSE, FALSE, 0);

        if (!statusSummary_.empty()) {
            GtkWidget* statusLbl = gtk_label_new(statusSummary_.c_str());
            gtk_label_set_line_wrap(GTK_LABEL(statusLbl), TRUE);
            gtk_widget_set_halign(statusLbl, GTK_ALIGN_START);
            gtk_style_context_add_class(gtk_widget_get_style_context(statusLbl), "pp-hint");
            gtk_box_pack_start(GTK_BOX(body2), statusLbl, FALSE, FALSE, 0);
        }

        GtkWidget* toolRow = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
        GtkWidget* btnWs = gtk_button_new_with_label(s.btnOpenWorkshop.c_str());
        GtkWidget* btnUpd = gtk_button_new_with_label(s.btnCheckUpdates.c_str());
        gtk_style_context_add_class(gtk_widget_get_style_context(btnWs), "pp-action-btn");
        gtk_style_context_add_class(gtk_widget_get_style_context(btnUpd), "pp-action-btn");
        connectSignal(btnWs, "clicked", [this]() { if (callbacks_.onOpenWorkshop) callbacks_.onOpenWorkshop(); });
        connectSignal(btnUpd, "clicked", [this]() { if (callbacks_.onCheckUpdates) callbacks_.onCheckUpdates(); });
        gtk_box_pack_start(GTK_BOX(toolRow), btnWs, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(toolRow), btnUpd, TRUE, TRUE, 0);
        gtk_box_pack_start(GTK_BOX(body2), toolRow, FALSE, FALSE, 4);

        gtk_stack_add_titled(GTK_STACK(stack_), page, "general", tabs[3].title.c_str());
    }

    // Bottom footer bar
    GtkWidget* footer = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 8);
    gtk_style_context_add_class(gtk_widget_get_style_context(footer), "pp-footer");
    GtkWidget* closeBtn = gtk_button_new_with_label(s.btnClose.c_str());
    gtk_style_context_add_class(gtk_widget_get_style_context(closeBtn), "pp-action-btn");
    connectSignal(closeBtn, "clicked", [this]() { close(); });
    gtk_box_pack_end(GTK_BOX(footer), closeBtn, FALSE, FALSE, 0);
    gtk_box_pack_start(GTK_BOX(rootBox_), footer, FALSE, FALSE, 0);

    syncWidgets(config_);
    gtk_stack_set_visible_child_name(GTK_STACK(stack_), activeTabName_.c_str());
}

void SettingsDialog::syncWidgets(const AppConfig& cfg) {
    syncing_ = true;

    const auto setCheck = [](GtkWidget* w, bool v) {
        if (w) gtk_toggle_button_set_active(GTK_TOGGLE_BUTTON(w), v ? TRUE : FALSE);
    };

    if (cmbBreed_) gtk_combo_box_set_active_id(GTK_COMBO_BOX(cmbBreed_), breedToId(cfg.breed).c_str());

    const int scalePct = static_cast<int>(std::round(clampScale(cfg.scale) * 100.0));
    if (sldScale_) gtk_range_set_value(GTK_RANGE(sldScale_), scalePct);
    if (lblScaleVal_) gtk_label_set_text(GTK_LABEL(lblScaleVal_), (std::to_string(scalePct) + "%").c_str());

    const int opacityPct = static_cast<int>(std::round(clampOpacity(cfg.opacity) * 100.0));
    if (sldOpacity_) gtk_range_set_value(GTK_RANGE(sldOpacity_), opacityPct);
    if (lblOpacityVal_) gtk_label_set_text(GTK_LABEL(lblOpacityVal_), (std::to_string(opacityPct) + "%").c_str());

    setCheck(chkFlip_, cfg.horizontalFlip);
    setCheck(chkSticker_, cfg.stickerOutline);
    setCheck(chkPeripherals_, cfg.showPeripherals);

    if (cmbKbTheme_) gtk_combo_box_set_active_id(GTK_COMBO_BOX(cmbKbTheme_), cfg.kbTheme.c_str());
    if (cmbRgbMode_) gtk_combo_box_set_active_id(GTK_COMBO_BOX(cmbRgbMode_), cfg.rgbMode.c_str());
    if (cmbAccessory_) gtk_combo_box_set_active_id(GTK_COMBO_BOX(cmbAccessory_), cfg.accessory.c_str());

    setCheck(chkBubbles_, cfg.showBubbles);
    setCheck(chkMouseBubbles_, cfg.mouseClickBubbles);
    if (cmbSoundProfile_) gtk_combo_box_set_active_id(GTK_COMBO_BOX(cmbSoundProfile_), cfg.soundProfile.c_str());

    const int volPct = static_cast<int>(std::round(clampDouble(cfg.soundVolume, 0.0, 1.0) * 100.0));
    if (sldVolume_) gtk_range_set_value(GTK_RANGE(sldVolume_), volPct);
    if (lblVolumeVal_) gtk_label_set_text(GTK_LABEL(lblVolumeVal_), (std::to_string(volPct) + "%").c_str());

    setCheck(chkHeadphones_, cfg.autoHeadphonesOnMusic);
    setCheck(chkAutoPant_, cfg.idleAutoPant);
    setCheck(chkHeadPat_, cfg.enableHeadPat);
    setCheck(chkLift_, cfg.enableLiftReaction);
    setCheck(chkIdleNap_, cfg.enableIdleNap);
    setCheck(chkFastMood_, cfg.enableFastTypingMood);

    setCheck(chkAlwaysOnTop_, cfg.alwaysOnTop);
    setCheck(chkClickThrough_, cfg.clickThrough);
    setCheck(chkHidden_, cfg.hidden);
    setCheck(chkObsGreen_, cfg.obsGreenScreen);

    setCheck(chkAutostart_, cfg.launchAtLogin);
    if (cmbLanguage_) gtk_combo_box_set_active_id(GTK_COMBO_BOX(cmbLanguage_), normalizeLanguage(cfg.language).c_str());

    syncing_ = false;
}

} // namespace potepup::linux_host

#endif // __linux__
