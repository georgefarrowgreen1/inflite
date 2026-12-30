import XCTest

/// Races, bikes and shoes, and friends: what the page says is read whole, and a bike’s swiped to as far as a finger means it.
final class KitMoreTests: XCTestCase {
  private func fixture(_ name: String) throws -> Paper {
    let at = try XCTUnwrap(Bundle(for: KitMoreTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
  }

  func testARaceHasAHeightForEachPlace() throws {
    for name in ["races", "race"] {
      let paper = try fixture(name)
      XCTAssertFalse(paper.hasMore)
      guard case .kit(.race(let race))? = paper.parts.first?.what else { return XCTFail("begins with the race") }
      XCTAssertEqual(race.heights?.count, race.spots?.count)
      XCTAssertGreaterThan(LineSums.shape(race.heights ?? [], most: 200).count, 100)
    }
  }

  func testEachBikeHasWhatsUnderIt() throws {
    let paper = try fixture("gear")
    guard case .kit(.garage(let garage))? = paper.parts.first(where: { $0.id == "garage" })?.what else { return XCTFail("bikes") }
    XCTAssertEqual(garage.bikes.count, 2)
    XCTAssertTrue(garage.bikes.contains { $0.id == garage.on })
    for bike in garage.bikes { XCTAssertFalse(bike.parts.contains { $0.what == .other }) }
  }

  func testWhatsSharedHasItsShape() throws {
    let paper = try fixture("friends"), items = paper.parts.flatMap { part -> [SharesBit.One] in if case .kit(.shares(let p)) = part.what { p.items } else { [] } }
    XCTAssertGreaterThan(DrawnSums.moves(items.first?.shape ?? "").count, 20)
  }

  func testOneBikeAtATime() {
    XCTAssertEqual(GarageSums.next(0, of: 3, pulled: -200, wide: 360), 1)
    XCTAssertEqual(GarageSums.next(1, of: 3, pulled: -60, wide: 360), 1)
    XCTAssertEqual(GarageSums.next(1, of: 3, pulled: 200, wide: 360), 0)
    XCTAssertEqual(GarageSums.next(2, of: 3, pulled: -300, wide: 360), 2)
    XCTAssertEqual(GarageSums.next(0, of: 0, pulled: -300, wide: 360), 0)
    XCTAssertEqual(GarageSums.held(100, at: 0, of: 2), 32, accuracy: 0.001)
    XCTAssertEqual(GarageSums.held(-100, at: 0, of: 2), -100, accuracy: 0.001)
  }
}
