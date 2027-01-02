// A ride on the lock screen: what it’s about, and its buttons. In the app and in the widgets both, as iOS draws it with one
// and does what’s pressed in the other.
import ActivityKit
import AppIntents

struct RideLock: ActivityAttributes {
  typealias ContentState = RideShown
  let ride: String
  let sport: String
  let signs: RideSigns
  /// Indoors, the session as blocks, forty at most. They’re here and not in what it’s told as it goes, since they never change
  var bits: [InsideBit]? = nil
  var isInside: Bool? = nil
}

enum RideHands {
  /// Set by the app as it starts. iOS runs a button of a Live Activity in the app, waking it if it has to.
  @MainActor static var press: ((_ ride: String, _ what: String) async -> Void)?
}

struct RideButton: LiveActivityIntent {
  static let title: LocalizedStringResource = "Pause, carry on or finish"
  static let isDiscoverable = false

  @Parameter(title: "Ride") var ride: String
  @Parameter(title: "What") var what: String

  init() {}
  init(_ ride: String, _ what: String) {
    self.ride = ride
    self.what = what
  }

  func perform() async throws -> some IntentResult {
    await RideHands.press?(ride, what)
    return .result()
  }
}
