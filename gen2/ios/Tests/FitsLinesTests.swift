import XCTest

/// The curves, petals, weeks and ribbon of Fitness’s seven.
final class FitsLinesTests: XCTestCase {
  private typealias Spot = FitsSums.Spot
  private let hills = [Spot(0, 80), Spot(30, 20), Spot(60, 90), Spot(90, 85), Spot(120, 10)]

  private func span(fit: [Double], tired: [Double?], now: Int, x: [Double]? = nil) -> FitsSpan {
    let n = fit.count
    return FitsSpan(
      id: .weeks, label: "8 weeks", title: "Fitter than in November", now: now, x: x ?? (0..<n).map { Double($0) / Double(max(1, n - 1)) }, fit: fit, tired: tired, at: Array(repeating: "Today", count: n),
      said: Array(repeating: FitsTwo("44", "45"), count: n), ends: FitsTwo("20 November", "13 January"), figures: [], says: "Fitness 44")
  }

  // MARK: Lines

  func testTheLineGoesThroughItsPoints() throws {
    XCTAssertEqual(FitsLines.curve(hills).map(\.to), Array(hills.dropFirst()))
    for its in hills { XCTAssertEqual(try XCTUnwrap(FitsLines.height(hills, at: its.x)), its.y, accuracy: 0.01) }
    XCTAssertEqual(FitsLines.height(hills, at: -50), 80, "before it, it’s as it begins")
    XCTAssertEqual(FitsLines.height(hills, at: 500), 10)
    XCTAssertNil(FitsLines.height([], at: 4))
    XCTAssertEqual(FitsLines.height([Spot(3, 7)], at: 9), 7)
    XCTAssertEqual(FitsLines.curve([Spot(3, 7)]), [])
  }

  func testItsHeightFollowsTheBend() throws {
    // (the drawing’s own bend, halfway along its second piece)
    let its = FitsLines.curve(hills)[1], middle = (20 + 3 * its.first.y + 3 * its.second.y + 90) / 8, x = (30 + 3 * its.first.x + 3 * its.second.x + 60) / 8
    XCTAssertEqual(its.first, Spot(30 + 60 * 0.18, 20 + 10 * 0.18))
    XCTAssertEqual(try XCTUnwrap(FitsLines.height(hills, at: x)), middle, accuracy: 0.01)
    XCTAssertGreaterThan(abs(try XCTUnwrap(FitsLines.height(hills, at: 40)) - (20 + 70 / 3.0)), 2, "it isn’t straight between two")
  }

  func testADayBesideAWeekDoesntFoldIt() {
    let all = [Spot(0, 50), Spot(70, 60), Spot(80, 62), Spot(150, 58)]
    var from = all[0]
    for its in FitsLines.curve(all) {
      XCTAssertLessThanOrEqual(its.first.x, (from.x + its.to.x) / 2 + 0.001)
      XCTAssertGreaterThanOrEqual(its.second.x, (from.x + its.to.x) / 2 - 0.001)
      from = its.to
    }
  }

  func testWhatsBetweenIsCutWhereTheyCross() throws {
    let level = [Spot(0, 50), Spot(50, 50), Spot(100, 50)], up = [Spot(0, 80), Spot(50, 50), Spot(100, 20)]
    let two = FitsLines.between(level, up)
    XCTAssertEqual(two.map(\.isOver), [true, false])
    XCTAssertEqual(try XCTUnwrap(two[0].edge.map(\.x).max()), 50, accuracy: 0.01)
    XCTAssertEqual(try XCTUnwrap(two[1].edge.map(\.x).min()), 50, accuracy: 0.01)
    // (never meeting, only touching, and one that’s the other)
    XCTAssertEqual(FitsLines.between(level, level.map { Spot($0.x, $0.y + 20) }).map(\.isOver), [true])
    XCTAssertEqual(FitsLines.between(level, [Spot(0, 80), Spot(50, 50), Spot(100, 80)], bend: 0).map(\.isOver), [true])
    XCTAssertEqual(FitsLines.between(level, level), [])
    // (one that ends early has nothing past it)
    XCTAssertEqual(try XCTUnwrap(FitsLines.between(level, [Spot(0, 80), Spot(50, 70)]).first?.edge.map(\.x).max()), 50, accuracy: 0.01)
    XCTAssertEqual(FitsLines.between(level, []), [])
  }

  func testTheScaleHasAllOfIt() {
    let its = span(fit: [30, 34, 40, 44, 50], tired: [20, 60, 40, nil, nil], now: 2), lines = FitsLines.spots(its, wide: 400, tall: 214)
    XCTAssertEqual(lines.fit.map(\.x), [0, 100, 200, 300, 400])
    XCTAssertEqual(lines.tired.count, 3)
    XCTAssertEqual(lines.tired[0].y, 200, accuracy: 0.001)
    XCTAssertEqual(lines.tired[1].y, 14, accuracy: 0.001)
    let same = FitsLines.spots(span(fit: [5, 5], tired: [5, 5], now: 1), wide: 100, tall: 100)
    XCTAssertEqual(same.fit.map(\.y), [50, 50], "one that never changes is along the middle")
    // (however little room there is, more is higher and all of it’s inside)
    for tall in [4.0, 13, 28, 40, 120, 214] {
      let its = FitsLines.spots(span(fit: [34, 40, 47], tired: [40, 50, 41], now: 1), wide: 390, tall: tall)
      XCTAssertGreaterThan(its.fit[0].y, its.fit[2].y, "\(tall)")
      XCTAssertGreaterThan(its.fit[0].y - its.tired[1].y, tall * 0.49, "\(tall)")
      XCTAssertTrue((its.fit + its.tired).allSatisfy { $0.y >= 0 && $0.y <= tall }, "\(tall)")
    }
  }

  func testWhatAFingersNearest() {
    let x = [0, 0.4, 0.5, 1]
    XCTAssertEqual([-1, 0.1, 0.44, 0.46, 0.9, 7].map { FitsLines.nearest(x, $0) }, [0, 0, 1, 2, 3, 3])
    XCTAssertEqual(FitsLines.nearest(x, .nan), 0)
    XCTAssertEqual(FitsLines.step(from: 41, on: false, count: 55), 36)
    XCTAssertEqual(FitsLines.step(from: 52, on: true, count: 55), 54)
    XCTAssertEqual(FitsLines.step(from: 1, on: true, count: 4), 2)
  }

  // MARK: Petals

  func testAPetalAtEachAngle() {
    let flower = FitsLines.Flower(wide: 390, scale: 1)
    XCTAssertEqual(flower.centre, Spot(195, 172))
    for n in 0..<6 {
      XCTAssertEqual(FitsLines.petal(under: FitsSums.on(Double(n) * 60, centre: flower.centre, round: 80), centre: flower.centre, long: flower.long), n)
      let edge = FitsLines.petal(Double(n) * 60, centre: flower.centre, long: flower.long), tip = FitsSums.on(Double(n) * 60, centre: flower.centre, round: 122)
      XCTAssertTrue(edge.contains { abs($0.x - tip.x) < 0.01 && abs($0.y - tip.y) < 0.01 }, "it doesn’t reach its end")
    }
    XCTAssertNil(FitsLines.petal(under: flower.centre, centre: flower.centre, long: 122), "the middle is none of them")
    XCTAssertNil(FitsLines.petal(under: Spot(195, 10), centre: flower.centre, long: 122))
    XCTAssertEqual(FitsLines.share(0.7), 0.4)
    XCTAssertEqual(FitsLines.share(0.2), 0.4)
    XCTAssertEqual(FitsLines.share(1), 1)
    XCTAssertEqual(FitsLines.share(0.85), 0.7, accuracy: 0.0001)
  }

  func testTheLabelsAreClearOfThePetals() throws {
    // (as wide as “1:52:30” and “4:03:15” are in 18 bold, and the one at the foot on one line)
    let runner: [(wide: Double, tall: Double)] = [(wide: 83, tall: 21.6), (66, 38.4), (66, 38.4), (106, 21.6), (66, 38.4), (66, 38.4)]
    for wide in [320.0, 375, 390, 440, 640] {
      let scale = min(1, wide / 390), at = try XCTUnwrap(FitsLines.labels(runner, flower: FitsLines.Flower(wide: wide, scale: scale), wide: wide), "\(wide)")
      XCTAssertTrue(FitsLines.areClear(labels: runner, long: 122 * scale, wide: wide))
      XCTAssertEqual(at[0].x, wide / 2)
      for n in at.indices { XCTAssertTrue(at[n].x - runner[n].wide / 2 >= 16 && at[n].x + runner[n].wide / 2 <= wide - 16, "\(n) is off the page at \(wide)") }
    }
    let at = try XCTUnwrap(FitsLines.labels(runner, flower: FitsLines.Flower(wide: 390, scale: 1), wide: 390))
    XCTAssertEqual(at.map(\.y), [14, 84, 236, 316, 236, 84], "as drawn")
    XCTAssertFalse(FitsLines.areClear(labels: runner.map { (wide: $0.wide * 1.7, tall: $0.tall * 1.7) }, long: 100, wide: 320), "in the largest words they’re rows")
    XCTAssertFalse(FitsLines.areClear(labels: [], long: 122, wide: 390))
  }

  // MARK: Weeks

  func testTheWeeksFit() {
    XCTAssertEqual(FitsLines.weekWide(19, wide: 342), 12.5)
    XCTAssertEqual(FitsLines.weekWide(0, wide: 342), 0)
    for count in 1...40 {
      let wide = FitsLines.weekWide(count, wide: 272)
      XCTAssertGreaterThanOrEqual(wide, 1)
      XCTAssertLessThanOrEqual(wide * Double(count) + FitsLines.weekGap * Double(count - 1), 272.001)
      XCTAssertGreaterThanOrEqual(FitsLines.week(0, count: count, wide: 272) - wide / 2, 0)
    }
    XCTAssertEqual(FitsLines.week(5, count: 19, wide: 342), 99)
  }

  func testNamesThatWouldTouchAreLeftOut() {
    XCTAssertEqual(FitsLines.names([(at: 0, wide: 48), (126, 58), (306, 74), (324, 74)], wide: 342), [0, 126, 268, nil])
    XCTAssertEqual(FitsLines.names([(at: 0, wide: 400)], wide: 342), [nil])
    XCTAssertEqual(FitsLines.names([], wide: 342), [])
  }

  // MARK: The ride

  private func way(_ x: [Double], _ y: [Double], up: [Double]? = nil, hard: [Double?]? = nil, loop: Bool = false) -> FitsRide.Way { FitsRide.Way(x: x, y: y, up: up, hard: hard, loop: loop) }

  func testARibbonOfNoneOneAndTwo() {
    XCTAssertEqual(FitsLines.ribbon(way([], []), wide: 390, tall: 310), FitsLines.Ribbon(ground: [], road: [], near: [], order: []))
    let one = FitsLines.ribbon(way([500], [500]), wide: 390, tall: 310)
    XCTAssertEqual(one.ground, [Spot(195, 192)])
    XCTAssertEqual(one.order, [])
    let two = FitsLines.ribbon(way([0, 1000], [0, 0]), wide: 390, tall: 310)
    XCTAssertEqual(two.ground, [Spot(24, 192), Spot(366, 192)], "342 across")
    XCTAssertEqual(two.road.map(\.y), [175, 175], "level, with no heights")
    XCTAssertEqual(two.order, [0])
  }

  func testTheRibbonIsAsDrawn() throws {
    let square = way([0, 1000, 1000, 0, 0], [0, 0, 1000, 1000, 0], up: [1, 1, 0, 0, 1], loop: true), its = FitsLines.ribbon(square, wide: 390, tall: 310)
    // (the back is drawn first and the front last, and the front’s nearer)
    XCTAssertEqual(its.order.first, 0)
    XCTAssertEqual(its.order.last, 2)
    XCTAssertGreaterThan(its.near[2], its.near[0])
    XCTAssertGreaterThan(its.ground[2].x - its.ground[3].x, its.ground[1].x - its.ground[0].x)
    for spot in its.ground + its.road {
      XCTAssertTrue((17.99...372.01).contains(spot.x), "\(spot.x) is off the page")
      XCTAssertTrue((20...310).contains(spot.y), "\(spot.y) is off the picture")
    }
    // (half the size is half of everything, and what’s wider than it’s tall has it in the middle)
    let half = FitsLines.ribbon(square, wide: 195, tall: 155), wide = FitsLines.ribbon(square, wide: 640, tall: 310)
    for n in its.road.indices {
      XCTAssertEqual(half.road[n].y, its.road[n].y / 2, accuracy: 0.001)
      XCTAssertEqual(wide.road[n].x, its.road[n].x + 125, accuracy: 0.001)
      XCTAssertEqual(wide.road[n].y, its.road[n].y, accuracy: 0.001)
    }
  }

  func testATallOneIsTurned() {
    // (from the south to the north, with its hill at the north end: that’s at the left)
    let its = FitsLines.ribbon(way([400, 500], [1000, 0], up: [0, 1]), wide: 390, tall: 310)
    XCTAssertEqual(its.ground[1].x, 24, accuracy: 3)
    XCTAssertEqual(its.ground[0].x, 366, accuracy: 3)
    XCTAssertEqual(its.ground[1].y - its.road[1].y, 91, accuracy: 2)
  }

  func testAFewPlacesAreMadeSmooth() {
    let few = way([0, 500, 1000, 500, 0], [500, 0, 500, 1000, 500], up: [0, 0.5, 1, 0.5, 0], hard: [0, 1, nil, 1, 0], loop: true), its = FitsLines.smooth(few)
    XCTAssertGreaterThan(its.times, 1)
    XCTAssertEqual(its.way.x.count, 4 * its.times + 1)
    XCTAssertTrue(its.way.isSound)
    for n in few.x.indices {
      XCTAssertEqual(its.way.x[n * its.times], few.x[n], accuracy: 0.001)
      XCTAssertEqual(its.way.hard?[n * its.times], few.hard?[n])
    }
    XCTAssertEqual(FitsLines.smooth(way([0, 1], [0, 1])).times, 1)
    XCTAssertEqual(FitsLines.part([0.2, 0.4, nil], 0.5) ?? 0, 0.3, accuracy: 0.0001)
    XCTAssertNil(FitsLines.part([0.2, 0.4, nil], 1.8))
    XCTAssertNil(FitsLines.part([], 0))
  }

  func testTheNearestStop() {
    let stops = [0, 3, 9, 12].map { FitsRide.Stop(at: $0, them: nil, gap: nil, part: 0, text: "", figures: [], says: "") }
    XCTAssertEqual(FitsLines.stop(stops, near: 0.5, count: 13), 1, "place 6 is as near to 3 as to 9")
    XCTAssertEqual(FitsLines.stop(stops, near: 5, count: 13), 3)
    XCTAssertEqual(FitsLines.stop(stops, near: -5, count: 13), 0)
    XCTAssertNil(FitsLines.stop([], near: 0.5, count: 13))
    XCTAssertEqual(FitsLines.spot([Spot(0, 0), Spot(10, 20)], at: 0.5), Spot(5, 10))
    XCTAssertEqual(FitsLines.spot([Spot(0, 0), Spot(10, 20)], at: 90), Spot(10, 20))
  }

  func testALabelStaysOnThePicture() {
    let room = (wide: 390.0, tall: 310.0)
    XCTAssertEqual(FitsLines.tag(at: Spot(132, 64), by: Spot(70, -10), wide: 104, tall: 34, room: room), Spot(202, 54))
    XCTAssertEqual(FitsLines.tag(at: Spot(350, 64), by: Spot(70, -10), wide: 104, tall: 34, room: room), Spot(280, 54), "on its other side")
    XCTAssertEqual(FitsLines.tag(at: Spot(20, 200), by: Spot(-30, -41), wide: 108, tall: 34, room: room), Spot(62, 159), "never off the edge")
    XCTAssertEqual(FitsLines.tag(at: Spot(200, 40), by: Spot(-30, -41), wide: 108, tall: 34, room: room), Spot(170, 81), "under it, where there’s nothing over it")
  }

  func testTimesAreSaidWhole() {
    XCTAssertEqual(FitsLines.spoken("7 h 55"), "7 hours 55")
    XCTAssertEqual(FitsLines.spoken("1 h 1 min"), "1 hour 1 minute")
    XCTAssertEqual(FitsLines.spoken("It asks for 12 W more."), "It asks for 12 watts more.")
    XCTAssertEqual(FitsLines.spoken("About 12 W."), "About 12 watts.")
    XCTAssertEqual(FitsLines.spoken("Your goal"), "Your goal")
  }
}
