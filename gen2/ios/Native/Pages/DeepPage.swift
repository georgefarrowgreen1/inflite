import SwiftUI

/// A page that’s about one picture: its name beside Back, the picture straight under, as wide as the phone, and what it means below. Everything on it is one of the parts in Parts/DeepMoreView.swift, or one that any page has.
///
/// Nobody builds another for each page: what’s on it is said by the web (app/src/native), and this lays it out.
struct DeepPage: View {
  private let paper: Paper
  @State private var hand = LensHand()

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    let foot = FootActs(paper.parts)
    DeepScroll(at: paper.at, look: paper.look) {
      VStack(alignment: .leading, spacing: 0) {
        let parts = foot.rest.filter { if case .other = $0.what { false } else { true } }
        ForEach(Array(parts.enumerated()), id: \.element.id) { n, part in
          one(part).padding(.top, n == 0 ? 6 : Self.gap(parts[n - 1], part))
        }
        if paper.hasMore { NewerLine().padding(.horizontal, FitsRoom.side).padding(.top, 24) }
        if paper.waiting == true { ProgressView().frame(maxWidth: .infinity, minHeight: 80).accessibilityLabel("Opening") }
      }
    }
    .safeAreaInset(edge: .bottom, spacing: 0) {
      if !foot.acts.isEmpty { FootBar(acts: foot.acts, trails: true).environment(\.paperLook, paper.look) }
    }
    .environment(hand)
    .environment(\.actsAreGlass, true)
    .environment(\.arrows, true)
    .environment(\.onLake, paper.isOnLake)
  }

  @ViewBuilder private func one(_ part: Part) -> some View {
    if case .deep(let its) = part.what { DeepMoreView(part: its, id: part.id) } else if case .near(.warn(let its)) = part.what { NearWarnView(part: its, name: paper.title) } else if case .near(let its) = part.what { NearMoreView(part: its, id: part.id) } else if part.id == "felt" || part.id.hasPrefix("felt:"), case .choose(let its) = part.what, its.items.count == FitsScale.felt.count {
      // (the scale a finger goes along, as Fitness’s own Ride page has it)
      FitsFelt(FitsRide.Felt(id: part.id, title: its.title ?? its.label, on: its.on, items: its.items.map { FitsRide.Felt.Item(id: $0.id, label: $0.label) }), named: true)
    } else { FitsUnder([part], ruled: true) }
  }
  /// Words are close to what they’re about, and rows to each other.
  private static func gap(_ before: Part, _ part: Part) -> CGFloat {
    if case .list(let its) = part.what {
      // (rows with no name over them go on from those before)
      if case .list = before.what { return its.title == nil ? 0 : 20 }
      return 18
    }
    if case .deep(.table) = part.what { return 10 }
    if case .deep(.days) = before.what { return 16 }
    if case .choose = before.what { return 16 }
    if case .acts = part.what { return 18 }
    return 22
  }
}

/// It scrolls under the clock and the corner’s buttons. The page’s title is beside Back from the start, so nothing’s said over it once more as it goes up.
struct DeepScroll<Inside: View>: View {
  private let at: String
  private let look: Paper.Look
  private let inside: Inside
  @State private var offset: Double = 0
  /// Where they last turned round, for the menu to draw in and come back by.
  @State private var turned: Double = 0
  @State private var position = ScrollPosition(edge: .top)
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(at: String, look: Paper.Look, @ViewBuilder inside: () -> Inside) {
    self.at = at
    self.look = look
    self.inside = inside()
  }

  var body: some View {
    ScrollView {
      inside
        .padding(.horizontal, Room.side)
        .padding(.bottom, 18)
        .frame(maxWidth: Room.widest)
        .frame(maxWidth: .infinity)
    }
    .scrollIndicators(.hidden)
    .scrollDismissesKeyboard(.interactively)
    .scrollPosition($position)
    .onScrollGeometryChange(for: Double.self) { scroll in
      // (in steps, as the window’s told of each; a bounce at either end isn’t scrolling)
      let end = max(0, scroll.contentSize.height + scroll.contentInsets.top + scroll.contentInsets.bottom - scroll.containerSize.height)
      return (min(end, max(0, Double(scroll.contentOffset.y + scroll.contentInsets.top))) / 12).rounded() * 12
    } action: { _, now in
      offset = now
      tell()
      if shows { turned = stage.reads(to: now, since: turned) }
    }
    .environment(\.paperLook, look)
    .onChange(of: shows, initial: true) { _, _ in tell() }
    .onChange(of: stage.toTop) { _, _ in
      if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .top) } }
    }
  }

  private func tell() {
    guard shows else { return }
    stage.isAtTop = offset < 6
    // (only as far as frosts what goes under the clock. Any more and the title’s said again in the middle)
    let veil = min(0.5, (offset / 72 * 10).rounded() / 10)
    if stage.veil != veil { stage.veil = veil }
    let up = offset > 30
    if stage.sheetUp != up { stage.sheetUp = up }
  }
}
