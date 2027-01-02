import Foundation

/// A page the app draws itself, as the web page gives it. app/src/native/paper.ts says the same, and Fixtures/papers holds
/// both to it. The rules are in NATIVE.md. Pure, and tested.
struct Sky: Codable, Equatable {
  /// Hours after midnight where they are.
  var at: Double
  /// 0 to 1.
  var cloud: Double
  /// Millimetres an hour, melted.
  var rain: Double
  var snow: Double
  /// How far it can be seen, in km.
  var see: Double
  /// Km an hour.
  var wind: Double
  /// °C.
  var temp: Double
}

struct Scene: Codable, Equatable {
  enum View: String, Codable { case shore, wood, bank, reeds, high, ridge, low }
  struct Climb: Codable, Equatable {
    var done: Double
    var reach: Double
  }
  var view: View
  var now: Sky
  /// 0 to 12, already six months on south of the equator.
  var month: Double
  var up: Double?
  var down: Double?
  /// 0 new, 0.5 full, 1 new again.
  var moon: Double
  /// -1 a drought, 0 as usual, 1 very wet; nil where it isn’t known.
  var ground: Double?
  var hours: [Sky]?
  var days: [Sky]?
  var climb: Climb?
}

struct Act: Codable, Equatable, Identifiable {
  enum Kind: String, Codable { case go, plain, danger }
  struct Sure: Codable, Equatable {
    var title: String
    var detail: String?
    var label: String
  }
  var id: String
  var label: String
  var kind: Kind?
  var glyph: String?
  var href: String?
  var sure: Sure?
  var off: Bool?
  /// It opens these, as a menu, and does nothing itself.
  var acts: [Act]?
  /// One of several that can each be on, and is.
  var on: Bool?
  /// Only its glyph shows, and its label’s for whoever can’t see that.
  var small: Bool?
}

struct Face: Codable, Equatable {
  var id: String
  var name: String
  var pic: String?
  /// Its colour, `#rrggbbaa`.
  var ink: String?
}

struct Flag: Codable, Equatable {
  var id: String
  var on: Bool
  var off: Bool?
  /// Ticked, it’s done. Without this it’s only chosen.
  var todo: Bool?
  /// Only what’s done is ever crossed out. `mine` is what a finger has just made of it, before the page has said.
  func crosses(mine: Bool? = nil) -> Bool { todo == true && (mine ?? on) }
  /// How a tick’s said to whoever’s listening. What’s only picked isn’t done.
  static func said(on: Bool, isTodo: Bool) -> String { isTodo ? on ? "Done" : "Not done" : on ? "Chosen" : "Not chosen" }
}

struct PaperRow: Codable, Equatable, Identifiable {
  enum Tone: String, Codable { case late, past, unread }
  var id: String
  var title: String
  var detail: String?
  var end: String?
  var glyph: String?
  var face: Face?
  /// Several, one over the edge of the next: who a space is.
  var faces: [Face]?
  var pic: String?
  var tone: Tone?
  var href: String?
  var tick: Flag?
  var turn: Flag?
  var acts: [Act]?
  var right: Act?
  var left: Act?
  /// Which of a choice it is. False: one of a few that isn’t.
  var chosen: Bool?
  /// What’s told when it’s pressed, where it isn’t somewhere to go.
  var press: String?
  var off: Bool?
}

struct ListPart: Codable, Equatable {
  var title: String?
  var rows: [PaperRow]
  var end: Act?
  var fold: String?
  /// One letter of a long list, which the page’s edge has a way straight to.
  var letter: Bool?
}
struct SayPart: Codable, Equatable {
  enum Tone: String, Codable { case bad, good }
  /// Some of the words: `press` or `href` where they lead somewhere.
  struct Run: Codable, Equatable {
    var t: String
    var b: Bool?
    var i: Bool?
    var code: Bool?
    var gone: Bool?
    var href: String?
    var press: String?
  }
  var text: String
  var quiet: Bool?
  /// The same words, where some are bold or lead somewhere.
  var runs: [Run]?
  var strong: Bool?
  var tone: Tone?
  /// 1 the smallest to 7, and 3 is what’s usual.
  var size: Int?
  /// A list’s mark before it.
  var dot: String?
  var quote: Bool?
  var code: Bool?
}
struct FiguresPart: Codable, Equatable {
  struct Item: Codable, Equatable {
    var label: String
    var value: String
    var detail: String?
  }
  var items: [Item]
}
struct LinePart: Codable, Equatable {
  var title: String
  var value: String?
  var detail: String?
  var points: [Double?]
  var says: String
  var ends: [String]?
  /// From here on it’s what’s to come, and dotted: which of the points.
  var ahead: Int?
}
struct BarsPart: Codable, Equatable {
  struct Bar: Codable, Equatable {
    var name: String
    var value: String
    var part: Double
    /// Still to come: planned, and not done.
    var ahead: Bool?
  }
  var title: String?
  var rows: [Bar]
  /// Side by side, standing up: the days of a week.
  var stand: Bool?
}
struct ActsPart: Codable, Equatable { var acts: [Act] }
struct ChoosePart: Codable, Equatable {
  struct Item: Codable, Equatable, Identifiable {
    var id: String
    var label: String
    var glyph: String?
  }
  var label: String
  /// Over it.
  var title: String?
  var items: [Item]
  var on: String
}
struct FieldPart: Codable, Equatable {
  /// Put in the box whatever’s in it, once for each `n`.
  struct Fill: Codable, Equatable {
    var n: Int
    var text: String
  }
  /// What’s being answered, over the box, and what stops it.
  struct Re: Codable, Equatable {
    var label: String
    var text: String?
    var off: Act
  }
  var hint: String
  var send: String
  var text: String?
  var busy: Bool?
  var re: Re?
  var fill: Fill?
}
struct TalkPart: Codable, Equatable {
  struct Other: Codable, Equatable {
    var label: String
    var href: String
    /// What’s pressed in place of going there: it opens over the chat.
    var press: String?
  }
  struct Said: Codable, Equatable, Identifiable {
    var id: String
    var me: Bool
    var who: Face?
    var text: String?
    var pic: String?
    var time: String
    var day: String?
    var state: String?
    var other: Other?
    var plan: Plan?
    /// What it answers, its reactions, “Forwarded”, and what can be done with it: the ids of `Hold.acts`, and `mark`. Only where a message can be held (`can.marks`).
    var re: Re?
    var marks: [Mark]?
    var over: String?
    var can: [String]?
  }
  struct Re: Codable, Equatable {
    var id: String
    var who: String
    var text: String
    var href: String
  }
  /// One reaction, and how many gave it. `says` is who, in words.
  struct Mark: Codable, Equatable {
    var r: String
    var n: Int
    var mine: Bool?
    var says: String?
  }
  /// What there is to do with any of them, said once: the reactions offered, and what’s under those, in order.
  struct Hold: Codable, Equatable {
    var six: [Six]
    var acts: [HoldAct]
  }
  struct Six: Codable, Equatable {
    var r: String
    var name: String
  }
  struct HoldAct: Codable, Equatable, Identifiable {
    var id: String
    var label: String
    var glyph: String?
    /// It’s behind More.
    var more: Bool?
    var kind: Act.Kind?
    /// The app asks first.
    var sure: Act.Sure?
  }
  /// An invitation, or a plan that’s shared: it’s answered where it is.
  struct Plan: Codable, Equatable {
    enum Mine: String, Codable { case yes, maybe, no }
    var title: String
    var when: String?
    var detail: String?
    var glyph: String?
    var href: String?
    var mine: Mine?
    var says: String?
    var acts: [Act]?
  }
  var items: [Said]
  var hold: Hold?
  var more: Act?
  /// The one it’s opened at, the one that stays where it is while others come and go round it, and what asks for those after the last of these.
  var at: String?
  var stay: String?
  var later: Act?
}
struct HoursPart: Codable, Equatable {
  struct Hour: Codable, Equatable {
    var at: Double
    var time: String
    var glyph: String
    var says: String
    var temp: String
    var rain: String?
  }
  var items: [Hour]
}
struct DaysPart: Codable, Equatable {
  struct Day: Codable, Equatable {
    var day: String
    var short: String
    var name: String
    var says: String
    var count: Int
    var href: String
    var glyph: String?
    var high: String?
    var low: String?
    /// How warm and how cold, each 0 to 1 of all the days there are.
    var from: Double?
    var to: Double?
    /// A week’s days, each a piece of its own sky: the hours of it, when the sun’s up and down, and what’s on it that has a time.
    var skies: [Sky]?
    var up: Double?
    var down: Double?
    var plans: [Plan]?
  }
  struct Plan: Codable, Equatable {
    /// Hours after midnight.
    var at: Double
    var glyph: String
  }
  var items: [Day]
  var on: String?
}
struct MapPart: Codable, Equatable {
  var line: String
  var says: String
  var fly: Bool?
  var heights: [Double]?
}
/// The day’s things with a time, along the sun’s own way over the lake.
struct ArcPart: Codable, Equatable {
  struct Bead: Codable, Equatable, Identifiable {
    var id: String
    /// Hours after midnight.
    var at: Double
    var time: String
    var title: String
    var detail: String?
    var glyph: String?
    var face: Face?
    var href: String
    /// It’s to do, at a time.
    var tick: Flag?
  }
  var items: [Bead]
  /// The hour it is where their diary is, when there’s no weather to say it with.
  var now: Double?
}
/// A few places, each with the one thing worth knowing about it.
struct TilesPart: Codable, Equatable {
  struct Tile: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var glyph: String
    var value: String?
    var detail: String?
    var href: String
    /// The lake as it is now, behind it.
    var lake: Bool?
    /// A small line, or how much of a ring, 0 to 1.
    var line: [Double]?
    var ring: Double?
  }
  var items: [Tile]
}
/// Things as they look, side by side to be pushed along.
struct CardsPart: Codable, Equatable {
  struct Card: Codable, Equatable, Identifiable {
    var id: String
    var title: String
    var detail: String?
    var glyph: String
    var pic: String?
    /// The first of what’s written in it, a line each.
    var words: [String]?
    /// The shape of a route, encoded, five places.
    var line: String?
    var href: String
  }
  var title: String?
  var items: [Card]
}
/// The few they’re in touch with most.
struct FacesPart: Codable, Equatable {
  struct One: Codable, Equatable, Identifiable {
    var id: String
    var name: String
    var face: Face
    /// They’re there now.
    var on: Bool?
    var href: String
    /// How close they are, 0 to 1, which is how big they’re drawn.
    var near: Double?
    var says: String?
    /// What’s waiting from them.
    var count: Int?
  }
  var items: [One]
}
struct PeaksPart: Codable, Equatable {
  var top: String
  var you: String
}

// MARK: - What a page that’s read off the web’s is made of

struct HeadPart: Codable, Equatable {
  var text: String
  var says: String?
  var href: String?
  var press: String?
  var acts: [Act]?
}
/// Somewhere to type. It’s told as it’s typed, by the part’s id; `id:enter` is Return, and `id:out` that they’ve gone on from it.
struct InputPart: Codable, Equatable {
  var label: String
  var kind: String
  var value: String
  var hint: String?
  var error: String?
  var off: Bool?
  var holds: String?
  var fill: String?
  var keys: String?
  /// A key, typed as it’s written: capitals, and nothing put right or learned.
  var plain: Bool?
  var most: Int?
  var min: String?
  var max: String?
  var after: String?
  /// What was understood of it.
  var said: Understood?
  /// (14) Something’s been typed in it, which isn’t said back: on the way in, only the field itself has it.
  var typed: Bool?
}
/// What’s typed, large, with the words that were understood picked out, and what each came to under it.
struct Understood: Codable, Equatable {
  struct Bit: Codable, Equatable, Identifiable {
    var id: String
    var label: String
    var glyph: String
    var says: String?
    /// Which of the marks it’s from.
    var of: Int?
  }
  /// From and up to where in it, as the page counts letters (UTF-16).
  var marks: [[Int]]
  var bits: [Bit]
}
struct PickPart: Codable, Equatable {
  var label: String
  var on: String
  var items: [ChoosePart.Item]
  var hint: String?
  var error: String?
  var off: Bool?
}
struct SlidePart: Codable, Equatable {
  var label: String
  var value: Double
  var from: Double
  var to: Double
  var step: Double
  var says: String?
  var hint: String?
  var error: String?
  var off: Bool?
}
struct NotePart: Codable, Equatable {
  var text: String
  var bad: Bool?
  var acts: [Act]?
}
struct NonePart: Codable, Equatable {
  var title: String
  var text: String?
  var acts: [Act]?
  var glyph: String?
}
struct GoingPart: Codable, Equatable {
  var label: String
  /// 0 to 1, or nil while nobody knows.
  var part: Double?
  var said: String?
}
/// To be copied exactly.
struct CodePart: Codable, Equatable {
  var label: String
  var text: String
  /// It opens something, so it’s only copied for this iPhone and a few minutes.
  var brief: Bool?
  var hint: String?
  var acts: [Act]?
}
struct FoldPart: Equatable {
  var label: String
  var open: Bool
  var press: String
  var parts: [Part]
}
struct CardPart: Equatable {
  var parts: [Part]
  var says: String?
  var href: String?
  var press: String?
  var chosen: Bool?
}
struct ImagePart: Codable, Equatable {
  var pic: String
  var says: String
  /// Its width over its height.
  var shape: Double
}
/// Astra’s bike and rider, to be drawn here: the engine’s own record of how they are, which way they’re turned, and what’s looked at (`all`, `bike`, `rider` or
/// `fit`, from over it).
struct ModelPart: Codable, Equatable {
  var says: String
  var record: Data
  var angle: Double
  var focus: String
}
/// Something drawn on the page, as its shapes and its words, from its top left corner. Colours are `#rrggbbaa`, or two with a > between.
struct DrawnPart: Codable, Equatable {
  struct Shape: Codable, Equatable {
    var d: String
    var fill: String?
    var line: String?
    var wide: Double?
    var dash: [Double]?
    var round: Bool?
  }
  struct Word: Codable, Equatable {
    enum From: String, Codable { case middle, end }
    var text: String
    var x: Double
    var y: Double
    var size: Double
    var ink: String
    var bold: Bool?
    var from: From?
  }
  struct Spot: Codable, Equatable, Identifiable {
    var id: String
    var label: String
    var x: Double
    var y: Double
    var w: Double
    var h: Double
    var href: String?
  }
  var w: Double
  var h: Double
  var says: String
  var shapes: [Shape]
  var words: [Word]
  var spots: [Spot]?
}

// MARK: - What came with the pages built from the ground up

/// The sort of thing a mark’s for, which has its own colour (`Glow.of`).
enum Mark: String, Codable, Equatable { case event, task, train, person, trip, other }
/// What a page about one thing begins with, up behind the clock.
struct Hero: Codable, Equatable {
  enum Sort: String, Codable { case event, task, train, person, trip, other, note, money, mail, route }
  var sort: Sort
  var glyph: String?
  var face: Face?
  var faces: [Face]?
  var pic: String?
  /// Encoded, five places.
  var line: String?
  /// Said large on it, and under that.
  var big: String?
  var says: String?
}
struct MonthPart: Codable, Equatable {
  struct Day: Codable, Equatable, Identifiable {
    var day: String
    var n: Int
    var href: String
    var says: String
    /// Of the month before or after.
    var out: Bool?
    var on: Bool?
    var marks: [Mark]
    var id: String { day }
  }
  struct Week: Codable, Equatable, Identifiable {
    var href: String
    var label: String
    var days: [Day]
    var id: String { href + (days.first?.day ?? "") }
  }
  var weeks: [Week]
}
struct HillsPart: Codable, Equatable {
  struct Hill: Codable, Equatable {
    var label: String
    var value: String
    var detail: String?
    /// 0 to 1.
    var part: Double
    var ahead: Bool?
    var flag: String?
    var href: String?
  }
  var title: String?
  var value: String?
  var detail: String?
  var says: String
  var on: Int
  var items: [Hill]
}
struct BlocksPart: Codable, Equatable {
  struct Block: Codable, Equatable {
    var wide: Double
    /// 0 to 1.
    var high: Double
    /// 1 to 7.
    var zone: Int
    var label: String
  }
  var says: String
  var items: [Block]
}
struct BeatPart: Codable, Equatable {
  var rate: Double
  var value: String
  var label: String
  var detail: String?
}
struct DotsPart: Codable, Equatable {
  struct Dot: Codable, Equatable {
    var label: String
    var value: String
    var part: Double?
    var on: Bool?
  }
  var title: String
  var value: String?
  var detail: String?
  var says: String
  var low: Double?
  var high: Double?
  var items: [Dot]
  var href: String?
}
struct TrackPart: Codable, Equatable {
  enum Tone: String, Codable { case up, down }
  struct Spot: Codable, Equatable {
    var label: String
    var value: String
    var detail: String?
    var part: Double
  }
  struct Choose: Codable, Equatable {
    struct One: Codable, Equatable, Identifiable {
      var id: String
      var label: String
    }
    var items: [One]
    var on: String
  }
  var title: String
  var says: String
  var items: [Spot]
  var tone: Tone?
  var choose: Choose?
}

/// One part of a page. `other` is a kind this app hasn’t got, or one it couldn’t read: a newer page’s. It’s left out, and the page says there’s more.
struct Part: Decodable, Equatable, Identifiable {
  enum What: Equatable {
    case list(ListPart), say(SayPart), figures(FiguresPart), line(LinePart), bars(BarsPart), acts(ActsPart), choose(ChoosePart), field(FieldPart)
    case talk(TalkPart), hours(HoursPart), days(DaysPart), map(MapPart), peaks(PeaksPart), breathe, other
    case arc(ArcPart), tiles(TilesPart), cards(CardsPart), faces(FacesPart)
    case head(HeadPart), input(InputPart), pick(PickPart), slide(SlidePart), note(NotePart), none(NonePart), going(GoingPart), code(CodePart)
    case month(MonthPart), hills(HillsPart), blocks(BlocksPart), beat(BeatPart), dots(DotsPart), track(TrackPart)
    case fold(FoldPart), card(CardPart), image(ImagePart), drawn(DrawnPart), write(WritePart), people(PeoplePart), chart(ChartPart), model(ModelPart)
    case sky(SkyPart), dials(DialsPart), lakes(LakesPart)
    case ride(OutPart)
    case plan(PlanMore), done(DoneMore), kit(KitMore), planner(PlannerMore)
    case letter(LetterMore), invest(InvestMore), kept(KeptMore), late(LateMore)
    case studio(StudioMore), trust(TrustMore), tune(TuneMore), front(FrontMore), room(RoomMore), fits(FitsMore), shelf(ShelfMore), deep(DeepMore), whole(WholeMore), near(NearMore), purse(PurseMore)
    case mind(MindPart)
    // (14: signing in, and what’s open to anybody. Sums/WayBits.swift)
    case way(WayMore)
  }
  let id: String
  let what: What

  init(id: String, _ what: What) {
    self.id = id
    self.what = what
  }

  /// Whether it, or anything in it, is something this app can’t draw.
  var hasMore: Bool {
    switch what {
    case .other: return true
    case .fold(let p): return p.parts.contains(where: \.hasMore)
    case .card(let p): return p.parts.contains(where: \.hasMore)
    case .kit(.garage(let p)): return p.bikes.contains { $0.parts.contains(where: \.hasMore) }
    case .fits(let p): return (p.now + p.parts).contains(where: \.hasMore)
    case .shelf(let p): return p.now.contains(where: \.hasMore)
    default: return false
    }
  }

  private enum Keys: String, CodingKey { case id, k }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    id = try c.decode(String.self, forKey: .id)
    switch try c.decode(String.self, forKey: .k) {
    case "list": what = .list(try ListPart(from: decoder))
    case "say": what = .say(try SayPart(from: decoder))
    case "figures": what = .figures(try FiguresPart(from: decoder))
    case "line": what = .line(try LinePart(from: decoder))
    case "bars": what = .bars(try BarsPart(from: decoder))
    case "acts": what = .acts(try ActsPart(from: decoder))
    case "choose": what = .choose(try ChoosePart(from: decoder))
    case "field": what = .field(try FieldPart(from: decoder))
    case "talk": what = .talk(try TalkPart(from: decoder))
    case "hours": what = .hours(try HoursPart(from: decoder))
    case "days": what = .days(try DaysPart(from: decoder))
    case "map": what = .map(try MapPart(from: decoder))
    case "peaks": what = .peaks(try PeaksPart(from: decoder))
    case "breathe": what = .breathe
    case "arc": what = .arc(try ArcPart(from: decoder))
    case "tiles": what = .tiles(try TilesPart(from: decoder))
    case "cards": what = .cards(try CardsPart(from: decoder))
    case "faces": what = .faces(try FacesPart(from: decoder))
    default: what = try Self.read(try c.decode(String.self, forKey: .k), from: decoder)
    }
  }

  /// (in two, as one switch over them all is slow for the compiler to make sense of)
  private static func read(_ kind: String, from decoder: Decoder) throws -> What {
    switch kind {
    case "head": return .head(try HeadPart(from: decoder))
    case "input": return .input(try InputPart(from: decoder))
    case "pick": return .pick(try PickPart(from: decoder))
    case "slide": return .slide(try SlidePart(from: decoder))
    case "note": return .note(try NotePart(from: decoder))
    case "none": return .none(try NonePart(from: decoder))
    case "going": return .going(try GoingPart(from: decoder))
    case "code": return .code(try CodePart(from: decoder))
    case "fold": return .fold(try FoldPart(from: decoder))
    case "card": return .card(try CardPart(from: decoder))
    case "image": return .image(try ImagePart(from: decoder))
    case "drawn": return .drawn(try DrawnPart(from: decoder))
    case "write": return .write(try WritePart(from: decoder))
    case "people": return .people(try PeoplePart(from: decoder))
    case "chart": return .chart(try ChartPart(from: decoder))
    case "model": return .model(try ModelPart(from: decoder))
    default: return try whole(kind, from: decoder)
    }
  }
  private static func whole(_ kind: String, from decoder: Decoder) throws -> What {
    switch kind {
    case "month": return .month(try MonthPart(from: decoder))
    case "hills": return .hills(try HillsPart(from: decoder))
    case "blocks": return .blocks(try BlocksPart(from: decoder))
    case "beat": return .beat(try BeatPart(from: decoder))
    case "dots": return .dots(try DotsPart(from: decoder))
    case "track": return .track(try TrackPart(from: decoder))
    case "sky": return .sky(try SkyPart(from: decoder))
    case "dials": return .dials(try DialsPart(from: decoder))
    case "lakes": return .lakes(try LakesPart(from: decoder))
    case "ride": return .ride(try OutPart(from: decoder))
    case "mind": return .mind(try MindPart(from: decoder))
    default:
      if let p = try PlanMore.read(kind, from: decoder) { return .plan(p) }
      if let p = try DoneMore.read(kind, from: decoder) { return .done(p) }
      if let p = try KitMore.read(kind, from: decoder) { return .kit(p) }
      if let p = try PlannerMore.read(kind, from: decoder) { return .planner(p) }
      if let p = try LetterMore.read(kind, from: decoder) { return .letter(p) }
      if let p = try InvestMore.read(kind, from: decoder) { return .invest(p) }
      if let p = try KeptMore.read(kind, from: decoder) { return .kept(p) }
      if let p = try LateMore.read(kind, from: decoder) { return .late(p) }
      if let p = try StudioMore.read(kind, from: decoder) { return .studio(p) }
      if let p = try TrustMore.read(kind, from: decoder) { return .trust(p) }
      if let p = try TuneMore.read(kind, from: decoder) { return .tune(p) }
      if let p = try FrontMore.read(kind, from: decoder) { return .front(p) }
      if let p = try RoomMore.read(kind, from: decoder) { return .room(p) }
      if let p = try FitsMore.read(kind, from: decoder) { return .fits(p) }
      if let p = try ShelfMore.read(kind, from: decoder) { return .shelf(p) }
      if let p = try DeepMore.read(kind, from: decoder) { return .deep(p) }
      if let p = try WholeMore.read(kind, from: decoder) { return .whole(p) }
      if let p = try WayMore.read(kind, from: decoder) { return .way(p) }
      if let p = try NearMore.read(kind, from: decoder) { return .near(p) }
      if let p = try PurseMore.read(kind, from: decoder) { return .purse(p) }
      return .other
    }
  }
}

// MARK: - What can’t be read

/// One of a page’s parts, tried by itself: a word in it that this app hasn’t got, from a newer page, loses only that part, and the page says that InFlite’s to be updated.
/// Nothing’s mended inside one. A row or a button that can’t be read takes all of its part with it, so what’s left never does less asking than it should.
private struct PartRead: Decodable {
  let part: Part
  let isLost: Bool

  /// The whole page goes with it, and the web’s own shows, as when none of it can be read.
  struct Whole: Error {}
  /// What a page would mislead without: its words and its warnings, what’s been typed, set or said on it, who it goes to, and what’s the whole of its page.
  // (not a `field`, whose own button goes with it, nor a `choose`, which is mostly how a page is looked at)
  static let needed: Set<String> = WholeMore.needed.union(["say", "note", "write", "input", "people", "pick", "slide", "talk", "mind", "ride", "planner", "ask1", "rows", "nearWarn"])
  private enum Keys: String, CodingKey { case id, k }

  init(from decoder: Decoder) throws {
    do {
      part = try Part(from: decoder)
      isLost = false
    } catch {
      // (one that doesn’t say what it is may be any of those)
      let c = try decoder.container(keyedBy: Keys.self)
      guard !decoder.isStrict, !(error is Whole), let kind = try? c.decode(String.self, forKey: .k), !Self.needed.contains(kind) else { throw Whole() }
      let nth = decoder.codingPath.last?.intValue ?? 0
      part = Part(id: (try? c.decode(String.self, forKey: .id)) ?? "lost:\(nth)", .other)
      isLost = true
    }
  }
}

private struct ActRead: Decodable {
  let act: Act?
  init(from decoder: Decoder) throws { if decoder.isStrict { act = try Act(from: decoder) } else { act = try? Act(from: decoder) } }
}

private extension CodingUserInfoKey { static let isStrict = CodingUserInfoKey(rawValue: "isStrict")! }
private extension Decoder {
  /// It’s to be read whole or not at all.
  var isStrict: Bool { userInfo[.isStrict] != nil }
}

extension KeyedDecodingContainer {
  /// The parts that can be read, in their order, with the ones that can’t as `other`. With nothing left but those there’s nothing to show, unless there’s more to it than its parts
  /// (`mayBeBare`).
  func parts(_ key: Key, mayBeBare: Bool = false) throws -> [Part] {
    let all = try decode([PartRead].self, forKey: key)
    let hasAny = all.contains { if case .other = $0.part.what { return false } else { return true } }
    guard hasAny || mayBeBare || !all.contains(where: \.isLost) else { throw DecodingError.dataCorruptedError(forKey: key, in: self, debugDescription: "none of it can be read") }
    return all.map(\.part)
  }
}

extension FoldPart: Decodable {
  private enum Keys: String, CodingKey { case label, open, press, parts }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    label = try c.decode(String.self, forKey: .label)
    open = try c.decode(Bool.self, forKey: .open)
    press = try c.decode(String.self, forKey: .press)
    parts = try c.parts(.parts)
  }
}

extension CardPart: Decodable {
  private enum Keys: String, CodingKey { case parts, says, href, press, chosen }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    parts = try c.parts(.parts)
    says = try c.decodeIfPresent(String.self, forKey: .says)
    href = try c.decodeIfPresent(String.self, forKey: .href)
    press = try c.decodeIfPresent(String.self, forKey: .press)
    chosen = try c.decodeIfPresent(Bool.self, forKey: .chosen)
  }
}

extension Paper: Decodable {
  private enum Keys: String, CodingKey { case at, title, says, look, scene, parts, acts, up, waiting, hello, menu, focus, hero, shape }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: Keys.self)
    at = try c.decode(String.self, forKey: .at)
    title = try c.decode(String.self, forKey: .title)
    says = try c.decodeIfPresent(String.self, forKey: .says)
    look = try c.decode(Look.self, forKey: .look)
    waiting = try c.decodeIfPresent(Bool.self, forKey: .waiting)
    hello = try c.decodeIfPresent([String].self, forKey: .hello)
    menu = try c.decodeIfPresent(Bool.self, forKey: .menu)
    focus = try c.decodeIfPresent(String.self, forKey: .focus)
    // (one this app hasn’t got is laid out as any other sheet is)
    shape = (try c.decodeIfPresent(String.self, forKey: .shape)).flatMap { SheetShape(rawValue: $0) }
    parts = try c.parts(.parts)
    // (what’s only how it looks, or another way back, isn’t missed)
    do { scene = try c.decodeIfPresent(Scene.self, forKey: .scene) } catch { if decoder.isStrict { throw error } }
    do { up = try c.decodeIfPresent(Up.self, forKey: .up) } catch { if decoder.isStrict { throw error } }
    do { hero = try c.decodeIfPresent(Hero.self, forKey: .hero) } catch { if decoder.isStrict { throw error } }
    guard let each = try c.decodeIfPresent([ActRead].self, forKey: .acts) else { return }
    acts = each.compactMap(\.act)
    isShort = acts?.count != each.count
  }
}

struct Paper: Equatable {
  enum Look: String, Codable { case full, strip, plain }
  struct Up: Codable, Equatable {
    var href: String
    var label: String
  }
  var at: String
  var title: String
  var says: String?
  var look: Look
  var scene: Scene?
  var parts: [Part]
  var acts: [Act]?
  var up: Up?
  var waiting: Bool?
  /// Only the way in: what’s typed out over the lake, one after another.
  var hello: [String]?
  /// What’s open over a page: it’s a menu, and not a sheet.
  var menu: Bool?
  /// The field that’s to be typed in at once, by its id.
  var focus: String?
  /// What a page about one thing begins with.
  var hero: Hero?
  /// Which of the eight a sheet is. Without, it’s laid out as a page is.
  var shape: SheetShape?
  /// One of the corner’s buttons couldn’t be read, so it isn’t there.
  var isShort = false

  static let most = 256 * 1024

  /// Whether any of it is something this app can’t draw, wherever on the page it is.
  var hasMore: Bool { isShort || parts.contains(where: \.hasMore) }

  /// The weather, a day at a time: white over the lake, whatever the hour.
  var isSky: Bool { parts.contains { if case .sky = $0.what { true } else { false } } }

  /// Recording a ride, which has the whole screen.
  var ride: OutPart? {
    for part in parts { if case .ride(let p) = part.what { return p } }
    return nil
  }

  static func read(_ json: Any) throws -> Paper {
    guard JSONSerialization.isValidJSONObject(json) else { throw BridgeCode.wrong }
    let data = try JSONSerialization.data(withJSONObject: json)
    let its = json as? [String: Any], at = its?["at"] as? String, reader = JSONDecoder()
    // (a sheet, the way in, and a ride on the TV or beside it: there’s an answer waited for on each, or a ride to be stopped, and nowhere to ask for the rest)
    let isRide = ["/astra/ride", "/astra/phone"].contains(at) && its?["look"] as? String == Look.full.rawValue
    if isRide || at == NativePaths.over || at == NativePaths.wayIn { reader.userInfo[.isStrict] = true }
    guard data.count <= most, let paper = try? reader.decode(Paper.self, from: data), NativePaths.has(paper.at) || paper.at == NativePaths.wayIn || paper.at == NativePaths.over else { throw BridgeCode.wrong }
    // (a step of signing in with something missing from it might be missing what it warns of, and there’s nobody signed in to ask for the rest)
    guard paper.at != NativePaths.wayIn || !paper.hasMore else { throw BridgeCode.wrong }
    return paper
  }
}

/// The paths there are. Any page may be drawn by the app: `all` are the ones with a page made for them, and the rest are drawn from what’s read off the web’s.
/// The web page says which it can’t be (`native.none`): Astra’s 3D garage.
enum NativePaths {
  /// What `can.native` says: the parts and pages there are, all in one number.
  static let says = 14
  static let all = [
    "/", "/day/:id", "/week", "/week/:id", "/weather", "/fitness", "/fitness/season", "/fitness/routes", "/fitness/routes/:id", "/people", "/people/chat/:id", "/people/group/:id",
    "/library", "/ask", "/mail", "/money", "/settings", "/astra", "/astra/ride",
    "/month", "/month/:id", "/item/:id", "/people/:id", "/trip/:id", "/mail/:id", "/fitness/heart", "/fitness/activities/:id", "/fitness/record",
    "/fitness/plan", "/fitness/workouts", "/fitness/workouts/:id", "/fitness/activities", "/fitness/progress", "/fitness/numbers",
    "/fitness/races", "/fitness/races/:id", "/fitness/gear", "/fitness/gear/:id", "/fitness/friends", "/fitness/routes/new",
    "/mail/new", "/money/held/:id", "/money/company", "/search", "/file/:id", "/space/:id", "/bin", "/weather/map", "/people/chat/:id/about", "/people/group/:id/about", "/welcome",
    "/astra/garage", "/astra/events", "/astra/event/:id", "/astra/times", "/astra/phone", "/settings/jobs", "/settings/jobs/:id", "/settings/likes", "/ask/checked/:id", "/settings/connections", "/settings/recovery", "/settings/storage", "/settings/look", "/settings/lock",
    "/fitness/progress/training",
    "/fitness/progress/power", "/fitness/progress/engine", "/fitness/progress/explore", "/fitness/progress/heart", "/fitness/progress/year/:id", "/fitness/activities/:id/review", "/fitness/you", "/fitness/ride",
    "/weather/day/:id", "/ask/plan/:id", "/ask/earlier", "/ask/memory", "/ask/device", "/ask/job/new", "/ask/job/:id", "/ask/left/:id", "/ask/like/:id", "/ask/more/:id", "/ask/:id",
    "/library/folder/:id", "/mail/box/:id", "/people/mail/:id", "/people/ask", "/fitness/friends/:id",
    "/settings/you", "/settings/notifications", "/settings/rules", "/settings/chats", "/settings/spaces", "/settings/invitations", "/settings/moved", "/settings/bring", "/settings/key",
    "/settings/changes", "/settings/export", "/settings/delete", "/settings/tools", "/settings/shortcuts", "/settings/access", "/settings/access/:id", "/settings/access/:id/sees", "/settings/assistants",
    "/settings/assistants/everyone", "/settings/connections/:id", "/settings/iphone", "/settings/iphone/ask", "/settings/fitness", "/settings/mail", "/settings/mail/addresses", "/settings/mail/senders", "/settings/mail/who",
    "/settings/running", "/settings/people", "/settings/people/first", "/settings/:id", "/settings/spaces/:id", "/settings/people/:id", "/fitness/sources",
    "/astra/mac",
    "/money/bills", "/money/subscriptions", "/money/payments", "/money/accounts", "/money/spent", "/money/spent/:id",
    "/money/held", "/money/income", "/money/income/paid", "/money/income/tax", "/money/income/tax/:id", "/money/ahead", "/money/isa",
  ]
  /// The way in. It’s over wherever they were going, so it’s none of these.
  static let wayIn = "/signin"
  /// What’s open over a page: a sheet, a question or a menu.
  static let over = "/~over"
  /// Nothing’s ever at it: that there’s none there is how the web page says that it’s to be seen, and touched, for a passkey that iOS won’t ask for otherwise.
  static let touch = "/~touch"
  static func has(_ path: String) -> Bool {
    path != wayIn && path != over && path.count <= 512 && path.range(of: "\\A/(?!/)[A-Za-z0-9_.:~%@+/-]*\\z", options: .regularExpression) != nil
  }
  static let record = "/fitness/record"
  static func isChat(_ path: String) -> Bool { (path.hasPrefix("/people/chat/") || path.hasPrefix("/people/group/")) && !path.hasSuffix("/about") }
  /// One of those with a page made for it.
  static func isMade(_ path: String) -> Bool {
    let p = path.components(separatedBy: "/")
    return all.contains { way in
      let w = way.components(separatedBy: "/")
      guard w.count == p.count else { return false }
      return zip(w, p).allSatisfy { want, got in
        want == got || want == ":id" && !["new", "ask", "mail"].contains(got) && got.range(of: "\\A[A-Za-z0-9_.:~-]+\\z", options: .regularExpression) != nil
      }
    }
  }
}
