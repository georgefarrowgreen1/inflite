import XCTest

final class SiriTests: XCTestCase {
  private func at(_ s: String) -> Date { Date(inflite: s)! }
  private func line(_ id: String, _ type: String, _ slot: String, _ title: String, _ from: String? = nil, _ until: String? = nil, sport: String? = nil) -> DayAnswer.Line {
    var it = DayAnswer.Line(id: id, item: id, type: type, slot: slot, at: from.map(at), until: until.map(at), title: title)
    it.session = sport.map { DayAnswer.Session(sport: $0) }
    return it
  }
  private func kept(_ days: [(String, [DayAnswer.Line])]) -> Kept<DayAnswer> {
    Kept(value: DayAnswer(days: days.map { DayAnswer.Day(date: $0.0, zone: "Europe/London", moments: $0.1) }), at: at("2026-12-21T08:00:00Z"), account: "acc_ada")
  }

  func testWhatsLeftOfTheDay() {
    let day = kept([
      ("2026-12-21", [
        line("a", "event", "timed", "Swim", "2026-12-21T09:00:00Z", "2026-12-21T10:00:00Z"), line("b", "event", "timed", "Dentist", "2026-12-21T14:30:00Z", "2026-12-21T15:00:00Z"),
        line("c", "task", "to-do", "Buy bread"), line("d", "money", "all-day", "Rent"), line("e", "message", "timed", "A letter", "2026-12-21T16:00:00Z"),
      ]),
      ("2026-12-22", [line("f", "event", "all-day", "Tom’s birthday")]),
    ])
    XCTAssertEqual(SiriWords.today(day, at: at("2026-12-21T09:30:00Z")), "Three things left today. Swim at 9:00, Dentist at 14:30 and Buy bread to do.")
    XCTAssertEqual(SiriWords.today(day, at: at("2026-12-21T15:30:00Z")), "One thing left today. Buy bread to do.")
    XCTAssertEqual(SiriWords.today(day, at: at("2026-12-23T09:00:00Z")), SiriWords.nothing, "a day that isn’t known is never said to be free")
  }

  func testAnEmptyDaySaysWhatsNext() {
    XCTAssertEqual(SiriWords.today(kept([("2026-12-21", []), ("2026-12-22", [line("f", "event", "timed", "Dentist", "2026-12-22T09:15:00Z")])]), at: at("2026-12-21T20:00:00Z")), "Nothing else today. Next is Dentist, tomorrow at 9:15.")
    XCTAssertEqual(SiriWords.today(kept([("2026-12-21", [])]), at: at("2026-12-21T20:00:00Z")), "Nothing else today.")
  }

  func testALongDayIsCutShort() {
    let many = (0..<7).map { line("t\($0)", "task", "to-do", "Job \($0)") }
    XCTAssertEqual(SiriWords.today(kept([("2026-12-21", many)]), at: at("2026-12-21T09:00:00Z")), "Seven things left today. Job 0 to do, Job 1 to do, Job 2 to do, Job 3 to do and three more.")
  }

  func testTheNextRide() {
    let week = kept([
      ("2026-12-21", [line("a", "activity", "timed", "Easy run", "2026-12-21T09:00:00Z", sport: "run"), line("b", "activity", "timed", "Short ride", "2026-12-21T10:00:00Z", "2026-12-21T11:00:00Z", sport: "ride")]),
      ("2026-12-22", []), ("2026-12-24", [line("c", "event", "timed", "Ride with Tom", "2026-12-24T08:30:00Z", "2026-12-24T11:00:00Z")]),
    ])
    XCTAssertEqual(SiriWords.ride(week, at: at("2026-12-21T08:00:00Z")), "Your next ride is Short ride, today at 10:00.")
    XCTAssertEqual(SiriWords.ride(week, at: at("2026-12-21T12:00:00Z")), "Your next ride is Ride with Tom, on Thursday at 8:30.")
    XCTAssertEqual(SiriWords.ride(week, at: at("2026-12-24T12:00:00Z")), "No rides planned this week.")
    XCTAssertFalse(SiriWords.isRide(line("d", "event", "timed", "Bridesmaids’ lunch")))
  }

  func testWhatCanBeFoundIsOnlyInFlitesOwn() {
    let good: [String: Any] = ["path": "/note/itm_1", "kind": "note", "title": "Soup"]
    XCTAssertEqual(FindGiven.read([good])?.first, FindGiven(path: "/note/itm_1", kind: .note, title: "Soup", says: nil))
    XCTAssertEqual(FindGiven.read([Any]()), [])
    for (name, value) in [("path", "//other.example/"), ("path", "/v2/me"), ("path", "https://other.example/"), ("title", ""), ("title", String(repeating: "a", count: 201)), ("says", String(repeating: "a", count: 201)), ("kind", "bill")] {
      XCTAssertNil(FindGiven.read([good.merging([name: value]) { $1 }]), "\(name): \(value.prefix(30))")
    }
    XCTAssertNil(FindGiven.read(good))
    XCTAssertNil(FindGiven.read(Array(repeating: good, count: FindGiven.most + 1)))
  }
}
