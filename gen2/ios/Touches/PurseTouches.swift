import XCTest

/// Money with a finger on it: the glass goes along the months and comes back to this one, and the line between two who share a bill is told where it’s let go. (Made-up papers, `-IFGallery money-months` and its kind)
@MainActor final class PurseTouches: XCTestCase {
  private var app = XCUIApplication()

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }

  func testTheMonthsAreRead() {
    opens("money-months")
    let months = app.descendants(matching: .any)["purse-months"].firstMatch
    XCTAssertTrue(months.waitForExistence(timeout: 8))
    let first = months.value as? String ?? ""
    months.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.6)).press(forDuration: 0.05, thenDragTo: months.coordinate(withNormalizedOffset: CGVector(dx: 0.25, dy: 0.6)))
    XCTAssertTrue(waits(2) { (months.value as? String ?? "") != first }, "it’s still \(first)")
    XCTAssertTrue(app.staticTexts["More went out than came in"].firstMatch.exists)
    XCTAssertTrue(waits(8) { (months.value as? String ?? "") == first }, "it didn’t go back")
    app.buttons["August went £50 over"].firstMatch.tap()
    XCTAssertTrue(waits(2) { (months.value as? String ?? "").hasPrefix("August") }, "\(String(describing: months.value))")
  }

  func testTheLineBetweenTwoIsToldWhereItsLetGo() {
    opens("money-bill")
    let split = app.descendants(matching: .any)["purse-split"].firstMatch
    XCTAssertTrue(split.waitForExistence(timeout: 8))
    split.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).press(forDuration: 0.05, thenDragTo: split.coordinate(withNormalizedOffset: CGVector(dx: 0.75, dy: 0.5)))
    XCTAssertTrue(waits(4) { told.contains("press split 1") }, told)
    app.buttons["I’ve paid it"].firstMatch.tap()
    XCTAssertTrue(waits(4) { told.contains("press pay") }, told)
  }

  func testWhatElseCanBeDoneIsInAMenu() {
    opens("money-bill")
    app.buttons["More"].firstMatch.tap()
    let paid = app.buttons["Ben Nolan paid it"].firstMatch
    XCTAssertTrue(paid.waitForExistence(timeout: 4))
    paid.tap()
    XCTAssertTrue(waits(4) { told.contains("press by:acc_ben") }, told)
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
  private func waits(_ seconds: Double, _ until: () -> Bool) -> Bool {
    let till = Date().addingTimeInterval(seconds)
    while Date() < till {
      if until() { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.1))
    }
    return until()
  }
}
