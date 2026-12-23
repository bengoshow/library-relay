import Foundation
import SQLite3

enum Failure: Error { case invalid }
var db: OpaquePointer?
func requireOK(_ n: Int32) throws { if n != SQLITE_OK { throw Failure.invalid } }
func execute(_ sql: String) throws { try requireOK(sqlite3_exec(db, sql, nil, nil, nil)) }
func stored(_ key: String) throws -> String {
  var st: OpaquePointer?
  try requireOK(sqlite3_prepare_v2(db, "SELECT value FROM storage WHERE key = ?", -1, &st, nil))
  defer { sqlite3_finalize(st) }
  try requireOK(
    sqlite3_bind_text(st, 1, key, -1, unsafeBitCast(-1, to: sqlite3_destructor_type.self)))
  switch sqlite3_step(st) {
  case SQLITE_ROW: return String(cString: sqlite3_column_text(st, 0))
  case SQLITE_DONE: return ""
  default: throw Failure.invalid
  }
}
func put(_ key: String, _ value: String) throws {
  var st: OpaquePointer?
  try requireOK(sqlite3_prepare_v2(db, "INSERT OR REPLACE INTO storage VALUES(?,?)", -1, &st, nil))
  defer { sqlite3_finalize(st) }
  for (i, v) in [key, value].enumerated() {
    try requireOK(
      sqlite3_bind_text(
        st, Int32(i + 1), v, -1, unsafeBitCast(-1, to: sqlite3_destructor_type.self)))
  }
  guard sqlite3_step(st) == SQLITE_DONE else { throw Failure.invalid }
}
