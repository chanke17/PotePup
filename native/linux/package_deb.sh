#!/usr/bin/env bash
set -euo pipefail

# Backward-compatible wrapper delegating to build_deb.sh
ROOT="$(cd "$(dirname "$0")" && pwd)"
exec "$ROOT/build_deb.sh" "$@"
