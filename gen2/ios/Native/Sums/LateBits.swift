import Foundation

/// What the pages for the rain map, about a chat and the first time are made of. The same in app/src/native/parts-late.ts.
enum LateMore: Equatable {
  case rain(RainBit), crowd(CrowdBit), quicks(QuicksBit), shared(SharedBit), first(FirstBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> LateMore? {
    switch kind {
    case "rain": return .rain(try RainBit(from: decoder))
    case "crowd": return .crowd(try CrowdBit(from: decoder))
    case "quicks": return .quicks(try QuicksBit(from: decoder))
    case "shared": return .shared(try SharedBit(from: decoder))
    case "first": return .first(try FirstBit(from: decoder))
    default: return nil
    }
  }
}

/// The rain over a map, a quarter of an hour at a time.
struct RainBit: Codable, Equatable {
  struct Step: Codable, Equatable {
    var time: String
    var says: String
    /// How much falls, 0 to 1.
    var high: Double
    /// Dry, light, steady or heavy.
    var how: Int
    var snow: Bool?
    /// Under its bar.
    var mark: String?
    /// The picture of the rain then, over all of the box.
    var pic: String?
  }
  struct Box: Codable, Equatable {
    var north: Double
    var south: Double
    var west: Double
    var east: Double
  }
  struct Place: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var lat: Double
    var lon: Double
    var href: String
  }
  struct Area: Codable, Equatable, Identifiable {
    enum Level: String, Codable { case yellow, amber, red }
    var id: String
    var level: Level
    /// Lat, lon, lat, lon.
    var ring: [Double]
  }
  struct Warn: Codable, Equatable {
    var id: String
    var level: Area.Level
    var label: String
  }
  var place: String
  var lat: Double
  var lon: Double
  var box: Box?
  var steps: [Step]
  /// Which way it’s going, in degrees from north.
  var blows: Double?
  var wait: Bool?
  var others: [Place]
  var areas: [Area]?
  var warn: Warn?
  var note: String?
  var again: Act?
}

/// Who’s in a chat, up to three of them large.
struct CrowdBit: Codable, Equatable {
  var faces: [Face]
}

struct QuicksBit: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var label: String
    var glyph: String
    var on: Bool?
    var off: Bool?
    var says: String?
    var href: String?
    /// It’s a menu of these.
    var acts: [Act]?
  }
  var items: [One]
}

struct SharedBit: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    /// Once it’s here.
    var pic: String?
    var film: Bool?
    var says: String
  }
  var title: String
  var pics: [One]
  var end: Act?
}

/// One step of the first time somebody’s here.
struct FirstBit: Codable, Equatable {
  struct Pill: Codable, Equatable, Identifiable {
    var id: String
    var label: String
    var on: Bool
    var glyph: String?
  }
  struct Way: Codable, Equatable, Identifiable {
    var id: String
    var title: String
    var detail: String?
    var glyph: String
    var done: Bool?
  }
  var big: String
  var says: String?
  var pills: [Pill]?
  var ways: [Way]?
  var steps: Int
  /// Which of them this is, from 0.
  var at: Int
  var next: Act
  var rest: Act?
}
