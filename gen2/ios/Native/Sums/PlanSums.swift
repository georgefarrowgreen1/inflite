import Foundation

/// The week as a finger’s drawn along it. Pure, and tested.
enum PlanSums {
  /// Which of so many side by side is under a finger, wherever it’s got to.
  static func under(_ x: Double, wide: Double, count: Int) -> Int? {
    guard count > 0, wide > 0, x.isFinite else { return nil }
    return min(count - 1, max(0, Int((x / wide * Double(count)).rounded(.down))))
  }
  /// Where one that’s carried would go: another day of this week that hasn’t been.
  static func lands(_ days: [SkylineBit.Day], from: Int, over: Int?) -> Int? {
    guard let over, over != from, days.indices.contains(over), days[over].past != true else { return nil }
    return over
  }
  /// Which day’s open: the one they chose, while it’s still in the week that’s shown.
  static func open(_ chosen: String?, _ part: SkylineBit) -> Int {
    part.days.firstIndex { $0.day == chosen } ?? part.days.firstIndex { $0.day == part.on } ?? 0
  }
  /// How far a week’s been pulled for it to turn: -1 the one before, 1 the one after.
  static func turns(_ far: Double, enough: Double = 84) -> Int { far >= enough ? -1 : far <= -enough ? 1 : 0 }
}

/// What’s on the shelf for how long they have, which kind they’re after, and what they’ve typed.
struct ShelfSums: Equatable {
  struct Group: Equatable, Identifiable {
    var name: String
    var items: [ShelfBit.One]
    var id: String { name }
  }
  private(set) var best: ShelfBit.One?
  private(set) var groups: [Group] = []
  var isEmpty: Bool { best == nil && groups.isEmpty }
  var count: Int { groups.reduce(best == nil ? 0 : 1) { $0 + $1.items.count } }

  /// `minutes` 0 is any length. Words look through all of them, however long.
  init(_ all: [ShelfBit.One], minutes: Int, kind: String?, words: String) {
    let said = Self.plain(words).split(whereSeparator: { $0.isWhitespace }).map { String($0) }
    let room = said.isEmpty ? minutes : 0
    var fits = all.enumerated().filter { _, one in
      if let kind, one.kind != kind { return false }
      if room > 0, one.minutes > Double(room) { return false }
      guard !said.isEmpty else { return true }
      let its = Self.plain("\(one.title) \(one.kind)") + " " + one.find
      return said.allSatisfy { its.contains($0) }
    }
    // (the longest that fits first, and otherwise as they came)
    if room > 0 { fits.sort { $0.element.minutes != $1.element.minutes ? $0.element.minutes > $1.element.minutes : $0.offset < $1.offset } }
    let list = fits.map(\.element)
    if said.isEmpty {
      best = list.filter { $0.best != nil }.min { ($0.best?.at ?? 0) < ($1.best?.at ?? 0) } ?? (room > 0 ? list.first { !$0.bits.isEmpty } : nil)
    }
    // (a group is where the paper first had it, so that they don’t change places as it’s slid)
    var names: [String] = []
    for one in all where !names.contains(one.group) { names.append(one.group) }
    groups = names.compactMap { name in
      let its = list.filter { $0.group == name && $0.id != best?.id }
      return its.isEmpty ? nil : Group(name: name, items: its)
    }
  }

  static func plain(_ words: String) -> String {
    words.lowercased().replacingOccurrences(of: "₂", with: "2").replacingOccurrences(of: "’", with: "'")
  }

  /// Which stop is nearest so far along, 0 to 1, and how far along one is.
  static func stop(at part: Double, of count: Int) -> Int {
    guard count > 1, part.isFinite else { return 0 }
    return min(count - 1, max(0, Int((part * Double(count - 1)).rounded())))
  }
  static func part(of stop: Int, in count: Int) -> Double { count > 1 ? min(1, max(0, Double(stop) / Double(count - 1))) : 0 }
}

/// Pieces side by side in a box, each as wide as it’s long.
struct PlanLay: Equatable {
  struct Box: Equatable {
    var x: Double
    var wide: Double
    var tall: Double
    var zone: Int
  }
  let boxes: [Box]

  init(_ pieces: [PlanPiece], wide: Double, tall: Double, gap: Double) {
    let all = pieces.reduce(0) { $0 + $1.wide }
    guard all > 0, wide > 0 else {
      boxes = []
      return
    }
    // (many pieces, and the gaps between them never come to more than a fifth of it)
    let space = pieces.count > 1 ? min(gap, wide * 0.2 / Double(pieces.count - 1)) : 0
    let free = wide - space * Double(pieces.count - 1)
    var x = 0.0, out: [Box] = []
    for piece in pieces {
      let its = free * piece.wide / all
      out.append(Box(x: x, wide: its, tall: max(3, tall * piece.high), zone: piece.zone))
      x += its + space
    }
    boxes = out
  }
}
