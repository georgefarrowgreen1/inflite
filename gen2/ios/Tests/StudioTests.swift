import XCTest

/// How long there is until an event in Astra, and where everyone goes on its hills.
final class StudioTests: XCTestCase {
  func testHowLongThereIs() {
    let now: Double = 1_000_000
    XCTAssertEqual(StudioSums.until(now + 3 * 86_400, now: now), .init(big: "3", unit: "days to go"))
    XCTAssertEqual(StudioSums.until(now + 9 * 3600 + 19 * 60, now: now), .init(big: "9:19", unit: "to go"))
    XCTAssertEqual(StudioSums.until(now + 3600, now: now), .init(big: "1:00", unit: "to go"))
    XCTAssertEqual(StudioSums.until(now + 61, now: now), .init(big: "2", unit: "min to go"))
    XCTAssertEqual(StudioSums.until(now, now: now), .init(big: "On now", unit: nil))
    XCTAssertEqual(StudioSums.beat(now + 90, now: now), now - 30)
  }

  func testItsHills() {
    XCTAssertNil(StudioSums.shape([4], most: 100))
    XCTAssertEqual(StudioSums.shape([0, 200], most: 100), [0.06, 1])
    XCTAssertLessThan(StudioSums.shape([0, 10], most: 100)![1], 0.2)
    XCTAssertEqual(StudioSums.height([0, 100, 50], at: 0.25), 50)
    XCTAssertEqual(StudioSums.height([0, 100, 50], at: 1), 50)
  }

  func testNobodyIsOnTopOfAnother() {
    let apart = StudioSums.apart([0.94, 0.93, 0.92, 0.12], least: 0.1, from: 0.06, to: 0.94)
    XCTAssertEqual(apart.map { ($0 * 100).rounded() }, [94, 84, 74, 12])
    XCTAssertEqual(StudioSums.apart([0.5, 0.5, 0.5], least: 0.9, from: 0, to: 1), [1, 0.5, 0])
    XCTAssertEqual(StudioSums.nearest([0.1, 0.5, 0.9], to: 0.6), 1)
    XCTAssertEqual(StudioSums.run(20, round: 18, most: 7), 13..<20)
    XCTAssertEqual(StudioSums.run(3, round: 1, most: 7), 0..<3)
  }

  func testEachPageIsReadWhole() throws {
    for name in ["garage", "events", "event", "times", "second", "second-ride"] {
      let at = try XCTUnwrap(Bundle(for: StudioTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
      let paper = try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
      XCTAssertFalse(paper.hasMore, name)
      XCTAssertTrue(paper.parts.contains { if case .studio = $0.what { true } else { false } }, name)
    }
  }
}
