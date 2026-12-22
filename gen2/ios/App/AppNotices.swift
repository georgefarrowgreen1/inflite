import CryptoKit
import Foundation
import UIKit
import UserNotifications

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
  func clear() { UNUserNotificationCenter.current().removeAllDeliveredNotifications() }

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
    guard response.actionIdentifier == UNNotificationDefaultActionIdentifier else { return }
    // (one that couldn’t be opened says nowhere to go, so InFlite opens as it was left)
    guard let to = response.notification.request.content.userInfo["url"] as? String, let path = AppLink.path(to) else { return }
    Web.shared.open(AppLink.url(path))
  }
}
