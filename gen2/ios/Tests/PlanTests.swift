import XCTest

/// Their plan and the workouts: what’s under a finger, where one that’s carried may land, and what fits in how long they have.
final class PlanTests: XCTestCase {
  private func day(_ n: Int, past: Bool = false) -> SkylineBit.Day { SkylineBit.Day(day: "2026-12-\(28 + n)", short: "M", name: "", says: "", past: past ? true : nil, cards: [], none: "Rest") }
  private func one(_ id: String, _ minutes: Double, kind: String = "Tempo", group: String = "Rides", find: String = "", best: Int? = nil, bits: Int = 1) -> ShelfBit.One {
    ShelfBit.One(id: id, title: id, says: "", detail: "", minutes: minutes, kind: kind, group: group, find: find, href: "/", bits: Array(repeating: PlanPiece(wide: 1, high: 1, zone: 2), count: bits), zone: 2, best: best.map { ShelfBit.Best(says: "", at: $0) })
  }

  func testTheDayUnderAFinger() {
    XCTAssertEqual(PlanSums.under(0, wide: 350, count: 7), 0)
    XCTAssertEqual(PlanSums.under(101, wide: 350, count: 7), 2)
    XCTAssertEqual(PlanSums.under(-40, wide: 350, count: 7), 0)
    XCTAssertEqual(PlanSums.under(900, wide: 350, count: 7), 6)
    XCTAssertNil(PlanSums.under(10, wide: 350, count: 0))
    XCTAssertNil(PlanSums.under(10, wide: 0, count: 7))
  }

  func testOneThatsCarriedLandsOnAnotherDayToCome() {
    let days = [day(0, past: true), day(1), day(2)]
    XCTAssertEqual(PlanSums.lands(days, from: 1, over: 2), 2)
    XCTAssertNil(PlanSums.lands(days, from: 1, over: 1))
    XCTAssertNil(PlanSums.lands(days, from: 1, over: 0))
    XCTAssertNil(PlanSums.lands(days, from: 1, over: nil))
    let week = SkylineBit(from: "2026-12-28", on: "2026-12-29", says: "", days: days)
    XCTAssertEqual(PlanSums.open(nil, week), 1)
    XCTAssertEqual(PlanSums.open("2026-12-30", week), 2)
    XCTAssertEqual(PlanSums.open("2027-01-06", week), 1)
  }

  func testAWeekTurnsOnceItsPulledFarEnough() {
    XCTAssertEqual(PlanSums.turns(90), -1)
    XCTAssertEqual(PlanSums.turns(-90), 1)
    XCTAssertEqual(PlanSums.turns(40), 0)
  }

  func testWhatFitsIsTheLongestFirst() {
    let all = [one("a", 40), one("b", 70), one("c", 75, group: "Runs"), one("d", 90)]
    let some = ShelfSums(all, minutes: 75, kind: nil, words: "")
    XCTAssertEqual(some.best?.id, "c")
    XCTAssertEqual(some.groups.map(\.name), ["Rides"])
    XCTAssertEqual(some.groups[0].items.map(\.id), ["b", "a"])
    XCTAssertEqual(some.count, 3)
    // (any length: as they came, and none’s better than another)
    let every = ShelfSums(all, minutes: 0, kind: nil, words: "")
    XCTAssertNil(every.best)
    XCTAssertEqual(every.count, 4)
    XCTAssertTrue(ShelfSums(all, minutes: 15, kind: nil, words: "").isEmpty)
  }

  func testWhatsOnTheirPlanComesFirstWhereItFits() {
    let all = [one("a", 60, best: 2), one("b", 70, best: 0), one("c", 75)]
    XCTAssertEqual(ShelfSums(all, minutes: 75, kind: nil, words: "").best?.id, "b")
    XCTAssertEqual(ShelfSums(all, minutes: 60, kind: nil, words: "").best?.id, "a")
    // (what has no shape is never put forward by its length alone)
    XCTAssertNil(ShelfSums([one("s", 40, bits: 0)], minutes: 60, kind: nil, words: "").best)
  }

  func testWordsLookThroughAllOfThem() {
    let all = [one("Hill repeats", 90, kind: "VO₂ max", find: "short and steep. don't rush"), one("Tempo", 60)]
    XCTAssertEqual(ShelfSums(all, minutes: 15, kind: nil, words: "vo2 STEEP").groups.first?.items.map(\.id), ["Hill repeats"])
    XCTAssertEqual(ShelfSums(all, minutes: 0, kind: nil, words: "don’t").count, 1)
    XCTAssertTrue(ShelfSums(all, minutes: 0, kind: "Tempo", words: "steep").isEmpty)
  }

  func testTheSliderAndItsStops() {
    XCTAssertEqual(ShelfSums.stop(at: 0.5, of: 11), 5)
    XCTAssertEqual(ShelfSums.stop(at: -1, of: 11), 0)
    XCTAssertEqual(ShelfSums.stop(at: 3, of: 11), 10)
    XCTAssertEqual(ShelfSums.stop(at: 0.5, of: 1), 0)
    for n in 0..<11 { XCTAssertEqual(ShelfSums.stop(at: ShelfSums.part(of: n, in: 11), of: 11), n) }
  }

  func testPiecesFillTheirBox() {
    let lay = PlanLay([PlanPiece(wide: 10, high: 0.5, zone: 1), PlanPiece(wide: 30, high: 1, zone: 4)], wide: 102, tall: 50, gap: 2)
    XCTAssertEqual(lay.boxes.map(\.wide), [25, 75])
    XCTAssertEqual(lay.boxes.map(\.x), [0, 27])
    XCTAssertEqual(lay.boxes.map(\.tall), [25, 50])
    let many = PlanLay(Array(repeating: PlanPiece(wide: 1, high: 1, zone: 1), count: 200), wide: 100, tall: 50, gap: 3)
    XCTAssertEqual(many.boxes.last.map { $0.x + $0.wide } ?? 0, 100, accuracy: 0.001)
    XCTAssertTrue(many.boxes.allSatisfy { $0.wide > 0 })
    XCTAssertTrue(PlanLay([], wide: 100, tall: 50, gap: 2).boxes.isEmpty)
  }
}
