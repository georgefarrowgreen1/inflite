// A ride indoors: what the trainer’s to be told, from the session, their − and +, and their legs. It knows no Bluetooth and is told the time, so
// every rule of it can be tried. The phone’s half is RideRecorder (App) and Trainer (Native/Trainer).
import Foundation

enum InsideRide {
  /// The whole of it, off in one place: the page is told (`can.inside`), and then asks for nothing new.
  static let isOn = true
}

/// What they may ask of it while it’s on. `take`: hold the trainer again, once something else has had it.
enum InsideTurn: String { case easier, harder, take }

struct InsideBrain: Equatable {
  /// Per cent of what the session asks.
  static let step = 3.0, least = 70.0, most = 110.0
  /// Milliseconds: with neither turns nor watts for this long they’ve stopped; slow for this long and it’s too much for them; and turning again for this long they’re back.
  static let still = 5_000.0, slow = 3_000.0, back = 2_000.0
  /// Turns a minute, or watts, that are somebody pedalling. Either does: some trainers say nought turns for ever.
  static let turns = 30.0, push = 30.0
  /// Turns a minute: under the first the trainer’s winning, and it’s let go of until they’re over the second. (Not higher: a part may be ridden slowly on purpose.)
  static let low = 35.0, high = 50.0
  /// What’s known of their legs. Until they’ve first turned, and while nothing says, it’s `unknown`: nothing’s held then, and it’s never paused by itself.
  enum Legs { case unknown, turning, stopped }

  private(set) var percent: Double
  /// Never more than the session asks: they’re ill, or hurt.
  let isEasier: Bool
  private(set) var legs = Legs.unknown
  /// The trainer was winning, so nothing’s held until their legs are quick again.
  private(set) var isSlow = false
  /// Something here says how fast they turn, and not only nought.
  private var hasTurns = false
  private var turning: Double?, resting: Double?, slowly: Double?, quickly: Double?

  init(percent: Double = 100, isEasier: Bool) {
    self.isEasier = isEasier
    self.percent = min(isEasier ? 100 : Self.most, max(Self.least, percent.isFinite ? percent : 100))
  }

  /// Everything after is that much easier or harder, and not only the part that’s on.
  mutating func turn(_ to: InsideTurn) {
    switch to {
    case .easier: percent = max(Self.least, percent - Self.step)
    case .harder: percent = max(percent, min(isEasier ? 100 : Self.most, percent + Self.step))
    case .take: break
    }
  }

  /// What’s heard, once a second. True when it has changed.
  @discardableResult mutating func hear(at: Double, watts: Double?, cadence: Double?) -> Bool {
    let was = (legs, isSlow)
    legs = leg(at: at, watts: watts, cadence: cadence)
    isSlow = winning(at: at, cadence: cadence)
    return was.0 != legs || was.1 != isSlow
  }

  private mutating func leg(at: Double, watts: Double?, cadence: Double?) -> Legs {
    guard watts != nil || cadence != nil else {
      (turning, resting) = (nil, nil)
      return .unknown
    }
    if (cadence ?? 0) >= Self.turns || (watts ?? 0) >= Self.push {
      resting = nil
      turning = turning ?? at
      return at - (turning ?? at) >= Self.back ? .turning : legs
    }
    turning = nil
    resting = resting ?? at
    return legs == .turning && at - (resting ?? at) >= Self.still ? .stopped : legs
  }

  /// A trainer that’s holding watts gets heavier as legs slow, until they can’t.
  private mutating func winning(at: Double, cadence: Double?) -> Bool {
    guard let cadence else {
      (slowly, quickly) = (nil, nil)
      return false
    }
    hasTurns = hasTurns || cadence >= Self.turns
    guard hasTurns else { return false }
    slowly = cadence < Self.low ? slowly ?? at : nil
    quickly = cadence >= Self.high ? quickly ?? at : nil
    if let quickly, at - quickly >= Self.back { return false }
    if let slowly, at - slowly >= Self.slow { return true }
    return isSlow
  }

  /// They pressed Carry on: it isn’t paused by itself again until they’ve turned.
  mutating func carriedOn() {
    legs = .unknown
    (turning, resting) = (nil, nil)
  }

  /// What to hold now, or nil to hold nothing. `done`: how much of the part’s behind them, 0 to 1.
  func aim(_ watts: [Double]?, done: Double) -> Double? {
    guard legs == .turning, !isSlow, let watts, watts.count == 2 else { return nil }
    return Self.middle(watts[0], watts[1], done: done) * percent / 100
  }

  /// One that goes up or down as it goes is ridden along its slope, and any other in the middle of what it asks: the page’s own `between` (app/src/native/record-paper.ts).
  static func middle(_ a: Double, _ b: Double, done: Double) -> Double {
    b < a || b > a * 1.2 ? a + (b - a) * min(1, max(0, done)) : (a + b) / 2
  }
}
