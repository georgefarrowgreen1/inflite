// How a widget hears that the day has changed, from iOS 26. InFlite has Apple say only that, and iOS makes the widgets again, which ask for the day as they
// always do. iOS decides how often, so they’re still made again on the half hour as well; and before iOS 26 that’s all there is.
import SwiftUI
import WidgetKit

extension WidgetConfiguration {
  /// For those made of the day: Today and To-dos. The weather comes on the hour, and the week’s training from the page.
  @MainActor func hearsOfChanges() -> some WidgetConfiguration {
    if #available(iOS 26.0, *) { return pushHandler(LakePush.self) }
    return self
  }
}

/// iOS says where Apple takes word for these widgets: the first time, whenever that changes, and as one is added or taken away.
@available(iOS 26.0, *)
struct LakePush: WidgetPushHandler {
  func pushTokenDidChange(_ pushInfo: WidgetPushInfo, widgets: [WidgetInfo]) {
    let address = pushInfo.token, isWanted = !widgets.isEmpty, done = DispatchSemaphore(value: 0)
    // (iOS may stop the widgets as soon as this returns, so it’s asked to wait. With no pass, or no connection, the app gives it when it’s next opened)
    ProcessInfo.processInfo.performExpiringActivity(withReason: "Where these widgets are told of changes") { isOver in
      guard !isOver else {
        done.signal()
        return
      }
      Task {
        if isWanted { await GlanceGiven.give(address) } else { await GlanceGiven.end() }
        done.signal()
      }
      _ = done.wait(timeout: .now() + 20)
    }
  }
}
