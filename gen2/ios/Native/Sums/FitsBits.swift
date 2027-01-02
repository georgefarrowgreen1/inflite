import Foundation

/// Fitness’s seven pages, all of them in one paper, each a part of a kind of its own. The same as app/src/native/parts-fits.ts. Every
/// figure and word comes ready to be shown, and only shapes are worked out here.
enum FitsMore: Equatable {
  case all(FitsPiece<FitsAll>), ready(FitsPiece<FitsReady>), week(FitsPiece<FitsWeek>), shape(FitsPiece<FitsShape>)
  case power(FitsPiece<FitsPower>), race(FitsPiece<FitsRace>), ride(FitsPiece<FitsRide>)

  static func read(_ kind: String, from decoder: Decoder) throws -> FitsMore? {
    switch kind {
    case "fitsAll": return .all(try FitsPiece(from: decoder))
    case "fitsReady": return .ready(try FitsPiece(from: decoder))
    case "fitsWeek": return .week(try FitsPiece(from: decoder))
    case "fitsShape": return .shape(try FitsPiece(from: decoder))
    case "fitsPower": return .power(try FitsPiece(from: decoder))
    case "fitsRace": return .race(try FitsPiece(from: decoder))
    case "fitsRide": return .ride(try FitsPiece(from: decoder))
    default: return nil
    }
  }

  var id: FitsId {
    switch self {
    case .all: return .all
    case .ready: return .ready
    case .week: return .week
    case .shape: return .shape
    case .power: return .power
    case .race: return .race
    case .ride: return .ride
    }
  }
  /// What they all have, whichever it is.
  private var its: any FitsSaid {
    switch self {
    case .all(let p): return p
    case .ready(let p): return p
    case .week(let p): return p
    case .shape(let p): return p
    case .power(let p): return p
    case .race(let p): return p
    case .ride(let p): return p
    }
  }
  /// In the bar, and what the bar’s button says to whoever’s listening.
  var label: String { its.label }
  var says: String { its.says }
  var now: [Part] { its.now }
  var parts: [Part] { its.parts }
  /// There’s something to draw. Without, its small picture is the ghost’s grey.
  var isGot: Bool { its.isGot }
  var title: String { its.title }
  var text: String? { its.text }
  /// What it offers where there’s nothing to draw.
  var asks: [Act]? { its.asks }
}

/// The seven, in the order they’re in.
enum FitsId: String, Decodable, CaseIterable, Hashable {
  case all, ready, week, shape, power, race, ride
  /// Its place in the bar.
  var place: Int { Self.allCases.firstIndex(of: self) ?? 0 }
  static func at(_ place: Int) -> FitsId { allCases[min(allCases.count - 1, max(0, place))] }
}

extension Paper {
  /// The seven, where this is Fitness as an app at 12 has it; none for any other paper. One that couldn’t be read isn’t among them, and its place in the bar stays.
  var fits: [FitsId: FitsMore] {
    var all: [FitsId: FitsMore] = [:]
    for part in parts { if case .fits(let p) = part.what { all[p.id] = p } }
    return all
  }
  /// What’s said over all seven, straight under the bar.
  var fitsNotes: [Part] {
    parts.filter { part in
      switch part.what {
      case .fits, .other: return false
      default: return true
      }
    }
  }
}

// MARK: - What every page has

protocol FitsSaid {
  var label: String { get }
  var says: String { get }
  var now: [Part] { get }
  var parts: [Part] { get }
  var isGot: Bool { get }
  var title: String { get }
  var text: String? { get }
  var asks: [Act]? { get }
}

/// What’s drawn on one of them.
protocol FitsGot: Decodable, Equatable {
  var title: String { get }
  var line: String? { get }
  /// Its lists go together, and every place in one is in the others. One that doesn’t is a page that couldn’t be read: nothing’s ever looked for past an end.
  var isSound: Bool { get }
}

struct FitsPiece<Got: FitsGot>: Decodable, Equatable, FitsSaid {
  /// Always one of these, and never two. `waits`: it isn’t known yet.
  enum State: Equatable { case got(Got), none(FitsNone), waits }
  let label: String
  let says: String
  let state: State
  /// Straight under its heading, and at its foot.
  let now: [Part]
  let parts: [Part]

  private enum Keys: String, CodingKey { case label, says, got, none, waits, now, parts }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    label = try c.decode(String.self, forKey: .label)
    says = try c.decode(String.self, forKey: .says)
    now = try Self.inside(c, .now)
    parts = try Self.inside(c, .parts)
    let got = try c.decodeIfPresent(Got.self, forKey: .got), none = try c.decodeIfPresent(FitsNone.self, forKey: .none), waits = try c.decodeIfPresent(Bool.self, forKey: .waits) == true
    guard (got == nil ? 0 : 1) + (none == nil ? 0 : 1) + (waits ? 1 : 0) == 1 else {
      throw DecodingError.dataCorruptedError(forKey: .got, in: c, debugDescription: "it’s one of got, none and waits")
    }
    if let got {
      guard got.isSound else { throw DecodingError.dataCorruptedError(forKey: .got, in: c, debugDescription: "its lists don’t go together") }
      state = .got(got)
    } else if let none { state = .none(none) } else { state = .waits }
  }

  /// (one with a word this app hasn’t got is left out by itself, even where it’s the only one: there’s still the page. One that the page would mislead without takes this page with
  /// it and no other: its place in the bar stays. What’s missing is said for either: at the foot, or in its place)
  private static func inside(_ c: KeyedDecodingContainer<Keys>, _ key: Keys) throws -> [Part] {
    guard c.contains(key) else { return [] }
    do { return try c.parts(key, mayBeBare: true) } catch { throw DecodingError.dataCorruptedError(forKey: key, in: c, debugDescription: "\(error)") }
  }

  var got: Got? { if case .got(let got) = state { got } else { nil } }
  var isGot: Bool { got != nil }
  var title: String {
    switch state {
    case .got(let got): return got.title
    case .none(let none): return none.title
    case .waits: return label
    }
  }
  var text: String? {
    switch state {
    case .got(let got): return got.line
    case .none(let none): return none.text
    case .waits: return nil
    }
  }
  var asks: [Act]? { if case .none(let none) = state { none.acts } else { nil } }
}

/// There’s nothing to draw, and what would change that.
struct FitsNone: Decodable, Equatable {
  var title: String
  var text: String?
  var acts: [Act]?
}

/// A label and a figure over it, ready to be shown.
struct FitsFig: Decodable, Equatable {
  var value: String
  var label: String
}

/// Minutes: easy, hard, and those that don’t say which.
struct FitsLong: Decodable, Equatable {
  var easy: Double
  var hard: Double
  var plain: Double
  var all: Double { easy + hard + plain }

  init(easy: Double, hard: Double, plain: Double) {
    self.easy = easy
    self.hard = hard
    self.plain = plain
  }
  init(from decoder: Decoder) throws {
    var all = try decoder.unkeyedContainer()
    easy = max(0, try all.decode(Double.self))
    hard = max(0, try all.decode(Double.self))
    plain = max(0, try all.decode(Double.self))
  }
}

/// Two of something, written as a list.
struct FitsTwo<One: Decodable & Equatable>: Decodable, Equatable {
  var a: One
  var b: One

  init(_ a: One, _ b: One) {
    self.a = a
    self.b = b
  }
  init(from decoder: Decoder) throws {
    var all = try decoder.unkeyedContainer()
    a = try all.decode(One.self)
    b = try all.decode(One.self)
  }
}

// MARK: - The seven

struct FitsAll: FitsGot {
  /// What’s next, drawn. `over`: when, where it isn’t today.
  struct Next: Decodable, Equatable {
    var over: String?
    var name: String
    var time: String
    var says: String
    var href: String?
    var bits: [PlanPiece]
    var acts: [Act]?
  }
  /// The heading of a picture that’s drawn from another page of the same paper.
  struct Head: Decodable, Equatable {
    var title: String
    var end: String?
  }
  var title: String
  var text: String?
  var next: Next?
  var week: Head?
  var shape: Head?
  var line: String? { text }
  var isSound: Bool { true }
}

struct FitsReady: FitsGot {
  /// `at`, 0 to 1.
  struct Score: Decodable, Equatable {
    var value: String
    var at: Double
    var says: String
  }
  /// What it’s made of: `got` add up to the score, and `of` to 100.
  struct Made: Decodable, Equatable {
    enum Which: String, Decodable { case sleep, body, legs }
    struct Item: Decodable, Equatable, Identifiable {
      var id: Which
      var label: String
      var got: Double
      var of: Double
      var value: String
      var text: String
    }
    var title: String
    var items: [Item]
  }
  /// Fourteen nights, oldest first, 0 to 1 up its own scale. Nil: none known. `band`: what’s usual. `when`: which night the figure’s of, where it isn’t last night.
  struct Nights: Decodable, Equatable, Identifiable {
    enum Which: String, Decodable { case asleep, rest, hrv }
    var id: Which
    var label: String
    var value: String
    var when: String?
    var dots: [Double?]
    var band: FitsTwo<Double>?
    var says: String
    var href: String
  }
  var title: String
  var text: String?
  var score: Score?
  var made: Made?
  var nights: [Nights]?
  var line: String? { text }
  var isSound: Bool { made?.items.isEmpty != true && (nights ?? []).allSatisfy { !$0.dots.isEmpty } }
}

struct FitsWeek: FitsGot {
  /// `was`: done. `ahead`: still to come. Neither: rest, or missed.
  struct Day: Decodable, Equatable, Identifiable {
    var id: String
    var short: String
    var name: String
    var time: String?
    var title: String
    var text: String?
    var was: FitsLong?
    var ahead: FitsLong?
    var missed: Bool?
    var today: Bool?
    var href: String
    var says: String
  }
  struct Strip: Decodable, Equatable, Identifiable {
    enum Which: String, Decodable { case easy, hard, all }
    var id: Which
    var label: String
    var value: String
    var end: String?
    /// 0 to 1. Nil where nothing was asked, and then there’s no track to draw.
    var at: Double?
    var says: String
  }
  var title: String
  var text: String?
  var href: String
  /// Monday first.
  var days: [Day]
  var strips: [Strip]
  var line: String? { text }
  var isSound: Bool { days.count == 7 }
}

/// Fitness and tiredness over one length of time.
struct FitsSpan: Decodable, Equatable, Identifiable {
  enum Which: String, Decodable { case weeks = "8w", months = "6m", year = "1y" }
  var id: Which
  var label: String
  var title: String
  var text: String?
  /// Which place is today. It’s in every list below, and all of them are as long.
  var now: Int
  /// 0 to 1 across.
  var x: [Double]
  var fit: [Double]
  var tired: [Double?]
  /// Each place’s day, and its two figures as they’re shown: fitness, then tired.
  var at: [String]
  var said: [FitsTwo<String>]
  /// What was done that day, and only as far as today.
  var did: [String]?
  /// The first day and the last, under it.
  var ends: FitsTwo<String>
  /// Said while the glass is past today.
  var later: String?
  var figures: [FitsFig]
  var says: String

  var isSound: Bool {
    let n = x.count
    guard n > 1, fit.count == n, tired.count == n, at.count == n, said.count == n, x.indices.contains(now) else { return false }
    return did == nil || did?.count == now + 1
  }
}

struct FitsShape: FitsGot {
  /// Fitness, and tired.
  var names: FitsTwo<String>
  /// The first is the one it opens at.
  var spans: [FitsSpan]
  var title: String { spans.first?.title ?? "" }
  var line: String? { spans.first?.text }
  var isSound: Bool { !spans.isEmpty && spans.allSatisfy(\.isSound) }
}

struct FitsPower: FitsGot {
  /// No `value`: nothing’s known for it. `at`: it against the most it could be, 0 to 1.
  struct Petal: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var value: String?
    var could: String?
    var at: Double?
    var title: String
    var text: String?
    var says: String
  }
  /// The session that would help most.
  struct Helps: Decodable, Equatable {
    var name: String
    var time: String
    var text: String?
    var says: String
    var href: String
    var bits: [PlanPiece]
    var act: Act?
  }
  var title: String
  var text: String?
  /// Six, clockwise from the top.
  var petals: [Petal]
  var helps: Helps?
  var line: String? { text }
  var isSound: Bool { petals.count == 6 }
}

struct FitsRace: FitsGot {
  enum Phase: String, Decodable { case steady, building, easing, race }
  struct Week: Decodable, Equatable, Identifiable {
    var id: String
    var minutes: Double
    /// Nil: nobody said what sort of week it was, and it’s drawn plain.
    var phase: Phase?
    var title: String
    var text: String
    var says: String
  }
  /// Where a phase begins, and its name.
  struct Mark: Decodable, Equatable {
    var at: Int
    var label: String
  }
  struct Time: Decodable, Equatable {
    var value: String
    var label: String
    var text: String?
  }
  var days: FitsFig?
  var title: String
  var text: String?
  var href: String?
  /// This week. What’s before it is done.
  var now: Int
  /// Monday first, each a week.
  var weeks: [Week]
  var phases: [Mark]
  var times: [Time]?
  var line: String? { text }
  var isSound: Bool { (weeks.isEmpty || weeks.indices.contains(now)) && phases.allSatisfy { weeks.indices.contains($0.at) } }
}

struct FitsRide: FitsGot {
  /// The way it went, evenly by distance: across and down in a box of 1000 with north up, how high 0 to 1 (nil: not known), and how hard 0 to 1.
  struct Way: Decodable, Equatable {
    var x: [Double]
    var y: [Double]
    var up: [Double]?
    var hard: [Double?]?
    var loop: Bool

    var isSound: Bool { x.count > 1 && y.count == x.count && (up == nil || up?.count == x.count) && (hard == nil || hard?.count == x.count) }
  }
  struct Top: Decodable, Equatable {
    var at: Int
    var text: String
  }
  /// Along it. `at` and `them` are places on the way, and `them` is where they were on their best at the same moment, which may be between two. `part`: which of `titles`.
  struct Stop: Decodable, Equatable {
    var at: Int
    var them: Double?
    var gap: String?
    var part: Int
    var text: String
    var figures: [FitsFig]
    var says: String
  }
  struct Felt: Decodable, Equatable {
    struct Item: Decodable, Equatable, Identifiable {
      var id: String
      var label: String
    }
    var id: String
    var title: String
    /// Empty until it’s been said.
    var on: String
    var items: [Item]
    /// Why it can’t be said just now.
    var off: String?
  }
  var title: String
  var text: String
  var href: String
  var way: Way?
  var ends: FitsTwo<String>?
  var top: Top?
  var stops: [Stop]?
  var titles: [String]?
  /// No way to draw (indoors): how it was made up.
  var bits: [PlanPiece]?
  var figures: [FitsFig]?
  var felt: Felt?
  var line: String? { text }

  var isSound: Bool {
    let n = way?.x.count ?? 0, many = titles?.count ?? 0
    guard way?.isSound != false, top.map({ $0.at >= 0 && $0.at < n }) != false else { return false }
    return (stops ?? []).allSatisfy { stop in
      stop.at >= 0 && stop.at < n && stop.part >= 0 && stop.part < many && (stop.them.map { $0 >= 0 && $0 <= Double(n - 1) } ?? true)
    }
  }
}
