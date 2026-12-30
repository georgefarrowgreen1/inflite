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

  /// The last thing pressed about something is what they meant.
  static func keep(_ act: NoticeAct, shelf: Shelf = Shelf(), vault: Vault = Keychain()) {
    guard let account = vault.pass?.account else { return }
    let had = all(shelf: shelf, vault: vault).acts.filter { $0.of != act.of }
    shelf.keep(Array((had + [act]).suffix(20)), as: name, account: account, vault: vault)
  }

  static func all(shelf: Shelf = Shelf(), vault: Vault = Keychain()) -> (account: String?, acts: [NoticeAct]) {
    guard let kept = shelf.read(name, as: [NoticeAct].self), kept.account == vault.pass?.account else { return (vault.pass?.account, []) }
    return (kept.account, kept.value)
  }

  static func done(_ ids: [UUID], shelf: Shelf = Shelf(), vault: Vault = Keychain()) {
    let (account, acts) = all(shelf: shelf, vault: vault), left = acts.filter { !ids.contains($0.id) }
    if let account, left.count < acts.count { shelf.keep(left, as: name, account: account, vault: vault) }
  }
}
