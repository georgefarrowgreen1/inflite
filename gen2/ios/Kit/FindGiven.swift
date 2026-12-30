import Foundation

/// Something of theirs that the iPhone’s own search can find, as the page gives it: its name, a line under it, and where it opens.
/// Never anything sealed, or of money or mail, and never what’s written in it.
struct FindGiven: Codable, Equatable {
  enum Kind: String, Codable, CaseIterable { case note, list, plan, trip, route, person }
  /// “/note/itm_1”
  let path: String
  let kind: Kind
  let title: String
  /// “22 December at 09:30, Leeds”
  var says: String?

  static let most = 1500

  /// Only InFlite’s own pages. Nil for anything else.
  static func read(_ given: Any) -> [FindGiven]? {
    guard given is [Any], JSONSerialization.isValidJSONObject(given), let data = try? JSONSerialization.data(withJSONObject: given),
      let all = try? JSONDecoder().decode([FindGiven].self, from: data), all.count <= most,
      all.allSatisfy({ !$0.title.isEmpty && $0.title.utf16.count <= 200 && ($0.says ?? "").utf16.count <= 200 && AppLink.path($0.path) == $0.path })
    else { return nil }
    return all
  }
}
