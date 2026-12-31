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
    // (and so is a page of the app’s own, which is how one that’s been read is known)
    XCTAssertEqual(NoticeKind.of(url: "/people/chat/cht_1", tag: nil), .chat("cht_1"))
    XCTAssertNil(NoticeKind.of(url: "/people/chat/cht_1/about", tag: nil))
  }

  /// Without the widgets’ pass nothing’s offered that needs it. What the page does needs none.
  func testOnlyWhatCanBeDoneIsOffered() {
    let all: [NoticeKind] = [.todo("itm_1"), .chat("cht_1"), .meet("acc_tom"), .warning]
    XCTAssertEqual(all.map { $0.category(hasPass: true) }, ["todo", "chat", "meet", "warning"])
    XCTAssertEqual(all.map { $0.category(hasPass: false) }, ["todo-open", "chat", "meet", "warning"])
  }

  func testTheRestOnlyOpen() {
    for (url, tag) in [("/item/itm_1", "itm_1:15"), ("/item/itm_1", "itm_1:leave"), ("/weather", "rain:home"), ("/mail/t_1", "t_1"), ("/people/chat/cht_1", "later cht_1"), ("/money", "bill:1"), ("/item/x", "itm_a/../b:due"), ("/people/chat/a/b", "a")] as [(String, String)] {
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
