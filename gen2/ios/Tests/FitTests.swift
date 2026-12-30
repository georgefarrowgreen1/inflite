import XCTest

/// What Fitness is drawn by: hills slid along, a heart’s own line, and what’s held to finish a ride.
final class FitTests: XCTestCase {
  func testItIsWhereTheFingerPutsIt() {
    var slide = SlideSums(at: 9, low: 0, high: 20)
    slide.hold(0)
    slide.put(7.5, 0.1)
    XCTAssertEqual(slide.at(5), 7.5)
    XCTAssertFalse(slide.isMoving)
    slide.put(-1, 0.2)
    XCTAssertLessThan(slide.at(0.2), 0)
    XCTAssertGreaterThan(slide.at(0.2), -0.45)
    slide.put(400, 0.3)
    XCTAssertLessThan(slide.at(0.3), 20.45)
  }

  func testLetGoItGoesOnAndRests() {
    var slide = SlideSums(at: 9, low: 0, high: 20)
    slide.hold(0)
    for i in 1...6 { slide.put(9 + Double(i) * 0.2, Double(i) * 0.016) }
    let was = slide.at(0.096)
    slide.letGo(0.096)
    XCTAssertTrue(slide.isMoving)
    XCTAssertEqual(slide.at(0.096), was, accuracy: 0.0001)
    XCTAssertGreaterThan(slide.at(0.12), was)
    XCTAssertEqual(slide.at(4), 13, accuracy: 0.001)
    XCTAssertTrue(slide.isDone(4))
    // (caught on its way, it’s where it had got to)
    let caught = slide.at(0.2)
    slide.hold(0.2)
    XCTAssertEqual(slide.at(9), caught, accuracy: 0.0001)
  }

  func testAFingerThatHasStoppedThrowsNothing() {
    var slide = SlideSums(at: 3, low: 0, high: 20)
    slide.hold(0)
    slide.put(5.3, 0.05)
    slide.letGo(1)
    XCTAssertEqual(slide.at(9), 5, accuracy: 0.001)
    slide.put(20.4, 10)
    slide.letGo(11)
    XCTAssertEqual(slide.at(20), 20, accuracy: 0.001)
  }

  func testTheLandGoesThroughEachWeek() {
    let land = LandSums([0.2, 0.6, 0.4, 7, .nan])
    for (i, high) in [0.2, 0.6, 0.4, 1, 0].enumerated() { XCTAssertEqual(land.at(Double(i)), high, accuracy: 0.0001) }
    XCTAssertEqual(land.at(0.5), 0.4, accuracy: 0.0001)
    XCTAssertLessThanOrEqual(land.at(-9), 0.2)
    XCTAssertGreaterThanOrEqual(land.at(-9), 0)
    XCTAssertEqual(LandSums([]).at(2), 0)
    XCTAssertEqual(LandSums([0.5]).at(0), 0.5)
  }

  func testAHeart() {
    XCTAssertEqual(BeatSums.line(0.325), BeatSums.line(7.325), accuracy: 0.0001)
    XCTAssertGreaterThan(BeatSums.line(0.325), 0.8)
    XCTAssertEqual(BeatSums.line(0.95), 0, accuracy: 0.001)
    XCTAssertEqual(BeatSums.along(60, rate: 48), 48, accuracy: 0.0001)
    XCTAssertEqual(BeatSums.along(60, rate: 0), 20, accuracy: 0.0001)
    XCTAssertEqual(BeatSums.swell(0.9), 1, accuracy: 0.01)
  }

  func testHeldForLongEnough() {
    var hold = HoldSums()
    XCTAssertEqual(hold.part(3), 0)
    hold.press(10)
    XCTAssertEqual(hold.part(10.55), 0.5, accuracy: 0.0001)
    XCTAssertEqual(hold.part(30), 1)
    hold.letGo(10.55)
    XCTAssertFalse(hold.isHeld)
    XCTAssertLessThan(hold.part(10.6), 0.5)
    XCTAssertEqual(hold.part(12), 0)
    // (pressed again before it’s emptied, it goes on from there)
    hold.press(10.6)
    XCTAssertGreaterThan(hold.part(10.61), 0.3)
  }
}
