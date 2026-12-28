import Foundation
import SQLite3

@main struct BackupChecks {
  static func main() throws {
    let dir = URL(fileURLWithPath: CommandLine.arguments[1])
    let recovery = dir.appendingPathComponent("recovery")
    let backup = dir.appendingPathComponent("test.relaybackup")
    try requireOK(sqlite3_open(dir.appendingPathComponent("backup-test.sqlite").path, &db))
    if CommandLine.arguments.count > 2 {
      // Simulate a process stopping after the delete and before any insert commits.
      try requireOK(sqlite3_create_function_v2(db, "stop_restore", 0, SQLITE_UTF8, nil,
        { _, _, _ in _exit(77) }, nil, nil, nil))
      try execute("CREATE TEMP TRIGGER interrupt BEFORE INSERT ON storage BEGIN SELECT stop_restore(); END")
      _ = try LibraryBackup.read(from: backup).restore(recoveryDirectory: recovery)
      throw Failure.invalid
    }
    try execute("CREATE TABLE storage(key TEXT PRIMARY KEY,value TEXT NOT NULL)")
    let original = #"{"version":1,"loans":[{"title":"Quiet Rivers"}],"books":[],"decisions":{"loan":{"choice":"Finished","rating":"5"}},"candidates":[{"title":"Sample"}],"dismissed":["Sample"],"pubs":[{"stage":"verified"}]}"#
    let second = #"{"version":1,"loans":[],"books":[],"decisions":{},"pubs":[]}"#
    let picture = Data([0xff, 0xd8, 0xff, 0xd9]).base64EncodedString()
    try put("state", original)
    try put("folder", "/example/pdfs")
    try put("stamp", "last import")
    try put("cover:book", picture)
    try put("private-test-key", "excluded")
    try LibraryBackup.current().write(to: backup)
    let incoming = try LibraryBackup.read(from: backup)
    guard incoming.summary.contains("Loans · 1"), incoming.summary.contains("/example/pdfs") else { throw Failure.invalid }
    try execute("DELETE FROM storage")
    try put("state", second)
    try put("path", "/example/other.csv")
    try put("cover:other", picture)
    try put("private-test-key", "retained")
    let child = Process()
    child.executableURL = URL(fileURLWithPath: CommandLine.arguments[0])
    child.arguments = [dir.path, "interrupt"]
    try child.run()
    child.waitUntilExit()
    guard child.terminationStatus == 77, try stored("state") == second,
      try stored("cover:other") == picture, try stored("path") == "/example/other.csv"
    else { throw Failure.invalid }
    let copies = try FileManager.default.contentsOfDirectory(at: recovery, includingPropertiesForKeys: nil)
    guard copies.count == 1 else { throw Failure.invalid }
    _ = try LibraryBackup.read(from: copies[0])
    let undo = try incoming.restore(recoveryDirectory: recovery)
    guard try stored("state") == original, try stored("folder") == "/example/pdfs",
      try stored("stamp") == "last import", try stored("path").isEmpty,
      try stored("cover:book") == picture, try stored("cover:other").isEmpty,
      try stored("private-test-key") == "retained" else { throw Failure.invalid }
    _ = try LibraryBackup.read(from: undo).restore(recoveryDirectory: recovery)
    guard try stored("state") == second, try stored("path") == "/example/other.csv",
      try stored("cover:other") == picture, try stored("folder").isEmpty else { throw Failure.invalid }

    let bytes = try Data(contentsOf: backup)
    let envelope = try PropertyListSerialization.propertyList(from: bytes, format: nil) as! [String: Any]
    let records = try PropertyListDecoder().decode([String: String].self, from: envelope["payload"] as! Data)
    guard records["private-test-key"] == nil else { throw Failure.invalid }
    let broken = dir.appendingPathComponent("bad.relaybackup")
    for (key, value): (String, Any) in [("version", 2), ("checksum", Data()), ("payload", Data())] {
      var changed = envelope
      changed[key] = value
      try PropertyListSerialization.data(fromPropertyList: changed, format: .binary, options: 0).write(to: broken)
      guard (try? LibraryBackup.read(from: broken)) == nil else { throw Failure.invalid }
    }
    try bytes.prefix(bytes.count / 2).write(to: broken)
    guard (try? LibraryBackup.read(from: broken)) == nil,
      (try? incoming.restore(recoveryDirectory: backup)) == nil, try stored("state") == second
    else { throw Failure.invalid }
    print("Backup round trip, recovery copy, interruption, damaged files, and incompatible version passed")
  }
}
