import XCTest

/// Why there’s nothing of a page to show, and when the web page may be seen: almost never.
final class LateTests: XCTestCase {
  private func why(_ seconds: Double, _ trouble: LateTrouble? = nil, none: Bool = false, cut: Bool = false, stands: LateWhy? = nil) -> LateWhy {
    LateSums.why(after: seconds, trouble: trouble, isNone: none, isCut: cut, stands: stands)
  }

  func testWhatIsSaidAsItGoesOn() {
    XCTAssertEqual([0, 1.4, 1.5, 11.9, 12, 19.9, 20, 300].map { why($0) }, [.waits, .waits, .slow, .slow, .late, .late, .silent, .silent])
    XCTAssertNil(LateSums.words(.waits))
    XCTAssertEqual(LateSums.words(.slow)?.again, false, "trying again so soon only makes it longer")
    XCTAssertEqual(LateSums.words(.late)?.again, true)
  }
  /// Something’s locked and the web page hasn’t said that it knows: what it says isn’t drawn, so it isn’t late, and there’s none of it that’s known not to be there. What’s wrong with all of it still is.
  func testNothingIsLateWhileItIsUnderALock() {
    func held(_ seconds: Double, _ trouble: LateTrouble? = nil, none: Bool = false, cut: Bool = false) -> LateWhy { LateSums.why(after: seconds, trouble: trouble, isNone: none, isCut: cut, isHeld: true, stands: nil) }
    XCTAssertEqual([0, 1.5, 12, 300].map { held($0) }, [.waits, .waits, .waits, .waits])
    XCTAssertEqual(held(300, none: true), .waits)
    XCTAssertEqual(held(300, cut: true), .waits)
    XCTAssertEqual(held(0, .off), .off)
  }
  func testWhatIsWrongComesBeforeTheClock() {
    XCTAssertEqual(why(0, .off), .off)
    XCTAssertEqual(why(0, .broken), .broken)
    XCTAssertEqual(why(0, .silent), .silent)
    XCTAssertEqual(why(0.1, none: true), .waits, "the last thing said of it may be from before")
    XCTAssertEqual(why(1.5, none: true), .cannot)
    XCTAssertEqual(why(30, none: true), .cannot)
    XCTAssertEqual(why(1, cut: true), .waits)
    XCTAssertEqual(why(1.5, cut: true), .off)
    XCTAssertEqual(why(0, .off, stands: .gone), .gone)
  }
  func testARebuiltPageIsCalledWhatItIsWhileItIsOnItsWay() {
    for (path, name) in ["/fitness/progress/training": "Training", "/fitness/progress/engine": "What you can hold", "/fitness/season/what-if": "What if?", "/fitness/workouts/new": "Write a workout", "/fitness/progress/year/2026": "2026"] {
      XCTAssertEqual(LateSums.name(path), name)
      XCTAssertTrue(LateSums.isBeside(path), path)
    }
    XCTAssertFalse(LateSums.isBeside("/fitness/plan"))
    XCTAssertFalse(LateSums.isBeside("/library"))
  }
  func testEachHasSomethingToSayAndSomewhereToGo() {
    for one in LateWhy.allCases where one != .waits {
      let its = LateSums.words(one)
      XCTAssertFalse(its?.title.isEmpty ?? true, one.rawValue)
      XCTAssertFalse(its?.title.hasSuffix(".") ?? true, one.rawValue)
      if one != .slow { XCTAssertTrue(its?.again == true || its?.place == true, "\(one) leaves them nowhere to go") }
    }
    XCTAssertEqual(LateSums.whole(.off)?.more, "InFlite needs a connection to open here. It’ll open by itself when there is one.")
    XCTAssertEqual(LateSums.whole(.broken), LateSums.words(.broken))
  }
  func testTheWebPagesOwnWords() {
    let its = LateSums.said("This couldn’t be opened. Check your connection and try again.")
    XCTAssertEqual(its.title, "This couldn’t be opened")
    XCTAssertEqual(its.more, "Check your connection and try again.")
    XCTAssertEqual(LateSums.said("This couldn’t be shown here.").title, "This couldn’t be shown here")
    XCTAssertEqual(LateSums.said("This couldn’t be shown here.").more, "")
  }

  // MARK: - The note

  private var calendar: Calendar {
    var its = Calendar(identifier: .gregorian)
    its.timeZone = TimeZone(identifier: "Europe/London") ?? .current
    return its
  }
  private func date(_ text: String) -> Date { ISO8601DateFormatter().date(from: text) ?? .distantPast }

  func testWhenWhatIsKeptIsFrom() {
    let now = date("2026-07-15T12:00:00Z")
    func rest(_ from: String) -> String { LateSums.note(.off, from: date(from), now: now, calendar: calendar).rest }
    XCTAssertEqual(rest("2026-07-15T07:40:00Z"), "This is from 8:40.")
    XCTAssertEqual(rest("2026-07-14T23:05:00Z"), "This is from 0:05.")
    XCTAssertEqual(rest("2026-07-14T20:05:00Z"), "This is from yesterday, 21:05.")
    XCTAssertEqual(rest("2026-07-11T20:05:00Z"), "This is from Saturday, 21:05.")
    XCTAssertEqual(rest("2026-07-01T20:05:00Z"), "This is from 1 July, 21:05.")
    XCTAssertEqual(LateSums.note(.silent, from: nil, now: now).rest, "")
    XCTAssertEqual(LateSums.note(.off, from: nil, now: now).bold, "No connection.")
  }

  // MARK: - Its picture, and its name

  func testWhichPictureItHas() {
    let all: [(String, LateSums.Ghost)] = [
      ("/", .rows), ("/library", .rows), ("/people", .rows), ("/settings", .rows), ("/mail", .rows), ("/mail/box/later", .rows), ("/money", .chart), ("/fitness/progress", .chart), ("/weather", .chart),
      ("/mail/thr_1", .letter), ("/people/mail/thr_1", .letter), ("/note/nte_1", .letter), ("/mail/new", .form), ("/welcome", .form), ("/weather/map", .map), ("/fitness/routes/rte_1", .map), ("/fitness/routes", .chart),
      ("/people/chat/cht_1", .talk), ("/people/chat/cht_1/about", .rows), ("/ask", .talk), ("/ask/checked/a", .rows),
    ]
    for (path, its) in all { XCTAssertEqual(LateSums.ghost(path), its, path) }
  }
  func testItsNameIsNeverAnybodys() {
    XCTAssertEqual(LateSums.name("/money"), "Money")
    for path in ["/people/per_1", "/mail/thr_1", "/people/chat/cht_1", "/nowhere"] { XCTAssertNil(LateSums.name(path), path) }
  }

  func testTheWayBackToWhereItWas() {
    let all: [String: String] = ["/note/nte_1": "/library", "/money": "/library", "/people/per_1": "/people", "/fitness/heart": "/fitness", "/settings/access/app_1": "/settings", "/settings": "/", "/nowhere": "/", "/library": "/", "/people": "/", "/day/2026-07-01": "/"]
    for (path, to) in all { XCTAssertEqual(LateSums.place(path).href, to, path) }
  }

  // MARK: - What the web page says of one that isn’t there

  private func paper(_ parts: [[String: Any]], waiting: Bool = false) throws -> Paper {
    var its: [String: Any] = ["at": "/money", "title": "Money", "look": "plain", "parts": parts]
    if waiting { its["waiting"] = true }
    return try Paper.read(its)
  }
  private func made(_ name: String) throws -> Paper {
    let at = try XCTUnwrap(Bundle(for: LateTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
  }
  func testAPageThatOnlySaysItIsntThere() throws {
    let say: [String: Any] = ["id": "stand", "k": "say", "text": "This couldn’t be shown here."], again: [String: Any] = ["id": "stand:acts", "k": "acts", "acts": [["id": "stand:again", "label": "Try again", "kind": "go"]]]
    XCTAssertTrue(try paper([], waiting: true).stands)
    XCTAssertNil(try paper([], waiting: true).standsAs, "it goes by the clock here")
    XCTAssertTrue(try paper([["id": "late", "k": "say", "text": "Still on its way."]], waiting: true).stands)
    let cannot = try paper([say, again])
    XCTAssertEqual(cannot.standsAs, .cannot)
    XCTAssertEqual(cannot.standsSaid, "This couldn’t be shown here.")
    XCTAssertEqual(cannot.standsActs.map(\.id), ["stand:again"])
    XCTAssertEqual(try paper([["id": "stand:never", "k": "say", "text": "There’s nothing here."]]).standsAs, .never)
    XCTAssertFalse(try paper([["id": "rows", "k": "say", "text": "Something"]], waiting: true).stands, "a page that’s there, with more of it coming")
    XCTAssertFalse(try paper([["id": "rows", "k": "say", "text": "Something"]]).stands)
    let rest: [String: Any] = ["id": "stand:rest", "k": "acts", "acts": [["id": "stand:rest", "label": "Show the rest"]]]
    XCTAssertFalse(try paper([["id": "rows", "k": "say", "text": "Something"], rest]).stands, "a long page, a piece at a time")
  }
  /// What isn’t here any more but has more to say than that is a page like any other, with all its words and every way on from it.
  func testAPageWithMoreToSayOfWhatsGoneIsAPage() throws {
    for name in ["near-warn-over", "near-more-gone", "near-yes-gone", "near-thing-gone"] { XCTAssertFalse(try made(name).stands, name) }
    XCTAssertEqual(try made("stand-gone").standsAs, .gone)
  }

  // MARK: - What the window shows

  func testTheWebPageIsOnlyEverSeenWhereItsMeantToBe() {
    typealias Now = FrameSums.Now
    // (signed in: late, with nothing for it, never having spoken, or in trouble)
    for path in NativePaths.all + ["/settings/privacy", "/nowhere"] where path != FrameSums.world && !FrameSums.isStep(path) {
      for spoken in [true, false] { for none in [true, false] { for troubled in [true, false] { for any in [true, false] {
        let its = FrameSums.shows(Now(path: path, hasSpoken: spoken, hasAny: any, isNone: none, isTroubled: troubled))
        XCTAssertNotEqual(its, .web, "\(path) \(spoken) \(none) \(troubled) \(any)")
      } } } }
    }
    XCTAssertEqual(FrameSums.shows(Now(path: FrameSums.world, isNone: true)), .web)
    XCTAssertEqual(FrameSums.shows(Now(path: FrameSums.world)), .pages, "it’s only on its way")
    XCTAssertEqual(FrameSums.shows(Now(path: FrameSums.world, isNone: true, isTroubled: true)), .pages)
  }
  func testWithNobodySignedIn() {
    typealias Now = FrameSums.Now
    XCTAssertEqual(FrameSums.shows(Now(isKnown: false, hasSpoken: false, hasAny: false)), .opening)
    XCTAssertEqual(FrameSums.shows(Now(isKnown: false, hasSpoken: false, hasAny: false, isTroubled: true)), .trouble)
    XCTAssertEqual(FrameSums.shows(Now(isKnown: false, hasAny: false, hasWayIn: true)), .wayIn)
    XCTAssertEqual(FrameSums.shows(Now(isKnown: false, hasAny: false)), .opening, "it’s spoken, and what’s asked of them is a moment away")
  }
  /// They’re in, and there’s more to ask of them before they go on: their key to be made or opened, or written down. It comes as the way in’s own, over whatever page they’re at.
  func testAStepOfSigningInIsTheAppsWithSomebodyIn() {
    typealias Now = FrameSums.Now
    XCTAssertEqual(FrameSums.shows(Now(path: "/signin", hasPaper: false)), .opening)
    XCTAssertEqual(FrameSums.shows(Now(path: "/signin", hasAny: false, hasPaper: false)), .opening)
    XCTAssertEqual(FrameSums.shows(Now(path: "/signin", hasWayIn: true, hasPaper: false)), .wayIn)
    // (somebody who’s in already has an ordinary page there, by the name it has for the app: app/src/native/stand-in.ts)
    XCTAssertEqual(FrameSums.shows(Now(path: "/signin/")), .pages)
    for path in ["/welcome", "/welcome/back", "/join", "/recover"] {
      XCTAssertEqual(FrameSums.shows(Now(path: path, hasPaper: false)), .pages, "\(path) is read, and it’s on its way")
      XCTAssertEqual(FrameSums.shows(Now(path: path, hasPaper: false, isNone: true)), .opening, "\(path): what they need to go on is on its way")
      XCTAssertEqual(FrameSums.shows(Now(path: path, hasWayIn: true, hasPaper: false, isNone: true)), .wayIn)
      XCTAssertEqual(FrameSums.shows(Now(path: path, hasPaper: true)), .pages)
    }
    for path in ["/", "/mail/new", "/settings/access"] { XCTAssertEqual(FrameSums.shows(Now(path: path, hasPaper: false, isNone: true)), .pages) }
  }
  /// iOS took what they pressed in the app for nobody’s, twice. Only then, and only on a step of signing in, is the web page itself there to be pressed.
  func testTheWebPageIsThereToBeTouchedForAPasskey() {
    typealias Now = FrameSums.Now
    XCTAssertEqual(FrameSums.shows(Now(isKnown: false, hasAny: false, hasWayIn: true, isTouched: true)), .web)
    XCTAssertEqual(FrameSums.shows(Now(path: "/recover", hasWayIn: true, isTouched: true)), .web)
    XCTAssertEqual(FrameSums.shows(Now(path: "/settings/access", isTouched: true)), .pages)
    XCTAssertEqual(FrameSums.shows(Now(isKnown: false, hasAny: false, hasWayIn: true, isTroubled: true, isTouched: true)), .trouble)
  }
  func testTheWholeScreenSaysSoOnlyWithNothingKept() {
    typealias Now = FrameSums.Now
    XCTAssertEqual(FrameSums.shows(Now(isTroubled: true)), .pages)
    XCTAssertEqual(FrameSums.shows(Now(hasAny: false, isTroubled: true)), .trouble)
  }
  func testShutUntilItsHeardFromThem() {
    XCTAssertFalse(FrameSums.isAway(["/", "/people"]))
    XCTAssertTrue(FrameSums.isAway(Set(FrameSums.places + ["/mail"])))
    XCTAssertEqual(FrameSums.shows(FrameSums.Now(isNone: true, isAway: true)), .opening)
    XCTAssertEqual(FrameSums.shows(FrameSums.Now(hasWayIn: true, isNone: true, isAway: true)), .wayIn, "“Connect once”")
  }
  func testWhatWasThereStaysWhileAPasskeysAskedFor() {
    let now = Date()
    XCTAssertTrue(FrameSums.stays(pressed: now.addingTimeInterval(-3), now: now, path: "/settings/access"))
    XCTAssertFalse(FrameSums.stays(pressed: now.addingTimeInterval(-60), now: now, path: "/settings/access"))
    XCTAssertFalse(FrameSums.stays(pressed: nil, now: now, path: "/settings/access"))
    XCTAssertFalse(FrameSums.stays(pressed: now, now: now, path: FrameSums.world), "the ride begins as it’s pressed")
    XCTAssertFalse(FrameSums.stays(pressed: now, now: now, path: "/welcome"), "it’s on to the next step")
    XCTAssertFalse(FrameSums.isOver(since: now.addingTimeInterval(-1), now: now), "pressed twice")
    XCTAssertTrue(FrameSums.isOver(since: now.addingTimeInterval(-5), now: now))
  }
}
