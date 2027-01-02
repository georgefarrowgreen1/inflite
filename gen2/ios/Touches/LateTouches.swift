import XCTest

/// Whatever goes wrong, what’s seen is the app’s own: a page that never speaks, no connection, one the app was told there’s none of, and a page or a sheet it can’t read. The web page is a pretend
/// one (`-IFPretend 1`, Fixtures/pretend.html), which says “The page itself” where it’s seen, and nothing here ever finds that.
@MainActor final class LateTouches: XCTestCase {
  private var app = XCUIApplication()
  /// As long as a page may take to be there, on a Mac that’s only just started (PretendTests has more of this).
  private static let long: TimeInterval = 150
  private static var isWarm = false

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
    guard !Self.isWarm else { return }
    Self.isWarm = true
    for _ in 0..<3 {
      opens(isNew: true)
      let its = words("Today, pretending").waitForExistence(timeout: 300)
      app.terminate()
      if its { break }
    }
  }
  override func tearDown() async throws { app.terminate() }

  // MARK: - No answer

  func testAPageThatNeverSpeaksKeepsWhatWasKept() {
    opensOnce()
    opens("mute")
    sees("Mark it")
    neverBare(for: 30)
    sees("InFlite isn’t answering.")
    XCTAssertTrue(words("Mark it").exists, "what was kept of Today has gone")
    // (one that was kept is there, and one that wasn’t says so in its own place, with the menu as it always is)
    press("The week")
    sees("Days to come")
    app.buttons["Library"].tap()
    late("InFlite isn’t answering")
    XCTAssertTrue(app.buttons["Try again"].exists)
    app.buttons["Today"].tap()
    sees("Mark it")
    neverBare()
  }

  func testAPageThatNeverSpeaksWithNothingKept() {
    opens("mute", isNew: true)
    neverBare(for: 30)
    sees("InFlite isn’t answering")
    app.buttons["Try again"].tap()
    neverBare(for: 3)
  }

  // MARK: - No connection

  func testNoConnectionWithSomethingKept() {
    opensOnce()
    opens(more: ["-IFPretendOffline", "1"])
    sees("No connection. This is from")
    XCTAssertTrue(words("Mark it").exists, "what was kept of Today isn’t there")
    app.buttons["Library"].tap()
    late("No connection")
    neverBare(for: 3)
    tells("returns")
    sees("Things kept", within: Self.long)
    XCTAssertTrue(app.staticTexts["trouble"].waitForNonExistence(timeout: 30), "it still says there’s no connection")
    neverBare()
  }

  func testNoConnectionWithNothingKept() {
    opens(isNew: true, more: ["-IFPretendOffline", "1"])
    sees("No connection")
    XCTAssertTrue(app.buttons["Try again"].exists)
    XCTAssertFalse(app.buttons["Library"].exists, "there’s a menu to places that aren’t there")
    neverBare()
    tells("returns")
    sees("Today, pretending", within: Self.long)
  }

  // MARK: - Nothing for it

  func testAPageTheresNoneOf() {
    opens(isNew: true)
    press("A page that’s gone")
    late("That couldn’t be shown")
    neverBare(for: 2)
    app.buttons["Library"].tap()
    sees("Things kept")
    press("Go further in")
    sees("The first thing")
    back.tap()
    sees("Things kept")
    neverBare()
  }

  func testAPageTheAppCanNotRead() {
    opens(isNew: true)
    press("An odd page")
    late("That couldn’t be shown")
    neverBare(for: 2)
    // (from the beginning: and it’s still no use, which they’re told again)
    app.buttons["Try again"].tap()
    late("That couldn’t be shown")
    app.buttons["Today"].tap()
    sees("Today, pretending", within: Self.long)
    neverBare()
  }

  // MARK: - Something open that the app can’t draw

  func testASheetTheAppCanNotRead() {
    opens(isNew: true)
    press("Open a sheet")
    sees("That couldn’t be shown", within: Self.long)
    neverBare(for: 3)
    app.buttons["Close"].tap()
    sees("Heard press sheet, then press close", within: 60)
    press("Mark it")
    sees("Heard press sheet, then press close, then press mark")
    neverBare()
  }

  /// One the app’s never told of. Putting away what says so opens InFlite again from the beginning, or nothing could be pressed there any more.
  func testAWindowTheAppIsNeverToldOf() {
    opens(isNew: true)
    press("Open a window")
    sees("That couldn’t be shown", within: Self.long)
    XCTAssertTrue(words("Mark it").exists, "the page under it has gone")
    neverBare(for: 2)
    app.buttons["Close"].tap()
    sees("Heard nothing", within: Self.long)
    press("Mark it")
    sees("Heard press mark")
    neverBare()
  }

  /// The page has nothing for where it is while the phone’s asking, and nothing’s open there: so what they pressed stays just as it was.
  func testWhatAsksForAPasskeyStaysThere() {
    opens(isNew: true)
    press("Ask for a passkey")
    let till = Date().addingTimeInterval(8)
    while Date() < till {
      XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label CONTAINS 'Ask for a passkey'")).firstMatch.exists, "the page went while it was asked for")
      XCTAssertFalse(words("couldn’t be shown").exists)
      XCTAssertFalse(bare.exists)
      RunLoop.current.run(until: Date().addingTimeInterval(1))
    }
    sees("Heard press pass", within: 60)
  }

  // MARK: - The late page by itself

  func testItsButtonsDoWhatTheySay() {
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", "stand-cannot", "-IFHeard", "1"]
    app.launch()
    late("This couldn’t be shown here")
    app.buttons["Try again"].tap()
    XCTAssertTrue(app.staticTexts["heard"].wait(for: \.label, toEqual: "press stand:again", timeout: 30), app.staticTexts["heard"].label)
    app.terminate()
    app.launchArguments = ["-IFGallery", "stand-gone", "-IFHeard", "1"]
    app.launch()
    late("That’s gone")
    app.buttons["Go to People"].tap()
    XCTAssertTrue(app.staticTexts["heard"].wait(for: \.label, toEqual: "go /people", timeout: 30), app.staticTexts["heard"].label)
  }

  // MARK: -

  private func opens(_ how: String = "", isNew: Bool = false, more: [String] = []) {
    app = XCUIApplication()
    app.launchArguments = ["-IFPretend", "1"] + (how.isEmpty ? [] : ["-IFPretendHow", how]) + (isNew ? ["-IFPretendNew", "1"] : []) + more
    app.launch()
  }
  /// So that Today and the week are kept, for the next opening.
  private func opensOnce() {
    opens(isNew: true)
    sees("Today, pretending", within: Self.long)
    sees("Heard nothing")
    RunLoop.current.run(until: Date().addingTimeInterval(3))
    app.terminate()
  }
  private func tells(_ what: String) {
    CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(), CFNotificationName("ai.inflite.pretend.\(what)" as CFString), nil, nil, true)
  }

  /// The web page, or a sheet that’s open on it, where either could be read or pressed.
  private var bare: XCUIElement { app.webViews.staticTexts.matching(NSPredicate(format: "label IN {'The page itself', 'The sheet itself'}")).firstMatch }
  /// Not now, nor at any moment for this long.
  private func neverBare(for seconds: TimeInterval = 0, line: UInt = #line) {
    let till = Date().addingTimeInterval(seconds)
    repeat {
      XCTAssertFalse(bare.exists, "the web page is there to be seen: \(bare.exists ? bare.label : "gone since")", line: line)
      if seconds > 0 { RunLoop.current.run(until: Date().addingTimeInterval(0.5)) }
    } while Date() < till
  }
  private var back: XCUIElement { app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Back'")).firstMatch }
  private func words(_ text: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch }
  private func sees(_ text: String, within: TimeInterval = 40, line: UInt = #line) {
    XCTAssertTrue(words(text).waitForExistence(timeout: within), "“\(text)” isn’t there", line: line)
    RunLoop.current.run(until: Date().addingTimeInterval(0.6))
  }
  /// The late page says this.
  private func late(_ text: String, within: TimeInterval = 60, line: UInt = #line) {
    let its = app.staticTexts.matching(identifier: "late").firstMatch
    XCTAssertTrue(its.waitForExistence(timeout: within), "nothing’s said of why it isn’t there", line: line)
    XCTAssertTrue(its.wait(for: \.label, toEqual: text, timeout: within), "it says “\(its.exists ? its.label : "nothing")”", line: line)
  }
  private func press(_ text: String, line: UInt = #line) {
    let its = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
    XCTAssertTrue(its.waitForExistence(timeout: Self.long), "nothing to press called “\(text)”", line: line)
    its.tap()
  }
}
