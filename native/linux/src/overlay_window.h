#pragma once

#include "config.h"
#include "core_logic.h"

#include <functional>

#ifdef __linux__
#include <gtk/gtk.h>
#endif

namespace potepup::linux_host {

#ifdef __linux__

struct OverlayCallbacks {
    std::function<void(double newScale)> onWheelZoom;
    std::function<void(int newVisibleX, int newVisibleY)> onPositionChanged;
    std::function<void(bool dragging)> onDragStateChanged;
    std::function<void(GdkEventButton* event)> onRightClick;
    std::function<void()> onDestroy;
};

class OverlayWindow {
public:
    OverlayWindow();
    ~OverlayWindow();

    OverlayWindow(const OverlayWindow&) = delete;
    OverlayWindow& operator=(const OverlayWindow&) = delete;

    bool create(const AppConfig& cfg, GtkWidget* webViewWidget, OverlayCallbacks callbacks);
    void destroy();

    GtkWidget* widget() const { return window_; }
    Rect2D envelopeRect() const;
    Rect2D currentMonitorWorkArea() const;
    Size2D currentMonitorSize() const;

    void setScale(double scale);
    void setOpacity(double opacity);
    void setAlwaysOnTop(bool alwaysOnTop);
    void setClickThrough(bool enabled);
    void setHidden(bool hidden);
    void setObsGreenScreen(bool enabled);
    void setAltModifierPressed(bool altPressed);
    void resetPosition();

    void expandFrisbeeArena(bool grabbing);
    void setFrisbeeChasingClickThrough();
    void collapseFrisbeeArena();
    bool isFrisbeeArenaExpanded() const { return arenaExpanded_; }

    void updateInputShape();

private:
    static gboolean onDraw(GtkWidget* widget, cairo_t* cr, gpointer userData);
    static void onScreenChanged(GtkWidget* widget, GdkScreen* oldScreen, gpointer userData);
    static gboolean onButtonPress(GtkWidget* widget, GdkEventButton* event, gpointer userData);
    static gboolean onButtonRelease(GtkWidget* widget, GdkEventButton* event, gpointer userData);
    static gboolean onMotionNotify(GtkWidget* widget, GdkEventMotion* event, gpointer userData);
    static gboolean onScrollEvent(GtkWidget* widget, GdkEventScroll* event, gpointer userData);
    static void onWindowDestroy(GtkWidget* widget, gpointer userData);

    void applyVisual();
    void moveAndResize(int x, int y, int width, int height);

    GtkWidget* window_ = nullptr;
    GtkWidget* webView_ = nullptr;
    OverlayCallbacks callbacks_;

    double scale_ = 1.0;
    double opacity_ = 1.0;
    bool alwaysOnTop_ = true;
    bool clickThrough_ = false;
    bool hidden_ = false;
    bool obsGreenScreen_ = false;
    bool altPressed_ = false;

    bool dragging_ = false;
    double dragStartRootX_ = 0.0;
    double dragStartRootY_ = 0.0;
    double dragStartWinX_ = 0.0;
    double dragStartWinY_ = 0.0;

    bool arenaExpanded_ = false;
    bool arenaChasing_ = false;
    Rect2D savedHomeEnvelope_{};
};

#endif // __linux__

} // namespace potepup::linux_host
