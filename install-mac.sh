#!/bin/bash
set -euo pipefail
umask 022
cd "$(dirname "$0")"
fail() { echo "$*" >&2; exit 1; }
[[ $(uname -s) == Darwin && $(uname -m) == arm64 ]] || fail "Run on Apple silicon in a native Mac terminal."
[[ $(sw_vers -productVersion | cut -d. -f1) -ge 13 ]] || fail "macOS 13 or later required."
xcrun --find swiftc >/dev/null || fail "Run xcode-select --install, then retry."
applications=/Applications
dest="$applications/Relay.app"
legacy="$applications/Library Relay.app"
bundle=local.libraryrelay.mac
version=$(node -p "require('./package.json').version")
build=$(node -p "require('./package.json').macBuild")
check_quit() {
  if pgrep -x Relay >/dev/null; then fail "Quit Relay with Command-Q, then retry."; fi
}
present() { [[ -e "$1" || -L "$1" ]]; }
plist() { /usr/libexec/PlistBuddy -c "Print :$2" "$1/Contents/Info.plist"; }
check_quit
if present "$dest" && present "$legacy"; then
  fail "Both Relay.app and Library Relay.app are in Applications. Move the extra copy out of Applications before retrying."
fi
previous="$dest"
if present "$legacy"; then previous="$legacy"; fi
if present "$previous"; then
  [[ ! -L "$previous" && $(plist "$previous" CFBundleIdentifier) == "$bundle" ]] || fail "Unexpected existing app. Stopping."
  old=$(plist "$previous" CFBundleVersion)
  [[ "$old" =~ ^[0-9]+$ && "$old" -le "$build" ]] || fail "A newer or unrecognized version is installed."
fi
echo "Building Relay ${version}…"
bash package.sh
app="$PWD/build/Relay.app"
verify() {
  codesign --verify --deep --strict "$1" &&
  [[ -x "$1/Contents/MacOS/Relay" ]] &&
  [[ $(plist "$1" CFBundleIdentifier) == "$bundle" ]] &&
  [[ $(plist "$1" CFBundleName) == Relay ]] &&
  [[ $(plist "$1" CFBundleShortVersionString) == "$version" ]] &&
  [[ $(plist "$1" CFBundleVersion) == "$build" ]]
}
verify "$app" || fail "Build verification failed."
check_quit
backup="$HOME/Library/Application Support/Library Relay Backups"
mkdir -p "$backup"
backup=$(mktemp -d "$backup/upgrade.XXXXXXXX")
echo "Backup folder: $backup"
data="$HOME/Library/Application Support/Library Relay"
if [[ -d "$data" ]]; then ditto "$data" "$backup/Library Relay"; fi
if [[ -d "$previous" ]]; then ditto "$previous" "$backup/$(basename "$previous")"; fi
if [[ ! -w "$applications" || ( -e "$previous" && ! -w "$previous" ) ]]; then
  if [[ "$previous" == "$legacy" ]]; then
    echo "Use Finder to move Library Relay.app out of Applications first. The original is backed up above."
  fi
  echo "Use Finder to drag Relay.app into Applications. Choose Replace if prompted and authenticate if needed."
  open -R "$app"
  exit 0
fi

stage=$(mktemp -d "$applications/.relay.XXXXXXXX")
ditto "$app" "$stage/Relay.app"
verify "$stage/Relay.app" || fail "Staged app verification failed."
check_quit
if [[ -e "$previous" ]]; then mv "$previous" "$stage/Previous.app"; fi
if ! mv -n "$stage/Relay.app" "$dest" || [[ -e "$stage/Relay.app" ]] || ! verify "$dest"; then
  if [[ ! -e "$stage/Relay.app" && -e "$dest" ]]; then mv "$dest" "$stage/Failed.app"; fi
  if [[ -e "$stage/Previous.app" ]] && ! present "$previous"; then
    mv "$stage/Previous.app" "$previous"
  fi
  fail "Installation failed. See the backup folder above."
fi
if [[ -d "$stage/Previous.app" ]]; then
  mv "$stage/Previous.app" "$HOME/.Trash/$(basename "$previous" .app)-$(basename "$stage").app" ||
    echo "Prior copy retained in $stage"
fi
rmdir "$stage" 2>/dev/null || true
echo "Installed Relay $version in Applications."
open "$dest"
