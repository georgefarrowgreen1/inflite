import Foundation

/// What the pages for races, bikes and shoes, and friends are made of. The same in app/src/native/parts-kit.ts.
enum KitMore: Equatable {
  case race(RaceBit), dates(DatesBit), garage(GarageBit), wear(WearBit), pairs(PairsBit), outing(OutingBit), shares(SharesBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> KitMore? {
    switch kind {
    case "race": return .race(try RaceBit(from: decoder))
    case "dates": return .dates(try DatesBit(from: decoder))
    case "garage": return .garage(try GarageBit(from: decoder))
    case "wear": return .wear(try WearBit(from: decoder))
    case "pairs": return .pairs(try PairsBit(from: decoder))
    case "outing": return .outing(try OutingBit(from: decoder))
    case "shares": return .shares(try SharesBit(from: decoder))
    default: return nil
    }
  }
}

/// A race: how long there is, and its course’s hills. `heights` has one for each of `spots`.
struct RaceBit: Codable, Equatable {
  struct Spot: Codable, Equatable {
    var at: String
    var high: String
    var steep: String
  }
  struct Steep: Codable, Equatable {
    /// 0 to 1 along.
    var at: Double
    var grade: String
  }
  var name: String
  var big: String
  var unit: String?
  var when: String
  var says: String
  var href: String?
  var heights: [Double]?
  var spots: [Spot]?
  var steeps: [Steep]?
}

struct DatesBit: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var day: String
    var month: String
    var title: String
    var detail: String?
    var says: String
    var href: String
  }
  var title: String?
  var rows: [One]
}

/// Their bikes, one at a time, each with all that’s under it.
struct GarageBit: Decodable, Equatable {
  struct Bike: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var says: String
    /// Which of the quiet colours.
    var ink: Int
    var parts: [Part]
  }
  var on: String
  var bikes: [Bike]
}

struct WearBit: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var says: String
    var more: String?
    /// How much of the way to the next time, 0 to 1.
    var part: Double
    var due: Bool?
    /// The first says it’s done.
    var acts: [Act]
  }
  var title: String?
  var rows: [One]
  var end: Act?
}

struct PairsBit: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var says: String
    var part: Double?
    var due: Bool?
    var href: String
  }
  var title: String?
  var rows: [One]
}

struct OutingBit: Codable, Equatable {
  var says: String
  var href: String
  var line: String?
  var faces: [Face]
  var pill: String?
  var acts: [Act]?
}

struct SharesBit: Codable, Equatable {
  struct Like: Codable, Equatable {
    var id: String
    var on: Bool
    var label: String
  }
  struct Talk: Codable, Equatable {
    var id: String
    var label: String
  }
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var who: Face
    var by: String
    var when: String
    var figures: String
    var words: String?
    /// In a box of 100.
    var shape: String?
    var glyph: String
    var liked: String?
    var like: Like?
    var talk: Talk
    var href: String?
  }
  var title: String?
  var items: [One]
  var end: Act?
}

/// Which bike shows, as a finger pulls them by.
enum GarageSums {
  /// The one it’s left at: another once it’s been pulled a third of the way, or thrown that far, and never more than one.
  static func next(_ at: Int, of many: Int, pulled: Double, wide: Double) -> Int {
    guard many > 0 else { return 0 }
    let by = pulled < -wide / 3 ? 1 : pulled > wide / 3 ? -1 : 0
    return min(many - 1, max(0, at + by))
  }
  /// How far it moves for how far it’s pulled: less and less past either end.
  static func held(_ pulled: Double, at: Int, of many: Int) -> Double {
    let ends = (at == 0 && pulled > 0) || (at >= many - 1 && pulled < 0)
    return ends ? pulled * 0.32 : pulled
  }
}
