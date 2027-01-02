import XCTest

/// A trainer and a ride indoors, with the app’s own Trainer.swift and RideInside.swift and a made-up trainer on the other end (PretendTrainer.swift): whatever
/// goes wrong, nobody’s left pedalling against what it had on.
@MainActor final class TrainerRideTests: XCTestCase {
  private let account = "acc_ben", id = "itm_ride-1785571200000-0123456789ab", t0 = 1_785_571_200_000.0
  private var folder = URL(fileURLWithPath: NSTemporaryDirectory())

  override func setUp() async throws {
    folder = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("inside-\(UUID().uuidString)", isDirectory: true)
    clear()
  }
  override func tearDown() async throws {
    clear()
    try? FileManager.default.removeItem(at: folder)
  }
  private func clear() {
    for key in ["trainers", "trainer.left"] { UserDefaults.standard.removeObject(forKey: key) }
    CBCentralManager.bike = nil
    RideRecorder.shared.hasRide = false
    Web.shared.view.url = nil
  }

  /// Ben’s own, as he chose it before. Made again, it’s the app opened afresh.
  private func app() -> Trainer {
    let one = Trainer()
    one.answers = 0.2
    return one
  }
  private func his(_ bike: CBPeripheral) -> Trainer {
    CBCentralManager.bike = bike
    UserDefaults.standard.set(Data(#"{"\#(account)":[{"id":"\#(bike.identifier.uuidString)","name":"Kestrel 5","steers":true}]}"#.utf8), forKey: "trainers")
    return app()
  }
  /// Until it’s so, with what the ride does each second done much faster. Plenty of time, as the machine may be busy.
  private func until(_ what: String, line: UInt = #line, each: () -> Void = {}, _ isSo: () -> Bool) async {
    for _ in 0..<1500 {
      if isSo() { return }
      each()
      try? await Task.sleep(for: .milliseconds(10))
    }
    XCTFail("never \(what)", line: line)
  }
  /// Lent to a ride and holding these.
  private func held(_ trainer: Trainer, _ bike: CBPeripheral, _ watts: Double = 152, from: UInt8 = 150, line: UInt = #line) async {
    trainer.lend(to: id, account: account)
    await until("held", line: line, each: {
      bike.hears(watts: from, turns: 90)
      trainer.hold(watts)
    }) { bike.has == watts && trainer.stands == .on }
  }

  // MARK: Let go of

  func testItComesOnFromWhereTheyAreAndIsLetGoOf() async {
    let bike = CBPeripheral(has: 210), trainer = his(bike)
    await held(trainer, bike)
    XCTAssertEqual(Array(bike.told.prefix(5)), ["joined", "take", "start", "flat", "stop"], "loose before anything’s held")
    XCTAssertFalse(bike.told.contains("210 W"))
    trainer.hold(nil)
    await until("let go of") { bike.has == nil && bike.told.last == "stop" }
    XCTAssertEqual(bike.state, .connected)
    trainer.giveBack()
    await until("left") { bike.state == .disconnected && trainer.owner == .astra }
  }

  func testOneThatKeepsGoingQuietIsStillLetGoOf() async {
    let bike = CBPeripheral(), trainer = his(bike)
    await held(trainer, bike)
    for n in 1...3 {
      bike.isMute = true
      await until("quiet \(n)", each: { trainer.hold(154) }) { trainer.stands == (n < 3 ? .away : .cannot) }
      XCTAssertNotNil(bike.has, "it still has on what it last took")
      bike.isMute = false
      if n < 3 { await held(trainer, bike) }
    }
    await until("let go of", each: { trainer.hold(154) }) { bike.has == nil && bike.told.last == "stop" }
    bike.forgetTold()
    for _ in 0..<30 {
      trainer.hold(154)
      try? await Task.sleep(for: .milliseconds(10))
    }
    XCTAssertEqual(bike.told, [], "and it isn’t trusted with anything again")
    XCTAssertEqual(trainer.stands, .cannot)
  }

  func testOneThatStaysQuietIsAskedUntilItAnswers() async {
    let bike = CBPeripheral(), trainer = his(bike)
    await held(trainer, bike)
    bike.isMute = true
    await until("given up on", each: { trainer.hold(154) }) { trainer.stands == .cannot }
    for _ in 0..<80 {
      trainer.hold(nil)
      try? await Task.sleep(for: .milliseconds(10))
    }
    XCTAssertNotNil(bike.has)
    bike.isMute = false
    await until("let go of", each: { trainer.hold(nil) }) { bike.has == nil }
  }

  func testFinishedWhileItsOutOfReachItsLetGoOfWhenItsBack() async {
    let bike = CBPeripheral(), trainer = his(bike)
    await held(trainer, bike)
    bike.isNear = false
    await until("gone", each: { trainer.hold(152) }) { trainer.stands == .away }
    trainer.giveBack()
    await until("over") { trainer.owner == .astra }
    XCTAssertEqual(bike.has, 152)
    bike.isNear = true
    await until("let go of and left") { bike.has == nil && bike.state == .disconnected }
    XCTAssertNil(UserDefaults.standard.data(forKey: "trainer.left"))
  }

  // MARK: The app ended in the middle

  func testOpenedAgainItLetsGoOfWhatTheRideLeftOn() async {
    let bike = CBPeripheral()
    var trainer: Trainer? = his(bike)
    await held(trainer!, bike)
    // (gone with no word of it, and the trainer keeps what it has)
    trainer = nil
    bike.isNear = false
    await until("gone") { bike.state == .disconnected }
    bike.isNear = true
    XCTAssertEqual(bike.has, 152)
    let next = app()
    next.tidy()
    await until("let go of and left") { bike.has == nil && bike.state == .disconnected }
    // (and that’s the end of it)
    bike.forgetTold()
    app().tidy()
    try? await Task.sleep(for: .milliseconds(100))
    XCTAssertEqual(bike.told, [])
  }

  func testWithNothingLeftOnItsNotTouched() async {
    let bike = CBPeripheral(), trainer = his(bike)
    await held(trainer, bike)
    trainer.giveBack()
    await until("left") { bike.state == .disconnected && trainer.owner == .astra }
    bike.forgetTold()
    app().tidy()
    try? await Task.sleep(for: .milliseconds(100))
    XCTAssertEqual(bike.told, [])
  }

  func testAsTheAppsEndedItsToldWithNoTimeToAnswer() async {
    let bike = CBPeripheral(), trainer = his(bike)
    await held(trainer, bike)
    bike.forgetTold()
    trainer.ending()
    XCTAssertEqual(bike.told, ["flat", "stop"])
    XCTAssertNil(bike.has)
  }

  // MARK: Whose it is

  func testOneThatBeginsAtFiftyIsNeverToldLess() async {
    let bike = CBPeripheral(least: 50), trainer = his(bike)
    await held(trainer, bike, 52, from: 25)
    XCTAssertFalse(bike.told.contains { $0.hasPrefix("refused") }, "\(bike.told)")
    XCTAssertTrue(bike.told.contains("50 W"))
  }

  func testLeftForSomebodyElseItStaysLeftWithThePageOpen() async {
    let bike = CBPeripheral(), trainer = his(bike)
    Web.shared.view.url = URL(string: "https://inflite.test/fitness/record")
    RideRecorder.shared.hasRide = true
    await held(trainer, bike)
    trainer.giveBack()
    await until("left") { bike.state == .disconnected && trainer.owner == .astra }
    bike.forgetTold()
    for _ in 0..<30 {
      _ = trainer.near(for: account)
      try? await Task.sleep(for: .milliseconds(10))
    }
    XCTAssertEqual(bike.told, [])
    // (they’ve carried on)
    await held(trainer, bike)
  }

  func testOutdoorsOrWithIndoorsTurnedOffItIsntKept() async {
    let bike = CBPeripheral(), trainer = his(bike)
    Web.shared.view.url = URL(string: "https://inflite.test/fitness/record")
    await until("joined", each: { _ = trainer.near(for: self.account) }) { trainer.isJoined }
    RideRecorder.shared.hasRide = true
    await until("left for a ride outdoors") { bike.state == .disconnected }
    RideRecorder.shared.hasRide = false
    await until("joined again", each: { _ = trainer.near(for: self.account) }) { trainer.isJoined }
    trainer.asks = 0.2
    await until("left, as nobody’s asked") { bike.state == .disconnected }
  }

  func testStoppedByHandItsHeldAgainByPressingAndTakenItIsnt() async {
    let bike = CBPeripheral(), trainer = his(bike)
    await held(trainer, bike)
    // (for a second and a half after it’s told to stop, it’s only saying that it has)
    try? await Task.sleep(for: .milliseconds(1600))
    bike.turns(0x02)
    await until("stopped") { trainer.stands == .taken }
    trainer.goOn()
    XCTAssertEqual(trainer.stands, .on)
    await until("loose") { bike.has == nil }
    await held(trainer, bike)
    // (for a second and a half after it’s told to stop, it’s only saying that it has)
    try? await Task.sleep(for: .milliseconds(1700))
    bike.turns(0x02)
    await until("stopped again") { trainer.stands == .taken }
    bike.turns(0xFF)
    try? await Task.sleep(for: .milliseconds(100))
    bike.forgetTold()
    trainer.goOn()
    trainer.hold(154)
    try? await Task.sleep(for: .milliseconds(100))
    XCTAssertEqual(bike.told, [], "something else has it, so only Hold it again takes it")
    XCTAssertEqual(trainer.stands, .taken)
    await trainer.takeBack()
    XCTAssertEqual(trainer.stands, .on)
  }

  func testRefusedAsItsLetGoOfItIsntTakenBackByPedalling() async {
    let bike = CBPeripheral(), trainer = his(bike)
    await held(trainer, bike)
    bike.isTaken = true
    trainer.hold(nil)
    await until("taken") { trainer.stands == .taken }
    bike.isTaken = false
    bike.forgetTold()
    for _ in 0..<20 {
      trainer.hold(154)
      try? await Task.sleep(for: .milliseconds(10))
    }
    XCTAssertEqual(bike.told, [])
  }

  // MARK: With the ride

  /// A ride of two parts, and the seconds of it: each is the ride’s own, however fast they’re gone through here.
  private func ride(_ trainer: RideTrainer) throws -> (one: RideGoing, inside: RideInside, second: (Int, Double?, Double?) -> Void, press: (RideMark.What, Int) -> Void) {
    let steps = [RideStep(name: "Warm up", seconds: 60, watts: [150, 154], cue: nil), RideStep(name: "Hard", seconds: 60, watts: [156, 160], cue: nil)]
    let one = try RideGoing(new: RideStart(id: id, account: account, sport: "ride", steps: steps, line: nil, lap: nil, words: [:], inside: InsideStart(easier: false)), at: t0, shelf: RideShelf(folder: folder))
    let inside = RideInside(isEasier: false, trainer: trainer), t0 = t0
    func press(_ what: RideMark.What, _ s: Int, byLegs: Bool) { if one.press(what, at: t0 + Double(s) * 1000) { inside.pressed(what, byLegs: byLegs) } }
    return (one, inside, { s, watts, turns in
      var now = RideReading(ms: t0 + Double(s) * 1000)
      (now.pwr, now.cad) = (watts, turns)
      inside.second(one, at: now.ms, now) { press($0, s, byLegs: true) }
    }, { press($0, $1, byLegs: false) })
  }

  func testPausedStoppedOrOverNothingsOnTheTrainer() async throws {
    let bike = CBPeripheral(), trainer = his(bike)
    trainer.lend(to: id, account: account)
    let (one, inside, second, press) = try ride(trainer)
    /// The same second again and again, until the trainer’s done what it asks.
    func holds(_ watts: Double?, at s: Int, turning: Bool, line: UInt = #line) async {
      await until("\(watts ?? 0) at \(s)", line: line, each: {
        bike.hears(watts: 150, turns: 90)
        second(s, turning ? 150 : 0, turning ? 90 : 0)
      }) { bike.has == watts && (watts != nil || bike.told.last == "stop") }
    }
    for s in 1...3 { second(s, 150, 90) }
    await holds(152, at: 4, turning: true)
    // they press Pause, with nothing heard after it
    press(.pause, 5)
    await until("let go of") { bike.has == nil }
    bike.forgetTold()
    for s in 6...20 {
      second(s, 150, 90)
      try? await Task.sleep(for: .milliseconds(20))
    }
    XCTAssertEqual(one.state, .paused, "one they paused themselves only ends by pressing")
    XCTAssertFalse(bike.told.contains { $0.hasSuffix("W") }, "and nothing’s put on though they’re pedalling")
    press(.resume, 21)
    for s in 22...24 { second(s, 150, 90) }
    await holds(152, at: 25, turning: true)
    // their legs stop, and then go on
    for s in 26...32 { second(s, 0, 0) }
    XCTAssertEqual(one.state, .paused)
    XCTAssertTrue(inside.isWaiting)
    await until("let go of") { bike.has == nil }
    for s in 33...36 { second(s, 150, 90) }
    XCTAssertEqual(one.state, .on)
    XCTAssertFalse(inside.isWaiting)
    await holds(158, at: 100, turning: true)
    // past the last part
    await holds(nil, at: 300, turning: true)
    XCTAssertEqual(one.state, .on)
    bike.forgetTold()
    press(.end, 301)
    await until("left") { bike.state == .disconnected }
  }

  func testPausedForTenMinutesItsLeft() async throws {
    let bike = CBPeripheral(), trainer = his(bike)
    trainer.lend(to: id, account: account)
    let (_, inside, second, _) = try ride(trainer)
    await until("joined") { trainer.isJoined }
    for s in 1...3 { second(s, 150, 90) }
    for s in 4...12 { second(s, 0, 0) }
    XCTAssertTrue(inside.isWaiting)
    second(600, nil, nil)
    XCTAssertEqual(bike.state, .connected)
    second(620, nil, nil)
    await until("left") { bike.state == .disconnected }
    XCTAssertFalse(inside.isWaiting, "nothing’s there to say that they’re pedalling")
  }

  func testEasierIsFeltAtOnce() async throws {
    final class Told: RideTrainer {
      var all: [Double?] = []
      func hold(_ watts: Double?) { all.append(watts) }
      func goOn() {}
      func giveBack() {}
    }
    let told = Told(), (one, inside, second, _) = try ride(told)
    for s in 1...4 { second(s, 150, 90) }
    XCTAssertEqual(told.all.last, 152)
    XCTAssertEqual(inside.turn(.easier, one, at: t0 + 4100), 97)
    XCTAssertEqual(try XCTUnwrap(told.all.last.flatMap { $0 }), 152 * 0.97, accuracy: 1e-9)
    XCTAssertNil(inside.turn(.take, one, at: t0 + 4200))
  }
}
