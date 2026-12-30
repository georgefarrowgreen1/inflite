import XCTest

/// What the pages of their own work out: a route’s line and the flight along it, how a conversation’s laid out, and what’s left in the box.
final class PageTests: XCTestCase {
  /// Two kilometres east, then one north.
  private let bend = "__owH~bmA?krDkw@?"

  private func paper(_ name: String) throws -> Paper {
    let at = try XCTUnwrap(Bundle(for: PageTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try Paper.read(try JSONSerialization.jsonObject(with: Data(contentsOf: at)))
  }

  func testPapersAreAllDrawn() throws {
    for name in ["heart", "season", "routes", "route", "activity", "people", "person", "chat", "group", "library", "note", "trip", "mail", "letter", "money", "settings", "fitness", "astra", "astra-ride"] {
      let one = try paper(name)
      XCTAssertFalse(one.hasMore, name)
      XCTAssertEqual(Set(one.parts.map(\.id)).count, one.parts.count, name)
      let acts = one.parts.flatMap { part -> [Act] in
        switch part.what {
        case .acts(let a): return a.acts
        case .list(let l): return l.rows.flatMap { $0.acts ?? [] } + (l.end.map { [$0] } ?? [])
        default: return []
        }
      }
      XCTAssertLessThanOrEqual((acts + (one.acts ?? [])).filter { $0.kind == .go }.count, 1, name)
    }
  }

  func testPagesReadOffTheWebAreAllDrawn() throws {
    for name in ["read-month", "read-trip", "read-notices", "read-weather", "read-workout", "read-sheet", "read-menu", "read-write", "read-who", "read-chart", "read-garage", "read-add"] {
      let one = try paper(name)
      XCTAssertFalse(one.parts.isEmpty, name)
      func look(_ parts: [Part]) {
        for part in parts {
          XCTAssertNotEqual(part.what, .other, "\(name): \(part.id)")
          if case .fold(let f) = part.what { look(f.parts) }
          if case .card(let c) = part.what { look(c.parts) }
          if case .drawn(let d) = part.what {
            for shape in d.shapes { XCTAssertFalse(DrawnSums.moves(shape.d).isEmpty, "\(name): \(shape.d.prefix(40))") }
            for word in d.words { XCTAssertNotNil(DrawnSums.colour(word.ink), word.ink) }
          }
        }
      }
      look(one.parts)
    }
  }

  func testWhatWasUnderstoodIsInTheWords() throws {
    let one = try paper("read-add")
    guard case .input(let its)? = one.parts.first?.what, let said = its.said else { return XCTFail("nothing said") }
    let words = Array(its.value.utf16)
    XCTAssertEqual(said.marks.map { String(decoding: words[$0[0]..<$0[1]], as: UTF16.self) }, ["Priya", "Saturday at one"])
    XCTAssertEqual(said.bits.compactMap(\.of).sorted(), [0, 1])
  }

  func testADrawingIsRead() {
    XCTAssertEqual(DrawnSums.moves("M10 20.5L-3 4C1 2 3 4 5 6Z"), [.move(10, 20.5), .line(-3, 4), .curve(1, 2, 3, 4, 5, 6), .close])
    XCTAssertEqual(DrawnSums.moves(""), [])
    XCTAssertEqual(DrawnSums.moves("M1 2L3"), [.move(1, 2)])
    XCTAssertEqual(DrawnSums.moves("M1 2A3 3 0 0 1 4 4"), [.move(1, 2)])
    XCTAssertEqual(DrawnSums.colours("#ff000080>#00ff00ff").map(\.much), [128.0 / 255, 1])
    XCTAssertNil(DrawnSums.colour("#fff"))
    XCTAssertEqual(DrawnSums.colours(nil), [])
  }

  func testWhatsTypedIsntUndone() {
    var echo = Echo()
    echo.sent("B")
    echo.sent("Bl")
    XCTAssertNil(echo.came("B", over: "Bl"))
    XCTAssertFalse(echo.isStill)
    XCTAssertNil(echo.came("Bl", over: "Bl"))
    XCTAssertTrue(echo.isStill)
    // (sent off with Return, the page empties it)
    XCTAssertEqual(echo.came("", over: "Bl"), "")
    XCTAssertTrue(Echo.isReturn("milk", "milk\n"))
    XCTAssertFalse(Echo.isReturn("milk", "mil\nk"))
  }

  func testWhatsWrittenIsSaidBack() {
    let lines = [
      WroteLine(k: "heading", runs: [WroteRun(t: "Said again")]), WroteLine(k: "text", runs: [WroteRun(t: "It’s the "), WroteRun(t: "valve", b: true), WroteRun(t: "\nas we thought")]),
      WroteLine(k: "text", runs: []), WroteLine(k: "bullet", runs: [WroteRun(t: "Ring them")]), WroteLine(k: "bullet", deep: 1, runs: [WroteRun(t: "before nine", i: true)]),
      WroteLine(k: "thing", thing: 7, pic: "a", says: "The boiler"), WroteLine(k: "text", runs: [WroteRun(t: "their page", href: "https://alder.example/a"), WroteRun(t: " and so on")]), WroteLine(k: "bullet", runs: []),
    ]
    let all = WriteSums.text(lines)
    XCTAssertEqual(WriteSums.lines(all, last: LineMark("bullet")), lines)
    XCTAssertEqual(WriteSums.lines(all, last: LineMark()).last, WroteLine(k: "text", runs: []))
    XCTAssertEqual(WriteSums.lines(WriteSums.text([]), last: LineMark()), [WroteLine(k: "text", runs: [])])
    // (typed on either side of a picture, it’s a line of its own still)
    all.replaceCharacters(in: NSRange(location: (all.string as NSString).range(of: WriteSums.object).location, length: 0), with: NSAttributedString(string: "Here"))
    XCTAssertEqual(WriteSums.lines(all, last: LineMark()).filter { $0.k == "thing" }.count, 1)
    XCTAssertEqual(WriteSums.key(lines), WriteSums.key(lines.map { l in
      var l = l
      l.pic = nil
      return l
    }))
  }

  func testAListIsNumbered() {
    let marks = [LineMark("number"), LineMark("number"), LineMark("number", 1), LineMark("bullet", 1), LineMark("number"), LineMark(), LineMark("number")]
    XCTAssertEqual(WriteSums.numbers(marks), [1, 2, 1, 1, 3, 0, 1])
    XCTAssertEqual(WriteSums.begins("-"), LineMark("bullet"))
    XCTAssertNil(WriteSums.begins("a"))
  }

  func testALinkLeadsSomewhere() {
    XCTAssertEqual(WriteSums.leads(" alder.example/a "), "https://alder.example/a")
    XCTAssertEqual(WriteSums.leads("sam@reyes.example"), "mailto:sam@reyes.example")
    XCTAssertEqual(WriteSums.leads("tel:07700900100"), "tel:07700900100")
    for not in ["", "nowhere", "javascript:alert(1)", "two words.com"] { XCTAssertNil(WriteSums.leads(not), not) }
  }

  func testDaysMeanWhatTheySay() throws {
    for (words, kind) in [("2026-12-31", "date"), ("07:05", "time"), ("2026-06-01T18:30", "datetime-local")] {
      XCTAssertEqual(WrittenDate.write(try XCTUnwrap(WrittenDate.read(words, kind)), kind), words)
    }
    XCTAssertNil(WrittenDate.read("", "date"))
    XCTAssertNil(WrittenDate.read("tomorrow", "date"))
  }

  func testAnyPageMayBeDrawn() {
    for path in ["/", "/settings/mail/who", "/fitness/workouts/new", "/people/per_1", "/settings/connections/calendar-link~6d46"] { XCTAssertTrue(NativePaths.has(path), path) }
    for path in ["", "settings", "//elsewhere.example", "/~over", "/signin", "/a b"] { XCTAssertFalse(NativePaths.has(path), path) }
    XCTAssertTrue(NativePaths.isMade("/day/2026-12-31"))
    XCTAssertFalse(NativePaths.isMade("/fitness/routes/new"))
    XCTAssertTrue(NativePaths.isMade("/month"))
  }

  func testALineIsRead() throws {
    let line = try XCTUnwrap(LineSums(bend))
    XCTAssertEqual(line.points.count, 3)
    XCTAssertEqual(line.points[0], LineSums.Point(lat: 51.2, lon: -0.4))
    XCTAssertEqual(line.length, 3000, accuracy: 100)
    XCTAssertEqual(line.at(-5), line.points[0])
    XCTAssertEqual(line.at(line.length + 5), line.points[2])
    XCTAssertEqual(line.at(line.marks[1] / 2).lon, (line.points[0].lon + line.points[1].lon) / 2, accuracy: 1e-6)
    XCTAssertEqual(LineSums.bearing(line.points[0], line.points[1]), 90, accuracy: 0.1)
    XCTAssertEqual(LineSums.bearing(line.points[1], line.points[2]), 0, accuracy: 0.1)
    for wrong in ["", "__owH~bmA", "__owH~bmA?", "__owH~bmA????", "nothing like one\n"] { XCTAssertNil(LineSums(wrong), wrong) }
  }

  func testTheShortWayRound() {
    XCTAssertEqual(LineSums.wrap(350), -10)
    XCTAssertEqual(LineSums.wrap(-190), 170)
    XCTAssertEqual(LineSums.wrap(90), 90)
  }

  func testAFlight() throws {
    let start = FlightSums(try XCTUnwrap(LineSums(bend)))
    var flight = start, secs = 0.0, turn = 0.0
    XCTAssertEqual(flight.heading, 90, accuracy: 0.1)
    while !flight.isDone, secs < 200 {
      let was = flight
      flight.step(1.0 / 60)
      secs += 1.0 / 60
      XCTAssertGreaterThanOrEqual(flight.metres, was.metres)
      turn = max(turn, abs(LineSums.wrap(flight.heading - was.heading)))
    }
    XCTAssertTrue(flight.isDone)
    XCTAssertEqual(secs, start.lasts, accuracy: 5)
    XCTAssertEqual(flight.part, 1)
    XCTAssertLessThan(turn, 2.5, "never snaps round, in one picture of sixty a second")
    XCTAssertLessThan(abs(LineSums.wrap(flight.heading)), 20, "it’s come round to north")
    // (a phone that was busy for a while doesn’t leap along it)
    var late = start
    late.step(30)
    XCTAssertLessThan(late.metres, start.speed * 0.2)
  }

  func testAFlightOfAnyLength() throws {
    let short = FlightSums(try XCTUnwrap(LineSums("__owH~bmA?gE")))
    XCTAssertGreaterThanOrEqual(short.lasts, 22)
    XCTAssertGreaterThanOrEqual(short.far, 900)
    let long = FlightSums(try XCTUnwrap(LineSums("__owH~bmA_ibE_ibE")))
    XCTAssertEqual(long.lasts, 100)
    XCTAssertLessThanOrEqual(long.far, 7000)
  }

  func testAllOfItAtOnce() throws {
    let line = try XCTUnwrap(LineSums(bend)), all = line.whole(wide: 0.5)
    XCTAssertEqual(all.lat, (51.2 + line.points[2].lat) / 2, accuracy: 1e-9)
    XCTAssertEqual(all.lon, (-0.4 + line.points[1].lon) / 2, accuracy: 1e-9)
    // (two kilometres across a picture half as wide as it’s high, seen through thirty degrees)
    XCTAssertGreaterThan(all.far, 2000 / 0.5 / 0.536)
    XCTAssertLessThan(all.far, 14_000)
    XCTAssertGreaterThan(line.whole(wide: 0.3).far, all.far)
    XCTAssertEqual(try XCTUnwrap(LineSums("__owH~bmA?gE")).whole(wide: 1).far, 800, "never so near there’s nothing round it")
  }

  func testComingFromOnePlaceToAnother() {
    let a = Aloft(lat: 51, lon: -0.4, far: 1000, heading: 350, pitch: 35), b = Aloft(lat: 52, lon: -0.2, far: 4000, heading: 20, pitch: 65), half = a.to(b, 0.5)
    XCTAssertEqual(a.to(b, -1).far, 1000, accuracy: 1e-6)
    XCTAssertEqual(a.to(b, 2).far, 4000, accuracy: 1e-6)
    XCTAssertEqual(half.heading, 5, accuracy: 1e-9)
    XCTAssertEqual(half.far, 2000, accuracy: 1e-6)
    XCTAssertEqual(half.lat, 51.5, accuracy: 1e-9)
    XCTAssertEqual(half.pitch, 50, accuracy: 1e-9)
  }

  func testHeights() {
    XCTAssertEqual(LineSums.shape([100, 200, 150]), [0, 1, 0.5])
    XCTAssertEqual(LineSums.shape([10, 16]), [0, 0.1], "nearly flat looks it")
    XCTAssertEqual(LineSums.shape([5]), [])
    XCTAssertEqual(LineSums.shape((0..<1000).map(Double.init), most: 5), [0, 0.25, 0.5, 0.75, 1])
  }

  // MARK: Talk

  private func said(_ id: String, me: Bool = false, who: String? = nil, day: String? = nil) -> TalkPart.Said {
    TalkPart.Said(id: id, me: me, who: who.map { Face(id: $0, name: $0) }, text: id, time: "10:00", day: day)
  }

  func testAFewInARow() {
    let rows = TalkRow.all([said("a", who: "jo"), said("b", who: "jo"), said("c", who: "ellis"), said("d", me: true), said("e", me: true, day: "Today")])
    XCTAssertEqual(rows.map(\.first), [true, false, true, true, true])
    XCTAssertEqual(rows.map(\.last), [false, true, true, true, true])
    XCTAssertEqual(TalkRow.all([]), [])
    XCTAssertEqual(rows[0].spoken, "jo, a, 10:00")
    XCTAssertEqual(rows[3].spoken, "You, d, 10:00")
  }

  func testWhatHasCome() {
    let was = [said("b"), said("c")]
    XCTAssertEqual(TalkChange.of(was, was), .none)
    XCTAssertEqual(TalkChange.of(was, was + [said("d")]), .foot(mine: false))
    XCTAssertEqual(TalkChange.of(was, was + [said("d", me: true)]), .foot(mine: true))
    XCTAssertEqual(TalkChange.of(was, [said("a")] + was), .top)
    XCTAssertEqual(TalkChange.of(was, [said("c")]), .none, "one taken away")
    XCTAssertEqual(TalkChange.of(was, []), .none)
  }

  func testComingBackLaterIsAnother() {
    var a = said("a"), b = said("b"), c = said("c")
    a.time = "10:00"
    b.time = "10:04"
    c.time = "10:09"
    XCTAssertEqual(TalkRow.all([a, b, c]).map(\.first), [true, false, true])
    XCTAssertTrue(TalkRow.near("ten", "10:00"))
  }

  func testTypingIsntSaid() {
    let was = [said("b")], typing = TalkPart.Said(id: "typing", me: false, time: "", state: "Sam is typing")
    XCTAssertEqual(TalkChange.of(was, was + [typing]), .none)
    XCTAssertEqual(TalkChange.of(was + [typing], was + [said("c")]), .foot(mine: false))
    XCTAssertEqual(TalkRow.all(was + [typing]).map(\.last), [true, true])
    XCTAssertEqual(TalkRow.all([typing])[0].spoken, "Sam is typing")
  }

  func testAnInvitationIsAnswered() throws {
    XCTAssertEqual(PlanSaid.answer("yes:m7"), .yes)
    XCTAssertNil(PlanSaid.answer("keep:m7"))
    XCTAssertEqual(PlanSaid.shown(.yes, pressed: .no), .no)
    XCTAssertEqual(PlanSaid.shown(.yes, pressed: nil), .yes)
    for name in ["chat", "group"] {
      let plans = try paper(name).parts.flatMap { part -> [TalkPart.Plan] in if case .talk(let talk) = part.what { return talk.items.compactMap(\.plan) } else { return [] } }
      XCTAssertEqual(plans.count, 1, name)
      XCTAssertEqual(plans[0].acts?.compactMap { PlanSaid.answer($0.id) }, [.yes, .maybe, .no], name)
    }
  }

  func testWhatIsTypedIsKept() {
    XCTAssertEqual(Typed.now("", was: nil, said: "Hello"), "Hello")
    XCTAssertEqual(Typed.now("Hello", was: "Hello", said: nil), "", "they hadn’t touched it")
    XCTAssertEqual(Typed.now("Hello Sam", was: "Hello", said: nil), "Hello Sam")
    XCTAssertEqual(Typed.now("Mine", was: nil, said: "Theirs"), "Mine")
    XCTAssertNil(Typed.sends(" \n"))
    XCTAssertEqual(Typed.sends(" Ten?\n"), "Ten?")
  }
}
