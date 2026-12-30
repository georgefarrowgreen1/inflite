import XCTest

/// Library as it begins: how its buttons draw in to a bar, which room’s being read, and where a swipe goes.
final class RoomTests: XCTestCase {
  func testTheButtonsDrawInAsThePageIsRead() {
    XCTAssertEqual(RoomsSums.drawn(row: 120, offset: 0), 0)
    XCTAssertEqual(RoomsSums.drawn(row: 120, offset: 167), 1)
    XCTAssertEqual(RoomsSums.drawn(row: 120, offset: 119), 0.5, accuracy: 0.0001)
    XCTAssertEqual(RoomsSums.top(row: 120, offset: 0), 120)
    XCTAssertEqual(RoomsSums.top(row: 120, offset: 900), RoomsSums.slotAt)
  }

  func testTheRoomThatsRead() {
    let tops = [200.0, 600, 1000]
    XCTAssertEqual(RoomsSums.place(offset: 0, tops: tops), 0)
    XCTAssertEqual(RoomsSums.place(offset: 190, tops: tops), 0)
    XCTAssertEqual(RoomsSums.place(offset: 499, tops: tops), 0)
    XCTAssertEqual(RoomsSums.place(offset: 500, tops: tops), 1)
    XCTAssertEqual(RoomsSums.place(offset: 590, tops: tops), 1)
    XCTAssertEqual(RoomsSums.place(offset: 990, tops: tops), 2)
    XCTAssertEqual(RoomsSums.place(offset: 9000, tops: tops), 2)
    XCTAssertEqual(RoomsSums.place(offset: 40, tops: []), 0)
  }

  func testTheBarIsAlwaysFull() {
    for place in stride(from: 0.0, through: 5, by: 0.25) {
      let slots = RoomsSums.slots(wide: 298, names: [36, 52, 38, 44, 36, 40], place: place)
      XCTAssertEqual(slots[0].x, 4)
      XCTAssertEqual(slots[5].x + slots[5].wide, 294, accuracy: 0.0001)
      XCTAssertEqual(slots.map(\.share).reduce(0, +), 1, accuracy: 0.0001)
      XCTAssertGreaterThanOrEqual(slots.map(\.wide).min()!, 34)
    }
    XCTAssertGreaterThanOrEqual(RoomsSums.slots(wide: 228, names: [36, 52, 38, 44, 36, 40], place: 1).map(\.wide).min()!, 34)
    XCTAssertEqual(RoomsSums.slots(wide: 300, names: [], place: 0), [])
    let slots = RoomsSums.slots(wide: 298, names: [40, 40], place: 1), pill = RoomsSums.pill(slots, place: 1)
    XCTAssertEqual(pill.x, slots[1].x)
    XCTAssertEqual(pill.wide, slots[1].wide)
  }

  func testASwipeGoesToTheNextOrTheOneBefore() {
    XCTAssertEqual(RoomsSums.beside(place: 0, isTop: true, on: true, count: 6), 1)
    XCTAssertNil(RoomsSums.beside(place: 0, isTop: true, on: false, count: 6))
    XCTAssertEqual(RoomsSums.beside(place: 0, isTop: false, on: false, count: 6), RoomsSums.front)
    XCTAssertEqual(RoomsSums.beside(place: 1.2, isTop: false, on: false, count: 6), 0)
    XCTAssertEqual(RoomsSums.beside(place: 4, isTop: false, on: true, count: 6), 5)
    XCTAssertNil(RoomsSums.beside(place: 5, isTop: false, on: true, count: 6))
    XCTAssertNil(RoomsSums.beside(place: 0, isTop: true, on: true, count: 1))
    XCTAssertNil(RoomsSums.beside(place: 0, isTop: true, on: true, count: 0))
  }

  func testTheLastRoomCanComeToTheTop() {
    XCTAssertEqual(RoomsSums.foot(to: 1500, tall: 1800, seen: 700), 400)
    XCTAssertEqual(RoomsSums.foot(to: 300, tall: 1800, seen: 700), 0)
  }

  func testAFingerOnTheMonth() {
    let sums = PurseSums(parts: [1, 0.8, 0.6, 0.5], long: 31, bills: [0.5, nil, 0.9], last: 0.2, zero: nil, width: 318, height: 200)
    XCTAssertEqual(sums.x(30), 300)
    XCTAssertEqual(sums.near(-20), .day(0))
    XCTAssertEqual(sums.near(11), .day(1))
    XCTAssertEqual(sums.near(40), .day(3))
    XCTAssertEqual(sums.near(140), .bill(0))
    XCTAssertEqual(sums.near(400), .bill(2))
    XCTAssertTrue(sums.goesOn)
    XCTAssertEqual(sums.ahead(1), 0.2, accuracy: 0.0001)
    XCTAssertEqual(sums.ahead(0.1), 0.5, accuracy: 0.0001)
    XCTAssertNil(PurseSums(parts: [], long: 31, bills: [], last: nil, zero: nil, width: 318, height: 200).near(4))
  }

  func testNothingOnAFullMonth() {
    let sums = PurseSums(parts: Array(repeating: 0.5, count: 31), long: 31, bills: [], last: 0.5, zero: nil, width: 318, height: 200)
    XCTAssertFalse(sums.goesOn)
    XCTAssertEqual(sums.near(999), .day(30))
  }
}
