import SwiftUI

/// In and out: what’s left of the month, large, and every month as two bars on one line, with glass on the one that’s read. A finger along them reads any other.
struct PurseMonthsView: View {
  let part: PurseMonthsPart
  /// The one that’s being read. Nil: this month, and nothing’s asked.
  @State private var on: Int?
  @State private var isHeld = false
  @State private var rest = FitsRest()
  @ScaledMetric(relativeTo: .subheadline) private var small: CGFloat = 15
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.pageShows) private var shows
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  private var count: Int { part.stops.count }
  private var at: Int { min(max(0, on ?? part.home), count - 1) }
  private var stop: PurseMonthsPart.Stop { part.stops[at] }

  var body: some View {
    VStack(alignment: .leading, spacing: 20) {
      VStack(alignment: .leading, spacing: 2) {
        ShelfBig(value: stop.value, unit: stop.unit)
        Text(stop.when).font(.title3.weight(.semibold)).foregroundStyle(Ink.soft).padding(.horizontal, FitsRoom.side)
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("\(stop.value) \(stop.unit), \(stop.when)")
      picture
      PurseInOut(stop: stop)
      words
      if let rows = part.rows, !rows.isEmpty { ways(rows) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .sensoryFeedback(.selection, trigger: at) { _, _ in isHeld }
    .task(id: rest) { if await rest.isOver, !isHeld { withAnimation(still ? nil : Animation.small) { on = nil } } }
    .onChange(of: shows) { _, now in if !now { on = nil } }
    .onChange(of: part.rest) { _, _ in on = nil }
  }

  private var words: some View {
    ZStack(alignment: .topLeading) {
      ForEach(part.longest) { told($0) }.hidden().accessibilityHidden(true)
      told(stop).accessibilityElement(children: .combine)
    }
    .frame(maxWidth: .infinity, alignment: .topLeading)
  }
  private func told(_ one: PurseMonthsPart.Stop) -> some View { FitsSay(title: one.title, text: one.text) }

  private var picture: some View {
    let tall = FitsSums.tall(210, room: hand?.tall ?? 700, isLow: high == .compact), names = Double(min(small, 22)) + 14
    return GeometryReader { room in laid(wide: Double(room.size.width), tall: max(70, tall - names), names: names) }
      .frame(height: CGFloat(tall))
      .fitsKeeps("money:months")
      .padding(.horizontal, FitsRoom.side)
      .accessibilityElement(children: .ignore)
      .accessibilityIdentifier("purse-months")
      .accessibilityLabel(part.name)
      .accessibilityValue(stop.said)
      .accessibilityAdjustableAction { way in
        switch way {
        case .increment: on = min(count - 1, at + 1)
        case .decrement: on = max(0, at - 1)
        @unknown default: break
        }
      }
  }

  private func laid(wide: Double, tall: Double, names: Double) -> some View {
    let glass = PurseSpots.glass(count, wide: wide), slot = wide / Double(max(1, count)), x = slot * (Double(at) + 0.5)
    return ZStack(alignment: .topLeading) {
      // (under the bars, which stay sharp)
      Color.clear
        .frame(width: CGFloat(glass), height: CGFloat(tall + names))
        .lens(CGFloat(glass / 2), held: isHeld || FitsHand.isHeldForItsPicture)
        .offset(x: CGFloat(x - glass / 2))
        .allowsHitTesting(false)
      PurseMonthsDrawn(stops: part.stops, at: at, top: glass / 2, scheme: scheme).equatable().frame(height: CGFloat(tall))
      feet.frame(height: CGFloat(names)).offset(y: CGFloat(tall))
    }
    .contentShape(Rectangle())
    .modifier(Slid { x in
      isHeld = x != nil
      if let x { goes(Double(x), wide) } else { rest.begins(4) }
    })
    .onTapGesture(coordinateSpace: .local) { spot in
      goes(Double(spot.x), wide)
      rest.begins(4)
    }
  }
  private var feet: some View {
    HStack(spacing: 0) {
      ForEach(part.stops.indices, id: \.self) { n in
        Text(part.stops[n].foot)
          .font(.system(size: min(small, 22), weight: n == at ? .bold : .medium))
          .foregroundStyle(n == at ? Ink.main : Ink.soft)
          .lineLimit(1)
          .minimumScaleFactor(0.55)
          .frame(maxWidth: .infinity)
      }
    }
  }
  /// Two that are worth a look: each takes the glass to its month.
  private func ways(_ rows: [PurseMonthsPart.Way]) -> some View {
    VStack(spacing: 0) {
      ForEach(rows) { row in
        ShelfRule()
        ShelfRow(row.title, says: row.title, tall: 52, does: { looks(row.stop) }) { EmptyView() } end: { EmptyView() }
      }
    }
  }
  private func looks(_ id: String) {
    guard let to = part.index(id) else { return }
    withAnimation(still ? nil : Animation.small) { on = to }
    rest.begins(6)
  }
  private func goes(_ x: Double, _ wide: Double) {
    guard let to = PlanSums.under(x, wide: wide, count: count), to != at else { return }
    withAnimation(still ? nil : Animation.small) { on = to }
  }
}

/// What came in and what went out, each with its own colour and its name: never told by the colour alone.
private struct PurseInOut: View {
  let stop: PurseMonthsPart.Stop
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 26))
    across {
      PurseFigure(value: stop.ins, name: "in", ink: PurseInk.came)
      PurseFigure(value: stop.outs, name: "out", ink: PurseInk.went)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
  }
}

private struct PurseFigure: View {
  let value: String
  let name: String
  let ink: Color
  @ScaledMetric(relativeTo: .title) private var size: CGFloat = 30
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 7) {
      Circle().fill(ink).frame(width: 12, height: 12).alignmentGuide(.firstTextBaseline) { $0[.bottom] + 3 }
      Text.close(value, by: -0.8).font(.system(size: min(size, 54), weight: .bold)).monospacedDigit().foregroundStyle(Ink.main).contentTransition(still ? .identity : .numericText()).animation(still ? nil : Animation.small, value: value)
      Text(name).font(.body.weight(.semibold)).foregroundStyle(Ink.soft)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.5)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(value) \(name)")
  }
}

/// (by itself, so that a finger going along it only has it drawn again as it gets to another month)
private struct PurseMonthsDrawn: View, Equatable {
  let stops: [PurseMonthsPart.Stop]
  let at: Int
  let top: Double
  let scheme: ColorScheme

  var body: some View {
    let its = self
    Canvas { context, size in
      for n in its.stops.indices { its.draw(n, size, &context) }
    }
  }

  private func draw(_ n: Int, _ size: CGSize, _ paint: inout GraphicsContext) {
    let one = stops[n], foot = Double(size.height), pair = PurseSpots.pair(n, of: stops.count, in: one.in, out: one.out, wide: Double(size.width), tall: max(10, foot - top))
    let pale = n == at ? 1.0 : scheme == .dark ? 0.42 : 0.36
    guard pair.inTall > 0 || pair.outTall > 0 else {
      let dot = CGRect(x: pair.x - 2.5, y: foot - 5, width: 5, height: 5)
      paint.fill(Path(ellipseIn: dot), with: .color(FitsInk.plain.opacity(pale)))
      return
    }
    paint.fill(bar(pair.x, pair.wide, pair.inTall, foot, pair.round), with: .color(PurseInk.came.opacity(pale)))
    guard pair.outTall > 0 else { return }
    // (an edge of the page’s own round it, so that one’s told from the other whatever the colours look like to whoever’s looking)
    if pair.inTall > 0 { paint.fill(bar(pair.x, pair.slim + 5, pair.outTall + 2.5, foot, pair.round * 0.75), with: .color(Room.ground)) }
    paint.fill(bar(pair.x, pair.slim, pair.outTall, foot, pair.round * 0.66), with: .color(PurseInk.went.opacity(pale)))
  }
  private func bar(_ x: Double, _ wide: Double, _ tall: Double, _ foot: Double, _ round: Double) -> Path {
    let box = CGRect(x: x - wide / 2, y: foot - tall, width: wide, height: tall)
    return Path(roundedRect: box, cornerRadius: CGFloat(min(round, wide / 2, tall / 2)), style: .continuous)
  }
}

/// Green is what’s come in or is left, and pink what’s gone: as they’re drawn on Library’s Money.
enum PurseInk {
  static let came = two(0x12a56a, 0x2fd07a)
  static let went = two(0xe0457f, 0xff6f9f)
  /// Whoever a bill’s shared with, beside gold for whoever’s looking. White’s read on both.
  static let theirs = two(0x6f52e4, 0x7a62ea)
  /// The third, the fourth and on, which go round again.
  static let others: [Color] = [theirs, two(0x0f7f86, 0x178f97), two(0xb0427e, 0xbb4d89), two(0x3d6fc4, 0x4778cc)]

  private static func two(_ light: UInt32, _ dark: UInt32) -> Color {
    Color(uiColor: UIColor { traits in
      let h = traits.userInterfaceStyle == .dark ? dark : light
      return UIColor(red: CGFloat((h >> 16) & 0xff) / 255, green: CGFloat((h >> 8) & 0xff) / 255, blue: CGFloat(h & 0xff) / 255, alpha: 1)
    })
  }
}
