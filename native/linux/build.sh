#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$ROOT/../.." && pwd)"
RENDERER_SRC="${POTEPUP_RENDERER_SRC:-$REPO_ROOT/app/renderer}"
BUILD_DIR="$ROOT/build"
DIST_DIR="$ROOT/dist/potepup-linux"

echo "==> Step 1: Copyright isolation scan..."
TOK_1="source""_original"
TOK_2="dog""_svg"
TOK_3="dog""_assets"
TOK_4="8906""294"
TOK_5="png""tree"
TOK_6="588""ku"
FORBIDDEN_REGEX="${TOK_1}|${TOK_2}|${TOK_3}|${TOK_4}|${TOK_5}|${TOK_6}"

for scan_dir in "$ROOT/src" "$ROOT/tests" "$RENDERER_SRC"; do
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

echo "==> Step 2: Configuring & building PotePup Linux (C++17 / GTK3 + WebKit2GTK)..."
cmake -S "$ROOT" -B "$BUILD_DIR" -DCMAKE_BUILD_TYPE=Release -DPOTEPUP_BUILD_TESTS=ON
cmake --build "$BUILD_DIR" --parallel

echo "==> Step 3: Running pure C++17 unit tests..."
"$BUILD_DIR/potepup_linux_core_tests"

if [ -x "$BUILD_DIR/potepup" ]; then
    strip "$BUILD_DIR/potepup" || true

    if command -v objdump >/dev/null 2>&1; then
        NEED="$(objdump -T "$BUILD_DIR/potepup" | grep -o 'GLIBC_[0-9][0-9.]*' | sort -uV | tail -1 || true)"
        echo "==> Binary requires ${NEED:-unknown}"
    fi

    echo "==> Step 4: Staging $DIST_DIR..."
    rm -rf "$DIST_DIR"
    mkdir -p "$DIST_DIR"
    cp "$BUILD_DIR/potepup" "$DIST_DIR/potepup"
    chmod 755 "$DIST_DIR/potepup"
    if [ -f "$RENDERER_SRC/index.html" ]; then
        cp -R "$RENDERER_SRC" "$DIST_DIR/renderer"
    else
        echo "[WARN] $RENDERER_SRC/index.html not found; copy app/renderer to $DIST_DIR/renderer before running."
    fi
    echo "==> Built successfully: $DIST_DIR/potepup ($(du -h "$DIST_DIR/potepup" | cut -f1))"
fi
