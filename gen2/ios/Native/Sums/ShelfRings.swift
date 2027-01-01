import Foundation

/// What a finger does on Library’s Files and Lists, and the room a trip’s words want: worked out by itself so that it can be tested. In points, from the top left corner of what they’re drawn in.
enum ShelfRings {
  // MARK: The covers

  /// They’re drawn for 342 by 262. On a narrower phone, or one that’s lying down, all of them are smaller.
  private static func small(wide: Double, tall: Double) -> Double { min(1, max(0.3, min(wide / 342, tall / 262))) }
  /// On a wider one they’re further apart, so that the third still ends where the page’s words do. Never so far that there’s a gap between two.
  private static func spread(wide: Double, small: Double) -> Double { min(1.48, max(1, (wide / small - 130) / 212)) }
  /// Where one stands that’s so many behind the one in front, in the room there is. `apart` 0: they’re all behind the first, which is where they come from as the page opens.
  static func place(_ behind: Double, wide: Double, tall: Double, apart: Double = 1) -> ShelfLines.Cover {
    let its = ShelfLines.cover(behind), small = small(wide: wide, tall: tall), along = behind > 0 ? spread(wide: wide, small: small) * RoomsSums.within(apart) : 1
    return ShelfLines.Cover(x: its.x * along * small, y: its.y * small, wide: its.wide * small, tall: its.tall * small, round: its.round * small)
  }
  /// How much of it can be seen: three of them at rest, and the fourth only as it comes. One that’s been passed is gone before it’s all the way over, as a wide page would show it standing there.
  static func clear(_ behind: Double) -> Double { behind > 2 ? RoomsSums.within(3 - behind) : 1 - RoomsSums.within((-behind - 0.6) / 0.4) }
  /// Where a sheet’s own words begin, clear of whatever’s in front of it: they’re in the part that shows.
  static func pad(_ behind: Double, wide: Double, tall: Double) -> Double {
    guard behind > 0 else { return 14 }
    let its = place(behind, wide: wide, tall: tall), over = place(behind - 1, wide: wide, tall: tall)
    return max(14, over.x + over.wide + 10 - its.x)
  }
  /// How far through them a finger is that’s come so far, from wherever they were as it took hold of them.
  static func through(_ x: Double, from: Double, count: Int) -> Double { ShelfLines.through(x - from * 120, from: 0, count: count) }
  /// The one they come to rest on.
  static func rests(_ through: Double, count: Int) -> Int { through.isFinite ? Int(min(Double(max(0, count - 1)), max(0, through)).rounded()) : 0 }

  // MARK: The ring

  /// Something that’s been ticked here, or un-ticked, and that the page hasn’t said yet.
  struct Press: Equatable {
    var on: Bool
    var at: Date
  }
  /// How many are done, with what’s just been pressed.
  static func done(_ list: ShelfLists.One, _ mine: [String: Press]) -> Int {
    let more = list.items.reduce(0) { sum, item in
      guard let its = mine[item.id], its.on != item.on else { return sum }
      return sum + (its.on ? 1 : -1)
    }
    return min(list.of, max(0, list.done + more))
  }
  /// “9 of 14 done”, which the page would say too once it knows; and in the page’s own words where it does. Nil: it’s only its name that’s known.
  static func says(_ list: ShelfLists.One, done: Int) -> String? { done == list.done ? list.says : done >= list.of ? "All done" : "\(done) of \(list.of) done" }
  /// Its ring, to whoever’s listening: the list’s name and how much of it is done, or that there’s more of it to come where its name’s all that’s known.
  static func aloud(_ list: ShelfLists.One, done: Int) -> String { "\(list.title), \(says(list, done: done) ?? "what’s on it isn’t here yet")" }
  static func left(_ list: ShelfLists.One, done: Int) -> String? { done == list.done ? list.left : done >= list.of ? "Done" : "\(list.of - done) left" }
  /// What the page still hasn’t said, as it comes again. One it has, one that’s gone, and one that never got anywhere are let go, or the ring would say more than is so.
  static func waits(_ mine: [String: Press], in lists: [ShelfLists.One], now: Date) -> [String: Press] {
    guard !mine.isEmpty else { return mine }
    let items = Dictionary(lists.flatMap(\.items).map { ($0.id, $0.on) }, uniquingKeysWith: { first, _ in first })
    return mine.filter { id, its in items[id].map { $0 != its.on } == true && now.timeIntervalSince(its.at) < 10 }
  }

  /// One of so many pieces of a ring, clockwise from its top, in degrees. It’s drawn `soft` inside where it is, with a line that thick round it, which is what rounds its corners.
  struct Piece: Equatable {
    struct Arc: Equatable {
      var from: Double
      var to: Double
    }
    var outer: Arc
    var inner: Arc
    var far: Double
    var near: Double
  }
  /// `gap`: how far it is from the next, the same at the rim as near the middle.
  static func piece(_ n: Int, of all: Int, round: Double, thick: Double, gap: Double, soft: Double) -> Piece {
    let step = 360 / Double(max(1, all)), at = Double(n) * step, far = round + thick / 2 - soft, near = round - thick / 2 + soft, side = gap / 2 + soft
    let out = side / far * 180 / Double.pi, back = side / near * 180 / Double.pi
    return Piece(outer: .init(from: at + out, to: at + step - out), inner: .init(from: at + back, to: at + step - back), far: far, near: near)
  }

  // MARK: The trip

  /// How far down the first stop is. `name` and `day`: how tall a line of each is. A stop’s name has its middle on it, and its day’s over that.
  static func top(name: Double, day: Double, isDay: Bool) -> Double { name / 2 + (isDay ? day + 5 : 3) }
  /// How far below each the next must be for its words to be clear of the next one’s. `words`: how tall each one’s are, as they’ve been measured; `days`: whether a day begins with it; `more`: how tall what’s said between the fourth and the last is.
  static func least(_ words: [Double], days: [Bool], day: Double, more: Double?) -> [Double] {
    words.indices.map { n in
      let next = days.indices.contains(n + 1) && days[n + 1] ? day + 11 : 4, between = n == 3 ? more.map { $0 + 8 } ?? 0 : 0
      return words[n] + next + between
    }
  }
}
