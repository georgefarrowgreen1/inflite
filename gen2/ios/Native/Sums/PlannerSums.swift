import Foundation

/// How far a loop is, on a line that’s slid along: most are short, so the short ones have the most room.
struct FarSums: Equatable {
  let from: Double
  let to: Double

  /// 0 to 1 along it.
  func place(_ value: Double) -> Double { to > from ? min(1, max(0, (value - from) / (to - from))).squareRoot() : 0 }
  func value(at place: Double) -> Double {
    let x = min(1, max(0, place)), much = from + (to - from) * x * x, step = Self.step(much)
    return min(to, max(from, (much / step).rounded() * step))
  }
  /// The next one up or down.
  func next(_ value: Double, up: Bool) -> Double {
    let step = Self.step(up ? value : value - 0.1), even = up ? (value / step).rounded(.down) * step + step : (value / step).rounded(.up) * step - step
    return min(to, max(from, even))
  }
  /// To the nearest one of a short loop, and the nearest ten of a very long one.
  static func step(_ value: Double) -> Double { value < 40 ? 1 : value < 150 ? 5 : 10 }
  /// 50, or 4.5.
  static func written(_ value: Double) -> String { value == value.rounded() ? String(Int(value)) : String(format: "%.1f", value) }
}

/// The panel at the foot of the planner: as high as what’s wanted most, or pulled up over most of the page.
struct PanelSums: Equatable {
  /// How high it is at rest, and pulled up.
  let low: Double
  let high: Double

  init(basics: Double, room: Double) {
    low = max(0, min(basics, room))
    high = max(low, room)
  }
  /// There’s somewhere for it to go. Where there isn’t, on a small phone or with very large words, it’s scrolled as it is.
  var canGrow: Bool { high - low > 1 }
  func height(isTall: Bool, pulled: Double) -> Double {
    let rest = isTall ? high : low, now = rest - pulled
    // (past either end it goes less and less, as anything that’s pulled too far does)
    if now > high { return high + (now - high) * 0.18 }
    return now < low ? max(0, low - (low - now) * 0.18) : now
  }
  /// Where it’s left: `pulled` has how it was thrown in it.
  func isTall(was: Bool, pulled: Double) -> Bool {
    guard canGrow else { return false }
    let part = ((was ? high : low) - pulled - low) / (high - low)
    return was ? part > 0.65 : part > 0.35
  }
}

extension PlannerBit.Hills {
  /// What’s said of somewhere along it, 0 to 1.
  func spot(_ part: Double) -> PlannerBit.Spot? {
    guard !spots.isEmpty, part.isFinite else { return nil }
    return spots[min(spots.count - 1, max(0, Int((part * Double(spots.count - 1)).rounded())))]
  }
}
extension PlannerBit.Far {
  var sums: FarSums { FarSums(from: from, to: to) }
  func said(_ value: Double) -> String { says.replacingOccurrences(of: "#", with: FarSums.written(value)) }
}
