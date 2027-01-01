import XCTest

/// What’s under a finger on Library’s Files, Lists and Trips: where the covers stand, what a ring says as it’s ticked, and how much room a trip’s words are given.
final class ShelfRingsTests: XCTestCase {
  // MARK: The covers

  func testThreeAreSeenAtRestAndAllOfThemFit() {
    // (as drawn, on a phone that’s 390 wide)
    XCTAssertEqual(ShelfRings.place(0, wide: 342, tall: 262), .init(x: 0, y: 0, wide: 194, tall: 262, round: 22))
    XCTAssertEqual(ShelfRings.place(1, wide: 342, tall: 262).x, 106, accuracy: 0.001)
    XCTAssertEqual(ShelfRings.place(2, wide: 342, tall: 262).x, 212, accuracy: 0.001)
    for wide in [272.0, 327, 342, 354, 392] {
      let last = ShelfRings.place(2, wide: wide, tall: 262)
      XCTAssertEqual(last.x + last.wide, wide, accuracy: 0.01, "the third ends where the page’s words do, at \(wide)")
    }
    // lying down there’s more than they’d want: they’re never so far apart that there’s a gap
    for (wide, tall) in [(592.0, 262.0), (592, 180), (700, 140)] {
      let all = (0...2).map { ShelfRings.place(Double($0), wide: wide, tall: tall) }
      XCTAssertLessThanOrEqual(all[2].x + all[2].wide, wide)
      XCTAssertLessThan(all[1].x, all[0].wide)
      XCTAssertLessThan(all[2].x, all[1].x + all[1].wide)
      XCTAssertEqual(all[0].tall, tall, accuracy: 0.001)
    }
  }
  func testAFourthIsOnlySeenAsItComes() {
    XCTAssertEqual([0.0, 1, 2, 2.5, 3, 4].map(ShelfRings.clear), [1, 1, 1, 0.5, 0, 0])
    XCTAssertEqual(ShelfRings.clear(-1), 0, "what’s been passed is gone, however wide the page is")
    XCTAssertEqual(ShelfRings.clear(-0.5), 1)
  }
  func testAsTheyreDrawnInTheyreAllBehindTheFirst() {
    let front = ShelfRings.place(0, wide: 342, tall: 262, apart: 0)
    for n in 1...2 {
      let its = ShelfRings.place(Double(n), wide: 342, tall: 262, apart: 0)
      XCTAssertEqual(its.x, 0)
      XCTAssertLessThan(its.wide, front.wide)
      XCTAssertLessThan(its.y + its.tall, front.tall)
    }
  }
  func testASheetsWordsAreInThePartThatShows() {
    XCTAssertEqual(ShelfRings.pad(0, wide: 342, tall: 262), 14)
    XCTAssertEqual(ShelfRings.pad(1, wide: 342, tall: 262), 98, accuracy: 0.001)
    XCTAssertEqual(ShelfRings.pad(2, wide: 342, tall: 262), 66, accuracy: 0.001, "as drawn")
    // nothing jumps on the way from one to the next
    var was = ShelfRings.pad(0, wide: 342, tall: 262)
    for step in 1...300 {
      let now = ShelfRings.pad(Double(step) / 100, wide: 342, tall: 262)
      XCTAssertLessThan(abs(now - was), 6, "at \(Double(step) / 100)")
      was = now
    }
  }
  func testAFingerTakesThemFromWhereTheyAre() {
    XCTAssertEqual(ShelfRings.through(-120, from: 0, count: 3), 1, accuracy: 0.001)
    XCTAssertEqual(ShelfRings.through(-60, from: 0.5, count: 3), 1, accuracy: 0.001)
    XCTAssertEqual(ShelfRings.through(120, from: 2, count: 3), 1, accuracy: 0.001)
    XCTAssertGreaterThan(ShelfRings.through(500, from: 0, count: 3), -0.6, "it gives a little, and no more")
    XCTAssertLessThan(ShelfRings.through(-900, from: 2, count: 3), 2.6)
  }
  func testTheyComeToRestOnOneOfThem() {
    XCTAssertEqual([-0.4, 0.4, 0.6, 1.5, 2.4, 9].map { ShelfRings.rests($0, count: 3) }, [0, 0, 1, 2, 2, 2])
    XCTAssertEqual(ShelfRings.rests(0.7, count: 1), 0)
    XCTAssertEqual(ShelfRings.rests(.nan, count: 3), 0)
  }

  // MARK: The ring

  private func list(_ done: Int, of: Int, says: String? = nil, left: String? = nil, on: [Bool]) -> ShelfLists.One {
    ShelfLists.One(id: "a", title: "A", done: done, of: of, says: says ?? "\(done) of \(of) done", left: left ?? "\(of - done) left", href: "/list/a", sealed: nil, items: on.enumerated().map { .init(id: "t\($0.offset)", text: "T", on: $0.element, off: nil) }, more: nil)
  }
  private func press(_ on: Bool, _ ago: Double = 0) -> ShelfRings.Press { .init(on: on, at: Date(timeIntervalSinceReferenceDate: 1000 - ago)) }
  private let now = Date(timeIntervalSinceReferenceDate: 1000)

  func testTheRingAndWhatsLeftCountWhatsBeenPressed() {
    let its = list(8, of: 14, on: [false, false, true, false])
    XCTAssertEqual(ShelfRings.done(its, [:]), 8)
    XCTAssertEqual(ShelfRings.done(its, ["t0": press(true)]), 9)
    XCTAssertEqual(ShelfRings.done(its, ["t0": press(true), "t1": press(true), "t2": press(false)]), 9)
    XCTAssertEqual(ShelfRings.done(its, ["t2": press(true)]), 8, "the page says it already")
    XCTAssertEqual(ShelfRings.done(its, ["other": press(true)]), 8, "it’s on another list")
    XCTAssertEqual(ShelfRings.says(its, done: 8), "8 of 14 done")
    XCTAssertEqual(ShelfRings.says(its, done: 9), "9 of 14 done")
    XCTAssertEqual(ShelfRings.left(its, done: 9), "5 left")
    XCTAssertEqual(ShelfRings.aloud(its, done: 9), "\(its.title), 9 of 14 done")
  }
  func testTheLastOneIsDone() {
    let its = list(4, of: 5, on: [false])
    let done = ShelfRings.done(its, ["t0": press(true)])
    XCTAssertEqual(done, 5)
    XCTAssertEqual(ShelfRings.says(its, done: done), "All done")
    XCTAssertEqual(ShelfRings.left(its, done: done), "Done")
    // and out again, from a page that says it’s all done
    let whole = list(5, of: 5, says: "All done", left: "Done", on: [true])
    XCTAssertEqual(ShelfRings.says(whole, done: 5), "All done")
    XCTAssertEqual(ShelfRings.says(whole, done: ShelfRings.done(whole, ["t0": press(false)])), "4 of 5 done")
    XCTAssertEqual(ShelfRings.done(list(5, of: 5, on: [false]), ["t0": press(true)]), 5, "never more than there are")
  }
  func testNothingOnItSaysWhatThePageSays() {
    let its = list(0, of: 0, says: "Only your devices can open this", left: "Sealed", on: [])
    XCTAssertEqual(ShelfRings.says(its, done: 0), "Only your devices can open this")
    XCTAssertEqual(ShelfRings.left(its, done: 0), "Sealed")
  }
  func testWhatsPressedIsLetGoOnceThePageSaysIt() {
    let pressed = ["t0": press(true, 1), "t1": press(true, 1), "gone": press(true, 1)]
    XCTAssertEqual(Set(ShelfRings.waits(pressed, in: [list(9, of: 14, on: [true, false])], now: now).keys), ["t1"])
    // one that never got anywhere doesn’t go on being counted
    XCTAssertTrue(ShelfRings.waits(["t1": press(true, 60)], in: [list(9, of: 14, on: [true, false])], now: now).isEmpty)
  }
  func testThePiecesGoAllTheWayRound() {
    for count in [1, 2, 5, 14, 24] {
      let all = (0..<count).map { ShelfRings.piece($0, of: count, round: 95, thick: 31, gap: 5, soft: 4) }
      for n in all.indices {
        let its = all[n], step = 360 / Double(count)
        XCTAssertGreaterThan(its.outer.to, its.outer.from)
        XCTAssertGreaterThan(its.inner.to, its.inner.from)
        XCTAssertGreaterThanOrEqual(its.outer.from, Double(n) * step)
        XCTAssertLessThanOrEqual(its.outer.to, Double(n + 1) * step)
        // (its edges are all the same way from the next, near the middle as well as at the rim)
        XCTAssertEqual((its.outer.from - Double(n) * step) * its.far, (its.inner.from - Double(n) * step) * its.near, accuracy: 0.001)
      }
      XCTAssertEqual(all[0].far + 4, 95 + 15.5, accuracy: 0.001)
      XCTAssertEqual(all[0].near - 4, 95 - 15.5, accuracy: 0.001)
    }
  }

  // MARK: The trip

  func testAsDrawnTheWordsFitAsTheyAre() {
    let top = ShelfRings.top(name: 22, day: 18, isDay: true)
    XCTAssertEqual(top, 34)
    let least = ShelfRings.least([40, 40, 40, 40, 40, 40], days: [true, false, false, true, true, false], day: 18, more: nil)
    XCTAssertTrue(zip(least, [48.0, 48, 96, 80, 49, 44]).allSatisfy { $0 <= $1 }, "\(least)")
    XCTAssertLessThan(ShelfRings.top(name: 22, day: 18, isDay: false), 20)
  }
  func testInLargerWordsNothingLiesOnAnything() {
    let words = [150.0, 90, 210, 100, 160], days = [true, false, true, false, true], name = 60.0, day = 44.0, more = 40.0
    let least = ShelfRings.least(words, days: days, day: day, more: more)
    let way = ShelfLines.way(sides: [0, 1, 1, 1, 1], gaps: [48, 48, 80, 48, 44], end: 0, top: ShelfRings.top(name: name, day: day, isDay: true), least: least)
    XCTAssertGreaterThanOrEqual(way.stops[0] - name / 2 - 5 - day, 0, "its day is on the page")
    for n in 1..<5 {
      let was = way.stops[n - 1] - name / 2 + words[n - 1] + (n == 4 ? 4 + more : 0), its = way.stops[n] - name / 2 - (days[n] ? 5 + day : 0)
      XCTAssertGreaterThanOrEqual(its, was, "stop \(n)")
    }
  }
}
