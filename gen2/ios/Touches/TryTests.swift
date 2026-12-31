import XCTest

/// (for finding out what a press on the menu reaches)
@MainActor final class TryTests: XCTestCase {
  private var app = XCUIApplication()
  private let names = ["Today", "People", "Fitness", "Library", "Ask"]

  func testUpright() {
    continueAfterFailure = true
    for n in 0...5 {
      begin(n)
      let start = can()
      touch("People")
      let one = told(), second = can()
      touch("Library")
      let two = told(), third = can()
      let ask = app.buttons["Ask"].firstMatch, frame = ask.frame
      let under = app.buttons.allElementsBoundByIndex.filter { $0.frame.intersects(frame) }.map { "\($0.label.prefix(14)) \($0.isHittable)" }.joined(separator: ", ")
      ask.tap()
      wait(1.5)
      let its = told()
      touch("Ask")
      XCTFail("TRY \(n) upright: start \(start); touched People \(one) \(second); touched Library \(two) \(third); under Ask: \(under); its own tap on Ask: \(its); touched Ask: \(told())")
      app.terminate()
    }
  }

  func testOnItsSide() {
    continueAfterFailure = true
    for n in 0...5 {
      begin(n)
      XCUIDevice.shared.orientation = .landscapeLeft
      wait(3)
      let start = can()
      app.buttons["Library"].firstMatch.tap()
      wait(1.5)
      let its = told()
      touch("People")
      XCTFail("TRY \(n) side: \(app.frame.size) start \(start); its own tap on Library: \(its); touched People: \(told()) \(can())")
      XCUIDevice.shared.orientation = .portrait
      app.terminate()
    }
  }

  private func begin(_ n: Int) {
    XCUIDevice.shared.orientation = .portrait
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", "all", "-IFTry", "\(n)"]
    app.launch()
    _ = app.buttons["Ask"].firstMatch.waitForExistence(timeout: 20)
    wait(3)
  }
  /// Which of the menu’s are found by looking at the point they’re at.
  private func can() -> String { names.map { app.buttons[$0].firstMatch.exists ? (app.buttons[$0].firstMatch.isHittable ? "y" : "n") : "-" }.joined() }
  /// A finger in the middle of it, whatever is said to be there.
  private func touch(_ name: String) {
    let at = app.buttons[name].firstMatch.frame
    app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: at.midX, dy: at.midY)).tap()
    wait(2)
  }
  private func told() -> String { app.staticTexts["heard"].exists ? app.staticTexts["heard"].label : "?" }
  private func wait(_ s: Double) { RunLoop.current.run(until: Date().addingTimeInterval(s)) }
}
