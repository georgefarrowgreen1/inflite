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

  private let lists = ["deep-library-folder", "deep-library-folder-none", "deep-library-folder-chosen", "deep-library-folder-long", "deep-library-notes", "deep-mail-box", "deep-mail-box-long", "deep-mail-search", "deep-mail-none", "deep-mail-chosen", "deep-chat-find", "deep-chat-pick"]
  private let chats = ["deep-chat-at", "deep-chat-key", "deep-chat-over", "deep-chat-blocked", "deep-chat-who", "deep-chat-sending"]
  private let others = ["deep-chat-about-key", "deep-chat-about-blocked", "deep-chat-about-left", "deep-chat-gone", "deep-chat-away", "deep-space-calendar", "deep-space-calendar-none", "deep-space-people", "deep-friends-space", "deep-friends-space-none", "deep-ask-link", "deep-ask-link-used"]

  func testTheLongListsAreDrawnAndHaveSearchAndAddOverTheMenu() throws {
    for name in lists { XCTAssertNotNil(try paper(name).long, name) }
    for path in ["/library/folder/doc_kitchen", "/mail/box/sent", "/people/mail/thr_1", "/people/ask", "/fitness/friends/spc_lot"] { XCTAssertTrue(NativePaths.isMade(path), path) }
    let folder = try paper("deep-library-folder")
    XCTAssertEqual(folder.tools?.search.id, "search")
    XCTAssertEqual(folder.corner.map(\.id), ["corner"])
    XCTAssertEqual(folder.long?.its.groups[0].rows[1].mini, "paper")
    let chosen = try paper("deep-library-folder-chosen")
    XCTAssertNil(chosen.tools)
    XCTAssertEqual(chosen.corner.map(\.id), ["choose:stop"])
    XCTAssertNil(try paper("deep-mail-box").tools)
  }
  /// An address of their own is made up, and a route is looked for: only one of them has a magnifying glass.
  func testANameThatsMadeUpIsntASearch() throws {
    func makes(_ name: String) throws -> [Bool] {
      try paper(name).parts.compactMap { part -> Bool? in
        if case .deep(.ask(let ask)) = part.what, case .find(let its) = ask.answer { return its.makes == true }
        return nil
      }
    }
    XCTAssertEqual(try makes("deep-mail-choose"), [true])
    XCTAssertEqual(try makes("one-find"), [false])
  }
  /// What’s been picked out of a list isn’t finished with, so it isn’t crossed out.
  func testOnlyWhatIsDoneIsCrossedOut() throws {
    for name in ["deep-library-folder-chosen", "deep-mail-chosen", "deep-chat-pick", "rows-chosen"] {
      let ticks = try XCTUnwrap(try paper(name).long).its.groups.flatMap(\.rows).compactMap(\.row.tick)
      XCTAssertTrue(ticks.contains { $0.on }, name)
      XCTAssertFalse(ticks.contains { $0.crosses() || $0.crosses(mine: true) }, name)
    }
    let day = try paper("today").parts.flatMap { part -> [PaperRow] in if case .list(let its) = part.what { return its.rows }; return [] }
    XCTAssertTrue(day.contains { $0.tick?.crosses() == true }, "what’s ticked on Today is done")
    XCTAssertTrue(Flag(id: "tick:a", on: true, todo: true).crosses())
    XCTAssertTrue(Flag(id: "tick:a", on: false, todo: true).crosses(mine: true))
    XCTAssertFalse(Flag(id: "tick:a", on: true, todo: true).crosses(mine: false))
    XCTAssertEqual([true, false].map { Flag.said(on: $0, isTodo: false) }, ["Chosen", "Not chosen"])
    XCTAssertEqual([true, false].map { Flag.said(on: $0, isTodo: true) }, ["Done", "Not done"])
  }

  func testAChatIsDrawnWhateverStateItIsIn() throws {
    for name in chats + others { XCTAssertFalse(try paper(name).hasMore, name) }
    func talk(_ name: String) throws -> TalkPart? { for part in try paper(name).parts { if case .talk(let its) = part.what { return its } }; return nil }
    let at = try XCTUnwrap(try talk("deep-chat-at"))
    XCTAssertTrue(at.items.contains { $0.id == at.at })
    XCTAssertEqual(at.later?.id, "later:more")
    // (what’s wrong is where the box would be, so there’s none)
    for name in ["deep-chat-key", "deep-chat-over", "deep-chat-blocked", "deep-chat-who"] {
      let ids = try paper(name).parts.map(\.id)
      XCTAssertTrue(ids.contains("instead"), name)
      XCTAssertFalse(ids.contains("say"), name)
    }
    var tray: TrayPart?
    for part in try paper("deep-chat-sending").parts { if case .deep(.tray(let its)) = part.what { tray = its } }
    XCTAssertEqual(tray?.items.map(\.name), ["Photo: The bridge in fog", "Video", "Ferry to Whitby.pdf"])
    XCTAssertEqual(tray?.open, true)
  }

  func testAChatIsLaidOutAsOneWhateverGoesWithItsWords() throws {
    // (what goes with a message is over the box, and every chat they can write in has it: it isn’t a page about a picture)
    for name in chats {
      let one = try paper(name)
      XCTAssertFalse(one.isDeep, name)
      XCTAssertTrue(one.isTalk, name)
    }
    for name in ["deep-chat-gone", "deep-chat-away", "chat", "group"] { XCTAssertTrue(try paper(name).isTalk, name) }
  }

  func testWhatHasItsNameLargeHasntGotItInTheBarAsWell() throws {
    // (the same address as the chat’s, and laid out as any long list is)
    for name in ["deep-chat-pick", "deep-chat-find"] {
      let one = try paper(name)
      XCTAssertTrue(NativePaths.isChat(one.at), name)
      XCTAssertNotNil(one.long, name)
      XCTAssertFalse(one.isTalk, name)
    }
    for name in ["deep-chat-about-key", "deep-training", "deep-mail-box"] { XCTAssertFalse(try paper(name).isTalk, name) }
  }

  func testWhatIsSaidInPassingIsClearOfWhatIsOverTheBox() throws {
    // (a tray that’s open is some 300 tall with its pictures and its tools, and was covered by it)
    let sending = try paper("deep-chat-sending"), answer = try paper("chat-answer")
    XCTAssertEqual(sending.overBox(0), 72)
    XCTAssertEqual(sending.overBox(60), 72)
    XCTAssertEqual(sending.overBox(380), 392)
    XCTAssertEqual(answer.overBox(0), 128)
    XCTAssertEqual(answer.overBox(240), 252)
    for name in ["deep-chat-pick", "deep-chat-find"] { XCTAssertEqual(try paper(name).overBox(380), 72, name) }
  }

  func testWhoCanSeeItHasAFaceForEach() throws {
    var list: ListPart?
    if case .list(let its) = try paper("deep-who-sees").parts[0].what { list = its }
    let rows = try XCTUnwrap(list).rows
    XCTAssertEqual(rows.map { $0.faces?.count ?? 0 }, [0, 3, 2])
    XCTAssertEqual(rows[1].detail, "Ada and Ben")
  }

  func testOneThatIsCarriedGoesWhereItIsLetGoAndTheRestMakeRoom() {
    XCTAssertEqual(TrayPart.place(0, moved: 90, step: 88, of: 3), 1)
    XCTAssertEqual(TrayPart.place(0, moved: 900, step: 88, of: 3), 2)
    XCTAssertEqual(TrayPart.place(2, moved: -40, step: 88, of: 3), 2)
    XCTAssertEqual(TrayPart.place(1, moved: .nan, step: 88, of: 3), 1)
    XCTAssertEqual((0..<4).map { TrayPart.aside($0, from: 0, to: 2, step: 88) }, [0, -88, -88, 0])
    XCTAssertEqual((0..<4).map { TrayPart.aside($0, from: 3, to: 1, step: 88) }, [0, 88, 88, 0])
  }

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

  /// However far along a finger goes, all of the lens is on the screen, and the dot’s in the middle of it: at the first place and the last as much as anywhere.
  func testTheLensAndItsDotAreWholeAtBothEnds() throws {
    for name in kit + trainings + looks + doings + ["one-hills", "ride-set-up", "ride-set-up-bare", "ride-set-up-world"] {
      for part in charts(try paper(name)) where part.mark == .curve || part.mark == .ribbon || part.mark == .hills || part.mark == .steps {
        guard !part.stops.isEmpty else { continue }
        // (and a day that’s over, whose last reading is at its very end)
        var whole = part
        if part.mark != .steps, part.stops.count > 1 { for i in whole.stops.indices { whole.stops[i].at = Double(i) / Double(part.stops.count - 1) } }
        for its in [part, whole] {
          for wide in [375.0, 402, 440] {
            let room = LensRoom(its, wide: wide, tall: its.tall ?? 300)
            for finger in [-40, 0, 8, wide / 2, wide - 8, wide, wide + 40] {
              let place = part.mark == .steps ? room.home(room.stop(room.place(finger: finger))) : room.place(finger: finger), lens = room.x(place: place), dot = part.mark == .steps ? room.whole(place) : place
              XCTAssertTrue(lens - room.lensWide / 2 >= 2 && lens + room.lensWide / 2 <= wide - 2, "\(name), the lens at \(wide): \(lens)")
              XCTAssertTrue(dot >= 11 && dot <= wide - 11, "\(name), its dot at \(wide): \(dot)")
              if part.mark != .steps { XCTAssertEqual(lens, place, accuracy: 0.01, "\(name) at \(wide)") }
            }
          }
        }
      }
    }
  }

  /// A day’s heart and the ranges are drawn to the edges of the screen still, as what they’re of goes on past it; and what’s usual is under the hours it’s of.
  func testWhatGoesOnIsDrawnToTheEdge() throws {
    var day = try XCTUnwrap(charts(try paper("deep-heart")).first)
    let begun = LensRoom(day, wide: 440, tall: 266).lines(day.stops.map { $0.values.first ?? nil })
    XCTAssertEqual(begun.first?.first?.x, -8)
    XCTAssertEqual(begun.last?.last?.x, LensRoom(day, wide: 440, tall: 266).x(at: day.stops[day.home].at))
    for i in day.stops.indices { day.stops[i].at = Double(i) / Double(day.stops.count - 1) }
    XCTAssertEqual(LensRoom(day, wide: 440, tall: 266).lines(day.stops.map { $0.values.first ?? nil }).last?.last?.x, 448)
    let hills = try XCTUnwrap(charts(try paper("deep-what-if")).first), ranges = LensRoom(hills, wide: 440, tall: 300).lines(hills.stops.map { $0.values.first ?? nil })
    XCTAssertEqual(ranges.first?.first?.x, -8)
    let room = LensRoom(day, wide: 440, tall: 266), usual = room.even(Array(repeating: 0.5, count: 25))
    XCTAssertEqual(usual.first?.x, -8)
    XCTAssertEqual(usual.last?.x, 448)
    XCTAssertEqual(try XCTUnwrap(usual.first { abs($0.x - room.x(at: 0.5)) < 0.01 }).y, room.y(0.5))
  }

  /// A session with one step has nothing to pick, so there’s no lens, and its picture’s no taller than it needs: as much over the block as under it.
  func testASessionOfOneStepIsOnlyItsBlock() throws {
    for name in ["deep-session-first", "deep-session-done"] {
      let part = try XCTUnwrap(charts(try paper(name)).first), tall = LensSums.tall(part, within: part.tall ?? 300), room = LensRoom(part, wide: 440, tall: tall)
      XCTAssertEqual(part.stops.count, 1)
      XCTAssertFalse(room.hasLens, name)
      let over = room.y(try XCTUnwrap(part.stops[0].values[0])), under = tall - room.foot
      XCTAssertEqual(over, under, accuracy: 1, name)
      XCTAssertLessThan(over, 20, name)
      // (as high as it would be beside others: an easy one’s lower than a hard one)
      XCTAssertEqual(room.foot - over, 0.522 * 265, accuracy: 1.5, name)
      XCTAssertEqual(LensRoom(part, wide: 375, tall: LensSums.tall(part, within: 220)).y(0.522), over, accuracy: 1)
    }
    // (there’s room over it for what was asked for)
    let held = try XCTUnwrap(charts(try paper("deep-efforts-first")).first), tall = LensSums.tall(held, within: 262), room = LensRoom(held, wide: 440, tall: tall)
    XCTAssertFalse(room.hasLens)
    XCTAssertGreaterThanOrEqual(room.y(try XCTUnwrap(held.band).high), 30)
    XCTAssertLessThan(tall, 262)
    for name in ["deep-session", "deep-efforts", "deep-power-first"] {
      let part = try XCTUnwrap(charts(try paper(name)).first)
      XCTAssertEqual(LensSums.tall(part, within: 290), 290, name)
      XCTAssertTrue(LensRoom(part, wide: 440, tall: 290).hasLens, name)
    }
  }

  /// “45 min left” is only said where a finger is. Before that it’s how long it is, and there’s nothing left of one that’s done.
  func testNothingIsLeftUntilAFingerIsThere() throws {
    let part = try XCTUnwrap(charts(try paper("deep-session-first")).first)
    XCTAssertEqual(LensSums.beside(part.stops[0], through: nil), "45 min")
    XCTAssertEqual(LensSums.beside(part.stops[0], through: 0), "45 min left")
    let done = try XCTUnwrap(charts(try paper("deep-session-done")).first)
    for through in [nil, 0, 0.5, 1] { XCTAssertEqual(LensSums.beside(done.stops[0], through: through), "for 45 min") }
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

  /// A short one keeps more of its height for what’s drawn: a road’s hills are as steep as they were, and there’s no gap under their colour.
  func testAShortCurveIsNotFlattened() throws {
    for name in ["ride-set-up", "ride-set-up-bare", "ride-set-up-world"] {
      let part = try XCTUnwrap(charts(try paper(name)).first)
      XCTAssertEqual(part.tall, 160, name)
      for wide in [375.0, 402, 440] {
        let room = LensRoom(part, wide: wide, tall: 160)
        XCTAssertEqual([room.top, room.foot, room.ground, room.lensTop, room.lensTop + room.lensTall, room.words], [40, 128, 128, 32, 140, 146], name)
      }
    }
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

  /// “242 W asked for” is on the side the lens isn’t, whichever effort it’s on and however wide the phone is.
  func testABandsNameIsNeverUnderTheLens() throws {
    let part = try XCTUnwrap(try paper("deep-efforts").parts.compactMap { part -> DeepPart? in if case .deep(.chart(let its)) = part.what { return its }; return nil }.first)
    XCTAssertNotNil(part.band?.label)
    for wide in [375.0, 402, 440] {
      let room = LensRoom(part, wide: wide, tall: 300), name = 112.0
      var sides = Set<Bool>()
      for i in part.stops.indices {
        let x = room.x(place: room.home(i)), half = room.lensWide(on: i) / 2, from = LensSums.beside(name, lens: (x, half * 2), within: wide)
        XCTAssertTrue(from + name <= x - half || from >= x + half, "\(i) at \(wide): \(from), and the lens is at \(x)")
        XCTAssertTrue(from >= 0 && from + name <= wide)
        sides.insert(from < wide / 2)
      }
      XCTAssertEqual(sides, [true, false])
    }
    // (with the lens in the middle it’s where it begins: at the left)
    XCTAssertEqual(LensSums.beside(100, lens: (200, 46), within: 400), LensSums.named)
  }
  /// “The plan” is where the line doesn’t go, nor the lens: never with either through it.
  func testABandsNameIsNeverCrossedByTheLine() throws {
    let part = try XCTUnwrap(charts(try paper("deep-against")).first), band = try XCTUnwrap(part.band)
    for wide in [375.0, 402, 440] {
      let room = LensRoom(part, wide: wide, tall: 300), lines = [room.lines(part.stops.map { $0.values.first ?? nil })], drawn = room.drawn(part, lines), name = 58.0, foot = room.y(band.high) - 6
      for i in part.stops.indices {
        let x = room.x(place: room.home(i)), from = LensSums.beside(name, lens: (x, room.lensWide), within: wide, drawn: drawn, top: foot - 17, foot: foot)
        XCTAssertTrue(from + name <= x - room.lensWide / 2 || from >= x + room.lensWide / 2, "\(i) at \(wide): \(from), and the lens is at \(x)")
        XCTAssertTrue(from >= LensSums.named && from + name <= wide - LensSums.named)
        for at in stride(from: from, through: from + name, by: 2) {
          let y = try XCTUnwrap(lines[0].compactMap { its in its.first!.x <= at && its.last!.x >= at ? FitsLines.height(its, at: at) : nil }.first ?? 0)
          XCTAssertFalse(y > foot - 17 && y < foot, "\(i) at \(wide): the line’s at \(y) where the name is")
        }
      }
    }
    // (a line that’s over where it begins, and nothing at its end: it’s at the end)
    let over = stride(from: 0.0, through: 150, by: 6).map { LensSums.Drawn(x: $0, top: 90, foot: 96) }
    XCTAssertEqual(LensSums.beside(60, lens: nil, within: 400, drawn: over, top: 84, foot: 101), 400 - 60 - LensSums.named)
    XCTAssertEqual(LensSums.beside(60, lens: nil, within: 400, drawn: over, top: 100, foot: 117), LensSums.named)
  }

  /// A week to pull up is as tall as there’s room for over Back and Next, with what it comes to in sight.
  func testAWeekToPullUpLeavesRoomForWhatItComesTo() {
    XCTAssertEqual(LensSums.days(within: nil, besides: 392, usual: 330), 330)
    XCTAssertEqual(LensSums.days(within: 679, besides: 392, usual: 330), 287)
    XCTAssertEqual(LensSums.days(within: 900, besides: 392, usual: 330), 330)
    // (never so low that a finger can’t tell one step from the next)
    XCTAssertEqual(LensSums.days(within: 420, besides: 392, usual: 234), 110)
    XCTAssertEqual(LensSums.days(within: 0, besides: 392, usual: 234), 234)
    XCTAssertEqual([nil, 0, 460, 540, 679].map { LensSums.isShort($0) }, [false, false, true, false, false])
  }

  /// “2 h 30” is wholly over the handle of the day it’s said of.
  func testWhatIsSaidOfADayIsOverItsHandle() {
    XCTAssertGreaterThanOrEqual(LensSums.gap + LensSums.clear(true), LensSums.over + 8)
    XCTAssertGreaterThan(LensSums.handle, LensSums.over * 2)
    XCTAssertLessThan(LensSums.clear(false), LensSums.clear(true))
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
    let none = try XCTUnwrap(try paper("rows-none").long?.its)
    XCTAssertNil(none.near)
    XCTAssertFalse(none.isNear(["a"]))
    // (one of the last ten may be on the screen with the tenth gone by: where only a few more came, or some were taken out)
    XCTAssertTrue(its.isNear([all[all.count - 1].id]))
    XCTAssertFalse(its.isNear([all[0].id]))
    XCTAssertEqual(its.last.map(\.id), all.suffix(10).map(\.id))
  }

  // MARK: Astra

  private let worlds = ["astra-first", "astra-first-wrong", "astra-cannot", "astra-away", "astra-mac", "ride-getting", "ride-late", "ride-elsewhere", "ride-set-up", "ride-set-up-bare", "ride-set-up-long", "astra-paused", "ride-done", "ride-throw", "ride-joining", "ride-waiting", "ride-not-kept", "astra-first-world", "astra-mac-world", "ride-set-up-world", "ride-done-world", "ride-throw-world"]

  func testAPageOfAstrasBeginsWithItsWorld() throws {
    for name in worlds {
      let one = try paper(name)
      XCTAssertFalse(one.hasMore, name)
      XCTAssertTrue(one.isDeep, name)
      XCTAssertTrue(one.hasWorld, name)
      guard case .deep(.world(let world))? = one.parts.first?.what else { XCTFail("\(name) begins with something else"); continue }
      XCTAssertFalse(world.title.isEmpty, name)
    }
    XCTAssertNotNil(try paper("astra-which").ask)
    XCTAssertFalse(try paper("deep-training").hasWorld)
    XCTAssertTrue(NativePaths.isMade("/astra/mac"))
  }

  /// With no picture of its world there’s no gap where that would be, and the clock isn’t white on a white page.
  func testAPageWithNoPictureOfItsWorldIsAsAnyOther() {
    for isLow in [true, false] { XCTAssertEqual(WorldSums.top(hasPicture: false, isLow: isLow, tall: 844, edge: 47), WorldSums.bare) }
    XCTAssertLessThan(WorldSums.bare, 20)
    XCTAssertFalse(WorldSums.isOver(hasPicture: false, isScrolled: false))
    XCTAssertTrue(WorldSums.isOver(hasPicture: true, isScrolled: false))
    XCTAssertFalse(WorldSums.isOver(hasPicture: true, isScrolled: true))
  }

  /// Measured off its picture on a Mac (ride-set-up, 956 tall): from the top of the road’s name to the foot of “Choose another road” is 401, with one line said of its hills, and Ride and the menu have 159 of the foot, or 145 on a phone with a round button. What goes under Ride fades over 14 more.
  func testWhatIsPressedUnderTheHillsIsWholeOverRide() {
    for (tall, edge, foot) in [(667.0, 20.0, 145.0), (812, 50, 159), (844, 47, 159), (852, 59, 159), (874, 62, 159), (932, 59, 159), (956, 62, 159)] {
      let top = WorldSums.top(hasPicture: true, isLow: false, tall: tall, edge: edge), name = edge + 52 + 6
      XCTAssertLessThanOrEqual(name + top + 401, tall - foot - 14, "\(tall)")
      XCTAssertTrue(top >= WorldSums.least && top <= WorldSums.most, "\(tall)")
    }
  }

  /// So it is with a name that’s on two lines, or a road with a best time that’s ridden the other way round. Apple’s bold at 50 is about 21.9 a letter.
  func testItIsWholeUnderALongNameToo() {
    for (tall, edge, wide) in [(812.0, 50.0, 375.0), (844, 47, 390), (874, 62, 402), (956, 62, 440)] {
      for (letters, count) in [("Highland crossing", 1), ("Northern Highlands", 1), ("Northern Highlands, Cairn Mòr", 2)] {
        let room = wide - 48, each = 21.9, full = Double(letters.count) * each, scale = letters.count > 18 ? 0.7 : WorldSums.scale(wide: full, room: room)
        let lines = WorldSums.lines(letters.split(separator: " ").map { Double($0.count) * each * scale }, space: each * scale, room: room + 0.01)
        XCTAssertEqual(lines, count, "\(letters), \(wide)")
        let more = Double(lines - 1) * 50 * scale * 1.2 + 22.1, top = WorldSums.top(hasPicture: true, isLow: false, tall: tall, edge: edge, more: more)
        XCTAssertLessThanOrEqual(edge + 58 + top + 401 + more, tall - 159 - 14, "\(letters), \(tall)")
        XCTAssertGreaterThanOrEqual(top, WorldSums.least)
      }
    }
    XCTAssertEqual(WorldSums.scale(wide: 263, room: 342), 1)
    XCTAssertEqual(WorldSums.lines([], space: 5, room: 300), 1)
    XCTAssertEqual(WorldSums.lines([400, 20], space: 5, room: 300), 2)
  }

  /// A picture that’s late doesn’t move what they’re about to press, or the box they’re typing in.
  func testALatePictureDoesNotMoveWhatIsBeingUsed() {
    XCTAssertTrue(WorldSums.comes(after: 0.4, isTouched: false))
    XCTAssertFalse(WorldSums.comes(after: 0.4, isTouched: true))
    XCTAssertFalse(WorldSums.comes(after: 20, isTouched: false))
  }

  /// The picture’s whole behind the clock, and nearly gone behind the name, wherever that is.
  func testThePictureGoesBeforeTheNameIsRead() {
    for top in [WorldSums.least, WorldSums.low, 165, WorldSums.most] {
      let high = WorldSums.high(top: top), fade = WorldSums.fade(top: top), name = (WorldSums.over + top + 20) / high
      XCTAssertGreaterThan(fade.from * high, 50, "\(top)")
      XCTAssertTrue(fade.from > 0 && fade.to > fade.from && fade.to < 1, "\(top)")
      XCTAssertLessThan((fade.to - name) / (fade.to - fade.from), 0.3, "\(top)")
    }
  }

  func testHowFarItIsIsSaidOrThatNobodyKnows() throws {
    guard case .deep(.world(let some))? = try paper("ride-getting").parts.first?.what, case .deep(.world(let late))? = try paper("ride-late").parts.first?.what, case .deep(.world(let none))? = try paper("astra-mac").parts.first?.what else { return XCTFail("no world") }
    XCTAssertEqual(some.going, .some(0.4))
    XCTAssertEqual(late.going, .unknown)
    XCTAssertNil(none.going)
  }

  /// The menu’s there while a ride’s being set up, and never once there’s a ride to lose.
  func testOnlySettingUpHasTheMenu() throws {
    for name in ["ride-set-up", "ride-set-up-bare", "ride-set-up-long", "ride-set-up-world"] { XCTAssertTrue(try paper(name).setsUpRide, name) }
    for name in ["ride-getting", "ride-late", "astra-paused", "ride-done", "ride-throw", "ride-joining", "ride-waiting", "astra-first"] { XCTAssertFalse(try paper(name).setsUpRide, name) }
  }

  func testARoadIsTheColourOfItsSlopes() throws {
    let road = try XCTUnwrap(charts(try paper("ride-set-up")).first)
    XCTAssertEqual(road.mark, .curve)
    XCTAssertTrue(road.stops.allSatisfy { $0.ink != nil })
    XCTAssertGreaterThan(Set(road.stops.map(\.ink)).count, 3)
    XCTAssertEqual(AstraSums.ink("#8d98a8"), 0x8d98a8)
    XCTAssertNil(AstraSums.ink("8d98a8"))
    XCTAssertNil(AstraSums.ink(nil))
  }

  // MARK: - Over a ride in Astra

  /// It’s only there with something to stop the ride by, over the engine’s own picture, and for no longer than the page goes on saying it.
  func testOverARide() throws {
    let acts: [[String: Any]] = [["id": "lap", "label": "Lap"], ["id": "pause", "label": "Pause", "kind": "go"]]
    var given: [String: Any] = ["is": "ride", "place": "Keswick hills", "figs": [[String: Any]](), "acts": acts, "more": [[String: Any]]()]
    let over = try XCTUnwrap(RideOverSums.read(given))
    XCTAssertEqual(over.kind, .ride)
    XCTAssertTrue(RideOverSums.shows(over, isWeb: true, path: FrameSums.world, world: FrameSums.world, isCovered: false))
    XCTAssertFalse(RideOverSums.shows(over, isWeb: false, path: FrameSums.world, world: FrameSums.world, isCovered: false))
    XCTAssertFalse(RideOverSums.shows(over, isWeb: true, path: "/astra", world: FrameSums.world, isCovered: false))
    XCTAssertFalse(RideOverSums.shows(over, isWeb: true, path: FrameSums.world, world: FrameSums.world, isCovered: true))
    given["acts"] = [acts[0]]
    XCTAssertNil(RideOverSums.read(given))
    given["acts"] = [["id": "pause", "label": "Pause", "off": true]]
    XCTAssertNil(RideOverSums.read(given))
    given["is"] = "look"
    given["acts"] = [["id": "done", "label": "Done"]]
    XCTAssertEqual(RideOverSums.read(given)?.kind, .look)
    let now = Date()
    XCTAssertTrue(RideOverSums.isGood(since: now.addingTimeInterval(-3), now: now))
    XCTAssertFalse(RideOverSums.isGood(since: now.addingTimeInterval(-5), now: now))
    XCTAssertFalse(RideOverSums.isGood(since: nil, now: now))
  }

  /// A box that holds its own name while it’s empty isn’t given it twice.
  func testABoxSaysWhatItsForOnce() throws {
    func box(_ label: String, _ holds: String?, _ kind: String = "search") -> Bool { InputPart(label: label, kind: kind, value: "", holds: holds).isNamedInside }
    XCTAssertTrue(box("Search Sent", "Search Sent"))
    XCTAssertTrue(box("Add something", "Add something…", "long"))
    XCTAssertFalse(box("Search Sent", nil), "it’s over the box, as nothing’s in it")
    XCTAssertFalse(box("Name", "Ada Lind"))
    XCTAssertFalse(box("", ""))
    XCTAssertFalse(box("Day", "Day", "date"))
    let long = try XCTUnwrap(try paper("deep-mail-box").long).its
    XCTAssertEqual(long.find?.label, "Search Sent")
  }

  /// Who’s on the road is only said while its page is open, and that page goes as it’s shut from under it.
  func testWhosOnTheRoad() throws {
    let who: [String: Any] = ["title": "Who’s on the road", "lines": ["12 m behind"], "riders": [["id": "a", "label": "Ada Lind", "says": "12 m ahead", "end": "31.2 km/h", "ink": "#8d98a8"]], "acts": [["id": "do:Ride together", "label": "Ride together", "off": true]]]
    var given: [String: Any] = ["is": "ride", "place": "Keswick hills", "figs": [[String: Any]](), "acts": [["id": "pause", "label": "Pause"]], "more": [["id": "who", "label": "Who’s on the road"]]]
    let none = try XCTUnwrap(RideOverSums.read(given))
    given["who"] = who
    let some = try XCTUnwrap(RideOverSums.read(given))
    XCTAssertEqual(some.who?.riders.first?.label, "Ada Lind")
    XCTAssertTrue(RideOverSums.keeps(some, hadWho: true))
    XCTAssertTrue(RideOverSums.keeps(none, hadWho: false))
    XCTAssertFalse(RideOverSums.keeps(none, hadWho: true))
    XCTAssertFalse(RideOverSums.keeps(nil, hadWho: true))
  }
}
