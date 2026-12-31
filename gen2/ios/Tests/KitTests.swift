import XCTest

final class KitTests: XCTestCase {
  private var folder: URL!
  private var shelf: Shelf { Shelf(folder: folder) }
  private let ada = Pass(account: "acc_ada", id: "tok_1", token: "if2_ada", expires: Date(timeIntervalSince1970: 1_829_379_600))
  private let tom = Pass(account: "acc_tom", id: "tok_2", token: "if2_tom", expires: Date(timeIntervalSince1970: 1_829_379_600))
  private let keys = NoticeKeys(privateKey: Data([1]), publicKey: Data([4]), auth: Data([2]))

  override func setUp() { folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true) }
  override func tearDown() {
    try? FileManager.default.removeItem(at: folder)
    Answers.next = []
    Answers.asked = []
  }

  // MARK: - Settings and links

  func testSettings() {
    XCTAssertTrue(["inflite.ai", "2-next.inflite.ai"].contains(Settings.host), Settings.host)
    XCTAssertEqual(Settings.site.absoluteString, "https://\(Settings.host)")
    XCTAssertEqual(Settings.staging, Settings.host == "2-next.inflite.ai")
    XCTAssertEqual(Settings.scheme, Settings.staging ? "inflite-next" : "inflite")
    XCTAssertTrue(Settings.group.hasPrefix("group."))
    XCTAssertEqual(Settings.apnsHost, "api.sandbox.push.apple.com")
  }

  func testPagesOfOurs() {
    for path in ["/", "/day/2026-12-21", "/item/itm_1?from=notice#top", "/library/search?q=soup%20and%20bread", "/joining", "/apples", "/people/", "/?q=/v2/me"] {
      XCTAssertEqual(AppLink.path(path), path)
    }
  }

  func testNotPagesOfOurs() {
    for path in [
      "", "day", "//news.example", "/\\news.example", "/v2", "/v2/me", "/V2/me", "/%76%32/me", "/oauth/agree", "/mcp", "/apps/fitness", "/api/a", "/gen1/a", "/frame/mail",
      "/assets/a", "/hive/a", "/.well-known/a", "/auth/", "/account/a", "/identity-recovery", "/sw.js", "/icon-180.png", "/item/../v2/me", "/item/%2e%2e/v2/me", "/item/a%2F..%2F..%2Fv2", "/item//v2", "/item/a%5Cb", "/ v2",
      "/item/a\nb", "https://inflite.ai/day",
    ] { XCTAssertNil(AppLink.path(path), path) }
    XCTAssertNil(AppLink.path("/" + String(repeating: "a", count: 2000)), "too long")
  }

  func testLinks() throws {
    let page = "https://\(Settings.host)/item/itm_1?a=1#b"
    XCTAssertEqual(AppLink.url("/item/itm_1").absoluteString, "\(Settings.scheme)://open/item/itm_1")
    XCTAssertEqual(AppLink.url("/v2/me").absoluteString, "\(Settings.scheme)://open/")
    for good in [page, "\(Settings.scheme)://open/item/itm_1?a=1#b", "https://\(Settings.host):443/item/itm_1?a=1#b"] {
      XCTAssertEqual(AppLink.page(for: try XCTUnwrap(URL(string: good)))?.absoluteString, page, good)
    }
    XCTAssertEqual(AppLink.page(for: AppLink.url("/"))?.absoluteString, "https://\(Settings.host)/")
    for bad in [
      "http://\(Settings.host)/day", "https://news.example/day", "https://\(Settings.host):8443/day", "https://ada@\(Settings.host)/day", "https://\(Settings.host)/v2/me",
      "\(Settings.scheme)://shut/day", "\(Settings.scheme)://open/v2/me", "\(Settings.scheme):/day", "otherapp://open/day",
    ] { XCTAssertNil(AppLink.page(for: try XCTUnwrap(URL(string: bad))), bad) }
  }

  // MARK: - Times

  func testTimes() {
    let at = Date(timeIntervalSince1970: 1_766_304_000)
    for text in ["2025-12-21T08:00:00Z", "2025-12-21T08:00:00.000Z", "2025-12-21T09:00:00+01:00", "2025-12-21T08:00Z"] { XCTAssertEqual(Date(inflite: text), at, text) }
    XCTAssertEqual(at.inflite, "2025-12-21T08:00:00Z")
    for text in ["", "2025-12-21", "yesterday"] { XCTAssertNil(Date(inflite: text), text) }
  }

  // MARK: - Signing in and out

  func testWhatIsHeld() {
    let vault = MemoryVault()
    XCTAssertNil(vault.pass)
    XCTAssertTrue(vault.keep(ada))
    XCTAssertTrue(vault.keep(HealthKey(account: "acc_ada", key: "ifk_1")))
    XCTAssertTrue(vault.keep(keys))
    XCTAssertEqual(vault.pass, ada)
    XCTAssertEqual(vault.healthKey?.key, "ifk_1")
    XCTAssertEqual(vault.noticeKeys, keys)
  }

  func testSigningOutForgetsEverything() {
    let vault = MemoryVault()
    vault.keep(ada)
    vault.keep(HealthKey(account: "acc_ada", key: "ifk_1"))
    vault.keep(keys)
    shelf.keep(["a"], as: "day", account: "acc_ada", vault: vault)
    let told = expectation(forNotification: Here.changed, object: nil)
    Here.signOut(vault: vault, shelf: shelf)
    wait(for: [told], timeout: 1)
    for name in VaultName.allCases { XCTAssertNil(vault.read(name), name.rawValue) }
    XCTAssertFalse(FileManager.default.fileExists(atPath: folder.path))
  }

  func testAnotherAccountStartsWithNothing() {
    let vault = MemoryVault()
    Here.signIn(ada, vault: vault, shelf: shelf)
    vault.keep(HealthKey(account: "acc_ada", key: "ifk_1"))
    shelf.keep(["a"], as: "day", account: "acc_ada", vault: vault)
    let newer = Pass(account: "acc_ada", id: "tok_9", token: "if2_new", expires: ada.expires)
    Here.signIn(newer, vault: vault, shelf: shelf)
    XCTAssertNotNil(vault.healthKey, "the same person’s new pass changes nothing else")
    XCTAssertNotNil(shelf.read("day", as: [String].self))
    Here.signIn(tom, vault: vault, shelf: shelf)
    XCTAssertEqual(vault.pass, tom)
    XCTAssertNil(vault.healthKey)
    XCTAssertNil(shelf.read("day", as: [String].self))
  }

  func testWhatsHeldGoesWithWhoeverItWasFor() throws {
    let name = "KitTests.\(UUID().uuidString)"
    let notes = try XCTUnwrap(UserDefaults(suiteName: name))
    defer { notes.removePersistentDomain(forName: name) }
    let vault = MemoryVault()
    Here.match("acc_ada", vault: vault, shelf: shelf, notes: notes)
    vault.keep(ada)
    vault.keep(keys)
    Here.match("acc_ada", vault: vault, shelf: shelf, notes: notes)
    XCTAssertEqual(vault.pass, ada)
    Here.match("acc_tom", vault: vault, shelf: shelf, notes: notes)
    XCTAssertNil(vault.pass, "someone else is signed in on the page")
    XCTAssertNil(vault.noticeKeys)

    // (with no pass, all that says whose the keys are is who was there last)
    vault.keep(keys)
    Here.match("acc_tom", vault: vault, shelf: shelf, notes: notes)
    XCTAssertEqual(vault.noticeKeys, keys)
    Here.match("acc_ada", vault: vault, shelf: shelf, notes: notes)
    XCTAssertNil(vault.noticeKeys)
    vault.keep(keys)
    Here.match(nil, vault: vault, shelf: shelf, notes: notes)
    XCTAssertNil(vault.noticeKeys, "nobody is")
  }

  func testTheFirstOpeningClearsWhatAnEarlierInstallLeft() throws {
    let name = "KitTests.\(UUID().uuidString)"
    let notes = try XCTUnwrap(UserDefaults(suiteName: name))
    defer { notes.removePersistentDomain(forName: name) }
    let vault = MemoryVault()
    vault.keep(ada)
    Here.firstOpening(vault: vault, notes: notes)
    XCTAssertNil(vault.pass)
    vault.keep(ada)
    Here.firstOpening(vault: vault, notes: notes)
    XCTAssertEqual(vault.pass, ada, "only the first")
  }

  // MARK: - The shelf

  func testAnAnswerIsKeptOnlyForWhoIsSignedIn() {
    let vault = MemoryVault()
    shelf.keep(["a"], as: "day", account: "acc_ada", vault: vault)
    XCTAssertNil(shelf.read("day", as: [String].self), "nobody’s signed in")
    vault.keep(tom)
    shelf.keep(["a"], as: "day", account: "acc_ada", vault: vault)
    XCTAssertNil(shelf.read("day", as: [String].self), "someone else is")
    vault.keep(ada)
    shelf.keep(["a"], as: "day", account: "acc_ada", vault: vault)
    XCTAssertEqual(shelf.read("day", as: [String].self)?.value, ["a"])
    XCTAssertEqual(shelf.read("day", as: [String].self)?.account, "acc_ada")
    XCTAssertNil(shelf.read("day", as: [Int].self), "another shape")
  }

  /// InFlite has the true copy, so none of it goes into a backup: said each time, as signing out takes the whole folder.
  func testNothingKeptIsBackedUp() throws {
    let vault = MemoryVault()
    vault.keep(ada)
    func isLeftOut() throws -> Bool? { try URL(fileURLWithPath: folder.path).resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup }
    shelf.keep(["a"], as: "day", account: "acc_ada", vault: vault)
    XCTAssertEqual(try isLeftOut(), true)
    shelf.clear()
    shelf.stir()
    XCTAssertEqual(try isLeftOut(), true)
  }

  // MARK: - Calling

  private struct Thing: Codable, Equatable { let name: String }

  private func api(_ vault: Vault) throws -> Api {
    let c = URLSessionConfiguration.ephemeral
    c.protocolClasses = [Answers.self]
    return Api(vault: vault, shelf: shelf, session: URLSession(configuration: c), site: try XCTUnwrap(URL(string: "https://inflite.ai")))
  }

  private func fault(_ what: () async throws -> Void) async -> ApiFault? {
    do {
      try await what()
      return nil
    } catch { return error as? ApiFault }
  }

  func testACallCarriesThePass() async throws {
    let vault = MemoryVault()
    vault.keep(ada)
    Answers.next = [(200, "{\"name\":\"Soup\",\"more\":1}")]
    let got = try await api(vault).get("/v2/day", ["from": "2026-12-21T00:00:00+01:00", "to": "a b"], as: Thing.self)
    XCTAssertEqual(got, Thing(name: "Soup"))
    let asked = try XCTUnwrap(Answers.asked.first)
    XCTAssertEqual(asked.url?.absoluteString, "https://inflite.ai/v2/day?from=2026-12-21T00:00:00%2B01:00&to=a%20b")
    XCTAssertEqual(asked.value(forHTTPHeaderField: "Authorization"), "Bearer if2_ada")
    XCTAssertNil(asked.value(forHTTPHeaderField: "Cookie"))
  }

  func testAWriteCarriesItsKeyAndSaysItIsJson() async throws {
    let vault = MemoryVault()
    vault.keep(ada)
    Answers.next = [(200, "{\"name\":\"Soup\"}"), (200, "{\"name\":\"Part\"}")]
    _ = try await api(vault).post("/v2/items", Thing(name: "Soup"), key: "one:task", as: Thing.self)
    _ = try await api(vault).put("/v2/files/up/parts/1", bytes: Data([1, 2]), key: "one:f0:p1", as: Thing.self)
    XCTAssertEqual(Answers.asked.map(\.httpMethod), ["POST", "PUT"])
    XCTAssertEqual(Answers.asked.map { $0.value(forHTTPHeaderField: "Idempotency-Key") }, ["one:task", "one:f0:p1"])
    XCTAssertEqual(Answers.asked.map { $0.value(forHTTPHeaderField: "Content-Type") }, ["application/json", "application/octet-stream"])
  }

  func testWithNoPassNothingIsSent() async throws {
    let caller = try api(MemoryVault())
    let got = await fault { _ = try await caller.get("/v2/me", as: Thing.self) }
    XCTAssertEqual(got, .noPass)
    XCTAssertTrue(Answers.asked.isEmpty)
  }

  func testAPassThatHasEndedTakesAllButNotificationsWithIt() async throws {
    let vault = MemoryVault()
    vault.keep(ada)
    vault.keep(HealthKey(account: "acc_ada", key: "ifk_1"))
    vault.keep(keys)
    shelf.keep(["a"], as: "day", account: "acc_ada", vault: vault)
    Answers.next = [(401, "{\"error\":{\"code\":\"signed_out\",\"message\":\"That key has ended.\",\"request\":\"req_1\"}}")]
    let caller = try api(vault)
    let got = await fault { _ = try await caller.get("/v2/me", as: Thing.self) }
    XCTAssertEqual(got, .signedOut)
    XCTAssertNil(vault.pass)
    XCTAssertNil(vault.healthKey)
    XCTAssertNil(shelf.read("day", as: [String].self))
    XCTAssertEqual(vault.noticeKeys, keys, "the page may still be signed in, and says if it isn’t")
  }

  func testAConnectionsOwnKeySignsNobodyOut() async throws {
    let vault = MemoryVault()
    vault.keep(ada)
    Answers.next = [(204, ""), (401, "{\"error\":{\"code\":\"signed_out\",\"message\":\"No.\",\"request\":\"req_1\"}}")]
    let caller = try api(vault)
    try await caller.give(Thing(name: "a"), to: "apple-health", key: "ifk_1")
    XCTAssertEqual(Answers.asked.first?.url?.path, "/v2/in/apple-health")
    XCTAssertEqual(Answers.asked.first?.value(forHTTPHeaderField: "Authorization"), "Bearer ifk_1")
    let got = await fault { try await caller.give(Thing(name: "a"), to: "apple-health", key: "ifk_1") }
    XCTAssertEqual(got, .refused(status: 401, code: "signed_out", message: "No."))
    XCTAssertEqual(vault.pass, ada)
  }

  func testBusyRefusedAndUnreachable() async throws {
    let vault = MemoryVault()
    vault.keep(ada)
    let caller = try api(vault)
    Answers.next = [
      (429, "{\"error\":{\"code\":\"slow_down\",\"message\":\"Wait.\",\"retry\":7,\"request\":\"req_1\"}}"), (503, "not json"),
      (422, "{\"error\":{\"code\":\"cannot\",\"message\":\"That can’t be done.\",\"request\":\"req_1\"}}"), (200, "[]"),
    ]
    var got: [ApiFault?] = []
    for _ in 0..<5 { got.append(await fault { _ = try await caller.get("/v2/me", as: Thing.self) }) }
    XCTAssertEqual(got[0], .later(seconds: 7))
    XCTAssertEqual(got[1], .later(seconds: 60))
    XCTAssertEqual(got[2], .refused(status: 422, code: "cannot", message: "That can’t be done."))
    if case .refused(status: 200, code: "unreadable", message: _)? = got[3] {} else { XCTFail("\(String(describing: got[3]))") }
    XCTAssertEqual(got[4], .offline)
    XCTAssertEqual(vault.pass, ada)
  }

  func testThePassGoesNowhereElse() async throws {
    let vault = MemoryVault()
    vault.keep(ada)
    let caller = try api(vault)
    for path in ["https://news.example/v2/me", "//news.example/v2/me", "/api/me", "v2/me"] {
      let got = await fault { _ = try await caller.get(path, as: Thing.self) }
      XCTAssertNotNil(got, path)
    }
    XCTAssertTrue(Answers.asked.isEmpty)
  }
}

/// Answers in place of the internet, in order. With none left, there’s no connection.
private final class Answers: URLProtocol {
  static var next: [(status: Int, body: String)] = []
  static var asked: [URLRequest] = []

  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func stopLoading() {}
  override func startLoading() {
    Answers.asked.append(request)
    guard let url = request.url, !Answers.next.isEmpty else {
      client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
      return
    }
    let answer = Answers.next.removeFirst()
    if let http = HTTPURLResponse(url: url, statusCode: answer.status, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "application/json"]) {
      client?.urlProtocol(self, didReceive: http, cacheStoragePolicy: .notAllowed)
    }
    client?.urlProtocol(self, didLoad: Data(answer.body.utf8))
    client?.urlProtocolDidFinishLoading(self)
  }
}
