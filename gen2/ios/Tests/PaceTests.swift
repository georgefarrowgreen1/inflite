import XCTest

final class PaceTests: XCTestCase {
  func testNothingOfTheirsIsKept() {
    XCTAssertEqual(PaceSums.shape("/"), "/")
    XCTAssertEqual(PaceSums.shape("/people/chat/p_sam"), "/people/chat/:id")
    XCTAssertEqual(PaceSums.shape("/item/itm_8f2k"), "/item/:id")
    XCTAssertEqual(PaceSums.shape("/something-new/abc/def/ghi"), "/:id/:id/:id")
    XCTAssertEqual(PaceSums.name("/people/chat/:id"), "chats")
    XCTAssertEqual(PaceSums.name("/fitness/routes/:id"), "Fitness")
    XCTAssertEqual(PaceSums.name("/:id"), "other pages")
  }

  func testWhatItSays() {
    XCTAssertEqual(PaceSums.says([]), "Use InFlite for a minute or two first.")
    var day = PaceDay(day: "2026-03-04", opens: [640, 580, 2100])
    XCTAssertEqual(PaceSums.says([day]), "Opens in 0.6 seconds.")
    day.pages = ["/": .init(ms: 30_000, late: 60, longest: 16), "/people": .init(ms: 900, late: 300, longest: 200)]
    XCTAssertEqual(PaceSums.says([day]), "Opens in 0.6 seconds. Moves smoothly.", "a page that’s hardly been used says little")
    let next = PaceDay(day: "2026-03-05", opens: [1000, 1000, 1000], pages: ["/people": .init(ms: 9000, late: 90, longest: 280, stops: 1)])
    XCTAssertEqual(PaceSums.says([day, next]), "Opens in 1 second. Stutters most on People.")
    let all = PaceSums.report([day, next], on: "a phone")
    XCTAssertTrue(all.contains("/people: 39.4 ms behind a second, longest 280 ms, stopped 1, over 9 s"), all)
    XCTAssertTrue(all.contains("Opens: 1000 ms, slowest 2100 ms, of 6"), all)
  }
}
