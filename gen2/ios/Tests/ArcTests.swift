import XCTest

/// The sun’s way over the lake on Today, and the day’s things along it.
final class ArcTests: XCTestCase {
  private let arc = ArcSums(width: 342, height: 126)

  func testTheWay() {
    XCTAssertEqual(arc.along(5), 0)
    XCTAssertEqual(arc.along(24), 342)
    XCTAssertEqual(arc.along(2), 0, "it waits at the start of it")
    XCTAssertEqual(arc.down(12.2), 0, accuracy: 1e-9)
    XCTAssertEqual(arc.down(24), 126, accuracy: 1e-9)
    XCTAssertEqual(arc.down(5), 57.8, accuracy: 0.5)
    for h in stride(from: 5.0, through: 23.5, by: 0.5) { XCTAssertEqual(arc.hour(arc.along(h)), h, accuracy: 1e-6) }
    XCTAssertEqual(arc.hour(-40), 5)
    XCTAssertLessThan(arc.hour(900), 24)
    XCTAssertEqual([16.33, 0, 25.5, 9 + 1.0 / 12].map(ArcSums.clock), ["16:20", "00:00", "01:30", "09:05"])
  }

  func testThingsWithRoomAreAtTheirOwnTime() {
    let at = arc.beads([13, 7, 19.5], now: 12)
    XCTAssertEqual(at.map(\.at), [1, 0, 2])
    XCTAssertEqual(at.map(\.x), [arc.along(7), arc.along(13), arc.along(19.5)])
    XCTAssertEqual(at[1].y, arc.down(13), accuracy: 1e-9)
    XCTAssertEqual(arc.beads([], now: 12), [])
  }

  func testThingsTooNearAreSideBySide() {
    let two = arc.beads([13, 14], now: 12)
    XCTAssertEqual(two[1].x - two[0].x, 44, accuracy: 1e-9)
    XCTAssertEqual((two[0].x + two[1].x) / 2, arc.along(13.5), accuracy: 1e-9)
    for hours in [[23, 23.5, 23.9], [5, 5, 5.1], [6, 9, 9.5, 10, 12, 12, 18, 23.9]] {
      let all = arc.beads(hours, now: 0)
      XCTAssertEqual(all.count, hours.count)
      XCTAssertGreaterThanOrEqual(all[0].x, 0)
      XCTAssertLessThanOrEqual(all[all.count - 1].x, 342)
      for (a, b) in zip(all, all.dropFirst()) { XCTAssertGreaterThanOrEqual(b.x - a.x, 44 - 1e-9) }
    }
  }

  func testAFullDayKeepsWhatIsToCome() {
    let hours = (0..<14).map { 6 + Double($0) }
    XCTAssertEqual(arc.beads(hours, now: 15).map { hours[$0.at] }, [12, 13, 14, 15, 16, 17, 18, 19])
    XCTAssertEqual(arc.beads(hours, now: 6).map { hours[$0.at] }, [6, 7, 8, 9, 10, 11, 12, 13])
    XCTAssertEqual(ArcSums(width: 100, height: 40).beads(hours, now: 30).count, 3)
  }

  func testTheyStepBackForTheSun() {
    let one = ArcSums.Place(at: 0, x: 100, y: 20)
    let away = (x: 300.0, y: 90.0, wide: 48.0, high: 17.0)
    XCTAssertEqual(ArcSums.seen(one, sun: (100, 20), tag: away), 0)
    XCTAssertEqual(ArcSums.seen(one, sun: (150, 20), tag: away), 1)
    XCTAssertEqual(ArcSums.seen(one, sun: (150, 20), tag: (120, 24, 48, 17)), 0)
  }

  func testWhatIsNext() {
    XCTAssertEqual(ArcSums.next([19.5, 7, 13], at: 8), 2)
    XCTAssertEqual(ArcSums.next([19.5, 7, 13], at: 13), 2, "at its own time it’s still that")
    XCTAssertEqual(ArcSums.next([19.5, 7, 13], at: 13.1), 0)
    XCTAssertNil(ArcSums.next([19.5, 7, 13], at: 23))
    XCTAssertNil(ArcSums.next([], at: 8))
  }

  func testTheWheelRestsAtWhatIsNext() {
    let day = ArcSums.wheel([7, 13, 19], now: 10, after: true)
    XCTAssertEqual(day.hours, [7, 10, 19, 22])
    XCTAssertEqual(day.rest, 1)
    let over = ArcSums.wheel([7, 13], now: 21, after: true)
    XCTAssertEqual(over.hours, [7, 13, 21])
    XCTAssertEqual(over.rest, 2)
    XCTAssertEqual(ArcSums.wheel([7, 13], now: nil, after: false).hours, [7, 13], "any other day has no now")
    XCTAssertEqual(ArcSums.wheel([], now: 10, after: false).hours, [])
    XCTAssertEqual(ArcSums.wheel([2, 23.99], now: nil, after: true).hours, [5, 24 - 1.0 / 12, 24 - 1.0 / 12])
  }

  func testTheWheelAndTheSunGoTogether() throws {
    let hours = [7.0, 10, 19, 22]
    for turned in stride(from: 0.0, through: 3, by: 0.25) {
      let hour = try XCTUnwrap(ArcSums.hour(turned: turned, hours))
      XCTAssertEqual(ArcSums.turned(hour, hours), turned, accuracy: 1e-9)
    }
    XCTAssertEqual(ArcSums.hour(turned: 1.5, hours), 14.5)
    XCTAssertEqual(ArcSums.hour(turned: 9, hours), 22)
    XCTAssertEqual(ArcSums.turned(5, hours), 0)
    XCTAssertEqual(ArcSums.turned(23.5, hours), 3)
    XCTAssertEqual(ArcSums.turned(13, [13, 13, 13]), 2, "two at once")
    XCTAssertEqual(ArcSums.turned(9, []), 0)
    XCTAssertNil(ArcSums.hour(turned: 0, []))
  }

  func testADaysOwnSky() {
    func sky(_ cloud: Double, rain: Double = 0, snow: Double = 0) -> [Sky] { [Sky(at: 13, cloud: cloud, rain: rain, snow: snow, see: 30, wind: 0, temp: 9)] }
    let clear = ArcSums.colour(13, sky(0), up: 7, down: 18), wet = ArcSums.colour(13, sky(1, rain: 2), up: 7, down: 18), white = ArcSums.colour(13, sky(1, snow: 2), up: 7, down: 18), night = ArcSums.colour(23, sky(0), up: 7, down: 18), gold = ArcSums.colour(18, sky(0), up: 7, down: 18)
    XCTAssertGreaterThan(clear.2, clear.0 + 0.3)
    XCTAssertLessThan(wet.0 + wet.1 + wet.2, clear.0 + clear.1 + clear.2)
    XCTAssertGreaterThan(white.0, 0.8)
    XCTAssertLessThan(night.0, 0.25)
    XCTAssertGreaterThan(gold.0, gold.2)
  }

  func testHowWarm() {
    let hours = [10.0, 11, 12].map { Sky(at: $0, cloud: 0, rain: 0, snow: 0, see: 30, wind: 0, temp: $0 - 11) }
    XCTAssertEqual(ArcSums.isCelsius([(9, "4°"), (10, "−1°")], hours), true)
    XCTAssertEqual(ArcSums.isCelsius([(12, "34°")], hours), false)
    XCTAssertNil(ArcSums.isCelsius([], hours))
    XCTAssertEqual(ArcSums.warmth(10, hours, celsius: true), "−1°")
    XCTAssertEqual(ArcSums.warmth(12.5, hours, celsius: false), "34°")
    XCTAssertNil(ArcSums.warmth(9, hours, celsius: true))
    XCTAssertNil(ArcSums.warmth(14, hours, celsius: true))
  }

  func testSunOrMoon() {
    XCTAssertFalse(ArcSums.isMoon(13, up: 7.5, down: 18.1))
    XCTAssertTrue(ArcSums.isMoon(6, up: 7.5, down: 18.1))
    XCTAssertTrue(ArcSums.isMoon(22, up: 7.5, down: 18.1))
    XCTAssertFalse(ArcSums.isMoon(0.2, up: 3.5, down: 0.5), "it sets after midnight")
    XCTAssertTrue(ArcSums.isMoon(2, up: 3.5, down: 0.5))
    XCTAssertTrue(ArcSums.isMoon(23, up: nil, down: nil))
  }

  func testADayInWords() {
    XCTAssertEqual(SkyWord.day("Dentist", glyph: "rain", high: "9°", low: "3°"), "Dentist, Rain, High 9°, low 3°")
    XCTAssertEqual(SkyWord.day("", glyph: "sun", high: "9°", low: nil), "Sunny, High 9°")
    XCTAssertEqual(SkyWord.day("Nothing yet", glyph: nil, high: nil, low: "3°"), "Nothing yet, Low 3°")
    XCTAssertEqual(SkyWord.day("Nothing yet", glyph: "tornado", high: nil, low: nil), "Nothing yet", "never the name of one it doesn’t know")
  }
}
