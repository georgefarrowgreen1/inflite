// Whether someone’s still on their route, worked out a fix at a time as the page does (packages/fit/src/route/follow.ts), so
// that a locked phone can say when they leave it. Fixtures/follow.json holds both ends to it. Only the way itself is here:
// turns, climbs and places to stop are the page’s to show.
import Foundation

struct RideFollow {
  enum On: String { case before, on, off, done }
  struct Fix { let at, lat, lon, near: Double }
  struct Point { let lat, lon: Double }

  private(set) var on = On.before
  /// metres along it, and when they’re off it how far away it is
  private(set) var along = 0.0
  private(set) var away: Double?
  private(set) var against = false

  private let line: [Point]
  private let marks: [Double]
  private let all: Double
  private let loop: Bool

  /// the last fix that was believed, and where the last one found on the line was
  private var last: Fix?
  private var found: Point?
  /// fixes in a row that weren’t, and when the first was
  private var missed = 0
  private var since = 0.0
  /// where they turned to face the way they’re going, and that way
  private var from: Point?
  private var facing: Double?
  /// as near as it takes to be following it, once
  private var met = false
  private var ridden = 0.0
  /// whether they’re going back along it, and the furthest they’d got before, or have gone back since
  private var wrong = false
  private var mark = 0.0

  private static let rough = 50.0, reach = 100.0, off = 40.0, close = 25.0, behind = 50.0, ahead = 500.0, turned = 100.0, again = 30.0, fastest = 100.0
  private static let fixes = 3, seconds = 10.0

  /// Nil for a line that can’t be read, or goes nowhere.
  init?(_ encoded: String) {
    line = Self.decode(encoded)
    var sum = 0.0, marks = [0.0]
    for (a, b) in zip(line, line.dropFirst()) {
      sum += Self.apart(a, b)
      marks.append(sum)
    }
    guard line.count > 1, sum > 0 else { return nil }
    self.marks = marks
    all = sum
    loop = Self.apart(line[0], line[line.count - 1]) < 150
  }

  private struct Found { let along, off: Double, against, same: Bool }

  mutating func step(_ fix: Fix) {
    // (below zero is how iOS says it has no place at all)
    guard on != .done, (0...Self.rough).contains(fix.near), (fix.lat + fix.lon + fix.at).isFinite, last.map({ fix.at > $0.at }) ?? true else { return }
    let p = Point(lat: fix.lat, lon: fix.lon)
    // (somewhere they can’t have got to by now. What’s left to doubt in each fix is given to them)
    if let last, (Self.apart(Point(lat: last.lat, lon: last.lon), p) - fix.near - last.near) / ((fix.at - last.at) / 1000) * 3.6 > Self.fastest { return }
    last = fix
    if let was = from {
      if Self.apart(was, p) >= max(20, fix.near) {
        facing = Self.bearing(was, p)
        from = p
      }
    } else { from = p }
    let seen = Self.off + fix.near / 2, gone = found.map { Self.apart($0, p) } ?? 0

    if on == .before {
      if let f = anywhere(p), f.off <= Self.reach { join(f, p, gone) } else { leave(.before, nil) }
      return
    }
    // (as far on as they’ve gone since, or a tunnel would lose them)
    let was = along
    var f = find(p, max(0, was - Self.behind), min(all, was + Self.ahead + gone), nil) { abs($0 - was - gone) / 10 }
    if on == .on, let here = f, here.off <= (met ? seen : Self.reach) {
      // (there and back on one road, and they’re on the other half of it: the only sign is that they’re riding it the wrong
      // way, and the other the right one)
      var now = self
      now.join(here, p, gone)
      if now.against, let other = anywhere(p), other.same, other.off <= Self.close, abs(other.along - here.along) > Self.turned { now = self; now.join(other, p, gone) }
      self = now
      return
    }
    if on == .on, !met {
      if let again = anywhere(p), again.off <= Self.reach { join(again, p, gone) } else { leave(.before, nil) }
      return
    }
    if missed == 0 { since = fix.at }
    missed += 1
    let back = on == .off
    if missed < Self.fixes, !back { return }
    if f.map({ $0.off > (back ? Self.close : seen) }) ?? true { f = anywhere(p) }
    if let f, f.off <= (back ? Self.close : seen) { return join(f, p, gone) }
    if !back, fix.at - since < Self.seconds * 1000 { return }
    leave(.off, f?.off)
  }

  private mutating func leave(_ now: On, _ far: Double?) {
    on = now
    away = far
    against = false
    if now == .before { along = 0 }
  }

  private mutating func join(_ f: Found, _ p: Point, _ gone: Double) {
    let far = abs(f.along - along) > Self.ahead + gone || on != .on, best = wrong ? min(mark, f.along) : max(mark, f.along)
    let turned = !far && abs(f.along - best) >= (wrong ? Self.again : Self.turned)
    ridden += far || wrong ? 0 : max(0, f.along - mark)
    wrong = far ? false : wrong != turned
    mark = far || turned ? f.along : best
    found = p
    missed = 0
    met = met || f.off <= Self.off
    away = nil
    against = wrong
    along = f.along.rounded()
    on = .on
    // (the end is only the end for someone who’s ridden there: a loop’s is where it begins, and some set off from the wrong end)
    if f.along >= all * 0.95, Self.apart(p, line[line.count - 1]) <= 50, !wrong, ridden >= min(loop ? Self.ahead : Self.reach, all / 2) {
      on = .done
      along = all.rounded()
    }
  }

  /// Anywhere on it: sooner a little further on than a long way, sooner on than back, and never from a loop’s start to its end.
  private func anywhere(_ p: Point) -> Found? {
    let to = loop && ridden < Self.ahead && along < Self.ahead ? max(all / 2, all - Self.ahead) : all
    return find(p, 0, to, facing) { abs($0 - along) / all * 10 + ($0 < along - Self.behind ? 15 : 0) }
  }

  /// The best place on the line between two distances: near it, near where they’d be by now, and the way they’re facing.
  private func find(_ p: Point, _ from: Double, _ to: Double, _ facing: Double?, _ cost: (Double) -> Double) -> Found? {
    var best: Found?, least = Double.infinity, i = upTo(from) + 1
    while i < line.count, marks[i - 1] <= to {
      defer { i += 1 }
      let a = marks[i - 1], long = marks[i] - a
      if long == 0 { continue }
      let (x, y) = Self.flat(p, line[i - 1]), (u, v) = Self.flat(p, line[i]), dx = u - x, dy = v - y, square = dx * dx + dy * dy, l = square == 0 ? 1 : square
      let t = min((to - a) / long, 1, max((from - a) / long, 0, -(x * dx + y * dy) / l)), east = x + t * dx, north = y + t * dy
      let off = (east * east + north * north).squareRoot(), here = a + long * t
      let round = facing.map { abs(Self.wrap(atan2(dx, dy) * 180 / .pi - $0)) } ?? 90, against = round > 120, whole = off + cost(here) + (against ? 60 : 0)
      if whole < least {
        least = whole
        best = Found(along: here, off: off, against: against, same: round < 60)
      }
    }
    return best
  }

  /// The last of `marks` that’s no more than this, or the first.
  private func upTo(_ x: Double) -> Int {
    var low = 0, high = marks.count - 1
    while low < high {
      let middle = (low + high + 1) / 2
      if marks[middle] <= x { low = middle } else { high = middle - 1 }
    }
    return low
  }

  // MARK: On the ground (packages/fit/src/route/line.ts)

  /// An encoded polyline, to five places. Nothing at all when any of it can’t be read: half a line would send someone half the way.
  static func decode(_ s: String) -> [Point] {
    var out: [Point] = [], lat = 0, lon = 0, bytes = s.utf8.makeIterator(), next = bytes.next()
    func take() -> Int? {
      var v = 0, by = 0
      while let c = next.map({ Int($0) - 63 }), (0..<64).contains(c), by <= 25 {
        next = bytes.next()
        v |= (c & 31) << by
        by += 5
        if c < 32 { return v & 1 == 1 ? ~(v >> 1) : v >> 1 }
      }
      return nil
    }
    while next != nil {
      guard let up = take(), let across = take() else { return [] }
      lat += up
      lon += across
      guard abs(lat) <= 9_000_000, abs(lon) <= 18_000_000 else { return [] }
      out.append(Point(lat: Double(lat) / 1e5, lon: Double(lon) / 1e5))
    }
    return out
  }

  private static let rad = Double.pi / 180, earth = 6_371_000.0

  static func apart(_ a: Point, _ b: Point) -> Double {
    let up = sin((b.lat - a.lat) * rad / 2), across = sin((b.lon - a.lon) * rad / 2), s = up * up + cos(a.lat * rad) * cos(b.lat * rad) * across * across
    return 2 * earth * atan2(s.squareRoot(), max(0, 1 - s).squareRoot())
  }
  private static func wrap(_ lon: Double) -> Double {
    (-180...180).contains(lon) ? lon : ((lon + 180).truncatingRemainder(dividingBy: 360) + 360).truncatingRemainder(dividingBy: 360) - 180
  }
  /// Metres east and north of `o`.
  private static func flat(_ o: Point, _ p: Point) -> (Double, Double) {
    (wrap(p.lon - o.lon) * rad * earth * cos((o.lat + p.lat) / 2 * rad), (p.lat - o.lat) * rad * earth)
  }
  private static func bearing(_ a: Point, _ b: Point) -> Double {
    let (x, y) = flat(a, b)
    return (atan2(x, y) / rad + 360).truncatingRemainder(dividingBy: 360)
  }
}
