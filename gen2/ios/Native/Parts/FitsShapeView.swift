import SwiftUI
import UIKit

/// Shape: how fit they are against how tired, over eight weeks, six months or a year, with glass that’s slid to any day of it.
struct FitsShapeView: View {
  let page: FitsPiece<FitsShape>
  /// How far back it goes. Nil: the first there is.
  @State private var on: FitsSpan.Which?
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ page: FitsPiece<FitsShape>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      if let span = got.spans.first(where: { $0.id == on }) ?? got.spans.first {
        FitsShapePicture(names: got.names, span: span).padding(.top, -4).fitsDraws(.shape)
        FitsSay(title: span.title, text: span.text)
        FitsUnder(page.now)
        if !span.figures.isEmpty { FitsFigs(span.figures) }
        if got.spans.count > 1 { choice(got.spans, span.id.rawValue) }
      }
    }
  }

  /// (all three are here already, so it’s the same with no connection)
  @ViewBuilder private func choice(_ spans: [FitsSpan], _ now: String) -> some View {
    let items = spans.map { ChoosePart.Item(id: $0.id.rawValue, label: $0.label) }
    if type.isAccessibilitySize {
      ChoiceRows(label: "How far back", items: items, on: now) { choose($0) }
    } else {
      Segments(label: "How far back", items: items, on: now) { choose($0) }.padding(.horizontal, FitsRoom.side).fitsKeeps("shape:spans")
    }
  }
  private func choose(_ id: String) { withAnimation(still ? nil : .easeInOut(duration: 0.25)) { on = FitsSpan.Which(rawValue: id) } }
}

/// The two lines, the glass over them, their figures over that and the day under it. A finger anywhere along it takes the glass there; let go, it rests a moment and goes back to today.
private struct FitsShapePicture: View {
  let names: FitsTwo<String>
  let span: FitsSpan
  /// Where the glass is, 0 to 1 across. Nil: at today.
  @State private var at: Double?
  @State private var isHeld = false
  @State private var rest = FitsRest()
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.pageShows) private var shows
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.colorScheme) private var scheme
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.accessibilityReduceMotion) private var still

  /// The place that’s nearest to it.
  private var near: Int { at.map { FitsLines.nearest(span.x, $0) } ?? span.now }
  private var part: Double { at ?? span.x[span.now] }
  private var tall: CGFloat { CGFloat(FitsSums.lines(room: hand?.tall ?? 700, isLow: high == .compact)) }

  var body: some View {
    let near = near
    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .top, spacing: 24) {
        FitsShapeFigure(name: names.a, value: span.said[near].a, ink: FitsInk.of(FitsScale.fit, scheme))
        FitsShapeFigure(name: names.b, value: span.said[near].b, ink: FitsInk.of(FitsScale.tired, scheme))
      }
      .padding(.horizontal, Room.side + FitsRoom.side)
      GeometryReader { room in laid(Double(room.size.width)) }.frame(height: tall).fitsKeeps("shape")
      FitsShapeDay(span: span, near: near, part: part, isOut: at != nil, wide: wide).padding(.top, 6)
    }
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .padding(.horizontal, -Room.side)
    .sensoryFeedback(.selection, trigger: near) { _, _ in isHeld }
    .task(id: rest) { if await rest.isOver, !isHeld { goBack() } }
    .onChange(of: shows) { _, now in if !now { at = nil } }
    .onChange(of: span.id) { _, _ in at = nil }
    .onAppear { if FitsHand.isHeldForItsPicture { at = 1 } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(span.says)
    .accessibilityValue(at == nil ? "" : spoken(near))
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: at = span.x[FitsLines.step(from: near, on: true, count: span.x.count)]
      case .decrement: at = span.x[FitsLines.step(from: near, on: false, count: span.x.count)]
      @unknown default: break
      }
    }
  }

  private var wide: Double { min(Double(Room.widest), hand?.wide ?? 390) }

  private func laid(_ wide: Double) -> some View {
    let lines = FitsLines.spots(span, wide: wide, tall: Double(tall))
    return ZStack(alignment: .topLeading) {
      // (under the lines, which stay sharp)
      FitsShapeGlass(wide: wide, tall: tall, isHeld: isHeld || FitsHand.isHeldForItsPicture, x: part * wide)
        .opacity(isDrawn ? 1 : 0)
        .allowsHitTesting(false)
      FitsShapeLines(span: span, scheme: scheme)
        .equatable()
        .id(span.id)
        .transition(.opacity)
        .mask(alignment: .leading) { Rectangle().padding(.vertical, -20).frame(width: isDrawn ? CGFloat(wide) : 0) }
      FitsShapeDots(fit: lines.fit, tired: lines.tired, wide: wide, x: part * wide)
        .opacity(isDrawn ? 1 : 0)
        .allowsHitTesting(false)
    }
    .contentShape(Rectangle())
    .modifier(Slid { x in
      if let x {
        isHeld = true
        goes(Double(x) / max(1, wide))
      } else {
        isHeld = false
        rest.begins(0.9)
      }
    })
    .onTapGesture(coordinateSpace: .local) { spot in
      goes(Double(spot.x) / max(1, wide))
      rest.begins(2.4)
    }
  }

  private func goes(_ to: Double) { withAnimation(still ? nil : .interactiveSpring(response: 0.18, dampingFraction: 0.86)) { at = RoomsSums.within(to) } }
  private func goBack() { withAnimation(still ? nil : .spring(response: 0.5, dampingFraction: 0.82)) { at = nil } }

  /// “7 January, fitness 46, tired 41, if you keep to your plan”
  private func spoken(_ n: Int) -> String {
    func low(_ words: String) -> String { words.prefix(1).lowercased() + words.dropFirst() }
    let its = span.said[n], also = n > span.now ? span.later : span.did.flatMap { $0.indices.contains(n) ? $0[n] : nil }
    return ([span.at[n]] + [(names.a, its.a), (names.b, its.b)].filter { !$0.1.isEmpty }.map { "\(low($0.0)) \($0.1)" } + [also.map(low)].compactMap { $0 }).joined(separator: ", ")
  }
}

/// How long something that was slid stays where it was let go: each time it’s let go is another.
struct FitsRest: Equatable {
  private var count = 0
  private var seconds = 0.0

  mutating func begins(_ seconds: Double) {
    count += 1
    self.seconds = seconds
  }
  /// Waits as long as that. False: it was never let go, or it’s been taken again since.
  var isOver: Bool {
    get async {
      guard count > 0 else { return false }
      try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
      return !Task.isCancelled
    }
  }
}

private struct FitsShapeFigure: View {
  let name: String
  let value: String
  let ink: Color
  @ScaledMetric(relativeTo: .title) private var size: CGFloat = 27
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(spacing: 6) {
        Circle().fill(ink).frame(width: 9, height: 9)
        Text(name).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft)
      }
      Text(value.isEmpty ? "–" : value)
        .font(.system(size: size, weight: .bold))
        .tracking(-0.7)
        .monospacedDigit()
        .foregroundStyle(Ink.main)
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: value)
    }
    .lineLimit(1)
    .fixedSize()
  }
}

/// Fitness and tiredness, and what’s between them: pink where they’re more tired than fit, blue where they’re fresher. Paler after today. (By itself, so that a finger going along
/// it doesn’t have it drawn again)
private struct FitsShapeLines: View, Equatable {
  let span: FitsSpan
  let scheme: ColorScheme

  var body: some View {
    let span = span, scheme = scheme
    Canvas { context, size in
      let isDark = scheme == .dark, lines = FitsLines.spots(span, wide: Double(size.width), tall: Double(size.height)), today = CGFloat(span.x[span.now]) * size.width
      for piece in FitsLines.between(lines.fit, lines.tired) {
        var edge = Path()
        edge.addLines(piece.edge.map { CGPoint(x: $0.x, y: $0.y) })
        edge.closeSubpath()
        let ink = piece.isOver ? FitsInk.of(FitsScale.easy, scheme).opacity(isDark ? 0.28 : 0.18) : FitsInk.of(FitsScale.tired, scheme).opacity(isDark ? 0.24 : 0.18)
        context.fill(edge, with: .color(ink))
      }
      for (all, hard, thick) in [(lines.tired, FitsScale.tired, 4.2), (lines.fit, FitsScale.fit, 7.0)] {
        let line = Path(bending: all)
        for (from, to, clear) in [(CGFloat(-10), today, 1.0), (today, size.width + 10, isDark ? 0.42 : 0.38)] {
          var its = context
          its.clip(to: Path(CGRect(x: from, y: -20, width: to - from, height: size.height + 40)))
          its.opacity = clear
          its.stroke(line, with: .color(FitsInk.of(hard, scheme)), style: StrokeStyle(lineWidth: CGFloat(thick), lineCap: .round, lineJoin: .round))
        }
      }
    }
  }
}

private extension Path {
  init(bending all: [FitsSums.Spot]) {
    self.init()
    guard let first = all.first else { return }
    move(to: CGPoint(x: first.x, y: first.y))
    for its in FitsLines.curve(all) { addCurve(to: CGPoint(x: its.to.x, y: its.to.y), control1: CGPoint(x: its.first.x, y: its.first.y), control2: CGPoint(x: its.second.x, y: its.second.y)) }
  }
}

/// The glass, drawn in from the edge at either end, so that all of it is seen.
private struct FitsShapeGlass: View, Animatable {
  let wide: Double
  let tall: CGFloat
  let isHeld: Bool
  var x: Double
  var animatableData: Double {
    get { x }
    set { x = newValue }
  }

  var body: some View {
    ZStack(alignment: .topLeading) {
      Color.clear
      Color.clear.frame(width: 46, height: tall + 8).lens(23, held: isHeld).position(x: CGFloat(min(max(x, 25), wide - 25)), y: tall / 2)
    }
  }
}

/// A dot on each line, over the glass, which goes along the bends of its line however it’s moved.
private struct FitsShapeDots: View, Animatable {
  let fit: [FitsSums.Spot]
  let tired: [FitsSums.Spot]
  let wide: Double
  var x: Double
  var animatableData: Double {
    get { x }
    set { x = newValue }
  }
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let dot = min(max(x, 10), wide - 10)
    ZStack(alignment: .topLeading) {
      Color.clear
      if let y = FitsLines.height(fit, at: dot) { Circle().fill(FitsInk.of(FitsScale.fit, scheme)).frame(width: 17, height: 17).position(x: CGFloat(dot), y: CGFloat(y)) }
      if let last = tired.last, last.x + 1 >= x, let y = FitsLines.height(tired, at: dot) {
        Circle().fill(FitsInk.of(FitsScale.tired, scheme)).frame(width: 14, height: 14).position(x: CGFloat(dot), y: CGFloat(y))
      }
    }
  }
}

/// Under it: its first day, today and its last. Wherever the glass goes, that day and what was done on it, or that it’s still to come.
private struct FitsShapeDay: View {
  let span: FitsSpan
  let near: Int
  let part: Double
  let isOut: Bool
  let wide: Double
  @ScaledMetric(relativeTo: .footnote) private var size: CGFloat = 14
  private let side = Double(Room.side + FitsRoom.side)

  private var also: String? { near > span.now ? span.later : span.did.flatMap { $0.indices.contains(near) ? $0[near] : nil } }

  var body: some View {
    let room = wide - side * 2, x = part * wide - side
    ZStack(alignment: .topLeading) {
      // (as much room as the longest of them takes, so that nothing under it moves with a finger)
      FitsCentred(x: 0) { words(longest(span.at), longest((span.did ?? []) + [span.later].compactMap { $0 })) }.hidden()
      if isOut { FitsCentred(x: CGFloat(x)) { words(span.at[near], also) } } else { ends(room, today: x) }
    }
    .padding(.horizontal, CGFloat(side))
  }

  private func ends(_ room: Double, today x: Double) -> some View {
    let day = span.at[span.now], long = FitsWords.wide(day, size, .bold), left = min(max(0, x - long / 2), room - long)
    let hasFirst = FitsWords.wide(span.ends.a, size, .semibold) + 10 <= left, hasLast = left + long + 10 <= room - FitsWords.wide(span.ends.b, size, .semibold)
    return ZStack(alignment: .topLeading) {
      HStack(spacing: 0) {
        Text(span.ends.a).opacity(hasFirst ? 1 : 0)
        Spacer(minLength: 0)
        Text(span.ends.b).opacity(hasLast ? 1 : 0)
      }
      .font(.system(size: size, weight: .semibold))
      .foregroundStyle(Ink.soft)
      FitsCentred(x: CGFloat(x)) { Text(day).font(.system(size: size, weight: .bold)).foregroundStyle(Ink.main) }
    }
    .lineLimit(1)
  }
  private func words(_ day: String, _ also: String?) -> some View { FitsSpot(title: day, text: also, size: size) }
  private func longest(_ all: [String]) -> String { all.max { $0.count < $1.count } ?? "" }
}

/// What’s under the glass, in a line: which it is, and what there is to say of it.
struct FitsSpot: View {
  let title: String
  var text: String?
  let size: CGFloat

  var body: some View {
    let name: Text = Text(title).font(.system(size: size, weight: .bold)).foregroundStyle(Ink.main)
    let more: Text = Text((text ?? "").isEmpty ? "" : "  \(text ?? "")").font(.system(size: size, weight: .medium)).foregroundStyle(Ink.soft)
    (name + more).monospacedDigit().multilineTextAlignment(.center)
  }
}

/// One thing with its middle at a place across, and never past either end.
struct FitsCentred: Layout {
  var x: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let its = subviews.map { $0.sizeThatFits(.init(width: proposal.width, height: nil)) }
    return CGSize(width: proposal.width ?? its.map(\.width).max() ?? 0, height: its.map(\.height).max() ?? 0)
  }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for view in subviews {
      let size = view.sizeThatFits(.init(width: bounds.width, height: nil)), left = min(max(0, x - size.width / 2), max(0, bounds.width - size.width))
      view.place(at: CGPoint(x: bounds.minX + left, y: bounds.minY), proposal: .init(width: size.width, height: size.height))
    }
  }
}

enum FitsWords {
  /// How wide it is in Apple’s own letters, as it’s drawn: what’s on a picture is laid by it.
  static func wide(_ text: String, _ size: CGFloat, _ weight: UIFont.Weight) -> Double {
    Double((text as NSString).size(withAttributes: [.font: UIFont.systemFont(ofSize: size, weight: weight)]).width.rounded(.up))
  }
}
