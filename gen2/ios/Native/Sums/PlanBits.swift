import Foundation

/// What the pages for their plan, the workouts and one of those are made of. The same in app/src/native/parts-plan.ts.
enum PlanMore: Equatable {
  case skyline(SkylineBit), weeks(PlanWeeksBit), shelf(ShelfBit), steps(PlanStepsBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> PlanMore? {
    switch kind {
    case "skyline": return .skyline(try SkylineBit(from: decoder))
    case "weeks": return .weeks(try PlanWeeksBit(from: decoder))
    case "shelf": return .shelf(try ShelfBit(from: decoder))
    case "steps": return .steps(try PlanStepsBit(from: decoder))
    default: return nil
    }
  }
}

/// A piece of a session: how long, how high (0 to 1), and which of the seven zones. A zone of 0 is one nobody knows.
struct PlanPiece: Codable, Equatable {
  var wide: Double
  var high: Double
  var zone: Int

  init(wide: Double, high: Double, zone: Int) {
    self.wide = wide
    self.high = high
    self.zone = zone
  }
  init(from decoder: Decoder) throws {
    var all = try decoder.unkeyedContainer()
    wide = max(0, try all.decode(Double.self))
    high = min(1, max(0, try all.decode(Double.self)))
    zone = min(7, max(0, Int(try all.decode(Double.self))))
  }
  func encode(to encoder: Encoder) throws {
    var all = encoder.unkeyedContainer()
    try all.encode(wide)
    try all.encode(high)
    try all.encode(zone)
  }
}

/// Their week, each day’s session standing as the shape it is.
struct SkylineBit: Codable, Equatable {
  enum State: String, Codable { case ahead, done, missed, skipped }
  struct Card: Codable, Equatable, Identifiable {
    var id: String
    var title: String
    var says: String?
    var note: String?
    var href: String?
    var glyph: String
    var state: State
    var bits: [PlanPiece]
    var acts: [Act]?
    /// Behind the three dots in its corner.
    var more: [Act]?
    /// It can be held and carried to another day.
    var carry: Bool?
  }
  struct Day: Codable, Equatable, Identifiable {
    var day: String
    var short: String
    var name: String
    var says: String
    var today: Bool?
    var past: Bool?
    var ticked: Bool?
    var race: String?
    var cards: [Card]
    var none: String
    var acts: [Act]?
    var id: String { day }
  }
  var from: String
  var on: String
  var says: String
  var days: [Day]
}

/// The weeks up to the race.
struct PlanWeeksBit: Codable, Equatable {
  enum Time: String, Codable { case past, now, ahead }
  struct Week: Codable, Equatable, Identifiable {
    var from: String
    var label: String
    var value: String
    var detail: String?
    var part: Double
    var time: Time
    var flag: String?
    var id: String { from }
    enum CodingKeys: String, CodingKey { case from, label, value, detail, part, flag, time = "is" }
  }
  var title: String
  var end: String?
  var says: String
  var on: Int
  var items: [Week]
}

/// All the workouts there are, and what they can be slid through by.
struct ShelfBit: Codable, Equatable {
  struct Stop: Codable, Equatable {
    /// 0: any length.
    var minutes: Int
    var says: String
  }
  struct Best: Codable, Equatable {
    var says: String
    var at: Int
  }
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var title: String
    var says: String
    var detail: String
    var minutes: Double
    var kind: String
    var group: String
    var find: String
    var href: String
    var bits: [PlanPiece]
    var zone: Int
    var best: Best?
  }
  var title: String
  var have: Int
  var stops: [Stop]
  var kinds: [String]
  var any: String
  var finding: Bool?
  var items: [One]
  var none: String
  var clear: String
}

/// Step by step.
struct PlanStepsBit: Codable, Equatable {
  struct Row: Codable, Equatable {
    var name: String
    var long: String
    var end: String?
    var detail: String?
    var zone: Int?
  }
  struct Group: Codable, Equatable {
    var times: String?
    var rows: [Row]
  }
  var groups: [Group]
}
