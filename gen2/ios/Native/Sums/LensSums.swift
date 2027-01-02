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
  /// There are words along its foot.
  var hasWords = false
  /// The figure that’s over it, on one side: as high as what’s drawn on that side can go.
  var highest: Double?
  /// `steps`: the highest of them, which the lens always reaches over.
  var most: Double?
  /// `steps`: how far along the last of them goes on.
  var until: Double?
  /// `blocks`, and there’s only the one: how high it reaches, and whatever’s said of it over it. It’s all there is to see, so it’s no taller than that, and has as much over it as under.
  var reach: Double?
  /// Words stand over that one: what was asked of it.
  var isNamed = false

  init(_ part: DeepPart, wide: Double, tall: Double) {
    mark = part.mark
    self.wide = max(1, wide)
    self.tall = max(90, tall)
    ats = part.stops.map { RoomsSums.within($0.at) }
    if part.mark == .blocks { wides = part.stops.map { RoomsSums.within($0.wide ?? 0) } }
    runs = part.runs
    hasTop = part.stops.contains { $0.top != nil }
    hasWords = !part.axis.isEmpty || part.stops.contains { $0.foot != nil }
    if part.mark == .steps { most = part.stops.compactMap { $0.values.first ?? nil }.max() }
    until = part.until.map { RoomsSums.within($0) }
    reach = LensSums.reach(part)
    isNamed = part.band?.label != nil
    if part.inside == true { highest = LensSums.most(part, onLeft: LensSums.isLeft(part), wide: self.wide) }
  }

  var count: Int { ats.count }
  var isRow: Bool { mark == .bars || mark == .twin }
  /// A session of one step has nothing to go to, and a lens on it would be a box round all of it.
  var hasLens: Bool { count > 0 && reach == nil }

  // MARK: Up and down

  /// Where everything stands on each kind of picture, in points: from the foot of all of it where it says so, and from its top where it doesn’t.
  private struct Stands {
    /// Where nothing is at all, and how far down what’s under a line goes: from the foot.
    var foot: Double
    var ground: Double
    /// Where the most there is comes to.
    var top: Double
    /// The lens: its top, and its end from the foot.
    var lens: Double
    var end: Double
    /// The words along the foot: where they begin, from the foot.
    var words: Double
  }
  /// A curve that’s this tall was drawn with the room it has below. A shorter one (a road’s hills) stands as bars do, or what it’s of would be a third flatter.
  private static let short = 200.0
  private var stands: Stands {
    if reach != nil { return Stands(foot: under, ground: under, top: over, lens: over - 6, end: under - 8, words: 14) }
    let low = Stands(foot: 32, ground: 32, top: hasTop ? 40 : 26, lens: hasTop ? 32 : 18, end: 20, words: 14)
    switch mark {
    case .bars, .dots: return low
    case .twin: return Stands(foot: 32, ground: 32, top: hasTop ? 40 : 16, lens: hasTop ? 32 : 4, end: 0, words: 26)
    case .curve where tall < Self.short: return low
    case .curve: return Stands(foot: 50, ground: 30, top: hasTop ? 48 : 26, lens: 40, end: 32, words: 24)
    case .steps: return Stands(foot: 46, ground: 34, top: 18, lens: 62, end: 30, words: 22)
    case .ribbon: return Stands(foot: 50, ground: 32, top: 34, lens: 66, end: 28, words: 22)
    case .blocks: return Stands(foot: hasWords ? 32 : 13, ground: hasWords ? 32 : 13, top: hasTop ? 48 : 12, lens: hasTop ? 42 : 6, end: hasWords ? 20 : -4, words: 14)
    case .hills: return Stands(foot: 0, ground: 0, top: hasTop ? 40 : 14, lens: hasTop ? 32 : -8, end: 6, words: 0)
    }
  }
  /// What’s over and under the only one there is.
  private var over: Double { LensSums.margin + (isNamed ? 24 : 0) + (hasTop ? 24 : 0) }
  private var under: Double { hasWords ? 32 : LensSums.margin }
  /// Where nothing is at all.
  var foot: Double { tall - stands.foot }
  /// As far down as what’s under a line goes, and a stretch of a day.
  var ground: Double { tall - stands.ground }
  /// Where the words along the foot begin.
  var words: Double { tall - stands.words }
  /// Where the most there is comes to.
  var top: Double {
    if let reach { return foot - (foot - over) / reach }
    let usual = stands.top
    guard let highest, highest > 0 else { return usual }
    // (what’s under the figure stays under it)
    let clear = foot - (foot - LensSums.figure) / highest
    return min(foot - 60, max(usual, clear))
  }
  func y(_ value: Double) -> Double { foot - RoomsSums.within(value) * (foot - top) }
  var lensTop: Double {
    guard let most else { return stands.lens }
    // (its dot is never out over the top of it)
    return min(stands.lens, max(28, y(most) - 16))
  }
  var lensTall: Double { tall - stands.end - lensTop }
  /// Where what’s said over the lens begins.
  var label: Double { max(0, lensTop - (mark == .blocks ? 28 : mark == .steps ? 26 : 24)) }

  // MARK: Across

  /// What’s kept clear at either side.
  private var sides: (left: Double, right: Double) {
    // (enough for all of the lens, at the first place and at the last)
    let held = lensWide / 2 + 11
    switch mark {
    case .hills: return (held, 60)
    case .dots: return (30, 30)
    case .blocks: return (10, 10)
    case .curve, .ribbon: return (held, held)
    case .steps: return (0, runs == nil ? 0 : 32)
    case .bars, .twin: return (0, 0)
    }
  }
  func x(at: Double) -> Double { sides.left + at * (wide - sides.left - sides.right) }

  /// As much more room as the picked bar has on each side of it, in bars.
  /// (none where there are so many that they’d hardly move)
  private var apart: Double { mark == .bars && (wide - 58) / (Double(max(1, count - 1)) + 1.4) > 11 ? 1.4 : 0 }
  /// A bar’s width, and the picked one’s.
  var bar: Double {
    let pitch = (wide - 58) / (Double(max(1, count - 1)) + apart)
    // (never less than can be seen, nor less than nothing in the moment before there’s any room)
    return max(1, mark == .twin ? min(40, pitch * 0.84) : min(24, pitch * 0.71))
  }
  var barPicked: Double { mark == .twin ? bar : bar + min(8, bar * 0.765) }
  var lensWide: Double {
    switch mark {
    case .bars: return barPicked + 22
    case .twin: return bar + 17
    case .ribbon: return 34
    case .hills: return 50
    default: return 46
    }
  }

  /// How wide the lens is on one of its stops. Over a block it’s as wide as that is, and a little more.
  func lensWide(on i: Int) -> Double {
    guard mark == .blocks, wides.indices.contains(i), ats.indices.contains(i) else { return lensWide }
    return max(34, x(at: ats[i] + wides[i]) - x(at: ats[i]) + 12)
  }

  private func side(_ place: Double) -> (from: Double, step: Double) {
    let last = Double(count - 1), edge = 16 + bar / 2, held = (mark == .twin ? 6 : 20) + lensWide / 2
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
      let from = x(at: ats[i]), to = i + 1 < count ? x(at: ats[i + 1]) : until.map { max(from, x(at: $0)) } ?? min(wide - sides.right, from + 46)
      return (from + to) / 2
    default: return x(at: ats[i])
    }
  }
  /// So that all of the lens is on the screen.
  private func kept(_ x: Double) -> Double { min(max(x, lensWide / 2 + 2), wide - lensWide / 2 - 2) }
  /// And all of its dot, on a step that’s hardly in from the edge.
  func whole(_ x: Double) -> Double { min(max(x, 12), wide - 12) }

  /// The place a finger’s at. Along a line it’s no further than that goes: the dot’s always on something that’s known.
  func place(finger x: Double) -> Double {
    guard isRow else {
      guard x.isFinite else { return wide / 2 }
      let isLine = mark == .curve || mark == .ribbon || mark == .hills
      guard isLine, let first = ats.min(), let last = ats.max() else { return min(wide, max(0, x)) }
      return min(self.x(at: last), max(self.x(at: first), x))
    }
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

  /// The dot nearest to where somebody pressed, up and down as well: two that are over each other are as far along, and the one behind would never be found by that alone.
  func dot(_ part: DeepPart, x across: Double, y down: Double) -> Int {
    var best = 0, far = Double.infinity
    for (i, its) in part.stops.enumerated() where ats.indices.contains(i) {
      guard let value = its.values.first ?? nil else { continue }
      let off = hypot(x(at: ats[i]) - across, y(value) - down)
      if off < far { (best, far) = (i, off) }
    }
    return far.isFinite ? best : stop(across)
  }

  // MARK: What’s drawn

  /// As near to an end as makes no difference: half of a quarter of an hour, of a day.
  private static let edge = 0.011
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
    if mark == .hills, let last = all.last?.last {
      // (the ranges go on past the day it’s about)
      all[all.count - 1].append(Spot(wide + 8, last.y))
    }
    if mark == .hills || mark == .ribbon, all.first.map({ $0.count > 1 }) == true, let first = all[0].first, first.x <= x(at: Self.edge) {
      // (and so they do before it, and a day’s heart was going at midnight)
      all[0].insert(Spot(-8, first.y), at: 0)
    }
    if mark == .ribbon, all.last.map({ $0.count > 1 }) == true, let last = all.last?.last, last.x >= x(at: 1 - Self.edge) { all[all.count - 1].append(Spot(wide + 8, last.y)) }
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
  /// Evenly from the first place to the last, and on to both edges.
  func even(_ values: [Double]) -> [Spot] {
    let all = values.enumerated().map { i, v in Spot(x(at: values.count > 1 ? Double(i) / Double(values.count - 1) : 0.5), y(v)) }
    guard let first = all.first, let last = all.last, first.x > 0 else { return all }
    return [Spot(-8, first.y)] + all + [Spot(wide + 8, last.y)]
  }
  /// What’s drawn all the way across, for a name to be put where it isn’t: a line is as thick as it’s drawn, and a block goes down to the foot.
  func drawn(_ part: DeepPart, _ lines: [[[Spot]]]) -> [LensSums.Drawn] {
    guard mark == .curve || mark == .ribbon || mark == .blocks else { return [] }
    var all: [LensSums.Drawn] = []
    for x in stride(from: 0, through: wide, by: LensSums.grain) {
      if mark == .blocks {
        guard let i = ats.indices.last(where: { self.x(at: ats[$0]) <= x }), part.stops.indices.contains(i), wides.indices.contains(i), wides[i] > 0 else { continue }
        let along = (x - self.x(at: ats[i])) / (self.x(at: ats[i] + wides[i]) - self.x(at: ats[i])), values = part.stops[i].values
        guard along <= 1, let from = values.first ?? nil else { continue }
        let to: Double = (values.last ?? nil) ?? from
        all.append(LensSums.Drawn(x: x, top: y(from + (to - from) * along), foot: foot))
      } else {
        for piece in lines.joined() {
          guard let first = piece.first, let last = piece.last, first.x <= x, last.x >= x, let high = FitsLines.height(piece, at: x) else { continue }
          all.append(LensSums.Drawn(x: x, top: high - 3, foot: high + 3))
        }
      }
    }
    return all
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
    if let last = all.last { all.append(Spot(max(last.x, end ?? until.map { x(at: $0) } ?? min(wide - sides.right - 40, last.x + 60)), last.y)) }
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
  /// How far in from the edge the words along a picture’s foot stay. (The lens’s own go further, with it)
  static let side = 20.0
  /// How tall the figure over a picture is.
  static let figure = 80.0
  /// How much of its width that takes, and no less than its words do on a narrow phone: “162, 158 to 171”.
  private static let share = 0.42, words = 206.0

  /// The side with less drawn up where the figure would be. Never whichever a finger’s on: it stays where it is.
  static func isLeft(_ part: DeepPart) -> Bool { most(part, onLeft: true) <= most(part, onLeft: false) + 0.02 }
  /// The highest thing on a side, where the figure is. `wide`: how wide the picture is, in points.
  static func most(_ part: DeepPart, onLeft: Bool, wide: Double = .infinity) -> Double {
    let share = min(0.6, max(Self.share, words / max(1, wide)))
    let its = part.stops.filter { onLeft ? $0.at <= share : $0.at >= 1 - share }
    let known: [Double] = its.flatMap { stop in stop.values.compactMap { $0 } }
    var all = known.max() ?? 0
    if !onLeft, let ahead = part.ahead { all = max(all, ahead.value) }
    return all
  }

  /// How far in the name of a band across the picture begins, and as far from the other edge where it’s there.
  static let named = 24.0
  /// How far apart the places are that a picture’s looked at, for what’s drawn there.
  static let grain = 6.0
  /// What’s drawn at a place across: from how far down, to how far down.
  struct Drawn: Equatable {
    var x: Double
    var top: Double
    var foot: Double
  }
  /// Where that name begins: at the left, unless the lens would be over it there or the line goes through it. Then it’s at the right, or else the first place in from the two ends that’s clear of both; and where nowhere is, where there’s least.
  /// `top` and `foot` are the name’s own, and `drawn` is what’s on the picture.
  static func beside(_ wide: Double, lens: (x: Double, wide: Double)?, within room: Double, drawn: [Drawn] = [], top: Double = 0, foot: Double = 0, gap: Double = 8) -> Double {
    let left = named, right = max(named, room - named - wide), from = lens.map { $0.x - $0.wide / 2 - gap } ?? 0, to = lens.map { $0.x + $0.wide / 2 + gap } ?? 0
    let crossed = drawn.filter { $0.top < foot && $0.foot > top }.map(\.x)
    func under(_ x: Double) -> Double { max(0, min(to, x + wide) - max(from, x)) + grain * Double(crossed.filter { $0 > x - gap && $0 < x + wide + gap }.count) }
    let inward = drawn.isEmpty ? [] : stride(from: grain, to: max(grain, right - left), by: grain).flatMap { [left + $0, right - $0] }
    var best = left, least = Double.infinity
    for x in [left, right] + inward {
      let its = under(x)
      if its < least { (best, least) = (x, its) }
      if least == 0 { break }
    }
    return best
  }

  // MARK: The only one

  /// What’s over and under a block that’s all there is.
  static let margin = 14.0
  /// How high the only block there is goes, and all that’s said of it. Nil: it isn’t the only one, or it’s no block.
  static func reach(_ part: DeepPart) -> Double? {
    guard part.mark == .blocks, part.stops.count == 1, let only = part.stops.first else { return nil }
    let all: [Double] = only.values.compactMap { $0 } + (only.line ?? []) + [part.band?.high ?? 0]
    return max(0.05, RoomsSums.within(all.max() ?? 0))
  }
  /// How tall a picture is, of the most it can be: all of that, unless there’s only the one block on it. That’s as high as it would be beside others, and the picture ends round it.
  static func tall(_ part: DeepPart, within most: Double) -> Double {
    guard let reach = reach(part) else { return most }
    let room = LensRoom(part, wide: 1, tall: most)
    return min(most, max(90, ((most - 25) * reach + most - (room.foot - room.y(reach))).rounded(.up)))
  }

  /// The words along the foot that there’s room for: none that the lens’s own would touch, nor one another. `wide` is how wide each is.
  static func kept(_ words: [(x: Double, wide: Double)], lens: (x: Double, wide: Double)?, within room: Double, gap: Double = 8) -> [Int] {
    func edges(_ it: (x: Double, wide: Double), _ side: Double) -> (Double, Double) {
      let left = min(max(side, it.x - it.wide / 2), max(side, room - it.wide - side))
      return (left, left + it.wide)
    }
    let its = lens.map { edges($0, 8) }
    var all: [Int] = [], end = -Double.infinity
    for (i, word) in words.enumerated() {
      let (from, to) = edges(word, LensSums.side)
      if from < end + gap { continue }
      if let its, from < its.1 + gap, to > its.0 - gap { continue }
      all.append(i)
      end = to
    }
    return all
  }

  /// Which of a step’s words a finger’s at, `along` 0 to 1 of the way through it.
  static func left(_ words: [String]?, along: Double) -> String? {
    guard let words, !words.isEmpty, along.isFinite else { return nil }
    return words[min(words.count - 1, max(0, Int(RoomsSums.within(along) * Double(words.count))))]
  }

  /// What’s small beside a stop’s figure. What’s left of it is only said where a finger is in it, as until then it’s how long it is.
  static func beside(_ stop: DeepPart.Stop, through: Double?) -> String? { through.flatMap { left(stop.left, along: $0) } ?? stop.beside }

  /// Where the stop that somebody was at is now that the picture’s another: the minute they’re reading as one more comes after it. Nil: it isn’t there any more.
  static func still(_ at: Int?, was: [DeepPart.Stop], now: [DeepPart.Stop]) -> Int? {
    guard let at, was.indices.contains(at) else { return nil }
    return now.firstIndex { $0.id == was[at].id }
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

  /// The handle on the day that’s picked: how tall it is, and how much of that’s over the top of its bar.
  static let handle = 60.0, over = 15.0
  /// From the foot of what’s said over a day to the top of its bar: `gap` is between any two things there. What’s said of the picked one is wholly over its handle, and over what it grows by as it’s held.
  static let gap = 6.0
  static func clear(_ isPicked: Bool) -> Double { isPicked ? over + 8 - gap : 1 }

  /// How tall a week to pull up is: as it usually is, or as much less as leaves the words under it in sight. `besides` is all that’s over it and under it. Nil, or nothing yet: nobody knows how much room there is.
  static func days(within room: Double?, besides: Double, usual: Double) -> Double {
    guard let room, room > 0 else { return usual }
    return min(usual, max(110, room - besides))
  }
  /// There’s little room for a question: an iPhone SE has about 460 between the top of the page and Back and Next, and a mini 540.
  static func isShort(_ room: Double?) -> Bool { room.map { $0 > 0 && $0 < 500 } ?? false }

  /// How many steps up a finger is, from how far over the foot it is.
  static func steps(up: Double, tall: Double, most: Int) -> Int {
    guard tall > 0, most > 0, up.isFinite else { return 0 }
    // (the last few points are nothing, so that a day’s easily let go of)
    return up < 10 ? 0 : min(most, max(1, Int((up / tall * Double(most)).rounded())))
  }
  /// Whether a finger that went down `up` over the foot has hold of that day’s bar, `n` steps tall: on it, on its name or just over it. Anywhere higher it’s the page that’s scrolled.
  static func holds(_ n: Int, up: Double, tall: Double, most: Int) -> Bool {
    guard most > 0, up.isFinite else { return false }
    let high = n <= 0 ? 0 : max(16, tall * Double(n) / Double(most))
    return up >= -40 && up <= high + 52
  }
  /// How many steps tall it is once the finger that had hold of it there has gone `by` further up. A bar goes up by as much as the finger does; where there’s none yet, one comes up to the finger. Let down to the foot, it’s nothing.
  static func pulled(_ n: Int, up: Double, by: Double, tall: Double, most: Int) -> Int {
    guard most > 0, tall > 0, up.isFinite, by.isFinite else { return n }
    if by < 0, up + by < 10 { return 0 }
    return steps(up: (n <= 0 ? max(0, up) : tall * Double(n) / Double(most)) + by, tall: tall, most: most)
  }
  /// What’s told of a week: “mon:3,tue:0”.
  static func week(_ ids: [String], _ ns: [Int]) -> String { zip(ids, ns).map { "\($0):\($1)" }.joined(separator: ",") }
}
