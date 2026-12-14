set -eu
npx tsc
version=$(node -p "require('./package.json').version")
app="build/Library Relay.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
swiftc -target arm64-apple-macos13.0 -parse-as-library -module-cache-path build/modules src/main.swift src/Covers.swift src/GoogleBooks.swift -o "$app/MacOS/Relay"
cp src/nap.svg src/poweredby.png build/app.js src/index.html src/style.css node_modules/papaparse/papaparse.min.js fixtures/demo.json "$app/Resources/"
cat > "$app/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.libraryrelay.mac</string>
<key>CFBundleName</key><string>Library Relay</string>
<key>CFBundleExecutable</key><string>Relay</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>2</string>
<key>CFBundleShortVersionString</key><string>$version</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
</dict></plist>
PLIST
codesign --force --sign - "$app/.."
