import Foundation

/// What the pages for connections, signing in, storage and the look are made of. The same in app/src/native/parts-tune.ts.
enum TuneMore: Equatable {
  case set(SetBit), room(RoomBit), looks(LooksBit), icons(IconsBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> TuneMore? {
    switch kind {
    case "set": return .set(try SetBit(from: decoder))
    case "room": return .room(try RoomBit(from: decoder))
    case "looks": return .looks(try LooksBit(from: decoder))
    case "icons": return .icons(try IconsBit(from: decoder))
    default: return nil
    }
  }
}

/// A colour by name. One this app hasn’t heard of is grey.
enum TuneHue: String, Codable {
  case blue, red, gold, slate, orange, violet, grey, steel, teal, indigo, amber, green

  init(from decoder: Decoder) throws {
    self = TuneHue(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .grey
  }
}

/// One of a few to choose from.
struct TuneChoice: Codable, Equatable, Identifiable {
  var id: String
  var label: String
}

/// A setting, or something that has one.
struct TuneRow: Codable, Equatable, Identifiable {
  /// With neither a letter nor a glyph it’s only a dot of its colour.
  struct Tile: Codable, Equatable {
    var hue: TuneHue
    var text: String?
    var glyph: String?
  }
  struct State: Codable, Equatable {
    enum Tone: String, Codable { case on, late, quiet }
    var text: String
    var tone: Tone
  }
  struct Pick: Codable, Equatable {
    var id: String
    var on: String
    var items: [TuneChoice]
    var off: Bool?
  }
  var id: String
  var title: String
  var detail: String?
  var tile: Tile?
  var state: State?
  var end: String?
  var act: Act?
  var href: String?
  var press: String?
  var off: Bool?
  var on: Bool?
  var pick: Pick?
  /// Whether it’s on, at its end.
  var turn: Flag?

  var opens: Bool { href != nil || press != nil }
  var isDot: Bool { tile.map { $0.text == nil && $0.glyph == nil } ?? false }
}

/// Rows on one card. What’s said is under it, and its last lines are something to add.
struct SetBit: Codable, Equatable {
  var title: String?
  var says: String?
  var rows: [TuneRow]
  var ends: [Act]?
}

/// How much room’s left, and what’s in the rest. Each part is 0 to 1 of all there is.
struct RoomBit: Codable, Equatable {
  struct Piece: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var value: String
    var hue: TuneHue
    var part: Double
  }
  var name: String
  var value: String
  var unit: String
  var says: String
  var items: [Piece]
}

struct LooksBit: Codable, Equatable {
  var label: String
  var on: String
  var items: [TuneChoice]
}

struct IconsBit: Codable, Equatable {
  var title: String
  var on: String
  var items: [TuneChoice]
}

/// Where each piece of the bar goes, 0 to 1 along it.
enum RoomSums {
  /// None so thin that it can’t be seen, as long as there’s room; all of them together never past the end.
  static func widths(_ parts: [Double], least: Double = 0.012) -> [Double] {
    let all = parts.map { max(least, min(1, max(0, $0))) }, sum = all.reduce(0, +)
    return sum > 1 ? all.map { $0 / sum } : all
  }
}
