import Cocoa
import PDFKit
import SQLite3
import ServiceManagement
import UniformTypeIdentifiers
import UserNotifications
import WebKit

let fm = FileManager.default
let root = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
  .appendingPathComponent("Library Relay")
let database = root.appendingPathComponent("library.sqlite")
func readFile(_ url: URL) throws -> String {
  guard url.isFileURL, ["csv", "json"].contains(url.pathExtension.lowercased()),
    (try url.resourceValues(forKeys: [.isRegularFileKey])).isRegularFile == true,
    (try url.resourceValues(forKeys: [.fileSizeKey])).fileSize ?? Int.max < 32_000_000
  else { throw Failure.invalid }
  return try String(contentsOf: url, encoding: .utf8)
}
// The print table has variable-width columns and wrapped rows. Anchor each row
// at the first line of its checkout date, then select the five cells separately.
func extractTable(_ p: PDFPage) throws -> [[String]] {
  guard let t = p.string as NSString? else { throw Failure.invalid }
  func header(_ name: String) throws -> CGRect {
    let range = t.range(of: name)
    guard range.location != NSNotFound, let r = p.selection(for: range)?.bounds(for: p) else {
      throw Failure.invalid
    }
    return r
  }
  guard t.contains("Title Author Format") else { return [] }
  let rects = try ["Title", "Author", "Format", "Item", "Checked"].map(header)
  let top = rects[0].minY - 7
  let edges = rects.map { $0.minX - 4 } + [p.bounds(for: .mediaBox).maxX - 24]
  func cell(_ j: Int, _ lo: CGFloat, _ hi: CGFloat) -> PDFSelection? {
    p.selection(for: CGRect(x: edges[j], y: lo, width: edges[j + 1] - edges[j], height: hi - lo))
  }
  guard zip(edges, edges.dropFirst()).allSatisfy({ $1 - $0 > 12 }), top > 32,
    let dateHeading = cell(4, top, rects[4].maxY + 3)?.string,
    dateHeading.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
      == "Checked Out On"
  else { throw Failure.invalid }
  let lines = cell(4, 32, top)?.selectionsByLine() ?? []
  let ys = lines.filter {
    ($0.string ?? "").range(of: "[A-Za-z]{3} +[0-9]{1,2},", options: .regularExpression) != nil
  }.map { $0.bounds(for: p).midY }.sorted(by: >)
  return try ys.enumerated().map { i, y in
    let bottom = i + 1 < ys.count ? ys[i + 1] + 15 : CGFloat(34)
    guard y + 9 > bottom else { throw Failure.invalid }
    return (0..<5).map { j in
      (cell(j, bottom, y + 9)?.string ?? "").split(whereSeparator: { $0.isWhitespace }).joined(
        separator: " ")
    }
  }
}

// Browser footer numbering is physical. "Page x of y" inside the table
// instead describes the patron's entire history, beyond this print job.
func verifyPrintPages(_ pages: [String]) throws {
  let markers = pages.map { text -> String? in
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let range = trimmed.range(of: #"(?<!\S)\d+/\d+$"#, options: .regularExpression) else {
      return nil
    }
    return String(trimmed[range])
  }
  if markers.contains(where: { $0 != nil }) {
    for (i, marker) in markers.enumerated() where marker != "\(i+1)/\(pages.count)" {
      throw Failure.invalid
    }
  }
}

func returnsInput(_ files: [URL]) throws -> String {
  if files.count == 1 && files[0].pathExtension.lowercased() != "pdf" {
    return try readFile(files[0])
  }
  guard !files.isEmpty, files.count <= 50 else { throw Failure.invalid }
  var docs = [[String]]()
  var size = 0
  for url in files {
    let resource = try url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
    size += resource.fileSize ?? 0
    guard resource.isRegularFile == true, size <= 128_000_000,
      url.pathExtension.lowercased() == "pdf",
      let doc = PDFDocument(url: url), !doc.isLocked, (1...100).contains(doc.pageCount)
    else { throw Failure.invalid }
    var pages = [String]()
    for i in 0..<doc.pageCount {
      guard let text = doc.page(at: i)?.string, !text.isEmpty else { throw Failure.invalid }
      pages.append(text)
    }
    if pages[0].contains("Borrowing History") && pages[0].contains("Title Author Format") {
      try verifyPrintPages(pages)
      var seen = Set<[[String]]>()
      var rows = [[String]]()
      for i in 0..<doc.pageCount {
        guard let page = doc.page(at: i) else { throw Failure.invalid }
        let batch = try extractTable(page)
        if !batch.isEmpty && !seen.insert(batch).inserted { throw Failure.invalid }
        rows += batch
      }
      guard let count = pages[0].range(of: #"(?m)^\d+ items?\s*$"#, options: .regularExpression),
        Int(pages[0][count].prefix(while: { $0.isNumber })) == rows.count, !rows.isEmpty
      else { throw Failure.invalid }
      docs.append(["INDY_TABLE:" + String(decoding: try JSONEncoder().encode(rows), as: UTF8.self)])
    } else {
      docs.append(pages)
    }
  }
  return "RELAY_PRINT:" + String(decoding: try JSONEncoder().encode(docs), as: UTF8.self)
}
func printouts(_ folder: URL) throws -> [URL] {
  guard
    !folder.resolvingSymlinksInPath().pathComponents.contains(where: {
      $0.lowercased() == "archive"
    })
  else { throw Failure.invalid }
  return try fm.contentsOfDirectory(
    at: folder, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles]
  ).filter {
    ($0.lastPathComponent.lowercased().hasPrefix("indypl")
      || $0.lastPathComponent.lowercased().hasPrefix("borrowing history"))
      && $0.pathExtension.lowercased() == "pdf"
      && (try? $0.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) == false
  }.sorted { $0.lastPathComponent < $1.lastPathComponent }
}
func fingerprint(_ files: [URL]) throws -> String {
  try files.map { url in
    let info = try url.resourceValues(forKeys: [.contentModificationDateKey, .fileSizeKey])
    return url.lastPathComponent + "|" + String(info.fileSize ?? 0) + "|"
      + String(info.contentModificationDate?.timeIntervalSince1970 ?? 0)
  }.joined(separator: "\n")
}
@main
class Relay: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate,
  NSWindowDelegate
{
  private var googleTask: Task<Void, Never>?
  private var chatKey: String?
  private var chatTask: Task<Void, Never>?
  private var booksKey: String?
  static let delegate = Relay()
  static func main() {
    let app = NSApplication.shared
    app.delegate = delegate
    app.setActivationPolicy(.regular)
    app.run()
  }
  var window: NSWindow!
  private var aboutWindow: RelayAboutWindow?
  var view: WKWebView!
  var item: NSStatusItem!
  var pending: [URL]?
  var pendingStamp: String?
  var lock: Int32 = -1
  var page: URL!
  func applicationDidFinishLaunching(_ notification: Notification) {
    do {
      umask(0o077)
      try fm.createDirectory(
        at: root, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
      lock = open(root.appendingPathComponent("run.lock").path, O_RDWR | O_CREAT, 0o600)
      guard lock >= 0, flock(lock, LOCK_EX | LOCK_NB) == 0 else { throw Failure.invalid }
      try requireOK(sqlite3_open(database.path, &db))
      try execute(
        "PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS storage(key TEXT PRIMARY KEY,value TEXT NOT NULL)"
      )
    } catch {
      let alert = NSAlert()
      alert.messageText =
        "Cannot open Relay. Check for another running copy or a storage error."
      alert.runModal()
      NSApp.terminate(nil)
      return
    }
    let menu = NSMenu()
    let main = NSMenuItem()
    menu.addItem(main)
    main.submenu = NSMenu()
    main.submenu!.addItem(
      withTitle: "About Relay…", action: #selector(showAbout), keyEquivalent: ""
    ).target = self
    main.submenu!.addItem(.separator())
    main.submenu!.addItem(
      withTitle: "Quit Relay", action: #selector(NSApplication.terminate(_:)),
      keyEquivalent: "q")
    let edit = NSMenuItem()
    menu.addItem(edit)
    edit.submenu = NSMenu(title: "Edit")
    for (name, key) in [
      ("Undo", "z"), ("Cut", "x"), ("Copy", "c"), ("Paste", "v"), ("Select All", "a"),
    ] {
      edit.submenu!.addItem(
        withTitle: name,
        action: NSSelectorFromString(name == "Select All" ? "selectAll:" : name.lowercased() + ":"),
        keyEquivalent: key)
    }
    NSApp.mainMenu = menu
    item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    let mark = NSImage(named: "RelayMenuTemplate") ?? NSImage(
      systemSymbolName: "books.vertical", accessibilityDescription: "Relay")
    mark?.isTemplate = true
    mark?.accessibilityDescription = "Relay"
    item.button?.image = mark
    item.menu = NSMenu()
    item.menu!.addItem(withTitle: "Open Relay", action: #selector(show), keyEquivalent: "")
      .target = self
    item.menu!.addItem(
      withTitle: "About Relay…", action: #selector(showAbout), keyEquivalent: ""
    ).target = self
    item.menu!.addItem(
      withTitle: "Quit", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
    window = NSWindow(
      contentRect: NSRect(x: 0, y: 0, width: 1150, height: 780),
      styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false
    )
    window.minSize = NSSize(width: 350, height: 460)
    window.title = "Relay " + (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")
    window.center()
    window.isReleasedWhenClosed = false
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()
    config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "relay")
    view = WKWebView(frame: window.contentView!.bounds, configuration: config)
    view.navigationDelegate = self
    window.contentView = view
    page = Bundle.main.url(forResource: "index", withExtension: "html")!
    view.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    show()
    Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in
      self?.view.evaluateJavaScript("tick()")
    }
  }
  @objc func show() {
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
  }
  @objc private func showAbout() {
    let panel = aboutWindow ?? RelayAboutWindow()
    aboutWindow = panel
    panel.show()
  }
  private func backUpLibrary() throws -> String? {
    let panel = NSSavePanel()
    panel.title = "Back up local library"
    panel.message = "Choose a private local folder. This backup contains reading records, covers, and source paths."
    panel.allowedContentTypes = [UTType(filenameExtension: "relaybackup")!]
    panel.nameFieldStringValue = "Library.relaybackup"
    guard panel.runModal() == .OK, let file = panel.url else { return nil }
    guard file.pathExtension.lowercased() == "relaybackup" else { throw Failure.invalid }
    try LibraryBackup.current().write(to: file)
    return "ok"
  }

  private func restoreLibrary() throws -> String? {
    let panel = NSOpenPanel()
    panel.title = "Choose a library backup"
    panel.allowedContentTypes = [UTType(filenameExtension: "relaybackup")!]
    guard panel.runModal() == .OK, let file = panel.url else { return nil }
    let incoming = try LibraryBackup.read(from: file)
    let current = try LibraryBackup.current()
    let directory = root.deletingLastPathComponent().appendingPathComponent("Library Relay Backups")
    let preview = NSAlert()
    preview.messageText = "Replace this Mac’s local library?"
    preview.informativeText = "Current library\n" + current.summary + "\n\nFrom " + file.lastPathComponent
      + "\n" + incoming.summary + "\n\nRatings, rules, dismissals, settings and source connections will also be replaced. "
      + "A recovery copy will be saved in " + directory.path + "."
    preview.addButton(withTitle: "Cancel")
    preview.addButton(withTitle: "Replace Library")
    guard preview.runModal() == .alertSecondButtonReturn else { return nil }
    let recovery = try incoming.restore(recoveryDirectory: directory)
    pending = nil
    pendingStamp = nil
    let done = NSAlert()
    done.messageText = "Library restored"
    done.informativeText = "Your previous library is saved at " + recovery.path
    done.addButton(withTitle: "Done")
    done.addButton(withTitle: "Show Recovery Copy")
    if done.runModal() == .alertSecondButtonReturn {
      NSWorkspace.shared.activateFileViewerSelecting([recovery])
    }
    return "ok"
  }
  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool
  {
    show()
    return true
  }
  func webView(
    _ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) { decisionHandler(action.request.url == page ? .allow : .cancel) }
  func userContentController(
    _ controller: WKUserContentController, didReceive msg: WKScriptMessage,
    replyHandler: @escaping (Any?, String?) -> Void
  ) {
    guard msg.frameInfo.isMainFrame, msg.frameInfo.request.url == page,
      let args = msg.body as? [String: String], let op = args["op"]
    else {
      replyHandler(nil, "Denied")
      return
    }
    let value = args["value"] ?? ""
    do {
      var out = "ok"
      switch op {
      case "chatStatus": out = chatKey == nil ? "off" : "on"
      case "chatClear":
        chatTask?.cancel()
        chatKey = nil
      case "chatCancel": chatTask?.cancel()
      case "chatKey":
        let alert = NSAlert()
        alert.messageText = "OpenAI API key"
        alert.informativeText = "Use your own OpenAI project key. API usage is billed to that project. The key stays in memory until you clear it or quit."
        let field = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 340, height: 26))
        alert.accessoryView = field
        alert.window.initialFirstResponder = field
        alert.addButton(withTitle: "Use Key")
        alert.addButton(withTitle: "Cancel")
        if alert.runModal() == .alertFirstButtonReturn {
          let key = field.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
          guard !key.isEmpty, key.utf8.count <= 1024,
            key.utf8.allSatisfy({ (33...126).contains($0) }) else {
            replyHandler("invalid", nil)
            return
          }
          chatKey = key
        }
        out = chatKey == nil ? "off" : "on"
      case "chatSend":
        guard let key = chatKey else { replyHandler("key", nil); return }
        guard value.utf8.count <= 128_000 else { throw Failure.invalid }
        let context = try JSONDecoder().decode(ReadingChatContext.self, from: Data(value.utf8))
        chatTask = Task { @MainActor in
          defer { chatTask = nil }
          do {
            let answer = try await RecommendationChat.send(context, key: key)
            replyHandler(String(decoding: try JSONEncoder().encode(answer), as: UTF8.self), nil)
          } catch let failure as ReadingChatError { replyHandler(failure.rawValue, nil) }
          catch { replyHandler("unavailable", nil) }
        }
        return
      case "googleStatus", "googleKey", "googleClear":
        if op == "googleClear" { booksKey = nil }
        if op == "googleKey" {
          let alert = NSAlert()
          alert.messageText = "Use Google Books for this session"
          alert.informativeText = "Enter a personal key restricted to Books API. The key stays in memory until you clear it or quit. Only confirmed searches use it."
          let field = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 340, height: 26))
          alert.accessoryView = field
          alert.window.initialFirstResponder = field
          alert.addButton(withTitle: "Use key")
          alert.addButton(withTitle: "Cancel")
          if alert.runModal() == .alertFirstButtonReturn {
            let key = field.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
            guard key.range(of: #"^[A-Za-z0-9_-]{20,180}$"#, options: .regularExpression) != nil else {
              replyHandler("invalid", nil)
              return
            }
            booksKey = key
          }
        }
        out = booksKey == nil ? "off" : "on"
      case "googleLink":
        guard GoogleBooks.validID(value) else { throw Failure.invalid }
        NSWorkspace.shared.open(URL(string: "https://books.google.com/books?id=" + value)!)
      case "googleSetup":
        NSWorkspace.shared.open(URL(string: "https://console.cloud.google.com/apis/library/books.googleapis.com")!)
      case "googleCancel": googleTask?.cancel()
      case "googleBooks":
        let query = try JSONDecoder().decode(GoogleQuery.self, from: Data(value.utf8))
        let key = booksKey
        googleTask = Task { @MainActor in
          defer { googleTask = nil }
          do {
            let results = try await GoogleBooks.shared.lookup(query, key: key)
            replyHandler(String(decoding: try JSONEncoder().encode(results), as: UTF8.self), nil)
          } catch GoogleFailure.key { replyHandler("key", nil) }
          catch GoogleFailure.limited { replyHandler("limited", nil) }
          catch { replyHandler("unavailable", nil) }
        }
        return
      case "covers":
        let works = try JSONDecoder().decode([String].self, from: Data(value.utf8))
        var images = [String: String]()
        for work in Set(works) {
          let image = try stored("cover:" + work)
          if !image.isEmpty { images[work] = image }
        }
        out = String(decoding: try JSONEncoder().encode(images), as: UTF8.self)
      case "localCover", "lookupCover", "removeCover":
        let query = try JSONDecoder().decode(CoverRequest.self, from: Data(value.utf8))
        guard !query.work.isEmpty, query.work.count <= 4096 else { throw Failure.invalid }
        let key = "cover:" + query.work
        if op == "removeCover" {
          try put(key, "")
          out = ""
          break
        }
        if op == "localCover" {
          let panel = NSOpenPanel()
          panel.allowedContentTypes = [.jpeg, .png, .heic]
          guard panel.runModal() == .OK, let url = panel.url else {
            replyHandler(nil, nil)
            return
          }
          guard let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize,
            size <= 16_000_000
          else { throw Failure.invalid }
          out = try thumbnail(Data(contentsOf: url))
          try put(key, out)
          break
        }
        let cached = try stored(key)
        if !cached.isEmpty {
          out = cached
          break
        }
        Task { @MainActor in
          do {
            let image = try await CoverService.shared.lookup(query)
            if let image = image { try put(key, image) }
            replyHandler(image ?? "", nil)
          } catch CoverError.limited { replyHandler("limited", nil) } catch {
            replyHandler("unavailable", nil)
          }
        }
        return
      case "backupLibrary":
        replyHandler(try backUpLibrary(), nil)
        return
      case "restoreLibrary":
        replyHandler(try restoreLibrary(), nil)
        return
      case "load": out = try stored("state")
      case "demo": out = try readFile(Bundle.main.url(forResource: "demo", withExtension: "json")!)
      case "library", "historyFiles", "goodreads", "candidateFile", "practiceHistoryFiles":
        let sample = op == "practiceHistoryFiles"
        let returns = op == "library" || op == "historyFiles" || sample
        let panel = NSOpenPanel()
        panel.allowedContentTypes =
          sample ? [.pdf] : returns ? [.pdf, .json, .commaSeparatedText] : [.commaSeparatedText]
        panel.allowsMultipleSelection = returns
        var sampleFiles: [URL] = []
        if sample {
          guard let resources = Bundle.main.resourceURL else { throw Failure.invalid }
          let folder = resources.appendingPathComponent("borrowing-practice", isDirectory: true)
          sampleFiles = try printouts(folder)
          guard sampleFiles.count == 3 else { throw Failure.invalid }
          panel.directoryURL = folder
          panel.message = "Select all three bundled Borrowing History PDFs for the walkthrough."
        }
        if panel.runModal() == .OK, let file = panel.url {
          if sample {
            let selected = Set(panel.urls.map { $0.resolvingSymlinksInPath().path })
            let bundled = Set(sampleFiles.map { $0.resolvingSymlinksInPath().path })
            out = selected == bundled ? try returnsInput(sampleFiles) : "INCOMPLETE_SAMPLE_PDFS"
          } else if returns {
            out = try returnsInput(panel.urls)
            if op == "library" { pending = panel.urls }
          } else {
            out = try readFile(file)
          }
        } else {
          replyHandler(nil, nil)
          return
        }
      case "folder":
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.message =
          "Choose a local folder containing Borrowing History or IndyPL PDF printouts. Only matching PDFs at the top level are checked."
        guard panel.runModal() == .OK, let folder = panel.url else {
          replyHandler(nil, nil)
          return
        }
        let files = try printouts(folder)
        pendingStamp = try fingerprint(files)
        out = try returnsInput(files)
        pending = [folder]
      case "changed":
        let folder = try stored("folder")
        if folder.isEmpty {
          out = "no"
        } else {
          let current = try? fingerprint(printouts(URL(fileURLWithPath: folder)))
          out = current == (try stored("stamp")) ? "no" : "yes"
        }
      case "sync":
        let folder = try stored("folder")
        if !folder.isEmpty {
          let files = try printouts(URL(fileURLWithPath: folder))
          pendingStamp = try fingerprint(files)
          out = try returnsInput(files)
          break
        }
        let raw = try stored("path")
        let paths =
          raw.hasPrefix("/") ? [raw] : try JSONDecoder().decode([String].self, from: Data(raw.utf8))
        out = try returnsInput(paths.map { URL(fileURLWithPath: $0) })
      case "save", "attach", "watch", "checked", "detach", "reset":
        guard let json = try JSONSerialization.jsonObject(with: Data(value.utf8)) as? [String: Any],
          json["version"] as? Int == 1
        else { throw Failure.invalid }
        try execute("BEGIN IMMEDIATE")
        do {
          if op == "reset" { try execute("DELETE FROM storage WHERE key LIKE 'cover:%'") }
          if ["watch", "attach", "reset", "detach"].contains(op) {
            try execute("DELETE FROM storage WHERE key IN ('path','folder','stamp')")
          }
          if op == "watch" {
            guard let folder = pending?.first else { throw Failure.invalid }
            try put("folder", folder.path)
          }
          if op == "checked" || op == "watch" {
            guard let stamp = pendingStamp else { throw Failure.invalid }
            try put("stamp", stamp)
          }
          if op == "attach" {
            guard let file = pending else { throw Failure.invalid }
            try put(
              "path",
              String(decoding: try JSONEncoder().encode(file.map { $0.path }), as: UTF8.self))
          }

          try put("state", value)
          try execute("COMMIT")
          if op == "reset" { booksKey = nil; chatKey = nil; chatTask?.cancel() }
          pending = nil
          pendingStamp = nil
        } catch {
          try? execute("ROLLBACK")
          throw error
        }
      case "csv", "json":
        let panel = NSSavePanel()
        panel.nameFieldStringValue = "Relay." + op
        panel.allowedContentTypes = op == "csv" ? [.commaSeparatedText] : [.json]
        if panel.runModal() == .OK, let file = panel.url {
          try Data(value.utf8).write(to: file, options: .atomic)
        } else {
          replyHandler(nil, nil)
          return
        }
      case "open", "copy":
        guard let url = URL(string: value), url.scheme == "https",
          ["www.goodreads.com", "indypl.bibliocommons.com"].contains(url.host), url.user == nil,
          url.password == nil, url.port == nil
        else { throw Failure.invalid }
        if op == "copy" {
          NSPasteboard.general.clearContents()
          NSPasteboard.general.setString(value, forType: .string)
        } else if !NSWorkspace.shared.open(url) {
          throw Failure.invalid
        }
      case "count": item.button?.title = String(value.prefix(5))
      case "startup": out = SMAppService.mainApp.status == .enabled ? "on" : "off"
      case "toggle":
        if SMAppService.mainApp.status == .enabled {
          try SMAppService.mainApp.unregister()
        } else {
          try SMAppService.mainApp.register()
        }
      case "permission":
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert]) { ok, _ in
          DispatchQueue.main.async { replyHandler(ok ? "on" : "off", nil) }
        }
        return
      case "notify":
        let content = UNMutableNotificationContent()
        content.title = "Relay"
        content.body = value
        UNUserNotificationCenter.current().add(
          UNNotificationRequest(identifier: "sync", content: content, trigger: nil))
      default: throw Failure.invalid
      }
      replyHandler(out, nil)
    } catch { replyHandler(nil, "Local operation failed") }
  }
}
