import Foundation

/// The one scale of colour on Fitness’s seven, 0 easy to 1 hard, as figures: Parts/FitsInk.swift has it as colours. No lime, and gold is only ever the hard end of it. Pure, and tested.
enum FitsScale {
  struct Ink: Equatable {
    /// Each 0 to 1.
    var red: Double
    var green: Double
    var blue: Double
    var clear: Double = 1

    init(red: Double, green: Double, blue: Double, clear: Double = 1) {
      self.red = red
      self.green = green
      self.blue = blue
      self.clear = clear
    }
    init(_ hex: UInt32) { self.init(red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255, blue: Double(hex & 0xff) / 255) }
  }

  // MARK: Where things are on it

  static let easy = 0.04, hard = 0.84
  static let fit = 1.0, tired = 0.6
  /// How it felt, from the easiest.
  static let felt: [Double] = [0, 0.33, 0.6, 0.8, 1]

  static func of(_ phase: FitsRace.Phase) -> Double {
    switch phase {
    case .steady: return 0.04
    case .building: return 0.33
    case .easing: return 0.62
    case .race: return 0.96
    }
  }
  static func of(_ part: FitsReady.Made.Which) -> Double {
    switch part {
    case .sleep: return 0.04
    case .body: return 0.33
    case .legs: return 0.84
    }
  }
  static func of(_ nights: FitsReady.Nights.Which) -> Double {
    switch nights {
    case .asleep: return 0.04
    case .rest: return 0.6
    case .hrv: return 0.33
    }
  }
  /// Seven efforts that each have a name beside them, evenly from the easiest to the hardest.
  static func of(step: Int) -> Double { Double(min(7, max(1, step)) - 1) / 6 }
  /// A session’s seven zones: 1 to 3 easy, then harder. Nil for 0, what nobody knows the hardness of, which has no place on it and is drawn plain.
  static func of(zone: Int) -> Double? {
    switch zone {
    case ..<1: return nil
    case 1...3: return easy
    case 4: return hard
    case 5: return 0.92
    default: return 1
    }
  }

  // MARK: The colours

  private static let stops: [(at: Double, dark: UInt32, light: UInt32)] = [
    (0, 0x4f83ff, 0x2e68f5), (0.33, 0x8e74ff, 0x7656ee), (0.6, 0xf06896, 0xe84a7c), (0.8, 0xff8460, 0xf8683e), (1, 0xffbe5c, 0xfaa42c),
  ]

  static func ink(_ hard: Double, dark: Bool) -> Ink {
    let at = hard.isFinite ? min(1, max(0, hard)) : 0
    let next = stops.firstIndex { at <= $0.at } ?? stops.count - 1
    guard next > 0 else { return Ink(dark ? stops[0].dark : stops[0].light) }
    let a = stops[next - 1], b = stops[next]
    return mix(Ink(dark ? a.dark : a.light), Ink(dark ? b.dark : b.light), (at - a.at) / (b.at - a.at))
  }
  static func ink(zone: Int, dark: Bool) -> Ink { of(zone: zone).map { ink($0, dark: dark) } ?? plain(dark: dark) }

  /// What’s behind a picture where there’s nothing: how far an arc could go, a day of rest, a petal at its most.
  static func ghost(dark: Bool) -> Ink { dark ? Ink(red: 1, green: 1, blue: 1, clear: 0.1) : Ink(red: 0.314, green: 0.314, blue: 0.431, clear: 0.11) }
  /// The same grey, darker: what’s there, and nobody knows how hard it was.
  static func plain(dark: Bool) -> Ink { dark ? Ink(red: 1, green: 1, blue: 1, clear: 0.34) : Ink(red: 0.314, green: 0.314, blue: 0.431, clear: 0.42) }

  /// Between two, `part` of the way from the first.
  static func mix(_ a: Ink, _ b: Ink, _ part: Double) -> Ink {
    let t = part.isFinite ? min(1, max(0, part)) : 0
    return Ink(red: a.red + (b.red - a.red) * t, green: a.green + (b.green - a.green) * t, blue: a.blue + (b.blue - a.blue) * t, clear: a.clear + (b.clear - a.clear) * t)
  }
}
