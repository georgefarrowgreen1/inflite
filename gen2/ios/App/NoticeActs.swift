import Foundation

/// Something pressed on a notification that only the page can do, as it’s signed in and has the keys to chat, and the app has neither.
struct NoticeAct: Codable, Equatable {
  enum What: String, Codable { case read, yes, no }
  let id: UUID
  let what: What
  /// the chat, or who asked
  let of: String
  /// when the notification came: only what had been said by then has been read
  let at: Date

  init(is what: What, of: String, at: Date, id: UUID = UUID()) {
    self.id = id
    self.what = what
    self.of = of
    self.at = at
  }
}

/// They wait here for the page, like what’s shared does, and go when whoever’s signed in does.
enum NoticeActs {
  static let name = "notice-acts"

  /// Whose they are. The page does them signed in as it is, so there needn’t be a pass (a guest has none, and anyone may end it): then they’re
  /// for whoever the notifications are.
  private static func whose(_ vault: Vault, _ notes: UserDefaults) -> String? {
    vault.pass?.account ?? (vault.noticeKeys != nil ? Here.lastSeen(notes) : nil)
  }

  /// The last thing pressed about something is what they meant. False when it couldn’t be kept.
  @discardableResult
  static func keep(_ act: NoticeAct, shelf: Shelf = Shelf(), vault: Vault = Keychain(), notes: UserDefaults = .standard) -> Bool {
    guard let account = whose(vault, notes) else { return false }
    let had = all(shelf: shelf, vault: vault, notes: notes).acts.filter { $0.of != act.of }
    shelf.keep(Array((had + [act]).suffix(20)), as: name, account: account) { whose(vault, notes) }
    return all(shelf: shelf, vault: vault, notes: notes).acts.contains { $0.id == act.id }
  }

  static func all(shelf: Shelf = Shelf(), vault: Vault = Keychain(), notes: UserDefaults = .standard) -> (account: String?, acts: [NoticeAct]) {
    let account = whose(vault, notes)
    guard let kept = shelf.read(name, as: [NoticeAct].self), kept.account == account else { return (account, []) }
    return (kept.account, kept.value)
  }

  static func done(_ ids: [UUID], shelf: Shelf = Shelf(), vault: Vault = Keychain(), notes: UserDefaults = .standard) {
    let (account, acts) = all(shelf: shelf, vault: vault, notes: notes), left = acts.filter { !ids.contains($0.id) }
    if let account, left.count < acts.count { shelf.keep(left, as: name, account: account) { whose(vault, notes) } }
  }
}
