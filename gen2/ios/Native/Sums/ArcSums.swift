import Foundation

/// The sun’s way over the lake, on Today: where it is at each hour, and where the day’s things are along it. Pure, and tested.
struct ArcSums: Equatable {
  /// It’s drawn from five in the morning to midnight. Before that the sun waits at its start.
  static let first = 5.0
  static let last = 24.0
  /// The hour it’s highest at.
  private static let noon = 12.2
  /// (the lowest of it is its end, at midnight)
  private static let lowest = 1 - cos((last - noon) * .pi / (last - first))

  /// Between its two ends, and from its top to its lower end.
  let width: Double
  let height: Double

  func along(_ hour: Double) -> Double { width * (min(Self.last, max(Self.first, hour)) - Self.first) / (Self.last - Self.first) }
  func down(_ hour: Double) -> Double {
    let h = min(Self.last, max(Self.first, hour))
    return height * (1 - cos((h - Self.noon) * .pi / (Self.last - Self.first))) / Self.lowest
  }
  /// The hour a finger’s at, to five minutes, and never quite midnight.
  func hour(_ x: Double) -> Double {
    let k = min(1, max(0, x / max(1, width)))
    return min(Self.last - 1.0 / 12, ((Self.first + k * (Self.last - Self.first)) * 12).rounded() / 12)
  }

  /// The hour, as it’s said everywhere in InFlite.
  static func clock(_ hour: Double) -> String {
    let minutes = Int((hour * 60).rounded()) % 1440
    let m = minutes < 0 ? minutes + 1440 : minutes
    return String(format: "%02d:%02d", m / 60, m % 60)
  }

  // MARK: - The day’s things

  struct Place: Equatable {
    /// Which of them.
    var at: Int
    var x: Double
    var y: Double
  }

  /// Each as near its own time as it can be with room to press it. Where there are too many for that, the ones still to come are kept
  /// first, soonest first, and then the latest of those that have been. (They’re all in the lists as well.)
  func beads(_ hours: [Double], now: Double, apart: Double = 44, most: Int = 8) -> [Place] {
    let room = min(most, Int(width / apart) + 1)
    let all = hours.indices.sorted { hours[$0] == hours[$1] ? $0 < $1 : hours[$0] < hours[$1] }
    let kept = Array(all.filter { hours[$0] >= now }.prefix(room))
    let been = Array(all.filter { hours[$0] < now }.suffix(max(0, room - kept.count)))
    let some = been + kept
    // (as little moved in all as can be: neighbours that are too near are put side by side about the middle of where they’d be)
    var pools: [(sum: Double, n: Double)] = []
    for (i, which) in some.enumerated() {
      pools.append((along(hours[which]) - Double(i) * apart, 1))
      while pools.count > 1, pools[pools.count - 2].sum / pools[pools.count - 2].n >= pools[pools.count - 1].sum / pools[pools.count - 1].n {
        let end = pools.removeLast()
        pools[pools.count - 1].sum += end.sum
        pools[pools.count - 1].n += end.n
      }
    }
    let end = max(0, width - Double(max(0, some.count - 1)) * apart)
    let starts = pools.flatMap { pool in Array(repeating: min(end, max(0, pool.sum / pool.n)), count: Int(pool.n)) }
    return some.enumerated().map { i, which in
      let x = starts[i] + Double(i) * apart
      return Place(at: which, x: x, y: down(Self.first + x / max(1, width) * (Self.last - Self.first)))
    }
  }

  /// How much of one is seen, 0 to 1: it steps back for the sun, and for the words under the sun. All from the way’s own corner; `tag` is the
  /// middle of those words and half of how wide and high they are.
  static func seen(_ place: Place, sun: (x: Double, y: Double), tag: (x: Double, y: Double, wide: Double, high: Double)) -> Double {
    let far = ((place.x - sun.x) * (place.x - sun.x) + (place.y - sun.y) * (place.y - sun.y)).squareRoot()
    let clear = min(1, max(0, (far - 26) / 12))
    let across = (abs(place.x - tag.x) - tag.wide - 14) / 10, below = (abs(place.y - tag.y) - tag.high - 14) / 8
    return min(clear, min(1, max(0, max(across, below))))
  }

  /// Which is next at an hour: the first that hasn’t begun by then. Nil when there’s none.
  static func next(_ hours: [Double], at hour: Double) -> Int? {
    hours.indices.filter { hours[$0] >= hour - 0.01 }.min { hours[$0] == hours[$1] ? $0 < $1 : hours[$0] < hours[$1] }
  }

  // MARK: - The wheel of them under it

  /// The hour of each of the wheel’s rows, and the row it rests at. Today it rests at what’s next, and there the hour is now: the sun’s where it is, and goes on
  /// from there either way. `after`: its last row is the end of the day. `hours` are in order.
  static func wheel(_ hours: [Double], now: Double?, after: Bool) -> (hours: [Double], rest: Int) {
    var all = hours.map { min(last - 1.0 / 12, max(first, $0)) }
    if after { all.append(min(last - 1.0 / 12, max(22, (all.last ?? 0) + 1))) }
    guard let now, !all.isEmpty else { return (all, 0) }
    let rest = next(hours, at: now) ?? all.count - 1
    all[rest] = min(rest + 1 < all.count ? all[rest + 1] : last - 1.0 / 12, max(rest > 0 ? all[rest - 1] : first, now))
    return (all, rest)
  }
  /// The hour when it’s been turned so many rows, and part of one.
  static func hour(turned: Double, _ hours: [Double]) -> Double? {
    guard let end = hours.indices.last else { return nil }
    let at = min(Double(end), max(0, turned)), i = min(end, Int(at)), j = min(end, i + 1)
    return hours[i] + (hours[j] - hours[i]) * (at - Double(i))
  }
  /// How many rows it’s turned at an hour.
  static func turned(_ hour: Double, _ hours: [Double]) -> Double {
    guard let end = hours.indices.last, hour >= hours[0] else { return 0 }
    guard let i = hours.indices.last(where: { hours[$0] <= hour }), i < end else { return Double(end) }
    return Double(i) + (hour - hours[i]) / (hours[i + 1] - hours[i])
  }

  // MARK: - A day’s own sky, along its hours

  /// Red, green and blue, 0 to 1, of the sky at an hour: by its cloud, its rain and its snow, gold as the sun comes and goes, and dark without it.
  static func colour(_ hour: Double, _ hours: [Sky], up: Double?, down: Double?) -> (Double, Double, Double) {
    typealias Tint = (Double, Double, Double)
    func tint(_ h: Int) -> Tint { (Double((h >> 16) & 0xff) / 255, Double((h >> 8) & 0xff) / 255, Double(h & 0xff) / 255) }
    func mix(_ a: Tint, _ b: Tint, _ k: Double) -> Tint {
      let k = min(1, max(0, k))
      return (a.0 + (b.0 - a.0) * k, a.1 + (b.1 - a.1) * k, a.2 + (b.2 - a.2) * k)
    }
    let sky = SceneSums.sky(hours, at: hour), cloud = sky?.cloud ?? 0.3, up = up ?? 6.5, down = down ?? 20
    var its = mix(tint(0x7fb8e8), tint(0xb3bfcc), cloud * cloud)
    its = mix(its, tint(0x647a93), (sky?.rain ?? 0) / 1.2)
    its = mix(its, tint(0xdfe7f0), (sky?.snow ?? 0) / 0.8)
    let near = min(abs(hour - up), abs(hour - down))
    its = mix(its, tint(0xf09a6a), (1 - near / 1.8) * (1 - 0.75 * cloud))
    return mix(its, tint(0x2c3260), max(up - 0.3 - hour, hour - down - 0.3) / 1.4)
  }

  // MARK: - How warm it is then

  /// Whether they read it in Celsius, by what the page has said of an hour that’s known. Nil: it hasn’t said.
  static func isCelsius(_ said: [(at: Double, temp: String)], _ hours: [Sky]) -> Bool? {
    for one in said {
      guard let sky = hours.first(where: { $0.at == one.at }), let n = Int(one.temp.replacingOccurrences(of: "−", with: "-").filter { $0 == "-" || $0.isNumber }) else { continue }
      if n == Int(sky.temp.rounded()) { return true }
      if n == Int((sky.temp * 1.8 + 32).rounded()) { return false }
    }
    return nil
  }
  /// At an hour there’s weather for, as it’s written everywhere in InFlite. Nil for any other.
  static func warmth(_ hour: Double, _ hours: [Sky], celsius: Bool) -> String? {
    guard let first = hours.first, let last = hours.last, hour >= first.at, hour <= last.at + 1, let sky = SceneSums.sky(hours, at: hour) else { return nil }
    let n = Int((celsius ? sky.temp : sky.temp * 1.8 + 32).rounded())
    return "\(n < 0 ? "−" : "")\(abs(n))°"
  }

  /// Whether the moon’s there and not the sun. Where nobody’s said when the sun’s up, it’s as near as a picture need be.
  static func isMoon(_ hour: Double, up: Double?, down: Double?) -> Bool {
    let from = up ?? 6.5, to = down ?? 20
    let end = to > from ? to : to + 24
    let h = hour < from && hour + 24 <= end + 0.35 ? hour + 24 : hour
    return h < from - 0.35 || h > end + 0.35
  }
}
