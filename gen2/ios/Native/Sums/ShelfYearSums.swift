import Foundation

/// The year as bars, over and under one line: as tall as each month kept, or hanging as far as it went under. Pure, and tested.
struct ShelfYearSums: Equatable {
  /// -1 to 1. Nil: nothing’s known of it.
  let parts: [Double?]
  let wide: Double
  let tall: Double

  /// What’s clear over the tallest and under the lowest, for the glass; and the least there ever is of a bar.
  static let clear = 13.0, least = 2.0
  /// How large the dot is where there’s nothing known.
  static let dot = 5.0

  struct Bar: Equatable {
    var x: Double
    var top: Double
    var wide: Double
    var tall: Double
    var isUnder: Bool
    /// Only a dot on the line.
    var isGap: Bool
  }

  private var over: Double { parts.compactMap { $0 }.reduce(0) { max($0, Self.sound($1)) } }
  private var under: Double { parts.compactMap { $0 }.reduce(0) { max($0, -Self.sound($1)) } }
  /// Points to 1, the same over the line and under it.
  private var scale: Double {
    let all = over + under
    return all > 0 ? max(0, tall - Self.clear * 2) / all : 0
  }
  /// How wide each is.
  var thick: Double { max(4, min(26, wide / Double(max(1, parts.count)) * 0.6)) }
  /// Where nothing is.
  var zero: Double { over + under > 0 ? Self.clear + over * scale : tall - Self.clear }

  func bar(_ at: Int) -> Bar {
    let its = thick, middle = FitsLines.week(at, count: parts.count, wide: wide)
    guard parts.indices.contains(at), let part = parts[at] else { return Bar(x: middle - Self.dot / 2, top: zero - Self.dot / 2, wide: Self.dot, tall: Self.dot, isUnder: false, isGap: true) }
    let high = max(Self.least, abs(Self.sound(part)) * scale), isUnder = part < 0
    return Bar(x: middle - its / 2, top: isUnder ? zero : zero - high, wide: its, tall: high, isUnder: isUnder, isGap: false)
  }
  /// The glass round one: never so small that it can’t be seen, and never off the picture.
  func glass(_ at: Int) -> Bar {
    let its = bar(at), side = max(23, thick + 10.5), high = max(side, its.tall + 24), middle = its.x + its.wide / 2
    let top = min(max(0, its.top + its.tall / 2 - high / 2), max(0, tall - high))
    return Bar(x: middle - side / 2, top: top, wide: side, tall: high, isUnder: its.isUnder, isGap: its.isGap)
  }

  private static func sound(_ part: Double) -> Double { part.isFinite ? min(1, max(-1, part)) : 0 }
}
