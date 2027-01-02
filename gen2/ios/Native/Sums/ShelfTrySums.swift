import Foundation

/// Trying a cost by pulling the dotted line down: where that may begin, how far each step is, and how the picture’s drawn meanwhile. Only shapes: what’s left a day is in the paper, in words. Pure, and tested.
enum ShelfTrySums {
  typealias Spot = FitsSums.Spot

  // MARK: The pull

  /// How near the dotted line a finger has to go down. Everywhere else, down is how the page is scrolled.
  static let reach = 22.0
  /// How far down the page may have been read: the pull’s only there at its top.
  static let top = 60.0
  /// The first of it is nothing, and then each so many points is a step.
  static let slack = 6.0, each = 4.0
  /// A dotted line shorter than this has nothing to take hold of.
  static let least = 20.0

  /// It goes down, and more down than across.
  static func isDown(across: Double, down: Double) -> Bool { down > abs(across) * 1.1 }
  /// Whether a finger that went down there takes the line. `line`: the dotted line from today on, a turn at a time.
  static func takes(_ at: Spot, line: [Spot], read: Double) -> Bool {
    guard read < top, let first = line.first, let last = line.last, last.x - first.x > least, at.x >= first.x else { return false }
    return zip(line, line.dropFirst()).contains { far(at, from: $0, to: $1) <= reach }
  }
  /// How far a place is from the nearest of a straight line between two.
  static func far(_ at: Spot, from a: Spot, to b: Spot) -> Double {
    let x = b.x - a.x, y = b.y - a.y, long = x * x + y * y
    let part = long > 0 ? RoomsSums.within(((at.x - a.x) * x + (at.y - a.y) * y) / long) : 0
    let dx = at.x - a.x - x * part, dy = at.y - a.y - y * part
    return (dx * dx + dy * dy).squareRoot()
  }

  /// Which cost they’re at, `down` from where it was taken. `from`: the one they were at, or nil where there was none. Nil: nothing’s being tried yet, or any more.
  static func step(from: Int?, down: Double, count: Int) -> Int? {
    guard count > 0, down.isFinite else { return from }
    let far = max(0, abs(down) - slack), steps = Int(min(1000, far / each))
    let at = (from ?? -1) + (down < 0 ? -steps : steps)
    if at < 0 { return from == nil ? nil : 0 }
    return min(count - 1, at)
  }
  /// The next cost up or down, never past either end.
  static func beside(_ step: Int, on: Bool, count: Int) -> Int { min(max(0, count - 1), max(0, step + (on ? 1 : -1))) }

  /// Which day’s nearest: 0 is today, and the last is the day before payday.
  static func day(_ x: Double, _ sums: PurseSums, count: Int) -> Int {
    let wide = sums.x(1)
    guard count > 0, wide > 0, x.isFinite else { return 0 }
    return min(count - 1, max(0, Int(((x - sums.x(sums.today)) / wide).rounded())))
  }
  /// The next day or the one before, for somebody who can’t slide. Nil is no day yet, and the first of them is tomorrow.
  static func day(from: Int?, on: Bool, count: Int) -> Int { min(max(0, count - 1), max(0, (from ?? 0) + (on ? 1 : -1))) }
  /// Where a day is across the picture. None yet: half-way to payday.
  static func across(_ day: Int?, _ sums: PurseSums, count: Int) -> Double {
    let now = sums.x(sums.today), end = sums.x(part: 1)
    guard let day else { return (now + end) / 2 }
    return min(end, now + sums.x(1) * Double(min(max(0, count - 1), max(0, day))))
  }

  // MARK: The picture

  /// The month drawn in, so that what’s left today is half way up it and nothing at all is a line near its foot: there’s the fall of the last weeks to see it by, and room under it to spend. `line` is the same month set out taller (or less tall), and all of it’s drawn `lift` higher.
  struct Drawn: Equatable {
    var line: PurseSums
    var lift: Double
    /// Where there’d be nothing left.
    var nothing: Double
    /// How high anything is. Under nothing it’s only a little way under, however far that is: it’s a shape, and the words say how much.
    func y(_ part: Double) -> Double {
      let none = line.zero ?? 0
      guard part.isFinite, part < none else { return line.y(part.isFinite ? part : none) - lift }
      return nothing + min(ShelfTrySums.under, (none - part) * (line.height - PurseSums.top - PurseSums.foot))
    }
  }
  /// How far nothing is from the foot of the picture, and how far under that the line can go.
  static let foot = 34.0, under = 20.0
  /// The most it’s drawn in: with hardly anything left, every step would be out of sight.
  static let most = 8.0
  /// How far up what’s left today is, of all there is above nothing. (At the very top, all there was of the month was a block of its colour)
  static let share = 0.55

  /// `by`: 0 as the month is, 1 drawn in.
  static func drawn(_ sums: PurseSums, tall: Double, by: Double) -> Drawn {
    let none = sums.zero ?? 0, now = sums.parts.last ?? 1, was = sums.height - PurseSums.top - PurseSums.foot, by = RoomsSums.within(by)
    // (never less than all of it from nothing up, so on the day after payday it’s the whole month as it is)
    let room = max(1, tall - PurseSums.top - foot), all = room / max(0.001, 1 - none), full = now - none > 0 ? min(was * most, max(all, room * share / (now - none))) : all
    let high = RoomsSums.between(was, full, by), lift = RoomsSums.between(0, max(0, full * (1 - none) - room), by)
    let line = PurseSums(parts: sums.parts, long: sums.long, bills: sums.bills, last: sums.last, zero: sums.zero, width: sums.width, height: high + PurseSums.top + PurseSums.foot)
    return Drawn(line: line, lift: lift, nothing: line.y(none) - lift)
  }

  /// The dotted line as it’s bent: from today to the cost on its day, and on to what there’d be at the end. On its day it’s as far under where the line was as it is at the end: what it costs.
  static func bent(_ its: Drawn, end: Double, x: Double) -> (today: Spot, cost: Spot, end: Spot) {
    let sums = its.line, now = sums.parts.last ?? 0, last = sums.last ?? now
    let from = sums.x(sums.today), to = sums.x(part: 1)
    let was = RoomsSums.between(now, last, to > from ? RoomsSums.within((x - from) / (to - from)) : 1)
    return (Spot(from, its.y(now)), Spot(x, its.y(was - (last - end))), Spot(to, its.y(end)))
  }
  /// And before anything’s tried: straight to what there’ll be.
  static func straight(_ sums: PurseSums) -> [Spot] {
    guard sums.goesOn, let now = sums.parts.last, let last = sums.last else { return [] }
    return [Spot(sums.x(sums.today), sums.y(now)), Spot(sums.x(part: 1), sums.y(last))]
  }
}

extension ShelfTry.Verdict {
  /// Orange: under what’s usual, or more than there is. Green where it’s comfortable, and where there’s no verdict to give.
  var isShort: Bool {
    switch self {
    case .easy, .plain: return false
    case .just, .tight, .over: return true
    }
  }
}

extension ShelfTry {
  /// What can be pressed: where it’s comfortable now there’s nothing to be reminded of.
  func acts(_ step: Int) -> [Act] { costs.indices.contains(step) && costs[step].is == .easy ? Array(acts.dropFirst()) : acts }
  /// What’s said under its verdict: nothing where it’s comfortable.
  func then(_ step: Int) -> String? {
    guard costs.indices.contains(step), costs[step].is != .easy else { return nil }
    return costs[step].wait == true ? wait : or
  }
  /// “£120. £27 a day. Just about. £28 a day is usual.”
  func spoken(_ step: Int) -> String {
    guard costs.indices.contains(step) else { return "" }
    let its = costs[step]
    return "\(its.cost). \(its.day) a day. \(its.title)"
  }
}
