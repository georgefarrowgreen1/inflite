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
    // What’s due later stays when it is, as does one that repeats, and one that isn’t known here.
    XCTAssertEqual(Ticks.tomorrow(line("to-do", due: "2026-12-25"), said: said, now: now, zone: zone), Ticks.Move(due: nil, alert: next))
    XCTAssertEqual(Ticks.tomorrow(line("to-do", due: "2026-12-21", id: "itm_1@2026-12-21"), said: said, now: now, zone: zone), Ticks.Move(due: nil, alert: next))
    XCTAssertEqual(Ticks.tomorrow(nil, said: said, now: now, zone: zone), Ticks.Move(due: nil, alert: next))
    // Pressed days afterwards, and over the change of the clocks.
    XCTAssertEqual(Ticks.tomorrow(nil, said: said, now: at("2026-12-24T09:00:00Z"), zone: zone).alert, at("2026-12-24T17:00:00Z"))
    XCTAssertEqual(Ticks.tomorrow(nil, said: at("2027-03-27T17:00:00Z"), now: at("2027-03-27T17:05:00Z"), zone: zone).alert, at("2027-03-28T16:00:00Z"))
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
