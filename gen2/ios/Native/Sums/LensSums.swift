import Foundation

/// Where everything is on a picture of the rebuilt pages (Parts/LensChart.swift), worked out by itself so that it can be tested. In points, from the top left corner of what it’s drawn in.
///
/// A `place` is where the lens is, whole stops or not: for bars it’s which of them, 2.4 being on its way from the third to the fourth, as they move apart round it. For everything else it’s how far across.
struct LensRoom: Equatable {
  typealias Spot = FitsSums.Spot
  var mark: DeepMark
  var wide: Double
  var tall: Double
  /// Each stop’s place across, 0 to 1, and how wide it is where it’s a block.
  var ats: [Double]
  var wides: [Double] = []
  var runs: DeepPart.Runs?
  /// There’s something said over the lens, or over a stretch of it, which is kept clear.
  var hasTop = false
  /// The figure that’s over it, on one side: as high as what’s drawn on that side can go.
  var highest: Double?

  init(_ part: DeepPart, wide: Double, tall: Double) {
    mark = part.mark
    self.wide = max(1, wide)
    self.tall = max(90, tall)
    ats = part.stops.map { RoomsSums.within($0.at) }
    if part.mark == .blocks { wides = part.stops.map { RoomsSums.within($0.wide ?? 0) } }
    runs = part.runs
    hasTop = part.stops.contains { $0.top != nil } || part.spans?.contains { $0.label != nil } == true
    if part.inside == true { highest = LensSums.most(part, onLeft: LensSums.isLeft(part)) }
  }

  var count: Int { ats.count }
  var isRow: Bool { mark == .bars || mark == .twin }

  // MARK: Up and down

  /// Where nothing is at all.
  var foot: Double { tall - 32 }
  /// Where the most there is comes to.
  var top: Double {
    let usual = hasTop ? 40.0 : 26.0
    guard let highest, highest > 0 else { return usual }
    // (what’s under the figure stays under it)
    let clear = foot - (foot - LensSums.figure) / highest
    return min(foot - 60, max(usual, clear))
  }
  func y(_ value: Double) -> Double { foot - RoomsSums.within(value) * (foot - top) }
  var lensTop: Double { (hasTop ? 40 : 26) - 8 }
  var lensTall: Double { foot + 12 - lensTop }

  // MARK: Across

  /// What’s kept clear at either side.
  private var sides: (left: Double, right: Double) {
    switch mark {
    case .dots: return (30, 30)
    case .blocks: return (10, 10)
    default:
      switch runs {
      case .both?: return (34, 34)
      case .before?: return (0, 32)
      case nil: return (0, 0)
      }
    }
  }
  func x(at: Double) -> Double { sides.left + at * (wide - sides.left - sides.right) }

  /// As much more room as the picked bar has on each side of it, in bars.
  /// (none where there are so many that they’d hardly move)
  private var apart: Double { mark == .bars && (wide - 58) / (Double(max(1, count - 1)) + 1.4) > 11 ? 1.4 : 0 }
  /// A bar’s width, and the picked one’s.
  var bar: Double {
    let pitch = (wide - 58) / (Double(max(1, count - 1)) + apart)
    return mark == .twin ? min(40, pitch * 0.9) : min(24, pitch * 0.71)
  }
  var barPicked: Double { mark == .twin ? bar : bar + min(8, bar * 0.765) }
  var lensWide: Double {
    switch mark {
    case .bars: return barPicked + 22
    case .twin: return bar + 16
    case .ribbon: return 34
    case .blocks: return 46
    default: return 46
    }
  }

  private func side(_ place: Double) -> (from: Double, step: Double) {
    let last = Double(count - 1), edge = 16 + bar / 2, held = 20 + lensWide / 2
    // (where none stands aside, both ends keep room for the lens all the time)
    let first = apart > 0 ? max(0, 1 - place) : 1, end = apart > 0 ? max(0, 1 - (last - place)) : 1
    var from = edge + (held - edge) * first
    let to = wide - edge - (held - edge) * end, units = last + apart * (min(1, place) + min(1, last - place))
    guard units > 0 else { return (wide / 2, 0) }
    var step = (to - from) / units
    let most = mark == .twin ? 64.0 : 44.0
    if step > most {
      // (a few of them are in the middle, and not one at each end)
      from += (to - from - units * most) / 2
      step = most
    }
    return (from, step)
  }
  /// Where bar `i` is while the lens is at `place`: those round it stand aside.
  func x(bar i: Int, place: Double) -> Double {
    guard count > 1 else { return wide / 2 }
    let its = side(place), n = Double(i), last = Double(count - 1)
    let before = RoomsSums.within(n - (place - 1)) * min(1, place), after = RoomsSums.within(n - place) * min(1, last - place)
    return its.from + its.step * (n + apart * (before + after))
  }
  /// Where the lens’s middle is. (Near an edge all of it’s still on the screen, and its dot goes on without it)
  func x(place: Double) -> Double {
    guard isRow else { return kept(place) }
    guard count > 1 else { return wide / 2 }
    let its = side(place)
    return its.from + its.step * (place + apart * min(1, place))
  }
  /// How much bar `i` is the one that’s picked: 1 it is, 0 it isn’t.
  func picked(_ i: Int, place: Double) -> Double { max(0, 1 - abs(Double(i) - place)) }

  /// The place a stop has to itself.
  func home(_ i: Int) -> Double {
    guard ats.indices.contains(i) else { return isRow ? 0 : wide / 2 }
    if isRow { return Double(i) }
    switch mark {
    case .blocks: return (x(at: ats[i]) + x(at: min(1, ats[i] + wides[i]))) / 2
    case .steps:
      // (the middle of what it held for)
      let from = x(at: ats[i]), to = i + 1 < count ? x(at: ats[i + 1]) : min(wide - sides.right, from + 46)
      return (from + to) / 2
    default: return x(at: ats[i])
    }
  }
  /// So that all of the lens is on the screen.
  private func kept(_ x: Double) -> Double { min(max(x, lensWide / 2 + 2), wide - lensWide / 2 - 2) }

  /// The place a finger’s at.
  func place(finger x: Double) -> Double {
    guard isRow else { return x.isFinite ? min(wide, max(0, x)) : wide / 2 }
    guard count > 1, x.isFinite else { return 0 }
    var low = 0.0, high = Double(count - 1)
    for _ in 0..<24 {
      let middle = (low + high) / 2
      if self.x(place: middle) < x { low = middle } else { high = middle }
    }
    return (low + high) / 2
  }
  /// The stop that is.
  func stop(_ place: Double) -> Int {
    guard count > 0 else { return 0 }
    if isRow { return min(count - 1, max(0, Int(place.rounded()))) }
    switch mark {
    case .steps, .blocks: return ats.lastIndex { x(at: $0) <= place + 0.5 } ?? 0
    default:
      var best = 0, far = Double.infinity
      for (i, at) in ats.enumerated() {
        let its = abs(x(at: at) - place)
        if its < far { (best, far) = (i, its) }
      }
      return best
    }
  }

  // MARK: What’s drawn

  /// One of the stop’s values along it, in pieces: a new one after each that isn’t known.
  func lines(_ values: [Double?]) -> [[Spot]] {
    var all: [[Spot]] = [], now: [Spot] = []
    for (i, value) in values.enumerated() where ats.indices.contains(i) {
      if let value { now.append(Spot(x(at: ats[i]), y(value))) } else if !now.isEmpty {
        all.append(now)
        now = []
      }
    }
    if !now.isEmpty { all.append(now) }
    guard let runs, !all.isEmpty else { return all }
    // (and on to the edge of the screen, the way it was going and half as steeply)
    if let a = all[0].first, a.x > -8 {
      let b = all[0].count > 1 ? all[0][1] : a, slope = b.x > a.x ? (b.y - a.y) / (b.x - a.x) : 0
      all[0].insert(Spot(-8, min(foot, max(top - 12, a.y - slope * (a.x + 8) * 0.5))), at: 0)
    }
    if runs == .both, let a = all[all.count - 1].last {
      let line = all[all.count - 1], b = line.count > 1 ? line[line.count - 2] : a, slope = a.x > b.x ? (a.y - b.y) / (a.x - b.x) : 0
      all[all.count - 1].append(Spot(wide + 8, min(foot, max(top - 12, a.y + slope * (wide + 8 - a.x) * 0.5))))
    }
    return all
  }
  /// Evenly across all of it.
  func even(_ values: [Double]) -> [Spot] {
    values.enumerated().map { i, v in Spot(values.count > 1 ? Double(i) / Double(values.count - 1) * wide : wide / 2, y(v)) }
  }
  /// The corners of a line in steps, and as far as it’s known.
  func treads(_ values: [Double?], to end: Double? = nil) -> [Spot] {
    var all: [Spot] = []
    for (i, value) in values.enumerated() {
      guard let value, ats.indices.contains(i) else { continue }
      let at = Spot(x(at: ats[i]), y(value))
      if let was = all.last { all.append(Spot(at.x, was.y)) } else if runs != nil { all.append(Spot(-8, at.y)) }
      all.append(at)
    }
    if let last = all.last { all.append(Spot(max(last.x, end ?? min(wide - sides.right - 40, last.x + 60)), last.y)) }
    return all
  }

  /// A bar’s parts, from its foot up, with two points between each. Nothing at all still has a little of it drawn, so that its place is seen.
  struct Piece: Equatable {
    var part: Int
    var y: Double
    var tall: Double
  }
  func pieces(_ values: [Double?]) -> [Piece] {
    var at = foot, all: [Piece] = []
    for (i, value) in values.enumerated() {
      let high = RoomsSums.within(value ?? 0) * (foot - top)
      guard high > 0.4 else { continue }
      let its = max(1.5, high - 2)
      all.append(Piece(part: i, y: max(top, at - 1 - its), tall: its))
      at -= high
    }
    return all.isEmpty ? [Piece(part: -1, y: foot - 4, tall: 4)] : all
  }
}

enum LensSums {
  /// How tall the figure over a picture is.
  static let figure = 98.0
  /// How much of its width that takes.
  private static let share = 0.42

  /// The side with less drawn up where the figure would be. Never whichever a finger’s on: it stays where it is.
  static func isLeft(_ part: DeepPart) -> Bool { most(part, onLeft: true) <= most(part, onLeft: false) + 0.02 }
  /// The highest thing on a side.
  static func most(_ part: DeepPart, onLeft: Bool) -> Double {
    let its = part.stops.filter { onLeft ? $0.at <= share : $0.at >= 1 - share }
    let known: [Double] = its.flatMap { stop in stop.values.compactMap { $0 } }
    var all = known.max() ?? 0
    if !onLeft, let ahead = part.ahead { all = max(all, ahead.value) }
    return all
  }

  /// The words along the foot that there’s room for: none that the lens’s own would touch, nor one another. `wide` is how wide each is.
  static func kept(_ words: [(x: Double, wide: Double)], lens: (x: Double, wide: Double)?, within room: Double, gap: Double = 8) -> [Int] {
    func edges(_ it: (x: Double, wide: Double)) -> (Double, Double) {
      let left = min(max(4, it.x - it.wide / 2), max(4, room - it.wide - 4))
      return (left, left + it.wide)
    }
    let its = lens.map(edges)
    var all: [Int] = [], end = -Double.infinity
    for (i, word) in words.enumerated() {
      let (from, to) = edges(word)
      if from < end + gap { continue }
      if let its, from < its.1 + gap, to > its.0 - gap { continue }
      all.append(i)
      end = to
    }
    return all
  }

  /// The next stop there’s anything to say of, one way or the other.
  static func step(from i: Int, on: Bool, count: Int) -> Int { min(max(0, count - 1), max(0, i + (on ? 1 : -1))) }

  /// What 0 to 1 is in its own unit, for the phone’s own sound of it.
  static func real(_ value: Double, _ scale: DeepPart.Scale) -> Double { scale.low + value * (scale.high - scale.low) }
  /// How tall a stop is, all of its parts together: what’s heard.
  static func sound(_ stop: DeepPart.Stop, _ mark: DeepMark) -> Double? {
    switch mark {
    case .bars:
      let all = stop.values.compactMap { $0 }
      return all.isEmpty ? nil : RoomsSums.within(all.reduce(0, +))
    case .ribbon: return stop.values.count > 2 ? stop.values[2] ?? stop.values[0] : stop.values.first ?? nil
    case .blocks: return zip(stop.values, stop.values.dropFirst()).compactMap { a, b in a.flatMap { a in b.map { (a + $0) / 2 } } }.first
    default: return stop.values.first ?? nil
    }
  }

  // MARK: Days to pull up

  /// How many steps up a finger is, from how far over the foot it is.
  static func steps(up: Double, tall: Double, most: Int) -> Int {
    guard tall > 0, most > 0, up.isFinite else { return 0 }
    // (the last few points are nothing, so that a day’s easily let go of)
    return up < 10 ? 0 : min(most, max(1, Int((up / tall * Double(most)).rounded())))
  }
  /// What’s told of a week: “mon:3,tue:0”.
  static func week(_ ids: [String], _ ns: [Int]) -> String { zip(ids, ns).map { "\($0):\($1)" }.joined(separator: ",") }
}
