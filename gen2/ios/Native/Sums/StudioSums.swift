import Foundation

/// What Astra’s events and times are worked out from: how long there is, the shape of a hill, and where everyone’s face goes on it. Pure, and tested.
enum StudioSums {
  struct Until: Equatable {
    var big: String
    var unit: String?
  }

  /// How long there is until one, both in seconds: days until it’s the day before, then hours and minutes, and minutes in its last hour.
  static func until(_ starts: Double, now: Double) -> Until {
    let left = starts - now
    if left <= 0 { return Until(big: "On now", unit: nil) }
    if left >= 48 * 3600 { return Until(big: String(Int((left / 86_400).rounded())), unit: "days to go") }
    let minutes = Int((left / 60).rounded(.up))
    if minutes < 60 { return Until(big: String(minutes), unit: "min to go") }
    let over = minutes % 60
    return Until(big: "\(minutes / 60):\(over < 10 ? "0" : "")\(over)", unit: "to go")
  }
  /// The last time before now that it read something new, so that it’s told of the next as it comes.
  static func beat(_ starts: Double, now: Double) -> Double { starts > now ? starts - (((starts - now) / 60).rounded(.up)) * 60 : now }

  /// Heights as 0 to 1. A road by the sea stays nearly level, and isn’t drawn as if it were a pass: `most` is what fills it at least.
  static func shape(_ heights: [Double]?, most: Double) -> [Double]? {
    guard let heights, heights.count > 1, let low = heights.min(), let high = heights.max() else { return nil }
    let span = max(most, high - low, 1)
    return heights.map { 0.06 + 0.94 * ($0 - low) / span }
  }
  static func height(_ heights: [Double], at part: Double) -> Int {
    guard let last = heights.last, heights.count > 1 else { return Int(heights.first ?? 0) }
    let x = min(1, max(0, part)) * Double(heights.count - 1), a = Int(x)
    guard a < heights.count - 1 else { return Int(last.rounded()) }
    return Int((heights[a] + (heights[a + 1] - heights[a]) * (x - Double(a))).rounded())
  }

  /// The same places in the same order, none nearer another than `least` if there’s the room, and all of them between `from` and `to`.
  static func apart(_ places: [Double], least: Double, from: Double, to: Double) -> [Double] {
    guard !places.isEmpty else { return [] }
    let order = places.indices.sorted { places[$0] == places[$1] ? $0 > $1 : places[$0] < places[$1] }
    let step = places.count > 1 ? min(least, (to - from) / Double(places.count - 1)) : 0
    var out = order.map { min(to, max(from, places[$0])) }
    for i in out.indices.dropFirst() { out[i] = max(out[i], out[i - 1] + step) }
    if let last = out.indices.last, out[last] > to {
      out[last] = to
      for i in out.indices.dropLast().reversed() { out[i] = min(out[i], out[i + 1] - step) }
    }
    var back = places
    for (n, i) in order.enumerated() { back[i] = out[n] }
    return back
  }
  static func nearest(_ places: [Double], to x: Double) -> Int? { places.indices.min { abs(places[$0] - x) < abs(places[$1] - x) } }

  /// Which of them there’s room for the faces of: a run of them with this one near its middle.
  static func run(_ count: Int, round i: Int, most: Int) -> Range<Int> {
    guard count > most else { return 0..<max(0, count) }
    let from = min(count - most, max(0, i - most / 2))
    return from..<(from + most)
  }
}
