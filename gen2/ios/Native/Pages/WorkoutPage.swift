import SwiftUI

/// One workout, on dark amber whatever the phone is: its name, its shape across the whole of the screen, what it comes to, and what to do, step
/// by step. What begins it is at the foot.
struct WorkoutPage: View {
  private let paper: Paper
  private let shape: BlocksPart?
  private let figures: [FiguresPart.Item]
  private let acts: [Act]
  private let rest: [Part]
  private let isOwn: Bool

  init(_ paper: Paper) {
    self.paper = paper
    var shape: BlocksPart?, figures: [FiguresPart.Item] = [], acts: [Act] = [], rest: [Part] = [], isOwn = false
    for part in paper.parts {
      if part.id == "shape", case .blocks(let p) = part.what { shape = p } else if part.id == "figures", case .figures(let p) = part.what { figures = p.items } else if part.id == "go", case .acts(let p) = part.what { acts = p.acts } else {
        if case .plan(.steps) = part.what { isOwn = true }
        rest.append(part)
      }
    }
    self.shape = shape
    self.figures = figures
    self.acts = acts
    self.rest = rest
    self.isOwn = isOwn
  }

  var body: some View {
    if isOwn {
      WorkoutDark(foot: acts) {
        VStack(alignment: .leading, spacing: 8) {
          Text(paper.title)
            .font(.system(.largeTitle, weight: .bold))
            .tracking(-1)
            .foregroundStyle(Color.white)
            .accessibilityAddTraits(.isHeader)
          if let says = paper.says { Text(says).font(.body).foregroundStyle(Color.white.opacity(0.86)) }
        }
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 4)
        .padding(.top, 8)
        if let shape { WorkoutLarge(part: shape).padding(.top, 18) }
        if !figures.isEmpty { WorkoutFigures(items: figures).padding(.top, shape == nil ? 14 : 0) }
        ForEach(rest) { part in PartView(part) }
        if paper.hasMore { NewerLine() }
      }
    } else { PaperPage(paper) }
  }
}

/// Amber down to black, with the page over it. It’s dark by day too, so the clock and the corner are white however far down it is.
private struct WorkoutDark<Inside: View>: View {
  private let foot: [Act]
  private let inside: Inside
  @State private var offset: Double = 0
  @State private var turned: Double = 0
  @State private var position = ScrollPosition(edge: .top)
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(foot: [Act], @ViewBuilder inside: () -> Inside) {
    self.foot = foot
    self.inside = inside()
  }

  var body: some View {
    ScrollView {
      VStack(spacing: Room.between) { inside }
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
    .safeAreaInset(edge: .bottom, spacing: 0) { if !foot.isEmpty { FootBar(acts: foot, ground: Glow.hex(0x0b0d14)) } }
    .background { ground.ignoresSafeArea() }
    .overlay(alignment: .top) { top }
    .environment(\.colorScheme, .dark)
    .onChange(of: shows, initial: true) { _, _ in tell() }
    .onChange(of: stage.toTop) { _, _ in
      if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .top) } }
    }
  }

  private var ground: some View {
    LinearGradient(stops: [.init(color: Glow.hex(0x5b2c08), location: 0), .init(color: Glow.hex(0x2a1508), location: 0.44), .init(color: Glow.hex(0x0b0d14), location: 0.7)], startPoint: .top, endPoint: .bottom)
  }
  /// What goes up under the clock and the corner’s buttons fades into the amber, once something has.
  private var top: some View {
    LinearGradient(colors: [Glow.hex(0x5b2c08), Glow.hex(0x5b2c08).opacity(0)], startPoint: .top, endPoint: .bottom)
      .frame(height: 24)
      .background(alignment: .bottom) { Glow.hex(0x5b2c08).frame(height: 200).offset(y: -24) }
      .opacity(offset > 4 ? 1 : 0)
      .animation(.easeOut(duration: 0.2), value: offset > 4)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }

  private func tell() {
    guard shows else { return }
    stage.isAtTop = offset < 6
    if !stage.hero { stage.hero = true }
    if stage.veil != 0 { stage.veil = 0 }
    if stage.sheetUp { stage.sheetUp = false }
  }
}

/// Its shape, the whole width of the screen, with a little of it below as if it stood by water. A finger along it says what each piece is.
private struct WorkoutLarge: View {
  let part: BlocksPart
  @State private var picked: Int?
  @State private var wide: CGFloat = 390
  @State private var grown = false
  @Environment(\.accessibilityReduceMotion) private var still

  private var pieces: [PlanPiece] { part.items.map { PlanPiece(wide: $0.wide, high: $0.high, zone: $0.zone) } }
  private var words: String? { picked.flatMap { part.items.indices.contains($0) ? part.items[$0].label : nil } }

  var body: some View {
    VStack(spacing: 2) {
      Text(words ?? " ")
        .font(.body.weight(.semibold))
        .monospacedDigit()
        .foregroundStyle(Color.white)
        .contentTransition(still ? .identity : .numericText())
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Room.side + 4)
      PlanShape(pieces: pieces, gap: 3, round: 10)
        .overlay { if let picked { WorkoutPick(pieces: pieces, at: picked) } }
        .frame(height: 196)
        .scaleEffect(x: 1, y: grown || still ? 1 : 0.04, anchor: .bottom)
      PlanShape(pieces: pieces, gap: 3, round: 10)
        .frame(height: 196)
        .scaleEffect(x: 1, y: -1)
        .frame(height: 44, alignment: .top)
        .clipped()
        .overlay { LinearGradient(colors: [Glow.hex(0x2a1508).opacity(0.78), Glow.hex(0x2a1508)], startPoint: .top, endPoint: .bottom) }
        .opacity(grown || still ? 1 : 0)
    }
    .animation(still ? nil : .spring(response: 0.6, dampingFraction: 0.76), value: grown)
    .animation(still ? nil : Animation.small, value: picked)
    .contentShape(Rectangle())
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
    .modifier(Slid { x in picked = x.flatMap { BlocksBars.at(part.items, Double($0 / wide)) } })
    .onTapGesture { place in
      let at = BlocksBars.at(part.items, Double(place.x / wide))
      picked = picked == at ? nil : at
    }
    .padding(.horizontal, -Room.side)
    .sensoryFeedback(.selection, trigger: picked) { _, now in now != nil }
    .firstSeen { grown = true }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue(words ?? "")
    .accessibilityAdjustableAction { way in
      guard !part.items.isEmpty else { return }
      switch way {
      case .increment: picked = min(part.items.count - 1, (picked ?? -1) + 1)
      case .decrement: picked = max(0, (picked ?? 1) - 1)
      @unknown default: break
      }
    }
  }
}

/// All but the one under the finger is dimmed.
private struct WorkoutPick: View {
  let pieces: [PlanPiece]
  let at: Int

  var body: some View {
    Canvas { context, size in
      let lay = PlanLay(pieces, wide: Double(size.width), tall: Double(size.height), gap: 3)
      guard lay.boxes.indices.contains(at) else { return }
      let box = lay.boxes[at], left = CGFloat(box.x), right = left + CGFloat(box.wide), dim = GraphicsContext.Shading.color(Glow.hex(0x2a1508).opacity(0.55))
      context.fill(Path(CGRect(x: 0, y: 0, width: left, height: size.height)), with: dim)
      context.fill(Path(CGRect(x: right, y: 0, width: max(0, size.width - right), height: size.height)), with: dim)
    }
    .accessibilityHidden(true)
  }
}

private struct WorkoutFigures: View {
  let items: [FiguresPart.Item]
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(alignment: .top, spacing: 36))
    across {
      ForEach(Array(items.enumerated()), id: \.offset) { _, item in
        VStack(alignment: .leading, spacing: 0) {
          Text(item.value).font(.system(.largeTitle, weight: .bold)).tracking(-1).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(Color.white)
          Text(item.label).font(.subheadline).foregroundStyle(Color.white.opacity(0.76))
        }
        .accessibilityElement(children: .combine)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 4)
    .padding(.bottom, 8)
  }
}
