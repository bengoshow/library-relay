// Compiled with the production storage and PDF functions in a disposable process.
import Cocoa
import PDFKit
import SQLite3

@main struct TestStorage {
  static func main() throws {
    let dir = URL(fileURLWithPath: CommandLine.arguments[1])
    try requireOK(sqlite3_open(dir.appendingPathComponent("test.sqlite").path, &db))
    if CommandLine.arguments.count > 2 {
      try execute("BEGIN IMMEDIATE")
      try put("state", "partial")
      _exit(77)
    }
    try execute("CREATE TABLE storage(key TEXT PRIMARY KEY,value TEXT NOT NULL)")
    try put("state", "kept")
    let p = Process()
    p.executableURL = URL(fileURLWithPath: CommandLine.arguments[0])
    p.arguments = [dir.path, "interrupt"]
    try p.run()
    p.waitUntilExit()
    guard p.terminationStatus == 77, try stored("state") == "kept" else { throw Failure.invalid }
    print("SQLite recovery passed")
    let file = dir.appendingPathComponent("IndyPL-01.pdf")
    var rect = CGRect(x: 0, y: 0, width: 612, height: 792)
    let context = CGContext(file as CFURL, mediaBox: &rect, nil)!
    context.beginPDFPage(nil)
    NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
    for (index, text) in [
      "Borrowing History", "Signal Fields", "by Lake, Mira", "Book, 2025", "Returned Oct 1, 2026",
    ].enumerated() {
      (text as NSString).draw(
        at: NSPoint(x: 30, y: 700 - index * 30),
        withAttributes: [.font: NSFont.systemFont(ofSize: 14)])
    }
    context.endPDFPage()
    context.closePDF()
    let files = try printouts(dir)
    guard files.count == 1 else { throw Failure.invalid }
    let before = try fingerprint(files)
    try fm.copyItem(at: file, to: dir.appendingPathComponent("Borrowing History (1).pdf"))
    try fm.copyItem(at: file, to: dir.appendingPathComponent("other.pdf"))
    let next = try printouts(dir)
    guard next.count == 2, try fingerprint(next) != before else { throw Failure.invalid }
    let result = try returnsInput(next)
    guard result.contains("Signal Fields") else { throw Failure.invalid }
    try result.write(
      to: dir.appendingPathComponent("extracted.txt"), atomically: true, encoding: .utf8)
    let table = dir.appendingPathComponent("Borrowing History (2).pdf")
    func generate(_ target: URL, copies: Int) {
      let pdf = CGContext(target as CFURL, mediaBox: &rect, nil)!
      for _ in 0..<copies {
        pdf.beginPDFPage(nil)
        NSGraphicsContext.current = NSGraphicsContext(cgContext: pdf, flipped: false)
        func draw(_ text: String, _ x: Int, _ y: Int) {
          (text as NSString).draw(
            at: NSPoint(x: x, y: y), withAttributes: [.font: NSFont.systemFont(ofSize: 10)])
        }
        draw("Borrowing History", 40, 730)
        draw(copies == 1 ? "1 item" : "2 items", 40, 710)
        draw("Title", 40, 665)
        draw("Author", 225, 665)
        draw("Format", 330, 665)
        draw("Item details", 430, 665)
        draw("Checked", 510, 678)
        draw("Out On", 510, 665)
        draw("Glass Lake", 40, 630)
        draw("Vale, Ari", 225, 630)
        draw("Book, 2023", 330, 630)
        draw("FIC VAL", 430, 630)
        draw("Oct 1, 2026", 510, 630)
        pdf.endPDFPage()
      }
      pdf.closePDF()
    }
    generate(table, copies: 1)
    let repeated = dir.appendingPathComponent("duplicate.pdf")
    generate(repeated, copies: 2)
    if (try? returnsInput([repeated])) != nil { throw Failure.invalid }
    let output = try returnsInput([table])
    guard output.contains("INDY_TABLE:"), output.contains("Glass Lake"),
      output.contains("Oct 1, 2026")
    else { throw Failure.invalid }
    try verifyPrintPages(["History 1/2", "Page 2 of 68 2/2"])
    for bad in [["1/2", "1/2"], ["1/3", "2/3"], ["1/2", "missing"]] {
      if (try? verifyPrintPages(bad)) != nil { throw Failure.invalid }
    }
    let bundled = URL(fileURLWithPath: "build/Library Relay.app/Contents/Resources/borrowing-practice",
      isDirectory: true)
    let practicePDFs = try printouts(bundled)
    guard practicePDFs.count == 3 else { throw Failure.invalid }
    let extracted = try returnsInput(practicePDFs)
    guard extracted.components(separatedBy: "INDY_TABLE:").count == 4,
      extracted.contains("Glass Lake"), extracted.contains("The Weather Atlas"),
      extracted.contains("A Room for Clouds"), !extracted.contains("Fictional records")
    else { throw Failure.invalid }
    print("PDFKit, page numbering, folder selection and bundled sample PDFs passed")
  }
}
