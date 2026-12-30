import Foundation

/// A line that’s slid along: where each of its points is, and which one a finger’s nearest. Pure, and tested.
struct TrackSums: Equatable {
  /// How far up each is, 0 to 1.
  let parts: [Double]
  let width: Double
  let height: Double
  /// Room for the ring at the end of it, over its top, and for the shade under its lowest.
  static let end = 18.0
  static let top = 18.0
  static let foot = 34.0

  var last: Int { max(0, parts.count - 1) }

  func x(_ at: Int) -> Double { last == 0 ? width / 2 : (width - Self.end) * Double(within(at)) / Double(last) }
  func y(_ at: Int) -> Double {
    guard !parts.isEmpty else { return height / 2 }
    return Self.top + (height - Self.top - Self.foot) * (1 - min(1, max(0, parts[within(at)])))
  }
  /// The one nearest a finger, wherever it’s got to.
  func near(_ x: Double) -> Int {
    guard last > 0, width > Self.end else { return 0 }
    return within(Int((x / (width - Self.end) * Double(last)).rounded()))
  }
  /// One step along for somebody who can’t slide: about a twelfth of it.
  func step(from at: Int, on: Bool) -> Int { within(at + (on ? 1 : -1) * max(1, Int((Double(last) / 12).rounded()))) }
  /// What’s felt as it’s slid: every point of a short one, and no more than thirty along a long one.
  func notch(_ at: Int) -> Int { last <= 30 ? at : at * 30 / last }

  private func within(_ at: Int) -> Int { min(last, max(0, at)) }
}
