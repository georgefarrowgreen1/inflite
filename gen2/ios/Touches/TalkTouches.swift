import XCTest

/// The line at the foot of Ask’s pages, what’s over it, and what’s been said so far, used as somebody would. Each page is made up (`-IFGallery talk-1`), so nothing answers: what the web page would have been told is read back.
@MainActor final class TalkTouches: XCTestCase {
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
    RunLoop.current.run(until: Date().addingTimeInterval(1))
  }

  // MARK: - The foot

  func testGoldIsPressed() {
    open("talk-1", sees: "Yes, if you’re out by 7:20")
    button("Put the ride in my week").tap()
    XCTAssertTrue(says("press keep"), told)
  }

  /// What’s typed is asked, and until it has been there’s no gold to press by mistake.
  func testTheLineIsTypedIn() {
    open("talk-1", sees: "Yes, if you’re out by 7:20")
    let gold = button("Put the ride in my week")
    XCTAssertTrue(gold.exists)
    field.tap()
    XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 8), "there’s no keyboard")
    XCTAssertTrue(gold.waitForNonExistence(timeout: 4), "gold’s there with the keyboard up")
    XCTAssertTrue(button("What about nine?").waitForExistence(timeout: 4), "nothing’s offered over the keyboard")
    // (the title and what’s lit are both still seen)
    XCTAssertTrue(its("Long ride").isHittable, "what would go in can’t be seen")
    app.typeText("What about nine")
    XCTAssertTrue(button("Clear what you’ve typed").waitForExistence(timeout: 4))
    app.swipeDown()
    XCTAssertFalse(gold.exists, "gold came back with something typed and not asked")
    button("Clear what you’ve typed").tap()
    XCTAssertTrue(gold.waitForExistence(timeout: 5), "gold didn’t come back")

    field.tap()
    app.typeText("What about nine")
    button("Ask what you’ve typed").tap()
    XCTAssertTrue(says("press say What about nine"), told)
    XCTAssertTrue(app.keyboards.firstMatch.waitForNonExistence(timeout: 5), "the keyboard’s still up")
  }

  func testAQuietOneIsPressed() {
    open("talk-5", sees: "It’s in your week")
    button("Put it back").tap()
    XCTAssertTrue(says("press undo"), told)
  }

  func testWhatItsDoingIsStopped() {
    open("talk-10", sees: "Sending to Ben")
    button("Stop").tap()
    XCTAssertTrue(says("press stop"), told)
  }

  /// Once it’s being kept, it can’t be kept again.
  func testGoldThatsBeenPressedIsntPressedAgain() {
    open("talk-11", sees: "Yes, if you’re out by 7:20")
    XCTAssertFalse(button("Keeping").isEnabled)
  }

  /// A thumb finds it without looking, so it’s in one place whatever page they’re on.
  func testTheOrbIsWhereItWas() {
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", "today"]
    app.launch()
    let menu = app.buttons["Ask"].firstMatch
    XCTAssertTrue(menu.waitForExistence(timeout: 20))
    RunLoop.current.run(until: Date().addingTimeInterval(1))
    let was = menu.frame
    open("talk-1", sees: "Yes, if you’re out by 7:20")
    let now = app.buttons["Ask, about Saturday"].firstMatch.frame
    // (it’s wider here, with the microphone in it, and ends where the menu’s does)
    XCTAssertEqual(now.midY, was.midY, accuracy: 1)
    XCTAssertEqual(now.maxX, was.maxX, accuracy: 1)
  }

  func testEveryButtonIsLargeEnough() {
    for name in ["talk-1", "talk-4", "talk-5", "talk-10"] {
      open(name, sees: "You said")
      for its in app.buttons.allElementsBoundByIndex where its.exists && its.isHittable {
        XCTAssertGreaterThanOrEqual(its.frame.height, 43.5, "“\(its.label)” on \(name)")
        XCTAssertGreaterThanOrEqual(its.frame.width, 43.5, "“\(its.label)” on \(name)")
      }
    }
  }

  // MARK: - What’s been said

  func testWhatsBeenSaidIsOpenedFromTheTop() {
    open("talk-4", sees: "Eight works")
    button("Said so far").tap()
    let row = its("Can I still get my long ride in?")
    XCTAssertTrue(row.waitForExistence(timeout: 5))
    // (nothing’s lost by looking: it shuts, and the page is as it was)
    button("Done").tap()
    XCTAssertTrue(button("Done").waitForNonExistence(timeout: 5))
    XCTAssertTrue(button("Put it in at eight").waitForExistence(timeout: 5))
  }

  func testWhatsBeenSaidIsOpenedFromTheirWords() {
    open("talk-4", sees: "Eight works")
    button("You said: That’s early. A shorter one?").tap()
    let row = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Can I still get my long ride in?")).firstMatch
    XCTAssertTrue(row.waitForExistence(timeout: 5))
    RunLoop.current.run(until: Date().addingTimeInterval(0.8))
    row.tap()
    XCTAssertTrue(says("press was:m1"), told)
    XCTAssertTrue(button("Done").waitForNonExistence(timeout: 5), "it stayed open")
  }

  /// Before there’s anything else that was said, what’s in the corner on other pages is behind their words.
  func testTheirWordsAreHeld() {
    open("talk-1", sees: "Yes, if you’re out by 7:20")
    XCTAssertFalse(button("Said so far").exists)
    its("You said: Can I still get my long ride in?").press(forDuration: 1.2)
    let new = button("Start something new")
    XCTAssertTrue(new.waitForExistence(timeout: 5))
    new.tap()
    XCTAssertTrue(says("press new"), told)
  }

  /// A figure that’s held shows what it comes from. Pressed beside it, or on its own button, it goes back; and the page isn’t gone to until it’s asked for.
  func testAFigureIsHeld() {
    open("mind-held", sees: "Yes, if you’re out by 7:30")
    let from = button("Open Ada’s email")
    for back in ["Close", ""] {
      XCTAssertFalse(from.exists, "it’s open before it’s held")
      its("Yes, if you’re out by 7:30").press(forDuration: 1.2)
      XCTAssertTrue(from.waitForExistence(timeout: 5), "nothing’s shown of where 7:30 is from")
      XCTAssertTrue(its("2 minutes to spare").exists)
      XCTAssertTrue(app.windows.firstMatch.frame.contains(from.frame), "its last row is off the page: \(from.frame)")
      if back.isEmpty { app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.2)).tap() } else { button(back).tap() }
      XCTAssertTrue(from.waitForNonExistence(timeout: 5), "it stayed open\(back.isEmpty ? " when it was pressed beside" : "")")
    }
    its("Yes, if you’re out by 7:30").press(forDuration: 1.2)
    XCTAssertTrue(from.waitForExistence(timeout: 5))
    from.tap()
    XCTAssertTrue(from.waitForNonExistence(timeout: 5), "it stayed open as its page was gone to")
    XCTAssertTrue(says("go /mail/thr_ada"), told)
  }

  // MARK: -

  private var field: XCUIElement {
    app.descendants(matching: .any).matching(NSPredicate(format: "label == %@ AND (elementType == %d OR elementType == %d)", "Say more about Saturday", XCUIElement.ElementType.textView.rawValue, XCUIElement.ElementType.textField.rawValue)).firstMatch
  }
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
