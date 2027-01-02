import XCTest

/// The rebuilt pages’ parts: what the web says of each is read whole, and everything on a picture is where a finger would look for it.
final class DeepTests: XCTestCase {
  private func file(_ name: String) throws -> [String: Any] {
    let at = try XCTUnwrap(Bundle(for: DeepTests.self).url(forResource: "paper-\(name)", withExtension: "json"), name)
    return try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: at)) as? [String: Any], name)
  }
  private func paper(_ name: String) throws -> Paper { try Paper.read(try file(name)) }
  private func charts(_ paper: Paper) -> [DeepPart] {
    paper.parts.compactMap { part in
      if case .deep(.chart(let its)) = part.what { return its }
      if case .deep(.ask(let ask)) = part.what, case .hills(let its) = ask.answer { return its }
      return nil
    }
  }
  private let kit = ["kit-curve", "kit-twin", "kit-ribbon", "kit-usual", "kit-steps", "kit-blocks", "kit-dots", "kit-hills", "kit-bests", "kit-session", "kit-month", "kit-write", "kit-write-none"]
  private let asks = ["one-days", "one-wheel", "one-choice", "one-date", "one-find", "one-hills", "one-words", "one-making"]
  private let trainings = ["deep-training", "deep-training-none", "deep-training-first", "deep-training-late", "deep-training-long"]
  /// What the numbers mean: Power, the year, what they can hold, Explore, Heart, each effort, and a race against its plan.
  private let looks = [
    "deep-against", "deep-against-late", "deep-against-none", "deep-beats", "deep-efforts", "deep-efforts-first", "deep-efforts-late", "deep-efforts-long", "deep-efforts-none",
    "deep-engine", "deep-engine-first", "deep-engine-late", "deep-engine-long", "deep-engine-none", "deep-explore", "deep-explore-dots", "deep-explore-first", "deep-explore-late",
    "deep-explore-long", "deep-explore-none", "deep-heart", "deep-heart-first", "deep-heart-late", "deep-heart-long", "deep-heart-none", "deep-heart-nothing", "deep-pace",
    "deep-power", "deep-power-first", "deep-power-late", "deep-power-long", "deep-power-none", "deep-records", "deep-records-none", "deep-year", "deep-year-first",
    "deep-year-late", "deep-year-long", "deep-year-none", "deep-year-now",
    "deep-lap", "deep-lap-first", "deep-lap-long", "deep-beside", "deep-beside-lost", "deep-beside-none",
  ]

  /// What a session to come, its plan and its sheets are as somebody’s own (deep-session.ts and its like).
  private let doings = [
    "deep-session", "deep-session-first", "deep-session-done", "deep-session-strength", "deep-session-none", "deep-session-late", "deep-session-long",
    "deep-what-if", "deep-what-if-race", "deep-what-if-first", "deep-what-if-none", "deep-what-if-late", "deep-what-if-long",
    "deep-plan-new", "deep-plan-new-first", "deep-plan-new-days", "deep-plan-new-none", "deep-plan-new-late", "deep-plan-new-long", "deep-plan-new-clash",
    "deep-write", "deep-write-first", "deep-write-none", "deep-write-late", "deep-write-long",
    "deep-month", "deep-month-first", "deep-month-none", "deep-month-late", "deep-month-long",
    "deep-numbers-first", "deep-numbers-weight",
    "deep-older", "deep-older-going", "deep-older-none", "deep-older-stuck", "deep-older-long",
  ]

  func testTheyAreAllDrawn() throws {
    for name in kit + trainings + looks + doings {
      let one = try paper(name)
      XCTAssertFalse(one.hasMore, name)
      // (one that couldn’t be had is only words and a way to try again)
      XCTAssertEqual(one.isDeep || one.ask != nil, !name.hasSuffix("-late") || name == "deep-against-late", name)
      XCTAssertEqual(Set(one.parts.map(\.id)).count, one.parts.count, name)
    }
    for name in asks { XCTAssertNotNil(try paper(name).ask, name) }
    for name in ["rows-folder", "rows-none", "rows-chosen"] { XCTAssertNotNil(try paper(name).long, name) }
    XCTAssertTrue(NativePaths.isMade("/fitness/progress/training"))
    for path in ["/fitness/progress/power", "/fitness/progress/engine", "/fitness/progress/explore", "/fitness/progress/heart", "/fitness/progress/year/2026", "/fitness/activities/itm_1/review", "/fitness/you", "/fitness/ride",
                 "/fitness/session/itm_1", "/fitness/workouts/new", "/fitness/plan/new", "/fitness/season/what-if"] {
      XCTAssertTrue(NativePaths.isMade(path), path)
    }
    XCTAssertEqual(NativePaths.says, 14)
  }

  private func month() throws -> DeepMonthPart {
    for part in try paper("kit-month").parts { if case .deep(.month(let its)) = part.what { return its } }
    throw CocoaError(.coderReadCorrupt)
  }
  private func write(_ name: String = "kit-write") throws -> DeepWritePart {
    for part in try paper(name).parts { if case .deep(.write(let its)) = part.what { return its } }
    throw CocoaError(.coderReadCorrupt)
  }

  func testASessionIsCarriedThroughAMonth() throws {
    let its = try month()
    func at(_ x: Double, _ y: Double) -> DeepMonthPart.Day? { HandSums.day(its, x: x, y: y, wide: 350, head: 24, row: 60) }
    XCTAssertEqual(at(0, 0)?.day, "2026-11-30")
    XCTAssertEqual(at(349.9, 83.9)?.day, "2026-12-06")
    XCTAssertEqual(at(175, 84)?.day, "2026-12-10", "the next week begins where the last ends")
    XCTAssertNil(at(-1, 10))
    XCTAssertNil(at(350, 10))
    XCTAssertNil(at(10, -1))
    XCTAssertNil(at(10, 84 * 6))
    for (w, week) in its.weeks.enumerated() {
      for (d, day) in week.days.enumerated() {
        let place = try XCTUnwrap(HandSums.place(its, of: day.day))
        XCTAssertEqual([place.week, place.day], [w, d])
        XCTAssertEqual(at(Double(d) * 50 + 25, Double(w) * 84 + 50), day)
      }
    }
    let all = its.weeks.flatMap(\.days), held = try XCTUnwrap(all.first { $0.today == true })
    XCTAssertFalse(HandSums.lands(held, held), "it’s there already")
    XCTAssertFalse(HandSums.lands(held, all[0]), "that’s been")
    XCTAssertFalse(HandSums.lands(held, nil))
    XCTAssertFalse(HandSums.lands(all[1], held), "what’s been done stays where it was")
    let friday = try XCTUnwrap(all.first { $0.day == "2026-12-25" }), saturday = try XCTUnwrap(all.first { $0.day == "2026-12-26" })
    XCTAssertTrue(HandSums.lands(held, friday))
    XCTAssertEqual(HandSums.over(held, friday).says, "Friday 25 December")
    XCTAssertNil(HandSums.over(held, friday).clash)
    XCTAssertEqual(HandSums.over(held, saturday).clash, "The day after would be hard as well")
    XCTAssertEqual(HandSums.places(its, from: held).map(\.day).first, "2026-12-25")
    XCTAssertEqual(HandSums.places(its, from: held).count, 10)
  }

  func testASessionIsWrittenByItsShape() throws {
    let its = try write(), scale = HandSums.scale(its, its.items, wide: 300), blocks = HandSums.blocks(its, its.items, scale: scale)
    XCTAssertEqual(blocks.count, its.items.count)
    XCTAssertEqual(blocks.last.map { $0.x + $0.wide } ?? 0, 300, accuracy: 0.001)
    for (n, one) in blocks.enumerated() { XCTAssertEqual(HandSums.near(one.x + one.wide / 2, blocks), n) }
    XCTAssertEqual(HandSums.near(-5, blocks), 0)
    XCTAssertEqual(HandSums.near(999, blocks), blocks.count - 1)
    XCTAssertNil(HandSums.near(1, []))

    // its edge, its top, and anywhere else
    XCTAssertEqual(HandSums.grip(blocks[0].x + 4, blocks, picked: 0), .top)
    XCTAssertEqual(HandSums.grip(blocks[0].x + blocks[0].wide - 2, blocks, picked: 0), .edge)
    XCTAssertEqual(HandSums.grip(blocks[0].x + blocks[0].wide + 60, blocks, picked: 0), .along)
    XCTAssertEqual(HandSums.grip(4, blocks, picked: nil), .along)
    for (n, one) in blocks.enumerated() { XCTAssertEqual(HandSums.grip(one.x + 1, blocks, picked: n), .top, "\(n) has no top to take hold of") }

    // four minutes, pulled out by two of them, is six. The third time round each of the three has grown by then
    let on = try XCTUnwrap(its.items.first { $0.id == "on" }), third = 5
    XCTAssertEqual(its.items[third].id, "on")
    XCTAssertEqual(HandSums.times(its.items, upTo: third), 3)
    XCTAssertEqual(its.lengths[HandSums.length(its, on, by: 2 * scale, scale: scale, times: 1)].mins, 6)
    XCTAssertEqual(its.lengths[HandSums.length(its, on, by: 6 * scale, scale: scale, times: 3)].mins, 6)
    XCTAssertEqual(HandSums.length(its, on, by: -9999, scale: scale, times: 1), 0)
    XCTAssertEqual(HandSums.length(its, on, by: 9999, scale: scale, times: 1), its.lengths.count - 1)

    // up and down, both ends together, and no further than there is
    let up = its.items[0], top = its.levels.count - 1
    XCTAssertEqual(HandSums.level(its, on, by: 0).from, on.from)
    XCTAssertNil(HandSums.level(its, on, by: 0.1).to)
    XCTAssertGreaterThan(HandSums.level(its, on, by: 0.1).from, on.from)
    XCTAssertEqual(HandSums.level(its, up, by: 5).to, top)
    XCTAssertEqual(HandSums.level(its, up, by: 5).from, top - 5)
    XCTAssertEqual(HandSums.level(its, up, by: -5).from, 0)
    XCTAssertEqual(HandSums.level(its, its.items[its.items.count - 1], by: -5).to, 0)

    // it’s the same step wherever it is, and what’s told of it is where it is in the lists
    var now = on
    now.length = 5
    let put = HandSums.put(now, in: its.items)
    XCTAssertEqual(put.filter { $0 == now }.count, 4)
    XCTAssertEqual(put.count, its.items.count)
    XCTAssertEqual(HandSums.told(now), "set:on:5:14:14")
    XCTAssertEqual(HandSums.told(up), "set:up:9:0:5")
    XCTAssertEqual(HandSums.each(its.items).map(\.times), [1, 4, 4, 1])
    XCTAssertEqual(HandSums.lengthSaid(its, on), "4 min")
    XCTAssertEqual(HandSums.levelSaid(its, on), "294 W")
    XCTAssertEqual(HandSums.levelSaid(its, up), "123 W to 184 W")
    let none = try write("kit-write-none")
    XCTAssertTrue(HandSums.blocks(none, [], scale: HandSums.scale(none, [], wide: 300)).isEmpty)
  }

  func testAStepThatIsNoLengthItHasIsNotDrawn() throws {
    var all = try file("kit-write"), parts = try XCTUnwrap(all["parts"] as? [[String: Any]])
    var items = try XCTUnwrap(parts[0]["items"] as? [[String: Any]])
    items[1]["length"] = 99
    parts[0]["items"] = items
    all["parts"] = parts
    XCTAssertTrue(try Paper.read(all).hasMore)
  }

  func testEachSheetHasItsShape() throws {
    for shape in SheetShape.allCases { XCTAssertEqual(try paper("sheet-\(shape.rawValue)").shape, shape) }
    // (one that’s not known is laid out as it was, and not lost)
    var later = try file("sheet-q")
    later["shape"] = "z"
    let its = try Paper.read(later)
    XCTAssertNil(its.shape)
    XCTAssertEqual(its.title, "Delete this draft?")
  }

  func testAShortQuestionIsTheIphonesOwn() throws {
    let ask = try paper("sheet-q"), form = try paper("sheet-f")
    var its = AskedSums()
    its.comes(ask)
    XCTAssertEqual(its.way, .alert)
    XCTAssertEqual(AskedSums.words(ask), "It’s to Hollin Plumbing. It can’t be brought back.")
    XCTAssertEqual(AskedSums.leaves(AskedSums.acts(ask)), "keep")
    // answered, and it’s gone once the web says so
    its.answered()
    XCTAssertEqual(its.way, .waits)
    its.comes(nil)
    XCTAssertEqual(its.way, AskedSums.Way.none)
    // being done, and then it couldn’t be: what it says is in a sheet, and never an alert again
    its.comes(ask)
    its.answered()
    var busy = ask
    busy.parts = ask.parts.map { part in
      guard case .acts(var acts) = part.what else { return part }
      for n in acts.acts.indices { acts.acts[n].off = true }
      return Part(id: part.id, .acts(acts))
    }
    XCTAssertTrue(AskedSums.isBusy(busy))
    its.comes(busy)
    XCTAssertEqual(its.way, .waits)
    its.comes(ask)
    XCTAssertEqual(its.way, .sheet)
    its.comes(form)
    XCTAssertEqual(its.way, .sheet)
    // nothing said at all
    var still = AskedSums()
    still.comes(ask)
    still.answered()
    still.waited()
    XCTAssertEqual(still.way, .sheet)
    still.waited()
    XCTAssertEqual(still.way, .sheet)
    for shape in SheetShape.allCases where shape != .ask { XCTAssertFalse(AskedSums.isShort(try paper("sheet-\(shape.rawValue)"))) }
    var long = ask
    long.title = ""
    XCTAssertFalse(AskedSums.isShort(long))
  }

  func testAPictureWhoseListsDoNotGoTogetherIsNotDrawn() throws {
    var all = try file("kit-curve"), parts = try XCTUnwrap(all["parts"] as? [[String: Any]])
    var stops = try XCTUnwrap(parts[0]["stops"] as? [[String: Any]])
    stops[2]["values"] = [0.5]
    parts[0]["stops"] = stops
    all["parts"] = parts
    // (the page goes on without it)
    let its = try Paper.read(all)
    XCTAssertTrue(its.hasMore)
    XCTAssertTrue(charts(its).isEmpty)
    XCTAssertGreaterThan(its.parts.count, 1)
  }

  func testAFingerFindsWhatItIsOn() throws {
    for name in kit + trainings + doings + ["one-hills"] {
      for part in charts(try paper(name)) {
        for wide in [375.0, 440, 640] {
          let room = LensRoom(part, wide: wide, tall: 300)
          for i in part.stops.indices {
            XCTAssertEqual(room.stop(room.home(i)), i, "\(name), \(i) at \(wide)")
            let lens = room.x(place: room.home(i))
            if part.mark != .blocks { XCTAssertTrue(lens - room.lensWide / 2 >= 0 && lens + room.lensWide / 2 <= wide, "\(name), \(i) at \(wide): \(lens)") }
          }
          // (a scatter’s are in the order of their weeks, and not of where they are)
          if part.mark == .dots { continue }
          XCTAssertEqual(room.stop(room.place(finger: -40)), 0, name)
          XCTAssertEqual(room.stop(room.place(finger: wide + 40)), max(0, part.stops.count - 1), name)
        }
      }
    }
  }

  /// Where everything is on each of the pictures, as they were drawn at 440 across.
  func testEachPictureStandsAsItWasDrawn() throws {
    func room(_ name: String, tall: Double, top: Bool? = nil) throws -> LensRoom {
      var part = try XCTUnwrap(charts(try paper(name)).first)
      if top == false { for i in part.stops.indices { part.stops[i].top = nil } }
      return LensRoom(part, wide: 440, tall: tall)
    }
    func stands(_ its: LensRoom) -> [Double] { [its.foot, its.ground, its.lensTop, its.lensTop + its.lensTall, its.words] }
    XCTAssertEqual(stands(try room("deep-training", tall: 300)), [268, 268, 32, 280, 286])
    XCTAssertEqual(stands(try room("deep-power", tall: 312)), [262, 282, 40, 280, 288])
    XCTAssertEqual(stands(try room("deep-year", tall: 222)), [190, 190, 4, 222, 196])
    XCTAssertEqual(stands(try room("deep-heart", tall: 266)), [216, 234, 66, 238, 244])
    XCTAssertEqual(stands(try room("deep-engine", tall: 308)), [262, 274, 62, 278, 286])
    let efforts = try room("deep-efforts", tall: 262), session = try room("deep-session", tall: 290)
    XCTAssertEqual([efforts.foot, efforts.lensTop, efforts.lensTop + efforts.lensTall], [249, 6, 266])
    XCTAssertEqual([session.foot, session.lensTop, session.lensTop + session.lensTall, session.label], [277, 42, 294, 14])
    let year = try room("deep-year", tall: 222)
    XCTAssertEqual(year.x(bar: 0, place: 6), 29.6, accuracy: 1)
    XCTAssertEqual(year.bar, 29.1, accuracy: 0.5)
    XCTAssertEqual(year.lensWide, 46, accuracy: 0.6)
    // (the ranges go on past the day it’s about, and the day’s in from the edge)
    let hills = try room("deep-what-if", tall: 300)
    XCTAssertEqual(hills.x(at: 1), 380)
    XCTAssertEqual(hills.lines([0.2, 0.5]).last?.last?.x, 448)
  }

  func testTheLensIsNeverUnderItsOwnStep() throws {
    var part = try XCTUnwrap(charts(try paper("deep-engine")).first)
    let usual = LensRoom(part, wide: 440, tall: 308)
    part.stops[1].values = [0.88]
    let high = LensRoom(part, wide: 440, tall: 308)
    XCTAssertTrue(high.lensTop < usual.lensTop)
    XCTAssertTrue(high.lensTop < high.y(0.88))
    XCTAssertGreaterThanOrEqual(high.label, 0)
    // (and the last of them goes on to today)
    let end = try XCTUnwrap(part.until), treads = usual.treads(part.stops.map { $0.values.first ?? nil })
    XCTAssertEqual(try XCTUnwrap(treads.last).x, usual.x(at: end), accuracy: 0.01)
  }

  func testWhatIsLeftOfAStep() throws {
    let part = try XCTUnwrap(charts(try paper("deep-session")).first), its = part.stops[part.home]
    XCTAssertEqual(LensSums.left(its.left, along: 0), "4 min left")
    XCTAssertEqual(LensSums.left(its.left, along: 0.3), "3 min left")
    XCTAssertEqual(LensSums.left(its.left, along: 1), "1 min left")
    XCTAssertNil(LensSums.left(nil, along: 0.3))
    XCTAssertEqual(its.beside, "4 min")
    XCTAssertEqual(part.facts?.map(\.label).prefix(3), ["Hard", "Easy", "Load"])
    XCTAssertEqual(try XCTUnwrap(charts(try paper("deep-year")).first).pick?.items.map(\.label), ["Distance", "Climbing", "Time"])
  }

  func testBarsStandAsideAndStayInOrder() throws {
    let part = try XCTUnwrap(charts(try paper("deep-training")).first)
    for count in [1, 2, 5, 12, 26] {
      var its = part
      its.stops = Array(part.stops.prefix(count))
      for (i, _) in its.stops.enumerated() { its.stops[i].at = count > 1 ? Double(i) / Double(count - 1) : 0 }
      for wide in [375.0, 390, 440] {
        let room = LensRoom(its, wide: wide, tall: 300)
        for place in stride(from: 0, through: Double(count - 1), by: 0.25) {
          let all = (0..<count).map { room.x(bar: $0, place: place) }
          for (a, b) in zip(all, all.dropFirst()) { XCTAssertGreaterThan(b - a, room.bar, "\(count) at \(place)") }
          XCTAssertEqual(room.place(finger: room.x(place: place)), place, accuracy: 0.01)
          XCTAssertGreaterThanOrEqual(all.first ?? 99, 15.9)
          XCTAssertLessThanOrEqual(all.last ?? 0, wide - 15.9)
        }
      }
    }
  }

  func testNothingIsDrawnOffItsPicture() throws {
    for name in kit + trainings + looks + doings {
      for part in charts(try paper(name)) {
        let room = LensRoom(part, wide: 390, tall: part.tall ?? 300)
        for stop in part.stops {
          for piece in room.pieces(stop.values) where part.mark == .bars {
            XCTAssertGreaterThanOrEqual(piece.y, room.top - 0.01, name)
            XCTAssertLessThanOrEqual(piece.y + piece.tall, room.foot + 0.01, name)
          }
        }
        // (a figure over it never meets what’s under it)
        if part.inside == true, let most = part.stops.filter({ LensSums.isLeft(part) ? $0.at <= 0.42 : $0.at >= 0.58 }).flatMap({ $0.values.compactMap { $0 } }).max() { XCTAssertGreaterThanOrEqual(room.y(most), LensSums.figure - 0.5, name) }
      }
    }
  }

  func testNothingAtAllStillHasItsPlace() {
    let its = LensRoom(DeepPart(mark: .bars, name: "", inks: [0.3, 0.6], stops: [], rest: "", axis: [], figs: [], title: "", scale: .init(low: 0, high: 1, unit: "hours")), wide: 390, tall: 300)
    XCTAssertEqual(its.pieces([0, nil]).map(\.part), [-1])
    XCTAssertEqual(its.pieces([0.5, 0.25]).count, 2)
  }

  func testWordsThatWouldTouchAreLeftOut() {
    XCTAssertEqual(LensSums.kept([(20, 40), (200, 60), (230, 50), (400, 60)], lens: (410, 50), within: 440), [0, 1])
    XCTAssertEqual(LensSums.kept([(20, 40), (200, 60)], lens: nil, within: 440), [0, 1])
    XCTAssertEqual(LensSums.kept([(20, 40)], lens: (30, 50), within: 440), [])
  }

  func testADayIsPulledUpAndLetGoOf() {
    XCTAssertEqual(LensSums.steps(up: 4, tall: 320, most: 16), 0)
    XCTAssertEqual(LensSums.steps(up: 11, tall: 320, most: 16), 1)
    XCTAssertEqual(LensSums.steps(up: 200, tall: 320, most: 16), 10)
    XCTAssertEqual(LensSums.steps(up: 900, tall: 320, most: 16), 16)
    XCTAssertEqual(LensSums.steps(up: -50, tall: 320, most: 16), 0)
    XCTAssertEqual(LensSums.week(["mon", "tue"], [3, 0]), "mon:3,tue:0")
  }

  /// A finger on most of the picture scrolls the page. Only a bar, its name and just over it are held.
  func testOnlyABarAndItsFootAreTakenHoldOf() {
    XCTAssertTrue(LensSums.holds(0, up: 20, tall: 320, most: 16))
    XCTAssertTrue(LensSums.holds(0, up: -30, tall: 320, most: 16))
    XCTAssertFalse(LensSums.holds(0, up: 90, tall: 320, most: 16))
    XCTAssertTrue(LensSums.holds(8, up: 200, tall: 320, most: 16))
    XCTAssertFalse(LensSums.holds(8, up: 260, tall: 320, most: 16))
    XCTAssertFalse(LensSums.holds(8, up: 20, tall: 320, most: 0))
  }

  func testABarGoesAsFarAsTheFingerDoes() {
    XCTAssertEqual(LensSums.pulled(8, up: 40, by: 2, tall: 320, most: 16), 8)
    XCTAssertEqual(LensSums.pulled(8, up: 40, by: 60, tall: 320, most: 16), 11)
    XCTAssertEqual(LensSums.pulled(8, up: 160, by: -60, tall: 320, most: 16), 5)
    XCTAssertEqual(LensSums.pulled(8, up: -10, by: 20, tall: 320, most: 16), 9)
    XCTAssertEqual(LensSums.pulled(8, up: 60, by: -52, tall: 320, most: 16), 0)
    XCTAssertEqual(LensSums.pulled(0, up: 20, by: 140, tall: 320, most: 16), 8)
    XCTAssertEqual(LensSums.pulled(16, up: 300, by: 200, tall: 320, most: 16), 16)
  }

  func testThereIsNothingLessThanNothingBeforeItHasItsWidth() throws {
    for name in kit + trainings + looks + doings {
      for part in charts(try paper(name)) {
        for wide in [0.0, 1, 40] {
          let room = LensRoom(part, wide: wide, tall: 300)
          XCTAssertGreaterThan(room.bar, 0, name)
          XCTAssertGreaterThan(room.barPicked, 0, name)
        }
      }
    }
  }

  /// A minute more of today’s heart comes while somebody reads an earlier one: they’re still on theirs.
  func testWhatIsBeingReadStaysAsMoreComes() throws {
    let part = try XCTUnwrap((kit + trainings + looks).compactMap { try? paper($0) }.flatMap { charts($0) }.first { $0.stops.count > 4 })
    let was = part.stops
    XCTAssertEqual(LensSums.still(3, was: was, now: Array(was.dropFirst())), 2)
    XCTAssertEqual(LensSums.still(3, was: Array(was.dropLast()), now: was), 3)
    XCTAssertNil(LensSums.still(0, was: was, now: Array(was.dropFirst())))
    XCTAssertNil(LensSums.still(nil, was: was, now: was))
  }

  /// Two dots over each other are as far along: a press finds whichever’s nearer, up and down as well.
  func testEveryDotCanBePressed() throws {
    let part = try XCTUnwrap(try charts(paper("deep-explore-dots")).first { $0.mark == .dots })
    let room = LensRoom(part, wide: 375, tall: 300)
    for (i, stop) in part.stops.enumerated() {
      guard let value = stop.values.first ?? nil else { continue }
      let found = part.stops[room.dot(part, x: room.x(at: room.ats[i]), y: room.y(value))]
      XCTAssertEqual(found.values.first ?? nil, value)
      XCTAssertEqual(found.at, stop.at)
    }
  }

  func testMoreIsAskedForNearTheEnd() throws {
    let its = try XCTUnwrap(try paper("rows-chosen").long?.its), all = its.groups.flatMap(\.rows)
    XCTAssertEqual(its.near, all[all.count - 10].id)
    let few = try XCTUnwrap(try paper("rows-folder").long?.its)
    XCTAssertEqual(few.near, few.groups.first?.rows.first?.id)
    XCTAssertNil(try XCTUnwrap(try paper("rows-none").long?.its).near)
  }
}
