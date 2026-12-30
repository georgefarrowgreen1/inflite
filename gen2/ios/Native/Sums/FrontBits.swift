import Foundation

/// What Fitness begins with is made of. The same as app/src/native/parts-front.ts.
enum FrontMore: Equatable {
  case land(FrontLand), outs(FrontOuts), next(FrontNext), balance(FrontBalance), seven(FrontSeven), vitals(FrontVitals), doors(FrontDoors)

  static func read(_ kind: String, from decoder: Decoder) throws -> FrontMore? {
    switch kind {
    case "land": return .land(try FrontLand(from: decoder))
    case "outs": return .outs(try FrontOuts(from: decoder))
    case "next": return .next(try FrontNext(from: decoder))
    case "balance": return .balance(try FrontBalance(from: decoder))
    case "seven": return .seven(try FrontSeven(from: decoder))
    case "vitals": return .vitals(try FrontVitals(from: decoder))
    case "doors": return .doors(try FrontDoors(from: decoder))
    default: return nil
    }
  }
}

/// Today’s one answer, over the last weeks as a range of hills: a day to a place, oldest first and today last.
struct FrontLand: Decodable, Equatable {
  enum Mood: String, Decodable { case spent, done, fresh, rest, race }
  struct Day: Decodable, Equatable {
    var label: String
    var value: String
    /// How high it is, and how much was done that day, each 0 to 1.
    var part: Double
    var light: Double
  }
  var mood: Mood
  var title: String
  var says: String?
  var about: String
  var href: String
  var days: [Day]
}

/// What they’ve done, each as the shape it made.
struct FrontOuts: Decodable, Equatable {
  struct One: Decodable, Equatable, Identifiable {
    let one: OutingsBit.One
    let time: String
    let detail: String
    var id: String { one.id }

    private enum Key: String, CodingKey { case time, detail }
    init(from decoder: Decoder) throws {
      one = try OutingsBit.One(from: decoder)
      let its = try decoder.container(keyedBy: Key.self)
      time = try its.decode(String.self, forKey: .time)
      detail = try its.decode(String.self, forKey: .detail)
    }
  }
  var title: String?
  var end: Act?
  /// Today’s.
  var big: Bool?
  var items: [One]
}

/// The one thing that’s next. `over` says when, where it isn’t today.
struct FrontNext: Decodable, Equatable {
  var over: String?
  var title: String
  var says: String?
  var time: String
  var href: String?
  var bits: [PlanPiece]
  var acts: [Act]?
}

/// How fit they are against how tired. `at` is where they are between fresh and too much, 0 to 1.
struct FrontBalance: Decodable, Equatable {
  struct Figure: Decodable, Equatable {
    var value: String
    var label: String
  }
  struct Day: Decodable, Equatable {
    var label: String
    var value: String
    var a: Double
    var b: Double
  }
  var title: String
  var about: String
  var a: Figure
  var b: Figure
  var days: [Day]
  var ends: [String]
  var at: Double
  var marks: [String]
  var href: String
}

/// Their week, each day as the shape of what’s on it.
struct FrontSeven: Decodable, Equatable {
  enum State: String, Decodable { case done, missed, ahead, none }
  struct Day: Decodable, Equatable {
    var short: String
    var name: String
    var says: String
    var href: String
    var bits: [PlanPiece]
    var `is`: State
    var today: Bool?
  }
  var title: String
  var end: String?
  var href: String
  var days: [Day]
}

/// How their body is, each beside what’s usual for them.
struct FrontVitals: Decodable, Equatable {
  struct One: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var glyph: String
    var value: String
    var unit: String?
    var says: String
    var href: String
    var at: Double?
    var low: Double?
    var high: Double?
    var off: Bool?
  }
  var title: String
  var end: String
  var items: [One]
}

/// Everywhere else in Fitness, each as a small picture.
struct FrontDoors: Decodable, Equatable {
  struct Door: Decodable, Equatable, Identifiable {
    var id: String
    /// One this app doesn’t know is still a door, with nothing drawn on it.
    var art: String
    var title: String
    var says: String?
    var href: String
    var shape: [Double]?
    var bars: [Double]?
    var faces: [Face]?
  }
  var title: String
  var items: [Door]
}

/// Where things are on the pictures of it, worked out by itself so that it can be tested.
enum FrontSums {
  struct Spot: Equatable {
    var x: Double
    var y: Double
  }

  /// Where a line that bends at each of these passes nearest to one of them. It begins and ends on the first and the last.
  static func on(_ all: [Double], _ i: Int) -> Double {
    guard all.indices.contains(i) else { return 0 }
    guard i > 0, i < all.count - 1 else { return all[i] }
    return (all[i - 1] + 6 * all[i] + all[i + 1]) / 8
  }

  /// A figure said among words: the first is 0.
  static func numbers(_ says: String, _ at: Int) -> String? {
    let all = says.split { !$0.isNumber }
    return all.indices.contains(at) ? String(all[at]) : nil
  }

  /// The day under a finger, where the first is at `from` and the last at `to`.
  static func day(_ x: Double, from: Double, to: Double, count: Int) -> Int? {
    guard count > 1, to > from, x.isFinite else { return nil }
    return min(count - 1, max(0, Int(((x - from) / (to - from) * Double(count - 1)).rounded())))
  }

  /// How tall a day of the week stands beside the longest one: so that an hour can be told from three, and twenty minutes can still be seen.
  static func tall(_ minutes: Double, most: Double) -> Double {
    guard minutes > 0, most > 0 else { return 0 }
    return 0.34 + 0.66 * min(1, minutes / most).squareRoot()
  }

  /// Two lines, spread over the height there is for them, with a little under the lowest.
  static func spread(_ days: [FrontBalance.Day]) -> (a: [Double], b: [Double]) {
    let all = days.flatMap { [$0.a, $0.b] }
    guard let low = all.min(), let high = all.max() else { return ([], []) }
    let foot = max(0, low - 0.14), wide = max(0.1, high - foot)
    return (days.map { ($0.a - foot) / wide }, days.map { ($0.b - foot) / wide })
  }
}
