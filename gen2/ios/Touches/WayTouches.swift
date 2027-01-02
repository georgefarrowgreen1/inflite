import XCTest

/// Signing in a step at a time: the one that’s pressed, typed into and left by a pull from the edge (`way-*`, made up). What the web page would have been told is read back.
@MainActor final class WayTouches: XCTestCase {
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
  private var told: String { app.staticTexts["heard"].label }
  private func says(_ words: String) -> Bool {
    let its = NSPredicate(format: "label CONTAINS %@", words)
    return XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: its, object: app.staticTexts["heard"])], timeout: 8) == .completed
  }

  /// Whoever at Apple looks at it gets in by these.
  func testGettingBackInWithARecoveryKey() {
    opens("way-recover")
    let key = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'A recovery key'")).firstMatch
    XCTAssertTrue(key.waitForExistence(timeout: 20))
    key.tap()
    XCTAssertTrue(says("press open:A recovery key"), told)
    opens("way-key-wrong")
    let field = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'Recovery key' AND elementType IN %@", [XCUIElement.ElementType.textField.rawValue, XCUIElement.ElementType.textView.rawValue])).firstMatch
    XCTAssertTrue(field.waitForExistence(timeout: 20))
    field.tap()
    field.typeText("AB-CD")
    XCTAssertTrue(says("press type:made-2 AB-CD"), told)
    // (the button’s over the keyboard, which goes as it’s pressed: the web page is what has the keys then, or there’d be no passkey. The field says last that they’ve gone on from it)
    app.buttons["Get back in"].tap()
    XCTAssertTrue(says("press type:made-2:out"), told)
    XCTAssertTrue(app.keyboards.firstMatch.waitForNonExistence(timeout: 5), "a field still has the keys")
    app.buttons["Get back in"].tap()
    XCTAssertTrue(says("press act:Get back in"), told)
  }
  func testGoingBackByAPullOrByTheButton() {
    opens("way-key")
    let back = app.buttons["Back"]
    XCTAssertTrue(back.waitForExistence(timeout: 20))
    back.tap()
    XCTAssertTrue(says("press act:Back"), told)
    opens("way-phone")
    XCTAssertTrue(app.buttons["Back"].waitForExistence(timeout: 20))
    let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.01, dy: 0.4)), to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.7, dy: 0.4))
    from.press(forDuration: 0.05, thenDragTo: to)
    XCTAssertTrue(says("press act:Back"), told)
  }
}
