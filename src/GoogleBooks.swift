import Cocoa
import ImageIO

enum GoogleFailure: Error { case invalid, key, limited, unavailable }
struct GoogleQuery: Decodable {
  let oclc: String?
  let title: String?
  let author: String?
  let isbn: String?
}
struct GoogleOption: Codable {
  let id: String
  let image: String
  let expires: Double
  let label: String
  let exact: Bool
  let matchesWork: Bool
}
struct GoogleVolume: Decodable {
  struct Info: Decodable {
    struct Links: Decodable {
      let thumbnail: String?
      let smallThumbnail: String?
    }
    let title: String
    let subtitle: String?
    let authors: [String]?
    let publishedDate: String?
    let publisher: String?
    let imageLinks: Links?
  }
  let id: String
  let volumeInfo: Info
  func exact(_ title: String, _ author: String) -> Bool {
    let info = volumeInfo
    let full = info.title + (info.subtitle.map { " " + $0 } ?? "")
    let normalized = SearchResults.base(title)
    guard !normalized.isEmpty, normalized == SearchResults.base(full) else { return false }
    let name = SearchResults.words(author).replacingOccurrences(of: " ", with: "")
    return !name.isEmpty
      && (info.authors ?? []).contains {
        SearchResults.words($0).replacingOccurrences(of: " ", with: "") == name
      }
  }
}
private final class NoGoogleRedirects: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) { completionHandler(nil) }
}

// Only native code handles the key. Search and image requests have separate allowlists.
actor GoogleBooks {
  static let shared = GoogleBooks()
  private let session: URLSession
  private var next = Date.distantPast
  init() {
    let config = URLSessionConfiguration.ephemeral
    config.httpShouldSetCookies = false
    config.httpCookieStorage = nil
    config.urlCredentialStorage = nil
    config.urlCache = nil
    config.timeoutIntervalForRequest = 12
    config.timeoutIntervalForResource = 25
    session = URLSession(configuration: config, delegate: NoGoogleRedirects(), delegateQueue: nil)
  }
  static func validID(_ id: String) -> Bool {
    id.range(of: #"^[A-Za-z0-9_-]{1,64}$"#, options: .regularExpression) != nil
  }
  static func imageURL(_ raw: String, id: String) -> URL? {
    guard var c = URLComponents(string: raw), ["http", "https"].contains(c.scheme),
      ["books.google.com", "books.googleusercontent.com"].contains(c.host),
      c.user == nil, c.password == nil, c.port == nil, c.fragment == nil,
      ["/books/content", "/books"].contains(c.path),
      c.queryItems?.filter({ $0.name == "id" }).map({ $0.value }) == [id],
      c.queryItems?.contains(where: { $0.name == "img" && $0.value == "1" }) == true
    else { return nil }
    c.scheme = "https"
    return c.url
  }
  static func lifetime(_ header: String?, age: String?) -> Int {
    let fields = (header ?? "").lowercased().split(separator: ",").map {
      $0.trimmingCharacters(in: .whitespaces)
    }
    guard !fields.contains("no-store"), !fields.contains("no-cache"),
      let part = fields.first(where: { $0.hasPrefix("max-age=") }),
      let seconds = Int(part.dropFirst(8)), seconds > 0
    else { return 0 }
    return max(0, min(86400, seconds) - max(0, Int(age ?? "") ?? 0))
  }
  private func get(_ url: URL, key: String? = nil) async throws -> (Data, HTTPURLResponse) {
    var request = URLRequest(url: url)
    if let key {
      guard url.host == "www.googleapis.com", url.path == "/books/v1/volumes" else {
        throw GoogleFailure.invalid
      }
      request.setValue(key, forHTTPHeaderField: "X-Goog-Api-Key")
    }
    let delay = max(0, next.timeIntervalSinceNow)
    next = Date().addingTimeInterval(delay + 0.5)
    if delay > 0 { try await Task.sleep(nanoseconds: UInt64(delay * 1e9)) }
    try Task.checkCancellation()
    let (bytes, response) = try await session.bytes(for: request)
    guard let http = response as? HTTPURLResponse else { throw GoogleFailure.unavailable }
    if http.statusCode == 429 { throw GoogleFailure.limited }
    if [400, 401, 403].contains(http.statusCode) && key != nil { throw GoogleFailure.key }
    guard http.statusCode == 200, http.expectedContentLength < 2_000_000 else {
      throw GoogleFailure.unavailable
    }
    var data = Data()
    for try await byte in bytes {
      guard data.count < 2_000_000 else { throw GoogleFailure.invalid }
      data.append(byte)
    }
    return (data, http)
  }
  private func option(_ url: URL, _ id: String, _ label: String, _ exact: Bool, matchesWork: Bool) async throws
    -> GoogleOption?
  {
    let data: Data
    let http: HTTPURLResponse
    do {
      (data, http) = try await get(url)
    } catch GoogleFailure.limited { throw GoogleFailure.limited } catch GoogleFailure.key {
      throw GoogleFailure.key
    } catch {
      try Task.checkCancellation()
      return nil
    }
    let lifetime = Self.lifetime(
      http.value(forHTTPHeaderField: "Cache-Control"), age: http.value(forHTTPHeaderField: "Age"))
    guard let src = CGImageSourceCreateWithData(data as CFData, nil),
      let type = CGImageSourceGetType(src) as String?,
      ["public.jpeg", "public.png"].contains(type),
      let p = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
      let width = p[kCGImagePropertyPixelWidth] as? Int,
      let height = p[kCGImagePropertyPixelHeight] as? Int,
      (45...2000).contains(width), (60...3000).contains(height)
    else { return nil }
    let mime = type == "public.jpeg" ? "image/jpeg" : "image/png"
    return GoogleOption(
      id: id, image: "data:" + mime + ";base64," + data.base64EncodedString(),
      expires: lifetime > 0 ? (Date().timeIntervalSince1970 + Double(lifetime)) * 1000 : 0,
      label: label, exact: exact, matchesWork: matchesWork)
  }
  static func dynamic(_ data: Data, key: String) throws -> (String, URL)? {
    // Decode the documented callback wrapper as inert JSON. Never run script from the response.
    guard
      let text = String(data: data, encoding: .utf8)?.trimmingCharacters(
        in: .whitespacesAndNewlines),
      text.hasPrefix("lookup("), text.hasSuffix(");")
    else { throw GoogleFailure.invalid }
    let parsed = try JSONSerialization.jsonObject(with: Data(text.dropFirst(7).dropLast(2).utf8))
    guard let root = parsed as? [String: Any] else { throw GoogleFailure.invalid }
    guard let record = root[key] as? [String: Any], let info = record["info_url"] as? String,
      let id = URLComponents(string: info)?.queryItems?.first(where: { $0.name == "id" })?.value,
      validID(id),
      let raw = record["thumbnail_url"] as? String, let url = imageURL(raw, id: id)
    else { return nil }
    return (id, url)
  }
  func lookup(_ q: GoogleQuery, key: String?) async throws -> [GoogleOption] {
    if let number = q.oclc ?? q.isbn {
      guard number.range(of: #"^[0-9]{1,15}$"#, options: .regularExpression) != nil else {
        throw GoogleFailure.invalid
      }
      let code = (q.oclc != nil ? "OCLC:" : "ISBN:") + number
      let url = URL(
        string: "https://books.google.com/books?jscmd=viewapi&bibkeys=" + code + "&callback=lookup")!
      let (data, _) = try await get(url)
      guard let (id, image) = try Self.dynamic(data, key: code),
        let result = try await option(image, id, code, true, matchesWork: true)
      else { return [] }
      return [result]
    }
    guard let key, !key.isEmpty else { throw GoogleFailure.key }
    guard let title = q.title, let author = q.author, title.count <= 500, author.count <= 240,
      !SearchResults.base(title).isEmpty, !SearchResults.words(author).isEmpty
    else { throw GoogleFailure.invalid }
    var components = URLComponents(string: "https://www.googleapis.com/books/v1/volumes")!
    let query = "intitle:" + SearchResults.base(title) + " inauthor:" + SearchResults.words(author)
    components.queryItems = [
      URLQueryItem(name: "q", value: query), URLQueryItem(name: "maxResults", value: "10"),
      URLQueryItem(name: "printType", value: "books"),
      URLQueryItem(
        name: "fields",
        value: "items(id,volumeInfo(title,subtitle,authors,publisher,publishedDate,imageLinks))"),
    ]
    guard let url = components.url else { throw GoogleFailure.invalid }
    let (data, _) = try await get(url, key: key)
    struct Results: Decodable { let items: [GoogleVolume]? }
    let items = try JSONDecoder().decode(Results.self, from: data).items ?? []
    var results = [GoogleOption]()
    var ids = Set<String>()
    let matching = items.filter { $0.exact(title, author) }
    let exactIDs = Set(matching.map(\.id))
    // Inspect exact editions before the five-thumbnail limit. Multiple matching
    // volume IDs still require a choice, even when only one image downloads.
    for item in matching + items {
      let info = item.volumeInfo
      guard Self.validID(item.id), ids.insert(item.id).inserted,
        let raw = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail,
        let image = Self.imageURL(raw, id: item.id)
      else { continue }
      let label = [
        info.title, info.subtitle, info.authors?.joined(separator: ", "), info.publisher,
        info.publishedDate,
      ].compactMap { $0 }.joined(separator: " · ")
      let exact = exactIDs.count == 1 && exactIDs.contains(item.id)
      if let result = try await option(image, item.id, label, exact, matchesWork: item.exact(title, author)) { results.append(result) }
      if results.count == 5 { break }
    }
    return results
  }
}
