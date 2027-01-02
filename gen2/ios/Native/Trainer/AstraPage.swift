import SwiftUI

/// Astra: its front page over a picture of its world, and the controls of a ride that’s on the TV.
struct AstraPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    // (while it’s being set up, it’s a page like the others)
    if paper.at == "/astra/ride" {
      if paper.look == .full { AstraRide(paper: paper) } else if paper.parts.contains(where: { if case .model = $0.what { true } else { false } }) { GaragePage(paper) } else { PaperPage(paper) }
    } else {
      ZStack {
        AstraWorld()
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
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast

  static let night = Color(red: 0.051, green: 0.063, blue: 0.125)

  private var image: UIImage? { solid ? nil : native.picture("astra:world") }

  var body: some View {
    let strong = contrast == .increased
    ZStack {
      Self.night
      if let image {
        // (over a clear one, as a picture that fills would push everything else wider)
        Color.clear
          .overlay { Image(uiImage: image).resizable().scaledToFill() }
          .clipped()
      }
      LinearGradient(
        stops: [
          .init(color: Self.night.opacity(strong ? 0.7 : 0.42), location: 0),
          .init(color: Self.night.opacity(strong ? 0.5 : 0.08), location: 0.3),
          .init(color: Self.night.opacity(strong ? 0.85 : 0.5), location: 0.72),
          .init(color: Self.night.opacity(0.9), location: 1),
        ], startPoint: .top, endPoint: .bottom)
      frost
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

/// For someone breathing hard, at arm’s length: how hard it is as the colour of the whole phone, one figure as large as it goes, what’s next, and
/// what stops it, which has to be held.
private struct AstraRide: View {
  private let paper: Paper
  private let figures: [FiguresPart.Item]
  private let zone: BlocksPart.Block?
  private let trace: LinePart?
  private let count: String?
  private let roads: ListPart?
  private let acts: [Act]
  private let rest: [Part]
  @Environment(\.verticalSizeClass) private var tall
  @Environment(\.dynamicTypeSize) private var type

  init(paper: Paper) {
    self.paper = paper
    var figures: [FiguresPart.Item] = [], zone: BlocksPart.Block?, trace: LinePart?, count: String?, roads: ListPart?, acts: [Act] = [], rest: [Part] = []
    for part in paper.parts {
      switch part.what {
      case .figures(let p) where figures.isEmpty: figures = p.items
      case .blocks(let p) where part.id == "zone": zone = p.items.first
      case .line(let p) where part.id == "trace": trace = p
      case .say(let p) where part.id == "count": count = p.text
      case .list(let p) where part.id == "roads": roads = p
      case .acts(let p): acts += p.acts
      case .other: break
      default: rest.append(part)
      }
    }
    self.figures = figures
    self.zone = zone
    self.trace = trace
    self.count = count
    self.roads = roads
    self.acts = acts
    self.rest = rest
  }

  var body: some View {
    ZStack {
      AstraGlow(zone: zone?.zone)
      Group {
        if tall == .compact && !type.isAccessibilitySize { sideways } else { upright }
      }
      .opacity(count == nil ? 1 : 0)
      if let count { AstraCount(count: count) }
    }
    .environment(\.paperLook, .full)
    .environment(\.colorScheme, .dark)
  }

  private var upright: some View {
    VStack(spacing: 14) {
      ScrollView {
        VStack(spacing: 16) {
          place
          AstraFigures(items: figures, trace: isTurning ? nil : trace, isLess: isTurning)
          if !isTurning, let roads { AstraRoads(part: roads) }
          others
        }
        .padding(.top, 8)
      }
      .scrollIndicators(.hidden)
      .scrollBounceBehavior(.basedOnSize)
      if isTurning, let roads { AstraRoads(part: roads).transition(.opacity) }
      AstraActs(acts: acts)
    }
    .animation(.easeInOut(duration: 0.3), value: isTurning)
    .padding(.horizontal, Room.side)
    .padding(.bottom, 8)
  }

  /// There’s a junction coming, and it won’t wait to be scrolled to: its roads are held over the controls, and the rest makes room.
  private var isTurning: Bool { roads != nil && !type.isAccessibilitySize }

  private var sideways: some View {
    HStack(alignment: .top, spacing: 20) {
      VStack(spacing: 10) {
        place
        AstraFigures(items: figures, trace: nil)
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

  /// How hard it is, in a word, and the road they’re on or that it’s paused.
  private var place: some View {
    VStack(spacing: 2) {
      if let zone { Text(zone.label).font(.title2.weight(.semibold)).contentTransition(.opacity).animation(.easeInOut(duration: 0.3), value: zone.label) }
      if let says = paper.says { Text(says).font(.headline).opacity(zone == nil ? 1 : 0.85) }
    }
    .multilineTextAlignment(.center)
    .foregroundStyle(Color.white)
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }

  @ViewBuilder private var middle: some View {
    if let roads { AstraRoads(part: roads) }
    others
  }
  private var others: some View {
    ForEach(rest) { part in PartView(part) }
  }
}

/// The dark, lit by how hard they’re riding.
private struct AstraGlow: View {
  let zone: Int?
  @Environment(\.accessibilityReduceMotion) private var still

  private var colour: Color {
    guard let zone else { return Glow.hex(0x3a4668) }
    return zone <= 2 ? Glow.hex(0x2f7bd6) : zone == 3 ? Glow.hex(0x1f9a68) : zone == 4 ? Glow.hex(0xe08a1e) : Glow.hex(0xd93a4c)
  }

  var body: some View {
    GeometryReader { room in
      ZStack {
        Color.black
        RadialGradient(colors: [colour, colour.opacity(0)], center: UnitPoint(x: 0.5, y: 0.36), startRadius: 0, endRadius: max(room.size.width, room.size.height) * 0.62)
          .opacity(0.75)
          .animation(still ? nil : .easeInOut(duration: 0.6), value: zone)
      }
    }
    .ignoresSafeArea()
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// The seconds until it begins, each of them landing and going.
private struct AstraCount: View {
  let count: String
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack {
      Text(count)
        .font(.system(size: 220, weight: .bold))
        .monospacedDigit()
        .foregroundStyle(Color.white)
        .id(count)
        .transition(still ? .opacity : .asymmetric(insertion: .scale(scale: 2.4).combined(with: .opacity), removal: .scale(scale: 0.5).combined(with: .opacity)))
    }
    .animation(.spring(response: 0.4, dampingFraction: 0.78), value: count)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .sensoryFeedback(.impact(weight: .heavy), trigger: count)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Starting in \(count)")
    .accessibilityAddTraits(.updatesFrequently)
  }
}

/// The first is the one that matters, as big as there’s room for; then how it’s gone just now; the rest are beside each other under that.
private struct AstraFigures: View {
  let items: [FiguresPart.Item]
  let trace: LinePart?
  /// Something else needs the room.
  var isLess = false
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.verticalSizeClass) private var tall
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(spacing: 14) {
      if let first = items.first { big(first) }
      if let trace, trace.points.count > 1 { AstraTrace(points: trace.points).stroke(Color.white, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round)).frame(height: 80).padding(.horizontal, 4).accessibilityHidden(true) }
      if items.count > 1 {
        LazyVGrid(columns: columns, spacing: 14) {
          ForEach(Array(items.dropFirst().enumerated()), id: \.offset) { _, item in small(item) }
        }
        .padding(.vertical, 16)
        .padding(.horizontal, 10)
        .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
      }
    }
  }

  private var columns: [GridItem] {
    let n = type.isAccessibilitySize ? 1 : min(3, max(1, items.count - 1))
    return Array(repeating: GridItem(.flexible(), spacing: 8), count: n)
  }

  private func big(_ item: FiguresPart.Item) -> some View {
    let size: CGFloat = tall == .compact ? 96 : isLess ? 118 : 150
    return VStack(spacing: -4) {
      Text(item.value)
        .font(.system(size: size, weight: .bold))
        .tracking(-6)
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.4)
        .foregroundStyle(Color.white)
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: item.value)
      Text(item.detail ?? item.label)
        .font(.title3.weight(.medium))
        .multilineTextAlignment(.center)
        .foregroundStyle(Color.white.opacity(0.85))
    }
    .frame(maxWidth: .infinity)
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
        .foregroundStyle(Color.white.opacity(0.85))
    }
    .frame(maxWidth: .infinity)
    .modifier(AstraSaid(item: item))
  }
}

/// The last of what the big figure’s been, the newest at the right.
private struct AstraTrace: Shape {
  let points: [Double?]

  func path(in rect: CGRect) -> Path {
    let known = points.compactMap { $0 }
    var path = Path()
    // (a steady ride is a level line: less than 60 between its least and its most doesn’t fill it)
    guard known.count > 1, let low = known.min(), let high = known.max() else { return path }
    let span = max(60, high - low), foot = (low + high) / 2 - span / 2
    var has = false
    for (n, point) in points.enumerated() {
      guard let point else {
        has = false
        continue
      }
      let place = CGPoint(x: rect.minX + rect.width * CGFloat(n) / CGFloat(points.count - 1), y: rect.maxY - 4 - (rect.height - 8) * CGFloat((point - foot) / span))
      if has { path.addLine(to: place) } else { path.move(to: place) }
      has = true
    }
    return path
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
  @Environment(Native.self) private var native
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

/// What stops it is in the middle, and is held: nothing here can end a ride by a slip of the hand. What’s beside it can always be taken back.
private struct AstraActs: View {
  let acts: [Act]
  @Environment(\.dynamicTypeSize) private var type

  private var finish: Act? { acts.first { $0.id == "finish" } }

  var body: some View {
    let rest = acts.filter { $0.id != "finish" }
    if let finish {
      if type.isAccessibilitySize {
        VStack(spacing: 12) {
          ForEach(rest) { act in AstraAct(act: act) }
          AstraHold(act: finish)
        }
      } else {
        HStack(alignment: .top, spacing: 8) {
          side(rest.count > 1 ? rest.first : nil)
          AstraHold(act: finish)
          side(rest.last)
        }
      }
    } else if type.isAccessibilitySize {
      VStack(spacing: 10) { ForEach(rest) { act in AstraAct(act: act) } }
    } else {
      HStack(spacing: 10) { ForEach(rest) { act in AstraAct(act: act) } }
    }
  }

  @ViewBuilder private func side(_ act: Act?) -> some View {
    if let act { AstraRound(act: act).frame(maxWidth: .infinity) } else { Color.clear.frame(maxWidth: .infinity, maxHeight: 1) }
  }
}

/// A round one, with its word under it.
private struct AstraRound: View {
  let act: Act
  @Environment(Native.self) private var native

  var body: some View {
    let isGo = act.kind == .go
    Button { native.press(act) } label: {
      VStack(spacing: 7) {
        Glyph(act.glyph ?? "next", size: 26)
          .foregroundStyle(isGo ? Glow.onAccent : Color.white)
          .frame(width: 72, height: 72)
          .background(isGo ? AnyShapeStyle(Glow.go) : AnyShapeStyle(Color.white.opacity(0.16)), in: Circle())
        Text(act.label).font(.subheadline.weight(.semibold)).foregroundStyle(Color.white).multilineTextAlignment(.center)
      }
      // (as tall as the one that’s held, so that they’re in line with it)
      .padding(.top, 17)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .accessibilityLabel(act.label)
  }
}

/// Held until its ring is full, and it’s done. Let go before that, it empties again and nothing’s happened. It goes by the clock and not by how often
/// it’s drawn.
private struct AstraHold: View {
  let act: Act
  @State private var hold = HoldSums()
  @State private var isDone = false
  /// The ring’s filling or emptying, so it’s drawn all the while.
  @State private var turns = false
  @State private var asks = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private static var now: Double { Date().timeIntervalSinceReferenceDate }

  var body: some View {
    VStack(spacing: 7) {
      TimelineView(.animation(paused: !turns)) { time in ring(isDone ? 1 : hold.part(time.date.timeIntervalSinceReferenceDate)) }
        .frame(width: 106, height: 106)
        .contentShape(Circle())
        .gesture(
          DragGesture(minimumDistance: 0)
            .onChanged { pull in
              // (a finger that’s wandered off it has let go)
              let far = hypot(pull.location.x - 53, pull.location.y - 53)
              if far > 90 { hold.letGo(Self.now) } else if !hold.isHeld, !isDone, hypot(pull.translation.width, pull.translation.height) < 40 { hold.press(Self.now) }
            }
            .onEnded { _ in hold.letGo(Self.now) })
      Text(act.label).font(.subheadline.weight(.semibold)).foregroundStyle(Color.white).multilineTextAlignment(.center)
    }
    .frame(minWidth: 112)
    .task(id: hold.began) {
      guard let began = hold.began else { return }
      try? await Task.sleep(nanoseconds: UInt64(max(0.01, began + HoldSums.lasts - Self.now) * 1_000_000_000))
      guard !Task.isCancelled, hold.isHeld, !isDone else { return }
      finish()
      // (if the ride couldn’t be finished, it can be held again)
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      isDone = false
    }
    .task(id: hold.isHeld) {
      if hold.isHeld { turns = true } else {
        try? await Task.sleep(nanoseconds: 500_000_000)
        if !Task.isCancelled { turns = false }
      }
    }
    .sensoryFeedback(.impact(weight: .medium), trigger: hold.isHeld) { _, now in now }
    .sensoryFeedback(.success, trigger: isDone) { _, now in now }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(act.sure?.label ?? act.label)
    .accessibilityAddTraits(.isButton)
    // (what can’t be held is asked instead)
    .accessibilityAction { asks = true }
    .confirmationDialog(act.sure?.title ?? act.label, isPresented: $asks, titleVisibility: .visible) {
      Button(act.sure?.label ?? act.label, role: .destructive) { native.press(act) }
      Button("Cancel", role: .cancel) {}
    }
  }

  private func finish() {
    isDone = true
    native.press(act)
  }

  private func ring(_ part: Double) -> some View {
    ZStack {
      Circle().stroke(Color.white.opacity(0.22), lineWidth: 5).padding(2.5)
      Circle().trim(from: 0, to: CGFloat(part)).stroke(Color.white, style: StrokeStyle(lineWidth: 5, lineCap: .round)).rotationEffect(.degrees(-90)).padding(2.5)
      Glyph(act.glyph ?? "stop", size: 34)
        .foregroundStyle(Color.black)
        .frame(width: 88, height: 88)
        .background(Color.white, in: Circle())
        .scaleEffect(still ? 1 : 1 - 0.1 * CGFloat(part))
    }
  }
}

/// Wide and tall, for a hand that’s come off the bars without them looking.
private struct AstraAct: View {
  let act: Act
  @State private var asks = false
  @Environment(Native.self) private var native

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
