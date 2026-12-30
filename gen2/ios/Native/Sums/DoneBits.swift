import Foundation

/// The parts of the pages for what they’ve done, how it’s going and their numbers. The same as app/src/native/parts-done.ts.
enum DoneMore: Equatable {
  case outings(OutingsBit), years(YearsBit), efforts(EffortsBit), squares(SquaresBit), hold(HoldBit), smalls(SmallsBit), bands(BandsBit), onward(OnwardBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> DoneMore? {
    switch kind {
    case "outings": return .outings(try OutingsBit(from: decoder))
    case "years": return .years(try YearsBit(from: decoder))
    case "efforts": return .efforts(try EffortsBit(from: decoder))
    case "squares": return .squares(try SquaresBit(from: decoder))
    case "hold": return .hold(try HoldBit(from: decoder))
    case "smalls": return .smalls(try SmallsBit(from: decoder))
    case "bands": return .bands(try BandsBit(from: decoder))
    case "onward": return .onward(try OnwardBit(from: decoder))
    default: return nil
    }
  }
}

/// One of a few to choose, as its part says it.
struct DoneChoice: Codable, Equatable {
  var label: String
  var items: [ChoosePart.Item]
  var on: String
}

/// A month of them, newest first. The first month’s name is the page’s own.
struct OutingsBit: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var href: String
    var title: String
    var sort: String
    var glyph: String
    var value: String
    var unit: String?
    var says: String
    /// Its way, across and down in turn, in a box of 100.
    var shape: [Double]?
    /// How long, how high and how hard each part of it was.
    var blocks: [[Double]]?
    var mark: String?
  }
  var title: String?
  var says: String?
  var big: String?
  var items: [One]
}

/// This year against the last, a few days to a place.
struct YearsBit: Codable, Equatable {
  struct Spot: Codable, Equatable {
    var label: String
    var value: String
    var unit: String
    var detail: String
    var a: Double?
    var b: Double?
  }
  struct Tick: Codable, Equatable {
    var label: String
    var at: Double
  }
  var says: String
  var value: String
  var unit: String
  var detail: String?
  var on: Int
  var items: [Spot]
  var ticks: [Tick]
  var choose: DoneChoice
}

struct EffortsBit: Codable, Equatable {
  struct Spot: Codable, Equatable {
    var label: String
    var value: String
    var says: String
    var at: Double
    var part: Double
    var fresh: Bool?
    var href: String
  }
  var title: String
  var detail: String
  var says: String
  var on: Int
  var items: [Spot]
  var choose: DoneChoice
}

/// A week to a column, Monday first.
struct SquaresBit: Codable, Equatable {
  struct Day: Codable, Equatable {
    var level: Int
    var says: String
  }
  var title: String
  var detail: String
  var says: String
  var weeks: [[Day]]
  var ticks: [String]
}

struct HoldBit: Codable, Equatable {
  struct Change: Codable, Equatable {
    enum Way: String, Codable { case up, down }
    var text: String
    var way: Way?
  }
  struct Was: Codable, Equatable {
    var label: String
    var value: String
  }
  var label: String
  var value: String
  var unit: String
  var press: String
  var change: Change?
  var was: [Was]
}

struct SmallsBit: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var value: String
    var label: String
    var says: String
    var press: String
    var waits: Bool?
  }
  var items: [One]
}

struct BandsBit: Codable, Equatable {
  struct Band: Codable, Equatable {
    var name: String
    var value: String
    var heart: String?
    var part: Double
    var zone: Int
  }
  var title: String
  var detail: String?
  var rows: [Band]
  var choose: DoneChoice?
}

struct OnwardBit: Codable, Equatable { var act: Act }
