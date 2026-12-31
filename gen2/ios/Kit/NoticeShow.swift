import Foundation

/// What a chat’s notices say of who they’re from, on this iPhone, as somebody has chosen in Settings. What was said is never in one.
///
/// The page says which each time it opens, and whenever it changes, and the extension that opens each notice asks. It’s kept beside the keys that
/// open them, so it lasts just as long: past the widgets’ pass, until whoever chose it has signed out.
enum NoticeShow: String, Codable, CaseIterable {
  /// “Priya”
  case names
  /// “You have a new message”
  case neither = "none"

  /// Whether the notices heed it, which is what the page is told as `can.shows`.
  static let can = true

  static func keep(_ show: NoticeShow, _ vault: Vault = Keychain()) { vault.write(.show, Data(show.rawValue.utf8)) }
  /// Names, until they’ve said otherwise.
  static func now(_ vault: Vault = Keychain()) -> NoticeShow { vault.read(.show).flatMap { NoticeShow(rawValue: String(decoding: $0, as: UTF8.self)) } ?? .names }

  /// What the notice says, with no name in it if that’s what they chose, in the same words as the web’s: `nameless` in app/src/sw-chat.ts. `isMessage`:
  /// it’s for something that was said, and not a mark, an answer or somebody new. What isn’t a chat’s says what it said.
  func said(_ title: String, _ body: String, about kind: NoticeKind?, isMessage: Bool) -> (title: String, body: String) {
    guard self == .neither else { return (title, body) }
    if case .meet? = kind { return ("InFlite", "Someone wants to chat") }
    if isMessage { return ("InFlite", Self.counted(body).map { "You have \($0) new messages" } ?? "You have a new message") }
    if case .chat? = kind { return ("InFlite", "There’s something new in your chats") }
    return (title, body)
  }

  /// How many it’s about, when there are several: “Sent you 3 messages”.
  private static func counted(_ body: String) -> Int? {
    guard let its = body.range(of: "[0-9]{1,6} (?:new )?messages\\z", options: .regularExpression), let n = Int(body[its].prefix { $0 != " " }), n > 1 else { return nil }
    return n
  }
}
