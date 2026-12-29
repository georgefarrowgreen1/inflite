import SwiftUI

/// The usual way to lay a page out: its title, then its parts, one after the other.
struct PaperPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PageScroll(paper) { PaperParts(paper: paper, parts: paper.parts) }
  }
}

/// Parts in order, and a way to all of it where this app can’t draw some of them.
struct PaperParts: View {
  let paper: Paper
  let parts: [Part]

  var body: some View {
    ForEach(parts) { part in PartView(part) }
    if paper.hasMore { SeeAll() }
    if paper.waiting == true { ProgressView().frame(maxWidth: .infinity, minHeight: 60).accessibilityLabel("Opening") }
  }
}

/// The web page itself, for what this app hasn’t got.
struct SeeAll: View {
  @EnvironmentObject private var native: Native
  @EnvironmentObject private var stage: Stage

  var body: some View {
    Button { stage.whole = native.path } label: {
      Chip(label: "See all of it", isOn: false, isWide: true)
    }
    .buttonStyle(Pressing())
  }
}

/// The title of a page, and what’s said under it. It’s always over the lake, so it’s always white.
struct PaperHead: View {
  let title: String
  var says: String?
  @Environment(\.headRoom) private var corner

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(title)
        .font(.largeTitle.weight(.bold))
        .tracking(-0.7)
        .lineSpacing(-2)
        .accessibilityAddTraits(.isHeader)
      if let says, !says.isEmpty {
        Text(says).font(.body).opacity(0.95)
      }
    }
    .foregroundStyle(Color.white)
    .shadow(color: Color(red: 0.04, green: 0.05, blue: 0.13).opacity(0.5), radius: 10, y: 1)
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.leading, 4)
    .padding(.trailing, max(4, corner))
  }
}

/// A page that scrolls: over the whole lake, or over its frost with the title on the lake above that.
struct PageScroll<Inside: View>: View {
  private let paper: Paper
  private let title: String
  private let says: String?
  private let low: Bool
  private let inside: Inside
  @State private var head: CGFloat = 0
  @State private var offset: Double = 0
  /// Where they last turned round, for the menu to draw in and come back by.
  @State private var turned: Double = 0
  @State private var position = ScrollPosition(edge: .top)
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows
  @Environment(\.skyRoom) private var sky
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.verticalSizeClass) private var tall

  init(_ paper: Paper, title: String? = nil, says: String? = nil, low: Bool = false, @ViewBuilder inside: () -> Inside) {
    self.paper = paper
    self.title = title ?? paper.title
    self.says = says ?? paper.says
    self.low = low
    self.inside = inside()
  }

  var body: some View {
    GeometryReader { room in
      ScrollView {
        laid(room.size)
          .frame(maxWidth: Room.widest)
          .frame(maxWidth: .infinity)
      }
      .scrollIndicators(.hidden)
      .scrollDismissesKeyboard(.interactively)
      .defaultScrollAnchor(low ? .bottom : .top, for: .initialOffset)
      .defaultScrollAnchor(low ? .bottom : .top, for: .sizeChanges)
      .scrollPosition($position)
      .onScrollGeometryChange(for: Double.self) { scroll in
        // (in steps, as the window’s told of each; a bounce at either end isn’t scrolling)
        let end = max(0, scroll.contentSize.height + scroll.contentInsets.top + scroll.contentInsets.bottom - scroll.containerSize.height)
        return (min(end, max(0, Double(scroll.contentOffset.y + scroll.contentInsets.top))) / 12).rounded() * 12
      } action: { _, now in
        offset = now
        tell()
        if shows, !low { turned = stage.reads(to: now, since: turned) }
      }
    }
    .environment(\.paperLook, paper.look)
    .onChange(of: shows, initial: true) { _, _ in tell() }
    .onChange(of: head) { _, _ in tell() }
    .onChange(of: stage.toTop) { _, _ in
      if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: low ? .bottom : .top) } }
    }
  }

  @ViewBuilder private func laid(_ room: CGSize) -> some View {
    switch paper.look {
    case .full:
      VStack(spacing: Room.between) {
        PaperHead(title: title, says: says).padding(.top, 14)
        Spacer(minLength: gap(room))
        inside
      }
      .padding(.horizontal, Room.side)
      .padding(.bottom, 4)
      .frame(minHeight: room.height)
    case .strip, .plain:
      VStack(spacing: Room.between) {
        PaperHead(title: title, says: says)
          .padding(.top, 10)
          .padding(.bottom, paper.look == .strip ? 22 : 10)
          .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { head = $0 }
        inside
      }
      .padding(.horizontal, Room.side)
      .padding(.bottom, 12)
      .frame(minHeight: room.height, alignment: .top)
    }
  }

  /// Some valley’s always seen between the title and what’s under it, unless the words need the room.
  private func gap(_ room: CGSize) -> CGFloat { type.isAccessibilitySize || tall == .compact ? 20 : room.height * sky }

  private func tell() {
    guard shows else { return }
    let veil: Double = low ? 0 : min(1, max(0, offset / (paper.look == .full ? 260 : 130)))
    let step = (veil * 10).rounded() / 10
    if stage.veil != step { stage.veil = step }
    let up = !low && step > 0.55
    if stage.sheetUp != up { stage.sheetUp = up }
  }
}
