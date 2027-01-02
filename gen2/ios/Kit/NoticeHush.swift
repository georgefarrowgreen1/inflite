import Foundation

/// What a notification says instead, while what it’s about is locked on this iPhone: that there’s something, and nothing of what, or who from.
struct NoticeHush {
  let on: Set<LockArea>

  struct Said: Equatable {
    var title = "InFlite"
    let body: String
    /// Which they’re put together under, in place of the chat or the letter it was.
    let thread: String
  }

  /// Nil: it’s left as it is. `kind`: what the service calls its sort (services/live/src/push.ts, `pack`), and it’s the only thing that can tell a letter’s
  /// answer, which opens at the plan it’s about, from a plan. Any other sort that’s said is left alone: one about somebody getting into their account must always be read.
  func said(url: String?, tag: String?, chat: String?, kind: String?) -> Said? {
    guard !on.isEmpty else { return nil }
    var about = url.map(LockArea.of(path:)) ?? []
    if chat != nil { about.insert(.chats) }
    if case .meet? = NoticeKind.of(url: url, tag: tag) { about.insert(.chats) }
    switch kind {
    case "mail": about.insert(.mail)
    case "chat": about.insert(.chats)
    case "money": about.insert(.money)
    default: break
    }
    if let area = about.intersection(on).sorted().first { return Self.of(area) }
    // (the day’s summary names the bills that are due)
    if kind == "morning", on.contains(.money) { return Said(body: "Your day is ready", thread: "morning") }
    if kind == nil { return Said(body: "There’s something new", thread: "locked") }
    return nil
  }

  private static func of(_ area: LockArea) -> Said { Said(body: "There’s something new in \(area.name)", thread: area.rawValue) }
}
