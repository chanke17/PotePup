#!/usr/bin/env bash
set -euo pipefail

# PotePup Linux uninstaller (removes either user ~/.local or system /usr/local install)
PREFIX="/usr/local"
USER_MODE=0
if [ "${1:-}" = "--user" ] || [ "$(id -u)" -ne 0 ]; then
    USER_MODE=1
    PREFIX="${HOME}/.local"
fi

echo "==> Removing PotePup from ${PREFIX}..."
rm -f "$PREFIX/bin/potepup"
rm -rf "$PREFIX/share/potepup"
rm -f "$PREFIX/share/applications/potepup.desktop"
rm -f "$PREFIX/share/icons/hicolor/256x256/apps/potepup.png"
rm -f "$PREFIX/share/icons/hicolor/scalable/apps/potepup.svg"
rm -f "${XDG_CONFIG_HOME:-$HOME/.config}/autostart/potepup.desktop"

if [ "$USER_MODE" -eq 0 ]; then
    rm -f /lib/udev/rules.d/99-potepup-input-uaccess.rules
    if command -v udevadm >/dev/null 2>&1; then
        udevadm control --reload-rules 2>/dev/null || true
    fi
fi

if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database "$PREFIX/share/applications" 2>/dev/null || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f -t "$PREFIX/share/icons/hicolor" 2>/dev/null || true
fi

echo "==> PotePup uninstalled cleanly."
