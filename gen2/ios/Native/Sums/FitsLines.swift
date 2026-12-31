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
  static func curve(_ all: [Spot], bend: Double = 0.18) -> [Bend] { all.indices.dropFirst().map { one(all, $0, bend) } }

  /// The bend that ends at `i`. A day beside a week would throw it back over itself, so neither end of it reaches past the middle: it only ever goes on across.
  private static func one(_ all: [Spot], _ i: Int, _ bend: Double) -> Bend {
    let from = all[i - 1], to = all[i], half = max(0, (to.x - from.x) / 2)
    func reach(_ a: Spot, _ b: Spot) -> Spot {
      let x = (b.x - a.x) * bend, part = x > half ? half / x : 1
      return Spot(x * part, (b.y - a.y) * bend * part)
    }
    let out = reach(all[max(0, i - 2)], to), back = reach(from, all[min(all.count - 1, i + 1)])
    return Bend(first: Spot(from.x + out.x, from.y + out.y), second: Spot(to.x - back.x, to.y - back.y), to: to)
  }

  /// How far down the line itself is at any place across, bend and all.
  static func height(_ all: [Spot], at x: Double, bend: Double = 0.18) -> Double? {
    guard let first = all.first, let last = all.last, x.isFinite else { return nil }
    guard x > first.x else { return first.y }
    guard x < last.x else { return last.y }
    // (the first place that isn’t before it)
    var low = 1, high = all.count - 1
    while low < high {
      let middle = (low + high) / 2
      if all[middle].x < x { low = middle + 1 } else { high = middle }
    }
    let from = all[low - 1], its = one(all, low, bend)
    guard its.to.x > from.x else { return its.to.y }
    var a = 0.0, b = 1.0
    for _ in 0..<26 {
      let middle = (a + b) / 2
      if along(middle, from.x, its.first.x, its.second.x, its.to.x) < x { a = middle } else { b = middle }
    }
    return along((a + b) / 2, from.y, its.first.y, its.second.y, its.to.y)
  }
  private static func along(_ t: Double, _ a: Double, _ b: Double, _ c: Double, _ d: Double) -> Double {
    let u = 1 - t
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
  }

  /// What’s between two lines, in pieces: a new one wherever they cross. `isOver`: the first is over the second.
  struct Between: Equatable {
    var isOver: Bool
    /// Along the one and back along the other.
    var edge: [Spot]
  }
  /// By the lines themselves and not their points, as far as both of them go.
  static func between(_ a: [Spot], _ b: [Spot], bend: Double = 0.18) -> [Between] {
    guard a.count > 1, b.count > 1, let start = a.first, let end = b.last else { return [] }
    let from = max(start.x, b[0].x), to = min(a[a.count - 1].x, end.x)
    guard to > from else { return [] }
    // (every place of either, and nine between each two)
    let marks = ([from, to] + (a + b).map(\.x).filter { $0 > from && $0 < to }).sorted()
    var places: [Double] = [from]
    for (left, right) in zip(marks, marks.dropFirst()) where right > left { places += (1...10).map { left + (right - left) * Double($0) / 10 } }
    var all: [Between] = [], over: Bool?, tops: [Spot] = [], feet: [Spot] = [], was: (x: Double, a: Double, b: Double)?
    func ends() {
      if let over, tops.count > 1 { all.append(Between(isOver: over, edge: tops + feet.reversed())) }
    }
    for x in places {
      guard let y = height(a, at: x, bend: bend), let z = height(b, at: x, bend: bend) else { continue }
      let now: Bool? = abs(y - z) < 1e-6 ? nil : y < z
      if let its = over, let now, now != its, let was {
        // (where they cross, by how far apart they are to either side of it)
        let before = abs(was.a - was.b), after = abs(y - z), part = before + after > 0 ? before / (before + after) : 0
        let cross = Spot(was.x + (x - was.x) * part, was.a + (y - was.a) * part)
        tops.append(cross)
        feet.append(cross)
        ends()
        tops = [cross]
        feet = [cross]
        over = now
      } else if over == nil { over = now }
      tops.append(Spot(x, y))
      feet.append(Spot(x, z))
      was = (x, y, z)
    }
    ends()
    return all
  }

  /// Both lines of a span as places in a picture, with what’s still to come: from the lowest there is in all of it to the highest, `clear` of the top and the foot, which is where
  /// the bends go (and never more than a quarter of it each, so that there’s always a picture between them). Where nothing’s known of how tired they’ll be, that line ends. One that never changes goes along the middle.
  static func spots(_ span: FitsSpan, wide: Double, tall: Double, clear: Double = 14) -> (fit: [Spot], tired: [Spot]) {
    let all = span.fit + span.tired.compactMap { $0 }, clear = max(0, min(clear, tall / 4))
    guard let least = all.min(), let most = all.max() else { return ([], []) }
    let room = max(1, most - least), low = least - (room - (most - least)) / 2, y = { (v: Double) in tall - clear - (v - low) / room * (tall - clear * 2) }
    let fit = zip(span.x, span.fit).map { Spot($0 * wide, y($1)) }
    let tired = zip(span.x, span.tired).compactMap { x, v in v.map { Spot(x * wide, y($0)) } }
    return (fit, tired)
  }
  /// The place that’s nearest so far across, 0 to 1.
  static func nearest(_ all: [Double], _ part: Double) -> Int {
    guard part.isFinite else { return 0 }
    return all.indices.min { abs(all[$0] - part) < abs(all[$1] - part) } ?? 0
  }
  /// One step along for somebody who can’t slide: about a twelfth of it.
  static func step(from at: Int, on: Bool, count: Int) -> Int { min(max(0, count - 1), max(0, at + (on ? 1 : -1) * max(1, Int((Double(count - 1) / 12).rounded())))) }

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
  /// Where the six are and how large, all by one number both ways: `scale` is 1 on an iPhone that’s 390 wide.
  struct Flower: Equatable {
    var scale: Double
    var tall: Double
    var centre: Spot
    var long: Double

    init(wide: Double, scale: Double) {
      self.scale = scale
      tall = 330 * scale
      centre = Spot(wide / 2, 172 * scale)
      long = 122 * scale
    }
  }
  /// The middles of six labels, each so wide and tall and in the petals’ order: the top one and the foot one in the middle, and the four at the sides on the page’s own edges,
  /// a little further up or down where they’d touch a petal. Nil where they can’t be kept clear of the petals and of each other.
  static func labels(_ all: [(wide: Double, tall: Double)], flower: Flower, wide: Double) -> [Spot]? {
    guard all.count == 6 else { return nil }
    let petals = (0..<6).map { petal(Double($0) * 60, centre: flower.centre, long: flower.long) }
    // (on a wide one they stay beside the petals)
    let room = min(wide, 440), left = (wide - room) / 2 + 16, right = (wide + room) / 2 - 16
    var set: [(spot: Spot, wide: Double, tall: Double)] = []
    for (n, one) in all.enumerated() {
      let isUp = n == 1 || n == 5, isSide = n % 3 != 0
      var spot = Spot(isSide ? (n < 3 ? right - one.wide / 2 : left + one.wide / 2) : flower.centre.x, isSide ? (isUp ? 84 : 236) * flower.scale : n == 0 ? 14 : flower.tall - 14), tries = isSide ? 20 : 0
      func isFree() -> Bool {
        petals.allSatisfy { !touches($0, spot, one.wide, one.tall) }
          && set.allSatisfy { abs($0.spot.x - spot.x) >= ($0.wide + one.wide) / 2 + 4 || abs($0.spot.y - spot.y) >= ($0.tall + one.tall) / 2 }
      }
      while !isFree() {
        guard tries > 0 else { return nil }
        tries -= 1
        spot.y += isUp ? -2 : 2
      }
      set.append((spot, one.wide, one.tall))
    }
    return set.map(\.spot)
  }
  /// Whether an outline comes within 2 of a box, or goes all round it.
  private static func touches(_ edge: [Spot], _ at: Spot, _ wide: Double, _ tall: Double) -> Bool {
    let x = wide / 2 + 2, y = tall / 2 + 2, sides = Array(zip(edge, edge.dropFirst() + edge.prefix(1)))
    let isInside = sides.filter { a, b in (a.y > at.y) != (b.y > at.y) && at.x < a.x + (at.y - a.y) / (b.y - a.y) * (b.x - a.x) }.count % 2 == 1
    return isInside || sides.contains { a, b in
      (0...3).contains { part in
        let t = Double(part) / 4
        return abs(RoomsSums.between(a.x, b.x, t) - at.x) < x && abs(RoomsSums.between(a.y, b.y, t) - at.y) < y
      }
    }
  }
  /// Whether six labels, each so wide and tall, keep clear of the petals and of each other.
  static func areClear(labels all: [(wide: Double, tall: Double)], long: Double, wide: Double) -> Bool { labels(all, flower: Flower(wide: wide, scale: long / 122), wide: wide) != nil }

  // MARK: Weeks

  static let weekGap = 3.9
  /// 12.5 for as many as there are to a race. A few by themselves are wider, so that they aren’t lost in the room they have, and a great many are as wide as fits.
  static func weekWide(_ count: Int, wide: Double) -> Double {
    guard count > 0 else { return 0 }
    return max(1, min(max(12.5, min(26, wide / Double(count) * 0.46)), (wide - weekGap * Double(count - 1)) / Double(count)))
  }
  /// The middle of one.
  static func week(_ at: Int, count: Int, wide: Double) -> Double { count > 0 ? wide / Double(count) * (Double(at) + 0.5) : 0 }
  /// Where words along one line begin, each under its own place, or drawn in from the end where there’s no more room. Nil: it’d touch the one before it, so it’s left out.
  static func names(_ all: [(at: Double, wide: Double)], wide: Double, gap: Double = 10) -> [Double?] {
    var free = -Double.infinity
    return all.map { one in
      let x = max(0, min(one.at, wide - one.wide))
      guard x >= free, one.wide <= wide else { return nil }
      free = x + one.wide + gap
      return x
    }
  }

  // MARK: The ride

  /// The way it went, seen from over one side of it: a place to each of the paper’s own.
  struct Ribbon: Equatable {
    /// On the ground, and as high over it as the road was.
    var ground: [Spot]
    var road: [Spot]
    /// How much larger things are there than in the middle, as it’s nearer.
    var near: [Double]
    /// The pieces of its wall in the order they’re drawn, the furthest first. Each is from its place to the next.
    var order: [Int]
  }
  /// What it’s drawn in, on an iPhone that’s 390 wide.
  static let ribbonRoom = (wide: 390.0, tall: 310.0)
  /// It’s 342 across, what goes down the page made .52 as long, the front of it a little nearer, and its walls from 17 tall to 91. North’s at the back, unless it’s taller than it’s
  /// wide: then it’s turned a quarter, with north to the left. With no heights it’s level. Scaled by one number both ways, in the middle of whatever it’s in.
  static func ribbon(_ way: FitsRide.Way, wide: Double, tall: Double) -> Ribbon {
    let count = min(way.x.count, way.y.count)
    guard count > 0, let x0 = way.x.min(), let x1 = way.x.max(), let y0 = way.y.min(), let y1 = way.y.max() else { return Ribbon(ground: [], road: [], near: [], order: []) }
    let isTurned = y1 - y0 > x1 - x0, most = max(x1 - x0, y1 - y0), unit = most > 0 ? 342 / most : 0
    var flat: [Spot] = [], near: [Double] = []
    for n in 0..<count {
      let x = (way.x[n] - (x0 + x1) / 2) * unit, y = (way.y[n] - (y0 + y1) / 2) * unit, across = isTurned ? y : x, down = isTurned ? -x : y, z = 1 + down * 0.0034 / 3.75
      flat.append(Spot(across * z, down * 0.52 * z))
      near.append(z)
    }
    // (the corners at the front of one as tall as it’s wide come out past the sides)
    let fit = min(1, 177 / max(1, flat.map { abs($0.x) }.max() ?? 1)), scale = min(wide / ribbonRoom.wide, tall / ribbonRoom.tall)
    let ground = flat.map { Spot(wide / 2 + $0.x * fit * scale, tall / 2 + (37 + $0.y * fit) * scale) }
    let road = ground.indices.map { n in Spot(ground[n].x, ground[n].y - (17 + 74 * RoomsSums.within(way.up?[n] ?? 0)) * near[n] * fit * scale) }
    let order = (0..<(count - 1)).sorted { ground[$0].y + ground[$0 + 1].y < ground[$1].y + ground[$1 + 1].y }
    return Ribbon(ground: ground, road: road, near: near, order: order)
  }
  /// A way with only a few places on it, with more between them round its bends. `times`: how many of these there are to one of its own.
  static func smooth(_ way: FitsRide.Way, least: Int = 200) -> (way: FitsRide.Way, times: Int) {
    let count = way.x.count
    guard count > 2, count < least, way.y.count == count else { return (way, 1) }
    let times = min(12, (least + count - 2) / (count - 1)), isClosed = way.loop && way.x[0] == way.x[count - 1] && way.y[0] == way.y[count - 1]
    var fine = FitsRide.Way(x: [way.x[0]], y: [way.y[0]], up: way.up.map { [$0[0]] }, hard: way.hard.map { [$0[0]] }, loop: way.loop)
    for i in 1..<count {
      let before = i > 1 ? i - 2 : isClosed ? count - 2 : 0, after = i < count - 1 ? i + 1 : isClosed ? 1 : i
      func at(_ all: [Double], _ t: Double) -> Double { along(t, all[i - 1], all[i - 1] + (all[i] - all[before]) * 0.18, all[i] - (all[after] - all[i - 1]) * 0.18, all[i]) }
      for n in 1...times {
        let t = Double(n) / Double(times)
        fine.x.append(at(way.x, t))
        fine.y.append(at(way.y, t))
        if let up = way.up { fine.up?.append(RoomsSums.within(at(up, t))) }
        if let hard = way.hard { fine.hard?.append(part(hard, Double(i - 1) + t)) }
      }
    }
    return (fine, times)
  }
  /// How hard it was at a place that may be between two. Nil where the nearest one isn’t known.
  static func part(_ all: [Double?], _ place: Double) -> Double? {
    guard !all.isEmpty, place.isFinite else { return nil }
    let at = min(Double(all.count - 1), max(0, place)), a = Int(at), b = min(all.count - 1, a + 1), t = at - Double(a)
    if let x = all[a], let y = all[b] { return RoomsSums.between(x, y, t) }
    return t < 0.5 ? all[a] : all[b]
  }
  /// How high the hills are there, of so tall: never nothing, as there’s always the road.
  static func hill(_ up: Double?, tall: Double) -> Double { tall * (15 + 66 * RoomsSums.within(up ?? 0)) / 95 }
  /// The middle of a label by something on the picture: `by` from it, on the other side of it where there’s no room on that one, and never off the edge.
  static func tag(at: Spot, by: Spot, wide: Double, tall: Double, room: (wide: Double, tall: Double), edge: Double = 8) -> Spot {
    func inside(_ v: Double, _ size: Double, _ all: Double) -> Bool { v - size / 2 >= edge && v + size / 2 <= all - edge }
    func held(_ v: Double, _ size: Double, _ all: Double) -> Double { max(edge + size / 2, min(v, all - edge - size / 2)) }
    // (one that’s straight beside it may only change sides)
    let isBeside = abs(by.x) > abs(by.y) * 2
    let x = isBeside && !inside(at.x + by.x, wide, room.wide) && inside(at.x - by.x, wide, room.wide) ? at.x - by.x : at.x + by.x
    let y = !isBeside && !inside(at.y + by.y, tall, room.tall) ? at.y - by.y : at.y + by.y
    return Spot(held(x, wide, room.wide), held(y, tall, room.tall))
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

  // MARK: Said aloud

  /// “7 h 55” as it’s said: “7 hours 55”. For what has no words of its own.
  static func spoken(_ text: String) -> String {
    let long = ["h": "hour", "min": "minute", "s": "second", "W": "watt"]
    var was: Substring = ""
    return text.split(separator: " ", omittingEmptySubsequences: false).map { word in
      defer { was = word }
      let end = word.last.map { ".,".contains($0) } == true ? String(word.suffix(1)) : ""
      guard let its = long[String(word.dropLast(end.count))], Double(was) != nil else { return String(word) }
      return its + (was == "1" ? "" : "s") + end
    }.joined(separator: " ")
  }
}
