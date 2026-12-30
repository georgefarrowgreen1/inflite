import XCTest

/// What Fitness begins with: where things lie on its pictures.
final class FrontTests: XCTestCase {
  func testTheDayUnderAFinger() {
    XCTAssertEqual(FrontSums.day(0, from: 0, to: 410, count: 42), 0)
    XCTAssertEqual(FrontSums.day(410, from: 0, to: 410, count: 42), 41)
    XCTAssertEqual(FrontSums.day(900, from: 0, to: 410, count: 42), 41)
    XCTAssertEqual(FrontSums.day(-40, from: 0, to: 410, count: 42), 0)
    XCTAssertEqual(FrontSums.day(104, from: 0, to: 410, count: 42), 10)
    XCTAssertNil(FrontSums.day(10, from: 0, to: 410, count: 1))
    XCTAssertNil(FrontSums.day(10, from: 0, to: 0, count: 42))
    XCTAssertNil(FrontSums.day(.nan, from: 0, to: 410, count: 42))
  }

  func testALightLiesOnTheLine() {
    XCTAssertEqual(FrontSums.on([0.2, 0.8, 0.4], 0), 0.2)
    XCTAssertEqual(FrontSums.on([0.2, 0.8, 0.4], 2), 0.4)
    XCTAssertEqual(FrontSums.on([0.2, 0.8, 0.4], 1), 0.675, accuracy: 0.0001)
    XCTAssertEqual(FrontSums.on([], 3), 0)
  }

  func testALongDayStandsTallerAndAShortOneIsStillSeen() {
    XCTAssertEqual(FrontSums.tall(180, most: 180), 1, accuracy: 0.0001)
    XCTAssertGreaterThan(FrontSums.tall(20, most: 180), 0.5)
    XCTAssertLessThan(FrontSums.tall(20, most: 180), FrontSums.tall(60, most: 180))
    XCTAssertEqual(FrontSums.tall(0, most: 180), 0)
    XCTAssertEqual(FrontSums.tall(30, most: 0), 0)
  }

  func testTwoLinesFillTheHeightThereIs() {
    let day = { (a: Double, b: Double) in FrontBalance.Day(label: "", value: "", a: a, b: b) }
    let lines = FrontSums.spread([day(0.4, 0.5), day(0.5, 0.96)])
    XCTAssertEqual(lines.b.max() ?? 0, 1, accuracy: 0.0001)
    XCTAssertTrue((lines.a + lines.b).allSatisfy { $0 >= 0 && $0 <= 1 })
    XCTAssertTrue(FrontSums.spread([]).a.isEmpty)
  }

  func testTheFiguresOfADayAreFoundAmongItsWords() {
    XCTAssertEqual(FrontSums.numbers("Fitness 44, tired 60", 0), "44")
    XCTAssertEqual(FrontSums.numbers("Fitness 44, tired 60", 1), "60")
    XCTAssertNil(FrontSums.numbers("Fitness 44", 1))
  }
}
