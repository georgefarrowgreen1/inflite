import XCTest

final class KeptRuleTests: XCTestCase {
  private var calendar: Calendar = {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = TimeZone(identifier: "Europe/London")!
    return c
  }()
  private func at(_ day: Int, _ hour: Int, _ minute: Int = 0) -> Date { calendar.date(from: DateComponents(year: 2026, month: 3, day: day, hour: hour, minute: minute))! }

  func testTodayAsItWasLeftIsOnlyForThemAndForToday() {
    let kept = KeptPage(account: "p_maya", at: at(4, 9), paper: Data("{}".utf8))
    XCTAssertTrue(kept.isGood(for: "p_maya", now: at(4, 9, 1), calendar: calendar))
    XCTAssertTrue(kept.isGood(for: "p_maya", now: at(4, 20, 59), calendar: calendar))
    XCTAssertFalse(kept.isGood(for: "p_maya", now: at(4, 21), calendar: calendar), "it’s too old by then")
    XCTAssertFalse(kept.isGood(for: "p_sam", now: at(4, 9, 1), calendar: calendar), "it’s somebody else’s")
    XCTAssertFalse(kept.isGood(for: nil, now: at(4, 9, 1), calendar: calendar), "nobody’s signed in")
    XCTAssertFalse(kept.isGood(for: "p_maya", now: at(4, 8), calendar: calendar), "the clock’s been put back")
    let late = KeptPage(account: "p_maya", at: at(4, 23, 58), paper: Data())
    XCTAssertFalse(late.isGood(for: "p_maya", now: at(5, 0, 1), calendar: calendar), "that was yesterday")
  }

  func testOneThatIsComeBackToGoesByTheSameRule() {
    XCTAssertTrue(KeptPage.isFresh(at(4, 9), now: at(4, 20), calendar: calendar))
    XCTAssertFalse(KeptPage.isFresh(at(4, 22), now: at(5, 7), calendar: calendar), "left in the evening, and opened in the morning")
    XCTAssertFalse(KeptPage.isFresh(at(4, 1), now: at(4, 14), calendar: calendar), "the same day, and too long ago")
  }

  // MARK: - Taken back

  /// Heard whatever’s open just now, so it can only be one with nothing of anybody’s on it.
  func testOnlyOneWithNothingOnItIsBlank() throws {
    let bare: [String: Any] = ["at": "/people", "title": "People", "look": "plain", "parts": []]
    func blank(_ more: [String: Any]) throws -> Bool { try Paper.read(bare.merging(more) { $1 }).isBlank }
    XCTAssertTrue(try blank([:]))
    XCTAssertFalse(try blank(["parts": [["id": "a", "k": "say", "text": "Ben Nolan"]]]))
    XCTAssertFalse(try blank(["parts": [["id": "a", "k": "from-a-later-app"]]]), "it has something this app can’t read")
    XCTAssertFalse(try blank(["says": "Ben Nolan owes £12"]))
    XCTAssertFalse(try blank(["acts": [["id": "a", "label": "Ring Ben"]]]))
  }

  // MARK: - The other pages

  private func page(at: Date, till: Date?) -> KeptPage { KeptPage(account: "p_maya", at: at, paper: Data("{}".utf8), till: till) }

  func testAnotherPageIsGoodUntilItSays() {
    let week = page(at: at(4, 9), till: at(5, 0))
    XCTAssertTrue(week.isGood(for: "p_maya", now: at(4, 9, 1), calendar: calendar))
    XCTAssertTrue(week.isGood(for: "p_maya", now: at(4, 23, 59), calendar: calendar), "long after a Today would be too old")
    XCTAssertFalse(week.isGood(for: "p_maya", now: at(5, 0), calendar: calendar), "it’s tomorrow")
    XCTAssertFalse(week.isGood(for: "p_sam", now: at(4, 10), calendar: calendar))
    XCTAssertFalse(week.isGood(for: nil, now: at(4, 10), calendar: calendar))
    XCTAssertFalse(week.isGood(for: "p_maya", now: at(4, 8), calendar: calendar), "the clock’s been put back")
    XCTAssertFalse(page(at: at(4, 9), till: at(6, 9)).isGood(for: "p_maya", now: at(4, 10), calendar: calendar), "nothing’s good for two days")
  }

  func testHowFarAheadAPageMaySay() {
    XCTAssertTrue(KeptPage.takes(at(5, 0), now: at(4, 0)))
    XCTAssertTrue(KeptPage.takes(at(5, 12), now: at(4, 0)))
    XCTAssertFalse(KeptPage.takes(at(5, 12, 1), now: at(4, 0)))
    XCTAssertFalse(KeptPage.takes(at(4, 0), now: at(4, 0)), "it’s over")
    XCTAssertFalse(KeptPage.takes(at(3, 0), now: at(4, 0)))
  }

  /// One that was kept by an app that only knew Today.
  func testAnOlderFileIsStillRead() throws {
    struct Older: Codable { var account: String, at: Date, paper: Data }
    let old = try JSONEncoder().encode(Older(account: "p_maya", at: at(4, 9), paper: Data("{}".utf8)))
    let kept = try JSONDecoder().decode(KeptPage.self, from: old)
    XCTAssertNil(kept.till)
    XCTAssertTrue(kept.isGood(for: "p_maya", now: at(4, 10), calendar: calendar))
  }

  func testEachPageHasAFileOfItsOwn() {
    XCTAssertEqual(KeptPage.file("/"), "today.json")
    XCTAssertEqual(KeptPage.file("/week"), ",week.json")
    let paths = ["/", "/week", "/month", "/people/p_a", "/fitness/heart", "/item/a_b", "/item/a"], files = paths.compactMap(KeptPage.file)
    XCTAssertEqual(Set(files).count, paths.count)
    XCTAssertFalse(files.contains(KeptPlace.file))
    for file in files { XCTAssertFalse(file.contains("/") || file.hasPrefix("."), file) }
    for path in ["/~over", "/signin", "/item/../../x", "/nowhere", "week", "", "/item/" + String(repeating: "a", count: 200)] { XCTAssertNil(KeptPage.file(path), path) }
  }

  func testWhatThePageHasSaidIsNeverWrittenOver() {
    func opens(_ whose: String?, spoken: Bool = false, said: Bool = false) -> Bool { KeptPage.opens("p_maya", whose: whose, hasSpoken: spoken, isSaid: said) }
    XCTAssertTrue(opens("p_maya"), "Today opened, and this is one of the others")
    XCTAssertTrue(opens(nil), "Today was yesterday’s, so nobody’s said whose this is yet")
    XCTAssertTrue(opens("p_maya", spoken: true), "the page was quicker, and hasn’t come to this one")
    XCTAssertFalse(opens("p_maya", said: true))
    XCTAssertFalse(opens("p_maya", spoken: true, said: true))
    XCTAssertFalse(opens("p_sam"), "somebody else is here")
    XCTAssertFalse(opens(nil, spoken: true), "they’ve signed out")
  }

  // MARK: - Where they were

  private func place(_ paths: [String], at when: Date? = nil) -> KeptPlace? { KeptPlace(account: "p_maya", at: when ?? at(4, 9), paths: paths) }

  func testTheyComeBackToWhereTheyWereIfItIsSoon() throws {
    let kept = try XCTUnwrap(place(["/", "/fitness/routes", "/fitness/routes/rt_1"]))
    XCTAssertEqual(kept.paths, ["/", "/fitness/routes", "/fitness/routes/rt_1"])
    XCTAssertTrue(kept.isGood(for: "p_maya", now: at(4, 9, 15)))
    XCTAssertFalse(kept.isGood(for: "p_maya", now: at(4, 9, 16)))
    XCTAssertFalse(kept.isGood(for: "p_maya", now: at(4, 8, 50)), "the clock’s been put back")
    XCTAssertFalse(kept.isGood(for: "p_sam", now: at(4, 9, 1)))
    XCTAssertFalse(kept.isGood(for: nil, now: at(4, 9, 1)))
    XCTAssertEqual(try JSONDecoder().decode(KeptPlace.self, from: JSONEncoder().encode(kept)), kept)
  }

  func testOnlySoMuchOfTheWayIsKept() {
    XCTAssertEqual(place((0..<20).map { "/item/itm_\($0)" })?.paths, (14..<20).map { "/item/itm_\($0)" })
    // (what’s never opened on isn’t gone back to either)
    XCTAssertEqual(place(["/", "/mail", "/mail/new", "/item/itm_1"])?.paths, ["/", "/mail", "/item/itm_1"])
  }

  func testNowhereToComeBackTo() {
    XCTAssertNil(place([]))
    XCTAssertNil(place(["/people", "/"]), "that’s how it opens anyway")
    for path in [
      "/astra", "/astra/ride", "/astra/garage", "/astra/event/evt_1", "/fitness/record", "/fitness/routes/new", "/welcome", "/mail/new", "/new", "/settings/recovery", "/settings/key", "/settings/delete", "/settings/bring", "/money/company", "/people/ask", "/allow",
      "/fitness/workouts/new", "/fitness/plan/new", "/fitness/season/what-if", "/ask/plan/pl_1",
      "/ask/job", "/ask/job/job_1", "/ask/job/new", "/ask/left", "/ask/left/run_1", "/ask/like", "/ask/like/lk_1", "/ask/more/app_1", "/signin", "/~over", "/status", "//news.example/", "/week?write=1", "/people#abc",
    ] { XCTAssertNil(place(["/", path]), path) }
    for path in ["/week", "/people/p_sam", "/people/chat/cht_1", "/item/itm_1", "/fitness/routes/rt_1", "/mail/ml_1", "/settings", "/library", "/ask", "/ask/earlier", "/ask/more-sleep", "/ask/planning", "/search", "/settings/moved", "/settings/mail/who", "/fitness/season", "/fitness/session/ses_1", "/fitness/workouts/wo_1", "/fitness/activities/act_1/review", "/fitness/progress/year/2026", "/settings/access/app_1/sees"] { XCTAssertNotNil(place(["/", path]), path) }
  }

  /// Every page there is has been thought of: a new one that isn’t to be come back to is one of these, and any other is.
  func testEveryPageIsComeBackToOrIsnt() {
    let never: Set<String> = [
      "/", "/astra", "/astra/ride", "/astra/garage", "/astra/events", "/astra/event/:id", "/astra/times", "/astra/phone", "/astra/mac", "/fitness/record", "/fitness/routes/new", "/fitness/workouts/new", "/fitness/plan/new", "/fitness/season/what-if",
      "/welcome", "/mail/new", "/money/company", "/people/ask", "/ask/plan/:id", "/ask/job/new", "/ask/job/:id", "/ask/left/:id", "/ask/like/:id", "/ask/more/:id", "/settings/recovery", "/settings/key", "/settings/bring", "/settings/delete",
    ]
    for path in NativePaths.all { XCTAssertEqual(place(["/", path.replacingOccurrences(of: ":id", with: "x1")]) == nil, never.contains(path), path) }
    XCTAssertTrue(never.isSubset(of: NativePaths.all))
  }

  /// Whatever’s in the file, it goes nowhere that isn’t so.
  func testAPlaceThatWasTamperedWith() throws {
    for paths in ["[\"/astra/ride\"]", "[\"/week?write=1\"]", "[\"/mail/new\",\"/week\"]", "[]"] {
      let made = Data("{\"account\":\"p_maya\",\"at\":0,\"paths\":\(paths)}".utf8)
      XCTAssertFalse(try JSONDecoder().decode(KeptPlace.self, from: made).isGood(for: "p_maya", now: Date(timeIntervalSinceReferenceDate: 1)), paths)
    }
  }
}
