#!/usr/bin/env bash
set -euo pipefail

# Builds standard Debian/Ubuntu/Deepin .deb package:
#   dist/PotePup-Linux-<amd64|arm64>.deb

ROOT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$ROOT/../.." && pwd)"
RENDERER_SRC="${POTEPUP_RENDERER_SRC:-$REPO_ROOT/app/renderer}"
WORKSHOP_SRC="${POTEPUP_WORKSHOP_SRC:-$REPO_ROOT/workshop}"
VERSION="${1:-0.2.0}"
ARCH="${2:-$(dpkg --print-architecture)}"
BIN_PATH="$ROOT/build/potepup"

if [ ! -x "$BIN_PATH" ]; then
    "$ROOT/build.sh"
fi

if [ ! -f "$RENDERER_SRC/index.html" ]; then
    echo "[ERROR] Renderer source not found at $RENDERER_SRC/index.html" >&2
    exit 1
fi

PKG_DIR="$(mktemp -d)"
trap 'rm -rf "$PKG_DIR"' EXIT

mkdir -p \
    "$PKG_DIR/DEBIAN" \
    "$PKG_DIR/usr/bin" \
    "$PKG_DIR/usr/share/potepup" \
    "$PKG_DIR/usr/share/applications" \
    "$PKG_DIR/usr/share/icons/hicolor/256x256/apps" \
    "$PKG_DIR/usr/share/icons/hicolor/scalable/apps" \
    "$PKG_DIR/usr/share/doc/potepup" \
    "$PKG_DIR/lib/udev/rules.d"

cp "$BIN_PATH" "$PKG_DIR/usr/bin/potepup"
cp -R "$RENDERER_SRC" "$PKG_DIR/usr/share/potepup/renderer"
rm -rf \
    "$PKG_DIR/usr/share/potepup/renderer/assets/pets" \
    "$PKG_DIR/usr/share/potepup/renderer/assets/nano_clean" \
    "$PKG_DIR/usr/share/potepup/renderer/screenshots" \
    "$PKG_DIR/usr/share/potepup/renderer/scripts" \
    "$PKG_DIR/usr/share/potepup/renderer/assets/potepup-app-icon-1024.png" \
    "$PKG_DIR/usr/share/potepup/renderer/js/breed_vectors.js"

if [ -f "$WORKSHOP_SRC/index.html" ]; then
    mkdir -p "$PKG_DIR/usr/share/potepup/workshop"
    for wf in index.html workshop.css workshop.js brand-icon.png sponsor-qr.webp; do
        if [ -f "$WORKSHOP_SRC/$wf" ]; then
            cp "$WORKSHOP_SRC/$wf" "$PKG_DIR/usr/share/potepup/workshop/$wf"
        fi
    done
    sed 's|data-renderer-base=""|data-renderer-base="../renderer/js/"|g' \
        "$PKG_DIR/usr/share/potepup/workshop/index.html" > "$PKG_DIR/usr/share/potepup/workshop/index.html.tmp"
    mv "$PKG_DIR/usr/share/potepup/workshop/index.html.tmp" "$PKG_DIR/usr/share/potepup/workshop/index.html"
fi

cp "$ROOT/potepup.desktop" "$PKG_DIR/usr/share/applications/potepup.desktop"
[ -f "$ROOT/potepup.png" ] && cp "$ROOT/potepup.png" "$PKG_DIR/usr/share/icons/hicolor/256x256/apps/potepup.png"
[ -f "$ROOT/potepup.svg" ] && cp "$ROOT/potepup.svg" "$PKG_DIR/usr/share/icons/hicolor/scalable/apps/potepup.svg"
cp "$ROOT/99-potepup-input-uaccess.rules" "$PKG_DIR/lib/udev/rules.d/99-potepup-input-uaccess.rules"
[ -f "$REPO_ROOT/LICENSE" ] && cp "$REPO_ROOT/LICENSE" "$PKG_DIR/usr/share/doc/potepup/LICENSE"
cp "$ROOT/安装说明.txt" "$PKG_DIR/usr/share/doc/potepup/安装说明.txt"
cp "$ROOT/INSTALL.en.txt" "$PKG_DIR/usr/share/doc/potepup/INSTALL.en.txt"

INSTALLED_KB="$(du -sk "$PKG_DIR/usr" "$PKG_DIR/lib" | awk '{s+=$1} END {print s}')"

cat > "$PKG_DIR/DEBIAN/control" <<EOF
Package: potepup
Version: ${VERSION}
Section: utils
Priority: optional
Architecture: ${ARCH}
Installed-Size: ${INSTALLED_KB}
Depends: libc6 (>= 2.28), libgtk-3-0 (>= 3.22) | libgtk-3-0t64, libwebkit2gtk-4.1-0 | libwebkit2gtk-4.0-37, libx11-6, libxi6, udev | systemd
Recommends: libxtst6, libayatana-appindicator3-1 | libappindicator3-1, pulseaudio-utils | pipewire-pulse
Maintainer: chanke17 <153577001+chanke17@users.noreply.github.com>
Homepage: https://github.com/chanke17/PotePup
Description: PotePup native desktop dog companion
 Lightweight transparent floating desktop companion featuring 6 original hand-drawn
 dog breeds, mechanical keyboard & mouse animations, music headphone detection,
 interactive frisbee fetch, offline 14-zone skin workshop, and OBS green-screen mode.
 Runtime-loads WebKit2GTK 4.1 or 4.0 for broad Ubuntu, Debian, Deepin, UOS, and Kylin support.
EOF

cat > "$PKG_DIR/DEBIAN/postinst" <<'EOF'
#!/bin/sh
set -e
if command -v udevadm >/dev/null 2>&1; then
    udevadm control --reload-rules >/dev/null 2>&1 || true
    udevadm trigger --subsystem-match=input >/dev/null 2>&1 || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f -t /usr/share/icons/hicolor >/dev/null 2>&1 || true
fi
exit 0
EOF

cat > "$PKG_DIR/DEBIAN/postrm" <<'EOF'
#!/bin/sh
set -e
if command -v udevadm >/dev/null 2>&1; then
    udevadm control --reload-rules >/dev/null 2>&1 || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f -t /usr/share/icons/hicolor >/dev/null 2>&1 || true
fi
exit 0
EOF

chmod -R u=rwX,go=rX "$PKG_DIR"
chmod 0755 "$PKG_DIR/DEBIAN/postinst" "$PKG_DIR/DEBIAN/postrm" "$PKG_DIR/usr/bin/potepup"

mkdir -p "$ROOT/dist"
OUT_DEB="$ROOT/dist/PotePup-Linux-${ARCH}.deb"
dpkg-deb --build --root-owner-group "$PKG_DIR" "$OUT_DEB"
echo "==> Packaged standard Linux .deb: $OUT_DEB ($(du -h "$OUT_DEB" | cut -f1))"
