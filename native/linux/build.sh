#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$ROOT/../.." && pwd)"
RENDERER_SRC="${POTEPUP_RENDERER_SRC:-$REPO_ROOT/app/renderer}"
WORKSHOP_SRC="${POTEPUP_WORKSHOP_SRC:-$REPO_ROOT/workshop}"
BUILD_DIR="$ROOT/build"

HOST_UNAME_M="$(uname -m)"
case "$HOST_UNAME_M" in
    x86_64|amd64) TAR_ARCH="x86_64" ;;
    aarch64|arm64) TAR_ARCH="arm64" ;;
    *) TAR_ARCH="$HOST_UNAME_M" ;;
esac

STAGE_NAME="PotePup-Linux-${TAR_ARCH}"
STAGE_DIR="$ROOT/dist/$STAGE_NAME"
TAR_OUT="$ROOT/dist/${STAGE_NAME}.tar.gz"

echo "==> Step 1: Copyright isolation scan..."
TOK_1="source""_original"
TOK_2="dog""_svg"
TOK_3="dog""_assets"
TOK_4="8906""294"
TOK_5="png""tree"
TOK_6="588""ku"
FORBIDDEN_REGEX="${TOK_1}|${TOK_2}|${TOK_3}|${TOK_4}|${TOK_5}|${TOK_6}"

for scan_dir in "$ROOT/src" "$ROOT/tests" "$RENDERER_SRC" "$WORKSHOP_SRC"; do
    [ -d "$scan_dir" ] || continue
    BAD_NAMES="$(find "$scan_dir" \( \
        -iname "*${TOK_1}*" -o -iname "*${TOK_2}*" -o -iname "*${TOK_3}*" -o \
        -iname "*${TOK_4}*" -o -iname "*${TOK_5}*" -o -iname "*${TOK_6}*" \) -print 2>/dev/null || true)"
    if [ -n "$BAD_NAMES" ]; then
        echo "[ERROR] Copyright isolation violation (filename) in $scan_dir:" >&2
        echo "$BAD_NAMES" >&2
        exit 1
    fi
    BAD_CONTENT="$(grep -rniIE "$FORBIDDEN_REGEX" "$scan_dir" 2>/dev/null || true)"
    if [ -n "$BAD_CONTENT" ]; then
        echo "[ERROR] Copyright isolation violation (content) in $scan_dir:" >&2
        echo "$BAD_CONTENT" >&2
        exit 1
    fi
done
echo "    Copyright isolation check passed (0 hits)."

echo "==> Step 2: Configuring & building PotePup Linux (C++17 / GTK3 + runtime dlopen WebKit2GTK)..."
cmake -S "$ROOT" -B "$BUILD_DIR" -DCMAKE_BUILD_TYPE=Release -DPOTEPUP_BUILD_TESTS=ON
cmake --build "$BUILD_DIR" --parallel

echo "==> Step 3: Running pure C++17 unit tests..."
"$BUILD_DIR/potepup_linux_core_tests"

stage_renderer_and_workshop() {
    local share_dir="$1"
    mkdir -p "$share_dir"
    if [ ! -f "$RENDERER_SRC/index.html" ]; then
        echo "[ERROR] Renderer source not found at $RENDERER_SRC/index.html" >&2
        exit 1
    fi
    rm -rf "$share_dir/renderer" "$share_dir/workshop"
    cp -R "$RENDERER_SRC" "$share_dir/renderer"
    rm -rf "$share_dir/renderer/assets/pets" "$share_dir/renderer/assets/nano_clean" \
           "$share_dir/renderer/screenshots" "$share_dir/renderer/scripts" \
           "$share_dir/renderer/assets/potepup-app-icon-1024.png" \
           "$share_dir/renderer/js/breed_vectors.js"

    if [ -f "$WORKSHOP_SRC/index.html" ]; then
        mkdir -p "$share_dir/workshop"
        for wf in index.html workshop.css workshop.js brand-icon.png sponsor-qr.webp; do
            if [ -f "$WORKSHOP_SRC/$wf" ]; then
                cp "$WORKSHOP_SRC/$wf" "$share_dir/workshop/$wf"
            fi
        done
        sed 's|data-renderer-base=""|data-renderer-base="../renderer/js/"|g' \
            "$share_dir/workshop/index.html" > "$share_dir/workshop/index.html.tmp"
        mv "$share_dir/workshop/index.html.tmp" "$share_dir/workshop/index.html"
    fi
}

if [ -x "$BUILD_DIR/potepup" ]; then
    strip "$BUILD_DIR/potepup" || true

    if command -v objdump >/dev/null 2>&1; then
        NEED="$(objdump -T "$BUILD_DIR/potepup" | grep -o 'GLIBC_[0-9][0-9.]*' | sort -uV | tail -1 || true)"
        echo "==> Binary max GLIBC symbol: ${NEED:-unknown}"
        if objdump -p "$BUILD_DIR/potepup" | grep -q 'NEEDED.*libwebkit2gtk'; then
            echo "[ERROR] potepup must load WebKit2GTK via dlopen, not direct DT_NEEDED!" >&2
            exit 1
        fi
    fi

    echo "==> Step 4: Staging distro-agnostic bundle ($STAGE_DIR)..."
    rm -rf "$STAGE_DIR"
    mkdir -p \
        "$STAGE_DIR/bin" \
        "$STAGE_DIR/share/potepup" \
        "$STAGE_DIR/share/applications" \
        "$STAGE_DIR/share/icons/hicolor/256x256/apps" \
        "$STAGE_DIR/share/icons/hicolor/scalable/apps"

    cp "$BUILD_DIR/potepup" "$STAGE_DIR/bin/potepup"
    chmod 0755 "$STAGE_DIR/bin/potepup"
    stage_renderer_and_workshop "$STAGE_DIR/share/potepup"

    cp "$ROOT/potepup.desktop" "$STAGE_DIR/share/applications/potepup.desktop"
    [ -f "$ROOT/potepup.png" ] && cp "$ROOT/potepup.png" "$STAGE_DIR/share/icons/hicolor/256x256/apps/potepup.png"
    [ -f "$ROOT/potepup.svg" ] && cp "$ROOT/potepup.svg" "$STAGE_DIR/share/icons/hicolor/scalable/apps/potepup.svg"
    cp "$ROOT/99-potepup-input-uaccess.rules" "$STAGE_DIR/99-potepup-input-uaccess.rules"
    cp "$ROOT/install.sh" "$STAGE_DIR/install.sh"
    cp "$ROOT/uninstall.sh" "$STAGE_DIR/uninstall.sh"
    chmod 0755 "$STAGE_DIR/install.sh" "$STAGE_DIR/uninstall.sh"
    cp "$ROOT/安装说明.txt" "$STAGE_DIR/安装说明.txt"
    cp "$ROOT/INSTALL.en.txt" "$STAGE_DIR/INSTALL.en.txt"
    [ -f "$REPO_ROOT/LICENSE" ] && cp "$REPO_ROOT/LICENSE" "$STAGE_DIR/LICENSE"

    chmod -R u=rwX,go=rX "$STAGE_DIR"
    chmod 0755 "$STAGE_DIR/bin/potepup" "$STAGE_DIR/install.sh" "$STAGE_DIR/uninstall.sh"

    rm -f "$TAR_OUT"
    tar -C "$ROOT/dist" -czf "$TAR_OUT" "$STAGE_NAME"
    echo "==> Built binary & portable tarball: $TAR_OUT ($(du -h "$TAR_OUT" | cut -f1))"
fi
