import XCTest

/// What the planner’s panel and its line are worked out by, and that its made-up pages are read whole.
final class PlannerTests: XCTestCase {
  func testShortLoopsHaveTheMostRoom() {
    let far = FarSums(from: 1, to: 300)
    XCTAssertEqual(far.place(1), 0)
    XCTAssertEqual(far.place(300), 1)
    XCTAssertEqual(far.place(50), 0.405, accuracy: 0.001)
    for value in [1.0, 12, 39, 45, 50, 145, 150, 200, 300] { XCTAssertEqual(far.value(at: far.place(value)), value) }
    XCTAssertEqual(far.value(at: -1), 1)
    XCTAssertEqual(far.value(at: 2), 300)
  }

  func testOneStepAtATime() {
    let far = FarSums(from: 1, to: 300)
    XCTAssertEqual(far.next(30, up: true), 31)
    XCTAssertEqual(far.next(30, up: false), 29)
    XCTAssertEqual(far.next(40, up: true), 45)
    XCTAssertEqual(far.next(40, up: false), 39)
    XCTAssertEqual(far.next(47, up: false), 45)
    XCTAssertEqual(far.next(4.5, up: true), 5)
    XCTAssertEqual(far.next(1, up: false), 1)
    XCTAssertEqual(far.next(300, up: true), 300)
    XCTAssertEqual(FarSums.written(50), "50")
    XCTAssertEqual(FarSums.written(4.5), "4.5")
  }

  func testThePanelStaysWhereItWasLeft() {
    let panel = PanelSums(basics: 240, room: 600)
    XCTAssertEqual(panel.height(isTall: false, pulled: 0), 240)
    XCTAssertEqual(panel.height(isTall: false, pulled: -100), 340)
    XCTAssertEqual(panel.height(isTall: true, pulled: 50), 550)
    XCTAssertLessThan(panel.height(isTall: true, pulled: -100), 620)
    XCTAssertTrue(panel.isTall(was: false, pulled: -200))
    XCTAssertFalse(panel.isTall(was: false, pulled: -60))
    XCTAssertFalse(panel.isTall(was: true, pulled: 200))
    XCTAssertTrue(panel.isTall(was: true, pulled: 60))
    // (on a very small phone there’s nowhere further for it to go)
    let small = PanelSums(basics: 400, room: 300)
    XCTAssertEqual(small.height(isTall: false, pulled: 0), 300)
    XCTAssertFalse(small.isTall(was: false, pulled: -400))
  }

  func testItsPagesAreRead() throws {
    for name in ["planner", "planner-busy", "planner-through", "planner-empty"] {
      let url = try XCTUnwrap(Bundle(for: PlannerTests.self).url(forResource: "paper-\(name)", withExtension: "json"))
      let paper = try JSONDecoder().decode(Paper.self, from: Data(contentsOf: url))
      let own = try XCTUnwrap(paper.planner)
      XCTAssertEqual(own.id, "plan")
      XCTAssertEqual(own.plan.hills == nil, name == "planner-empty")
      if let hills = own.plan.hills {
        XCTAssertEqual(hills.spot(0)?.far, hills.spots.first?.far)
        XCTAssertEqual(hills.spot(1)?.far, hills.spots.last?.far)
        XCTAssertNotNil(LineSums(hills.line))
      }
    }
  }
}
