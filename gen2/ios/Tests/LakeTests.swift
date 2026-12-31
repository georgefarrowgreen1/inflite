import XCTest

/// What the widgets say from hour to hour, and what a tick does to it.
final class LakeTests: XCTestCase {
  private func at(_ text: String) -> Date { Date(inflite: text)! }
  private let london = TimeZone(identifier: "Europe/London")!

  // A Monday and the days after it, as GET /v2/day gives them, with more in it than a widget reads.
  private let dayText = #"""
    {"now":"2026-12-21T08:00:00Z","missing":[],"days":[
      {"date":"2026-12-21","zone":"Europe/London","weather":null,"moments":[
        {"id":"itm_vet","item":"itm_vet","type":"task","slot":"to-do","title":"Call the vet","due":"2026-12-19","actions":[{"kind":"done","label":"Done","route":"items.change","params":{"id":"itm_vet"},"body":{"version":4,"data":{"done":"now"}}}],"past":false},
        {"id":"itm_card","item":"itm_card","type":"task","slot":"to-do","title":"Post Priya’s card","due":"2026-12-21","actions":[{"kind":"done","label":"Done","route":"items.change","params":{"id":"itm_card"},"body":{"version":2,"data":{"done":"now"}}}],"past":false},
        {"id":"itm_call","item":"itm_call","type":"event","slot":"timed","at":"2026-12-21T09:00:00Z","until":"2026-12-21T09:30:00Z","title":"Call with Priya","with":[{"id":"per_1","name":"Priya"}],"actions":[],"past":false},
        {"id":"mny_1","type":"money","slot":"timed","at":"2026-12-21T10:00:00Z","title":"Rent £900","actions":[],"past":false},
        {"id":"itm_ride","item":"itm_ride","type":"event","slot":"timed","at":"2026-12-21T14:00:00Z","until":"2026-12-21T17:00:00Z","title":"Ride with Tom","leave":"2026-12-21T13:50:00Z","where":"Keswick","session":{"sport":"ride"},"actions":[],"past":false},
        {"id":"itm_eat","item":"itm_eat","type":"event","slot":"timed","at":"2026-12-21T19:00:00Z","until":"2026-12-21T21:00:00Z","title":"Dinner with Amir","actions":[],"past":false}]},
      {"date":"2026-12-22","zone":"Europe/London","weather":null,"moments":[
        {"id":"itm_swim","item":"itm_swim","type":"event","slot":"timed","at":"2026-12-22T07:00:00Z","title":"Swim","session":{"sport":"swim"},"actions":[],"past":false}]},
      {"date":"2026-12-25","zone":"Europe/London","weather":null,"moments":[
        {"id":"itm_book","item":"itm_book","type":"task","slot":"to-do","title":"Take the books back","due":"2026-12-25","actions":[],"past":false}]}]}
    """#
  private func hours(_ skies: [String], from: String) -> String {
    let first = at(from)
    return skies.enumerated().map { i, sky in
      #"{"time":"","at":"\#(first.addingTimeInterval(Double(i) * 3600).inflite)","temp":7,"mm":\#(["rain", "snow", "storm"].contains(sky) ? Double(i % 3 + 1) : 0),"sky":"\#(sky)","label":"\#(sky)"}"#
    }.joined(separator: ",")
  }
  private func weather(_ skies: [String], from: String = "2026-12-21T08:00:00Z") throws -> Kept<WeatherAnswer> {
    let text = #"{"place":"Keswick","zone":"Europe/London","say":"","now":{"temp":7,"sky":"part","label":"Bright"},"hours":[\#(hours(skies, from: from))],"days":[{"date":"2026-12-21","high":9,"low":3,"sky":"part","sunrise":"2026-12-21T08:25:00Z","sunset":"2026-12-21T15:45:00Z"}],"updated":"\#(from)"}"#
    return Kept(value: try JSONDecoder.inflite.decode(WeatherAnswer.self, from: Data(text.utf8)), at: at(from), account: "acc_ada")
  }
  private func day() throws -> Kept<DayAnswer> { Kept(value: try JSONDecoder.inflite.decode(DayAnswer.self, from: Data(dayText.utf8)), at: at("2026-12-21T08:00:00Z"), account: "acc_ada") }
  private func face(_ time: String, _ sky: Kept<WeatherAnswer>? = nil) throws -> DayFace { try XCTUnwrap(WidgetWords.face(try day(), sky, at: at(time))) }

  // MARK: The day

  func testItSaysWhatsNextAndWhatsWorthKnowing() throws {
    let call = try face("2026-12-21T08:00:00Z")
    XCTAssertEqual([call.title, call.long, call.under, call.small, call.time], ["Call with Priya", "Call with Priya at nine", "Soon", "09:00", "09:00"])
    let ride = try face("2026-12-21T12:00:00Z")
    XCTAssertEqual([ride.title, ride.long, ride.under, ride.small], ["Ride with Tom", "Ride with Tom at two", "Leave at ten to", "14:00 at Keswick"])
    XCTAssertEqual(ride.symbol, "bicycle")
    XCTAssertEqual(ride.path, "/item/itm_ride")
    XCTAssertEqual(try face("2026-12-21T14:30:00Z").under, "Until 17:00")
    XCTAssertEqual(try face("2026-12-21T17:30:00Z").under, "Free until then")
    // (a coat when it’ll be wet then, and nothing about the weather otherwise)
    XCTAssertEqual(try face("2026-12-21T17:30:00Z", try weather(["cloud", "cloud", "rain", "rain"], from: "2026-12-21T17:00:00Z")).under, "Take a coat")
  }

  func testInTheEveningTomorrowComesFirst() throws {
    let night = try face("2026-12-21T21:30:00Z")
    XCTAssertEqual([night.title, night.under, night.small, night.time], ["Swim tomorrow", "2 still to do today", "Tomorrow, 07:00", "07:00"])
    XCTAssertTrue(night.isNight)
    XCTAssertEqual(night.sun, 0.83)
    XCTAssertEqual(try face("2026-12-22T12:00:00Z").title, "Nothing else today")
  }

  func testMoneyIsNeverThere() throws {
    for hour in 8..<24 {
      let lake = LakeHeld(account: "acc_ada", day: try day()).at(at(String(format: "2026-12-21T%02d:00:00Z", hour)))
      XCTAssertFalse("\(lake)".contains("Rent"), "at \(hour)")
      XCTAssertFalse("\(lake)".contains("£"))
    }
  }

  func testTheDaysArc() throws {
    XCTAssertEqual(WidgetWords.along(at("2026-12-21T06:00:00Z"), london), 0)
    XCTAssertEqual(WidgetWords.along(at("2026-12-21T14:00:00Z"), london), 0.5)
    XCTAssertEqual(WidgetWords.along(at("2026-12-21T23:00:00Z"), london), 1)
    XCTAssertEqual(try face("2026-12-21T12:00:00Z").beads.map(\.symbol), ["phone", "bicycle", "fork.knife"])
  }

  func testWhenToSetOff() {
    XCTAssertEqual(WidgetWords.leave(at("2026-12-21T13:50:00Z"), for: at("2026-12-21T14:00:00Z"), london), "Leave at ten to")
    XCTAssertEqual(WidgetWords.leave(at("2026-12-21T13:45:00Z"), for: at("2026-12-21T14:00:00Z"), london), "Leave at quarter to")
    XCTAssertEqual(WidgetWords.leave(at("2026-12-21T12:50:00Z"), for: at("2026-12-21T14:00:00Z"), london), "Leave at 12:50")
    XCTAssertEqual(WidgetWords.leave(at("2026-12-21T13:50:00Z"), for: at("2026-12-21T14:10:00Z"), london), "Leave at 13:50")
  }

  // MARK: To-dos

  func testWhatsToBeDoneAndWhen() throws {
    let todos = WidgetWords.todos(try day(), [], at: at("2026-12-21T12:00:00Z"))
    XCTAssertEqual(todos.map(\.title), ["Call the vet", "Post Priya’s card", "Take the books back"])
    XCTAssertEqual(todos.map(\.when), ["Late", "Today", "Friday"])
    XCTAssertEqual(todos.map(\.tick), [Ticking(item: "itm_vet", version: 4), Ticking(item: "itm_card", version: 2), nil])
    XCTAssertEqual(WidgetWords.todos(try day(), [], at: at("2026-12-21T19:00:00Z"))[1].when, "Tonight")
    XCTAssertEqual(WidgetWords.left(try day(), at: at("2026-12-21T12:00:00Z")), 2)
  }

  func testATickIsShownAtOnceThenGoes() throws {
    let when = at("2026-12-21T12:00:00Z"), tick = Ticked(item: "itm_card", done: true, at: when, went: true)
    var held = LakeHeld(account: "acc_ada", day: try day(), ticks: [tick])
    XCTAssertEqual(held.at(when).todos.first.map { [$0.title, $0.when] }, ["Post Priya’s card", "Done"])
    XCTAssertTrue(try XCTUnwrap(held.at(when).todos.first).done)
    XCTAssertEqual(held.at(when).left, 1)
    XCTAssertTrue(held.turns(after: when).contains(at("2026-12-21T12:15:00Z")))
    XCTAssertEqual(held.at(at("2026-12-21T12:15:00Z")).todos.map(\.title), ["Call the vet", "Take the books back"])
    // Pressed again, it’s as it was.
    held.ticks.append(Ticked(item: "itm_card", done: false, at: when.addingTimeInterval(5), went: true))
    XCTAssertEqual(held.at(when.addingTimeInterval(5)).todos[1], WidgetWords.todos(try day(), [], at: when)[1])
    // What InFlite didn’t take isn’t ticked, and says so for a minute.
    held.ticks = [Ticked(item: "itm_card", done: true, at: when, went: false)]
    XCTAssertEqual(held.at(when).todos[1].when, "Didn’t go")
    XCTAssertFalse(held.at(when).todos[1].done)
    XCTAssertEqual(held.at(when.addingTimeInterval(60)).todos[1].when, "Today")
  }

  /// A made-up day of just these.
  private func only(_ lines: [DayAnswer.Line], _ next: [DayAnswer.Line] = []) -> Kept<DayAnswer> {
    let days = [DayAnswer.Day(date: "2026-12-21", zone: "Europe/London", moments: lines), DayAnswer.Day(date: "2026-12-22", zone: "Europe/London", moments: next)]
    return Kept(value: DayAnswer(days: days), at: at("2026-12-21T08:00:00Z"), account: "acc_ada")
  }
  private func line(_ id: String, _ type: String, _ slot: String, _ title: String, _ when: String? = nil) -> DayAnswer.Line {
    let item = id.components(separatedBy: CharacterSet(charactersIn: "@#")).first ?? id
    return DayAnswer.Line(id: id, item: id.hasPrefix("pln_") ? nil : item, type: type, slot: slot, at: when.map(at), until: nil, title: title, past: false)
  }

  func testTickingTodaysLeavesTomorrows() {
    let day = only([line("itm_pill", "task", "to-do", "Pill")], [line("itm_pill@2026-12-22", "task", "to-do", "Pill")]), when = at("2026-12-21T12:00:00Z")
    let held = LakeHeld(account: "acc_ada", day: day, ticks: [Ticked(item: "itm_pill", done: true, at: when, went: true)])
    XCTAssertEqual(held.at(when).todos.map(\.when), ["Done"])
    XCTAssertEqual(held.at(when.addingTimeInterval(16 * 60)).todos.map(\.when), ["Tomorrow"])
    XCTAssertEqual(held.at(when).left, 0)
  }

  /// It’s still to be done, though its time has gone, and it doesn’t hide what’s to come.
  func testATodoStaysOnceItsTimeHasGone() throws {
    let call = line("itm_bank", "task", "timed", "Ring the bank", "2026-12-21T14:00:00Z"), dinner = line("itm_eat", "event", "timed", "Dinner", "2026-12-21T17:00:00Z")
    func face(_ lines: [DayAnswer.Line], _ time: String) throws -> DayFace { try XCTUnwrap(WidgetWords.face(only(lines), nil, at: at(time))) }
    let before = try face([call], "2026-12-21T13:59:00Z"), after = try face([call], "2026-12-21T14:00:00Z")
    XCTAssertEqual([before.title, before.time], ["Ring the bank", "14:00"])
    XCTAssertEqual([after.title, after.under, after.small], ["Ring the bank", "Was for 14:00", "Was for 14:00"])
    XCTAssertNil(after.time)
    XCTAssertEqual(try face([call, dinner], "2026-12-21T14:00:00Z").rows.map(\.title), ["Dinner", "Ring the bank"])
    XCTAssertEqual(try face([call, dinner], "2026-12-21T14:00:00Z").rows.map(\.time), ["17:00", "14:00"])
    XCTAssertTrue(LakeHeld(account: "acc_ada", day: only([call])).turns(after: at("2026-12-21T13:00:00Z")).contains(at("2026-12-21T14:00:00Z")))
  }

  /// A time that’s being voted on isn’t a plan, nor is what’s only been suggested. A part of a trip is, though it’s named the same way.
  func testOnlyWhatsPlannedIsNext() throws {
    let votes = ["2026-12-21T12:00:00Z", "2026-12-21T17:00:00Z", "2026-12-21T19:00:00Z"].enumerated().map { line("itm_eat@2026-12-21#\($0)", "event", "timed", "Team dinner?", $1) }
    let ask = line("itm_eat@2026-12-21", "event", "to-do", "Vote: Team dinner"), offer = line("pln_1", "event", "timed", "Swim", "2026-12-21T11:00:00Z"), chore = line("pln_2", "task", "to-do", "Buy bread")
    let some = try XCTUnwrap(WidgetWords.face(only(votes + [ask, offer, chore], [offer, line("itm_run", "event", "timed", "Run", "2026-12-22T08:00:00Z")]), nil, at: at("2026-12-21T09:00:00Z")))
    XCTAssertEqual(some.beads, [])
    XCTAssertEqual(some.rows.map(\.title), ["Vote: Team dinner"])
    XCTAssertEqual(try XCTUnwrap(WidgetWords.face(only(votes, [line("pln_3", "event", "timed", "Yoga", "2026-12-22T07:00:00Z"), line("itm_run", "event", "timed", "Run", "2026-12-22T08:00:00Z")]), nil, at: at("2026-12-21T09:00:00Z"))).title, "Run tomorrow")
    let train = try XCTUnwrap(WidgetWords.face(only([line("trp_1@2026-12-21#a", "trip", "timed", "Train to Penrith", "2026-12-21T10:30:00Z")]), nil, at: at("2026-12-21T09:00:00Z")))
    XCTAssertEqual([train.title, train.under], ["Train to Penrith", "Free until then"])
    XCTAssertEqual(train.beads.count, 1)
  }

  // MARK: Which is brought up

  func testAWidgetMattersMostJustBeforeItsNeeded() throws {
    let held = LakeHeld(account: "acc_ada", day: try day(), weather: try weather(["cloud", "cloud", "cloud", "rain", "rain", "rain", "cloud", "cloud", "cloud", "cloud"]))
    func weight(_ what: LakeFor, _ time: String, _ held: LakeHeld) -> Double { held.weight(of: what, held.at(at(time)), at: at(time)) }
    // (they’ve to leave at ten to two for the ride)
    XCTAssertEqual(["2026-12-21T12:49:00Z", "2026-12-21T12:50:00Z", "2026-12-21T13:49:00Z", "2026-12-21T13:55:00Z", "2026-12-21T15:00:00Z"].map { weight(.day, $0, held) }, [20, 100, 100, 90, 40])
    XCTAssertTrue(held.turns(after: at("2026-12-21T08:10:00Z")).contains(at("2026-12-21T12:50:00Z")), "there’s a picture for it to come up with")
    // Rain at eleven: said two hours before, and less once it’s falling.
    XCTAssertEqual(["2026-12-21T08:10:00Z", "2026-12-21T09:10:00Z", "2026-12-21T11:10:00Z", "2026-12-21T14:10:00Z"].map { weight(.weather, $0, held) }, [10, 100, 60, 10])
    XCTAssertEqual(["2026-12-21T12:00:00Z", "2026-12-21T19:00:00Z"].map { weight(.todos, $0, held) }, [40, 60])
    XCTAssertEqual(weight(.todos, "2026-12-21T12:00:00Z", LakeHeld(account: "acc_ada", day: only([line("itm_a", "event", "timed", "Lunch", "2026-12-21T12:30:00Z")]))), 0)
    var training = held
    training.training = Kept(value: try XCTUnwrap(TrainingGiven.read(week())), at: at("2026-12-21T08:00:00Z"), account: "acc_ada")
    XCTAssertEqual(["2026-12-22T09:00:00Z", "2026-12-23T09:00:00Z"].map { weight(.training, $0, training) }, [10, 80])
    XCTAssertEqual([LakeFor.training, .ask].map { weight($0, "2026-12-21T09:00:00Z", held) }, [0, 0])
    XCTAssertEqual([LakeFor.day, .todos, .weather].map { weight($0, "2026-12-21T12:50:00Z", LakeHeld(account: "acc_ada")) }, [0, 0, 0], "nothing to show")
  }

  func testATickTakesTheNewestVersionAndAsksOnce() async throws {
    let folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("ticks-\(UUID().uuidString)", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let shelf = Shelf(folder: folder), vault = MemoryVault()
    vault.keep(Pass(account: "acc_ada", id: "tok_1", token: "if2_test", expires: Date().addingTimeInterval(86400)))
    func tick(_ version: Int, _ answer: @escaping (URLRequest) -> (Int, String)?) async -> Bool {
      await Ticks.set(Ticking(item: "itm_card", version: version), done: true, api: Api(vault: vault, shelf: shelf, session: PretendSite.session(answer), site: PretendSite.url), shelf: shelf, vault: vault)
    }
    var n = 0
    let went = await tick(2) { _ in
      n += 1
      return n == 1 ? (409, #"{"error":{"code":"changed_elsewhere","message":"It’s been changed.","request":"r","current":5}}"#) : (200, #"{"item":{"id":"itm_card","version":6},"journal":"jrn_1"}"#)
    }
    XCTAssertTrue(went)
    XCTAssertEqual(PretendSite.asked.map { $0.components(separatedBy: " ").prefix(2).joined(separator: " ") }, ["PATCH /v2/items/itm_card", "PATCH /v2/items/itm_card"])
    XCTAssertEqual(Ticks.all(shelf: shelf, vault: vault).map(\.went), [true])
    // (InFlite isn’t asked for the day again over it)
    XCTAssertNil(shelf.stirred)
    let lost = await tick(2) { _ in nil }
    XCTAssertFalse(lost)
    XCTAssertEqual(Ticks.all(shelf: shelf, vault: vault).map(\.went), [false])
    // (somebody else’s ticks aren’t theirs)
    vault.keep(Pass(account: "acc_tom", id: "tok_2", token: "if2_other", expires: Date().addingTimeInterval(86400)))
    XCTAssertEqual(Ticks.all(shelf: shelf, vault: vault), [])
  }

  // MARK: The weather

  func testWhetherItllBeDry() throws {
    let now = at("2026-12-21T08:10:00Z")
    func says(_ skies: [String], _ time: Date? = nil, from: String = "2026-12-21T08:00:00Z") throws -> String? { WidgetWords.outlook(try weather(skies, from: from).value, at: time ?? now) }
    XCTAssertEqual(try says(["part", "cloud", "cloud", "rain", "rain"]), "Dry until eleven, then rain")
    XCTAssertEqual(try says(["rain", "rain", "cloud"]), "Rain until ten")
    XCTAssertEqual(try says(["snow", "snow"]), "Snow all day")
    XCTAssertEqual(try says(["fog", "fog", "sun"]), "Mist until ten, then sun")
    XCTAssertEqual(try says(["part", "sun", "cloud"]), "Dry all day")
    XCTAssertEqual(try says(["moon", "moon", "moon"], at("2026-12-21T22:10:00Z"), from: "2026-12-21T22:00:00Z"), "Clear all night")
    XCTAssertNil(try says(["sun"]))
  }

  /// The day comes with its weather, so a widget of the day never asks for it.
  func testTheDaysOwnWeatherWillDo() throws {
    let text = dayText.replacingOccurrences(of: #""date":"2026-12-21","zone":"Europe/London","weather":null"#, with: #""date":"2026-12-21","zone":"Europe/London","weather":{"place":"Keswick","say":"","ground":{},"hours":[\#(hours(["fog", "fog", "sun", "sun"], from: "2026-12-21T08:00:00Z"))],"day":{"sky":"sun","high":9,"low":2,"sunrise":"2026-12-21T08:25:00Z","sunset":"2026-12-21T15:45:00Z"}}"#)
    let kept = Kept(value: try JSONDecoder.inflite.decode(DayAnswer.self, from: Data(text.utf8)), at: at("2026-12-21T08:00:00Z"), account: "acc_ada")
    var held = LakeHeld(account: "acc_ada", day: kept)
    let lake = held.at(at("2026-12-21T08:05:00Z"))
    XCTAssertEqual(lake.outlook, "Mist until ten, then sun")
    XCTAssertEqual(lake.weather?.temp, "7°")
    XCTAssertTrue(held.turns(after: at("2026-12-21T08:05:00Z")).contains(at("2026-12-21T15:45:00Z")))
    // The forecast itself is used once it’s the newer.
    let old = try weather(["rain", "rain"], from: "2026-12-21T07:00:00Z"), new = Kept(value: try weather(["rain", "rain", "rain"]).value, at: at("2026-12-21T08:01:00Z"), account: "acc_ada")
    held.weather = old
    XCTAssertEqual(held.at(at("2026-12-21T08:05:00Z")).outlook, "Mist until ten, then sun")
    held.weather = new
    XCTAssertEqual(held.at(at("2026-12-21T08:05:00Z")).outlook, "Rain all day")
    held.weather = nil
    held.account = "acc_tom"
    XCTAssertNil(held.at(at("2026-12-21T08:05:00Z")).outlook)
  }

  /// The picture’s of the same weather as the words over it.
  func testWhatsFallingIsDrawn() throws {
    let kept = try weather(["rain", "rain", "rain", "cloud", "snow"]), held = LakeHeld(account: "acc_ada", weather: kept)
    XCTAssertEqual(held.at(at("2026-12-21T08:10:00Z")).doing, SkyDoing(kind: "rain", much: 0.25))
    XCTAssertEqual(held.at(at("2026-12-21T10:47:00Z")).doing, SkyDoing(kind: "rain", much: 0.75))
    XCTAssertEqual(held.at(at("2026-12-21T10:47:00Z")).outlook, "Rain until eleven")
    XCTAssertEqual(held.at(at("2026-12-21T11:00:00Z")).doing?.kind, "cloud")
    XCTAssertEqual(held.at(at("2026-12-21T12:30:00Z")).doing?.kind, "snow")
    XCTAssertTrue(held.turns(after: at("2026-12-21T10:47:00Z")).contains(at("2026-12-21T11:00:00Z")), "it’s drawn again as it stops")
    XCTAssertNil(held.at(at("2026-12-21T20:00:00Z")).doing, "the forecast’s run out")
    XCTAssertNil(WidgetAnswers.doing(kept, for: "acc_tom", at: at("2026-12-21T08:10:00Z")))
    XCTAssertNil(WidgetAnswers.doing(nil, for: "acc_ada", at: at("2026-12-21T08:10:00Z")))
  }

  func testRainThatsNearlyHere() throws {
    let rain = try XCTUnwrap(WidgetWords.rain(try weather(["cloud", "rain", "rain", "rain", "cloud"]).value, at: at("2026-12-21T08:10:00Z")))
    XCTAssertEqual(rain.title, "Rain from nine")
    XCTAssertEqual(rain.under, "Heaviest at ten. Take a coat.")
    XCTAssertEqual(rain.hours, ["Now", "09", "10", "11", "12"])
    XCTAssertEqual(rain.amounts.max(), 1)
    XCTAssertNil(WidgetWords.rain(try weather(["cloud", "cloud", "cloud", "rain", "rain"]).value, at: at("2026-12-21T08:10:00Z")))
  }

  // MARK: Training

  private func week(_ n: Int = 1) -> [String: Any] {
    [
      "days": (21..<28).map { ["date": "2026-12-\($0)", "planned": $0 % 2 == 1 ? 1 : 0, "done": $0 == 21 ? 1 : 0, "minutes": $0 % 2 == 1 ? 60 : 0] as [String: Any] },
      "next": [["id": "itm_s", "date": "2026-12-23", "title": "Lakes loop", "detail": "68 km, 3 h", "sport": "ride", "start": "/fitness/record?session=itm_s", "page": "/fitness/session/itm_s", "shape": [0, 0.5, 1]] as [String: Any]],
    ]
  }

  func testTheWeeksTraining() throws {
    let given = try XCTUnwrap(TrainingGiven.read(week()))
    let monday = try XCTUnwrap(WidgetWords.train(given, at: at("2026-12-22T09:00:00Z"), zone: london))
    XCTAssertEqual([monday.done, monday.of], [1, 4])
    XCTAssertEqual(monday.bars, [.done(1), .rest, .ahead(1), .rest, .ahead(1), .rest, .ahead(1)])
    XCTAssertEqual([monday.title, monday.under], ["Lakes loop", "Tomorrow, 3 h"])
    XCTAssertNil(monday.start)
    let on = try XCTUnwrap(WidgetWords.train(given, at: at("2026-12-23T09:00:00Z"), zone: london))
    XCTAssertEqual([on.under, on.start], ["68 km, 3 h", "/fitness/record?session=itm_s"])
    XCTAssertEqual(on.bars[2], .today(1))
    XCTAssertEqual(WidgetWords.train(given, at: at("2026-12-24T09:00:00Z"), zone: london)?.title, "Nothing planned")
    XCTAssertNil(WidgetWords.train(given, at: at("2026-12-28T09:00:00Z"), zone: london))
  }

  func testOnlyWhatCanBeDrawnIsTaken() {
    XCTAssertNil(TrainingGiven.read(["days": []]))
    for (key, bad) in [("start", "https://other.example/x"), ("date", "Friday"), ("shape", [2.0]), ("title", String(repeating: "a", count: 201))] as [(String, Any)] {
      var given = week(), next = (given["next"] as! [[String: Any]])[0]
      next[key] = bad
      given["next"] = [next]
      XCTAssertNil(TrainingGiven.read(given), key)
    }
  }

  // MARK: Asking as little as can be

  func testOneAskIsForEveryWidget() {
    let now = at("2026-12-21T12:00:00Z")
    XCTAssertTrue(WidgetAnswers.fresh(now.addingTimeInterval(-600), now: now, stirred: nil))
    XCTAssertTrue(WidgetAnswers.fresh(now.addingTimeInterval(-600), now: now, stirred: now.addingTimeInterval(-900)))
    XCTAssertFalse(WidgetAnswers.fresh(now.addingTimeInterval(-600), now: now, stirred: now.addingTimeInterval(-300)))
    XCTAssertFalse(WidgetAnswers.fresh(now.addingTimeInterval(-1800), now: now, stirred: nil))
    XCTAssertFalse(WidgetAnswers.fresh(now.addingTimeInterval(60), now: now, stirred: nil))
    XCTAssertEqual(WidgetAnswers.next(now.addingTimeInterval(-600), now: now), now.addingTimeInterval(1200))
    XCTAssertEqual(WidgetAnswers.next(now.addingTimeInterval(-1790), now: now), now.addingTimeInterval(300))
    XCTAssertEqual(WidgetAnswers.next(nil, now: now), now.addingTimeInterval(1800))
  }

  func testThereIsAPictureForEachChange() throws {
    let held = LakeHeld(account: "acc_ada", day: try day(), weather: try weather(Array(repeating: "part", count: 24)))
    let now = at("2026-12-21T08:10:00Z"), turns = held.turns(after: now)
    for when in ["2026-12-21T08:10:00Z", "2026-12-21T08:25:00Z", "2026-12-21T09:00:00Z", "2026-12-21T09:30:00Z", "2026-12-21T13:50:00Z", "2026-12-21T14:00:00Z", "2026-12-21T15:45:00Z", "2026-12-21T17:00:00Z"] { XCTAssertTrue(turns.contains(at(when)), when) }
    XCTAssertEqual(turns, turns.sorted())
    XCTAssertLessThanOrEqual(turns.count, 48)
    XCTAssertGreaterThan(turns.last!.timeIntervalSince(now), 6 * 3600)
  }
}
