import Foundation

/// The parts of a day’s weather, a warning, what’s waiting for a yes and the like, from `can.native` 14, the same as app/src/native/parts-near.ts. Every place a finger can land on is here already, with its words.
enum NearMore: Equatable {
  case day(NearDayPart), warn(NearWarnPart), yes(NearYesPart)

  static func read(_ kind: String, from decoder: Decoder) throws -> NearMore? {
    switch kind {
    case "nearDay": return .day(try NearDayPart(from: decoder))
    case "nearWarn": return .warn(try NearWarnPart(from: decoder))
    case "nearYes": return .yes(try NearYesPart(from: decoder))
    default: return nil
    }
  }
}

extension Paper {
  var nearDay: NearDayPart? {
    for part in parts { if case .near(.day(let its)) = part.what { return its } }
    return nil
  }
  var nearWarn: NearWarnPart? {
    for part in parts { if case .near(.warn(let its)) = part.what { return its } }
    return nil
  }
  /// It’s over the lake as it’ll be then, which is as bright as it is: so its words are white, as the weather’s own page has them.
  var isOverSky: Bool { isSky || look == .full && nearDay != nil }
}

// MARK: - A day

struct NearDayPart: Decodable, Equatable {
  struct Turn: Decodable, Equatable {
    var label: String
    var text: String
    var before: Act?
    var after: Act?
  }
  struct Says: Decodable, Equatable {
    var temp: String
    var rain: String
    var wind: String
  }
  struct Stop: Decodable, Equatable {
    var at: Double
    var time: String
    var t: Double
    var r: Double
    var w: Double
    var warm: Double
    var says: Says
  }
  struct Fact: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var value: String
    var text: String?
  }
  struct Sun: Decodable, Equatable {
    var up: Double
    var down: Double
    var now: Double?
    var upSays: String
    var downSays: String
    var text: String
  }
  var turn: Turn
  var high: String
  var low: String
  var title: String
  var text: String?
  var stops: [Stop]
  var rest: Int
  var lake: Double
  var wait: Bool?
  var none: String?
  var again: Act?
  var facts: [Fact]
  var sun: Sun?

  var home: Int { min(max(0, stops.count - 1), max(0, rest)) }
}

// MARK: - A warning

struct NearWarnPart: Decodable, Equatable {
  struct Where: Decodable, Equatable {
    var areas: [RainBit.Area]
    var lat: Double
    var lon: Double
    var place: String
    var href: String
  }
  struct Tick: Decodable, Equatable {
    var at: Double
    var label: String
  }
  struct Stop: Decodable, Equatable {
    var at: Double
    var says: String
  }
  struct Bar: Decodable, Equatable {
    var from: Double
    var to: Double
    var ticks: [Tick]
    var stops: [Stop]
    var rest: Int
  }
  var level: RainBit.Area.Level
  var tag: String
  var day: String
  var when: String
  var map: Where?
  var bar: Bar
  var title: String
  var by: String?
  var text: [String]
}

// MARK: - What’s waiting for a yes

struct NearYesPart: Decodable, Equatable {
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var on: Bool
    var off: Bool?
    var title: String
    var lines: [String]
    var under: String?
    var bad: String?
    /// Where it is in its day and where it’d be, from 0 to 1.
    var was: [Double]?
    var will: [Double]?
    var glyph: String?
  }
  struct Block: Decodable, Equatable, Identifiable {
    enum As: String, Decodable { case was, will, there }
    var id: String
    var from: Double
    var to: Double
    var title: String
    var time: String
    var `as`: As
  }
  struct Day: Decodable, Equatable {
    var title: String
    var says: String
    var ticks: [Tick]
    var blocks: [Block]
  }
  struct Tick: Decodable, Equatable {
    var at: Double
    var label: String
  }
  var items: [Item]
  var day: Day?
}

// MARK: - Sums

/// Where things are on these pages’ own pictures, worked out by itself so that it can be tested.
enum NearSums {
  /// The stop that’s nearest to a place across, where each is 0 to 1 of the width.
  static func near(_ part: Double, _ ats: [Double]) -> Int? { ats.indices.min { abs(ats[$0] - part) < abs(ats[$1] - part) } }
  /// How far across a finger is, 0 to 1.
  static func part(_ x: Double, of wide: Double) -> Double { wide > 0 && x.isFinite ? min(1, max(0, x / wide)) : 0 }
  /// Where something’s left edge goes so that its middle’s over a place and all of it’s in the room there is.
  static func left(_ wide: Double, over x: Double, in room: Double, side: Double) -> Double { max(side, min(x - wide / 2, room - side - wide)) }
  /// Which labels along the foot there’s room for: the first and the last always, and of those between, each that’s clear of the one before it and of the last.
  static func clear(_ words: [(at: Double, wide: Double)], in room: Double, gap: Double = 10) -> [Int] {
    guard let last = words.indices.last, last > 0 else { return Array(words.indices) }
    func edges(_ n: Int) -> (Double, Double) {
      let left = left(words[n].wide, over: words[n].at * room, in: room, side: 0)
      return (left, left + words[n].wide)
    }
    var out = [0], end = edges(0).1
    let close = edges(last).0
    for n in words.indices.dropFirst().dropLast() {
      let its = edges(n)
      if its.0 >= end + gap, its.1 + gap <= close {
        out.append(n)
        end = its.1
      }
    }
    if close >= edges(0).1 + gap { out.append(last) }
    return out
  }
  /// Where the sun is on its arc: across 0 to 1 as the day goes, and up 0 to 1.
  static func sun(_ part: Double) -> (x: Double, y: Double) {
    let at = min(1, max(0, part))
    return (at, sin(at * .pi))
  }
  /// How much of its day the sun’s done. Nil: it isn’t today’s.
  static func done(up: Double, down: Double, now: Double?) -> Double? {
    guard let now, down > up else { return nil }
    return min(1, max(0, (now - up) / (down - up)))
  }
  /// How many things are on at once at most, and which line each is on: two that are on together are one over the other.
  static func lanes(_ all: [(from: Double, to: Double)]) -> (of: [Int], count: Int) {
    var ends: [Double] = [], out = Array(repeating: 0, count: all.count)
    for n in all.indices.sorted(by: { all[$0].from < all[$1].from }) {
      let lane = ends.firstIndex { $0 <= all[n].from + 0.0005 } ?? ends.count
      if lane == ends.count { ends.append(all[n].to) } else { ends[lane] = all[n].to }
      out[n] = lane
    }
    return (out, max(1, ends.count))
  }
  /// What’s on at a place along a day, or what’s nearest to it.
  static func at(_ part: Double, _ all: [(from: Double, to: Double)]) -> Int? {
    func far(_ n: Int) -> Double { max(0, all[n].from - part, part - all[n].to) }
    return all.indices.min { far($0) < far($1) }
  }
}
