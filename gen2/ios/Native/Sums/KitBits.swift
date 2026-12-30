import Foundation

/// What the pages for races, bikes and shoes, and friends are made of. The same in app/src/native/parts-kit.ts.
enum KitMore: Equatable {
  case gear(GearBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> KitMore? {
    switch kind {
    case "gear": return .gear(try GearBit(from: decoder))
    default: return nil
    }
  }
}

struct GearBit: Codable, Equatable {
  var says: String
}
