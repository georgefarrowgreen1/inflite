import Foundation

/// What the pages for jobs, what Ask remembers and what it checked are made of. The same in app/src/native/parts-trust.ts.
enum TrustMore: Equatable {
  case trust(TrustBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> TrustMore? {
    switch kind {
    case "trust": return .trust(try TrustBit(from: decoder))
    default: return nil
    }
  }
}

struct TrustBit: Codable, Equatable {
  var says: String
}
