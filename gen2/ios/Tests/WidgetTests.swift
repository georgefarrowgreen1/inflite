import XCTest

final class WidgetTests: XCTestCase {
  private func at(_ text: String) -> Date { Date(inflite: text)! }

  // The shape GET /v2/day answers in, with more in it than a widget reads.
  private let dayText = #"""
    {"now":"2026-12-21T09:00:00Z","missing":[],"days":[
      {"date":"2026-12-21","zone":"Europe/London","weather":null,"moments":[
        {"id":"itm_trip@2026-12-21","item":"itm_trip","type":"trip","slot":"all-day","title":"Lisbon","source":"inflite","space":"me","actions":[],"past":false},
        {"id":"itm_bread","item":"itm_bread","type":"task","slot":"to-do","title":"Buy bread","source":"inflite","space":"me","actions":[],"past":false},
        {"id":"itm_done","item":"itm_done","type":"task","slot":"timed","at":"2026-12-21T23:00:00Z","title":"Done early","source":"inflite","space":"me","actions":[],"past":true},
        {"id":"itm_call","item":"itm_call","type":"event","slot":"timed","at":"2026-12-21T14:00:00.000Z","title":"Call","source":"inflite","space":"me","actions":[],"past":false},
        {"id":"itm_swim@2026-12-21","item":"itm_swim","type":"event","slot":"timed","at":"2026-12-21T10:00:00Z","until":"2026-12-21T11:00:00Z","title":"Swim","source":"inflite","space":"me","actions":[],"past":false}]},
      {"date":"2026-12-22","zone":"Europe/London","weather":null,"moments":[
        {"id":"itm_later","item":"itm_later","type":"event","slot":"timed","at":"2026-12-22T09:00:00Z","title":"Dentist","source":"inflite","space":"me","actions":[],"past":false}]}]}
    """#
  private let weatherText = #"""
    {"place":"Home","lat":51.5,"lon":-0.1,"zone":"Europe/London","say":"Dry until noon.","now":{"temp":7.6,"feels":5,"wind":10,"sky":"part","label":"Bright spells"},
     "hours":[{"time":"09:00","at":"2026-12-21T09:00:00Z","temp":7,"rain":false,"mm":0,"wind":10,"sky":"part","label":"Bright spells"},
              {"time":"10:00","at":"2026-12-21T10:00:00Z","temp":-0.6,"rain":true,"mm":1,"wind":10,"sky":"rain","label":"Rain"}],
     "days":[{"date":"2026-12-21","high":9.4,"low":-2.5,"mm":1,"wind":10,"sky":"rain","say":""}],"updated":"2026-12-21T09:10:00Z","credit":""}
    """#

  private func kept<V: Codable>(_ text: String, as type: V.Type, at: String = "2026-12-21T09:20:00Z") throws -> Kept<V> {
    Kept(value: try JSONDecoder.inflite.decode(type, from: Data(text.utf8)), at: self.at(at), account: "acc_ada")
  }

  // MARK: The day

  func testTimedThingsComeFirstAndWhatsOverIsntThere() throws {
    let day = try kept(dayText, as: DayAnswer.self)
    let plan = try XCTUnwrap(WidgetAnswers.plan(day, at: at("2026-12-21T09:20:00Z")))
    XCTAssertEqual(plan.rows.map(\.title), ["Swim", "Call", "Lisbon", "Buy bread"])
    XCTAssertEqual(plan.rows.map(\.time), ["10:00", "14:00", nil, nil])
    XCTAssertEqual(plan.rows.map(\.path), ["/item/itm_swim?on=2026-12-21", "/item/itm_call", "/trip/itm_trip", "/item/itm_bread"])
    XCTAssertNil(plan.from)
    // (still on, then over; and one with no end is over once it's begun)
    XCTAssertEqual(WidgetAnswers.plan(day, at: at("2026-12-21T10:59:00Z"))?.rows.first?.title, "Swim")
    XCTAssertEqual(WidgetAnswers.plan(day, at: at("2026-12-21T11:00:00Z"))?.rows.first?.title, "Call")
    XCTAssertEqual(WidgetAnswers.plan(day, at: at("2026-12-21T14:00:00Z"))?.rows.first?.title, "Lisbon")
  }

  func testTheNextDayTakesOverAtMidnight() throws {
    let day = try kept(dayText, as: DayAnswer.self)
    XCTAssertEqual(WidgetAnswers.plan(day, at: at("2026-12-21T20:00:00Z"))?.tomorrow?.title, "Dentist")
    let next = try XCTUnwrap(WidgetAnswers.plan(day, at: at("2026-12-22T00:00:00Z")))
    XCTAssertEqual(next.rows.map(\.title), ["Dentist"])
    XCTAssertNil(next.tomorrow)
    XCTAssertEqual(next.from, "From Monday")
    let last = try XCTUnwrap(WidgetAnswers.plan(day, at: at("2026-12-22T12:00:00Z")))
    XCTAssertEqual(last.rows, [])
    // (nothing's known about the day after)
    XCTAssertNil(WidgetAnswers.plan(day, at: at("2026-12-23T09:00:00Z")))
  }

  func testItSaysHowOldItIs() throws {
    let day = try kept(dayText, as: DayAnswer.self)
    XCTAssertNil(WidgetAnswers.plan(day, at: at("2026-12-21T12:19:00Z"))?.from)
    XCTAssertEqual(WidgetAnswers.plan(day, at: at("2026-12-21T12:20:00Z"))?.from, "From 9:20")
  }

  func testItMovesOnByItself() throws {
    let day = try kept(dayText, as: DayAnswer.self)
    XCTAssertEqual(WidgetAnswers.turns(day, after: at("2026-12-21T09:20:00Z")).map(\.inflite), [
      "2026-12-21T09:20:00Z", "2026-12-21T10:00:00Z", "2026-12-21T11:00:00Z", "2026-12-21T12:20:00Z", "2026-12-21T14:00:00Z", "2026-12-22T00:00:00Z", "2026-12-22T09:00:00Z",
    ])
  }

  func testTheDaysAskedForAreWhereThePersonIs() {
    let now = at("2026-12-21T12:30:00Z")
    XCTAssertEqual(WidgetAnswers.days(from: now, zone: TimeZone(identifier: "Europe/London")!), ["from": "2026-12-21", "to": "2026-12-28"])
    XCTAssertEqual(WidgetAnswers.days(from: now, zone: TimeZone(identifier: "Pacific/Auckland")!), ["from": "2026-12-22", "to": "2026-12-29"])
  }

  // MARK: The weather

  func testTheWeatherNowAndAnHourOn() throws {
    let sky = try kept(weatherText, as: WeatherAnswer.self)
    let now = try XCTUnwrap(WidgetAnswers.plan(sky, at: at("2026-12-21T09:20:00Z"), fahrenheit: false))
    XCTAssertEqual(now, SkyPlan(temp: "8°", label: "Bright spells", symbol: "cloud.sun.fill", high: "9°", low: "−3°", say: "Dry until noon.", place: "Home", from: nil))
    let later = try XCTUnwrap(WidgetAnswers.plan(sky, at: at("2026-12-21T10:00:00Z"), fahrenheit: true))
    XCTAssertEqual(later.temp, "31°")
    XCTAssertEqual(later.symbol, "cloud.rain.fill")
    XCTAssertNil(later.say)
    XCTAssertNil(WidgetAnswers.plan(sky, at: at("2026-12-21T11:00:00Z"), fahrenheit: false))
    XCTAssertEqual(WidgetAnswers.turns(sky, after: at("2026-12-21T09:20:00Z")).map(\.inflite), ["2026-12-21T09:20:00Z", "2026-12-21T10:00:00Z", "2026-12-21T12:20:00Z"])
  }

  func testTheHoursAndDaysToCome() throws {
    let text = weatherText.replacingOccurrences(of: #""say":""}]"#, with: #""say":""},{"date":"2026-12-22","high":6,"low":1,"mm":0,"wind":5,"sky":"sun","say":""}]"#)
    let sky = try kept(text, as: WeatherAnswer.self)
    let soon = WidgetAnswers.soon(sky, at: at("2026-12-21T09:20:00Z"), fahrenheit: false)
    XCTAssertEqual(soon.hours.map(\.time), ["10:00"])
    XCTAssertEqual(soon.hours.first?.temp, "−1°")
    XCTAssertEqual(soon.days, [SkySoon.Day(id: "2026-12-22", name: "Tuesday", symbol: "sun.max.fill", high: "6°", low: "1°")])
    XCTAssertEqual(WidgetAnswers.soon(sky, at: at("2026-12-21T11:00:00Z"), fahrenheit: false).hours, [])
  }

  // MARK: The sky behind them

  func testTheSkyIsTheHours() throws {
    let text = weatherText.replacingOccurrences(of: #""sky":"rain","say":"""#, with: #""sky":"rain","sunrise":"2026-12-21T08:04:00Z","sunset":"2026-12-21T15:53:00Z","say":"""#)
    let sky = try kept(text, as: WeatherAnswer.self)
    XCTAssertEqual(WidgetAnswers.sky(sky, for: "acc_ada", at: at("2026-12-21T10:10:00Z")), HourSky.at(10.0 + 1 / 6, up: 8 + 4 / 60.0, down: 15 + 53 / 60.0, weather: "rain"))
    // (someone else’s forecast isn’t used, not even for its colour)
    XCTAssertEqual(WidgetAnswers.sky(sky, for: "acc_tom", at: at("2026-12-21T10:10:00Z")), HourSky.at(at("2026-12-21T10:10:00Z")))
    let turns = WidgetAnswers.turns(sky, after: at("2026-12-21T14:00:00Z"))
    let all = WidgetAnswers.withSky(turns, sky, for: "acc_ada")
    XCTAssertEqual(all.first, turns.first)
    XCTAssertTrue(Set(turns).isSubset(of: Set(all)))
    XCTAssertGreaterThan(all.count, 5)
    XCTAssertLessThan(all.count, 40)
    XCTAssertEqual(all, all.sorted())
  }

  func testWhiteWordsAreReadOnEverySky() {
    for weather in [nil, "part", "cloud", "fog", "rain", "storm", "snow"] as [String?] {
      for i in 0..<240 {
        let sky = HourSky.at(Double(i) / 10, up: 8, down: 16, weather: weather)
        XCTAssertEqual(sky.sky.count, 4)
        for shade in sky.sky + [sky.hill, sky.water] {
          // (the quieter words, which let a little of it through)
          let words = shade.mixed(HourSky.Shade(1, 1, 1), 0.86).light
          XCTAssertGreaterThanOrEqual((words + 0.05) / (shade.light + 0.05), 4.45)
        }
      }
    }
    XCTAssertEqual(HourSky.at(0.5, up: 8, down: 16), HourSky.at(23, up: 8, down: 16))
    XCTAssertEqual(HourSky.at(16, up: 8, down: 16).stars, 0)
    XCTAssertEqual(HourSky.at(17, up: 8, down: 16).stars, 0.5)
    // Under cloud it’s blue rather than grey.
    let dull = HourSky.at(12, up: 8, down: 16, weather: "cloud").sky[1]
    XCTAssertGreaterThan(dull.blue, dull.red * 1.3)
    let june = HourSky.usual(172), december = HourSky.usual(355)
    XCTAssertGreaterThan(june.down - june.up, 15)
    XCTAssertLessThan(december.down - december.up, 9)
  }

  func testDegrees() {
    XCTAssertEqual(WidgetAnswers.degrees(-0.4, fahrenheit: false), "0°")
    XCTAssertEqual(WidgetAnswers.degrees(-3, fahrenheit: false), "−3°")
    XCTAssertEqual(WidgetAnswers.degrees(20, fahrenheit: true), "68°")
  }

  /// What they’ve chosen in InFlite, whatever the phone’s set to. An answer from before it said goes by the phone.
  func testTemperaturesAreReadAsInInFlite() throws {
    let now = at("2026-12-21T09:20:00Z")
    for (says, phone, wanted) in [("c", true, "8°"), ("f", false, "46°"), (nil, true, "46°"), (nil, false, "8°")] as [(String?, Bool, String)] {
      var sky = try kept(weatherText, as: WeatherAnswer.self).value
      sky.temp = says
      let held = LakeHeld(account: "acc_ada", weather: Kept(value: sky, at: now, account: "acc_ada"), fahrenheit: phone)
      XCTAssertEqual(held.at(now).weather?.temp, wanted, "\(says ?? "nothing") on a phone \(phone ? "in °F" : "in °C")")
    }
  }

  // MARK: Asking

  func testWhatWasKeptIsShownWithNoConnectionAndOnlyToWhoItsFor() async throws {
    let folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("widgets-\(UUID().uuidString)", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let shelf = Shelf(folder: folder), vault = MemoryVault(), body = weatherText
    func ask(_ answer: @escaping (URLRequest) -> (Int, String)?) async -> WidgetAnswer<WeatherAnswer> {
      await WidgetAnswers.weather(api: Api(vault: vault, shelf: shelf, session: PretendSite.session(answer), site: PretendSite.url), shelf: shelf, vault: vault)
    }
    guard case .noPass = await ask({ _ in (200, body) }) else { return XCTFail("asked without a pass") }
    XCTAssertEqual(PretendSite.asked, [])

    vault.keep(Pass(account: "acc_ada", id: "tok_1", token: "if2_test", expires: Date().addingTimeInterval(86400)))
    guard case .nothing = await ask({ _ in nil }) else { return XCTFail("there was nothing to show") }
    guard case .kept = await ask({ _ in (200, body) }) else { return XCTFail("the answer wasn’t used") }
    XCTAssertEqual(PretendSite.asked, ["GET /v2/weather"])
    guard case .kept(let old) = await ask({ _ in nil }) else { return XCTFail("the last answer wasn’t kept") }
    XCTAssertEqual(old.value.place, "Home")
    guard case .refused(422) = await ask({ _ in (422, #"{"error":{"code":"cannot","message":"Choose a place to see its weather.","request":"r"}}"#) }) else { return XCTFail("no place wasn’t noticed") }

    vault.keep(Pass(account: "acc_tom", id: "tok_2", token: "if2_other", expires: Date().addingTimeInterval(86400)))
    guard case .nothing = await ask({ _ in nil }) else { return XCTFail("someone else’s answer was shown") }
  }

  // MARK: Being told that the day has changed

  func testAnAnswerDoesForLessOnceTheWidgetsAreTold() throws {
    let folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("widgets-\(UUID().uuidString)", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let shelf = Shelf(folder: folder), vault = MemoryVault(), now = Date()
    func holds(_ seconds: TimeInterval) -> Bool {
      WidgetAnswers.held(WidgetAnswers.dayName, as: [String].self, shelf: shelf, vault: vault, now: now.addingTimeInterval(seconds), within: GlanceGiven.stays(shelf: shelf, vault: vault)) != nil
    }
    vault.keep(Pass(account: "acc_ada", id: "tok_1", token: "if2_test", expires: now.addingTimeInterval(86400)))
    shelf.keep(["Soup"], as: WidgetAnswers.dayName, account: "acc_ada", vault: vault)
    XCTAssertTrue(holds(600))
    XCTAssertFalse(holds(1800))
    shelf.keep(GlanceGiven(token: "a1", pass: "tok_1"), as: GlanceGiven.name, account: "acc_ada", vault: vault)
    XCTAssertTrue(holds(30), "the others that are made again with it")
    XCTAssertFalse(holds(60), "InFlite says so a minute after a change, and this may be from before it")
    // (what the old pass gave went with it)
    vault.keep(Pass(account: "acc_ada", id: "tok_2", token: "if2_new", expires: now.addingTimeInterval(86400)))
    XCTAssertTrue(holds(600))
  }

  func testWhereTheyreToldIsGivenOnceWithEachPass() async throws {
    let folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("widgets-\(UUID().uuidString)", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let shelf = Shelf(folder: folder), vault = MemoryVault(), now = Date(), took = (200, #"{"ok":true}"#)
    func give(_ answer: (Int, String)?, from address: [UInt8] = [0xa1, 0x02], later: TimeInterval = 0) async -> [String] {
      await GlanceGiven.give(Data(address), sandbox: true, now: now.addingTimeInterval(later), api: Api(vault: vault, shelf: shelf, session: PretendSite.session { _ in answer }, site: PretendSite.url), shelf: shelf, vault: vault)
      return PretendSite.asked
    }
    func had() -> GlanceGiven? { shelf.read(GlanceGiven.name, as: GlanceGiven.self)?.value }
    let put = ["PUT /v2/push/glance"]
    var asked = await give(took)
    XCTAssertEqual(asked, [], "there’s no pass to give it with yet")

    vault.keep(Pass(account: "acc_ada", id: "tok_1", token: "if2_test", expires: now.addingTimeInterval(86400)))
    // (no connection, and an InFlite from before it could be told: neither has it, so it’s given again)
    asked = await give(nil)
    XCTAssertEqual(asked, put)
    XCTAssertNil(had())
    asked = await give((404, #"{"error":{"code":"not_found","message":"There’s nothing at that address.","request":"r"}}"#))
    XCTAssertEqual(asked, put)
    XCTAssertNil(had())
    asked = await give(took)
    XCTAssertEqual(asked, put)
    XCTAssertEqual(had(), GlanceGiven(token: "a102", pass: "tok_1"))
    asked = await give(took)
    XCTAssertEqual(asked, [], "it has it")

    asked = await give(took, from: [0xb1])
    XCTAssertEqual(asked, put, "Apple changed it")
    asked = await give(took, from: [0xb1], later: 90_000)
    XCTAssertEqual(asked, put, "a day later")
    vault.keep(Pass(account: "acc_ada", id: "tok_2", token: "if2_new", expires: now.addingTimeInterval(86400)))
    asked = await give(took, from: [0xb1])
    XCTAssertEqual(asked, put, "a new pass")
    XCTAssertEqual(had(), GlanceGiven(token: "b1", pass: "tok_2"))

    func end(_ answer: (Int, String)?, onlyOwed: Bool = false) async -> [String] {
      await GlanceGiven.end(onlyOwed: onlyOwed, sandbox: true, api: Api(vault: vault, shelf: shelf, session: PretendSite.session { _ in answer }, site: PretendSite.url), shelf: shelf, vault: vault)
      return PretendSite.asked
    }
    let gone = ["DELETE /v2/push/glance"]
    asked = await end(took, onlyOwed: true)
    XCTAssertEqual(asked, [], "iOS may only not have said where yet, and there are widgets still")
    XCTAssertEqual(had(), GlanceGiven(token: "b1", pass: "tok_2"))
    // (the last is taken away with no connection: it’s owed, and goes as the app’s next opened)
    asked = await end(nil)
    XCTAssertEqual(asked, gone)
    asked = await end((503, "{}"), onlyOwed: true)
    XCTAssertEqual(asked, gone)
    asked = await end(took, onlyOwed: true)
    XCTAssertEqual(asked, gone)
    XCTAssertNil(had())
    // (and one that’s put back meanwhile is told again)
    _ = await give(took, from: [0xb1])
    _ = await end(nil)
    asked = await give(took, from: [0xb1])
    XCTAssertEqual(asked, put)
    asked = await end(took, onlyOwed: true)
    XCTAssertEqual(asked, [])

    asked = await end(took)
    XCTAssertEqual(asked, gone)
    XCTAssertNil(had())
    asked = await end(took)
    XCTAssertEqual(asked, [], "it was never given")
  }

  // MARK: A ride indoors

  /// What a Live Activity is begun with (RideLock.swift, which isn’t here: it’s all ActivityKit’s).
  private struct Begun: Codable {
    var ride, sport: String
    var signs: RideSigns
    var bits: [InsideBit]?
    var isInside: Bool?
  }

  func testTheLongestSessionIsSmallEnoughForTheLockScreen() throws {
    // (iOS refuses one whose two halves come to more than 4 KB, and there’d be nothing on the lock screen at all)
    let long = String(repeating: "Über die Brücke’", count: 13), keys = ["name", "time", "distance", "third", "pause", "resume", "finish", "paused", "quiet", "cut", "ended", "togo", "watts", "indoors", "pedal"]
    let steps = (0..<500).map { RideStep(name: long, seconds: 10 + Double($0 % 7), watts: [255, 280], cue: long, tone: ["easy", "rest", "mid", "hard"][$0 % 4], high: 0.123456 + Double($0 % 4) / 7) }
    let begun = Begun(ride: "itm_ride-1785571200000-0123456789ab", sport: "ride", signs: RideSigns(Dictionary(uniqueKeysWithValues: keys.map { ($0, long) }), shows: .speed, sport: "ride", isInside: true), bits: InsideBit.few(steps), isInside: true)
    var now = RideShown(state: .paused, since: Date(), time: "12:34:56", distance: "123.4 km", third: nil, step: nil, stepEnds: Date())
    (now.watts, now.hr, now.at, now.part, now.tone, now.waits) = (1234, 199, 0.123, String(long.prefix(RideSigns.short)), "hard", true)
    XCTAssertEqual(begun.bits?.count, InsideBit.most)
    let all = try JSONEncoder().encode(begun).count + JSONEncoder().encode(now).count
    XCTAssertLessThan(all, 4096)
  }

  func testWhatWasBegunBeforeStillReads() throws {
    let shown = try JSONDecoder().decode(RideShown.self, from: Data(#"{"state":"on","since":800000000,"time":"25:18","distance":"12.4 km","third":"31.0 km/h"}"#.utf8))
    XCTAssertNil(shown.watts)
    XCTAssertNil(shown.part)
    let begun = try JSONDecoder().decode(Begun.self, from: Data(#"{"ride":"a","sport":"ride","signs":{"name":"Ride","time":"Time","distance":"Distance","third":"Speed","pause":"Pause","resume":"Carry on","finish":"Finish","paused":"Paused","quiet":"No signal","cut":"Cut","ended":"Done"}}"#.utf8))
    XCTAssertNil(begun.signs.togo)
    XCTAssertNil(begun.isInside)
  }
}
