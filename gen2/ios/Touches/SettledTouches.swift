import XCTest

/// Settings’ own pages, as a finger finds them: a row that’s turned on or off anywhere along it, and one that’s one of a few. Each is a made-up page (`-IFGallery`), so nobody answers what’s pressed.
@MainActor final class SettledTouches: XCTestCase {
  private var app = XCUIApplication()

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }

  private func opens(_ name: String) {
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", name]
    app.launch()
  }

  /// Whether it comes to say this, in so many seconds.
  private func says(_ it: XCUIElement, _ said: String, within: TimeInterval) -> Bool {
    let until = Date().addingTimeInterval(within)
    while Date() < until {
      if it.value as? String == said { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.2))
    }
    return false
  }

  /// It turns as it’s pressed, and goes back where it was when nothing says it was kept.
  func testASwitchTurnsAtOnceAndNeverSaysWhatIsntSo() {
    opens("set-chats")
    let turn = app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", "Read receipts")).firstMatch
    XCTAssertTrue(turn.waitForExistence(timeout: 150), "there’s no switch for read receipts")
    XCTAssertEqual(turn.value as? String, "1")
    turn.coordinate(withNormalizedOffset: CGVector(dx: 0.94, dy: 0.5)).tap()
    XCTAssertTrue(says(turn, "0", within: 3), "it didn’t turn")
    XCTAssertTrue(says(turn, "1", within: 10), "it still says what nobody kept")
  }

  /// What can’t be undone is there to be pressed, at the foot of the page, and is called what it is.
  func testTheLastThingOnAPageCanBeReached() {
    opens("set-assistant")
    let end = app.buttons["End its access"]
    XCTAssertTrue(app.staticTexts["Claude"].firstMatch.waitForExistence(timeout: 150))
    for _ in 0..<8 where !end.isHittable { app.swipeUp() }
    XCTAssertTrue(end.isHittable, "it can’t be reached")
    XCTAssertGreaterThanOrEqual(end.frame.height, 43)
  }
}
