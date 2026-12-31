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

  // MARK: Sessions for the Watch

  private func part(_ kind: WatchGiven.Step.Kind, _ name: String, secs: Double? = nil, metres: Double? = nil, watts: [Double]? = nil, speed: [Double]? = nil) -> WatchGiven.Step {
    WatchGiven.Step(kind: kind, name: name, secs: secs, metres: metres, watts: watts, speed: speed)
  }
  private func again(_ times: Int, _ steps: [WatchGiven.Step]) -> WatchGiven.Step { WatchGiven.Step(repeat: times, steps: steps) }
  private func session(_ steps: [WatchGiven.Step], id: String = "itm_s", title: String = "Four hard ones", starts: Date? = nil, day: String? = "2026-12-22", sport: WatchGiven.Sport = .ride) -> WatchGiven {
    WatchGiven(id: id, starts: starts, day: day, title: title, sport: sport, steps: steps)
  }

  func testASessionIsMadeAsTheWatchHasThem() {
    let warm = part(.warmup, "Warm up, 100 to 140 W", secs: 600, watts: [100, 140]), hard = part(.work, "4 min, 250 W", secs: 240, watts: [245, 255]), easy = part(.rest, "3 min easy", secs: 180)
    let made = WatchMade(session([warm, again(4, [hard, easy]), part(.steady, "2 km, 5:00", metres: 2000, speed: [3.2, 3.4]), part(.free, "Home"), part(.cooldown, "Cool down", secs: 300)]))
    XCTAssertEqual(made.warmup, WatchMade.Part(isWork: true, goal: .secs(600), target: .watts(100...140), name: "Warm up, 100 to 140 W"))
    XCTAssertEqual(made.cooldown?.goal, .secs(300))
    XCTAssertNil(made.cooldown?.target)
    XCTAssertEqual(made.blocks.map(\.times), [4, 1])
    XCTAssertEqual(made.blocks[0].parts.map(\.isWork), [true, false])
    XCTAssertEqual(made.blocks[0].parts.map(\.name), ["4 min, 250 W", "3 min easy"], "what it asks is always in its name")
    XCTAssertEqual(made.blocks[1].parts.map(\.goal), [.metres(2000), .open])
    XCTAssertEqual(made.blocks[1].parts[0].target, .speed(3.2...3.4))
  }

  func testOnlyTheFirstIsAWarmUpAndTheLastACoolDown() {
    // (the Watch has room for one of each, and nothing’s ever left out)
    let two = WatchMade(session([part(.warmup, "Easy", secs: 60), part(.warmup, "Less easy", secs: 60), part(.work, "Hard", secs: 60), part(.cooldown, "Easing", secs: 60), part(.cooldown, "Easy", secs: 60)]))
    XCTAssertEqual([two.warmup?.name, two.cooldown?.name], ["Easy", "Easy"])
    XCTAssertEqual(two.blocks.flatMap(\.parts).map(\.name), ["Less easy", "Hard", "Easing"])
    // (one with nothing between them would be a workout of nothing)
    let bare = WatchMade(session([part(.warmup, "Up", secs: 60), part(.cooldown, "Down", secs: 60)]))
    XCTAssertNil(bare.warmup)
    XCTAssertNil(bare.cooldown)
    XCTAssertEqual(bare.blocks.flatMap(\.parts).map(\.isWork), [true, false])
  }

  func testAnIdChangesOnlyWithTheSession() {
    let steps = [part(.work, "4 min, 250 W", secs: 240, watts: [245, 255])], one = session(steps)
    XCTAssertEqual(one.mark, session(steps).mark)
    XCTAssertEqual(one.mark, session(steps, day: "2026-12-23").mark, "one that’s moved is the same one")
    XCTAssertNotEqual(one.mark, session(steps, id: "itm_t").mark)
    XCTAssertNotEqual(one.mark, session(steps, title: "Four easy ones").mark)
    XCTAssertNotEqual(one.mark, session([part(.work, "4 min, 255 W", secs: 240, watts: [250, 260])]).mark)
  }

  func testWhenItsPutThere() {
    var london = Calendar(identifier: .gregorian)
    london.timeZone = TimeZone(identifier: "Europe/London")!
    let steps = [part(.free, "Home")]
    XCTAssertEqual(session(steps, starts: Date(inflite: "2026-07-22T08:05:00Z"), day: nil).at(in: london), WatchTime(year: 2026, month: 7, day: 22, hour: 9, minute: 5))
    XCTAssertEqual(session(steps).at(in: london), WatchTime(year: 2026, month: 12, day: 22, hour: 12, minute: 0), "they haven’t said, so it’s the middle of the day")
  }

  func testOnlyWhatsChangedIsTouched() {
    let steps = [part(.free, "Home")], noon = WatchTime(year: 2026, month: 12, day: 22, hour: 12, minute: 0), next = WatchTime(year: 2026, month: 12, day: 23, hour: 12, minute: 0)
    let same = session(steps, id: "itm_a").mark, moved = session(steps, id: "itm_b").mark, old = session(steps, id: "itm_c").mark, new = session(steps, id: "itm_d").mark
    let change = WatchChange(had: [WatchSpot(id: same, at: noon), WatchSpot(id: moved, at: noon), WatchSpot(id: old, at: noon)], wants: [WatchSpot(id: same, at: noon), WatchSpot(id: moved, at: next), WatchSpot(id: new, at: next)])
    XCTAssertEqual(change.goes, [1, 2])
    XCTAssertEqual(change.comes, [1, 2])
    let none = WatchChange(had: [WatchSpot(id: same, at: noon)], wants: [])
    XCTAssertEqual(none.goes, [0])
  }
}
