#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
fail() { echo "$*" >&2; exit 1; }
[[ $# == 1 ]] || fail "Usage: npm run release:dmg -- vMAJOR.MINOR.PATCH"
[[ $(uname -s) == Darwin && $(uname -m) == arm64 ]] || fail "Use an Apple silicon Mac."
: "${DEVELOPER_ID_APPLICATION:?Set the Developer ID Application identity from your Keychain}"
: "${NOTARY_PROFILE:?Set the name of the notarytool Keychain profile}"
tag=$1
commit=$(git rev-parse HEAD)
git diff --quiet HEAD -- || fail "Commit tracked changes before building a release."
if git show-ref --verify --quiet "refs/tags/$tag"; then
  [[ $(git rev-parse "refs/tags/$tag^{commit}") == "$commit" ]] || fail "Tag points to another commit."
fi

mkdir -p build
out=$(mktemp -d "$PWD/build/release.XXXXXXXX")
work=$(mktemp -d "${TMPDIR:-/tmp}/library-relay-release.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir "$work/source" "$work/volume"
git archive "$commit" | tar -x -C "$work/source"
cd "$work/source"
node scripts/release-notes.cjs "$tag" > "$work/release-notes.md"
version=$(node -p "require('./package.json').version")
build=$(node -p "require('./package.json').macBuild")
npm ci
bash package.sh

# Locate the bundle produced by this checkout, including after a product rename.
apps=(build/*.app)
[[ ${#apps[@]} == 1 && -d "${apps[0]}" ]] || fail "Expected one freshly built app."
app="$work/volume/${apps[0]##*/}"
ditto "${apps[0]}" "$app"
plist="$app/Contents/Info.plist"
[[ $(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$plist") == "$build" &&
   $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist") == "$version" &&
   $(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$plist") == local.libraryrelay.mac ]] ||
  fail "Packaged identity or version differs from release inputs."

notarize() {
  xcrun notarytool submit "$1" --keychain-profile "$NOTARY_PROFILE" --wait --output-format json > "$2"
  node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1])); if(r.status!=="Accepted") throw Error("Notarization "+r.status+" ("+r.id+")")' "$2"
}

codesign --force --options runtime --timestamp --sign "$DEVELOPER_ID_APPLICATION" "$app"
codesign --verify --deep --strict -R='anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists' "$app"
ditto -c -k --keepParent "$app" "$work/app.zip"
notarize "$work/app.zip" "$out/app-notarization.json"
xcrun stapler staple "$app"
xcrun stapler validate "$app"
spctl --assess --type execute "$app"
ln -s /Applications "$work/volume/Applications"
image="LibraryRelay-$version-$build-arm64.dmg"
app_name=${app##*/}
hdiutil create -volname "${app_name%.app}" -srcfolder "$work/volume" -fs HFS+ -format UDZO "$work/$image"
codesign --force --timestamp --sign "$DEVELOPER_ID_APPLICATION" "$work/$image"
notarize "$work/$image" "$out/dmg-notarization.json"
xcrun stapler staple "$work/$image"
xcrun stapler validate "$work/$image"
hdiutil verify "$work/$image"
spctl --assess --type open --context context:primary-signature "$work/$image"
mv "$work/$image" "$out/$image"
cp "$work/release-notes.md" "$out/release-notes.md"
cd "$out"
shasum -a 256 "$image" > "$image.sha256"
echo "$commit" > source-commit.txt
echo "Release candidate for review: $out/$image"
