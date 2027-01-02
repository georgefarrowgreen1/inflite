import Foundation

/// Why the app didn’t do what the page asked. The page gets the word itself, as an Error’s message.
enum BridgeCode: String, Error { case refused, unknown, wrong, off, blocked, busy, stopped, failed }

/// Who the bridge hears: our own page, in the web view’s main frame, and nobody else.
enum BridgeOrigin {
  static func allows(mainFrame: Bool, scheme: String, host: String, port: Int, site: String) -> Bool {
    mainFrame && scheme == "https" && host.lowercased() == site.lowercased() && !site.isEmpty && (port == 0 || port == 443)
  }
}

enum PageLook: String { case light, dark, auto }

/// The app’s icons, by the names the page has for them. Porcelain is the one it comes with.
enum HomeIcon: String, CaseIterable {
  case porcelain, daybreak, petal

  /// What iOS calls it, from the asset catalogue: nil for the app’s own.
  var asset: String? { self == .porcelain ? nil : rawValue.capitalized }
  static func named(_ asset: String?) -> HomeIcon { allCases.first { $0.asset == asset } ?? .porcelain }
}

/// Everything the page may ask. Anything that isn’t exactly one of these is refused before the app does anything.
/// app/src/native.ts says the same, and Fixtures/bridge.json holds both to it.
enum PageAsk: Equatable {
  /// `locks`: this page knows what to do about what’s locked here. One from before doesn’t say, and nothing it shows is believed while anything is.
  case hello(account: String?, locks: Bool = false)
  case tokenSet(Pass)
  case out
  case healthAsk
  case healthOn(key: String)
  case healthOff
  case healthNow
  case modelRun(id: String, instructions: String, text: String)
  case modelStop(id: String)
  case noticesAsk
  case noticesOff
  /// chats read on another of their devices, and when that was known; and what this phone’s notices say of who they’re from
  case noticesRead(chats: [String], at: Date)
  case noticesShow(NoticeShow)
  /// what’s locked here (App/Locks.swift): the page knows of this change; open one, which Face ID is asked for; lock one or stop locking it; and when they lock again
  case locksKnown(Int)
  case locksOpen(LockArea)
  case locksSet(LockArea, on: Bool)
  case locksAgain(LockAgain)
  case sharesTake
  case sharesDone([UUID])
  case connectOpen(url: URL, back: String)
  case look(PageLook)
  case icon(HomeIcon)
  case settings
  /// training files from the share sheet: what’s waiting, a piece of one, and those the page has
  case filesTake
  case filesRead(UUID, n: Int, from: Int)
  case filesDone([UUID])
  case rideStart(RideStart)
  case rideLook
  case rideMark(id: String, RideMark.What)
  case rideRows(id: String, from: Int)
  case rideDone(id: String)
  /// one indoors, made easier or harder, or the trainer held again
  case rideTurn(id: String, InsideTurn)
  case rideSensorsFind
  case rideSensorsNear
  case rideSensorsUse(UUID)
  case rideSensorsForget(UUID)
  /// The app’s own pages (Native/NATIVE.md): where the page is, one for the app to draw, a place it has none for, a picture and something said
  /// `clear`: the page there is see-through. `stays`: back from it is still that page, as from one person to all of them.
  case nativeAt(String, clear: Bool, stays: Bool)
  case nativePaper(Paper)
  /// One to open on the next time the app’s opened, and only until then: KeptPages
  case nativeKeep(Paper, till: Date)
  case nativeNone(String)
  case nativePic(key: String, jpeg: Data)
  /// A piece of what’s too big for a paper, and where it goes: Wholes. `whole` is 0 where there won’t be any
  case nativeBig(key: String, sort: BigPieces.Sort, at: Int, whole: Int, bytes: Data)
  case nativeSaid(String, Act?)
  case nativeUse(Bool)
  /// How fast it is here, in a line; and all of it copied, for them to send, with what only the page knows
  case pace(copy: Bool, more: String?)
  case makePick(MakePick)
  /// Ask’s mind (Mind.swift): one use of Apple’s model with the page’s own look-ups, what one of them found, and stopping it
  case mindRun(MindRun)
  case mindFound(id: String, call: String, text: String)
  case mindStop(id: String)
  /// what most questions will be told and given, to be read before there’s one
  case mindReady(MindRun)
  /// a picture they take or choose, and the words on it
  case eyeTake(EyeFrom)
  case trainerFind
  case trainerNear
  case trainerUse(UUID)
  case trainerForget(UUID)
  case trainerAim(TrainerAim)
  case tv(Bool)
  /// What’s over a ride in Astra, or that nothing is.
  case astraGlass(RideOver?)
  /// the week’s training for the widgets, or none; and what was pressed on a notification that only the page can do
  case widgetsKeep(account: String, TrainingGiven?)
  /// what the iPhone’s own search can find, in place of what it had
  case findsKeep(account: String, [FindGiven])
  /// the next week’s sessions for Apple’s own Workout app on their Watch, in place of what it had; and none any more
  case watchKeep(account: String, [WatchGiven])
  case watchOff
  case actsTake
  case actsDone([UUID])

  static let most = 64 * 1024
  /// A ride may bring the line of a long route with it, and a page or a week’s sessions can be long.
  static let mostToStart = 256 * 1024
  /// And for a piece of a picture, a film or a letter, in base64.
  static let mostOfPiece = 900 * 1024
  private static func most(of ask: String) -> Int { ask == "native.big" ? mostOfPiece : big.contains(ask) ? mostToStart : most }
  private static let big: Set<String> = ["ride.start", "native.paper", "native.keep", "native.pic", "finds.keep", "watch.keep"]

  /// What’s done in the order it was said, as each of them is about what the page had just said: its own pages, and that it knows what’s locked.
  static func isInLine(_ name: String) -> Bool { name.hasPrefix("native.") || name == "locks.known" }

  /// Throws a BridgeCode, and nothing else.
  static func read(_ body: Any) throws -> PageAsk {
    guard let m = body as? [String: Any], JSONSerialization.isValidJSONObject(m),
      let size = try? JSONSerialization.data(withJSONObject: m, options: [.withoutEscapingSlashes]).count, size <= most(of: m["do"] as? String ?? "")
    else { throw BridgeCode.wrong }
    guard number(m["v"]) == 1 else { throw BridgeCode.wrong }
    guard let what = m["do"] as? String else { throw BridgeCode.wrong }

    switch what {
    case "hello":
      let locks = number(m["locks"]) == 1
      if m["account"] is NSNull { return .hello(account: nil, locks: locks) }
      return .hello(account: try text(m, "account", id), locks: locks)
    case "token.set":
      guard let expires = Date(inflite: try text(m, "expires", ".{1,40}")) else { throw BridgeCode.wrong }
      return .tokenSet(
        Pass(account: try text(m, "account", id), id: try text(m, "id", id), token: try text(m, "token", "if2_[A-Za-z0-9_-]{16,396}"), expires: expires))
    case "out": return .out
    case "health.ask": return .healthAsk
    case "health.on": return .healthOn(key: try text(m, "key", "ifk_[A-Za-z0-9_-]{20,100}"))
    case "health.off": return .healthOff
    case "health.now": return .healthNow
    case "model.run":
      return .modelRun(id: try text(m, "id", id), instructions: try words(m, "instructions", 2000), text: try words(m, "text", 6000))
    case "model.stop": return .modelStop(id: try text(m, "id", id))
    case "notices.ask": return .noticesAsk
    case "notices.off": return .noticesOff
    case "shares.take": return .sharesTake
    case "shares.done": return .sharesDone(try some(m))
    case "connect.open":
      let back = try text(m, "back", "/v2/connections/[a-z0-9-]{1,60}/back")
      guard let url = URL(string: try words(m, "url", 4000)), url.scheme?.lowercased() == "https", url.host?.isEmpty == false, url.user == nil,
        url.password == nil
      else { throw BridgeCode.wrong }
      return .connectOpen(url: url, back: back)
    case "look":
      guard let theme = PageLook(rawValue: try words(m, "theme", 10)) else { throw BridgeCode.wrong }
      return .look(theme)
    case "icon":
      guard let icon = HomeIcon(rawValue: try words(m, "name", 20)) else { throw BridgeCode.wrong }
      return .icon(icon)
    case "settings": return .settings
    case "files.take": return .filesTake
    case "files.read": return .filesRead(try one(m), n: try whole(m, "n"), from: try whole(m, "from"))
    case "files.done": return .filesDone(try some(m))
    case "ride.start": return .rideStart(try start(m))
    case "ride.look": return .rideLook
    case "ride.mark":
      guard let what = RideMark.What(rawValue: try words(m, "is", 10)), [.pause, .resume, .lap, .end].contains(what) else { throw BridgeCode.wrong }
      return .rideMark(id: try text(m, "id", ride), what)
    case "ride.rows": return .rideRows(id: try text(m, "id", ride), from: try whole(m, "from"))
    case "ride.done": return .rideDone(id: try text(m, "id", ride))
    case "ride.sensors":
      // (inside, "do" says what the message is, so what to do about them is "how")
      switch m["how"] as? String {
      case "find": return .rideSensorsFind
      case "near": return .rideSensorsNear
      case "use": return .rideSensorsUse(try one(m))
      case "forget": return .rideSensorsForget(try one(m))
      default: throw BridgeCode.wrong
      }
    case "native.at": return .nativeAt(try text(m, "path", place), clear: m["clear"] == nil ? false : try yes(m, "clear"), stays: m["stays"] == nil ? false : try yes(m, "stays"))
    case "native.paper":
      guard let paper = m["paper"] else { throw BridgeCode.wrong }
      return .nativePaper(try Paper.read(paper))
    case "native.none": return .nativeNone(try text(m, "path", place))
    case "native.pic":
      guard let jpeg = Data(base64Encoded: try words(m, "jpeg", 200_000)) else { throw BridgeCode.wrong }
      return .nativePic(key: try text(m, "key", id), jpeg: jpeg)
    case "native.big":
      guard let sort = BigPieces.Sort(rawValue: try text(m, "sort", id)), let said = m["bytes"] as? String, let bytes = Data(base64Encoded: said), bytes.count <= BigPieces.piece else { throw BridgeCode.wrong }
      let at = try whole(m, "at"), all = try whole(m, "whole")
      guard at >= 0, at <= all, (all == 0) == bytes.isEmpty else { throw BridgeCode.wrong }
      return .nativeBig(key: try text(m, "key", id), sort: sort, at: at, whole: all, bytes: bytes)
    case "native.said":
      let act = try m["act"].map { given -> Act in
        guard JSONSerialization.isValidJSONObject(given), let data = try? JSONSerialization.data(withJSONObject: given), let act = try? JSONDecoder().decode(Act.self, from: data)
        else { throw BridgeCode.wrong }
        return act
      }
      return .nativeSaid(try words(m, "text", 500), act)
    case "pace": return .pace(copy: m["copy"] == nil ? false : try yes(m, "copy"), more: try m["more"].map { _ in try words(m, "more", 2000) })
    case "native.use": return .nativeUse(try yes(m, "on"))
    case "make.pick":
      let pick = MakePick(id: try text(m, "id", id), question: try words(m, "question", 500), parts: try offers(m, "parts", 30), views: try offers(m, "views", 12))
      return .makePick(pick)
    case "mind.run":
      let ask = MindRun.read(m, id: try text(m, "id", id), instructions: try words(m, "instructions", 12_000), text: try words(m, "text", 24_000))
      guard let ask else { throw BridgeCode.wrong }
      return .mindRun(ask)
    case "mind.found":
      // (nothing found is an answer too)
      guard let found = m["text"] as? String, found.utf16.count <= 8000 else { throw BridgeCode.wrong }
      return .mindFound(id: try text(m, "id", id), call: try text(m, "call", id), text: found)
    case "mind.stop": return .mindStop(id: try text(m, "id", id))
    case "mind.ready":
      guard let usual = MindRun.usual(m, instructions: try words(m, "instructions", 12_000)) else { throw BridgeCode.wrong }
      return .mindReady(usual)
    case "eye.take":
      guard let from = EyeFrom(rawValue: try words(m, "from", 10)) else { throw BridgeCode.wrong }
      return .eyeTake(from)
    case "trainer":
      switch m["how"] as? String {
      case "find": return .trainerFind
      case "near": return .trainerNear
      case "use": return .trainerUse(try one(m))
      case "forget": return .trainerForget(try one(m))
      case "aim":
        if let w = number(m["watts"]), (0...2000).contains(w) { return .trainerAim(.watts(w)) }
        if let g = number(m["grade"]), (-30...30).contains(g) { return .trainerAim(.grade(g)) }
        if m["free"] as? Bool == true { return .trainerAim(.free) }
        throw BridgeCode.wrong
      default: throw BridgeCode.wrong
      }
    case "tv": return .tv(try yes(m, "on"))
    case "astra.glass":
      if m["glass"] is NSNull { return .astraGlass(nil) }
      guard let given = m["glass"], let over = RideOverSums.read(given) else { throw BridgeCode.wrong }
      return .astraGlass(over)
    case "widgets.keep":
      let account = try text(m, "account", id)
      if m["training"] is NSNull { return .widgetsKeep(account: account, nil) }
      guard let given = m["training"], let training = TrainingGiven.read(given) else { throw BridgeCode.wrong }
      return .widgetsKeep(account: account, training)
    case "finds.keep":
      guard let given = m["finds"], let finds = FindGiven.read(given) else { throw BridgeCode.wrong }
      return .findsKeep(account: try text(m, "account", id), finds)
    case "acts.take": return .actsTake
    case "acts.done": return .actsDone(try some(m))
    default: return try newer(what, m)
    }
  }

  /// (in two, as one switch over them all is slow for the compiler to make sense of)
  private static func newer(_ what: String, _ m: [String: Any]) throws -> PageAsk {
    switch what {
    case "native.keep":
      guard let given = m["paper"], let till = Date(inflite: try text(m, "till", ".{1,40}")) else { throw BridgeCode.wrong }
      let paper = try Paper.read(given)
      // (what’s open over a page, and the way in, are never opened on)
      guard NativePaths.has(paper.at) else { throw BridgeCode.wrong }
      return .nativeKeep(paper, till: till)
    case "notices.read":
      guard let given = m["chats"] as? [Any], (1...500).contains(given.count), let at = Date(inflite: try text(m, "at", ".{1,40}")) else { throw BridgeCode.wrong }
      return .noticesRead(chats: try given.map { try text(["chat": $0], "chat", id) }, at: at)
    case "notices.show":
      guard let show = NoticeShow(rawValue: try words(m, "show", 10)) else { throw BridgeCode.wrong }
      return .noticesShow(show)
    case "locks.known": return .locksKnown(try whole(m, "n"))
    case "locks.open": return .locksOpen(try area(m))
    case "locks.set":
      if m["again"] == nil { return .locksSet(try area(m), on: try yes(m, "on")) }
      guard m["area"] == nil, m["on"] == nil, let again = LockAgain(rawValue: try words(m, "again", 10)) else { throw BridgeCode.wrong }
      return .locksAgain(again)
    case "watch.keep":
      guard let given = m["plans"], let plans = WatchGiven.read(given) else { throw BridgeCode.wrong }
      return .watchKeep(account: try text(m, "account", id), plans)
    case "watch.off": return .watchOff
    case "ride.turn":
      guard let to = InsideTurn(rawValue: try words(m, "to", 10)) else { throw BridgeCode.wrong }
      return .rideTurn(id: try text(m, "id", ride), to)
    default: throw BridgeCode.unknown
    }
  }

  private static let id = "[A-Za-z0-9_.:-]{1,100}"
  /// Somewhere in InFlite: a path, with nothing after it.
  private static let place = "/(?!/)[^?#\\\\\\s]{0,300}"

  private static func area(_ m: [String: Any]) throws -> LockArea {
    guard let area = LockArea(rawValue: try words(m, "area", 10)) else { throw BridgeCode.wrong }
    return area
  }
  private static func yes(_ m: [String: Any], _ name: String) throws -> Bool {
    guard let n = m[name] as? NSNumber, n === kCFBooleanTrue || n === kCFBooleanFalse else { throw BridgeCode.wrong }
    return n.boolValue
  }
  private static func offers(_ m: [String: Any], _ name: String, _ most: Int) throws -> [MakePick.Offer] {
    guard let given = m[name] as? [[String: Any]], (1...most).contains(given.count) else { throw BridgeCode.wrong }
    return try given.map { MakePick.Offer(id: try text($0, "id", id), what: try words($0, "what", 200)) }
  }
  /// As the page makes one, from when it began and whose it is. It’s what its files are called here.
  private static let ride = "itm_ride-[0-9]{10,16}-[0-9a-f]{12}"

  private static func start(_ m: [String: Any]) throws -> RideStart {
    let steps = try m["steps"].map { given -> [RideStep] in
      guard let all = given as? [[String: Any]], all.count <= 500 else { throw BridgeCode.wrong }
      return try all.map { one in
        guard let seconds = number(one["seconds"]), seconds > 0, seconds <= 86_400 else { throw BridgeCode.wrong }
        let watts = try one["watts"].map { given -> [Double] in
          guard let two = (given as? [Any])?.compactMap(number), two.count == 2, (given as? [Any])?.count == 2, two.allSatisfy({ (0...4000).contains($0) }) else { throw BridgeCode.wrong }
          return two
        }
        let high = try one["high"].map { given -> Double in
          guard let high = number(given), (0...1).contains(high) else { throw BridgeCode.wrong }
          return high
        }
        let cue: String? = one["cue"] as? String == "" ? nil : try one["cue"].map { _ in try words(one, "cue", 500) }
        let tone: String? = try one["tone"].map { _ in try words(one, "tone", 10) }
        return RideStep(name: try words(one, "name", 200), seconds: seconds, watts: watts, cue: cue, tone: tone, high: high)
      }
    }
    let line = try m["line"].map { _ in try words(m, "line", 200_000) }
    if let line, RideFollow(line) == nil { throw BridgeCode.wrong }
    let lap = try m["lap"].map { given -> Double in
      guard let far = number(given), (100...100_000).contains(far) else { throw BridgeCode.wrong }
      return far
    }
    guard let said = m["words"] as? [String: String], said.count <= 40, said.allSatisfy({ $0.key.utf16.count <= 20 && $0.value.utf16.count <= 200 }) else { throw BridgeCode.wrong }
    let sport = try text(m, "sport", "[a-z]{1,20}")
    // (a run or a walk indoors is the page’s own to record, and one with no place in it has no route or laps)
    let inside = try m["inside"].map { given -> InsideStart in
      guard let given = given as? [String: Any], sport == "ride", line == nil, lap == nil else { throw BridgeCode.wrong }
      return InsideStart(easier: try yes(given, "easier"))
    }
    return RideStart(
      id: try text(m, "id", ride), account: try text(m, "account", id), sport: sport, steps: steps ?? [], line: line, lap: lap, words: said, inside: inside)
  }

  /// (true counts as 1 to Swift, and isn’t)
  private static func number(_ any: Any?) -> Double? {
    guard let n = any as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID(), n.doubleValue.isFinite else { return nil }
    return n.doubleValue
  }
  private static func whole(_ m: [String: Any], _ name: String) throws -> Int {
    guard let n = number(m[name]), n >= 0, n <= 1e9, n == n.rounded() else { throw BridgeCode.wrong }
    return Int(n)
  }
  private static func one(_ m: [String: Any]) throws -> UUID {
    guard let id = (m["id"] as? String).flatMap(UUID.init(uuidString:)) else { throw BridgeCode.wrong }
    return id
  }
  private static func some(_ m: [String: Any]) throws -> [UUID] {
    guard let given = m["ids"] as? [String], (1...20).contains(given.count) else { throw BridgeCode.wrong }
    let ids = given.compactMap { UUID(uuidString: $0) }
    guard ids.count == given.count else { throw BridgeCode.wrong }
    return ids
  }

  /// Text of exactly one shape.
  private static func text(_ m: [String: Any], _ name: String, _ shape: String) throws -> String {
    guard let s = m[name] as? String, s.range(of: "\\A(?:\(shape))\\z", options: .regularExpression) != nil else { throw BridgeCode.wrong }
    return s
  }

  /// Any words, counted as the page counts them.
  private static func words(_ m: [String: Any], _ name: String, _ most: Int) throws -> String {
    guard let s = m[name] as? String, !s.isEmpty, s.utf16.count <= most else { throw BridgeCode.wrong }
    return s
  }
}

/// What’s locked here, as the page hears it: never how it went when Face ID was asked.
struct LocksSaid: Codable, Equatable {
  /// It goes up with every change, and the page says it back (`locks.known`) once what’s shut is out of all it shows.
  let n: Int
  let on: [LockArea]
  let shut: [LockArea]
  let again: LockAgain
  let how: LockHow

  init(_ state: LockState, how: LockHow) {
    n = state.turn
    on = state.on.sorted()
    shut = state.shut.sorted()
    again = state.again
    self.how = how
  }
  var words: [String: Any] { ["n": n, "on": on.map(\.rawValue), "shut": shut.map(\.rawValue), "again": again.rawValue, "how": how.rawValue] }
}
/// What opens them on this phone: Touch ID where that’s what it has, and the passcode where neither’s been set up.
enum LockHow: String, Codable { case face, touch, code }

/// What this iPhone can do and what’s on. It says whose pass is held, and never what the pass is.
struct HelloAnswer: Codable, Equatable {
  struct Version: Codable, Equatable {
    let version: String
    let build: String
  }
  struct Can: Codable, Equatable {
    let health: Bool
    /// ready, getting, off or cannot
    let model: String
    /// It records with the screen off. An app from before that doesn’t say.
    let ride: Bool?
    /// It draws pages of its own: which version of Paper it reads. Nil in an app from before.
    var native: Int?
    /// It finds and steers an indoor trainer.
    var trainer: Bool?
    /// It can say how fast it is on this phone.
    var pace: Bool?
    /// What the page gives it can be found from the Home Screen.
    var finds: Bool?
    /// Apple’s model here can look things up: which it is and how much room it has. Left out while it isn’t ready, and in an app from before.
    var mind: MindSize?
    /// They can talk to it, and what they say stays on the phone.
    var hears: Bool?
    /// It keeps pages the page gives it (`native.keep`), to open on. Each of these four is left out, or no, in an app that doesn’t.
    var keeps: Bool?
    /// It takes away notices of chats read elsewhere (`notices.read`).
    var reads: Bool?
    /// Its notices heed what they’re to show of who they’re from (`notices.show`).
    var shows: Bool?
    /// It can put sessions on their Watch (`watch.keep`).
    var watch: Bool?
    /// A file the page asks for is chosen in the app, from where they pressed (App/Chooser.swift). Left out before iOS 18.4, and in an app from before.
    var picks: Bool?
    /// Its pages of Ask’s have a line at the foot to say more in, so the page tells it what that says (Native/Sums/MindFootSums.swift). Left out where they haven’t, and in an app from before.
    var talk: Bool?
    /// A figure on those pages can be held to see where it’s from, so the page tells it of each (Native/Sums/MindHeldSums.swift). Only where there’s the line, and left out in an app from before.
    var held: Bool?
    /// A message in a chat can be held, reacted to and answered where it is, so the page tells it of each (Native/Sums/TalkHoldSums.swift). Left out in an app from before.
    var marks: Bool?
    /// It records a ride indoors and holds a trainer to the session (`ride.start` with `inside`, Native/Sums/InsideSums.swift). Left out where that’s off, and in an app from before.
    var inside: Bool?
    /// Money, Mail and Chats can each be locked with Face ID. Left out in an app from before.
    var locks: Bool?
    /// What’s over a ride in Astra is drawn here (`astra.glass`). Left out in an app from before.
    var glass: Bool?
    /// Library’s Money can be gone into: a colour, a cost to try and the year, so the page tells it of each (Native/Sums/ShelfBits.swift). Left out where that’s off, and in an app from before.
    var purse: Bool?
  }
  struct Holds: Codable, Equatable {
    let account: String
    let id: String
    let expires: Date
  }

  let v: Int
  let app: Version
  let ios: String
  let can: Can
  let pass: Holds?
  /// on or off
  let health: String
  /// on, off, ask or blocked
  let notices: String
  let waiting: Int
  /// Which HomeIcon it has. An app from before they could be chosen doesn’t say, nor does a phone that can’t change it.
  let icon: String?
  /// on or off: whether its own pages are used, where it has them. Nil in an app from before.
  var native: String?
  /// There’s a widget of their training on this phone, so the page gives it the week. Left out when there’s none.
  var training: Bool?
  /// How many shared things InFlite wouldn’t take. They aren’t among those `waiting`. Left out when there are none.
  var refused: Int?
  /// What’s locked here. Left out in an app from before.
  var locks: LocksSaid?

  init(app: Version, ios: String, can: Can, pass: Holds?, health: String, notices: String, waiting: Int, icon: String? = nil, native: String? = nil, training: Bool? = nil, refused: Int? = nil, locks: LocksSaid? = nil) {
    v = 1
    self.app = app
    self.ios = ios
    self.can = can
    self.pass = pass
    self.health = health
    self.notices = notices
    self.waiting = waiting
    self.icon = icon
    self.native = native
    self.training = training
    self.refused = refused
    self.locks = locks
  }

  enum CodingKeys: String, CodingKey { case v, app, ios, can, pass, health, notices, waiting, icon, native, training, refused, locks }

  /// (written out, so that no pass is said as null and not left out)
  func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: CodingKeys.self)
    try c.encode(v, forKey: .v)
    try c.encode(app, forKey: .app)
    try c.encode(ios, forKey: .ios)
    try c.encode(can, forKey: .can)
    try c.encode(pass, forKey: .pass)
    try c.encode(health, forKey: .health)
    try c.encode(notices, forKey: .notices)
    try c.encode(waiting, forKey: .waiting)
    try c.encodeIfPresent(icon, forKey: .icon)
    try c.encodeIfPresent(native, forKey: .native)
    try c.encodeIfPresent(training, forKey: .training)
    try c.encodeIfPresent(refused, forKey: .refused)
    try c.encodeIfPresent(locks, forKey: .locks)
  }

  /// As the web view hands it to the page.
  var words: [String: Any] {
    guard let data = try? JSONEncoder.inflite.encode(self), let object = try? JSONSerialization.jsonObject(with: data) else { return [:] }
    return object as? [String: Any] ?? [:]
  }
}

extension ToSeal {
  /// As the page gets it.
  var words: [String: Any] {
    var out: [String: Any] = ["id": id.uuidString.lowercased(), "at": at.inflite, "title": title]
    if let text { out["text"] = text }
    if let link { out["link"] = link }
    return out
  }
}

extension NoticeAct {
  /// As the page gets it.
  var words: [String: Any] { ["id": id.uuidString.lowercased(), "is": what.rawValue, "of": of, "at": at.inflite] }
}

extension ToFitness {
  /// As the page gets it.
  var words: [String: Any] { ["id": id.uuidString.lowercased(), "n": n, "name": name, "size": size] }
}

/// What the app tells the page without being asked.
enum FromApp {
  /// Somewhere in InFlite: a path that starts with /
  case go(String)
  case shares
  case state(HelloAnswer)
  /// Once a second in front, and whenever something’s pressed.
  case ride(RideNow)
  /// One of the app’s own pages: something on it was pressed or typed, or they went back.
  case press(at: String, id: String, value: String?)
  /// `to`: the page the app shows for it, where it knows. The page goes there, though what’s behind it in its own history may be another.
  case back(to: String?)
  /// Four times a second at most while one’s joined, and when that changes.
  case trainer(TrainerNow)
  /// Whether there’s a screen to show the ride on, and whether it’s there.
  case tv(here: Bool, on: Bool)
  /// Something was pressed on a notification.
  case acts
  /// How warm the phone is, from 0 to 3 as iOS has it, and whether it’s saving power: for Astra to ease off by.
  case heat(level: Int, low: Bool)
  /// Ask’s mind wants something looked up: `args` are JSON, and `mind.found` is the answer.
  case look(id: String, call: String, name: String, args: String)
  /// All that it’s written so far.
  case wrote(id: String, text: String)
  /// They held the orb and said this, on the page at `on`.
  case asked(text: String, on: String)
  /// Something’s been locked, opened, or shut by itself. It’s said at once, and not as `state`, which waits for other things first.
  case locks(LocksSaid)

  var words: [String: Any] {
    switch self {
    case .go(let path): return ["t": "go", "url": path]
    case .shares: return ["t": "shares"]
    case .state(let hello): return ["t": "state", "hello": hello.words]
    case .ride(let now): return ["t": "ride", "now": now.words]
    case .press(let at, let id, let value):
      var out = ["t": "press", "at": at, "id": id]
      if let value { out["value"] = value }
      return out
    case .back(let to): return to.map { ["t": "back", "to": $0] } ?? ["t": "back"]
    case .trainer(let now): return ["t": "trainer", "now": now.words]
    case .tv(let here, let on): return ["t": "tv", "here": here, "on": on]
    case .acts: return ["t": "acts"]
    case .heat(let level, let low): return ["t": "heat", "level": level, "low": low]
    case .look(let id, let call, let name, let args): return ["t": "look", "id": id, "call": call, "name": name, "args": args]
    case .wrote(let id, let text): return ["t": "wrote", "id": id, "text": text]
    case .asked(let text, let on): return ["t": "asked", "text": text, "on": on]
    case .locks(let now): return ["t": "locks", "locks": now.words]
    }
  }
}
