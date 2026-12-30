import Foundation

/// What the pages for finding things, a file, a space and the bin are made of. The same in app/src/native/parts-kept.ts.
enum KeptMore: Equatable {
  case find(FindBit), best(BestBit), sorts(SortsBit), found(FoundBit), leaf(LeafBit), within(WithinBit), gone(GoneBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> KeptMore? {
    switch kind {
    case "find": return .find(try FindBit(from: decoder))
    case "best": return .best(try BestBit(from: decoder))
    case "sorts": return .sorts(try SortsBit(from: decoder))
    case "found": return .found(try FoundBit(from: decoder))
    case "leaf": return .leaf(try LeafBit(from: decoder))
    case "within": return .within(try WithinBit(from: decoder))
    case "gone": return .gone(try GoneBit(from: decoder))
    default: return nil
    }
  }
}

/// What’s looked for. It’s told as it’s typed.
struct FindBit: Codable, Equatable {
  var label: String
  var value: String
  var holds: String
  var most: Int
  /// It’s written in at once.
  var first: Bool?
}

/// What’s most likely meant.
struct BestBit: Codable, Equatable {
  var name: String
  var says: String
  var href: String
  var hero: Hero
}

/// Which sort, and how many of each.
struct SortsBit: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var label: String
    var n: Int?
  }
  var label: String
  var on: String
  var items: [One]
}

struct FoundBit: Codable, Equatable {
  /// Some of a line. `on`: it’s what was looked for.
  struct Word: Codable, Equatable {
    var t: String
    var on: Bool?
  }
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var title: String
    var detail: String?
    /// The line it was found in, in place of `detail`.
    var words: [Word]?
    var end: String?
    var glyph: String?
    var face: Face?
    var href: String
    /// All of what’s under its name, in words.
    var says: String { words.map { $0.map(\.t).joined() } ?? detail ?? "" }
  }
  var title: String?
  var rows: [One]
}

/// A file, as a sheet of paper.
struct LeafBit: Codable, Equatable {
  var name: String
  var says: String
  var glyph: String
  var pic: String?
  var words: String?
  var note: String?
  var more: Act?
  var open: Act?
}

struct WithinBit: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var says: String?
    var glyph: String
    var href: String
  }
  var title: String?
  var items: [One]
  var end: Act?
}

struct GoneBit: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    /// Pressed, it opens what it was; or it’s chosen, while several are.
    var id: String
    var title: String
    var detail: String?
    var glyph: String
    /// How many days it has, and how much of all of them that is, 0 to 1. Neither where it isn’t known.
    var left: Int?
    var part: Double?
    var said: String
    var back: Act
    var chosen: Bool?
  }
  var title: String?
  var rows: [One]
}

enum KeptSums {
  /// With so few days left it’s red.
  static let few = 5
  /// How plain something in the bin still is: it fades as its days run out, and can always be read.
  static func seen(_ part: Double?, from low: Double) -> Double {
    guard let part else { return 1 }
    return low + (1 - low) * min(1, max(0, part) * 1.5)
  }
  /// A range of hills, always the same for the same words: each from 0 to 1 up, evenly along.
  static func hills(_ seed: String, count: Int, rough: Double) -> [Double] {
    var n = seed.unicodeScalars.reduce(UInt64(1469)) { ($0 &* 1_099_511) &+ UInt64($1.value) }
    func next() -> Double {
      n = n &* 6_364_136_223_846_793_005 &+ 1_442_695_040_888_963_407
      return Double(n >> 40) / Double(1 << 24)
    }
    var spots = [0.3 + next() * 0.3, 0.6 + next() * 0.4, 0.3 + next() * 0.4], step = 0.36
    while spots.count < count {
      var out: [Double] = []
      for (at, y) in spots.enumerated() {
        out.append(y)
        if at + 1 < spots.count { out.append(min(1, max(0, (y + spots[at + 1]) / 2 + (next() - 0.5) * step))) }
      }
      spots = out
      step *= rough
    }
    return spots
  }
}
