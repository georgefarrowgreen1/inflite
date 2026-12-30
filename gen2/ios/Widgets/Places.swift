// Opening the app at a place, from a control, the Action button or a widget’s own button. In the app and in the widgets both, as iOS
// draws it with one and does it in the other.
import AppIntents

enum PlaceHands {
  /// Set by the app as it starts.
  @MainActor static var open: ((_ path: String) -> Void)?
}

struct OpenPlace: AppIntent {
  static let title: LocalizedStringResource = "Open InFlite"
  static let isDiscoverable = false
  static let openAppWhenRun = true

  @Parameter(title: "Where") var path: String

  init() {}
  init(_ path: String) { self.path = path }

  @MainActor func perform() async throws -> some IntentResult {
    PlaceHands.open?(path)
    return .result()
  }
}
