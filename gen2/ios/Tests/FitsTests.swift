import XCTest

/// The bar, the arc, the nights and the week of Fitness’s seven.
final class FitsTests: XCTestCase {
  private typealias Spot = FitsSums.Spot

  // MARK: The bar

  /// How wide the bar is on a phone that’s so wide: 8 from either side.
  private func slots(_ phone: Double, at place: Double) -> [RoomsSums.Slot] {
    FitsSums.slots(wide: phone - 16, names: FitsSums.names(wide: phone - 16, isNamed: phone >= FitsSums.narrow), place: place)
  }

  func testEachOfTheSevenHasItsPlace() {
    for phone in [320.0, 375, 390, 402, 440, 640] {
      for place in 0..<7 {
        let all = slots(phone, at: Double(place))
        XCTAssertEqual(all.count, 7)
        XCTAssertEqual(all[0].x, 4, accuracy: 0.001)
        XCTAssertEqual(all[6].x + all[6].wide, phone - 20, accuracy: 0.001, "they go from end to end")
        for (a, b) in zip(all, all.dropFirst()) { XCTAssertEqual(a.x + a.wide, b.x, accuracy: 0.001) }
        XCTAssertEqual(all.map(\.share), (0..<7).map { $0 == place ? 1 : 0 })
      }
    }
    let ordinary = slots(390, at: 1), smaller = slots(375, at: 1), narrow = slots(320, at: 1)
    XCTAssertEqual(ordinary[1].wide, 98, accuracy: 0.001)
    XCTAssertEqual(ordinary[0].wide, 44.67, accuracy: 0.01)
    XCTAssertEqual(smaller[1].wide, 98, accuracy: 0.001)
    XCTAssertEqual(smaller[0].wide, 42.17, accuracy: 0.01)
    for slot in narrow { XCTAssertEqual(slot.wide, 42.29, accuracy: 0.01, "there’s no name in it, so all seven are the same") }
  }

  func testTheFillGoesFromOneToTheNext() {
    let half = slots(390, at: 1.5), pill = RoomsSums.pill(half, place: 1.5)
    XCTAssertEqual(half[1].wide, half[2].wide, accuracy: 0.001)
    XCTAssertGreaterThan(pill.x, half[1].x)
    XCTAssertLessThan(pill.x, half[2].x)
    var x = -1.0
    for step in 0...60 {
      let place = Double(step) / 10, now = RoomsSums.pill(slots(390, at: place), place: place)
      // (it grows as it comes, so its edge may be a third of a point early)
      XCTAssertGreaterThan(now.x, x - 0.5, "it never goes back on its way")
      x = now.x
    }
  }

  func testAFingerIsOnOneOrBetweenTwo() {
    XCTAssertEqual(FitsSums.place(0, wide: 374), 0)
    XCTAssertEqual(FitsSums.place(900, wide: 374), 6)
    XCTAssertEqual(FitsSums.place(187, wide: 374), 3, accuracy: 0.001)
    XCTAssertEqual(FitsSums.place(4 + 366 / 7.0, wide: 374), 0.5, accuracy: 0.001)
    XCTAssertEqual(FitsSums.place(.nan, wide: 374), 0)
    XCTAssertEqual(FitsSums.place(40, wide: 0), 0)
  }

  /// Library has six for a guest: the open one’s as wide as ever, and the rest have what’s left.
  func testThereMayBeFiveOrSix() {
    for count in 5...7 {
      for place in 0..<count {
        let all = FitsSums.slots(wide: 374, names: FitsSums.names(wide: 374, isNamed: true, count: count), place: Double(place))
        XCTAssertEqual(all.count, count)
        XCTAssertEqual(all[place].wide, FitsSums.openWide, accuracy: 0.001)
        XCTAssertEqual(all[count - 1].x + all[count - 1].wide, 370, accuracy: 0.001)
        XCTAssertTrue(all.allSatisfy { $0.wide >= 44 })
      }
      XCTAssertEqual(FitsSums.place(900, wide: 374, count: count), Double(count - 1))
      XCTAssertEqual(FitsSums.turned(-300, at: count - 1, wide: 390, count: count), count - 1)
      XCTAssertEqual(FitsSums.turned(-300, at: count - 2, wide: 390, count: count), count - 1)
      XCTAssertGreaterThan(FitsSums.slid(-200, at: count - 1, step: 390, count: count), -60)
    }
  }

  // MARK: Turning

  func testASwipeTurnsThePage() {
    XCTAssertEqual(FitsSums.turned(-141, at: 0, wide: 390), 1)
    XCTAssertEqual(FitsSums.turned(-139, at: 0, wide: 390), 0, "not that far, and it goes back")
    XCTAssertEqual(FitsSums.turned(200, at: 3, wide: 390), 2)
    XCTAssertEqual(FitsSums.turned(300, at: 0, wide: 390), 0, "there’s nothing before All")
    XCTAssertEqual(FitsSums.turned(-300, at: 6, wide: 390), 6)
    XCTAssertEqual(FitsSums.turned(-2_000, at: 2, wide: 390), 3, "however hard it’s thrown, it’s one page")
  }

  func testAPageGoesWithTheFinger() {
    XCTAssertEqual(FitsSums.slid(-120, at: 0, step: 390), -120)
    XCTAssertEqual(FitsSums.slid(-500, at: 0, step: 390), -390)
    let gives = FitsSums.slid(200, at: 0, step: 390)
    XCTAssertGreaterThan(gives, 10)
    XCTAssertLessThan(gives, 60, "it only gives a little where there’s no page")
    XCTAssertEqual(FitsSums.slid(-200, at: 6, step: 390), -gives)
    XCTAssertEqual(FitsSums.slid(200, at: 6, step: 390), 200)
  }

  // MARK: The arc

  private let made: [(got: Double, of: Double)] = [(30, 30), (26, 26), (26, 44)]

  func testTheArcGoesRound() {
    let centre = Spot(195, 158)
    XCTAssertEqual([0, 0.5, 1, -3, 9].map { FitsSums.angle($0) }, [-112, 0, 112, -112, 112])
    XCTAssertEqual(FitsSums.part(FitsSums.angle(0.82)), 0.82, accuracy: 0.0001)
    let top = FitsSums.on(0, centre: centre, round: 122), right = FitsSums.on(90, centre: centre, round: 122)
    XCTAssertEqual(top.x, 195, accuracy: 0.001)
    XCTAssertEqual(top.y, 36, accuracy: 0.001)
    XCTAssertEqual(right.x, 317, accuracy: 0.001)
    // (all of it is in the 240 there are for it, however full it is)
    for step in 0...20 {
      let its = FitsSums.on(FitsSums.angle(Double(step) / 20), centre: centre, round: 122)
      XCTAssertGreaterThan(its.y - 15, 0)
      XCTAssertLessThan(its.y + 25, 240)
    }
  }

  func testItComesApartInItsPlace() {
    let all = FitsSums.pieces(made)
    XCTAssertEqual(all[0].from, -112)
    XCTAssertEqual(all[2].to, 112, accuracy: 0.001)
    XCTAssertEqual(all[1].from - all[0].to, 15, accuracy: 0.001)
    XCTAssertEqual(all[2].from - all[1].to, 15, accuracy: 0.001)
    XCTAssertEqual((all[0].to - all[0].from) / 30, (all[2].to - all[2].from) / 44, accuracy: 0.001, "each is as long as the most it could be")
    XCTAssertEqual(all[0].filled, all[0].to, accuracy: 0.001)
    XCTAssertEqual((all[2].filled - all[2].from) / (all[2].to - all[2].from), 26 / 44.0, accuracy: 0.001)
    XCTAssertEqual(FitsSums.pieces([]), [])
    XCTAssertEqual(FitsSums.pieces([(0, 0)]), [])
  }

  func testOneArcBecomesThree() {
    let whole = FitsSums.arc(0.82, made, apart: 0)
    XCTAssertEqual(whole.count, 1)
    XCTAssertEqual(whole[0].litTo, FitsSums.angle(0.82))
    // (just as it begins, it’s still the same arc)
    let begins = FitsSums.arc(0.82, made, apart: 1e-9)
    XCTAssertEqual(begins.count, 3)
    XCTAssertEqual(begins[0].litFrom, -112, accuracy: 0.001)
    XCTAssertEqual(begins[2].litTo, FitsSums.angle(0.82), accuracy: 0.001)
    XCTAssertEqual(begins[2].to, 112, accuracy: 0.001)
    XCTAssertEqual(begins[0].litTo, begins[1].litFrom, accuracy: 0.001)
    XCTAssertEqual(begins[2].hues.1, 0.82, accuracy: 0.0001)
    for (part, piece) in zip(FitsSums.arc(0.82, made, apart: 1), FitsSums.pieces(made)) {
      XCTAssertEqual(part.from, piece.from, accuracy: 0.001)
      XCTAssertEqual(part.to, piece.to, accuracy: 0.001)
      XCTAssertEqual(part.litTo, piece.filled, accuracy: 0.001)
    }
    XCTAssertEqual(FitsSums.arc(0.6, [], apart: 1).count, 1, "with nothing it’s made of, there’s only the one")
    XCTAssertEqual(FitsSums.arc(0, [(0, 30), (0, 70)], apart: 1).count, 1)
  }

  // MARK: The nights

  func testNightsAreInARow() throws {
    let all = FitsSums.nights([0.5, nil, 1, 0], wide: 176, tall: 62)
    XCTAssertEqual(try XCTUnwrap(all[0]), Spot(6, 31))
    XCTAssertNil(all[1])
    XCTAssertEqual(try XCTUnwrap(all[3]).x, 168, accuracy: 0.001, "the last has room for its ring")
    XCTAssertEqual(try XCTUnwrap(all[2]).y, 31 - 0.5 * 62 * 1.18, accuracy: 0.001)
    XCTAssertEqual(FitsSums.nights([0.5], wide: 176, tall: 62), [Spot(168, 31)])
    XCTAssertEqual(FitsSums.nights([], wide: 176, tall: 62), [])
    let band = FitsSums.usual(0.3, 0.66, tall: 62)
    XCTAssertEqual(band.tall, 0.36 * 62 * 1.18, accuracy: 0.001)
    XCTAssertEqual(band.top, 31 - 0.16 * 62 * 1.18, accuracy: 0.001)
    XCTAssertEqual(FitsSums.usual(0.5, 0.5, tall: 62).tall, 8, "it’s never too thin to be seen")
  }

  // MARK: The week

  private func day(_ id: Int, was: FitsLong? = nil, ahead: FitsLong? = nil, today: Bool? = nil) -> FitsWeek.Day {
    FitsWeek.Day(id: "\(id)", short: "M", name: "Monday", title: "Easy spin", was: was, ahead: ahead, today: today, href: "/fitness/plan", says: "Monday")
  }
  private func week(longest: Double) -> [FitsWeek.Day] {
    [
      day(0, was: FitsLong(easy: 60, hard: 0, plain: 0)), day(1, was: FitsLong(easy: 38, hard: 42, plain: 0)), day(2),
      day(3, ahead: FitsLong(easy: 32, hard: 36, plain: 0), today: true), day(4), day(5, ahead: FitsLong(easy: 62, hard: 0, plain: 0)), day(6, ahead: FitsLong(easy: longest - 36, hard: 36, plain: 0)),
    ]
  }

  func testTheWeekIsAsTallAsItsLongestDay() {
    XCTAssertEqual(FitsSums.scale(week(longest: 150), tall: 214, gap: 3), 1.38, "an ordinary week isn’t drawn larger")
    for longest in [60.0, 150, 240, 480, 900] {
      let bars = FitsSums.bars(week(longest: longest), tall: 214)
      XCTAssertGreaterThanOrEqual(bars.map(\.top).min() ?? -1, -0.001, "\(longest) minutes go out of the top")
      XCTAssertTrue(bars.allSatisfy { $0.top + $0.tall <= 214.001 })
    }
    XCTAssertEqual(FitsSums.scale([], tall: 214), 1.38)
  }

  func testADayIsEasyUnderHard() {
    let bars = FitsSums.bars(week(longest: 150), tall: 214)
    let tuesday = bars.filter { $0.day == 1 }
    XCTAssertEqual(tuesday.map(\.sort), [.easy, .hard])
    XCTAssertEqual(tuesday[0].top + tuesday[0].tall, 214, accuracy: 0.001)
    XCTAssertEqual(tuesday[0].tall, 38 * 1.38, accuracy: 0.001)
    XCTAssertEqual(tuesday[0].top - (tuesday[1].top + tuesday[1].tall), 3, accuracy: 0.001)
    XCTAssertEqual(bars.filter { $0.day == 2 }, [FitsSums.Bar(day: 2, top: 194, tall: 20, sort: nil)], "a rest is only a mark")
    XCTAssertEqual(Set(bars.filter(\.isPale).map(\.day)), [5, 6], "today’s is today’s, done or not")
  }

  func testADayThatsDoneAndGoesOnHasBoth() {
    let both = day(3, was: FitsLong(easy: 30, hard: 0, plain: 45), ahead: FitsLong(easy: 40, hard: 20, plain: 0))
    XCTAssertEqual(FitsSums.bars([both], tall: 214).map(\.sort), [.easy, .plain, .easy, .hard])
    XCTAssertEqual(FitsSums.bars([both], tall: 214).map(\.isPale), [false, false, true, true])
    XCTAssertGreaterThanOrEqual(FitsSums.bars([day(0, was: both.was.map { FitsLong(easy: $0.easy * 8, hard: 0, plain: $0.plain) }, ahead: both.ahead)], tall: 214).map(\.top).min() ?? -1, -0.001)
  }

  func testWhichDayIsUnderAFinger() {
    for n in 0..<7 { XCTAssertEqual(FitsSums.day(under: FitsSums.day(n, wide: 342), wide: 342), n) }
    XCTAssertEqual(FitsSums.day(under: -40, wide: 342), 0)
    XCTAssertEqual(FitsSums.day(under: 1_000, wide: 342), 6)
  }

  // MARK: The rest

  func testAnyNumberOfWeeksAreSix() {
    func weeks(_ count: Int) -> [FitsRace.Week] { (0..<count).map { FitsRace.Week(id: "\($0)", minutes: Double($0 + 1) * 30, phase: $0 + 1 == count ? .race : .steady, title: "", text: "", says: "") } }
    for count in 0...60 {
      let six = FitsSums.six(weeks(count))
      XCTAssertEqual(six.count, min(6, count))
      XCTAssertEqual(six.last?.high ?? 1, 1)
      if count > 0 { XCTAssertEqual(six.last?.phase, .race, "the last week’s always the last") }
      XCTAssertEqual(six.map(\.high), six.map(\.high).sorted())
    }
    XCTAssertEqual(FitsSums.six(weeks(6).map { FitsRace.Week(id: $0.id, minutes: 0, title: "", text: "", says: "") }).map(\.high), Array(repeating: 0, count: 6))
  }

  func testARestIsNeverAsTallAsASession() {
    // (a phone on its side, down to one with larger text; and a week with something short in it)
    for tall in [214.0, 102, 80, 58, 20] {
      for longest in [60.0, 150, 900] {
        for days in [week(longest: longest), week(longest: longest) + [day(6, was: FitsLong(easy: 12, hard: 0, plain: 0))]] {
          let bars = FitsSums.bars(days, tall: tall), rest = try! XCTUnwrap(bars.first { $0.sort == nil })
          for n in Set(bars.filter { $0.sort != nil }.map(\.day)) {
            let its = bars.filter { $0.day == n && $0.sort != nil }, high = tall - (its.map(\.top).min() ?? tall)
            XCTAssertLessThanOrEqual(rest.tall, max(2, high / 2) + 0.001, "day \(n) at \(tall), the longest \(longest)")
          }
          XCTAssertEqual(rest.top + rest.tall, tall, accuracy: 0.001)
          XCTAssertGreaterThanOrEqual(rest.tall, 2)
        }
      }
    }
    XCTAssertEqual(FitsSums.bars((0..<7).map { day($0) }, tall: 214).map(\.tall), Array(repeating: 20, count: 7), "a week with nothing in it")
  }

  func testTheTimeIsInsideTheGlassOnTheLongestDay() {
    XCTAssertEqual(FitsSums.glass(over: nil), 10)
    XCTAssertEqual(FitsSums.glass(over: 100), 10, "it only begins higher where it has to")
    for longest in [150.0, 240, 900] {
      let head = FitsSums.bars(week(longest: longest), tall: 214).filter { $0.day == 6 }.map(\.top).min() ?? 0, time = 28 + head - 18, top = FitsSums.glass(over: time)
      // (54 across and round at the end: as wide as the time is, over all of its letters, which are 10 tall and 41 wide at the most)
      let high = time - 5 - top, half = (27 * 27 - (27 - high) * (27 - high)).squareRoot()
      XCTAssertGreaterThan(half * 2, 41, "\(longest)")
      XCTAssertLessThan(top, time)
    }
  }

  func testFewKeepsBothEnds() {
    XCTAssertEqual(FitsSums.few(4, most: 60), [0, 1, 2, 3])
    XCTAssertEqual(FitsSums.few(0, most: 60), [])
    for count in [61, 240, 241, 1_000] {
      let few = FitsSums.few(count, most: 60)
      XCTAssertEqual(few.count, 60)
      XCTAssertEqual(few.first, 0)
      XCTAssertEqual(few.last, count - 1)
      XCTAssertEqual(few, Array(Set(few)).sorted())
    }
  }

  func testOnItsSideThereIsRoomToSwipe() {
    XCTAssertEqual(FitsSums.tall(314, room: 240, isLow: false), 314)
    XCTAssertEqual(FitsSums.tall(314, room: 240, isLow: true), 180)
    XCTAssertEqual(FitsSums.tall(150, room: 900, isLow: true), 150, "it’s never made larger")
    XCTAssertEqual(FitsSums.tall(314, room: 90, isLow: true), 120)
    XCTAssertEqual(FitsSums.tall(292, room: 185, isLow: true, least: 136), 136)
    // (Shape’s own lines, and not the words round them: 185 is an iPhone on its side with its larger text)
    XCTAssertEqual([90, 185, 240, 255, 700].map { FitsSums.lines(room: $0, isLow: true) }, [120, 120, 128, 143, 214])
    XCTAssertEqual(FitsSums.lines(room: 185, isLow: false), 214)
  }

  func testGlassIsClearOfTheBarAndTheMenu() {
    XCTAssertTrue(FitsSums.isClear(top: 112, foot: 700, bar: 112, menu: 700))
    XCTAssertFalse(FitsSums.isClear(top: 111, foot: 160, bar: 112, menu: 700))
    XCTAssertFalse(FitsSums.isClear(top: 650, foot: 701, bar: 112, menu: 700))
  }

  func testEveryColourIsOnTheOneScale() {
    XCTAssertEqual((0...7).map { FitsScale.of(zone: $0) }, [nil, 0.04, 0.04, 0.04, 0.84, 0.92, 1, 1])
    for isDark in [true, false] {
      XCTAssertEqual(FitsScale.ink(zone: 0, dark: isDark), FitsScale.plain(dark: isDark))
      for step in 0...100 {
        let ink = FitsScale.ink(Double(step) / 100, dark: isDark)
        XCTAssertTrue(ink.red + 0.05 > ink.green || ink.blue > ink.green, "that’s green, at \(step)")
      }
      XCTAssertEqual(FitsScale.ink(.nan, dark: isDark), FitsScale.ink(0, dark: isDark))
    }
  }

  /// The key of a ride on the whole screen names each of seven, so no two are the one colour.
  func testSevenEffortsAreToldApart() {
    XCTAssertEqual(FitsScale.of(step: 1), 0)
    XCTAssertEqual(FitsScale.of(step: 7), 1)
    XCTAssertEqual(FitsScale.of(step: 0), 0)
    XCTAssertEqual(FitsScale.of(step: 9), 1)
    for isDark in [false, true] {
      let inks = (1...7).map { FitsScale.ink(FitsScale.of(step: $0), dark: isDark) }
      for (a, b) in zip(inks, inks.dropFirst()) { XCTAssertGreaterThan(abs(a.red - b.red) + abs(a.green - b.green) + abs(a.blue - b.blue), 0.12) }
    }
  }
}
