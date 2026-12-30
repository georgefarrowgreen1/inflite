import XCTest

/// Whoever they’re closest to, afloat: never over each other, always where they can be seen, and still in the end.
final class PoolTests: XCTestCase {
  private func pool(_ n: Int, wide: Double = 390) -> Pool { Pool((0..<n).map { (id: "p\($0)", near: max(0, 1 - Double($0) / 9)) }, wide: wide) }
  private func isIn(_ pool: Pool) -> Bool { pool.balls.allSatisfy { $0.x - $0.r >= 0 && $0.x + $0.r <= pool.wide && $0.y - $0.r >= 0 && $0.y + $0.r <= pool.tall } }

  func testNoneIsOverAnother() {
    for (n, wide) in [(1, 390.0), (3, 390), (8, 390), (12, 390), (12, 320), (12, 640)] {
      var one = pool(n, wide: wide)
      XCTAssertGreaterThan(one.closest, 6, "\(n) in \(wide)")
      XCTAssertTrue(isIn(one), "\(n) in \(wide)")
      XCTAssertTrue(one.isStill || n == 0)
      one.burst()
      var secs = 0.0
      while !one.isStill, secs < 10 {
        one.step(1 / 60)
        secs += 1 / 60
        XCTAssertTrue(isIn(one))
      }
      XCTAssertLessThan(secs, 8)
      XCTAssertGreaterThan(one.closest, 6)
    }
  }

  func testWhoeverIsClosestIsBiggestAndAllCanBePressed() {
    let r = Pool.sizes([1, 0.6, 0.2, 0], wide: 390, tall: 322)
    XCTAssertEqual(r, r.sorted(by: >))
    XCTAssertEqual(r[0], 58, accuracy: 0.01)
    XCTAssertTrue(Pool.sizes(Array(repeating: 1, count: 12), wide: 320, tall: 322).allSatisfy { $0 >= 23 })
  }

  func testOnePushedMovesTheRest() {
    var one = pool(8)
    let was = one.balls[0], other = one.balls.map { CGPoint(x: $0.x, y: $0.y) }
    for k in 0..<90 {
      one.hold("p0", x: was.x + sin(Double(k) / 30) * 120, y: was.y, vx: 0, vy: 0)
      one.step(1 / 60)
      XCTAssertGreaterThan(one.closest, 0)
    }
    XCTAssertFalse(one.isStill)
    XCTAssertTrue(zip(one.balls.dropFirst(), other.dropFirst()).contains { abs($0.x - Double($1.x)) > 5 })
    one.letGo("p0")
    for _ in 0..<600 where !one.isStill { one.step(1 / 60) }
    XCTAssertTrue(one.isStill)
  }

  func testTheyStayWhereTheyWereWhenSomebodyComes() {
    let was = pool(4), now = Pool([(id: "p0", near: 1), (id: "p1", near: 0.9), (id: "new", near: 0.5)], wide: 390, was: was)
    XCTAssertEqual(now.balls[0].x, was.balls[0].x, accuracy: 0.01)
    XCTAssertEqual(Pool([], wide: 390).balls, [])
  }
}
