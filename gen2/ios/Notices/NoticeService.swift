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
    out.title = notice.title
    out.body = notice.body ?? ""
    if let tag = notice.tag { out.threadIdentifier = tag }
    // The app checks this is one of InFlite's own pages before it goes there.
    var info = content.userInfo
    info["box"] = nil
    if let url = notice.url { info["url"] = url }
    if let tag = notice.tag { info["tag"] = tag }
    // (which buttons it has is worked out here, as Apple isn’t told what it’s about)
    if let kind = NoticeKind.of(url: notice.url, tag: notice.tag) { out.categoryIdentifier = kind.category(hasPass: Keychain().pass != nil) }
    out.userInfo = info
    return out
  }
}
