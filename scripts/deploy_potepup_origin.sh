#!/usr/bin/env bash
set -euo pipefail

# PotePup Atomic Origin Build & Deploy Script
# Assembles _pages_dist/ matching .github/workflows/pages.yml and atomically
# flips /srv/potepup-site/current on the origin host with zero-downtime rollback.
#
# Environment overrides:
#   POTEPUP_DEPLOY_HOST  (default: potepup-deploy@60.205.218.61)
#   POTEPUP_REMOTE_ROOT  (default: /srv/potepup-site)
#   POTEPUP_VERSION      (default: 0.2.0)
#   POTEPUP_BUILD_ONLY   (set to 1 to assemble and verify _pages_dist/ without SSH upload)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${REPO_ROOT}"

DEPLOY_HOST="${POTEPUP_DEPLOY_HOST:-potepup-deploy@60.205.218.61}"
REMOTE_ROOT="${POTEPUP_REMOTE_ROOT:-/srv/potepup-site}"
VERSION="${POTEPUP_VERSION:-0.2.0}"
BUILD_ONLY="${POTEPUP_BUILD_ONLY:-0}"

SHORT_SHA="$(git rev-parse --short HEAD 2>/dev/null || echo 'nogit')"
RELEASE_BASE="v${VERSION}-${SHORT_SHA}"

echo "[deploy] Step 1/4: Building and verifying SEO + GEO static pages..."
node scripts/build_seo_pages.mjs
node scripts/verify_seo.mjs

echo "[deploy] Step 2/4: Assembling _pages_dist/..."
rm -rf _pages_dist
mkdir -p _pages_dist _pages_dist/site _pages_dist/app _pages_dist/workshop _pages_dist/examples _pages_dist/assets _pages_dist/docs/assets

# 1. Copy ALL of site/* (including pillar subdirs, en/, 404.html, .well-known/, IndexNow key .txt)
cp -R site/. _pages_dist/
cp -f site/index.html _pages_dist/site/index.html
if [ -d site/assets ]; then
  mkdir -p _pages_dist/site/assets
  cp -R site/assets/. _pages_dist/site/assets/
fi
if [ -d site/.well-known ]; then
  mkdir -p _pages_dist/.well-known
  cp -R site/.well-known/. _pages_dist/.well-known/
fi

# 2. Copy app/renderer (excluding gitignored local dev dirs), workshop, examples, tracked assets/sponsor, docs/assets, docs/images, custom-skin-format.md
cp -R app/renderer _pages_dist/app/renderer
rm -rf _pages_dist/app/renderer/screenshots _pages_dist/app/renderer/scripts _pages_dist/app/renderer/assets/nano_clean
cp -R workshop/. _pages_dist/workshop/
cp -R examples/. _pages_dist/examples/
if [ -d assets/sponsor ]; then
  mkdir -p _pages_dist/assets/sponsor
  cp -R assets/sponsor/. _pages_dist/assets/sponsor/
fi
cp -R docs/assets/. _pages_dist/docs/assets/
if [ -d docs/images ]; then
  mkdir -p _pages_dist/docs/images
  cp -R docs/images/. _pages_dist/docs/images/
fi
if [ -f docs/custom-skin-format.md ]; then
  cp -f docs/custom-skin-format.md _pages_dist/docs/custom-skin-format.md
fi

# 3. Canonical root crawler / AI / static files
cp -f llms.txt _pages_dist/llms.txt
cp -f llms-full.txt _pages_dist/llms-full.txt
cp -f site/robots.txt _pages_dist/robots.txt
cp -f site/sitemap.xml _pages_dist/sitemap.xml
touch _pages_dist/.nojekyll

# 4. Normalize parent-relative paths in root _pages_dist/index.html and verify 100% 200-OK links
python3 - << 'PY'
import pathlib, re

root = pathlib.Path("_pages_dist")
root_index = root / "index.html"
if root_index.is_file():
    html = root_index.read_text(encoding="utf-8")
    html = re.sub(
        r'\b(href|src)=(["\'])\.\./(workshop|app|examples|assets|docs)/',
        r'\1=\2./\3/',
        html,
    )
    if not (root / "dist").exists():
        html = re.sub(
            r'\bhref=(["\'])\.\./dist/PotePup-[^"\']+\.dmg\1(\s+download)?',
            r'href="https://potepup.kurocat.cc/downloads/v0.2.0/PotePup-macOS-universal.dmg"',
            html,
        )
    root_index.write_text(html, encoding="utf-8")

site_index = root / "site" / "index.html"
if site_index.is_file():
    s_html = site_index.read_text(encoding="utf-8")
    s_html = re.sub(
        r'\bhref=(["\'])(download/|faq/|desktop-pet-guide/|macos-guide/|linux-uos-guide/|obs-guide/|workshop-guide/|security/|changelog/|en/|llms\.txt|llms-full\.txt|sitemap\.xml)\1',
        r'href=\1../\2\1',
        s_html,
    )
    if not (root / "dist").exists():
        s_html = re.sub(
            r'\bhref=(["\'])\.\./dist/PotePup-[^"\']+\.dmg\1(\s+download)?',
            r'href="https://potepup.kurocat.cc/downloads/v0.2.0/PotePup-macOS-universal.dmg"',
            s_html,
        )
    site_index.write_text(s_html, encoding="utf-8")

for ds in root.rglob(".DS_Store"):
    ds.unlink()

required = [
    "index.html",
    "en/index.html",
    "download/index.html",
    "en/download/index.html",
    "faq/index.html",
    "en/faq/index.html",
    "desktop-pet-guide/index.html",
    "en/desktop-pet-guide/index.html",
    "macos-guide/index.html",
    "en/macos-guide/index.html",
    "linux-uos-guide/index.html",
    "en/linux-uos-guide/index.html",
    "obs-guide/index.html",
    "en/obs-guide/index.html",
    "workshop-guide/index.html",
    "en/workshop-guide/index.html",
    "security/index.html",
    "en/security/index.html",
    "changelog/index.html",
    "en/changelog/index.html",
    "404.html",
    ".well-known/security.txt",
    "site/index.html",
    "workshop/index.html",
    "app/renderer/index.html",
    "llms.txt",
    "llms-full.txt",
    "robots.txt",
    "sitemap.xml",
    ".nojekyll",
]
missing = [p for p in required if not (root / p).exists()]
if missing:
    raise SystemExit(f"Missing required files in _pages_dist: {missing}")

indexnow_files = [p.name for p in root.glob("*.txt") if re.fullmatch(r"[0-9a-f]{32}\.txt", p.name)]
if not indexnow_files:
    raise SystemExit("Missing 32-hex IndexNow verification key .txt in _pages_dist/")

attr_re = re.compile(r'\b(?:href|src)=["\']([^"\']+)["\']')
broken = []
html_pages = sorted(p for p in root.rglob("*.html") if p.is_file() and not str(p.relative_to(root)).startswith("site/"))
html_pages.append(root / "site" / "index.html")
for page in html_pages:
    rel_html = str(page.relative_to(root))
    text = page.read_text(encoding="utf-8")
    for m in attr_re.finditer(text):
        raw = m.group(1).strip()
        if not raw or raw.startswith(("#", "http://", "https://", "data:", "mailto:", "javascript:", "blob:")):
            continue
        if "${" in raw or "{{" in raw:
            continue
        clean = raw.split("#", 1)[0].split("?", 1)[0]
        if not clean:
            continue
        if clean.startswith("/"):
            target = (root / clean.lstrip("/")).resolve()
        else:
            target = (page.parent / clean).resolve()
        if not target.exists():
            broken.append(f"{rel_html} -> {raw}")
if broken:
    raise SystemExit("Broken local links detected in _pages_dist:\n  " + "\n  ".join(broken))
print(f"[deploy] Verified _pages_dist ({len(html_pages)} HTML pages, IndexNow {indexnow_files[0]}) — 0 broken local links.")
PY

if [ "${BUILD_ONLY}" = "1" ]; then
  echo "[deploy] POTEPUP_BUILD_ONLY=1 set; skipping remote upload."
  exit 0
fi

# Pick a unique release directory name so we never clobber an active release (keeps rollback intact)
RELEASE_NAME="${RELEASE_BASE}"
if ssh -o BatchMode=yes "${DEPLOY_HOST}" "[ -e '${REMOTE_ROOT}/releases/${RELEASE_NAME}' ]"; then
  RELEASE_NAME="${RELEASE_BASE}-$(date -u +%Y%m%d%H%M%S)"
fi
REMOTE_RELEASE_DIR="${REMOTE_ROOT}/releases/${RELEASE_NAME}"

echo "[deploy] Step 3/4: Uploading _pages_dist/ -> ${DEPLOY_HOST}:${REMOTE_RELEASE_DIR}/ ..."
TAR_FLAGS=()
if tar --no-xattrs -cf /dev/null -T /dev/null 2>/dev/null; then
  TAR_FLAGS+=(--no-xattrs)
fi
if tar --no-mac-metadata -cf /dev/null -T /dev/null 2>/dev/null; then
  TAR_FLAGS+=(--no-mac-metadata)
fi
COPYFILE_DISABLE=1 tar ${TAR_FLAGS[@]+"${TAR_FLAGS[@]}"} -C _pages_dist -czf - . | ssh -o BatchMode=yes "${DEPLOY_HOST}" "
  set -euo pipefail
  mkdir -p '${REMOTE_RELEASE_DIR}'
  tar -xzf - -C '${REMOTE_RELEASE_DIR}'
  chmod -R a+rX '${REMOTE_RELEASE_DIR}'
"

echo "[deploy] Step 4/4: Atomically flipping ${REMOTE_ROOT}/current -> releases/${RELEASE_NAME} ..."
ssh -o BatchMode=yes "${DEPLOY_HOST}" "
  set -euo pipefail
  ln -sfn 'releases/${RELEASE_NAME}' '${REMOTE_ROOT}/current.tmp'
  mv -Tf '${REMOTE_ROOT}/current.tmp' '${REMOTE_ROOT}/current'
  ls -la '${REMOTE_ROOT}/current'
"

echo "[deploy] SUCCESS — Live release is now ${RELEASE_NAME} (previous releases preserved under ${REMOTE_ROOT}/releases/)."
