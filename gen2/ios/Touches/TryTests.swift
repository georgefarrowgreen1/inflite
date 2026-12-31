import XCTest

/// (for finding out what a press on the menu reaches)
@MainActor final class TryTests: XCTestCase {
  func testEach() {
    continueAfterFailure = true
    for n in 0...8 {
      let app = XCUIApplication()
      XCUIDevice.shared.orientation = .portrait
      app.launchArguments = ["-IFGallery", "library-quiet", "-IFHeard", "1", "-IFTry", "\(n)"]
      app.launch()
      let ask = app.buttons["Ask"]
      _ = ask.waitForExistence(timeout: 20)
      wait(3)
      let at = ask.frame, can = ask.isHittable, people = app.buttons["People"].isHittable
      let middle = app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: at.midX, dy: at.midY))
      middle.tap()
      wait(1.5)
      let told = app.staticTexts["heard"].exists ? app.staticTexts["heard"].label : "?"
      app.buttons["Fitness"].coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
      wait(1.5)
      let next = app.staticTexts["heard"].exists ? app.staticTexts["heard"].label : "?"
      XCTFail("TRY \(n): ask \(at) hittable \(can), people \(people); pressed ask, told \(told); pressed fitness, told \(next)")
      if n == 0 { for one in app.buttons.allElementsBoundByIndex where one.frame.intersects(at) { XCTFail("UNDER \(one.label) \(one.frame) \(one.isHittable)") } }
      app.terminate()
    }
  }
  private func wait(_ s: Double) { RunLoop.current.run(until: Date().addingTimeInterval(s)) }
}
