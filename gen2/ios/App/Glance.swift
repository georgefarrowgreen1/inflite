import WidgetKit

/// Where InFlite can tell this iPhone’s widgets that the day has changed (`push.glance`), from iOS 26.
///
/// The widgets give it as iOS says it (Widgets/LakePush.swift), but iOS may say it before there’s a pass to give it with, and says nothing when a new pass takes the
/// place of the old. So it’s given from here too: asked at every opening, as the app comes to the front, and whenever a pass is kept. `GlanceGiven` knows what InFlite has.
@MainActor enum Glance {
  private static var isAsking = false, isWanted = false

  static func settle() {
    guard #available(iOS 26.0, *) else { return }
    isWanted = true
    guard !isAsking else { return }
    isAsking = true
    Task {
      // (once more if the pass changed meanwhile)
      while isWanted {
        isWanted = false
        // (nil with no widget that can be told, or while iOS hasn’t yet settled where. The widgets themselves say when the last of them goes, and what couldn’t be sent then goes now)
        if let info = await WidgetCenter.shared.currentPushInfo { await GlanceGiven.give(info.token) } else { await GlanceGiven.end(onlyOwed: true) }
      }
      isAsking = false
    }
  }
}
