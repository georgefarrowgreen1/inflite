import Foundation

/// A letter on its way into its frame (Parts/LetterFrame.swift): which loads are the app’s own, which answer to “how tall is it?” is still waited for, and what to do about one that hasn’t come. Nothing that’s asked once and lost may leave
/// it empty for good.
struct LetterComing: Equatable {
  /// Put in the frame and not begun yet: the only thing it ever goes to. One that’s put in on top of another may begin after it or in place of it, so they’re counted, and what’s left over goes only as the last of them ends.
  private(set) var ours = 0
  /// Which time this is: what’s in the frame says it back.
  private(set) var turn = 0
  private var puts = 0
  private(set) var falls = 0
  /// All of the last one that was put in has come.
  private(set) var isDone = false
  /// How tall it is is known, so it’s what’s shown.
  private(set) var isIn = false
  private var asks = 0
  /// The last question that was answered, or that was put to what was there before.
  private var answered = 0
  /// The question that’s waiting for its answer, and whether it’s out of date by now.
  private var out: Int?
  private var isOld = false
  private var silences = 0

  /// As often as it’s put in by itself. After that it’s for them to say.
  static let most = 3
  /// How long after each look the next one is, in seconds, until it’s in. By then there’s long been something to press.
  static let looks: [Double] = [0.2, 0.3, 0.5, 1, 1.5, 2, 2, 2, 2.5, 4, 4, 5, 5]
  /// How long an answer’s waited for. One asked of a page that was just giving way to the next may never have any.
  static let patience = 1.5

  // MARK: The load

  mutating func put() {
    ours += 1
    turn += 1
    puts += 1
    isDone = false
    isIn = false
    out = nil
    isOld = false
    silences = 0
    answered = asks
  }
  /// Somebody’s asked again, or it’s another letter.
  mutating func anew() {
    puts = 0
    falls = 0
  }
  var isOurs: Bool { ours > 0 }
  mutating func begins() { ours = max(0, ours - 1) }
  /// It’s all here, or it won’t be. Any but the last put in says nothing of the one that’s wanted: its word may have been on its way as the next was put in.
  mutating func ended(isLast: Bool, isHere: Bool) {
    guard isLast else { return }
    ours = 0
    isDone = isHere
  }
  /// WebKit’s own part of it was stopped. Whether it’s to be put in again.
  mutating func fell() -> Bool {
    falls += 1
    isDone = false
    isIn = false
    out = nil
    isOld = false
    return falls <= LetterRules.falls
  }

  enum Look: Equatable { case rest, ask, put, lost }
  /// What to do about it now: nothing once it’s in, ask how tall it is while it comes, and put it in again where nothing’s coming any more.
  func look(isLoading: Bool) -> Look {
    if isIn { return .rest }
    if isLoading || isDone { return .ask }
    return puts < Self.most ? .put : .lost
  }

  // MARK: How tall it is

  /// The number of a new question, or nil where there’s one out: that one’s asked again once it’s answered.
  mutating func ask() -> Int? {
    if out != nil {
      isOld = true
      return nil
    }
    asks += 1
    out = asks
    return asks
  }
  /// Whether it’s news: not what was there before it was last put in, nor older than what’s been heard since. One that came late is as good as any.
  mutating func answers(_ ask: Int) -> Bool {
    guard ask > answered else { return false }
    answered = ask
    if out == ask { out = nil }
    silences = 0
    return true
  }
  /// It’s been long enough. Whether to ask again: a page that never answers isn’t asked for ever.
  mutating func isSilent(_ ask: Int) -> Bool {
    guard out == ask else { return false }
    out = nil
    isOld = false
    silences += 1
    return silences < 5
  }
  /// It changed while that was being asked.
  mutating func isStale() -> Bool {
    guard isOld, out == nil else { return false }
    isOld = false
    return true
  }
  mutating func isHere() { isIn = true }
  /// What’s said where nothing’s answered: WebKit’s own word for how far down it goes, and only once it’s all there.
  func falls(back own: Double) -> Double? { isDone && own > 0 ? own : nil }
}

extension LetterRules {
  /// Asked of the page in the frame: how tall the letter is, or less than nothing where what’s there isn’t it yet. `turn` is which time it was put in, as one from before may be there still.
  static let asks = "const b=document.body;return b&&b.id==='ifl-letter'&&b.dataset.turn===turn&&document.readyState!=='loading'?b.getBoundingClientRect().height:-1"

  /// The least room that’s kept, and what is while nothing’s known of it.
  static let least = 60.0, usual = 200.0
  /// The room that’s kept for one that isn’t here yet, near enough as tall as it’ll be, so that what’s under it moves as little as it can when it comes. Past the foot of a phone there’s nothing to move.
  static func room(_ body: String, size: Double, wide: Double) -> Double {
    var lines = 0.0, parts = 0.0, more = 0.0, here = 0.0, shut = 0
    let line = max(12, size) * 1.5, across = max(8, wide / (max(12, size) * 0.5))
    var quiet: String?
    func end(_ gap: Double) {
      if here > 0 {
        lines += (here / across).rounded(.up)
        parts += gap
      }
      here = 0
    }
    var at = body.utf8.startIndex
    let all = body.utf8, last = all.index(at, offsetBy: 60_000, limitedBy: all.endIndex) ?? all.endIndex
    while at < last {
      let byte = all[at]
      if byte == UInt8(ascii: "<") {
        var name = "", to = all.index(after: at), named = false
        while to < last, all[to] != UInt8(ascii: ">") {
          let c = all[to]
          if !named {
            if c == UInt8(ascii: " ") || c == UInt8(ascii: "\n") { named = true } else { name.unicodeScalars.append(Unicode.Scalar(c)) }
          }
          to = all.index(after: to)
        }
        at = to < last ? all.index(after: to) : last
        name = name.lowercased()
        if let its = quiet {
          if name == "/\(its)" { quiet = nil }
          continue
        }
        switch name {
        case "style", "script", "title", "head": quiet = name
        // (folded: only the line that opens it is there)
        case "details":
          end(0.5)
          if shut == 0 { more += 44 }
          shut += 1
        case "/details": shut = max(0, shut - 1)
        case "br", "br/": end(0)
        case "h1", "/h1", "h2", "/h2", "h3", "/h3": end(1.2)
        case "p", "/p", "div", "/div", "/tr", "/li", "li", "ul", "ol", "hr", "blockquote", "/blockquote", "table", "/table": end(0.6)
        default: break
        }
        continue
      }
      if quiet == nil, shut == 0 {
        if byte == UInt8(ascii: "&") {
          var to = all.index(after: at), n = 0
          while to < last, n < 9, all[to] != UInt8(ascii: ";") { to = all.index(after: to); n += 1 }
          if to < last, n < 9 { at = to }
          here += 1
        } else if byte > 0x20, byte & 0xC0 != 0x80 { here += 1 } else if byte <= 0x20, here > 0 { here += 0.5 }
      }
      at = all.index(after: at)
    }
    end(0.6)
    return min(600, max(least, (lines * line + parts * line * 0.6 + more).rounded(.up)))
  }
}
