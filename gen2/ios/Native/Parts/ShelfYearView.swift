import SwiftUI

/// The year: each month as tall as what it kept, over one line, or hanging under it where more went out than came in. Glass on this month, which a finger takes to any other.
struct ShelfYearBars: View {
  let year: ShelfYear
  /// The one that’s being read. Nil: this month, and nothing’s asked.
  @State private var on: Int?
  @State private var isHeld = false
  @State private var rest = FitsRest()
  @ScaledMetric(relativeTo: .title3) private var size: CGFloat = 19
  @ScaledMetric(relativeTo: .footnote) private var small: CGFloat = 13
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.pageShows) private var shows
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  private var count: Int { year.months.count }
  private var at: Int { min(max(0, on ?? year.now), count - 1) }

  var body: some View {
    VStack(alignment: .leading, spacing: 13) {
      words
      picture
    }
    .sensoryFeedback(.selection, trigger: at) { _, _ in isHeld }
    .task(id: rest) { if await rest.isOver, !isHeld { withAnimation(still ? nil : Animation.small) { on = nil } } }
    .onChange(of: shows) { _, now in if !now { on = nil } }
    .onChange(of: year) { _, _ in on = nil }
  }

  private var words: some View {
    ZStack(alignment: .topLeading) {
      // (as much room as the longest of them takes, so that nothing under it moves with a finger)
      ForEach(longest) { ShelfWas(its: told($0)) }.hidden().accessibilityHidden(true)
      if on != nil { ShelfWas(its: told(year.months[at])) } else {
        Text(year.says).font(.system(size: size, weight: .semibold)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
      }
    }
    .frame(maxWidth: .infinity, minHeight: 24, alignment: .topLeading)
    .padding(.horizontal, FitsRoom.side)
  }
  private func told(_ one: ShelfYear.Month) -> ShelfTold { ShelfTold(what: one.text, when: one.title) }
  private var longest: [ShelfYear.Month] { Array(year.months.sorted { $0.title.count + $0.text.count > $1.title.count + $1.text.count }.prefix(3)) }

  private var picture: some View {
    let tall = FitsSums.tall(ShelfSpots.large, room: hand?.tall ?? 700, isLow: high == .compact), names = Double(min(small, 20)) + 8
    return GeometryReader { room in laid(ShelfYearSums(parts: year.months.map(\.part), wide: Double(room.size.width), tall: max(60, tall - names)), names: names) }
      .frame(height: CGFloat(tall))
      .fitsKeeps("money:year")
      .padding(.horizontal, FitsRoom.side)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("The year, a month at a time")
      .accessibilityValue("\(year.months[at].title), \(year.months[at].text)")
      .accessibilityAdjustableAction { way in
        switch way {
        case .increment: on = min(count - 1, at + 1)
        case .decrement: on = max(0, at - 1)
        @unknown default: break
        }
      }
  }

  private func laid(_ sums: ShelfYearSums, names: Double) -> some View {
    let glass = sums.glass(at)
    return ZStack(alignment: .topLeading) {
      // (under the bars, which stay sharp)
      Color.clear
        .frame(width: CGFloat(glass.wide), height: CGFloat(glass.tall))
        .lens(CGFloat(glass.wide / 2), held: isHeld || FitsHand.isHeldForItsPicture)
        .offset(x: CGFloat(glass.x), y: CGFloat(glass.top))
        .allowsHitTesting(false)
      ShelfYearDrawn(months: year.months, sums: sums, scheme: scheme).equatable().frame(height: CGFloat(sums.tall))
      letters(sums).frame(height: CGFloat(names), alignment: .bottom).offset(y: CGFloat(sums.tall))
    }
    .contentShape(Rectangle())
    .modifier(Slid { x in
      isHeld = x != nil
      if let x { goes(Double(x), sums.wide) } else { rest.begins(0.9) }
    })
    .onTapGesture(coordinateSpace: .local) { spot in
      goes(Double(spot.x), sums.wide)
      rest.begins(2.4)
    }
  }
  /// A month’s first letter under each: the one that’s read stands out.
  private func letters(_ sums: ShelfYearSums) -> some View {
    HStack(spacing: 0) {
      ForEach(year.months.indices, id: \.self) { n in
        Text(year.months[n].short)
          .font(.system(size: min(small, 20), weight: n == at ? .bold : .medium))
          .foregroundStyle(n == at ? Ink.main : Ink.soft)
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .frame(maxWidth: .infinity)
      }
    }
  }
  private func goes(_ x: Double, _ wide: Double) {
    guard let to = PlanSums.under(x, wide: wide, count: count), to != on else { return }
    withAnimation(still ? nil : Animation.small) { on = to }
  }
}

/// (by itself, so that a finger going along it doesn’t have it drawn again)
private struct ShelfYearDrawn: View, Equatable {
  let months: [ShelfYear.Month]
  let sums: ShelfYearSums
  let scheme: ColorScheme

  var body: some View {
    let its = self
    Canvas { context, size in
      let zero = CGFloat(its.sums.zero)
      context.fill(Path(CGRect(x: 0, y: zero - 0.5, width: size.width, height: 1)), with: .color(FitsInk.ghost))
      for n in its.months.indices { its.draw(n, &context) }
    }
  }

  private func draw(_ n: Int, _ paint: inout GraphicsContext) {
    let one = months[n], bar = sums.bar(n), box = CGRect(x: CGFloat(bar.x), y: CGFloat(bar.top), width: CGFloat(bar.wide), height: CGFloat(bar.tall))
    if bar.isGap {
      paint.fill(Path(ellipseIn: box), with: .color(FitsInk.plain))
      return
    }
    let ink = bar.isUnder ? FitsInk.plain : RoomInk.money, round = min(7, box.width * 0.4, box.height / 2), isGoing = one.going == true
    // (one that isn’t over yet, or that was only seen in part, is paler than one that’s whole)
    let shape = Path(roundedRect: box, cornerRadius: round, style: .continuous)
    var pale = 1.0
    if one.partly == true { pale = 0.5 }
    if isGoing { pale = 0.3 }
    paint.fill(shape, with: .color(ink.opacity(pale)))
    guard isGoing, box.height > 6 else { return }
    let edge = Path(roundedRect: box.insetBy(dx: 1, dy: 1), cornerRadius: max(0, round - 1), style: .continuous)
    paint.stroke(edge, with: .color(ink), style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [3.5, 4]))
  }
}

/// What’s coming up in it, what could be put by for that, and the way back.
struct ShelfYearRows: View {
  let year: ShelfYear
  let back: () -> Void
  @Environment(Native.self) private var native

  var body: some View {
    let ahead = year.ahead ?? []
    VStack(alignment: .leading, spacing: 0) {
      if !ahead.isEmpty {
        Text("Coming up").font(.title3.weight(.bold)).tracking(-0.5).foregroundStyle(Ink.main).padding(.horizontal, FitsRoom.side).padding(.bottom, 2).accessibilityAddTraits(.isHeader)
        ForEach(ahead) { one in
          if one.id != ahead.first?.id { ShelfRule() }
          // (one that’s nowhere of its own only says so)
          if let href = one.href { row(one) { native.open(href) }.grows(href, corner: 14) } else { row(one) {}.allowsHitTesting(false).accessibilityRemoveTraits(.isButton) }
        }
      }
      if let by = year.by { ShelfAsked(offer: by).padding(.top, ahead.isEmpty ? 0 : 22).padding(.bottom, 20) }
      if !ahead.isEmpty || year.by != nil { ShelfRule() }
      ShelfRow(year.back, says: year.back, does: back) { EmptyView() } end: { EmptyView() }
    }
  }

  private func row(_ one: ShelfYear.Ahead, does: @escaping () -> Void) -> some View {
    ShelfRow(one.title, text: one.says, says: "\(one.title), \(one.amount), \(one.says)", does: does) { ShelfHoop() } end: { ShelfCash(text: one.amount) }
  }
}
