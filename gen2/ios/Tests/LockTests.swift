import XCTest

/// Money, Mail and Chats behind Face ID: what’s shut and when, which page is of which, and what a notification says instead. Everybody in it is made up.
final class LockTests: XCTestCase {
  private let all = Set(LockArea.allCases)
  private func on(_ areas: LockArea..., again: LockAgain = .minute) -> LockKept { .set(LockSet(account: "acc_ada", on: Set(areas), again: again)) }

  // MARK: - Whose page it is

  /// The page has the same list, and is held to the same file (app/test/native-locks.test.ts).
  func testEachPageIsOfTheSameAreasHereAsInThePage() throws {
    let at = try XCTUnwrap(Bundle(for: LockTests.self).url(forResource: "lock-paths", withExtension: "json"))
    let said = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: at)) as? [[Any]])
    XCTAssertGreaterThan(said.count, 40)
    for one in said {
      let path = try XCTUnwrap(one.first as? String), areas = try XCTUnwrap(one.last as? [String])
      XCTAssertEqual(Set(areas), Set(LockArea.of(path: path).map(\.rawValue)), path)
    }
  }

  func testItsCalledWhatItIs() {
    XCTAssertEqual(LockArea.allCases.map { LockArea.isLocked([$0]) }, ["Money is locked", "Mail is locked", "Chats are locked"])
    XCTAssertEqual(LockArea.isLocked([.chats, .mail]), "Mail and Chats are locked")
    XCTAssertEqual(LockArea.names(all), "Money, Mail and Chats")
    XCTAssertEqual(LockArea.isOpen([.money]), "Money is open")
  }

  // MARK: - When it shuts

  func testAllThatsOnIsShutAsTheAppOpens() {
    var its = LockState(kept: on(.money, .chats))
    XCTAssertEqual(its.shut, [.money, .chats])
    XCTAssertFalse(its.trusts, "the page hasn’t said a word yet")
    XCTAssertTrue(its.isShut(path: "/money"))
    XCTAssertTrue(its.isShut(path: "/people/chat/acc_ben?write=1"))
    XCTAssertFalse(its.isShut(path: "/mail"))
    XCTAssertFalse(its.isShut(path: "/"))
    its.heard(1)
    XCTAssertTrue(its.trusts)
  }

  func testNothingOnIsNothingShut() {
    let its = LockState(kept: .none)
    XCTAssertTrue(its.shut.isEmpty && its.trusts && !its.isOpen)
    XCTAssertFalse(its.isShut(path: "/week/../money"))
  }

  /// Before the phone’s first been unlocked the keychain can’t be read, and that isn’t the same as there being nothing in it.
  func testWhatCantBeReadIsShutAndThenIsntIfTheresNothing() {
    let vault = MemoryVault()
    vault.isUnreadable = true
    XCTAssertEqual(LockKept.now(vault), .unreadable)
    var its = LockState(kept: LockKept.now(vault))
    XCTAssertEqual(its.shut, all)
    vault.isUnreadable = false
    its.keep(LockKept.now(vault))
    XCTAssertTrue(its.shut.isEmpty && its.trusts)
    // (and something that’s there and makes no sense is as good as unread)
    vault.write(.lock, Data("nonsense".utf8))
    XCTAssertEqual(LockKept.now(vault), .unreadable)
  }

  func testItShutsOnceTheyveBeenAwayLongEnough() {
    let all: [(LockAgain, still: TimeInterval, shut: TimeInterval?)] = [(.now, -1, 0), (.minute, 59, 61), (.quarter, 14 * 60, 16 * 60), (.closed, 90 * 86_400, nil)]
    for (again, still, shut) in all {
      var its = LockState(kept: on(.money, .mail, again: again))
      its.opened([.money])
      XCTAssertFalse(its.away(for: still), again.rawValue)
      XCTAssertEqual(its.shut, [.mail], again.rawValue)
      guard let shut else { continue }
      let was = its.turn
      XCTAssertTrue(its.away(for: shut), again.rawValue)
      XCTAssertEqual(its.shut, [.money, .mail], again.rawValue)
      XCTAssertEqual(its.turn, was + 1)
      XCTAssertEqual(its.strict, its.turn)
      XCTAssertFalse(its.away(for: shut), "it’s shut already")
    }
  }

  /// Nothing the page says is drawn from when something shuts until it’s said that it knows of that.
  func testThePageIsBelievedOnlyOnceItKnows() {
    var its = LockState(kept: on(.money, .chats))
    its.heard(1)
    its.opened([.money])
    XCTAssertTrue(its.trusts, "opening takes nothing back")
    XCTAssertEqual(its.turn, 2)
    its.heard(2)
    XCTAssertTrue(its.away(for: 61))
    XCTAssertFalse(its.trusts)
    its.heard(2)
    XCTAssertFalse(its.trusts, "that was from before")
    its.heard(99)
    XCTAssertFalse(its.trusts, "there’s been no such thing")
    its.heard(3)
    XCTAssertTrue(its.trusts)
    its.pageGone()
    XCTAssertFalse(its.trusts, "the next page hasn’t been told")
    its.heard(3)
    XCTAssertTrue(its.trusts)
    // (with nothing shut there’s nothing for it to know)
    its.opened([.money, .chats])
    its.pageGone()
    XCTAssertTrue(its.trusts)
  }

  func testTurnedOnItStaysOpenUntilTheyLeave() {
    var its = LockState(kept: on(.mail))
    its.heard(1)
    its.keep(on(.mail, .money), opening: [.money])
    XCTAssertEqual(its.shut, [.mail])
    XCTAssertTrue(its.trusts && its.isOpen)
    XCTAssertEqual(its.turn, 2)
    XCTAssertTrue(its.away(for: 61))
    XCTAssertEqual(its.shut, [.mail, .money])
    // (turned off, and on again by some other way, it isn’t open for having been so before)
    its.opened([.money])
    its.keep(on(.mail))
    XCTAssertFalse(its.isOpen)
    its.heard(its.turn)
    its.keep(on(.mail, .money))
    XCTAssertEqual(its.shut, [.mail, .money])
    XCTAssertFalse(its.trusts)
  }

  func testLaterIsFaceIDsToSayAndSoonerIsnt() {
    let inOrder: [LockAgain] = [.now, .minute, .quarter, .closed]
    for (i, a) in inOrder.enumerated() { for (j, b) in inOrder.enumerated() { XCTAssertEqual(a.isLater(than: b), i > j, "\(a) \(b)") } }
  }

  // MARK: - Whose it is

  /// A guest has no pass here, and may have no notices either, so the lock itself says whose it is.
  func testItGoesWithWhoseItIs() throws {
    let notes = try XCTUnwrap(UserDefaults(suiteName: "lock-tests-\(UUID().uuidString)")), shelf = Shelf(folder: FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString))
    let vault = MemoryVault(), set = LockSet(account: "acc_ada", on: [.money])
    func holds() -> Bool { LockKept.now(vault) == .set(set) }
    for (next, stays) in [("acc_ada", true), ("acc_ben", false), (nil, false)] as [(String?, Bool)] {
      vault.write(.lock, try JSONEncoder().encode(set))
      Here.match(next, vault: vault, shelf: shelf, notes: notes)
      XCTAssertEqual(holds(), stays, next ?? "nobody")
    }
    vault.write(.lock, try JSONEncoder().encode(set))
    // (a pass that’s only run out isn’t somebody going)
    Here.passEnded(vault: vault, shelf: shelf)
    XCTAssertTrue(holds())
    Here.signOut(vault: vault, shelf: shelf)
    XCTAssertEqual(LockKept.now(vault), .none)
  }

  // MARK: - Notifications

  private struct Came {
    let url: String
    var tag: String?
    var chat: String?
    let k: String?
  }
  private func says(_ one: Came, _ areas: LockArea...) -> String? { NoticeHush(on: Set(areas)).said(url: one.url, tag: one.tag, chat: one.chat, kind: one.k)?.body }

  func testWhatsLockedIsOnlySaidToBeThere() {
    let letter = Came(url: "/people/mail/thr_1", tag: "thr_1", k: "mail"), chat = Came(url: "/people/chat/cht_1?at=msg_2", tag: "cht_1", chat: "cht_1", k: "chat"), bill = Came(url: "/money", tag: "itm_1", k: "money")
    let meet = Came(url: "/people", tag: "ask acc_tom", k: "chat"), answer = Came(url: "/item/itm_2", tag: "itm_2", k: "mail")
    for one in [letter, answer] { XCTAssertEqual(says(one, .mail), "There’s something new in Mail") }
    for one in [chat, meet] { XCTAssertEqual(says(one, .chats), "There’s something new in Chats") }
    XCTAssertEqual(says(bill, .money), "There’s something new in Money")
    // (the others aren’t locked by it, and nor’s anything with nothing on)
    XCTAssertNil(says(letter, .money, .chats))
    XCTAssertNil(says(chat, .money, .mail))
    XCTAssertNil(says(bill, .mail, .chats))
    for one in [letter, answer, chat, meet, bill] { XCTAssertNil(says(one)) }
    let hushed = NoticeHush(on: all).said(url: letter.url, tag: letter.tag, chat: nil, kind: "mail")
    XCTAssertEqual(hushed?.title, "InFlite")
    XCTAssertEqual(hushed?.thread, "mail", "nor do they say which letter by being put together")
  }

  /// One about somebody getting into their account is always said in full, and so is anything else that isn’t of these.
  func testTheRestAreLeftAsTheyAre() {
    let account = [Came(url: "/welcome/stop", k: "account"), Came(url: "/people", k: "account"), Came(url: "/", k: "account")]
    let plain = [Came(url: "/item/itm_bread", tag: "itm_bread:due", k: "reminder"), Came(url: "/weather", tag: "warn:Keswick:wind", k: "weather"), Came(url: "/fitness", k: "fitness"), Came(url: "/space/spc_1", k: "space")]
    for one in account + plain { XCTAssertNil(NoticeHush(on: all).said(url: one.url, tag: one.tag, chat: nil, kind: one.k), one.url) }
    // (the day’s summary names what’s to be paid)
    XCTAssertEqual(says(Came(url: "/", tag: "morning", k: "morning"), .money), "Your day is ready")
    XCTAssertNil(says(Came(url: "/", tag: "morning", k: "morning"), .mail, .chats))
    // (one from a service that doesn’t say what sort it is could be anything)
    XCTAssertEqual(says(Came(url: "/item/itm_2", k: nil), .mail), "There’s something new")
    XCTAssertEqual(says(Came(url: "/people/chat/cht_1", k: nil), .chats), "There’s something new in Chats")
  }

  func testWithTheKeychainUnreadEveryOneIsHushed() {
    let vault = MemoryVault()
    vault.isUnreadable = true
    XCTAssertEqual(LockKept.now(vault).on, all)
  }

  func testAWidgetNeverHasABillOrAMessage() throws {
    for (type, shows) in [("event", true), ("task", true), ("money", false), ("message", false)] {
      let line = try JSONDecoder().decode(DayAnswer.Line.self, from: Data("{\"id\": \"itm_1\", \"type\": \"\(type)\", \"slot\": \"all-day\", \"title\": \"Boiler cover\"}".utf8))
      XCTAssertEqual(WidgetAnswers.isPlan(line), shows, type)
    }
  }
}
