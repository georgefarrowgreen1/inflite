import SwiftUI

/// A page over the valley whose first screen has something at its head and something at its foot, with the rest under that.
struct TopScroll<Head: View, Foot: View, Rest: View>: View {
  private let paper: Paper
  private let head: Head
  private let foot: Foot
  private let rest: Rest

  init(paper: Paper, @ViewBuilder head: () -> Head, @ViewBuilder foot: () -> Foot, @ViewBuilder rest: () -> Rest) {
    self.paper = paper
    self.head = head()
    self.foot = foot()
    self.rest = rest()
  }

  @State private var position = ScrollPosition(edge: .top)
  @State private var offset: Double = 0
  @State private var turned: Double = 0
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { room in
      ScrollView {
        VStack(spacing: Room.between) {
          VStack(spacing: Room.between) {
            head
            Spacer(minLength: 20)
            foot
          }
          .frame(minHeight: room.size.height)
          rest
        }
        .padding(.horizontal, Room.side)
        .padding(.bottom, 12)
        .frame(maxWidth: Room.widest)
        .frame(maxWidth: .infinity)
      }
      .scrollIndicators(.hidden)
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
    .environment(\.paperLook, paper.look)
    .onChange(of: shows, initial: true) { _, _ in tell() }
    #if DEBUG
      .task {
        // (`-IFDown 700`: that far down, for its picture)
        let down = UserDefaults.standard.double(forKey: "IFDown")
        guard down > 0 else { return }
        try? await Task.sleep(nanoseconds: 1_500_000_000)
        position.scrollTo(y: CGFloat(down))
      }
    #endif
    .onChange(of: stage.toTop) { _, _ in
      if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .top) } }
    }
  }

  private func tell() {
    guard shows else { return }
    let step = (min(1, max(0, offset / 260)) * 10).rounded() / 10
    if stage.veil != step { stage.veil = step }
    if stage.sheetUp != (step > 0.55) { stage.sheetUp = step > 0.55 }
  }
}
