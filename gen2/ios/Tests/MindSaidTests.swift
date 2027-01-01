import XCTest

/// A talk with Ask that’s carried on: the pages as they were drawn, what’s been said so far, how much of a day is seen, what turns white, and that every row can be read at the foot of every lake.
final class MindSaidTests: XCTestCase {
  private func paper(_ name: String) throws -> Paper {
    let at = try XCTUnwrap(Bundle(for: MindSaidTests.self).url(forResource: "paper-\(name)", withExtension: "json"))
    return try JSONDecoder().decode(Paper.self, from: Data(contentsOf: at))
  }
  private func talk(_ n: Int) throws -> MindPart { try XCTUnwrap(try paper("talk-\(n)").mind) }
  private func day(_ n: Int) throws -> MindDay {
    guard case .day(let day) = try talk(n).picture else { throw Missing() }
    return day
  }
  private struct Missing: Error {}
  private func pin(_ id: String, _ at: Double, _ kind: MindPin.Kind? = nil) -> MindPin { MindPin(id: id, at: at, time: "", glyph: "bike", face: nil, kind: kind) }
  private func made(_ pins: [MindPin], _ wet: [[Double]]? = nil) -> MindDay { MindDay(pins: pins, wet: wet, wetSaid: nil, up: 6, down: 20, says: "") }

  // MARK: - The pages

  func testEveryPageOfATalkIsRead() throws {
    for n in 1...13 {
      let its = try talk(n)
      XCTAssertTrue(its.hasLine, "\(n)")
      XCTAssertFalse(its.pill.line?.words.isEmpty ?? true, "\(n)")
      XCTAssertNotNil(its.pill.slot, "\(n)")
      XCTAssertNotNil(MindFootNow.of(its, hands: .rest, hasWords: false), "\(n)")
    }
    XCTAssertEqual(try talk(5).state, .done)
    XCTAssertEqual(try talk(12).state, .ready)
    // (it’s looking, and the answer it was asked about is all still there)
    let looks = try talk(13), first = try talk(1)
    XCTAssertEqual(looks.state, .look)
    XCTAssertEqual(looks.title, first.title)
    XCTAssertEqual(looks.picture, first.picture)
    XCTAssertEqual(looks.blocks, first.blocks)
    XCTAssertNotEqual(looks.asked, first.asked)
  }

  func testNothingsSaidSoFarUntilTheSecondThing() throws {
    for n in [1, 2, 3, 8, 9, 13] { XCTAssertNil(try talk(n).said, "\(n)") }
    let said = try XCTUnwrap(try talk(6).said)
    XCTAssertEqual(said.title, "Saturday")
    XCTAssertEqual(said.rows.map(\.isMarked), [nil, .kept, .unsent])
    XCTAssertEqual(said.rows.map { $0.on == true }, [false, false, true])
    XCTAssertEqual(said.fresh.label, "Start something new")
  }

  func testAMarkItDoesntKnowIsNone() throws {
    let row = try JSONDecoder().decode(MindSaidSoFar.Row.self, from: Data(#"{"id":"was:1","asked":"One","title":"Two","mark":"starred"}"#.utf8))
    XCTAssertNil(row.isMarked)
    XCTAssertEqual(MindSaidSums.spoken(row), "You said, One. Two.")
  }

  func testARowIsSaid() throws {
    let rows = try XCTUnwrap(try talk(6).said).rows
    XCTAssertEqual(rows.map(MindSaidSums.spoken), ["You said, Can I still get my long ride in? Yes, if you’re out by 7:20.", "You said, That’s early. A shorter one? Eight works. Kept.", "You said, Write to Ada. I’ll be there for the 11:32. Not sent yet."])
  }

  func testTheCornersMenuIsOpenedOut() throws {
    let acts = MindSaidSums.opened(try XCTUnwrap(try paper("talk-4").acts))
    XCTAssertEqual(acts.map(\.label), ["Start something new", "Ask that again", "Take a picture of something", "Choose a picture", "Earlier", "What Ask remembers"])
    XCTAssertTrue(acts.allSatisfy { $0.acts == nil })
  }

  // MARK: - The day

  func testHowLongItTakesIsReadOffItsRow() {
    let all: [(Double, String?, Double?)] = [
      (7.333, "80 km in 3 hours, home by 10:20", 10.333), (8, "62 km in 2 h 20, home by 10:20", 10.333), (8, "62 km in 2 h 20", 10.333), (7.333, "3 hours, was at ten", 10.333), (9, "1 hour", 10), (9, "45 min", 9.75), (9, "1 h 30 min, easy", 10.5),
      (18, "Until 21:30", 21.5), (9, "From Leeds", nil), (9, "62 km", nil), (9, nil, nil), (9, "Home by 8:00", nil), (9, "3 hours, was at 14:00", 12), (9, "inf hours", nil), (9, "nan h", nil), (9, "400 hours", nil), (9, "by 25:00", nil),
    ]
    for (from, words, end) in all {
      let got = MindSaidSums.over(from: from, words)
      if let end { XCTAssertEqual(got ?? -1, end, accuracy: 0.01, words ?? "nothing") } else { XCTAssertNil(got, words ?? "nothing") }
    }
  }

  func testOnlyWhatsLitHasItsLengthDrawn() throws {
    XCTAssertEqual(try MindSaidSums.overs(talk(1)).keys.sorted(), ["ride"])
    XCTAssertEqual(try XCTUnwrap(try MindSaidSums.overs(talk(4))["ride"]), 10.333, accuracy: 0.01)
    XCTAssertEqual(try MindSaidSums.overs(talk(7)), [:])
  }

  func testTheDayIsDrawnFromItsFirstThingToTheRain() throws {
    let its = MindSpan(try day(1))
    // (as it was drawn: from just before seven to about twenty to three)
    XCTAssertEqual(its.from, 6.95, accuracy: 0.06)
    XCTAssertEqual(its.to, 14.6, accuracy: 0.01)
    XCTAssertEqual(its.begins, 7.33, accuracy: 0.001)
    XCTAssertEqual(its.ends, 13, accuracy: 0.001)
    let arc = MindSpan.arc(wide: 390, rise: 85), top = arc.x(arc.noon)
    XCTAssertEqual(top / 390, 0.528, accuracy: 0.01)
    XCTAssertEqual(arc.y(arc.noon), 0, accuracy: 0.001)
    XCTAssertEqual(arc.y(its.on(its.from)), 85, accuracy: 0.5)
    XCTAssertEqual(arc.x(its.on(its.to)), 390, accuracy: 0.01)
    // (further on in the day is always further along)
    var last = -1.0
    for n in 0...40 {
      let x = arc.x(its.on(its.from + (its.to - its.from) * Double(n) / 40))
      XCTAssertGreaterThan(x, last)
      last = x
    }
  }

  func testAChangeInsideTheDayLeavesItWhereItWas() throws {
    let first = MindSpan(try day(1)), next = MindSpan(try day(4)).after(first), kept = MindSpan(try day(5)).after(next)
    for its in [next, kept] {
      XCTAssertEqual(its.from, first.from)
      XCTAssertEqual(its.to, first.to)
      // (the dots still set out from where it was)
      XCTAssertEqual(its.begins, first.begins)
    }
    let evening = MindSpan(made([pin("a", 18), pin("b", 21)]))
    XCTAssertEqual(evening.after(first), evening, "it’s another part of the day")
    XCTAssertEqual(first.after(nil), first)
  }

  func testAnyDayHasSomewhereToDraw() {
    let days = [
      made([]), made([], [[13, 20]]), made([pin("a", 9)]), made([pin("a", 0), pin("b", 29)]), made([pin("a", 9)], [[0, 24]]), made([pin("a", 9)], [[2, 5], [19, 21]]), made([pin("a", .infinity), pin("b", 9)], [[.nan, 4], [5, 3], [1]]),
      MindDay(pins: [], wet: nil, wetSaid: nil, up: .nan, down: .nan, says: ""),
    ]
    for day in days {
      let its = MindSpan(day)
      XCTAssertTrue(its.from.isFinite && its.to.isFinite && its.begins.isFinite && its.ends.isFinite, "\(its)")
      XCTAssertGreaterThanOrEqual(its.to - its.from, MindSpan.least)
      XCTAssertGreaterThanOrEqual(its.begins, its.from)
      XCTAssertLessThanOrEqual(its.ends, its.to)
      XCTAssertLessThanOrEqual(its.begins, its.ends)
      for pin in day.pins where pin.at.isFinite { XCTAssertTrue(pin.at >= its.from && pin.at <= its.to) }
    }
    // (rain all day is seen from the first thing, and begins there)
    XCTAssertGreaterThan(MindSpan(days[4]).from, 6)
  }

  func testTheRainsWordsAreOverTheLineAndClearOfEveryPin() throws {
    for wide in [335.0, 353, 361, 396, 600] {
      for n in [1, 4] {
        let its = MindSpan(try day(n)), arc = MindSpan.arc(wide: wide, rise: 85), size = (wide: 118.0, tall: 22.0)
        let pins = try day(n).pins.map { (x: arc.x(its.on($0.at)), y: arc.y(its.on($0.at)), reach: 22.0) }
        let at = MindSaidSums.words(from: its.on(13), to: its.on(its.to), size: size, arc: arc, pins: pins, room: 60)
        XCTAssertLessThanOrEqual(at.x + size.wide / 2, wide + 0.01, "\(wide)")
        XCTAssertGreaterThanOrEqual(at.x - size.wide / 2, 0)
        XCTAssertGreaterThanOrEqual(at.y - size.tall / 2, -60)
        for pin in pins { XCTAssertFalse(abs(pin.x - at.x) < size.wide / 2 + pin.reach && abs(pin.y - at.y) < size.tall / 2 + pin.reach, "\(wide) \(n)") }
        // (nor does the line go through them)
        for x in stride(from: at.x - size.wide / 2, through: at.x + size.wide / 2, by: 4) { XCTAssertGreaterThan(arc.y(arc.hour(x: x)), at.y + size.tall / 2, "\(wide)") }
      }
    }
  }

  // MARK: - A session

  func testASessionsPartsAreInMinutes() {
    XCTAssertEqual(MindSaidSums.minutes([0.17, 0.75, 0.08], says: "Its parts, from the warm-up to the cool-down, 1 hour in all."), [10, 45, 5])
    XCTAssertEqual(MindSaidSums.minutes([0.25, 0.5, 0.25], says: "Its parts, from the warm-up to the cool-down, 1 h 20 min in all."), [20, 40, 20])
    XCTAssertNil(MindSaidSums.minutes([0.5, 0.5], says: "Its parts"))
    XCTAssertNil(MindSaidSums.minutes([0.5, 0.1], says: "Two parts, 1 hour in all."))
    XCTAssertNil(MindSaidSums.minutes([], says: "Nothing, 1 hour in all."))
    XCTAssertTrue(MindSaidSums.isGentle([MindPiece(wide: 1, high: 0.3, zone: 2)]))
    XCTAssertFalse(MindSaidSums.isGentle([MindPiece(wide: 0.5, high: 0.3, zone: 2), MindPiece(wide: 0.5, high: 0.9, zone: 5)]))
    XCTAssertFalse(MindSaidSums.isGentle([]))
  }

  // MARK: - Where things are

  func testRowsSitByTheFootAndWhatsReadFollowsTheTitle() throws {
    for n in [1, 4, 5, 7, 8, 9] { XCTAssertTrue(MindSaidSums.isLow(try talk(n).blocks), "\(n)") }
    XCTAssertFalse(MindSaidSums.isLow(try talk(6).blocks))
    XCTAssertFalse(MindSaidSums.isLow([]))
  }

  func testATitleBeingWrittenIsOneTitle() {
    XCTAssertFalse(MindSaidSums.isAnother("Eight", "Eight works"))
    XCTAssertFalse(MindSaidSums.isAnother("Eight works", "Eight works"))
    XCTAssertFalse(MindSaidSums.isAnother(nil, "Eight works"))
    XCTAssertTrue(MindSaidSums.isAnother("Yes, if you’re out by 7:20", "Eight works"))
  }

  func testWhatsLitIsSeenAsTheyType() {
    XCTAssertEqual(MindSaidSums.scrolled(lit: 400, tall: 500), 0)
    XCTAssertEqual(MindSaidSums.scrolled(lit: 600, tall: 500), 132)
    XCTAssertEqual(MindSaidSums.scrolled(lit: nil, tall: 500), 0)
  }

  func testTheSheetIsNeverAllOfTheScreenNorLessThanHalf() {
    XCTAssertEqual(MindSaidSums.sheet(200, of: 900), 468)
    XCTAssertEqual(MindSaidSums.sheet(600, of: 900), 600)
    XCTAssertEqual(MindSaidSums.sheet(4000, of: 900), 792)
  }

  func testTheTimesHaveRoom() {
    XCTAssertEqual(MindSaidSums.column(["7:20", "11:10"]), 70)
    XCTAssertEqual(MindSaidSums.column(["Mon"]), 56)
    XCTAssertEqual(MindSaidSums.column(["Wed 14:30", "Mon"]), 98)
    XCTAssertEqual(MindSaidSums.column([]), 56)
    XCTAssertEqual(MindSaidSums.column(["Wed 21 Apr, 14:30"]), 106)
  }

  // MARK: - Colours

  func testWhatsLitTurnsWhiteForGood() {
    for still in [false, true] {
      XCTAssertEqual(MindSaidSums.turned(0, still: still), MindSaidSums.gold)
      let end = MindSaidSums.turned(1, still: still)
      XCTAssertEqual(end.red, MindSaidSums.white.red, accuracy: 0.001)
      XCTAssertEqual(end.blue, MindSaidSums.white.blue, accuracy: 0.001)
      // (only ever lighter on the way)
      var blue = 0.0
      for n in 0...20 {
        let now = MindSaidSums.turned(Double(n) / 20, still: still)
        XCTAssertGreaterThanOrEqual(now.blue, blue)
        blue = now.blue
      }
    }
    XCTAssertEqual(MindSaidSums.turned(7), MindSaidSums.turned(1))
  }

  /// The lightest there is of each of the lakes, by how far down the screen it is, from the lakes’ own pictures. The dusk over them (AskDusk) is .55 in broad day and .34 otherwise.
  func testEveryRowCanBeReadOnEveryLake() {
    let lakes: [(name: String, dusk: Double, at: [Double: Int])] = [
      ("midday", 0.55, [0.55: 0x9d929a, 0.6: 0xa69d9c, 0.7: 0xa39498, 0.8: 0x948c90, 0.85: 0xa6b3c4, 0.9: 0x9facbb, 0.95: 0x96a2ad]), ("mist", 0.55, [0.55: 0xcad4dd, 0.6: 0xc7d1da, 0.65: 0xbecbd4, 0.7: 0xafbdca, 0.8: 0x8fa4b4, 0.9: 0x7c909e]),
      ("evening", 0.34, [0.55: 0x955b48, 0.6: 0x915846, 0.7: 0x864f41, 0.8: 0x6b443e, 0.85: 0xd1a78a, 0.9: 0xb08580, 0.95: 0xc3917b]), ("sunset", 0.34, [0.55: 0x794637, 0.65: 0xcb9a79, 0.7: 0xc89573, 0.75: 0xb47d5e, 0.8: 0xa56e4f]), ("dusk", 0.34, [0.55: 0xc28eae, 0.95: 0x946b8a]),
      // (and one that’s whiter than any of them)
      ("snow", 0.55, [0.55: 0xffffff, 0.7: 0xffffff, 0.95: 0xffffff]),
    ]
    let dusk = MindSaidSums.Ink(0.05, 0.05, 0.13)
    for lake in lakes {
      for (at, light) in lake.at {
        // (its own shade under the letters isn’t counted, so it’s better than this)
        let under = MindSaidSums.Ink(light).to(dusk, lake.dusk).to(MindSaidSums.dark, MindSaidSums.shaded(at))
        for (what, ink) in [("detail", under.to(MindSaidSums.Ink(0xffffff), 0.84)), ("time", MindSaidSums.gold), ("kept", MindSaidSums.white)] {
          XCTAssertGreaterThanOrEqual(MindSaidSums.contrast(ink, under), 4.5, "\(what) on \(lake.name) at \(at)")
        }
      }
    }
  }

  // MARK: - What’s been kept

  /// The page as it was kept, with something else being asked of it.
  private func asked(_ n: Int, _ more: [String: Any]) throws -> MindPart {
    let at = try XCTUnwrap(Bundle(for: MindSaidTests.self).url(forResource: "paper-talk-\(n)", withExtension: "json"))
    var whole = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: at)) as? [String: Any])
    var parts = try XCTUnwrap(whole["parts"] as? [[String: Any]])
    parts[0].merge(more) { _, new in new }
    whole["parts"] = parts
    return try XCTUnwrap(try JSONDecoder().decode(Paper.self, from: JSONSerialization.data(withJSONObject: whole)).mind)
  }

  func testWhatsKeptStaysWhiteWhileMoreIsAskedOfIt() throws {
    XCTAssertTrue(MindSaidSums.isKept(try talk(5)))
    for n in [1, 4, 6, 13] { XCTAssertFalse(MindSaidSums.isKept(try talk(n)), "\(n)") }
    XCTAssertTrue(MindSaidSums.isKept(try asked(5, ["state": "look", "kept": true])))
    // (and with a web that doesn’t say so it’s as it was)
    XCTAssertFalse(MindSaidSums.isKept(try asked(5, ["state": "look"])))
  }

  func testWhatWasKeptStillMarksItsOwnThing() throws {
    guard case .day(let day) = try talk(5).picture else { throw Missing() }
    XCTAssertEqual(day.pins.filter { $0.kind == .new }.map(\.id), ["ride"])
    XCTAssertTrue(day.pins.allSatisfy { $0.kind != .was })
  }

  func testItsFeltOnceWhenItsKeptAndNotWhenItsComeBackTo() {
    XCTAssertTrue(MindSaidSums.isNewlyKept(.made, .done, wasKeeping: true, hasLine: true))
    XCTAssertFalse(MindSaidSums.isNewlyKept(.look, .done, wasKeeping: false, hasLine: true))
    XCTAssertFalse(MindSaidSums.isNewlyKept(.made, .done, wasKeeping: false, hasLine: true))
    XCTAssertFalse(MindSaidSums.isNewlyKept(.done, .done, wasKeeping: true, hasLine: true))
    // (an app’s page without the line, as it always was)
    XCTAssertTrue(MindSaidSums.isNewlyKept(.made, .done, wasKeeping: false, hasLine: false))
  }

  func testTheirWordsGoWithThePicture() {
    XCTAssertTrue(MindSaidSums.wentWith("what is this", asked: "what is this"))
    XCTAssertTrue(MindSaidSums.wentWith(" what  is\nthis ", asked: "what is this"))
    XCTAssertTrue(MindSaidSums.wentWith("and this", asked: "What is that? and this"))
    XCTAssertTrue(MindSaidSums.wentWith("what is this and where would I find another", asked: "what is this and where…"))
    XCTAssertFalse(MindSaidSums.wentWith("what is this", asked: "What’s in this picture?"))
    XCTAssertFalse(MindSaidSums.wentWith("", asked: "what is this"))
    XCTAssertFalse(MindSaidSums.wentWith("what is this", asked: nil))
  }

  func testItsLighterAtTheFootThanItWas() {
    XCTAssertEqual(MindSaidSums.shaded(0.2), 0)
    XCTAssertEqual(MindSaidSums.shaded(0.66), 0.5, accuracy: 0.001)
    XCTAssertEqual(MindSaidSums.shaded(1), 0.66, accuracy: 0.001)
    XCTAssertEqual(MindSaidSums.contrast(MindSaidSums.Ink(0xffffff), MindSaidSums.Ink(0x000000)), 21, accuracy: 0.01)
  }

  // MARK: - How they are

  func testHowTheyAreIsReadAndOnlyWhereItsSaid() throws {
    for name in ["how-ill", "how-hurt", "how-easy", "how-rest", "how-worse", "talk-8"] {
      let how = try XCTUnwrap(try paper(name).mind?.how, name)
      XCTAssertTrue(how.heard.hasPrefix("How you are: "), name)
      XCTAssertFalse(how.says.isEmpty, name)
    }
    // (a question, and somebody who’s better, have none; and nor has any page of a web from before it)
    for name in ["how-ask", "how-open", "how-better", "talk-1", "talk-6"] { XCTAssertNil(try XCTUnwrap(try paper(name).mind, name).how, name) }
  }

  func testTheTwoWaysAreEqual() throws {
    for name in ["how-ill", "how-hurt", "how-ask", "how-open"] {
      let its = try XCTUnwrap(try paper(name).mind, name)
      guard case .quiet(let two)? = its.pill.slot else { return XCTFail(name) }
      XCTAssertEqual(two.count, 2, name)
      XCTAssertNil(its.pill.keep, name)
    }
  }

  func testHowTheyAreIsLeftOutWhereItCantBeRead() throws {
    let was = try talk(8)
    for bad: Any in [["says": "Not well"], ["heard": "How you are: not well"], "Not well", 4, [String](), NSNull()] {
      let its = try asked(8, ["how": bad])
      XCTAssertNil(its.how, "\(bad)")
      XCTAssertEqual(its.title, was.title)
      XCTAssertEqual(its.blocks, was.blocks)
      XCTAssertEqual(its.pill, was.pill)
    }
  }
}
