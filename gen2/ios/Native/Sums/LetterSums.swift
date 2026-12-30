import Foundation

/// An email that’s being written, found among the parts that were read off the web’s own page, by what that page calls each thing (packages/ui/src/more/pen.tsx,
/// app/src/screens/mail). What isn’t known here is in `before` or `rest`, in its own place, so nothing that’s on the page is ever left out. Nil: it isn’t one.
struct LetterWritten: Equatable {
  struct Who: Equatable, Identifiable {
    var id: String
    var its: PeoplePart
  }
  /// Something to come to, that’s going with it.
  struct Plan: Equatable {
    var title: String
    var lines: [String]
    var change: Act?
    var out: Act
    /// Whether they’re asked if they’re coming.
    var ask: PaperRow?
  }
  struct File: Equatable, Identifiable {
    var id: String { out.id }
    var name: String
    var detail: String?
    var going: Part?
    var out: Act
  }
  /// What it’s offered to do, from what’s been written.
  struct Slip: Equatable {
    var title: String
    var detail: String?
    var act: Act
    var no: Act
  }

  var before: [Part] = []
  var who: [Who] = []
  var subject: (id: String, its: InputPart)?
  var body: (id: String, its: WritePart)
  var plan: Plan?
  var files: [File] = []
  var rest: [Part] = []
  var slip: Slip?
  var send: Act?
  /// Add files, Add a time and More.
  var attach: Act?
  var dock: [Act] = []
  /// How it stands: “Saved”.
  var state: String?

  static func == (a: LetterWritten, b: LetterWritten) -> Bool {
    a.before == b.before && a.who == b.who && a.subject?.id == b.subject?.id && a.subject?.its == b.subject?.its && a.body.id == b.body.id && a.body.its == b.body.its && a.plan == b.plan
      && a.files == b.files && a.rest == b.rest && a.slip == b.slip && a.send == b.send && a.attach == b.attach && a.dock == b.dock && a.state == b.state
  }

  init?(_ parts: [Part]) {
    guard let at = parts.firstIndex(where: { if case .write = $0.what { return true } else { return false } }), case .write(let words) = parts[at].what else { return nil }
    guard parts[..<at].contains(where: { if case .people = $0.what { return true } else { return false } }) else { return nil }
    body = (parts[at].id, words)
    for part in parts[..<at] { head(part) }
    var walk = Walk()
    for part in parts[(at + 1)...] { tail(part, &walk) }
    walk.shut(&self)
  }

  /// Send is wherever the page has it, and its way out is the frame’s own, which keeps what’s written as that does.
  private mutating func takes(_ act: Act) -> Bool {
    switch act.label {
    case "Send", "Sending": send = act
    case "Close": break
    case "Add files": attach = act
    case "Add a time", "More": dock.append(act)
    default: return false
    }
    return true
  }
  private mutating func head(_ part: Part) {
    switch part.what {
    case .people(let its): who.append(Who(id: part.id, its: its))
    case .input(let its) where subject == nil && its.label == "Subject": subject = (part.id, its)
    case .acts(let its):
      let left = its.acts.filter { !takes($0) }
      if !left.isEmpty { before.append(Part(id: part.id, .acts(ActsPart(acts: left)))) }
    default: before.append(part)
    }
  }

  /// What’s been passed on the way down, and isn’t known to be anything yet.
  private struct Walk {
    var says: [Part] = []
    var loose: [Act] = []
    var change: Act?
    /// The bar at the foot has been passed, so words after it are how it stands.
    var isPast = false

    /// All of it’s only what it is.
    mutating func shut(_ to: inout LetterWritten) {
      if isPast, loose.isEmpty, change == nil, to.state == nil, let last = says.last, let its = LetterWritten.say(last), its.runs == nil, its.strong != true, its.tone == nil {
        to.state = its.text
        says.removeLast()
      }
      drop(&to)
    }
    mutating func drop(_ to: inout LetterWritten) {
      to.rest += says
      if let act = change { loose.insert(act, at: 0) }
      if let first = loose.first { to.rest.append(Part(id: "loose:\(first.id)", .acts(ActsPart(acts: loose)))) }
      (says, loose, change) = ([], [], nil)
    }
  }

  private mutating func tail(_ part: Part, _ walk: inout Walk) {
    switch part.what {
    case .say, .going:
      // (words after buttons are about something else)
      if !walk.loose.isEmpty || walk.change != nil { walk.drop(&self) }
      walk.says.append(part)
    case .acts(let its): for act in its.acts { tail(act, &walk) }
    case .list(let its):
      if plan != nil, plan?.ask == nil, its.rows.count == 1, let row = its.rows.first, row.turn != nil, row.title.hasPrefix("Ask ") {
        plan?.ask = row
        // (the page has its words beside the switch as well)
        walk.says.removeAll { Self.say($0)?.text == row.title }
      } else {
        walk.drop(&self)
        rest.append(part)
      }
    default:
      walk.drop(&self)
      rest.append(part)
    }
  }
  private mutating func tail(_ act: Act, _ walk: inout Walk) {
    if act.label == "Change it", walk.change == nil {
      walk.change = act
    } else if act.label == "No thanks", let offered = walk.change ?? walk.loose.last, let last = walk.says.last, let its = Self.say(last), let two = Self.two(its) {
      if walk.change != nil { walk.change = nil } else { walk.loose.removeLast() }
      slip = Slip(title: two.0, detail: two.1, act: offered, no: act)
      walk.says.removeLast()
      walk.drop(&self)
    } else if let name = Self.taken(act), plan == nil, let made = Self.plan(name, &walk, act) {
      plan = made
      walk.change = nil
      walk.drop(&self)
    } else if let name = Self.taken(act), let made = Self.file(name, &walk, act) {
      files.append(made)
      walk.drop(&self)
    } else if takes(act) {
      if dock.contains(act) || attach == act { walk.isPast = true }
      walk.drop(&self)
    } else {
      walk.loose.append(act)
    }
  }

  // MARK: What each is

  static func say(_ part: Part) -> SayPart? { if case .say(let its) = part.what { return its } else { return nil } }
  /// A bold name and what’s said of it, as one line of words has them.
  static func two(_ its: SayPart) -> (String, String?)? {
    guard let runs = its.runs, let first = runs.first, first.b == true else { return nil }
    let rest = runs.dropFirst().map(\.t).joined().trimmingCharacters(in: .whitespaces)
    return (first.t.trimmingCharacters(in: .whitespaces), rest.isEmpty ? nil : rest)
  }
  /// What a button takes out.
  static func taken(_ act: Act) -> String? {
    for word in ["Take out ", "Stop adding "] where act.label.hasPrefix(word) { return String(act.label.dropFirst(word.count)) }
    return nil
  }
  /// The one that says its name is its title, and the rest is its day, where it is and the times to choose from.
  private static func plan(_ name: String, _ walk: inout Walk, _ out: Act) -> Plan? {
    guard walk.loose.isEmpty, let title = walk.says.lastIndex(where: { say($0).map { $0.strong == true && $0.text == name } ?? false }) else { return nil }
    // (its day’s the line before it; anything before that is something else’s)
    let from = max(0, title - 1), its = walk.says[from...]
    guard its.allSatisfy({ say($0) != nil }) else { return nil }
    let lines = its.indices.filter { $0 != title }.compactMap { say(walk.says[$0])?.text }
    walk.says.removeSubrange(from...)
    return Plan(title: name, lines: lines, change: walk.change, out: out)
  }
  private static func file(_ name: String, _ walk: inout Walk, _ out: Act) -> File? {
    var going: Part?
    if let last = walk.says.last, case .going = last.what { going = walk.says.last }
    let at = walk.says.count - (going == nil ? 1 : 2)
    guard at >= 0, let its = say(walk.says[at]), let two = two(its), two.0 == name else { return nil }
    walk.says.removeSubrange(at...)
    return File(name: name, detail: two.1, going: going, out: out)
  }
}

/// What a field here has told the page, so that nothing’s told twice, and what comes back to something typed earlier takes nothing away.
struct Telling: Equatable {
  private var echo = Echo()
  /// The page has this, or is about to.
  private(set) var told = ""

  mutating func begins(_ words: String) { (echo, told) = (Echo(), words) }
  /// Whether these are to be told to it.
  mutating func tells(_ now: String) -> Bool {
    guard now != told else { return false }
    told = now
    echo.sent(now)
    return true
  }
  /// It’ll say these of its own accord: it’s taken what was typed, and is ready for more.
  mutating func expects(_ words: String) { _ = tells(words) }
  /// What the field should say now that the page says `words`: nil to leave it alone.
  mutating func hears(_ words: String, over typed: String) -> String? {
    let news = echo.came(words, over: typed)
    if echo.isStill { told = words }
    return news
  }
}

enum LetterSums {
  /// What’s being put in a field that’s one line, as that line, and no longer than there’s room for.
  static func line(_ words: String, room: Int?) -> String {
    let one = words.replacingOccurrences(of: "\\s*[\r\n\u{2028}\u{2029}]+\\s*", with: " ", options: .regularExpression)
    return room.map { Echo.cut(one, to: $0) } ?? one
  }

  private static let day = "(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tomorrow|tonight"

  /// Where in the words the time that was understood is written, with its day where that’s beside it. Nil when it isn’t there just once: it’s only pointed at when it’s sure.
  static func spot(of title: String, in words: String) -> NSRange? {
    guard let time = title.range(of: "\\b\\d{1,2}:\\d\\d\\b", options: .regularExpression) else { return nil }
    let its = NSRegularExpression.escapedPattern(for: String(title[time])), whole = NSRange(location: 0, length: (words as NSString).length)
    guard let look = try? NSRegularExpression(pattern: "(?:\\b(?:\(day))(?:,| at)? )?(?<![\\d:])\(its)(?![\\d:])", options: .caseInsensitive) else { return nil }
    let found = look.matches(in: words, range: whole)
    return found.count == 1 ? found[0].range : nil
  }
  /// The glyph an offer has: the page’s own is only drawn there.
  static func glyph(_ slip: LetterWritten.Slip) -> String {
    if slip.act.label.hasPrefix("Offer") || slip.act.label == "Looking" { return "clock" }
    return slip.detail?.contains("to-do") == true ? "check" : "calendar"
  }
}
