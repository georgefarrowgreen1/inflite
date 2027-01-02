import Foundation

/// Money, Mail and Chats can each be put behind Face ID on this iPhone. What’s on is kept in the keychain, and what’s been opened since is only
/// remembered while the app’s running (App/Locks.swift), so an app that’s been closed comes back with all of it shut. In doubt it’s shut.
///
///   on     somebody’s turned it on for that area     open   Face ID has opened it since     shut   on and not open, which is all that anybody asks
enum LockArea: String, Codable, CaseIterable, Comparable {
  case money, mail, chats

  /// Whether this app has locks at all. Kept here, as what puts notices on the screen heeds it too.
  static let isHere = true

  static func < (a: LockArea, b: LockArea) -> Bool { allCases.firstIndex(of: a)! < allCases.firstIndex(of: b)! }

  var name: String { rawValue.capitalized }
  /// “Money”, “Mail and Chats”.
  static func names(_ areas: Set<LockArea>) -> String {
    let all = areas.sorted().map(\.name)
    return all.count > 2 ? "\(all.dropLast().joined(separator: ", ")) and \(all.last ?? "")" : all.joined(separator: " and ")
  }
  /// “Money is locked”, “Chats are locked”.
  static func isLocked(_ areas: Set<LockArea>) -> String { "\(names(areas)) \(areas.count > 1 || areas == [.chats] ? "are" : "is") locked" }
  static func isOpen(_ areas: Set<LockArea>) -> String { "\(names(areas)) \(areas.count > 1 || areas == [.chats] ? "are" : "is") open" }

  /// Every area a path shows. The page has the same rule (app/src/native/locks.ts, `areasOf`), and both are held to Fixtures/lock-paths.json. One that can’t be read is all three.
  static func of(path: String) -> Set<LockArea> {
    var p = String(path.prefix { $0 != "?" && $0 != "#" })
    for _ in 0..<3 where p.contains("%") {
      guard let plain = p.removingPercentEncoding else { return Set(allCases) }
      p = plain
    }
    p = p.replacingOccurrences(of: "\\", with: "/").lowercased()
    let all = p.components(separatedBy: "/"), parts = all.filter { !$0.isEmpty }
    guard p.hasPrefix("/"), !p.contains("%"), !all.contains("."), !all.contains("..") else { return Set(allCases) }
    switch parts.first {
    case "money": return [.money]
    case "mail": return [.mail]
    case "people": return parts.count < 2 ? [] : parts[1] == "mail" ? [.mail] : ["chat", "group"].contains(parts[1]) ? [.chats] : []
    case "settings": return parts.count < 2 ? [] : parts[1] == "mail" ? [.mail] : parts[1] == "chats" ? [.chats] : parts[1] == "moved" ? [.mail, .chats] : []
    default: return []
    }
  }
}

/// When what’s been opened shuts again, once they’ve left the app.
enum LockAgain: String, Codable, CaseIterable {
  case now, minute, quarter, closed

  /// Nil: only when InFlite’s closed.
  var seconds: TimeInterval? {
    switch self {
    case .now: return 0
    case .minute: return 60
    case .quarter: return 900
    case .closed: return nil
    }
  }
  /// It’s left open for longer, so it’s Face ID’s to say. Sooner isn’t.
  func isLater(than was: LockAgain) -> Bool { (seconds ?? .infinity) > (was.seconds ?? .infinity) }
}

/// What’s on, for whom, as it’s kept.
struct LockSet: Codable, Equatable {
  var account: String
  var on: Set<LockArea>
  var again: LockAgain = .minute
}

/// What the keychain said of it. `unreadable` isn’t “nothing”: it can’t be read before the phone’s first been unlocked, and then everything’s shut until it can.
enum LockKept: Equatable {
  case none, unreadable, set(LockSet)

  init(_ seen: VaultSeen) {
    switch seen {
    case .none: self = .none
    case .unreadable: self = .unreadable
    case .data(let data): self = (try? JSONDecoder().decode(LockSet.self, from: data)).map(LockKept.set) ?? .unreadable
    }
  }
  static func now(_ vault: Vault = Keychain()) -> LockKept { LockKept(vault.look(.lock)) }

  /// Which are on. Whether they’re open makes no difference to a notification, which is another process’s, and may come to a phone on a table.
  var on: Set<LockArea> {
    switch self {
    case .none: return []
    case .unreadable: return Set(LockArea.allCases)
    case .set(let set): return set.on
    }
  }
}

/// Which are shut, and whether the page knows. Each change has a number, and nothing the page says is believed until it’s said that it knows of the last one that shut anything.
struct LockState: Equatable {
  private(set) var kept: LockKept
  private(set) var open: Set<LockArea> = []
  /// Goes up with every change.
  private(set) var turn = 1
  /// The one at which something last shut.
  private(set) var strict = 1
  /// The last the page has said it knows of.
  private(set) var known = 0

  init(kept: LockKept) { self.kept = kept }

  var on: Set<LockArea> { kept.on }
  var shut: Set<LockArea> { on.subtracting(open) }
  var again: LockAgain { if case .set(let set) = kept { return set.again } else { return .minute } }
  /// What the page says may be shown.
  var trusts: Bool { shut.isEmpty || known >= strict }
  /// Something that’s locked is open just now.
  var isOpen: Bool { !open.isDisjoint(with: on) }
  func isShut(path: String) -> Bool { !LockArea.of(path: path).isDisjoint(with: shut) }

  mutating func opened(_ areas: Set<LockArea>) {
    guard !areas.isSubset(of: open) else { return }
    open.formUnion(areas)
    turn += 1
  }

  /// As it’s changed in Settings, or read again. What was open stays so, and nothing that’s off is: turned on again later, it isn’t open for having been so before. `opening`: what’s just been turned on, by
  /// somebody who’s just shown that they can open it.
  mutating func keep(_ new: LockKept, opening: Set<LockArea> = []) {
    guard new != kept else { return }
    let was = shut
    kept = new
    open.formUnion(opening)
    open.formIntersection(on)
    turn += 1
    if !shut.isSubset(of: was) { strict = turn }
  }

  /// They’ve been away this long. True: something shut.
  mutating func away(for seconds: TimeInterval) -> Bool {
    guard isOpen, let after = again.seconds, seconds >= after else { return false }
    open = []
    turn += 1
    strict = turn
    return true
  }

  /// The page knows of this one. (One that hasn’t happened is somebody’s mistake)
  mutating func heard(_ n: Int) { if n > known, n <= turn { known = n } }
  /// It was loaded again, or it ended: the next one knows nothing yet.
  mutating func pageGone() { known = 0 }
}
