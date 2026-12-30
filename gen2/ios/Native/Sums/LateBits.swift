import Foundation

/// What the pages for the rain map, about a chat and the first time are made of. The same in app/src/native/parts-late.ts.
enum LateMore: Equatable {
  case late(LateBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> LateMore? {
    switch kind {
    case "late": return .late(try LateBit(from: decoder))
    default: return nil
    }
  }
}

struct LateBit: Codable, Equatable {
  var says: String
}
