import XCTest

/// Library’s bar, All, Mail, Money, and Search and +, used as somebody would. It’s all made up (`-IFGallery shelf`), and what the web page would have been told is read back.
@MainActor final class ShelfTouches: XCTestCase {
  private var app = XCUIApplication()
  private static let names = ["All", "Mail", "Money", "Files", "Notes", "Lists", "Trips"]

  override func setUp() async throws {
    continueAfterFailure = false
    XCUIDevice.shared.orientation = .portrait
  }
  override func tearDown() async throws { XCUIDevice.shared.orientation = .portrait }

  // MARK: The bar

  func testEachIsOpenedByTheBar() {
    opens()
    for name in Self.names.dropFirst() + ["All"] {
      bar(name).tap()
      isOpen(name)
      XCTAssertTrue(says("press page \(name.lowercased())"), "\(name): \(told)")
    }
  }

  func testLibraryPressedGoesToAll() {
    opens(["-IFOpen", "money"])
    isOpen("Money")
    app.buttons["Library"].firstMatch.tap()
    isOpen("All")
  }

  // MARK: All

  func testAllOpensTheOthers() {
    opens()
    button("Money, £412 left", under: true).tap()
    isOpen("Money")
    bar("All").tap()
    isOpen("All")
    button("The lake", under: true).tap()
    XCTAssertTrue(says("go /file/lake"), told)
  }

  func testWhatWantsAnAnswerIsAnswered() {
    opens()
    button("I’m in").tap()
    XCTAssertTrue(says("press ask:yes:t_ride"), told)
  }

  func testWhatsKeptAtTheTopIsNearItsFoot() {
    opens()
    let keys = button("Spare keys, sealed", under: true)
    for _ in 0..<5 where !(keys.exists && keys.isHittable) { app.swipeUp(velocity: .slow) }
    keys.tap()
    XCTAssertTrue(says("go /note/keys"), told)
  }

  // MARK: Mail

  func testAFaceIsChosenAndThenOpened() {
    opens(["-IFOpen", "mail"])
    isOpen("Mail")
    XCTAssertTrue(words("Ben needs an answer").exists)
    let ada = button("Ada, 08:12", under: true)
    ada.tap()
    XCTAssertTrue(words("Ada has written").waitForExistence(timeout: 4), "her letter isn’t said")
    XCTAssertTrue(ada.isSelected)
    keeps("shelf-face")
    ada.tap()
    XCTAssertTrue(says("go /mail/t_hall"), told)
  }

  func testALetterThatsBeenReadIsOpened() {
    opens(["-IFOpen", "mail"])
    isOpen("Mail")
    let its = button("Hollin Plumbing", under: true)
    for _ in 0..<4 where !(its.exists && its.isHittable) { app.swipeUp(velocity: .slow) }
    its.tap()
    XCTAssertTrue(says("go /mail/t_visit"), told)
  }

  // MARK: Money

  func testTheMonthIsSlidAlong() {
    opens(["-IFOpen", "money"])
    isOpen("Money")
    let month = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "The month so far")).firstMatch
    XCTAssertTrue(month.waitForExistence(timeout: 6))
    // (the 6th, five days along)
    month.coordinate(withNormalizedOffset: CGVector(dx: 0.164, dy: 0.5)).tap()
    XCTAssertTrue(words("Bike shop £190").waitForExistence(timeout: 3), "it doesn’t say what went that day")
    // (a colour, a cost and the year change it. A finger along the month never does)
    XCTAssertTrue(words("£412").exists, "the figure isn’t what’s left now")
    keeps("shelf-day")
    XCTAssertTrue(words("Bike shop £190").waitForNonExistence(timeout: 6), "it didn’t go back to today")
    // (a finger along it moves the glass, and never the page)
    month.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.5)).press(
      forDuration: 0.05, thenDragTo: month.coordinate(withNormalizedOffset: CGVector(dx: 0.164, dy: 0.5)), withVelocity: .slow, thenHoldForDuration: 0.3)
    isOpen("Money")
  }

  func testABillIsOpened() {
    opens(["-IFOpen", "money"])
    isOpen("Money")
    let its = button("Hollin Plumbing", under: true)
    for _ in 0..<4 where !(its.exists && its.isHittable) { app.swipeUp(velocity: .slow) }
    its.tap()
    XCTAssertTrue(says("go /item/visit"), told)
  }

  // MARK: What Money has more of

  func testBothBillsAreInSightAsItOpens() {
    opensPurse()
    let find = app.buttons["Find"].firstMatch
    for name in ["Hollin Plumbing", "Gym"] {
      let its = button(name, under: true)
      XCTAssertTrue(its.exists && its.isHittable, name)
      XCTAssertLessThan(its.frame.midY, find.frame.minY, "\(name) is behind Search")
    }
  }

  func testAColourAndBack() {
    opensPurse()
    button("Food, £286", under: true).tap()
    XCTAssertTrue(words("on food, £24 less than usual").waitForExistence(timeout: 4), "it doesn’t say what went on it")
    XCTAssertTrue(words("£286").exists)
    XCTAssertTrue(button("Food, £286", under: true).isSelected)
    XCTAssertFalse(button("Hollin Plumbing", under: true).exists, "the bills are still there")
    keeps("shelf-colour")
    let paid = button("Greengrocer", under: true)
    for _ in 0..<4 where !(paid.exists && paid.isHittable) { app.swipeUp(velocity: .slow) }
    rests(paid)
    paid.tap()
    XCTAssertTrue(says("press sort:"), told)
    opensPurse()
    button("Food, £286", under: true).tap()
    XCTAssertTrue(words("on food, £24 less than usual").waitForExistence(timeout: 4))
    button("Food, £286", under: true).tap()
    XCTAssertTrue(words("about £40 a day after bills").waitForExistence(timeout: 4), "the same again isn’t the month")
    // (and its line is the other way back)
    button("Bikes, £190", under: true).tap()
    let line = any("£190 on bikes")
    XCTAssertTrue(line.waitForExistence(timeout: 4))
    line.tap()
    XCTAssertTrue(words("about £40 a day after bills").waitForExistence(timeout: 4), "its line isn’t the way back")
  }

  /// From one colour to another, and then a finger along its days: they’re its own, and the page beside it never comes.
  func testASecondColoursDaysAreItsOwnToo() {
    opensPurse()
    button("Food, £286", under: true).tap()
    XCTAssertTrue(words("on food, £24 less than usual").waitForExistence(timeout: 4))
    button("Bikes, £190", under: true).tap()
    let line = any("£190 on bikes")
    XCTAssertTrue(line.waitForExistence(timeout: 4))
    rests(line)
    // (once the first has faded right out)
    _ = words("on food, £24 less than usual").waitForNonExistence(timeout: 4)
    line.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).press(
      forDuration: 0.05, thenDragTo: line.coordinate(withNormalizedOffset: CGVector(dx: 0.1, dy: 0.5)), withVelocity: .slow, thenHoldForDuration: 0.3)
    isOpen("Money")
    XCTAssertTrue(line.exists, "the page beside it came")
  }

  func testACostIsPulledDown() {
    opensPurse()
    pulls(60)
    XCTAssertTrue(words("a day, if you spend").waitForExistence(timeout: 4), "the line wasn’t taken")
    isOpen("Money")
    let cost = any("The cost")
    XCTAssertTrue(cost.exists)
    keeps("shelf-cost")
    let was = cost.value as? String
    app.buttons["More"].firstMatch.tap()
    XCTAssertNotEqual(cost.value as? String, was, "+ did nothing")
    app.buttons["Less"].firstMatch.tap()
    XCTAssertEqual(cost.value as? String, was, "− isn’t the other way")
    let never = button("Never mind")
    for _ in 0..<4 where !never.isHittable { app.swipeUp(velocity: .slow) }
    never.tap()
    XCTAssertTrue(words("about £40 a day after bills").waitForExistence(timeout: 4), "it’s not the month again")
    XCTAssertFalse(told.contains("try:"), "the page was told of it: \(told)")
  }
  func testACostIsTriedByItsRow() {
    opensPurse()
    let row = button("Try a cost", under: true)
    for _ in 0..<5 where !(row.exists && row.isHittable) { app.swipeUp(velocity: .slow) }
    rests(row)
    row.tap()
    let says = words("a day, if you spend")
    XCTAssertTrue(says.waitForExistence(timeout: 4))
    rests(says)
    XCTAssertTrue(says.isHittable, "the picture isn’t back in sight")
    let remind = button("Remind me then")
    for _ in 0..<4 where !(remind.exists && remind.isHittable) { app.swipeUp(velocity: .slow) }
    remind.tap()
    XCTAssertTrue(self.says("press try:remind"), told)
    XCTAssertTrue(words("about £40 a day after bills").waitForExistence(timeout: 4))
  }

  func testTheYearIsPinchedEitherWay() {
    opensPurse()
    let month = any("The month so far"), year = any("The year, a month at a time")
    XCTAssertTrue(month.waitForExistence(timeout: 6))
    for scale in [1.8, 0.5] as [CGFloat] {
      month.pinch(withScale: scale, velocity: scale > 1 ? 2 : -2)
      XCTAssertTrue(words("kept this year so far").waitForExistence(timeout: 4), "\(scale): it didn’t turn over")
      XCTAssertTrue(year.exists)
      isOpen("Money")
      keeps("shelf-year")
      year.pinch(withScale: scale, velocity: scale > 1 ? 2 : -2)
      XCTAssertTrue(words("about £40 a day after bills").waitForExistence(timeout: 4), "\(scale): it didn’t turn back")
    }
    // (and the page isn’t left held still)
    let gym = button("Gym", under: true), was = gym.frame.minY
    app.swipeUp(velocity: .slow)
    XCTAssertLessThan(gym.frame.minY, was - 40, "it doesn’t scroll any more")
  }
  func testTheYearByItsRow() {
    opensPurse()
    let row = button("The year, £1,750", under: true)
    for _ in 0..<5 where !(row.exists && row.isHittable) { app.swipeUp(velocity: .slow) }
    rests(row)
    row.tap()
    let says = words("kept this year so far")
    XCTAssertTrue(says.waitForExistence(timeout: 4))
    rests(says)
    XCTAssertTrue(says.isHittable, "the picture isn’t back in sight")
    let year = any("The year, a month at a time")
    // (May, the fifth of twelve)
    year.coordinate(withNormalizedOffset: CGVector(dx: 0.375, dy: 0.5)).tap()
    XCTAssertTrue(words("£315 kept").waitForExistence(timeout: 3), "it doesn’t say how that month was")
    let back = button("Back to December", under: true)
    for _ in 0..<5 where !(back.exists && back.isHittable) { app.swipeUp(velocity: .slow) }
    rests(back)
    back.tap()
    XCTAssertTrue(words("about £40 a day after bills").waitForExistence(timeout: 4))
  }

  /// Nothing of this is ever in the way of the page: it’s read down from the picture, the line as well, and it turns from the strip and the figure.
  func testThePageStillScrollsAndTurns() {
    for dx in [0.3, 0.9] {
      opensPurse()
      let month = any("The month so far"), was = month.frame.minY
      month.coordinate(withNormalizedOffset: CGVector(dx: dx, dy: 0.66)).press(forDuration: 0.02, thenDragTo: month.coordinate(withNormalizedOffset: CGVector(dx: dx, dy: -0.3)), withVelocity: .default, thenHoldForDuration: 0.1)
      XCTAssertLessThan(month.frame.minY, was - 60, "it isn’t read down from \(dx) along the picture")
      XCTAssertFalse(words("a day, if you spend").exists)
      // (read down, the line’s only part of the page)
      month.coordinate(withNormalizedOffset: CGVector(dx: dx, dy: 0.66)).press(forDuration: 0.02, thenDragTo: month.coordinate(withNormalizedOffset: CGVector(dx: dx, dy: 1.2)), withVelocity: .default, thenHoldForDuration: 0.1)
      XCTAssertFalse(words("a day, if you spend").exists, "a cost was tried by somebody going back up")
    }
    opensPurse()
    let food = button("Food, £286", under: true), at = food.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    at.withOffset(CGVector(dx: 120, dy: 0)).press(forDuration: 0.05, thenDragTo: at.withOffset(CGVector(dx: -80, dy: 0)))
    isOpen("Files")
    bar("Money").tap()
    isOpen("Money")
    let figure = words("£412").coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
    figure.withOffset(CGVector(dx: 160, dy: 0)).press(forDuration: 0.05, thenDragTo: figure.withOffset(CGVector(dx: -40, dy: 0)))
    isOpen("Files")
  }

  private func opensPurse() {
    opens(["-IFOpen", "money"], gallery: "shelf-purse")
    isOpen("Money")
    rests(any("The month so far"))
  }
  private func any(_ label: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", label)).firstMatch }
  /// The dotted line, half-way to payday, taken hold of and pulled that far down.
  private func pulls(_ down: CGFloat) {
    let month = any("The month so far"), from = month.coordinate(withNormalizedOffset: CGVector(dx: 0.83, dy: 0.66))
    from.press(forDuration: 0.02, thenDragTo: from.withOffset(CGVector(dx: 0, dy: down)), withVelocity: .slow, thenHoldForDuration: 0.2)
  }

  // MARK: Search and +

  func testSearchAndAddAreOverTheMenu() {
    opens()
    let find = app.buttons["Find"].firstMatch, add = app.buttons["Add"].firstMatch, orb = app.buttons["Ask"].firstMatch
    XCTAssertTrue(find.waitForExistence(timeout: 6))
    XCTAssertTrue(find.isHittable && add.isHittable)
    XCTAssertLessThan(add.frame.maxY, orb.frame.minY, "they aren’t over the menu")
    add.tap()
    let event = app.buttons["Event"].firstMatch
    XCTAssertTrue(event.waitForExistence(timeout: 6), "nothing can be added")
    keeps("shelf-add")
    rests(event)
    event.tap()
    XCTAssertTrue(says("press add:event"), told)
    find.tap()
    XCTAssertTrue(says("go /search"), told)
  }

  func testAddBeginsWithWhatThePageIsOf() {
    opens(["-IFOpen", "money"])
    isOpen("Money")
    app.buttons["Add"].firstMatch.tap()
    let bill = app.buttons["Bill"].firstMatch, event = app.buttons["Event"].firstMatch
    XCTAssertTrue(bill.waitForExistence(timeout: 6), "a bill can’t be added")
    rests(bill)
    // (the menu opens upwards, so what’s first is lowest)
    XCTAssertGreaterThan(bill.frame.minY, event.frame.minY)
    bill.tap()
    XCTAssertTrue(says("press add:bill"), told)
  }

  func testTheyMoveIntoTheMenusRoomAsItsRead() {
    opens()
    let find = app.buttons["Find"].firstMatch, orb = app.buttons["Ask"].firstMatch
    XCTAssertTrue(find.waitForExistence(timeout: 6))
    app.swipeUp(velocity: .slow)
    rests(find)
    XCTAssertEqual(find.frame.midY, orb.frame.midY, accuracy: 3, "they aren’t in line with the orb")
    XCTAssertLessThan(find.frame.maxX, orb.frame.minX)
    XCTAssertFalse(app.buttons["People"].exists, "the menu hasn’t drawn in")
    keeps("shelf-tucked")
    app.swipeDown(velocity: .fast)
    app.swipeDown(velocity: .fast)
    XCTAssertTrue(app.buttons["People"].waitForExistence(timeout: 6))
    rests(find)
    XCTAssertLessThan(find.frame.maxY, orb.frame.minY, "they didn’t come back")
  }

  /// Whatever’s gone by under them, on each of the seven and down to its foot, they’re what’s found where they are.
  func testTheBarAndTheTwoStayOnTop() {
    var under: [String] = []
    for page in Self.names {
      opens(["-IFOpen", page.lowercased()])
      isOpen(page)
      for n in 0..<3 {
        let find = app.buttons["Find"].firstMatch, add = app.buttons["Add"].firstMatch
        rests(find)
        for name in Self.names where !bar(name).isHittable { under.append("\(name) in the bar, on \(page) at \(n): \(bar(name).frame)") }
        // (once they’ve moved into the menu’s room Find is pressed, in the next one. VoiceOver keeps the menu whole, so it never finds them there)
        for (its, name) in [(find, "Find"), (add, "Add")] where !its.isHittable && !(name == "Find" && its.exists && its.frame.height > 54) { under.append("\(name), on \(page) at \(n): \(its.exists ? its.frame : CGRect.null)") }
        app.swipeUp(velocity: 260)
      }
    }
    XCTAssertEqual(under, [], "something else is found where these are")
  }

  /// A finger on Find has Search, wherever that is by then and whatever’s under it.
  func testFindIsPressedWhereverItIs() {
    for page in Self.names {
      opens(["-IFOpen", page.lowercased()])
      isOpen(page)
      app.swipeUp(velocity: 260)
      let find = app.buttons["Find"].firstMatch
      rests(find)
      find.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
      XCTAssertTrue(says("go /search"), "\(page), at \(find.frame): \(told)")
    }
  }

  /// A swipe anywhere that nothing else is slid goes to the one beside it, there and back.
  func testEachIsOpenedByASwipe() {
    opens()
    func swipes(_ way: CGFloat) {
      let at = { (x: CGFloat) in self.app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: 0.76)) }
      at(0.5 - way * 0.35).press(forDuration: 0.05, thenDragTo: at(0.5 + way * 0.35))
    }
    for name in Self.names.dropFirst() {
      swipes(-1)
      isOpen(name)
    }
    for name in Self.names.dropLast().reversed() {
      swipes(1)
      isOpen(name)
    }
  }

  func testNoOtherPageHasThem() {
    opens(gallery: "fits")
    XCTAssertFalse(app.buttons["Find"].exists)
    XCTAssertFalse(app.buttons["Add"].exists)
  }

  func testOnItsSide() {
    opens()
    XCUIDevice.shared.orientation = .landscapeLeft
    let find = app.buttons["Find"].firstMatch, orb = app.buttons["Ask"].firstMatch
    rests(find)
    keeps("shelf-side")
    XCTAssertTrue(find.isHittable && orb.isHittable)
    XCTAssertFalse(find.frame.intersects(orb.frame))
  }

  // MARK: -

  private func opens(_ more: [String] = [], gallery: String = "shelf") {
    app.terminate()
    app = XCUIApplication()
    app.launchArguments = ["-IFGallery", gallery, "-IFHeard", "1"] + more
    app.launch()
    XCTAssertTrue(app.staticTexts["heard"].waitForExistence(timeout: 20), "it never opened")
    rests(bar("All"))
  }
  /// One of the seven in the bar. (It says how that page is after its name)
  private func bar(_ name: String) -> XCUIElement {
    let all = app.buttons.matching(NSPredicate(format: "label == %@ OR label BEGINSWITH %@", name, name + ","))
    for _ in 0..<40 {
      if let its = all.allElementsBoundByIndex.first(where: { $0.frame.height > 50 && $0.frame.width < 140 && $0.frame.minY < 160 }) { return its }
      RunLoop.current.run(until: Date().addingTimeInterval(0.25))
    }
    return all.firstMatch
  }
  private func isOpen(_ name: String, line: UInt = #line) {
    let till = Date().addingTimeInterval(6)
    while Date() < till, !bar(name).isSelected { RunLoop.current.run(until: Date().addingTimeInterval(0.15)) }
    XCTAssertTrue(bar(name).isSelected, "\(name) isn’t open. Told: \(told)", line: line)
    RunLoop.current.run(until: Date().addingTimeInterval(0.5))
  }
  /// `under`: on the page, and not in the bar.
  private func button(_ label: String, under: Bool = false) -> XCUIElement {
    let its = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", label))
    _ = its.firstMatch.waitForExistence(timeout: under ? 2 : 8)
    guard under else { return its.firstMatch }
    let foot = bar("All").frame.maxY
    return its.allElementsBoundByIndex.first { $0.frame.minY > foot - 1 && $0.frame.midX > 0 && $0.frame.midX < app.frame.width } ?? its.firstMatch
  }
  private func words(_ text: String) -> XCUIElement { app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@ AND identifier != 'heard'", text)).firstMatch }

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
