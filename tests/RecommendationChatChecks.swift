import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

@main struct RecommendationChatChecks {
  static func main() throws {
    let book = ReadingChatContext.Book(id: 1, title: "Salt Marsh", author: "M. Lake", format: "Book", series: "", subjects: "Nature")
    let context = ReadingChatContext(candidates: [book], conversation: [], question: "Which one is about nature?")
    let request = try RecommendationChat.request(context, key: "synthetic-only")
    precondition(request.url?.absoluteString == "https://api.openai.com/v1/chat/completions")
    precondition(request.value(forHTTPHeaderField: "Authorization") == "Bearer synthetic-only")
    let payload = try JSONSerialization.jsonObject(with: request.httpBody!) as! [String: Any]
    let messages = payload["messages"] as! [[String: String]]
    precondition(payload["store"] as? Bool == false && messages.count == 2)
    let sent = try JSONDecoder().decode(ReadingChatContext.self, from: Data(messages[1]["content"]!.utf8))
    precondition(sent.question == context.question && sent.candidates.first?.id == 1)
    func response(_ ids: [Int], finish: String = "stop") throws -> Data {
      let content = String(decoding: try JSONEncoder().encode(ReadingChatAnswer(answer: "Try Salt Marsh.", picks: ids)), as: UTF8.self)
      return try JSONSerialization.data(withJSONObject: ["choices": [["finish_reason": finish, "message": ["content": content]]]])
    }
    let good = try response([1])
    let answer = try RecommendationChat.answer(good, status: 200, ids: [1])
    precondition(answer.picks == [1])
    for (status, expected) in [(401, ReadingChatError.key), (429, .quota), (503, .unavailable)] {
      do { _ = try RecommendationChat.answer(good, status: status, ids: [1]); fatalError("Expected failure") }
      catch let error as ReadingChatError { precondition(error == expected) }
    }
    for data in try [response([2]), response([1, 1]), response([1], finish: "length"), Data()] {
      precondition((try? RecommendationChat.answer(data, status: 200, ids: [1])) == nil)
    }
    precondition((try? RecommendationChat.request(context, key: "")) == nil)
    print("Chat request, key handling, completion validation, and API errors passed")
  }
}
