import Foundation

// What’s pure of Ask’s mind, its ear and its eye: what the page may ask for, the plan of a shape before Apple’s model is told of it, the JSON
// that’s made of what it says, and the sums under listening and looking. Nothing here needs a phone, and Tests/MindTests.swift holds all of it.

// MARK: - What the page asks for

/// One thing asked for, of a look-up or of an answer: Field, in app/src/screens/ask/mind/types.ts.
struct MindField: Equatable {
  indirect enum Sort: Equatable {
    case text
    case number
    case yes
    case choice([String])
    /// several of them: words
    case words(most: Int)
    /// several of them: things with these fields
    case things([MindField], most: Int)
    case thing([MindField])
  }

  let name: String
  let about: String
  let sort: Sort
  /// it can be left out
  var may = false

  /// As many as a list holds when the page doesn’t say. Without an end to it, a list could go on until there’s no room left.
  static let usual = 12
  private static let mostDeep = 4
  private static let mostAcross = 24
  private static let mostInAll = 120

  /// Nil for anything that isn’t exactly fields.
  static func read(_ given: Any?) -> [MindField]? {
    var many = 0
    return read(given, deep: 1, many: &many)
  }

  private static func read(_ given: Any?, deep: Int, many: inout Int) -> [MindField]? {
    guard deep <= mostDeep, let all = given as? [[String: Any]], all.count <= mostAcross else { return nil }
    var out: [MindField] = []
    var names = Set<String>()
    for one in all {
      many += 1
      guard many <= mostInAll, let name = one["name"] as? String, name.range(of: "\\A[A-Za-z][A-Za-z0-9_]{0,39}\\z", options: .regularExpression) != nil, names.insert(name).inserted,
        let about = one["about"] as? String, about.utf16.count <= 600, let may = MindRead.yes(one["may"]), let sort = sort(one, deep: deep, many: &many)
      else { return nil }
      out.append(MindField(name: name, about: about, sort: sort, may: may))
    }
    return out
  }

  private static func sort(_ one: [String: Any], deep: Int, many: inout Int) -> Sort? {
    switch one["is"] as? String {
    case "text": return .text
    case "number": return .number
    case "yes": return .yes
    case "choice":
      guard let of = one["of"] as? [String], (1...60).contains(of.count), of.allSatisfy({ !$0.isEmpty && $0.utf16.count <= 120 }) else { return nil }
      // (the same one twice is one)
      var seen = Set<String>()
      return .choice(of.filter { seen.insert($0).inserted })
    case "list":
      guard let most = MindRead.whole(one["most"], 1...50, usual: usual) else { return nil }
      if MindRead.isLeftOut(one["of"]) { return .words(most: most) }
      guard let of = read(one["of"], deep: deep + 1, many: &many), !of.isEmpty else { return nil }
      return .things(of, most: most)
    case "thing":
      guard let of = read(one["of"], deep: deep + 1, many: &many), !of.isEmpty else { return nil }
      return .thing(of)
    default: return nil
    }
  }
}

/// A look-up of the page’s that the model may use.
struct MindLook: Equatable {
  let name: String
  let about: String
  let takes: [MindField]

  static func read(_ given: Any?) -> [MindLook]? {
    if MindRead.isLeftOut(given) { return [] }
    guard let all = given as? [[String: Any]], all.count <= 40 else { return nil }
    var out: [MindLook] = []
    var names = Set<String>()
    for one in all {
      guard let name = one["name"] as? String, name.range(of: "\\A[a-z][a-z0-9_]{0,39}\\z", options: .regularExpression) != nil, names.insert(name).inserted,
        let about = one["about"] as? String, !about.isEmpty, about.utf16.count <= 1000, let takes = MindField.read(one["takes"])
      else { return nil }
      out.append(MindLook(name: name, about: about, takes: takes))
    }
    return out
  }
}

/// The conversation a use of the model is of: the app keeps it for the question after, for as long as it can be gone on from.
struct MindOn: Equatable {
  let id: String
  /// What’s said where the app has it still, which leaves out all that’s in it. Without this it’s begun afresh.
  var more: String?

  fileprivate static func read(_ given: Any?) -> MindOn? {
    guard let m = given as? [String: Any], let id = m["id"] as? String, id.range(of: "\\A[A-Za-z0-9-]{1,60}\\z", options: .regularExpression) != nil else { return nil }
    if MindRead.isLeftOut(m["more"]) { return MindOn(id: id) }
    guard let more = m["more"] as? String, !more.isEmpty, more.utf16.count <= 24_000 else { return nil }
    return MindOn(id: id, more: more)
  }
}

/// `mind.run`: one use of the model.
struct MindRun: Equatable {
  let id: String
  let instructions: String
  let text: String
  var looks: [MindLook] = []
  var shape: [MindField]?
  /// a picture `eye.take` gave
  var pic: String?
  var loose = false
  /// how many tokens it may write
  var most: Int?
  var live = false
  var on: MindOn?

  /// How long after it was answered one can be gone on from, in seconds. The page is stricter, and knows what’s changed.
  static let lasts: Double = 600
  /// Whether this goes on from one that was kept so many seconds ago: the same conversation, which was told and given exactly the same.
  func goesOn(from was: MindRun, after seconds: Double) -> Bool {
    guard let on, on.more != nil, pic == nil, on.id == was.on?.id else { return false }
    return seconds >= 0 && seconds < Self.lasts && isSetUp(as: was)
  }

  /// What it’s set up with, which is the same from one question to the next when the page can help it.
  func isSetUp(as other: MindRun) -> Bool { instructions == other.instructions && looks == other.looks }

  /// The parts of it that BridgeWords doesn’t read itself. Nil if any’s wrong.
  static func read(_ m: [String: Any], id: String, instructions: String, text: String) -> MindRun? {
    guard let looks = MindLook.read(m["looks"]), let loose = MindRead.yes(m["loose"]), let live = MindRead.yes(m["live"]) else { return nil }
    var run = MindRun(id: id, instructions: instructions, text: text, looks: looks, loose: loose, live: live)
    if !MindRead.isLeftOut(m["shape"]) {
      guard let shape = MindField.read(m["shape"]), !shape.isEmpty else { return nil }
      run.shape = shape
    }
    if !MindRead.isLeftOut(m["pic"]) {
      guard let pic = m["pic"] as? String, pic.range(of: "\\Aeye:[A-Za-z0-9-]{1,60}\\z", options: .regularExpression) != nil else { return nil }
      run.pic = pic
    }
    if !MindRead.isLeftOut(m["most"]) {
      guard let most = MindRead.whole(m["most"], 1...8192, usual: 0) else { return nil }
      run.most = most
    }
    if !MindRead.isLeftOut(m["talk"]) {
      guard let on = MindOn.read(m["talk"]) else { return nil }
      run.on = on
    }
    return run
  }
  /// `mind.ready`: what most questions will be told and given, before there’s been one.
  static func usual(_ m: [String: Any], instructions: String) -> MindRun? {
    guard let looks = MindLook.read(m["looks"]), !looks.isEmpty else { return nil }
    return MindRun(id: "usual", instructions: instructions, text: "", looks: looks)
  }
}

/// Which of Apple’s models it is, as the page is told. `room`: how many tokens it has for everything.
struct MindSize: Codable, Equatable {
  let size: String
  let room: Int
  let name: String
}

enum EyeFrom: String { case camera, photos }

private enum MindRead {
  static func isLeftOut(_ given: Any?) -> Bool { given == nil || given is NSNull }
  /// (a number isn’t a yes, though Swift would take it for one)
  static func yes(_ given: Any?) -> Bool? {
    if isLeftOut(given) { return false }
    guard let n = given as? NSNumber, isYesOrNo(n) else { return nil }
    return n.boolValue
  }
  static func whole(_ given: Any?, _ range: ClosedRange<Int>, usual: Int) -> Int? {
    if isLeftOut(given) { return usual }
    guard let n = given as? NSNumber, !isYesOrNo(n), n.doubleValue.isFinite, n.doubleValue == n.doubleValue.rounded(), abs(n.doubleValue) < 1e9, range.contains(n.intValue) else { return nil }
    return n.intValue
  }
  private static func isYesOrNo(_ n: NSNumber) -> Bool { String(cString: n.objCType) == "c" && (n.doubleValue == 0 || n.doubleValue == 1) }
}

// MARK: - The plan of a shape

/// A shape as the model’s to be told of it, with a name for each part of it that needs one. Two of one name are an error to Apple’s model, so none are.
indirect enum MindPlan: Equatable, Sendable {
  case text
  case number
  case yes
  case choice(name: String, of: [String])
  case list(MindPlan, most: Int)
  case thing(name: String, slots: [Slot])

  struct Slot: Equatable, Sendable {
    let name: String
    /// nil where there’s nothing to say of it
    let about: String?
    let plan: MindPlan
    let may: Bool
  }

  init(_ fields: [MindField], name: String) {
    var taken = Set<String>()
    self = Self.thing(fields, name, &taken)
  }

  private static func thing(_ fields: [MindField], _ name: String, _ taken: inout Set<String>) -> MindPlan {
    let mine = free(name, &taken)
    let slots = fields.map { field in Slot(name: field.name, about: field.about.isEmpty ? nil : field.about, plan: plan(field, under: mine, &taken), may: field.may) }
    return .thing(name: mine, slots: slots)
  }
  private static func plan(_ field: MindField, under: String, _ taken: inout Set<String>) -> MindPlan {
    let name = under + field.name.prefix(1).uppercased() + String(field.name.dropFirst())
    switch field.sort {
    case .text: return .text
    case .number: return .number
    case .yes: return .yes
    case .choice(let of): return .choice(name: free(name, &taken), of: of)
    case .words(let most): return .list(.text, most: most)
    case .things(let of, let most): return .list(thing(of, name, &taken), most: most)
    case .thing(let of): return thing(of, name, &taken)
    }
  }
  private static func free(_ name: String, _ taken: inout Set<String>) -> String {
    var out = name
    var n = 2
    while !taken.insert(out).inserted {
      out = "\(name)\(n)"
      n += 1
    }
    return out
  }
}

// MARK: - What it said, as JSON

/// What the model made, whichever way it was made: Mind.swift turns Apple’s own into this.
indirect enum MindValue: Equatable {
  case none
  case yes(Bool)
  case number(Double)
  case text(String)
  case list([MindValue])
  /// in the order they were written
  case thing([Pair])

  struct Pair: Equatable {
    let name: String
    let value: MindValue
  }
}

enum MindSaid {
  enum How {
    /// All of it must be there, and right.
    case whole
    /// It’s finished, and what’s missing is just missing: what a look-up’s asked with.
    case asked
    /// It’s still being written. Words can be half there; a choice, a number or a yes isn’t said until something’s come after it.
    case sofar
  }

  /// Always valid JSON, with only what the plan asks for, in its order. Nil when `whole` and it isn’t.
  static func json(_ value: MindValue, _ plan: MindPlan, _ how: How) -> String? {
    guard let kept = kept(value, plan, how, isLast: how == .sofar) else { return how == .whole ? nil : "{}" }
    return written(kept)
  }

  private static func kept(_ value: MindValue, _ plan: MindPlan, _ how: How, isLast: Bool) -> MindValue? {
    switch (plan, value) {
    case (.text, .text): return value
    case (.number, .number(let n)): return n.isFinite && !isLast ? value : nil
    case (.yes, .yes): return isLast ? nil : value
    case (.choice(_, let of), .text(let said)): return of.contains(said) && !isLast ? value : nil
    case (.list(let inside, let most), .list(let all)):
      var out: [MindValue] = []
      for (n, one) in all.prefix(most).enumerated() {
        guard let its = kept(one, inside, how, isLast: isLast && n == all.count - 1) else {
          if how == .whole { return nil }
          continue
        }
        // (one that’s only just been begun has nothing in it)
        if how != .whole, its == .thing([]) { continue }
        out.append(its)
      }
      return .list(out)
    case (.thing(_, let slots), .thing(let pairs)):
      var out: [MindValue.Pair] = []
      for slot in slots {
        let at = pairs.lastIndex { $0.name == slot.name }
        let its = at.flatMap { kept(pairs[$0].value, slot.plan, how, isLast: isLast && $0 == pairs.count - 1) }
        if let its { out.append(.init(name: slot.name, value: its)) } else if how == .whole, !slot.may { return nil }
      }
      return .thing(out)
    default: return nil
    }
  }

  private static func written(_ value: MindValue) -> String {
    switch value {
    case .none: return "null"
    case .yes(let yes): return yes ? "true" : "false"
    case .number(let n): return n == n.rounded() && abs(n) < 1e15 ? String(Int64(n)) : "\(n)"
    case .text(let text): return quoted(text)
    case .list(let all): return "[" + all.map(written).joined(separator: ",") + "]"
    case .thing(let pairs): return "{" + pairs.map { quoted($0.name) + ":" + written($0.value) }.joined(separator: ",") + "}"
    }
  }

  private static func quoted(_ text: String) -> String {
    var out = "\""
    for c in text.unicodeScalars {
      switch c {
      case "\"": out += "\\\""
      case "\\": out += "\\\\"
      case "\n": out += "\\n"
      case "\r": out += "\\r"
      case "\t": out += "\\t"
      default: if c.value < 0x20 { out += String(format: "\\u%04x", Int(c.value)) } else { out.unicodeScalars.append(c) }
      }
    }
    return out + "\""
  }
}

// MARK: - Looking things up, and saying how it’s going

/// The look-ups of one use of the model: which the page is asked for, and which the model’s told it needn’t have asked.
struct MindCalls {
  /// A picture the model can’t take, as it’s too long with it or it won’t look at what’s in it, is no reason for no answer: the words on it are there without it. Not when it was
  /// stopped, or there’s no model to ask.
  static func mayGoWithout(_ why: BridgeCode) -> Bool { why == .wrong || why == .failed }

  /// Each is read by the model, and there’s only so much room: past this it says what it can with what it has.
  static let most = 12
  static let already = "You’ve looked that up already. Use what was found."
  static let enough = "That’s enough looking things up. Answer now, from what was found."
  static let couldnt = "That couldn’t be looked up. Carry on without it, and say you couldn’t look if it matters."
  static let nothing = "Nothing was found."

  enum Next: Equatable {
    case ask(String)
    case say(String)
  }

  private var many = 0
  /// (each has a name of its own for as long as there’s this question, so that one that comes late is never taken for another)
  private var nth = 0
  private var asked: [String: String] = [:]
  private var found: [String: String] = [:]

  mutating func next(_ name: String, _ args: String) -> Next {
    let what = name + " " + args
    if asked.values.contains(what) { return .say(Self.already) }
    if many >= Self.most { return .say(Self.enough) }
    many += 1
    nth += 1
    let call = "c\(nth)"
    asked[call] = what
    if let text = found[what] { return .say(text) }
    return .ask(call)
  }
  /// What came of one.
  mutating func came(_ call: String, _ text: String) { if let what = asked[call] { found[what] = text } }
  /// It’s being asked from the start again, and knows nothing of the time before: what was found then is there to be told, and isn’t looked up twice.
  mutating func again() {
    many = 0
    asked = [:]
  }
  /// It never came, so it may be asked for again.
  mutating func missed(_ call: String) { asked[call] = nil }

  /// What the model reads of it.
  static func told(_ found: String?) -> String {
    guard let found else { return couldnt }
    return found.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nothing : found
  }
}

/// How often the page hears what’s been written so far: eight times a second at most, and never the same twice.
struct MindPace {
  /// Eight times a second for what’s on one page, and three for what’s long: all of it’s sent each time, and nobody reads the end of a long one as it comes.
  static func every(_ letters: Int) -> Double { letters <= 1500 ? 0.125 : 0.3 }
  private var last: (at: Double, text: String)?

  mutating func isDue(_ text: String, at now: Double) -> Bool {
    if let last, text == last.text || now - last.at < Self.every(text.utf8.count) { return false }
    last = (now, text)
    return true
  }
}

// MARK: - Listening

/// What’s been said: the part that won’t change, and the part that still may.
struct HearText: Equatable {
  private(set) var done = ""
  private(set) var soon = ""

  var text: String { Self.joined(done, soon) }
  /// How many of `text`’s characters won’t change.
  var settled: Int { done.count }

  /// A stretch of it, put again each time it’s better understood, until it’s final.
  mutating func hear(_ words: String, isFinal: Bool) {
    if isFinal {
      done = Self.joined(done, words)
      soon = ""
    } else {
      soon = words
    }
  }

  /// iOS 18’s way: all that’s been said since the last pause, or since the beginning. Which of the two it is depends on the phone.
  mutating func hear(whole words: String, isFinal: Bool) {
    let had = Self.plain(done).count
    guard had > 0, Self.plain(words).hasPrefix(Self.plain(done)) else { return hear(words, isFinal: isFinal) }
    // (it’s all of it again: what’s settled is as long as it was, however it’s now spelt)
    var many = 0
    let end = words.firstIndex { c in
      if many == had { return true }
      if c.isLetter || c.isNumber { many += 1 }
      return false
    }
    done = String(words[..<(end ?? words.endIndex)])
    hear(String(words[(end ?? words.endIndex)...]), isFinal: isFinal)
  }

  static func joined(_ a: String, _ b: String) -> String {
    guard let last = a.last else { return String(b.drop { $0.isWhitespace }) }
    guard let first = b.first else { return a }
    if last.isWhitespace || first.isWhitespace || ",.?!;:’'".contains(first) { return a + b }
    return a + " " + b
  }
  private static func plain(_ text: String) -> String { text.lowercased().filter { $0.isLetter || $0.isNumber } }
}

enum HearSums {
  /// How many of the wave’s bars there are.
  static let bars = 28

  /// The languages to try, best first: theirs, in the order they have them, and then British English.
  static func wishes(_ theirs: [String]) -> [String] {
    var out: [String] = []
    for one in theirs.prefix(4) + ["en-GB"] where !one.isEmpty && !out.contains(one) { out.append(one) }
    return out
  }

  /// How high a bar stands, 0 to 1, by how loud it was (the root of the mean square): a quiet room is nothing, and a voice near the phone nearly all.
  static func level(_ loud: Float) -> Float {
    guard loud.isFinite, loud > 0 else { return 0 }
    let decibels = 20 * log10(loud)
    return min(1, max(0, (decibels + 52) / 40))
  }

  static func pushed(_ levels: [Float], _ new: [Float]) -> [Float] { Array((levels + new).suffix(bars)) }

  // MARK: Names

  /// Which of the languages there’s spelling for is this one: the same place’s if there is one, or else the same language.
  static func tongue(_ locale: String, of there: [String]) -> String? {
    func plain(_ one: String) -> String { one.replacingOccurrences(of: "-", with: "_").lowercased() }
    let its = plain(locale)
    if let same = there.first(where: { plain($0) == its }) { return same }
    let spoken = its.prefix { $0 != "_" }
    return there.first { plain($0).prefix { $0 != "_" } == spoken }
  }

  /// Of the other ways it may have been heard, the first that’s the same but for a name of theirs being where the best one has none.
  static func chosen(_ best: String, _ others: [String], names: [String], isRight: (String) -> Bool) -> String {
    let theirs = Set(parts(names).map(folded)), had = parts([best])
    guard !theirs.isEmpty, !had.isEmpty else { return best }
    for other in others where other != best {
      let now = parts([other])
      guard now.count == had.count else { continue }
      let changed = zip(had, now).filter { folded($0) != folded($1) }
      guard !changed.isEmpty else { continue }
      let isNamed = changed.allSatisfy { was, its in theirs.contains(folded(its)) && !theirs.contains(folded(was)) && isName(its) && !isRight(its.lowercased()) }
      if isNamed { return other }
    }
    return best
  }

  /// Names that were nearly heard, put as they’re spelt in InFlite. Only what was heard as a name is looked at, and only where one of theirs is
  /// close enough and no other is. An ordinary word’s never touched, and a name that’s right as it is only becomes one that’s said the same way.
  static func mended(_ text: String, names: [String], isRight: (String) -> Bool) -> String {
    let theirs = parts(names).filter { isName($0) && $0.count >= 4 }
    guard !theirs.isEmpty else { return text }
    let known = Set(theirs.map(folded))
    var out = "", word = ""
    func end() {
      if !word.isEmpty { out += known.contains(folded(word)) ? word : near(word, theirs, isRight) ?? word }
      word = ""
    }
    for one in text {
      if one.isLetter { word.append(one) } else {
        end()
        out.append(one)
      }
    }
    end()
    return out
  }
  private static func near(_ word: String, _ theirs: [String], _ isRight: (String) -> Bool) -> String? {
    guard isName(word) else { return nil }
    let said = sound(word)
    let alike = theirs.filter { sound($0) == said }, close = theirs.filter { isClose(word, $0) }
    // (the spelling’s asked about last, as it takes the longest)
    guard !alike.isEmpty || !close.isEmpty, !isRight(word.lowercased()) else { return nil }
    let may = (alike.isEmpty && !isRight(word) ? close : alike).filter { !isRight($0.lowercased()) }
    guard let first = may.first, may.allSatisfy({ folded($0) == folded(first) }) else { return nil }
    return first
  }
  private static func parts(_ names: [String]) -> [String] { names.flatMap { $0.split { !$0.isLetter }.map(String.init) } }
  private static func isName(_ word: String) -> Bool { word.count >= 3 && word.first?.isUppercase == true }
  private static func folded(_ word: String) -> String { word.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil) }

  /// Roughly how a name’s said: Catherine and Katherine are the same, and so are Stephen and Steven.
  static func sound(_ word: String) -> String {
    let all = Array(folded(word).replacingOccurrences(of: "ph", with: "f"))
    var out: [Character] = []
    for (n, one) in all.enumerated() {
      var its = one
      switch one {
      case "h" where n > 0: continue
      case "c": its = n + 1 < all.count && "eiy".contains(all[n + 1]) ? "s" : "k"
      case "q": its = "k"
      case "v": its = "f"
      case "y": its = "i"
      case "z": its = "s"
      default: break
      }
      if out.last != its { out.append(its) }
    }
    if out.count > 3, out.last == "e" { out.removeLast() }
    return String(out)
  }
  /// One letter out, or two in a long one, and they begin the same.
  private static func isClose(_ a: String, _ b: String) -> Bool {
    let a = Array(folded(a)), b = Array(folded(b)), most = b.count >= 7 ? 2 : 1
    guard a.count >= 4, a.first == b.first, abs(a.count - b.count) <= most else { return false }
    var row = Array(0...b.count)
    for (i, one) in a.enumerated() {
      var next = [i + 1]
      for (j, other) in b.enumerated() {
        let swapped = row[j] + (one == other ? 0 : 1)
        next.append(min(swapped, row[j + 1] + 1, next[j] + 1))
      }
      row = next
    }
    return row[b.count] <= most
  }

  static let getting = "Getting ready to hear you. Try again in a minute."
  /// They’ve finished, and there are no words. Where nothing had begun to write them down, it isn’t that they weren’t heard.
  static func nothing(hasBegun: Bool) -> String { hasBegun ? "Didn’t catch that. Hold it and say it again." : getting }
}

// MARK: - Looking

/// A place in a picture, 0 to 1 from its top left.
struct EyePoint: Equatable {
  var x: Double
  var y: Double
  init(_ x: Double, _ y: Double) {
    self.x = x
    self.y = y
  }
}

/// A line of words in a picture, 0 to 1 from its top left.
struct EyeLine: Equatable {
  let text: String
  let x: Double
  let y: Double
  let wide: Double
  let high: Double
  var right: Double { x + wide }
  var foot: Double { y + high }
  var middle: Double { y + high / 2 }
}

/// A table or a list in a picture, put into words as one, and where it is.
struct EyeBlock: Equatable {
  /// What’s in one place of a table, counted from its top left.
  struct Cell: Equatable {
    let row: Int
    let column: Int
    let text: String
  }

  let text: String
  let place: EyeLine

  init(_ text: String, x: Double, y: Double, wide: Double, high: Double) {
    self.text = text
    place = EyeLine(text: "", x: x, y: y, wide: wide, high: high)
  }

  /// A row to a line with a bar between its places, so that what’s in one is still known for whose it is. Nil if it’s no table: a box round some words is often taken for one.
  static func table(_ cells: [Cell]) -> String? {
    var rows: [Int: [Int: String]] = [:]
    for cell in cells {
      let text = flat(cell.text)
      if !text.isEmpty, cell.row >= 0, cell.column >= 0, cell.column < 40 { rows[cell.row, default: [:]][cell.column] = text }
    }
    guard rows.count > 1, rows.values.filter({ $0.count > 1 }).count > 1 else { return nil }
    let lines = rows.keys.sorted().map { at -> String in
      let row = rows[at] ?? [:]
      return (0...(row.keys.max() ?? 0)).map { row[$0] ?? "" }.joined(separator: " | ")
    }
    return lines.joined(separator: "\n")
  }

  /// One thing to a line, however many it was written over. A number or a letter is said, and any other mark is a dash.
  static func list(_ items: [(mark: String, text: String)]) -> String? {
    let lines = items.compactMap { item -> String? in
      let mark = flat(item.mark), text = flat(item.text)
      guard !text.isEmpty else { return nil }
      guard mark.contains(where: { $0.isLetter || $0.isNumber }) else { return "- " + String(text.drop(while: { "-–•*·◦▪ ".contains($0) })) }
      return text.hasPrefix(mark) ? text : mark + " " + text
    }
    return lines.count > 1 ? lines.joined(separator: "\n") : nil
  }

  static func flat(_ text: String) -> String { text.split(whereSeparator: \.isWhitespace).joined(separator: " ") }
}

/// Choosing a photo. One that’s chosen may be a while coming, and they can think better of it until it’s here.
struct EyePick {
  enum Next: Equatable { case takes, leaves, nothing }
  private var hasChosen = false
  private var hasLeft = false

  /// (a second press while the first’s being fetched is nothing)
  mutating func chose() -> Next {
    guard !hasChosen, !hasLeft else { return .nothing }
    hasChosen = true
    return .takes
  }
  /// Cancel, or the page pulled down.
  mutating func left() -> Next {
    guard !hasLeft else { return .nothing }
    hasLeft = true
    return .leaves
  }
}

enum EyeSums {
  /// The longest side of what’s kept.
  static let longest = 1600
  /// As much as the page is given to read.
  static let mostWords = 6000

  static func fit(_ wide: Int, _ high: Int, most: Int = longest) -> (wide: Int, high: Int) {
    let long = max(wide, high)
    guard long > most, long > 0 else { return (wide, high) }
    let by = Double(most) / Double(long)
    return (max(1, Int((Double(wide) * by).rounded())), max(1, Int((Double(high) * by).rounded())))
  }

  /// What of a photo was on the screen, which it filled: x, y, wide and high in the photo’s own points.
  static func seen(_ wide: Double, _ high: Double, on screen: (wide: Double, high: Double)) -> (x: Double, y: Double, wide: Double, high: Double) {
    guard wide > 0, high > 0, screen.wide > 0, screen.high > 0 else { return (0, 0, wide, high) }
    // (held on its side, the photo is too)
    let isAcross = wide > high, shape = isAcross ? screen.high / screen.wide : screen.wide / screen.high
    if wide / high > shape {
      let w = high * shape
      return ((wide - w) / 2, 0, w, high)
    }
    let h = wide / shape
    return (0, (high - h) / 2, wide, h)
  }

  /// Four corners, round from the top left. Nil if they aren’t the corners of anything.
  static func round(_ points: [EyePoint]) -> [EyePoint]? {
    guard points.count == 4 else { return nil }
    let cx = points.reduce(0) { $0 + $1.x } / 4, cy = points.reduce(0) { $0 + $1.y } / 4
    let turned = points.sorted { atan2($0.y - cy, $0.x - cx) < atan2($1.y - cy, $1.x - cx) }
    guard let first = turned.indices.min(by: { turned[$0].x + turned[$0].y < turned[$1].x + turned[$1].y }) else { return nil }
    let out = (0..<4).map { turned[(first + $0) % 4] }
    // (each corner turns the same way, or two of them have crossed)
    for n in 0..<4 {
      let a = out[n], b = out[(n + 1) % 4], c = out[(n + 2) % 4]
      if (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 0 { return nil }
    }
    return out
  }

  static func area(_ p: [EyePoint]) -> Double {
    guard p.count > 2 else { return 0 }
    var sum = 0.0
    for n in p.indices {
      let a = p[n], b = p[(n + 1) % p.count]
      sum += a.x * b.y - b.x * a.y
    }
    return abs(sum) / 2
  }

  /// Whether that’s a page in a picture: big enough to be what they meant, and not just the picture’s own edge.
  static func isPage(_ corners: [EyePoint], sure: Double) -> Bool {
    let much = area(corners)
    return sure >= 0.7 && much >= 0.1 && much <= 0.96
  }

  /// The corners part of the way from where they were, so that a hand’s tremble isn’t seen. A long way off is another page.
  static func towards(_ was: [EyePoint]?, _ now: [EyePoint], by: Double = 0.45) -> [EyePoint] {
    guard let was, was.count == now.count, !zip(was, now).contains(where: { hypot($0.x - $1.x, $0.y - $1.y) > 0.2 }) else { return now }
    return zip(was, now).map { EyePoint($0.x + ($1.x - $0.x) * by, $0.y + ($1.y - $0.y) * by) }
  }

  // MARK: The order it’s read in

  /// The words as somebody would read them: down a column and then the next, but across a row of a list of prices. A gap down the page is an empty line.
  static func words(_ lines: [EyeLine]) -> String {
    let there = lines.filter { !$0.text.trimmingCharacters(in: .whitespaces).isEmpty && $0.high > 0 }
    let all = parts(there, deep: 0).map(rows).filter { !$0.isEmpty }.joined(separator: "\n\n")
    guard all.count > mostWords else { return all }
    return String(all.prefix(mostWords))
  }

  /// The same, with its tables and lists each kept together, and then what any square code on it says, which is only ever shown. One that has something
  /// beside it, or that hasn’t got most of the words that are in its place, is read as lines like the rest.
  static func words(_ lines: [EyeLine], blocks: [EyeBlock], codes: [String]) -> String {
    var left = lines
    var out: [String] = []
    var foot = 0.0
    for block in blocks.sorted(by: { $0.place.y < $1.place.y }) {
      let its = block.place
      // (one that’s in another is a part of that)
      guard its.middle >= foot else { continue }
      func isLevel(_ line: EyeLine) -> Bool { line.middle > its.y && line.middle < its.foot }
      func isIn(_ line: EyeLine) -> Bool { isLevel(line) && line.x + line.wide / 2 > its.x && line.x + line.wide / 2 < its.right }
      let inside = left.filter(isIn), beside = left.filter { isLevel($0) && !isIn($0) }
      let much = inside.map { letters($0.text) }.reduce(0, +)
      guard beside.isEmpty, letters(block.text) * 10 >= much * 8 else { continue }
      out.append(words(left.filter { $0.middle <= its.y }))
      out.append(block.text)
      left = left.filter { $0.middle >= its.foot }
      foot = its.foot
    }
    out.append(words(left))
    var said: [String] = []
    for code in codes.map(EyeBlock.flat) where !code.isEmpty && code.count <= 500 && !said.contains(code) { said.append(code) }
    let tail = said.prefix(4).map { "Code: " + $0 }.joined(separator: "\n"), all = out.filter { !$0.isEmpty }.joined(separator: "\n\n")
    let read = String(all.prefix(mostWords - (tail.isEmpty ? 0 : tail.count + 2)))
    return [read, tail].filter { !$0.isEmpty }.joined(separator: "\n\n")
  }
  private static func letters(_ text: String) -> Int { text.reduce(0) { $0 + ($1.isLetter || $1.isNumber ? 1 : 0) } }

  private static func parts(_ lines: [EyeLine], deep: Int) -> [[EyeLine]] {
    guard lines.count > 1, deep < 12 else { return lines.isEmpty ? [] : [lines] }
    if let (left, right) = columns(lines) { return parts(left, deep: deep + 1) + parts(right, deep: deep + 1) }
    if let (top, rest) = gap(lines) { return parts(top, deep: deep + 1) + parts(rest, deep: deep + 1) }
    return [lines]
  }

  /// Two columns of writing with nothing across the space between them. A column of prices beside what they’re for is rows, so both must be sentences wide.
  private static func columns(_ lines: [EyeLine]) -> ([EyeLine], [EyeLine])? {
    let across = lines.sorted { $0.x < $1.x }
    let begins = across[0].x, ends = lines.map(\.right).max() ?? 1, whole = ends - begins
    guard lines.count >= 6, whole > 0 else { return nil }
    var reach = across[0].right
    for n in across.indices.dropFirst() {
      let next = across[n]
      if next.x - reach > 0.015 {
        let left = Array(across[..<n]), right = Array(across[n...])
        let isWide = [(left, reach - begins), (right, ends - next.x)].allSatisfy { side, wide in
          side.count >= 3 && wide >= whole * 0.28 && side.reduce(0) { $0 + $1.text.count } / side.count >= 16
        }
        if isWide { return (left, right) }
      }
      reach = max(reach, next.right)
    }
    return nil
  }

  /// The widest gap down the page, if there’s one that’s more than between two lines.
  private static func gap(_ lines: [EyeLine]) -> ([EyeLine], [EyeLine])? {
    let down = lines.sorted { $0.y < $1.y }
    let heights = lines.map(\.high).sorted(), usual = heights[heights.count / 2]
    var reach = down[0].foot
    var best: (gap: Double, at: Int)?
    for n in down.indices.dropFirst() {
      let space = down[n].y - reach
      if space > usual * 0.9, space > (best?.gap ?? 0) { best = (space, n) }
      reach = max(reach, down[n].foot)
    }
    guard let best else { return nil }
    return (Array(down[..<best.at]), Array(down[best.at...]))
  }

  private static func rows(_ lines: [EyeLine]) -> String {
    var out: [[EyeLine]] = []
    for line in lines.sorted(by: { $0.middle < $1.middle }) {
      if let last = out.last?.first, abs(line.middle - last.middle) < min(line.high, last.high) * 0.6 { out[out.count - 1].append(line) } else { out.append([line]) }
    }
    return out.map { row in row.sorted { $0.x < $1.x }.map { $0.text.trimmingCharacters(in: .whitespaces) }.joined(separator: "  ") }.joined(separator: "\n")
  }
}
