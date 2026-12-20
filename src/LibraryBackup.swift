import CryptoKit
import Foundation
import SQLite3

// Only these rows belong to the portable library. Future storage keys are opt-in.
private let libraryRows = "key IN ('state','path','folder','stamp') OR key GLOB 'cover:*'"

private struct BackupFile: Codable {
  let format: String
  let version: Int
  let payload: Data
  let checksum: Data
}

struct LibraryBackup {
  private let rows: [String: String]
  let summary: String
  private static let maximumSize = 256 * 1024 * 1024

  private init(rows: [String: String]) throws {
    var covers = 0
    for (key, value) in rows {
      guard !key.utf8.contains(0), !value.utf8.contains(0) else { throw Failure.invalid }
      if key.hasPrefix("cover:"), key.count > 6 {
        if !value.isEmpty {
          guard let bytes = Data(base64Encoded: value), bytes.starts(with: [0xff, 0xd8]) else {
            throw Failure.invalid
          }
          covers += 1
        }
      } else if !["state", "path", "folder", "stamp"].contains(key) {
        throw Failure.invalid
      }
    }
    struct Review: Decodable {
      let choice: String
      let rating: String?
    }
    struct Publication: Decodable {
      let stage: String
    }
    struct SavedState: Decodable {
      let version: Int
      let loans, books: [[String: String]]
      let decisions: [String: Review]
      let pubs: [Publication]
      let candidates: [[String: String]]?
      let dismissed: [String]?
    }
    let state = try rows["state"].map { try JSONDecoder().decode(SavedState.self, from: Data($0.utf8)) }
    guard state?.version == 1 || rows.isEmpty else { throw Failure.invalid }
    let source: String
    if let folder = rows["folder"] {
      source = "Watched folder: " + folder
    } else if let path = rows["path"] {
      let files = path.hasPrefix("/") ? [path] : try JSONDecoder().decode([String].self, from: Data(path.utf8))
      source = "Source files: " + files.joined(separator: ", ")
    } else {
      source = "No connected source"
    }
    self.rows = rows
    self.summary = [
      "Loans · \(state?.loans.count ?? 0)    Goodreads books · \(state?.books.count ?? 0)",
      "Decisions · \(state?.decisions.count ?? 0)    Publications · \(state?.pubs.count ?? 0)",
      "Candidates · \(state?.candidates?.count ?? 0)    Dismissals · \(state?.dismissed?.count ?? 0)    Covers · \(covers)",
      source,
    ].joined(separator: "\n")
  }

  static func current() throws -> LibraryBackup {
    var statement: OpaquePointer?
    try requireOK(sqlite3_prepare_v2(db, "SELECT key,value FROM storage WHERE " + libraryRows, -1, &statement, nil))
    defer { sqlite3_finalize(statement) }
    var rows = [String: String]()
    var result = sqlite3_step(statement)
    while result == SQLITE_ROW {
      let key = String(cString: sqlite3_column_text(statement, 0))
      rows[key] = String(cString: sqlite3_column_text(statement, 1))
      result = sqlite3_step(statement)
    }
    guard result == SQLITE_DONE else { throw Failure.invalid }
    return try LibraryBackup(rows: rows)
  }

  func write(to file: URL) throws {
    let encoder = PropertyListEncoder()
    encoder.outputFormat = .binary
    let payload = try encoder.encode(rows)
    let data = try encoder.encode(BackupFile(format: "Library Relay", version: 1, payload: payload,
      checksum: Data(SHA256.hash(data: payload))))
    guard data.count <= Self.maximumSize else { throw Failure.invalid }
    try data.write(to: file, options: .atomic)
  }

  static func read(from file: URL) throws -> LibraryBackup {
    let info = try file.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
    guard info.isRegularFile == true, let size = info.fileSize, size <= maximumSize else { throw Failure.invalid }
    let handle = try FileHandle(forReadingFrom: file)
    defer { try? handle.close() }
    guard let data = try handle.read(upToCount: maximumSize + 1), data.count == size else {
      throw Failure.invalid
    }
    let decoder = PropertyListDecoder()
    let archive = try decoder.decode(BackupFile.self, from: data)
    guard archive.format == "Library Relay", archive.version == 1,
      Data(SHA256.hash(data: archive.payload)) == archive.checksum else { throw Failure.invalid }
    return try LibraryBackup(rows: decoder.decode([String: String].self, from: archive.payload))
  }

  func restore(recoveryDirectory: URL) throws -> URL {
    try FileManager.default.createDirectory(at: recoveryDirectory, withIntermediateDirectories: true,
      attributes: [.posixPermissions: 0o700])
    let file = recoveryDirectory.appendingPathComponent("Before restore \(UUID().uuidString).relaybackup")
    try execute("BEGIN IMMEDIATE")
    do {
      let previous = try Self.current()
      try previous.write(to: file)
      guard try Self.read(from: file).rows == previous.rows else { throw Failure.invalid }
      try execute("DELETE FROM storage WHERE " + libraryRows)
      for (key, value) in rows { try put(key, value) }
      try execute("COMMIT")
      return file
    } catch {
      try? execute("ROLLBACK")
      throw error
    }
  }
}
