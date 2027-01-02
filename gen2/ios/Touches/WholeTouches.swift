import XCTest

/// Pictures over the whole screen and a finger along a map, as somebody would. Each is made up (`-IFGallery whole-view`), so nothing answers: what the web page would have been told is read back.
@MainActor final class WholeTouches: XCTestCase {
  private var app = XCUIApplication()

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }
  private func open(_ name: String) {
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", name, "-IFHeard", "1"]
    app.launch()
  }
  private var told: String { app.staticTexts["heard"].label }
  private func says(_ words: String) -> Bool {
    let its = NSPredicate(format: "label CONTAINS %@", words)
    return XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: its, object: app.staticTexts["heard"])], timeout: 6) == .completed
  }

  /// Swept to the next, pressed for its buttons to go and to come back, and pulled down to put it away.
  func testAPictureIsSweptPressedAndPulledAway() {
    open("whole-view")
    let first = app.images["The lake at six, Ada Lind, Saturday"]
    XCTAssertTrue(first.waitForExistence(timeout: 20))
    XCTAssertTrue(app.buttons["Close"].waitForExistence(timeout: 5))
    app.swipeLeft()
    XCTAssertTrue(app.images["From the top, Ada Lind, Saturday"].waitForExistence(timeout: 5))
    XCTAssertTrue(says("press view above"), told)
    // (let it come to rest: a finger on one that’s still going only stops it)
    RunLoop.current.run(until: Date().addingTimeInterval(1))
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    XCTAssertTrue(app.buttons["Close"].waitForNonExistence(timeout: 5), "its buttons stayed. \(told). \(app.debugDescription.replacingOccurrences(of: "\n", with: " / ").prefix(9000))")
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    XCTAssertTrue(app.buttons["Close"].waitForExistence(timeout: 5))
    let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4)), to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.85))
    from.press(forDuration: 0.05, thenDragTo: to)
    XCTAssertTrue(says("press close"), told)
  }
  func testAMapIsPutAway() {
    open("whole-map")
    XCTAssertTrue(app.staticTexts["River loop"].waitForExistence(timeout: 20))
    app.buttons["Close"].tap()
    XCTAssertTrue(says("press close"), told)
  }
  /// What the letter says is there to be read by whoever’s listening, and its link is told to the page and goes nowhere by itself.
  func testALetterIsReadAndItsLinkIsOnlyTold() {
    open("whole-letter")
    let link = app.webViews.links["Change the time"]
    XCTAssertTrue(link.waitForExistence(timeout: 30))
    link.tap()
    XCTAssertTrue(says("press framed https://example.test/change"), told)
    XCTAssertEqual(app.state, .runningForeground)
  }
}
