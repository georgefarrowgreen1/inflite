import Foundation

/// A month of tiles, a line of them at a time, so that only those in sight are drawn: the big one with two beside it, and then three to a line.
enum TileSums {
  struct Box: Equatable { var x, y, wide, tall: Double }
  struct Line: Equatable {
    /// Which of them are on it. The big one’s first, on the line that has it.
    var at: [Int]
    var isBig: Bool
  }

  static let gap: Double = 9
  /// How much taller than it’s wide a small one is.
  static let rise: Double = 1.16

  static func lines(count: Int, big: Int?) -> [Line] {
    guard count > 0 else { return [] }
    let first = min(count - 1, max(0, big ?? 0)), rest = (0..<count).filter { $0 != first }
    var all = [Line(at: [first] + rest.prefix(2), isBig: true)], from = min(2, rest.count)
    while from < rest.count {
      all.append(Line(at: Array(rest[from..<min(rest.count, from + 3)]), isBig: false))
      from += 3
    }
    return all
  }

  /// Where each on a line goes. `turned`: the big one’s at the end, as it is every other month.
  static func boxes(_ count: Int, isBig: Bool, turned: Bool, wide: Double) -> [Box] {
    let one = max(0, (wide - gap * 2) / 3), tall = one * rise, two = one * 2 + gap, high = tall * 2 + gap
    guard isBig else { return (0..<count).map { Box(x: Double($0) * (one + gap), y: 0, wide: one, tall: tall) } }
    // (on its own it has the whole line, and needn’t be so tall)
    if count == 1 { return [Box(x: 0, y: 0, wide: max(0, wide), tall: high * 0.74)] }
    let side = turned ? 0 : two + gap, big = Box(x: turned ? one + gap : 0, y: 0, wide: two, tall: high)
    if count == 2 { return [big, Box(x: side, y: 0, wide: one, tall: high)] }
    return [big, Box(x: side, y: 0, wide: one, tall: tall), Box(x: side, y: tall + gap, wide: one, tall: tall)]
  }
  static func tall(_ boxes: [Box]) -> Double { boxes.map { $0.y + $0.tall }.max() ?? 0 }

  /// Its corners, 0 to 1 each way, to scale and in the middle. Nothing where it’s no shape at all.
  static func corners(_ flat: [Double]?) -> [(x: Double, y: Double)] {
    guard let flat, flat.count >= 6 else { return [] }
    let xs = stride(from: 0, to: flat.count - 1, by: 2).map { flat[$0] }, ys = stride(from: 1, to: flat.count, by: 2).map { flat[$0] }
    guard let west = xs.min(), let east = xs.max(), let north = ys.min(), let south = ys.max() else { return [] }
    let most = max(east - west, south - north)
    guard most > 0 else { return [] }
    let aside = (most - (east - west)) / 2, down = (most - (south - north)) / 2
    return zip(xs, ys).map { (x: ($0 - west + aside) / most, y: ($1 - north + down) / most) }
  }
}

/// This year’s line and last year’s, and where a finger is along them.
struct YearsSums: Equatable {
  var count: Int
  var width: Double
  var height: Double
  /// Room over the top of the line, and at its foot.
  private static let over: Double = 16, under: Double = 6

  private var last: Int { max(1, count - 1) }
  func x(_ at: Int) -> Double { width * Double(min(last, max(0, at))) / Double(last) }
  func y(_ part: Double) -> Double { Self.over + (height - Self.over - Self.under) * (1 - min(1, max(0, part))) }
  func near(_ x: Double) -> Int { width <= 0 ? 0 : min(max(0, count - 1), max(0, Int((x / width * Double(last)).rounded()))) }
  /// About a fortnight on or back, for someone who isn’t sliding it.
  func step(from at: Int, on: Bool) -> Int { min(max(0, count - 1), max(0, at + (on ? 5 : -5))) }
}

/// Names under a picture, moved apart as little as they can be so that none’s on another, and none’s off either end.
enum SpreadSums {
  static func of(_ want: [Double], gap: Double, from: Double, to: Double) -> [Double] {
    guard !want.isEmpty else { return [] }
    let apart = min(gap, max(0, to - from) / Double(max(1, want.count - 1)))
    var out = want
    for i in out.indices { out[i] = max(out[i], i == 0 ? from : out[i - 1] + apart) }
    for i in out.indices.reversed() { out[i] = min(out[i], i == out.count - 1 ? to : out[i + 1] - apart) }
    return out
  }
  /// Which is nearest.
  static func near(_ x: Double, _ all: [Double]) -> Int { all.indices.min { abs(all[$0] - x) < abs(all[$1] - x) } ?? 0 }
}
