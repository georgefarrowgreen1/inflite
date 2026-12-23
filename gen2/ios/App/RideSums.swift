// What a ride comes to: how long, how far, how much climbing. It’s worked out from the readings and the marks alone, by the
// page’s own rules (gpsStep in packages/fit/src/ride.js), so that the same ones always make the same ride, live or read back.
// Fixtures/ride.json holds both ends to it. Sources that can’t agree never make a climb between them: a barometer’s height and a
// satellite’s are each only compared with their own.
import Foundation

struct RideSums: Equatable {
  /// Where they last were that can be believed.
  struct Fix: Equatable { let lat, lon, time, acc: Double }
  /// `close`: a barometer said it
  private struct Height: Equatable { let ele: Double, close: Bool }

  let sport: String
  /// Counted so far, up to the last pause or the last reading. `now` adds what’s gone by since.
  private(set) var metres = 0.0
  private(set) var climb = 0.0
  /// how fast they were at the last fix, and how near that was
  private(set) var spd: Double?
  private(set) var acc: Double?
  /// when the last fix that counted came
  private(set) var found: Double?
  /// how far it was at the last lap
  private(set) var lapped = 0.0
  private(set) var on = false
  private var before = 0.0
  private var moved = 0.0
  /// when it last began or carried on, and what’s been counted to
  private var since = 0.0
  private var last = 0.0
  private var read: Double?
  private var fix: Fix?
  private var still = false
  /// the height climbing’s counted from
  private var from: Height?

  init(sport: String) { self.sport = sport }

  static func of(_ record: RideRecord, _ readings: [RideReading]) -> RideSums {
    var sums = RideSums(sport: record.ride.sport), marks = record.marks[...]
    for reading in readings {
      // (at the very same moment, it begins before a reading, and anything else that happened came after it)
      while let next = marks.first, next.at < reading.ms || next.at == reading.ms && [.start, .resume].contains(next.what) { sums.mark(next.what, at: next.at); marks.removeFirst() }
      sums.take(reading)
    }
    marks.forEach { sums.mark($0.what, at: $0.at) }
    return sums
  }

  mutating func mark(_ what: RideMark.What, at: Double) {
    switch what {
    case .start, .resume:
      if on { return }
      on = true
      since = at
      last = at
      // (whatever they did meanwhile isn’t part of it, so nothing’s joined to where they were)
      forget()
    case .pause, .end:
      guard on else { return }
      let now = self.now(at: at)
      before = now.ms
      moved = now.moving
      on = false
      forget()
    case .gap: fix = nil
    case .lap: lapped = metres
    case .low: break
    }
  }

  private mutating func forget() {
    fix = nil
    from = nil
    read = nil
    spd = nil
    still = false
  }

  /// Whether it counted for anything: one from while it was paused, or from before the last, doesn’t.
  @discardableResult mutating func take(_ r: RideReading) -> Bool {
    guard on, r.ms.isFinite, r.ms >= since, read.map({ r.ms > $0 }) ?? true else { return false }
    acc = r.acc ?? acc
    if let step = Self.step(fix, r, sport) {
      fix = step.fix
      metres += step.metres
      spd = step.spd
      still = step.spd == 0
      found = r.ms
    }
    if let ele = r.ele {
      // A barometer is true to a few tenths, and height from satellites to many metres.
      let close = (r.eleAcc ?? .infinity) <= 2
      if let was = from, was.close == close {
        if abs(ele - was.ele) >= (close ? 3 : 10) {
          climb += max(0, ele - was.ele)
          from = Height(ele: ele, close: close)
        }
      } else {
        from = Height(ele: ele, close: close)
      }
    }
    if !still || sport == "walk" { moved += r.ms - last }
    last = r.ms
    read = r.ms
    return true
  }

  /// Time less pauses, and how much of that they were moving for.
  func now(at: Double) -> (ms: Double, moving: Double) {
    guard on else { return (before, moved) }
    return (before + max(0, at - since), moved + (still && sport != "walk" ? 0 : max(0, at - last)))
  }

  /// `gpsStep`, with a run or a walk held to what legs can do.
  static func step(_ was: Fix?, _ r: RideReading, _ sport: String) -> (fix: Fix, metres: Double, spd: Double?)? {
    guard let lat = r.lat, let lon = r.lon, let acc = r.acc, [lat, lon, acc].allSatisfy(\.isFinite), abs(lat) <= 90, abs(lon) <= 180, (0...40).contains(acc),
      was.map({ r.ms > $0.time }) ?? true
    else { return nil }
    let now = Fix(lat: lat, lon: lon, time: r.ms, acc: acc), said = r.spd.flatMap { $0 >= 0 && $0 < 45 ? $0 : nil }
    guard let was, r.ms - was.time <= 12_000 else { return (now, 0, said) }
    let secs = (r.ms - was.time) / 1000, far = metres((was.lat, was.lon), (lat, lon))
    if far / secs > (sport == "run" ? 12 : sport == "walk" ? 4 : 45) { return nil }
    if let said, said < 0.6 { return (now, 0, 0) }
    if far < min(10, max(2, (acc + was.acc) * 0.4)), (said ?? 0) == 0 { return (was, 0, 0) }
    return (now, far, said ?? far / secs)
  }

  private static func metres(_ a: (Double, Double), _ b: (Double, Double)) -> Double {
    let rad = Double.pi / 180, up = sin((b.0 - a.0) * rad / 2), across = sin((b.1 - a.1) * rad / 2)
    return 12_742_000 * asin(min(1, (up * up + cos(a.0 * rad) * cos(b.0 * rad) * across * across).squareRoot()))
  }
}
