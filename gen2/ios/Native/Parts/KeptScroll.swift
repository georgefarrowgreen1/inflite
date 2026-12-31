import SwiftUI

/// A page with something of its own up between the corner’s buttons: the field to look for things by, or a file’s name. It scrolls away under that, which stays.
struct KeptScroll<Top: View, Inside: View>: View {
  private let ground: Color?
  /// How many buttons are in the corner, for what’s at the top to keep clear of.
  private let corner: Int
  private let top: Top
  private let inside: Inside
  @State private var offset: Double = 0
  @State private var turned: Double = 0
  @State private var position = ScrollPosition(edge: .top)
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(ground: Color? = nil, corner: Int = 0, @ViewBuilder top: () -> Top, @ViewBuilder inside: () -> Inside) {
    self.ground = ground
    self.corner = corner
    self.top = top()
    self.inside = inside()
  }

  private var end: CGFloat { corner == 0 ? 16 : 16 + CGFloat(min(2, corner)) * 54 }

  var body: some View {
    GeometryReader { room in
      ZStack(alignment: .top) {
        if let ground { ground.ignoresSafeArea().accessibilityHidden(true) }
        page(room.size.height)
        SoftEdge(edge: .top, height: room.safeAreaInsets.top + 26)
          .offset(y: -room.safeAreaInsets.top)
          .opacity(offset > 6 ? 1 : 0)
          .animation(.easeOut(duration: 0.18), value: offset > 6)
        top
          .frame(maxWidth: .infinity)
          .frame(height: PageTop.tall)
          .padding(.leading, 70)
          .padding(.trailing, end)
          .dynamicTypeSize(...DynamicTypeSize.xxLarge)
          .offset(y: -PageTop.tall)
          .modifier(TryFind())
      }
    }
    .onChange(of: shows, initial: true) { _, _ in tell() }
    .onChange(of: stage.toTop) { _, _ in
      if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .top) } }
    }
  }

  private func page(_ tall: CGFloat) -> some View {
    ScrollView {
      VStack(spacing: Room.between) { inside }
        .frame(maxWidth: .infinity, minHeight: tall, alignment: .top)
    }
    .scrollIndicators(.hidden)
    .scrollDismissesKeyboard(.interactively)
    .scrollPosition($position)
    .onScrollGeometryChange(for: Double.self) { scroll in
      let end = max(0, scroll.contentSize.height + scroll.contentInsets.top + scroll.contentInsets.bottom - scroll.containerSize.height)
      return (min(end, max(0, Double(scroll.contentOffset.y + scroll.contentInsets.top))) / 12).rounded() * 12
    } action: { _, now in
      offset = now
      tell()
      if shows { turned = stage.reads(to: now, since: turned) }
    }
  }

  /// (its name’s here already, so the frame never puts one over it)
  private func tell() {
    guard shows else { return }
    stage.isAtTop = offset < 6
    if stage.veil != 0 { stage.veil = 0 }
    if stage.sheetUp { stage.sheetUp = false }
  }
}

enum TryNow { static let n = UserDefaults.standard.integer(forKey: "IFTry") }
private struct TryFind: ViewModifier {
  @ViewBuilder func body(content: Content) -> some View {
    switch TryNow.n {
    default: content.accessibilitySortPriority(-1)
    }
  }
}
struct TryNone: ViewModifier {
  @ViewBuilder func body(content: Content) -> some View { if TryNow.n == 5 { content.accessibilityElement(children: .ignore).accessibilityHidden(true) } else { content } }
}
