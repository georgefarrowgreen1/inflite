import Foundation

/// Where each address the page asks for goes. Nothing here touches the web view, so all of it is tested without one.
enum WebRules {
  enum Frame { case main, inside, newWindow }

  enum Way: Equatable {
    case load
    /// A new window for our own site: the app has only the one.
    case loadHere
    /// Kept in a temporary folder, and shown over the page.
    case save
    /// In Safari, or the app it’s for.
    case outside
    /// It’s the older InFlite’s, which has no page here and no way back from it: they’re asked, and it’s opened in Safari.
    case older
    case refuse
  }

  static func `where`(_ url: URL?, frame: Frame, download: Bool = false, tapped: Bool = false, site: String = Settings.host) -> Way {
    guard let url, let scheme = url.scheme?.lowercased() else { return .refuse }
    let ours = isOurs(url, site)
    // (before the rest: a file of our own is at our own address too)
    if download, ours || scheme == "blob" || scheme == "data" { return .save }
    if ours, frame != .inside, AppLink.isOlder(url.path(percentEncoded: true)) { return .older }
    switch frame {
    case .main:
      if ours { return isFile(url) ? .save : .load }
    case .inside:
      if scheme == "https" || scheme == "blob" { return .load }
      if ["about:blank", "about:srcdoc"].contains(url.absoluteString.lowercased()) { return .load }
    case .newWindow:
      if ours { return isFile(url) ? .save : .loadHere }
    }
    if frame != .inside, url.host?.isEmpty == false {
      if scheme == "https" { return .outside }
      // (older emails and notes are full of these. The app never loads one itself)
      if scheme == "http", tapped { return .outside }
    }
    if tapped, ["mailto", "tel", "sms", "maps"].contains(scheme) { return .outside }
    return .refuse
  }

  /// Whether they’re told that one was refused: they’d just pressed something, so nothing happening would look broken. `since`: how long ago that was. What a
  /// page does by itself, or in a frame, isn’t anything they asked for, and what it made itself is no use copied.
  static func tells(_ url: URL?, frame: Frame, tapped: Bool, since: TimeInterval) -> Bool {
    // (as long as a browser takes a page to be answering a press. A busy iPhone can be more than a second over it, and then nothing was said at all)
    guard frame != .inside, tapped || since >= 0 && since < 5, let scheme = url?.scheme?.lowercased() else { return false }
    return !["about", "blob", "data", "javascript"].contains(scheme)
  }

  /// Files and what the service answers are at /v2/. None of it is a page, so in the page’s place it would fill the screen
  /// with no way back. Only the return from another service leads to one.
  static func isFile(_ url: URL) -> Bool {
    url.path.hasPrefix("/v2/") && url.path.range(of: "^/v2/connections/[a-z0-9-]{1,60}/back$", options: .regularExpression) == nil
  }

  /// Our own site at its usual port, with no name or password written into the address.
  static func isOurs(_ url: URL, _ site: String = Settings.host) -> Bool {
    url.scheme?.lowercased() == "https" && url.host?.lowercased() == site && (url.port == nil || url.port == 443) && url.user == nil
      && url.password == nil
  }

  /// What an answer that arrived is for.
  enum Answer: Equatable { case show, save, stop, trouble }

  /// - Parameter attached: the answer says it’s a file to keep, not a page.
  static func answer(_ url: URL?, main: Bool, status: Int, shows: Bool, attached: Bool, site: String = Settings.host) -> Answer {
    let ours = url.map { isOurs($0, site) || $0.scheme?.lowercased() == "blob" } ?? false
    if main, ours, status >= 500 { return .trouble }
    if !shows || (main && attached) { return ours && status < 400 ? .save : .stop }
    return .show
  }

  /// The same file, asked for again. (What the page made itself has an address of its own each time, and one written out whole says nothing of which it is)
  static func isSameFile(_ one: URL?, _ other: URL?) -> Bool {
    guard let one, let other, ["http", "https"].contains(one.scheme?.lowercased() ?? "") else { return false }
    return one == other
  }

  /// A name that’s safe to save a file under, whatever the page called it.
  static func fileName(_ suggested: String) -> String {
    // (the last few would show a name back to front, and hide what kind of file it is)
    let hidden = CharacterSet.controlCharacters.union(CharacterSet(charactersIn: "/\\:\u{200E}\u{200F}\u{202A}\u{202B}\u{202C}\u{202D}\u{202E}\u{2066}\u{2067}\u{2068}\u{2069}"))
    var plain = String.UnicodeScalarView()
    for one in suggested.unicodeScalars where !hidden.contains(one) { plain.append(one) }
    var name = String(plain).trimmingCharacters(in: .whitespaces)
    while name.hasPrefix(".") { name.removeFirst() }
    if name.isEmpty { return "File" }
    guard name.utf8.count > 200 else { return name }
    let ending = (name as NSString).pathExtension
    let kept = ending.isEmpty || ending.utf8.count > 20 ? "" : ".\(ending)"
    var short = String(name.dropLast(kept.count))
    while short.utf8.count + kept.utf8.count > 200 { short.removeLast() }
    return short + kept
  }
}

/// What’s been pressed that the page hasn’t heard: it isn’t there yet, or it ended just as it was being told. It’s all told in the order it was pressed.
struct Untold {
  struct One {
    let what: FromApp
    /// It can’t be undone, or they were asked first: it’s never done by itself later on.
    var careful = false
    var at = Date()
    /// The page was being told when it ended, so it may have been a while ago by the time there’s another.
    fileprivate(set) var isBack = false
    /// The same, to be told a second time, and never a third: it may be what ends the page.
    var again: One {
      var one = self
      one.isBack = true
      return one
    }
  }
  /// What becomes of one the page was being told when it ended.
  enum End { case again, say, drop }

  static let most = 60
  static let long: TimeInterval = 60
  private(set) var all: [One] = []
  var isEmpty: Bool { all.isEmpty }

  /// The newest.
  // (typing says the whole of it each time, and mustn’t push out what was pressed before it)
  mutating func wait(_ one: One) {
    if all.count >= Self.most { all.removeFirst() }
    all.append(one)
  }
  /// One that was told and not heard: it was pressed before any of those that only wait.
  mutating func back(_ one: One) {
    all.insert(one.again, at: all.firstIndex { !$0.isBack } ?? all.endIndex)
  }
  /// The page is there: all of them, and whether any was let go because it was pressed too long ago.
  mutating func taken(now: Date = Date()) -> (tell: [One], isLate: Bool) {
    let tell = all.filter { !($0.isBack && Self.isLate($0, now)) }, isLate = tell.count < all.count
    all = []
    return (tell, isLate)
  }
  /// Whether there were any.
  @discardableResult mutating func drop(_ which: (FromApp) -> Bool) -> Bool {
    let had = all.count
    all.removeAll { which($0.what) }
    return all.count < had
  }

  private static func isLate(_ one: One, _ now: Date) -> Bool { now.timeIntervalSince(one.at) >= long }
  static func end(of one: One, now: Date = Date()) -> End {
    let isOver = one.isBack || isLate(one, now)
    switch one.what {
    case .go, .back, .asked: return isOver ? .say : .again
    case .press(let path, let id, _):
      // (what’s open over a page goes with the page, and so does what could be undone)
      if path == NativePaths.over { return id == "close" ? .drop : .say }
      // (a step of signing in is another one by the time there’s a page again: what was typed there isn’t kept to be told to that, and nothing’s said yes to there by itself. The first page’s own have no colon)
      if path == NativePaths.wayIn, id.contains(":") { return id.hasPrefix("type:") ? .drop : .say }
      return one.careful || id.hasPrefix("said:") || isOver ? .say : .again
    // (the rest is how something is, and it’s told again as that changes)
    default: return .drop
    }
  }
}
