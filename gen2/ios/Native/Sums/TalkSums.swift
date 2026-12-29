import Foundation

/// How a conversation’s laid out, and what’s left in the box it’s typed in. Pure, and tested.
struct TalkRow: Equatable, Identifiable {
  let said: TalkPart.Said
  /// The first and the last of a few in a row from the same person.
  let first: Bool
  let last: Bool
  var id: String { said.id }

  static func all(_ items: [TalkPart.Said]) -> [TalkRow] {
    func same(_ a: TalkPart.Said, _ b: TalkPart.Said) -> Bool { a.me == b.me && a.who?.id == b.who?.id && b.day == nil }
    return items.indices.map { i in
      TalkRow(said: items[i], first: i == 0 || !same(items[i - 1], items[i]), last: i == items.count - 1 || !same(items[i], items[i + 1]))
    }
  }

  /// For someone who’s listening: who, what, when, and how it got on.
  var spoken: String {
    var out: [String] = []
    if said.me { out.append("You") } else if let who = said.who { out.append(who.name) }
    if let text = said.text, !text.isEmpty { out.append(text) }
    if said.pic != nil { out.append("Picture") }
    if let other = said.other { out.append(other.label) }
    out.append(said.time)
    if let state = said.state { out.append(state) }
    return out.joined(separator: ", ")
  }
}

/// What’s come since: whether there are new ones at the foot, or earlier ones at the top.
enum TalkChange: Equatable {
  case none, foot(mine: Bool), top

  static func of(_ was: [TalkPart.Said], _ now: [TalkPart.Said]) -> TalkChange {
    guard let last = now.last else { return .none }
    if was.last?.id != last.id { return .foot(mine: last.me) }
    return was.first?.id != now.first?.id && now.count > was.count ? .top : .none
  }
}

/// What’s in the box when the page says what should be. Something they’ve typed since is never lost to it.
enum Typed {
  static func now(_ typed: String, was: String?, said: String?) -> String {
    typed.isEmpty || typed == (was ?? "") ? said ?? "" : typed
  }
  /// What there is to send, or nil for nothing but spaces.
  static func sends(_ typed: String) -> String? {
    let text = typed.trimmingCharacters(in: .whitespacesAndNewlines)
    return text.isEmpty ? nil : text
  }
}
