import Foundation

/// The weather a day at a time, as the page says it: the days side by side, and the hours of the one that’s picked.
struct SkyPart: Codable, Equatable {
  struct Day: Codable, Equatable, Identifiable {
    var day: String
    var short: String
    var says: String
    var glyph: String
    var chance: String?
    var low: String
    var high: String
    /// How far up all the days there are its coldest and its warmest come, and how warm those are to anyone, each 0 to 1.
    var from: Double
    var to: Double
    var cool: Double
    var warm: Double
    var id: String { day }
  }
  struct Hour: Codable, Equatable {
    struct Says: Codable, Equatable {
      var temp: String
      var rain: String
      var wind: String
    }
    var at: Double
    var time: String
    var temp: String
    var word: String
    var t: Double
    var warm: Double
    var r: Double
    var w: Double
    var g: Double?
    var says: Says
  }
  /// Where it’s for, when it isn’t home.
  var `where`: String?
  var big: String
  var word: String
  var line: String?
  var on: String
  var days: [Day]
  var name: String
  var hours: [Hour]?
  var waiting: Bool?
  var none: String?
  /// Where it’s looked at first.
  var at: Double?
  var nights: [[Double]]?
}

/// What’s worth a picture of its own about that day.
struct DialsPart: Codable, Equatable { var items: [Dial] }

struct Dial: Codable, Equatable, Identifiable {
  enum Kind: String { case wear, wind, sun, scale, moon, gauge, words, tide, range, map }
  struct Tide: Codable, Equatable {
    var at: Double
    var time: String
    var high: Bool
  }
  struct More: Codable, Equatable {
    struct Hour: Codable, Equatable {
      var time: String
      var value: String
      var part: Double
      var more: Double?
    }
    struct Mark: Codable, Equatable {
      var label: String
      var part: Double
      init(label: String, part: Double) { (self.label, self.part) = (label, part) }
      init(from decoder: Decoder) throws {
        var c = try decoder.unkeyedContainer()
        label = try c.decode(String.self)
        part = try c.decode(Double.self)
      }
      func encode(to encoder: Encoder) throws {
        var c = encoder.unkeyedContainer()
        try c.encode(label)
        try c.encode(part)
      }
    }
    struct Day: Codable, Equatable {
      var short: String
      var value: String
      /// Where it blows to, in degrees.
      var turn: Double?
    }
    var value: String
    var unit: String?
    var says: String
    var hours: [Hour]?
    var marks: [Mark]?
    var days: [Day]?
  }
  var id: String
  var title: String
  var detail: String?
  var says: String
  var more: More?
  var href: String?
  var d: String
  var value: String?
  var unit: String?
  var glyph: String?
  var wears: String?
  var wet: Bool?
  var from: Double?
  var to: Double?
  var at: Double?
  var part: Double?
  var age: Double?
  var up: String?
  var down: String?
  var now: Double?
  var tides: [Tide]?
  var note: String?
  var low: String?
  var high: String?
  var usual: String?
  var its: String?
  var spot: [Double]?

  /// (one from a newer page is its words)
  var kind: Kind { Kind(rawValue: d) ?? .words }
  var isWide: Bool { [.wear, .tide, .range, .map].contains(kind) }
}

/// Their places, each with its own weather.
struct LakesPart: Codable, Equatable {
  struct Item: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var temp: String?
    var word: String?
    var href: String
    var scene: Scene?
    var left: Act?
  }
  var title: String?
  var items: [Item]
}

/// Where things are on the day’s line. Pure, and tested.
struct RibbonSums: Equatable {
  /// The hours there are, along it.
  let hours: [Double]
  let width: Double
  /// Clear at both ends, for the thumb.
  static let side = 18.0

  var first: Double { hours.first ?? 0 }
  var last: Double { hours.last ?? 24 }
  private var span: Double { max(0.001, last - first) }

  func x(_ at: Double) -> Double { Self.side + min(1, max(0, (at - first) / span)) * max(0, width - 2 * Self.side) }
  /// The time under a finger, to five minutes.
  func at(_ x: Double) -> Double {
    let far = width > 2 * Self.side ? min(1, max(0, (x - Self.side) / (width - 2 * Self.side))) : 0
    return ((first + far * span) * 12).rounded() / 12
  }
  /// The one nearest a time.
  func near(_ at: Double) -> Int { hours.indices.min { abs(hours[$0] - at) < abs(hours[$1] - at) } ?? 0 }
  /// How high it is at a time, between the hours there are.
  func height(_ of: [Double], _ at: Double) -> Double {
    guard of.count == hours.count, let to = hours.firstIndex(where: { $0 >= at }) else { return of.last ?? 0 }
    guard to > 0 else { return of[0] }
    let a = hours[to - 1], b = hours[to]
    return of[to - 1] + (of[to] - of[to - 1]) * (b > a ? (at - a) / (b - a) : 1)
  }
  /// The hours that are written under it.
  var marks: [Double] { hours.filter { $0.truncatingRemainder(dividingBy: 6) == 0 } }
}

enum SkySums {
  /// Two to a row, and a wide one by itself. One that’s left over goes up beside the next there is, or has the row to itself.
  static func rows(_ all: [Dial]) -> [[Dial]] {
    var out: [[Dial]] = [], single: Int?
    for one in all {
      if one.isWide { out.append([one]) } else if let at = single {
        out[at].append(one)
        single = nil
      } else {
        out.append([one])
        single = out.count - 1
      }
    }
    return out
  }

  /// How high the sea is at a time, 0 to 1, between one tide and the next.
  static func sea(_ tides: [Dial.Tide], _ at: Double) -> Double {
    let all = tides.sorted { $0.at < $1.at }
    guard let first = all.first, let last = all.last else { return 0.5 }
    // (before the first there is and after the last, it’s as it is between any two)
    var a = all.last { $0.at <= at } ?? Dial.Tide(at: first.at - 6.21, time: "", high: !first.high)
    var b = all.first { $0.at > at } ?? Dial.Tide(at: last.at + 6.21, time: "", high: !last.high)
    if at < first.at { while at < a.at { (a, b) = (Dial.Tide(at: a.at - 6.21, time: "", high: !a.high), a) } }
    if at >= last.at { while at >= b.at { (a, b) = (b, Dial.Tide(at: b.at + 6.21, time: "", high: !b.high)) } }
    let far = (at - a.at) / max(0.01, b.at - a.at), from = a.high ? 1.0 : 0, to = b.high ? 1.0 : 0
    return from + (to - from) * (1 - cos(far * Double.pi)) / 2
  }

  /// How high the sun is at an hour, for a drawing: nothing at sunrise and sunset, and one at its highest.
  static func sun(_ at: Double, up: Double, down: Double) -> Double {
    let half = max(0.5, (down - up) / 2), noon = (up + down) / 2, far = (at - noon) / 24 * 2 * Double.pi, edge = half / 24 * 2 * Double.pi
    let low = cos(edge)
    return low > 0.999 ? 0 : (cos(far) - low) / (1 - low)
  }

  /// The colour of how warm it is: red, green and blue. Nothing of it’s -5°, and all of it 30°.
  static func heat(_ warm: Double) -> (Double, Double, Double) {
    let stops: [(Double, (Double, Double, Double))] = [
      (0.086, (122, 190, 235)), (0.229, (140, 214, 196)), (0.314, (247, 220, 110)), (0.429, (248, 160, 76)), (0.6, (238, 98, 92)), (0.86, (206, 60, 92)),
    ]
    guard warm > stops[0].0 else { return (122 / 255, 190 / 255, 235 / 255) }
    for (a, b) in zip(stops, stops.dropFirst()) where warm <= b.0 {
      let k = (warm - a.0) / (b.0 - a.0)
      return ((a.1.0 + (b.1.0 - a.1.0) * k) / 255, (a.1.1 + (b.1.1 - a.1.1) * k) / 255, (a.1.2 + (b.1.2 - a.1.2) * k) / 255)
    }
    return (206 / 255, 60 / 255, 92 / 255)
  }
}
