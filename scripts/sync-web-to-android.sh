#!/usr/bin/env bash
set -euo pipefail

# Build — Sync offline web bundle into Android WebView assets
# Run after `cd web && npm run build` before assembling the Android APK.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC_DIR="$ROOT_DIR/web/dist"
DEST_DIR="$ROOT_DIR/android/app/src/main/assets/www"

if [[ ! -f "$SRC_DIR/index.html" ]]; then
  echo "ERROR: $SRC_DIR/index.html not found. Run 'cd web && npm run build' first." >&2
  exit 1
fi

rm -rf "$DEST_DIR"
mkdir -p "$DEST_DIR"
cp -R "$SRC_DIR/." "$DEST_DIR/"
echo "Synced offline web bundle -> $DEST_DIR"
