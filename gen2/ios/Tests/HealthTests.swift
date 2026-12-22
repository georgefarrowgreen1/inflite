import XCTest

final class HealthTests: XCTestCase {
  private let calendar: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: "Europe/London")!
    return calendar
  }()

  private func at(_ day: Int, _ hour: Int, _ minute: Int = 0) -> Date {
    calendar.date(from: DateComponents(year: 2026, month: 12, day: day, hour: hour, minute: minute))!
  }
  private func part(_ from: Date, _ to: Date) -> DateInterval { DateInterval(start: from, end: to) }
  private func ride(_ day: Int, name: String = "Outdoor Cycling") -> HealthFound.Session {
    HealthFound.Session(at: at(day, 8), workout: HealthWorkout(name: name, start: HealthDays.instant(at(day, 8)), end: HealthDays.instant(at(day, 9, 30)), distance: HealthWorkout.Distance(qty: 41200, units: "m"), heart: 138))
  }

  func testSleepNoticedTwiceIsCountedOnce() {
    XCTAssertEqual(HealthDays.asleep([part(at(20, 23), at(21, 3)), part(at(21, 1), at(21, 6)), part(at(21, 2), at(21, 2, 30))]), 7 * 3600)
    XCTAssertEqual(HealthDays.asleep([part(at(21, 2), at(21, 3)), part(at(20, 23), at(21, 1))]), 3 * 3600)
    XCTAssertEqual(HealthDays.asleep([]), 0)
  }

  func testANightBelongsToTheDayItEndsOn() {
    XCTAssertEqual(HealthDays.night(endingAt: at(21, 7), calendar: calendar), "2026-12-21")
    XCTAssertEqual(HealthDays.night(endingAt: at(21, 12), calendar: calendar), "2026-12-21")
    XCTAssertEqual(HealthDays.night(endingAt: at(21, 12, 1), calendar: calendar), "2026-12-22")
    XCTAssertEqual(HealthDays.night(endingAt: at(31, 23), calendar: calendar), "2027-01-01")
  }

  func testANightWithSomeoneAwakeInItIsStillOneNight() {
    // (home from a night shift: it ends after noon, and isn't cut in two there)
    let parts = [part(at(21, 8), at(21, 11, 40)), part(at(21, 12, 10), at(21, 15))]
    XCTAssertEqual(HealthDays.nights(parts, calendar: calendar), ["2026-12-22": 6.5 * 3600])
    // (two sleeps, far apart)
    XCTAssertEqual(HealthDays.nights([part(at(20, 23), at(21, 6)), part(at(21, 14), at(21, 15))], calendar: calendar), ["2026-12-21": 7.0 * 3600, "2026-12-22": 3600.0])
  }

  func testADayIsWrittenAsTheConnectionReadsIt() throws {
    var found = HealthFound()
    found.asleep = [part(at(20, 23), at(21, 6, 12))]
    found.resting = [.init(at: at(21, 0), value: 52)]
    found.variability = [.init(at: at(21, 3), value: 60.4), .init(at: at(21, 5), value: 61.4), .init(at: at(21, 13), value: 20)]
    found.workouts = [ride(21)]
    let days = HealthDays.days(found, from: at(21, 0), to: at(21, 18), calendar: calendar)
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys]
    XCTAssertEqual(
      String(decoding: try encoder.encode(days), as: UTF8.self),
      #"[{"day":"2026-12-21","hrv":61,"rhr":52,"sleep":"25920 s","workouts":[{"distance":{"qty":41200,"units":"m"},"end":"2026-12-21T09:30:00Z","heart":138,"name":"Outdoor Cycling","start":"2026-12-21T08:00:00Z"}]}]"#)
  }

  func testDaysWithNothingInThemArentSent() {
    var found = HealthFound()
    found.workouts = [ride(19), ride(12)]
    // (a few minutes' sleep and a reading no one could have are nothing)
    found.asleep = [part(at(20, 3), at(20, 3, 5))]
    found.resting = [.init(at: at(20, 9), value: 0)]
    XCTAssertEqual(HealthDays.days(found, from: at(18, 0), to: at(21, 18), calendar: calendar).map(\.day), ["2026-12-19"])
  }

  func testOnlyWhatsNewIsSent() {
    var found = HealthFound()
    found.resting = [.init(at: at(20, 9), value: 50), .init(at: at(21, 9), value: 51)]
    let days = HealthDays.days(found, from: at(19, 0), to: at(21, 18), calendar: calendar)
    var sent = HealthSent()
    XCTAssertEqual(sent.new(days, key: "ifk_one").count, 2)
    for day in days { sent.keep(day, key: "ifk_one") }
    XCTAssertEqual(sent.new(days, key: "ifk_one"), [])
    // (a new connection has had nothing)
    XCTAssertEqual(sent.new(days, key: "ifk_two").count, 2)
    found.workouts = [ride(20)]
    XCTAssertEqual(sent.new(HealthDays.days(found, from: at(19, 0), to: at(21, 18), calendar: calendar), key: "ifk_one").map(\.day), ["2026-12-20"])
    sent.forget(before: "2026-12-21")
    XCTAssertEqual(Array(sent.marks.keys), ["2026-12-21"])
  }

  func testHowFarBackItLooks() {
    var sent = HealthSent()
    XCTAssertEqual(sent.span(now: at(21, 9), calendar: calendar), 30)
    sent.through = at(21, 1)
    XCTAssertEqual(sent.span(now: at(21, 9), calendar: calendar), 3)
    sent.through = at(16, 23)
    XCTAssertEqual(sent.span(now: at(21, 9), calendar: calendar), 8)
    sent.through = calendar.date(byAdding: .year, value: -1, to: at(21, 9))
    XCTAssertEqual(sent.span(now: at(21, 9), calendar: calendar), 30)
  }

  func testNamesAndTimes() {
    XCTAssertEqual(HealthDays.name("Cycling", indoor: true), "Indoor Cycling")
    XCTAssertEqual(HealthDays.name("Running", indoor: false), "Outdoor Running")
    XCTAssertEqual(HealthDays.name("HIIT", indoor: nil), "HIIT")
    // (always the same, however finely it was timed)
    XCTAssertEqual(HealthDays.instant(at(21, 8).addingTimeInterval(0.9)), "2026-12-21T08:00:00Z")
  }

  func testTheNightTheClocksChangeIsAsLongAsItWas() {
    // (29 March 2026: 23:00 to 07:00 is seven hours)
    let start = calendar.date(from: DateComponents(year: 2026, month: 3, day: 28, hour: 23))!, end = calendar.date(from: DateComponents(year: 2026, month: 3, day: 29, hour: 7))!
    XCTAssertEqual(HealthDays.nights([part(start, end)], calendar: calendar), ["2026-03-29": 7.0 * 3600])
  }
}
