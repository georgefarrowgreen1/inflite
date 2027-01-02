import Foundation

/// The parts of Money’s own pages, from `can.native` 14, the same as app/src/native/parts-purse.ts. Every amount is in words already, and every place a finger can land on is here with what it says.
enum PurseMore: Equatable {
  case top(PurseTopPart), months(PurseMonthsPart), went(PurseWentPart), bill(PurseBillPart)

  static func read(_ kind: String, from decoder: Decoder) throws -> PurseMore? {
    switch kind {
    case "purseTop": return .top(try PurseTopPart(from: decoder))
    case "purseMonths": return .months(try PurseMonthsPart(from: decoder).sound(decoder))
    case "purseWent": return .went(try PurseWentPart(from: decoder))
    case "purseBill": return .bill(try PurseBillPart(from: decoder).sound(decoder))
    default: return nil
    }
  }
}

extension Paper {
  /// A sheet that’s one bill, subscription, payment or account: its name has a face beside it, and its day under it.
  var purseBill: PurseBillPart? {
    for part in parts { if case .purse(.bill(let its)) = part.what { return its } }
    return nil
  }
}

private func wrong(_ decoder: Decoder, _ says: String) -> DecodingError { .dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: says)) }

struct PurseTopPart: Decodable, Equatable {
  struct Side: Decodable, Equatable, Identifiable {
    var id: String
    var value: String
    var label: String
  }
  var before: String?
  var value: String
  var unit: String?
  var text: String?
  var side: [Side]?

  /// All of it, for whoever’s listening.
  var said: String {
    var first = [before, value, unit].compactMap { $0 }.joined(separator: " ")
    if let text { first += ", \(text)" }
    return first
  }
}

// MARK: - In and out

struct PurseMonthsPart: Decodable, Equatable {
  struct Stop: Decodable, Equatable, Identifiable {
    var id: String
    var foot: String
    var `in`: Double
    var out: Double
    var value: String
    var unit: String
    var when: String
    var ins: String
    var outs: String
    var title: String
    var text: String?
    var said: String
  }
  struct Way: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var stop: String
  }
  var name: String
  var stops: [Stop]
  var rest: String
  var rows: [Way]?

  /// Where the glass is when nothing’s asked.
  var home: Int { stops.firstIndex { $0.id == rest } ?? max(0, stops.count - 1) }
  func index(_ id: String) -> Int? { stops.firstIndex { $0.id == id } }
  /// The few that take the most room, so that nothing under the words moves with a finger.
  var longest: [Stop] { Array(stops.sorted { $0.title.count + ($0.text ?? "").count > $1.title.count + ($1.text ?? "").count }.prefix(3)) }

  func sound(_ decoder: Decoder) throws -> PurseMonthsPart {
    guard !stops.isEmpty else { throw wrong(decoder, "there’s a month") }
    return self
  }
}

// MARK: - What it went on

struct PurseWentPart: Decodable, Equatable {
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var value: String
    var part: Double
    var ink: Double?
    var href: String?
  }
  var title: String
  var items: [Item]
}

// MARK: - A bill

struct PurseBillPart: Decodable, Equatable {
  struct Split: Decodable, Equatable {
    struct Person: Decodable, Equatable, Identifiable {
      var id: String
      var name: String
      var pic: String?
      var value: String
      var part: Double
    }
    struct Stop: Decodable, Equatable, Identifiable {
      var id: String
      var part: Double
      var values: [String]
      var said: String
      var even: Bool?
    }
    struct Hand: Decodable, Equatable {
      var press: String
      var rest: String
      var stops: [Stop]

      var home: Int { stops.firstIndex { $0.id == rest } ?? 0 }
    }
    var name: String
    var people: [Person]
    var bad: String?
    var hand: Hand?
    var change: Act?
  }
  var face: Face
  var text: String
  var late: Bool?
  var value: String
  var unit: String?
  var split: Split?

  func sound(_ decoder: Decoder) throws -> PurseBillPart {
    guard let split else { return self }
    guard split.people.count > 1 else { throw wrong(decoder, "it’s between two or more") }
    if let hand = split.hand { guard split.people.count == 2, hand.stops.count > 1, hand.stops.allSatisfy({ $0.values.count == 2 }) else { throw wrong(decoder, "a line is between two") } }
    return self
  }
}

// MARK: - Where things are

/// Where each bar stands and how wide it is, and where a finger on a split’s line has got to. In points, by itself so that it can be tested.
enum PurseSpots {
  struct Pair: Equatable {
    /// The middle of both.
    var x: Double
    var wide: Double
    var slim: Double
    var inTall: Double
    var outTall: Double
    /// What a part of them is rounded by.
    var round: Double
  }
  /// Twins on one line: what came in is the wide one, and what went out stands in front of it. None that’s anything at all is too short to be seen.
  static func pair(_ n: Int, of count: Int, in part: Double, out: Double, wide: Double, tall: Double) -> Pair {
    let slot = count > 0 ? wide / Double(count) : wide, green = min(44, slot * 0.72)
    func high(_ of: Double) -> Double { of <= 0 ? 0 : max(5, min(1, of) * tall) }
    return Pair(x: slot * (Double(n) + 0.5), wide: green, slim: green * 24 / 44, inTall: high(part), outTall: high(out), round: min(12, green * 0.28))
  }
  /// How wide the glass over one is: no wider than there’s room for, and never so thin that it’s lost.
  static func glass(_ count: Int, wide: Double) -> Double { min(64, max(20, count > 0 ? wide / Double(count) : wide)) }

  /// The place nearest a finger. Even holds on a little, so that it’s easy to find again.
  static func nearest(_ part: Double, _ stops: [PurseBillPart.Split.Stop]) -> Int? {
    guard part.isFinite, !stops.isEmpty else { return nil }
    if let even = stops.firstIndex(where: { $0.even == true }), abs(stops[even].part - part) < 0.03 { return even }
    return stops.indices.min { abs(stops[$0].part - part) < abs(stops[$1].part - part) }
  }
  /// Where the line between two is drawn: as it is, but never so near an end that there’s nothing left to take hold of.
  static func line(_ part: Double, wide: Double) -> Double { min(max(0, wide - 22), max(min(22, wide), part * wide)) }
  /// How wide each of several is, with a gap between, none so thin that it isn’t there.
  static func widths(_ parts: [Double], wide: Double, gap: Double) -> [Double] {
    let room = max(0, wide - gap * Double(max(0, parts.count - 1))), least = min(8, room / Double(max(1, parts.count)))
    let over = parts.map { max(0, $0) }, all = over.reduce(0, +)
    guard all > 0 else { return parts.map { _ in room / Double(max(1, parts.count)) } }
    let first = over.map { max(least, $0 / all * room) }, sum = first.reduce(0, +), spare = first.reduce(0) { $0 + max(0, $1 - least) }
    guard sum > room, spare > 0 else { return first }
    return first.map { $0 - max(0, $0 - least) / spare * (sum - room) }
  }
}
