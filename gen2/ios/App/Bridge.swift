import Foundation
import UIKit
import WebKit
import WidgetKit

/// Hears the page and answers it. Everything here has already been checked by BridgeWords, and nothing it answers holds
/// the pass or a key.
@MainActor final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
  private let connect = ConnectSheet()
  /// Whoever the page last said is signed in, until it’s loaded again.
  private var who: String? { didSet { RideRecorder.shared.who = who } }
  /// The last account of itself the page was given, so that it’s told again only when something has changed.
  private static var told: HelloAnswer?

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
    let from = message.frameInfo, origin = from.securityOrigin
    guard message.webView === Web.shared.view,
      BridgeOrigin.allows(mainFrame: from.isMainFrame, scheme: origin.protocol, host: origin.host, port: origin.port, site: Settings.host)
    else { return (nil, BridgeCode.refused.rawValue) }
    if let name = (message.body as? [String: Any])?["do"] as? String, PageAsk.isInLine(name) { return await inLine(JSONSent(body: message.body), isKnown: name == "locks.known") }
    return await settled(Result { try PageAsk.read(message.body) })
  }
  private func settled(_ ask: Result<PageAsk, Error>) async -> (Any?, String?) {
    do {
      let ask = try ask.get()
      Web.shared.heard()
      return (try await answer(ask), nil)
    } catch {
      return (nil, (error as? BridgeCode ?? .failed).rawValue)
    }
  }

  /// What the app’s own pages are made of is read away from the thread that moves the screen, as a page can be a long one and it comes just as
  /// it’s opening. They’re answered in the order they came, whichever’s read first, and only for whoever was here when they did. That the page knows what’s locked waits its turn with them: it’s true of what’s said
  /// after it, and one that was said before may have in it what’s just been shut. (It’s the page that knows, whoever’s signing in meanwhile)
  private var line: Task<Void, Never>?
  private var pages = 0
  private func inLine(_ sent: JSONSent, isKnown: Bool) async -> (Any?, String?) {
    let before = line, whose = who, page = pages
    let read = Task.detached(priority: .userInitiated) { Result { try PageAsk.read(sent.body) } }
    let mine = Task { @MainActor () -> (Any?, String?) in
      let ask = await read.value
      await before?.value
      guard page == pages, isKnown || who == whose else { return (nil, BridgeCode.refused.rawValue) }
      if case .success(.nativePaper(let paper)) = ask, paper.at == "/", !paper.isOnce, Locks.shared.keeps("/"), let whose, let its = (sent.body as? [String: Any])?["paper"] { KeptPages.keep(JSONSent(body: its), for: whose) }
      // (one with nothing on it takes back what was kept there, so it’s heard whatever’s open: there’s nothing in it to keep)
      if case .success(.nativeKeep(let paper, let till)) = ask, !paper.isOnce, paper.isBlank || Locks.shared.keeps(paper.at), let whose, let its = (sent.body as? [String: Any])?["paper"] { KeptPages.keep(JSONSent(body: its), at: paper.at, till: till, for: whose) }
      // (one this app can’t read, or that isn’t right: the web page is told so, and here it’s said where they’re looking)
      if case .failure = ask, let its = sent.body as? [String: Any], its["do"] as? String == "native.paper", let at = (its["paper"] as? [String: Any])?["at"] as? String { Native.shared.refused(at) }
      return await settled(ask)
    }
    line = Task { _ = await mine.value }
    return await mine.value
  }

  /// The page was loaded again or ended: nobody’s waiting for what it asked. (Somebody may be talking to the orb: what they say needs nothing of
  /// the page until it’s said, and waits for the next one.)
  func pageGone() {
    pages += 1
    AppleModel.shared.stop()
    PagePicker.shared.stop()
    Mind.shared.stop()
    Eye.shared.close()
    Chooser.shared.pageGone()
    Trainer.shared.pageGone()
    TVScreen.shared.comeBack()
    AstraHeat.shared.at(nil)
    Locks.shared.pageGone()
    Native.shared.pageGone()
    Self.told = nil
    who = nil
  }

  private func answer(_ ask: PageAsk) async throws -> Any {
    switch ask {
    case .hello(let account, let locks):
      Here.match(account)
      Locks.shared.pageSaidHello(knowsLocks: locks)
      if account == nil || account != Native.shared.whose {
        Native.shared.forget(whose: account)
        forgetAsked()
      }
      who = account
      let hello = await Self.sayHello()
      if account != nil { Self.offerShares() }
      return hello
    case .tokenSet(let pass):
      // (it’s been made over the network, and they may have signed out meanwhile)
      guard pass.account == who else { throw BridgeCode.refused }
      Here.signIn(pass)
      // (an unsigned build has no keychain)
      guard Keychain().pass?.token == pass.token else { throw BridgeCode.failed }
      return await Self.sayHello()
    case .out:
      // (on purpose, and told how many rides aren’t in InFlite. Any other way of being signed out leaves them here for whose they are)
      if let theirs = who ?? Keychain().pass?.account {
        RideRecorder.shared.forget(theirs)
        Trainer.shared.forget(theirs)
      }
      TVScreen.shared.comeBack()
      who = nil
      Native.shared.forget()
      forgetAsked()
      Here.signOut()
      Self.told = await Self.hello()
      return NSNull()

    case .healthAsk:
      try await health { try await HealthHands.shared.ask() }
      return NSNull()
    case .healthOn(let key):
      try await health { try await HealthHands.shared.turnOn(key: key) }
      return await Self.sayHello()
    case .healthOff:
      HealthHands.shared.turnOff()
      return await Self.sayHello()
    case .healthNow:
      return ["sent": try await health { try await HealthHands.shared.sendNow() }]

    case .modelRun(let id, let instructions, let text):
      return ["text": try await AppleModel.shared.run(id: id, instructions: instructions, text: text)]
    case .modelStop(let id):
      AppleModel.shared.stop(id: id)
      return NSNull()
    case .mindRun(let run):
      _ = try someone()
      return try await Mind.shared.run(run).words
    case .mindFound(let id, let call, let text):
      Mind.shared.found(id: id, call: call, text: text)
      return NSNull()
    case .mindStop(let id):
      Mind.shared.stop(id: id)
      return NSNull()
    case .mindReady(let usual):
      _ = try someone()
      Mind.shared.readied(usual)
      return NSNull()
    case .eyeTake(let from):
      _ = try someone()
      guard let taken = try await Eye.shared.take(from: from) else { return NSNull() }
      return taken.words

    case .noticesAsk:
      let place = try await AppNotices.shared.ask()
      Self.told = await Self.hello()
      return place.words
    case .noticesOff:
      let was = AppNotices.shared.off()
      Self.told = await Self.hello()
      if let was { return ["endpoint": was] }
      return ["endpoint": NSNull()]

    case .sharesTake: return ["shares": Sharing.toSeal().prefix(20).map(\.words)]
    case .sharesDone(let ids):
      Sharing.sealed(ids)
      return NSNull()

    case .filesTake: return ["files": Sharing.toFitness().map(\.words)]
    case .filesRead(let id, let n, let from):
      guard let (bytes, whole) = Sharing.bytes(id, n, from: from) else { throw BridgeCode.failed }
      return ["bytes": bytes.base64EncodedString(), "next": from + bytes.count, "whole": whole]
    case .filesDone(let ids):
      Sharing.took(ids)
      return NSNull()

    case .rideStart(let ride):
      guard ride.account == who else { throw BridgeCode.refused }
      return try await RideRecorder.shared.start(ride).words
    case .rideLook: return RideRecorder.shared.look()?.words ?? NSNull()
    case .rideMark(let id, let what): return try await RideRecorder.shared.mark(id, what).words
    case .rideRows(let id, let from): return try RideRecorder.shared.rows(id, from: from)
    case .rideDone(let id):
      try RideRecorder.shared.done(id)
      return NSNull()
    case .rideTurn(let id, let to): return try await RideRecorder.shared.turn(id, to).words
    case .rideSensorsFind: return try await RideSensors.shared.find(for: someone())
    case .rideSensorsNear: return RideSensors.shared.near(for: try someone())
    case .rideSensorsUse(let id): return try await RideSensors.shared.use(id, for: someone())
    case .rideSensorsForget(let id): return try RideSensors.shared.forget(id, for: someone())

    case .nativeAt(let path, let clear, let stays):
      Native.shared.at(path, clear: clear, stays: stays)
      AppNotices.shared.seen(path)
      AstraHeat.shared.at(path)
      if who != nil, path == "/ask" || path.hasPrefix("/ask/") {
        Mind.shared.ready()
        Hearing.shared.ready()
      }
      return NSNull()
    case .nativePaper(let paper):
      // (with nobody in, only what signing in’s made of, and only at its own address: Sums/WayBits.swift)
      guard who != nil || WayRule.allows(paper) else { throw BridgeCode.refused }
      Native.shared.take(paper)
      return NSNull()
    case .nativeNone(let path):
      Native.shared.none(path)
      return NSNull()
    case .nativePic(let key, let jpeg):
      guard who != nil else { throw BridgeCode.refused }
      Native.shared.take(picture: jpeg, key)
      return NSNull()
    case .nativeBig(let key, let sort, let at, let whole, let bytes):
      guard who != nil else { throw BridgeCode.refused }
      Wholes.shared.take(key, sort, at: at, whole: whole, bytes)
      return NSNull()
    case .nativeSaid(let text, let act):
      guard Locks.shared.takes(Native.shared.path) else { return NSNull() }
      Native.shared.said = act.map { Native.Said(text: text, act: $0) } ?? Native.Said(text: text, act: nil)
      return NSNull()
    case .pace(let copy, let more): return ["says": Nimble.shared.says(copy: copy, more: more)]
    // (they could be turned off once. They can’t now, and a page from then is told that they’re on)
    case .nativeUse: return await Self.sayHello()
    case .makePick(let pick): return try await PagePicker.shared.pick(pick).words
    case .trainerFind: return try await Trainer.shared.find(for: someone()).words
    case .trainerNear: return Trainer.shared.near(for: try someone()).words
    case .trainerUse(let id): return try await Trainer.shared.use(id, for: someone()).words
    case .trainerForget(let id): return try Trainer.shared.forget(id, for: someone()).words
    case .trainerAim(let aim): return try await Trainer.shared.aim(aim).words
    case .widgetsKeep(let account, let training):
      guard account == who else { throw BridgeCode.refused }
      let shelf = Shelf()
      guard shelf.read(TrainingGiven.name, as: TrainingGiven.self)?.value != training else { return NSNull() }
      if let training { shelf.keep(training, as: TrainingGiven.name, account: account, vault: Keychain()) } else { shelf.drop(TrainingGiven.name) }
      WidgetCenter.shared.reloadTimelines(ofKind: "training")
      return NSNull()
    case .findsKeep(let account, let finds):
      guard account == who else { throw BridgeCode.refused }
      Finds.keep(finds, for: account)
      Hearing.shared.names = finds.filter { [.person, .route, .trip].contains($0.kind) }.map(\.title)
      return NSNull()
    case .actsTake:
      let theirs = try someone()
      return ["acts": NoticeActs.all().account == theirs ? NoticeActs.all().acts.map(\.words) : []]
    case .actsDone(let ids):
      NoticeActs.done(ids)
      return NSNull()
    case .tv(let on): return try TVScreen.shared.show(on)
    case .astraGlass(let over): return ["shown": RideGlassState.shared.say(over)]

    case .connectOpen(let url, let back):
      let came = try await connect.open(url, back: back)
      Web.shared.comeBack(came)
      return ["back": back]
    case .look(let look):
      Look.use(look)
      return NSNull()
    case .icon(let icon):
      let phone = UIApplication.shared
      guard phone.supportsAlternateIcons else { throw BridgeCode.off }
      // (iOS says so itself each time it’s changed, so it isn’t for the one that’s there)
      if phone.alternateIconName != icon.asset { try await phone.setAlternateIconName(icon.asset) }
      return await Self.sayHello()
    case .settings:
      Screen.openSettings()
      return NSNull()
    case .nativeKeep, .noticesRead, .noticesShow, .watchKeep, .watchOff, .locksKnown, .locksOpen, .locksSet, .locksAgain: return try await newer(ask)
    }
  }

  /// (in two, as one switch over them all is slow for the compiler to make sense of)
  private func newer(_ ask: PageAsk) async throws -> Any {
    switch ask {
    case .nativeKeep:
      // (it’s been put away as it was read, in `inLine`)
      guard who != nil else { throw BridgeCode.refused }
      return NSNull()
    case .noticesRead(let chats, let at):
      _ = try someone()
      await AppNotices.shared.read(chats, at: at)
      return NSNull()
    case .noticesShow(let show):
      _ = try someone()
      NoticeShow.keep(show)
      return NSNull()
    case .watchKeep(let account, let plans):
      guard account == who else { throw BridgeCode.refused }
      try await WatchPlans.keep(plans, for: account)
      return NSNull()
    case .watchOff:
      await WatchPlans.off()
      return NSNull()
    case .locksKnown(let n):
      Locks.shared.known(n)
      return NSNull()
    case .locksOpen(let area):
      _ = try someone()
      try await Locks.shared.open([area])
      return await Self.sayHello()
    case .locksSet(let area, let on):
      try await Locks.shared.set(area, on: on, account: someone())
      return await Self.sayHello()
    case .locksAgain(let again):
      try await Locks.shared.set(again: again, account: someone())
      return await Self.sayHello()
    default: throw BridgeCode.unknown
    }
  }

  /// Someone else, or nobody: what was asked, said and photographed goes with whoever it was.
  private func forgetAsked() {
    Mind.shared.forget()
    Hearing.shared.forget()
    Eye.shared.forget()
  }

  private func someone() throws -> String {
    guard let who else { throw BridgeCode.refused }
    return who
  }

  private func health<T>(_ what: () async throws -> T) async throws -> T {
    do {
      return try await what()
    } catch let fault as HealthFault {
      throw fault == .failed ? BridgeCode.failed : BridgeCode.off
    }
  }

  // MARK: - What it says of itself

  static func hello() async -> HelloAnswer {
    let pass = Keychain().pass
    return HelloAnswer(
      app: .init(version: Settings.version, build: Settings.build), ios: UIDevice.current.systemVersion,
      can: .init(health: HealthHands.shared.isHere, model: AppleModel.shared.state, ride: true, native: NativePaths.says, trainer: true, pace: true, finds: Finds.can, mind: Mind.size, hears: await Hearing.known(),
        keeps: KeptPages.can, reads: NoticesRead.can, shows: NoticeShow.can, watch: WatchPlans.can, picks: Chooser.can ? true : nil, talk: FootLine.isOn && Mind.size != nil ? true : nil, held: HeldFigure.isOn && FootLine.isOn && Mind.size != nil ? true : nil,
        marks: TalkHold.isOn ? true : nil,
        inside: InsideRide.isOn ? true : nil, locks: Locks.isOn ? true : nil, glass: true, purse: ShelfPurse.isOn ? true : nil),
      pass: pass.map { HelloAnswer.Holds(account: $0.account, id: $0.id, expires: $0.expires) }, health: HealthHands.shared.isOn ? "on" : "off",
      notices: await AppNotices.shared.state(), waiting: Sharing.waiting(),
      icon: UIApplication.shared.supportsAlternateIcons ? HomeIcon.named(UIApplication.shared.alternateIconName).rawValue : nil,
      native: "on", training: await hasTraining() ? true : nil, refused: Sharing.refused() > 0 ? Sharing.refused() : nil, locks: Locks.isOn ? Locks.shared.said : nil)
  }

  /// Whether they’ve put a widget of their training on this phone. Without one the page isn’t asked for any.
  private static func hasTraining() async -> Bool {
    await withCheckedContinuation { next in
      WidgetCenter.shared.getCurrentConfigurations { found in next.resume(returning: ((try? found.get()) ?? []).contains { $0.kind == "training" }) }
    }
  }

  private static func sayHello() async -> [String: Any] {
    let now = await hello()
    told = now
    return now.words
  }

  /// If anything the page was told has changed since: signed out, allowed in iOS Settings, sent.
  static func sayIfChanged() async {
    guard let was = told else { return }
    let now = await hello()
    guard told == was, now != was else { return }
    told = now
    Web.shared.tell(.state(now))
  }

  static func offerShares() {
    if !Sharing.toSeal().isEmpty || !Sharing.toFitness().isEmpty { Web.shared.tell(.shares) }
    if !NoticeActs.all().acts.isEmpty { Web.shared.tell(.acts) }
  }
}
