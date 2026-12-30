import Foundation

/// What the pages for Astra’s garage, events, times and second screen are made of. The same in app/src/native/parts-studio.ts.
enum StudioMore: Equatable {
  case studio(StudioBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> StudioMore? {
    switch kind {
    case "studio": return .studio(try StudioBit(from: decoder))
    default: return nil
    }
  }
}

struct StudioBit: Codable, Equatable {
  var says: String
}
