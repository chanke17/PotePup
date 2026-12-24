#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$ROOT/../.." && pwd)"
RENDERER_SRC="${POTEPUP_RENDERER_SRC:-$REPO_ROOT/app/renderer}"
VERSION="${1:-0.2.0}"
ARCH="$(dpkg --print-architecture)"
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
    "$PKG_DIR/usr/share/icons/hicolor/scalable/apps"

cp "$BIN_PATH" "$PKG_DIR/usr/bin/potepup"
chmod 755 "$PKG_DIR/usr/bin/potepup"
cp -R "$RENDERER_SRC" "$PKG_DIR/usr/share/potepup/renderer"
cp "$ROOT/potepup.desktop" "$PKG_DIR/usr/share/applications/potepup.desktop"
cp "$ROOT/potepup.svg" "$PKG_DIR/usr/share/icons/hicolor/scalable/apps/potepup.svg"

INSTALLED_KB="$(du -sk "$PKG_DIR/usr" | cut -f1)"

# Compatible across Ubuntu 20.04-24.04 (t64 transition), Debian 10-13, Deepin, UnionTech UOS, and Kylin OS.
cat > "$PKG_DIR/DEBIAN/control" <<EOF
Package: potepup
Version: ${VERSION}
Section: utils
Priority: optional
Architecture: ${ARCH}
Installed-Size: ${INSTALLED_KB}
Depends: libc6 (>= 2.28), libgtk-3-0 (>= 3.22) | libgtk-3-0t64, libcairo2, libx11-6, libwebkit2gtk-4.1-0 | libwebkit2gtk-4.0-37
Recommends: libxtst6, libayatana-appindicator3-1 | libappindicator3-1, pulseaudio-utils | pipewire-pulse
Maintainer: chanke17 <chanke17@users.noreply.github.com>
Homepage: https://github.com/chanke17/PotePup
Description: PotePup native desktop dog companion
 Lightweight transparent floating desktop companion featuring 5 original dog
 breeds, mechanical keyboard & mouse animations, music headphone detection,
 interactive frisbee fetch, and OBS green-screen capture mode.
 Compatible with Ubuntu, Debian, Deepin, UnionTech UOS, and Kylin OS.
EOF

chmod -R u=rwX,go=rX "$PKG_DIR"
chmod 755 "$PKG_DIR/usr/bin/potepup"

mkdir -p "$ROOT/dist"
OUT_DEB="$ROOT/dist/PotePup-v${VERSION}-Linux-${ARCH}.deb"
dpkg-deb --build --root-owner-group "$PKG_DIR" "$OUT_DEB"
echo "==> Packaged .deb installer: $OUT_DEB ($(du -h "$OUT_DEB" | cut -f1))"
