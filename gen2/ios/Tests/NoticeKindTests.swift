import XCTest

/// The buttons on a notification: which it has, and what they come to.
final class NoticeKindTests: XCTestCase {
  func testEachIsKnownByWhatItsAbout() {
    // (as services/core/src/views/alerts.ts, services/chat/src/tell.ts and services/core/src/weather/notices.ts write them)
    XCTAssertEqual(NoticeKind.of(url: "/item/itm_bread", tag: "itm_bread:due"), .todo("itm_bread"))
    XCTAssertEqual(NoticeKind.of(url: "/people/chat/cht_1?at=msg_2", tag: "cht_1"), .chat("cht_1"))
    XCTAssertEqual(NoticeKind.of(url: "/people/group/cht_2", tag: "cht_2"), .chat("cht_2"))
    XCTAssertEqual(NoticeKind.of(url: "/people", tag: "ask acc_tom"), .meet("acc_tom"))
    XCTAssertEqual(NoticeKind.of(url: "/weather", tag: "warn:Keswick:wind"), .warning)
    XCTAssertEqual(NoticeKind.of(url: "/item/itm_dentist", tag: "itm_dentist:leave"), .leave("itm_dentist"))
    // (and so is a page of the app’s own, which is how one that’s been read is known)
    XCTAssertEqual(NoticeKind.of(url: "/people/chat/cht_1", tag: nil), .chat("cht_1"))
    XCTAssertNil(NoticeKind.of(url: "/people/chat/cht_1/about", tag: nil))
  }

  /// Without the widgets’ pass nothing’s offered that needs it. What the page does needs none.
  func testOnlyWhatCanBeDoneIsOffered() {
    let all: [NoticeKind] = [.todo("itm_1"), .chat("cht_1"), .meet("acc_tom"), .warning]
    XCTAssertEqual(all.map { $0.category(hasPass: true) }, ["todo", "chat", "meet", "warning"])
    XCTAssertEqual(all.map { $0.category(hasPass: false) }, ["todo-open", "chat", "meet", "warning"])
    // (the way there is only offered when the notice says where it is)
    for pass in [true, false] {
      XCTAssertEqual(NoticeKind.leave("itm_1").category(hasPass: pass, hasPlace: true), "leave")
      XCTAssertEqual(NoticeKind.leave("itm_1").category(hasPass: pass), "leave-open")
    }
  }

  /// What’s too late in an hour comes through a Focus, and nothing else does: a warning may be a mild one.
  func testOnlyWhatCantWaitComesThrough() {
    XCTAssertEqual([NoticeKind.todo("itm_1"), .leave("itm_1"), .chat("cht_1"), .meet("acc_tom"), .warning].map(\.cantWait), [true, true, false, false, false])
  }

  func testTheWayThereIsAskedOfMaps() {
    XCTAssertEqual(NoticeKind.way(to: "Quay House, Whitby & + #1?")?.absoluteString, "https://maps.apple.com/?daddr=Quay%20House%2C%20Whitby%20%26%20%2B%20%231%3F")
    for nowhere in ["", "  ", "https://call.example/abc"] { XCTAssertNil(NoticeKind.way(to: nowhere), nowhere) }
  }

  func testTheRestOnlyOpen() {
    for (url, tag) in [("/item/itm_1", "itm_1:15"), ("/item/itm_1", "itm_1:leaves"), ("/weather", "rain:home"), ("/mail/t_1", "t_1"), ("/people/chat/cht_1", "later cht_1"), ("/money", "bill:1"), ("/item/x", "itm_a/../b:due"), ("/people/chat/a/b", "a")] as [(String, String)] {
      XCTAssertNil(NoticeKind.of(url: url, tag: tag), tag)
    }
    XCTAssertNil(NoticeKind.of(url: nil, tag: nil))
  }

  /// What’s said in a chat is only ever locked by the page, so Reply goes there.
  func testAReplyOpensTheChat() {
    XCTAssertEqual(NoticeKind.writing("/people/chat/cht_1?at=msg_2"), "/people/chat/cht_1?write=1")
    XCTAssertEqual(NoticeKind.writing("/people/group/cht_2"), "/people/group/cht_2?write=1")
  }

  // MARK: Tomorrow

  private let zone = TimeZone(identifier: "Europe/London")!
  private func at(_ text: String) -> Date { Date(inflite: text)! }
  private func line(_ slot: String, at when: String? = nil, due: String? = nil, id: String = "itm_1") -> DayAnswer.Line {
    DayAnswer.Line(id: id, item: "itm_1", type: "task", slot: slot, at: when.map(at), until: nil, title: "Buy bread", due: due)
  }

  func testTomorrowIsADayOn() {
    let said = at("2026-12-21T17:00:00Z"), now = at("2026-12-21T17:05:00Z"), next = at("2026-12-22T17:00:00Z")
    XCTAssertEqual(Ticks.tomorrow(line("to-do", due: "2026-12-21"), said: said, now: now, zone: zone), Ticks.Move(due: "2026-12-22", alert: next))
    XCTAssertEqual(Ticks.tomorrow(line("to-do", due: "2026-12-18"), said: said, now: now, zone: zone), Ticks.Move(due: "2026-12-22", alert: next))
    XCTAssertEqual(Ticks.tomorrow(line("timed", at: "2026-12-21T17:00:00Z"), said: said, now: now, zone: zone), Ticks.Move(due: "2026-12-22T17:00:00Z", alert: next))
    // (still to come today)
    XCTAssertEqual(Ticks.tomorrow(line("timed", at: "2026-12-21T20:00:00Z"), said: said, now: now, zone: zone), Ticks.Move(due: "2026-12-22T20:00:00Z", alert: next))
    // What’s due later stays when it is, as does one that comes round again, and one that isn’t known here.
    XCTAssertEqual(Ticks.tomorrow(line("to-do", due: "2026-12-25"), said: said, now: now, zone: zone), Ticks.Move(due: nil, alert: next))
    for (slot, when) in [("to-do", nil), ("timed", "2026-12-21T17:00:00Z")] as [(String, String?)] {
      var bins = line(slot, at: when, due: "2026-12-21")
      bins.repeats = true
      XCTAssertEqual(Ticks.tomorrow(bins, said: said, now: now, zone: zone), Ticks.Move(due: nil, alert: next))
    }
    XCTAssertEqual(Ticks.tomorrow(nil, said: said, now: now, zone: zone), Ticks.Move(due: nil, alert: next))
    // Pressed days afterwards, and over the change of the clocks.
    XCTAssertEqual(Ticks.tomorrow(nil, said: said, now: at("2026-12-24T09:00:00Z"), zone: zone).alert, at("2026-12-24T17:00:00Z"))
    XCTAssertEqual(Ticks.tomorrow(nil, said: at("2027-03-27T17:00:00Z"), now: at("2027-03-27T17:05:00Z"), zone: zone).alert, at("2027-03-28T16:00:00Z"))
  }

  /// An answer that was kept from before InFlite said so shows it by its days ahead.
  func testOneThatComesRoundIsKnown() {
    func day(_ lines: [DayAnswer.Line]) -> DayAnswer { DayAnswer(days: [DayAnswer.Day(date: "2026-12-21", zone: "Europe/London", moments: lines)]) }
    let today = line("to-do", due: "2026-12-21"), ahead = line("to-do", id: "itm_1@2026-12-28")
    XCTAssertEqual(Ticks.its("itm_1", in: day([today, ahead]))?.repeats, true)
    XCTAssertEqual(Ticks.its("itm_1", in: day([ahead, today]))?.id, "itm_1")
    XCTAssertEqual(Ticks.its("itm_1", in: day([today])), today)
    XCTAssertNil(Ticks.its("itm_2", in: day([today])))
  }

  /// In an hour is let go of only for what’s surely been done.
  func testWhatsBeenDoneIsntSaidAgain() {
    let asked = at("2026-12-21T17:00:00Z"), later = asked.addingTimeInterval(600), before = asked.addingTimeInterval(-600)
    func tick(_ done: Bool, _ when: Date, went: Bool = true) -> Ticked { Ticked(item: "itm_1", done: done, at: when, went: went) }
    XCTAssertTrue(Ticks.isDone("itm_1", since: asked, ticks: [tick(true, later)], day: nil))
    XCTAssertFalse(Ticks.isDone("itm_1", since: asked, ticks: [tick(true, before)], day: nil), "that was yesterday’s")
    XCTAssertFalse(Ticks.isDone("itm_1", since: asked, ticks: [tick(true, later, went: false)], day: nil))
    XCTAssertFalse(Ticks.isDone("itm_1", since: asked, ticks: [tick(false, later)], day: nil))
    XCTAssertFalse(Ticks.isDone("itm_2", since: asked, ticks: [tick(true, later)], day: nil))
    var done = line("timed", at: "2026-12-21T17:20:00Z")
    done.past = true
    func day(_ line: DayAnswer.Line) -> DayAnswer { DayAnswer(days: [DayAnswer.Day(date: "2026-12-21", zone: "Europe/London", moments: [line])]) }
    XCTAssertTrue(Ticks.isDone("itm_1", since: asked, ticks: [], day: day(done)))
    XCTAssertFalse(Ticks.isDone("itm_1", since: asked, ticks: [], day: day(line("to-do"))))
  }

  // MARK: Chats read elsewhere

  func testChatsReadElsewhereAreTakenAway() {
    let read = at("2026-12-21T09:30:00Z"), before = read.addingTimeInterval(-60), after = read.addingTimeInterval(1)
    func told(_ id: String, _ kind: NoticeKind, _ when: Date) -> NoticesRead.Told { NoticesRead.Told(id: id, kind: kind, at: when) }
    let here = [
      told("read", .chat("cht_1"), before), told("too", .chat("cht_2"), before),
      // (said since, or the same moment)
      told("new", .chat("cht_1"), after), told("then", .chat("cht_1"), read),
      // (a mark on what they said, in a chat with nothing to read: the page names only chats that were read, so it stays)
      told("mark", .chat("cht_3"), before),
      told("ask", .meet("cht_1"), before), told("bread", .todo("cht_1"), before), told("wind", .warning, before),
    ]
    XCTAssertEqual(NoticesRead.over(here, in: ["cht_1", "cht_2"], by: read), ["read", "too"])
    XCTAssertEqual(NoticesRead.over(here, in: [], by: read), [])
  }

  // MARK: What’s been said of a plan

  private func event(_ when: String?, _ until: String? = nil, leave: String? = nil, id: String = "itm_1", title: String = "Dentist") -> DayAnswer.Line {
    var line = DayAnswer.Line(id: id, item: String(id.prefix { $0 != "@" }), type: "event", slot: when == nil ? "all-day" : "timed", at: when.map(at), until: until.map(at), title: title)
    line.leave = leave.map(at)
    return line
  }
  /// A week from the 21st, as it’s asked for, with what’s on each day.
  private func week(_ on: [String: [DayAnswer.Line]], said: String = "2026-12-21T12:30:00Z", missing: [String]? = ["weather"]) -> Kept<DayAnswer> {
    let days = (21...27).map { DayAnswer.Day(date: "2026-12-\($0)", zone: "Europe/London", moments: on["2026-12-\($0)"] ?? []) }
    return Kept(value: DayAnswer(days: days, missing: missing.map { $0.map(DayAnswer.Missing.init(source:)) }), at: at(said), account: "acc_ada")
  }
  private func plan(_ tag: String, _ came: String, _ title: String = "Dentist", _ body: String? = "Today at 14:00, Leeds") -> NoticesRead.Plan {
    NoticesRead.Plan(id: tag, tag: tag, title: title, body: body, at: at(came))!
  }

  func testAPlansNoticeIsKnown() {
    XCTAssertEqual(plan("itm_1:15", "2026-12-21T12:00:00Z").before, 15)
    XCTAssertNil(plan("itm_1:leave", "2026-12-21T12:00:00Z").before)
    for tag in ["itm_1:due", "itm_1", "cht_1", "bill:1", "itm_1:", "itm_1:1234567", nil] { XCTAssertNil(NoticesRead.Plan(id: "a", tag: tag, title: "", body: nil, at: Date()), tag ?? "none") }
  }

  func testAPlansNoticeStaysWhileItsTrue() {
    let now = at("2026-12-21T12:30:00Z"), soon = plan("itm_1:120", "2026-12-21T12:00:00Z"), dentist = event("2026-12-21T14:00:00Z", "2026-12-21T14:30:00Z", leave: "2026-12-21T12:20:00Z")
    XCTAssertFalse(soon.isOver(week(["2026-12-21": [dentist]]), at: now))
    XCTAssertFalse(plan("itm_1:leave", "2026-12-21T12:20:30Z", "Time to set off for Dentist", "It starts at 14:00, Leeds.").isOver(week(["2026-12-21": [dentist]]), at: now))
    // (brought late, as the phone was off)
    XCTAssertFalse(plan("itm_1:180", "2026-12-21T12:00:00Z").isOver(week(["2026-12-21": [dentist]]), at: now))
    // (the same thing from another calendar is one line in the day, and not always this one)
    XCTAssertFalse(soon.isOver(week(["2026-12-21": [event("2026-12-21T14:00:00Z", id: "itm_2", title: "dentist ")]]), at: now))
    // A whole day counts back from nine that morning. One that’s a week off is past the last day that’s asked for.
    XCTAssertFalse(plan("itm_1:1440", "2026-12-21T09:00:00Z", "Bins", "Tomorrow").isOver(week(["2026-12-22": [event(nil, title: "Bins")]]), at: now))
    XCTAssertFalse(plan("itm_1:10080", "2026-12-21T12:00:00Z", "Bins", "28 December at 12:00").isOver(week([:]), at: now))
  }

  func testAPlansNoticeGoesOnceItsGoneMovedOrPast() {
    let now = at("2026-12-21T12:30:00Z"), soon = plan("itm_1:120", "2026-12-21T12:00:00Z"), leaving = plan("itm_1:leave", "2026-12-21T12:20:30Z", "Time to set off for Dentist", "It starts at 14:00, Leeds.")
    for one in [soon, leaving] {
      XCTAssertTrue(one.isOver(week([:]), at: now), "gone")
      XCTAssertTrue(one.isOver(week(["2026-12-22": [event("2026-12-22T14:00:00Z", leave: "2026-12-22T12:20:00Z")]]), at: now), "tomorrow now")
      XCTAssertTrue(one.isOver(week(["2026-12-21": [event("2026-12-21T13:30:00Z", leave: "2026-12-21T11:50:00Z")]]), at: now), "sooner than it says")
      XCTAssertTrue(one.isOver(week(["2026-12-21": [event("2026-12-21T14:00:00Z", "2026-12-21T14:30:00Z", leave: "2026-12-21T12:20:00Z")]]), at: at("2026-12-21T14:30:00Z")), "past")
    }
    // (they’ve longer now, and will be told again)
    XCTAssertTrue(leaving.isOver(week(["2026-12-21": [event("2026-12-21T14:00:00Z", leave: "2026-12-21T13:20:00Z")]]), at: now))
    // One that comes round again: today’s is over, and tomorrow’s hasn’t been said.
    let run = plan("itm_1:15", "2026-12-21T07:45:00Z", "Run", "Today at 08:00"), runs = ["2026-12-21": [event("2026-12-21T08:00:00Z", "2026-12-21T09:00:00Z", id: "itm_1@2026-12-21", title: "Run")], "2026-12-22": [event("2026-12-22T08:00:00Z", id: "itm_1@2026-12-22", title: "Run")]]
    XCTAssertTrue(run.isOver(week(runs), at: now))
    XCTAssertFalse(run.isOver(week(runs), at: at("2026-12-21T08:30:00Z")))
  }

  /// Once too often is better than not at all: with any doubt, it stays.
  func testAPlansNoticeStaysWhenTheDayCantSay() {
    let now = at("2026-12-21T12:30:00Z"), soon = plan("itm_1:120", "2026-12-21T12:00:00Z")
    XCTAssertFalse(soon.isOver(week([:], said: "2026-12-21T11:00:00Z"), at: now), "the day’s from before it came")
    for missing in [["events"], ["repeats"], ["icloud~2"], nil] as [[String]?] { XCTAssertFalse(soon.isOver(week([:], missing: missing), at: now), "\(missing ?? [])") }
    XCTAssertTrue(soon.isOver(week([:], missing: ["weather", "money", "plans"]), at: now), "none of which has it")
    XCTAssertFalse(soon.isOver(Kept(value: DayAnswer(days: [], missing: []), at: now, account: "acc_ada"), at: now))
  }

  // MARK: Who it’s from

  /// The same words as the web has, services/chat/src/tell.ts’s with no name in them: app/src/sw-chat.ts.
  func testNeitherHasNoNameInIt() {
    func said(_ show: NoticeShow, _ title: String, _ body: String, _ kind: NoticeKind?, message: Bool = false) -> [String] { let is_ = show.said(title, body, about: kind, isMessage: message); return [is_.title, is_.body] }
    XCTAssertEqual(said(.neither, "Priya", "Sent you a message", .chat("cht_1"), message: true), ["InFlite", "You have a new message"])
    XCTAssertEqual(said(.neither, "Priya", "Sent you 3 messages", .chat("cht_1"), message: true), ["InFlite", "You have 3 new messages"])
    XCTAssertEqual(said(.neither, "Whitby 2026", "Priya and Tom sent 12 messages", .chat("cht_2"), message: true), ["InFlite", "You have 12 new messages"])
    XCTAssertEqual(said(.neither, "Whitby 2026", "Priya mentioned you", .chat("cht_2"), message: true), ["InFlite", "You have a new message"])
    XCTAssertEqual(said(.neither, "InFlite", "You have 3 new messages", .chat("cht_1"), message: true), ["InFlite", "You have 3 new messages"])
    XCTAssertEqual(said(.neither, "Priya", "Reacted to your message", .chat("cht_1")), ["InFlite", "There’s something new in your chats"])
    XCTAssertEqual(said(.neither, "Someone wants to chat", "Tom Hill", .meet("acc_tom")), ["InFlite", "Someone wants to chat"])
    // The rest have nobody’s name to leave out, and names are as they came.
    XCTAssertEqual(said(.neither, "Dentist", "Due now", .todo("itm_1")), ["Dentist", "Due now"])
    XCTAssertEqual(said(.neither, "A message didn’t go", "Open it to send it again", nil), ["A message didn’t go", "Open it to send it again"])
    XCTAssertEqual(said(.names, "Priya", "Sent you a message", .chat("cht_1"), message: true), ["Priya", "Sent you a message"])
  }

  /// It’s held for as long as the notices’ own keys are: past the widgets’ pass, and not past whoever chose it.
  func testWhatTheyChoseOutlastsThePass() {
    let folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("show-\(UUID().uuidString)", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let shelf = Shelf(folder: folder), vault = MemoryVault()
    XCTAssertEqual(NoticeShow.now(vault), .names)
    vault.keep(Pass(account: "acc_ada", id: "tok_1", token: "if2_test", expires: Date().addingTimeInterval(86400)))
    NoticeShow.keep(.neither, vault)
    XCTAssertEqual(NoticeShow.now(vault), .neither)
    Here.passEnded(vault: vault, shelf: shelf)
    XCTAssertEqual(NoticeShow.now(vault), .neither)
    NoticeShow.keep(.names, vault)
    XCTAssertEqual(NoticeShow.now(vault), .names)
    NoticeShow.keep(.neither, vault)
    Here.signOut(vault: vault, shelf: shelf)
    XCTAssertEqual(NoticeShow.now(vault), .names)
  }

  // MARK: What waits for the page

  func testWhatOnlyThePageCanDoWaitsForIt() {
    let folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("acts-\(UUID().uuidString)", isDirectory: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let shelf = Shelf(folder: folder), vault = MemoryVault(), when = at("2026-12-21T09:00:00Z")
    NoticeActs.keep(NoticeAct(is: .read, of: "cht_1", at: when), shelf: shelf, vault: vault)
    XCTAssertEqual(NoticeActs.all(shelf: shelf, vault: vault).acts, [], "nobody’s signed in")
    vault.keep(Pass(account: "acc_ada", id: "tok_1", token: "if2_test", expires: Date().addingTimeInterval(86400)))
    let read = NoticeAct(is: .read, of: "cht_1", at: when), yes = NoticeAct(is: .yes, of: "acc_tom", at: when), no = NoticeAct(is: .no, of: "acc_tom", at: when)
    for act in [read, yes, no] { NoticeActs.keep(act, shelf: shelf, vault: vault) }
    XCTAssertEqual(NoticeActs.all(shelf: shelf, vault: vault).acts, [read, no])
    NoticeActs.done([read.id], shelf: shelf, vault: vault)
    XCTAssertEqual(NoticeActs.all(shelf: shelf, vault: vault).acts, [no])
    vault.keep(Pass(account: "acc_amir", id: "tok_2", token: "if2_other", expires: Date().addingTimeInterval(86400)))
    XCTAssertEqual(NoticeActs.all(shelf: shelf, vault: vault).acts, [])
  }

  /// A guest has no pass, and anyone may end theirs. The page does these signed in as it is, so they’re kept for whoever’s there.
  func testTheyNeedNoPass() throws {
    let folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("acts-\(UUID().uuidString)", isDirectory: true), name = "acts-\(UUID().uuidString)"
    let notes = try XCTUnwrap(UserDefaults(suiteName: name))
    defer { try? FileManager.default.removeItem(at: folder); notes.removePersistentDomain(forName: name) }
    let shelf = Shelf(folder: folder), vault = MemoryVault(), read = NoticeAct(is: .read, of: "cht_1", at: at("2026-12-21T09:00:00Z"))
    func all() -> [NoticeAct] { NoticeActs.all(shelf: shelf, vault: vault, notes: notes).acts }
    Here.match("acc_ada", vault: vault, shelf: shelf, notes: notes)
    XCTAssertFalse(NoticeActs.keep(read, shelf: shelf, vault: vault, notes: notes), "with no notifications there’s nothing to press")
    vault.keep(NoticeKeys(privateKey: Data([1]), publicKey: Data([4]), auth: Data([2])))
    XCTAssertTrue(NoticeActs.keep(read, shelf: shelf, vault: vault, notes: notes))
    XCTAssertEqual(NoticeActs.all(shelf: shelf, vault: vault, notes: notes).account, "acc_ada")
    XCTAssertEqual(all(), [read])
    // (made a member since, and given a pass)
    vault.keep(Pass(account: "acc_ada", id: "tok_1", token: "if2_test", expires: Date().addingTimeInterval(86400)))
    XCTAssertEqual(all(), [read])
    vault.remove(.pass)
    Here.match("acc_tom", vault: vault, shelf: shelf, notes: notes)
    XCTAssertEqual(all(), [], "somebody else’s here")
    XCTAssertFalse(NoticeActs.keep(read, shelf: shelf, vault: vault, notes: notes), "and has no notifications yet")
  }

  // MARK: The orb at rest

  func testTheOrbIsRoundAndInItsOwnColours() {
    let made = OrbStill.pixels(side: 40, colours: Look.orb)
    func at(_ x: Int, _ y: Int) -> [UInt8] { Array(made[(y * 40 + x) * 4..<(y * 40 + x) * 4 + 4]) }
    XCTAssertEqual(at(0, 0), [0, 0, 0, 0])
    XCTAssertEqual(at(20, 20)[3], 255)
    // (red at the top, as the live one is asleep)
    XCTAssertGreaterThan(at(20, 5)[0], at(20, 5)[2])
    XCTAssertEqual(OrbStill.pixels(side: 40, colours: []).max(), 0)
  }
}
