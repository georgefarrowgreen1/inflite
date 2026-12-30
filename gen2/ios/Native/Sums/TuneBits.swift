import Foundation

/// What the pages for connections, signing in, storage and the look are made of. The same in app/src/native/parts-tune.ts.
enum TuneMore: Equatable {
  case tune(TuneBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> TuneMore? {
    switch kind {
    case "tune": return .tune(try TuneBit(from: decoder))
    default: return nil
    }
  }
}

struct TuneBit: Codable, Equatable {
  var says: String
}
