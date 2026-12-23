// What a heart strap, a power meter and a cadence sensor say over Bluetooth, read as the standard writes it (and as the page
// reads it in a browser that can). One cut short is left out whole. No Bluetooth here, so it’s all tested without a sensor.
import Foundation

enum RideService: String, CaseIterable {
  case heart = "180D"
  case power = "1818"
  case cadence = "1816"

  /// The one thing each is asked to say, as it changes.
  var says: String { self == .heart ? "2A37" : self == .power ? "2A63" : "2A5B" }
  /// As the page knows it: hr, pwr or cad.
  var gives: String { self == .heart ? "hr" : self == .power ? "pwr" : "cad" }
}

struct RideBeat: Equatable {
  var hr: Double?
  var pwr: Double?
  /// turns of the crank so far, and when the last was, in 1,024ths of a second. Both go round.
  var turns: UInt16?
  var turned: UInt16?

  static func read(_ service: RideService, _ data: Data) -> RideBeat? {
    let b = [UInt8](data)
    func two(_ at: Int) -> UInt16? { at + 1 < b.count ? UInt16(b[at]) | UInt16(b[at + 1]) << 8 : nil }
    guard let first = b.first else { return nil }
    var out = RideBeat()
    switch service {
    case .heart:
      // (it knows whether it’s being worn, and it isn’t)
      if first & 6 == 4 { return out }
      guard let rate = first & 1 == 1 ? two(1).map(Double.init) : b.count > 1 ? Double(b[1]) : nil else { return nil }
      if (1...250).contains(rate) { out.hr = rate }
    case .power:
      guard let flags = two(0), let watts = two(2) else { return nil }
      let real = Double(Int16(bitPattern: watts))
      if real <= 4000 { out.pwr = max(0, real) }
      var at = 4 + (flags & 1 != 0 ? 1 : 0) + (flags & 4 != 0 ? 2 : 0) + (flags & 16 != 0 ? 6 : 0)
      if flags & 32 != 0 {
        out.turns = two(at)
        out.turned = two(at + 2)
        at += 4
      }
      for (bit, size) in [(64, 4), (128, 4), (256, 3), (512, 2), (1024, 2), (2048, 2)] as [(UInt16, Int)] where flags & bit != 0 { at += size }
      if at > b.count { return nil }
    case .cadence:
      let at = 1 + (first & 1 != 0 ? 6 : 0)
      if first & 2 != 0 {
        out.turns = two(at)
        out.turned = two(at + 2)
        if at + 4 > b.count { return nil }
      } else if at > b.count { return nil }
    }
    return out
  }
}

/// Turns a minute, from one report to the next.
struct RideCrank {
  private var was: (turns: UInt16, turned: UInt16)?
  /// when it last turned, by our clock, and how fast
  private var at = 0.0
  private var rate: Double?

  /// Nil until there’s something to say. A sensor goes on saying the same when it’s stopped, and that’s nought.
  mutating func take(_ beat: RideBeat, at now: Double) -> Double? {
    guard let turns = beat.turns, let turned = beat.turned else { return nil }
    guard let last = was else {
      was = (turns, turned)
      at = now
      return nil
    }
    if last == (turns, turned) {
      if now - at >= max(2000, 120_000 / max(1, rate ?? 60)) { rate = 0 }
      return rate
    }
    let took = Double(turned &- last.turned) / 1024, by = Double(turns &- last.turns), after = now - at, fast = took > 0 ? by / took * 60 : .infinity
    was = (turns, turned)
    at = now
    // (the first turn after a stop has the stop in it, and after a minute its clock has gone all the way round)
    if after < 4000, fast <= 250 { rate = fast } else if after >= 60_000 { rate = nil }
    return rate
  }
}
