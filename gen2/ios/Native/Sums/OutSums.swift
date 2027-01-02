import Foundation

/// The road ahead as a ridge: the hills there’s room for, where they are on them, and how steep each piece is. Everything’s 0 to 1 across, and 0 to 1 up. Pure, and tested.
struct OutRidge: Equatable {
  enum Steep: Int { case flat, some, much, most }
  struct Place: Equatable {
    var x: Double
    var y: Double
    var steep: Steep = .flat
    var isBehind = false
  }

  let places: [Place]
  /// Where they are along it.
  let me: Place
  /// Where a word on the climb goes, if it’s in sight.
  let top: Place?

  /// How much of what’s shown is behind them, moving.
  static let behind = 0.2
  /// Metres up that fill it: a flat road looks flat.
  static let least = 60.0

  init?(_ hills: OutPart.Hills, across: Int = 72, least: Double = Self.least) {
    let h = hills.heights.filter(\.isFinite)
    guard h.count > 1, h.count == hills.heights.count, hills.far > 0, hills.shows > 0, across > 2 else { return nil }
    let shows = min(hills.far, hills.shows), at = hills.far * min(1, max(0, hills.along))
    let from = min(max(0, at - shows * Self.behind), hills.far - shows)
    func high(_ metres: Double) -> Double { Self.height(h, metres / hills.far) }
    let marks = (0...across).map { from + shows * Double($0) / Double(across) }, ups = marks.map(high)
    let low = ups.min() ?? 0, span = max(least, (ups.max() ?? 0) - low)
    // (over a long way each piece is long, and over a short one the heights aren’t good for less than this)
    let round = max(60, shows / Double(across))
    places = zip(marks, ups).map { metres, up in
      let a = max(0, metres - round), b = min(hills.far, metres + round)
      return Place(x: (metres - from) / shows, y: (up - low) / span, steep: Self.steep(b > a ? (high(b) - high(a)) / (b - a) * 100 : 0), isBehind: metres < at)
    }
    me = Place(x: (at - from) / shows, y: (high(at) - low) / span)
    top = hills.top.flatMap { mark in
      let metres = mark.at * hills.far, x = (metres - from) / shows
      return x > 0 && x <= 1 ? Place(x: x, y: (high(metres) - low) / span) : nil
    }
  }

  /// `part`: 0 to 1 of the way along evenly spaced heights.
  static func height(_ all: [Double], _ part: Double) -> Double {
    guard let first = all.first else { return 0 }
    guard all.count > 1 else { return first }
    let x = min(1, max(0, part)) * Double(all.count - 1), i = min(all.count - 2, Int(x))
    return all[i] + (all[i + 1] - all[i]) * (x - Double(i))
  }
  static func steep(_ percent: Double) -> Steep { percent > 9 ? .most : percent > 6 ? .much : percent > 3 ? .some : .flat }
}

/// Water between two lines: how high it stands for the watts there are, as a part of the space between the lines. Pure, and tested.
enum OutLevel {
  /// 0 is the lower line and 1 the upper. It goes past both, less and less, so that it’s never off the page.
  static func of(_ watts: Double, low: Double, high: Double) -> Double {
    guard high > low else { return 0.5 }
    let part = (watts - low) / (high - low)
    if part < 0 { return -1.7 * (1 - exp(part / 1.7)) }
    return part > 1 ? 1 + 0.8 * (1 - exp((1 - part) / 0.8)) : part
  }
  static func isEnough(_ watts: Double, low: Double) -> Bool { watts >= low }
}

/// A line in two: what’s behind them and what’s ahead. Pure, and tested.
enum OutLine {
  /// The piece of it from one part to another, 0 to 1.
  static func cut(_ line: LineSums, _ from: Double, _ to: Double) -> [LineSums.Point] {
    let a = line.length * min(1, max(0, from)), b = line.length * min(1, max(0, to))
    guard b > a else { return [] }
    let inside = line.points.indices.filter { line.marks[$0] > a && line.marks[$0] < b }.map { line.points[$0] }
    return [line.at(a)] + inside + [line.at(b)]
  }
  /// It drawn as big as it’ll go in a space, the right way up and in its own shape: each point in that space.
  static func fit(_ points: [LineSums.Point], width: Double, height: Double) -> [(x: Double, y: Double)] {
    guard points.count > 1, width > 0, height > 0 else { return [] }
    let mid = points.reduce(0) { $0 + $1.lat } / Double(points.count), narrow = cos(mid * .pi / 180), first = points[0]
    let flat = points.map { (x: LineSums.wrap($0.lon - first.lon) * narrow, y: first.lat - $0.lat) }
    let xs = flat.map(\.x), ys = flat.map(\.y), left = xs.min() ?? 0, top = ys.min() ?? 0, wide = (xs.max() ?? 0) - left, tall = (ys.max() ?? 0) - top
    let k = min(wide > 0 ? width / wide : .infinity, tall > 0 ? height / tall : .infinity)
    guard k.isFinite else { return [] }
    return flat.map { (x: ($0.x - left) * k + (width - wide * k) / 2, y: ($0.y - top) * k + (height - tall * k) / 2) }
  }
}

/// Which face of the page they’re on. A climb or a part of a session has it as it begins, and as it ends they’re back where the page would open. Pure, and tested.
struct OutFaces: Equatable {
  private(set) var all: [OutPart.Face]
  private(set) var on: OutPart.Face

  init(_ all: [OutPart.Face]) {
    self.all = all.isEmpty ? [.road] : all
    on = self.all[0]
  }
  mutating func become(_ now: [OutPart.Face]) {
    guard !now.isEmpty, now != all else { return }
    let isNew = now[0] != all[0] && !all.contains(now[0])
    all = now
    if isNew || !now.contains(on) { on = now[0] }
  }
  mutating func step(_ by: Int) {
    guard let i = all.firstIndex(of: on), all.indices.contains(i + by) else { return }
    on = all[i + by]
  }
  mutating func show(_ face: OutPart.Face) { if all.contains(face) { on = face } }
}

/// What VoiceOver says of a ride indoors that the eye has from where things are. Pure, and tested.
enum InsideSaid {
  /// "1:42 to go", said as a time that’s left and not as one of the day: "1 minute 42 to go".
  static func left(_ words: String) -> String {
    let bits = words.split(separator: " ", maxSplits: 1), clock = bits.first.map { $0.split(separator: ":").map { Int($0) } } ?? []
    guard clock.count == 2 || clock.count == 3, clock.allSatisfy({ $0 != nil }) else { return words }
    let n = clock.compactMap { $0 }, rest = bits.count > 1 ? " \(bits[1])" : "", m = n[n.count - 2], s = n[n.count - 1]
    func of(_ n: Int, _ one: String) -> String { "\(n) \(one)\(n == 1 ? "" : "s")" }
    var all = n.count == 3 && n[0] > 0 ? [of(n[0], "hour")] : []
    if m > 0 { all.append(of(m, "minute")) }
    if s > 0 || all.isEmpty { all.append(all.isEmpty ? of(s, "second") : "\(s)") }
    return all.joined(separator: " ") + rest
  }
  /// Which side of what’s asked they are. Nothing while they’re in it, or while nothing says.
  static func side(_ bar: OutPart.Inside.Bar?) -> String? {
    guard let bar, let now = bar.now else { return nil }
    return now < bar.from ? "a little under" : now > bar.to ? "a little over" : nil
  }
}
