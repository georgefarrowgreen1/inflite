import Foundation

/// Which pictures of the rain show at a time between two of them, and how the time goes on by itself.
enum RainSums {
  /// The picture either side of `at`, and how much there is of each. Where some never came, the nearest that did.
  struct Two: Equatable {
    var a: Int
    var b: Int
    var ofA: Double
    var ofB: Double
  }

  static func two(_ at: Double, has: [Bool]) -> Two? {
    guard !has.isEmpty else { return nil }
    let at = min(Double(has.count - 1), max(0, at)), low = Int(at), before = has[...low].lastIndex(of: true), after = low + 1 < has.count ? has[(low + 1)...].firstIndex(of: true) : nil
    guard let a = before ?? after else { return nil }
    guard let before, let after, after == before + 1 else { return Two(a: a, b: a, ofA: 1, ofB: 0) }
    let s = at - Double(before)
    // (one over the other lets some of the map through both: a little more of each half way, and it’s as strong all the way across)
    return s <= 0 ? Two(a: a, b: a, ofA: 1, ofB: 0) : Two(a: before, b: after, ofA: pow(1 - s, 0.63), ofB: pow(s, 0.63))
  }

  /// Quarters of an hour in a second, and how long it stays at the end before it begins again.
  static let speed = 3.0, rest = 1.4

  /// Where the time is after `dt` more. `held` is how long it’s been at the end.
  static func step(_ at: Double, held: Double, dt: Double, many: Int) -> (at: Double, held: Double) {
    let end = Double(max(0, many - 1))
    if at >= end { return held + dt >= rest ? (0, 0) : (end, held + dt) }
    return (min(end, at + dt * speed), 0)
  }

  /// The time under a finger: `x` along a row this wide, of so many bars.
  static func at(_ x: Double, wide: Double, many: Int) -> Double {
    guard wide > 0, many > 1 else { return 0 }
    let each = wide / Double(many)
    return min(Double(many - 1), max(0, (x - each / 2) / each))
  }
  /// And where that time is along it.
  static func x(_ at: Double, wide: Double, many: Int) -> Double {
    guard many > 0 else { return 0 }
    return wide / Double(many) * (at + 0.5)
  }
}
