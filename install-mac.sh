#!/bin/bash
set -euo pipefail
umask 022
cd "$(dirname "$0")"
fail() { echo "$*" >&2; exit 1; }
[[ $(uname -s) == Darwin && $(uname -m) == arm64 ]] || fail "Run on Apple silicon in a native Mac terminal."
[[ $(sw_vers -productVersion | cut -d. -f1) -ge 13 ]] || fail "macOS 13 or later required."
xcrun --find swiftc >/dev/null || fail "Run xcode-select --install, then retry."
dest="/Applications/Relay.app"
legacy="/Applications/Library Relay.app"
previous="$dest"
bundle=local.libraryrelay.mac
version=$(node -p "require('./package.json').version")
build=11
check_quit() {
  if pgrep -x Relay >/dev/null; then fail "Quit Relay with Command-Q, then retry."; fi
}
check_quit
if [[ -L "$dest" || -L "$legacy" ]]; then fail "Unexpected app symlink in Applications. Stopping."; fi
if [[ -e "$legacy" ]]; then
  [[ ! -e "$dest" ]] || fail "Both Relay.app and Library Relay.app exist. Resolve the duplicate before installing."
  previous="$legacy"
fi
if [[ -e "$previous" ]]; then
  [[ ! -L "$previous" && $(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$previous/Contents/Info.plist") == "$bundle" ]] || fail "Unexpected existing app. Stopping."
  old=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$previous/Contents/Info.plist")
  [[ "$old" =~ ^[0-9]+$ && "$old" -le "$build" ]] || fail "A newer or unrecognized version is installed."
fi
echo "Building Relay $version…"
bash package.sh
app="$PWD/build/Relay.app"
verify() {
  codesign --verify --deep --strict "$1" &&
  [[ -x "$1/Contents/MacOS/Relay" ]] &&
  [[ $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$1/Contents/Info.plist") == "$version" ]] &&
  [[ $(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$1/Contents/Info.plist") == "$build" ]]
}
verify "$app" || fail "Build verification failed."
check_quit
backup="$HOME/Library/Application Support/Library Relay Backups"
mkdir -p "$backup"
backup=$(mktemp -d "$backup/upgrade.XXXXXXXX")
echo "Backup folder: $backup"
data="$HOME/Library/Application Support/Library Relay"
if [[ -d "$data" ]]; then ditto "$data" "$backup/Library Relay"; fi
if [[ -d "$previous" ]]; then ditto "$previous" "$backup/${previous##*/}"; fi
if [[ ! -w /Applications || ( -e "$previous" && ! -w "$previous" ) ]]; then
  if [[ "$previous" == "$legacy" ]]; then
    echo "In Finder, move /Applications/Library Relay.app to the Trash. Your backup is in the folder above."
  fi
  echo "Use Finder to drag Relay.app into Applications and choose Replace. Authenticate if prompted."
  open -R "$app"
  exit 0
fi
stage=$(mktemp -d /Applications/.relay.XXXXXXXX)
ditto "$app" "$stage/Relay.app"
verify "$stage/Relay.app" || fail "Staged app verification failed."
check_quit
if [[ -e "$previous" ]]; then mv "$previous" "$stage/Previous.app"; fi
if ! mv "$stage/Relay.app" "$dest" || ! verify "$dest"; then
  if [[ -e "$dest" ]]; then mv "$dest" "$stage/Failed.app"; fi
  if [[ -e "$stage/Previous.app" ]]; then mv "$stage/Previous.app" "$previous"; fi
  fail "Installation failed. See the backup folder above."
fi
if [[ -d "$stage/Previous.app" ]]; then
  mv "$stage/Previous.app" "$HOME/.Trash/Relay-$(basename "$stage").app" || echo "Prior copy retained in $stage"
fi
rmdir "$stage" 2>/dev/null || true
echo "Installed Relay $version in Applications."
open "$dest"
