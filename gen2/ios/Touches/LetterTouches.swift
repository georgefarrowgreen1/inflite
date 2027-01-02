import XCTest

/// Long lists, and what goes with a message, with a finger on them. (Made-up papers, `-IFGallery deep-chat-sending`)
@MainActor final class LetterTouches: XCTestCase {
  private var app = XCUIApplication()

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }

  func testWhatIsGoingIsCarriedToAnotherPlace() {
    opens("deep-chat-sending")
    let first = picture("Photo: The bridge in fog"), from = first.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.6))
    from.press(forDuration: 0.7, thenDragTo: from.withOffset(CGVector(dx: 180, dy: 0)), withVelocity: .slow, thenHoldForDuration: 0.2)
    XCTAssertTrue(waits(4) { told.contains("press send:move put_1:2") }, told)
  }
  func testWhatElseCanBeSentIsAPressAwayAndGoesAway() {
    opens("deep-chat-sending")
    let camera = app.buttons["Camera"].firstMatch
    XCTAssertTrue(camera.waitForExistence(timeout: 8))
    camera.tap()
    XCTAssertTrue(waits(4) { told.contains("press send:camera") }, told)
    app.buttons["Put these away"].firstMatch.tap()
    XCTAssertTrue(waits(4) { !camera.exists }, told)
  }
  func testAnotherOneIsChosenInAList() {
    opens("deep-library-folder-chosen")
    picture("Tiles by the window").tap()
    XCTAssertTrue(waits(4) { told.contains("press pick:tiles") }, told)
  }

  private var told: String { app.staticTexts["heard"].label }
  private func opens(_ name: String, line: UInt = #line) {
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", name, "-IFHeard", "1"]
    app.launch()
    XCTAssertTrue(app.staticTexts["heard"].waitForExistence(timeout: 20), line: line)
    // (as long as it takes to draw itself in)
    RunLoop.current.run(until: Date().addingTimeInterval(0.8))
  }
  private func picture(_ start: String, line: UInt = #line) -> XCUIElement {
    let its = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", start)).firstMatch
    XCTAssertTrue(its.waitForExistence(timeout: 8), "there’s no “\(start)”. Told: \(told)", line: line)
    return its
  }
  private func waits(_ seconds: Double, _ until: () -> Bool) -> Bool {
    let till = Date().addingTimeInterval(seconds)
    while Date() < till {
      if until() { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.1))
    }
    return until()
  }
}
