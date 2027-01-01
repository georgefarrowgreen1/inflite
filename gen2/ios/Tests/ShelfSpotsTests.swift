import XCTest

/// Where Search and + are over Library, what Library’s small month is drawn from, and how Money’s line is gone along by ear.
final class ShelfSpotsTests: XCTestCase {
  // MARK: Search and +

  private func place(there: Bool = true, tucked: Bool = false, aside: Bool = false, said: Bool = false, stays: Bool = false) -> ShelfSpots.Place {
    ShelfSpots.place(isThere: there, isTucked: tucked, isAside: aside, isSaid: said, stays: stays)
  }

  func testTheyreOverTheMenuAndMoveIntoItsRoom() {
    XCTAssertEqual(place(), .over)
    XCTAssertEqual(place(tucked: true), .within)
    XCTAssertEqual(place(there: false), .gone)
    XCTAssertEqual(place(there: false, tucked: true, aside: true, stays: true), .gone, "no other page has them, however it’s held")
  }
  func testTheyreAwayWhileSomethingsSaid() {
    XCTAssertEqual(place(said: true), .gone)
    XCTAssertEqual(place(tucked: true, said: true), .within, "drawn in they aren’t in its way")
    XCTAssertEqual(place(said: true, stays: true), .over, "with VoiceOver on, nothing’s taken away")
    XCTAssertEqual(place(aside: true, said: true), .beside)
  }
  func testOnItsSideTheyreInLineWhereTheresRoom() {
    XCTAssertEqual(place(tucked: true, aside: true), .beside)
    XCTAssertTrue(ShelfSpots.isAside(wide: 852, tall: 393, edge: 59))
    XCTAssertTrue(ShelfSpots.isAside(wide: 812, tall: 375, edge: 50))
    XCTAssertFalse(ShelfSpots.isAside(wide: 667, tall: 375, edge: 0), "there’s no room to the right of the orb")
    XCTAssertFalse(ShelfSpots.isAside(wide: 440, tall: 956, edge: 0))
  }
  func testTheMenusOwnRoom() {
    // (as they’re drawn: 206 on a phone that’s 390 wide, and 256 on one that’s 440)
    XCTAssertEqual(ShelfSpots.within(390 - 40), 206)
    XCTAssertEqual(ShelfSpots.within(440 - 40), 256)
    XCTAssertEqual(ShelfSpots.within(100), 112, "never narrower than it was")
  }
  func testWhatsInThemFitsTheNarrowestMenu() {
    // (Search’s picture is 22, “Find” is 34 to 38 of the phone’s letters, and there’s a hairline before +)
    for phone in [320.0, 344, 360, 375, 390, 402, 440] {
      let wide = ShelfSpots.within(phone - 40), its = ShelfSpots.inside(wide)
      XCTAssertLessThanOrEqual(its.lead + 22 + its.gap + 38 + 1 + its.add, wide, "\(phone)")
      XCTAssertGreaterThanOrEqual(its.add, 44)
    }
    // as they’re drawn, but on the narrowest
    XCTAssertEqual(ShelfSpots.inside(206).lead, 20)
    XCTAssertEqual(ShelfSpots.inside(206).add, 63)
  }
  func testAPagesOwnAreFirst() {
    let all = ["add:event", "add:todo", "add:note", "add:list", "add:files", "add:route", "add:trip", "add:folder"]
    XCTAssertEqual(ShelfSpots.own(all), 0, "All has none of its own, so there’s no line")
    XCTAssertEqual(ShelfSpots.own(["add:bill", "add:payment"] + all), 2)
    XCTAssertEqual(ShelfSpots.own(["add:note", "add:event", "add:todo"]), 1)
    XCTAssertEqual(ShelfSpots.own(["add:note"]), 0)
    XCTAssertEqual(ShelfSpots.own([]), 0)
  }

  // MARK: Reading down

  func testTheMenuDrawsInSoonerOnAPageThatHasThem() {
    // (as `Stage` keeps it)
    struct Menu {
      let hasTools: Bool
      var tucked = false
      mutating func reads(to now: Double, since: Double) -> Double {
        let its = ShelfSpots.reads(to: now, since: since, isTucked: tucked, hasTools: hasTools)
        tucked = its.isTucked
        return its.since
      }
    }
    var plain = Menu(hasTools: false), shelf = Menu(hasTools: true)
    // Everywhere else, and on Fitness, it’s as it was: open for the first 40, and in after 48
    XCTAssertEqual(plain.reads(to: 39, since: 0), 39)
    XCTAssertEqual(plain.reads(to: 48, since: 0), 0)
    XCTAssertFalse(plain.tucked)
    XCTAssertEqual(plain.reads(to: 49, since: 0), 49)
    XCTAssertTrue(plain.tucked)
    _ = plain.reads(to: 39, since: 60)
    XCTAssertFalse(plain.tucked)
    // Library: 12 for both
    XCTAssertEqual(shelf.reads(to: 11, since: 0), 11)
    XCTAssertFalse(shelf.tucked)
    XCTAssertEqual(shelf.reads(to: 13, since: 0), 13)
    XCTAssertTrue(shelf.tucked)
    XCTAssertEqual(shelf.reads(to: 30, since: 60), 60, "a little way back up isn’t turning round")
    XCTAssertTrue(shelf.tucked)
    _ = shelf.reads(to: 11, since: 30)
    XCTAssertFalse(shelf.tucked)
    _ = shelf.reads(to: 200, since: 0)
    _ = shelf.reads(to: 160, since: 200)
    XCTAssertFalse(shelf.tucked, "read back up, it returns")
  }
  func testAPageThatGoesOnUnderThemCanBeReadDown() {
    // a page that ends well above them needs nothing
    XCTAssertEqual(ShelfSpots.more(tall: 400, room: 600, foot: 12, slack: 60), 0)
    // one that ends under them can be read down by 60
    XCTAssertEqual(ShelfSpots.more(tall: 590, room: 600, foot: 12, slack: 60), 58)
    XCTAssertEqual(ShelfSpots.more(tall: 640, room: 600, foot: 12, slack: 60), 8)
    // and one that goes on past that is as long as it is
    XCTAssertEqual(ShelfSpots.more(tall: 900, room: 600, foot: 12, slack: 60), 0)
    XCTAssertEqual(ShelfSpots.more(tall: 590, room: 600, foot: 12, slack: 0), 0)
  }

  // MARK: The small month

  func testTheMonthIsEveryThirdDayAndToday() {
    let month = ShelfSpots.month(parts: (0..<22).map { 1 - Double($0) * 0.03 }, long: 31, last: 0.2, bill: 0.867)
    XCTAssertEqual(month.line.count, 8)
    XCTAssertEqual(month.line.first?.x, 0)
    XCTAssertEqual(month.line.last?.x ?? 0, 24.85, accuracy: 0.01)
    XCTAssertEqual(month.line.first?.y, 3)
    XCTAssertEqual(month.bill?.x ?? 0, 34.9, accuracy: 0.01)
    // today’s always its end, and the first of the month its beginning
    for days in 2...31 {
      let its = ShelfSpots.month(parts: (0..<days).map { 1 - Double($0) / 40 }, long: 31, last: 0.1, bill: 1)
      XCTAssertEqual(its.line.first?.x, 0, "\(days)")
      XCTAssertTrue(zip(its.line, its.line.dropFirst()).allSatisfy { $0.x < $1.x }, "\(days)")
      XCTAssertGreaterThanOrEqual((its.bill?.x ?? 0) - (its.line.last?.x ?? 99), 9.9, "\(days): the ring’s clear of today’s dot, to the end of the month")
      XCTAssertLessThanOrEqual(its.bill?.x ?? 99, 35.6)
    }
  }
  func testAMonthWithNoBillHasNoRing() {
    let month = ShelfSpots.month(parts: [1, 0.9, 0.8], long: 31, last: nil, bill: nil)
    XCTAssertNil(month.bill)
    XCTAssertEqual(month.line.last?.x ?? 0, 2 / 30 * 35.5, accuracy: 0.01)
  }
  func testWhichBillsNext() {
    func bill(_ id: String, _ at: Double?, late: Bool? = nil) -> RoomPurse.Bill { RoomPurse.Bill(id: id, title: id, when: "", amount: "", href: "/", at: at, late: late) }
    XCTAssertEqual(ShelfSpots.next([bill("a", 0.4, late: true), bill("b", 0.9)], today: 0.7), 0.7, "one that’s late is due now")
    XCTAssertEqual(ShelfSpots.next([bill("a", nil), bill("b", 0.9)], today: 0.7), 0.9, "and one next month isn’t on this one’s line")
    XCTAssertNil(ShelfSpots.next([bill("a", nil)], today: 0.7))
    XCTAssertNil(ShelfSpots.next([], today: 0.7))
  }

  // MARK: Money’s line, a step at a time

  func testTheLineIsGoneAlongByEar() {
    let sums = PurseSums(parts: [1, 0.9, 0.8], long: 31, bills: [0.95, nil, 0.5], last: 0.2, zero: nil, width: 390, height: 200)
    XCTAssertEqual(ShelfSpots.step(from: nil, on: false, sums), .day(1))
    XCTAssertEqual(ShelfSpots.step(from: .day(1), on: true, sums), .day(2))
    XCTAssertEqual(ShelfSpots.step(from: nil, on: true, sums), .bill(2), "past today it’s the next bill, by its day and not its place in the list")
    XCTAssertEqual(ShelfSpots.step(from: .bill(2), on: true, sums), .bill(0))
    XCTAssertEqual(ShelfSpots.step(from: .bill(0), on: true, sums), .bill(0))
    XCTAssertEqual(ShelfSpots.step(from: .bill(2), on: false, sums), .day(2))
    XCTAssertEqual(ShelfSpots.step(from: .day(0), on: false, sums), .day(0))
  }

  func testTheDotStaysOnTheLineAsItMoves() {
    let sums = PurseSums(parts: [1, 0.9, 0.5, 0.45], long: 31, bills: [0.95], last: 0.2, zero: nil, width: 401, height: 206)
    for day in 0..<4 { XCTAssertEqual(ShelfSpots.height(sums, at: sums.x(day)), sums.y(sums.parts[day]), accuracy: 0.01) }
    // halfway between two days it’s halfway down
    XCTAssertEqual(ShelfSpots.height(sums, at: (sums.x(1) + sums.x(2)) / 2), (sums.y(0.9) + sums.y(0.5)) / 2, accuracy: 0.01)
    // never higher or lower than the two days it’s between
    for step in 0...40 {
      let x = sums.x(3) * Double(step) / 40, day = min(2, Int(x / sums.x(1))), y = ShelfSpots.height(sums, at: x)
      XCTAssertTrue(y >= sums.y(sums.parts[day]) - 0.01 && y <= sums.y(sums.parts[day + 1]) + 0.01, "\(x)")
    }
    // past today it’s straight down to what’ll be left
    XCTAssertEqual(ShelfSpots.height(sums, at: sums.x(part: 1)), sums.y(0.2), accuracy: 0.01)
    XCTAssertEqual(ShelfSpots.height(sums, at: sums.x(part: 0.95)), sums.y(sums.ahead(0.95)), accuracy: 0.01)
    XCTAssertEqual(ShelfSpots.height(sums, at: -9), sums.y(1))
  }
  func testItsDrawnAsTheApprovedPictures() {
    // (the large one: 14 to 180 of 192, and its last ring 7 in from the edge; the small one: 6 to 88 of 100)
    let large = ShelfSpots.line(parts: [1, 0], long: 31, bills: [], last: 0, zero: nil, wide: 390, isSmall: false)
    XCTAssertEqual(large.y(1), 14)
    XCTAssertEqual(large.y(0), 180)
    XCTAssertEqual(large.x(part: 1), 383)
    let small = ShelfSpots.line(parts: [1, 0], long: 31, bills: [], last: 0, zero: nil, wide: 390, isSmall: true)
    XCTAssertEqual(small.y(1) - ShelfSpots.lift, 6)
    XCTAssertEqual(small.y(0) - ShelfSpots.lift, 88)
    // (on its side it’s as tall as there’s room for)
    XCTAssertEqual(ShelfSpots.line(parts: [1, 0], long: 31, bills: [], last: 0, zero: nil, wide: 700, isSmall: false, tall: 130).y(0), 118)
  }

  // MARK: The faces

  func testTheFacesAndTheirCountFitTheNarrowestPhone() {
    for room in [272.0, 327, 342, 392] {
      for count in 1...5 {
        for quiet in [true, false] {
          let its = ShelfSpots.faces(count, isQuiet: quiet, room: room, new: quiet ? 0 : count)
          XCTAssertLessThanOrEqual(its.first + Double(count - 1) * (its.rest + its.gap), room + 0.01, "\(count) in \(room)")
          XCTAssertGreaterThanOrEqual(min(its.first, its.rest), 43.9, "each can be pressed: \(count) in \(room)")
        }
      }
    }
    let three = ShelfSpots.faces(3, isQuiet: false, room: 342, new: 3)
    XCTAssertEqual(three.first, 104)
    XCTAssertEqual(three.rest, 72)
    XCTAssertTrue(three.hasCount)
    // (as drawn on a phone 390 wide, whether it’s one or two figures)
    XCTAssertEqual(ShelfSpots.faces(3, isQuiet: false, room: 342, new: 12).gap, 17)
    // drawn in for it where they have to be, on every phone there is; and never under it
    for room in [272.0, 327, 342, 392] {
      for (count, new) in [(1, 1), (2, 2), (3, 3), (3, 12), (3, 120), (4, 4), (4, 12), (5, 5), (5, 12), (5, 120)] {
        for size in [34.0, 40] {
          let its = ShelfSpots.faces(count, isQuiet: false, room: room, new: new, size: size), wide = its.first + Double(count - 1) * (its.rest + its.gap)
          XCTAssertTrue(its.hasCount || count > 3 && room < 300 || count > 4 && room < 330, "\(new) new isn’t said beside \(count) in \(room)")
          if its.hasCount { XCTAssertLessThanOrEqual(wide + ShelfSpots.aside(new, size: size), room + 0.01, "\(new) lies on a face: \(count) in \(room)") }
          XCTAssertGreaterThanOrEqual(min(its.first, its.rest), 43.9)
          XCTAssertTrue(count == 1 || its.first > its.rest, "whoever’s waiting is the largest")
        }
      }
    }
    XCTAssertTrue(ShelfSpots.faces(3, isQuiet: false, room: 272, new: 3).hasCount)
    XCTAssertTrue(ShelfSpots.faces(5, isQuiet: false, room: 327, new: 12).hasCount)
    XCTAssertFalse(ShelfSpots.faces(5, isQuiet: false, room: 272, new: 5).hasCount, "there’s no room beside five there: it’s said under them")
    XCTAssertFalse(ShelfSpots.faces(3, isQuiet: true, room: 342, new: 0).hasCount)
  }

  // MARK: A trip that’s begun

  func testHowFarTheyveComeIsTheSameOnTheSmallTrip() {
    let sides = [0, 0.5, 1, 1, 1, 1.0], gaps = [48, 48, 96, 80, 49, 44.0], way = ShelfLines.way(sides: sides, gaps: gaps, end: 0)
    // there, and staying: on the straight down
    let stay = ShelfSpots.now(way, after: 2, part: 0.5)
    XCTAssertEqual(stay?.x, 31)
    XCTAssertGreaterThan(stay?.y ?? 0, 13)
    XCTAssertLessThan(stay?.y ?? 99, 23.5)
    // on the way: across, and nowhere near being there
    let going = ShelfSpots.now(way, after: 0, part: 0.5)
    XCTAssertGreaterThan(going?.x ?? 0, 7)
    XCTAssertLessThan(going?.x ?? 99, 19)
    XCTAssertEqual(ShelfSpots.now(way, after: 0, part: 0)?.y ?? 0, 4.5, accuracy: 0.001)
    XCTAssertEqual(ShelfSpots.now(way, after: 5, part: 1)?.x ?? 0, 7, accuracy: 0.001)
    XCTAssertNil(ShelfSpots.now(way, after: 9, part: 0))
    // a long one, with some of it left out, never puts them off the line
    let long = ShelfLines.way(sides: [0, 1, 1, 0, 0, 1], gaps: [48, 80, 48, 80, 48, 44], end: 0)
    for stop in 0..<6 { XCTAssertTrue((4.4...32.1).contains(ShelfSpots.now(long, after: stop, part: 0.5)?.y ?? 0)) }
  }
}
