import Foundation

/// What the pages for an investment and a company are made of. The same in app/src/native/parts-invest.ts.
enum InvestMore: Equatable {
  case invest(InvestBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> InvestMore? {
    switch kind {
    case "invest": return .invest(try InvestBit(from: decoder))
    default: return nil
    }
  }
}

struct InvestBit: Codable, Equatable {
  var says: String
}
