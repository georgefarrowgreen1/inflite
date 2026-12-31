import Foundation

/// The curves, petals, weeks and ribbon of Fitness’s seven, worked out by itself so that it can be tested. In points, from the top left corner of what they’re drawn in.
enum FitsLines {
  typealias Spot = FitsSums.Spot

  // MARK: A line through its points

  /// One bend of it, on from where the last one ended.
  struct Bend: Equatable {
    var first: Spot
    var second: Spot
    var to: Spot
  }
  /// Through every point, so that a dot always sits on it. It begins at the first. Between two it can go a little over or under both of them, as anything so round does: by .135
  /// of all the height there is at the very most, and by 12 of 214 on the made-up pages. So nothing goes by the points for how high it is between them (`height`), and `spots` leaves room.
  static func curve(_ all: [Spot], bend: Double = 0.18) -> [Bend] {
    all.indices.dropFirst().map { i in
      let before = all[max(0, i - 2)], from = all[i - 1], to = all[i], after = all[min(all.count - 1, i + 1)]
      return Bend(
        first: Spot(from.x + (to.x - before.x) * bend, from.y + (to.y - before.y) * bend), second: Spot(to.x - (after.x - from.x) * bend, to.y - (after.y - from.y) * bend), to: to)
    }
  }
  /// How far down the line itself is at any place across, bend and all. (Not the bend yet, only straight between two points)
  static func height(_ all: [Spot], at x: Double) -> Double? {
    guard let first = all.first, let last = all.last, x.isFinite else { return nil }
    guard x > first.x else { return first.y }
    guard x < last.x, let next = all.firstIndex(where: { $0.x >= x }), next > 0 else { return last.y }
    let a = all[next - 1], b = all[next]
    return b.x > a.x ? RoomsSums.between(a.y, b.y, (x - a.x) / (b.x - a.x)) : b.y
  }

  /// What’s between two lines, in pieces: a new one wherever they cross. `isOver`: the first is over the second.
  struct Between: Equatable {
    var isOver: Bool
    /// Along the one and back along the other.
    var edge: [Spot]
  }
  /// (all as one piece yet, by which is over the other for more of it)
  static func between(_ a: [Spot], _ b: [Spot]) -> [Between] {
    guard a.count > 1, b.count > 1 else { return [] }
    let over = zip(a, b).filter { $0.y < $1.y }.count
    return [Between(isOver: over * 2 >= min(a.count, b.count), edge: a + b.reversed())]
  }

  /// Both lines of a span as places in a picture, with what’s still to come: from the lowest there is in all of it to the highest, `clear` of the top and the foot, which
  /// is where the bends go. Where
  /// nothing’s known of how tired they’ll be, that line ends.
  static func spots(_ span: FitsSpan, wide: Double, tall: Double, clear: Double = 14) -> (fit: [Spot], tired: [Spot]) {
    let all = span.fit + span.tired.compactMap { $0 }
    guard let low = all.min(), let high = all.max() else { return ([], []) }
    let room = max(1, high - low), y = { (v: Double) in tall - clear - (v - low) / room * (tall - clear * 2) }
    let fit = zip(span.x, span.fit).map { Spot($0 * wide, y($1)) }
    let tired = zip(span.x, span.tired).compactMap { x, v in v.map { Spot(x * wide, y($0)) } }
    return (fit, tired)
  }

  // MARK: Petals

  /// How long a petal is beside its ghost: real figures are nearly all the most they could be, so it goes from .7 and not from nothing.
  static func share(_ at: Double) -> Double { 0.4 + 0.6 * RoomsSums.within((at - 0.7) / 0.3) }
  /// The outline of one, `angle` degrees round from the top. `share` is how much of `long` it is.
  static func petal(_ angle: Double, centre: Spot, long: Double, share: Double = 1) -> [Spot] {
    let part = RoomsSums.within(share), high = long * part, wide = long * 0.33 * (0.35 + 0.65 * part), steps = 40, a = angle * .pi / 180
    func half(_ side: Double, _ u: Double) -> Spot {
      let t = 1 - (1 - u) * (1 - u), out = t < 0.64 ? pow(sin(.pi * 0.5 * t / 0.64), 0.86) : max(0, 1 - pow((t - 0.64) / 0.36, 2)).squareRoot()
      let x = side * wide * out, y = high * 0.05 + t * high * 0.95
      return Spot(centre.x + x * cos(a) + y * sin(a), centre.y + x * sin(a) - y * cos(a))
    }
    return (0...steps).map { half(1, Double($0) / Double(steps)) } + (0...steps).map { half(-1, 1 - Double($0) / Double(steps)) }
  }
  /// Which of the six is under a finger. Nil in the middle, and beyond them.
  static func petal(under at: Spot, centre: Spot, long: Double) -> Int? {
    let x = at.x - centre.x, y = at.y - centre.y, far = (x * x + y * y).squareRoot()
    guard far >= 18, far <= long else { return nil }
    let turned = atan2(x, -y) * 180 / .pi
    return (Int((turned / 60).rounded()) + 6) % 6
  }
  /// Whether six labels, each so wide and tall, keep clear of the petals and of each other. (Only that they fit side by side yet)
  static func areClear(labels: [(wide: Double, tall: Double)], long: Double, wide: Double) -> Bool {
    let widest = labels.map(\.wide).max() ?? 0
    return widest * 2 + long * 0.66 <= wide
  }

  // MARK: Weeks

  static let weekGap = 3.9
  static func weekWide(_ count: Int, wide: Double) -> Double { count > 0 ? max(1, min(12.5, (wide - weekGap * Double(count - 1)) / Double(count))) : 0 }

  // MARK: The ride

  /// The way it went, seen from over one side of it: a place to each of the paper’s own.
  struct Ribbon: Equatable {
    /// On the ground, and as high over it as the road was.
    var ground: [Spot]
    var road: [Spot]
    /// The pieces of its wall in the order they’re drawn, the furthest first. Each is from its place to the next.
    var order: [Int]
  }
  /// (flat and from straight above yet, and never turned)
  static func ribbon(_ way: FitsRide.Way, wide: Double, tall: Double) -> Ribbon {
    let ground = zip(way.x, way.y).map { Spot($0 / 1000 * wide, $1 / 1000 * tall) }
    return Ribbon(ground: ground, road: ground, order: Array(0..<max(0, ground.count - 1)))
  }
  /// A place on any of its lists that may be between two.
  static func spot(_ all: [Spot], at place: Double) -> Spot? {
    guard !all.isEmpty, place.isFinite else { return nil }
    let at = min(Double(all.count - 1), max(0, place)), a = Int(at), b = min(all.count - 1, a + 1)
    return Spot(RoomsSums.between(all[a].x, all[b].x, at - Double(a)), RoomsSums.between(all[a].y, all[b].y, at - Double(a)))
  }
  /// The stop that’s nearest so far along it, 0 to 1.
  static func stop(_ stops: [FitsRide.Stop], near part: Double, count: Int) -> Int? {
    guard count > 1, part.isFinite else { return nil }
    let at = RoomsSums.within(part) * Double(count - 1)
    return stops.indices.min { abs(Double(stops[$0].at) - at) < abs(Double(stops[$1].at) - at) }
  }
}
