#!/usr/bin/env bash
set -euo pipefail

# PotePup Linux distro-agnostic installer (Arch / Fedora / openSUSE / NixOS / Debian / Ubuntu)
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

PREFIX="/usr/local"
USER_MODE=0
if [ "${1:-}" = "--user" ] || [ "$(id -u)" -ne 0 ]; then
    USER_MODE=1
    PREFIX="${HOME}/.local"
fi

BIN_SRC="$SCRIPT_DIR/bin/potepup"
[ -x "$BIN_SRC" ] || BIN_SRC="$SCRIPT_DIR/potepup"
if [ ! -x "$BIN_SRC" ]; then
    echo "[ERROR] potepup binary not found in $SCRIPT_DIR" >&2
    exit 1
fi

SHARE_SRC="$SCRIPT_DIR/share/potepup"
if [ ! -f "$SHARE_SRC/renderer/index.html" ]; then
    echo "[ERROR] renderer/index.html not found in $SHARE_SRC" >&2
    exit 1
fi

echo "==> Installing PotePup into ${PREFIX}..."
mkdir -p \
    "$PREFIX/bin" \
    "$PREFIX/share/potepup" \
    "$PREFIX/share/applications" \
    "$PREFIX/share/icons/hicolor/256x256/apps" \
    "$PREFIX/share/icons/hicolor/scalable/apps"

install -m 0755 "$BIN_SRC" "$PREFIX/bin/potepup"
rm -rf "$PREFIX/share/potepup/renderer" "$PREFIX/share/potepup/workshop"
cp -R "$SHARE_SRC/renderer" "$PREFIX/share/potepup/renderer"
if [ -d "$SHARE_SRC/workshop" ]; then
    cp -R "$SHARE_SRC/workshop" "$PREFIX/share/potepup/workshop"
fi

if [ -f "$SCRIPT_DIR/share/icons/hicolor/256x256/apps/potepup.png" ]; then
    install -m 0644 "$SCRIPT_DIR/share/icons/hicolor/256x256/apps/potepup.png" \
        "$PREFIX/share/icons/hicolor/256x256/apps/potepup.png"
fi
if [ -f "$SCRIPT_DIR/share/icons/hicolor/scalable/apps/potepup.svg" ]; then
    install -m 0644 "$SCRIPT_DIR/share/icons/hicolor/scalable/apps/potepup.svg" \
        "$PREFIX/share/icons/hicolor/scalable/apps/potepup.svg"
fi

sed "s|Exec=/usr/bin/potepup|Exec=${PREFIX}/bin/potepup|g" \
    "$SCRIPT_DIR/share/applications/potepup.desktop" \
    > "$PREFIX/share/applications/potepup.desktop"
chmod 0644 "$PREFIX/share/applications/potepup.desktop"

if [ "$USER_MODE" -eq 0 ] && [ -f "$SCRIPT_DIR/99-potepup-input-uaccess.rules" ]; then
    mkdir -p /lib/udev/rules.d
    install -m 0644 "$SCRIPT_DIR/99-potepup-input-uaccess.rules" \
        /lib/udev/rules.d/99-potepup-input-uaccess.rules
    if command -v udevadm >/dev/null 2>&1; then
        udevadm control --reload-rules 2>/dev/null || true
        udevadm trigger --subsystem-match=input 2>/dev/null || true
    fi
fi

if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$PREFIX/share/applications" 2>/dev/null || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f -t "$PREFIX/share/icons/hicolor" 2>/dev/null || true
fi

echo "==> PotePup installed successfully! Run: ${PREFIX}/bin/potepup"
if [ "$USER_MODE" -eq 1 ]; then
    echo "    Tip: For system-wide install + udev input rules, run: sudo ./install.sh"
fi
