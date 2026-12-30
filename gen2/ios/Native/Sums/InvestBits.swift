import Foundation

/// What the pages for an investment and a company are made of. The same in app/src/native/parts-invest.ts.
enum InvestMore: Equatable {
  case stock(StockBit), mine(MineBit), sits(SitsBit), about(AboutBit)

  static func read(_ kind: String, from decoder: Decoder) throws -> InvestMore? {
    switch kind {
    case "stock": return .stock(try StockBit(from: decoder))
    case "mine": return .mine(try MineBit(from: decoder))
    case "sits": return .sits(try SitsBit(from: decoder))
    case "about": return .about(try AboutBit(from: decoder))
    default: return nil
    }
  }
}

/// The top of the page: its name, one large figure, and what its price has done.
struct StockBit: Codable, Equatable {
  struct Told: Codable, Equatable {
    enum Tone: String, Codable { case up, down }
    var text: String
    var tone: Tone?
  }
  struct Spot: Codable, Equatable {
    var at: String
    var value: String
    /// How far up it’s drawn, 0 to 1.
    var part: Double
  }
  /// Where they bought or sold, by which of the points.
  struct Mark: Codable, Equatable {
    var at: Int
    var text: String
    var sale: Bool?
  }
  struct Close: Codable, Equatable {
    var part: Double
    var text: String
  }
  struct Line: Codable, Equatable {
    var says: String
    var points: [Spot]
    var marks: [Mark]?
    var close: Close?
  }
  struct Span: Codable, Equatable, Identifiable {
    var id: String
    var label: String
  }
  struct Spans: Codable, Equatable {
    var on: String
    var items: [Span]
  }
  var name: String
  var letter: String
  /// Which of six colours.
  var ink: Int
  var detail: String?
  var big: String
  var beside: Told?
  var under: Told?
  /// Goes before when, as it’s slid: the figure’s then what one was, and not what all of them are worth.
  var each: String?
  var line: Line?
  var none: String?
  var waits: Bool?
  var spans: Spans?
  var more: String?
}

struct FigureBit: Codable, Equatable {
  var value: String
  var label: String
}

/// What’s theirs: two or three figures, each on a card.
struct MineBit: Codable, Equatable {
  var title: String?
  var items: [FigureBit]
  var says: String?
}

/// Between its lowest and its highest.
struct SitsBit: Codable, Equatable {
  struct Row: Codable, Equatable, Identifiable {
    var id: String
    var label: String?
    var low: String
    var high: String
    /// 0 to 1 along it, where there’s a price.
    var at: Double?
    var says: String
  }
  var title: String
  var rows: [Row]
}

struct AboutBit: Codable, Equatable {
  var title: String
  var name: String
  var code: String?
  var text: String?
  var items: [FigureBit]
}

/// What’s said of a point as a finger’s on it. Pure, and tested.
enum InvestSums {
  /// What’s been bought or sold there, or when it is. A mark’s as easy to find as a finger is wide: `near` points either side of it.
  static func said(_ line: StockBit.Line, at: Int, near: Int, each: String?) -> (text: String, isMark: Bool) {
    if let mark = mark(line, at: at, near: near) { return (mark.text, true) }
    guard line.points.indices.contains(at) else { return ("", false) }
    return ([each, line.points[at].at].compactMap { $0 }.joined(separator: ", "), false)
  }
  static func mark(_ line: StockBit.Line, at: Int, near: Int) -> StockBit.Mark? {
    (line.marks ?? []).filter { abs($0.at - at) <= near }.min { abs($0.at - at) < abs($1.at - at) }
  }
  /// How many points a finger’s half as wide as: `reach` points of the screen, along `width` of them.
  static func near(_ reach: Double, points: Int, width: Double) -> Int {
    guard points > 1, width > 0 else { return 0 }
    return Int((reach / width * Double(points - 1)).rounded(.down))
  }
}
