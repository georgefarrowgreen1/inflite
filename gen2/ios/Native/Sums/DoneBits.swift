import Foundation

/// What the pages for what they’ve done, how it’s going and their numbers are made of. The same in app/src/native/parts-done.ts.
enum DoneMore: Equatable {
  case outings(OutingsBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> DoneMore? {
    switch kind {
    case "outings": return .outings(try OutingsBit(from: decoder))
    default: return nil
    }
  }
}

struct OutingsBit: Codable, Equatable {
  var says: String
}
