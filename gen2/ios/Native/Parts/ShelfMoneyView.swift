import SwiftUI

/// What’s left of the month, large; the month as a line to slide a finger along; where it went, and what’s to pay.
struct ShelfMoneyView: View {
  private let page: ShelfPiece<ShelfMoney>

  init(_ page: ShelfPiece<ShelfMoney>) { self.page = page }

  var body: some View {
    ShelfLaid(page, hasRows: page.got?.bills.isEmpty == false) {
      Capsule().fill(FitsInk.ghost).frame(height: 5).frame(maxWidth: .infinity, minHeight: 120).padding(.horizontal, -Room.side)
    } inside: { got in
      ShelfBig(value: got.value)
      ShelfMonth(money: got).padding(.top, 3)
      if let spent = got.spent { ShelfSpent(all: spent).padding(.top, 28) }
      bills(got.bills).padding(.top, got.spent == nil ? 22 : 18)
    }
    .shelfDraws(.money)
  }

  private func bills(_ all: [RoomPurse.Bill]) -> some View {
    VStack(spacing: 0) {
      ForEach(all) { bill in
        if bill.id != all.first?.id { ShelfRule() }
        ShelfDue(bill: bill)
      }
    }
  }
}

// MARK: - The month

/// The line, with glass that’s slid along it, and over it what that day was. The large figure never changes: it’s what’s left now. Let go, it rests a moment and goes back to today.
private struct ShelfMonth: View {
  let money: ShelfMoney
  /// The day or the bill the glass is on. Nil: today, and nothing’s asked.
  @State private var held: PurseSums.Spot?
  @State private var isHeld = false
  @State private var rest = FitsRest()
  @ScaledMetric(relativeTo: .title3) private var size: CGFloat = 19
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.pageShows) private var shows
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 13) {
      words
      if money.hasLine { picture }
    }
    .sensoryFeedback(.selection, trigger: held) { _, _ in isHeld }
    .task(id: rest) { if await rest.isOver, !isHeld { goBack() } }
    .onChange(of: shows) { _, now in if !now { held = nil } }
    .onChange(of: money) { _, _ in held = nil }
    .onAppear { if FitsHand.isHeldForItsPicture, money.hasLine { held = .day(min(5, money.days.count - 1)) } }
  }

  // MARK: What it says

  private var words: some View {
    ZStack(alignment: .topLeading) {
      // (as much room as the longest of them takes, so that nothing under it moves with a finger)
      ForEach(Array(longest.enumerated()), id: \.offset) { ShelfWas(its: $1) }.hidden().accessibilityHidden(true)
      if let its = held.flatMap({ told($0) }) { ShelfWas(its: its) } else {
        Text(money.says).font(.system(size: size, weight: .semibold)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
      }
    }
    .frame(maxWidth: .infinity, minHeight: 24, alignment: .topLeading)
    .padding(.horizontal, FitsRoom.side)
  }
  /// (three of them, as the one with the most letters isn’t always the widest)
  private var longest: [ShelfTold] {
    guard money.hasLine else { return [] }
    let all = money.days.indices.compactMap { told(.day($0)) } + money.bills.indices.filter { money.bills[$0].at != nil }.compactMap { told(.bill($0)) }
    return Array(all.sorted { $0.what.count + $0.when.count > $1.what.count + $1.when.count }.prefix(3))
  }

  private func told(_ spot: PurseSums.Spot) -> ShelfTold? {
    switch spot {
    case .day(let n): return money.days.indices.contains(n) ? ShelfTold(what: money.days[n].value, when: money.days[n].label) : nil
    case .bill(let n): return money.bills.indices.contains(n) ? ShelfTold(what: "\(money.bills[n].title) \(money.bills[n].amount)", when: money.bills[n].when) : nil
    }
  }

  // MARK: The line

  private var picture: some View {
    let tall = FitsSums.tall(ShelfSpots.large, room: hand?.tall ?? 700, isLow: high == .compact)
    return GeometryReader { room in laid(money.line(wide: Double(room.size.width), isSmall: false, tall: tall), wide: Double(room.size.width), tall: tall) }
      .frame(height: CGFloat(tall))
      .fitsKeeps("money")
      .padding(.horizontal, -Room.side)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("The month so far")
      .accessibilityValue(told(held ?? .day(money.days.count - 1)).map { "\($0.when), \($0.what)" } ?? "")
      .accessibilityAdjustableAction { way in
        // (it stays where they’ve put it: they’re listening to it)
        let sums = money.line(wide: 390, isSmall: false)
        switch way {
        case .increment: held = ShelfSpots.step(from: held, on: true, sums)
        case .decrement: held = ShelfSpots.step(from: held, on: false, sums)
        @unknown default: break
        }
      }
  }

  private func laid(_ sums: PurseSums, wide: Double, tall: Double) -> some View {
    let at = held.map { place($0, sums) } ?? sums.x(sums.today)
    return ZStack(alignment: .topLeading) {
      ShelfMonthShade(sums: sums)
      // (under the line and its dots, which stay sharp, and over the shade)
      ShelfMonthGlass(wide: wide, tall: CGFloat(tall), isHeld: isHeld || FitsHand.isHeldForItsPicture, x: at)
        .opacity(isDrawn ? 1 : 0)
        .allowsHitTesting(false)
      ShelfMonthLine(sums: sums, bills: money.bills, isSmall: false)
      ShelfMonthDot(sums: sums, x: at).opacity(isDrawn ? 1 : 0).allowsHitTesting(false)
    }
    .contentShape(Rectangle())
    .modifier(Slid { x in
      if let x {
        isHeld = true
        goes(Double(x), sums)
      } else {
        isHeld = false
        rest.begins(0.9)
      }
    })
    .onTapGesture(coordinateSpace: .local) { spot in
      goes(Double(spot.x), sums)
      rest.begins(2.4)
    }
  }
  private func place(_ spot: PurseSums.Spot, _ sums: PurseSums) -> Double {
    switch spot {
    case .day(let n): return sums.x(min(n, sums.today))
    case .bill(let n): return sums.bills.indices.contains(n) ? sums.bills[n].map { sums.x(part: $0) } ?? sums.x(sums.today) : sums.x(sums.today)
    }
  }

  private func goes(_ x: Double, _ sums: PurseSums) {
    guard var now = sums.near(x) else { return }
    // (where what’s ahead isn’t known there’s no line to be on past today)
    if case .bill = now, !sums.goesOn { now = .day(sums.today) }
    guard now != held else { return }
    withAnimation(still ? nil : .interactiveSpring(response: 0.18, dampingFraction: 0.86)) { held = now }
  }
  private func goBack() { withAnimation(still ? nil : .spring(response: 0.5, dampingFraction: 0.82)) { held = nil } }
}

/// What went out, and when that was.
private struct ShelfTold: Equatable {
  var what: String
  var when: String
}
/// The two beside each other, or one under the other where they’re too long for that.
private struct ShelfWas: View {
  let its: ShelfTold

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline, spacing: 8) { words }.lineLimit(1)
      VStack(alignment: .leading, spacing: 1) { words }
    }
    // (there’s always room kept for it, so in the largest words it’s two lines and not five: the line’s next to what’s left)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }
  @ViewBuilder private var words: some View {
    Text(its.what).font(.body.weight(.bold)).tracking(-0.3).foregroundStyle(Ink.main)
    Text(its.when).font(.body).tracking(-0.1).monospacedDigit().foregroundStyle(Ink.soft)
  }
}

extension ShelfMoney {
  /// Its line, set out edge to edge. (Money’s own and All’s)
  func line(wide: Double, isSmall: Bool, tall: Double = ShelfSpots.large) -> PurseSums {
    ShelfSpots.line(parts: days.map(\.part), long: long, bills: bills.map(\.at), last: last, zero: zero, wide: wide, isSmall: isSmall, tall: tall)
  }
}

/// What’s under the line, going from its green to nothing at its foot.
struct ShelfMonthShade: View {
  let sums: PurseSums
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let ink = RoomInk.money.opacity(scheme == .dark ? 0.46 : 0.42)
    PurseLine(sums: sums, isShade: true)
      .fill(LinearGradient(colors: [ink, RoomInk.money.opacity(0)], startPoint: .top, endPoint: .bottom))
      .opacity(isDrawn ? 1 : 0)
  }
}

/// The month as far as today; and dotted from there to what there’ll be at its end, with a ring for each bill that’s on the way.
struct ShelfMonthLine: View {
  let sums: PurseSums
  let bills: [RoomPurse.Bill]
  /// (the one on All, whose dots are smaller)
  let isSmall: Bool
  @Environment(\.fitsDrawn) private var isDrawn

  private var by: CGFloat { isSmall ? 0.8 : 1 }

  var body: some View {
    let now = CGPoint(x: CGFloat(sums.x(sums.today)), y: CGFloat(sums.y(sums.parts.last ?? 0))), dot = 17 * by
    ZStack(alignment: .topLeading) {
      Color.clear
      if let zero = sums.zero { Rectangle().fill(Ink.line).frame(height: 1).offset(y: CGFloat(sums.y(zero))) }
      PurseLine(sums: sums, isShade: false)
        .trim(from: 0, to: isDrawn ? 1 : 0)
        .stroke(RoomInk.money, style: StrokeStyle(lineWidth: isSmall ? 4 : 5, lineCap: .round, lineJoin: .round))
      ahead(now).opacity(isDrawn ? 1 : 0)
      Circle().fill(RoomInk.money).frame(width: dot, height: dot).position(now).opacity(isDrawn ? 1 : 0)
    }
    .allowsHitTesting(false)
  }

  @ViewBuilder private func ahead(_ now: CGPoint) -> some View {
    if sums.goesOn, let last = sums.last {
      let end = CGPoint(x: CGFloat(sums.x(part: 1)), y: CGFloat(sums.y(last)))
      if end.x - now.x > 20 {
        Path { path in
          path.move(to: CGPoint(x: now.x + 14, y: now.y + (end.y - now.y) * 14 / (end.x - now.x)))
          path.addLine(to: end)
        }
        .stroke(RoomInk.money, style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: [0.1, 8]))
      }
      ForEach(bills) { bill in
        if let at = bill.at { ring.position(x: CGFloat(sums.x(part: at)), y: CGFloat(sums.y(sums.ahead(at)))) }
      }
    }
  }
  /// (6.5 to the middle of its line)
  private var ring: some View {
    Circle().fill(Room.ground).overlay { Circle().strokeBorder(RoomInk.ring, lineWidth: 3.6 * by) }.frame(width: 16.6 * by, height: 16.6 * by)
  }
}

/// The glass, drawn in from the edge at either end, so that all of it is seen.
private struct ShelfMonthGlass: View, Animatable {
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
      // (from 8 over it to 6 past its foot)
      Color.clear.frame(width: 46, height: tall + 14).lens(23, held: isHeld).position(x: CGFloat(min(max(x, 25), wide - 25)), y: tall / 2 - 1)
    }
  }
}
/// The dot on the line where the glass is, which goes along its bends. Past today there’s a ring for whatever it’s on, and no dot.
private struct ShelfMonthDot: View, Animatable {
  let sums: PurseSums
  var x: Double
  var animatableData: Double {
    get { x }
    set { x = newValue }
  }

  var body: some View {
    ZStack(alignment: .topLeading) {
      Color.clear
      if x <= sums.x(sums.today) { Circle().fill(RoomInk.money).frame(width: 17, height: 17).position(x: CGFloat(x), y: CGFloat(ShelfSpots.height(sums, at: x))) }
    }
  }
}

// MARK: - Where it went

/// One strip, as long as each was, and what each came to under it.
private struct ShelfSpent: View {
  let all: [ShelfMoney.Spent]
  @ScaledMetric(relativeTo: .footnote) private var small: CGFloat = 14
  @Environment(\.colorScheme) private var scheme

  /// The largest three have a colour each, and what’s left of it is grey.
  private func ink(_ one: ShelfMoney.Spent) -> Color {
    let n = all.firstIndex { $0.id == one.id } ?? 0, inks = [0.04, 0.33, 0.6]
    return one.id == "other" || n >= inks.count ? ShelfInk.grey : FitsInk.of(inks[n], scheme)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 9) {
      GeometryReader { room in
        let whole = max(0.001, all.reduce(0) { $0 + max(0, $1.part) }), wide = Double(room.size.width) - 4 * Double(all.count - 1)
        HStack(spacing: 4) {
          ForEach(all) { one in RoundedRectangle(cornerRadius: 5, style: .continuous).fill(ink(one)).frame(width: CGFloat(max(3, wide * max(0, one.part) / whole))) }
        }
        .frame(width: room.size.width, alignment: .leading)
      }
      .frame(height: 14)
      .accessibilityHidden(true)
      // (in a row, or two to a line, or each on its own)
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .top, spacing: 0) {
          ForEach(all) { one in
            if one.id != all.first?.id { Spacer(minLength: 12) }
            name(one)
          }
        }
        Grid(alignment: .topLeading, horizontalSpacing: 24, verticalSpacing: 12) {
          ForEach(Array(stride(from: 0, to: all.count, by: 2)), id: \.self) { n in
            GridRow {
              name(all[n])
              if n + 1 < all.count { name(all[n + 1]) }
            }
          }
        }
        VStack(alignment: .leading, spacing: 12) { ForEach(all) { name($0) } }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, FitsRoom.side)
  }

  private func name(_ one: ShelfMoney.Spent) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(one.value).font(.body.weight(.bold)).tracking(-0.3).monospacedDigit().foregroundStyle(Ink.main)
      HStack(spacing: 6) {
        Circle().fill(ink(one)).frame(width: 9, height: 9)
        Text(one.label).font(.system(size: small)).foregroundStyle(Ink.soft)
      }
    }
    .lineLimit(1)
    .fixedSize()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(one.label), \(one.value)")
  }
}

// MARK: - What’s to pay

/// A bill. (As `ShelfRow`, with when it’s due in red once that’s gone)
private struct ShelfDue: View {
  let bill: RoomPurse.Bill
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let isLarge = type.isAccessibilitySize, across = isLarge ? AnyLayout(VStackLayout(alignment: .leading, spacing: 3)) : AnyLayout(HStackLayout(spacing: 10))
    Button { native.open(bill.href) } label: {
      HStack(spacing: 14) {
        if !isLarge { ShelfHoop().frame(width: 44, height: 44) }
        across {
          VStack(alignment: .leading, spacing: 1) {
            Text(bill.title).font(.body.weight(.semibold)).tracking(-0.3).foregroundStyle(Ink.main)
            when
          }
          .lineLimit(isLarge ? 4 : 1)
          .multilineTextAlignment(.leading)
          .frame(maxWidth: .infinity, alignment: .leading)
          ShelfCash(text: bill.amount)
        }
      }
      .padding(.horizontal, FitsRoom.side)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, minHeight: 62, alignment: .leading)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(bill.href, corner: 14)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel([bill.title, bill.amount, bill.when].filter { !$0.isEmpty }.joined(separator: ", "))
    .accessibilityAddTraits(.isButton)
  }

  @ViewBuilder private var when: some View {
    if bill.late == true { Text(bill.when).font(.subheadline).foregroundStyle(Look.bad) } else { Text(bill.when).font(.subheadline).foregroundStyle(Ink.soft) }
  }
}
