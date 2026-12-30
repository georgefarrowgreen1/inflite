// The circle beside a to-do. iOS shows it pressed at once, and the answer puts it right.
import AppIntents
import SwiftUI
import WidgetKit

struct TickIntent: AppIntent {
  static let title: LocalizedStringResource = "Tick a to-do"
  static let isDiscoverable = false
  /// Not by somebody passing a locked phone.
  static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  @Parameter(title: "To-do") var item: String
  @Parameter(title: "Version") var version: Int
  @Parameter(title: "Done") var done: Bool

  init() {}
  init(_ tick: Ticking, done: Bool) {
    item = tick.item
    version = tick.version
    self.done = done
  }

  func perform() async throws -> some IntentResult {
    await Ticks.set(Ticking(item: item, version: version), done: done)
    // (the day has it too, and its next answer is half an hour off)
    WidgetCenter.shared.reloadAllTimelines()
    return .result()
  }
}
