import Foundation

@main struct GoogleChecks {
  static func main() async throws {
    let raw = "http://books.google.com/books/content?id=ABC&img=1"
    precondition(GoogleBooks.imageURL(raw, id: "ABC")?.scheme == "https")
    for url in [
      raw + "&id=ABC", raw.replacingOccurrences(of: "google.com", with: "google.com.example.org"),
      raw.replacingOccurrences(of: "content", with: "other"),
    ] {
      precondition(GoogleBooks.imageURL(url, id: "ABC") == nil)
    }
    precondition(GoogleBooks.lifetime("private, max-age=120", age: "40") == 80)
    precondition(GoogleBooks.lifetime("max-age=200,no-store", age: nil) == 0)
    precondition(GoogleBooks.lifetime(nil, age: nil) == 0)
    let data = Data(
      #"lookup({"OCLC:123":{"info_url":"https://books.google.com/books?id=ABC","thumbnail_url":"http://books.google.com/books/content?id=ABC&img=1"}});"#
        .utf8)
    let result = try GoogleBooks.dynamic(data, key: "OCLC:123")
    precondition(result?.0 == "ABC")
    precondition((try? GoogleBooks.dynamic(data + Data("bad();".utf8), key: "OCLC:123")) == nil)
    let volume = try JSONDecoder().decode(
      GoogleVolume.self,
      from: Data(#"{"id":"abc","volumeInfo":{"title":"Green","authors":["A Bee"]}}"#.utf8))
    precondition(volume.exact("Green", "A Bee") && !volume.exact("Green", "C Bee"))
    let guide = try JSONDecoder().decode(
      GoogleVolume.self,
      from: Data(#"{"id":"guide","volumeInfo":{"title":"Green","subtitle":"A Study Guide","authors":["A Bee"]}}"#.utf8))
    precondition(!guide.exact("Green", "A Bee"))
    precondition(guide.exact("Green: A Study Guide", "A Bee"))
    do {
      _ = try await GoogleBooks.shared.lookup(
        GoogleQuery(oclc: nil, title: "Green", author: "A Bee", isbn: nil), key: nil)
      fatalError()
    } catch GoogleFailure.key {}
    print("Google Books offline checks passed")
    if let id = CommandLine.arguments.dropFirst().first {
      let items = try await GoogleBooks.shared.lookup(
        GoogleQuery(oclc: id, title: nil, author: nil, isbn: nil), key: nil)
      guard items.count == 1, items[0].expires > Date().timeIntervalSince1970 * 1000 else {
        print("No usable cover")
        exit(1)
      }
      print("Live OCLC lookup returned a usable cover")
    }
  }
}
