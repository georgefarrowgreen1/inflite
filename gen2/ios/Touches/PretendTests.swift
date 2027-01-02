import XCTest

/// The app with a page in it, as somebody would find it: one that’s slow, that ends, that can’t be reached or never speaks. The page is a pretend one
/// (`-IFPretend 1`, Fixtures/pretend.html), which says what it’s heard on every page. Nothing here uses a connection.
@MainActor final class PretendTests: XCTestCase {
  private var app = XCUIApplication()
  /// As long as a page may take to be there: on a Mac that’s only just started, iOS takes most of a minute over each of the first few. It’s only waited for when it isn’t.
  private static let long: TimeInterval = 150

  /// The first page any app shows on a Mac that’s only just started can take iOS many minutes, and one after it seconds. That’s the Mac, and nothing here’s about it: so
  /// there’s been one before anything’s timed. How long it took is said.
  private static var isWarm = false
  private func warms() {
    guard !Self.isWarm else { return }
    Self.isWarm = true
    let from = Date()
    for _ in 0..<3 {
      opens(isNew: true)
      let its = words("Today, pretending").waitForExistence(timeout: 300)
      app.terminate()
      if its { break }
    }
    print("WARM the first page took \(Int(Date().timeIntervalSince(from))) s")
  }

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
    warms()
  }
  override func tearDown() async throws { app.terminate() }

  // MARK: - Before it’s spoken

  func testWhatIsPressedBeforeThePageSpeaksIsHeard() {
    opensOnce()
    opens("late")
    // (as it was left, and all of it can be pressed)
    press("Mark it")
    press("The week")
    sees("Days to come")
    XCTAssertTrue(words("Heard nothing").exists, "the page had spoken already, so this proves nothing")
    tells("speaks")
    sees("Heard press mark, then go /week", within: Self.long)
  }

  func testAPageThatNeverSpeaksIsShownItself() {
    opensOnce()
    opens("mute")
    sees("Mark it")
    XCTAssertTrue(app.webViews.staticTexts["The page itself"].waitForExistence(timeout: Self.long), "what was kept of Today is still in the way")
  }

  func testNoConnectionAndThenOne() {
    opens(isNew: true, more: ["-IFPretendOffline", "1"])
    sees("No connection")
    tells("returns")
    sees("Today, pretending", within: Self.long)
  }

  // MARK: - After it has

  func testThePageEndsThreeDeepAndBackStillGoesWhereItDid() {
    opens(isNew: true)
    sees("Today, pretending", within: Self.long)
    app.buttons["Library"].tap()
    sees("Things kept")
    press("Go further in")
    sees("The first thing")
    press("Go further still")
    sees("Heard go /library, then go /item/itm_1, then go /item/itm_2")
    tells("ends")
    // (a new one, which has heard nothing and has nowhere behind it)
    sees("Heard nothing", within: Self.long)
    sees("The second thing")
    back.tap()
    sees("The first thing")
    sees("Heard back /item/itm_1")
    back.tap()
    sees("Things kept")
    // (and it stays there, once the page has had time to say otherwise)
    RunLoop.current.run(until: Date().addingTimeInterval(3.5))
    sees("Heard back /item/itm_1, then back /library")
  }

  func testGoingSomewhereAsThePageEndsDoesntJumpBack() {
    opens("after", isNew: true)
    press("Mark it")
    press("The week")
    sees("Heard press mark, then go /week")
    app.buttons["Today"].tap()
    sees("Today, pretending")
    tells("deafens")
    press("The week")
    tells("ends")
    sees("Days to come")
    // (longer than a page that’s there is given to follow. The next one hasn’t spoken: it does when it’s told)
    RunLoop.current.run(until: Date().addingTimeInterval(4))
    XCTAssertTrue(words("Days to come").exists, "it’s gone back to the page they left")
    tells("speaks")
    sees("Heard go /week", within: Self.long)
  }

  func testALinkFollowedAsThePageEndsIsOpened() {
    opens(isNew: true)
    sees("Today, pretending", within: Self.long)
    tells("deafens")
    tells("links")
    tells("ends")
    sees("Days to come", within: Self.long)
    RunLoop.current.run(until: Date().addingTimeInterval(3.5))
    sees("Days to come")
    // (it was opened there, and not told to go)
    sees("Heard nothing")
  }

  func testASheetTheAppCanNotDrawIsShownOnThePage() {
    opens(isNew: true)
    press("Open a sheet")
    XCTAssertTrue(app.webViews.staticTexts["The sheet itself"].waitForExistence(timeout: Self.long), "nothing showed")
    app.webViews.buttons["Shut it"].tap()
    sees("Heard press sheet")
  }

  func testALinkThatIsRefusedSaysSo() {
    opens(isNew: true)
    press("Follow a bad link")
    XCTAssertTrue(app.alerts["That link can’t be opened here"].waitForExistence(timeout: 60), "nothing was said, but \(isThere)")
    app.alerts.buttons["OK"].tap()
    sees("Heard press bad")
  }

  // MARK: - A chat

  /// More can be done with a message once it’s been sent, and that’s no reason for a picture they’re looking at to shut.
  func testAPictureThatsOpenStaysOpenAsItsSent() {
    opens(isNew: true)
    sees("Today, pretending", within: Self.long)
    app.buttons["Library"].tap()
    press("Ben Nolan")
    sees("Sending", within: Self.long)
    let its = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Picture'")).firstMatch
    // (it can’t be pressed before the picture’s come)
    XCTAssertTrue(its.wait(for: \.isEnabled, toEqual: true, timeout: 30), "the picture never came, but \(isThere)")
    its.tap()
    let shut = app.buttons["Close"]
    XCTAssertTrue(shut.waitForExistence(timeout: 30), "it didn’t open, but \(isThere)")
    // (it’s sent two and a half seconds after it’s pressed)
    RunLoop.current.run(until: Date().addingTimeInterval(8))
    XCTAssertTrue(shut.exists, "it shut by itself as it was sent: \(isThere)")
    shut.tap()
    sees("Picture, 10:02, Sent")
  }

  // MARK: - Choosing a file

  /// WebKit’s own menu came up in the corner of the screen, wherever they’d pressed.
  /// (its name puts it after the others: Files is slow to come on a Mac that’s only just started)
  func testWhereTheyPressedAFileIsChosen() {
    let button = chooses(), choice = app.buttons["from:files"]
    XCTAssertTrue(choice.waitForExistence(timeout: 60), "nothing to choose from, but \(isThere)")
    let all = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'from:'")), rows = (0..<all.count).map { all.element(boundBy: $0).frame }
    let list = rows.reduce(CGRect.null) { $0.union($1) }, at = CGPoint(x: button.midX, y: button.midY)
    XCTAssertTrue(app.buttons["from:photos"].exists)
    XCTAssertTrue(list.minX - 20 <= at.x && at.x <= list.maxX + 20, "it’s to the side: \(list) for \(button)")
    let away = max(list.minY - at.y, at.y - list.maxY)
    XCTAssertTrue(away > 0 && away < 90, "it’s over the button, or far from it: \(list) for \(button)")
    let picture = XCTAttachment(screenshot: app.screenshot())
    picture.name = "choosing a file"
    picture.lifetime = .keepAlways
    add(picture)

    print("STEP the list’s where they pressed")
    choice.tap()
    // (Files is another app’s, shown in this one, and on a Mac it’s slow the first time. Looked at before it’s there, the looking runs out of time, and that ends the test)
    RunLoop.current.run(until: Date().addingTimeInterval(30))
    let cancel = app.navigationBars.buttons.matching(NSPredicate(format: "label IN {'Cancel', 'Close'}")).firstMatch
    XCTAssertTrue(cancel.waitForExistence(timeout: Self.long), "Files didn’t open: \(isThere)")
    print("STEP Files opened")
    cancel.tap()
    // (and the sheet’s there as it was, to press again. It’s given a moment, as looking while Files goes away can take longer than a look’s allowed)
    RunLoop.current.run(until: Date().addingTimeInterval(8))
    XCTAssertTrue(words("Thought better of it").waitForExistence(timeout: 60), "it wasn’t told, but \(isThere)")
    print("STEP Files shut, and the page was told")
    XCTAssertFalse(app.buttons["from:files"].exists)
    XCTAssertTrue(app.buttons["Choose files"].isHittable)
  }

  func testPressingElsewhereIsThinkingBetterOfIt() {
    _ = chooses()
    XCTAssertTrue(app.buttons["from:files"].waitForExistence(timeout: 60), "nothing to choose from, but \(isThere)")
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.08)).tap()
    sees("Thought better of it", within: 60)
    app.buttons["Choose files"].tap()
    XCTAssertTrue(app.buttons["from:files"].waitForExistence(timeout: 60), "it’s only asked once")
  }

  func testOnThePageItselfWebKitAsksAsItAlwaysHas() {
    opens(isNew: true)
    press("Open a sheet")
    let own = app.webViews.buttons["Choose here"]
    XCTAssertTrue(own.waitForExistence(timeout: Self.long), "nothing showed")
    own.tap()
    XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Choose File'")).firstMatch.waitForExistence(timeout: 60), "WebKit’s menu isn’t there, but \(isThere)")
    XCTAssertFalse(app.buttons["from:files"].exists)
  }

  /// Presses “Choose files” in the app’s own sheet. Where that is.
  private func chooses() -> CGRect {
    opens(isNew: true)
    press("Add a file")
    sees("Nothing yet", within: Self.long)
    let button = app.buttons["Choose files"], at = button.frame
    button.tap()
    return at
  }

  // MARK: - Coming back

  func testItOpensWhereTheyWere() {
    opens(isNew: true)
    sees("Today, pretending", within: Self.long)
    app.buttons["Library"].tap()
    sees("Things kept")
    press("Go further in")
    sees("The first thing")
    XCUIDevice.shared.press(.home)
    RunLoop.current.run(until: Date().addingTimeInterval(3))
    app.terminate()
    // (the page takes longer to speak than one that’s spoken is given to come, as it does on a slow phone: it’s theirs all the same once it has)
    opens("late")
    sees("Back to Library", within: Self.long)
    RunLoop.current.run(until: Date().addingTimeInterval(8))
    tells("speaks")
    sees("The first thing", within: Self.long)
    sees("Heard nothing", within: Self.long)
    back.tap()
    sees("Things kept")
    // (only once: an opening that comes to nothing isn’t tried again)
    app.terminate()
    opens()
    sees("Today, pretending", within: Self.long)
  }

  // MARK: -

  /// `how`: as pretend.html has it. `isNew`: with nothing kept from before.
  private func opens(_ how: String = "", isNew: Bool = false, more: [String] = []) {
    app = XCUIApplication()
    app.launchArguments = ["-IFPretend", "1"] + (how.isEmpty ? [] : ["-IFPretendHow", how]) + (isNew ? ["-IFPretendNew", "1"] : []) + more
    app.launch()
  }
  /// So that Today and the week are kept, for the next opening.
  private func opensOnce() {
    opens(isNew: true)
    // (nothing’s kept to open on, so it’s as long as the page takes to be there, which on a Mac with others at work is a while)
    sees("Today, pretending", within: Self.long)
    sees("Heard nothing")
    RunLoop.current.run(until: Date().addingTimeInterval(3))
    app.terminate()
  }
  /// Something nobody could press: `speaks`, as a page that’s late does at last, `ends`, as iOS ends a page it wants the room of, `deafens`, as it has before it says so, `links`, as a notification that’s
  /// tapped leads to the week, and `returns`, as a connection does.
  private func tells(_ what: String) {
    CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), CFNotificationName("ai.inflite.pretend.\(what)" as CFString), nil, nil, true)
  }

  private var back: XCUIElement { app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Back'")).firstMatch }
  private func words(_ text: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch }
  /// (and it’s come to rest: a page on its way in isn’t where it’ll be)
  private func sees(_ text: String, within: TimeInterval = 30, line: UInt = #line) {
    let its = words(text)
    // (what’s there is only looked at once it’s known that this isn’t)
    XCTAssertTrue(its.waitForExistence(timeout: within), "“\(text)” isn’t there, but \(isThere)", line: line)
    let till = Date().addingTimeInterval(6)
    var was = CGRect.null, same = 0
    while Date() < till, same < 3 {
      let now = its.exists ? its.frame : .null
      same = now == was && !now.isNull ? same + 1 : 0
      was = now
      RunLoop.current.run(until: Date().addingTimeInterval(0.15))
    }
  }
  /// What can be read there, all at one moment: asked for one at a time, some have gone by the time they’re reached, and that ends the test. Each is said once and in the
  /// order it’s in, without the menu, which is on every page. What’s on the web page is said after the rest: it shows where the app’s own page doesn’t.
  private var isThere: String {
    guard let all = try? app.snapshot() else { return "nothing" }
    var own: [String] = [], web: [String] = [], next: [(its: XCUIElementSnapshot, isWeb: Bool)] = all.children.reversed().map { ($0, false) }
    while let (one, isIn) = next.popLast() {
      let isWeb = isIn || one.elementType == .webView
      if !isWeb, one.label == "InFlite", one.elementType != .window { continue }
      let words = one.label.count > 40 ? "\(one.label.prefix(39))…" : one.label
      if !words.isEmpty { if isWeb { if !web.contains(words) { web.append(words) } } else if !own.contains(words) { own.append(words) } }
      next.append(contentsOf: one.children.reversed().map { ($0, isWeb) })
    }
    return "\(own.prefix(40)), and on the web page \(web.prefix(20))"
  }
  private func press(_ text: String, line: UInt = #line) {
    let its = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
    XCTAssertTrue(its.waitForExistence(timeout: Self.long), "nothing to press called “\(text)”, but \(isThere)", line: line)
    its.tap()
  }
}
