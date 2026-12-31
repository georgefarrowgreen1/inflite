import Observation
import SwiftUI

/// Where they are among Fitness’s seven, for the pages, the bar and whatever’s on a picture. It’s kept above the pages, so it outlives any that’s taken away. Only what
/// draws by one of these is drawn again as it changes: `slid` and `held` go with a finger, so nothing large reads them.
@MainActor @Observable final class FitsHand {
  /// The page that’s open, 0 to 6.
  var place = 0
  /// Swiped to a side, this far.
  var slid: Double = 0
  /// A finger’s along the bar, there: 0 to 6, and anywhere between two.
  var held: Double?
  /// The room there is for a page.
  var wide: Double = 390
  var tall: Double = 700
  /// Where the bar ends and the menu begins, in the screen’s own points. Glass that isn’t clear of both isn’t drawn as glass (`.lens`).
  var barFoot: Double = 0
  var menuTop: Double = .infinity
  /// Nothing’s being slid and nothing’s on its way. (Said, and not worked out from `slid`, which changes at every step of a finger)
  private(set) var isStill = true
  /// The pages whose pictures have drawn themselves in, or never will.
  var drew: Set<FitsId> = []
  /// What’s slid along by itself, on the screen: a side swipe that begins on one is its own (`.fitsKeeps`).
  @ObservationIgnored var keeps: [String: CGRect] = [:]

  var open: FitsId { FitsId.at(place) }

  /// A finger, or the bar, begins to move the pages. All the others are whole from here on, so that nothing’s blank as it’s swiped in.
  func begins() {
    if isStill { isStill = false }
    if drew.count < FitsId.allCases.count { drew = Set(FitsId.allCases) }
  }
  /// They’ve come to rest.
  func rests() {
    if !isStill { isStill = true }
  }
  /// Whether a swipe that begins there is some picture’s own.
  func isKept(_ at: CGPoint) -> Bool { keeps.values.contains { $0.contains(at) } }

  /// `-IFHold 1`: each picture as it is with a finger on it, for its own picture. A Debug build only.
  static var isHeldForItsPicture: Bool {
    #if DEBUG
      UserDefaults.standard.bool(forKey: "IFHold")
    #else
      false
    #endif
  }
}

extension View {
  /// This is slid along by itself, so a side swipe that begins on it never turns the page. `id`: its own, among everything on the seven.
  func fitsKeeps(_ id: String) -> some View { modifier(FitsKeeps(id: id)) }
  /// A picture on that page, which may draw itself in, once: what’s inside reads `fitsDrawn`, which goes from false to true with its movement. Only the page Fitness opens on
  /// does. Any other’s whole at once, and so is this one with Reduce Motion, in Low Power Mode, or when it comes back.
  func fitsDraws(_ id: FitsId) -> some View { modifier(FitsDraws(id: id)) }
}

private struct FitsKeeps: ViewModifier {
  let id: String
  @Environment(FitsHand.self) private var hand: FitsHand?

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { hand?.keeps[id] = $0 }
      .onDisappear { hand?.keeps[id] = nil }
  }
}

private struct FitsDraws: ViewModifier {
  let id: FitsId
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  private var isWhole: Bool {
    guard let hand, hand.open == id, !still, !ProcessInfo.processInfo.isLowPowerModeEnabled else { return true }
    return hand.drew.contains(id)
  }

  func body(content: Content) -> some View {
    content
      .environment(\.fitsDrawn, isWhole)
      // (one that was made ready while something else showed waits until it’s seen)
      .onChange(of: shows, initial: true) { _, now in
        guard now, let hand, hand.open == id, !hand.drew.contains(id) else { return }
        withAnimation(isWhole ? nil : .easeOut(duration: 0.45)) { _ = hand.drew.insert(id) }
      }
  }
}
