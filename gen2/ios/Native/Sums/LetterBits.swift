import Foundation

/// What the pages for writing an email and adding something are made of. The same in app/src/native/parts-letter.ts.
enum LetterMore: Equatable {
  case letter(LetterBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> LetterMore? {
    switch kind {
    case "letter": return .letter(try LetterBit(from: decoder))
    default: return nil
    }
  }
}

struct LetterBit: Codable, Equatable {
  var says: String
}
