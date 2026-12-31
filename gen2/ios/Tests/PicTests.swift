import XCTest

/// Which pictures stay unpacked, and which are packed again.
final class PicTests: XCTestCase {
  private func held(_ key: String, _ asked: Int, _ cost: Int = 10) -> PicSums.Held { PicSums.Held(key: key, asked: asked, cost: cost) }

  func testWhatWasWantedLongestAgoGoesFirst() {
    let all = [held("face:sam", 3), held("face:priya", 1), held("photo:lake", 4), held("face:tom", 2)]
    XCTAssertEqual(PicSums.over(all, most: 40), [])
    XCTAssertEqual(PicSums.over(all, most: 39), ["face:priya"])
    XCTAssertEqual(PicSums.over(all, most: 20), ["face:priya", "face:tom"])
    XCTAssertEqual(PicSums.over([], most: 0), [])
  }

  func testTheLastOneWantedStays() {
    XCTAssertEqual(PicSums.over([held("photo:big", 9, 500)], most: 100), [])
    XCTAssertEqual(PicSums.over([held("a", 1), held("photo:big", 9, 500)], most: 100), ["a"])
  }

  func testWhatOneCosts() {
    XCTAssertEqual(PicSums.cost(wide: 480, high: 480), 921_600)
    XCTAssertEqual(PicSums.cost(wide: 0, high: 480), 0)
  }
}
