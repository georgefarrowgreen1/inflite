import XCTest

/// Whether every page can be read, pressed and heard, by Apple’s own audit and a little of ours. It’s long, so it has a Mac to itself (Send/look.sh, `ease`), and the
/// other touches leave it out. A new page in Fixtures/papers is looked at with nothing said of it here.
@MainActor final class EaseTests: XCTestCase {
  /// One of each way a page is laid out. Send/look.sh makes the words the largest there are first.
  private static let large = [
    "today", "week", "month", "plan", "people", "person", "chat", "mail", "letter", "library-front", "note", "trip", "file", "money", "held", "settings", "weather", "fitness-front", "season", "heart",
    "route", "activity", "workout", "race", "ride-on", "mind-day", "read-add", "sign-in",
    "fits", "fits@ready", "fits@week", "fits@shape", "fits@power", "fits@race", "fits@ride",
  ]
  /// Pages inside a page, each looked at as one of its own: Fitness’s seven, which open at All. The paper, and then where in it. And those that are laid out in another way with
  /// something not known.
  private static let within = [
    "fits@ready", "fits@week", "fits@shape", "fits@power", "fits@race", "fits@ride", "fits-noheart@ready", "fits-nopower@power", "fits-noplan@shape", "fits-noplan@race", "fits-half@week",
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
  func testWhatsKnownIsKnownWhereItsSaid() {
    let list = EaseList("# why\n\ntoday clipped Lunch with # it’s short by hand\n* dynamicType * # charts\n*:large trait * # why\nweek clipped Tea\nmonth clipped Tea # \n")
    XCTAssertEqual(list.wrong, ["week clipped Tea", "month clipped Tea #"])
    XCTAssertFalse(list.isOnlyTold)
    let lunch = EaseFound("today", "clipped", "Lunch with\nPriya"), tea = EaseFound("today", "clipped", "Tea"), large = EaseFound("today:large", "trait", "Tea"), other = EaseFound("today", "trait", "Tea")
    XCTAssertEqual(list.fresh([lunch, tea, large, other]), [tea, other])
    XCTAssertEqual(list.stale([lunch], seen: ["today", "week"]).map(\.type), ["dynamicType"])
    XCTAssertEqual(list.stale([], seen: ["today:large"]).map(\.type), ["trait"])
    XCTAssertEqual(list.strangers(["week"]).map(\.paper), ["today"])
  }
  func testEveryPage() throws { try look(try names() + Self.within, isLarge: false) }
  func testInTheLargestWords() throws { try look(Self.large, isLarge: true) }

  // MARK: -

  private func names() throws -> [String] {
    let all = (bundle.urls(forResourcesWithExtension: "json", subdirectory: nil) ?? []).map { $0.deletingPathExtension().lastPathComponent }.filter { $0.hasPrefix("paper-") }
    XCTAssertGreaterThan(all.count, 100, "the pages aren’t here")
    return all.map { String($0.dropFirst(6)) }.sorted()
  }
  private func list() throws -> EaseList { EaseList(try String(contentsOf: XCTUnwrap(bundle.url(forResource: "ease-known", withExtension: "txt")), encoding: .utf8)) }
  /// `fits@ready`: the paper it’s in, and which of its pages.
  private static func paper(_ name: String) -> String { String(name.prefix { $0 != "@" }) }
  private static func place(_ name: String) -> String? { name.firstIndex(of: "@").map { String(name[name.index(after: $0)...]) } }
  /// The lake moves, and what’s sheer over it is another colour each time: what’s said of its colours there means nothing.
  private func isOverTheLake(_ name: String) -> Bool {
    guard let at = bundle.url(forResource: "paper-\(Self.paper(name))", withExtension: "json"), let data = try? Data(contentsOf: at) else { return true }
    return (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["look"] as? String != "plain"
  }

  private func look(_ names: [String], isLarge: Bool) throws {
    continueAfterFailure = true
    let list = try list()
    var found: [EaseFound] = [], seen: [String] = [], colours: [String] = [], closed: [String] = []
    for name in names {
      let app = XCUIApplication(), page = isLarge ? "\(name):large" : name
      let place = Self.place(name)
      app.launchArguments = ["-IFGallery", Self.paper(name)] + (place.map { ["-IFOpen", $0] } ?? [])
      app.launch()
      guard app.staticTexts.firstMatch.waitForExistence(timeout: 30) else {
        closed.append(page)
        continue
      }
      // (its button in the bar says it’s the one that’s open, and begins with its name)
      if let place, !opened(app, place) {
        closed.append("\(page): it never opened there")
        continue
      }
      // (what comes in as a page is first seen has come)
      RunLoop.current.run(until: Date().addingTimeInterval(1.5))
      do {
        found += try audit(app, page) + ours(app, page)
        seen.append(page)
        if !isLarge, !isOverTheLake(name) { colours += try contrast(app, page) }
      } catch { closed.append("\(page): \(error)") }
    }
    let fresh = list.fresh(found), stale = list.stale(found, seen: seen)
    let lines = fresh.map { "EASE \($0.line)" } + stale.map { "EASE no longer so: \($0.paper) \($0.type) \($0.words)" } + colours.map { "EASE (only told) \($0)" }
    keep(lines + ["EASE looked at \(seen.count) of \(names.count)"], as: isLarge ? "large" : "ordinary")
    XCTAssertEqual(closed, [], "they couldn’t be looked at")
    guard !list.isOnlyTold else { return }
    for one in fresh { XCTFail(one.line) }
    for one in stale { XCTFail("take it off the list, as it isn’t so any more: \(one.paper) \(one.type) \(one.words)") }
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
      let type = Self.types.first { $0.1 == issue.auditType }?.0 ?? "other", label = its?.label ?? ""
      found.append(EaseFound(page, type, label.isEmpty ? issue.compactDescription : label))
      return true
    }
    return found
  }
  private func contrast(_ app: XCUIApplication, _ page: String) throws -> [String] {
    var told: [String] = []
    try app.performAccessibilityAudit(for: .contrast) { issue in
      let its = issue.element.flatMap { $0.exists ? $0 : nil }
      if its?.identifier != "heard" { told.append("\(page) contrast \(its?.label ?? issue.compactDescription)") }
      return true
    }
    return told
  }
  /// What Apple’s doesn’t look for: a button that says nothing, and words or buttons wider than the phone.
  private func ours(_ app: XCUIApplication, _ page: String) throws -> [EaseFound] {
    let all = try app.snapshot(), wide = all.frame.width + 1
    var found: [EaseFound] = []
    func walk(_ one: any XCUIElementSnapshot) {
      let isButton = one.elementType == .button
      if isButton, one.label.trimmingCharacters(in: .whitespaces).isEmpty { found.append(EaseFound(page, "unnamed", "a button at \(Int(one.frame.minX)), \(Int(one.frame.minY))")) }
      if isButton || one.elementType == .staticText, one.frame.width > wide { found.append(EaseFound(page, "wide", one.label)) }
      for next in one.children { walk(next) }
    }
    walk(all)
    return found
  }

  /// Beside the pictures, for the log.
  private func keep(_ lines: [String], as name: String) {
    let all = lines.joined(separator: "\n") + "\n"
    guard let folder = ProcessInfo.processInfo.environment["VALLEY_OUT"] else { return print(all) }
    try? all.write(to: URL(fileURLWithPath: folder).appendingPathComponent("ease-\(name).txt"), atomically: true, encoding: .utf8)
  }
}
