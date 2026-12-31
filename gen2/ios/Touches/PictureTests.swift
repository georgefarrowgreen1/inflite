import XCTest

/// A picture opened to look at closely. What’s read off it is the phone’s own work, which a simulator may not do: only that nothing of the picture’s own is lost to it.
@MainActor final class PictureTests: XCTestCase {
  func testAPictureIsOpenedAndPutAway() {
    continueAfterFailure = false
    let app = XCUIApplication()
    app.launchArguments = ["-IFGallery", "mind-photo", "-IFPicture", "1"]
    app.launch()
    let small = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'A poster for the Fell Hundred'")).firstMatch
    XCTAssertTrue(small.waitForExistence(timeout: 20), "there’s no picture to press")
    small.tap()
    let close = app.buttons["Close"].firstMatch
    XCTAssertTrue(close.waitForExistence(timeout: 8), "it didn’t open")
    // (it says what it is, whole, and pressed twice it comes closer and goes back)
    let large = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'A poster for the Fell Hundred'")).firstMatch
    XCTAssertTrue(large.waitForExistence(timeout: 5), "nothing says what it’s of")
    for _ in 1...2 {
      large.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).doubleTap()
      RunLoop.current.run(until: Date().addingTimeInterval(0.8))
      XCTAssertTrue(close.exists, "pressing it twice shut it")
    }
    close.tap()
    XCTAssertTrue(close.waitForNonExistence(timeout: 8), "it wouldn’t shut")
    XCTAssertTrue(small.waitForExistence(timeout: 5))
  }
}
