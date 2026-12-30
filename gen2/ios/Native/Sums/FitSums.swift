import Foundation

/// Something slid along by a finger: it’s where the finger puts it, and once let go it comes to rest by a spring that goes by the clock, so
/// that it can be caught again wherever it’s got to. In whatever it’s counted in (weeks, days), and seconds.
struct SlideSums: Equatable {
  let low: Double
  let high: Double
  private var from: Double
  private var to: Double
  private var speed = 0.0
  private var began: Double?
  /// How long it takes to come to rest, in seconds.
  private var lasts = 0.7
  /// The last places it was put, to know how fast it was going.
  private var recent: [Mark] = []

  private struct Mark: Equatable { var at, now: Double }
  private static let damp = 0.95
  /// How far past either end a finger can take it.
  private static let give = 0.45

  init(at: Double, low: Double, high: Double) {
    self.low = min(low, high)
    self.high = max(low, high)
    from = min(self.high, max(self.low, at))
    to = from
  }

  var isMoving: Bool { began != nil }

  func at(_ now: Double) -> Double {
    guard let began else { return from }
    let t = max(0, now - began), w = 2 * Double.pi / lasts, d = w * (1 - Self.damp * Self.damp).squareRoot(), x = from - to
    return to + exp(-Self.damp * w * t) * (x * cos(d * t) + (speed + Self.damp * w * x) / d * sin(d * t))
  }
  /// It’s as good as there.
  func isDone(_ now: Double) -> Bool {
    guard let began else { return true }
    return now - began > lasts * 1.7
  }

  /// A finger’s on it.
  mutating func hold(_ now: Double) {
    from = at(now)
    began = nil
    recent = [Mark(at: from, now: now)]
  }
  /// Put here. Past an end it gives, but less and less.
  mutating func put(_ place: Double, _ now: Double) {
    let past = place > high ? place - high : place < low ? place - low : 0
    from = place - past + (past == 0 ? 0 : past / (1 + abs(past)) * Self.give)
    recent.append(Mark(at: from, now: now))
    if recent.count > 6 { recent.removeFirst(recent.count - 6) }
  }
  /// Let go: on to the nearest whole one of where it was going.
  mutating func letGo(_ now: Double) {
    // (a finger that’s stopped before it’s lifted throws nothing)
    let quick = recent.filter { now - $0.now < 0.1 }
    var going = 0.0
    if let a = quick.first, let b = quick.last, b.now - a.now > 0.008 { going = (b.at - a.at) / (b.now - a.now) }
    go(to: (from + going * 0.22).rounded(), now, speed: going)
  }
  mutating func go(to place: Double, _ now: Double, speed: Double = 0, lasts: Double = 0.7) {
    from = at(now)
    to = min(high, max(low, place))
    self.speed = speed
    self.lasts = lasts
    began = now
    recent = []
  }
  mutating func rest() {
    from = to
    began = nil
  }
}

/// A season as the top of a range of hills: a week to each, and smooth from one to the next. `x` is in weeks.
struct LandSums: Equatable {
  /// 0 to 1.
  let weeks: [Double]

  init(_ weeks: [Double]) { self.weeks = weeks.map { min(1, max(0, $0.isFinite ? $0 : 0)) } }

  /// How high it is there. Past either end it goes on as it was there, a little lower.
  func at(_ x: Double) -> Double {
    guard let first = weeks.first, let last = weeks.last else { return 0 }
    if x <= 0 { return first * (1 + 0.12 * max(-3, x)) }
    let end = Double(weeks.count - 1)
    if x >= end { return last * (1 - 0.12 * min(3, x - end)) }
    let a = Int(x), k = x - Double(a), ease = k * k * (3 - 2 * k)
    return weeks[a] + (weeks[a + 1] - weeks[a]) * ease
  }
}

/// One beat of a heart, as a line has it: a small rise, the beat itself, and what comes after. `x` is how far through it is, 0 to 1.
enum BeatSums {
  static func line(_ x: Double) -> Double {
    let x = x - x.rounded(.down)
    func rise(_ at: Double, _ wide: Double, _ high: Double) -> Double {
      let far = (x - at) / wide
      return high * exp(-far * far)
    }
    return rise(0.18, 0.03, 0.12) + rise(0.30, 0.010, -0.14) + rise(0.325, 0.011, 1) + rise(0.352, 0.012, -0.26) + rise(0.55, 0.05, 0.24)
  }
  /// A heart that’s drawn: how large it is, that far through a beat.
  static func swell(_ x: Double) -> Double {
    let x = x - x.rounded(.down)
    return 1 + 0.16 * exp(-pow((x - 0.33) / 0.07, 2)) + 0.06 * exp(-pow((x - 0.52) / 0.08, 2))
  }
  /// Beats since any moment, at so many a minute.
  static func along(_ seconds: Double, rate: Double) -> Double { seconds * min(220, max(20, rate)) / 60 }
}

/// Held down for so long and it’s done. It goes by the clock, so a phone that’s busy can’t make it any longer or shorter.
struct HoldSums: Equatable {
  static let lasts = 1.1
  private(set) var began: Double?
  /// How full it was when it was let go of, and when: it empties from there.
  private var left = 0.0
  private var gone: Double?

  var isHeld: Bool { began != nil }

  /// 0 to 1.
  func part(_ now: Double) -> Double {
    if let began { return min(1, max(0, (now - began) / Self.lasts)) }
    guard let gone else { return 0 }
    return max(0, left - (now - gone) / 0.35)
  }
  mutating func press(_ now: Double) { if began == nil { began = now - part(now) * Self.lasts } }
  mutating func letGo(_ now: Double) {
    guard began != nil else { return }
    left = part(now)
    began = nil
    gone = now
  }
}
