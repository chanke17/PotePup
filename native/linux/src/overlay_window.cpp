#include "overlay_window.h"

#ifdef __linux__

#include <cairo/cairo.h>
#include <cmath>

namespace potepup::linux_host {

OverlayWindow::OverlayWindow() = default;

OverlayWindow::~OverlayWindow() {
    destroy();
}

bool OverlayWindow::create(const AppConfig& cfg, GtkWidget* webViewWidget, OverlayCallbacks callbacks) {
    callbacks_ = std::move(callbacks);
    webView_ = webViewWidget;
    scale_ = clampScale(cfg.scale);
    opacity_ = clampOpacity(cfg.opacity);
    alwaysOnTop_ = cfg.alwaysOnTop;
    clickThrough_ = cfg.clickThrough;
    hidden_ = cfg.hidden;
    obsGreenScreen_ = cfg.obsGreenScreen;

    window_ = gtk_window_new(GTK_WINDOW_TOPLEVEL);
    if (!window_) return false;

    gtk_window_set_title(GTK_WINDOW(window_), "PotePup");
    gtk_window_set_decorated(GTK_WINDOW(window_), FALSE);
    gtk_window_set_keep_above(GTK_WINDOW(window_), alwaysOnTop_ ? TRUE : FALSE);
    gtk_window_set_resizable(GTK_WINDOW(window_), FALSE);
    gtk_window_set_skip_taskbar_hint(GTK_WINDOW(window_), obsGreenScreen_ ? FALSE : TRUE);
    gtk_window_set_skip_pager_hint(GTK_WINDOW(window_), obsGreenScreen_ ? FALSE : TRUE);
    gtk_window_set_type_hint(GTK_WINDOW(window_),
                             obsGreenScreen_ ? GDK_WINDOW_TYPE_HINT_NORMAL : GDK_WINDOW_TYPE_HINT_UTILITY);
    gtk_window_set_accept_focus(GTK_WINDOW(window_), FALSE);
    gtk_widget_set_app_paintable(window_, TRUE);
    applyVisual();

    const Size2D envSz = envelopeSize();
    gtk_window_set_default_size(GTK_WINDOW(window_),
                                static_cast<int>(envSz.width),
                                static_cast<int>(envSz.height));
    gtk_widget_set_size_request(window_,
                                static_cast<int>(envSz.width),
                                static_cast<int>(envSz.height));

    if (webView_) {
        gtk_container_add(GTK_CONTAINER(window_), webView_);
        gtk_widget_add_events(webView_,
                              GDK_BUTTON_PRESS_MASK | GDK_BUTTON_RELEASE_MASK |
                              GDK_POINTER_MOTION_MASK | GDK_SCROLL_MASK | GDK_SMOOTH_SCROLL_MASK);
        g_signal_connect(webView_, "button-press-event", G_CALLBACK(&OverlayWindow::onButtonPress), this);
        g_signal_connect(webView_, "button-release-event", G_CALLBACK(&OverlayWindow::onButtonRelease), this);
        g_signal_connect(webView_, "motion-notify-event", G_CALLBACK(&OverlayWindow::onMotionNotify), this);
        g_signal_connect(webView_, "scroll-event", G_CALLBACK(&OverlayWindow::onScrollEvent), this);
    }

    gtk_widget_add_events(window_,
                          GDK_BUTTON_PRESS_MASK | GDK_BUTTON_RELEASE_MASK |
                          GDK_POINTER_MOTION_MASK | GDK_SCROLL_MASK | GDK_SMOOTH_SCROLL_MASK);
    g_signal_connect(window_, "draw", G_CALLBACK(&OverlayWindow::onDraw), this);
    g_signal_connect(window_, "screen-changed", G_CALLBACK(&OverlayWindow::onScreenChanged), this);
    g_signal_connect(window_, "destroy", G_CALLBACK(&OverlayWindow::onWindowDestroy), this);

    // Compute initial position
    const Rect2D work = currentMonitorWorkArea();
    const double ratio = visualRatioForScale(scale_);
    const Size2D visSz{envSz.width * ratio, envSz.height * ratio};
    const Point2D visOrigin = cfg.hasSavedPosition
        ? clampOriginToBounds({static_cast<double>(cfg.windowX), static_cast<double>(cfg.windowY)}, visSz, work)
        : defaultVisibleOriginBottomRight(visSz, work);
    const Point2D envOrigin = envelopeOriginForVisibleOrigin(visOrigin, scale_, envSz);

    gtk_widget_set_opacity(window_, opacity_);
    gtk_widget_show_all(window_);
    gtk_window_move(GTK_WINDOW(window_), static_cast<int>(envOrigin.x), static_cast<int>(envOrigin.y));

    if (hidden_) {
        gtk_widget_hide(window_);
    }
    updateInputShape();
    return true;
}

void OverlayWindow::destroy() {
    if (window_) {
        gtk_widget_destroy(window_);
        window_ = nullptr;
        webView_ = nullptr;
    }
}

void OverlayWindow::applyVisual() {
    if (!window_) return;
    GdkScreen* screen = gtk_widget_get_screen(window_);
    if (!screen) return;
    GdkVisual* visual = gdk_screen_get_rgba_visual(screen);
    if (visual && gdk_screen_is_composited(screen)) {
        gtk_widget_set_visual(window_, visual);
    }
}

Rect2D OverlayWindow::envelopeRect() const {
    if (!window_) return {};
    int x = 0, y = 0, w = 0, h = 0;
    gtk_window_get_position(GTK_WINDOW(window_), &x, &y);
    gtk_window_get_size(GTK_WINDOW(window_), &w, &h);
    return {static_cast<double>(x), static_cast<double>(y),
            static_cast<double>(w), static_cast<double>(h)};
}

Rect2D OverlayWindow::currentMonitorWorkArea() const {
    GdkDisplay* display = gdk_display_get_default();
    if (!display) return {0.0, 0.0, 1920.0, 1040.0};

    GdkMonitor* mon = nullptr;
    if (window_ && gtk_widget_get_window(window_)) {
        mon = gdk_display_get_monitor_at_window(display, gtk_widget_get_window(window_));
    }
    if (!mon) mon = gdk_display_get_primary_monitor(display);
    if (!mon) mon = gdk_display_get_monitor(display, 0);
    if (!mon) return {0.0, 0.0, 1920.0, 1040.0};

    GdkRectangle wa{};
    gdk_monitor_get_workarea(mon, &wa);
    return {static_cast<double>(wa.x), static_cast<double>(wa.y),
            static_cast<double>(wa.width), static_cast<double>(wa.height)};
}

Size2D OverlayWindow::currentMonitorSize() const {
    GdkDisplay* display = gdk_display_get_default();
    if (!display) return {1920.0, 1080.0};

    GdkMonitor* mon = nullptr;
    if (window_ && gtk_widget_get_window(window_)) {
        mon = gdk_display_get_monitor_at_window(display, gtk_widget_get_window(window_));
    }
    if (!mon) mon = gdk_display_get_primary_monitor(display);
    if (!mon) mon = gdk_display_get_monitor(display, 0);
    if (!mon) return {1920.0, 1080.0};

    GdkRectangle geo{};
    gdk_monitor_get_geometry(mon, &geo);
    return {static_cast<double>(geo.width), static_cast<double>(geo.height)};
}

void OverlayWindow::moveAndResize(int x, int y, int width, int height) {
    if (!window_) return;
    gtk_widget_set_size_request(window_, width, height);
    gtk_window_resize(GTK_WINDOW(window_), width, height);
    gtk_window_move(GTK_WINDOW(window_), x, y);
}

void OverlayWindow::setScale(double scale) {
    scale_ = clampScale(scale);
    if (!window_ || arenaExpanded_) return;

    const Rect2D curEnv = envelopeRect();
    const Rect2D vis = visiblePetRect(curEnv, scale_);
    const Rect2D work = currentMonitorWorkArea();
    const Point2D clampedVis = clampOriginToBounds({vis.x, vis.y}, {vis.width, vis.height}, work);
    if (std::abs(clampedVis.x - vis.x) > 0.5 || std::abs(clampedVis.y - vis.y) > 0.5) {
        const Point2D newEnv = envelopeOriginForVisibleOrigin(clampedVis, scale_, {curEnv.width, curEnv.height});
        gtk_window_move(GTK_WINDOW(window_), static_cast<int>(newEnv.x), static_cast<int>(newEnv.y));
        if (callbacks_.onPositionChanged) {
            callbacks_.onPositionChanged(static_cast<int>(std::round(clampedVis.x)),
                                         static_cast<int>(std::round(clampedVis.y)));
        }
    }
    updateInputShape();
}

void OverlayWindow::setOpacity(double opacity) {
    opacity_ = clampOpacity(opacity);
    if (window_) {
        gtk_widget_set_opacity(window_, opacity_);
    }
}

void OverlayWindow::setAlwaysOnTop(bool alwaysOnTop) {
    alwaysOnTop_ = alwaysOnTop;
    if (window_) {
        gtk_window_set_keep_above(GTK_WINDOW(window_), alwaysOnTop_ ? TRUE : FALSE);
    }
}

void OverlayWindow::setClickThrough(bool enabled) {
    clickThrough_ = enabled;
    updateInputShape();
}

void OverlayWindow::setHidden(bool hidden) {
    hidden_ = hidden;
    if (!window_) return;
    if (hidden_) gtk_widget_hide(window_);
    else {
        gtk_widget_show_all(window_);
        updateInputShape();
    }
}

void OverlayWindow::setObsGreenScreen(bool enabled) {
    obsGreenScreen_ = enabled;
    if (!window_) return;
    gtk_window_set_skip_taskbar_hint(GTK_WINDOW(window_), obsGreenScreen_ ? FALSE : TRUE);
    gtk_window_set_skip_pager_hint(GTK_WINDOW(window_), obsGreenScreen_ ? FALSE : TRUE);
    gtk_window_set_type_hint(GTK_WINDOW(window_),
                             obsGreenScreen_ ? GDK_WINDOW_TYPE_HINT_NORMAL : GDK_WINDOW_TYPE_HINT_UTILITY);
    updateInputShape();
    gtk_widget_queue_draw(window_);
}

void OverlayWindow::setAltModifierPressed(bool altPressed) {
    if (altPressed_ == altPressed) return;
    altPressed_ = altPressed;
    if (clickThrough_ && !arenaExpanded_) {
        updateInputShape();
    }
}

void OverlayWindow::resetPosition() {
    if (!window_) return;
    if (arenaExpanded_) collapseFrisbeeArena();

    const Rect2D work = currentMonitorWorkArea();
    const Size2D envSz = envelopeSize();
    const double ratio = visualRatioForScale(scale_);
    const Size2D visSz{envSz.width * ratio, envSz.height * ratio};
    const Point2D visOrigin = defaultVisibleOriginBottomRight(visSz, work);
    const Point2D envOrigin = envelopeOriginForVisibleOrigin(visOrigin, scale_, envSz);

    moveAndResize(static_cast<int>(envOrigin.x), static_cast<int>(envOrigin.y),
                  static_cast<int>(envSz.width), static_cast<int>(envSz.height));
    updateInputShape();
    if (callbacks_.onPositionChanged) {
        callbacks_.onPositionChanged(static_cast<int>(std::round(visOrigin.x)),
                                     static_cast<int>(std::round(visOrigin.y)));
    }
}

void OverlayWindow::expandFrisbeeArena(bool grabbing) {
    if (!window_) return;
    if (!arenaExpanded_) {
        savedHomeEnvelope_ = envelopeRect();
        arenaExpanded_ = true;
    }
    arenaChasing_ = !grabbing;
    const Rect2D work = currentMonitorWorkArea();
    moveAndResize(static_cast<int>(work.x), static_cast<int>(work.y),
                  static_cast<int>(work.width), static_cast<int>(work.height));
    updateInputShape();
}

void OverlayWindow::setFrisbeeChasingClickThrough() {
    if (!arenaExpanded_) return;
    arenaChasing_ = true;
    updateInputShape();
}

void OverlayWindow::collapseFrisbeeArena() {
    if (!window_ || !arenaExpanded_) return;
    arenaExpanded_ = false;
    arenaChasing_ = false;
    moveAndResize(static_cast<int>(savedHomeEnvelope_.x), static_cast<int>(savedHomeEnvelope_.y),
                  static_cast<int>(savedHomeEnvelope_.width), static_cast<int>(savedHomeEnvelope_.height));
    updateInputShape();
}

void OverlayWindow::updateInputShape() {
    if (!window_) return;
    GdkWindow* gdkWin = gtk_widget_get_window(window_);
    if (!gdkWin) return;

    if (arenaExpanded_) {
        if (arenaChasing_) {
            cairo_region_t* empty = cairo_region_create();
            gdk_window_input_shape_combine_region(gdkWin, empty, 0, 0);
            cairo_region_destroy(empty);
        } else {
            gdk_window_input_shape_combine_region(gdkWin, nullptr, 0, 0);
        }
        return;
    }

    if (obsGreenScreen_) {
        gdk_window_input_shape_combine_region(gdkWin, nullptr, 0, 0);
        return;
    }

    if (clickThrough_ && !altPressed_ && !dragging_) {
        cairo_region_t* empty = cairo_region_create();
        gdk_window_input_shape_combine_region(gdkWin, empty, 0, 0);
        cairo_region_destroy(empty);
        return;
    }

    // Normal mode (or Alt temporary drag unlock): restrict hit region strictly to the scaled
    // visible pet interactive core so transparent outer 1.5x envelope margins pass clicks through.
    const Rect2D localEnv{0.0, 0.0, StageConstants::kLogicalCanvasWidth, StageConstants::kLogicalCanvasHeight};
    const Rect2D vis = visiblePetRect(localEnv, scale_);
    cairo_rectangle_int_t coreRect{};
    coreRect.x = static_cast<int>(std::floor(vis.x + vis.width * 0.04));
    coreRect.y = static_cast<int>(std::floor(vis.y + vis.height * 0.03));
    coreRect.width = std::max(1, static_cast<int>(std::ceil(vis.width * 0.92)));
    coreRect.height = std::max(1, static_cast<int>(std::ceil(vis.height * 0.95)));

    cairo_region_t* region = cairo_region_create_rectangle(&coreRect);
    gdk_window_input_shape_combine_region(gdkWin, region, 0, 0);
    cairo_region_destroy(region);
}

gboolean OverlayWindow::onDraw(GtkWidget*, cairo_t* cr, gpointer userData) {
    auto* self = static_cast<OverlayWindow*>(userData);
    cairo_save(cr);
    cairo_set_operator(cr, CAIRO_OPERATOR_SOURCE);
    if (self && self->obsGreenScreen_) {
        cairo_set_source_rgba(cr, 0.0, 1.0, 0.0, 1.0);
    } else {
        cairo_set_source_rgba(cr, 0.0, 0.0, 0.0, 0.0);
    }
    cairo_paint(cr);
    cairo_restore(cr);
    return FALSE; // Allow child WebKitWebView to composite on top
}

void OverlayWindow::onScreenChanged(GtkWidget*, GdkScreen*, gpointer userData) {
    auto* self = static_cast<OverlayWindow*>(userData);
    if (self) self->applyVisual();
}

gboolean OverlayWindow::onButtonPress(GtkWidget*, GdkEventButton* event, gpointer userData) {
    auto* self = static_cast<OverlayWindow*>(userData);
    if (!self || !event || self->arenaExpanded_) return FALSE;

    if (event->button == 3) {
        if (self->callbacks_.onRightClick) self->callbacks_.onRightClick(event);
        return TRUE;
    }

    if (event->button == 1) {
        const bool altDown = (event->state & GDK_MOD1_MASK) != 0 || self->altPressed_;
        if (self->clickThrough_ && !altDown) return FALSE;

        const Rect2D env = self->envelopeRect();
        const Point2D rootPt{event->x_root, event->y_root};
        // Pass desk mini-frisbee prop clicks directly into WebKit2GTK unless Alt is held
        if (!altDown && isPointInDeskFrisbeePropInEnvelope(rootPt, env, self->scale_)) {
            return FALSE;
        }

        self->dragging_ = true;
        self->dragStartRootX_ = event->x_root;
        self->dragStartRootY_ = event->y_root;
        self->dragStartWinX_ = env.x;
        self->dragStartWinY_ = env.y;
        if (self->callbacks_.onDragStateChanged) self->callbacks_.onDragStateChanged(true);
        return TRUE;
    }
    return FALSE;
}

gboolean OverlayWindow::onButtonRelease(GtkWidget*, GdkEventButton* event, gpointer userData) {
    auto* self = static_cast<OverlayWindow*>(userData);
    if (!self || !event) return FALSE;
    if (event->button == 1 && self->dragging_) {
        self->dragging_ = false;
        if (self->callbacks_.onDragStateChanged) self->callbacks_.onDragStateChanged(false);
        const Rect2D vis = visiblePetRect(self->envelopeRect(), self->scale_);
        if (self->callbacks_.onPositionChanged) {
            self->callbacks_.onPositionChanged(static_cast<int>(std::round(vis.x)),
                                               static_cast<int>(std::round(vis.y)));
        }
        self->updateInputShape();
        return TRUE;
    }
    return FALSE;
}

gboolean OverlayWindow::onMotionNotify(GtkWidget*, GdkEventMotion* event, gpointer userData) {
    auto* self = static_cast<OverlayWindow*>(userData);
    if (!self || !event || !self->dragging_) return FALSE;

    const Rect2D curEnv = self->envelopeRect();
    const double dx = event->x_root - self->dragStartRootX_;
    const double dy = event->y_root - self->dragStartRootY_;
    const Rect2D proposedEnv{self->dragStartWinX_ + dx, self->dragStartWinY_ + dy, curEnv.width, curEnv.height};
    const Rect2D proposedVis = visiblePetRect(proposedEnv, self->scale_);
    const Rect2D work = self->currentMonitorWorkArea();
    const Point2D clampedVis = clampOriginToBounds({proposedVis.x, proposedVis.y},
                                                   {proposedVis.width, proposedVis.height}, work);
    const Point2D clampedEnv = envelopeOriginForVisibleOrigin(clampedVis, self->scale_, {curEnv.width, curEnv.height});
    gtk_window_move(GTK_WINDOW(self->window_), static_cast<int>(clampedEnv.x), static_cast<int>(clampedEnv.y));
    return TRUE;
}

gboolean OverlayWindow::onScrollEvent(GtkWidget*, GdkEventScroll* event, gpointer userData) {
    auto* self = static_cast<OverlayWindow*>(userData);
    if (!self || !event || self->arenaExpanded_) return FALSE;

    double step = 0.0;
    if (event->direction == GDK_SCROLL_UP) step = 0.05;
    else if (event->direction == GDK_SCROLL_DOWN) step = -0.05;
    else if (event->direction == GDK_SCROLL_SMOOTH) {
        if (event->delta_y < -0.05) step = 0.05;
        else if (event->delta_y > 0.05) step = -0.05;
    }

    if (step != 0.0 && self->callbacks_.onWheelZoom) {
        self->callbacks_.onWheelZoom(clampScale(self->scale_ + step));
        return TRUE;
    }
    return FALSE;
}

void OverlayWindow::onWindowDestroy(GtkWidget*, gpointer userData) {
    auto* self = static_cast<OverlayWindow*>(userData);
    if (self && self->callbacks_.onDestroy) {
        self->callbacks_.onDestroy();
    }
}

} // namespace potepup::linux_host

#endif // __linux__
