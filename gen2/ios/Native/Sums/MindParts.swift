import Foundation

/// The page Ask makes to answer something: one part that’s the whole of it (`k: 'mind'`). The same as app/src/native/parts-mind.ts, and drawn by Native/Mind.
/// A block, a picture or a colour that this app hasn’t got is left out, and never costs them the rest of their answer.
struct MindPart: Decodable, Equatable {
  enum State: String, Decodable { case ready, look, made, done }
  var state: State
  /// What they said, small, over the answer.
  var asked: String?
  var title: String?
  var says: String?
  /// How they are, one plain line under the title, for as long as it’s so.
  var how: MindHow?
  /// Figures in its words that can be held to see where they’re from. Those that may be are `holds` (MindHeldSums.swift).
  var held: [MindHeld]
  /// A figure that’s the whole of the answer: £1,960.
  var figure: String?
  /// Its words are still being written.
  var writing: Bool
  var picture: MindPicture?
  var blocks: [MindBlock]
  var pill: MindPill
  /// What they could ask, when nothing has been.
  var openers: [Act]
  /// It’s offering this itself, and wasn’t asked.
  var first: Bool
  /// What’s pressed to undo it, once it’s kept.
  var undo: String?
  /// All that’s been said in this talk, from the second thing on.
  var said: MindSaidSoFar?
  /// Something’s being asked of what’s been kept already, and that’s still what’s on the page.
  var stays: Bool

  private enum Keys: String, CodingKey { case state, asked, title, says, how, held, figure, writing, picture, blocks, pill, openers, first, undo, said, stays = "kept" }
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    state = try c.decode(State.self, forKey: .state)
    asked = try c.decodeIfPresent(String.self, forKey: .asked)
    title = try c.decodeIfPresent(String.self, forKey: .title)
    says = try c.decodeIfPresent(String.self, forKey: .says)
    how = try c.decodeIfPresent(MindMaybe<MindHow>.self, forKey: .how)?.it
    held = (try c.decodeIfPresent([MindMaybe<MindHeld>].self, forKey: .held) ?? []).compactMap(\.it)
    figure = try c.decodeIfPresent(String.self, forKey: .figure)
    writing = try c.decodeIfPresent(Bool.self, forKey: .writing) ?? false
    picture = try c.decodeIfPresent(MindMaybe<MindPicture>.self, forKey: .picture)?.it
    blocks = (try c.decodeIfPresent([MindMaybe<MindBlock>].self, forKey: .blocks) ?? []).compactMap(\.it)
    pill = try c.decodeIfPresent(MindPill.self, forKey: .pill) ?? MindPill()
    openers = (try c.decodeIfPresent([MindMaybe<Act>].self, forKey: .openers) ?? []).compactMap(\.it)
    first = try c.decodeIfPresent(Bool.self, forKey: .first) ?? false
    undo = try c.decodeIfPresent(String.self, forKey: .undo)
    said = try c.decodeIfPresent(MindMaybe<MindSaidSoFar>.self, forKey: .said)?.it
    stays = try c.decodeIfPresent(Bool.self, forKey: .stays) ?? false
  }
}

/// “Not well, since today”. It’s InFlite’s own words, and they’re the only one who’s ever shown it.
struct MindHow: Decodable, Equatable, Sendable {
  var says: String
  /// For whoever hears it: “How you are: not well, since today”.
  var heard: String
}

/// A figure in its words, and the part of the day it’s from, in the day’s order: “Out” at 7:30, “Home” at 10:30, and what somebody wrote that it comes down to.
struct MindHeld: Decodable, Equatable, Identifiable {
  enum Place: String, Decodable { case title, says }
  struct Row: Decodable, Equatable, Identifiable {
    var id: String
    var time: String?
    var title: String
    /// What it allows for, or somebody’s own words, which come in their marks.
    var detail: String?
    /// Minutes to the next.
    var gap: Int?
    /// It’s the one they’re holding.
    var on: Bool?
  }
  struct Door: Decodable, Equatable {
    var label: String
    var href: String
  }
  var id: String
  /// It, exactly as it is in the title, or in the line under that.
  var put: String
  var place: Place
  /// For whoever hears it: “7:30. Where it’s from”.
  var heard: String
  var rows: [Row]
  /// “2 minutes to spare”.
  var says: String?
  /// What it comes down to, to be opened.
  var open: Door?
  /// What the line at the foot says for as long as it’s held.
  var line: MindSaying

  /// What’s said while it’s held is said of it, by this.
  var field: String { "fig:" + id }

  private enum Keys: String, CodingKey { case id, put, place = "in", heard, rows, says, open, line }
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    id = try c.decode(String.self, forKey: .id)
    put = try c.decode(String.self, forKey: .put)
    place = try c.decode(Place.self, forKey: .place)
    heard = try c.decode(String.self, forKey: .heard)
    rows = try c.decode([MindMaybe<Row>].self, forKey: .rows).compactMap(\.it)
    says = try c.decodeIfPresent(String.self, forKey: .says)
    open = try c.decodeIfPresent(MindMaybe<Door>.self, forKey: .open)?.it
    line = try c.decode(MindSaying.self, forKey: .line)
    // (one with nothing to show for it isn’t to be held)
    if rows.isEmpty { throw DecodingError.dataCorruptedError(forKey: .rows, in: c, debugDescription: "It’s from nowhere") }
  }
}

/// One of a list that may be something a newer page has and this app hasn’t.
struct MindMaybe<Of: Decodable>: Decodable {
  let it: Of?
  init(from decoder: Decoder) throws { it = try? Of(from: decoder) }
}

/// What sort of thing a line’s about, which is its colour.
enum MindTone: String, Decodable, Equatable {
  case sun, rain, go, calm, heart
  init(from decoder: Decoder) throws { self = MindTone(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .sun }
}

/// Something it found, and where.
struct MindFind: Decodable, Equatable, Identifiable {
  var id: String
  var glyph: String
  var tone: MindTone
  var title: String
  var detail: String?
  /// `detail` is what somebody wrote, as they wrote it.
  var quote: Bool?
  var href: String?
  /// Still being worked out.
  var going: Bool?
}

/// Somewhere on the day’s arc.
struct MindPin: Decodable, Equatable {
  /// Where it would go, lit; where it is now, as a ring; or just looked up, lit with its time over it.
  enum Kind: String, Decodable { case new, was, found }
  var id: String
  /// Hours after midnight.
  var at: Double
  var time: String
  var glyph: String
  var face: Face?
  var kind: Kind?
  private enum CodingKeys: String, CodingKey { case id, at, time, glyph, face, kind = "is" }
  /// The one that moves and the ring where it was are the same thing, so they share an id.
  var key: String { kind == .was ? id + " was" : id }
  var isLit: Bool { kind == .new || kind == .found }
}

/// A colour by what it’s for: how hard, 1 to 7, or a part of a season.
enum MindInk: Decodable, Equatable, Hashable {
  enum Phase: String { case base, build, race, taper, easier, rest }
  case number(Int), phase(Phase)
  init(from decoder: Decoder) throws {
    let c = try decoder.singleValueContainer()
    if let n = try? c.decode(Int.self) { self = .number(n) } else { self = .phase(Phase(rawValue: (try? c.decode(String.self)) ?? "") ?? .rest) }
  }
}

struct MindFlag: Decodable, Equatable {
  /// Which of a line’s points it’s at, or how far along a ride, 0 to 1.
  var at: Double
  var label: String
}

struct MindDay: Decodable, Equatable {
  var pins: [MindPin]
  /// When it rains, from and to.
  var wet: [[Double]]?
  var wetSaid: String?
  var up: Double
  var down: Double
  var says: String
}
struct MindTrace: Decodable, Equatable {
  /// 0 to 1, evenly spaced.
  var points: [Double]
  /// As it stood.
  var was: [Double]?
  /// `now` and `dip` are places along `points`.
  var now: Double?
  var dip: [Double]?
  var flag: MindFlag?
  var says: String
}
struct MindBars: Decodable, Equatable {
  struct Bar: Decodable, Equatable {
    var part: Double
    var ink: MindInk
    var missed: Bool?
    var label: String?
  }
  var items: [Bar]
  var flag: Bool?
  var says: String
}
struct MindClimb: Decodable, Equatable {
  struct Piece: Decodable, Equatable {
    /// How far along it’s from and to, 0 to 1, or which of the heights.
    var from: Double
    var to: Double
    var label: String
    /// 1, or 2 for the hardest.
    var hard: Int
  }
  var heights: [Double]
  var marks: [Piece]
  var says: String
}
struct MindEffort: Decodable, Equatable {
  /// How hard, and their heart, both 0 to 1: nil where there’s none.
  var bars: [Double?]
  var heart: [Double?]
  var marks: [MindFlag]
  var says: String
}
struct MindSwap: Decodable, Equatable {
  struct Side: Decodable, Equatable {
    var day: String
    var glyph: String
    var title: String
    var detail: String?
    var on: Bool?
  }
  var a: Side
  var b: Side
  var says: String
}
struct MindWays: Decodable, Equatable {
  struct Way: Decodable, Equatable {
    /// Encoded, five places.
    var line: String
    var ink: Int
  }
  var lines: [Way]
  /// Where they set out from: latitude, longitude.
  var at: [Double]?
  var says: String
}
struct MindPhoto: Decodable, Equatable {
  var pic: String
  var says: String
}

enum MindPicture: Decodable, Equatable {
  case day(MindDay), line(MindTrace), bars(MindBars), climb(MindClimb), effort(MindEffort), swap(MindSwap), ways(MindWays), photo(MindPhoto)

  private enum Keys: String, CodingKey { case p }
  init(from decoder: Decoder) throws {
    let kind = try decoder.container(keyedBy: Keys.self).decode(String.self, forKey: .p)
    switch kind {
    case "day": self = .day(try MindDay(from: decoder))
    case "line": self = .line(try MindTrace(from: decoder))
    case "bars": self = .bars(try MindBars(from: decoder))
    case "climb": self = .climb(try MindClimb(from: decoder))
    case "effort": self = .effort(try MindEffort(from: decoder))
    case "swap": self = .swap(try MindSwap(from: decoder))
    case "ways": self = .ways(try MindWays(from: decoder))
    case "photo": self = .photo(try MindPhoto(from: decoder))
    default: throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "No picture called \(kind)"))
    }
  }

  /// Which it is, so that one that only changes isn’t taken for another.
  var kind: String {
    switch self {
    case .day: "day"
    case .line: "line"
    case .bars: "bars"
    case .climb: "climb"
    case .effort: "effort"
    case .swap: "swap"
    case .ways: "ways"
    case .photo: "photo"
    }
  }
  /// What it shows, in words, for whoever can’t see it.
  var says: String {
    switch self {
    case .day(let p): p.says
    case .line(let p): p.says
    case .bars(let p): p.says
    case .climb(let p): p.says
    case .effort(let p): p.says
    case .swap(let p): p.says
    case .ways(let p): p.says
    case .photo(let p): p.says
    }
  }
}

// MARK: - What’s under it

struct MindRow: Decodable, Equatable, Identifiable {
  var id: String
  var time: String
  var title: String
  var detail: String?
  var glyph: String?
  var face: Face?
  /// As it’d be if this is kept.
  var new: Bool?
  /// It’d go.
  var off: Bool?
  var href: String?
}
struct MindKey: Decodable, Equatable {
  var ink: MindInk
  var day: String?
  var name: String
  var end: String?
}
/// A session’s part: how much of it, how high and how hard.
struct MindPiece: Decodable, Equatable {
  var wide: Double
  var high: Double
  var zone: Int
}
struct MindFigure: Decodable, Equatable {
  var value: String
  var label: String
}
struct MindPassage: Decodable, Equatable {
  var text: String
  var large: Bool?
  var quiet: Bool?
}
struct MindList: Decodable, Equatable {
  var title: String?
  var items: [String]
  var numbered: Bool?
  var ticks: Bool?
}
struct MindTable: Decodable, Equatable {
  var title: String?
  var heads: [String]
  var rows: [[String]]
}
struct MindSource: Decodable, Equatable {
  struct Line: Decodable, Equatable {
    var text: String
    var lit: Bool?
  }
  var who: String
  var face: Face?
  var glyph: String?
  var when: String?
  var href: String?
  var lines: [Line]
}
struct MindDraft: Decodable, Equatable {
  enum Via: String, Decodable { case mail, chat }
  var to: String
  var face: Face?
  /// What a letter’s called, which goes with it.
  var subject: String?
  var text: String
  var via: Via
}
struct MindWrote: Decodable, Equatable {
  var title: String?
  var text: String
}

struct MindBlock: Decodable, Equatable, Identifiable {
  enum What: Equatable {
    case finds([MindFind]), rows([MindRow]), keys([MindKey]), blocks([MindPiece], says: String), figures([MindFigure]), words(MindPassage), list(MindList), table(MindTable)
    case source(MindSource), draft(MindDraft), wrote(MindWrote), chips([Act]), line(MindTrace)
  }
  let id: String
  let what: What

  private enum Keys: String, CodingKey { case id, b, items, says }
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self), kind = try c.decode(String.self, forKey: .b)
    id = try c.decode(String.self, forKey: .id)
    func items<Of: Decodable>(_ of: Of.Type) throws -> [Of] { try c.decode([MindMaybe<Of>].self, forKey: .items).compactMap(\.it) }
    switch kind {
    case "finds": what = .finds(try items(MindFind.self))
    case "rows": what = .rows(try items(MindRow.self))
    case "keys": what = .keys(try items(MindKey.self))
    case "blocks": what = .blocks(try items(MindPiece.self), says: try c.decodeIfPresent(String.self, forKey: .says) ?? "")
    case "figures": what = .figures(try items(MindFigure.self))
    case "words": what = .words(try MindPassage(from: decoder))
    case "list": what = .list(try MindList(from: decoder))
    case "table": what = .table(try MindTable(from: decoder))
    case "source": what = .source(try MindSource(from: decoder))
    case "draft": what = .draft(try MindDraft(from: decoder))
    case "wrote": what = .wrote(try MindWrote(from: decoder))
    case "chips": what = .chips(try items(Act.self))
    case "line": what = .line(try MindTrace(from: decoder))
    default: throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "No block called \(kind)"))
    }
  }
}

/// What’s at the foot, where the menu is on other pages.
struct MindPill: Decodable, Equatable {
  struct Keep: Decodable, Equatable {
    var id: String
    var label: String
  }
  /// What it’s doing, or something they might say next.
  var words: String?
  /// `words` is to be pressed: its id.
  var press: String?
  var busy: Bool?
  var keep: Keep?
  /// What puts it all back.
  var drop: String?
  /// What’s typed is told by this id.
  var field: String?
  /// What the one line at the foot says. Only where this is there is the foot the line and its slot (MindFootSums.swift): otherwise it’s the one above.
  var line: MindSaying?
  var slot: MindSlot?
  /// What they might say, over the keyboard until the first letter.
  var next: [Act]?
}

extension MindPill {
  private enum Keys: String, CodingKey { case words, press, busy, keep, drop, field, line, slot, next }
  /// (in an extension, so that one with nothing in it can still be made. Whatever can’t be read of the last three is left out by itself, and never costs them their answer)
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    words = try c.decodeIfPresent(String.self, forKey: .words)
    press = try c.decodeIfPresent(String.self, forKey: .press)
    busy = try c.decodeIfPresent(Bool.self, forKey: .busy)
    keep = try c.decodeIfPresent(Keep.self, forKey: .keep)
    drop = try c.decodeIfPresent(String.self, forKey: .drop)
    field = try c.decodeIfPresent(String.self, forKey: .field)
    line = try c.decodeIfPresent(MindMaybe<MindSaying>.self, forKey: .line)?.it
    slot = try c.decodeIfPresent(MindMaybe<MindSlot>.self, forKey: .slot)?.it
    next = try c.decodeIfPresent([MindMaybe<Act>].self, forKey: .next)?.compactMap(\.it)
  }
}

/// What the line says, by InFlite and never by the model.
struct MindSaying: Decodable, Equatable {
  var words: String
  /// Shorter ways of it, the longest first. The last is for the largest sizes of text.
  var less: [String]?
  /// What it names, for whoever hears it: “Ask, about Saturday”.
  var about: String?
}

/// The one row over the line. One thing at a time, so there’s never a gold one beside a quiet one.
enum MindSlot: Decodable, Equatable {
  /// `going`: it’s been pressed, and can’t be again.
  case gold(id: String, label: String, going: Bool)
  /// One or two.
  case quiet([Act])
  /// `stop`: what’s pressed to stop it. `till`: when something goes to somebody, for its seconds to be counted.
  case doing(String, stop: String?, till: Date?)

  private enum Keys: String, CodingKey { case s, id, label, going, items, words, stop, till }
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self), kind = try c.decode(String.self, forKey: .s)
    switch kind {
    case "gold": self = .gold(id: try c.decode(String.self, forKey: .id), label: try c.decode(String.self, forKey: .label), going: try c.decodeIfPresent(Bool.self, forKey: .going) ?? false)
    case "quiet": self = .quiet(Array(try c.decode([MindMaybe<Act>].self, forKey: .items).compactMap(\.it).prefix(2)))
    case "doing": self = .doing(try c.decode(String.self, forKey: .words), stop: try c.decodeIfPresent(String.self, forKey: .stop), till: try c.decodeIfPresent(Double.self, forKey: .till).map { Date(timeIntervalSince1970: $0 / 1000) })
    default: throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "Nothing over the line is called \(kind)"))
    }
  }
}

/// All that’s been said in a talk, the oldest first.
struct MindSaidSoFar: Decodable, Equatable {
  struct Row: Decodable, Equatable, Identifiable {
    /// `kept`: it was. `unsent`: a message that hasn’t gone.
    enum Mark: String { case kept, unsent }
    var id: String
    var asked: String
    var title: String
    var mark: String?
    /// The page they’re at.
    var on: Bool?
    var isMarked: Mark? { mark.flatMap { Mark(rawValue: $0) } }
  }
  /// What the talk’s about.
  var title: String
  var rows: [Row]
  /// Begins something new.
  var fresh: Act
}

extension MindPart {
  /// It has the line at its foot, and all that goes with it. Otherwise it’s as an older page is.
  var hasLine: Bool { FootLine.isOn && pill.line != nil }
  /// What they said yes to is being done, or put back. (Thinking and writing can be stopped, and this can’t.)
  var isKeeping: Bool { state != .look && pill.busy == true && pill.press == nil }
  /// Why it wasn’t kept, or wasn’t put back.
  var missed: String? {
    for block in blocks where block.id == "wrong" { if case .words(let its) = block.what { return its.text } }
    return nil
  }
}

extension Paper {
  /// Ask’s answer, which has the whole of its page.
  var mind: MindPart? {
    for part in parts { if case .mind(let p) = part.what { return p } }
    return nil
  }
}
