import Foundation

/// Why there’s nothing of a page to show. Each has its own words, and its page’s own grey picture under them (Frame/LatePage.swift, Frame/Ghosts.swift).
enum LateWhy: String, CaseIterable {
  /// Only just asked for: nothing’s said yet.
  case waits
  /// It’s taking a while; longer, so there’s a way to try again; and so long that nobody’s answering.
  case slow, late, silent
  /// There’s no connection, InFlite itself couldn’t be opened, or it has nothing this app can draw for the page.
  case off, broken, cannot
  /// It was there and isn’t; there never was anything there; or it’s locked.
  case gone, never, locked
}
/// What’s wrong with all of it, over whatever page: no connection, InFlite couldn’t be opened, or it’s there and hasn’t said a word.
enum LateTrouble: String { case off, broken, silent }

/// What’s said, and whether there’s anything to press.
struct StandWords: Equatable {
  var title: String
  var more: String
  var again = false
  /// The way back to the place it’s in, for what trying again won’t bring.
  var place = false
}

enum LateSums {
  /// How long each is, in seconds, from when the page was asked for. Most come before the first, and nothing flashes up for those.
  static let slow = 1.5, late = 12.0, silent = 20.0
  /// Each moment there’s something new to say.
  static let steps = [slow, late, silent]

  /// `isNone`: the web page has nothing for it. `isCut`: the phone has no connection, whatever the web page says. `isHeld`: something’s locked and the web page hasn’t said that it knows, so what it says is put aside, and nothing’s late
  /// for that, nor is anything from before then to be gone by.
  static func why(after seconds: Double, trouble: LateTrouble?, isNone: Bool, isCut: Bool, isHeld: Bool = false, stands: LateWhy?) -> LateWhy {
    if let stands { return stands }
    switch trouble {
    case .off: return .off
    case .broken: return .broken
    case .silent: return .silent
    case nil: break
    }
    if isHeld { return .waits }
    // (so does one that there’s none of: it may have been the last thing said of it, and it’s on its way again)
    if seconds < slow { return .waits }
    if isNone { return .cannot }
    if isCut { return .off }
    return seconds < late ? .slow : seconds < silent ? .late : .silent
  }

  static func words(_ why: LateWhy) -> StandWords? {
    switch why {
    case .waits: return nil
    case .slow: return StandWords(title: "Still on its way", more: "The connection’s slow.")
    case .late: return StandWords(title: "Still on its way", more: "The connection’s slow.", again: true)
    case .silent: return StandWords(title: "InFlite isn’t answering", more: "Wait a moment, then try again.", again: true)
    case .off: return StandWords(title: "No connection", more: "This needs a connection the first time.", again: true)
    case .broken: return StandWords(title: "InFlite didn’t open", more: "Wait a moment, then try again.", again: true)
    case .cannot: return StandWords(title: "That couldn’t be shown", more: "Wait a moment, then try again.", again: true)
    case .gone: return StandWords(title: "That’s gone", more: "It was deleted, or isn’t shared with you now.", place: true)
    case .never: return StandWords(title: "There’s nothing here", more: "The address may be wrong.", place: true)
    case .locked: return StandWords(title: "That’s locked", more: "It can be seen once it’s open.", place: true)
    }
  }
  static let lost = StandWords(title: "That couldn’t be opened", more: "Wait a moment, then try again.", again: true)
  /// The same over the whole screen, where nothing’s kept to show under it.
  static func whole(_ why: LateWhy) -> StandWords? {
    guard why == .off else { return words(why) }
    return StandWords(title: "No connection", more: "InFlite needs a connection to open here. It’ll open by itself when there is one.", again: true)
  }

  /// The web page’s own words for a page it can’t give (app/src/native/stand-in.ts): what’s wrong is the first sentence, and the rest what to do.
  static func said(_ text: String) -> (title: String, more: String) {
    guard let end = text.range(of: ". ") else { return (text.hasSuffix(".") ? String(text.dropLast()) : text, "") }
    return (String(text[..<end.lowerBound]), String(text[end.upperBound...]))
  }

  /// Over a page that was kept: what’s wrong, and when what’s on it is from. (A time alone is today’s)
  static func note(_ trouble: LateTrouble, from: Date?, now: Date, calendar: Calendar = .current) -> (bold: String, rest: String) {
    let bold: String
    switch trouble {
    case .off: bold = "No connection."
    case .broken: bold = "InFlite didn’t open."
    case .silent: bold = "InFlite isn’t answering."
    }
    guard let from else { return (bold, "") }
    return (bold, "This is from \(when(from, now: now, calendar: calendar)).")
  }
  static func when(_ from: Date, now: Date, calendar: Calendar) -> String {
    let at = calendar.dateComponents([.hour, .minute], from: from), time = "\(at.hour ?? 0):\(String(format: "%02d", at.minute ?? 0))"
    if calendar.isDate(from, inSameDayAs: now) { return time }
    let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: from), to: calendar.startOfDay(for: now)).day ?? 0
    if days == 1 { return "yesterday, \(time)" }
    let words = DateFormatter()
    words.calendar = calendar
    words.timeZone = calendar.timeZone
    words.locale = Locale(identifier: "en_GB")
    words.dateFormat = days > 0 && days < 7 ? "EEEE" : "d MMMM"
    return "\(words.string(from: from)), \(time)"
  }

  /// The place a page is in, to go back to from one that isn’t there.
  static func place(_ path: String) -> (label: String, href: String) {
    switch path.split(separator: "/").first.map(String.init) ?? "" {
    case "people": return path == "/people" ? ("Today", "/") : ("People", "/people")
    case "fitness": return path == "/fitness" ? ("Today", "/") : ("Fitness", "/fitness")
    case "settings": return path == "/settings" ? ("Today", "/") : ("Settings", "/settings")
    case "library", "mail", "money", "note", "list", "file", "trip", "space", "item", "bin": return path == "/library" ? ("Today", "/") : ("Library", "/library")
    default: return ("Today", "/")
    }
  }

  // MARK: - What it’ll be

  /// The grey picture of a page that isn’t there yet: a curve and its rows, rows alone, something to read, something to fill in, a map, or what’s been said.
  enum Ghost: String, CaseIterable { case chart, rows, letter, form, map, talk }

  static func ghost(_ path: String) -> Ghost {
    let bits = path.split(separator: "/").map(String.init), first = bits.first ?? "", last = bits.last ?? ""
    if NativePaths.isChat(path) || first == "ask" && bits.count == 1 { return .talk }
    if path == "/weather/map" || path == NativePaths.record || first == "fitness" && bits.count == 3 && bits[1] == "routes" { return .map }
    if last == "new" || first == "welcome" { return .form }
    if first == "note" || first == "file" || first == "item" || first == "mail" && bits.count == 2 && last != "box" || path.hasPrefix("/people/mail/") { return .letter }
    return ["fitness", "money", "weather", "astra"].contains(first) && path != "/fitness/sources" ? .chart : .rows
  }

  /// What a page is called, where its address is enough to know: never anybody’s name, nor a letter’s.
  static func name(_ path: String) -> String? {
    // (a year’s page is called by its year, which is all there is of it in the address)
    let year = "/fitness/progress/year/"
    if path.hasPrefix(year) { return String(path.dropFirst(year.count)) }
    if path.hasPrefix("/money/income/tax/") { return "Dividends" }
    return names[path]
  }
  /// A rebuilt page’s name is beside Back, and so it is before the page is there (Frame/PageMenu.swift, `DeepTitle`).
  static func isBeside(_ path: String) -> Bool {
    path.hasPrefix("/fitness/progress/") || path.hasPrefix("/money/") && !path.hasPrefix("/money/held/") && path != "/money/company" || path == "/fitness/heart" || path == "/fitness/season/what-if" || path.hasPrefix("/fitness/session/") || path.hasPrefix("/fitness/activities/") && path.hasSuffix("/review")
  }
  private static let names = [
    "/": "Today", "/people": "People", "/fitness": "Fitness", "/library": "Library", "/ask": "Ask", "/week": "Your week", "/month": "Month", "/weather": "Weather", "/weather/map": "Rain",
    "/mail": "Mail", "/mail/new": "New email", "/money": "Money", "/settings": "Settings", "/astra": "Astra", "/search": "Search", "/bin": "Bin",
    "/fitness/plan": "Plan", "/fitness/workouts": "Workouts", "/fitness/activities": "Activities", "/fitness/progress": "Progress", "/fitness/numbers": "Numbers", "/fitness/races": "Races", "/fitness/gear": "Gear",
    "/fitness/friends": "Friends", "/fitness/routes": "Routes", "/fitness/season": "Season", "/fitness/heart": "Heart",
    "/fitness/progress/training": "Training", "/fitness/progress/power": "Power", "/fitness/progress/engine": "What you can hold", "/fitness/progress/explore": "Explore", "/fitness/progress/heart": "Heart",
    "/fitness/you": "This year", "/fitness/ride": "Ride",
    "/fitness/season/what-if": "What if?", "/fitness/workouts/new": "Write a workout",
    "/mail/box/updates": "Updates", "/mail/box/later": "Later", "/mail/box/sent": "Sent", "/mail/box/drafts": "Drafts", "/mail/box/archive": "Archive", "/mail/box/spam": "Spam", "/people/ask": "A link to chat",
    "/settings/you": "You", "/settings/notifications": "Notifications", "/settings/rules": "Rules", "/settings/chats": "Chats", "/settings/spaces": "Spaces", "/settings/invitations": "Invitations",
    "/settings/moved": "From the older InFlite", "/settings/bring": "From the older InFlite", "/settings/key": "A new account key", "/settings/changes": "Changes", "/settings/export": "Take a copy", "/settings/delete": "Delete your account",
    "/settings/tools": "Tools", "/settings/shortcuts": "Keyboard", "/settings/access": "What can get in", "/settings/assistants": "Assistants", "/settings/assistants/everyone": "Which assistants are allowed", "/settings/connections": "Connections",
    "/settings/iphone": "This iPhone", "/settings/iphone/ask": "Try Ask out", "/settings/fitness": "Fitness", "/settings/mail": "Mail", "/settings/mail/addresses": "Addresses", "/settings/mail/senders": "Senders you’ve sorted",
    "/settings/mail/who": "Who can use Mail", "/settings/running": "How InFlite is running", "/settings/people": "People", "/settings/people/first": "The older InFlite", "/settings/recovery": "Ways back in", "/settings/storage": "Storage",
    "/settings/look": "Look", "/settings/lock": "Lock with Face ID", "/settings/jobs": "Jobs", "/settings/likes": "How I like things", "/fitness/sources": "Where it comes from",
    "/astra/mac": "Astra for Mac",
    "/money/bills": "Bills", "/money/subscriptions": "Subscriptions", "/money/payments": "In and out", "/money/accounts": "Accounts", "/money/spent": "Where it goes",
    "/money/held": "Investments", "/money/income": "Dividends", "/money/income/paid": "Dividends", "/money/income/tax": "Dividends", "/money/ahead": "Looking ahead", "/money/isa": "ISA",
  ]
}

extension Paper {
  /// The web page’s own way of saying that this one isn’t there: it’s on its way, or one thing’s said of why not (the part `stand`). `late` is what an older one calls it.
  var stands: Bool { parts.contains { $0.id == "stand" || $0.id.hasPrefix("stand:") } || waiting == true && parts.allSatisfy { $0.id == "late" } }
  /// Which it says it is: `stand:gone`, `stand:never` or `stand:locked`, or only that it can’t be shown. Nil while it’s on its way, which goes by the clock here.
  var standsAs: LateWhy? {
    guard stands, waiting != true else { return nil }
    for part in parts where part.id.hasPrefix("stand:") { if let why = LateWhy(rawValue: String(part.id.dropFirst(6))) { return why } }
    return .cannot
  }
  var standsSaid: String? {
    for part in parts where part.id.hasPrefix("stand") { if case .say(let its) = part.what { return its.text } }
    return nil
  }
  var standsActs: [Act] { parts.flatMap { part -> [Act] in if part.id.hasPrefix("stand"), case .acts(let its) = part.what { its.acts } else { [] } } }
}

extension Paper {
  /// In place of a sheet the app can’t draw. Putting it away puts that away.
  static var lost: Paper { Paper(at: NativePaths.over, title: "That couldn’t be shown", look: .plain, parts: [Part(id: "lost", .say(SayPart(text: "Close this, then try again.")))]) }
}

/// What the whole window shows. The web page is never seen, but for two things: the world in an Astra ride, and one more press for a passkey, where iOS has twice taken what was pressed in the app for nobody’s (app/src/native/run.tsx).
enum FrameSums {
  enum Shows: Equatable {
    /// The app’s own pages, whatever state they’re in.
    case pages
    /// The way in: its first page, and every step after it.
    case wayIn
    /// Nobody’s known to be here yet: the sky.
    case opening
    /// Nothing’s kept to show, and nothing can be opened.
    case trouble
    /// The web page itself.
    case web
  }
  struct Now {
    var path = "/"
    /// Whoever’s pages these are is known.
    var isKnown = true
    var hasSpoken = true
    /// There’s something of theirs to show.
    var hasAny = true
    var hasWayIn = false
    /// There’s a page of the app’s at this path.
    var hasPaper = true
    /// The web page has said that it has nothing for this path.
    var isNone = false
    /// It’s said so of every place at once: InFlite’s shut until it’s heard from who’s here.
    var isAway = false
    var isTroubled = false
    /// The web page has asked to be seen, to be touched.
    var isTouched = false
  }
  /// Where the world in a ride is. It has no paper then, as there’s nothing of it that the app could draw.
  static let world = "/astra/ride"

  static func shows(_ now: Now) -> Shows {
    if now.isTroubled { return now.isKnown && now.hasAny ? .pages : .trouble }
    if now.isTouched, !now.isKnown || now.hasWayIn || isStep(now.path) { return .web }
    if now.hasWayIn { return .wayIn }
    guard now.isKnown else { return .opening }
    if now.isNone, now.path == world { return .web }
    // (shut until InFlite’s heard from, or still where they signed in: what’s asked of them, or Today, is a moment away)
    return now.isAway || isStep(now.path) && !now.hasPaper && (now.isNone || now.path == NativePaths.wayIn) ? .opening : .pages
  }

  /// Where the steps of signing in are. Some come once they’re in (a key to be made, opened or written down), and there’s no going on without them: each is said as the way in’s own (Sums/WayBits.swift),
  /// over whatever page they’re at, and until it is there’s the sky. At `/signin` the web page never says that there’s nothing, as nothing of theirs is ever there.
  static func isStep(_ path: String) -> Bool { ["/signin", "/recover", "/undo", "/join", "/welcome"].contains { path == $0 || path.hasPrefix($0 + "/") } }

  /// The places InFlite says it has nothing for, all at once, as it’s shut.
  static let places = ["/", "/people", "/library", "/week", "/fitness"]
  static func isAway(_ none: Set<String>) -> Bool { places.allSatisfy { none.contains($0) } }

  /// The web page has nothing for a page that’s there. Something’s being asked for that the phone answers over whatever’s on the screen, if they’d only just pressed it: a passkey, which the web page is given the whole of the screen for. Then what was there stays.
  static func stays(pressed: Date?, now: Date, path: String) -> Bool {
    guard path != world, !isStep(path), let pressed else { return false }
    let since = now.timeIntervalSince(pressed)
    return since >= 0 && since < 15
  }
  /// They’ve pressed something on it since, so nothing’s over it, and it really has gone.
  static func isOver(since: Date, now: Date) -> Bool { now.timeIntervalSince(since) > 2 }
}
