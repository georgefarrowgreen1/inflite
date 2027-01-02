// The phone’s half of recording: where it is, how high, how much battery’s left, the lock screen and the voice. RideGoing keeps
// and counts what comes; the page draws it, and takes it all once it’s over. It starts while the app’s in front, so “While
// using” is enough, and goes on with the phone locked in a pocket. A ride indoors is the same with no place in it: no location’s asked
// for or used, what the sensors and the trainer say keeps it going, and each second the trainer’s told what to hold (`steer`).
import ActivityKit
import AVFoundation
import CoreBluetooth
import CoreLocation
import CoreMotion
import os
import UIKit
import UserNotifications

@MainActor final class RideRecorder: NSObject {
  static let shared = RideRecorder()

  /// Whoever the page last said is signed in. Nobody else’s ride is ever told of, or changed.
  var who: String?

  private let shelf = RideShelf()
  /// The one that isn’t over yet. There’s only ever one.
  private var going: RideGoing?
  /// The last that was finished, for as long as the app runs: with the phone full, the end of it may only be here.
  private var over: RideGoing?
  /// It’s hearing where it is: false for one that was cut off, until they carry on.
  private var running = false
  private var starting = false
  /// What has iOS start the app again if it ends it in the middle of a ride: held for as long as anything’s listened for.
  private var holds: (service: CLServiceSession, activity: CLBackgroundActivitySession)?
  /// Reads where they are as well as `place` does, as iOS only starts the app again for one of these. Nothing’s taken from it.
  private var live: Task<Void, Never>?
  /// Since when it’s been listening for one that was cut off and hasn’t carried on yet: iOS seems to have started the app, but it isn’t sure.
  private var waking: ContinuousClock.Instant?
  private var late: RideLate?

  /// Indoors: what the trainer’s to hold, and whether it was their legs that paused it.
  private var brain: InsideBrain?
  private var isWaiting = false
  private var isInside: Bool { going?.isInside ?? false }
  /// when it last did what it does each second, since a timer and what’s heard both ask for it
  private var did: ContinuousClock.Instant?
  /// Milliseconds: paused for this long indoors, and the trainer’s left for whoever else wants it.
  private static let rests = 600_000.0

  private let place = CLLocationManager()
  private let heights = CMAltimeter()
  private lazy var voice = AVSpeechSynthesizer()
  private var held = RideHeld()
  /// Until they’ve finished talking to Ask, where there’s something to be said, or the sound to be given back, after.
  private var waits: Task<Void, Never>?
  private var asking: [CheckedContinuation<Void, Never>] = []
  private var beat: Timer?
  /// A little longer before iOS puts the app to sleep.
  private var spare = UIBackgroundTaskIdentifier.invalid

  /// The ride’s own clock: what the phone said the time was, and all that’s gone by since. Someone setting the phone’s clock
  /// doesn’t move it, and it goes on while the phone sleeps.
  private var began = (ms: Date().timeIntervalSince1970 * 1000, at: ContinuousClock.now)
  /// how high the barometer’s nought is, and what it last said
  private var ground: Double?
  private var rise: (metres: Double, at: ContinuousClock.Instant)?

  private var lock: Activity<RideLock>?
  private var shown: (what: RideShown, at: ContinuousClock.Instant)?
  /// the last thing the lock screen was told, while it’s being told
  private var telling: Task<Void, Never>?

  private override init() {
    super.init()
    place.delegate = self
  }

  // MARK: What the app calls

  /// At every launch, before it’s finished: a button on the lock screen may be what woke it.
  func begin() {
    RideHands.press = { ride, what in await RideRecorder.shared.pressed(ride, what) }
    recover()
  }

  /// The app has come to the front.
  func front() {
    recover()
    opened()
    pace()
    // (iOS ends a Live Activity after eight hours, and lets a new one be made only from here. One they swiped away stays away)
    if running, let going, isBare { show(going, again: true) }
  }

  /// The app’s leaving the front, or iOS is ending it.
  func settle() {
    going?.settle()
    over?.settle()
  }

  /// One that was still going when the app was last here. Before the phone’s first unlocked it can’t be read, so it’s looked for again.
  private func recover() {
    guard going == nil, !starting else { return }
    if let found = shelf.all().last(where: { $0.state != .finished && $0.ride.id != over?.ride.id }) {
      let one = RideGoing(found, shelf: shelf)
      going = one
      set(clock: one)
      if let inside = one.ride.inside {
        brain = InsideBrain(percent: one.book.record.percent ?? 100, isEasier: inside.easier)
        // (whatever iOS has kept joined is only given back to one that’s made now: what the ride doesn’t want is let go of)
        if one.state == .paused, one.book.record.cut == nil || !one.carriesOn(at: clock, opened: isFront) {
          RideSensors.shared.wake()
          Trainer.shared.wake()
        }
      }
      lock = Activity<RideLock>.activities.first { $0.attributes.ride == found.ride.id }
      // (one found again that nobody’s seen to since isn’t another time that iOS stopped it)
      wake(one, isNew: found.state == .on)
      show(one)
    }
    for old in Activity<RideLock>.activities where old.id != lock?.id && shelf.read(old.attributes.ride) == nil {
      Task { await old.end(nil, dismissalPolicy: .immediate) }
    }
  }

  // MARK: Carrying on by itself

  private var isFront: Bool { UIApplication.shared.applicationState != .background }
  private var mayHear: Bool {
    // (with only the clock there’s nothing to hear, and they’re here to see it)
    if isInside { return isFront || CBCentralManager.authorization == .allowedAlways }
    return mayPlace
  }
  private var mayPlace: Bool { [.authorizedWhenInUse, .authorizedAlways].contains(place.authorizationStatus) && place.accuracyAuthorization == .fullAccuracy }

  /// The phone stopped the app in the middle of this one. With the phone in a pocket the ride’s still going, so it’s listened for at once: iOS only
  /// lets that go on from the background if it’s asked before anything that waits. (Nothing’s said yet, as iOS says “background” of an app that’s being opened too)
  private func wake(_ one: RideGoing, isNew: Bool) {
    guard let cut = one.book.record.cut else { return }
    guard mayHear, one.carriesOn(at: clock, opened: isFront) else {
      if isNew { RideCuts.add("cut for \(Int((clock - cut) / 1000)) s, not carried on") }
      return
    }
    if !one.isInside { late = RideLate(from: cut, to: clock) }
    if isFront {
      listen()
      carryOn(one)
    } else {
      waking = .now
      listen()
    }
  }

  /// They’ve opened the app while it wasn’t sure who had.
  private func opened() {
    guard waking != nil, let going else { return }
    if going.carriesOn(at: clock, opened: true) { carryOn(going) } else { giveUp(going) }
  }

  /// Whether these say that iOS started the app, and lets it hear: only then does it carry on, as a ride that’s on and hears nothing is worse than one that says it stopped.
  private func woke(_ going: RideGoing, _ places: [CLLocation]) -> Bool { woke(going, hears: places.last.map { abs($0.timestamp.timeIntervalSinceNow) < 10 } ?? false) }

  @discardableResult private func woke(_ going: RideGoing, hears: Bool) -> Bool {
    guard let waking else { return true }
    guard .now - waking > .seconds(5), !isFront, hears else { return false }
    guard going.carriesOn(at: clock, opened: false) else {
      giveUp(going)
      return false
    }
    carryOn(going)
    return true
  }

  private func carryOn(_ one: RideGoing) {
    waking = nil
    guard one.carryOn(at: clock) else { return }
    if one.isInside, let was = one.now(at: clock, nil, battery: nil).missed { RideCuts.add("indoors cut for \(Int(was / 1000)) s, carried on by itself") }
    RideNudge.takeOff()
    pace()
    // (the lock screen had stopped too)
    show(one, again: isBare && UIApplication.shared.applicationState == .active)
    tell(one)
  }

  private func giveUp(_ one: RideGoing) {
    stop()
    show(one)
    tell(one)
    if let cut = one.book.record.cut { RideCuts.add("cut for \(Int((clock - cut) / 1000)) s, not carried on") }
  }

  private func hold() {
    if holds == nil { holds = (CLServiceSession(authorization: .whenInUse), CLBackgroundActivitySession()) }
    guard live == nil else { return }
    live = Task { @MainActor [weak self] in
      do {
        for try await one in CLLocationUpdate.liveUpdates(.fitness) {
          if let at = one.location?.timestamp { self?.late?.add(at, live: true) }
        }
      } catch {}
    }
  }

  private func letGo() {
    live?.cancel()
    live = nil
    holds?.activity.invalidate()
    holds?.service.invalidate()
    holds = nil
    waking = nil
    late = nil
  }

  // MARK: What the page asks

  func start(_ ride: RideStart) async throws -> RideNow {
    recover()
    // (its answer was lost: it’s the same ride)
    if let now = try? find(ride.id) { return now }
    guard !starting else { throw BridgeCode.busy }
    if let going {
      if going.ride.account == ride.account { throw BridgeCode.busy }
      // Someone else has this phone now. The other’s is finished, and waits here for them.
      press(.end)
    }
    // (the end of the last may still be only here, and there’s room for this one)
    over?.settle()
    starting = true
    defer { starting = false }
    // (indoors, where they are is nobody’s business, and isn’t asked)
    if ride.inside == nil { try await allowed() }
    // (they may have been a while answering iOS)
    guard ride.account == who else { throw BridgeCode.refused }
    began = (Date().timeIntervalSince1970 * 1000, .now)
    guard let one = try? RideGoing(new: ride, at: clock, shelf: shelf) else { throw BridgeCode.failed }
    going = one
    brain = ride.inside.map { InsideBrain(isEasier: $0.easier) }
    isWaiting = false
    listen()
    show(one, again: true)
    say(one.tick(at: clock + 1, reading(), battery: battery))
    return now(one)
  }

  /// The one that’s on; or else the oldest that’s finished and hasn’t been taken.
  func look() -> RideNow? {
    recover()
    if let going, going.ride.account == who { return now(going) }
    if let over, over.ride.account == who { return now(over) }
    return shelf.all().first { $0.ride.account == who && $0.state == .finished }.map { now(RideGoing($0, shelf: shelf)) }
  }

  func mark(_ id: String, _ what: RideMark.What) async throws -> RideNow {
    recover()
    if what == .resume, !running, !isInside, going?.ride.id == id, going?.ride.account == who { try await allowed() }
    guard let going, going.ride.id == id, going.ride.account == who else { return try find(id) }
    press(what)
    return now(going)
  }

  /// One indoors: that much easier or harder from here on, or the trainer held again.
  func turn(_ id: String, _ to: InsideTurn) async throws -> RideNow {
    recover()
    guard let going, going.ride.id == id, going.ride.account == who else {
      _ = try find(id)
      throw BridgeCode.off
    }
    guard going.isInside, let was = brain?.percent else { throw BridgeCode.off }
    if to == .take { await Trainer.shared.takeBack() } else { brain?.turn(to) }
    if let percent = brain?.percent, percent != was { going.book.turn(percent) }
    // (felt at once, and not a second later)
    if running { Trainer.shared.hold(aim(going)) }
    return now(going)
  }

  /// A piece of what it has, from the `from`th reading.
  func rows(_ id: String, from: Int) throws -> [String: Any] {
    guard let book = here(id)?.book ?? shelf.read(id).map({ RideBook($0, shelf: shelf) }), book.record.ride.account == who else { throw BridgeCode.failed }
    do { return try book.piece(from: from) } catch { throw BridgeCode.failed }
  }

  /// The page has all of it. Said again, there’s nothing left to do.
  func done(_ id: String) throws {
    guard let kept = here(id)?.book.record ?? shelf.read(id) else { return }
    guard kept.ride.account == who else { throw BridgeCode.failed }
    guard kept.state == .finished else { throw BridgeCode.busy }
    if over?.ride.id == id { over = nil }
    shelf.remove(id)
    takeOff(id)
  }

  /// They’ve signed out on purpose, and were told what would go.
  func forget(_ account: String) {
    if let going, going.ride.account == account {
      stop()
      RideNudge.takeOff()
      going.book.remove()
      takeOff(going.ride.id)
      self.going = nil
    }
    if over?.ride.account == account { over = nil }
    for one in shelf.all() where one.ride.account == account {
      shelf.remove(one.ride.id)
      takeOff(one.ride.id)
    }
    RideSensors.shared.forget(account)
    RideCuts.forget()
  }

  private func find(_ id: String) throws -> RideNow {
    guard let one = here(id) ?? shelf.read(id).map({ RideGoing($0, shelf: shelf) }), one.ride.account == who else { throw BridgeCode.failed }
    return now(one)
  }

  private func here(_ id: String) -> RideGoing? { going?.ride.id == id ? going : over?.ride.id == id ? over : nil }

  // MARK: What’s pressed

  private func pressed(_ id: String, _ what: String) async {
    recover()
    guard let going, going.ride.id == id, let mark = RideMark.What(rawValue: what), [.pause, .resume, .end].contains(mark) else { return }
    // (Finish is only there once it’s paused: one that comes after they’ve carried on was meant for before)
    if mark == .end, going.state == .on { return }
    // (with the app only just woken, iOS won’t let it hear where it is until it’s opened. Indoors it needn’t)
    if mark == .resume, !going.isInside, !running || waking != nil, UIApplication.shared.applicationState != .active { show(going) } else { press(mark) }
    // (once this is over iOS may put the app to sleep, and nobody’s to be left pedalling against what the trainer had on)
    await Trainer.shared.letting?.value
    await telling?.value
  }

  /// Asked of Siri, maybe with the phone locked, as on the lock screen: the one there is, whoever’s it is, and nothing said of it but how it is now.
  func asked(_ what: RideMark.What) async -> RideSaid {
    // (two voices at once can’t be made out)
    if voice.isSpeaking { voice.stopSpeaking(at: .immediate) }
    recover()
    if let going { await pressed(going.ride.id, what.rawValue) }
    return RideSaid(going?.state, isCut: going?.book.record.cut != nil, hears: running && waking == nil)
  }

  /// `byLegs`: indoors, they stopped pedalling, or are again.
  private func press(_ what: RideMark.What, byLegs: Bool = false) {
    guard let going, going.press(what, at: clock) else { return }
    if going.isInside { legs(what, byLegs) }
    switch what {
    case .resume where going.isInside:
      waking = nil
      listen()
    case .pause where going.isInside: break
    case .resume:
      waking = nil
      if running { hold() } else { listen() }
      place.desiredAccuracy = kCLLocationAccuracyBest
    // (it still has to hear something, or iOS would put the app to sleep and nobody could carry on from the lock screen. Not for ever: `leave`)
    case .pause:
      place.desiredAccuracy = kCLLocationAccuracyHundredMeters
      // (this one can’t be told to be less exact, and one that’s paused doesn’t carry on by itself)
      live?.cancel()
      live = nil
    case .end: stop()
    default: break
    }
    if what != .pause { RideNudge.takeOff() }
    pace()
    show(going, again: what == .resume && isBare && UIApplication.shared.applicationState == .active)
    tell(going)
    if what == .end {
      over = going
      self.going = nil
      brain = nil
    }
  }

  // MARK: Indoors

  /// Whatever they press themselves holds: only a pause of their legs’ ends by pedalling, and one they carried on with isn’t paused again until they’ve turned.
  private func legs(_ what: RideMark.What, _ byLegs: Bool) {
    guard what != .lap else { return }
    isWaiting = what == .pause && byLegs
    if what == .resume, !byLegs { brain?.carriedOn() }
    if what != .resume { Trainer.shared.hold(nil) }
    if what != .end, !byLegs { Trainer.shared.goOn() }
  }

  /// What the trainer’s to have on now. Nil in a part with nothing to aim for, after the last one, and while nobody’s pedalling.
  private func aim(_ one: RideGoing) -> Double? {
    guard one.state == .on, let part = one.part(at: clock) else { return nil }
    return brain?.aim(part.step.watts, done: part.done)
  }

  /// Each second: what their legs are doing, and what the trainer’s to do about it.
  private func steer(_ one: RideGoing) {
    guard running, waking == nil, brain != nil else { return }
    let now = reading(), at = clock
    brain?.hear(at: at, watts: now.pwr, cadence: now.cad)
    if one.state == .on, brain?.legs == .stopped { press(.pause, byLegs: true) }
    if one.state == .paused, isWaiting, brain?.legs == .turning { press(.resume, byLegs: true) }
    guard one.state == .paused, let since = one.book.record.marks.last?.at, at - since > Self.rests else { return Trainer.shared.hold(aim(one)) }
    Trainer.shared.giveBack()
    // (“Pedal to carry on” is only true while something here says when they do)
    if isWaiting, now.pwr == nil, now.cad == nil { isWaiting = false }
  }

  /// Something was heard. With the phone locked no timer’s promised, so this is what keeps the ride going.
  private func stirred() {
    guard isInside, running else { return }
    second()
  }

  /// Nothing that could wake the app is joined: with the phone locked it’s asleep, and the lock screen stays as it is.
  private var isAlone: Bool { isInside && !RideSensors.shared.isJoined && !Trainer.shared.isJoined }

  // MARK: Hearing

  /// Waits for them to answer iOS, if it hasn’t asked them before.
  private func allowed() async throws {
    guard UIApplication.shared.applicationState != .background else { throw BridgeCode.failed }
    if place.authorizationStatus == .notDetermined {
      await withCheckedContinuation { next in
        asking.append(next)
        place.requestWhenInUseAuthorization()
      }
    }
    guard [.authorizedWhenInUse, .authorizedAlways].contains(place.authorizationStatus) else { throw BridgeCode.blocked }
    // (somewhere within a few miles is no use here)
    if place.accuracyAuthorization == .reducedAccuracy { try? await place.requestTemporaryFullAccuracyAuthorization(withPurposeKey: "Ride") }
    guard place.accuracyAuthorization == .fullAccuracy else { throw BridgeCode.blocked }
  }

  private func listen() {
    running = true
    if let going, going.isInside { return listenInside(going) }
    hold()
    place.desiredAccuracy = kCLLocationAccuracyBest
    place.distanceFilter = kCLDistanceFilterNone
    place.activityType = .fitness
    place.pausesLocationUpdatesAutomatically = false
    place.allowsBackgroundLocationUpdates = true
    place.showsBackgroundLocationIndicator = true
    place.startUpdatingLocation()
    UIDevice.current.isBatteryMonitoringEnabled = true
    if let going { RideSensors.shared.begin(going.ride.account) }
    ground = nil
    rise = nil
    if CMAltimeter.isRelativeAltitudeAvailable() {
      heights.startRelativeAltitudeUpdates(to: .main) { [weak self] height, _ in
        guard let metres = height?.relativeAltitude.doubleValue else { return }
        MainActor.assumeIsolated { self?.rise = (metres, .now) }
      }
    }
    pace()
  }

  /// Indoors: what they wear and what they ride on, and nothing of where they are.
  private func listenInside(_ one: RideGoing) {
    UIDevice.current.isBatteryMonitoringEnabled = true
    RideSensors.shared.heard = { [weak self] in self?.stirred() }
    Trainer.shared.heard = { [weak self] in self?.stirred() }
    RideSensors.shared.begin(one.ride.account)
    Trainer.shared.lend(to: one.ride.id, account: one.ride.account)
    pace()
  }

  /// Once a second; or each ten while it’s paused with nobody looking, when there’s only the lock screen to keep from looking old.
  private func pace() {
    guard running else { return }
    let isIdle = going?.state == .paused && UIApplication.shared.applicationState == .background, each: TimeInterval = isIdle ? 10 : 1
    if let beat, beat.isValid, beat.timeInterval == each { return }
    beat?.invalidate()
    let timer = Timer(timeInterval: each, repeats: true) { [weak self] _ in MainActor.assumeIsolated { self?.second() } }
    timer.tolerance = each / 10
    RunLoop.main.add(timer, forMode: .common)
    beat = timer
  }

  private func stop() {
    running = false
    letGo()
    beat?.invalidate()
    beat = nil
    place.stopUpdatingLocation()
    place.allowsBackgroundLocationUpdates = false
    heights.stopRelativeAltitudeUpdates()
    // (the trainer first: letting go of it takes a moment, and asks iOS for one)
    Trainer.shared.giveBack()
    RideSensors.shared.stop()
    UIDevice.current.isBatteryMonitoringEnabled = false
  }

  /// Paused for hours, and forgotten or finished with: where they are and what they wear are let go of. Nothing’s added to the ride or taken
  /// from it, and it’s carried on or finished as one that iOS closed the app on is.
  private func leave(_ one: RideGoing) {
    one.settle()
    stop()
    show(one)
    tell(one)
    // (iOS puts the app to sleep as soon as it hears nothing, and the lock screen would go on offering what can’t be done from there)
    spare = UIApplication.shared.beginBackgroundTask(withName: "ride") { [weak self] in MainActor.assumeIsolated { self?.endSpare() } }
    let last = telling, isTheirs = one.ride.account == who && UIApplication.shared.applicationState != .active
    Task { @MainActor [weak self] in
      await last?.value
      if isTheirs, await AppNotices.shared.state() == "on", let self, !self.running, self.going === one { await RideNudge.say(one.ride.sport, isInside: one.isInside) }
      self?.endSpare()
    }
  }
  private func endSpare() {
    guard spare != .invalid else { return }
    UIApplication.shared.endBackgroundTask(spare)
    spare = .invalid
  }

  private func second() {
    guard let going else { return }
    if going.isInside {
      if let did, .now - did < .milliseconds(900) { return }
      did = .now
      if waking != nil { woke(going, hears: !reading().isEmpty) }
    }
    if going.isLeft(at: clock) { return leave(going) }
    if waking != nil, !going.carriesOn(at: clock, opened: false) { return giveUp(going) }
    if let late, waking == nil, clock - late.to > 30_000 {
      RideCuts.add(late.words)
      self.late = nil
    }
    pace()
    steer(going)
    say(going.tick(at: clock, reading(), battery: battery))
    show(going)
    if UIApplication.shared.applicationState == .active { tell(going) }
  }

  private var clock: Double { began.ms + (ContinuousClock.now - began.at) / .milliseconds(1) }
  /// Never earlier than what one from before has already.
  private func set(clock one: RideGoing) { began = (max(Date().timeIntervalSince1970 * 1000, (one.book.record.marks.last?.at ?? 0) + 1), .now) }

  private var battery: Double? {
    let level = Double(UIDevice.current.batteryLevel)
    return level < 0 ? nil : level
  }

  /// Everything but a place, as it is now.
  private func reading() -> RideReading {
    var out = RideReading(ms: clock)
    RideSensors.shared.put(into: &out)
    // (only while it’s lent to a ride indoors)
    Trainer.shared.put(into: &out)
    if let ground, let rise, .now - rise.at < .seconds(5) {
      out.ele = ground + rise.metres
      out.eleAcc = 1
    }
    return out
  }

  private func heard(_ places: [CLLocation]) {
    guard let going, running else { return }
    for one in places { late?.add(one.timestamp, live: false) }
    guard woke(going, places) else { return }
    for one in places {
      var r = reading()
      r.ms -= max(0, Date().timeIntervalSince(one.timestamp)) * 1000
      if one.horizontalAccuracy >= 0 {
        r.lat = one.coordinate.latitude
        r.lon = one.coordinate.longitude
        r.acc = one.horizontalAccuracy
      }
      if one.verticalAccuracy > 0 {
        // The barometer says how far up or down, and not from where: that’s asked of the satellites, once.
        if ground == nil, let rise, one.verticalAccuracy <= 20 { ground = one.altitude - rise.metres }
        if r.ele == nil {
          r.ele = one.altitude
          r.eleAcc = one.verticalAccuracy
        }
      }
      if one.speed >= 0 { r.spd = one.speed }
      if one.course >= 0 { r.head = one.course }
      say(going.take(r, at: clock, battery: battery))
    }
  }

  // MARK: Saying

  private func now(_ one: RideGoing) -> RideNow {
    let on = one === going && running
    var now = one.now(at: clock, on ? reading() : nil, battery: on ? battery : nil, heard: on)
    guard on, one.isInside, let brain else { return now }
    now.inside = InsideNow(percent: brain.percent, trainer: Trainer.shared.stands.rawValue, aim: aim(one), waits: isWaiting && one.state == .paused ? true : nil)
    return now
  }

  private func tell(_ one: RideGoing) { if one.ride.account == who { Web.shared.tell(.ride(now(one))) } }

  private func say(_ new: [String]) {
    // (they’re talking to Ask: saying it now would take the microphone from them. It’s said once they’ve finished, as some of it’s only ever said once)
    let all = held.now(new, isTalking: isTalking)
    if held.any { wait() }
    guard !all.isEmpty else { return }
    // (over their music, which is quieter for as long as it takes)
    let session = AVAudioSession.sharedInstance()
    try? session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers])
    try? session.setActive(true)
    voice.delegate = self
    for words in all {
      let one = AVSpeechUtterance(string: words)
      one.voice = AVSpeechSynthesisVoice(language: "en-GB")
      voice.speak(one)
    }
  }

  private func hush() {
    guard !voice.isSpeaking else { return }
    // (the microphone has it now)
    if isTalking { return wait() }
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private var isTalking: Bool { waits != nil || Hearing.shared.state != .off }
  /// Nothing else waits for this: the ride’s recorded all the while.
  private func wait() {
    guard waits == nil else { return }
    waits = Task { @MainActor in
      await Hearing.shared.over()
      waits = nil
      if held.any { say([]) } else { hush() }
    }
  }

  // MARK: The lock screen

  private func content(_ one: RideGoing) -> ActivityContent<RideShown> {
    let at = clock, now = Date(), what = one.shown(at: at, clock: { now.addingTimeInterval(($0 - at) / 1000) }, reachable: running || one.isInside || one.state == .finished,
      sensors: one.isInside && running ? reading() : nil, waits: isWaiting, isBare: isAlone)
    // (if iOS ends the app nobody’s left to say so, but what’s shown says when it’s too old to believe)
    return ActivityContent(state: what, staleDate: [.on, .paused].contains(what.state) && what.isBare != true ? now.addingTimeInterval(150) : nil)
  }

  /// There’s none on the lock screen, or iOS has ended it. One they swiped away stays away.
  private var isBare: Bool { lock.map { $0.activityState == .ended } ?? true }

  /// `again`: a new one if there has to be. iOS only allows that while the app’s in front.
  private func show(_ one: RideGoing, again: Bool = false) {
    if again {
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
      if let old = lock { Task { await old.end(nil, dismissalPolicy: .immediate) } }
      let its = RideLock(ride: one.ride.id, sport: one.ride.sport, signs: one.signs, bits: one.isInside ? InsideBit.few(one.ride.steps) : nil, isInside: one.isInside ? true : nil)
      lock = try? Activity.request(attributes: its, content: content(one))
      shown = nil
      return
    }
    guard let lock else { return }
    let next = content(one), age = shown.map { ContinuousClock.now - $0.at } ?? .seconds(60)
    // Its time counts by itself, so the rest is said each few seconds and only if it has changed; and now and then all the
    // same, so that it isn’t taken for old.
    let pressed = shown?.what.state != next.state.state || shown?.what.step != next.state.step || shown?.what.part != next.state.part || shown?.what.waits != next.state.waits
    var same = next.state
    if let was = shown?.what, abs(was.since.timeIntervalSince(same.since)) < 1 { (same.since, same.time, same.stepEnds) = (was.since, was.time, was.stepEnds) }
    guard pressed || age > .seconds(60) || age > .seconds(5) && same != shown?.what else { return }
    shown = (next.state, .now)
    if next.state.state == .finished {
      self.lock = nil
      telling = Task { await lock.end(next, dismissalPolicy: .default) }
    } else {
      telling = Task { await lock.update(next) }
    }
  }

  private func takeOff(_ id: String) {
    if lock?.attributes.ride == id { lock = nil }
    for one in Activity<RideLock>.activities where one.attributes.ride == id { Task { await one.end(nil, dismissalPolicy: .immediate) } }
  }
}

// (Both say what they have on the main thread, where they were made.)
extension RideRecorder: CLLocationManagerDelegate {
  nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations places: [CLLocation]) { MainActor.assumeIsolated { heard(places) } }

  nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    MainActor.assumeIsolated {
      guard manager.authorizationStatus != .notDetermined else { return }
      let all = asking
      asking = []
      all.forEach { $0.resume() }
    }
  }

  /// It says so when it can’t find them just now, and goes on trying: the ride says there’s no signal by itself.
  nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}
}

extension RideRecorder: AVSpeechSynthesizerDelegate {
  nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) { Task { @MainActor in self.hush() } }
  nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) { Task { @MainActor in self.hush() } }
}

/// Whether iOS had put by any places from while the app was stopped, and gives them now. Apple doesn’t say, so they’re only counted: nothing’s taken of where they were.
private struct RideLate {
  /// when it was cut off, and when it was listened for again: the ride’s own milliseconds
  let from, to: Double
  private var live = 0, plain = 0
  private var first = Double.infinity, last = 0.0

  init(from: Double, to: Double) {
    self.from = from
    self.to = to
  }

  mutating func add(_ date: Date, live isLive: Bool) {
    let at = date.timeIntervalSince1970 * 1000
    guard at > from, at < to else { return }
    if isLive { live += 1 } else { plain += 1 }
    first = min(first, at)
    last = max(last, at)
  }

  var words: String {
    let of = live + plain == 0 ? "no places from then" : "\(live) and \(plain) places from then, over \(Int((last - first) / 1000)) s"
    return "cut for \(Int((to - from) / 1000)) s, carried on by itself, \(of)"
  }
}

/// How often iOS has stopped a ride, and what came of it: the last few, with no word of where or whose. Copied with Speed, in This iPhone, and nowhere else.
@MainActor enum RideCuts {
  private static let kept = "ride.cuts"
  static var says: [String] { UserDefaults.standard.stringArray(forKey: kept) ?? [] }
  fileprivate static func add(_ what: String) {
    let line = "Ride \(what)"
    UserDefaults.standard.set(Array((says + [line]).suffix(10)), forKey: kept)
    Logger(subsystem: Bundle.main.bundleIdentifier ?? "InFlite", category: "ride").notice("\(line, privacy: .public)")
  }
  fileprivate static func forget() { UserDefaults.standard.removeObject(forKey: kept) }
}

/// Said once of a ride that’s been left paused, with nothing of the ride in it. Pressed, it opens the ride’s page.
private enum RideNudge {
  private static let id = "ride-paused"

  static func say(_ sport: String, isInside: Bool) async {
    let words = UNMutableNotificationContent()
    words.title = "Your \(["run", "walk"].contains(sport) ? sport : "ride") is still paused"
    words.body = "It’s all kept. InFlite has stopped using \(isInside ? "your sensors and trainer" : "your location and sensors"). Open it to carry on or finish."
    words.sound = .default
    words.userInfo = ["url": "/fitness/record"]
    try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: words, trigger: nil))
  }
  static func takeOff() { UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [id]) }
}
