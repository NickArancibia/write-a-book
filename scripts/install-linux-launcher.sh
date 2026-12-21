#!/usr/bin/env bash
# Installs Write A Book in the Linux menu and dock (for your user only):
#   1. builds the release version (no installer),
#   2. copies the icon into your user's icon theme,
#   3. creates the .desktop launcher.
# The dock recognizes the window by its WM_CLASS ("write-a-book"), so the icon
# also shows up when you run `npm run tauri dev`.
# Usage: scripts/install-linux-launcher.sh [--no-build]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="$ROOT/src-tauri/target/release/write-a-book"
APPS="$HOME/.local/share/applications"
ICONS="$HOME/.local/share/icons/hicolor"

if [ "${1:-}" != "--no-build" ]; then
  (cd "$ROOT" && npx tauri build --no-bundle)
fi
[ -x "$BIN" ] || { echo "$BIN not found: run the script without --no-build" >&2; exit 1; }

for size in 32 64 128 256 512; do
  case $size in
    32|64|128) src="$ROOT/src-tauri/icons/${size}x${size}.png" ;;
    256) src="$ROOT/src-tauri/icons/128x128@2x.png" ;;
    512) src="$ROOT/src-tauri/icons/icon.png" ;;
  esac
  install -Dm644 "$src" "$ICONS/${size}x${size}/apps/write-a-book.png"
done

mkdir -p "$APPS"
cat > "$APPS/write-a-book.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Write A Book
Comment=Plan and write your novel: characters, world and manuscript
Comment[es]=Tu taller de escritura: personajes, mundo y manuscrito
Exec=$BIN
Icon=write-a-book
StartupWMClass=write-a-book
Terminal=false
Categories=Office;WordProcessor;
DESKTOP

command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q -t "$ICONS" || true
echo "Done: Write A Book is in the applications menu ($APPS/write-a-book.desktop)."
