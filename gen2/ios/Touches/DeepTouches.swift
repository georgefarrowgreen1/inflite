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
    let blocks = picture("Three by twelve, in"), row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Third. 238'")).firstMatch
    XCTAssertTrue(row.waitForExistence(timeout: 8))
    row.tap()
    XCTAssertTrue(waits(3) { (blocks.value as? String ?? "").hasPrefix("Third") }, String(describing: blocks.value))
  }

  func testWhatIsCountedIsPickedUnderThePicture() {
    opens("deep-year")
    let climbing = app.buttons["Climbing"].firstMatch
    XCTAssertTrue(climbing.waitForExistence(timeout: 8))
    climbing.tap()
    XCTAssertTrue(waits(4) { told.hasPrefix("press by climb") }, told)
  }

  func testADayIsPulledUp() {
    opens("one-days")
    let monday = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'Monday'")).firstMatch
    XCTAssertTrue(monday.waitForExistence(timeout: 8))
    let foot = monday.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    foot.press(forDuration: 0.05, thenDragTo: foot.withOffset(CGVector(dx: 0, dy: -140)), withVelocity: .slow, thenHoldForDuration: 0.1)
    XCTAssertTrue(waits(4) { told.contains("press days mon:") && !told.contains("mon:0") }, told)
  }

  /// Anywhere over a day is pressed for it to be that tall. A finger there that goes up is the page’s, and no day’s changed by it.
  func testADayIsPressedAndThePageScrollsOverIt() {
    opens("one-days")
    let monday = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'Monday'")).firstMatch
    XCTAssertTrue(monday.waitForExistence(timeout: 8))
    let over = monday.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).withOffset(CGVector(dx: 0, dy: -150))
    over.press(forDuration: 0.05, thenDragTo: over.withOffset(CGVector(dx: 0, dy: -90)), withVelocity: .slow, thenHoldForDuration: 0.1)
    XCTAssertFalse(waits(1) { told.contains("press days") }, told)
    over.tap()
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

  func testAQuestionIsAnAlertAndGoesAsItIsAnswered() {
    opens("sheet-q")
    let ask = app.alerts["Delete this draft?"]
    XCTAssertTrue(ask.waitForExistence(timeout: 8))
    ask.buttons["Keep it"].tap()
    XCTAssertTrue(waits(4) { told.hasPrefix("press keep") }, told)
    XCTAssertFalse(ask.exists)
  }

  func testASessionIsHeldAndCarriedToAnotherDay() {
    opens("kit-month")
    let today = day("Thursday 24 December"), friday = day("Friday 1 January")
    today.press(forDuration: 0.6, thenDragTo: friday, withVelocity: .slow, thenHoldForDuration: 0.2)
    XCTAssertTrue(waits(4) { told.contains("press carry ses_2026-12-24 2027-01-01") }, told)
  }
  func testADayOfTheMonthIsPressed() {
    opens("kit-month")
    day("Tuesday 22 December").tap()
    XCTAssertTrue(waits(4) { told.contains("press month 2026-12-22") }, told)
  }

  func testAStepIsPulledLongerAndHarder() {
    opens("kit-write")
    let all = app.windows.firstMatch, says = app.staticTexts["49 min, hard"]
    XCTAssertTrue(says.waitForExistence(timeout: 8))
    // (the picture’s 250 tall, 14 under its words, and the first of the hard ones is the one that’s picked: 15 minutes along 49)
    let wide = Double(all.frame.width), scale = (wide - 32 - 64) / 49, begins = says.frame.maxY + 14
    let top = all.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: 16 + 16 * scale, dy: begins + 120))
    top.press(forDuration: 0.05, thenDragTo: top.withOffset(CGVector(dx: 0, dy: -50)), withVelocity: .slow, thenHoldForDuration: 0.1)
    XCTAssertTrue(waits(4) { told.contains("press steps set:on:3:") && !told.contains("set:on:3:14:14") }, told)
  }

  private func day(_ name: String, line: UInt = #line) -> XCUIElement {
    let its = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", name + ".")).firstMatch
    XCTAssertTrue(its.waitForExistence(timeout: 8), name, line: line)
    return its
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
