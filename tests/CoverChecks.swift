import Foundation

@main struct CoverChecks {
  static func main() async throws {
    let q = CoverRequest(
      work: "test", title: "The Orchard Beyond Mars A Novel", author: "Elin Tarrow", isbn: "")
    let good = SearchResults.Book(
      title: "The Orchard Beyond Mars", author_name: ["Elin Tarrow"], cover_i: 51)
    let wrong = SearchResults.Book(
      title: "The Orchard Beyond Mars", author_name: ["Other"], cover_i: 44)
    precondition(SearchResults(docs: [good, wrong]).cover(for: q) == 51)
    precondition(SearchResults(docs: [good, good]).cover(for: q) == nil)
    precondition(SearchResults(docs: [wrong]).cover(for: q) == nil)
    precondition((try? thumbnail(Data("invalid".utf8))) == nil)
    let otherVolume = SearchResults.Book(
      title: "Signal: Volume 2", author_name: ["Elin Tarrow"], cover_i: 11)
    precondition(
      SearchResults(docs: [otherVolume]).cover(
        for: CoverRequest(work: "test", title: "Signal: Volume 1", author: "Elin Tarrow", isbn: ""))
        == nil)
    let origin = URL(string: "https://covers.openlibrary.org/b/id/123-M.jpg")!
    let target = URL(
      string: "https://archive.org/download/m_covers_0001/m_covers_0001_20.zip/000123-M.jpg")!
    precondition(allowedImageRedirect(from: origin, to: target))
    precondition(
      !allowedImageRedirect(from: URL(string: "https://openlibrary.org/search.json")!, to: target))
    precondition(
      !allowedImageRedirect(
        from: origin, to: URL(string: "https://archive.org.example.com/view_archive.php")!))
    let host =
      "https://ia800505.us.archive.org/view_archive.php?archive=/10/items/m_covers_0001/m_covers_0001_20.zip&file=000123-M.jpg"
    precondition(allowedImageRedirect(from: origin, to: URL(string: host)!))
    precondition(!allowedImageRedirect(from: origin, to: URL(string: host + "&extra=x")!))
    precondition(
      !allowedImageRedirect(
        from: origin, to: URL(string: host.replacingOccurrences(of: "m_covers", with: "other"))!))
    print("Cover match checks passed")
    if CommandLine.arguments.count == 4, CommandLine.arguments[1] == "--live" {
      let empty = try await CoverService.shared.lookup(q)
      print("Invented title has no match:", empty == nil)
      let known = CoverRequest(
        work: "test2", title: CommandLine.arguments[2], author: CommandLine.arguments[3], isbn: "")
      let image = try await CoverService.shared.lookup(known)
      print("Public sample image decoded:", image != nil)
    }
  }
}
