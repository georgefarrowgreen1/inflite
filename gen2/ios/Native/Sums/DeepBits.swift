import Foundation

/// The parts of the rebuilt pages, from `can.native` 14, the same as app/src/native/parts-deep.ts: what figures mean, one question at a time, and a long list. Every figure and word comes ready to be shown,
/// and every place a finger can land on is here already.
enum DeepMore: Equatable {
  case chart(DeepPart), say(DeepSayPart), facts(DeepFactsPart), split(DeepSplitPart), days(DeepDaysPart), bests(DeepBestsPart), table(DeepTablePart), ask(AskOnePart), rows(LongPart), month(DeepMonthPart), write(DeepWritePart), tray(TrayPart)
  case world(WorldPart), joined(JoinedPart)

  static func read(_ kind: String, from decoder: Decoder) throws -> DeepMore? {
    switch kind {
    case "deep": return .chart(try DeepPart(from: decoder).sound(decoder))
    case "deepSay": return .say(try DeepSayPart(from: decoder))
    case "deepFacts": return .facts(try DeepFactsPart(from: decoder))
    case "deepSplit": return .split(try DeepSplitPart(from: decoder))
    case "deepDays": return .days(try DeepDaysPart(from: decoder))
    case "deepBests": return .bests(try DeepBestsPart(from: decoder))
    case "deepTable": return .table(try DeepTablePart(from: decoder))
    case "ask1": return .ask(try AskOnePart(from: decoder))
    case "rows": return .rows(try LongPart(from: decoder))
    case "deepMonth": return .month(try DeepMonthPart(from: decoder).sound(decoder))
    case "deepWrite": return .write(try DeepWritePart(from: decoder).sound(decoder))
    case "tray": return .tray(try TrayPart(from: decoder))
    case "world": return .world(try WorldPart(from: decoder))
    case "joined": return .joined(try JoinedPart(from: decoder))
    default: return nil
    }
  }
}

/// The eight shapes of a sheet: a question, choose one, a form, when, who, find and tick, on its way or done, and what can be done.
enum SheetShape: String, Decodable, CaseIterable { case ask = "q", choose = "c", form = "f", when = "w", who = "p", find = "i", done = "d", acts = "a" }

extension Paper {
  /// One of the rebuilt pages, which has its title beside Back from the start and its picture straight under.
  var isDeep: Bool { parts.contains { part in
    switch part.what {
    case .deep(let its): return its.isOfDeep
    case .near: return true
    default: return false
    }
  } }
  /// A conversation: who it’s with is in the middle of the bar from the start, and nowhere else (Pages/ChatTop.swift). Looking through one and picking several of it have the same address, and their own names as a list has.
  var isTalk: Bool { NativePaths.isChat(at) && ask == nil && long == nil && !isDeep }
  /// How far up what’s said in passing is in a chat: clear of its box, of who’s being answered, and of what’s going with it or what’s wrong. `tall` is how tall they all are, once they’ve been laid out. Looking through one and picking several have the same address and no box, and may still have how tall the chat’s was.
  func overBox(_ tall: Double) -> Double {
    guard isTalk else { return 72 }
    let isAnswering: Bool = parts.contains { if case .field(let box) = $0.what { box.re != nil } else { false } }
    return max(isAnswering ? 128 : 72, tall + 12)
  }
  /// A question, which is the whole of its page.
  var ask: (id: String, its: AskOnePart)? {
    for part in parts { if case .deep(.ask(let its)) = part.what { return (part.id, its) } }
    return nil
  }
  var long: (id: String, its: LongPart)? {
    for part in parts { if case .deep(.rows(let its)) = part.what { return (part.id, its) } }
    return nil
  }
}
extension Paper {
  /// A long list’s Search and +, which are over the menu as Library’s own are. Nil while several are being picked, and where nothing can be added: then they’re in the corner like anything else.
  var tools: (search: Act, add: Act)? {
    guard let long, long.its.chosen == nil, let all = acts, let search = all.first(where: { $0.id == "search" }), let add = all.first(where: { $0.id == "add" }), add.acts?.isEmpty == false else { return nil }
    return (search, add)
  }
  /// What’s left for the corner.
  var corner: [Act] { tools == nil ? acts ?? [] : (acts ?? []).filter { $0.id != "search" && $0.id != "add" } }
}
extension DeepMore {
  /// It makes its page one about a picture. A tray doesn’t: it’s over the box in a chat (Pages/ChatPage.swift), and every chat they can write in has one.
  var isOfDeep: Bool {
    switch self {
    case .ask, .rows, .tray: return false
    default: return true
    }
  }
}

// MARK: - The picture

enum DeepMark: String, Decodable { case bars, twin, curve, steps, ribbon, dots, blocks, hills }

struct DeepPart: Decodable, Equatable {
  /// A dot of its colour, its name, and a value for each stop. `part`: which of a stop’s values it is.
  struct Fig: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var ink: Double?
    var bare: Bool?
    var part: Int?
  }
  struct Stop: Decodable, Equatable, Identifiable {
    var id: String
    var at: Double
    var values: [Double?]
    var wide: Double?
    var ink: Double?
    var line: [Double]?
    var left: [String]?
    var top: String?
    var foot: String?
    var figs: [String]
    var beside: String?
    var title: String?
    var text: String?
    var said: String
    var href: String?
    var open: String?
  }
  struct Tick: Decodable, Equatable {
    var at: Double
    var label: String
  }
  struct Lead: Decodable, Equatable {
    var value: String
    var unit: String?
    var text: String?
  }
  struct Band: Decodable, Equatable {
    var low: Double
    var high: Double
    var label: String?
  }
  struct Span: Decodable, Equatable {
    var from: Double
    var to: Double
    var label: String?
  }
  struct Ahead: Decodable, Equatable {
    var at: Double
    var value: Double
    var label: String?
  }
  struct Usual: Decodable, Equatable {
    var low: [Double]
    var middle: [Double]
    var high: [Double]
    var label: String?
  }
  struct Scale: Decodable, Equatable {
    var low: Double
    var high: Double
    var unit: String
  }
  /// Which week it’s about, and the one before and after.
  struct Turn: Decodable, Equatable {
    var label: String
    var before: Act?
    var after: Act?
  }
  /// What’s counted, straight under the picture: “Distance, Climbing, Time”.
  struct Pick: Decodable, Equatable {
    var id: String
    var label: String
    var on: String
    var items: [ChoosePart.Item]
  }
  enum Runs: String, Decodable { case both, before }

  var mark: DeepMark
  var name: String
  var inks: [Double?]
  var stops: [Stop]
  var rest: String
  var axis: [Tick]
  var lead: Lead?
  var figs: [Fig]
  var big: Bool?
  var inside: Bool?
  var title: String
  var text: String?
  var tall: Double?
  var band: Band?
  var spans: [Span]?
  var ahead: Ahead?
  var until: Double?
  var usual: Usual?
  var runs: Runs?
  var turn: Turn?
  var pick: Pick?
  var facts: [DeepFactsPart.Item]?
  var scale: Scale

  /// Where it opens, and goes back to.
  var home: Int { stops.firstIndex { $0.id == rest } ?? max(0, stops.count - 1) }
  static let most = 400

  /// What it has to have for nothing ever to be looked for past an end.
  var isSound: Bool {
    let many: Int
    switch mark {
    case .bars: many = inks.count
    case .twin, .blocks, .hills: many = 2
    case .curve: many = inks.count
    case .ribbon: many = 3
    case .steps, .dots: many = 1
    }
    guard many > 0, stops.count < Self.most, !stops.isEmpty || usual != nil, scale.high > scale.low else { return false }
    guard stops.allSatisfy({ $0.values.count == many && $0.figs.count == figs.count && $0.at.isFinite && (mark != .blocks || ($0.wide ?? 0) > 0) }) else { return false }
    if let usual { return usual.low.count > 1 && usual.middle.count == usual.low.count && usual.high.count == usual.low.count }
    return true
  }
  func sound(_ decoder: Decoder) throws -> DeepPart {
    guard isSound else { throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "its lists don’t go together")) }
    return self
  }
}

// MARK: - What’s under it

struct DeepSayPart: Decodable, Equatable {
  var title: String
  var text: String?
  var small: Bool?
  var acts: [Act]?
}

struct DeepFactsPart: Decodable, Equatable {
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var value: String
    var label: String
    var ink: Double?
    /// d done, l less of it, m missed.
    var marks: String?
    var part: Double?
    var text: String?
    var said: String?
    var href: String?
    var press: String?
  }
  var across: Int?
  var items: [Item]
}

struct DeepSplitPart: Decodable, Equatable {
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var part: Double
    var ink: Double?
    var value: String
    var label: String
  }
  var title: String?
  var end: String?
  var text: String?
  var items: [Item]
}

struct DeepDaysPart: Decodable, Equatable {
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var short: String
    var n: String
    var said: String
    var off: Bool?
  }
  var on: String
  var items: [Item]
}

struct DeepBestsPart: Decodable, Equatable {
  struct Was: Decodable, Equatable, Identifiable {
    var id: String
    var value: String
    var text: String
    var href: String?
  }
  struct One: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var value: String
    var day: String
    var href: String?
    var line: [Double]?
    var was: [Was]
    var fresh: Bool?
  }
  var title: String?
  var rows: [One]
}

struct DeepTablePart: Decodable, Equatable {
  struct Cell: Decodable, Equatable {
    var value: String
    var ink: Double?
  }
  struct One: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var cells: [Cell]
    /// The picture’s stop that it is.
    var stop: String?
    var said: String
  }
  var head: [String]?
  var rows: [One]
}

// MARK: - What’s changed by hand

/// A month of training, a row to each week. One that’s to come can be held and carried to another day.
struct DeepMonthPart: Decodable, Equatable {
  struct Day: Decodable, Equatable, Identifiable {
    var day: String
    var n: Int
    var name: String
    var said: String
    /// How much there is, 0 to 1. Nil: nothing.
    var part: Double?
    var ink: Double?
    var done: Bool?
    var race: Bool?
    var today: Bool?
    /// It’s been, so nothing can be carried to it.
    var past: Bool?
    var out: Bool?
    /// What’s carried from it.
    var carry: String?
    /// What it would be up against, by the day it’d go to.
    var meets: [String: String]?
    var id: String { day }
  }
  struct Week: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var end: String?
    var days: [Day]
  }
  var on: String?
  var weeks: [Week]

  func sound(_ decoder: Decoder) throws -> DeepMonthPart {
    guard !weeks.isEmpty, weeks.allSatisfy({ $0.days.count == 7 }) else { throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "a week that isn’t seven days")) }
    return self
  }
}

/// A session that’s being written: its own shape is what’s changed.
struct DeepWritePart: Decodable, Equatable {
  struct Length: Decodable, Equatable {
    var mins: Double
    var label: String
  }
  struct Level: Decodable, Equatable {
    var high: Double
    var ink: Double?
    var label: String
    var text: String?
  }
  /// Every repeat’s written out: the same `id` again is the same step, and they change together.
  struct Item: Decodable, Equatable {
    var id: String
    var name: String
    var length: Int
    var from: Int
    var to: Int?
    /// Its length is one of `fars`.
    var far: Bool?
  }
  var says: String
  var on: String?
  var lengths: [Length]
  var fars: [Length]?
  var levels: [Level]
  var items: [Item]
  var add: Act?
  var none: String

  func lengths(_ item: Item) -> [Length] { item.far == true ? fars ?? [] : lengths }

  func sound(_ decoder: Decoder) throws -> DeepWritePart {
    let isSound: Bool = lengths.count > 1 && levels.count > 1 && items.allSatisfy { lengths($0).indices.contains($0.length) && levels.indices.contains($0.from) && levels.indices.contains($0.to ?? $0.from) }
    guard isSound, (lengths + (fars ?? [])).allSatisfy({ $0.mins > 0 }) else { throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "a step that’s no length or level it has")) }
    return self
  }
}

// MARK: - A question at a time

struct AskOnePart: Decodable, Equatable {
  struct Day: Decodable, Equatable, Identifiable {
    var id: String
    var short: String
    var name: String
    /// How many steps up.
    var n: Int
  }
  struct Days: Decodable, Equatable {
    var items: [Day]
    var steps: [String]
    var sums: [String]
    var unit: String
  }
  struct Choice: Decodable, Equatable {
    struct Item: Decodable, Equatable, Identifiable {
      var id: String
      var title: String
      var text: String?
      var end: String?
      var glyph: String?
    }
    var many: Bool?
    var on: [String]
    var items: [Item]
  }
  struct Wheel: Decodable, Equatable {
    struct Item: Decodable, Equatable, Identifiable {
      var id: String
      var label: String
    }
    var on: String
    var items: [Item]
    var unit: String?
  }
  struct When: Decodable, Equatable {
    struct Quick: Decodable, Equatable {
      var value: String
      var label: String
      var end: String?
    }
    var value: String
    var least: String?
    var most: String?
    var quick: [Quick]?
  }
  struct Find: Decodable, Equatable {
    var label: String
    var value: String
    /// It’s a name that’s being made up: nothing’s looked for, so there’s no magnifying glass.
    var makes: Bool?
    var rows: [PaperRow]
    var none: String?
  }
  struct Words: Decodable, Equatable {
    var label: String
    var value: String
    var holds: String?
    var most: Int
    var long: Bool?
  }
  struct Hills: Decodable, Equatable { var chart: DeepPart }
  struct Making: Decodable, Equatable {
    var part: Double?
    var text: String
  }
  enum Answer: Equatable { case days(Days), wheel(Wheel), choice(Choice), date(When), find(Find), hills(DeepPart), words(Words) }

  var step: Int
  var of: Int
  var title: String
  var text: String?
  var answer: Answer
  var sum: String?
  var back: Act?
  var next: Act
  var skip: Act?
  var making: Making?

  private enum Keys: String, CodingKey { case step, of, title, text, answer, sum, back, next, skip, making }
  private enum Kind: String, CodingKey { case kind = "is" }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    step = try c.decode(Int.self, forKey: .step)
    of = try c.decode(Int.self, forKey: .of)
    title = try c.decode(String.self, forKey: .title)
    text = try c.decodeIfPresent(String.self, forKey: .text)
    sum = try c.decodeIfPresent(String.self, forKey: .sum)
    back = try c.decodeIfPresent(Act.self, forKey: .back)
    next = try c.decode(Act.self, forKey: .next)
    skip = try c.decodeIfPresent(Act.self, forKey: .skip)
    making = try c.decodeIfPresent(Making.self, forKey: .making)
    let kind = try c.nestedContainer(keyedBy: Kind.self, forKey: .answer).decode(String.self, forKey: .kind)
    switch kind {
    case "days": answer = .days(try c.decode(Days.self, forKey: .answer))
    case "wheel": answer = .wheel(try c.decode(Wheel.self, forKey: .answer))
    case "choice": answer = .choice(try c.decode(Choice.self, forKey: .answer))
    case "date": answer = .date(try c.decode(When.self, forKey: .answer))
    case "find": answer = .find(try c.decode(Find.self, forKey: .answer))
    case "hills": answer = .hills(try c.decode(Hills.self, forKey: .answer).chart.sound(decoder))
    case "words": answer = .words(try c.decode(Words.self, forKey: .answer))
    default: throw DecodingError.dataCorruptedError(forKey: .answer, in: c, debugDescription: "not a question this app has: \(kind)")
    }
    if case .days(let its) = answer {
      let most = its.steps.count - 1
      guard !its.items.isEmpty, most > 0, its.sums.count == most * its.items.count + 1, its.items.allSatisfy({ its.steps.indices.contains($0.n) }) else {
        throw DecodingError.dataCorruptedError(forKey: .answer, in: c, debugDescription: "its days don’t go together")
      }
    }
  }
}

// MARK: - A long list

struct LongPart: Decodable, Equatable {
  /// A row as any other is, and what a swipe to the left shows.
  struct One: Decodable, Equatable, Identifiable {
    var row: PaperRow
    var swipe: [Act]
    /// Drawn small in place of its glyph: `note`, `list` or `paper`.
    var mini: String?
    var id: String { row.id }

    private enum Keys: String, CodingKey { case swipe, mini }
    init(from decoder: Decoder) throws {
      row = try PaperRow(from: decoder)
      let its = try decoder.container(keyedBy: Keys.self)
      swipe = Array((try its.decodeIfPresent([Act].self, forKey: .swipe) ?? []).prefix(2))
      mini = try its.decodeIfPresent(String.self, forKey: .mini)
    }
  }
  struct Group: Decodable, Equatable, Identifiable {
    var id: String
    var head: String?
    var rows: [One]
  }
  struct Chips: Decodable, Equatable {
    struct Item: Decodable, Equatable, Identifiable {
      var id: String
      var label: String
      var n: String?
    }
    var id: String
    var on: String
    var items: [Item]
  }
  struct Look: Decodable, Equatable {
    var id: String
    var label: String
    var value: String
  }
  struct Chosen: Decodable, Equatable {
    var says: String
    var acts: [Act]
  }
  struct Edge: Decodable, Equatable {
    var group: String
    var label: String
  }
  var says: String?
  var faces: [Face]?
  var chips: Chips?
  var find: Look?
  var groups: [Group]
  var next: String?
  var chosen: Chosen?
  var edge: [Edge]?
  var none: DeepSayPart?

  /// The last ten rows, the first of them first, without going through the rest: there may be thousands.
  var last: [One] {
    var out: [One] = []
    for group in groups.reversed() where out.count < 10 { out = Array(group.rows.suffix(10 - out.count)) + out }
    return out
  }
  /// The row that’s ten from the end: as it’s seen, the rest is asked for.
  var near: String? { last.first?.id }
  /// Whether what’s on the screen has come to the last ten of them.
  func isNear(_ seen: Set<String>) -> Bool { last.contains { seen.contains($0.id) } }
}

// MARK: - What goes with a message

/// Over the box in a chat: what’s going, in order, and what else can be sent.
struct TrayPart: Decodable, Equatable {
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var glyph: String
    var pic: String?
    var note: String?
    var bad: Bool?
    var acts: [Act]
  }
  var items: [Item]
  var tools: [Act]
  var says: String?
  var open: Bool?

  /// Where one goes that’s been carried so far along, each of them `step` wide.
  static func place(_ from: Int, moved: Double, step: Double, of many: Int) -> Int {
    guard many > 0, step > 0, moved.isFinite else { return from }
    return min(many - 1, max(0, from + Int((moved / step).rounded())))
  }
  /// How far one that isn’t being carried stands aside for the one that is.
  static func aside(_ n: Int, from: Int, to: Int, step: Double) -> Double {
    if n == from { return 0 }
    if from < to, n > from, n <= to { return -step }
    if to < from, n >= to, n < from { return step }
    return 0
  }
}
