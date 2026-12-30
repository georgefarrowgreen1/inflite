import XCTest

final class SkySumsTests: XCTestCase {
  func testAlongTheLine() {
    let sums = RibbonSums(hours: (24...48).map(Double.init), width: 336)
    XCTAssertEqual(sums.x(24), 18, accuracy: 0.001)
    XCTAssertEqual(sums.x(48), 318, accuracy: 0.001)
    XCTAssertEqual(sums.at(sums.x(33.5)), 33.5, accuracy: 0.001)
    XCTAssertEqual(sums.at(-40), 24)
    XCTAssertEqual(sums.at(900), 48)
    XCTAssertEqual(sums.near(33.6), 10)
    XCTAssertEqual(sums.marks, [24, 30, 36, 42, 48])
    XCTAssertEqual(sums.height((0...24).map { Double($0) / 24 }, 36), 0.5, accuracy: 0.001)
    XCTAssertEqual(RibbonSums(hours: [], width: 0).height([], 4), 0)
  }

  func testTilesGoInTwos() throws {
    let paper = try fixture("weather"), all = paper.parts.flatMap { part -> [Dial] in if case .dials(let p) = part.what { p.items } else { [] } }
    XCTAssertGreaterThan(all.count, 8)
    for part in paper.parts {
      guard case .dials(let p) = part.what else { continue }
      let rows = SkySums.rows(p.items)
      XCTAssertEqual(rows.flatMap { $0 }.count, p.items.count)
      XCTAssertTrue(rows.allSatisfy { $0.count == 1 || $0.count == 2 && !$0.contains(where: \.isWide) })
      XCTAssertLessThanOrEqual(rows.filter { $0.count == 1 && !$0[0].isWide }.count, 1, "no more than one’s by itself")
    }
    XCTAssertTrue(paper.isSky)
    XCTAssertFalse(try fixture("weather-snow").isSky)
  }

  func testTheSea() {
    let tides = [Dial.Tide(at: 5.5, time: "05:30", high: false), .init(at: 11.75, time: "11:45", high: true), .init(at: 18, time: "18:00", high: false)]
    XCTAssertEqual(SkySums.sea(tides, 11.75), 1, accuracy: 0.001)
    XCTAssertEqual(SkySums.sea(tides, 18), 0, accuracy: 0.001)
    XCTAssertEqual(SkySums.sea(tides, 8.625), 0.5, accuracy: 0.001)
    for hour in stride(from: -2.0, through: 30, by: 0.25) { XCTAssertTrue((0...1).contains(SkySums.sea(tides, hour)), "\(hour)") }
    XCTAssertGreaterThan(SkySums.sea(tides, 23.9), 0.9, "it’s coming in again by midnight")
    XCTAssertEqual(SkySums.sea([], 4), 0.5)
  }

  func testTheSun() {
    XCTAssertEqual(SkySums.sun(8, up: 8, down: 16), 0, accuracy: 0.001)
    XCTAssertEqual(SkySums.sun(12, up: 8, down: 16), 1, accuracy: 0.001)
    XCTAssertLessThan(SkySums.sun(2, up: 8, down: 16), 0)
  }

  func testWarmerIsRedder() {
    let cold = SkySums.heat(0), warm = SkySums.heat(1)
    XCTAssertGreaterThan(cold.2, cold.0)
    XCTAssertGreaterThan(warm.0, warm.2)
    XCTAssertEqual(SkySums.heat(0.314).0, 247 / 255, accuracy: 0.001)
  }

  private func fixture(_ name: String) throws -> Paper {
    let at = try XCTUnwrap(Bundle(for: SkySumsTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
  }
}
