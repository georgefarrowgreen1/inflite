import Foundation

/// How a conversation’s laid out, and what’s left in the box it’s typed in. Pure, and tested.
struct TalkRow: Equatable, Identifiable {
  let said: TalkPart.Said
  /// The first and the last of a few in a row from the same person.
  let first: Bool
  let last: Bool
  var id: String { said.id }

  static func all(_ items: [TalkPart.Said]) -> [TalkRow] {
    // (somebody typing isn’t more of what was said last, as it isn’t said yet)
    func same(_ a: TalkPart.Said, _ b: TalkPart.Said) -> Bool { a.me == b.me && a.who?.id == b.who?.id && b.day == nil && !b.isTyping && near(a.time, b.time) }
    return items.indices.map { i in
      TalkRow(said: items[i], first: i == 0 || !same(items[i - 1], items[i]), last: i == items.count - 1 || !same(items[i], items[i + 1]))
    }
  }

  /// Within five minutes of each other: any longer and it’s something else they came back to say. (A time that can’t be read is taken as near.)
  static func near(_ a: String, _ b: String) -> Bool {
    guard let one = minutes(a), let two = minutes(b) else { return true }
    return abs(two - one) < 5
  }
  private static func minutes(_ time: String) -> Int? {
    let bits = time.split(separator: ":").map { Int($0) }
    guard bits.count == 2, let h = bits[0], let m = bits[1] else { return nil }
    return h * 60 + m
  }

  /// For someone who’s listening: who, what, when, and how it got on.
  var spoken: String {
    var out: [String] = []
    if said.me { out.append("You") } else if let who = said.who { out.append(who.name) }
    if let over = said.over { out.append(over) }
    if let re = said.re { out += ["answering \(["You", "Someone who’s left"].contains(re.who) ? re.who.prefix(1).lowercased() + re.who.dropFirst() : re.who)", re.text].filter { !$0.isEmpty } }
    if let text = said.text, !text.isEmpty { out.append(text) }
    if said.pic != nil { out.append("Picture") }
    if let other = said.other { out.append(other.label) }
    if let plan = said.plan { out += [plan.title, plan.when, plan.detail, plan.says].compactMap { $0 } }
    if !said.time.isEmpty { out.append(said.time) }
    if let state = said.state { out.append(state) }
    out += (said.marks ?? []).map { $0.says ?? ($0.n > 1 ? "\($0.r) \($0.n)" : $0.r) }
    return out.joined(separator: ", ")
  }
}

extension TalkPart.Said {
  /// Nothing’s been said yet: they’re typing it.
  var isTyping: Bool { id == "typing" }
}

/// What an invitation says once it’s been pressed, before the page has said so itself.
enum PlanSaid {
  /// Which answer a button gives, by its id, or nil for one that isn’t an answer.
  static func answer(_ act: String) -> TalkPart.Plan.Mine? { act.split(separator: ":").first.flatMap { TalkPart.Plan.Mine(rawValue: String($0)) } }
  static func title(_ mine: TalkPart.Plan.Mine) -> String {
    switch mine {
    case .yes: return "You’re in"
    case .maybe: return "You might be"
    case .no: return "You can’t make it"
    }
  }
  /// Pressed and not yet said back, it’s how it will be; if it’s never said back, it’s as it was.
  static func shown(_ said: TalkPart.Plan.Mine?, pressed: TalkPart.Plan.Mine?) -> TalkPart.Plan.Mine? { pressed ?? said }
}

/// What’s come since: whether there are new ones at the foot, or earlier ones at the top.
enum TalkChange: Equatable {
  case none, foot(mine: Bool), top

  static func of(_ was: [TalkPart.Said], _ now: [TalkPart.Said]) -> TalkChange {
    // (somebody who begins to type, or stops, hasn’t said anything)
    let was = was.filter { !$0.isTyping }, now = now.filter { !$0.isTyping }
    guard let last = now.last else { return .none }
    // (and nor has anybody where the last one’s gone, hidden here or from somewhere else, and what’s last now was there already)
    if was.last?.id != last.id, !was.contains(where: { $0.id == last.id }) { return .foot(mine: last.me) }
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
