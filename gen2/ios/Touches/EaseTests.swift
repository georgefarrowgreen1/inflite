import XCTest

/// Whether every page can be read, pressed and heard, by Apple’s own audit and a little of ours. It’s long, so it has a Mac to itself (Send/look.sh, `ease`), and the
/// other touches leave it out. A new page in Fixtures/papers is looked at with nothing said of it here.
@MainActor final class EaseTests: XCTestCase {
  /// One of each way a page is laid out. Send/look.sh makes the words the largest there are first.
  private static let large = [
    "today", "week", "month", "plan", "people", "person", "chat", "chat-answer", "chat-held", "mail", "letter", "library-front", "note", "trip", "file", "money", "held", "settings", "weather", "fitness-front", "season", "heart",
    "route", "activity", "workout", "race", "ride-on", "inside-on", "inside-paused", "mind-day", "talk-1", "talk-4", "talk-9", "read-add", "sign-in", "way-recover", "way-key-wrong", "way-phone", "way-privacy", "way-long",
    "fits", "fits@ready", "fits@week", "fits@shape", "fits@power", "fits@race", "fits@ride",
    "shelf", "shelf@mail", "shelf@money", "shelf@files", "shelf@notes", "shelf@lists", "shelf@trips",
    "deep-training", "kit-ribbon", "one-days", "rows-folder",
    "shelf-purse@money", "shelf-purse@money+sort:food", "shelf-purse@money+try", "shelf-purse@money+year", "shelf-purse@files",
  ]
  /// Pages inside a page, each looked at as one of its own: Fitness’s seven and Library’s, which open at All. The paper, and then where in it. And those that are laid out in another way with
  /// something not known. After a plus is what’s been gone into there (`-IFShow`).
  private static let within = [
    "fits@ready", "fits@week", "fits@shape", "fits@power", "fits@race", "fits@ride", "fits-noheart@ready", "fits-nopower@power", "fits-noplan@shape", "fits-noplan@race", "fits-half@week",
    "shelf@mail", "shelf@money", "shelf@files", "shelf@notes", "shelf@lists", "shelf@trips", "shelf-quiet@mail", "shelf-first@files", "shelf-first@trips", "shelf-hidden@money", "shelf-locked@money", "shelf-locked@mail", "shelf-sealed@notes", "shelf-done@lists", "shelf-away@trips", "shelf-half@mail", "shelf-half@trips", "shelf-few@files", "shelf-few@trips",
    "shelf-kept@files", "shelf-kept@notes", "shelf-kept@lists",
    "shelf-purse@money", "shelf-purse@money+sort:food", "shelf-purse@money+try", "shelf-purse@money+year", "shelf-purse@files", "shelf-purse-plain@money", "shelf-purse-behind@money", "shelf-purse-over@money", "shelf-purse-loose@money", "shelf-purse-year@money+year",
  ]
  private static let types: [(String, XCUIAccessibilityAuditType)] = [
    ("dynamicType", .dynamicType), ("elementDetection", .elementDetection), ("hitRegion", .hitRegion), ("description", .sufficientElementDescription), ("clipped", .textClipped), ("trait", .trait),
  ]
  private let bundle = Bundle(for: EaseTests.self)

  func testTheListIsRight() throws {
    let list = try list(), names = try names()
    XCTAssertEqual(list.wrong, [], "each is `paper type words # reason`")
    XCTAssertEqual(list.strangers(names + Self.within), [], "there’s no such page")
    XCTAssertEqual(Set((Self.large + Self.within).map { Self.paper($0) }).subtracting(names), [], "there’s no such page")
    XCTAssertEqual(Self.within.filter { Self.place($0) == nil }, [], "it doesn’t say where")
  }
  func testWhatsWrittenIsReadBack() {
    let kept = EaseKept(EaseKept.text("today", [EaseFound("today", "clipped", "Tea at\nfour"), EaseFound("today", "unnamed", "a button at 1, 2, 3 by 4")]) + EaseKept.text("week", []))
    XCTAssertEqual(kept.seen, ["today", "week"])
    XCTAssertEqual(kept.found, [EaseFound("today", "clipped", "Tea at four"), EaseFound("today", "unnamed", "a button at 1, 2, 3 by 4")])
  }
  func testWhatsKnownIsKnownWhereItsSaid() {
    let list = EaseList("# why\n\ntoday clipped Lunch with # it’s short by hand\n* dynamicType * # charts\n*:large trait * # why\nweek clipped Tea\nmonth clipped Tea # \n")
    XCTAssertEqual(list.wrong, ["week clipped Tea", "month clipped Tea #"])
    XCTAssertFalse(list.isOnlyTold)
    let lunch = EaseFound("today", "clipped", "Lunch with\nPriya"), tea = EaseFound("today", "clipped", "Tea"), large = EaseFound("today:large", "trait", "Tea"), other = EaseFound("today", "trait", "Tea")
    XCTAssertEqual(list.fresh([lunch, tea, large, other]), [tea, other])
    XCTAssertEqual(list.stale([lunch], seen: ["today", "week"]).map(\.type), ["dynamicType"])
    XCTAssertEqual(list.stale([], seen: ["today:large"]).map(\.type), ["trait"])
    XCTAssertEqual(list.strangers(["week"]).map(\.paper), ["today"])
    let whole = EaseList("today clipped =You # a pin\n"), you = EaseFound("today", "clipped", "You"), more = EaseFound("today", "clipped", "You’re on time")
    XCTAssertEqual(whole.fresh([you, more]), [more])
    XCTAssertEqual(whole.stale([more], seen: ["today"]).map(\.words), ["=You"])
  }
  // (a fifth of them at a time, each written down as it’s seen: a Mac that can’t shut the app stops a test there and then, and what it had found would go with it)
  func testEveryPage1() throws { try look(fifth(0), isLarge: false) }
  func testEveryPage2() throws { try look(fifth(1), isLarge: false) }
  func testEveryPage3() throws { try look(fifth(2), isLarge: false) }
  func testEveryPage4() throws { try look(fifth(3), isLarge: false) }
  func testEveryPage5() throws { try look(fifth(4), isLarge: false) }
  func testInTheLargestWords() throws { try look(Self.large, isLarge: true) }
  /// Once they’ve all been looked at: what’s not known, and what’s known and isn’t so any more.
  func testNothingNew() throws {
    let list = try list(), all = try names() + Self.within
    for (name, pages) in [("ordinary", all), ("large", Self.large.map { "\($0):large" })] {
      let its = EaseKept(try kept(name)), fresh = list.fresh(its.found), stale = list.stale(its.found, seen: its.seen)
      tell(fresh.map { "EASE \($0.line)" } + stale.map { "EASE no longer so: \($0.paper) \($0.type) \($0.words)" } + ["EASE looked at \(its.seen.count) of \(pages.count)"], as: name)
      XCTAssertEqual(Set(pages).subtracting(its.seen), [], "they couldn’t be looked at")
      guard !list.isOnlyTold else { continue }
      for one in fresh { XCTFail(one.line) }
      for one in stale { XCTFail("take it off the list, as it isn’t so any more: \(one.paper) \(one.type) \(one.words)") }
    }
  }

  // MARK: -

  private func names() throws -> [String] {
    let all = (bundle.urls(forResourcesWithExtension: "json", subdirectory: nil) ?? []).map { $0.deletingPathExtension().lastPathComponent }.filter { $0.hasPrefix("paper-") }
    XCTAssertGreaterThan(all.count, 100, "the pages aren’t here")
    return all.map { String($0.dropFirst(6)) }.sorted()
  }
  private func list() throws -> EaseList { EaseList(try String(contentsOf: XCTUnwrap(bundle.url(forResource: "ease-known", withExtension: "txt")), encoding: .utf8)) }
  /// `fits@ready`: the paper it’s in, and which of its pages. `shelf-purse@money+try`: and what’s been gone into on that.
  private static func paper(_ name: String) -> String { String(name.prefix { $0 != "@" }) }
  private static func place(_ name: String) -> String? { name.firstIndex(of: "@").map { String(name[name.index(after: $0)...].prefix { $0 != "+" }) } }
  private static func shown(_ name: String) -> String? { name.firstIndex(of: "+").map { String(name[name.index(after: $0)...]) } }
  private func fifth(_ n: Int) throws -> [String] { try (names() + Self.within).enumerated().filter { $0.offset % 5 == n }.map(\.element) }

  private func look(_ names: [String], isLarge: Bool) throws {
    continueAfterFailure = true
    let kind = isLarge ? "large" : "ordinary", seen = Set(EaseKept((try? kept(kind)) ?? "").seen)
    // (gone on with, those that were seen before it stopped aren’t looked at again)
    for name in names where !seen.contains(isLarge ? "\(name):large" : name) {
      let app = XCUIApplication(), page = isLarge ? "\(name):large" : name
      let place = Self.place(name)
      app.launchArguments = ["-IFGallery", Self.paper(name)] + (place.map { ["-IFOpen", $0] } ?? []) + (Self.shown(name).map { ["-IFShow", $0] } ?? [])
      app.launch()
      guard app.staticTexts.firstMatch.waitForExistence(timeout: 30) else { continue }
      // (its button in the bar says it’s the one that’s open, and begins with its name)
      if let place, !opened(app, place) { continue }
      // (what comes in as a page is first seen has come)
      RunLoop.current.run(until: Date().addingTimeInterval(1.5))
      do {
        let found = try audit(app, page) + ours(app, page)
        try write(EaseKept.text(page, found), to: kind)
      } catch { print("EASE \(page) couldn’t be looked at: \(error)") }
    }
  }

  private func opened(_ app: XCUIApplication, _ place: String) -> Bool {
    let named = app.buttons.matching(NSPredicate(format: "label BEGINSWITH[c] %@", place))
    for _ in 0..<30 {
      if named.allElementsBoundByIndex.contains(where: { $0.isSelected }) { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.5))
    }
    return false
  }

  private func audit(_ app: XCUIApplication, _ page: String) throws -> [EaseFound] {
    var found: [EaseFound] = []
    let all = Self.types.reduce(into: XCUIAccessibilityAuditType()) { $0.formUnion($1.1) }
    try app.performAccessibilityAudit(for: all) { issue in
      let its = issue.element.flatMap { $0.exists ? $0 : nil }
      // (what a test reads of what was pressed is never on anybody’s phone)
      if its?.identifier == "heard" { return true }
      let type = Self.types.first { $0.1 == issue.auditType }?.0 ?? "other", label = (its?.label ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      // (one with nothing to call it by is told by where it is; and where Apple can’t even say which it is, by all that it does say)
      let place = its.map { ", kind \($0.elementType.rawValue) at \(Self.place($0.frame))" } ?? ". \(issue.detailedDescription)"
      found.append(EaseFound(page, type, label.isEmpty ? issue.compactDescription + place : label))
      return true
    }
    return found
  }
  private static func place(_ at: CGRect) -> String { at.isNull || at.isInfinite ? "nowhere" : "\(Int(at.minX)), \(Int(at.minY)), \(Int(at.width)) by \(Int(at.height))" }
  /// What Apple’s doesn’t look for: a button that says nothing, and words or buttons wider than the phone.
  private func ours(_ app: XCUIApplication, _ page: String) throws -> [EaseFound] {
    let all = try app.snapshot(), wide = all.frame.width + 1
    var found: [EaseFound] = []
    // (Apple’s menu has a button of its own inside the one that’s named, and what a keyboard’s keys are given to has no size: nobody’s finger or VoiceOver comes to either)
    func walk(_ one: any XCUIElementSnapshot, in named: Bool) {
      let isButton = one.elementType == .button, isNamed = !one.label.trimmingCharacters(in: .whitespaces).isEmpty
      if isButton, !isNamed, !named, one.frame.width > 0, one.frame.height > 0 { found.append(EaseFound(page, "unnamed", "a button at \(Self.place(one.frame))")) }
      if isButton || one.elementType == .staticText, one.frame.width > wide { found.append(EaseFound(page, "wide", one.label)) }
      for next in one.children { walk(next, in: named || isButton && isNamed) }
    }
    walk(all, in: false)
    return found
  }

  private var folder: URL { URL(fileURLWithPath: ProcessInfo.processInfo.environment["VALLEY_OUT"] ?? NSTemporaryDirectory()) }
  private func kept(_ name: String) throws -> String { try String(contentsOf: folder.appendingPathComponent("ease-\(name)-seen.txt"), encoding: .utf8) }
  private func write(_ text: String, to name: String) throws {
    let had = (try? kept(name)) ?? ""
    try (had + text).write(to: folder.appendingPathComponent("ease-\(name)-seen.txt"), atomically: true, encoding: .utf8)
  }
  /// Beside the pictures, for the log.
  private func tell(_ lines: [String], as name: String) {
    try? (lines.joined(separator: "\n") + "\n").write(to: folder.appendingPathComponent("ease-\(name).txt"), atomically: true, encoding: .utf8)
  }
}
