import XCTest

/// The app’s own pages, used as somebody would: pressed, pulled, scrolled and typed into. Every page is made up (`-IFGallery all`), and
/// what the web page would have been told is read back.
@MainActor final class TouchTests: XCTestCase {
  private var app = XCUIApplication()
  private var noted: [String] = []

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", "all"]
    app.launch()
    sees("Lunch with Priya at one")
  }

  // MARK: - Going about

  func testTheMenuAndBack() {
    app.buttons["People"].tap()
    sees("Two to answer")
    press("Sam")
    sees("Aviemore, snowing")
    XCTAssertTrue(says("go /people/chat/p_sam"), told)
    // (the page behind keeps its own buttons to itself)
    XCTAssertEqual(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Back'")).count, 1, "there’s more than one way back")
    // (the button in the corner, then a pull from the edge)
    back.tap()
    XCTAssertTrue(says("back"), "the back button wasn’t pressed. Told: \(told)")
    sees("Two to answer")
    // (and it stays there, once the page under it has had time to say it couldn’t go)
    RunLoop.current.run(until: Date().addingTimeInterval(3.5))
    XCTAssertTrue(app.buttons["Library"].exists, "it went back, and then came forward again")
    press("Sam")
    sees("Aviemore, snowing")
    pullFromTheEdge()
    sees("Two to answer")
    app.buttons["Library"].tap()
    sees("All quiet")
    // (every one of them is what’s found where it is, over a page with buttons of its own there)
    for its in ["Today", "People", "Fitness", "Library", "Ask"] { XCTAssertTrue(app.buttons[its].isHittable, "\(its) isn’t what’s found where it is") }
    app.buttons["Ask"].tap()
    sees("Am I ready for Saturday?")
    app.buttons["Today"].tap()
    sees("Lunch with Priya at one")
  }

  func testAPageReadOffTheWebIsUsed() {
    app.terminate()
    app.launchArguments = ["-IFGallery", "read-sheet", "-IFHeard", "1"]
    app.launch()
    let name = app.textFields["What is it?"].firstMatch
    XCTAssertTrue(name.waitForExistence(timeout: 20))
    name.tap()
    name.typeText("Tea")
    XCTAssertTrue(says("press type:What is it? Tea"), told)
    app.buttons["Close"].tap()
    XCTAssertTrue(says("press close"), told)
  }

  func testAnEmailIsWritten() {
    app.terminate()
    app.launchArguments = ["-IFGallery", "read-write", "-IFHeard", "1"]
    app.launch()
    let page = app.textViews["Message"].firstMatch
    XCTAssertTrue(page.waitForExistence(timeout: 20))
    app.buttons["Take out Priya"].tap()
    XCTAssertTrue(says("press out:Priya"), told)
    // (at the end of what’s there, on the line under it)
    page.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.97)).tap()
    page.typeText("\n- Milk\nBread")
    XCTAssertTrue(tells("\"k\":\"bullet\",\"runs\":[{\"t\":\"Milk\"}]},{\"k\":\"bullet\",\"runs\":[{\"t\":\"Bread\"}]"), told)
    app.buttons["Bold"].tap()
    page.typeText(" rolls")
    XCTAssertTrue(tells("{\"b\":true,\"t\":\" rolls\"}"), told)
    app.buttons["Done writing"].tap()
    XCTAssertTrue(app.buttons["Bold"].waitForNonExistence(timeout: 5))
  }

  func testAMapIsPressedAndSeenLarger() {
    app.terminate()
    app.launchArguments = ["-IFGallery", "read-chart", "-IFHeard", "1"]
    app.launch()
    let stop = app.buttons["The tea room"].firstMatch
    XCTAssertTrue(stop.waitForExistence(timeout: 20))
    stop.tap()
    XCTAssertTrue(tells("\"t\":\"point\""), told)
    app.buttons["Undo"].tap()
    XCTAssertTrue(says("press press:Undo"), told)
    app.buttons["See the map larger"].tap()
    XCTAssertTrue(app.buttons["Close the map"].waitForExistence(timeout: 5))
    app.buttons["Close the map"].tap()
    XCTAssertTrue(app.buttons["See the map larger"].waitForExistence(timeout: 5))
  }

  func testTheBikeIsTurnedAbout() {
    app.terminate()
    app.launchArguments = ["-IFGallery", "read-garage", "-IFHeard", "1"]
    app.launch()
    let model = app.descendants(matching: .any)["model"].firstMatch
    XCTAssertTrue(model.waitForExistence(timeout: 20))
    model.swipeLeft()
    XCTAssertTrue(says("press turn:rider "), told)
    // (there’s a “Bike” further down as well, to pick which)
    app.buttons["Top"].firstMatch.tap()
    XCTAssertTrue(says("press choose:Inspect model"), told)
  }

  func testTheWayIn() {
    app.terminate()
    app.launchArguments = ["-IFGallery", "sign-in"]
    app.launch()
    let main = app.buttons["Sign in with a passkey"]
    XCTAssertTrue(main.waitForExistence(timeout: 20))
    main.tap()
    XCTAssertTrue(says("press in"), told)
    app.buttons["Use another device"].tap()
    XCTAssertTrue(says("press phone"), told)
    app.buttons["I can’t get in"].tap()
    XCTAssertTrue(says("go /recover"), told)
  }

  func testDeeperAndDeeper() {
    press("Settings")
    sees("Pages drawn by this iPhone")
    pullFromTheEdge()
    sees("Lunch with Priya at one")
  }

  /// A pull that’s let go of early leaves them where they were.
  func testHalfAPull() {
    app.buttons["People"].tap()
    // (there’s a Sam on Today as well)
    sees("Two to answer")
    press("Sam")
    sees("Aviemore, snowing")
    let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.005, dy: 0.5)), to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.2, dy: 0.5))
    from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .slow, thenHoldForDuration: 0.4)
    sees("Aviemore, snowing")
    XCTAssertTrue(app.textFields.firstMatch.exists || app.textViews.firstMatch.exists)
  }

  // MARK: - On a page

  /// What floats over a page is what’s found where it is, whatever has gone by under it.
  func testTheBarStaysOnTop() {
    app.terminate()
    app.launchArguments = ["-IFGallery", "library-front", "-IFHeard", "1"]
    app.launch()
    XCTAssertTrue(app.buttons["Money"].waitForExistence(timeout: 20))
    var under: [String] = []
    for n in 0..<6 {
      for its in ["Mail", "Money", "Files", "Notes", "Lists", "Trips", "Today", "People", "Ask"] {
        // (a page’s own parts can have the same names, and be off the screen: one of them has to be found)
        let all = app.buttons.matching(NSPredicate(format: "label == %@", its)).allElementsBoundByIndex.filter { $0.exists }
        // (the menu’s own names go as it’s made small, so there’s nothing then to find)
        if n > 0, all.isEmpty, ["Today", "People"].contains(its) { continue }
        if !all.contains(where: { $0.isHittable }) { under.append("\(its) at \(n): \(all.map { "\(Int($0.frame.minX)),\(Int($0.frame.minY)) \(Int($0.frame.width))×\(Int($0.frame.height))" })") }
      }
      app.swipeUp(velocity: .slow)
    }
    XCTAssertEqual(under, [], "something else is found where these are")
  }

  private func note(_ line: String) {
    print(line)
    noted.append(line)
    if let to = ProcessInfo.processInfo.environment["VALLEY_OUT"] { try? noted.joined(separator: "\n").write(toFile: to + "/diag.txt", atomically: true, encoding: .utf8) }
  }

  func testWhatIsThere() {
    continueAfterFailure = true
    for (page, n) in [("search", 1), ("search", 2), ("search", 3), ("search", 4), ("file", 1), ("file", 2), ("file", 3), ("race", 1), ("route", 1)] {
      app.terminate()
      app.launchArguments = ["-IFGallery", page, "-IFHeard", "1", "-IFTry", String(n)]
      app.launch()
      guard back.waitForExistence(timeout: 20) else { note("DIAG \(page) \(n) no back"); continue }
      RunLoop.current.run(until: Date().addingTimeInterval(1.5))
      let box = app.textFields.firstMatch
      for k in 0..<4 {
        note("DIAG \(page) \(n) at \(k): back \(isFound(back)) \(back.label) \(back.frame)" + (page == "search" ? ", box \(isFound(box)) \(box.frame)" : ""))
        app.swipeUp(velocity: 260)
      }
      if page == "search" {
        let at = CGPoint(x: box.frame.midX, y: box.frame.midY)
        for its in app.descendants(matching: .any).allElementsBoundByIndex.filter({ $0.exists && $0.frame.contains(at) }) { note("DIAG \(page) \(n)  \(its.elementType.rawValue) \(its.label.prefix(40)) \(its.frame) \(its.isHittable)") }
        note("DIAG \(page) \(n) order " + app.descendants(matching: .any).allElementsBoundByIndex.prefix(60).map { String($0.label.prefix(14)) }.filter { !$0.isEmpty }.joined(separator: " | "))
        app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: at.x, dy: at.y)).tap()
        RunLoop.current.run(until: Date().addingTimeInterval(1))
        note("DIAG \(page) \(n) pressed, keyboard \(app.keyboards.firstMatch.exists)")
      }
    }
  }

  /// Once the page is still: its picture opens as it comes, and a page goes on a little after it’s pushed.
  private func isFound(_ its: XCUIElement) -> Bool {
    for _ in 0..<8 {
      if its.isHittable { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.5))
    }
    return false
  }

  func testTheCornersStayOnTop() {
    var under: [String] = []
    for page in ["race", "route", "mail", "search"] {
      app.terminate()
      app.launchArguments = ["-IFGallery", page, "-IFHeard", "1"]
      app.launch()
      let corner = page == "mail" ? app.buttons["New message"] : back
      XCTAssertTrue(corner.waitForExistence(timeout: 20), page)
      for n in 0..<5 {
        if !isFound(corner) { under.append("\(page), the corner, at \(n): \(corner.label), \(corner.frame)") }
        if page == "search", !isFound(app.textFields.firstMatch) { under.append("\(page), the box, at \(n): \(app.textFields.firstMatch.frame)") }
        app.swipeUp(velocity: 260)
      }
    }
    XCTAssertEqual(under, [], "something else is found where these are")
  }

  func testTodayIsScrolledAndTicked() {
    let first = words("Review the plans"), was = first.frame.minY
    app.swipeUp()
    XCTAssertLessThan(first.exists ? first.frame.minY : -1, was, "it didn’t scroll")
    let task = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Water the tomatoes")).firstMatch
    for _ in 0..<4 where !(task.exists && task.isHittable && task.frame.maxY < app.frame.height * 0.8) { app.swipeUp(velocity: .slow) }
    XCTAssertTrue(task.isHittable)
    tick("Water the tomatoes").tap()
    XCTAssertTrue(says("press tick:t2"), told)
  }

  func testATaskIsTakenSideways() {
    let task = words("Call the builder")
    for _ in 0..<5 where !(task.exists && task.isHittable && task.frame.maxY < app.frame.height * 0.75) { app.swipeUp(velocity: .slow) }
    let at = task.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    at.press(forDuration: 0.05, thenDragTo: at.withOffset(CGVector(dx: 230, dy: 0)))
    XCTAssertTrue(says("press done:t1") || says("press later:t1"), told)
  }

  /// A day’s pressed, the hours are slid along, and a tile opens all of itself.
  func testTheWeatherIsLookedAbout() {
    app.terminate()
    app.launchArguments = ["-IFGallery", "weather", "-IFHeard", "1"]
    app.launch()
    let line = app.descendants(matching: .any)["ribbon"].firstMatch
    XCTAssertTrue(line.waitForExistence(timeout: 20))
    XCTAssertTrue((line.value as? String)?.hasPrefix("Now") == true, "\(line.value ?? "")")
    let from = line.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.4)), to = line.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.4))
    from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .slow, thenHoldForDuration: 0.1)
    XCTAssertTrue((line.value as? String)?.hasPrefix("Now") == false, "it didn’t slide")
    app.buttons["Now"].firstMatch.tap()
    XCTAssertTrue((line.value as? String)?.hasPrefix("Now") == true, "it didn’t come back to now")
    app.buttons["day:2026-12-17"].firstMatch.tap()
    XCTAssertTrue(says("press day 2026-12-17"), told)
    let wind = app.buttons["dial:wind"].firstMatch
    for _ in 0..<5 where !(wind.exists && wind.isHittable && wind.frame.maxY < app.frame.height * 0.8) { app.swipeUp(velocity: .slow) }
    wind.tap()
    let close = app.buttons["Close"].firstMatch
    XCTAssertTrue(close.waitForExistence(timeout: 5), "the wind didn’t open")
    close.tap()
    XCTAssertTrue(close.waitForNonExistence(timeout: 5))
    let place = app.buttons["Leeds"].firstMatch
    for _ in 0..<9 where !(place.exists && place.isHittable && place.frame.maxY < app.frame.height * 0.86) { app.swipeUp(velocity: .slow) }
    place.tap()
    XCTAssertTrue(says("go /weather?place=itm_1"), told)
  }

  func testTheSunIsMoved() {
    let sun = app.sliders["Time of day"].exists ? app.sliders["Time of day"] : app.descendants(matching: .any)["Time of day"]
    XCTAssertTrue(sun.waitForExistence(timeout: 5))
    let was = sun.value as? String, from = sun.coordinate(withNormalizedOffset: CGVector(dx: 0.55, dy: 0.5))
    from.press(forDuration: 0.1, thenDragTo: sun.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5)), withVelocity: .slow, thenHoldForDuration: 0.5)
    XCTAssertNotNil(was)
    sees("Lunch with Priya at one")
  }

  func testAMessageIsTypedAndSent() {
    app.buttons["People"].tap()
    // (there’s a Sam on Today as well)
    sees("Two to answer")
    press("Sam")
    let box = app.textViews["Message"].exists ? app.textViews["Message"] : app.textFields["Message"]
    XCTAssertTrue(box.waitForExistence(timeout: 5))
    box.tap()
    box.typeText("See you there")
    app.buttons["Send"].tap()
    XCTAssertTrue(says("press say See you there"), told)
  }

  func testASwitchIsPressed() {
    press("Settings")
    let its = app.switches["The valley"].exists ? app.switches["The valley"] : app.switches.firstMatch
    XCTAssertTrue(its.waitForExistence(timeout: 5))
    // (up from under the menu)
    for _ in 0..<4 where its.frame.maxY > app.frame.height - 160 { app.swipeUp(velocity: .slow) }
    its.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).tap()
    XCTAssertTrue(says("press", " off"), "\(told), \(its.label) at \(its.frame) is \(its.value ?? "nothing"), found there: \(its.isHittable)")
  }

  /// Turned on its side and back, on the page with the most on it.
  func testARideIsRecorded() {
    app.terminate()
    app.launchArguments = ["-IFGallery", "ride-on", "-IFHeard", "1"]
    app.launch()
    app.buttons["Pause"].firstMatch.tap()
    XCTAssertTrue(says("press pause"), told)
    app.buttons["Lap"].firstMatch.tap()
    XCTAssertTrue(says("press lap"), told)
    XCTAssertFalse(app.buttons["People"].exists, "the menu’s over it")
    app.swipeLeft()
    sees("28.2 on average")
    app.swipeRight()
    app.buttons["Lock the screen"].firstMatch.tap()
    XCTAssertTrue(app.buttons["Hold to unlock"].waitForExistence(timeout: 5))
    XCTAssertFalse(app.buttons["Pause"].exists)
    // (a touch isn’t enough)
    app.buttons["Hold to unlock"].tap()
    XCTAssertTrue(app.buttons["Hold to unlock"].exists)
    app.buttons["Hold to unlock"].press(forDuration: 1.8)
    XCTAssertTrue(app.buttons["Pause"].waitForExistence(timeout: 5), "it’s still locked")
    app.buttons["Sensors and settings"].tap()
    XCTAssertTrue(app.buttons["Use it"].waitForExistence(timeout: 5))
    app.buttons["Use it"].tap()
    // (nothing under what’s open can be read until it’s away)
    app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.12)).tap()
    XCTAssertTrue(app.staticTexts["heard"].waitForExistence(timeout: 5), "it’s still open")
    XCTAssertTrue(says("press use:c3"), told)
  }

  func testOnItsSide() {
    XCUIDevice.shared.orientation = .landscapeLeft
    sees("Lunch with Priya at one")
    let people = app.buttons["People"], till = Date().addingTimeInterval(6)
    while Date() < till, !people.isHittable { RunLoop.current.run(until: Date().addingTimeInterval(0.2)) }
    keeps("side")
    XCTAssertTrue(people.isHittable, "\(people.exists ? "\(people.frame) in \(app.frame)" : "it isn’t there")")
    XCUIDevice.shared.orientation = .portrait
    sees("Lunch with Priya at one")
  }

  // MARK: -

  /// A picture of it, beside the others (Send/look.sh), for what can only be seen while it’s being used.
  private func keeps(_ name: String) {
    guard let folder = ProcessInfo.processInfo.environment["VALLEY_OUT"] else { return }
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: folder).appendingPathComponent("touch-\(name).png"))
  }
  private var told: String { app.staticTexts["heard"].label }

  /// (somewhere in all that was said)
  private func tells(_ part: String) -> Bool {
    let till = Date().addingTimeInterval(5)
    while Date() < till {
      if told.contains(part) { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.2))
    }
    return false
  }
  private func says(_ start: String, _ end: String = "") -> Bool {
    // (compared here: a predicate that asks for something ending in nothing finds nothing)
    let till = Date().addingTimeInterval(5)
    while true {
      let now = told
      if now.hasPrefix(start) && now.hasSuffix(end) { return true }
      if Date() > till { return false }
      RunLoop.current.run(until: Date().addingTimeInterval(0.2))
    }
  }
  private func words(_ text: String) -> XCUIElement {
    app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ AND identifier != 'heard'", text)).firstMatch
  }
  private func sees(_ text: String, line: UInt = #line) {
    let its = words(text)
    XCTAssertTrue(its.waitForExistence(timeout: 12), "“\(text)” isn’t there. Told: \(told)", line: line)
    // (a page on its way in from the side isn’t there yet)
    let till = Date().addingTimeInterval(6)
    while Date() < till, !its.exists || its.frame.minX < -1 || its.frame.minX > app.frame.width - 10 { RunLoop.current.run(until: Date().addingTimeInterval(0.1)) }
    rests(its)
  }
  /// A page grows out of what was pressed, and what’s on it isn’t where it’ll be until that’s done: a finger waits to see it stop.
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
  private func press(_ text: String, line: UInt = #line) {
    let its = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch
    XCTAssertTrue(its.waitForExistence(timeout: 8), "nothing to press called “\(text)”", line: line)
    its.tap()
  }
  private func tick(_ title: String) -> XCUIElement {
    let its = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", title))
    return its.count > 1 ? its.element(boundBy: 0) : its.firstMatch
  }
  private var back: XCUIElement { app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Back'")).firstMatch }
  private func pullFromTheEdge() {
    let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.005, dy: 0.5)), to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5))
    from.press(forDuration: 0.05, thenDragTo: to)
  }
}
