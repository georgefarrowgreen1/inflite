import XCTest

/// A site that answers from a list, for the few calls native code makes. Nothing leaves the machine.
final class PretendSite: URLProtocol {
  /// What to answer: a status and JSON, or nil for no connection.
  static var answer: (URLRequest) -> (Int, String)? = { _ in nil }
  /// "POST /v2/items <key>", in order.
  static var asked: [String] = []

  static let url = URL(string: "https://inflite.example")!

  static func session(_ answer: @escaping (URLRequest) -> (Int, String)?) -> URLSession {
    self.answer = answer
    asked = []
    let how = URLSessionConfiguration.ephemeral
    how.protocolClasses = [PretendSite.self]
    return URLSession(configuration: how)
  }

  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func startLoading() {
    let query = request.url?.query.map { "?\($0)" } ?? ""
    Self.asked.append([request.httpMethod, (request.url?.path ?? "") + query, request.value(forHTTPHeaderField: "Idempotency-Key")].compactMap { $0 }.joined(separator: " "))
    guard let (status, body) = Self.answer(request), let url = request.url, let answer = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "application/json"]) else {
      client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
      return
    }
    client?.urlProtocol(self, didReceive: answer, cacheStoragePolicy: .notAllowed)
    client?.urlProtocol(self, didLoad: Data(body.utf8))
    client?.urlProtocolDidFinishLoading(self)
  }
  override func stopLoading() {}
}

final class SharingTests: XCTestCase {
  private let id = UUID(uuidString: "11111111-2222-4333-8444-555555555555")!
  private let uuid = "11111111-2222-4333-8444-555555555555"
  private var folder = URL(fileURLWithPath: NSTemporaryDirectory())
  private var shelf: Shelf { Shelf(folder: folder) }
  private let vault = MemoryVault()

  override func setUp() {
    folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("sharing-\(UUID().uuidString)", isDirectory: true)
    vault.keep(Pass(account: "acc_ada", id: "tok_1", token: "if2_test", expires: Date().addingTimeInterval(86400)))
  }
  override func tearDown() { try? FileManager.default.removeItem(at: folder) }

  @discardableResult private func share(_ place: SharedThing.Place, id: UUID? = nil, account: String = "acc_ada", at: Date = Date(), title: String = "Boiler", text: String? = nil, link: String? = nil, due: String? = nil, file: String? = nil) throws -> UUID {
    let draft = try XCTUnwrap(Sharing.draft(shelf: shelf))
    var files: [SharedFile] = []
    if let file {
      try Data(file.utf8).write(to: draft.appendingPathComponent("f0"))
      files = [SharedFile(name: "boiler.txt", mime: "text/plain", size: file.utf8.count, stored: "f0")]
    }
    let thing = SharedThing(id: id ?? self.id, account: account, at: at, place: place, title: title, text: text, link: link, due: due, files: files)
    XCTAssertTrue(Sharing.keep(thing, from: draft, shelf: shelf))
    return thing.id
  }
  private func send(_ answer: @escaping (URLRequest) -> (Int, String)?) async {
    let api = Api(vault: vault, shelf: shelf, session: PretendSite.session(answer), site: PretendSite.url)
    await Sharing.sendWaiting(api: api, shelf: shelf, vault: vault)
  }
  /// The service, as it answers when all is well. Files go up four bytes at a time.
  private func well(_ request: URLRequest) -> (Int, String)? {
    let path = request.url?.path ?? ""
    if path == "/v2/files" { return (200, #"{"upload":"upl_1","part":4,"parts":2}"#) }
    if path.contains("/parts/") { return (200, #"{"etag":"e"}"#) }
    return (200, #"{"item":{"id":"itm_made"},"journal":"jrn_1"}"#)
  }

  func testADraftIsntFoundUntilItsKept() throws {
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 0)
    let draft = try XCTUnwrap(Sharing.draft(shelf: shelf))
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 0)
    try share(.library, text: "Words")
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 1)
    // (a share sheet still open keeps its draft; one from yesterday was closed)
    Sharing.tidy(shelf: shelf)
    XCTAssertTrue(FileManager.default.fileExists(atPath: draft.path))
    Sharing.tidy(shelf: shelf, now: Date().addingTimeInterval(2 * 86400))
    XCTAssertFalse(FileManager.default.fileExists(atPath: draft.path))
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 1)
  }

  func testWordsWaitForThePageAndAreNeverSentFromHere() async throws {
    let first = try share(.library, at: Date(timeIntervalSince1970: 100), title: "Older", text: "Words", link: "https://example.com/a")
    let second = try share(.library, id: UUID(), at: Date(timeIntervalSince1970: 200), title: "Newer", text: "Newer")
    XCTAssertEqual(Sharing.toSeal(shelf: shelf), [
      ToSeal(id: first, at: Date(timeIntervalSince1970: 100), title: "Older", text: "Words", link: "https://example.com/a"),
      ToSeal(id: second, at: Date(timeIntervalSince1970: 200), title: "Newer", text: nil, link: nil),
    ])
    await send(well)
    XCTAssertEqual(PretendSite.asked, [])
    Sharing.sealed([first, UUID()], shelf: shelf)
    XCTAssertEqual(Sharing.toSeal(shelf: shelf).map(\.id), [second])
    Sharing.sealed([second], shelf: shelf)
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 0)
  }

  func testATasksFileGoesUpFirst() async throws {
    try share(.task, file: "123456")
    await send(well)
    XCTAssertEqual(PretendSite.asked, [
      "POST /v2/files \(uuid):f0:start", "PUT /v2/files/upl_1/parts/1 \(uuid):f0:p1", "PUT /v2/files/upl_1/parts/2 \(uuid):f0:p2",
      "POST /v2/files/upl_1/finish \(uuid):f0:finish", "POST /v2/items \(uuid):task",
    ])
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 0)
  }

  func testLosingTheConnectionCarriesOnFromThere() async throws {
    try share(.library, file: "123456")
    await send { $0.url?.path.hasSuffix("/parts/2") == true ? nil : self.well($0) }
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 1)
    await send(well)
    XCTAssertEqual(PretendSite.asked, ["PUT /v2/files/upl_1/parts/2 \(uuid):f0:p2", "POST /v2/files/upl_1/finish \(uuid):f0:finish"])
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 0)
  }

  func testAnUploadThatsGoneIsStartedAgainUnderNewKeys() async throws {
    try share(.library, file: "123")
    var gone = true
    await send { request in
      if request.url?.path.contains("/parts/") == true, gone { gone = false; return (404, #"{"error":{"code":"not_found","message":"That upload isn’t here any more. Start it again.","request":"r"}}"#) }
      return request.url?.path == "/v2/files" ? (200, #"{"upload":"upl_2","part":4,"parts":1}"#) : self.well(request)
    }
    XCTAssertEqual(PretendSite.asked, [
      "POST /v2/files \(uuid):f0:start", "PUT /v2/files/upl_2/parts/1 \(uuid):f0:p1",
      "POST /v2/files \(uuid):f0r1:start", "PUT /v2/files/upl_2/parts/1 \(uuid):f0r1:p1", "POST /v2/files/upl_2/finish \(uuid):f0r1:finish",
    ])
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 0)
  }

  func testAFilesWordsStillWaitOnceItHasGone() async throws {
    try share(.library, text: "What the boiler said", file: "123456")
    await send(well)
    XCTAssertEqual(Sharing.toSeal(shelf: shelf).map(\.id), [id])
    await send(well)
    XCTAssertEqual(PretendSite.asked, [])
    Sharing.sealed([id], shelf: shelf)
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 0)
  }

  func testOneThatsRefusedDoesntHoldUpTheRest() async throws {
    try share(.task, at: Date(timeIntervalSince1970: 100))
    try share(.task, id: UUID(), at: Date(timeIntervalSince1970: 200))
    var times = 0
    await send { request in
      times += 1
      return times == 1 ? (400, #"{"error":{"code":"bad_request","message":"That id is taken.","request":"r"}}"#) : self.well(request)
    }
    XCTAssertEqual(Sharing.things(shelf: shelf).map(\.id), [id])
  }

  /// It says why, once, and is left alone until they say, or the app’s opened afresh.
  func testWhatInFliteWontTakeSaysWhy() async throws {
    try share(.library, title: "Film", file: "123456")
    var times = 0
    func go(again: Bool = false, _ answer: @escaping (URLRequest) -> (Int, String)?) async -> [SharedThing] {
      let api = Api(vault: vault, shelf: shelf, session: PretendSite.session { times += 1; return answer($0) }, site: PretendSite.url)
      return await Sharing.sendWaiting(again: again, api: api, shelf: shelf, vault: vault)
    }
    let full: (URLRequest) -> (Int, String)? = { _ in (403, #"{"error":{"code":"cannot","message":"There’s no room left for that.","request":"r"}}"#) }
    let first = await go(full)
    XCTAssertEqual(first.map(\.title), ["Film"])
    XCTAssertEqual(first.map(\.refused), ["There’s no room left for that."])
    XCTAssertEqual([Sharing.waiting(shelf: shelf), Sharing.refused(shelf: shelf)], [0, 1])
    let second = await go(full)
    XCTAssertEqual(second, [])
    XCTAssertEqual(times, 1, "it isn’t sent each time")
    let third = await go(again: true) { _ in nil }
    XCTAssertEqual(third, [], "no connection says nothing of it")
    XCTAssertEqual(Sharing.refused(shelf: shelf), 1)
    _ = await go(again: true, well)
    XCTAssertEqual(Sharing.things(shelf: shelf), [])
    // One whose file has gone from the phone can never go.
    try share(.library, id: UUID(), title: "Gone", file: "123456")
    let gone = try XCTUnwrap(Sharing.things(shelf: shelf).first), its = try XCTUnwrap(Sharing.folder(of: gone.id, shelf: shelf))
    try FileManager.default.removeItem(at: its.appendingPathComponent("f0"))
    let fourth = await go(well)
    XCTAssertEqual(fourth.map(\.refused), ["This iPhone couldn’t read it any more."])
  }

  func testNothingGoesToSomeoneElse() async throws {
    try share(.task, account: "acc_tom")
    await send(well)
    XCTAssertEqual(PretendSite.asked, [])
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 0)
  }

  func testSignedOutElsewhereForgetsWhatWasWaiting() async throws {
    try share(.task)
    await send { _ in (401, #"{"error":{"code":"signed_out","message":"Sign in to carry on.","request":"r"}}"#) }
    XCTAssertNil(vault.pass)
    XCTAssertEqual(Sharing.waiting(shelf: shelf), 0)
  }

  func testARideWaitsForThePageAndIsNeverSentFromHere() async throws {
    let first = try share(.fitness, at: Date(timeIntervalSince1970: 100), title: "Ride", file: "123456"), other = try share(.library, id: UUID(), at: Date(timeIntervalSince1970: 200), file: "654")
    await send { _ in nil }
    XCTAssertEqual(PretendSite.asked.count, 1, "only what’s for Library")
    XCTAssertEqual(Sharing.toSeal(shelf: shelf), [])
    XCTAssertEqual(Sharing.toFitness(shelf: shelf), [ToFitness(id: first, n: 0, name: "boiler.txt", size: 6)])
    let whole = try XCTUnwrap(Sharing.bytes(first, 0, from: 0, shelf: shelf)), rest = try XCTUnwrap(Sharing.bytes(first, 0, from: 4, shelf: shelf)), past = try XCTUnwrap(Sharing.bytes(first, 0, from: 9, shelf: shelf))
    XCTAssertEqual(whole.bytes, Data("123456".utf8))
    XCTAssertTrue(whole.whole)
    XCTAssertEqual(rest.bytes, Data("56".utf8))
    XCTAssertTrue(past.bytes.isEmpty && past.whole)
    XCTAssertNil(Sharing.bytes(first, 1, from: 0, shelf: shelf), "there’s only one")
    XCTAssertNil(Sharing.bytes(other, 0, from: 0, shelf: shelf), "nothing the page has no business with")
    Sharing.took([first, other], shelf: shelf)
    XCTAssertEqual(Sharing.things(shelf: shelf).map(\.id), [other])
  }

  func testWhatAFileFromAWatchIs() {
    func of(_ words: String) -> Training? { Training.of(Data(words.utf8)) }
    let gpx = #"<?xml version="1.0"?><gpx version="1.1"><metadata><time>2026-07-01T06:00:00Z</time></metadata>"#
    XCTAssertEqual(of(gpx + #"<trk><trkseg><trkpt lat="51.2" lon="-0.4"><time>2026-07-01T06:00:01Z</time></trkpt></trkseg></trk></gpx>"#), .activity)
    XCTAssertEqual(of(gpx + #"<trk><trkseg><trkpt lat="51.2" lon="-0.4"><ele>90</ele></trkpt></trkseg></trk></gpx>"#), .route, "nobody’s been anywhere")
    XCTAssertEqual(of(gpx + #"<rte><rtept lat="51.2" lon="-0.4"/></rte></gpx>"#), .route)
    XCTAssertEqual(of("<TrainingCenterDatabase><Activities><Activity/></Activities></TrainingCenterDatabase>"), .activity)
    XCTAssertEqual(of("<TrainingCenterDatabase><Courses><Course/></Courses></TrainingCenterDatabase>"), .route)
    XCTAssertEqual(of("<TrainingCenterDatabase><Workouts><Workout/></Workouts></TrainingCenterDatabase>"), .workout)
    for words in ["", "gpx", "<html><gpx-like/></html>", "A ride"] { XCTAssertNil(of(words), words) }
    // a FIT begins with what it is: a header, one definition (message 0, two fields: when it was made, and its type), and that message
    func fit(_ type: UInt8, header: UInt8 = 14) -> Data {
      Data([header, 0x20, 0, 0, 30, 0, 0, 0] + Array(".FIT".utf8) + [UInt8](repeating: 0, count: Int(header) - 12) + [0x40, 0, 0, 0, 0, 2, 4, 4, 0x86, 0, 1, 0, 0, 1, 2, 3, 4, type, 0, 0])
    }
    XCTAssertEqual(Training.of(fit(4)), .activity)
    XCTAssertEqual(Training.of(fit(4, header: 12)), .activity)
    XCTAssertEqual(Training.of(fit(5)), .workout)
    XCTAssertEqual(Training.of(fit(6)), .route)
    XCTAssertNil(Training.of(fit(2)), "a watch’s settings")
    for n in 0..<fit(4).count { _ = Training.of(fit(4).prefix(n)) }
  }

  func testATask() throws {
    let thing = SharedThing(id: id, account: "acc_ada", at: Date(), place: .task, title: "Fix the boiler", text: "It hisses", link: "https://example.com/b", due: "2026-12-22", files: [])
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    XCTAssertEqual(
      String(decoding: try encoder.encode(NewSharedTask(thing)), as: UTF8.self),
      #"{"data":{"due":"2026-12-22","notes":"It hisses\nhttps://example.com/b"},"id":"itm_11111111222243338444555555555555","links":[],"space":"me","title":"Fix the boiler","type":"task"}"#)
  }

  func testNamesAddressesAndLengths() {
    XCTAssertEqual(Sharing.fileName("Boiler", was: "IMG_1.HEIC"), "Boiler.HEIC")
    XCTAssertEqual(Sharing.fileName("boiler.heic", was: "IMG_1.HEIC"), "boiler.heic")
    XCTAssertEqual(Sharing.fileName("Notes", was: "notes"), "Notes")
    XCTAssertEqual(Sharing.clipped("abc", 2), "ab")
    XCTAssertEqual(Sharing.clipped("a👩‍🚒b", 3), "a")
    XCTAssertEqual(Sharing.web(URL(string: "https://example.com/a?b=c")), "https://example.com/a?b=c")
    XCTAssertNil(Sharing.web(URL(string: "javascript:alert(1)")))
    XCTAssertNil(Sharing.web(URL(fileURLWithPath: "/tmp/a")))
    XCTAssertEqual(Sharing.day(Date(timeIntervalSince1970: 1_782_860_400), zone: TimeZone(identifier: "Europe/London")!), "2026-07-01")
  }
}
