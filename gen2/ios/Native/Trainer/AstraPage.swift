import SwiftUI

/// Astra: its front page over a picture of its world, and the controls of a ride that’s on the TV.
struct AstraPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    // (while it’s being set up, it’s a page like the others)
    if paper.at == "/astra/ride" {
      if paper.look == .full { AstraRide(paper: paper) } else { PaperPage(paper) }
    } else {
      ZStack {
        AstraWorld(isBlurred: false)
        PageScroll(paper) { PaperParts(paper: paper, parts: paper.parts) }
          .environment(\.arrows, true)
      }
      // (its world is always the dark side of the lake, whatever the light is on this one)
      .environment(\.colorScheme, .dark)
    }
  }
}

/// Astra has its own worlds, so it’s never the valley: a picture the page sends, or the dark until it comes.
private struct AstraWorld: View {
  let isBlurred: Bool
  @EnvironmentObject private var native: Native
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast

  static let night = Color(red: 0.051, green: 0.063, blue: 0.125)

  private var image: UIImage? { solid ? nil : native.pictures["astra:world"] }

  var body: some View {
    let strong = contrast == .increased
    ZStack {
      Self.night
      if let image {
        // (over a clear one, as a picture that fills would push everything else wider)
        Color.clear
          .overlay { Image(uiImage: image).resizable().scaledToFill().blur(radius: isBlurred ? 28 : 0) }
          .clipped()
      }
      if isBlurred {
        Self.night.opacity(strong ? 0.85 : 0.56)
      } else {
        LinearGradient(
          stops: [
            .init(color: Self.night.opacity(strong ? 0.7 : 0.42), location: 0),
            .init(color: Self.night.opacity(strong ? 0.5 : 0.08), location: 0.3),
            .init(color: Self.night.opacity(strong ? 0.85 : 0.5), location: 0.72),
            .init(color: Self.night.opacity(0.9), location: 1),
          ], startPoint: .top, endPoint: .bottom)
        frost
      }
    }
    .ignoresSafeArea()
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  /// It comes up over the picture as they read down the page, as it does over the lake.
  @ViewBuilder private var frost: some View {
    let veil: Double = shows ? stage.veil : 0
    ZStack {
      if solid || contrast == .increased { Self.night } else {
        Rectangle().fill(.ultraThinMaterial)
        Self.night.opacity(0.5)
      }
    }
    .opacity(veil * 0.92)
    .animation(still ? nil : .easeOut(duration: 0.22), value: veil)
  }
}

// MARK: - While it’s on the TV

/// For someone breathing hard, at arm’s length: a few big figures, the roads at the next junction, and what stops it.
private struct AstraRide: View {
  let paper: Paper
  @Environment(\.verticalSizeClass) private var tall
  @Environment(\.dynamicTypeSize) private var type

  private var figures: [FiguresPart.Item] {
    for part in paper.parts { if case .figures(let p) = part.what { return p.items } }
    return []
  }
  private var roads: ListPart? {
    for part in paper.parts where part.id == "roads" { if case .list(let p) = part.what { return p } }
    return nil
  }
  private var acts: [Act] {
    for part in paper.parts { if case .acts(let p) = part.what { return p.acts } }
    return []
  }
  private var rest: [Part] {
    paper.parts.filter { part in
      switch part.what {
      case .figures, .acts, .other: return false
      default: return part.id != "roads"
      }
    }
  }

  var body: some View {
    ZStack {
      AstraWorld(isBlurred: true)
      if tall == .compact && !type.isAccessibilitySize { sideways } else { upright }
    }
    .environment(\.paperLook, .full)
    .environment(\.colorScheme, .dark)
  }

  private var upright: some View {
    VStack(spacing: 14) {
      ScrollView {
        VStack(spacing: 14) {
          place
          AstraFigures(items: figures)
          middle
        }
        .padding(.top, 8)
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize)
      AstraActs(acts: acts)
    }
    .padding(.horizontal, Room.side)
    .padding(.bottom, 8)
  }

  private var sideways: some View {
    HStack(alignment: .top, spacing: 20) {
      VStack(spacing: 10) {
        place
        AstraFigures(items: figures)
        Spacer(minLength: 0)
      }
      .frame(maxWidth: .infinity)
      VStack(spacing: 10) {
        ScrollView { VStack(spacing: 10) { middle } }
          .scrollIndicators(.hidden)
          .scrollBounceBehavior(.basedOnSize)
        AstraActs(acts: acts)
      }
      .frame(maxWidth: .infinity)
    }
    .padding(.horizontal, Room.side)
    .padding(.vertical, 8)
  }

  /// The road they’re on, or that it’s paused.
  @ViewBuilder private var place: some View {
    if let says = paper.says {
      Text(says)
        .font(.headline)
        .multilineTextAlignment(.center)
        .foregroundStyle(Color.white)
        .frame(maxWidth: .infinity)
        .accessibilityAddTraits(.isHeader)
    }
  }

  @ViewBuilder private var middle: some View {
    if let roads { AstraRoads(part: roads) }
    ForEach(rest) { part in PartView(part) }
  }
}

/// The first is the one that matters, as big as there’s room for; the rest are beside each other under it.
private struct AstraFigures: View {
  let items: [FiguresPart.Item]
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.verticalSizeClass) private var tall
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(spacing: 12) {
      if let first = items.first { big(first) }
      if items.count > 1 {
        LazyVGrid(columns: columns, spacing: 14) {
          ForEach(Array(items.dropFirst().enumerated()), id: \.offset) { _, item in small(item) }
        }
        .padding(.vertical, 16)
        .padding(.horizontal, 10)
        .glass(28)
      }
    }
  }

  private var columns: [GridItem] {
    let n = type.isAccessibilitySize ? 1 : min(3, max(1, items.count - 1))
    return Array(repeating: GridItem(.flexible(), spacing: 8), count: n)
  }

  private func big(_ item: FiguresPart.Item) -> some View {
    let size: CGFloat = tall == .compact ? 96 : 140
    return VStack(spacing: 0) {
      Text(item.value)
        .font(.system(size: size, weight: .semibold))
        .tracking(-4)
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.4)
        .foregroundStyle(Color.white)
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: item.value)
      Text(item.detail ?? item.label)
        .font(.title3.weight(.medium))
        .multilineTextAlignment(.center)
        .foregroundStyle(Ink.soft)
    }
    .frame(maxWidth: .infinity)
    .shadow(color: AstraWorld.night.opacity(0.6), radius: 12, y: 1)
    .modifier(AstraSaid(item: item))
  }

  private func small(_ item: FiguresPart.Item) -> some View {
    VStack(spacing: 2) {
      Text(item.value)
        .font(.title.weight(.bold))
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.5)
        .foregroundStyle(Color.white)
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: item.value)
      Text(item.detail ?? item.label)
        .font(.subheadline)
        .lineLimit(2)
        .multilineTextAlignment(.center)
        .foregroundStyle(Ink.soft)
    }
    .frame(maxWidth: .infinity)
    .modifier(AstraSaid(item: item))
  }
}

private struct AstraSaid: ViewModifier {
  let item: FiguresPart.Item

  func body(content: Content) -> some View {
    content
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(item.label)
      .accessibilityValue([item.value, item.detail].compactMap { $0 }.joined(separator: ", "))
  }
}

/// The roads at the next junction. One’s taken already if nothing’s pressed, and it says which.
private struct AstraRoads: View {
  let part: ListPart
  @EnvironmentObject private var native: Native
  /// What’s just been pressed, shown until the ride says so itself.
  @State private var mine: String?
  /// One junction’s roads have just taken another’s place, maybe under a thumb on its way down: they can’t be pressed for a moment.
  @State private var isNew = true
  @Environment(\.dynamicTypeSize) private var type

  /// (another junction, once its roads have other names)
  private var which: String { part.rows.map(\.id).joined(separator: " ") }
  private var chosen: String? { part.rows.first { $0.chosen == true }?.id }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title {
        Text(title)
          .font(.title3.weight(.semibold))
          .monospacedDigit()
          .foregroundStyle(Color.white)
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.horizontal, 4)
          .accessibilityAddTraits(.isHeader)
      }
      if type.isAccessibilitySize || part.rows.count > 2 {
        VStack(spacing: 10) { ForEach(part.rows) { row in road(row) } }
      } else {
        HStack(spacing: 10) { ForEach(part.rows) { row in road(row) } }
      }
    }
    .sensoryFeedback(.impact(weight: .heavy), trigger: which)
    .sensoryFeedback(.selection, trigger: mine) { _, now in now != nil }
    .task(id: which) {
      mine = nil
      isNew = true
      try? await Task.sleep(nanoseconds: 700_000_000)
      if !Task.isCancelled { isNew = false }
    }
    .onChange(of: chosen) { _, _ in mine = nil }
    .task(id: mine) {
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
  }

  private func road(_ row: PaperRow) -> some View {
    let isOn = row.id == (mine ?? chosen)
    return Button {
      guard !isNew else { return }
      mine = row.id
      native.press(row.id)
    } label: {
      AstraRoad(row: row, isOn: isOn)
    }
    .buttonStyle(Pressing())
    .accessibilityLabel([row.title, row.detail].compactMap { $0 }.joined(separator: ", "))
    .accessibilityAddTraits(isOn ? [.isButton, .isSelected] : .isButton)
  }
}

private struct AstraRoad: View {
  let row: PaperRow
  let isOn: Bool

  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: 30, style: .continuous) }
  private var arrow: String {
    switch row.glyph {
    case "left": return "arrow.turn.up.left"
    case "right": return "arrow.turn.up.right"
    default: return "arrow.up"
    }
  }

  var body: some View {
    let words = VStack(spacing: 6) {
      Image(systemName: arrow).font(.system(size: 34, weight: .bold))
      Text(row.title).font(.headline).multilineTextAlignment(.center)
      if let detail = row.detail { Text(detail).font(.subheadline).multilineTextAlignment(.center) }
    }
    .padding(12)
    .frame(maxWidth: .infinity, minHeight: 120)
    if isOn {
      words
        .foregroundStyle(Glow.onAccent)
        .background(Glow.accent, in: shape)
        .contentShape(shape)
    } else {
      words
        .foregroundStyle(Color.white)
        .glass(30, live: true)
    }
  }
}

/// Wide and tall, for a hand that’s come off the bars without them looking.
private struct AstraActs: View {
  let acts: [Act]
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if type.isAccessibilitySize {
      VStack(spacing: 10) { ForEach(acts) { act in AstraAct(act: act) } }
    } else {
      HStack(spacing: 10) { ForEach(acts) { act in AstraAct(act: act) } }
    }
  }
}

private struct AstraAct: View {
  let act: Act
  @State private var asks = false
  @EnvironmentObject private var native: Native

  private var front: Color { act.kind == .go ? Glow.onAccent : act.kind == .danger ? Look.bad : Color.white }
  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: 38, style: .continuous) }

  var body: some View {
    Button {
      if act.sure != nil { asks = true } else { native.press(act) }
    } label: {
      HStack(spacing: 8) {
        if let glyph = act.glyph { Glyph(glyph, size: 24) }
        Text(act.label).font(.title3.weight(.bold)).lineLimit(2).minimumScaleFactor(0.7)
      }
      .foregroundStyle(front)
      .padding(.horizontal, 12)
      .frame(maxWidth: .infinity, minHeight: 76)
      .modifier(AstraActBack(isGo: act.kind == .go, shape: shape))
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .modifier(Asking(act: act, asks: $asks))
  }
}

private struct AstraActBack: ViewModifier {
  let isGo: Bool
  let shape: RoundedRectangle

  func body(content: Content) -> some View {
    if isGo { content.background(Glow.accent, in: shape).contentShape(shape) } else { content.glass(38, live: true) }
  }
}
