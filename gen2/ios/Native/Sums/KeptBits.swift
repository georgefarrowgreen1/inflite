import Foundation

/// What the pages for finding things, a file, a space and the bin are made of. The same in app/src/native/parts-kept.ts.
enum KeptMore: Equatable {
  case kept(KeptBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> KeptMore? {
    switch kind {
    case "kept": return .kept(try KeptBit(from: decoder))
    default: return nil
    }
  }
}

struct KeptBit: Codable, Equatable {
  var says: String
}
