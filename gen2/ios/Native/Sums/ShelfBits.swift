import Foundation

/// Library’s seven pages, all of them in one paper, each a part of a kind of its own, as Fitness’s are (FitsBits.swift). The same as app/src/native/parts-shelf.ts, which says what each word is
/// for. Every figure and word comes ready to be shown, and only shapes are worked out here.
enum ShelfMore: Equatable {
  case all(ShelfPiece<ShelfAll>), mail(ShelfPiece<ShelfMail>), money(ShelfPiece<ShelfMoney>), files(ShelfPiece<ShelfFiles>)
  case notes(ShelfPiece<ShelfNotes>), lists(ShelfPiece<ShelfLists>), trips(ShelfPiece<ShelfTrips>)

  static func read(_ kind: String, from decoder: Decoder) throws -> ShelfMore? {
    switch kind {
    case "shelfAll": return .all(try ShelfPiece(from: decoder))
    case "shelfMail": return .mail(try ShelfPiece(from: decoder))
    case "shelfMoney": return .money(try ShelfPiece(from: decoder))
    case "shelfFiles": return .files(try ShelfPiece(from: decoder))
    case "shelfNotes": return .notes(try ShelfPiece(from: decoder))
    case "shelfLists": return .lists(try ShelfPiece(from: decoder))
    case "shelfTrips": return .trips(try ShelfPiece(from: decoder))
    default: return nil
    }
  }

  var id: ShelfId {
    switch self {
    case .all: return .all
    case .mail: return .mail
    case .money: return .money
    case .files: return .files
    case .notes: return .notes
    case .lists: return .lists
    case .trips: return .trips
    }
  }
  /// What they all have, whichever it is.
  private var its: any ShelfSaid {
    switch self {
    case .all(let p): return p
    case .mail(let p): return p
    case .money(let p): return p
    case .files(let p): return p
    case .notes(let p): return p
    case .lists(let p): return p
    case .trips(let p): return p
    }
  }
  /// In the bar, and what the bar’s button says to whoever’s listening.
  var label: String { its.label }
  var says: String { its.says }
  /// Before its picture: notes that are for this page alone.
  var now: [Part] { its.now }
  var doors: [ShelfDoor] { its.doors }
  /// What + offers on this page, as a menu.
  var add: Act { its.add }
  /// There’s something to draw. Without, its small picture is the ghost’s grey.
  var isGot: Bool { its.isGot }
  var title: String { its.title }
  var text: String? { its.text }
  /// What it offers where there’s nothing to draw.
  var asks: [Act]? { its.asks }
}

/// The seven, in the order they’re in. Mail isn’t there for a guest, nor where mail isn’t turned on: a page’s place is among those its paper has (`Paper.shelfIds`).
enum ShelfId: String, Decodable, CaseIterable, Hashable {
  case all, mail, money, files, notes, lists, trips
  /// Where one couldn’t be read, this is still its name in the bar.
  var label: String { rawValue.capitalized }
}

/// All of them by name. The small pictures, and All, read the others by it: nil where there’s nothing to draw, whichever reason that’s for.
struct ShelfPages: Equatable {
  private let its: [ShelfId: ShelfMore]
  init(_ its: [ShelfId: ShelfMore]) { self.its = its }

  subscript(_ id: ShelfId) -> ShelfMore? { its[id] }
  var all: ShelfAll? { if case .all(let p)? = its[.all] { p.got } else { nil } }
  var mail: ShelfMail? { if case .mail(let p)? = its[.mail] { p.got } else { nil } }
  var money: ShelfMoney? { if case .money(let p)? = its[.money] { p.got } else { nil } }
  var files: ShelfFiles? { if case .files(let p)? = its[.files] { p.got } else { nil } }
  var notes: ShelfNotes? { if case .notes(let p)? = its[.notes] { p.got } else { nil } }
  var lists: ShelfLists? { if case .lists(let p)? = its[.lists] { p.got } else { nil } }
  var trips: ShelfTrips? { if case .trips(let p)? = its[.trips] { p.got } else { nil } }
}

extension Paper {
  /// The pages, where this is Library as an app at 13 has it; none for any other paper. One that couldn’t be read isn’t among them.
  var shelf: [ShelfId: ShelfMore] {
    var all: [ShelfId: ShelfMore] = [:]
    for part in parts { if case .shelf(let p) = part.what { all[p.id] = p } }
    return all
  }
  /// Which places there are in the bar, in their order. (A part that couldn’t be read keeps its `id`, and so its page keeps its place)
  var shelfIds: [ShelfId] {
    let there = Set(parts.map(\.id))
    return ShelfId.allCases.filter { there.contains($0.rawValue) }
  }
  /// What’s said over all of them, straight under the bar.
  var shelfNotes: [Part] {
    parts.filter { part in
      switch part.what {
      case .shelf, .other: return false
      default: return true
      }
    }
  }
}

// MARK: - What every page has

protocol ShelfSaid: FitsSaid {
  var doors: [ShelfDoor] { get }
  var add: Act { get }
}

/// A row that opens something, with an arrow at its end.
struct ShelfDoor: Decodable, Equatable, Identifiable {
  var id: String
  var title: String
  var text: String?
  var href: String
}

/// One of Fitness’s, with the rows at its foot and what + offers there. It’s read the same way, so one of `got`, `none` and `waits`, and lost by itself.
struct ShelfPiece<Got: FitsGot>: Decodable, Equatable, ShelfSaid {
  let piece: FitsPiece<Got>
  let doors: [ShelfDoor]
  let add: Act

  private enum Keys: String, CodingKey { case doors, add }

  init(from decoder: Decoder) throws {
    piece = try FitsPiece(from: decoder)
    let c = try decoder.container(keyedBy: Keys.self)
    doors = try c.decodeIfPresent([ShelfDoor].self, forKey: .doors) ?? []
    add = try c.decode(Act.self, forKey: .add)
  }

  var label: String { piece.label }
  var says: String { piece.says }
  var now: [Part] { piece.now }
  var parts: [Part] { piece.parts }
  var state: FitsPiece<Got>.State { piece.state }
  var got: Got? { piece.got }
  var isGot: Bool { piece.isGot }
  var title: String { piece.title }
  var text: String? { piece.text }
  var asks: [Act]? { piece.asks }
}

// MARK: - All

/// What wants doing, and a line of each. Its line, covers and small pictures are drawn from the other pages of the same paper.
struct ShelfAll: FitsGot {
  /// At the end of Money’s heading: “£412” and “left”, or “Hidden” alone.
  struct Money: Decodable, Equatable {
    var value: String
    var unit: String?
  }
  struct Files: Decodable, Equatable { var end: String }
  struct Line: Decodable, Equatable, Identifiable {
    var to: ShelfId
    var title: String
    var text: String
    var value: String?
    var unit: String?
    var id: ShelfId { to }
  }
  struct Top: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var href: String
    var sealed: Bool?
  }
  /// (`title` isn’t there until it can be said truthfully: its room’s kept)
  private enum CodingKeys: String, CodingKey { case head = "title", text, then, lit, acts, money, files, lines, top }
  var head: String?
  var text: String?
  var then: String?
  /// Something wants doing: its first bar is orange.
  var lit: Bool?
  var acts: [Act]?
  var money: Money?
  var files: Files?
  var lines: [Line]
  var top: [Top]

  var title: String { head ?? "" }
  var line: String? { text }
  var isSound: Bool { true }
}

// MARK: - Mail

struct ShelfMail: FitsGot {
  /// Somebody who wants an answer, or wrote last. `title` and what’s after it are said while it’s the one that’s chosen.
  struct One: Decodable, Equatable, Identifiable {
    var id: String
    var face: Face
    var name: String
    var time: String
    var title: String
    var says: String
    var then: String?
    var asks: Bool?
    var href: String
    var acts: [Act]
  }
  struct Quiet: Decodable, Equatable {
    var title: String
    var text: String
  }
  var faces: [One]
  /// How many are new.
  var unread: Int
  /// Nothing’s new: what’s said until one of them’s chosen.
  var quiet: Quiet?
  var rows: [RoomPost.Row]

  var title: String { quiet?.title ?? faces.first?.title ?? "" }
  var line: String? { quiet?.text ?? faces.first?.says }
  var isSound: Bool { !faces.isEmpty }
}

// MARK: - Money

struct ShelfMoney: FitsGot {
  /// Where some of it went: how much of all that did, 0 to 1. The last is what’s left of it, in grey (`other`).
  struct Spent: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var value: String
    var part: Double
    /// Its colour, 0 to 0.7: only with `more`, and nil is grey.
    var ink: Double?
  }
  var value: String
  var says: String
  /// Both, for whoever’s listening.
  var about: String
  /// A day to a place, as far as today. None where the month isn’t known whole. With `more` it goes from one pay to the next, which can be as many as 50.
  var days: [RoomPurse.Day]
  var long: Int
  var last: Double?
  var zero: Double?
  var bills: [RoomPurse.Bill]
  var spent: [Spent]?
  /// What can be gone into. Nil where the page says nothing of it, and where it couldn’t be read: Money’s as it was without.
  var more: ShelfPurse?

  var title: String { value }
  var line: String? { says }
  var isSound: Bool { days.count <= ShelfPurse.longest && long <= ShelfPurse.longest && (spent.map { (2...4).contains($0.count) } ?? true) }
  /// There’s a line to draw, and a day to slide to.
  var hasLine: Bool { days.count > 1 }
}

extension ShelfMoney {
  private enum CodingKeys: String, CodingKey { case value, says, about, days, long, last, zero, bills, spent, more }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    value = try c.decode(String.self, forKey: .value)
    says = try c.decode(String.self, forKey: .says)
    about = try c.decode(String.self, forKey: .about)
    days = try c.decode([RoomPurse.Day].self, forKey: .days)
    long = try c.decode(Int.self, forKey: .long)
    last = try c.decodeIfPresent(Double.self, forKey: .last)
    zero = try c.decodeIfPresent(Double.self, forKey: .zero)
    bills = try c.decode([RoomPurse.Bill].self, forKey: .bills)
    spent = try c.decodeIfPresent([Spent].self, forKey: .spent)
    more = c.ifSound(ShelfPurse.self, forKey: .more)
    // (what has to go with the rest of Money. A colour that isn’t in the strip is never looked for, nor a day past the last)
    if more?.sorts?.map(\.id) != spent?.map(\.id) { more?.sorts = nil }
    if more?.dates.count != days.count { more?.dates = [] }
  }
}

// MARK: - What Money has more of

/// Something that’s left out by itself where its lists don’t go together, and nothing else with it.
protocol ShelfSound: Decodable { var isSound: Bool { get } }

private extension KeyedDecodingContainer {
  /// Nil where it isn’t there, can’t be read, or isn’t sound.
  func ifSound<One: ShelfSound>(_ type: One.Type, forKey key: Key) -> One? {
    guard let one = try? decodeIfPresent(type, forKey: key), one.isSound else { return nil }
    return one
  }
}
/// The same of a list: one that isn’t sound takes its list with it, as they go together.
extension Array: ShelfSound where Element: ShelfSound { var isSound: Bool { allSatisfy(\.isSound) } }

/// The colours, a cost to try, the year and what’s offered. Each is sound by itself: one that isn’t is left out, and the rest of Money stays.
struct ShelfPurse: Equatable, ShelfSound {
  /// The switch back: off, the app doesn’t say it can (`can.purse`), the page tells it nothing of this, and Money is as it was.
  static let isOn = true
  /// The most days there can be from one pay to the next.
  static let longest = 50

  /// A quiet line under the rest.
  struct Row: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var text: String
    var amount: String?
    var href: String?
    var act: Act?
  }
  /// “22 December”, for each day Money has one of. None where they don’t go with its days.
  var dates: [String]
  /// The same as the strip’s, in its order.
  var sorts: [ShelfSort]?
  var `try`: ShelfTry?
  var year: ShelfYear?
  var offer: ShelfOffer?
  var rows: [Row]?

  var isSound: Bool { true }
}

extension ShelfPurse {
  private enum CodingKeys: String, CodingKey { case dates, sorts, `try`, year, offer, rows }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    dates = (try? c.decodeIfPresent([String].self, forKey: .dates)) ?? []
    sorts = c.ifSound([ShelfSort].self, forKey: .sorts)
    `try` = c.ifSound(ShelfTry.self, forKey: .try)
    year = c.ifSound(ShelfYear.self, forKey: .year)
    offer = c.ifSound(ShelfOffer.self, forKey: .offer)
    rows = (try? c.decodeIfPresent([Row].self, forKey: .rows)).map { Array($0.prefix(4)) }
  }
}

/// One colour of the strip, tapped: its own line, and what it went on.
struct ShelfSort: Equatable, Identifiable, ShelfSound {
  struct Row: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var when: String
    var amount: String
  }
  struct More: Decodable, Equatable {
    var title: String
    var href: String
  }
  var id: String
  /// 0 to 0.7. Nil is grey.
  var ink: Double?
  var value: String
  /// “on food, £24 less than usual”
  var says: String
  /// Both, for whoever’s listening.
  var about: String
  /// How high it was by the end of each day, as far as payments have been seen: that may be a day or three short of Money’s own. `was` is the time before, on the same scale.
  var days: [Double]
  /// One for each of them: “£265 by 21 December”.
  var at: [String]
  var was: [Double]?
  var wasName: String?
  /// Six at most, pressed as `sort:` and its id.
  var rows: [Row]
  var more: More?
  var note: String?

  /// How many days its picture is: all of either line, whatever the month is said to be.
  func long(in month: Int) -> Int { max(month, days.count, was?.count ?? 0) }
  /// The longest it can say as a finger goes along it. (Three, as the one with the most letters isn’t always the widest)
  var longest: [String] { Array(at.sorted { $0.count > $1.count }.prefix(3)) }

  var isSound: Bool { at.count == days.count && days.count <= ShelfPurse.longest && (was?.count ?? 0) <= ShelfPurse.longest && rows.count <= 6 }
}

/// A cost, and what it would leave a day.
struct ShelfTry: Equatable, ShelfSound {
  /// (one this app doesn’t know has no verdict)
  enum Verdict: String, Decodable {
    case easy, just, tight, over, plain
    init(from decoder: Decoder) throws { self = Verdict(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .plain }
  }
  struct Cost: Decodable, Equatable {
    var cost: String
    var day: String
    var says: String
    var `is`: Verdict
    /// How high the dotted line ends, on the line’s own scale: under 0 is under nothing, and -1 at the least.
    var end: Double
    var title: String
    /// `wait` is said of it, and not `or`.
    var wait: Bool?
  }
  var act: String
  /// A day to a place, from today to the day before payday.
  var days: [String]
  /// Which of `costs` it opens at.
  var from: Int
  var costs: [Cost]
  var wait: String
  var or: String
  var note: String?
  /// Remind me then, and Never mind.
  var acts: [Act]

  var isSound: Bool { costs.indices.contains(from) && costs.count <= 30 && !days.isEmpty && days.count <= ShelfPurse.longest && acts.count == 2 && costs.allSatisfy { $0.end >= -1 } }
}

/// What was kept of each month, or each pay.
struct ShelfYear: Equatable, ShelfSound {
  struct Said: Decodable, Equatable {
    var title: String
    var text: String
  }
  struct Month: Decodable, Equatable, Identifiable {
    var id: String
    var short: String
    /// -1 to 1. Nil is a gap: nothing’s known of it.
    var part: Double?
    var title: String
    var text: String
    /// It isn’t over yet.
    var going: Bool?
    /// Not all of it was seen, and it isn’t counted.
    var partly: Bool?
  }
  /// A bill a good way off, or one that’s gone up.
  struct Ahead: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var says: String
    var amount: String
    var href: String?
  }
  var value: String
  var says: String
  var about: String
  /// Which of `months` is this one.
  var now: Int
  /// What the month’s page says of it.
  var row: Said
  /// “Back to December”
  var back: String
  var months: [Month]
  var ahead: [Ahead]?
  var by: ShelfOffer?

  var isSound: Bool { months.indices.contains(now) && months.count <= 12 && months.allSatisfy { abs($0.part ?? 0) <= 1 } && (ahead?.count ?? 0) <= 5 && by?.isSound != false }
}

/// The one thing offered or asked: two buttons at most, the first of them gold.
struct ShelfOffer: Equatable, ShelfSound {
  var text: String
  var then: String?
  var acts: [Act]

  var isSound: Bool { (1...2).contains(acts.count) }
}

/// What their files take up, and of what.
struct ShelfSpace: Equatable, ShelfSound {
  struct Part: Decodable, Equatable, Identifiable {
    var id: String
    var label: String
    var value: String
    var part: Double
    /// Its colour, 0 to 0.7. Nil is grey.
    var ink: Double?
  }
  var value: String
  var says: String
  var sorts: [Part]?

  var isSound: Bool { sorts.map { (2...4).contains($0.count) } ?? true }
}

// MARK: - Files

struct ShelfFiles: FitsGot {
  /// (one this app doesn’t know is anything else)
  enum Sort: String, Decodable {
    case paper, picture, other
    init(from decoder: Decoder) throws { self = Sort(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .other }
  }
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    /// Nil only as it was kept, where it isn’t known to be so all day.
    var when: String?
    /// “PDF, 240 KB”: all that’s known of it.
    var `is`: String?
    var glyph: String
    var pic: String?
    var sort: Sort
    var href: String
  }
  /// One that runs out.
  struct End: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var says: String
    var href: String
  }
  struct Folder: Decodable, Equatable, Identifiable {
    struct Small: Decodable, Equatable {
      var pic: String?
      var `is`: String?
    }
    var id: String
    var title: String
    var says: String
    var href: String
    /// The newest things in it, the newest first. Nil: not known yet.
    var two: [Small]?
  }
  /// The newest first.
  var items: [Item]
  var ends: [End]
  var folders: [Folder]
  /// Under three of them: Scan or add.
  var act: Act?
  /// The room they take. Nil where the page says nothing of it, and where it couldn’t be read.
  var space: ShelfSpace?

  var title: String { items.first?.title ?? "" }
  var line: String? { items.first?.when }
  var isSound: Bool { !items.isEmpty }
}

extension ShelfFiles {
  private enum CodingKeys: String, CodingKey { case items, ends, folders, act, space }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    items = try c.decode([Item].self, forKey: .items)
    ends = try c.decode([End].self, forKey: .ends)
    folders = try c.decode([Folder].self, forKey: .folders)
    act = try c.decodeIfPresent(Act.self, forKey: .act)
    space = c.ifSound(ShelfSpace.self, forKey: .space)
  }
}

// MARK: - Notes

struct ShelfNotes: FitsGot {
  struct Item: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var words: String?
    /// Nil only as it was kept, by its name alone: what’s in it isn’t here yet.
    var when: String?
    var href: String
    /// It has its lock; and `shut`: it isn’t open here, and nothing that’s in it is known.
    var sealed: Bool?
    var shut: Bool?
    /// It’s here by its name alone, as it was kept, and what it says is on its way: which isn’t to say that it says nothing.
    var isNamed: Bool { when == nil && shut != true && (words ?? "").isEmpty }
  }
  /// The newest first: it’s the one that’s large.
  var items: [Item]
  /// What opens them.
  var act: Act?

  var title: String { items.first?.title ?? "" }
  var line: String? { items.first?.words }
  var isSound: Bool { !items.isEmpty }
}

// MARK: - Lists

struct ShelfLists: FitsGot {
  struct Item: Decodable, Equatable, Identifiable {
    /// What’s pressed, with `on` or `off`: which it’s to be.
    var id: String
    var text: String
    var on: Bool
    /// It’s only to be looked at.
    var off: Bool?
  }
  struct One: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var done: Int
    var of: Int
    /// “8 of 14 done”, and “6 left”. Nil only as it was kept, by its name alone: nothing’s said then of what’s on it, nor that nothing is.
    var says: String?
    var left: String?
    var href: String
    var sealed: Bool?
    var items: [Item]
    /// The last line of them, which opens it: “and 9 more”.
    var more: String?
    var isDone: Bool { of > 0 && done >= of }
  }
  /// Which of them the bar and All go by.
  var now: Int
  /// The first is the one that’s large.
  var lists: [One]

  var title: String { lists.first?.title ?? "" }
  var line: String? { lists.first?.says }
  var isSound: Bool { lists.indices.contains(now) && lists.allSatisfy { $0.done >= 0 && $0.done <= $0.of } }
  /// The one the bar and All go by.
  var its: One { lists[now] }
}

// MARK: - Trips

struct ShelfTrips: FitsGot {
  struct Stop: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var text: String?
    /// The heading over it, where a day begins.
    var day: String?
    /// How far over it stands: 0 home, 1 there.
    var side: Double
    /// How far below it the next one is, in points, or the line’s end below the last.
    var gap: Double
  }
  struct Now: Decodable, Equatable {
    var after: Int
    /// 0 to 1 of the way to the next.
    var part: Double
  }
  struct Pack: Decodable, Equatable {
    var done: Int
    var of: Int
    var says: String
    var href: String
  }
  struct Row: Decodable, Equatable, Identifiable {
    var id: String
    var title: String
    var text: String
    var href: String
  }
  /// The large figure, and what’s beside it. None where it has no dates.
  var value: String?
  var unit: String?
  var text: String?
  var name: String
  var href: String
  var stops: [Stop]
  /// Which side the line ends at, where it goes on past the last of them.
  var end: Double?
  var now: Now?
  /// What’s between the fourth and the last: “and 5 more”.
  var more: String?
  var pack: Pack?
  /// The trips after it, and then those that are over.
  var rows: [Row]

  var title: String { [value, unit].compactMap { $0 }.joined(separator: " ").isEmpty ? name : [value, unit].compactMap { $0 }.joined(separator: " ") }
  var line: String? { text }
  var isSound: Bool { stops.allSatisfy { $0.gap >= 0 && $0.gap <= 400 } && (now.map { stops.indices.contains($0.after) } ?? true) && (more == nil || stops.count == 5) }
}
