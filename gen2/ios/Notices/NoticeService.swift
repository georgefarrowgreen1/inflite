// iOS hands each notification here before it's shown. If it can be opened its own words are shown; if not, the general
// ones it came with stay.
import Foundation
import UserNotifications

final class NoticeService: UNNotificationServiceExtension {
  private var show: ((UNNotificationContent) -> Void)?
  private var best: UNNotificationContent?

  override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
    show = contentHandler
    best = request.content
    best = opened(request.content)
    finish()
  }

  /// Out of time: whatever there is.
  override func serviceExtensionTimeWillExpire() {
    finish()
  }

  private func finish() {
    guard let show, let best else { return }
    self.show = nil
    show(best)
  }

  private func opened(_ content: UNNotificationContent) -> UNNotificationContent {
    guard let text = content.userInfo["box"] as? String, let box = OpenNotice.bytes(text), let keys = Keychain().noticeKeys,
          let notice = try? OpenNotice.open(box, keys: keys), !notice.title.isEmpty,
          let out = content.mutableCopy() as? UNMutableNotificationContent else { return content }
    // (something that’s locked on this iPhone is only said to be there, whether or not it’s open just now: another process can’t know, and it may be somebody else who’s looking)
    if let hushed = NoticeHush(on: LockArea.isHere ? LockKept.now().on : []).said(url: notice.url, tag: notice.tag, chat: notice.chat, kind: notice.k) {
      out.title = hushed.title
      out.body = hushed.body
      out.threadIdentifier = hushed.thread
      // (no buttons, which would say who it’s from or what it is. Where it opens, and what it’s called, stay where iOS shows nobody)
      var info = content.userInfo
      info["box"] = nil
      if let url = notice.url { info["url"] = url }
      if let tag = notice.tag { info["tag"] = tag }
      if let k = notice.k { info["k"] = k }
      out.userInfo = info
      return out
    }
    let kind = NoticeKind.of(url: notice.url, tag: notice.tag)
    let said = NoticeShow.now().said(notice.title, notice.body ?? "", about: kind, isMessage: notice.chat != nil)
    out.title = said.title
    out.body = said.body
    if let tag = notice.tag { out.threadIdentifier = tag }
    // The app checks this is one of InFlite's own pages before it goes there.
    var info = content.userInfo
    info["box"] = nil
    if let url = notice.url { info["url"] = url }
    if let tag = notice.tag { info["tag"] = tag }
    let place = notice.place.flatMap { NoticeKind.way(to: $0) == nil ? nil : $0 }
    if let place { info["place"] = place }
    // (so that it’s known to be one that goes, if that’s locked later)
    if let k = notice.k { info["k"] = k }
    // (which buttons it has, and whether it can wait, are worked out here, as Apple isn’t told what it’s about)
    if let kind {
      out.categoryIdentifier = kind.category(hasPass: Keychain().pass != nil, hasPlace: place != nil)
      if kind.cantWait { out.interruptionLevel = .timeSensitive }
    }
    out.userInfo = info
    return out
  }
}
