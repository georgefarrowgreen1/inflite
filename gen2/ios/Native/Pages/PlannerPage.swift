import SwiftUI

/// Planning a route: the map is the page, and it’s moved freely. Where the page is read off the web’s own, it’s laid out as any other is.
struct PlannerPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    if let own = paper.planner {
      PlannerWhole(plan: own.plan, id: own.id, rest: paper.parts.filter { $0.id != own.id }, hasMore: paper.hasMore)
    } else {
      PaperPage(paper)
    }
  }
}

private struct PlannerWhole: View {
  let plan: PlannerBit
  let id: String
  let rest: [Part]
  let hasMore: Bool

  @State private var spot = WaySpot()
  @State private var isTall = false
  @State private var isFinding = false
  /// How much of the foot the panel has while it’s down, for the map to keep clear.
  @State private var low: CGFloat = 340
  @State private var eye = PlannerEye()
  /// What’s kept clear at the foot of the phone, whether or not the keyboard’s over it.
  @State private var foot: CGFloat = 34
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  /// The field goes between the corner’s two buttons, which the frame draws.
  private static let corner: CGFloat = 72
  /// Nothing else is as tall as the keyboard.
  private static func isKeys(_ bottom: CGFloat) -> Bool { bottom > 170 }

  var body: some View {
    GeometryReader { room in
      let edges = room.safeAreaInsets
      ZStack(alignment: .top) {
        PlannerMapView(ground: plan.map, line: plan.hills?.line, spot: spot, eye: eye, top: edges.top, foot: low + foot, id: id)
          .ignoresSafeArea()
        if isFinding { away }
        PlannerPanel(plan: plan, rest: rest, hasMore: hasMore, spot: spot, eye: eye, isTall: $isTall, low: $low, room: room.size.height - 96, foot: Self.isKeys(edges.bottom) && !isFinding ? 8 : foot)
          .frame(maxHeight: .infinity, alignment: .bottom)
          .ignoresSafeArea(isFinding ? .all : .container, edges: .bottom)
        PlannerFindView(find: plan.find, isIn: $isFinding)
          .padding(.horizontal, Self.corner)
          .offset(y: -PageTop.tall)
      }
      .onChange(of: edges.bottom, initial: true) { _, now in if !Self.isKeys(now) { foot = now } }
    }
    .onChange(of: shows, initial: true) { _, now in if now { settles() } }
    .onChange(of: plan.card) { _, now in if now != nil { lower() } }
    .onChange(of: plan.find.wants) { _, _ in lower() }
    .onChange(of: isFinding) { _, now in if now { lower() } }
    .onChange(of: plan.hills?.at) { _, now in
      guard let now else { return }
      spot.part = now.to
      lower()
    }
    .onChange(of: plan.hills?.line) { _, _ in spot.part = nil }
    .sensoryFeedback(.selection, trigger: plan.hills?.line)
    .sensoryFeedback(.selection, trigger: isTall)
    .modifier(PlannerSaid(plan: plan))
  }

  /// (the land’s moved with one finger, so the page isn’t pulled away by it, and the menu keeps out of the way)
  private func settles() {
    stage.isAtTop = false
    stage.tucked = true
  }
  private func lower() {
    guard isTall else { return }
    withAnimation(still ? .easeInOut(duration: 0.15) : Animation.page) { isTall = false }
  }
  /// A press anywhere else puts the keyboard away.
  private var away: some View {
    Color.black.opacity(0.12).ignoresSafeArea().contentShape(Rectangle()).onTapGesture { isFinding = false }.accessibilityHidden(true)
  }
}

/// What’s become of it, for somebody who can’t see the map change.
private struct PlannerSaid: ViewModifier {
  let plan: PlannerBit

  func body(content: Content) -> some View {
    content
      .onChange(of: plan.busy?.text) { _, now in if let now { say(now) } }
      .onChange(of: plan.stale == true ? "" : plan.figs.map(\.said).joined(separator: ", ")) { _, now in if !now.isEmpty { say(now) } }
      .onChange(of: plan.note?.text) { _, now in if let now { say(now) } }
  }
  private func say(_ words: String) { AccessibilityNotification.Announcement(words).post() }
}
