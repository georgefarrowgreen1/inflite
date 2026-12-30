import XCTest

/// The line that’s slid along, on Money.
final class TrackTests: XCTestCase {
  private let track = TrackSums(parts: [0, 0.5, 1, 0.25, 0.75], width: 418, height: 214)

  func testWhereEachIs() {
    XCTAssertEqual(track.x(0), 0)
    XCTAssertEqual(track.x(4), 400)
    XCTAssertEqual(track.y(2), TrackSums.top)
    XCTAssertEqual(track.y(0), 214 - TrackSums.foot)
    XCTAssertEqual(track.y(40), track.y(4), "past the end is the end")
  }

  func testWhatAFingersNearest() {
    for at in 0...4 { XCTAssertEqual(track.near(track.x(at)), at) }
    XCTAssertEqual(track.near(149), 1)
    XCTAssertEqual(track.near(151), 2)
    XCTAssertEqual(track.near(-60), 0)
    XCTAssertEqual(track.near(900), 4)
  }

  func testOneOrNone() {
    XCTAssertEqual(TrackSums(parts: [], width: 390, height: 214).near(100), 0)
    XCTAssertEqual(TrackSums(parts: [0.5], width: 390, height: 214).x(0), 195)
  }

  func testByAStep() {
    let year = TrackSums(parts: Array(repeating: 0.5, count: 366), width: 390, height: 214)
    XCTAssertEqual(year.step(from: 365, on: false), 335)
    XCTAssertEqual(year.step(from: 365, on: true), 365)
    XCTAssertEqual(track.step(from: 1, on: true), 2)
    XCTAssertEqual(Set((0...365).map(year.notch)).count, 31)
  }
}
