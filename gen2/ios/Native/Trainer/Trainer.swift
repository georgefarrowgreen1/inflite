// An indoor trainer over Bluetooth, for a ride in Astra or one that’s being recorded indoors: what it says, and what it’s told to feel like. This
// has hold of the trainer, so what keeps someone safe is here: it’s never told more than it can do, a power comes on gently,
// and it’s let go of whenever the ride, the page or the app isn’t there to look after it. In Astra the page decides what it’s told, and it’s let go of
// with the page. Indoors RideRecorder does, each second (`hold`), and the page and the screen may come and go.
import CoreBluetooth
import Foundation
import UIKit

@MainActor final class Trainer: NSObject, RideTrainer {
  static let shared = Trainer()

  /// One they chose. The newest is first.
  private struct Known: Codable, Equatable {
    let id: UUID
    var name: String
    /// It takes a slope: known once it’s been joined.
    var steers: Bool
  }
  private struct Said { let value: Double, at: ContinuousClock.Instant }
  /// Whose say it is. Never both: while a ride has it, nothing the page asks changes it, and nothing that happens to the page lets go of it.
  enum Owner: Equatable { case astra, ride(String) }
  /// One that a ride has put watts on, and hasn’t been heard to take them off. On the disk, as the app may be gone before it can.
  private struct Left: Codable {
    let id: UUID, account: String, at: Date
  }

  private static let kept = "trainers", left = "trainer.left"
  private static let service = CBUUID(string: TrainerSums.service)
  /// Seconds: how long it looks after being asked, how long an answer may wait for something new, how long a reading’s true for,
  /// and how long it may be gone before the ride’s told.
  private static let looks = 20.0, waits = 4.0, fresh = 2.0, blink = 4.0
  /// How long a trainer has to answer an order, and how long after the page last asked it’s still taken to be there and asking. (A test hasn’t so long)
  var answers = 3.0, asks = 10.0
  /// How long one that was left with something on is tried for, and how old that may be before it’s nobody’s business: it’s been used since, or switched off.
  private static let tries = 60.0, stale = 43_200.0
  /// And how long it looks round for the page a ride indoors starts from. Past that, iOS goes on waiting for theirs by itself.
  private static let opens = 60.0
  /// What iOS knows it by, to give back what was joined if it ends the app and starts it again.
  private static let name = "inflite.trainer"
  private static let most = 8

  private var central: CBCentralManager?
  /// By whose they are, as with RideSensors.
  private var known: [String: [Known]] = (UserDefaults.standard.data(forKey: Trainer.kept).flatMap { try? JSONDecoder().decode([String: [Known]].self, from: $0) }) ?? [:]
  private var near: [UUID: Known] = [:]
  private var whose: String?
  private var until: ContinuousClock.Instant?
  private var changes = 0

  // the one that’s joined, or being joined
  private var held: CBPeripheral?
  private var point: CBCharacteristic?
  private var can: TrainerSums.Can?
  private var powers: ClosedRange<Double>?
  /// what’s still to be heard before it’s any use
  private var pending: Set<String> = []
  private var isUp = false
  /// when it went, if it has only just gone
  private var wentAt: ContinuousClock.Instant?
  private var said: [String: Said] = [:]

  // what it’s told
  private var want: TrainerAim?
  /// what it has on now
  private var holds: TrainerAim?
  /// what it was last told and took, as the page hears it
  private var took: TrainerAim?
  private var isOurs = false
  private var isStarted = false
  private var working: Task<Void, Never>?
  private var sending: UInt8?
  private var reply: TrainerSums.Answer?
  private var stoppedAt: ContinuousClock.Instant?
  private var asked = 0
  private var answered = 0

  // for a ride indoors
  private(set) var owner = Owner.astra
  private(set) var stands = TrainerSums.Stands.none
  /// Called at each thing it says: with the phone locked iOS promises no timer, and wakes the app for these.
  var heard: (() -> Void)?
  /// Nothing’s on it that isn’t known of (`holds`). False from a drop, a silence or the app being ended, until it has said that it’s been let go of.
  private var isLoose = UserDefaults.standard.data(forKey: Trainer.left) == nil {
    didSet { if isLoose, left != nil { left = nil } }
  }
  private var left: Left? = UserDefaults.standard.data(forKey: Trainer.left).flatMap({ try? JSONDecoder().decode(Left.self, from: $0) }) {
    didSet { UserDefaults.standard.set(left.flatMap { try? JSONEncoder().encode($0) }, forKey: Self.left) }
  }
  /// Something of ours is on it, or may be.
  private var mayHold: Bool { !isLoose || holds != nil || isStarted }
  /// It’s had on what was wanted since it was last let go of, so a change may come a little faster.
  private var isSettled = false
  /// It was stopped, and not taken by something else: pressing Pause or Carry on says they’re there, and it may be held again.
  private var wasStopped = false
  /// how many times it’s gone quiet in this ride, and how many times it’s been lent at all
  private var silences = 0
  private var loans = 0
  private var lets = 0
  private var isGiving = false
  /// Letting go, which takes up to three answers. Whoever woke the app to ask for it waits for this before iOS puts it to sleep.
  private(set) var letting: Task<Void, Never>?
  /// until when it’s looked round for the ride page, and when that last asked
  private var seeking: ContinuousClock.Instant?
  private var watched: ContinuousClock.Instant?
  /// Nobody’s riding it, and it may have something on: it’s to be made loose and left. And until when that’s tried.
  private var isLeftOver = false
  private var leftUntil: ContinuousClock.Instant?
  private var spares: [CBPeripheral] = []

  private var pace = TrainerPace(every: 0.25)
  private var ticking: Task<Void, Never>?
  private var ticks = 0
  /// how many times running the page wasn’t where a ride is
  private var elsewhere = 0
  private var isBack = false
  private var hearing = false
  private var spare: UIBackgroundTaskIdentifier = .invalid
  private let start = ContinuousClock.now

  /// (One’s made afresh only in a test. The app has `shared`)
  override init() {
    super.init()
    let notes = NotificationCenter.default
    notes.addObserver(self, selector: #selector(wentBack), name: UIApplication.didEnterBackgroundNotification, object: nil)
    notes.addObserver(self, selector: #selector(cameFront), name: UIApplication.willEnterForegroundNotification, object: nil)
  }

  // MARK: What the page asks

  /// What’s near, and what they chose before. iOS asks about Bluetooth the first time. It answers when there’s something new or
  /// it has waited long enough, so the page asks again for as long as its list is open.
  func find(for account: String) async throws -> TrainerNow {
    if isLent { return lent(to: account) }
    be(account)
    if Self.isAstra { hear(account) }
    try await ready()
    // (it begins looking afresh: what was near a while ago has to be heard again)
    if until == nil { near = [:] }
    until = ContinuousClock.now + .seconds(Self.looks)
    watched = .now
    // (and stopped then even with the ride page still open, which asks for longer)
    if Self.isRecord { seeking = until }
    central?.scanForPeripherals(withServices: [Self.service])
    watch()
    let was = changes, end = ContinuousClock.now + .seconds(Self.waits)
    while changes == was, ContinuousClock.now < end { try? await Task.sleep(for: .milliseconds(200)) }
    rest(after: Self.looks)
    return now
  }

  /// What the page a ride indoors starts from asks each second: the last one of theirs is looked for and joined with nothing pressed. It answers at once,
  /// and never brings up iOS’s question about Bluetooth: `find` and `use` do. The strap isn’t its to join there (`hear`), as RideSensors is asked too.
  func near(for account: String) -> TrainerNow {
    if isLent { return lent(to: account) }
    be(account)
    // (a ride’s on that hasn’t got it: it’s outdoors, or paused for so long that the trainer was left for somebody else)
    guard InsideRide.isOn, !RideRecorder.shared.hasRide, CBCentralManager.authorization == .allowedAlways else { return now }
    let at = ContinuousClock.now
    if watched.map({ at - $0 > .seconds(asks) }) ?? true {
      seeking = at + .seconds(Self.opens)
      near = [:]
    }
    watched = at
    if central == nil { central = made(asks: false) }
    if let central, central.state == .poweredOn {
      let should = seeking.map { at < $0 } ?? false
      if should, !central.isScanning { central.scanForPeripherals(withServices: [Self.service]) }
      if !should, seeking != nil {
        seeking = nil
        central.stopScan()
      }
    }
    join()
    watch()
    until = at + .seconds(Self.looks)
    rest(after: Self.looks)
    return now
  }

  /// Joins it, and it’s theirs from now on. The answer says whether it’s on.
  func use(_ id: UUID, for account: String) async throws -> TrainerNow {
    guard !isLent else { throw BridgeCode.busy }
    be(account)
    try await ready()
    let had = known[account] ?? []
    guard let one = had.first(where: { $0.id == id }) ?? near[id] else { throw BridgeCode.failed }
    if held?.identifier != id {
      await letGo()
      leave()
      guard let there = central?.retrievePeripherals(withIdentifiers: [id]).first else { throw BridgeCode.failed }
      there.delegate = self
      held = there
    }
    // (they want it, so it isn’t only to be made loose and left)
    isLeftOver = false
    known[account] = Array(([one] + had.filter { $0.id != id }).prefix(Self.most))
    keep()
    if Self.isAstra { hear(account) }
    watch()
    if let held, held.state == .disconnected { central?.connect(held) }
    let end = ContinuousClock.now + .seconds(Self.waits * 2)
    while !isUp, held?.identifier == id, ContinuousClock.now < end { try? await Task.sleep(for: .milliseconds(100)) }
    // (one that can’t be had now isn’t taken hold of later, when nobody’s expecting it)
    if !isUp, held?.identifier == id { leave() }
    return now
  }

  func forget(_ id: UUID, for account: String) throws -> TrainerNow {
    guard !isLent else { throw BridgeCode.busy }
    be(account)
    known[account]?.removeAll { $0.id == id }
    keep()
    if held?.identifier == id { letGoAndLeave() }
    return now
  }

  /// All of theirs, when they sign out.
  func forget(_ account: String) {
    known[account] = nil
    keep()
    if whose == account || whose == nil {
      if isLent { giveBack() } else { letGoAndLeave() }
      deafen()
      near = [:]
      whose = nil
    }
  }

  /// Nobody’s looking after it: the page was loaded again, or has gone. (A ride indoors does that itself: iOS may put the page away behind a locked phone.)
  func pageGone() { if !isLent { letGoAndLeave() } }

  /// What it’s to feel like from now on. Any that hasn’t gone yet is forgotten: only the newest matters.
  func aim(_ aim: TrainerAim) async throws -> TrainerNow {
    guard !isLent else { throw BridgeCode.busy }
    if aim == .free {
      await letGo()
      return now
    }
    // (gone for a moment with something on: what’s asked for now is what it has when it’s back)
    let isBlinking = !isUp && wentAt != nil && took != nil
    guard isUp && point != nil || isBlinking, let can else { throw BridgeCode.off }
    switch aim {
    case .watts: guard can.power else { throw BridgeCode.off }
    case .grade: guard can.slope else { throw BridgeCode.off }
    case .free: break
    }
    guard !isBack, Self.isRiding else { throw BridgeCode.refused }
    want = TrainerSums.within(aim, powers)
    if isBlinking { return now }
    asked += 1
    let mine = asked, end = ContinuousClock.now + .seconds(answers + 0.5)
    work()
    while answered < mine, ContinuousClock.now < end { try? await Task.sleep(for: .milliseconds(20)) }
    if took == nil { throw BridgeCode.failed }
    return now
  }

  // MARK: For a ride indoors

  private var isLent: Bool { owner != .astra }
  /// It’s connected, so what it says wakes the app.
  var isJoined: Bool { isUp }

  private func lent(to account: String) -> TrainerNow { whose == account ? now : TrainerNow() }

  /// It’s this ride’s from now on, whatever becomes of the page. The last one of theirs is joined, and made loose before anything’s held.
  func lend(to ride: String, account: String) {
    loans += 1
    isGiving = false
    guard owner != .ride(ride) else { return }
    owner = .ride(ride)
    // (the ride has the sensors now, so they aren’t let go of with Astra)
    hearing = false
    (want, took, wentAt) = (nil, nil, nil)
    (isLeftOver, wasStopped) = (false, false)
    if whose != account {
      leave()
      near = [:]
      whose = account
    }
    stands = .none
    silences = 0
    if central == nil, CBCentralManager.authorization == .allowedAlways, known[account]?.isEmpty == false { central = made(asks: false) }
    join()
    if isUp { takeUp() }
  }

  /// Its watts and turns, where nothing of theirs gives them: a power meter wins.
  func put(into reading: inout RideReading) {
    guard isLent else { return }
    let watts = self.reading("watts")
    reading.cad = reading.cad ?? TrainerSums.turns(self.reading("cadence"), watts: watts)
    reading.pwr = reading.pwr ?? watts
  }

  /// Each second: the watts to hold, or nil to hold nothing and stay joined.
  func hold(_ watts: Double?) {
    guard isLent else { return }
    join()
    guard let watts, isUp, stands == .on else {
      (want, took) = (nil, nil)
      isSettled = false
      // (whatever it’s said of itself: one that isn’t trusted to hold anything may still have on what it last took. Asked again each second until it’s off)
      if mayHold, isUp, stands != .taken, letting == nil { letItGo(thenLeave: false) }
      return
    }
    want = TrainerSums.within(.watts(watts), powers)
    work()
  }

  /// They pressed for it: something else had it, or it was stopped by hand. If it won’t be had, it’s as it was.
  func takeBack() async {
    guard isLent, stands == .taken, isUp else { return }
    let end = ContinuousClock.now + .seconds(answers)
    while working != nil, ContinuousClock.now < end { try? await Task.sleep(for: .milliseconds(20)) }
    guard working == nil, isLent, stands == .taken else { return }
    isOurs = false
    guard await taken() == .done, isLent else { return }
    takeUp()
  }

  /// They pressed Pause or Carry on, so they’re there: one that was only stopped may be held again. One that something else has isn’t touched.
  func goOn() {
    guard isLent, stands == .taken, wasStopped, isUp else { return }
    takeUp()
  }

  /// The ride’s over, or has been paused for so long that somebody else may want it: let go of, left, and Astra may have it again.
  func giveBack() {
    guard isLent, !isGiving else { return }
    isGiving = true
    letItGo(thenLeave: true)
  }

  private func letItGo(thenLeave: Bool) {
    lets += 1
    let mine = loans, this = lets
    (want, took) = (nil, nil)
    // (iOS may put the app to sleep the moment the last of their sensors has been let go of, and nobody’s left pedalling against what it had on)
    if spare == .invalid {
      spare = UIApplication.shared.beginBackgroundTask(withName: "trainer") { [weak self] in
        MainActor.assumeIsolated { self?.endSpare() }
      }
    }
    letting = Task { [weak self] in
      guard let self else { return }
      let end = ContinuousClock.now + .seconds(self.answers * 3)
      await self.letGo(within: self.answers * 3)
      // (it dropped with something on, or isn’t answering: it’s given as long to be back and take it off)
      while thenLeave, self.loans == mine, self.mayHold, self.held != nil, ContinuousClock.now < end { try? await Task.sleep(for: .milliseconds(50)) }
      // (unless it was lent again meanwhile)
      if thenLeave, self.loans == mine {
        if self.mayHold { self.leaveLoose() } else { self.leave() }
        self.owner = .astra
        self.stands = .none
        self.isGiving = false
      }
      guard self.lets == this else { return }
      self.endSpare()
      self.letting = nil
    }
  }

  /// Joined for a ride, or had back: made loose first, as it may still have on what it had before a drop, or before iOS ended the app.
  private func takeUp() {
    // (one that can’t be told anything has nothing of ours on it)
    isLoose = point == nil || can?.power != true && can?.slope != true
    isSettled = false
    wasStopped = false
    // (one that’s gone quiet too often isn’t trusted to hold anything again, but it’s still let go of)
    stands = can?.power == true && point != nil && silences <= 2 ? .on : .cannot
    work()
  }

  /// Something else has it, or it was stopped by hand, so what’s on it isn’t ours.
  private func isTheirs() {
    (holds, isStarted) = (nil, false)
    isLoose = true
  }

  /// It isn’t doing as it’s told any more.
  private func fell(_ how: TrainerSums.Stands) {
    (want, took) = (nil, nil)
    isSettled = false
    stands = how
    if how == .taken {
      wasStopped = false
      isTheirs()
    }
    guard how == .away, let held else { return }
    // (it’s connected and won’t answer, with something on maybe: joined afresh. Past the second time it’s only joined to be let go of)
    silences += 1
    isLoose = false
    if silences > 2 { stands = .cannot }
    central?.cancelPeripheralConnection(held)
  }

  /// `run` for a ride: loose first, then what’s wanted, slowly, and nothing tried again by itself once something else has it. One that can’t be trusted to
  /// hold anything is only let go of.
  private func drive() async {
    defer { working = nil }
    var misses = 0
    while isLent, isUp, held != nil, point != nil, stands == .on || stands == .cannot && mayHold {
      let said: TrainerSums.Answer?
      if !isLoose {
        said = await loosen()
      } else if stands == .on, let aim = want {
        if TrainerSums.same(holds, aim) {
          took = holds
          isSettled = true
          return
        }
        if isOurs, isStarted { said = await ease(to: aim) } else { said = await taken() }
      } else {
        guard isStarted || holds != nil else { return }
        said = await release()
      }
      misses = said == .done ? 0 : misses + 1
      if said == .notOurs { isOurs = false }
      guard isUp, let how = TrainerSums.stands(after: said, misses: misses) else { continue }
      if stands == .on {
        fell(how)
        // (refused, what it last took is still on, so round again to take that off)
        guard how == .cannot else { return }
        misses = 0
      } else if stands == .cannot {
        // (silent still: `hold` asks again in a second. Refused, there’s nothing of ours on it to take off)
        if how != .away { isTheirs() }
        return
      }
    }
  }

  /// What’s on it now isn’t known, so it’s taken off: as low as it goes, then stopped.
  private func loosen() async -> TrainerSums.Answer? {
    let said = await taken()
    guard said == .done else { return said }
    holds = holds ?? .free
    return await release()
  }

  private func ease(to aim: TrainerAim) async -> TrainerSums.Answer? {
    let next = TrainerSums.ease(from: holds, to: aim, watts: reading("watts"), seconds: 0.25, rise: isSettled ? TrainerSums.steadily : TrainerSums.gently, within: powers)
    // (before it’s told: if the app’s ended now, the next time it’s opened this is what has to be taken off)
    if left == nil, let held, let whose { left = Left(id: held.identifier, account: whose, at: Date()) }
    let said = await send(TrainerSums.order(next))
    guard said == .done else { return said }
    holds = next
    if want != nil { took = next }
    if let want, !TrainerSums.same(next, want) { try? await Task.sleep(for: .milliseconds(250)) }
    return said
  }

  /// The last one of theirs, which iOS goes on asking for until it’s there.
  private func join() {
    guard held == nil, let central, central.state == .poweredOn, let id = isLeftOver ? left?.id : whose.flatMap({ known[$0] })?.first?.id, let there = central.retrievePeripherals(withIdentifiers: [id]).first else { return }
    there.delegate = self
    held = there
    central.connect(there)
  }

  /// `asks`: iOS may say that Bluetooth’s off. Where nobody pressed for it, the page does.
  private func made(asks: Bool) -> CBCentralManager {
    CBCentralManager(delegate: self, queue: nil, options: [CBCentralManagerOptionRestoreIdentifierKey: Self.name, CBCentralManagerOptionShowPowerAlertKey: asks])
  }

  /// iOS has started the app again in the middle of a ride indoors, and gives back what was joined to whoever asks by the same name.
  func wake() {
    guard central == nil, CBCentralManager.authorization == .allowedAlways else { return }
    central = made(asks: false)
  }

  /// What it gives back. The ride’s is taken up where it was; any other may have been left with something on, so it’s made loose and left.
  private func back(_ all: [CBPeripheral]) {
    let mine = whose.flatMap { known[$0] }?.first?.id
    for one in all {
      if held == nil || held?.identifier == one.identifier, !isLent || one.identifier == mine {
        one.delegate = self
        held = one
        isLeftOver = !isLent
        leftUntil = .now + .seconds(Self.tries)
      } else {
        spares.append(one)
      }
    }
  }

  /// It was left with something on, as the app was ended in the middle of a ride or it dropped as one finished. It’s asked for again, for a while,
  /// only to be let go of.
  private func leaveLoose() {
    isLeftOver = true
    leftUntil = .now + .seconds(Self.tries)
    if central == nil { central = made(asks: false) }
    // (one that’s connected and doesn’t answer is joined afresh)
    if isUp, let held { central?.cancelPeripheralConnection(held) } else { join() }
    Task { [weak self] in
      try? await Task.sleep(for: .seconds(Self.tries + 1))
      guard let self, self.isLeftOver, !self.isLent, self.leftUntil.map({ .now >= $0 }) ?? true else { return }
      self.leave()
    }
  }

  /// At each launch: one that a ride was still holding as the app was ended is let go of, whatever becomes of the ride.
  func tidy() {
    guard !isLent, !isLoose else { return }
    guard let left, abs(left.at.timeIntervalSinceNow) < Self.stale, CBCentralManager.authorization == .allowedAlways else {
      isLoose = true
      return
    }
    whose = whose ?? left.account
    leaveLoose()
  }

  /// The app’s being ended, and there’s no time to be answered: it’s told all the same. (If it didn’t hear, `tidy` sees to it the next time)
  func ending() {
    guard mayHold, isUp, isOurs, let held, let point else { return }
    (want, took) = (nil, nil)
    for order in [lowest, .stop].compactMap({ $0 }) {
      held.writeValue(order.bytes, for: point, type: .withResponse)
      // (it’s iOS that sends it, and it’s given a moment to. Nothing else here may run meanwhile, or the watts would be put back)
      Thread.sleep(forTimeInterval: 0.25)
    }
  }

  /// Made loose and left, by `work`.
  private func over() async {
    defer { working = nil }
    for _ in 0..<3 where isLeftOver && isUp {
      let said = await loosen()
      // (or it won’t be told, so somebody else has it)
      if said != nil, said != .failed { break }
    }
    if isLeftOver, !isLent { leave() }
  }

  // MARK: What it says

  private var now: TrainerNow {
    var out = TrainerNow()
    let theirs = whose.flatMap { known[$0] } ?? []
    let others = near.values.filter { one in !theirs.contains { $0.id == one.id } }.sorted { ($0.name, $0.id.uuidString) < ($1.name, $1.id.uuidString) }
    out.found = (theirs + others).map { one -> TrainerNow.Found in
      let isOn = held?.identifier == one.id && (isUp || wentAt != nil)
      return TrainerNow.Found(id: one.id, name: one.name, state: isOn ? "on" : near[one.id] != nil ? "found" : "away", steers: one.steers)
    }
    out.watts = reading("watts")
    out.cadence = reading("cadence")
    out.speed = reading("speed")
    out.heart = heart
    if isUp || wentAt != nil, can?.power == true {
      let range = powers ?? TrainerSums.powersAnyway
      out.range = [range.lowerBound, range.upperBound]
    }
    out.aim = took
    return out
  }

  private func reading(_ what: String) -> Double? {
    guard let one = said[what], one.at > ContinuousClock.now - .seconds(Self.fresh) else { return nil }
    return one.value
  }

  /// From a strap, which is RideSensors’ to join.
  private var heart: Double? {
    guard hearing else { return nil }
    var reading = RideReading(ms: 0)
    RideSensors.shared.put(into: &reading)
    return reading.hr
  }

  /// A ride that’s being recorded outdoors already has them, and goes on having them.
  private func hear(_ account: String) {
    guard !isRecording else { return }
    hearing = true
    RideSensors.shared.begin(account)
  }

  private func deafen() {
    guard hearing else { return }
    hearing = false
    if !isRecording { RideSensors.shared.stop() }
  }

  private var isRecording: Bool {
    let state = RideRecorder.shared.look()?.state
    return state == "on" || state == "paused"
  }

  private var seconds: Double { (ContinuousClock.now - start) / .seconds(1) }

  private func new() {
    // (a ride indoors says it in its own way, with RideNow)
    guard !isLent else { return }
    if pace.new(at: seconds) { Web.shared.tell(.trainer(now)) }
  }

  // MARK: Looking after it

  private static var path: String? { Web.shared.listening ? Web.shared.view.url?.path : nil }
  private static var isAstra: Bool { path.map { $0 == "/astra" || $0.hasPrefix("/astra/") } ?? false }
  private static var isRiding: Bool { path == "/astra/ride" }
  /// Where a ride indoors starts from: what’s joined there is only listened to.
  private static var isRecord: Bool { InsideRide.isOn && path == "/fitness/record" }

  private var isAsked: Bool { !RideRecorder.shared.hasRide && watched.map { ContinuousClock.now - $0 <= .seconds(asks) } ?? false }

  /// Four times a second for as long as it’s wanted: what was held back is said, and a page that isn’t there any more is noticed.
  private func watch() {
    guard ticking == nil else { return }
    elsewhere = 0
    ticking = Task { [weak self] in
      while !Task.isCancelled {
        try? await Task.sleep(for: .milliseconds(250))
        guard let self, self.tick() else { return }
      }
    }
  }

  /// False once there’s nothing left to look after.
  private func tick() -> Bool {
    ticks += 1
    if isLent {
      ticking = nil
      return false
    }
    // (the ride page asks for the strap itself)
    if Self.isRecord { deafen() }
    // (twice running, as an address changes a moment after the page does. On the ride page only while it’s asked for: they may have turned Indoors off, or
    // be out on a ride)
    elsewhere = Self.isAstra || Self.isRecord && isAsked ? 0 : elsewhere + 1
    if elsewhere >= 2 {
      letGoAndLeave()
      deafen()
      ticking = nil
      return false
    }
    if want != nil || took != nil, !Self.isRiding { free() }
    if let wentAt, ContinuousClock.now - wentAt > .seconds(Self.blink) { lost() }
    // (a steady heart is still news: the page would think the strap had gone)
    if ticks % 4 == 0, heart != nil { new() } else if pace.due(at: seconds) { Web.shared.tell(.trainer(now)) }
    return true
  }

  /// It’s been gone too long to be put right without them noticing, and what it was told is forgotten: they say when to go on.
  private func lost() {
    wentAt = nil
    want = nil
    took = nil
    changes += 1
    new()
  }

  @objc private func wentBack() {
    isBack = true
    guard held != nil, !isLent else { return }
    if spare == .invalid {
      spare = UIApplication.shared.beginBackgroundTask(withName: "trainer") { [weak self] in
        MainActor.assumeIsolated { self?.endSpare() }
      }
    }
    Task { [weak self] in
      await self?.letGo()
      self?.endSpare()
      // (nobody rides a trainer they can’t see, and it may be wanted by something else)
      try? await Task.sleep(for: .seconds(60))
      if let self, self.isBack, !self.isLent {
        self.leave()
        self.deafen()
      }
    }
  }

  @objc private func cameFront() {
    isBack = false
    if ticking != nil, !hearing, Self.isAstra, let whose { hear(whose) }
  }

  private func endSpare() {
    guard spare != .invalid else { return }
    UIApplication.shared.endBackgroundTask(spare)
    spare = .invalid
  }

  // MARK: Telling it

  private func free() {
    want = nil
    took = nil
    work()
  }

  /// Set free, and it has said so, or has been given long enough to.
  private func letGo(within seconds: Double? = nil) async {
    free()
    let end = ContinuousClock.now + .seconds(seconds ?? answers)
    while working != nil, want == nil, ContinuousClock.now < end { try? await Task.sleep(for: .milliseconds(20)) }
  }

  private func letGoAndLeave() {
    guard let one = held else { return }
    free()
    Task { [weak self] in
      await self?.letGo()
      if let self, self.held === one, self.want == nil { self.leave() }
    }
  }

  private func work() {
    guard working == nil else { return }
    working = Task { [weak self] in
      if self?.isLent == true { await self?.drive() } else if self?.isLeftOver == true { await self?.over() } else { await self?.run() }
    }
  }

  /// One order at a time, each answered before the next, until it has on what’s wanted, or nothing.
  private func run() async {
    defer {
      working = nil
      answered = asked
    }
    var misses = 0
    while isUp, held != nil, point != nil {
      guard let aim = want else {
        guard isStarted || holds != nil else { return }
        if [.done, .notOurs].contains(await release()) { continue }
        misses += 1
        // (it won’t say it’s let go. Most do when there’s nobody there)
        if misses >= 3, want == nil { leave() }
        continue
      }
      if TrainerSums.same(holds, aim) {
        took = holds
        return
      }
      if !isOurs || !isStarted {
        guard await take() else {
          misses += 1
          if misses >= 2 { giveUp() }
          continue
        }
        // (something else may have been asked for while it answered)
        continue
      }
      let next = TrainerSums.ease(from: holds, to: aim, watts: reading("watts"), seconds: 0.25, within: powers)
      switch await send(TrainerSums.order(next)) {
      case .done?:
        misses = 0
        holds = next
        if want != nil { took = next }
        answered = asked
        new()
        if let want, !TrainerSums.same(next, want) { try? await Task.sleep(for: .milliseconds(250)) }
      case .cannot?, .wrong?: giveUp()
      case .notOurs?:
        isOurs = false
        misses += 1
      case .failed?, nil: misses += 1
      }
      if misses >= 3 { giveUp() }
    }
  }

  private func giveUp() {
    want = nil
    took = nil
    new()
  }

  private func take() async -> Bool { await taken() == .done }

  /// Done, or what it said instead.
  private func taken() async -> TrainerSums.Answer? {
    if !isOurs {
      let said = await send(.take)
      guard said == .done else { return said }
      isOurs = true
    }
    if !isStarted {
      // (some are always started, and say they can’t be)
      let said = await send(.start)
      guard let said, said != .notOurs else {
        isOurs = false
        return said
      }
      isStarted = true
    }
    return .done
  }

  /// As low as it goes: flat, or the least it can hold.
  private var lowest: TrainerSums.Order? { can?.slope == true ? .slope(0) : powers.map { .power($0.lowerBound) } }

  /// Made flat, then stopped: some keep what they had on when they’re only stopped. Done, or what it said instead.
  private func release() async -> TrainerSums.Answer? {
    if holds != nil, let lowest, await send(lowest) == .done { holds = can?.slope == true ? .grade(0) : .watts(powers?.lowerBound ?? 0) }
    // (they’ve gone on)
    guard want == nil || !isLoose else { return .done }
    let said = await send(.stop)
    guard said == .done || said == .cannot || said == .notOurs else { return said == nil ? nil : .failed }
    holds = nil
    isStarted = false
    isLoose = true
    if said == .notOurs { isOurs = false }
    return said == .notOurs ? .notOurs : .done
  }

  /// Nil if it never answered.
  private func send(_ order: TrainerSums.Order) async -> TrainerSums.Answer? {
    guard isUp, let one = held, let point else { return nil }
    sending = order.number
    reply = nil
    if case .stop = order { stoppedAt = ContinuousClock.now }
    one.writeValue(order.bytes, for: point, type: .withResponse)
    let end = ContinuousClock.now + .seconds(answers)
    while reply == nil, isUp, held === one, ContinuousClock.now < end { try? await Task.sleep(for: .milliseconds(20)) }
    sending = nil
    return reply
  }

  // MARK: How

  /// Two people may use this phone, and neither sees or rides on the other’s.
  private func be(_ account: String) {
    guard whose != account else { return }
    if whose != nil {
      letGoAndLeave()
      near = [:]
    }
    whose = account
  }

  private func ready() async throws {
    if central == nil { central = made(asks: true) }
    // (as long as it takes them to answer iOS’s question)
    while CBCentralManager.authorization == .notDetermined { try? await Task.sleep(for: .milliseconds(200)) }
    guard CBCentralManager.authorization == .allowedAlways else { throw BridgeCode.blocked }
    for _ in 0..<25 where central?.state == .unknown || central?.state == .resetting { try? await Task.sleep(for: .milliseconds(200)) }
    guard central?.state == .poweredOn else { throw BridgeCode.off }
  }

  private func rest(after seconds: Double) {
    Task { [weak self] in
      try? await Task.sleep(for: .seconds(seconds + 1))
      guard let self, let until = self.until, ContinuousClock.now >= until else { return }
      self.until = nil
      self.central?.stopScan()
      // (it’s stopped listening, which says nothing of one of theirs that it had heard)
      let theirs = self.whose.flatMap { self.known[$0] } ?? []
      self.near = self.near.filter { id, _ in theirs.contains { $0.id == id } }
      self.new()
    }
  }

  private func leave() {
    (isLeftOver, isLoose) = (false, true)
    guard let one = held else { return }
    down()
    held = nil
    wentAt = nil
    want = nil
    took = nil
    can = nil
    powers = nil
    changes += 1
    central?.cancelPeripheralConnection(one)
    new()
  }

  /// It isn’t connected: nothing that was known of this time still holds.
  private func down() {
    isUp = false
    isOurs = false
    isStarted = false
    holds = nil
    point = nil
    pending = []
    said = [:]
  }

  private func keep() {
    changes += 1
    UserDefaults.standard.set(try? JSONEncoder().encode(known), forKey: Self.kept)
  }

  private func learn(_ id: UUID, name: String? = nil, steers: Bool? = nil) {
    func better(_ was: Known) -> Known {
      var one = was
      if let name, !name.isEmpty { one.name = String(name.prefix(60)) }
      if let steers { one.steers = steers }
      return one
    }
    let now = known.mapValues { all in all.map { $0.id == id ? better($0) : $0 } }
    if now != known {
      known = now
      keep()
    }
    if let one = near[id], better(one) != one {
      near[id] = better(one)
      changes += 1
    }
  }

  /// One less thing to hear. With the last, it’s ready to be ridden.
  private func done(_ what: String) {
    guard pending.remove(what) != nil, pending.isEmpty, let held else { return }
    isUp = true
    wentAt = nil
    changes += 1
    learn(held.identifier, name: held.name, steers: point != nil && can?.slope == true)
    if isLeftOver {
      // (it’s come back long after: somebody may be riding it)
      if let leftUntil, .now > leftUntil { leave() } else { work() }
      return
    }
    if isLent {
      // (one that was taken is only held again when they press for it)
      if stands != .taken { takeUp() }
      heard?()
      return
    }
    // (it was only gone a moment: what it had on comes back, gently)
    if want != nil { work() }
    new()
  }

  private func went() {
    if isUp, mayHold { isLoose = false }
    guard isLent else {
      if isUp { wentAt = ContinuousClock.now }
      return
    }
    // (what it had on is forgotten at once: it’s put back from where their legs are then)
    (want, took) = (nil, nil)
    isSettled = false
    // (one that was stopped may have been switched off and on, or joined by something else, so now it’s only held again by their pressing for that)
    wasStopped = false
    if isUp, stands != .taken, silences <= 2 { stands = .away }
  }

  private func gone(_ one: CBPeripheral) {
    guard held === one else { return }
    went()
    down()
    changes += 1
    // (iOS goes on asking for it until it’s there)
    central?.connect(one)
  }

  private func hears(_ data: Data) {
    guard let bike = TrainerSums.Bike.read(data) else { return }
    let at = ContinuousClock.now
    if let v = bike.watts { said["watts"] = Said(value: v, at: at) }
    if let v = bike.cadence { said["cadence"] = Said(value: v, at: at) }
    if let v = bike.speed { said["speed"] = Said(value: v, at: at) }
    new()
    if isLent { heard?() }
  }

  /// Something else has hold of it, it was turned off and on, or they stopped it by hand.
  private func turned(_ data: Data) {
    guard let how = TrainerSums.turned(data) else { return }
    // (told to stop, it says that it has)
    if how == .stopped, sending == 0x08 || stoppedAt.map({ ContinuousClock.now - $0 < .seconds(1.5) }) == true { return }
    if how != .stopped { isOurs = false }
    if isLent {
      if let now = TrainerSums.stands(turned: how, isHolding: want != nil && holds != nil), stands == .on {
        fell(now)
        wasStopped = how == .stopped
      }
      guard how != .stopped else {
        // (and where nothing was wanted it’s no news, but what’s on it is less sure than it was)
        if stands != .taken, mayHold { isLoose = false }
        (holds, isStarted) = (nil, false)
        return
      }
      // (stopped first, and then something else took it: that’s no longer theirs to have back by pressing Pause)
      wasStopped = false
      isTheirs()
      return
    }
    isStarted = false
    holds = nil
    want = nil
    took = nil
    // (it was only joined to be let go of, and somebody’s using it)
    if isLeftOver, how == .lost { leave() }
    new()
  }
}

// (Its queue is the main one, as is everything here.)
extension Trainer: CBCentralManagerDelegate, CBPeripheralDelegate {
  nonisolated func centralManagerDidUpdateState(_ central: CBCentralManager) {
    MainActor.assumeIsolated {
      changes += 1
      guard central.state != .poweredOn else {
        for one in spares { central.cancelPeripheralConnection(one) }
        spares = []
        if let held, held.state == .disconnected { central.connect(held) }
        // (one that iOS has given back is often connected already, and then it never says that it has)
        if let held, held.state == .connected, !isUp { held.discoverServices([Self.service]) }
        if isLent || isLeftOver { join() }
        return
      }
      went()
      down()
      // (anything but switched off, and iOS has forgotten every one it gave)
      if central.state != .poweredOff {
        held = nil
        lost()
      }
    }
  }

  /// Before anything else, when iOS has ended the app with something joined and started it again.
  nonisolated func centralManager(_ central: CBCentralManager, willRestoreState state: [String: Any]) {
    let all = state[CBCentralManagerRestoredStatePeripheralsKey] as? [CBPeripheral] ?? []
    MainActor.assumeIsolated { back(all) }
  }

  nonisolated func centralManager(_ central: CBCentralManager, didDiscover one: CBPeripheral, advertisementData data: [String: Any], rssi: NSNumber) {
    MainActor.assumeIsolated {
      let name = data[CBAdvertisementDataLocalNameKey] as? String ?? one.name ?? "Trainer", id = one.identifier
      if near[id] == nil {
        let had = whose.flatMap { known[$0] }?.first { $0.id == id }
        near[id] = Known(id: id, name: String(name.prefix(60)), steers: had?.steers ?? false)
        changes += 1
      }
      learn(id, name: name)
    }
  }

  nonisolated func centralManager(_ central: CBCentralManager, didConnect one: CBPeripheral) {
    MainActor.assumeIsolated {
      guard held === one else { return central.cancelPeripheralConnection(one) }
      one.discoverServices([Self.service])
    }
  }

  nonisolated func centralManager(_ central: CBCentralManager, didFailToConnect one: CBPeripheral, error: Error?) {
    MainActor.assumeIsolated { gone(one) }
  }
  nonisolated func centralManager(_ central: CBCentralManager, didDisconnectPeripheral one: CBPeripheral, error: Error?) {
    MainActor.assumeIsolated { gone(one) }
  }

  nonisolated func peripheral(_ one: CBPeripheral, didDiscoverServices error: Error?) {
    guard let service = one.services?.first(where: { $0.uuid.uuidString == TrainerSums.service }) else { return }
    let all = [TrainerSums.data, TrainerSums.point, TrainerSums.range, TrainerSums.features, TrainerSums.status].map { CBUUID(string: $0) }
    one.discoverCharacteristics(all, for: service)
  }

  nonisolated func peripheral(_ one: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
    MainActor.assumeIsolated {
      guard held === one else { return }
      var here: [String: CBCharacteristic] = [:]
      for what in service.characteristics ?? [] { here[what.uuid.uuidString] = what }
      // (with nothing to say it’s no use, and `use` gives up on it)
      guard let data = here[TrainerSums.data] else { return }
      point = here[TrainerSums.point]
      pending = Set([TrainerSums.data, TrainerSums.point, TrainerSums.range, TrainerSums.features].filter { here[$0] != nil })
      one.setNotifyValue(true, for: data)
      if let point { one.setNotifyValue(true, for: point) }
      if let status = here[TrainerSums.status] { one.setNotifyValue(true, for: status) }
      if let features = here[TrainerSums.features] { one.readValue(for: features) }
      if let range = here[TrainerSums.range] { one.readValue(for: range) }
    }
  }

  nonisolated func peripheral(_ one: CBPeripheral, didUpdateNotificationStateFor what: CBCharacteristic, error: Error?) {
    MainActor.assumeIsolated {
      guard held === one else { return }
      let id = what.uuid.uuidString
      // (one that won’t say whether it did as it was told is only listened to)
      if error != nil, id == TrainerSums.point { point = nil }
      if error == nil || id == TrainerSums.point { done(id) }
    }
  }

  nonisolated func peripheral(_ one: CBPeripheral, didWriteValueFor what: CBCharacteristic, error: Error?) {
    MainActor.assumeIsolated {
      if error != nil, held === one, sending != nil { reply = .failed }
    }
  }

  nonisolated func peripheral(_ one: CBPeripheral, didUpdateValueFor what: CBCharacteristic, error: Error?) {
    MainActor.assumeIsolated {
      guard held === one else { return }
      let value = error == nil ? what.value ?? Data() : Data(), id = what.uuid.uuidString
      switch id {
      case TrainerSums.data: hears(value)
      case TrainerSums.status: turned(value)
      case TrainerSums.features:
        can = TrainerSums.Can.read(value)
        done(id)
      case TrainerSums.range:
        powers = TrainerSums.powers(value)
        done(id)
      case TrainerSums.point:
        if let answer = TrainerSums.answer(value), answer.to == sending { reply = answer.is }
      default: break
      }
    }
  }
}
