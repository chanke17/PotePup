#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$ROOT/../.." && pwd)"
APP_NAME="PotePup"
BUNDLE_ID="com.chanke.potepup"
DIST_DIR="$ROOT/dist"
APP_BUNDLE="$DIST_DIR/${APP_NAME}.app"
CONTENTS="$APP_BUNDLE/Contents"
MACOS_DIR="$CONTENTS/MacOS"
RES_DIR="$CONTENTS/Resources"
MAX_APP_BYTES=$((3774873)) # 3.60 MB uncompressed redline for Universal (arm64 + x86_64) .app (target ~3.55 MB)

# Parse CLI flags:
#   --arch <mode>          (universal [default], arm64, or x86_64)
#   --renderer-src <path>  (overrides POTEPUP_RENDERER_SRC and default repo app/renderer)
#   --rebuild-icon         (regenerate AppIcon.icns from 1024px PNG instead of copying Resources/AppIcon.icns)
#   --dmg                  (also build standard macOS DMG via package_dmg.sh)
#   --version <ver>        (optional DMG version override, default from Info.plist)
#   --dmg-output <path>    (optional DMG output path override)
#   --no-finder-layout     (pass through to package_dmg.sh for headless CI runners)
#   --install              (atomically replace /Applications/PotePup.app in place to preserve path & TCC grants)
#   --install-dir <dir>    (optional install directory override for --install, default /Applications)
ARCH_MODE="universal"
CLI_RENDERER_SRC=""
REBUILD_ICON=0
BUILD_DMG=0
DMG_VERSION=""
DMG_OUTPUT=""
DMG_NO_FINDER_LAYOUT=0
INSTALL_APP=0
INSTALL_DIR="/Applications"
while [ "$#" -gt 0 ]; do
    case "$1" in
        --arch)
            shift
            if [ "$#" -eq 0 ]; then
                echo "[ERROR] --arch requires an argument (universal|arm64|x86_64)" >&2
                exit 2
            fi
            ARCH_MODE="$1"
            shift
            ;;
        --arch=*)
            ARCH_MODE="${1#--arch=}"
            shift
            ;;
        --renderer-src)
            shift
            if [ "$#" -eq 0 ]; then
                echo "[ERROR] --renderer-src requires a path argument" >&2
                exit 2
            fi
            CLI_RENDERER_SRC="$1"
            shift
            ;;
        --renderer-src=*)
            CLI_RENDERER_SRC="${1#--renderer-src=}"
            shift
            ;;
        --rebuild-icon)
            REBUILD_ICON=1
            shift
            ;;
        --dmg)
            BUILD_DMG=1
            shift
            ;;
        --no-finder-layout)
            DMG_NO_FINDER_LAYOUT=1
            shift
            ;;
        --version)
            shift
            if [ "$#" -eq 0 ]; then
                echo "[ERROR] --version requires an argument" >&2
                exit 2
            fi
            DMG_VERSION="$1"
            shift
            ;;
        --version=*)
            DMG_VERSION="${1#--version=}"
            shift
            ;;
        --dmg-output)
            shift
            if [ "$#" -eq 0 ]; then
                echo "[ERROR] --dmg-output requires a path argument" >&2
                exit 2
            fi
            DMG_OUTPUT="$1"
            shift
            ;;
        --dmg-output=*)
            DMG_OUTPUT="${1#--dmg-output=}"
            shift
            ;;
        --install)
            INSTALL_APP=1
            shift
            ;;
        --install-dir)
            shift
            if [ "$#" -eq 0 ]; then
                echo "[ERROR] --install-dir requires a path argument" >&2
                exit 2
            fi
            INSTALL_DIR="$1"
            INSTALL_APP=1
            shift
            ;;
        --install-dir=*)
            INSTALL_DIR="${1#--install-dir=}"
            INSTALL_APP=1
            shift
            ;;
        -h|--help)
            echo "Usage: ./build.sh [--arch universal|arm64|x86_64] [--renderer-src <path>] [--rebuild-icon] [--dmg] [--version <ver>] [--dmg-output <path>] [--no-finder-layout] [--install] [--install-dir <dir>]"
            echo "Env:   POTEPUP_RENDERER_SRC, POTEPUP_CODESIGN_IDENTITY (or POTEPUP_SIGN_IDENTITY), POTEPUP_REQUIRE_STABLE_SIGNATURE, POTEPUP_WEBP_QUALITY, POTEPUP_WEBP_ALPHA_QUALITY"
            exit 0
            ;;
        *)
            echo "[ERROR] Unknown argument: $1" >&2
            exit 2
            ;;
    esac
done

case "$ARCH_MODE" in
    universal)
        SWIFT_ARCH_ARGS=(--arch arm64 --arch x86_64)
        ;;
    arm64|x86_64)
        SWIFT_ARCH_ARGS=(--arch "$ARCH_MODE")
        ;;
    *)
        echo "[ERROR] Invalid --arch value: '$ARCH_MODE' (expected universal, arm64, or x86_64)" >&2
        exit 2
        ;;
esac

if [ -n "$CLI_RENDERER_SRC" ]; then
    RENDERER_SRC="$CLI_RENDERER_SRC"
elif [ -n "${POTEPUP_RENDERER_SRC:-}" ]; then
    RENDERER_SRC="$POTEPUP_RENDERER_SRC"
elif [ -f "$REPO_ROOT/app/renderer/index.html" ]; then
    RENDERER_SRC="$REPO_ROOT/app/renderer"
elif [ -f "$ROOT/Resources/renderer/index.html" ]; then
    RENDERER_SRC="$ROOT/Resources/renderer"
else
    RENDERER_SRC="$REPO_ROOT/app/renderer"
fi

# Assemble forbidden isolation tokens without embedding literal strings in repo source
TOK_1="source""_original"
TOK_2="dog""_svg"
TOK_3="dog""_assets"
TOK_4="8906""294"
TOK_5="png""tree"
TOK_6="588""ku"
FORBIDDEN_REGEX="${TOK_1}|${TOK_2}|${TOK_3}|${TOK_4}|${TOK_5}|${TOK_6}"

scan_copyright_isolation() {
    local target_dir="$1"
    local label="$2"
    local scan_binaries="${3:-0}"
    [ -d "$target_dir" ] || return 0

    echo "==> Copyright isolation scan [$label]: $target_dir"
    local bad_names
    bad_names="$(find "$target_dir" \
        \( -name '.build' -o -name 'dist' -o -name '.swiftpm' \) -prune -o \
        \( -iname "*${TOK_1}*" -o \
           -iname "*${TOK_2}*" -o \
           -iname "*${TOK_3}*" -o \
           -iname "*${TOK_4}*" -o \
           -iname "*${TOK_5}*" -o \
           -iname "*${TOK_6}*" \) -print 2>/dev/null || true)"
    if [ -n "$bad_names" ]; then
        echo "[ERROR] Copyright isolation violation (forbidden filename) in $label:" >&2
        echo "$bad_names" >&2
        exit 1
    fi

    local grep_flags="-rniIE"
    if [ "$scan_binaries" -eq 1 ]; then
        grep_flags="-rniEa"
    fi
    local bad_content
    bad_content="$(grep "$grep_flags" \
        --exclude-dir='.build' \
        --exclude-dir='dist' \
        --exclude-dir='.swiftpm' \
        "$FORBIDDEN_REGEX" "$target_dir" 2>/dev/null || true)"
    if [ -n "$bad_content" ]; then
        echo "[ERROR] Copyright isolation violation (forbidden content keyword) in $label:" >&2
        echo "$bad_content" >&2
        exit 1
    fi
}

echo "==> Step 1: Pre-package copyright isolation scan..."
scan_copyright_isolation "$REPO_ROOT/native" "native/"

HAS_RENDERER=0
if [ -f "$RENDERER_SRC/index.html" ]; then
    HAS_RENDERER=1
    echo "==> Using renderer source: $RENDERER_SRC"
    scan_copyright_isolation "$RENDERER_SRC" "renderer-src"
else
    echo "==> Notice: $RENDERER_SRC/index.html not found; packaging with built-in transparent fallback renderer."
    echo "    Tip: pass --renderer-src <path/to/app/renderer> or set POTEPUP_RENDERER_SRC."
fi

WORKSHOP_SRC="$REPO_ROOT/workshop"
HAS_WORKSHOP=0
if [ -f "$WORKSHOP_SRC/index.html" ]; then
    HAS_WORKSHOP=1
    echo "==> Using workshop source: $WORKSHOP_SRC"
    scan_copyright_isolation "$WORKSHOP_SRC" "workshop/"
fi

echo "==> Step 2: Building Release binary ($ARCH_MODE, SwiftPM -Osize -gnone + dead_strip)..."
cd "$ROOT"
swift build -c release \
    "${SWIFT_ARCH_ARGS[@]}" \
    -Xswiftc -Osize \
    -Xswiftc -gnone \
    -Xswiftc -Xfrontend -Xswiftc -disable-reflection-names \
    -Xlinker -dead_strip

BIN_DIR="$(swift build -c release "${SWIFT_ARCH_ARGS[@]}" --show-bin-path)"
BIN_PATH="$BIN_DIR/$APP_NAME"
if [ ! -f "$BIN_PATH" ]; then
    echo "[ERROR] Built executable not found at $BIN_PATH" >&2
    exit 1
fi

echo "==> Step 3: Assembling ${APP_NAME}.app..."
rm -rf "$APP_BUNDLE"
mkdir -p "$MACOS_DIR" "$RES_DIR"

cp "$ROOT/Resources/Info.plist" "$CONTENTS/Info.plist"
for lproj in zh-Hans.lproj en.lproj ru.lproj; do
    if [ -d "$ROOT/Resources/$lproj" ]; then
        cp -R "$ROOT/Resources/$lproj" "$RES_DIR/"
    fi
done
cp "$BIN_PATH" "$MACOS_DIR/$APP_NAME"
chmod +x "$MACOS_DIR/$APP_NAME"
strip "$MACOS_DIR/$APP_NAME" 2>/dev/null || strip -x "$MACOS_DIR/$APP_NAME"

LIPO_SUMMARY="$(lipo -info "$MACOS_DIR/$APP_NAME")"
echo "==> Binary architectures: $LIPO_SUMMARY"
if [ "$ARCH_MODE" = "universal" ]; then
    if ! echo "$LIPO_SUMMARY" | grep -q "arm64" || ! echo "$LIPO_SUMMARY" | grep -q "x86_64"; then
        echo "[ERROR] Universal build missing expected arm64/x86_64 slice: $LIPO_SUMMARY" >&2
        exit 1
    fi
fi

# Install AppIcon.icns: prefer committed native/macos/Resources/AppIcon.icns (unless --rebuild-icon),
# otherwise build compact PNG+JP2 AppIcon.icns from 1024x1024 PNG or procedural fallback.
TMP_WORK="$(mktemp -d)"
trap 'rm -rf "$TMP_WORK"' EXIT

ICON_SOURCE_KIND=""
if [ "$REBUILD_ICON" -eq 0 ] && [ -f "$ROOT/Resources/AppIcon.icns" ]; then
    ICON_SOURCE_KIND="bundled-icns ($ROOT/Resources/AppIcon.icns)"
    echo "==> Copying pre-built AppIcon.icns from $ROOT/Resources/AppIcon.icns..."
    cp "$ROOT/Resources/AppIcon.icns" "$RES_DIR/AppIcon.icns"
else
    ICON_SRC=""
    for candidate in \
        "$RENDERER_SRC/assets/potepup-app-icon-1024.png" \
        "$REPO_ROOT/app/renderer/assets/potepup-app-icon-1024.png"
    do
        if [ -f "$candidate" ]; then
            ICON_SRC="$candidate"
            ICON_SOURCE_KIND="official"
            break
        fi
    done

    if [ -z "$ICON_SRC" ]; then
        ICON_SRC="$TMP_WORK/potepup-fallback-icon-1024.png"
        ICON_SOURCE_KIND="procedural-fallback"
        echo "==> Official potepup-app-icon-1024.png not found; generating 1024x1024 warm-cream fallback PNG..."
        swift "$ROOT/scripts/generate_fallback_icon.swift" "$ICON_SRC"
    else
        echo "==> Generating compact AppIcon.icns from official icon: $ICON_SRC"
    fi

    if python3 - "$ICON_SRC" "$RES_DIR/AppIcon.icns" <<'PYEOF'
import os, struct, subprocess, sys, tempfile
try:
    from PIL import Image
except Exception:
    sys.exit(2)

src, dst = sys.argv[1], sys.argv[2]
im0 = Image.open(src).convert("RGBA")

def make_icns(chunks):
    toc = b""
    body = b""
    for ostype, payload in chunks:
        t = ostype.encode("ascii")
        ln = 8 + len(payload)
        toc += t + struct.pack(">I", ln)
        body += t + struct.pack(">I", ln) + payload
    toc_chunk = b"TOC " + struct.pack(">I", 8 + len(toc)) + toc
    total = 8 + len(toc_chunk) + len(body)
    return b"icns" + struct.pack(">I", total) + toc_chunk + body

with tempfile.TemporaryDirectory() as td:
    chunks = []
    for ostype, sz in [("icp4", 16), ("ic11", 32), ("ic12", 64), ("ic07", 128)]:
        p = os.path.join(td, f"{ostype}.png")
        im0.resize((sz, sz), Image.Resampling.LANCZOS).save(p, format="PNG", optimize=True, compress_level=9)
        chunks.append((ostype, open(p, "rb").read()))
    for ostype, sz, rate in [("ic08", 256, 35), ("ic09", 512, 50), ("ic10", 1024, 65)]:
        p = os.path.join(td, f"{ostype}.jp2")
        im0.resize((sz, sz), Image.Resampling.LANCZOS).save(p, format="JPEG2000", quality_mode="rates", quality_layers=[rate])
        chunks.append((ostype, open(p, "rb").read()))
    with open(dst, "wb") as f:
        f.write(make_icns(chunks))
    unpack = os.path.join(td, "verify.iconset")
    subprocess.run(["iconutil", "-c", "iconset", dst, "-o", unpack], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
PYEOF
    then
        :
    else
        ICONSET_DIR="$TMP_WORK/AppIcon.iconset"
        mkdir -p "$ICONSET_DIR"
        for sz in 16 32 128 256 512; do
            sips -z "$sz" "$sz" "$ICON_SRC" --out "$ICONSET_DIR/icon_${sz}x${sz}.png" >/dev/null
            sz2=$((sz * 2))
            sips -z "$sz2" "$sz2" "$ICON_SRC" --out "$ICONSET_DIR/icon_${sz}x${sz}@2x.png" >/dev/null
        done
        iconutil -c icns "$ICONSET_DIR" -o "$RES_DIR/AppIcon.icns"
    fi
fi

# Assert Info.plist binds CFBundleIconFile = AppIcon and AppIcon.icns exists
if [ ! -s "$RES_DIR/AppIcon.icns" ]; then
    echo "[ERROR] AppIcon.icns missing or empty at $RES_DIR/AppIcon.icns" >&2
    exit 1
fi
if ! /usr/libexec/PlistBuddy -c "Print :CFBundleIconFile" "$CONTENTS/Info.plist" 2>/dev/null | grep -qx "AppIcon"; then
    echo "[ERROR] Info.plist must bind CFBundleIconFile = AppIcon" >&2
    exit 1
fi
echo "==> Packaged AppIcon.icns ($ICON_SOURCE_KIND) and verified Info.plist binding."

if [ "$HAS_RENDERER" -eq 1 ]; then
    RENDERER_RSYNC_EXCLUDES=(
        --exclude '.DS_Store'
        --exclude 'screenshots/'
        --exclude 'scripts/'
        --exclude '__pycache__/'
        --exclude '*.pyc'
        --exclude 'assets/nano_clean/'
        --exclude 'assets/pets/'
        --exclude 'assets/potepup-app-icon-1024.png'
        --exclude 'js/breed_vectors.js'
    )

    RENDERER_SRC_CANON="$(cd "$RENDERER_SRC" && pwd)"
    BUNDLED_REPO_RENDERER="$ROOT/Resources/renderer"
    mkdir -p "$BUNDLED_REPO_RENDERER"
    BUNDLED_REPO_RENDERER_CANON="$(cd "$BUNDLED_REPO_RENDERER" && pwd)"

    if [ "$RENDERER_SRC_CANON" != "$BUNDLED_REPO_RENDERER_CANON" ]; then
        echo "==> Syncing runtime static renderer -> native/macos/Resources/renderer/..."
        rsync -a --delete "${RENDERER_RSYNC_EXCLUDES[@]}" "$RENDERER_SRC/" "$BUNDLED_REPO_RENDERER/"
        rmdir "$BUNDLED_REPO_RENDERER/assets" 2>/dev/null || true
    fi

    echo "==> Syncing runtime static renderer -> Contents/Resources/renderer/..."
    rm -rf "$RES_DIR/renderer"
    mkdir -p "$RES_DIR/renderer"
    # Sync only runtime assets needed by index.html; exclude dev screenshots, scripts, raw source PNGs,
    # unused vectors, and unused assets/menubar-icon.svg (macOS status bar uses SF Symbol pawprint.fill).
    rsync -a --delete \
        "${RENDERER_RSYNC_EXCLUDES[@]}" \
        --exclude 'assets/menubar-icon.svg' \
        "$RENDERER_SRC/" "$RES_DIR/renderer/"

    # Remove empty assets/ directory if no runtime assets remained
    rmdir "$RES_DIR/renderer/assets" 2>/dev/null || true

    # Guardrail: verify no dev artifacts (screenshots, scripts, .DS_Store) leaked into bundled renderer
    LEAKED_DEV="$(find "$RES_DIR/renderer" \( -name 'screenshots' -o -name 'scripts' -o -name '.DS_Store' \) -print 2>/dev/null || true)"
    if [ -n "$LEAKED_DEV" ]; then
        echo "[ERROR] Disallowed dev/metadata files found in bundled renderer:" >&2
        echo "$LEAKED_DEV" >&2
        exit 1
    fi

    # Optimize packaged copies of breed_assets.js and frisbee_assets.js (never touching source repo):
    # Re-encode inline base64 RGBA PNG data URIs to WebP (natively supported by macOS 12+ WKWebView)
    # to keep Universal PotePup.app comfortably below the 3.5 MB redline while preserving crisp Retina detail.
    for ASSET_JS_NAME in "breed_assets.js" "frisbee_assets.js"; do
        BUNDLED_ASSET_JS="$RES_DIR/renderer/js/$ASSET_JS_NAME"
        if [ "$ASSET_JS_NAME" = "breed_assets.js" ]; then
            WEBP_Q="${POTEPUP_WEBP_QUALITY:-${POTEPUP_BREED_WEBP_QUALITY:-67}}"
            WEBP_ALPHA_Q="${POTEPUP_WEBP_ALPHA_QUALITY:-${POTEPUP_BREED_WEBP_ALPHA_QUALITY:-74}}"
            MAX_DIM="0"
        else
            WEBP_Q="${POTEPUP_WEBP_QUALITY:-${POTEPUP_FRISBEE_WEBP_QUALITY:-48}}"
            WEBP_ALPHA_Q="${POTEPUP_WEBP_ALPHA_QUALITY:-${POTEPUP_FRISBEE_WEBP_ALPHA_QUALITY:-58}}"
            MAX_DIM="212"
        fi
        if [ -f "$BUNDLED_ASSET_JS" ]; then
            python3 - "$BUNDLED_ASSET_JS" "$ASSET_JS_NAME" "$WEBP_Q" "$WEBP_ALPHA_Q" "$MAX_DIM" <<'PYEOF'
import base64, io, os, re, shutil, subprocess, sys, tempfile

js_path, label = sys.argv[1], sys.argv[2]
webp_q, alpha_q, max_dim = int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])

use_pil = False
try:
    from PIL import Image
    use_pil = True
except Exception:
    pass

cwebp_bin = shutil.which("cwebp")
if not use_pil and not cwebp_bin:
    print(f"==> Notice: neither Pillow nor cwebp available; keeping bundled {label} PNG data URIs verbatim.")
    sys.exit(0)

orig_bytes = os.path.getsize(js_path)
with open(js_path, "r", encoding="utf-8") as f:
    text = f.read()

# Strip QA-only static coreWithFace duplicates from packaged breed_assets.js (never used in native runtime or workshop)
if label == "breed_assets.js":
    text, stripped_cwf = re.subn(r'"coreWithFace"\s*:\s*"data:image/[a-z]+;base64,[A-Za-z0-9+/=]+"', '"coreWithFace":null', text)
    if stripped_cwf > 0:
        print(f"==> Stripped {stripped_cwf} QA-only coreWithFace entries from packaged {label}")

pattern = re.compile(r"data:image/png;base64,([A-Za-z0-9+/=]+)")
converted = 0

with tempfile.TemporaryDirectory() as td:
    def repl(match):
        global converted
        raw = base64.b64decode(match.group(1))
        if use_pil:
            im = Image.open(io.BytesIO(raw))
            if max_dim > 0 and max(im.size) > max_dim:
                im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            im.save(buf, format="WEBP", quality=webp_q, alpha_quality=alpha_q, method=6)
            webp_bytes = buf.getvalue()
        else:
            inp = os.path.join(td, "in.png")
            outp = os.path.join(td, "out.webp")
            with open(inp, "wb") as fh:
                fh.write(raw)
            subprocess.run(
                [cwebp_bin, "-quiet", "-q", str(webp_q), "-alpha_q", str(alpha_q), "-m", "6", inp, "-o", outp],
                check=True,
            )
            with open(outp, "rb") as fh:
                webp_bytes = fh.read()
        wb = base64.b64encode(webp_bytes).decode("ascii")
        converted += 1
        return "data:image/webp;base64," + wb

    new_text = pattern.sub(repl, text)

if converted > 0:
    with open(js_path, "w", encoding="utf-8") as f:
        f.write(new_text)
    new_bytes = os.path.getsize(js_path)
    print(f"==> Optimized bundled {label} ({converted} sprites PNG->WebP Q{webp_q}/aQ{alpha_q} m6): {orig_bytes/1024:.1f} KB -> {new_bytes/1024:.1f} KB")
PYEOF
        fi
    done

    # Safely strip comments & redundant indentation from packaged non-asset JS/CSS copies only
    # (never touches source repo; validates each JS file with `node --check` when node is available).
    python3 - "$RES_DIR/renderer" <<'PYEOF'
import glob, os, re, shutil, subprocess, sys, tempfile

renderer_dir = sys.argv[1]
node_bin = shutil.which("node")

def minify_js(src):
    out = []
    i, n = 0, len(src)
    prev_sig = ""
    while i < n:
        c = src[i]
        if c in ('"', "'", "`"):
            quote = c
            out.append(c)
            i += 1
            while i < n:
                ch = src[i]
                out.append(ch)
                if ch == "\\":
                    if i + 1 < n:
                        out.append(src[i + 1])
                        i += 2
                        continue
                elif ch == quote:
                    i += 1
                    break
                i += 1
            prev_sig = quote
            continue
        if c == "/" and i + 1 < n and src[i + 1] == "/":
            i += 2
            while i < n and src[i] != "\n":
                i += 1
            continue
        if c == "/" and i + 1 < n and src[i + 1] == "*":
            i += 2
            while i + 1 < n and not (src[i] == "*" and src[i + 1] == "/"):
                i += 1
            i += 2
            out.append(" ")
            continue
        if c == "/" and prev_sig in ("", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "\n", "n", "e"):
            j = i + 1
            in_class = False
            closed = False
            while j < n and src[j] != "\n":
                if src[j] == "\\":
                    j += 2
                    continue
                if src[j] == "[":
                    in_class = True
                elif src[j] == "]":
                    in_class = False
                elif src[j] == "/" and not in_class:
                    closed = True
                    j += 1
                    break
                j += 1
            if closed:
                out.append(src[i:j])
                i = j
                prev_sig = "/"
                continue
        out.append(c)
        if not c.isspace():
            prev_sig = c
        elif c == "\n":
            prev_sig = "\n"
        i += 1
    def is_id(ch):
        return ch.isalnum() or ch in ("_", "$")

    res_lines = []
    for ln in "".join(out).splitlines():
        ln = ln.strip()
        if not ln:
            continue
        buf = []
        k, m = 0, len(ln)
        while k < m:
            ch = ln[k]
            if ch in ('"', "'", "`"):
                q = ch
                buf.append(ch)
                k += 1
                while k < m:
                    c2 = ln[k]
                    buf.append(c2)
                    if c2 == "\\" and k + 1 < m:
                        buf.append(ln[k + 1])
                        k += 2
                        continue
                    elif c2 == q:
                        k += 1
                        break
                    k += 1
                continue
            if ch in (" ", "\t"):
                while k < m and ln[k] in (" ", "\t"):
                    k += 1
                prev = buf[-1] if buf else ""
                nxt = ln[k] if k < m else ""
                if is_id(prev) and is_id(nxt):
                    buf.append(" ")
                elif (prev in "+-" and nxt == prev) or (prev == "/" and nxt in "/*"):
                    buf.append(" ")
                continue
            buf.append(ch)
            k += 1
        res_lines.append("".join(buf))
    return "\n".join(res_lines) + "\n"

def minify_css(src):
    src = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
    lines = []
    for ln in src.splitlines():
        ln = ln.strip()
        if not ln:
            continue
        ln = re.sub(r"\s*([{}:;,>+~])\s*", r"\1", ln)
        lines.append(ln)
    return "\n".join(lines) + "\n"

def minify_html(src):
    src = re.sub(r"<!--.*?-->", "", src, flags=re.S)
    lines = [ln.strip() for ln in src.splitlines() if ln.strip()]
    return "\n".join(lines) + "\n"

raw_total = 0
min_total = 0
with tempfile.TemporaryDirectory() as td:
    for path in sorted(glob.glob(os.path.join(renderer_dir, "js", "*.js"))):
        bn = os.path.basename(path)
        if bn.endswith("_assets.js"):
            continue
        with open(path, "r", encoding="utf-8") as f:
            orig = f.read()
        minified = minify_js(orig)
        if node_bin:
            chk = os.path.join(td, bn)
            with open(chk, "w", encoding="utf-8") as f:
                f.write(minified)
            if subprocess.run([node_bin, "--check", chk], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode != 0:
                continue
        raw_total += len(orig.encode("utf-8"))
        min_total += len(minified.encode("utf-8"))
        with open(path, "w", encoding="utf-8") as f:
            f.write(minified)

css_path = os.path.join(renderer_dir, "styles.css")
if os.path.isfile(css_path):
    with open(css_path, "r", encoding="utf-8") as f:
        orig_css = f.read()
    min_css = minify_css(orig_css)
    raw_total += len(orig_css.encode("utf-8"))
    min_total += len(min_css.encode("utf-8"))
    with open(css_path, "w", encoding="utf-8") as f:
        f.write(min_css)

html_path = os.path.join(renderer_dir, "index.html")
if os.path.isfile(html_path):
    with open(html_path, "r", encoding="utf-8") as f:
        orig_html = f.read()
    min_html = minify_html(orig_html)
    raw_total += len(orig_html.encode("utf-8"))
    min_total += len(min_html.encode("utf-8"))
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(min_html)

if raw_total > 0:
    print(f"==> Minified packaged renderer JS/CSS copies: {raw_total/1024:.1f} KB -> {min_total/1024:.1f} KB (saved {(raw_total-min_total)/1024:.1f} KB)")
PYEOF
fi

if [ "$HAS_WORKSHOP" -eq 1 ]; then
    echo "==> Packaging offline Skin Workshop -> Contents/Resources/workshop/..."
    rm -rf "$RES_DIR/workshop"
    mkdir -p "$RES_DIR/workshop"
    for ws_file in index.html workshop.css workshop.js brand-icon.png sponsor-qr.webp; do
        if [ -f "$WORKSHOP_SRC/$ws_file" ]; then
            cp "$WORKSHOP_SRC/$ws_file" "$RES_DIR/workshop/$ws_file"
        fi
    done

    # Stamp bundled renderer base path (../renderer/js/) and minify packaged workshop copies only
    python3 - "$RES_DIR/workshop" "$RES_DIR/renderer/js" <<'PYEOF'
import os, re, shutil, subprocess, sys, tempfile

ws_dir, renderer_js_dir = sys.argv[1], sys.argv[2]
node_bin = shutil.which("node")

html_path = os.path.join(ws_dir, "index.html")
if os.path.isfile(html_path):
    with open(html_path, "r", encoding="utf-8") as f:
        html = f.read()
    if 'data-renderer-base=""' in html:
        html = html.replace('data-renderer-base=""', 'data-renderer-base="../renderer/js/"', 1)
    else:
        html = html.replace("../app/renderer/js/", "../renderer/js/")
    # Verify all required renderer scripts exist in bundled Contents/Resources/renderer/js/
    for req_js in ["zone_tinter.js", "breeds.js", "breed_assets.js", "skin_pack_loader.js", "customization.js", "stats_and_mood.js", "core_webgl.js", "svg_builder.js", "svg_engine.js", "peripherals.js", "controller.js"]:
        if os.path.isdir(renderer_js_dir) and not os.path.isfile(os.path.join(renderer_js_dir, req_js)):
            print(f"[ERROR] Workshop requires missing bundled renderer script: {req_js}", file=sys.stderr)
            sys.exit(1)
    # Deduplicate inline sponsor QR base64 against sibling sponsor-qr.webp in packaged copy (lossless ~5 KB savings)
    if os.path.isfile(os.path.join(ws_dir, "sponsor-qr.webp")):
        html = re.sub(
            r'(<img\s+id="sponsor-qr-img"\s+src=")data:image/webp;base64,[A-Za-z0-9+/=]+(")',
            r'\1./sponsor-qr.webp\2',
            html,
            count=1,
        )
    html = re.sub(r"<!--.*?-->", "", html, flags=re.S)
    html = "\n".join(ln.strip() for ln in html.splitlines() if ln.strip()) + "\n"
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html)

css_path = os.path.join(ws_dir, "workshop.css")
if os.path.isfile(css_path):
    with open(css_path, "r", encoding="utf-8") as f:
        css = f.read()
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    lines = []
    for ln in css.splitlines():
        ln = ln.strip()
        if not ln:
            continue
        ln = re.sub(r"\s*([{}:;,>+~])\s*", r"\1", ln)
        lines.append(ln)
    with open(css_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

js_path = os.path.join(ws_dir, "workshop.js")
if os.path.isfile(js_path):
    with open(js_path, "r", encoding="utf-8") as f:
        orig = f.read()
    out = []
    i, n = 0, len(orig)
    prev_sig = ""
    while i < n:
        c = orig[i]
        if c in ('"', "'", "`"):
            q = c; out.append(c); i += 1
            while i < n:
                ch = orig[i]; out.append(ch)
                if ch == "\\" and i + 1 < n:
                    out.append(orig[i + 1]); i += 2; continue
                elif ch == q:
                    i += 1; break
                i += 1
            prev_sig = q; continue
        if c == "/" and i + 1 < n and orig[i + 1] == "/":
            i += 2
            while i < n and orig[i] != "\n": i += 1
            continue
        if c == "/" and i + 1 < n and orig[i + 1] == "*":
            i += 2
            while i + 1 < n and not (orig[i] == "*" and orig[i + 1] == "/"): i += 1
            i += 2; out.append(" "); continue
        if c == "/" and prev_sig in ("", "(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "\n", "n", "e"):
            j = i + 1; in_cls = False; closed = False
            while j < n and orig[j] != "\n":
                if orig[j] == "\\": j += 2; continue
                if orig[j] == "[": in_cls = True
                elif orig[j] == "]": in_cls = False
                elif orig[j] == "/" and not in_cls: closed = True; j += 1; break
                j += 1
            if closed:
                out.append(orig[i:j]); i = j; prev_sig = "/"; continue
        out.append(c)
        if not c.isspace(): prev_sig = c
        elif c == "\n": prev_sig = "\n"
        i += 1
    def is_id(ch): return ch.isalnum() or ch in ("_", "$")
    res_lines = []
    for ln in "".join(out).splitlines():
        ln = ln.strip()
        if not ln: continue
        buf = []; k, m = 0, len(ln)
        while k < m:
            ch = ln[k]
            if ch in ('"', "'", "`"):
                q = ch; buf.append(ch); k += 1
                while k < m:
                    c2 = ln[k]; buf.append(c2)
                    if c2 == "\\" and k + 1 < m: buf.append(ln[k + 1]); k += 2; continue
                    elif c2 == q: k += 1; break
                    k += 1
                continue
            if ch in (" ", "\t"):
                while k < m and ln[k] in (" ", "\t"): k += 1
                prev = buf[-1] if buf else ""; nxt = ln[k] if k < m else ""
                if is_id(prev) and is_id(nxt): buf.append(" ")
                elif (prev in "+-" and nxt == prev) or (prev == "/" and nxt in "/*"): buf.append(" ")
                continue
            buf.append(ch); k += 1
        res_lines.append("".join(buf))
    minified = "\n".join(res_lines) + "\n"
    ok = True
    if node_bin:
        with tempfile.TemporaryDirectory() as td:
            chk = os.path.join(td, "workshop.js")
            with open(chk, "w", encoding="utf-8") as f: f.write(minified)
            ok = subprocess.run([node_bin, "--check", chk], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    if ok:
        with open(js_path, "w", encoding="utf-8") as f: f.write(minified)
        print(f"==> Minified packaged workshop.js: {len(orig.encode('utf-8'))/1024:.1f} KB -> {len(minified.encode('utf-8'))/1024:.1f} KB")
PYEOF
fi

echo "==> Step 4: Post-package copyright isolation scan on ${APP_NAME}.app..."
scan_copyright_isolation "$APP_BUNDLE" "dist/${APP_NAME}.app" 1

echo "==> Step 5: Code signing ${APP_NAME}.app..."
# Keep a consistent signing identity across builds so macOS TCC preserves Input Monitoring
# across updates instead of pinning each build to an ephemeral ad-hoc CDHash.
# Order of preference (aligned with KuroCat):
#   1. $POTEPUP_CODESIGN_IDENTITY (or legacy $POTEPUP_SIGN_IDENTITY; pass "-" to force ad-hoc)
#   2. Valid "Developer ID Application:" certificate in keychain
#   3. Dedicated long-lived self-signed "PotePup Code Signing" certificate (create once: scripts/create-macos-signing-cert.sh)
#   4. Deterministic valid "Apple Development:" certificate in keychain
#   5. Ad-hoc "-" (last resort — permission will be lost on every update)
SIGN_IDENTITY="${POTEPUP_CODESIGN_IDENTITY:-${POTEPUP_SIGN_IDENTITY:-}}"
SIGN_SOURCE=""
if [ -n "$SIGN_IDENTITY" ]; then
    SIGN_SOURCE="env"
fi
if [ -z "$SIGN_IDENTITY" ]; then
    SIGN_IDENTITY="$(security find-identity -v -p codesigning 2>/dev/null | awk -F'"' '/Developer ID Application:/{print $2}' | LC_ALL=C sort | head -n 1)"
    [ -n "$SIGN_IDENTITY" ] && SIGN_SOURCE="Developer ID Application"
fi
if [ -z "$SIGN_IDENTITY" ]; then
    # Prefer the long-lived shared "PotePup Code Signing" cert (matches CI so permissions survive updates)
    if security find-identity -p codesigning 2>/dev/null | grep -q '"PotePup Code Signing"'; then
        SIGN_IDENTITY="PotePup Code Signing"
        SIGN_SOURCE="PotePup Code Signing (self-signed)"
    fi
fi
if [ -z "$SIGN_IDENTITY" ]; then
    SIGN_IDENTITY="$(security find-identity -v -p codesigning 2>/dev/null | awk -F'"' '/Apple Development:/{print $2}' | LC_ALL=C sort | head -n 1)"
    [ -n "$SIGN_IDENTITY" ] && SIGN_SOURCE="Apple Development"
fi

if [ -n "$SIGN_IDENTITY" ] && [ "$SIGN_IDENTITY" != "-" ]; then
    echo "==> Signing with stable certificate ($SIGN_SOURCE): $SIGN_IDENTITY"
    codesign --force --deep --sign "$SIGN_IDENTITY" --identifier "$BUNDLE_ID" "$APP_BUNDLE"
else
    if [ -n "${POTEPUP_REQUIRE_STABLE_SIGNATURE:-}" ]; then
        echo "[ERROR] POTEPUP_REQUIRE_STABLE_SIGNATURE is set: refusing to produce an ad-hoc build." >&2
        exit 1
    fi
    echo "==> WARNING: no stable signing certificate selected — signing ad-hoc (-)." >&2
    echo "    macOS TCC pins ad-hoc builds to per-build CDHash; users must re-grant Input Monitoring after EVERY update." >&2
    echo "    Run ./scripts/create-macos-signing-cert.sh once (or install an Apple Development / Developer ID cert) to fix this." >&2
    codesign --force --deep --sign - --identifier "$BUNDLE_ID" "$APP_BUNDLE"
fi
codesign --verify --deep --strict "$APP_BUNDLE"
echo "==> Signature summary:"
codesign -dv --verbose=2 "$APP_BUNDLE" 2>&1 | grep -E '^(Identifier|Authority|Signature|TeamIdentifier|CDHash)=' || true
echo "==> Designated requirement (what macOS TCC uses to recognise PotePup across updates):"
codesign -d -r- "$APP_BUNDLE" 2>&1 | grep -i designated || true

echo "==> Step 6: Verifying size budget (<= 3.60 MB uncompressed)..."
calc_dir_bytes() {
    python3 -c '
import os, sys
p = sys.argv[1]
if not os.path.exists(p):
    print(0)
    sys.exit(0)
if os.path.isfile(p):
    print(os.path.getsize(p))
    sys.exit(0)
total = 0
for dirpath, _, filenames in os.walk(p):
    for fn in filenames:
        fp = os.path.join(dirpath, fn)
        if not os.path.islink(fp):
            total += os.path.getsize(fp)
print(total)
' "$1"
}

fmt_bytes() {
    python3 -c "b=$1; print(f'{b/1024:.1f} KB ({b/1048576:.2f} MB)')"
}

BIN_BYTES="$(calc_dir_bytes "$MACOS_DIR/$APP_NAME")"
ICON_BYTES="$(calc_dir_bytes "$RES_DIR/AppIcon.icns")"
BREED_ASSETS_BYTES="$(calc_dir_bytes "$RES_DIR/renderer/js/breed_assets.js")"
FRISBEE_ASSETS_BYTES="$(calc_dir_bytes "$RES_DIR/renderer/js/frisbee_assets.js")"
RENDERER_BYTES="$(calc_dir_bytes "$RES_DIR/renderer")"
WORKSHOP_BYTES="$(calc_dir_bytes "$RES_DIR/workshop")"
APP_BYTES="$(calc_dir_bytes "$APP_BUNDLE")"

echo "==> Release binary ($ARCH_MODE): $(fmt_bytes "$BIN_BYTES") ($BIN_BYTES bytes)"
echo "==> AppIcon.icns size:        $(fmt_bytes "$ICON_BYTES") ($ICON_BYTES bytes)"
echo "==> breed_assets.js size:     $(fmt_bytes "$BREED_ASSETS_BYTES") ($BREED_ASSETS_BYTES bytes)"
echo "==> frisbee_assets.js size:   $(fmt_bytes "$FRISBEE_ASSETS_BYTES") ($FRISBEE_ASSETS_BYTES bytes)"
echo "==> Resources/renderer/ size: $(fmt_bytes "$RENDERER_BYTES") ($RENDERER_BYTES bytes)"
echo "==> Resources/workshop/ size: $(fmt_bytes "$WORKSHOP_BYTES") ($WORKSHOP_BYTES bytes)"
echo "==> ${APP_NAME}.app total size:    $(fmt_bytes "$APP_BYTES") ($APP_BYTES bytes)"

if [ "$APP_BYTES" -gt "$MAX_APP_BYTES" ]; then
    echo "[ERROR] ${APP_NAME}.app exceeds 3.60 MB redline ($APP_BYTES > $MAX_APP_BYTES bytes)!" >&2
    exit 1
fi

echo "==> Built successfully: $APP_BUNDLE"

if [ "$INSTALL_APP" -eq 1 ]; then
    echo "==> Installing ${APP_NAME}.app in place to ${INSTALL_DIR}/${APP_NAME}.app..."
    if [ ! -d "$INSTALL_DIR" ] || [ ! -w "$INSTALL_DIR" ]; then
        echo "[ERROR] Install directory is not writable without admin escalation: $INSTALL_DIR" >&2
        echo "    Copy $APP_BUNDLE manually into $INSTALL_DIR or choose a writable --install-dir." >&2
        exit 1
    fi
    TARGET_APP="$INSTALL_DIR/${APP_NAME}.app"
    STAGE_APP="$INSTALL_DIR/.${APP_NAME}.app.staging.$$"
    BACKUP_APP="$INSTALL_DIR/.${APP_NAME}.app.backup.$$"
    rm -rf "$STAGE_APP" "$BACKUP_APP"
    ditto "$APP_BUNDLE" "$STAGE_APP"
    if [ -e "$TARGET_APP" ]; then
        mv "$TARGET_APP" "$BACKUP_APP"
    fi
    if mv "$STAGE_APP" "$TARGET_APP"; then
        rm -rf "$BACKUP_APP"
        codesign --verify --deep --strict "$TARGET_APP"
        echo "==> Installed in place (stable path & signature preserved): $TARGET_APP"
    else
        [ -e "$BACKUP_APP" ] && mv "$BACKUP_APP" "$TARGET_APP" 2>/dev/null || true
        rm -rf "$STAGE_APP"
        echo "[ERROR] Failed to replace $TARGET_APP" >&2
        exit 1
    fi
fi

if [ "$BUILD_DMG" -eq 1 ]; then
    echo "==> Step 7: Packaging standard macOS DMG via package_dmg.sh..."
    DMG_ARGS=(--app "$APP_BUNDLE")
    if [ -n "$DMG_VERSION" ]; then
        DMG_ARGS+=(--version "$DMG_VERSION")
    fi
    if [ -n "$DMG_OUTPUT" ]; then
        DMG_ARGS+=(--output "$DMG_OUTPUT")
    fi
    if [ "$DMG_NO_FINDER_LAYOUT" -eq 1 ]; then
        DMG_ARGS+=(--no-finder-layout)
    fi
    "$ROOT/package_dmg.sh" "${DMG_ARGS[@]}"
fi
