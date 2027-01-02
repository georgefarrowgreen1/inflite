import Foundation
import WidgetKit

/// Signing this iPhone in and out. What’s held is always one account’s.
enum Here {
  /// Posted in this process after any of these. The app and its extensions don’t hear each other.
  static let changed = Notification.Name("InFliteHereChanged")
  static let opened = "opened"

  /// The keychain outlives a deleted app, so what an earlier install left is cleared before anything reads it.
  /// Call this only while the phone is unlocked: before that, iOS can’t say whether the app has been opened.
  static func firstOpening(vault: Vault = Keychain()) { firstOpening(vault: vault, notes: .standard) }

  static func firstOpening(vault: Vault, notes: UserDefaults) {
    guard !notes.bool(forKey: opened) else { return }
    VaultName.allCases.forEach(vault.remove)
    notes.set(true, forKey: opened)
    tell()
  }

  static func signIn(_ pass: Pass, vault: Vault = Keychain(), shelf: Shelf = Shelf()) {
    // (another account’s things go first)
    let theirs = [vault.pass?.account, vault.healthKey?.account].compactMap { $0 }
    if theirs.contains(where: { $0 != pass.account }) { forget(vault, shelf) }
    vault.keep(pass)
    tell()
  }

  static func signOut(vault: Vault = Keychain(), shelf: Shelf = Shelf()) {
    forget(vault, shelf)
    tell()
  }

  /// The pass has ended or run out, by itself or with this phone’s sign-in. Widgets, sharing and Health can’t go on without
  /// it. Notifications can, and only the page knows whether anyone’s still signed in, so their keys stay until it says.
  static func passEnded(vault: Vault = Keychain(), shelf: Shelf = Shelf()) {
    vault.remove(.pass)
    vault.remove(.health)
    shelf.clear()
    tell()
  }

  /// The page says who’s signed in there, or that nobody is. What’s held is theirs, or goes.
  static func match(_ account: String?, vault: Vault = Keychain(), shelf: Shelf = Shelf(), notes: UserDefaults = .standard) {
    // (the keys for notifications don’t say whose they are: they’re for whoever was there last)
    let keys = vault.noticeKeys != nil, last = keys ? notes.string(forKey: seen) : nil
    // (somebody may have a lock and nothing else: a guest, with no pass. It goes with them too)
    var locks: String?
    if case .set(let set) = LockKept.now(vault) { locks = set.account }
    let theirs = [vault.pass?.account, vault.healthKey?.account, last, locks].compactMap { $0 }
    if keys || !theirs.isEmpty, account == nil || theirs.contains(where: { $0 != account }) { signOut(vault: vault, shelf: shelf) }
    notes.set(account, forKey: seen)
  }
  private static let seen = "account.seen"
  /// Whoever the page last said is here. Only the app can ask, and it’s nobody’s once the keys for notifications have gone.
  static func lastSeen(_ notes: UserDefaults = .standard) -> String? { notes.string(forKey: seen) }

  private static func forget(_ vault: Vault, _ shelf: Shelf) {
    VaultName.allCases.forEach(vault.remove)
    shelf.clear()
  }

  private static func tell() {
    // (tests have no app, and so no widgets)
    if Bundle.main.bundlePath.hasSuffix(".app") || Bundle.main.bundlePath.hasSuffix(".appex") { WidgetCenter.shared.reloadAllTimelines() }
    NotificationCenter.default.post(name: changed, object: nil)
  }
}
