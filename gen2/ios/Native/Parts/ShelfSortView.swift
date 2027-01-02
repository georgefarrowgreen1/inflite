import SwiftUI

/// One colour of the strip by itself: what’s gone on it so far, day by day, and the last time for comparison. The glass goes along it as it does along the month, saying how much it was by then.
struct ShelfSortLine: View {
  let sort: ShelfSort
  /// How many days the month is.
  let long: Int
  /// The line’s pressed: back to the month.
  let back: () -> Void
  /// The day the glass is on. Nil: today.
  @State private var held: Int?
  @State private var isHeld = false
  @State private var rest = FitsRest()
  @ScaledMetric(relativeTo: .title3) private var size: CGFloat = 19
  @ScaledMetric(relativeTo: .footnote) private var small: CGFloat = 13
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.pageShows) private var shows
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  private var ink: Color {
    guard let its = sort.ink else { return ShelfInk.grey }
    return FitsInk.of(its, scheme)
  }
  private var last: Int { max(0, sort.days.count - 1) }

  var body: some View {
    VStack(alignment: .leading, spacing: 13) {
      words
      if sort.days.count > 1 { picture }
    }
    .sensoryFeedback(.selection, trigger: held) { _, _ in isHeld }
    .task(id: rest) { if await rest.isOver, !isHeld { withAnimation(still ? nil : .spring(response: 0.5, dampingFraction: 0.82)) { held = nil } } }
    .onChange(of: shows) { _, now in if !now { held = nil } }
    .onChange(of: sort) { _, _ in held = nil }
  }

  private var words: some View {
    ZStack(alignment: .topLeading) {
      // (as much room as the longest takes, so that nothing under it moves with a finger)
      Text(sort.says).font(.system(size: size, weight: .semibold)).opacity(held == nil ? 1 : 0).accessibilityHidden(true, isEnabled: held != nil)
      ForEach(Array(sort.longest.enumerated()), id: \.offset) { Text($1).font(.system(size: size, weight: .semibold)).monospacedDigit() }.hidden().accessibilityHidden(true)
      if let held, sort.at.indices.contains(held) { Text(sort.at[held]).font(.system(size: size, weight: .semibold)).monospacedDigit() }
    }
    .foregroundStyle(Ink.soft)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, minHeight: 24, alignment: .topLeading)
    .padding(.horizontal, FitsRoom.side)
  }

  private var picture: some View {
    let tall = FitsSums.tall(ShelfSpots.large, room: hand?.tall ?? 700, isLow: high == .compact), whole = sort.long(in: long)
    return GeometryReader { room in
      laid(line(sort.days, whole, Double(room.size.width), tall), sort.was.map { line($0, whole, Double(room.size.width), tall) }, wide: Double(room.size.width), tall: tall)
    }
    .frame(height: CGFloat(tall))
    .fitsKeeps("money:sort")
    .padding(.horizontal, -Room.side)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(sort.value) \(sort.says)")
    .accessibilityValue(sort.at.indices.contains(held ?? last) ? sort.at[held ?? last] : "")
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: held = min(last, (held ?? last) + 1)
      case .decrement: held = max(0, (held ?? last) - 1)
      @unknown default: break
      }
    }
  }
  private func line(_ parts: [Double], _ long: Int, _ wide: Double, _ tall: Double) -> PurseSums {
    ShelfSpots.line(parts: parts, long: long, bills: [], last: nil, zero: nil, wide: wide, isSmall: false, tall: tall)
  }

  private func laid(_ sums: PurseSums, _ was: PurseSums?, wide: Double, tall: Double) -> some View {
    let at = sums.x(min(held ?? last, sums.today))
    return ZStack(alignment: .topLeading) {
      ShelfMonthShade(sums: sums, ink: ink)
      ShelfSlideGlass(wide: wide, tall: CGFloat(tall), isHeld: isHeld, x: at).allowsHitTesting(false)
      if let was { before(was, sums, wide: wide) }
      PurseLine(sums: sums, isShade: false).stroke(ink, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
      ShelfSlideDot(sums: sums, x: at, ink: ink).allowsHitTesting(false)
    }
    .contentShape(Rectangle())
    .modifier(Slid { x in
      isHeld = x != nil
      if let x { goes(Double(x), sums) } else { rest.begins(0.9) }
    })
    .onTapGesture { back() }
  }
  /// The last time, and its name at its end, on the side of it that this time isn’t.
  @ViewBuilder private func before(_ was: PurseSums, _ sums: PurseSums, wide: Double) -> some View {
    let end = was.parts.last ?? 0, now = sums.parts.last ?? 0, y = ShelfSpots.beside(was.y(end), isOver: end >= now, tall: was.height - PurseSums.top)
    PurseLine(sums: was, isShade: false).stroke(ShelfInk.grey, style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round, dash: [0.1, 8]))
    if let name = sort.wasName {
      Text(name)
        .font(.system(size: min(small, 20), weight: .semibold))
        .foregroundStyle(Ink.soft)
        .lineLimit(1)
        .fixedSize()
        .frame(width: CGFloat(wide) - Room.side - FitsRoom.side, alignment: .trailing)
        .offset(y: CGFloat(y))
        .allowsHitTesting(false)
    }
  }

  private func goes(_ x: Double, _ sums: PurseSums) {
    guard case .day(let now)? = sums.near(x), now != held else { return }
    withAnimation(still ? nil : .interactiveSpring(response: 0.18, dampingFraction: 0.86)) { held = now }
  }
}

/// What it was made of, the newest first. One that’s pressed can be put in another sort.
struct ShelfSortRows: View {
  let sort: ShelfSort
  @Environment(Native.self) private var native

  var body: some View {
    VStack(spacing: 0) {
      ForEach(sort.rows) { row in
        if row.id != sort.rows.first?.id { ShelfRule() }
        ShelfRow(row.title, text: row.when, says: "\(row.title), \(row.amount), \(row.when)", does: { native.press("sort:\(row.id)") }) { EmptyView() } end: { ShelfCash(text: row.amount) }
          .accessibilityHint("Changes what it’s put with")
      }
      if let more = sort.more {
        if !sort.rows.isEmpty { ShelfRule() }
        ShelfRow(more.title, says: more.title, does: { native.open(more.href) }) { EmptyView() } end: { ShelfArrow() }
      }
      if let note = sort.note, !note.isEmpty {
        Text(note).font(.subheadline).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, FitsRoom.side).padding(.top, 8).padding(.bottom, 16)
      }
    }
  }
}
