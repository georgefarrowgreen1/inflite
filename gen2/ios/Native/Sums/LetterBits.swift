import Foundation

/// What the pages for writing an email and adding something are made of. The same in app/src/native/parts-letter.ts.
enum LetterMore: Equatable {
  case adding(LetterAdding)

  static func read(_ kind: String, from decoder: Decoder) throws -> LetterMore? {
    switch kind {
    case "adding": return .adding(try LetterAdding(from: decoder))
    default: return nil
    }
  }
}

/// Adding something: it’s said in a line, what was understood is a card under it, and the sorts of thing there are.
struct LetterAdding: Codable, Equatable {
  struct Say: Codable, Equatable {
    var id: String
    var label: String
    var value: String
    var holds: String
    var most: Int?
    /// The words that were understood: from, and up to, where in it.
    var marks: [[Int]]
  }
  struct Leaf: Codable, Equatable {
    var week: String
    var day: String
    var month: String
  }
  struct Foot: Codable, Equatable {
    var glyph: String
    var text: String
    /// It runs into something.
    var bad: Bool?
  }
  struct Card: Codable, Equatable {
    var title: String
    var glyph: String
    var leaf: Leaf?
    var when: String?
    var more: String?
    var who: [Face]
    var foot: Foot?
    /// Times near it that are free.
    var moves: [Act]
    /// All there is to say about it.
    var press: String
  }
  struct Kind: Codable, Equatable, Identifiable {
    var press: String
    var label: String
    var glyph: String
    var value: String?
    var on: Bool?
    var id: String { label }
  }
  var say: Say
  var card: Card?
  var kinds: [Kind]
  var more: [Kind]
  var main: Act
}

extension Paper {
  /// The sheet something’s added by, where the web page has set it out for this app.
  var adding: (id: String, its: LetterAdding)? {
    for part in parts { if case .letter(.adding(let its)) = part.what { return (part.id, its) } }
    return nil
  }
}
