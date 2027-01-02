import Foundation

/// What an indoor trainer says and is told, in the bytes of Bluetooth’s Fitness Machine Service. No Bluetooth here, so it’s all
/// tested without a trainer. The numbers in it are the standard’s own.
enum TrainerSums {
  static let service = "1826"
  static let data = "2AD2", point = "2AD9", range = "2AD8", features = "2ACC", status = "2ADA"

  /// Little end first, and nil past the end.
  struct Reader {
    let bytes: [UInt8]
    var at = 0

    init(_ data: Data) { bytes = [UInt8](data) }

    mutating func one() -> UInt8? {
      guard at < bytes.count else { return nil }
      at += 1
      return bytes[at - 1]
    }
    mutating func two() -> UInt16? {
      guard at + 2 <= bytes.count else { return nil }
      at += 2
      return UInt16(bytes[at - 2]) | UInt16(bytes[at - 1]) << 8
    }
    mutating func signed() -> Double? { two().map { Double(Int16(bitPattern: $0)) } }
    mutating func three() -> UInt32? {
      guard at + 3 <= bytes.count else { return nil }
      at += 3
      return UInt32(bytes[at - 3]) | UInt32(bytes[at - 2]) << 8 | UInt32(bytes[at - 1]) << 16
    }
    mutating func four() -> UInt32? {
      guard let low = two(), let high = two() else { return nil }
      return UInt32(low) | UInt32(high) << 16
    }
  }

  /// Indoor Bike Data. What it left out is nil.
  struct Bike: Equatable {
    /// Km an hour.
    var speed: Double?
    var averageSpeed: Double?
    /// Turns a minute.
    var cadence: Double?
    var averageCadence: Double?
    /// Metres.
    var distance: Double?
    var level: Double?
    var watts: Double?
    var averageWatts: Double?
    /// Kcal: so far, an hour, a minute.
    var energy: Double?
    var energyAnHour: Double?
    var energyAMinute: Double?
    var heart: Double?
    var effort: Double?
    /// Seconds.
    var elapsed: Double?
    var remaining: Double?

    /// One cut short is left out whole: what’s after the cut would be read as something else.
    static func read(_ data: Data) -> Bike? {
      var r = Reader(data), out = Bike()
      guard let flags = r.two() else { return nil }
      func has(_ bit: Int) -> Bool { flags & (1 << bit) != 0 }
      // (the first is the other way about: set, there’s more to come and no speed in this one)
      if !has(0) {
        guard let v = r.two() else { return nil }
        out.speed = Double(v) / 100
      }
      if has(1) {
        guard let v = r.two() else { return nil }
        out.averageSpeed = Double(v) / 100
      }
      if has(2) {
        guard let v = r.two() else { return nil }
        out.cadence = Double(v) / 2
      }
      if has(3) {
        guard let v = r.two() else { return nil }
        out.averageCadence = Double(v) / 2
      }
      if has(4) {
        guard let v = r.three() else { return nil }
        out.distance = Double(v)
      }
      if has(5) {
        guard let v = r.signed() else { return nil }
        out.level = v
      }
      if has(6) {
        guard let v = r.signed() else { return nil }
        // (a trainer that’s being turned backwards says less than nothing, and one that says this much is wrong)
        if v <= 4000 { out.watts = max(0, v) }
      }
      if has(7) {
        guard let v = r.signed() else { return nil }
        out.averageWatts = max(0, v)
      }
      if has(8) {
        guard let all = r.two(), let hour = r.two(), let minute = r.one() else { return nil }
        // (all ones is “not known”)
        out.energy = all == 0xFFFF ? nil : Double(all)
        out.energyAnHour = hour == 0xFFFF ? nil : Double(hour)
        out.energyAMinute = minute == 0xFF ? nil : Double(minute)
      }
      if has(9) {
        guard let v = r.one() else { return nil }
        out.heart = v == 0 ? nil : Double(v)
      }
      if has(10) {
        guard let v = r.one() else { return nil }
        out.effort = Double(v) / 10
      }
      if has(11) {
        guard let v = r.two() else { return nil }
        out.elapsed = Double(v)
      }
      if has(12) {
        guard let v = r.two() else { return nil }
        out.remaining = Double(v)
      }
      return out
    }
  }

  /// What it can be told to do.
  struct Can: Equatable {
    var power: Bool
    var slope: Bool

    static func read(_ data: Data) -> Can? {
      var r = Reader(data)
      guard r.four() != nil, let targets = r.four() else { return nil }
      return Can(power: targets & (1 << 3) != 0, slope: targets & (1 << 13) != 0)
    }
  }

  /// The watts it can hold, from and to. Nil for one that makes no sense.
  static func powers(_ data: Data) -> ClosedRange<Double>? {
    var r = Reader(data)
    guard let low = r.signed(), let high = r.signed(), r.two() != nil, high > 0, low < high else { return nil }
    return max(0, low)...min(high, 4000)
  }

  // MARK: What it’s told

  /// The words of the control point. Each is answered before the next is sent.
  enum Order: Equatable {
    /// Asked for once each time it’s joined: only what has hold of it may tell it anything.
    case take
    case start
    /// Paused: it stops holding anything and stays where it is.
    case pause
    case stop
    case power(Double)
    case slope(Double)

    var number: UInt8 {
      switch self {
      case .take: return 0x00
      case .start: return 0x07
      case .pause, .stop: return 0x08
      case .power: return 0x05
      case .slope: return 0x11
      }
    }

    var bytes: Data {
      switch self {
      case .take, .start: return Data([number])
      case .stop: return Data([number, 1])
      case .pause: return Data([number, 2])
      case .power(let watts): return Data([number] + TrainerSums.two(watts))
      case .slope(let grade):
        // No wind; the slope in hundredths of a per cent; tarmac’s rolling (0.0045); and the air for someone on the hoods (0.34 kg/m).
        return Data([number] + TrainerSums.two(0) + TrainerSums.two(grade * 100) + [45, 34])
      }
    }
  }

  /// Signed, little end first, and never more than fits.
  static func two(_ value: Double) -> [UInt8] {
    guard value.isFinite else { return [0, 0] }
    let v = UInt16(bitPattern: Int16(max(-32768, min(32767, value.rounded()))))
    return [UInt8(v & 0xFF), UInt8(v >> 8)]
  }

  enum Answer: Equatable { case done, cannot, wrong, failed, notOurs }

  /// What it says to an order, and which one.
  static func answer(_ data: Data) -> (to: UInt8, is: Answer)? {
    let b = [UInt8](data)
    guard b.count >= 3, b[0] == 0x80 else { return nil }
    switch b[2] {
    case 1: return (b[1], .done)
    case 2: return (b[1], .cannot)
    case 3: return (b[1], .wrong)
    case 5: return (b[1], .notOurs)
    default: return (b[1], .failed)
    }
  }

  /// What it says of itself, where that means it isn’t doing what it was last told.
  enum Turned: Equatable { case lost, reset, stopped }

  static func turned(_ data: Data) -> Turned? {
    switch data.first {
    case 0xFF?: return .lost
    case 0x01?: return .reset
    // (by hand, or by its safety key)
    case 0x02?, 0x03?: return .stopped
    default: return nil
    }
  }

  // MARK: How it stands with a ride

  /// `none`: there isn’t one, or it hasn’t been found yet. `taken`: something else has it, or it was stopped by hand, and it’s only held again when they
  /// press for it. `cannot`: it can’t hold watts.
  enum Stands: String { case none, on, away, taken, cannot }

  /// What an answer to an order means for a ride, or nil to go on. `misses`: how many running weren’t a yes.
  static func stands(after answer: Answer?, misses: Int) -> Stands? {
    switch answer {
    case .done?: return nil
    case .notOurs?: return .taken
    case .cannot?, .wrong?: return .cannot
    case .failed?, nil: return misses >= 3 ? .away : nil
    }
  }
  /// And what it says of itself. Some say they’ve stopped each time the wheel runs down, so with nothing held that means nothing; with something, it may
  /// be the safety key.
  static func stands(turned: Turned, isHolding: Bool) -> Stands? { turned == .stopped && !isHolding ? nil : .taken }
  /// Some say nought turns for ever, so that isn’t believed of somebody who’s pushing.
  static func turns(_ cadence: Double?, watts: Double?) -> Double? { cadence == 0 && (watts ?? 0) >= InsideBrain.push ? nil : cadence }

  // MARK: Keeping it safe

  /// Nothing steeper than a trainer’s made to feel, whichever it is.
  static let steepest = 25.0
  static let powersAnyway = 0.0...1500.0

  /// What’s asked for, within what it can do.
  static func within(_ aim: TrainerAim, _ range: ClosedRange<Double>?) -> TrainerAim {
    switch aim {
    case .watts(let w):
      let can = range ?? powersAnyway
      return .watts(w.isFinite ? max(can.lowerBound, min(can.upperBound, w)) : can.lowerBound)
    case .grade(let g): return .grade(g.isFinite ? max(-steepest, min(steepest, g)) : 0)
    case .free: return .free
    }
  }

  /// Watts a second that a power goes up by, and per cent a second that a slope does. Less is at once: nobody’s hurt by it getting easier.
  static let wattsASecond = 60.0, gradeASecond = 6.0

  /// A session ridden indoors comes on more slowly than a hill does: as it’s first held, after a pause or a drop, and from then on.
  static let gently = 10.0, steadily = 30.0

  /// The next thing to say on the way from what it holds to what’s wanted, `seconds` on from the last. The first of a kind sets
  /// off from what they’re doing now. `rise`: the watts a second it may go up by. `within`: what it can hold, as it refuses less than its least on the way
  /// up as surely as it refuses too much.
  static func ease(from: TrainerAim?, to: TrainerAim, watts now: Double?, seconds: Double, rise: Double = wattsASecond, within range: ClosedRange<Double>? = nil) -> TrainerAim {
    let by = max(0.05, min(1, seconds))
    switch to {
    case .free: return .free
    case .watts(let want):
      let at: Double
      if case .watts(let had)? = from { at = had } else { at = min(want, now ?? 0) }
      return .watts(min(want, max(max(at, 0) + rise * by, range?.lowerBound ?? 0)))
    case .grade(let want):
      let at: Double
      if case .grade(let had)? = from { at = had } else { at = min(want, 0) }
      return .grade(min(want, at + gradeASecond * by))
    }
  }

  static func order(_ aim: TrainerAim) -> Order {
    switch aim {
    case .watts(let w): return .power(w)
    case .grade(let g): return .slope(g)
    // (made flat and stopped, a trainer has nothing left on)
    case .free: return .stop
    }
  }

  /// Whether anything could be told apart between the two, so that it isn’t told the same again.
  static func same(_ a: TrainerAim?, _ b: TrainerAim?) -> Bool {
    switch (a, b) {
    case (.watts(let x)?, .watts(let y)?): return abs(x - y) < 0.5
    case (.grade(let x)?, .grade(let y)?): return abs(x - y) < 0.005
    case (.free?, .free?), (nil, nil): return true
    default: return false
    }
  }
}

/// No more often than this, and the last thing said always gets there.
struct TrainerPace {
  let every: Double
  private var last = -Double.infinity
  private var owed = false

  init(every: Double) { self.every = every }

  /// Something’s new. True: say it now.
  mutating func new(at now: Double) -> Bool {
    owed = true
    return due(at: now)
  }
  /// Asked now and then, for what was held back.
  mutating func due(at now: Double) -> Bool {
    guard owed, now - last >= every else { return false }
    last = now
    owed = false
    return true
  }
}
