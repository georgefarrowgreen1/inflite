import XCTest

/// What the page may ask, held to Fixtures/bridge.json. The page’s own tests read the same file.
final class BridgeTests: XCTestCase {
  private var fixture: [String: Any] = [:]

  override func setUpWithError() throws {
    let at = try XCTUnwrap(Bundle(for: BridgeTests.self).url(forResource: "bridge", withExtension: "json"))
    fixture = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(contentsOf: at)) as? [String: Any])
  }

  private func list(_ name: String) throws -> [[String: Any]] { try XCTUnwrap(fixture[name] as? [[String: Any]]) }
  private func code(_ body: Any) -> BridgeCode? {
    do {
      _ = try PageAsk.read(body)
      return nil
    } catch { return error as? BridgeCode }
  }

  func testWhatIsRight() throws {
    for one in try list("good") {
      let message = try XCTUnwrap(one["message"])
      XCTAssertNoThrow(try PageAsk.read(message), one["say"] as? String ?? "")
    }
  }

  func testWhatIsWrong() throws {
    for one in try list("bad") {
      let message = try XCTUnwrap(one["message"])
      XCTAssertEqual(code(message)?.rawValue, one["code"] as? String, one["say"] as? String ?? "")
    }
  }

  func testEveryAskHasARightOneAndAWrongOne() throws {
    let all: Set<String> = [
      "hello", "token.set", "out", "health.ask", "health.on", "health.off", "health.now", "model.run", "model.stop", "notices.ask", "notices.off",
      "shares.take", "shares.done", "connect.open", "look", "icon", "settings", "files.take", "files.read", "files.done",
      "ride.start", "ride.look", "ride.mark", "ride.rows", "ride.done", "ride.turn", "ride.sensors",
      "native.at", "native.paper", "native.none", "native.pic", "native.big", "native.said", "native.use", "pace", "make.pick", "trainer", "tv", "astra.glass",
      "widgets.keep", "finds.keep", "acts.take", "acts.done",
      "native.keep", "notices.read", "notices.show", "watch.keep", "watch.off", "locks.known", "locks.open", "locks.set",
      "mind.run", "mind.found", "mind.stop", "mind.ready", "eye.take",
    ]
    func asked(_ name: String) throws -> Set<String> { Set(try list(name).compactMap { ($0["message"] as? [String: Any])?["do"] as? String }) }
    XCTAssertEqual(try asked("good"), all)
    XCTAssertTrue(try asked("bad").isSuperset(of: all))
  }

  /// A page that was said before something shut may have it in, so that the page knows can’t be heard ahead of it. What’s asked of the phone waits for nobody.
  func testThatItKnowsWhatsLockedWaitsBehindWhatItSaidBefore() {
    for name in ["native.paper", "native.none", "native.keep", "native.said", "native.pic", "native.at", "locks.known"] { XCTAssertTrue(PageAsk.isInLine(name), name) }
    for name in ["hello", "locks.open", "locks.set", "health.now", "ride.mark", "mind.run", "nativepaper"] { XCTAssertFalse(PageAsk.isInLine(name), name) }
  }

  func testWhatIsRead() throws {
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "hello", "account": NSNull()] as [String: Any]), .hello(account: nil))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "hello", "account": "acc_ada"] as [String: Any]), .hello(account: "acc_ada"))
    // (one that knows what to do about what’s locked says so, with nobody here as well)
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "hello", "account": "acc_ada", "locks": 1] as [String: Any]), .hello(account: "acc_ada", locks: true))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "hello", "account": NSNull(), "locks": 1] as [String: Any]), .hello(account: nil, locks: true))
    for odd in [2, "1", true] as [Any] { XCTAssertEqual(try PageAsk.read(["v": 1, "do": "hello", "account": "acc_ada", "locks": odd] as [String: Any]), .hello(account: "acc_ada")) }
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "locks.known", "n": 5] as [String: Any]), .locksKnown(5))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "locks.open", "area": "money"] as [String: Any]), .locksOpen(.money))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "locks.set", "area": "mail", "on": false] as [String: Any]), .locksSet(.mail, on: false))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "locks.set", "again": "closed"] as [String: Any]), .locksAgain(.closed))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "look", "theme": "auto"] as [String: Any]), .look(.auto))
    let id = UUID()
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "shares.done", "ids": [id.uuidString.lowercased()]] as [String: Any]), .sharesDone([id]))
    let token = "if2_" + String(repeating: "a", count: 43)
    XCTAssertEqual(
      try PageAsk.read(["v": 1, "do": "token.set", "account": "acc_ada", "id": "tok_1", "token": token, "expires": "2027-12-21T09:00:00.000Z"] as [String: Any]),
      .tokenSet(Pass(account: "acc_ada", id: "tok_1", token: token, expires: Date(timeIntervalSince1970: 1_829_379_600))))
  }

  func testAPageToKeepComesWithItsEnd() throws {
    let paper: [String: Any] = ["at": "/week", "title": "This week", "look": "plain", "parts": [] as [Any]]
    guard case .nativeKeep(let read, till: let till) = try PageAsk.read(["v": 1, "do": "native.keep", "paper": paper, "till": "2027-12-21T09:00:00.000Z"] as [String: Any]) else { return XCTFail("something else") }
    XCTAssertEqual(read.at, "/week")
    XCTAssertEqual(till, Date(timeIntervalSince1970: 1_829_379_600))
    // (a week can be as long as any other page)
    let long: [String: Any] = ["at": "/week", "title": "This week", "look": "plain", "parts": [["id": "a", "k": "say", "text": String(repeating: "a", count: PageAsk.most)]]]
    XCTAssertNil(code(["v": 1, "do": "native.keep", "paper": long, "till": "2027-12-21T09:00:00.000Z"] as [String: Any]))
  }

  func testWhatsReadAndWhatNoticesShow() throws {
    XCTAssertEqual(
      try PageAsk.read(["v": 1, "do": "notices.read", "chats": ["cht_1", "cht_2"], "at": "2027-12-21T09:00:00.000Z"] as [String: Any]),
      .noticesRead(chats: ["cht_1", "cht_2"], at: Date(timeIntervalSince1970: 1_829_379_600)))
    func many(_ n: Int) -> BridgeCode? { code(["v": 1, "do": "notices.read", "chats": (0..<n).map { "cht_\($0)" }, "at": "2027-12-21T09:00:00.000Z"] as [String: Any]) }
    XCTAssertNil(many(500))
    XCTAssertEqual(many(501), .wrong)
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "notices.show", "show": "none"] as [String: Any]), .noticesShow(.neither))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "notices.show", "show": "names"] as [String: Any]), .noticesShow(.names))
  }

  func testSpeedIsCopiedWithWhatThePageKnows() throws {
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "pace"] as [String: Any]), .pace(copy: false, more: nil))
    XCTAssertEqual(try PageAsk.read(["v": 1, "do": "pace", "copy": true, "more": "Astra: 1920 x 1080"] as [String: Any]), .pace(copy: true, more: "Astra: 1920 x 1080"))
    XCTAssertEqual(code(["v": 1, "do": "pace", "copy": true, "more": String(repeating: "a", count: 2001)] as [String: Any]), .wrong)
  }

  func testSessionsForTheWatchKeepTheirRepeats() throws {
    let sent = try list("good").compactMap { $0["message"] as? [String: Any] }.first { $0["do"] as? String == "watch.keep" }
    guard case .watchKeep(account: "acc_ada", let plans) = try PageAsk.read(try XCTUnwrap(sent)) else { return XCTFail("something else") }
    XCTAssertEqual(plans.map(\.sport), [.ride, .run, .run])
    XCTAssertEqual(plans[0].starts, Date(inflite: "2026-12-22T08:00:00Z"))
    XCTAssertEqual(plans[0].steps.map(\.repeat), [nil, 4, nil])
    XCTAssertEqual(plans[0].steps[1].steps?.map(\.name), ["4 min, 250 W", "3 min easy"])
    XCTAssertEqual(plans[0].steps[1].steps?.first?.watts, [245, 255])
    XCTAssertEqual(plans[1].steps.first?.speed, [2.78, 3.03])
    XCTAssertEqual([plans[1].starts == nil, plans[1].day == nil], [false, true])
    XCTAssertEqual(plans[2].day, "2026-12-24")
  }

  func testWhatsPressedOnANotificationIsPutAsThePageHasIt() {
    let act = NoticeAct(is: .read, of: "cht_1", at: Date(timeIntervalSince1970: 1_829_379_600), id: UUID(uuidString: "0f9c1f0e-6c1b-4c1e-9d59-1f2e3d4c5b6a")!)
    XCTAssertEqual(act.words as? [String: String], ["id": "0f9c1f0e-6c1b-4c1e-9d59-1f2e3d4c5b6a", "is": "read", "of": "cht_1", "at": Date(timeIntervalSince1970: 1_829_379_600).inflite])
    XCTAssertEqual(FromApp.acts.words as? [String: String], ["t": "acts"])
  }

  func testWhatIsNotAMessage() {
    for body in ["hello", 1, NSNull(), [1, 2], Date(), ["v": 1, "do": "hello", "account": Date()] as [String: Any]] as [Any] { XCTAssertEqual(code(body), .wrong) }
    let more = String(repeating: "a", count: PageAsk.most)
    XCTAssertEqual(code(["v": 1, "do": "out", "more": more] as [String: Any]), .wrong, "too big")
    XCTAssertNil(code(["v": 1, "do": "out", "more": String(more.dropLast(100))] as [String: Any]), "just small enough")
  }

  func testLengthsAreCountedAsThePageCountsThem() {
    func run(_ text: String) -> BridgeCode? { code(["v": 1, "do": "model.run", "id": "a", "instructions": "a", "text": text] as [String: Any]) }
    XCTAssertNil(run(String(repeating: "\u{1F331}", count: 3000)))
    XCTAssertEqual(run(String(repeating: "\u{1F331}", count: 3001)), .wrong)
  }

  func testWhoIsHeard() {
    func allows(_ main: Bool = true, _ scheme: String = "https", _ host: String = "inflite.ai", _ port: Int = 0) -> Bool {
      BridgeOrigin.allows(mainFrame: main, scheme: scheme, host: host, port: port, site: "inflite.ai")
    }
    XCTAssertTrue(allows())
    XCTAssertTrue(allows(true, "https", "inflite.ai", 443))
    XCTAssertFalse(allows(false), "a frame")
    XCTAssertFalse(allows(true, "http"))
    XCTAssertFalse(allows(true, "https", "inflite.ai", 8443))
    for host in ["2.inflite.ai", "a.inflite.ai", "2-next.inflite.ai", "inflite.ai.example", ""] { XCTAssertFalse(allows(true, "https", host), host) }
    XCTAssertFalse(BridgeOrigin.allows(mainFrame: true, scheme: "https", host: "", port: 0, site: ""))
  }

  func testWhatTheAppSaysOfItself() throws {
    let said = try XCTUnwrap(fixture["hello"] as? [String: Any])
    let hello = try JSONDecoder.inflite.decode(HelloAnswer.self, from: JSONSerialization.data(withJSONObject: said))
    XCTAssertEqual(hello.words as NSDictionary, said as NSDictionary)
    XCTAssertNotNil(hello.pass)
    XCTAssertEqual(hello.can.ride, true)
    XCTAssertEqual(hello.can.mind, MindSize(size: "large", room: 8192, name: "Core Advanced"))
    XCTAssertEqual(hello.can.hears, true)
    XCTAssertEqual([hello.can.keeps, hello.can.reads, hello.can.shows, hello.can.watch], [true, true, true, true])
    XCTAssertEqual(hello.can.picks, true)
    XCTAssertEqual(hello.can.talk, true)
    XCTAssertEqual(hello.can.held, true)
    XCTAssertEqual(hello.can.marks, true)
    XCTAssertEqual(hello.can.inside, true)
    XCTAssertEqual(hello.can.purse, true)
    let nobody = HelloAnswer(
      app: hello.app, ios: hello.ios, can: hello.can, pass: nil, health: "off", notices: "ask", waiting: 0)
    XCTAssertTrue(nobody.words["pass"] is NSNull, "said, and not left out")
    XCTAssertNil(nobody.words["refused"], "nothing was")
  }

  func testEveryIconHasItsPicture() {
    XCTAssertEqual(HomeIcon.allCases.map(\.asset), [nil, "Daybreak", "Petal"])
    for icon in HomeIcon.allCases { XCTAssertEqual(HomeIcon.named(icon.asset), icon) }
    XCTAssertEqual(HomeIcon.named("One that’s gone"), .porcelain)
  }

  func testSomethingShared() throws {
    let said = try XCTUnwrap(fixture["toSeal"] as? [String: Any])
    let id = try XCTUnwrap(UUID(uuidString: try XCTUnwrap(said["id"] as? String)))
    let at = try XCTUnwrap(Date(inflite: try XCTUnwrap(said["at"] as? String)))
    let one = ToSeal(id: id, at: at, title: said["title"] as? String ?? "", text: said["text"] as? String, link: said["link"] as? String)
    XCTAssertEqual(one.words as NSDictionary, said as NSDictionary)
    XCTAssertEqual(Set(ToSeal(id: id, at: at, title: "Soup", text: nil, link: nil).words.keys), ["id", "at", "title"])
  }

  func testWhatTheAppTellsThePage() throws {
    for said in try list("events") {
      let event: FromApp
      switch said["t"] as? String {
      case "go": event = .go(try XCTUnwrap(said["url"] as? String))
      case "shares": event = .shares
      case "state":
        let hello = try XCTUnwrap(said["hello"] as? [String: Any])
        event = .state(try JSONDecoder.inflite.decode(HelloAnswer.self, from: JSONSerialization.data(withJSONObject: hello)))
      case "ride": event = .ride(try JSONDecoder().decode(RideNow.self, from: JSONSerialization.data(withJSONObject: try XCTUnwrap(said["now"]))))
      case "press": event = .press(at: try XCTUnwrap(said["at"] as? String), id: try XCTUnwrap(said["id"] as? String), value: said["value"] as? String)
      case "back": event = .back(to: said["to"] as? String)
      case "trainer":
        let now = try XCTUnwrap(said["now"] as? [String: Any])
        let first = try XCTUnwrap((now["found"] as? [[String: Any]])?.first)
        let found = TrainerNow.Found(id: try XCTUnwrap(UUID(uuidString: first["id"] as? String ?? "")), name: first["name"] as? String ?? "", state: first["state"] as? String ?? "", steers: first["steers"] as? Bool ?? false)
        var trainer = TrainerNow()
        trainer.found = [found]
        trainer.watts = now["watts"] as? Double
        trainer.cadence = now["cadence"] as? Double
        trainer.speed = now["speed"] as? Double
        trainer.heart = now["heart"] as? Double
        trainer.range = now["range"] as? [Double]
        trainer.aim = ((now["aim"] as? [String: Any])?["grade"] as? Double).map { TrainerAim.grade($0) }
        event = .trainer(trainer)
      case "tv": event = .tv(here: try XCTUnwrap(said["here"] as? Bool), on: try XCTUnwrap(said["on"] as? Bool))
      case "acts": event = .acts
      case "heat": event = .heat(level: try XCTUnwrap(said["level"] as? Int), low: try XCTUnwrap(said["low"] as? Bool))
      case "look":
        event = .look(
          id: try XCTUnwrap(said["id"] as? String), call: try XCTUnwrap(said["call"] as? String), name: try XCTUnwrap(said["name"] as? String), args: try XCTUnwrap(said["args"] as? String))
      case "wrote": event = .wrote(id: try XCTUnwrap(said["id"] as? String), text: try XCTUnwrap(said["text"] as? String))
      case "asked": event = .asked(text: try XCTUnwrap(said["text"] as? String), on: try XCTUnwrap(said["on"] as? String))
      case "locks": event = .locks(try JSONDecoder.inflite.decode(LocksSaid.self, from: JSONSerialization.data(withJSONObject: try XCTUnwrap(said["locks"]))))
      default: return XCTFail("nothing the app says")
      }
      XCTAssertEqual(event.words as NSDictionary, said as NSDictionary)
    }
  }
}
