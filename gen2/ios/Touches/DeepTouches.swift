import XCTest

/// A rebuilt page with a finger on it: the lens goes with it, the words under it are that week’s, and a day’s pulled up to how long there is. (Made-up papers, `-IFGallery deep-training` and the kit’s own)
@MainActor final class DeepTouches: XCTestCase {
  private var app = XCUIApplication()

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }

  func testAWeekOfTrainingIsRead() {
    opens("deep-training")
    let weeks = picture("Training, 26 weeks"), first = weeks.value as? String ?? ""
    XCTAssertFalse(first.isEmpty)
    weeks.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.6)).press(forDuration: 0.05, thenDragTo: weeks.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6)), withVelocity: .slow, thenHoldForDuration: 0)
    XCTAssertTrue(waits(2) { (weeks.value as? String ?? "") != first }, "the lens didn’t move: \(String(describing: weeks.value))")
    XCTAssertTrue(waits(8) { (weeks.value as? String ?? "") == first }, "it didn’t go back to where it opened: \(String(describing: weeks.value))")
  }

  func testARowOfTheTableMovesTheLens() {
    opens("kit-blocks")
    let blocks = picture("Three by twelve"), row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Third. 238'")).firstMatch
    XCTAssertTrue(row.waitForExistence(timeout: 8))
    row.tap()
    XCTAssertTrue(waits(3) { (blocks.value as? String ?? "").hasPrefix("Third") }, String(describing: blocks.value))
  }

  func testADayIsPulledUp() {
    opens("one-days")
    let monday = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'Monday'")).firstMatch
    XCTAssertTrue(monday.waitForExistence(timeout: 8))
    let foot = monday.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    foot.press(forDuration: 0.05, thenDragTo: foot.withOffset(CGVector(dx: 0, dy: -140)), withVelocity: .slow, thenHoldForDuration: 0.1)
    XCTAssertTrue(waits(4) { told.contains("press days mon:") && !told.contains("mon:0") }, told)
  }

  func testARowIsPulledAsideForWhatCanBeDoneWithIt() {
    opens("rows-folder")
    let row = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Tiles by the window'")).firstMatch
    XCTAssertTrue(row.waitForExistence(timeout: 8))
    row.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.5)).press(forDuration: 0.05, thenDragTo: row.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.5)))
    let move = app.buttons["Move"].firstMatch
    XCTAssertTrue(move.waitForExistence(timeout: 3))
    move.tap()
    XCTAssertTrue(waits(4) { told.hasPrefix("press move:tiles") }, told)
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
