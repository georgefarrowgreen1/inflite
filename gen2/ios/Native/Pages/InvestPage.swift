import SwiftUI

/// An investment or a company: it begins with its own name, figure and line in place of a title. Read off the web’s own, it’s laid out as any other page is.
struct InvestPage: View {
  private let paper: Paper
  private let isOwn: Bool

  init(_ paper: Paper) {
    self.paper = paper
    isOwn = paper.parts.contains { if case .invest(.stock) = $0.what { return true } else { return false } }
  }

  var body: some View {
    if isOwn { InvestScroll(paper: paper) { PaperParts(paper: paper, parts: paper.parts) }.environment(\.arrows, true) } else { PaperPage(paper) }
  }
}

/// A plain page with no title over it, as what’s at its head says it. Its name still goes up into the bar as they read down.
private struct InvestScroll<Inside: View>: View {
  let paper: Paper
  @ViewBuilder let inside: Inside
  @State private var offset: Double = 0
  /// Where they last turned round, for the menu to draw in and come back by.
  @State private var turned: Double = 0
  @State private var position = ScrollPosition(edge: .top)
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ScrollView {
      VStack(spacing: Room.between) { inside }
        .padding(.horizontal, Room.side)
        .padding(.top, 6)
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
    .environment(\.paperLook, paper.look)
    .onChange(of: shows, initial: true) { _, _ in tell() }
    .onChange(of: stage.toTop) { _, _ in
      if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .top) } }
    }
  }

  private func tell() {
    guard shows else { return }
    stage.isAtTop = offset < 6
    let step = (min(1, max(0, offset / 72)) * 10).rounded() / 10
    if stage.veil != step { stage.veil = step }
    if stage.sheetUp != (step > 0.55) { stage.sheetUp = step > 0.55 }
  }
}
