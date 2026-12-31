import XCTest

/// Fitness’s Shape, Power, Race and Ride, with a finger on them: what’s slid goes with it and the page doesn’t, and what’s pressed is said once. (A made-up paper, `-IFGallery fits`)
@MainActor final class FitsLinesTouches: XCTestCase {
  private var app = XCUIApplication()

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }

  func testTheGlassGoesAlongTheirShapeAndThePageDoesNot() {
    opens("shape")
    let lines = picture("Fitness 44, up 10")
    slides(lines, from: 0.75, to: 0.2, at: 0.6, holds: 0)
    // (let go, it’s there a moment, and then it’s today’s again)
    XCTAssertTrue(told.hasPrefix("press page shape"), "the page turned under a finger that was on the lines. Told: \(told)")
    XCTAssertTrue(waits(6) { (lines.value as? String ?? "").isEmpty }, "it didn’t go back to today: \(String(describing: lines.value))")
    // (a tap reads one day)
    lines.coordinate(withNormalizedOffset: CGVector(dx: 0.97, dy: 0.6)).tap()
    XCTAssertTrue(waits(2) { (lines.value as? String ?? "").contains("January, fitness") }, "a tap didn’t read a day: \(String(describing: lines.value))")
    // (six months is another picture, and it’s here already)
    app.buttons["6 months"].firstMatch.tap()
    XCTAssertTrue(waits(4) { !lines.exists }, "it’s still eight weeks")
  }

  func testUnderTheLinesTheSamePullTurnsThePage() {
    opens("shape")
    let title = words("Fitter than in November")
    title.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5)).press(forDuration: 0.05, thenDragTo: title.coordinate(withNormalizedOffset: CGVector(dx: 0.1, dy: 0.5)))
    XCTAssertTrue(says("press page power"), told)
  }

  func testAPetalIsRead() {
    opens("power")
    let petal = app.buttons.matching(NSPredicate(format: "label BEGINSWITH '5 minutes, 296'")).firstMatch
    XCTAssertTrue(petal.waitForExistence(timeout: 8))
    petal.tap()
    XCTAssertTrue(words("Your best in the last year is 322 W").waitForExistence(timeout: 4), "it didn’t say what it could be")
    XCTAssertTrue(petal.isSelected)
    petal.tap()
    XCTAssertTrue(words("Made for the long ones").waitForExistence(timeout: 4), "it didn’t go back to all six")
  }

  func testWhatWouldHelpIsAdded() {
    opens("power")
    let add = app.buttons["Add it to Tuesday"].firstMatch
    XCTAssertTrue(add.waitForExistence(timeout: 8))
    brings(add)
    add.tap()
    XCTAssertTrue(says("press add"), told)
  }

  func testAWeekIsReadAndTheRaceOpens() {
    opens("race")
    let weeks = picture("The weeks")
    XCTAssertTrue((weeks.value as? String ?? "").hasPrefix("This week"), String(describing: weeks.value))
    weeks.coordinate(withNormalizedOffset: CGVector(dx: 0.03, dy: 0.5)).tap()
    XCTAssertTrue(waits(2) { (weeks.value as? String ?? "").hasPrefix("Week of 23 November") }, String(describing: weeks.value))
    XCTAssertTrue(waits(6) { (weeks.value as? String ?? "").hasPrefix("This week") }, "it didn’t go back to this week")
    slides(weeks, from: 0.8, to: 0.3, at: 0.5, holds: 0)
    XCTAssertTrue(told.hasPrefix("press page race"), "the page turned under a finger that was on the weeks. Told: \(told)")
    // (the bar’s Race and Ride have these names in what they say, and are there already)
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'Fells Century' AND NOT label BEGINSWITH 'Race,'")).firstMatch.tap()
    XCTAssertTrue(says("go /fitness/races/rac_fells"), told)
  }

  func testAFingerGoesAlongTheHills() {
    opens("ride")
    let hills = picture("Along the way")
    brings(hills)
    XCTAssertEqual(hills.value as? String, "All of it")
    slides(hills, from: 0.1, to: 0.55, at: 0.4, holds: 0.2)
    XCTAssertTrue(waits(3) { (hills.value as? String ?? "").contains("your best before this") }, String(describing: hills.value))
    let was = hills.value as? String
    // (it stays where it’s let go, until its words are pressed)
    RunLoop.current.run(until: Date().addingTimeInterval(1.6))
    XCTAssertEqual(hills.value as? String, was)
    XCTAssertTrue(told.hasPrefix("press page ride"), "the page turned under a finger that was on the hills. Told: \(told)")
    app.buttons.matching(NSPredicate(format: "label CONTAINS ' km in'")).firstMatch.tap()
    XCTAssertTrue(waits(3) { hills.value as? String == "All of it" }, "it didn’t go back to all of it")
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'River loop' AND NOT label BEGINSWITH 'Ride,'")).firstMatch.tap()
    XCTAssertTrue(says("go /fitness/activities/itm_l0"), told)
  }

  func testHowItFeltIsSaidOnce() {
    opens("ride")
    let felt = picture("How did it feel?")
    brings(felt)
    slides(felt, from: 0.1, to: 0.97, at: 0.75, holds: 0.1)
    XCTAssertTrue(says("press felt:itm_l0"), told)
    let was = told
    // (to where it is already: there’s nothing more to say)
    slides(felt, from: 0.8, to: 0.97, at: 0.75, holds: 0.1)
    RunLoop.current.run(until: Date().addingTimeInterval(0.8))
    XCTAssertEqual(told, was)
  }

  // MARK: -

  private var told: String { app.staticTexts["heard"].label }

  private func opens(_ page: String, line: UInt = #line) {
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", "fits", "-IFOpen", page, "-IFHeard", "1"]
    app.launch()
    XCTAssertTrue(app.staticTexts["heard"].waitForExistence(timeout: 20), line: line)
    XCTAssertTrue(says("press page \(page)"), "it didn’t open there. Told: \(told)", line: line)
    // (as long as it takes to draw itself in)
    RunLoop.current.run(until: Date().addingTimeInterval(0.8))
  }
  /// All of a picture is one thing, found by how what’s said of it begins.
  private func picture(_ start: String, line: UInt = #line) -> XCUIElement {
    let its = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", start)).firstMatch
    XCTAssertTrue(its.waitForExistence(timeout: 8), "there’s no “\(start)”. Told: \(told)", line: line)
    return its
  }
  private func words(_ text: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ AND identifier != 'heard'", text)).firstMatch }

  private func slides(_ its: XCUIElement, from: Double, to: Double, at y: Double, holds: Double) {
    let begins = its.coordinate(withNormalizedOffset: CGVector(dx: from, dy: y)), ends = its.coordinate(withNormalizedOffset: CGVector(dx: to, dy: y))
    begins.press(forDuration: 0.05, thenDragTo: ends, withVelocity: .slow, thenHoldForDuration: holds)
  }
  /// Up from under the menu.
  private func brings(_ its: XCUIElement) {
    for _ in 0..<4 where its.frame.maxY > app.frame.height - 130 {
      let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.02, dy: 0.7)), to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.02, dy: 0.45))
      from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .slow, thenHoldForDuration: 0.2)
    }
  }
  private func says(_ start: String) -> Bool { waits(6) { told.hasPrefix(start) } }
  private func waits(_ seconds: Double, _ until: () -> Bool) -> Bool {
    let till = Date().addingTimeInterval(seconds)
    while Date() < till {
      if until() { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.1))
    }
    return until()
  }
}
