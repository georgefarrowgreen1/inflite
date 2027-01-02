import Observation
import SwiftUI

/// Where they are among pages that stand side by side, Fitness’s seven or Library’s, for the pages, the bar and whatever’s on a picture. It’s kept above the pages, so it outlives any that’s taken away. Only what
/// draws by one of these is drawn again as it changes: `slid` and `held` go with a finger, so nothing large reads them.
@MainActor @Observable final class FitsHand {
  /// The names of the pages, in the order they’re in: five to seven.
  private(set) var ids: [String]
  /// The page that’s open, 0 to the last.
  var place = 0
  /// Swiped to a side, this far.
  var slid: Double = 0
  /// A finger’s along the bar, there: 0 to the last, and anywhere between two.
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
  var drew: Set<String> = []
  /// What’s slid along by itself, on the screen: a side swipe that begins on one is its own (`.fitsKeeps`).
  @ObservationIgnored var keeps = FitsKept()
  /// Two fingers are on a picture that turns over under them: the page holds still until they’re gone.
  var isPinched = false
  /// How far down the open one’s been read, for a pull that only begins at its top. (Not watched: it changes at every step of a scroll)
  @ObservationIgnored var read: Double = 0

  init(_ ids: [String] = FitsId.allCases.map(\.rawValue)) { self.ids = ids }

  var count: Int { ids.count }
  var open: String { ids.indices.contains(place) ? ids[place] : ids.first ?? "" }
  /// How far along the bar they are: under a finger that’s on it, or wherever the pages are on their way to.
  var along: Double { held ?? min(Double(count - 1), max(0, Double(place) - slid / max(1, wide))) }

  /// There’s one more of them or one fewer (mail, once they’re not a guest any more). Whoever has the hand says where they are among these.
  func takes(_ ids: [String]) { self.ids = ids }

  /// A finger, or the bar, begins to move the pages. All the others are whole from here on, so that nothing’s blank as it’s swiped in.
  func begins() {
    if isStill { isStill = false }
    if isPinched { isPinched = false }
    if drew.count < count { drew = Set(ids) }
  }
  /// They’ve come to rest.
  func rests() {
    if !isStill { isStill = true }
  }
  /// Whether a swipe that begins there is some picture’s own.
  func isKept(_ at: CGPoint) -> Bool { keeps.has(at) }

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
  /// This is slid along by itself, so a side swipe that begins on it never turns the page. `id`: what it is, for whoever reads this; its place is its own whatever it’s called.
  func fitsKeeps(_ id: String) -> some View { modifier(FitsKeeps()) }
  /// A picture on that page, which may draw itself in, once: what’s inside reads `fitsDrawn`, which goes from false to true with its movement. Only the page it opens on
  /// does. Any other’s whole at once, and so is this one with Reduce Motion, in Low Power Mode, or when it comes back.
  func fitsDraws(_ id: FitsId) -> some View { modifier(FitsDraws(id: id.rawValue)) }
  /// The same, on one of Library’s. (By another name: both have an `.all`)
  func shelfDraws(_ id: ShelfId) -> some View { modifier(FitsDraws(id: id.rawValue)) }
}

/// The page under two fingers holds still: one of them going down as they’re drawn apart would scroll it as well. (By itself, so that the page isn’t made again for it)
struct FitsHolds: ViewModifier {
  let hand: FitsHand
  func body(content: Content) -> some View { content.scrollDisabled(hand.isPinched) }
}

private struct FitsKeeps: ViewModifier {
  @State private var its = UUID()
  @Environment(FitsHand.self) private var hand: FitsHand?

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { hand?.keeps.put($0, by: its) }
      .onDisappear { hand?.keeps.goes(its) }
  }
}

private struct FitsDraws: ViewModifier {
  let id: String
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
