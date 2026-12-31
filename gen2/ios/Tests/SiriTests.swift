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

  /// What’s been ticked on a widget since InFlite was asked isn’t read out as still to do, and what’s late is still to do and no longer at a time.
  func testItKnowsWhatsBeenDone() {
    let day = kept([("2026-12-21", [line("a", "task", "timed", "Ring the bank", "2026-12-21T14:00:00Z"), line("b", "task", "to-do", "Buy bread"), line("c@2026-12-21#1", "event", "timed", "Dinner?", "2026-12-21T19:00:00Z")])]), now = at("2026-12-21T15:00:00Z")
    XCTAssertEqual(SiriWords.today(day, at: now), "Two things left today. Ring the bank to do and Buy bread to do.")
    XCTAssertEqual(SiriWords.today(WidgetWords.ticked(day, [Ticked(item: "b", done: true, at: at("2026-12-21T14:30:00Z"), went: true)]), at: now), "One thing left today. Ring the bank to do.")
  }

  /// One that InFlite never answered for goes under the same key when it’s said again, so there’s only the one.
  func testSayingItAgainAddsItOnce() {
    let now = at("2026-12-21T09:00:00Z"), mark = { (s: String) in String(s.reversed()) }
    func key(_ title: String, _ who: String, _ last: SiriTry?, _ after: TimeInterval) -> String { SiriTry.key(title, for: who, after: last, now: now.addingTimeInterval(after), mark: mark) }
    let first = key("Buy bread", "acc_ada", nil, 0), last = SiriTry(account: "acc_ada", key: first, mark: mark(first + "Buy bread"), at: now)
    XCTAssertTrue(first.hasPrefix("siri-"))
    XCTAssertEqual(key("Buy bread", "acc_ada", last, 60), first)
    for (title, who, after) in [("Buy milk", "acc_ada", 60), ("Buy bread", "acc_tom", 60), ("Buy bread", "acc_ada", 601), ("Buy bread", "acc_ada", -5)] as [(String, String, TimeInterval)] { XCTAssertNotEqual(key(title, who, last, after), first, "\(title), \(who), \(after)") }
  }

  /// It’s kept with what the widgets have: for whoever’s here, for ten minutes, and gone as they sign out.
  func testWhatWasTriedGoesWithThem() {
    let shelf = Shelf(folder: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)), vault = MemoryVault(), now = at("2026-12-21T09:00:00Z")
    defer { shelf.clear() }
    let tried = SiriTry(account: "acc_ada", key: "siri-1", mark: "m", at: now)
    tried.keep(on: shelf, vault: vault)
    XCTAssertNil(SiriTry.last(on: shelf, now: now), "nobody’s here")
    vault.keep(Pass(account: "acc_ada", id: "tok_1", token: "if2_ada", expires: now.addingTimeInterval(86_400)))
    tried.keep(on: shelf, vault: vault)
    XCTAssertEqual(SiriTry.last(on: shelf, now: now.addingTimeInterval(60)), tried)
    XCTAssertNil(SiriTry.last(on: shelf, now: now.addingTimeInterval(600)))
    XCTAssertNil(SiriTry.last(on: shelf, now: now), "it went once it was of no more use")
    tried.keep(on: shelf, vault: vault)
    Here.signOut(vault: vault, shelf: shelf)
    XCTAssertNil(SiriTry.last(on: shelf, now: now))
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

  func testARideIsPausedAndCarriedOnWith() {
    XCTAssertEqual(RideSaid(.paused, isCut: false, hears: true).rawValue, "Paused.")
    XCTAssertEqual(RideSaid(.on, isCut: false, hears: true).rawValue, "Going again.")
    XCTAssertEqual(RideSaid(nil, isCut: false, hears: false).rawValue, "There’s no ride on.")
    XCTAssertEqual(RideSaid(.finished, isCut: false, hears: false), .nothing)
    // (nothing can be done about these from a locked phone)
    XCTAssertEqual(RideSaid(.paused, isCut: true, hears: false).rawValue, "Open InFlite to carry on.")
    XCTAssertEqual(RideSaid(.paused, isCut: true, hears: true), .open, "it’s being listened for, and hasn’t carried on yet")
    XCTAssertEqual(RideSaid(.paused, isCut: false, hears: false), .open, "paused for hours")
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
