import Foundation

/// A page as it was last drawn, to open on while the web page gets ready: Today, and whichever others the web page gives.
struct KeptPage: Codable, Equatable {
  var account: String
  var at: Date
  var paper: Data
  /// When it stops being true, as the page said. Today says none, and goes by when it was drawn.
  var till: Date?

  /// Yesterday’s isn’t today, and one from this morning says too little by the evening. Nor is it anybody else’s to see.
  func isGood(for account: String?, now: Date, calendar: Calendar = .current) -> Bool {
    guard let account, account == self.account else { return false }
    guard let till else { return Self.isFresh(at, now: now, calendar: calendar) }
    return now.timeIntervalSince(at) > -60 && now < till && Self.takes(till, now: at)
  }
  /// The same of a Today that was said at `at`, whoever’s it is.
  static func isFresh(_ at: Date, now: Date, calendar: Calendar = .current) -> Bool {
    let old = now.timeIntervalSince(at)
    return old > -60 && old < 12 * 3600 && calendar.isDate(at, inSameDayAs: now)
  }

  /// No page is good for longer than the rest of its day and a little of the next, whatever it says.
  static let longest: TimeInterval = 36 * 3600
  static func takes(_ till: Date, now: Date) -> Bool { till > now && till.timeIntervalSince(now) <= longest }

  /// More than there’ll ever be. The oldest goes first.
  static let most = 12
  static let today = "today.json"
  /// The file a page is in. (No path has a comma in it, so no two are ever the same, and none is anywhere but in its folder)
  static func file(_ path: String) -> String? {
    if path == "/" { return today }
    guard path.count <= 120, NativePaths.isMade(path) else { return nil }
    return path.replacingOccurrences(of: "/", with: ",") + ".json"
  }

  /// Whether one that’s been read may be shown. `whose`: the papers the app has now. What the page has said since is never written over, and once
  /// it’s said that nobody’s here, or that somebody else is, nothing of theirs is.
  static func opens(_ account: String, whose: String?, hasSpoken: Bool, isSaid: Bool) -> Bool {
    !isSaid && (whose == account || whose == nil && !hasSpoken)
  }
}

extension Paper {
  /// There’s nothing on it but what the page is called: what’s written over one that was kept and may not be any more.
  var isBlank: Bool { parts.isEmpty && !isShort && says == nil && scene == nil && acts == nil && hello == nil && hero == nil }
}

/// Where they were as they left, to open there if they’re soon back. Paths alone: what was typed or given after one may be anything, so it’s never here.
struct KeptPlace: Codable, Equatable {
  var account: String
  var at: Date
  /// The last is where they were, and the ones before it are where back goes.
  var paths: [String]

  static let most = 6
  static let long: TimeInterval = 15 * 60
  static let file = "place.json"

  /// Nil where there’s nowhere to come back to: they were on Today, or somewhere that’s only ever gone to on purpose.
  init?(account: String, at: Date, paths: [String]) {
    guard let last = paths.last, last != "/", Self.opens(last) else { return nil }
    self.account = account
    self.at = at
    self.paths = Array(paths.filter(Self.opens).suffix(Self.most))
  }

  func isGood(for account: String?, now: Date) -> Bool {
    guard let account, account == self.account, let last = paths.last, last != "/", paths.allSatisfy(Self.opens) else { return false }
    return Self.isSoon(at, now: now)
  }
  static func isSoon(_ at: Date, now: Date) -> Bool {
    let old = now.timeIntervalSince(at)
    return old > -60 && old <= long
  }

  /// What’s being done there wouldn’t be there any more, or it says nothing without what was asked of it.
  private static let never: Set<String> = [NativePaths.record, "/welcome", "/mail/new", "/fitness/routes/new", "/settings/recovery", "/settings/key", "/settings/delete", "/settings/bring", "/money/company", "/people/ask",
    "/fitness/workouts/new", "/fitness/plan/new", "/fitness/season/what-if"]
  /// What they’re asked once, and answer: a plan or a vote that waits for a yes, a job to set up, what it left for them, something to remember, and letting an assistant see more.
  private static let asked = ["plan", "job", "left", "like", "more"]
  static func opens(_ path: String) -> Bool {
    NativePaths.isMade(path) && path != "/astra" && !path.hasPrefix("/astra/") && !never.contains(path) && !asked.contains { path == "/ask/\($0)" || path.hasPrefix("/ask/\($0)/") }
  }
}
