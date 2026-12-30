import Foundation

/// What the pages for jobs, what Ask remembers and what it checked are made of. The same in app/src/native/parts-trust.ts.
enum TrustMore: Equatable {
  case ticks(TrustTicks), rota(TrustRota), likes(TrustLikes), jot(TrustJot), asked(TrustAsked), chosen(TrustChosen), looked(TrustLooked)

  static func read(_ kind: String, from decoder: Decoder) throws -> TrustMore? {
    switch kind {
    case "ticks": return .ticks(try TrustTicks(from: decoder))
    case "rota": return .rota(try TrustRota(from: decoder))
    case "likes": return .likes(try TrustLikes(from: decoder))
    case "jot": return .jot(try TrustJot(from: decoder))
    case "asked": return .asked(try TrustAsked(from: decoder))
    case "chosen": return .chosen(try TrustChosen(from: decoder))
    case "looked": return .looked(try TrustLooked(from: decoder))
    default: return nil
    }
  }
}

/// Some words of a line: `on` where they’re the point of it.
struct TrustWord: Codable, Equatable {
  var t: String
  var on: Bool?
}

/// What waits for a yes, a line at a time. All of what each says is here, as nothing’s agreed to that hasn’t been read.
struct TrustTicks: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var title: String
    var detail: String?
    var glyph: String?
    var on: Bool
    var off: Bool?
  }
  struct Note: Codable, Equatable {
    var title: String
    var text: String
  }
  var title: String
  var says: String?
  /// All of it, by itself.
  var href: String?
  /// It has Ask’s orb.
  var orb: Bool?
  var heeds: [String]?
  var rows: [One]
  var note: Note?
  var foot: String?
  /// The main one first.
  var acts: [Act]
}

/// The days a job’s for, and its time.
struct TrustRota: Codable, Equatable {
  struct Day: Codable, Equatable, Identifiable {
    var id: String
    var short: String
    var label: String
    var on: Bool
  }
  var says: String
  var days: [Day]
  var at: String
  var press: String
  var off: Bool?
  var acts: [Act]?
}

/// What they’ve said they like, a line each.
struct TrustLikes: Codable, Equatable {
  struct Line: Codable, Equatable, Identifiable {
    var id: String
    var words: [TrustWord]
    var detail: String?
    /// It hasn’t been said, and this is how it stands.
    var none: String?
    var press: String?
    var away: Act?
    var off: Bool?
  }
  var title: String
  var rows: [Line]
  var foot: String?
}

/// Somewhere to say another.
struct TrustJot: Codable, Equatable {
  var hint: String
  var send: String
  /// Who’ll be able to read it: shown as it’s being written.
  var note: String
  var most: Int
  /// What couldn’t be kept, to be sent again.
  var text: String?
  var off: Bool?
}

/// What’s been suggested, and what saying yes to it does.
struct TrustAsked: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var words: [TrustWord]
    var says: String
    var heed: String?
    var told: String
    /// Where its words can be changed first.
    var href: String
    var acts: [Act]
  }
  var title: String
  var rows: [One]
}

/// Times that were chosen, and what there was first.
struct TrustChosen: Codable, Equatable {
  struct Mark: Codable, Equatable {
    /// 0 to 1 along.
    var at: Double
    var t: String
  }
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var glyph: String
    var title: String
    var now: String
    var more: String?
    var had: String?
    var from: Double?
    var to: Double?
    var marks: [Mark]?
  }
  var title: String?
  var rows: [One]
}

/// What was looked at, one after another.
struct TrustLooked: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var glyph: String
    var title: String
    /// What it couldn’t be looked at for.
    var not: String?
    var href: String?
  }
  var title: String
  var rows: [One]
}

enum TrustSums {
  /// The words as they’re read out.
  static func text(_ words: [TrustWord]) -> String { words.map(\.t).joined() }
  /// Which end of the two it’s nearer, held `x` further along than where it was: true for what there was first.
  static func isFirst(from: Double, to: Double, at: Double) -> Bool { abs(at - from) < abs(at - to) }
  /// Kept between the two ends.
  static func between(_ a: Double, _ b: Double, _ at: Double) -> Double { min(max(a, b), max(min(a, b), at)) }
}
