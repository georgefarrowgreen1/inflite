import Foundation

/// Where things are on Library’s pictures, worked out by itself so that it can be tested, and once for the large one and the small: they can’t say two things of one trip or one note. In points,
/// from the top left corner of what they’re drawn in. The small ones are set out in 38 by 36.
enum ShelfLines {
  typealias Spot = FitsSums.Spot

  // MARK: A trip

  /// It goes down while they stay in one place, and across when they go from one to the next.
  struct Way: Equatable {
    /// How far down each stop stands.
    var stops: [Double]
    /// Where it turns: 0 is home and 1 there, and how far down. The first is where it begins and the last where it ends.
    var turns: [Spot]
    var top: Double { turns.first?.y ?? 0 }
    var foot: Double { turns.last?.y ?? 0 }

    /// How far over it is at any height, 0 to 1: a stop on the way across stands on the line itself.
    func side(at y: Double) -> Double {
      guard let first = turns.first, let last = turns.last, y > first.y else { return turns.first?.x ?? 0 }
      guard y < last.y, let n = turns.firstIndex(where: { $0.y >= y }), n > 0 else { return last.x }
      let a = turns[n - 1], b = turns[n]
      guard a.x != b.x, b.y > a.y else { return b.x }
      // (it only ever goes on down, so there’s one place on the bend that’s so far down it)
      let want = (y - a.y) / (b.y - a.y)
      var low = 0.0, high = 1.0
      for _ in 0..<30 {
        let t = (low + high) / 2
        if Way.on(0, Way.bend, 1 - Way.bend, 1, t) < want { low = t } else { high = t }
      }
      return a.x + (b.x - a.x) * Way.on(0, 0, 1, 1, (low + high) / 2)
    }
    /// How round it turns: how much of the way down its two handles reach.
    static let bend = 0.72
    static func on(_ a: Double, _ b: Double, _ c: Double, _ d: Double, _ t: Double) -> Double {
      let u = 1 - t, u2 = u * u, t2 = t * t
      return u2 * u * a + 3 * u2 * t * b + 3 * u * t2 * c + t2 * t * d
    }
    /// How far down they’ve come: some of the way from one stop to the next.
    func now(after: Int, part: Double) -> Double? {
      guard stops.indices.contains(after) else { return nil }
      let next = stops.indices.contains(after + 1) ? stops[after + 1] : foot
      return stops[after] + (next - stops[after]) * RoomsSums.within(part)
    }
  }
  /// `gaps`: how far below each the next is, and the end below the last. `least`: how much room each one’s words want (as many as there are stops), which is more than its gap in larger words. `sides` between 0 and 1 are on the way over, and aren’t turned at.
  static func way(sides: [Double], gaps: [Double], end: Double?, top: Double = 34, least: [Double] = []) -> Way {
    var y = top, stops: [Double] = [], turns: [Spot] = []
    for n in sides.indices {
      stops.append(y)
      if sides[n] <= 0 || sides[n] >= 1 || n == 0 { turns.append(Spot(sides[n], y)) }
      let gap = gaps.indices.contains(n) ? gaps[n] : 0, wants = least.indices.contains(n) && n < sides.count - 1 ? least[n] : 0
      if n < sides.count - 1 || gap > 0 { y += max(gap, wants) }
    }
    if let end, let last = stops.last, y > last { turns.append(Spot(end, y)) } else if let last = stops.last, turns.last?.y != last { turns.append(Spot(sides[sides.count - 1], last)) }
    return Way(stops: stops, turns: turns)
  }
  /// The same trip as its small picture: the same turns with everything between them left out, three of them at the most, spread over its height. With nothing booked it’s straight down.
  static func road(_ way: Way) -> [Spot] {
    let top = 4.5, foot = 32.0
    var all: [Double] = []
    for n in way.turns.indices {
      let x = way.turns[n].x
      // (where it stays, it’s in one place twice: as it comes and as it goes)
      if all.count < 2 || all[all.count - 1] != x || all[all.count - 2] != x { all.append(x) }
    }
    guard all.count > 1 else { return [Spot(19, top), Spot(19, foot)] }
    // (the way home is never what’s left out)
    if all.count > 5 { all = Array(all.prefix(3)) + Array(all.suffix(2)) }
    // going across takes a little more of it than staying
    let steps = all.indices.dropFirst().map { all[$0] == all[$0 - 1] ? 8.5 : 9.5 }, whole = steps.reduce(0, +)
    if !all.contains(where: { $0 != all[0] }) { return [Spot(19, top), Spot(19, foot)] }
    var y = top, out = [Spot(7 + 24 * RoomsSums.within(all[0]), top)]
    for (n, step) in steps.enumerated() {
      y += step * (foot - top) / whole
      out.append(Spot(7 + 24 * RoomsSums.within(all[n + 1]), y))
    }
    return out
  }

  // MARK: A note

  /// Its own words as marks, for the small picture: how wide each is, in three rows. One that won’t fit ends the row before it, and there are three to a row at most.
  static func marks(name: String, words: String) -> [[Double]] {
    let title = name.split(whereSeparator: \.isWhitespace).map(\.count), said = words.split(whereSeparator: \.isWhitespace).prefix(12).map(\.count)
    let first = row(title, per: 1.95), second = row(said, per: 2.05)
    return [first, second, row(Array(said.dropFirst(second.count)), per: 2.05)]
  }
  private static func row(_ all: [Int], per: Double) -> [Double] {
    var out: [Double] = [], x = 0.0
    for long in all {
      let wide = min(38, max(5.4, Double(long) * per))
      if out.count == 3 || x > 0 && x + wide > 38 { break }
      out.append(wide)
      x += wide + 3
    }
    return out
  }

  // MARK: A list

  /// The large ring: how lit a piece is on Fitness’s scale, from pink at the top round to orange.
  static func hue(_ n: Int, of all: Int) -> Double { all > 1 ? 0.6 + Double(n) / Double(all - 1) * 0.4 : 1 }
  /// As many as can be counted. More of them, and it’s one ring, filled by its share.
  static let pieces = 24

  // MARK: The month

  /// Where the next bill’s ring is on the small line: as near its day as leaves 2 clear of today’s dot.
  static func bill(_ at: Double, today: Double) -> Double { min(35.6, max(RoomsSums.within(at) * 35.5, today + 10.05)) }

  // MARK: The faces

  /// How wide each is and how far apart they are: whoever’s waiting is larger, and the rest are all of a size. Four or five of them are smaller so that they fit; with nothing new they’re the same.
  static func faces(_ count: Int, isQuiet: Bool, room: Double) -> (first: Double, rest: Double, gap: Double) {
    if isQuiet { return count > 3 ? (56, 56, min(34, max(8, (room - 56 * Double(count)) / Double(max(1, count - 1))))) : (72, 72, 34) }
    return count > 4 ? (84, 44, 8) : count > 3 ? (84, 50, 14) : (104, 72, 17)
  }

  // MARK: The covers

  /// How far through them a finger is: one to every 120 points, giving a little at either end.
  static func through(_ x: Double, from: Int, count: Int) -> Double {
    let to = Double(from) - x / 120, last = Double(max(0, count - 1))
    if to < 0 { return -RoomsSums.gives(-to * 120) / 120 }
    if to > last { return last + RoomsSums.gives((to - last) * 120) / 120 }
    return to
  }
  /// Where one stands that’s so many behind the one in front (under 0: it’s been passed, and goes off to the left): its left side, its top, and its size.
  struct Cover: Equatable {
    var x: Double
    var y: Double
    var wide: Double
    var tall: Double
    var round: Double
  }
  private static let rests = [Cover(x: 0, y: 0, wide: 194, tall: 262, round: 22), Cover(x: 106, y: 18, wide: 162, tall: 226, round: 19), Cover(x: 212, y: 38, wide: 130, tall: 186, round: 17), Cover(x: 306, y: 56, wide: 104, tall: 150, round: 15)]
  static func cover(_ behind: Double) -> Cover {
    guard behind > 0 else { return Cover(x: behind * 260, y: 0, wide: 194, tall: 262, round: 22) }
    let last = rests.count - 1, n = min(last, Int(behind)), next = min(last, n + 1), part = min(1, behind - Double(n)), a = rests[n], b = rests[next]
    func mix(_ from: Double, _ to: Double) -> Double { from + (to - from) * part }
    // (past the last place there is, they go on off to the right)
    let on = max(0, behind - Double(last)) * 94
    return Cover(x: mix(a.x, b.x) + on, y: mix(a.y, b.y), wide: mix(a.wide, b.wide), tall: mix(a.tall, b.tall), round: mix(a.round, b.round))
  }
}
