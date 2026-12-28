set -eu
node scripts/check-release-notes.cjs
npx tsc
version=$(node -p "require('./package.json').version")
build=$(node -p "require('./package.json').macBuild")
app="build/Relay.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
swiftc -target arm64-apple-macos13.0 -parse-as-library -module-cache-path build/modules src/main.swift src/RelayAboutWindow.swift src/RecommendationChat.swift src/Storage.swift src/LibraryBackup.swift src/Covers.swift src/GoogleBooks.swift -o "$app/MacOS/Relay"
cp src/nap.svg src/poweredby.png build/app.js src/index.html src/style.css node_modules/papaparse/papaparse.min.js fixtures/demo.json "$app/Resources/"
cp src/guide-import.jpg src/guide-exports.jpg "$app/Resources/"
cp -R fixtures/borrowing-practice "$app/Resources/"
cp node_modules/papaparse/LICENSE "$app/Resources/PapaParse-License.txt"
swift -module-cache-path build/modules src/icons/render.swift "$app/Resources"
iconutil -c icns build/Relay.iconset -o "$app/Resources/Relay.icns"
cat > "$app/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.libraryrelay.mac</string>
<key>CFBundleName</key><string>Relay</string>
<key>CFBundleExecutable</key><string>Relay</string>
<key>CFBundleIconFile</key><string>Relay.icns</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>$build</string>
<key>CFBundleShortVersionString</key><string>$version</string>
<key>NSHumanReadableCopyright</key><string>Copyright © 2026 Ben Goshow</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
</dict></plist>
PLIST
codesign --force --sign - "$app/.."
