#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$ROOT/../.." && pwd)"
APP_NAME="PotePup"
VOL_NAME="PotePup"
APP_BUNDLE="$ROOT/dist/${APP_NAME}.app"
VERSION=""
OUTPUT_DMG=""
SHA256_OUT=""
TRY_FINDER_LAYOUT=1
if [ "${POTEPUP_DMG_NO_FINDER_LAYOUT:-0}" = "1" ]; then
    TRY_FINDER_LAYOUT=0
fi

while [ "$#" -gt 0 ]; do
    case "$1" in
        --app)
            shift
            [ "$#" -gt 0 ] || { echo "[ERROR] --app requires a path" >&2; exit 2; }
            APP_BUNDLE="$1"
            shift
            ;;
        --app=*)
            APP_BUNDLE="${1#--app=}"
            shift
            ;;
        --version)
            shift
            [ "$#" -gt 0 ] || { echo "[ERROR] --version requires a value" >&2; exit 2; }
            VERSION="$1"
            shift
            ;;
        --version=*)
            VERSION="${1#--version=}"
            shift
            ;;
        --output)
            shift
            [ "$#" -gt 0 ] || { echo "[ERROR] --output requires a path" >&2; exit 2; }
            OUTPUT_DMG="$1"
            shift
            ;;
        --output=*)
            OUTPUT_DMG="${1#--output=}"
            shift
            ;;
        --volname)
            shift
            [ "$#" -gt 0 ] || { echo "[ERROR] --volname requires a value" >&2; exit 2; }
            VOL_NAME="$1"
            shift
            ;;
        --volname=*)
            VOL_NAME="${1#--volname=}"
            shift
            ;;
        --no-finder-layout)
            TRY_FINDER_LAYOUT=0
            shift
            ;;
        --sha256-out)
            shift
            [ "$#" -gt 0 ] || { echo "[ERROR] --sha256-out requires a path" >&2; exit 2; }
            SHA256_OUT="$1"
            shift
            ;;
        --sha256-out=*)
            SHA256_OUT="${1#--sha256-out=}"
            shift
            ;;
        -h|--help)
            echo "Usage: ./package_dmg.sh [--app <path/to/PotePup.app>] [--version <ver>] [--output <path/to/out.dmg>] [--sha256-out <path>] [--volname <name>] [--no-finder-layout]"
            exit 0
            ;;
        *)
            echo "[ERROR] Unknown argument: $1" >&2
            exit 2
            ;;
    esac
done

if [ ! -d "$APP_BUNDLE" ]; then
    echo "[ERROR] App bundle not found: $APP_BUNDLE (run ./build.sh first)" >&2
    exit 1
fi

if [ -z "$VERSION" ]; then
    VERSION="$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$APP_BUNDLE/Contents/Info.plist" 2>/dev/null || echo "0.2.0")"
fi
VERSION="${VERSION#v}"

if [ -z "$OUTPUT_DMG" ]; then
    OUTPUT_DMG="$REPO_ROOT/dist/${APP_NAME}-v${VERSION}-macOS.dmg"
fi

# Assemble 6 forbidden isolation tokens without embedding literal strings in source
TOK_1="source""_original"
TOK_2="dog""_svg"
TOK_3="dog""_assets"
TOK_4="8906""294"
TOK_5="png""tree"
TOK_6="588""ku"
FORBIDDEN_REGEX="${TOK_1}|${TOK_2}|${TOK_3}|${TOK_4}|${TOK_5}|${TOK_6}"

echo "==> Step 1: Verifying codesign, architectures & 6-keyword copyright isolation on $APP_BUNDLE..."
codesign --verify --deep --strict "$APP_BUNDLE"
if [ -f "$APP_BUNDLE/Contents/MacOS/$APP_NAME" ]; then
    echo "==> App architectures: $(lipo -info "$APP_BUNDLE/Contents/MacOS/$APP_NAME")"
fi

BAD_NAMES="$(find "$APP_BUNDLE" \
    \( -iname "*${TOK_1}*" -o \
       -iname "*${TOK_2}*" -o \
       -iname "*${TOK_3}*" -o \
       -iname "*${TOK_4}*" -o \
       -iname "*${TOK_5}*" -o \
       -iname "*${TOK_6}*" \) -print 2>/dev/null || true)"
if [ -n "$BAD_NAMES" ]; then
    echo "[ERROR] Copyright isolation violation (filename) in $APP_BUNDLE:" >&2
    echo "$BAD_NAMES" >&2
    exit 1
fi

BAD_CONTENT="$(grep -rniEa "$FORBIDDEN_REGEX" "$APP_BUNDLE" 2>/dev/null || true)"
if [ -n "$BAD_CONTENT" ]; then
    echo "[ERROR] Copyright isolation violation (content) in $APP_BUNDLE:" >&2
    echo "$BAD_CONTENT" >&2
    exit 1
fi

TMP_WORK="$(mktemp -d)"
MOUNT_DEV=""
cleanup() {
    if [ -n "$MOUNT_DEV" ]; then
        hdiutil detach "$MOUNT_DEV" -quiet 2>/dev/null || hdiutil detach "$MOUNT_DEV" -force -quiet 2>/dev/null || true
    fi
    rm -rf "$TMP_WORK"
}
trap cleanup EXIT

STAGE_DIR="$TMP_WORK/stage"
mkdir -p "$STAGE_DIR"
cp -a "$APP_BUNDLE" "$STAGE_DIR/${APP_NAME}.app"
ln -s /Applications "$STAGE_DIR/Applications"
find "$STAGE_DIR" -name '.DS_Store' -delete 2>/dev/null || true

# Embed latest AppIcon.icns as the DMG volume icon (.VolumeIcon.icns)
VOL_ICON_SRC=""
if [ -s "$APP_BUNDLE/Contents/Resources/AppIcon.icns" ]; then
    VOL_ICON_SRC="$APP_BUNDLE/Contents/Resources/AppIcon.icns"
elif [ -s "$ROOT/Resources/AppIcon.icns" ]; then
    VOL_ICON_SRC="$ROOT/Resources/AppIcon.icns"
fi
if [ -n "$VOL_ICON_SRC" ]; then
    cp "$VOL_ICON_SRC" "$STAGE_DIR/.VolumeIcon.icns"
    if command -v SetFile >/dev/null 2>&1; then
        SetFile -c icnC "$STAGE_DIR/.VolumeIcon.icns" 2>/dev/null || true
        SetFile -a C "$STAGE_DIR" 2>/dev/null || true
    fi
    echo "==> Embedded DMG volume icon from $VOL_ICON_SRC"
fi

LAYOUT_MODE="clean-direct-udzo"
USE_RW_CONVERT=0
RW_DMG="$TMP_WORK/${APP_NAME}-layout-rw.dmg"
if [ "$TRY_FINDER_LAYOUT" -eq 1 ] && pgrep -x Finder >/dev/null 2>&1; then
    echo "==> Step 2: Attempting Finder window layout & custom volume icon attribute..."
    if hdiutil create -srcfolder "$STAGE_DIR" -volname "$VOL_NAME" -fs HFS+ -format UDRW -ov "$RW_DMG" >/dev/null 2>&1; then
        ATTACH_PLIST="$TMP_WORK/attach.plist"
        if hdiutil attach -readwrite -noverify -noautoopen -plist "$RW_DMG" >"$ATTACH_PLIST" 2>/dev/null; then
            eval "$(python3 - "$ATTACH_PLIST" <<'PYEOF'
import plistlib, shlex, sys
with open(sys.argv[1], "rb") as f:
    data = plistlib.load(f)
dev = ""
mp = ""
for ent in data.get("system-entities", []):
    if ent.get("mount-point"):
        dev = ent.get("dev-entry", "")
        mp = ent.get("mount-point", "")
        break
print(f"MOUNT_DEV={shlex.quote(dev)}")
print(f"MOUNT_POINT={shlex.quote(mp)}")
PYEOF
)"
            if [ -n "${MOUNT_POINT:-}" ] && [ -d "$MOUNT_POINT" ]; then
                if [ -n "$VOL_ICON_SRC" ] && [ -s "$VOL_ICON_SRC" ]; then
                    cp "$VOL_ICON_SRC" "$MOUNT_POINT/.VolumeIcon.icns"
                    if command -v SetFile >/dev/null 2>&1; then
                        SetFile -c icnC "$MOUNT_POINT/.VolumeIcon.icns" 2>/dev/null || true
                        SetFile -a C "$MOUNT_POINT" 2>/dev/null || true
                    fi
                fi
                DISK_NAME="$(basename "$MOUNT_POINT")"
                if python3 - "$DISK_NAME" "$APP_NAME" <<'PYEOF'
import subprocess, sys
disk_name, app_name = sys.argv[1], sys.argv[2]
script = f'''
tell application "Finder"
    tell disk "{disk_name}"
        open
        set current view of container window to icon view
        set toolbar visible of container window to false
        set statusbar visible of container window to false
        set the bounds of container window to {{200, 140, 740, 480}}
        set viewOptions to the icon view options of container window
        set arrangement of viewOptions to not arranged
        set icon size of viewOptions to 96
        set position of item "{app_name}.app" of container window to {{155, 165}}
        set position of item "Applications" of container window to {{385, 165}}
        update without registering applications
        delay 1
        close
    end tell
end tell
'''
try:
    res = subprocess.run(["osascript", "-e", script], capture_output=True, text=True, timeout=10)
    sys.exit(res.returncode)
except Exception:
    sys.exit(1)
PYEOF
                then
                    sync
                    if [ -s "$MOUNT_POINT/.DS_Store" ]; then
                        LAYOUT_MODE="finder-window-layout-udzo"
                        echo "==> Finder layout & custom volume icon applied cleanly on RW volume."
                    else
                        LAYOUT_MODE="custom-icon-udzo"
                        echo "==> Notice: Finder did not emit .DS_Store; preserving custom volume icon via UDZO convert."
                    fi
                else
                    LAYOUT_MODE="custom-icon-udzo"
                    echo "==> Notice: Finder AppleScript unavailable or blocked (headless/TCC); preserving custom volume icon via UDZO convert."
                fi
                # Re-assert .VolumeIcon.icns and custom volume icon bit C after Finder closes
                if [ -n "$VOL_ICON_SRC" ] && [ -s "$VOL_ICON_SRC" ]; then
                    [ -s "$MOUNT_POINT/.VolumeIcon.icns" ] || cp "$VOL_ICON_SRC" "$MOUNT_POINT/.VolumeIcon.icns"
                    if command -v SetFile >/dev/null 2>&1; then
                        SetFile -c icnC "$MOUNT_POINT/.VolumeIcon.icns" 2>/dev/null || true
                        SetFile -a C "$MOUNT_POINT" 2>/dev/null || true
                    fi
                fi
                sync
                USE_RW_CONVERT=1
            fi
            if [ -n "$MOUNT_DEV" ]; then
                hdiutil detach "$MOUNT_DEV" -quiet 2>/dev/null || hdiutil detach "$MOUNT_DEV" -force -quiet 2>/dev/null || true
                MOUNT_DEV=""
            fi
        fi
    fi
else
    echo "==> Step 2: Using clean direct UDZO layout..."
fi

echo "==> Step 3: Creating compressed UDZO DMG ($LAYOUT_MODE)..."
mkdir -p "$(dirname "$OUTPUT_DMG")"
rm -f "$OUTPUT_DMG"

if [ "$USE_RW_CONVERT" -eq 1 ] && [ -f "$RW_DMG" ]; then
    hdiutil convert \
        "$RW_DMG" \
        -format UDZO \
        -imagekey zlib-level=9 \
        -ov \
        -o "$OUTPUT_DMG" >/dev/null
else
    hdiutil create \
        -srcfolder "$STAGE_DIR" \
        -volname "$VOL_NAME" \
        -fs HFS+ \
        -format UDZO \
        -imagekey zlib-level=9 \
        -ov \
        "$OUTPUT_DMG" >/dev/null
fi

echo "==> Step 4: Verifying DMG integrity & volume cleanliness..."
hdiutil verify "$OUTPUT_DMG" >/dev/null

DMG_BYTES="$(python3 -c 'import os, sys; print(os.path.getsize(sys.argv[1]))' "$OUTPUT_DMG")"
DMG_FMT="$(python3 -c "b=$DMG_BYTES; print(f'{b/1024:.1f} KB ({b/1048576:.2f} MB)')")"
DMG_SHA256="$(shasum -a 256 "$OUTPUT_DMG" | awk '{print $1}')"

if [ -n "$SHA256_OUT" ]; then
    mkdir -p "$(dirname "$SHA256_OUT")"
    printf '%s  %s\n' "$DMG_SHA256" "$(basename "$OUTPUT_DMG")" > "$SHA256_OUT"
    echo "==> Wrote SHA-256 checksum to $SHA256_OUT"
fi

echo "==> DMG packaged successfully ($LAYOUT_MODE):"
echo "    Path:   $OUTPUT_DMG"
echo "    Size:   $DMG_FMT ($DMG_BYTES bytes)"
echo "    SHA256: $DMG_SHA256"
