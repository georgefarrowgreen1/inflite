import XCTest

final class KeptRuleTests: XCTestCase {
  private var calendar: Calendar = {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = TimeZone(identifier: "Europe/London")!
    return c
  }()
  private func at(_ day: Int, _ hour: Int, _ minute: Int = 0) -> Date { calendar.date(from: DateComponents(year: 2026, month: 3, day: day, hour: hour, minute: minute))! }

  func testTodayAsItWasLeftIsOnlyForThemAndForToday() {
    let kept = KeptPage(account: "p_maya", at: at(4, 9), paper: Data("{}".utf8))
    XCTAssertTrue(kept.isGood(for: "p_maya", now: at(4, 9, 1), calendar: calendar))
    XCTAssertTrue(kept.isGood(for: "p_maya", now: at(4, 20, 59), calendar: calendar))
    XCTAssertFalse(kept.isGood(for: "p_maya", now: at(4, 21), calendar: calendar), "it’s too old by then")
    XCTAssertFalse(kept.isGood(for: "p_sam", now: at(4, 9, 1), calendar: calendar), "it’s somebody else’s")
    XCTAssertFalse(kept.isGood(for: nil, now: at(4, 9, 1), calendar: calendar), "nobody’s signed in")
    XCTAssertFalse(kept.isGood(for: "p_maya", now: at(4, 8), calendar: calendar), "the clock’s been put back")
    let late = KeptPage(account: "p_maya", at: at(4, 23, 58), paper: Data())
    XCTAssertFalse(late.isGood(for: "p_maya", now: at(5, 0, 1), calendar: calendar), "that was yesterday")
  }

  func testOneThatIsComeBackToGoesByTheSameRule() {
    XCTAssertTrue(KeptPage.isFresh(at(4, 9), now: at(4, 20), calendar: calendar))
    XCTAssertFalse(KeptPage.isFresh(at(4, 22), now: at(5, 7), calendar: calendar), "left in the evening, and opened in the morning")
    XCTAssertFalse(KeptPage.isFresh(at(4, 1), now: at(4, 14), calendar: calendar), "the same day, and too long ago")
  }
}
