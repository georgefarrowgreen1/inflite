import CryptoKit
import Foundation
import UIKit
import UserNotifications
import WidgetKit

/// Notifications: iOS’s permission, this phone’s address with Apple, and the keys that open what’s sent. The keys are made
/// here and the private one never leaves, so neither Apple nor anyone on the way can read a notification.
@MainActor final class AppNotices {
  static let shared = AppNotices()

  /// Where notifications for this phone are sent, and what to lock them with.
  struct Place {
    let endpoint: String
    let p256dh: String
    let auth: String
    var words: [String: Any] { ["endpoint": endpoint, "keys": ["p256dh": p256dh, "auth": auth]] }
  }

  private let vault: Vault = Keychain()
  private let notes = UserDefaults.standard
  /// The address the page was last given. Not a secret: Apple sends to it only for whoever holds the owner’s key.
  private static let given = "notices.given"
  private var waiting: [Once<String>] = []

  private init() {}

  /// on, off, ask (iOS hasn’t asked yet) or blocked. While they’re on, the page asks again each time it opens, as Apple can
  /// change this phone’s address.
  func state() async -> String {
    switch await UNUserNotificationCenter.current().notificationSettings().authorizationStatus {
    case .notDetermined: return "ask"
    case .denied: return "blocked"
    default: break
    }
    return vault.noticeKeys != nil && notes.string(forKey: Self.given) != nil ? "on" : "off"
  }

  func ask() async throws -> Place {
    let center = UNUserNotificationCenter.current()
    var status = await center.notificationSettings().authorizationStatus
    if status == .notDetermined {
      let yes = (try? await center.requestAuthorization(options: [.alert, .sound])) ?? false
      status = yes ? .authorized : .denied
    }
    guard status != .denied else { throw BridgeCode.blocked }

    let keys = vault.noticeKeys ?? Self.fresh()
    let endpoint = try await register()
    guard vault.keep(keys) else { throw BridgeCode.failed }
    notes.set(endpoint, forKey: Self.given)
    return Place(endpoint: endpoint, p256dh: Self.plain(keys.publicKey), auth: Self.plain(keys.auth))
  }

  /// Stops them on this phone, and says which address to forget.
  func off() -> String? {
    let was = notes.string(forKey: Self.given)
    vault.remove(.notices)
    stop()
    return was
  }

  /// At every opening: with keys, iOS is asked for the address again, as Apple says to. Without them, they’re off.
  func settle() {
    if vault.noticeKeys != nil { UIApplication.shared.registerForRemoteNotifications() } else { stop() }
  }

  /// Takes away those already on the lock screen and in Notification Centre.
  func clear() {
    UNUserNotificationCenter.current().removeAllDeliveredNotifications()
    // (those they asked to be told again in an hour)
    UNUserNotificationCenter.current().removeAllPendingNotificationRequests()
  }

  /// What’s there of something that’s just been locked, and what was to be said of it again. (Those that come from now on say less: Kit/NoticeHush.swift)
  func clear(areas: Set<LockArea>) async {
    let center = UNUserNotificationCenter.current(), hush = NoticeHush(on: areas)
    func isIts(_ content: UNNotificationContent) -> Bool {
      // (one from before says nothing of its sort, and goes only by where it opens: one about somebody getting into their account is never taken away)
      hush.said(url: content.userInfo["url"] as? String, tag: content.userInfo["tag"] as? String, chat: nil, kind: content.userInfo["k"] as? String ?? "before") != nil
    }
    let coming = await center.pendingNotificationRequests().filter { isIts($0.content) }, here = await center.deliveredNotifications().filter { isIts($0.request.content) }
    center.removePendingNotificationRequests(withIdentifiers: coming.map(\.identifier))
    center.removeDeliveredNotifications(withIdentifiers: here.map(\.request.identifier))
  }

  // MARK: - What’s on them

  /// The buttons each kind has. What changes something needs the phone unlocked, and what only the page can do opens it.
  func buttons() {
    func one(_ press: NoticeKind.Press, _ title: String, _ options: UNNotificationActionOptions) -> UNNotificationAction { UNNotificationAction(identifier: press.rawValue, title: title, options: options) }
    func set(_ kind: NoticeKind, _ actions: [UNNotificationAction]) -> UNNotificationCategory { UNNotificationCategory(identifier: kind.category, actions: actions, intentIdentifiers: [], options: []) }
    let soon = one(.soon, "In 5 minutes", [])
    UNUserNotificationCenter.current().setNotificationCategories([
      UNNotificationCategory(identifier: NoticeKind.passless, actions: [one(.hour, "In an hour", [])], intentIdentifiers: [], options: []),
      UNNotificationCategory(identifier: NoticeKind.placeless, actions: [one(.see, "See it", .foreground), soon], intentIdentifiers: [], options: []),
      set(.leave(""), [one(.directions, "Directions", .foreground), soon]),
      set(.todo(""), [one(.done, "Done", .authenticationRequired), one(.hour, "In an hour", []), one(.tomorrow, "Tomorrow", .authenticationRequired)]),
      set(.chat(""), [one(.reply, "Reply", .foreground), one(.read, "Mark as read", .authenticationRequired)]),
      set(.meet(""), [one(.yes, "Yes", .foreground), one(.no, "Not now", .authenticationRequired)]),
      set(.warning, [one(.see, "See it", .foreground)]),
    ])
  }

  /// The same notification again: in an hour, or in five minutes, or at once with what went wrong.
  func again(_ content: UNNotificationContent, in seconds: TimeInterval, saying body: String? = nil) async {
    guard let copy = content.mutableCopy() as? UNMutableNotificationContent else { return }
    if let body { copy.body = body }
    // (the pass may have ended since it came)
    if let kind = NoticeKind.of(url: copy.userInfo["url"] as? String, tag: copy.userInfo["tag"] as? String) { copy.categoryIdentifier = kind.category(hasPass: vault.pass != nil, hasPlace: copy.userInfo["place"] != nil) }
    // (when it was asked for: what’s been done since needn’t be said)
    copy.userInfo["asked"] = Date().timeIntervalSince1970
    let when = UNTimeIntervalNotificationTrigger(timeInterval: max(1, seconds), repeats: false)
    try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "again-\(content.threadIdentifier)", content: copy, trigger: when))
  }

  // MARK: - Those that have been seen to

  /// They’re looking at a chat, so what came from it has been read.
  func seen(_ path: String) {
    guard UIApplication.shared.applicationState == .active, Web.shared.state == .up, case .chat(let chat)? = NoticeKind.of(url: path, tag: nil) else { return }
    seen(chat: chat)
  }

  func seen(chat: String) {
    Task {
      let ids = await delivered().filter { $0.kind == .chat(chat) }.map(\.id)
      if !ids.isEmpty { UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ids) }
    }
  }

  /// Read on another of their devices, as the page found out by `at`: what came from those chats before then goes.
  func read(_ chats: [String], at: Date) async {
    let over = NoticesRead.over(await delivered(), in: chats, by: at)
    if !over.isEmpty { UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: over) }
  }

  /// Ticked or put off from a notification, so nothing more is said of it now, here or in an hour.
  func over(_ item: String) async {
    let center = UNUserNotificationCenter.current()
    func isIts(_ content: UNNotificationContent) -> Bool { NoticeKind.of(url: content.userInfo["url"] as? String, tag: content.userInfo["tag"] as? String) == .todo(item) }
    let coming = await center.pendingNotificationRequests().filter { isIts($0.content) }, here = await center.deliveredNotifications().filter { isIts($0.request.content) }
    center.removePendingNotificationRequests(withIdentifiers: coming.map(\.identifier))
    center.removeDeliveredNotifications(withIdentifiers: here.map(\.request.identifier))
  }

  /// Takes away what’s about a to-do that’s been done since it was said, or a plan that’s gone, moved or past, and what was to be said again. Asked as
  /// the app comes to the front and goes to the back: a widget can’t, and what’s ticked in the page isn’t known to be until InFlite says so. If it can’t be
  /// asked, it’s still said.
  func tidy() {
    guard spare == .invalid else { return }
    spare = UIApplication.shared.beginBackgroundTask(withName: "notices") { MainActor.assumeIsolated { AppNotices.shared.endSpare() } }
    Task {
      await tidied()
      endSpare()
    }
  }
  /// iOS lets it finish as the app goes to the back.
  private var spare = UIBackgroundTaskIdentifier.invalid
  private func endSpare() {
    guard spare != .invalid else { return }
    UIApplication.shared.endBackgroundTask(spare)
    spare = .invalid
  }

  private typealias Told = NoticesRead.Told

  /// About a plan, if that’s what it is. (`asked`: when it was asked for again, for one that’s still to come)
  private static func plan(_ request: UNNotificationRequest, at: Date) -> NoticesRead.Plan? {
    let content = request.content
    return NoticesRead.Plan(id: request.identifier, tag: content.userInfo["tag"] as? String, title: content.title, body: content.body, at: at)
  }

  private func delivered() async -> [Told] {
    await UNUserNotificationCenter.current().deliveredNotifications().compactMap { one in
      let info = one.request.content.userInfo
      return NoticeKind.of(url: info["url"] as? String, tag: info["tag"] as? String).map { Told(id: one.request.identifier, kind: $0, at: one.date) }
    }
  }

  private func tidied() async {
    let center = UNUserNotificationCenter.current()
    let waiting = await center.pendingNotificationRequests(), shown = await center.deliveredNotifications()
    let coming = waiting.compactMap { one -> Told? in
      let info = one.content.userInfo
      guard let asked = info["asked"] as? Double, let kind = NoticeKind.of(url: info["url"] as? String, tag: info["tag"] as? String) else { return nil }
      return Told(id: one.identifier, kind: kind, at: Date(timeIntervalSince1970: asked))
    }
    let here = await delivered()
    func item(_ one: Told) -> String? { if case .todo(let item) = one.kind { return item } else { return nil } }
    let plansComing = waiting.compactMap { one -> NoticesRead.Plan? in
      guard let asked = one.content.userInfo["asked"] as? Double else { return nil }
      return Self.plan(one, at: Date(timeIntervalSince1970: asked))
    }
    let plansHere = shown.compactMap { one -> NoticesRead.Plan? in Self.plan(one.request, at: one.date) }
    let hasPlans = !plansComing.isEmpty || !plansHere.isEmpty
    guard hasPlans || (coming + here).contains(where: { item($0) != nil }) else { return }
    var day: Kept<DayAnswer>?
    if case .kept(let kept) = await WidgetAnswers.day(api: Api(), shelf: Shelf(), vault: vault) { day = kept }
    let ticks = Ticks.all(), now = Date()
    func isOver(_ one: Told) -> Bool { item(one).map { Ticks.isDone($0, since: one.at, ticks: ticks, day: day?.value) } ?? false }
    func isPast(_ one: NoticesRead.Plan) -> Bool { day.map { one.isOver($0, at: now) } ?? false }
    var notComing = coming.filter(isOver).map(\.id), notHere = here.filter(isOver).map(\.id)
    notComing += plansComing.filter(isPast).map(\.id)
    notHere += plansHere.filter(isPast).map(\.id)
    center.removePendingNotificationRequests(withIdentifiers: notComing)
    center.removeDeliveredNotifications(withIdentifiers: notHere)
  }

  private func stop() {
    if notes.string(forKey: Self.given) != nil {
      UIApplication.shared.unregisterForRemoteNotifications()
      clear()
    }
    notes.removeObject(forKey: Self.given)
  }

  // MARK: - What iOS says

  func registered(_ token: Data) {
    let hex = token.map { String(format: "%02x", $0) }.joined()
    answer(.success("https://\(Settings.apnsHost)/3/device/\(hex)"))
  }

  func notRegistered() { answer(.failure(BridgeCode.failed)) }

  private func answer(_ said: Result<String, Error>) {
    let all = waiting
    waiting = []
    all.forEach { $0.give(said) }
  }

  private func register() async throws -> String {
    try await withCheckedThrowingContinuation { next in
      let one = Once(next)
      waiting.append(one)
      UIApplication.shared.registerForRemoteNotifications()
      // (with no connection iOS says nothing at all)
      DispatchQueue.main.asyncAfter(deadline: .now() + 20) { one.give(.failure(BridgeCode.failed)) }
    }
  }

  private static func fresh() -> NoticeKeys {
    let key = P256.KeyAgreement.PrivateKey()
    let auth = SymmetricKey(size: .bits128).withUnsafeBytes { Data($0) }
    return NoticeKeys(privateKey: key.rawRepresentation, publicKey: key.publicKey.x963Representation, auth: auth)
  }

  /// As a browser writes them.
  private static func plain(_ data: Data) -> String {
    data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
  }
}

/// Hears about notifications as they come and as they’re tapped.
@MainActor final class NoticeEar: NSObject, UNUserNotificationCenterDelegate {
  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
    [.banner, .list, .sound]
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
    let content = response.notification.request.content, said = response.notification.date
    // (one that couldn’t be opened says nowhere to go, so InFlite opens as it was left)
    let path = (content.userInfo["url"] as? String).flatMap(AppLink.path)
    guard let press = NoticeKind.Press(rawValue: response.actionIdentifier) else {
      if response.actionIdentifier == UNNotificationDefaultActionIdentifier, let path { Web.shared.open(AppLink.url(path)) }
      return
    }
    switch (press, NoticeKind.of(url: path, tag: content.userInfo["tag"] as? String)) {
    case (.done, .todo(let item)):
      if await Ticks.set(Ticking(item: item, version: 1), done: true) { await gone(item) }
      else { await AppNotices.shared.again(content, in: 1, saying: "That didn’t go, so it isn’t ticked. \(Self.instead)") }
    case (.tomorrow, .todo(let item)):
      if await Ticks.putOff(item, said: said) { await gone(item) }
      else { await AppNotices.shared.again(content, in: 1, saying: "That didn’t go, so it’s still today’s. \(Self.instead)") }
    case (.hour, .todo): await AppNotices.shared.again(content, in: 3600)
    case (.soon, .leave): await AppNotices.shared.again(content, in: 300)
    case (.directions, .leave): go(content.userInfo["place"] as? String, orOpen: path)
    case (.reply, .chat): if let path { Web.shared.open(AppLink.url(NoticeKind.writing(path))) }
    case (.read, .chat(let chat)):
      if await later(NoticeAct(is: .read, of: chat, at: said), content) { AppNotices.shared.seen(chat: chat) }
    case (.yes, .meet(let who)): _ = await later(NoticeAct(is: .yes, of: who, at: said), content)
    case (.no, .meet(let who)): _ = await later(NoticeAct(is: .no, of: who, at: said), content)
    case (_, _): if let path { Web.shared.open(AppLink.url(path)) }
    }
  }

  /// Something only the page can do, signed in as it is: at once if it’s there, and when it next is if not.
  private func later(_ act: NoticeAct, _ content: UNNotificationContent) async -> Bool {
    guard NoticeActs.keep(act) else {
      await AppNotices.shared.again(content, in: 1, saying: "That didn’t go. Open InFlite to do it there")
      return false
    }
    Web.shared.tell(.acts)
    return true
  }

  /// Maps, once InFlite’s in front, as iOS lets only the app that’s there open another. Without it, the plan itself.
  private func go(_ place: String?, orOpen path: String?) {
    guard let way = place.flatMap(NoticeKind.way(to:)) else { return see(path) }
    Task {
      for _ in 0..<50 {
        if UIApplication.shared.applicationState == .active { break }
        try? await Task.sleep(nanoseconds: 100_000_000)
      }
      let went = await UIApplication.shared.open(way, options: [:])
      if !went { see(path) }
    }
  }
  private func see(_ path: String?) {
    if let path { Web.shared.open(AppLink.url(path)) }
  }

  private func gone(_ item: String) async {
    WidgetCenter.shared.reloadAllTimelines()
    await AppNotices.shared.over(item)
  }

  /// (without the widgets’ pass, which may have ended since it came, trying again won’t help)
  private static var instead: String { Keychain().pass == nil ? "Open InFlite to do it there" : "Try again, or open InFlite" }
}
