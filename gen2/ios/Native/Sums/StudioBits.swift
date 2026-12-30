import Foundation

/// What the pages for Astra’s garage, events, times and second screen are made of. The same in app/src/native/parts-studio.ts.
enum StudioMore: Equatable {
  case paints(PaintsBit), event(EventBit), meets(MeetsBit), board(BoardBit), chase(ChaseBit), tv(BigScreenBit), gears(GearsBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> StudioMore? {
    switch kind {
    case "paints": return .paints(try PaintsBit(from: decoder))
    case "event": return .event(try EventBit(from: decoder))
    case "meets": return .meets(try MeetsBit(from: decoder))
    case "board": return .board(try BoardBit(from: decoder))
    case "chase": return .chase(try ChaseBit(from: decoder))
    case "tv": return .tv(try BigScreenBit(from: decoder))
    case "gears": return .gears(try GearsBit(from: decoder))
    default: return nil
    }
  }
}

/// A colour to choose, as itself. `custom` is one of their own: it’s only there while it’s on.
struct PaintsBit: Codable, Equatable {
  struct Item: Codable, Equatable, Identifiable {
    var id: String
    var label: String
    /// `#rrggbb`
    var ink: String
  }
  var label: String
  var on: String
  var items: [Item]
}

/// A ride or a race with others. How long there is until it is counted here, unless `big` says something in its place.
struct EventBit: Codable, Equatable {
  var name: String
  var lead: String
  /// ms
  var starts: Double
  var big: String?
  var unit: String?
  var when: String
  var says: String
  var faces: [Face]
  var heights: [Double]?
  /// What its heights are in.
  var high: String?
  var href: String?
  var acts: [Act]?
}

struct MeetsBit: Codable, Equatable {
  enum Pace: String, Codable { case easy, steady, hard }
  struct Row: Codable, Equatable, Identifiable {
    var id: String
    var day: String
    var time: String
    var title: String
    var detail: String
    var says: String
    var pace: Pace
    var href: String
    /// It’s the one this page is about.
    var on: Bool?
  }
  var title: String?
  var rows: [Row]
}

struct BoardBit: Codable, Equatable {
  struct Row: Codable, Equatable, Identifiable {
    enum Team: String, Codable { case blue, amber }
    var id: String
    var place: String?
    var name: String
    var face: Face?
    var end: String
    var detail: String?
    var me: Bool?
    var ink: Team?
  }
  var title: String?
  var rows: [Row]
  var note: String?
}

/// Times on one course. Whom they’re going after is the app’s to keep.
struct ChaseBit: Codable, Equatable {
  struct Figure: Codable, Equatable {
    var value: String
    var label: String
  }
  struct Rival: Codable, Equatable, Identifiable {
    var id: String
    var place: String?
    var name: String
    var face: Face?
    var end: String
    var detail: String?
    var me: Bool?
    /// Along the hills, 0 to 1.
    var far: Double
    var gap: Figure?
    var act: Act
  }
  var says: String
  var heights: [Double]?
  var high: String?
  var on: String
  var mine: Figure?
  var place: Figure?
  var rivals: [Rival]
}

struct BigScreenBit: Codable, Equatable {
  var over: String
  var big: String
  var title: String
  var text: String
  var act: Act?
}

struct GearsBit: Codable, Equatable {
  var value: String
  var label: String
  var easier: Act
  var harder: Act
}
