import Foundation

/// Which part of a day is drawn, where the page has the line: from a little before the first thing on it to a little after the last, or after it’s begun to rain, and not from dawn to dark.
/// The hours in it are spread over the ones that MindArc draws, so that everything it knows of an arc is so of this one.
struct MindSpan: Equatable {
  let from: Double
  let to: Double
  /// Where the line of dots sets out: the first thing, or where it was.
  let begins: Double
  /// Where it ends: the last thing, or where it’s raining by.
  let ends: Double

  /// A day with less on it than this is drawn as though it had this much, in hours, so that one thing isn’t a whole day long.
  static let least = 5.0
  /// How much of the rain is seen, in hours: it goes on, and what matters is when it begins.
  static let rain = 1.6

  init(from: Double, to: Double, begins: Double, ends: Double) { (self.from, self.to, self.begins, self.ends) = (from, to, begins, ends) }
  init(_ day: MindDay) {
    let pins = day.pins.map(\.at).filter(\.isFinite), wets = Self.wets(day), up = day.up.isFinite ? day.up : 7
    let first = pins.min() ?? wets.first?.from ?? up, last = pins.max() ?? first
    // (rain that’s over before the first of them is seen as it ends, and any after the last as it begins)
    let early = wets.filter { $0.to <= first }.map { max($0.from, $0.to - Self.rain) }.min(), late = wets.filter { $0.to > first }.map { max(first, $0.from) }.max()
    var a = min(first, early ?? first), z = max(last, late.map { l in min(l + Self.rain, wets.last?.to ?? l + Self.rain) } ?? last)
    if z - a < Self.least {
      let middle = (a + z) / 2
      (a, z) = (middle - Self.least / 2, middle + Self.least / 2)
    }
    let edge = (z - a) * 0.053
    // (rain runs to the page’s own side, and anything else has a little room after it)
    let isWet = z > last && late != nil
    from = a - edge
    to = isWet ? z : z + edge
    begins = min(first, early ?? first)
    ends = max(last, late ?? last)
  }
  static func wets(_ day: MindDay) -> [(from: Double, to: Double)] { (day.wet ?? []).compactMap { $0.count == 2 && $0[0].isFinite && $0[1].isFinite && $0[1] > $0[0] ? ($0[0], $0[1]) : nil }.sorted { $0.from < $1.from } }

  /// The arc it’s drawn on, whose top is just past the middle of the page.
  static func arc(wide: Double, rise: Double) -> MindArc { MindArc(hours: [], up: 1, down: 26.4, wide: wide, rise: rise) }
  private static let whole = (first: 5.25, last: 21.25)
  /// Where an hour of the day is among the arc’s own.
  func on(_ hour: Double) -> Double {
    guard hour.isFinite, to > from else { return Self.whole.first }
    return Self.whole.first + min(1, max(0, (hour - from) / (to - from))) * (Self.whole.last - Self.whole.first)
  }

  /// The day stays as it was drawn where what’s changed is still well inside it, so that what moves is what they asked to move, and not everything.
  func after(_ had: MindSpan?) -> MindSpan {
    guard let had, had != self else { return self }
    let isIn = begins >= had.from && ends <= had.to && had.to - had.from < (to - from) * 1.7
    return isIn ? MindSpan(from: had.from, to: had.to, begins: min(had.begins, begins), ends: max(ends, min(had.ends, had.to))) : self
  }
}

/// What a page of Ask’s with the line needs worked out: how long a thing takes, where words go, what turns white, and how dark it is behind them.
enum MindSaidSums {
  // MARK: - The day

  /// When something that begins at `from` is over, from how its row says it: “home by 10:20”, “until 10:20”, “2 h 20”, “3 hours”. Nil where it doesn’t say.
  static func over(from: Double, _ detail: String?) -> Double? {
    guard let detail, from.isFinite else { return nil }
    let words = detail.lowercased().split { !($0.isLetter || $0.isNumber || $0 == ":" || $0 == ".") }.map { $0.trimmingCharacters(in: CharacterSet(charactersIn: ".:")) }
    var long: Double?
    for (n, word) in words.enumerated() {
      let next = n + 1 < words.count ? words[n + 1] : ""
      if ["by", "until", "till", "to"].contains(word), let end = hour(next) { return end > from && end - from <= 16 ? end : nil }
      guard long == nil, let much = Double(word), much >= 0 else { continue }
      if ["h", "hour", "hours"].contains(next) {
        // (its minutes may be said with nothing after them: 2 h 20)
        let rest = n + 2 < words.count ? words[n + 2] : "", unit = n + 3 < words.count ? words[n + 3] : "", minutes = Double(rest) ?? 0
        long = much + (minutes < 60 && ["", "min", "mins", "minutes"].contains(unit) || minutes < 60 && next == "h" ? minutes / 60 : 0)
      } else if ["min", "mins", "minutes"].contains(next) { long = much / 60 }
    }
    guard let long, long > 0, long <= 16 else { return nil }
    return from + long
  }
  /// 10:20, as hours after midnight.
  static func hour(_ word: String) -> Double? {
    let its = word.split(separator: ":", omittingEmptySubsequences: false)
    guard its.count == 2, its[1].count == 2, let h = Int(its[0]), let m = Int(its[1]), (0..<24).contains(h), (0..<60).contains(m) else { return nil }
    return Double(h) + Double(m) / 60
  }
  /// When each thing that’s lit is over, by its pin’s id: the pin says when it begins, and its row how long it is.
  static func overs(_ mind: MindPart) -> [String: Double] {
    guard case .day(let day) = mind.picture else { return [:] }
    var rows: [String: MindRow] = [:], out: [String: Double] = [:]
    for block in mind.blocks { if case .rows(let its) = block.what { for row in its where rows[row.id] == nil { rows[row.id] = row } } }
    for pin in day.pins where pin.kind == .new { if let row = rows[pin.id], row.time.hasSuffix(pin.time), let end = over(from: pin.at, row.detail) { out[pin.id] = end } }
    return out
  }

  /// Where the words about the rain go: over the line from the middle of the rain, as far to the right as there’s room, and clear of every pin. `pins`: the middle of each, and how far it reaches.
  static func words(from: Double, to: Double, size: (wide: Double, tall: Double), arc: MindArc, pins: [(x: Double, y: Double, reach: Double)], room: Double) -> (x: Double, y: Double) {
    let half = size.wide / 2, right = max(half, arc.wide - half), middle = min(right, max(half, arc.x((from + to) / 2)))
    func spot(_ x: Double, _ up: Double) -> (x: Double, y: Double) {
      // (over the highest that the line comes under them)
      let top = stride(from: x - half, through: x + half, by: max(2, size.wide / 12)).map { arc.y(arc.hour(x: $0)) }.min() ?? 0
      return (x, max(size.tall / 2 - room, top - size.tall / 2 - up))
    }
    func isClear(_ at: (x: Double, y: Double)) -> Bool {
      !pins.contains { pin in abs(pin.x - at.x) < half + pin.reach + 4 && abs(pin.y - at.y) < size.tall / 2 + pin.reach + 2 }
    }
    for up in [3.0, 14, 26, 38, 50] {
      for x in [middle, right, (middle + right) / 2, max(half, middle - 30), max(half, middle - 60)] {
        let at = spot(x, up)
        if isClear(at) { return at }
      }
    }
    return spot(middle, 50)
  }

  // MARK: - A session

  /// How long each part of a session is, in whole minutes, from how much of it each is and how long it says it is in all: “…, 1 hour in all.” Nil where it doesn’t say, or they’d not add up to it.
  static func minutes(_ parts: [Double], says: String) -> [Int]? {
    guard let end = says.range(of: " in all"), !parts.isEmpty else { return nil }
    let said = says[..<end.lowerBound], from = said.lastIndex(of: ",").map { said.index(after: $0) } ?? said.startIndex
    guard let hours = over(from: 0, String(said[from...])) else { return nil }
    let all = (hours * 60).rounded(), whole = parts.reduce(0, +)
    guard whole > 0.9, whole < 1.1 else { return nil }
    let each = parts.map { Int(($0 / whole * all).rounded()) }
    return each.allSatisfy { $0 > 0 } && abs(each.reduce(0, +) - Int(all)) <= 1 ? each : nil
  }
  /// Nothing hard in it: it’s drawn as one low, quiet shape and not in colours.
  static func isGentle(_ pieces: [MindPiece]) -> Bool { (1...6).contains(pieces.count) && pieces.allSatisfy { $0.zone <= 2 } }

  // MARK: - What’s on the page

  /// Whether what’s under the title sits by the foot, with the lake seen over it: a day, a list of days, something it found. What’s only to be read goes on from the title.
  static func isLow(_ blocks: [MindBlock]) -> Bool {
    blocks.contains { block in
      switch block.what {
      case .rows, .source, .blocks, .figures, .finds, .keys, .chips, .line: true
      case .words, .list, .table, .draft, .wrote: false
      }
    }
  }
  /// These are another title, and not more of the same one as it’s written.
  static func isAnother(_ was: String?, _ now: String?) -> Bool {
    guard let was, let now, !was.isEmpty, !now.isEmpty else { return false }
    return !now.hasPrefix(was) && !was.hasPrefix(now)
  }
  /// Whether what’s on the page has been kept, and so is white and not gold: it still is while something’s asked of it.
  static func isKept(_ mind: MindPart) -> Bool { mind.state == .done || mind.stays }
  /// Whether it’s only now been kept, which is felt. With the line a page comes back from being asked about, or is gone back to, as kept as it was: only one that was being kept a moment ago is new.
  static func isNewlyKept(_ was: MindPart.State, _ now: MindPart.State, wasKeeping: Bool, hasLine: Bool) -> Bool { now == .done && was != .done && (wasKeeping || !hasLine) }
  /// Whether what’s being looked into is what they typed to go with a picture. What it says they asked may be cut short, or have what they’d said before it.
  static func wentWith(_ typed: String, asked: String?) -> Bool {
    let words = { (s: String) in s.split(whereSeparator: \.isWhitespace).joined(separator: " ") }
    let mine = words(typed), all = words(asked ?? "")
    guard !mine.isEmpty, !all.isEmpty else { return false }
    return all.contains(mine) || all.hasSuffix("…") && mine.hasPrefix(words(String(all.dropLast())))
  }
  /// How wide the times down the left are, before the size of the letters: “Mon”, “11:10”, “Wed 14:30”.
  static func column(_ times: [String]) -> Double { min(106, max(56, 35 + 7 * Double(times.map(\.count).max() ?? 0))) }
  /// How far down the page goes as they begin to type, for what’s lit to be seen over the line: no further than it need, so that the title’s seen too where both can be. `foot`: where that row ends on the page.
  static func scrolled(lit foot: Double?, tall: Double) -> Double { foot.map { max(0, $0 + 32 - tall) } ?? 0 }
  /// All that’s in the corner, one after another: what would have opened as a menu of its own is said straight out.
  static func opened(_ acts: [Act]) -> [Act] { acts.flatMap { act in act.acts.map { opened($0) } ?? [act] } }

  // MARK: - Said so far

  /// How tall that is: as tall as what’s in it, with half of the page behind it covered at least, and some of it always seen.
  static func sheet(_ all: Double, of screen: Double) -> Double { min(screen * 0.88, max(screen * 0.52, all)) }
  /// A thing that was said, for whoever hears it.
  static func spoken(_ row: MindSaidSoFar.Row) -> String {
    let mark: String? = switch row.isMarked {
    case .kept: "Kept"
    case .unsent: "Not sent yet"
    case nil: nil
    }
    return "You said, " + [row.asked, row.title, mark].compactMap { $0?.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }.map { ".?!…".contains($0.last ?? " ") ? $0 : $0 + "." }.joined(separator: " ")
  }

  // MARK: - Colours

  struct Ink: Equatable {
    var red: Double, green: Double, blue: Double
    init(_ red: Double, _ green: Double, _ blue: Double) { (self.red, self.green, self.blue) = (red, green, blue) }
    init(_ hex: Int) { self.init(Double(hex >> 16 & 255) / 255, Double(hex >> 8 & 255) / 255, Double(hex & 255) / 255) }
    func to(_ other: Ink, _ part: Double) -> Ink { Ink(red + (other.red - red) * part, green + (other.green - green) * part, blue + (other.blue - blue) * part) }
  }
  /// What’s lit until it’s kept, and what it is from then on.
  static let gold = Ink(0xffbe7a), white = Ink(0xf5f7fc)
  private static let bright = Ink(0xffe3b4)
  /// What’s lit as the gold goes into it: brighter first, and then white for good. `still`: only the one and then the other.
  static func turned(_ part: Double, still: Bool = false) -> Ink {
    let at = min(1, max(0, part))
    if still { return gold.to(white, at) }
    return at < 0.45 ? gold.to(bright, at / 0.45) : bright.to(white, (at - 0.45) / 0.55)
  }

  /// How dark it’s made behind the page, from the top of the screen to its foot. It’s less than it was before there was a line: the lake’s seen at the foot too, behind the glass there.
  static let shade: [(at: Double, dark: Double)] = [(0.34, 0), (0.66, 0.5), (1, 0.66)]
  static let dark = Ink(0.03, 0.04, 0.1)
  static func shaded(_ at: Double) -> Double {
    guard at > shade[0].at else { return 0 }
    for (above, below) in zip(shade, shade.dropFirst()) where at <= below.at { return above.dark + (below.dark - above.dark) * (at - above.at) / (below.at - above.at) }
    return shade[shade.count - 1].dark
  }
  /// How well one stands out from another, 1 to 21, as WCAG has it.
  static func contrast(_ a: Ink, _ b: Ink) -> Double {
    func light(_ ink: Ink) -> Double {
      func one(_ c: Double) -> Double { c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
      return 0.2126 * one(ink.red) + 0.7152 * one(ink.green) + 0.0722 * one(ink.blue)
    }
    let x = light(a), y = light(b)
    return (max(x, y) + 0.05) / (min(x, y) + 0.05)
  }
}
