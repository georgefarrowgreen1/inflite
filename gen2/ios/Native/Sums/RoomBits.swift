import Foundation

/// What Library begins with is made of. The same as app/src/native/parts-rooms.ts.
enum RoomMore: Equatable {
  case jump(RoomJump), post(RoomPost), purse(RoomPurse), sheets(RoomSheets), jots(RoomJots), lists(RoomLists)

  static func read(_ kind: String, from decoder: Decoder) throws -> RoomMore? {
    switch kind {
    case "jump": return .jump(try RoomJump(from: decoder))
    case "post": return .post(try RoomPost(from: decoder))
    case "purse": return .purse(try RoomPurse(from: decoder))
    case "sheets": return .sheets(try RoomSheets(from: decoder))
    case "jots": return .jots(try RoomJots(from: decoder))
    case "lists": return .lists(try RoomLists(from: decoder))
    default: return nil
    }
  }
}

/// The round buttons under the title, which draw in to a bar as the page is read. Each is the `id` of a room under it, or goes to `href` where there’s nothing of that sort.
struct RoomJump: Decodable, Equatable {
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var glyph: String
    var href: String
    var fresh: Bool?
  }
  var items: [Item]
}

/// Letters, and the one that wants an answer, which can be given here.
struct RoomPost: Decodable, Equatable {
  struct Row: Decodable, Equatable, Identifiable {
    var id: String
    var face: Face
    var name: String
    var says: String
    var time: String
    var href: String
    var fresh: Bool?
    var acts: [Act]?
  }
  struct Ask: Decodable, Equatable {
    var id: String
    var face: Face
    var name: String
    var time: String
    var says: String
    var then: String?
    var href: String
    var acts: [Act]
  }
  var title: String
  var href: String
  var end: String?
  var ask: Ask?
  var rows: [Row]
}

/// What’s left of the month, a day to a place, and what’s still to be paid.
struct RoomPurse: Decodable, Equatable {
  struct Day: Decodable, Equatable {
    var label: String
    var value: String
    /// How high it is, 0 to 1.
    var part: Double
  }
  struct Bill: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var when: String
    var amount: String
    var href: String
    /// How far through the month, 0 to 1, where it’s in this one.
    var at: Double?
    var late: Bool?
  }
  var title: String
  var href: String
  var end: String?
  var value: String
  var says: String
  var about: String
  var days: [Day]
  var long: Int
  var last: Double?
  var zero: Double?
  var bills: [Bill]
}

/// Files, each as it looks.
struct RoomSheets: Decodable, Equatable {
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var detail: String?
    var glyph: String
    var pic: String?
    var words: [String]?
    var href: String
  }
  var title: String
  var href: String
  var end: String?
  var items: [Item]
  var add: Act?
}

/// Things written, or kept at the top.
struct RoomJots: Decodable, Equatable {
  /// (one this app doesn’t know is drawn as a note)
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var says: String?
    var href: String
    var sealed: Bool?
  }
  var title: String
  var href: String
  var end: String?
  var ink: String
  var items: [Item]
}

/// Lists, with what’s left on each to tick off here.
struct RoomLists: Decodable, Equatable {
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var text: String
    var on: Bool
    var off: Bool?
  }
  struct One: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var left: String
    var href: String
    var items: [Item]
  }
  var title: String
  var href: String
  var end: String?
  var lists: [One]
}

/// Where things are on it, worked out by itself so that it can be tested. All of it’s in points from the top of what can be seen under the clock and the corner’s buttons.
enum RoomsSums {
  /// A round button, and the same drawn in to the bar.
  static let round = 54.0, small = 42.0
  /// The bar: how tall, and where its buttons’ tops are. It’s where the corner’s buttons were.
  static let bar = 50.0, barAt = -51.0, slotAt = -47.0
  /// Over how much scrolling one becomes the other.
  static let draws = 96.0
  /// Where the name of a room comes to rest, under the bar.
  static let rest = 10.0

  static func between(_ a: Double, _ b: Double, _ part: Double) -> Double { a + (b - a) * part }
  static func within(_ part: Double) -> Double { part.isFinite ? min(1, max(0, part)) : 0 }

  /// How far the round buttons have drawn in to the bar, 0 to 1. `row` is where they are on the page.
  static func drawn(row: Double, offset: Double) -> Double { within(1 - (row - offset - slotAt) / draws) }
  /// Where the tops of the buttons are.
  static func top(row: Double, offset: Double) -> Double { max(slotAt, row - offset) }

  /// From one round button to the next.
  static func step(_ wide: Double, _ count: Int) -> Double { count > 1 ? min(80, (wide - round) / Double(count - 1)) : 0 }

  /// Which room’s being read, with a part of the way to the next as its name comes up.
  static func place(offset: Double, tops: [Double]) -> Double {
    var place = 0.0
    for (i, top) in tops.enumerated().dropFirst() {
      let part = within((offset - (top - rest - 120)) / 100)
      guard part > 0 else { break }
      place = Double(i) - 1 + part
    }
    return place
  }

  struct Slot: Equatable {
    var x: Double
    var wide: Double
    /// How much of its name shows, 0 to 1.
    var share: Double
  }
  /// Every button’s place in the bar. The one that’s read has its name beside it, and between two each has a part of its own.
  static func slots(wide: Double, names: [Double], place: Double, edge: Double = 4) -> [Slot] {
    guard !names.isEmpty, wide > edge * 2 else { return [] }
    let room = wide - edge * 2, count = Double(names.count)
    let shares = names.indices.map { within(1 - abs(Double($0) - place)) }
    // (a name gives way before a button’s too small to press)
    let most = max(0, room - count * 34)
    let extra = zip(shares, names).map { $0 * min($1, most) }
    let base = (room - extra.reduce(0, +)) / count
    var x = edge
    return names.indices.map { i in
      let slot = Slot(x: x, wide: base + extra[i], share: shares[i])
      x += slot.wide
      return slot
    }
  }
  /// What’s behind the one that’s read, on its way from one to the next.
  static func pill(_ slots: [Slot], place: Double) -> (x: Double, wide: Double) {
    guard let last = slots.indices.last else { return (0, 0) }
    let place = min(Double(last), max(0, place)), a = Int(place), b = min(last, a + 1), part = place - Double(a)
    return (between(slots[a].x, slots[b].x, part), between(slots[a].wide, slots[b].wide, part))
  }

  /// Before the first room there’s the top of the page.
  static let front = -1
  /// Where a swipe to the side goes: the room after or before, or to the top from the first. Nil: there’s nothing that way. At the top it’s the first that’s seen, so the next is the second.
  static func beside(place: Double, isTop: Bool, on: Bool, count: Int) -> Int? {
    guard count > 0 else { return nil }
    let at = min(count - 1, max(0, Int(place.rounded())))
    if on { return at + 1 < count ? at + 1 : nil }
    return isTop ? nil : at == 0 ? front : at - 1
  }
  /// How far a page gives when there’s nothing that way.
  static func gives(_ x: Double) -> Double { x / (1 + abs(x) / 90) * 0.55 }
  /// What’s wanted under the end of a page for a room near it to come to the top.
  static func foot(to: Double, tall: Double, seen: Double) -> Double { max(0, to + seen - tall) }
}

/// The month as a line: a day to a place, with what’s to come after it. Pure, and tested.
struct PurseSums: Equatable {
  let parts: [Double]
  let long: Int
  let bills: [Double?]
  let last: Double?
  let zero: Double?
  let width: Double
  let height: Double

  static let top = 14.0, foot = 26.0, end = 18.0

  private var span: Double { max(1, width - Self.end) }
  var today: Int { max(0, parts.count - 1) }
  func x(_ day: Int) -> Double { long < 2 ? 0 : span * Double(day) / Double(long - 1) }
  func x(part: Double) -> Double { span * part }
  func y(_ part: Double) -> Double { Self.top + (height - Self.top - Self.foot) * (1 - RoomsSums.within(part)) }

  /// Whether there’s any of the month left to draw.
  var goesOn: Bool { last != nil && !parts.isEmpty && parts.count < long }
  /// How high the way ahead is where a bill is on it.
  func ahead(_ at: Double) -> Double {
    guard let first = parts.last, let last else { return 0 }
    let from = x(today) / span
    return from >= 1 ? last : RoomsSums.between(first, last, RoomsSums.within((at - from) / (1 - from)))
  }

  enum Spot: Equatable { case day(Int), bill(Int) }
  /// What’s nearest a finger: a day that’s been, or a bill that’s still to come.
  func near(_ x: Double) -> Spot? {
    guard !parts.isEmpty, x.isFinite else { return nil }
    let last = Spot.day(min(today, max(0, long < 2 ? 0 : Int((x / span * Double(long - 1)).rounded()))))
    guard x > self.x(today) else { return last }
    var best = x - self.x(today), spot = Spot.day(today)
    for (i, bill) in bills.enumerated() {
      guard let bill else { continue }
      let far = abs(self.x(part: bill) - x)
      if far < best {
        best = far
        spot = .bill(i)
      }
    }
    return spot
  }
}
