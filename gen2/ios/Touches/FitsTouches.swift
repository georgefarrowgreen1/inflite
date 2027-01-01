import XCTest

/// Fitness’s seven, used as somebody would: turned by the bar and by a swipe, and what’s on All, Ready and Week pressed, held and slid. It’s all made up (`-IFGallery fits`), and what
/// the web page would have been told is read back.
@MainActor final class FitsTouches: XCTestCase {
  private var app = XCUIApplication()
  private static let names = ["All", "Ready", "Week", "Shape", "Power", "Race", "Ride"]
  private static let titles = ["Good for a hard one", "Good for a hard one", "Right on track", "Fitter than in November", "Made for the long ones", "Fells Century", "River loop"]

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }
  override func tearDown() async throws { XCUIDevice.shared.orientation = .portrait }

  // MARK: Turning

  func testEachIsOpenedByTheBar() {
    opens()
    // (there and back, and from one end to the other, which doesn’t run through those between)
    for name in Self.names.dropFirst() + ["All", "Ride", "All"] {
      bar(name).tap()
      isOpen(name)
      XCTAssertTrue(says("press page \(name.lowercased())"), "\(name): \(told)")
    }
  }

  func testEachIsOpenedByASwipe() {
    opens()
    for (from, name) in zip(Self.names, Self.names.dropFirst()) {
      swipe(-1, on: from)
      isOpen(name)
      XCTAssertTrue(says("press page \(name.lowercased())"), "\(name): \(told)")
    }
    // (there’s nothing after Ride)
    swipe(-1, on: "Ride")
    isOpen("Ride")
    for (from, name) in zip(Self.names.dropFirst(), Self.names).reversed() {
      swipe(1, on: from)
      isOpen(name)
    }
    swipe(1, on: "All")
    isOpen("All")
  }

  func testALittleOfASwipeTurnsNothing() {
    opens()
    let from = title("All", 0.8), to = title("All", 0.6)
    from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .slow, thenHoldForDuration: 0.4)
    isOpen("All")
    XCTAssertTrue(words("Good for a hard one").isHittable)
  }

  func testAFingerGoesAlongTheBar() {
    opens()
    let from = bar("All").coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.5)), to = app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: bar("Power").frame.midX, dy: bar("Power").frame.midY))
    from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .slow, thenHoldForDuration: 0.3)
    isOpen("Power")
    XCTAssertTrue(says("press page power"), told)
  }

  func testEachPageKeepsItsPlace() {
    opens()
    let more = button("Fells Century", under: true)
    for _ in 0..<6 where !(more.exists && more.isHittable) { app.swipeUp(velocity: .slow) }
    XCTAssertTrue(more.isHittable, "it isn’t at the foot of All")
    let was = more.frame.midY
    bar("Race").tap()
    isOpen("Race")
    bar("All").tap()
    isOpen("All")
    XCTAssertTrue(more.waitForExistence(timeout: 5))
    rests(more)
    XCTAssertEqual(more.frame.midY, was, accuracy: 3, "it’s been scrolled since")
    // (Fitness pressed again: to its top, and from there to All)
    app.buttons["Fitness"].firstMatch.tap()
    let title = words("Good for a hard one")
    rests(title)
    XCTAssertTrue(title.isHittable, "it isn’t at its top")
  }

  func testTheWholeWeekIsOpened() {
    opens(["-IFOpen", "week"])
    isOpen("Week")
    XCTAssertTrue(says("press page week"), told)
    let all = button("Open your week", under: true)
    for _ in 0..<4 where !(all.exists && all.isHittable) { app.swipeUp(velocity: .slow) }
    all.tap()
    XCTAssertTrue(says("go /fitness/plan"), told)
  }

  // MARK: All

  func testWhatsNextIsStartedAndChanged() {
    opens()
    button("Three by twelve, 1 hour 8").tap()
    XCTAssertTrue(says("go /fitness/session/ses_today"), told)
    opens()
    button("Start, 1 h 8").tap()
    XCTAssertTrue(says("go /fitness/record?session=ses_today"), told)
    for (label, id) in [("Change it", "change"), ("Put it at 12:00", "move"), ("Send it to your computer", "send"), ("Change how you feel", "say")] {
      opens()
      app.buttons["Change"].firstMatch.tap()
      let its = app.buttons[label].firstMatch
      XCTAssertTrue(its.waitForExistence(timeout: 6), "\(label) isn’t in it")
      rests(its)
      its.tap()
      XCTAssertTrue(says("press \(id)"), "\(label): \(told)")
    }
  }

  func testItsTwoPicturesOpenTheirPages() {
    opens()
    button("This week, 2 hours 20").tap()
    isOpen("Week")
    bar("All").tap()
    isOpen("All")
    // (the picture itself, and not only its name)
    let name = button("Shape, fitness", under: true)
    name.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 1)).withOffset(CGVector(dx: 0, dy: 40)).tap()
    isOpen("Shape")
  }

  func testEverywhereElseIsAtItsFoot() {
    opens()
    for name in ["Fells Century", "Your season", "Routes", "Astra", "Progress", "Friends", "Your bikes", "Your heart"] {
      let its = button(name, under: true)
      for _ in 0..<6 where !(its.exists && its.isHittable) { app.swipeUp(velocity: .slow) }
      XCTAssertTrue(its.exists && its.isHittable, "\(name) isn’t there")
    }
  }

  // MARK: Ready

  func testTheScoreComesApart() {
    opens(["-IFOpen", "ready"])
    isOpen("Ready")
    let score = button("82 out of 100"), legs = words("Legs, 26 of 44")
    XCTAssertFalse(legs.exists)
    score.tap()
    XCTAssertTrue(legs.waitForExistence(timeout: 4), "it didn’t come apart")
    XCTAssertTrue(words("What made 82").exists)
    keeps("fits-apart")
    score.tap()
    XCTAssertTrue(legs.waitForNonExistence(timeout: 4), "it didn’t go back")
    // (held, it stays as it’s let go)
    score.press(forDuration: 0.9)
    XCTAssertTrue(legs.waitForExistence(timeout: 4), "it didn’t come apart as it was held")
    RunLoop.current.run(until: Date().addingTimeInterval(0.8))
    XCTAssertTrue(legs.exists, "it went back as it was let go")
  }

  func testASwipeCanBeginOnTheScore() {
    opens(["-IFOpen", "ready"])
    isOpen("Ready")
    let score = button("82 out of 100")
    score.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.5)).press(forDuration: 0.05, thenDragTo: score.coordinate(withNormalizedOffset: CGVector(dx: 0.05, dy: 0.5)))
    isOpen("Week")
  }

  func testANightOpensTheirHeart() {
    opens(["-IFOpen", "ready"])
    isOpen("Ready")
    let its = button("HRV", under: true)
    for _ in 0..<4 where !(its.exists && its.isHittable) { app.swipeUp(velocity: .slow) }
    its.tap()
    XCTAssertTrue(says("go /fitness/heart"), told)
  }

  // MARK: Week

  func testADayIsReadAndOpened() {
    opens(["-IFOpen", "week"])
    isOpen("Week")
    XCTAssertTrue(words("Right on track").exists)
    let days = words("Week, 2 hours 20 of 7 hours", isButton: false)
    days.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).tap()
    XCTAssertTrue(words("Long ride").waitForExistence(timeout: 4), "Sunday wasn’t read")
    keeps("fits-day")
    // (a finger along it moves the glass, and never the page)
    days.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).press(forDuration: 0.05, thenDragTo: days.coordinate(withNormalizedOffset: CGVector(dx: 0.07, dy: 0.5)), withVelocity: .slow, thenHoldForDuration: 0.3)
    XCTAssertTrue(words("Canal path run").waitForExistence(timeout: 4), "Monday wasn’t read")
    isOpen("Week")
    button("Open it").tap()
    XCTAssertTrue(says("go /fitness/activities/itm_w0"), told)
  }

  // MARK: On its side

  func testOnItsSide() {
    opens(["-IFOpen", "ready"])
    isOpen("Ready")
    XCUIDevice.shared.orientation = .landscapeLeft
    let all = bar("All")
    rests(all)
    keeps("fits-side")
    XCTAssertTrue(all.isHittable, "the bar isn’t there")
    // (its picture’s all there is to see, and it’s nobody’s to slide)
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.55)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.55)))
    isOpen("Week")
  }

  // MARK: -

  private func opens(_ more: [String] = []) {
    app.terminate()
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", "fits", "-IFHeard", "1"] + more
    app.launch()
    XCTAssertTrue(app.staticTexts["heard"].waitForExistence(timeout: 20), "it never opened")
    rests(bar("All"))
  }

  /// One of the seven in the bar. (It says how that page is after its name, and what’s on a page may begin with the same)
  private func bar(_ name: String) -> XCUIElement {
    let all = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name + ","))
    for _ in 0..<40 {
      // (all of the bar’s height is pressed, which is more than any heading has)
      if let its = all.allElementsBoundByIndex.first(where: { $0.frame.height > 50 && $0.frame.width < 140 }) { return its }
      RunLoop.current.run(until: Date().addingTimeInterval(0.25))
    }
    return all.firstMatch
  }
  private func isOpen(_ name: String, line: UInt = #line) {
    let till = Date().addingTimeInterval(6)
    while Date() < till, !bar(name).isSelected { RunLoop.current.run(until: Date().addingTimeInterval(0.15)) }
    XCTAssertTrue(bar(name).isSelected, "\(name) isn’t open. Swiped \(swiped). Told: \(told)", line: line)
    XCTAssertEqual(Self.names.filter { bar($0).isSelected }, [name], "only one’s open", line: line)
    // (until it’s come to rest)
    RunLoop.current.run(until: Date().addingTimeInterval(0.5))
  }
  /// `under`: on the page, and not in the bar.
  private func button(_ label: String, under: Bool = false) -> XCUIElement {
    let its = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", label))
    _ = its.firstMatch.waitForExistence(timeout: under ? 2 : 8)
    guard under else { return its.firstMatch }
    let foot = bar("All").frame.maxY
    return its.allElementsBoundByIndex.first { $0.frame.minY > foot - 1 } ?? its.firstMatch
  }
  private func words(_ text: String, isButton: Bool? = nil) -> XCUIElement {
    var ask = "label CONTAINS %@ AND identifier != 'heard'"
    if isButton == false { ask += " AND elementType != \(XCUIElement.ElementType.button.rawValue)" }
    return app.descendants(matching: .any).matching(NSPredicate(format: ask, text)).firstMatch
  }

  /// A place beside the title of one that’s open: under its picture, some of which is slid by itself.
  private func title(_ name: String, _ x: CGFloat) -> XCUICoordinate {
    let words = Self.titles[Self.names.firstIndex(of: name) ?? 0], all = app.staticTexts.matching(NSPredicate(format: "label == %@", words)), foot = bar("All").frame.maxY
    _ = all.firstMatch.waitForExistence(timeout: 6)
    let its = all.allElementsBoundByIndex.first { $0.frame.minY > foot - 1 && $0.frame.midX > 0 && $0.frame.midX < app.frame.width } ?? all.firstMatch
    return app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: app.frame.width * x, dy: its.frame.midY))
  }
  /// From side to side: -1 to the next, 1 to the one before.
  private func swipe(_ way: CGFloat, on name: String) {
    let from = title(name, 0.5 - way * 0.35), to = title(name, 0.5 + way * 0.35)
    swiped = "\(from.screenPoint) to \(to.screenPoint)"
    from.press(forDuration: 0.05, thenDragTo: to)
  }
  /// Where the last swipe was, for when it came to nothing.
  private var swiped = "nowhere"

  private var told: String { app.staticTexts["heard"].exists ? app.staticTexts["heard"].label : "nothing" }
  private func says(_ start: String) -> Bool {
    let till = Date().addingTimeInterval(6)
    while Date() < till {
      if told.hasPrefix(start) { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.2))
    }
    return false
  }
  private func rests(_ its: XCUIElement) {
    let till = Date().addingTimeInterval(6)
    var was = CGRect.null, same = 0
    while Date() < till, same < 3 {
      let now = its.exists ? its.frame : .null
      same = now == was && !now.isNull ? same + 1 : 0
      was = now
      RunLoop.current.run(until: Date().addingTimeInterval(0.15))
    }
  }
  private func keeps(_ name: String) {
    guard let folder = ProcessInfo.processInfo.environment["VALLEY_OUT"] else { return }
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: folder).appendingPathComponent("touch-\(name).png"))
  }
}
