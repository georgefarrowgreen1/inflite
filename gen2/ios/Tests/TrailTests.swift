import XCTest

/// Which way a page comes in, and the made-up pages Today, Your week and Weather are looked at with.
final class TrailTests: XCTestCase {
  func testWhichWay() {
    var trail = Trail("/")
    XCTAssertNil(trail.before)
    XCTAssertEqual(trail.go(to: "/week"), .deeper)
    XCTAssertEqual(trail.go(to: "/week"), .none)
    XCTAssertEqual(trail.go(to: "/"), .back)
    XCTAssertEqual(trail.go(to: "/people"), .across)
    XCTAssertEqual(trail.go(to: "/people/chat/p_sam"), .deeper)
    XCTAssertEqual(trail.before, "/people")
    XCTAssertEqual(trail.go(to: "/people"), .back)
    XCTAssertEqual(trail.go(to: "/"), .across)
    XCTAssertNil(trail.before)
  }

  func testAPageComeToTwiceTakesUpWhereItWas() {
    var trail = Trail("/people")
    for path in ["/people/chat/p_sam", "/people/chat/p_sam/about", "/people/p_sam", "/people/chat/p_sam"] { _ = trail.go(to: path) }
    XCTAssertEqual(trail.before, "/people", "which the page is told, as its own history has the person just behind")
  }

  func testTakenUpWhereItWasLeft() {
    var trail = Trail(["/", "/fitness/routes", "/fitness/routes/rt_1"], now: "/fitness/routes/rt_1")
    XCTAssertEqual(trail.before, "/fitness/routes")
    XCTAssertEqual(trail.go(to: "/fitness/routes"), .back)
    XCTAssertEqual(trail.before, "/")
    // (a link opened before any of it was drawn is one further on)
    trail = Trail(["/", "/library"], now: "/item/itm_1")
    XCTAssertEqual(trail.paths, ["/", "/library", "/item/itm_1"])
    // (and one to a page they’d been through is back at it)
    trail = Trail(["/", "/library", "/item/itm_1"], now: "/library")
    XCTAssertEqual(trail.paths, ["/", "/library"])
    XCTAssertEqual(Trail([], now: "/week").paths, ["/week"], "nowhere before it")
    XCTAssertLessThanOrEqual(Trail((0..<90).map { "/people/chat/p_\($0)" }, now: "/").paths.count, 40)
  }

  func testFurtherIn() {
    var trail = Trail("/fitness")
    XCTAssertEqual(trail.go(to: "/fitness/routes"), .deeper)
    XCTAssertEqual(trail.go(to: "/fitness/routes/rt_1"), .deeper)
    XCTAssertEqual(trail.go(to: "/fitness/season"), .back)
    XCTAssertEqual(trail.go(to: "/library"), .across)
    XCTAssertEqual(trail.before, "/fitness/season")
    XCTAssertEqual(trail.go(to: "/fitness"), .across)
    for i in 0..<200 { _ = trail.go(to: "/people/chat/p_\(i)") }
    XCTAssertLessThanOrEqual(trail.paths.count, 40)
    XCTAssertEqual(trail.now, "/people/chat/p_199")
  }

  func testNearerAndFurther() {
    XCTAssertEqual(["/month", "/month/2026-10", "/week", "/week/2026-10-19", "/", "/day/2026-10-16"].map(Trail.near), [0, 0, 1, 1, 2, 2])
    XCTAssertNil(Trail.near("/people"))
  }

  func testPapersAreAllDrawn() throws {
    for name in ["today", "today-night", "today-free", "week", "weather", "weather-next", "weather-clear", "weather-snow"] {
      let at = try XCTUnwrap(Bundle(for: TrailTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
      let paper = try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
      XCTAssertFalse(paper.hasMore, name)
      XCTAssertEqual(Set(paper.parts.map(\.id)).count, paper.parts.count, name)
      // (the week’s a plain page, and each of its days has its own sky)
      if name == "week" { XCTAssertNil(paper.scene) } else { XCTAssertNotNil(paper.scene, name) }
      for part in paper.parts {
        if case .days(let days) = part.what, let skies = paper.scene?.days { XCTAssertEqual(days.items.count, skies.count, name) }
        if case .hours(let hours) = part.what {
          let known = Set((paper.scene?.hours ?? []).map(\.at))
          XCTAssertTrue(hours.items.allSatisfy { known.contains($0.at) }, name)
        }
      }
    }
  }
}
