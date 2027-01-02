import XCTest

/// What Money has more of: a colour, a cost, the year, and what each is drawn from. And every made-up paper that has them.
final class ShelfPurseTests: XCTestCase {
  private static let names = ["shelf-purse", "shelf-purse-plain", "shelf-purse-behind", "shelf-purse-waits", "shelf-purse-over", "shelf-purse-year", "shelf-purse-loose"]

  private func paper(_ name: String) throws -> Paper {
    let at = try XCTUnwrap(Bundle(for: ShelfPurseTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
  }
  private func money(_ name: String) throws -> ShelfMoney { try XCTUnwrap(ShelfPages(try paper(name).shelf).money, name) }

  // MARK: What’s read

  func testEachIsReadWhole() throws {
    for name in Self.names {
      let one = try paper(name), its = try money(name), more = try XCTUnwrap(its.more, name)
      XCTAssertFalse(one.hasMore, name)
      XCTAssertEqual(one.shelfIds, ShelfId.allCases, name)
      XCTAssertEqual(more.dates.count, its.days.count, name)
      XCTAssertEqual(more.sorts?.map(\.id), its.spent?.map(\.id), name)
      XCTAssertNotNil(ShelfPages(one.shelf).files?.space, name)
      // (what could be two gold buttons at once is only ever shown one at a time)
      for acts in [more.offer?.acts, more.try?.acts, more.year?.by?.acts] { XCTAssertLessThanOrEqual((acts ?? []).filter { $0.kind == .go }.count, 1, name) }
    }
  }
  func testEachHasWhatItsFor() throws {
    let all = Dictionary(uniqueKeysWithValues: try Self.names.map { ($0, try XCTUnwrap(try money($0).more)) })
    XCTAssertEqual(all.filter { $0.value.try != nil }.keys.sorted(), ["shelf-purse", "shelf-purse-loose", "shelf-purse-year"], "a cost’s only tried where there’s so much a day")
    XCTAssertNil(all["shelf-purse-plain"]?.year)
    XCTAssertNotNil(all["shelf-purse-plain"]?.offer)
    XCTAssertNil(all["shelf-purse-loose"]?.sorts)
    XCTAssertNotNil(all["shelf-purse-year"]?.year?.months.first { $0.part == nil })
    XCTAssertNotNil(all["shelf-purse-year"]?.year?.months.first { $0.partly == true })
  }

  // MARK: What’s showing

  func testOneThingAtATimeAndOnlyWhatsThere() throws {
    let more = try XCTUnwrap(try money("shelf-purse").more), plain = try XCTUnwrap(try money("shelf-purse-plain").more)
    XCTAssertEqual(ShelfShowing.month.pressed("food"), .sort("food"))
    XCTAssertEqual(ShelfShowing.sort("food").pressed("food"), .month, "pressed again, it’s the month")
    XCTAssertEqual(ShelfShowing.sort("food").pressed("bills"), .sort("bills"))
    XCTAssertEqual(ShelfShowing.trying(step: 3, day: 1).pressed("food"), .sort("food"))
    XCTAssertEqual(ShelfShowing.sort("food").turned, .year)
    XCTAssertEqual(ShelfShowing.year.turned, .month)
    for its in [ShelfShowing.sort("food"), .trying(step: 3, day: 2), .trying(step: 3, day: nil), .year, .month] {
      XCTAssertEqual(its.there(in: more), its)
      XCTAssertEqual(its.there(in: nil), .month)
    }
    XCTAssertEqual(ShelfShowing.sort("holidays").there(in: more), .month)
    XCTAssertEqual(ShelfShowing.trying(step: 99, day: nil).there(in: more), .month)
    XCTAssertEqual(ShelfShowing.trying(step: 0, day: 99).there(in: more), .trying(step: 0, day: nil))
    XCTAssertEqual(ShelfShowing.year.there(in: plain), .month)
  }
  func testANewPaperKeepsThemWhereTheyAre() throws {
    let was = try XCTUnwrap(try money("shelf-purse").more)
    var now = was
    // (a day later, with one cost fewer before it)
    now.try?.costs.removeFirst()
    now.try?.days.removeFirst()
    XCTAssertEqual(ShelfShowing.trying(step: 5, day: 3).kept(from: was, in: now), .trying(step: 4, day: 2))
    XCTAssertEqual(ShelfShowing.trying(step: 5, day: 0).kept(from: was, in: now), .trying(step: 4, day: nil), "that day’s gone")
    XCTAssertEqual(ShelfShowing.trying(step: 0, day: nil).kept(from: was, in: now), .month, "that cost isn’t offered any more")
    now.sorts?.reverse()
    XCTAssertEqual(ShelfShowing.sort("food").kept(from: was, in: now), .sort("food"))
    XCTAssertEqual(ShelfShowing.year.kept(from: was, in: now), .year)
    for its in [ShelfShowing.sort("food"), .trying(step: 2, day: nil), .year] { XCTAssertEqual(its.kept(from: was, in: nil), .month) }
  }
  /// One colour goes as the next comes, and both are there for a moment: what’s slid along by itself has to go on being so once the first has gone, or a finger along the days turns the page.
  func testAPictureThatGoesLeavesTheNextOnesPlaceAlone() {
    var all = FitsKept()
    let food = UUID(), bikes = UUID(), box = CGRect(x: 0, y: 200, width: 375, height: 192), at = CGPoint(x: 300, y: 300)
    all.put(box, by: food)
    XCTAssertTrue(all.has(at))
    all.put(box, by: bikes)
    all.goes(food)
    XCTAssertTrue(all.has(at), "the one that’s there now isn’t its own any more")
    XCTAssertFalse(all.has(CGPoint(x: 300, y: 500)))
    all.put(box.offsetBy(dx: 0, dy: 150), by: bikes)
    XCTAssertFalse(all.has(CGPoint(x: 300, y: 210)), "it’s where it was")
    all.goes(bikes)
    XCTAssertFalse(all.has(at))
  }
  /// There’s a new paper while the line’s under a finger: how far it’s been pulled is counted from the same cost, wherever that is among them now.
  func testANewPaperUnderAPullCountsFromTheSameCost() throws {
    let was = try XCTUnwrap(try money("shelf-purse").more)
    var now = was
    now.try?.costs.removeFirst(3)
    now.try?.days.removeFirst()
    XCTAssertEqual(ShelfPull(step: 13, day: 4).kept(from: was, in: now), ShelfPull(step: 10, day: 3))
    XCTAssertEqual(ShelfPull(step: 13, day: 0, isAcross: true).kept(from: was, in: now), ShelfPull(step: 10, day: nil, isAcross: true))
    XCTAssertEqual(ShelfPull(step: nil, day: nil).kept(from: was, in: now), ShelfPull(step: nil, day: nil), "from nothing, it’s still from nothing")
    XCTAssertEqual(ShelfPull(step: 1, day: nil).kept(from: was, in: now).step, nil, "that one’s gone")
    XCTAssertEqual(ShelfPull(step: 13, day: 4).kept(from: was, in: nil), ShelfPull(step: nil, day: nil))
  }
  func testTwoFingersTurnItOverEitherWay() {
    XCTAssertFalse([0.86, 1, 1.17, .nan].contains(where: ShelfPinchSums.turns))
    XCTAssertTrue([0.84, 1.19].allSatisfy(ShelfPinchSums.turns))
  }

  // MARK: A cost

  func testWhereAPullMayBegin() {
    let line = [FitsSums.Spot(270, 130), FitsSums.Spot(383, 140)]
    func takes(_ x: Double, _ y: Double, read: Double = 0) -> Bool { ShelfTrySums.takes(.init(x, y), line: line, read: read) }
    XCTAssertTrue(takes(320, 134))
    XCTAssertTrue(takes(320, 155))
    XCTAssertFalse(takes(320, 158), "more than 22 from it, and it’s the page that’s scrolled")
    XCTAssertFalse(takes(320, 110))
    XCTAssertFalse(takes(260, 130), "today and before it, the page is")
    XCTAssertTrue(takes(320, 134, read: 59))
    XCTAssertFalse(takes(320, 134, read: 60), "read down, the page is")
    XCTAssertFalse(ShelfTrySums.takes(.init(375, 130), line: [.init(364, 130), .init(383, 140)], read: 0), "there’s too little of it to take hold of")
    XCTAssertFalse(ShelfTrySums.takes(.init(375, 130), line: [], read: 0))
    XCTAssertTrue(ShelfTrySums.isDown(across: 10, down: 12))
    XCTAssertFalse(ShelfTrySums.isDown(across: 10, down: 10))
    XCTAssertFalse(ShelfTrySums.isDown(across: 0, down: -12), "up is never it")
  }
  func testTheStepsOfAPull() {
    func step(_ from: Int?, _ down: Double) -> Int? { ShelfTrySums.step(from: from, down: down, count: 23) }
    XCTAssertEqual([0, 6, 9.9].map { step(nil, $0) }, [nil, nil, nil])
    XCTAssertEqual([10, 13.9, 14, 18].map { step(nil, $0) }, [0, 0, 1, 2], "each four after the first six")
    XCTAssertEqual(step(nil, 900), 22)
    XCTAssertNil(step(nil, -30), "back up over where it began, nothing’s tried")
    XCTAssertEqual([0, 5, 10, -5, -10, -14, -900].map { step(8, $0) }, [8, 8, 9, 8, 7, 6, 0], "and from one that’s there, up takes some off")
    XCTAssertEqual(step(8, .nan), 8)
    XCTAssertNil(ShelfTrySums.step(from: nil, down: 40, count: 0))
    XCTAssertEqual(ShelfTrySums.beside(0, on: false, count: 23), 0)
    XCTAssertEqual(ShelfTrySums.beside(22, on: true, count: 23), 22)
    XCTAssertEqual(ShelfTrySums.beside(13, on: true, count: 23), 14)
  }
  func testAcrossIsTheDay() throws {
    let its = try money("shelf-purse"), sums = ShelfSpots.line(parts: its.days.map(\.part), long: its.long, bills: its.bills.map(\.at), last: its.last, zero: its.zero, wide: 390, isSmall: false), count = try XCTUnwrap(its.more?.try?.days.count)
    XCTAssertEqual(sums.today + count, its.long, "the last of them is the day before payday")
    for day in 0..<count { XCTAssertEqual(ShelfTrySums.day(ShelfTrySums.across(day, sums, count: count), sums, count: count), day) }
    XCTAssertEqual(ShelfTrySums.day(0, sums, count: count), 0)
    XCTAssertEqual(ShelfTrySums.day(900, sums, count: count), count - 1)
    XCTAssertEqual(ShelfTrySums.day(from: nil, on: true, count: count), 1)
    XCTAssertEqual(ShelfTrySums.day(from: 0, on: false, count: count), 0)
    let half = ShelfTrySums.across(nil, sums, count: count)
    XCTAssertTrue(half > sums.x(sums.today) && half < sums.x(part: 1))
  }
  func testThePictureIsDrawnIn() throws {
    let its = try money("shelf-purse"), tall = 192.0, sums = ShelfSpots.line(parts: its.days.map(\.part), long: its.long, bills: [], last: its.last, zero: its.zero, wide: 390, isSmall: false, tall: tall), now = try XCTUnwrap(its.days.last?.part)
    let out = ShelfTrySums.drawn(sums, tall: tall, by: 0), full = ShelfTrySums.drawn(sums, tall: tall, by: 1)
    XCTAssertEqual(out.line, sums, "until then it’s the month to the letter")
    XCTAssertEqual(out.lift, 0)
    XCTAssertEqual(full.y(now), PurseSums.top, accuracy: 0.01, "what’s left today is its top")
    XCTAssertEqual(full.nothing, tall - ShelfTrySums.foot, accuracy: 0.01)
    XCTAssertEqual(full.y(0), full.nothing, accuracy: 0.01)
    XCTAssertEqual(full.y(-0.05), full.nothing + ShelfTrySums.under, accuracy: 0.01)
    XCTAssertEqual(full.y(-1), full.nothing + ShelfTrySums.under, "never out of the picture")
    // the more it costs, the lower both are, and they’re never out of it
    let costs = try XCTUnwrap(its.more?.try?.costs), bent = costs.map { ShelfTrySums.bent(full, end: $0.end, x: ShelfTrySums.across(4, sums, count: 9)) }
    XCTAssertTrue(zip(bent, bent.dropFirst()).allSatisfy { $0.cost.y <= $1.cost.y && $0.end.y <= $1.end.y })
    XCTAssertTrue(bent.allSatisfy { $0.end.y <= tall && $0.cost.y <= tall && $0.today.y == bent[0].today.y && $0.cost.x == bent[0].cost.x })
    XCTAssertGreaterThan(bent[3].end.y, bent[3].cost.y, "it still goes down to payday")
    // hardly anything left: it’s only drawn in so far
    let poor = ShelfTrySums.drawn(PurseSums(parts: [1, 0.001], long: 31, bills: [], last: 0, zero: nil, width: 401, height: 206), tall: tall, by: 1)
    XCTAssertEqual(poor.line.height, 166 * 8 + 40, accuracy: 0.01)
    // and on a day when more’s gone out than came in there’s no nothing to go to
    XCTAssertTrue(ShelfTrySums.drawn(PurseSums(parts: [1, 0], long: 31, bills: [], last: 0, zero: 0.3, width: 401, height: 206), tall: tall, by: 1).nothing.isFinite)
  }
  func testWhatCanBeTakenHoldOfIsTheLineThatsDrawn() {
    let sums = ShelfSpots.line(parts: [1, 0.5], long: 31, bills: [], last: 0.4, zero: nil, wide: 390, isSmall: false)
    XCTAssertEqual(ShelfTrySums.straight(sums), [.init(sums.x(1), sums.y(0.5)), .init(383, sums.y(0.4))])
    XCTAssertEqual(ShelfTrySums.straight(ShelfSpots.line(parts: [1, 0.5], long: 31, bills: [], last: nil, zero: nil, wide: 390, isSmall: false)), [])
    XCTAssertEqual(ShelfTrySums.straight(ShelfSpots.line(parts: [1, 0.5], long: 2, bills: [], last: 0.5, zero: nil, wide: 390, isSmall: false)), [], "on the last day there’s none")
  }
  func testOrangeIsOnlyForWhatsShort() throws {
    XCTAssertEqual([ShelfTry.Verdict.easy, .plain, .just, .tight, .over].map(\.isShort), [false, false, true, true, true])
    let its = try XCTUnwrap(try money("shelf-purse").more?.try), easy = try XCTUnwrap(its.costs.firstIndex { $0.is == .easy }), just = try XCTUnwrap(its.costs.firstIndex { $0.is == .just }), over = try XCTUnwrap(its.costs.firstIndex { $0.is == .over })
    XCTAssertEqual(its.acts(easy).map(\.label), ["Never mind"])
    XCTAssertNil(its.then(easy), "there’s nothing to wait for")
    XCTAssertEqual(its.acts(just).count, 2)
    XCTAssertEqual(its.then(just), its.wait)
    XCTAssertEqual(its.then(over), its.or)
    XCTAssertEqual(its.spoken(just), "£120. £27 a day. Just about. £28 a day is usual.")
    XCTAssertEqual(its.spoken(99), "")
  }

  // MARK: The year

  func testTheYearHasOneScaleOverAndUnder() {
    let sums = ShelfYearSums(parts: [1, 0.5, -0.5, nil, 0, 0.001], wide: 342, tall: 200), all = (0..<6).map { sums.bar($0) }
    XCTAssertEqual(all[0].tall, all[1].tall * 2, accuracy: 0.01)
    XCTAssertEqual(all[1].tall, all[2].tall, accuracy: 0.01)
    XCTAssertEqual(all[0].top, 13, accuracy: 0.01)
    XCTAssertEqual(all[2].top + all[2].tall, 187, accuracy: 0.01)
    for its in [all[0], all[1], all[4], all[5]] { XCTAssertEqual(its.top + its.tall, sums.zero, accuracy: 0.01) }
    XCTAssertEqual(all[2].top, sums.zero)
    XCTAssertTrue(all[2].isUnder)
    XCTAssertTrue(all[3].isGap)
    XCTAssertEqual(all[3].top + all[3].tall / 2, sums.zero, accuracy: 0.01, "a dot, on the line")
    XCTAssertEqual(all[4].tall, 2)
    XCTAssertEqual(all[5].tall, 2, "never too little to be seen")
  }
  func testAYearThatsAllOneWay() {
    let over = ShelfYearSums(parts: [1, 0.2], wide: 342, tall: 200), under = ShelfYearSums(parts: [-1, -0.2], wide: 342, tall: 200), none = ShelfYearSums(parts: [nil, nil, 0], wide: 342, tall: 200)
    XCTAssertEqual(over.zero, 187)
    XCTAssertEqual(under.zero, 13)
    XCTAssertEqual(none.zero, 187)
    XCTAssertTrue((0..<3).allSatisfy { none.bar($0).top.isFinite })
    XCTAssertTrue(ShelfYearSums(parts: [9, .nan, -9], wide: 342, tall: 200).bar(0).tall <= 174)
  }
  func testTheGlassIsInThePictureAndTwelveDontTouch() throws {
    let months = try XCTUnwrap(try money("shelf-purse").more?.year?.months)
    for wide in [272.0, 342, 392, 600] {
      for count in [3, 12] {
        let sums = ShelfYearSums(parts: months.prefix(count).map(\.part), wide: wide, tall: 192), all = (0..<count).map { sums.bar($0) }
        XCTAssertTrue(zip(all, all.dropFirst()).allSatisfy { $0.x + $0.wide + 4 <= $1.x }, "\(wide)")
        for n in 0..<count {
          let glass = sums.glass(n)
          XCTAssertTrue(glass.top >= 0 && glass.top + glass.tall <= 192.01, "\(n) in \(wide)")
          XCTAssertTrue(glass.top <= all[n].top && glass.top + glass.tall >= all[n].top + all[n].tall, "all of it’s in the glass: \(n)")
        }
      }
    }
  }
  func testTheGlassStaysInItWhereABarIsOnlyALineAtItsTop() {
    let sums = ShelfYearSums(parts: [-1, -0.001, -0.4], wide: 600, tall: 200), glass = sums.glass(1)
    XCTAssertEqual(glass.top, 0, "round one at the very top it’d be half out of the picture")
    XCTAssertGreaterThan(glass.tall, sums.bar(1).top + sums.bar(1).tall)
  }
  func testThisMonthIsNeverTheTallest() throws {
    for name in Self.names {
      guard let year = try money(name).more?.year else { continue }
      let sums = ShelfYearSums(parts: year.months.map(\.part), wide: 342, tall: 192), now = sums.bar(year.now).tall
      XCTAssertLessThanOrEqual(now, year.months.indices.filter { $0 != year.now }.map { sums.bar($0).tall }.max() ?? 0, name)
      XCTAssertEqual(year.months[year.now].going, true)
    }
  }

  // MARK: A colour

  /// Both of its lines are all in the picture, whatever a page says: as many days as the month, the last time, or this one, whichever’s most.
  func testAColoursLinesAreNeverPastThePicture() throws {
    var sort = try XCTUnwrap(try money("shelf-purse").more?.sorts?.first)
    XCTAssertEqual(sort.long(in: 31), 31)
    XCTAssertEqual(sort.long(in: 28), 31, "the last time was longer")
    sort.was = nil
    XCTAssertEqual(sort.long(in: 28), 28)
    XCTAssertEqual(sort.long(in: 10), sort.days.count)
  }
  /// There’s always room over them for the longest thing a finger can find, or what’s under moves as it’s slid.
  func testAColourKeepsRoomForTheLongestOfItsDays() throws {
    let sort = try XCTUnwrap(try money("shelf-purse").more?.sorts?.first)
    XCTAssertEqual(sort.longest.count, 3)
    XCTAssertEqual(sort.longest.first?.count, sort.at.map(\.count).max())
  }

  // MARK: The strip

  func testWhichColourIsUnderAFinger() {
    let parts = [0.5, 0.3, 0.15, 0.05]
    XCTAssertEqual([0, 160, 180, 270, 300, 341].map { ShelfSpots.part($0, parts: parts, wide: 342) }, [0, 0, 1, 2, 2, 3])
    XCTAssertEqual(ShelfSpots.parts(parts, wide: 342).reduce(0, +) + 12, 342, accuracy: 0.01, "it’s as wide as the page, with four between each")
    XCTAssertEqual(ShelfSpots.parts([1, 0], wide: 342).last, 3, "never too little to be seen")
    XCTAssertNil(ShelfSpots.part(4, parts: [], wide: 342))
    XCTAssertEqual(ShelfSpots.part(-4, parts: parts, wide: 342), 0)
  }
  func testTheLongestTimeFromOnePayToTheNextIsDrawn() {
    let days = (0..<50).map { 1 - Double($0) / 60 }, month = ShelfSpots.month(parts: days, long: 50, last: 0.1, bill: nil), sums = ShelfSpots.line(parts: days, long: 50, bills: [], last: 0.1, zero: nil, wide: 390, isSmall: false)
    XCTAssertEqual(month.line.last?.x ?? 0, 35.5, accuracy: 0.01)
    XCTAssertEqual(sums.near(383), .day(49))
    XCTAssertFalse(sums.goesOn)
  }
}
