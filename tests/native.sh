set -eu
mkdir -p build
dir=$(mktemp -d build/check.XXXXXX)
sed '/^@main/,$d' src/main.swift > "$dir/RelayFunctions.swift"
swiftc -module-cache-path build/modules "$dir/RelayFunctions.swift" src/Storage.swift tests/StorageChecks.swift -o "$dir/test"
"$dir/test" "$dir"
cat "$dir/extracted.txt"
swiftc -module-cache-path build/modules src/Covers.swift tests/CoverChecks.swift -o build/cover-checks
build/cover-checks
swiftc -module-cache-path build/modules src/Covers.swift src/GoogleBooks.swift tests/GoogleChecks.swift -o build/google-checks
build/google-checks
swiftc -module-cache-path build/modules src/Storage.swift src/LibraryBackup.swift tests/BackupChecks.swift -o "$dir/backup-checks"
"$dir/backup-checks" "$dir"
swiftc -module-cache-path build/modules src/RecommendationChat.swift tests/RecommendationChatChecks.swift -o "$dir/chat-checks"
"$dir/chat-checks"
