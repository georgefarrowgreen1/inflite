import Foundation

/// What can be done about a notification from the notification itself, by what it’s about. The extension that opens it says which,
/// from the words that were locked to this iPhone, so Apple never hears; the app has the buttons and does what’s pressed.
enum NoticeKind: Equatable {
  /// a to-do that’s due: the thing itself
  case todo(String)
  /// something said in a chat
  case chat(String)
  /// somebody who asks to chat: whose account
  case meet(String)
  /// an official weather warning
  case warning

  enum Press: String, CaseIterable { case done, hour, tomorrow, reply, read, yes, no, see }

  /// iOS’s name for its set of buttons.
  var category: String {
    switch self {
    case .todo: return "todo"
    case .chat: return "chat"
    case .meet: return "meet"
    case .warning: return "warning"
    }
  }

  /// The set it has on this iPhone. Done and Tomorrow go to InFlite with the widgets’ pass, so somebody without one (a guest, or whoever has
  /// ended it) is offered only what the phone can do by itself. The rest are done by the page, which needs none.
  func category(hasPass: Bool) -> String {
    if case .todo = self, !hasPass { return Self.passless }
    return category
  }
  static let passless = "todo-open"

  /// From the `url` and `tag` each notice has, as the services write them: services/core/src/views/alerts.ts, services/chat/src/tell.ts and
  /// services/core/src/weather/notices.ts. Nil for the rest, which only open.
  static func of(url: String?, tag: String?) -> NoticeKind? {
    let url = url ?? "", tag = tag ?? ""
    if let item = part(tag, "(itm_[A-Za-z0-9_-]{1,80}):due") { return .todo(item) }
    if let who = part(tag, "ask ([A-Za-z0-9_-]{1,70})") { return .meet(who) }
    if tag.hasPrefix("warn:") { return .warning }
    // (one that didn’t go is opened to be sent again)
    if !tag.hasPrefix("later "), let chat = part(url, "/people/(?:chat|group)/([A-Za-z0-9_%.-]{1,200})(?:\\?.*)?") { return .chat(chat.removingPercentEncoding ?? chat) }
    return nil
  }

  /// The chat with its box ready. Only the page can lock what’s said there, so nothing’s ever sent from the notification itself.
  static func writing(_ url: String) -> String { String(url.prefix { $0 != "?" && $0 != "#" }) + "?write=1" }

  private static func part(_ s: String, _ shape: String) -> String? {
    guard let of = try? NSRegularExpression(pattern: "\\A\(shape)\\z"), let m = of.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)), let r = Range(m.range(at: 1), in: s) else { return nil }
    return String(s[r])
  }
}
