import XCTest

/// Money, Mail and Chats behind Face ID, as somebody would find them. Which are locked is said as the app’s opened (`-IFLocks money,chats`), and what comes of Face ID (`-IFFace no`), as a
/// simulator has nobody’s face to show it. Most are of a made-up page (`-IFGallery`), and the rest have the pretend one (Fixtures/pretend.html), which says that it knows, or doesn’t.
@MainActor final class LockTouches: XCTestCase {
  private var app = XCUIApplication()
  /// As long as a page may take to be there, on a Mac that’s only just started.
  private static let long: TimeInterval = 150

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
    FirstPage.comes()
  }

  private func opens(_ with: [String], locks: String, face: String = "yes", more: [String] = []) {
    app = XCUIApplication()
    app.launchArguments = with + ["-IFLocks", locks, "-IFFace", face] + more
    app.launch()
  }
  private func made(_ name: String, locks: String, face: String = "yes", more: [String] = []) { opens(["-IFGallery", name], locks: locks, face: face, more: more) }
  private func pretends(_ how: String, locks: String, more: [String] = []) { opens(["-IFPretend", "1", "-IFPretendNew", "1", "-IFPretendHow", how], locks: locks, more: more) }

  private func words(_ text: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch }
  private var open: XCUIElement { app.buttons["lock:open"] }
  private func sees(_ text: String, within: TimeInterval = 20, line: UInt = #line) { XCTAssertTrue(words(text).waitForExistence(timeout: within), "“\(text)” isn’t there", line: line) }
  private func isGone(_ text: String, within: TimeInterval = 10, line: UInt = #line) { XCTAssertTrue(words(text).waitForNonExistence(timeout: within), "“\(text)” is still there", line: line) }
  /// What can be found at all, for when something is that shouldn’t be.
  private var tree: String { app.debugDescription.split(separator: "\n").filter { $0.contains("label:") || $0.contains("identifier:") }.map { String($0.trimmingCharacters(in: .whitespaces).prefix(150)) }.joined(separator: " | ") }
  private func waits(_ seconds: TimeInterval) { RunLoop.current.run(until: Date().addingTimeInterval(seconds)) }
  /// Out to the Home Screen for a while, and back.
  private func leaves(for seconds: TimeInterval) {
    XCUIDevice.shared.press(.home)
    waits(seconds)
    app.activate()
  }
  /// What it looks like, for whoever reads the pictures.
  private func keeps(_ name: String) {
    guard let folder = ProcessInfo.processInfo.environment["VALLEY_OUT"] else { return }
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: folder).appendingPathComponent("touch-lock-\(name).png"))
  }

  // MARK: - A page that’s locked

  func testEachSaysOnlyThatItsLocked() {
    for (page, area, title, inside) in [("money", "money", "Money is locked", "£412"), ("letter", "mail", "Mail is locked", "Dinner on Wednesday?"), ("chat", "chats", "Chats are locked", "How’s the new place?")] {
      made(page, locks: area)
      sees(title)
      XCTAssertTrue(open.waitForExistence(timeout: 5), "there’s nothing to open \(page) with")
      XCTAssertFalse(words(inside).exists, "“\(inside)” can be read on \(page) while it’s locked")
      waits(1)
      keeps(area)
      open.tap()
      isGone(title)
      sees(inside)
      app.terminate()
    }
  }

  func testTheOthersArentLockedByIt() {
    made("letter", locks: "money,chats")
    sees("Dinner on Wednesday?")
    XCTAssertFalse(open.exists, "it’s locked with Money and Chats")
  }

  func testAFaceThatIsntTheirsOpensNothing() {
    made("money", locks: "money", face: "no")
    sees("Money is locked")
    open.tap()
    sees("That didn’t work. Try again.")
    XCTAssertTrue(words("Money is locked").exists)
    XCTAssertFalse(words("£412").exists, "it can be read all the same: \(tree)")
    XCTAssertTrue(open.isEnabled, "it can’t be tried again")
    keeps("failed")
  }

  /// They thought better of it, and know that they did.
  func testThinkingBetterOfItSaysNothing() {
    made("money", locks: "money", face: "cancel")
    sees("Money is locked")
    open.tap()
    waits(1.5)
    XCTAssertFalse(app.staticTexts["lock:wrong"].exists, "it’s said that something went wrong")
    XCTAssertTrue(words("Money is locked").exists && open.isEnabled)
  }

  func testWithNoPasscodeItSaysWhatToDo() {
    made("money", locks: "money", face: "code")
    sees("Money is locked")
    open.tap()
    sees("This iPhone has no passcode")
    XCTAssertFalse(words("£412").exists)
    keeps("no-passcode")
  }

  func testInTheLargestWords() {
    made("chat", locks: "chats", face: "code", more: ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"])
    sees("Chats are locked")
    waits(1)
    keeps("largest")
    XCTAssertTrue(open.isHittable, "the button’s off the screen")
    open.tap()
    let why = words("This iPhone has no passcode")
    XCTAssertTrue(why.waitForExistence(timeout: 10))
    for _ in 0..<4 where !why.isHittable { app.swipeUp() }
    XCTAssertTrue(why.isHittable, "what’s wrong can’t be read to")
    keeps("largest-no-passcode")
  }

  // MARK: - Leaving, and coming back

  func testAwayAMomentItsStillOpen() {
    made("money", locks: "money")
    sees("Money is locked")
    open.tap()
    sees("£412")
    leaves(for: 3)
    sees("£412")
    waits(2)
    XCTAssertFalse(words("Money is locked").exists, "it was locked again at once")
  }

  func testSetToAtOnceItsLockedAsTheyComeBack() {
    made("money", locks: "money", more: ["-IFAgain", "now"])
    sees("Money is locked")
    open.tap()
    sees("£412")
    leaves(for: 3)
    sees("Money is locked")
    XCTAssertFalse(words("£412").exists, "it can be read all the same: \(tree)")
    open.tap()
    sees("£412")
  }

  /// An email half written is under its cover with everything else, and as it was once it’s open again.
  func testWhatWasBeingWrittenIsStillThere() {
    made("read-write", locks: "mail", more: ["-IFAgain", "now"])
    sees("Mail is locked")
    let page = app.textViews["Message"].firstMatch
    open.tap()
    XCTAssertTrue(page.waitForExistence(timeout: 10))
    page.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.97)).tap()
    page.typeText(" and the spare key")
    leaves(for: 3)
    sees("Mail is locked")
    XCTAssertFalse(page.exists, "what’s being written can be reached while it’s locked: \(tree)")
    open.tap()
    XCTAssertTrue(page.waitForExistence(timeout: 10))
    XCTAssertTrue((page.value as? String ?? "").contains("and the spare key"), "what was typed has gone")
  }

  /// What goes over everything as they leave comes off a sheet again, with what’s been typed in it.
  func testASheetIsAsItWasOnComingBack() {
    made("read-sheet", locks: "money", more: ["-IFAgain", "now"])
    let name = app.textFields["What is it?"].firstMatch
    XCTAssertTrue(name.waitForExistence(timeout: 20))
    name.tap()
    name.typeText("Tea")
    leaves(for: 3)
    XCTAssertTrue(name.waitForExistence(timeout: 10), "the sheet’s gone")
    waits(2)
    XCTAssertTrue(name.isHittable, "something’s still over the sheet")
    XCTAssertEqual(name.value as? String, "Tea")
  }

  // MARK: - In Settings

  /// Its switch is Face ID’s to turn, so a press by itself moves nothing: a made-up page has nobody to say that it was them.
  func testASwitchWaitsToBeToldItWasThem() {
    made("lock", locks: "money", more: ["-IFHeard", "1"])
    let mail = app.switches["Mail"].firstMatch
    XCTAssertTrue(mail.waitForExistence(timeout: 20))
    XCTAssertEqual(mail.value as? String, "0")
    mail.coordinate(withNormalizedOffset: CGVector(dx: 0.92, dy: 0.5)).tap()
    sees("press lock:mail on")
    waits(1)
    XCTAssertEqual(mail.value as? String, "0", "it’s on before anybody’s said so")
    keeps("settings")
  }

  // MARK: - With a page behind it

  /// Going back from it is still theirs to do, and so is going back in.
  func testItsReachedLeftAndOpened() {
    pretends("lock", locks: "money")
    sees("Today, pretending", within: Self.long)
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'What’s to pay'")).firstMatch.tap()
    sees("Money is locked")
    XCTAssertFalse(words("Boiler cover").exists, "the bill can be read while it’s locked")
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Back'")).firstMatch.tap()
    sees("Today, pretending")
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'What’s to pay'")).firstMatch.tap()
    sees("Money is locked")
    open.tap()
    sees("Boiler cover")
    // (and nothing more’s asked on the way back in)
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Back'")).firstMatch.tap()
    sees("Today, pretending")
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'What’s to pay'")).firstMatch.tap()
    sees("Boiler cover")
  }

  /// With a sheet open over a page that’s been shut, what covers it is over them both, with a way back of its own: nobody has to open it to get on with the rest, and the sheet goes with it.
  func testASheetOverWhatsLockedCanBeLeftWithoutAFace() {
    pretends("lock", locks: "money", more: ["-IFAgain", "now"])
    sees("Today, pretending", within: Self.long)
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'What’s to pay'")).firstMatch.tap()
    sees("Money is locked")
    open.tap()
    sees("Boiler cover")
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'Add a file'")).firstMatch.tap()
    sees("Choose files")
    leaves(for: 3)
    sees("Money is locked")
    waits(2)
    keeps("over-a-sheet")
    // (the page’s own way back is under it, and can’t be pressed)
    let back = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Back'")).allElementsBoundByIndex.first { $0.isHittable }
    XCTAssertNotNil(back, "there’s no way out of it but a face")
    back?.tap()
    sees("Today, pretending")
    isGone("Choose files")
    XCTAssertFalse(words("Boiler cover").exists)
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'What’s to pay'")).firstMatch.tap()
    sees("Money is locked")
  }

  /// A picture’s drawn over everything and isn’t a sheet, so it goes with what it was over: what says that it’s locked, and opens it, is there to be pressed. It’s back once that’s opened.
  func testAPictureOverWhatsLockedGoesWithIt() {
    pretends("lock", locks: "money", more: ["-IFAgain", "now"])
    sees("Today, pretending", within: Self.long)
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'What’s to pay'")).firstMatch.tap()
    sees("Money is locked")
    open.tap()
    sees("Boiler cover")
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'See the receipt'")).firstMatch.tap()
    sees("This needs a connection")
    leaves(for: 3)
    sees("Money is locked")
    waits(2)
    XCTAssertFalse(words("This needs a connection").exists, "the picture’s still there: \(tree)")
    XCTAssertFalse(words("Boiler cover").exists, "the bill can be read all the same: \(tree)")
    // (what’s opened is as they left it, picture and all)
    open.tap()
    sees("This needs a connection")
    app.buttons["Close"].firstMatch.tap()
    sees("Boiler cover")
  }

  func testShutAgainTheRestOfItIsSaidAgain() {
    pretends("lock", locks: "money", more: ["-IFAgain", "now"])
    sees("Today, pretending", within: Self.long)
    app.buttons.matching(NSPredicate(format: "label CONTAINS 'What’s to pay'")).firstMatch.tap()
    sees("Money is locked")
    open.tap()
    sees("Boiler cover")
    leaves(for: 3)
    sees("Money is locked")
    XCTAssertFalse(words("Boiler cover").exists, "the bill can be read all the same: \(tree)")
    // (Today was said again once the page knew, so it’s there and isn’t waited for)
    app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Back'")).firstMatch.tap()
    sees("Today, pretending")
    sees("What’s to pay")
  }

  /// A page from before any of this can’t be asked to leave anything out, so all of it’s covered until they’ve opened it.
  func testAnOlderPageIsCoveredWhole() {
    for how in ["older", "unsaid"] {
      pretends(how, locks: "money")
      sees("InFlite is locked", within: Self.long)
      XCTAssertFalse(words("Today, pretending").exists, "\(how): it can be read underneath")
      XCTAssertFalse(app.buttons["Library"].exists, "\(how): the menu’s there, and leads nowhere: \(tree)")
      XCTAssertFalse(words("The page itself").exists, "\(how): the web page can be read underneath: \(tree)")
      keeps("all-\(how)")
      // (as long as a page that’s only slow is given, and more: that was counted under here too, and the web’s own page was what it opened to)
      waits(10)
      open.tap()
      XCTAssertTrue(words("Today, pretending").waitForExistence(timeout: Self.long), "\(how): opened, and Today isn’t there: \(tree)")
      waits(8)
      XCTAssertTrue(words("Today, pretending").exists, "\(how): opened, and Today went again: \(tree)")
      app.terminate()
    }
  }

  /// With nothing locked, one from before any of this is as it always was.
  func testAnOlderPageWithNothingLocked() {
    pretends("older", locks: "")
    sees("Today, pretending", within: Self.long)
    XCTAssertFalse(open.exists)
  }
}
