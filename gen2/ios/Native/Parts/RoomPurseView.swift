import SwiftUI

/// What’s left of the month: the figure, the line down to it, and on by what’s still to be paid. A finger along it says what went out on a day, or what will.
struct RoomPurseView: View {
  let part: RoomPurse
  let id: String
  let hand: RoomHand?
  @State private var held: PurseSums.Spot?
  @State private var drawn = false
  @State private var wide: CGFloat = 390
  @State private var label: CGFloat = 120
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 46
  @Environment(Native.self) private var native
  @Environment(\.isRoomCopy) private var isCopy
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.colorScheme) private var scheme
  @Environment(\.dynamicTypeSize) private var type

  private static let tall: CGFloat = 190
  private var sums: PurseSums {
    PurseSums(parts: part.days.map(\.part), long: part.long, bills: part.bills.map(\.at), last: part.last, zero: part.zero, width: Double(wide), height: Double(Self.tall))
  }
  /// (one that slides in, or that has, is all there already)
  private var isDrawn: Bool { drawn || still || isCopy || hand?.drew.contains(id) == true }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      RoomHead(title: part.title, href: part.href, end: part.end)
      figure
      if part.days.count > 1 { line }
      if !part.bills.isEmpty { bills.padding(.top, part.days.count > 1 ? 4 : 10) }
    }
  }

  private var figure: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        value
        says
      }
      VStack(alignment: .leading, spacing: 2) {
        value
        says
      }
    }
    .padding(.horizontal, 2)
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.about)
  }
  private var value: some View {
    Text(part.value)
      .font(.system(size: min(large, 72), weight: .bold))
      .tracking(-1.4)
      .monospacedDigit()
      .foregroundStyle(Ink.main)
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      .contentTransition(still ? .identity : .numericText())
      .animation(still ? nil : Animation.page, value: part.value)
  }
  private var says: some View { Text(part.says).font(.body).foregroundStyle(Ink.soft) }

  // MARK: The line

  private var line: some View {
    let sums = sums, now = CGPoint(x: CGFloat(sums.x(sums.today)), y: CGFloat(sums.y(sums.parts.last ?? 0)))
    return ZStack(alignment: .topLeading) {
      if let zero = sums.zero { Rectangle().fill(Ink.line).frame(height: 1).offset(y: CGFloat(sums.y(zero))) }
      PurseLine(sums: sums, isShade: true)
        .fill(LinearGradient(colors: [RoomInk.money.opacity(scheme == .dark ? 0.42 : 0.26), RoomInk.money.opacity(0)], startPoint: .top, endPoint: .bottom))
        .opacity(isDrawn ? 1 : 0)
      PurseLine(sums: sums, isShade: false)
        .trim(from: 0, to: isDrawn ? 1 : 0)
        .stroke(RoomInk.money, style: StrokeStyle(lineWidth: 3.2, lineCap: .round, lineJoin: .round))
      ahead(sums, from: now).opacity(isDrawn ? 1 : 0)
      today(at: now)
      if let held { pointed(held, sums) }
    }
    .frame(maxWidth: .infinity, minHeight: Self.tall, maxHeight: Self.tall, alignment: .topLeading)
    .contentShape(Rectangle())
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .modifier(Slid { slide($0) })
    .modifier(RoomKeeps(id: id, hand: isCopy ? nil : hand))
    .padding(.horizontal, -Room.side)
    .padding(.top, 34)
    .sensoryFeedback(.selection, trigger: held) { _, now in now != nil }
    .firstSeen { withAnimation(still ? nil : .easeOut(duration: 0.9)) { drawn = true } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("The month so far")
    .accessibilityValue(told(held ?? .day(sums.today)).map { "\($0.when), \($0.what)" } ?? "")
    .accessibilityAdjustableAction { way in step(way == .increment) }
  }

  private func ahead(_ sums: PurseSums, from now: CGPoint) -> some View {
    ZStack(alignment: .topLeading) {
      if sums.goesOn, let last = sums.last {
        let end = CGPoint(x: CGFloat(sums.x(part: 1)), y: CGFloat(sums.y(last)))
        Path { path in
          path.move(to: now)
          path.addLine(to: end)
        }
        .stroke(RoomInk.money, style: StrokeStyle(lineWidth: 2.4, lineCap: .round, dash: [0.1, 7]))
        Circle().fill(RoomInk.money).frame(width: 9, height: 9).offset(x: end.x - 4.5, y: end.y - 4.5)
        ForEach(Array(part.bills.enumerated()), id: \.element.id) { _, bill in
          if let at = bill.at {
            ring.offset(x: CGFloat(sums.x(part: at)) - 7, y: CGFloat(sums.y(sums.ahead(at))) - 7)
          }
        }
      }
    }
  }
  private var ring: some View {
    Circle().fill(Room.ground).overlay { Circle().strokeBorder(RoomInk.ring, lineWidth: 3) }.frame(width: 14, height: 14)
  }

  private func today(at now: CGPoint) -> some View {
    ZStack {
      Circle().fill(RoomInk.money.opacity(0.28)).frame(width: 30, height: 30)
      Circle().fill(Color.white).overlay { Circle().strokeBorder(RoomInk.money, lineWidth: 3.6) }.frame(width: 17, height: 17)
    }
    .frame(width: 30, height: 30)
    .scaleEffect(isDrawn ? 1 : 0.2)
    .opacity(isDrawn ? 1 : 0)
    .offset(x: now.x - 15, y: now.y - 15)
  }

  /// What the finger’s at: a line down through it, and its words over that.
  @ViewBuilder private func pointed(_ spot: PurseSums.Spot, _ sums: PurseSums) -> some View {
    if let at = point(spot, sums), let words = told(spot) {
      let edge = Room.side, left = min(max(edge, at.x - label / 2), max(edge, wide - edge - label))
      Rectangle().fill(Ink.soft).opacity(0.6).frame(width: 1, height: Self.tall).offset(x: at.x - 0.5)
      Circle().fill(isBill(spot) ? RoomInk.ring : RoomInk.money).overlay { Circle().strokeBorder(Color.white, lineWidth: 3) }.frame(width: 19, height: 19).offset(x: at.x - 9.5, y: at.y - 9.5)
      VStack(spacing: 1) {
        Text(words.what).font(.callout.weight(.bold))
        Text(words.when).font(.footnote).opacity(0.72)
      }
      .monospacedDigit()
      .lineLimit(1)
      .foregroundStyle(scheme == .dark ? Color.black : Color.white)
      .padding(.horizontal, 15)
      .padding(.vertical, 9)
      .background(Ink.main, in: RoundedRectangle(cornerRadius: 17, style: .continuous))
      .fixedSize()
      .dynamicTypeSize(...DynamicTypeSize.xxLarge)
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { label = $0 }
      .offset(x: left, y: -36)
    }
  }

  private func isBill(_ spot: PurseSums.Spot) -> Bool { if case .bill = spot { return true } else { return false } }
  private func point(_ spot: PurseSums.Spot, _ sums: PurseSums) -> CGPoint? {
    switch spot {
    case .day(let i): return sums.parts.indices.contains(i) ? CGPoint(x: CGFloat(sums.x(i)), y: CGFloat(sums.y(sums.parts[i]))) : nil
    case .bill(let i):
      guard part.bills.indices.contains(i), let at = part.bills[i].at else { return nil }
      return CGPoint(x: CGFloat(sums.x(part: at)), y: CGFloat(sums.y(sums.ahead(at))))
    }
  }
  private func told(_ spot: PurseSums.Spot) -> (what: String, when: String)? {
    switch spot {
    case .day(let i): return part.days.indices.contains(i) ? (part.days[i].value, part.days[i].label) : nil
    case .bill(let i): return part.bills.indices.contains(i) ? ("\(part.bills[i].title) \(part.bills[i].amount)", part.bills[i].when) : nil
    }
  }

  private func slide(_ x: CGFloat?) {
    let now = x.flatMap { sums.near(Double($0)) }
    if held != now { withAnimation(now == nil && !still ? .easeOut(duration: 0.2) : nil) { held = now } }
  }
  /// For somebody who can’t slide: the next day, or the one before.
  private func step(_ on: Bool) {
    var at = sums.today
    if case .day(let i) = held { at = i }
    held = .day(min(sums.today, max(0, at + (on ? 1 : -1))))
  }

  // MARK: What’s to be paid

  private func when(_ bill: RoomPurse.Bill) -> some View {
    Text(bill.when).font(.subheadline).foregroundStyle(bill.late == true ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.soft))
  }

  private var bills: some View {
    VStack(spacing: 0) {
      ForEach(part.bills) { bill in
        Button { native.open(bill.href) } label: {
          HStack(spacing: 14) {
            Circle().strokeBorder(RoomInk.ring, lineWidth: 3).frame(width: 14, height: 14)
            if type.isAccessibilitySize {
              VStack(alignment: .leading, spacing: 2) {
                Text(bill.title).font(.body).foregroundStyle(Ink.main)
                Text(bill.amount).font(.body.weight(.bold)).monospacedDigit().foregroundStyle(Ink.main)
                when(bill)
              }
              .multilineTextAlignment(.leading)
              .padding(.vertical, 8)
              Spacer(minLength: 0)
            } else {
              Text(bill.title).font(.body).foregroundStyle(Ink.main).multilineTextAlignment(.leading)
              Spacer(minLength: 6)
              when(bill)
              Text(bill.amount).font(.body.weight(.bold)).monospacedDigit().foregroundStyle(Ink.main)
            }
          }
          .padding(.horizontal, 2)
          .frame(minHeight: 48)
          .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.985))
        .grows(bill.href, corner: 14)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
        if bill.id != part.bills.last?.id { Rectangle().fill(Ink.line).frame(height: 1).padding(.leading, 30).accessibilityHidden(true) }
      }
    }
  }
}

/// The days so far, eased from one to the next so that it’s never higher or lower than they were; or what’s under them. (Library’s Money at 13 has it too)
struct PurseLine: Shape {
  let sums: PurseSums
  let isShade: Bool

  func path(in rect: CGRect) -> Path {
    var path = Path(), last = CGPoint.zero
    for i in sums.parts.indices {
      let to = CGPoint(x: CGFloat(sums.x(i)), y: CGFloat(sums.y(sums.parts[i])))
      if i == 0 { path.move(to: to) } else {
        let middle = (last.x + to.x) / 2
        path.addCurve(to: to, control1: CGPoint(x: middle, y: last.y), control2: CGPoint(x: middle, y: to.y))
      }
      last = to
    }
    if isShade, sums.parts.count > 1 {
      path.addLine(to: CGPoint(x: last.x, y: rect.maxY))
      path.addLine(to: CGPoint(x: 0, y: rect.maxY))
      path.closeSubpath()
    }
    return path
  }
}
