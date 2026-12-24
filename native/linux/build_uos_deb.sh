#!/usr/bin/env bash
set -euo pipefail

# Builds UnionTech UOS / Kylin OS compliant /opt/apps/com.chanke.potepup .deb package:
#   dist/PotePup-UOS-<amd64|arm64>.deb

ROOT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$ROOT/../.." && pwd)"
RENDERER_SRC="${POTEPUP_RENDERER_SRC:-$REPO_ROOT/app/renderer}"
WORKSHOP_SRC="${POTEPUP_WORKSHOP_SRC:-$REPO_ROOT/workshop}"
VERSION="${1:-0.2.0}"
ARCH="${2:-$(dpkg --print-architecture)}"
APP_ID="com.chanke.potepup"
APP_ROOT="opt/apps/${APP_ID}"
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
    "$PKG_DIR/$APP_ROOT/entries/applications" \
    "$PKG_DIR/$APP_ROOT/entries/icons/hicolor/256x256/apps" \
    "$PKG_DIR/$APP_ROOT/entries/icons/hicolor/scalable/apps" \
    "$PKG_DIR/$APP_ROOT/files/bin" \
    "$PKG_DIR/$APP_ROOT/files/share/potepup" \
    "$PKG_DIR/$APP_ROOT/files/share/doc/potepup" \
    "$PKG_DIR/lib/udev/rules.d"

# 1. Binary & bundled renderer + offline workshop
cp "$BIN_PATH" "$PKG_DIR/$APP_ROOT/files/bin/potepup"
cp -R "$RENDERER_SRC" "$PKG_DIR/$APP_ROOT/files/share/potepup/renderer"
rm -rf \
    "$PKG_DIR/$APP_ROOT/files/share/potepup/renderer/assets/pets" \
    "$PKG_DIR/$APP_ROOT/files/share/potepup/renderer/assets/nano_clean" \
    "$PKG_DIR/$APP_ROOT/files/share/potepup/renderer/screenshots" \
    "$PKG_DIR/$APP_ROOT/files/share/potepup/renderer/scripts" \
    "$PKG_DIR/$APP_ROOT/files/share/potepup/renderer/assets/potepup-app-icon-1024.png" \
    "$PKG_DIR/$APP_ROOT/files/share/potepup/renderer/js/breed_vectors.js"

if [ -f "$WORKSHOP_SRC/index.html" ]; then
    mkdir -p "$PKG_DIR/$APP_ROOT/files/share/potepup/workshop"
    for wf in index.html workshop.css workshop.js brand-icon.png sponsor-qr.webp; do
        if [ -f "$WORKSHOP_SRC/$wf" ]; then
            cp "$WORKSHOP_SRC/$wf" "$PKG_DIR/$APP_ROOT/files/share/potepup/workshop/$wf"
        fi
    done
    sed 's|data-renderer-base=""|data-renderer-base="../renderer/js/"|g' \
        "$PKG_DIR/$APP_ROOT/files/share/potepup/workshop/index.html" \
        > "$PKG_DIR/$APP_ROOT/files/share/potepup/workshop/index.html.tmp"
    mv "$PKG_DIR/$APP_ROOT/files/share/potepup/workshop/index.html.tmp" \
       "$PKG_DIR/$APP_ROOT/files/share/potepup/workshop/index.html"
fi

# 2. UOS /opt/apps/com.chanke.potepup/info JSON manifest
cat > "$PKG_DIR/$APP_ROOT/info" <<EOF
{
  "appid": "${APP_ID}",
  "name": "PotePup",
  "version": "${VERSION}",
  "arch": ["${ARCH}"],
  "permissions": {
    "autostart": true,
    "notification": false,
    "trayicon": true,
    "clipboard": false,
    "account": false,
    "bluetooth": false,
    "camera": false,
    "audio_record": false,
    "installed_apps": false
  }
}
EOF

if command -v python3 >/dev/null 2>&1; then
    python3 -m json.tool "$PKG_DIR/$APP_ROOT/info" >/dev/null
fi

# 3. UOS Desktop entry & hicolor icons
cat > "$PKG_DIR/$APP_ROOT/entries/applications/${APP_ID}.desktop" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=PotePup
Name[zh_CN]=PotePup 狗狗桌宠
GenericName=Desktop Dog Companion
GenericName[zh_CN]=开源原生狗狗桌宠
Comment=6 original hand-drawn breeds transparent desktop dog companion
Comment[zh_CN]=6 款原创手绘萌犬透明桌面伴侣（适配统信 UOS 与银河麒麟桌面）
Exec=/opt/apps/${APP_ID}/files/bin/potepup %f
Icon=${APP_ID}
Terminal=false
Categories=Utility;Amusement;
Keywords=pet;desktop;dog;keyboard;companion;桌宠;狗狗;
StartupNotify=false
EOF

if [ -f "$ROOT/potepup.png" ]; then
    cp "$ROOT/potepup.png" "$PKG_DIR/$APP_ROOT/entries/icons/hicolor/256x256/apps/${APP_ID}.png"
elif [ -f "$WORKSHOP_SRC/brand-icon.png" ]; then
    cp "$WORKSHOP_SRC/brand-icon.png" "$PKG_DIR/$APP_ROOT/entries/icons/hicolor/256x256/apps/${APP_ID}.png"
fi
[ -f "$ROOT/potepup.svg" ] && cp "$ROOT/potepup.svg" "$PKG_DIR/$APP_ROOT/entries/icons/hicolor/scalable/apps/${APP_ID}.svg"

# 4. udev input rules & documentation
cp "$ROOT/99-potepup-input-uaccess.rules" "$PKG_DIR/lib/udev/rules.d/99-potepup-input-uaccess.rules"
[ -f "$REPO_ROOT/LICENSE" ] && cp "$REPO_ROOT/LICENSE" "$PKG_DIR/$APP_ROOT/files/share/doc/potepup/LICENSE"
cp "$ROOT/安装说明.txt" "$PKG_DIR/$APP_ROOT/files/share/doc/potepup/安装说明.txt"
cp "$ROOT/INSTALL.en.txt" "$PKG_DIR/$APP_ROOT/files/share/doc/potepup/INSTALL.en.txt"

INSTALLED_KB="$(du -sk "$PKG_DIR/opt" "$PKG_DIR/lib" | awk '{s+=$1} END {print s}')"

cat > "$PKG_DIR/DEBIAN/control" <<EOF
Package: ${APP_ID}
Version: ${VERSION}
Section: utils
Priority: optional
Architecture: ${ARCH}
Installed-Size: ${INSTALLED_KB}
Depends: libc6 (>= 2.28), libgtk-3-0 (>= 3.22) | libgtk-3-0t64, libwebkit2gtk-4.1-0 | libwebkit2gtk-4.0-37, libx11-6, libxi6, udev | systemd
Recommends: libxtst6, libayatana-appindicator3-1 | libappindicator3-1, pulseaudio-utils | pipewire-pulse
Maintainer: chanke17 <153577001+chanke17@users.noreply.github.com>
Homepage: https://github.com/chanke17/PotePup
Description: PotePup Desktop Dog Companion (UnionTech UOS / Kylin OS Edition)
 Lightweight transparent desktop dog companion packaged under the UnionTech UOS
 /opt/apps/${APP_ID} specification for x86_64 (Hygon/Zhaoxin) and arm64
 (Kunpeng/Phytium/Kirin) domestic Linux desktops.
EOF

cat > "$PKG_DIR/DEBIAN/postinst" <<'EOF'
#!/bin/sh
set -e
if command -v udevadm >/dev/null 2>&1; then
    udevadm control --reload-rules >/dev/null 2>&1 || true
    udevadm trigger --subsystem-match=input >/dev/null 2>&1 || true
fi
if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database /opt/apps/com.chanke.potepup/entries/applications >/dev/null 2>&1 || true
    update-desktop-database /usr/share/applications >/dev/null 2>&1 || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -f -t /opt/apps/com.chanke.potepup/entries/icons/hicolor >/dev/null 2>&1 || true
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
exit 0
EOF

chmod -R u=rwX,go=rX "$PKG_DIR"
chmod 0755 \
    "$PKG_DIR/DEBIAN/postinst" \
    "$PKG_DIR/DEBIAN/postrm" \
    "$PKG_DIR/$APP_ROOT/files/bin/potepup"

mkdir -p "$ROOT/dist"
OUT_DEB="$ROOT/dist/PotePup-UOS-${ARCH}.deb"
dpkg-deb --build --root-owner-group "$PKG_DIR" "$OUT_DEB"
echo "==> Packaged UnionTech UOS / Kylin .deb: $OUT_DEB ($(du -h "$OUT_DEB" | cut -f1))"
