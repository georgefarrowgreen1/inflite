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

  func testFurtherIn() {
    var trail = Trail("/fitness")
    XCTAssertEqual(trail.go(to: "/fitness/routes"), .deeper)
    XCTAssertEqual(trail.go(to: "/fitness/routes/rt_1"), .deeper)
    XCTAssertEqual(trail.go(to: "/fitness/season"), .back)
    XCTAssertEqual(trail.go(to: "/library"), .across)
    XCTAssertEqual(trail.before, "/fitness/season")
    for i in 0..<200 { _ = trail.go(to: "/people/chat/p_\(i)") }
    XCTAssertLessThanOrEqual(trail.paths.count, 40)
    XCTAssertEqual(trail.now, "/people/chat/p_199")
  }

  func testPapersAreAllDrawn() throws {
    for name in ["today", "today-night", "today-free", "week", "weather", "weather-snow"] {
      let at = try XCTUnwrap(Bundle(for: TrailTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
      let paper = try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
      XCTAssertFalse(paper.hasMore, name)
      XCTAssertEqual(Set(paper.parts.map(\.id)).count, paper.parts.count, name)
      XCTAssertNotNil(paper.scene, name)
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
