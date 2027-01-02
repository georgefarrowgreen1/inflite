import XCTest

/// A message in a chat, held, pulled and pressed as somebody would. Each page is made up (`-IFGallery chat`), so nothing answers: what the web page would have been told is read back.
@MainActor final class ChatTouches: XCTestCase {
  private var app = XCUIApplication()

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }

  private func open(_ name: String, sees words: String, line: UInt = #line) {
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", name, "-IFHeard", "1"]
    app.launch()
    XCTAssertTrue(its(words).waitForExistence(timeout: 20), "“\(words)” isn’t there", line: line)
    // (what’s just come can’t be pressed until it’s been there a moment)
    wait(1)
  }

  // MARK: - Held

  /// The six and the plus, and the first and the last of what can be done; pressed beside them it’s shut, and nothing’s said.
  func testAMessageIsHeld() {
    open("chat", sees: "Look at this")
    hold("Look at this")
    for name in ["Love", "Yes", "Funny", "Surprised", "Sad", "Thanks", "Another emoji", "Reply", "Hide it for me", "More"] { XCTAssertTrue(button(name).isHittable, "“\(name)” can’t be pressed") }
    XCTAssertTrue(button("Love").isSelected, "what they’ve given isn’t lit")
    beside()
    XCTAssertTrue(button("Reply").waitForNonExistence(timeout: 5), "it stayed open")
    XCTAssertEqual(told, "nothing")
  }

  /// One press gives it; and the one that’s theirs already is taken off.
  func testAReactionIsGivenAndTakenOff() {
    open("chat", sees: "Look at this")
    hold("Look at this")
    button("Funny").tap()
    XCTAssertTrue(says("press mark:m4 😂"), told)
    XCTAssertTrue(button("Reply").waitForNonExistence(timeout: 5), "it stayed open")
    // (nobody says it was done, so after four seconds it’s as it was: Love)
    wait(4.5)
    hold("Look at this")
    button("Love").tap()
    XCTAssertTrue(says("press mark:m4 "), told)
  }

  func testWhatsBehindMore() {
    open("chat", sees: "Look at this")
    hold("Look at this")
    XCTAssertFalse(button("Report").exists)
    button("More").tap()
    XCTAssertTrue(button("Report").waitForExistence(timeout: 5))
    XCTAssertFalse(button("Send on").exists)
    button("Back").tap()
    XCTAssertTrue(button("Send on").waitForExistence(timeout: 5))
    button("More").tap()
    button("Select text").tap()
    XCTAssertTrue(app.navigationBars["Select text"].waitForExistence(timeout: 5))
    button("Done").tap()
    XCTAssertEqual(told, "nothing", "taking part of one is nobody else’s to know")
  }

  /// It can’t be brought back, so it’s asked about first.
  func testItsHiddenOnlyOnceTheyreSure() {
    open("chat", sees: "Look at this")
    hold("Look at this")
    button("Hide it for me").tap()
    XCTAssertTrue(button("Hide it").waitForExistence(timeout: 5), "nothing’s asked")
    // (from iOS 26 it’s put away by pressing beside it, where there’s no Cancel)
    if button("Cancel").exists { button("Cancel").tap() } else { beside() }
    XCTAssertTrue(button("Hide it").waitForNonExistence(timeout: 5))
    XCTAssertEqual(told, "nothing")
    hold("Look at this")
    button("Hide it for me").tap()
    XCTAssertTrue(button("Hide it").waitForExistence(timeout: 5))
    button("Hide it").tap()
    XCTAssertTrue(says("press hide:m4"), told)
  }

  /// The keyboard goes as it’s held, and all of it’s on the screen, one over another.
  func testHeldWithTheKeyboardUp() {
    open("chat", sees: "Yes. Bring proper boots")
    app.descendants(matching: .any).matching(NSPredicate(format: "label == %@ AND (elementType == %d OR elementType == %d)", "Message", XCUIElement.ElementType.textView.rawValue, XCUIElement.ElementType.textField.rawValue)).firstMatch.tap()
    XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 8), "there’s no keyboard")
    wait(1)
    hold("Yes. Bring proper boots")
    XCTAssertTrue(app.keyboards.firstMatch.waitForNonExistence(timeout: 5), "the keyboard’s still up")
    wait(1)
    let screen = app.windows.firstMatch.frame, six = button("Love").frame, first = button("Reply").frame, last = button("More").frame
    XCTAssertTrue(screen.contains(six) && screen.contains(last), "\(six) and \(last) on \(screen)")
    XCTAssertGreaterThan(first.minY - six.maxY, 50, "the message isn’t between them")
  }

  // MARK: - Answered

  func testItsPulledToAnswerIt() {
    open("chat", sees: "Yes. Bring proper boots")
    let it = its("Yes. Bring proper boots")
    pull(it, by: 30)
    wait(0.5)
    XCTAssertEqual(told, "nothing", "it wasn’t pulled far enough")
    pull(it, by: 110)
    XCTAssertTrue(says("press answer:m6"), told)
    XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 8), "the box hasn’t the cursor")
  }

  func testAnsweringIsStopped() {
    open("chat-answer", sees: "Answering Sam")
    button("Don’t answer it").tap()
    XCTAssertTrue(says("press answer:off"), told)
  }

  /// Scrolled by a finger that’s on a bubble: it scrolls, and nothing’s held or answered.
  func testItStillScrolls() {
    open("chat-long", sees: "The far one it is, then")
    let it = its("The far one it is, then")
    XCTAssertTrue(it.isHittable)
    let from = it.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.8))
    let up = app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4))
    from.press(forDuration: 0.05, thenDragTo: from.withOffset(CGVector(dx: 0, dy: 90)))
    for _ in 0..<2 { up.press(forDuration: 0.05, thenDragTo: up.withOffset(CGVector(dx: 0, dy: 300))) }
    wait(1)
    XCTAssertFalse(it.isHittable, "it hasn’t moved")
    XCTAssertFalse(button("Reply").exists)
    XCTAssertFalse(told.contains("answer:"), told)
  }

  /// What it answers is at the other end of a long chat: that’s gone to, stays there, and they’ve left the newest.
  func testAQuoteIsGoneTo() {
    open("chat-long", sees: "The far one it is, then")
    // (the quote’s the top of the bubble, which is heard as one thing)
    its("The far one it is, then").coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.3)).tap()
    XCTAssertTrue(says("press foot off"), told)
    let first = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Which hut is it")).firstMatch
    wait(2)
    XCTAssertTrue(first.isHittable, "it isn’t there, or was there and went")
    XCTAssertTrue(button("Newest messages").exists)
  }

  // MARK: - What’s pressed as well

  /// A picture is pressed to open it, and held for the same as anything else: the one never does the other.
  func testAPictureIsPressedOrHeld() {
    open("chat-long", sees: "The far one it is, then")
    let picture = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Picture'")).firstMatch
    if !picture.isHittable { app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.4)).press(forDuration: 0.05, thenDragTo: app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.7))) }
    wait(1)
    picture.press(forDuration: 1.2)
    XCTAssertTrue(button("Love").waitForExistence(timeout: 5), "it isn’t held")
    XCTAssertFalse(told.contains("see:"), "it opened as well: \(told)")
    beside()
    XCTAssertTrue(button("Love").waitForNonExistence(timeout: 5))
    picture.tap()
    XCTAssertTrue(says("press see:l58"), told)
  }

  func testAPlanIsHeldAndNotPressed() {
    open("chat-long", sees: "The far one it is, then")
    let title = app.buttons.matching(NSPredicate(format: "label CONTAINS 'The hut'")).firstMatch
    for it in [title, button("I’m in")] {
      it.press(forDuration: 1.2)
      XCTAssertTrue(button("Love").waitForExistence(timeout: 5), "it isn’t held")
      XCTAssertEqual(told, "nothing", "it was pressed as well")
      beside()
      XCTAssertTrue(button("Love").waitForNonExistence(timeout: 5))
      wait(0.5)
    }
    button("I’m in").tap()
    XCTAssertTrue(says("press yes:l59"), told)
  }

  // MARK: -

  private func hold(_ words: String, line: UInt = #line) {
    its(words).press(forDuration: 1)
    XCTAssertTrue(button("Hide it for me").waitForExistence(timeout: 5), "“\(words)” isn’t held", line: line)
    wait(0.7)
  }
  private func pull(_ it: XCUIElement, by far: CGFloat) {
    let from = it.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.8))
    from.press(forDuration: 0.05, thenDragTo: from.withOffset(CGVector(dx: far, dy: 0)), withVelocity: .slow, thenHoldForDuration: 0.3)
  }
  private func beside() { app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.1)).tap() }
  private func wait(_ seconds: Double) { RunLoop.current.run(until: Date().addingTimeInterval(seconds)) }
  private func button(_ label: String) -> XCUIElement { app.buttons.matching(NSPredicate(format: "label == %@", label)).firstMatch }
  private func its(_ words: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ AND identifier != 'heard'", words)).firstMatch }
  private var told: String { app.staticTexts["heard"].label }
  private func says(_ words: String) -> Bool {
    let till = Date().addingTimeInterval(5)
    while Date() < till {
      if app.staticTexts["heard"].exists, told == words { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.2))
    }
    return false
  }
}
