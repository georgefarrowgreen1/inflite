import SwiftUI

/// The usual way to lay a page out: its title, then its parts, one after the other, and its one main button at the foot where a thumb is.
struct PaperPage: View {
  private let paper: Paper
  @Environment(\.arrows) private var arrows

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    let foot = paper.look == .plain ? FootActs(paper.parts) : nil
    PageScroll(paper) { PaperParts(paper: paper, parts: foot?.rest ?? paper.parts) }
      .safeAreaInset(edge: .bottom, spacing: 0) {
        if let foot, !foot.acts.isEmpty { FootBar(acts: foot.acts).environment(\.paperLook, paper.look) }
      }
      // (settings all say which of them open)
      .environment(\.arrows, arrows || paper.at.hasPrefix("/settings"))
  }
}

/// Parts in order, and a word of it where this app can’t draw some of them.
struct PaperParts: View {
  let paper: Paper
  let parts: [Part]

  var body: some View {
    PartsLaid(parts: parts)
    if paper.hasMore { NewerLine() }
    if paper.waiting == true { ProgressView().frame(maxWidth: .infinity, minHeight: 60).accessibilityLabel("Opening") }
  }
}

/// Something here came with a newer app than this one. It’s said at the foot, quietly, as the rest of the page is all there.
struct NewerLine: View {
  var body: some View {
    Text("Update InFlite to see everything here")
      .font(.subheadline)
      .foregroundStyle(Ink.soft)
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, 4)
      .padding(.vertical, 8)
      .accessibilityIdentifier("newer")
  }
}

/// The title of a page, and what’s said under it. Over the lake it’s always white.
struct PaperHead: View {
  let title: String
  var says: String?
  @Environment(\.paperLook) private var look

  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(title)
        .font(.largeTitle.weight(.bold))
        .tracking(-0.7)
        .lineSpacing(-2)
        .foregroundStyle(look == .full ? AnyShapeStyle(Color.white) : AnyShapeStyle(Ink.main))
        .accessibilityAddTraits(.isHeader)
      if let says, !says.isEmpty {
        Text(says).font(.body).foregroundStyle(look == .full ? AnyShapeStyle(Color.white.opacity(0.92)) : AnyShapeStyle(Ink.soft))
      }
    }
    .shadow(color: Color(red: 0.04, green: 0.05, blue: 0.13).opacity(look == .full ? 0.5 : 0), radius: 10, y: 1)
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 4)
  }
}

/// A page that scrolls: over the lake, or on plain ground with its title at the top, which tucks itself up into the bar.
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
  @Environment(Stage.self) private var stage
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
          .padding(.top, 6)
          .padding(.bottom, 8)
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
    stage.isAtTop = !low && offset < 6
    let veil: Double = low ? 0 : min(1, max(0, offset / (paper.look == .full ? 260 : 72)))
    let step = (veil * 10).rounded() / 10
    if stage.veil != step { stage.veil = step }
    let up = !low && step > 0.55
    if stage.sheetUp != up { stage.sheetUp = up }
  }
}

/// A page that begins with a picture, a map or a colour as wide as the phone, up behind the clock. It’s let out as they pull and drifts as they scroll, and the
/// title is on the page under it. `hero` is given how tall it is just now.
struct HeroScroll<Hero: View, Inside: View>: View {
  private let paper: Paper
  private let tall: CGFloat
  private let isShort: Bool
  private let isMap: Bool
  private let hero: Hero
  private let inside: Inside
  @State private var offset: Double = 0
  @State private var turned: Double = 0
  @State private var position = ScrollPosition(edge: .top)
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  /// `tall` is how far down the screen it goes. `titled` false where the page says its own title, on the picture or somewhere else. `map` where it’s a map, which is pale by day.
  init(_ paper: Paper, tall: CGFloat = 392, titled: Bool = true, map: Bool = false, @ViewBuilder hero: () -> Hero, @ViewBuilder inside: () -> Inside) {
    self.paper = paper
    self.tall = tall
    isShort = !titled
    isMap = map
    self.hero = hero()
    self.inside = inside()
  }

  var body: some View {
    GeometryReader { room in
      let up = room.safeAreaInsets.top
      ScrollView {
        VStack(spacing: Room.between) {
          hero
            .frame(width: room.size.width + room.safeAreaInsets.leading + room.safeAreaInsets.trailing, height: tall)
            .clipped()
            .visualEffect { [still] its, place in
              let y = place.frame(in: .scrollView).minY + up
              return its
                .scaleEffect(still || y <= 0 ? 1 : 1 + y / tall, anchor: .bottom)
                .offset(y: still ? 0 : y > 0 ? 0 : -y * 0.45)
            }
            .padding(.top, -up)
            .zIndex(-1)
          VStack(spacing: Room.between) {
            if !isShort { PaperHead(title: paper.title, says: paper.says).padding(.top, 18) }
            inside
          }
          .padding(.horizontal, Room.side)
          .frame(maxWidth: Room.widest)
          .frame(maxWidth: .infinity)
          .background(alignment: .top) { Room.ground.frame(height: 3000).padding(.horizontal, -200) }
        }
        .padding(.bottom, 12)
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
    stage.isAtTop = offset < 6
    let past = Double(tall) - 130, step = (min(1, max(0, (offset - past + 60) / 100)) * 10).rounded() / 10
    if stage.veil != step { stage.veil = step }
    let up = step > 0.55
    if stage.sheetUp != up { stage.sheetUp = up }
    if !stage.hero { stage.hero = true }
    if stage.pale != isMap { stage.pale = isMap }
  }
}
