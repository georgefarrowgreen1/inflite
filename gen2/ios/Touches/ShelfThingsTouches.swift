import XCTest

/// Library’s Files, Notes, Lists and Trips, used as somebody would: the covers gone through, a list ticked to its end, another put in the ring, and each thing opened. It’s all made up (`-IFGallery shelf`), and what the web
/// page would have been told is read back.
@MainActor final class ShelfThingsTouches: XCTestCase {
  private var app = XCUIApplication()

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }

  // MARK: Files

  func testAFingerGoesThroughTheCoversAndNotThePages() {
    opens("files")
    let first = its("The lake, Yesterday, 1 of 3")
    slides(first, by: -130)
    let second = its("Above Keswick, 18 December, 2 of 3")
    XCTAssertTrue(second.waitForExistence(timeout: 4), "the next one didn’t come")
    keeps("shelf-covers")
    isOpen("Files")
    // (past the last there’s nothing, and it’s still not the page’s swipe)
    slides(second, by: -130)
    let last = its("Whitby tickets, 16 December, PDF, 240 KB, 3 of 3")
    XCTAssertTrue(last.waitForExistence(timeout: 4), "the last one didn’t come")
    slides(last, by: -200)
    isOpen("Files")
    XCTAssertTrue(last.exists)
    slides(last, by: 260)
    XCTAssertTrue(first.waitForExistence(timeout: 4), "they didn’t go back")
  }

  func testACoverIsBroughtToTheFrontAndThenOpened() {
    opens("files")
    let front = its("The lake, Yesterday, 1 of 3")
    front.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: front.frame.width * 0.7, dy: 120)).tap()
    let next = its("Above Keswick, 18 December, 2 of 3")
    XCTAssertTrue(next.waitForExistence(timeout: 4), "it didn’t come to the front")
    XCTAssertFalse(told.hasPrefix("go "), "it was opened: \(told)")
    rests(next)
    next.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: 90, dy: 120)).tap()
    XCTAssertTrue(says("go /file/above"), told)
  }

  func testASwipeBesideTheCoversTurnsThePage() {
    opens("files")
    let title = app.staticTexts["Yesterday"].firstMatch
    XCTAssertTrue(title.waitForExistence(timeout: 6))
    swipesOn(at: title.frame.midY)
    isOpen("Notes")
  }

  func testWithOneFileASwipeOnItIsThePages() {
    opens("files", of: "shelf-few")
    let only = its("The lake, Yesterday")
    XCTAssertTrue(only.waitForExistence(timeout: 6))
    // (so little room’s left that there’s something to say over it first)
    for _ in 0..<3 where !only.isHittable { app.swipeUp(velocity: .slow) }
    swipesOn(at: only.frame.midY)
    isOpen("Notes")
  }

  func testWhatRunsOutAndAFolderAreOpened() {
    opens("files")
    reach(button("Boiler guarantee, Expires in March, in Papers")).tap()
    XCTAssertTrue(says("go /file/boiler"), told)
    opens("files")
    reach(button("Papers, folder, 9 things")).tap()
    XCTAssertTrue(says("go /library/folder/papers"), told)
  }

  // MARK: Notes

  func testTheNewestNoteAndTheRestAreOpened() {
    opens("notes")
    button("Kitchen, second go, 20 December. Move the sink").tap()
    XCTAssertTrue(says("go /note/kitchen"), told)
    opens("notes")
    reach(button("Bike fit, Saddle up four, bars down, 18 December")).tap()
    XCTAssertTrue(says("go /note/fit"), told)
  }

  func testASealedNoteSaysOnlyThat() {
    opens("notes", of: "shelf-sealed")
    XCTAssertTrue(button("Sealed note, 21 December. Only your devices can open this").waitForExistence(timeout: 6))
    button("Open your sealed notes").tap()
    XCTAssertTrue(says("press unlock"), told)
  }

  // MARK: Lists

  func testTheRingCountsATickAsItsPressed() {
    opens("lists")
    XCTAssertTrue(its("Shopping, 8 of 14 done").waitForExistence(timeout: 6))
    let coffee = reach(button("Coffee"))
    coffee.tap()
    XCTAssertTrue(its("Shopping, 9 of 14 done").waitForExistence(timeout: 4), "the ring doesn’t say so")
    XCTAssertTrue(says("press tick:shopping:0 on"), told)
    keeps("shelf-tick")
    coffee.tap()
    XCTAssertTrue(its("Shopping, 8 of 14 done").waitForExistence(timeout: 4), "it wasn’t taken back")
    XCTAssertTrue(says("press tick:shopping:0 off"), told)
  }

  func testAnotherListIsPutInTheRingAndFinished() {
    opens("lists")
    let row = reach(button("House, 4 of 5 done, 1 left"))
    row.tap()
    // (they’re taken back up to it)
    let ring = its("House, 4 of 5 done", isButton: false)
    XCTAssertTrue(ring.waitForExistence(timeout: 4), "it isn’t in the ring")
    rests(ring)
    XCTAssertGreaterThan(ring.frame.maxY, 200, "the ring can’t be seen")
    XCTAssertTrue(button("Shopping, 8 of 14 done, 6 left").exists, "the one that was there has gone")
    reach(button("Bleed the radiators")).tap()
    XCTAssertTrue(its("House, All done").waitForExistence(timeout: 4), "the ring didn’t close")
    RunLoop.current.run(until: Date().addingTimeInterval(1))
    keeps("shelf-done")
    button("House").tap()
    XCTAssertTrue(says("go /list/house"), told)
  }

  // MARK: Trips

  func testTheTripIsOpenedByItsLine() {
    opens("trips")
    let stop = button("Harbour cottage, 15:00, until Sunday 10 January")
    XCTAssertTrue(stop.waitForExistence(timeout: 6))
    XCTAssertTrue(button("Friday 8 January, Leeds to York, 10:12, arrives 10:36").exists, "a stop doesn’t say its day")
    stop.tap()
    XCTAssertTrue(says("go /trip/whitby"), told)
    opens("trips")
    reach(button("Keswick, 13 February")).tap()
    XCTAssertTrue(says("go /trip/keswick"), told)
  }

  func testATripWithNoDatesIsOpenedByItsName() {
    opens("trips", of: "shelf-few")
    button("Aviemore, No dates yet").tap()
    XCTAssertTrue(says("go /trip/aviemore"), told)
  }

  // MARK: -

  private func opens(_ page: String, of paper: String = "shelf") {
    app.terminate()
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", paper, "-IFHeard", "1", "-IFOpen", page]
    app.launch()
    XCTAssertTrue(app.staticTexts["heard"].waitForExistence(timeout: 20), "it never opened")
    isOpen(page.capitalized)
  }
  /// One of the seven in the bar. (All of the bar’s height is pressed, which is more than any heading has)
  private func bar(_ name: String) -> XCUIElement? {
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name + ",")).allElementsBoundByIndex.first { $0.frame.height > 50 && $0.frame.width < 140 && $0.frame.minY < 200 }
  }
  private func isOpen(_ name: String, line: UInt = #line) {
    let till = Date().addingTimeInterval(8)
    while Date() < till, bar(name)?.isSelected != true { RunLoop.current.run(until: Date().addingTimeInterval(0.15)) }
    XCTAssertEqual(bar(name)?.isSelected, true, "\(name) isn’t open. Told: \(told)", line: line)
    // (until it’s come to rest)
    RunLoop.current.run(until: Date().addingTimeInterval(0.6))
  }

  private func its(_ label: String, isButton: Bool? = nil) -> XCUIElement {
    var ask = "label == %@"
    if isButton == false { ask += " AND elementType != \(XCUIElement.ElementType.button.rawValue)" }
    return app.descendants(matching: .any).matching(NSPredicate(format: ask, label)).firstMatch
  }
  private func button(_ label: String) -> XCUIElement {
    let whole = app.buttons.matching(NSPredicate(format: "label == %@", label)).firstMatch
    return whole.waitForExistence(timeout: 2) ? whole : app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", label)).firstMatch
  }
  /// Read down until it can be pressed, clear of what’s over the menu.
  private func reach(_ it: XCUIElement) -> XCUIElement {
    for _ in 0..<8 where !(it.exists && it.isHittable && it.frame.maxY < app.frame.height - 170) { app.swipeUp(velocity: .slow) }
    XCTAssertTrue(it.exists, "it isn’t there")
    rests(it)
    return it
  }

  /// A finger across something, slowly, and held so that nothing’s thrown.
  private func slides(_ it: XCUIElement, by x: CGFloat) {
    XCTAssertTrue(it.waitForExistence(timeout: 6))
    let from = it.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: it.frame.width * (x < 0 ? 0.92 : 0.08), dy: 130))
    from.press(forDuration: 0.05, thenDragTo: from.withOffset(CGVector(dx: x, dy: 0)), withVelocity: .slow, thenHoldForDuration: 0.3)
    RunLoop.current.run(until: Date().addingTimeInterval(0.6))
  }
  /// To the next page, by a swipe that begins so far down.
  private func swipesOn(at y: CGFloat) {
    let corner = app.coordinate(withNormalizedOffset: .zero)
    corner.withOffset(CGVector(dx: app.frame.width * 0.85, dy: y)).press(forDuration: 0.05, thenDragTo: corner.withOffset(CGVector(dx: app.frame.width * 0.15, dy: y)))
  }

  private var told: String { app.staticTexts["heard"].exists ? app.staticTexts["heard"].label : "nothing" }
  private func says(_ start: String) -> Bool {
    let till = Date().addingTimeInterval(6)
    while Date() < till {
      if told.hasPrefix(start) { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.2))
    }
    return false
  }
  private func rests(_ its: XCUIElement) {
    let till = Date().addingTimeInterval(6)
    var was = CGRect.null, same = 0
    while Date() < till, same < 3 {
      let now = its.exists ? its.frame : .null
      same = now == was && !now.isNull ? same + 1 : 0
      was = now
      RunLoop.current.run(until: Date().addingTimeInterval(0.15))
    }
  }
  private func keeps(_ name: String) {
    guard let folder = ProcessInfo.processInfo.environment["VALLEY_OUT"] else { return }
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: folder).appendingPathComponent("touch-\(name).png"))
  }
}
