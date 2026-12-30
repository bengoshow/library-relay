import Cocoa
import ImageIO

struct CoverRequest: Codable {
  let work: String
  let title: String
  let author: String
  let isbn: String
  var allowOtherEdition: Bool? = nil
}

enum CoverError: Error { case invalid, unavailable, limited }

// Public book metadata only. The local work key is never put in a URL.
func allowedImageRedirect(from source: URL, to dest: URL) -> Bool {
  guard source.host == "covers.openlibrary.org", source.path.hasPrefix("/b/"),
    dest.scheme == "https", dest.user == nil, dest.password == nil, dest.port == nil,
    let host = dest.host
  else { return false }
  guard dest.fragment == nil else { return false }
  func matches(_ value: String, _ pattern: String) -> Bool {
    value.range(of: pattern, options: .regularExpression) != nil
  }
  if host == "covers.openlibrary.org" {
    return matches(dest.path, #"^/b/id/[0-9]+-M\.jpg$"#)
      && (dest.query == nil || dest.query == "default=false")
  }
  if host == "archive.org" {
    return dest.query == nil
      && matches(dest.path, #"^/download/m_covers_[0-9]+/m_covers_[0-9_]+\.zip/[0-9]+-M\.jpg$"#)
  }
  guard matches(host, #"^ia[0-9]+\.us\.archive\.org$"#), dest.path == "/view_archive.php",
    let parts = URLComponents(url: dest, resolvingAgainstBaseURL: false)?.queryItems,
    parts.count == 2,
    let archive = parts.first(where: { $0.name == "archive" })?.value,
    let file = parts.first(where: { $0.name == "file" })?.value
  else { return false }
  return matches(archive, #"^/[0-9]+/items/m_covers_[0-9]+/m_covers_[0-9_]+\.zip$"#)
    && matches(file, #"^[0-9]+-M\.jpg$"#)
}
private final class ImageRedirects: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) {
    guard let source = task.originalRequest?.url, let dest = request.url,
      allowedImageRedirect(from: source, to: dest)
    else {
      completionHandler(nil)
      return
    }
    completionHandler(URLRequest(url: dest))
  }
}

func thumbnail(_ data: Data) throws -> String {
  guard data.count <= 16_000_000,
    let source = CGImageSourceCreateWithData(data as CFData, nil),
    let type = CGImageSourceGetType(source) as String?,
    ["public.jpeg", "public.png", "public.heic", "org.webmproject.webp"].contains(type),
    let image = CGImageSourceCreateThumbnailAtIndex(
      source, 0,
      [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceThumbnailMaxPixelSize: 360,
      ] as CFDictionary), image.width >= 45, image.height >= 60,
    let jpg = NSBitmapImageRep(cgImage: image).representation(
      using: .jpeg, properties: [.compressionFactor: 0.85])
  else { throw CoverError.invalid }
  return jpg.base64EncodedString()
}

struct SearchResults: Decodable {
  struct Book: Decodable {
    let title: String
    let author_name: [String]?
    let cover_i: Int?
  }
  let docs: [Book]
  static func words(_ s: String) -> String {
    s.folding(
      options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX")
    )
    .components(separatedBy: CharacterSet.alphanumerics.inverted).filter { !$0.isEmpty }.joined(
      separator: " ")
  }
  static func base(_ s: String) -> String {
    words(s).replacingOccurrences(
      of: " a novel$", with: "", options: .regularExpression)
  }
  func coverIDs(for q: CoverRequest) -> [Int] {
    let title = Self.base(q.title)
    let author = Self.words(q.author).replacingOccurrences(of: " ", with: "")
    guard !title.isEmpty, !author.isEmpty else { return [] }
    let matches = docs.filter { book in
      Self.base(book.title) == title
        && (book.author_name ?? []).contains {
          Self.words($0).replacingOccurrences(of: " ", with: "") == author
        }
    }
    let exact = matches.filter { Self.words($0.title) == Self.words(q.title) }
    let candidates = exact.isEmpty ? matches : exact
    // When the catalog also returns adaptations, prefer the matching sole author.
    let solo = candidates.filter { $0.author_name?.count == 1 }
    let preferred = solo.isEmpty ? candidates : solo
    if q.allowOtherEdition != true {
      guard preferred.count == 1, let id = preferred[0].cover_i, id > 0 else { return [] }
      return [id]
    }
    var seen = Set<Int>()
    return (solo + candidates + matches).compactMap(\.cover_i).filter {
      $0 > 0 && seen.insert($0).inserted
    }
  }
}

actor CoverService {
  static let shared = CoverService()
  private let session: URLSession
  private var next = Date.distantPast
  init() {
    let cfg = URLSessionConfiguration.ephemeral
    cfg.httpShouldSetCookies = false
    cfg.httpCookieStorage = nil
    cfg.urlCache = nil
    cfg.urlCredentialStorage = nil
    cfg.timeoutIntervalForRequest = 12
    cfg.timeoutIntervalForResource = 20
    session = URLSession(configuration: cfg, delegate: ImageRedirects(), delegateQueue: nil)
  }
  private func fetch(_ url: URL) async throws -> Data? {
    let delay = max(0, next.timeIntervalSinceNow)
    next = Date().addingTimeInterval(delay + 1.1)
    if delay > 0 { try await Task.sleep(nanoseconds: UInt64(delay * 1e9)) }
    var request = URLRequest(url: url)
    request.setValue("LibraryRelay/0.2 (personal macOS reader)", forHTTPHeaderField: "User-Agent")
    let (bytes, response) = try await session.bytes(for: request)
    guard let http = response as? HTTPURLResponse else { throw CoverError.unavailable }
    if (300..<400).contains(http.statusCode) || http.statusCode == 404 { return nil }
    if [401, 403, 429].contains(http.statusCode) { throw CoverError.limited }
    guard http.statusCode == 200, http.expectedContentLength < 4_000_000 else {
      throw CoverError.unavailable
    }
    var data = Data()
    for try await byte in bytes {
      guard data.count < 4_000_000 else { throw CoverError.invalid }
      data.append(byte)
    }
    return data
  }
  func lookup(_ q: CoverRequest) async throws -> String? {
    guard q.title.count <= 500, q.author.count <= 240 else { throw CoverError.invalid }
    if q.isbn.range(of: "^[0-9]{13}$", options: .regularExpression) != nil,
      let data = try await fetch(
        URL(string: "https://covers.openlibrary.org/b/isbn/" + q.isbn + "-M.jpg?default=false")!),
      let jpg = try? thumbnail(data)
    {
      return jpg
    }
    guard !q.author.isEmpty, !q.title.isEmpty else { return nil }
    let title = SearchResults.base(q.title)
    guard !title.isEmpty else { return nil }
    var url = URLComponents(string: "https://openlibrary.org/search.json")!
    url.queryItems = [
      URLQueryItem(name: "title", value: title),
      URLQueryItem(name: "author", value: SearchResults.words(q.author)),
      URLQueryItem(name: "fields", value: "title,author_name,cover_i"),
      URLQueryItem(name: "limit", value: "10"),
    ]
    guard let endpoint = url.url, let data = try await fetch(endpoint) else { return nil }
    let result = try JSONDecoder().decode(SearchResults.self, from: data)
    for id in result.coverIDs(for: q) {
      let url = URL(string: "https://covers.openlibrary.org/b/id/\(id)-M.jpg?default=false")!
      if let image = try await fetch(url), let jpg = try? thumbnail(image) { return jpg }
    }
    return nil
  }
}
