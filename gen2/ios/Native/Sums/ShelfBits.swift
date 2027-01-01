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
  }
  var value: String
  var says: String
  /// Both, for whoever’s listening.
  var about: String
  /// A day to a place, as far as today. None where the month isn’t known whole.
  var days: [RoomPurse.Day]
  var long: Int
  var last: Double?
  var zero: Double?
  var bills: [RoomPurse.Bill]
  var spent: [Spent]?

  var title: String { value }
  var line: String? { says }
  var isSound: Bool { days.count <= 31 && long <= 31 && (spent.map { (2...4).contains($0.count) } ?? true) }
  /// There’s a line to draw, and a day to slide to.
  var hasLine: Bool { days.count > 1 }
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

  var title: String { items.first?.title ?? "" }
  var line: String? { items.first?.when }
  var isSound: Bool { !items.isEmpty }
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
