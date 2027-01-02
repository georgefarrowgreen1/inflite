import XCTest

/// A day’s hours and a warning’s bar with a finger on them, and what’s waiting for a yes: what’s said goes with the finger, and a switch and a yes are for what’s on the screen. (Made-up papers, `-IFGallery near-day` and its kind)
@MainActor final class NearTouches: XCTestCase {
  private var app = XCUIApplication()

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }

  func testTheHoursOfADayAreRead() { slides("near-day", "Saturday, hour by hour", from: 0.2, to: 0.6) }
  func testAWarningIsReadAlongItsBar() { slides("near-warn", "In force", from: 0.15, to: 0.7) }

  func testASwitchIsTurnedAndAYesIsPressed() {
    opens("near-yes")
    let ride = app.switches["near-yes-s1"].firstMatch
    XCTAssertTrue(ride.waitForExistence(timeout: 8))
    ride.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).tap()
    XCTAssertTrue(waits(4) { told.contains("press s1 off") }, told)
    app.buttons["Do all 3"].firstMatch.tap()
    XCTAssertTrue(waits(4) { told.contains("press yes:go") }, told)
  }

  func testATimeToLeaveIsMovedAndPressed() {
    opens("near-way")
    let leave = app.descendants(matching: .any)["near-way-leave"].firstMatch
    XCTAssertTrue(leave.waitForExistence(timeout: 8))
    let first = leave.value as? String ?? ""
    leave.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.3)).press(forDuration: 0.05, thenDragTo: leave.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.3)))
    XCTAssertTrue(waits(3) { (leave.value as? String ?? "") != first }, "it’s still \(first)")
    let time = String((leave.value as? String ?? "").prefix(5))
    app.buttons["near-way-go"].firstMatch.tap()
    XCTAssertTrue(waits(4) { told.contains("press way:go \(time)") }, told)
  }
  func testSomethingNewIsMovedInItsDay() {
    opens("near-add")
    let block = app.descendants(matching: .any)["near-add-block"].firstMatch
    XCTAssertTrue(block.waitForExistence(timeout: 8))
    let middle = block.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    middle.press(forDuration: 0.05, thenDragTo: middle.withOffset(CGVector(dx: 0, dy: 42)), withVelocity: .slow, thenHoldForDuration: 0.1)
    XCTAssertTrue(waits(4) { told.contains("press type:Starts 1") && !told.contains("type:Starts 13:00") }, told)
  }
  func testOneIsPutDownFurtherAlong() {
    opens("near-order")
    let row = app.switches["Birthdays"].firstMatch
    XCTAssertTrue(row.waitForExistence(timeout: 8))
    // (its grip is to the left of it)
    let grip = row.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5)).withOffset(CGVector(dx: -26, dy: 0))
    grip.press(forDuration: 0.1, thenDragTo: grip.withOffset(CGVector(dx: 0, dy: 110)), withVelocity: .slow, thenHoldForDuration: 0.1)
    XCTAssertTrue(waits(4) { told.contains("press order:0 birthdays:") }, told)
  }

  /// Along it a little at a time: what’s said is another hour’s, and it goes back to where it opened.
  private func slides(_ name: String, _ start: String, from: Double, to: Double, line: UInt = #line) {
    opens(name, line: line)
    let its = picture(start, line: line), first = its.value as? String ?? ""
    XCTAssertFalse(first.isEmpty, line: line)
    its.coordinate(withNormalizedOffset: CGVector(dx: from, dy: 0.6)).press(forDuration: 0.05, thenDragTo: its.coordinate(withNormalizedOffset: CGVector(dx: to, dy: 0.6)), withVelocity: .slow, thenHoldForDuration: 0)
    XCTAssertTrue(waits(2) { (its.value as? String ?? "") != first }, "it’s still \(String(describing: its.value))", line: line)
    XCTAssertTrue(waits(8) { (its.value as? String ?? "") == first }, "it didn’t go back: \(String(describing: its.value))", line: line)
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
