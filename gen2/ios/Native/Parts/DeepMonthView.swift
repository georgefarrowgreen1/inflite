import SwiftUI

/// A month of training, a row to each week: how much there is each day, and how hard. A session that’s to come can be held and carried to another day. The day under it opens up, and what it would be up against is said there and then.
struct DeepMonthView: View {
  private let part: DeepMonthPart
  private let id: String
  /// The day that’s been pressed, until the web says the same.
  @State private var mine: String?
  @State private var held: Held?
  @State private var finger = MonthFinger()
  /// Put down, and on its way to being so.
  @State private var moved: Moved?
  @State private var wide: CGFloat = 358
  @State private var spot = SunSpot()
  @State private var bubble: CGFloat = 52
  @ScaledMetric(relativeTo: .footnote) private var head: CGFloat = 30
  @ScaledMetric(relativeTo: .footnote) private var row: CGFloat = 60
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.colorScheme) private var scheme

  private struct Held: Equatable {
    var from: DeepMonthPart.Day
    var over: DeepMonthPart.Day?
  }
  private struct Moved: Equatable {
    var from: DeepMonthPart.Day
    var to: String
  }

  init(part: DeepMonthPart, id: String) {
    self.part = part
    self.id = id
  }

  private var on: String? { mine ?? part.on }

  var body: some View {
    VStack(spacing: 0) {
      ForEach(part.weeks) { week in
        name(week).frame(height: head)
        HStack(spacing: 0) { ForEach(week.days) { day in cell(day) } }.frame(height: row)
      }
    }
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
    .onGeometryChange(for: CGPoint.self) { $0.frame(in: .global).origin } action: { spot.origin = $0 }
    .contentShape(Rectangle())
    .onTapGesture { place in if let day = day(place) { pick(day) } }
    .gesture(DayHold(point: { carry($0) }, began: { _ in }, moved: { _ in }, ended: { drop($0) }))
    .overlay(alignment: .topLeading) { carried }
    .overlay(alignment: .topLeading) { says }
    // (its days would be too wide for the phone in the very largest words, and each is said in full under it)
    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    .sensoryFeedback(.selection, trigger: mine) { _, now in now != nil }
    .sensoryFeedback(.impact(weight: .medium), trigger: held?.from.day) { _, now in now != nil }
    .sensoryFeedback(.selection, trigger: held?.over?.day) { _, _ in held != nil }
    .onChange(of: part) { _, _ in
      mine = nil
      withAnimation(still ? nil : Animation.small) { moved = nil }
    }
    .onChange(of: shows) { _, _ in held = nil }
  }

  // MARK: - Each week, and each day

  private func name(_ week: DeepMonthPart.Week) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Text(week.label).foregroundStyle(Ink.soft).frame(maxWidth: .infinity, alignment: .leading)
      if let end = week.end { Text(end).monospacedDigit().foregroundStyle(Ink.soft) }
    }
    .font(.footnote.weight(.medium))
    .lineLimit(1)
    .minimumScaleFactor(0.8)
    .padding(.horizontal, FitsRoom.side)
    .frame(maxHeight: .infinity, alignment: .bottom)
    .padding(.bottom, 2)
    .overlay(alignment: .top) { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.horizontal, FitsRoom.side) }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }

  /// What’s drawn of that day: what’s just been carried is where it was put.
  private func drawn(_ day: DeepMonthPart.Day) -> DeepMonthPart.Day? {
    if let moved, moved.to == day.day { return moved.from }
    if day.day == moved?.from.day || day.day == held?.from.day { return nil }
    return day.part == nil ? nil : day
  }
  private func cell(_ day: DeepMonthPart.Day) -> some View {
    let isOver = held?.over?.day == day.day
    return DeepMonthCell(day: day, its: drawn(day), isOn: held == nil && on == day.day, isOver: isOver)
      .animation(still ? nil : Animation.small, value: isOver)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(day.said)
      .accessibilityAddTraits(on == day.day ? [.isButton, .isSelected] : .isButton)
      .accessibilityAction { pick(day) }
      .accessibilityActions {
        if day.carry != nil { ForEach(HandSums.places(part, from: day)) { to in Button("Move to \(to.name)") { put(day, to) } } }
      }
  }

  // MARK: - What’s carried

  @ViewBuilder private var carried: some View {
    if let held { MonthCarried(finger: finger, ink: LensInk.of(held.from.ink, scheme), wide: max(4, wide / 7 - 10), tall: max(12, CGFloat(held.from.part ?? 0) * (row - 26)), still: still) }
  }
  /// Over the week it’d go in, so that no finger’s on it.
  @ViewBuilder private var says: some View {
    if let held, let over = held.over, let place = HandSums.place(part, of: over.day) {
      let its = HandSums.over(held.from, over), top = CGFloat(place.week) * (head + row) + head
      VStack(spacing: 2) {
        Text(its.says).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main)
        if let clash = its.clash { Text(clash).font(.footnote).foregroundStyle(Ink.main).multilineTextAlignment(.center) }
      }
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, 16)
      .padding(.vertical, 9)
      .lens(20, held: true)
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { bubble = $0 }
      .frame(maxWidth: .infinity)
      // (the finger and what’s over it are about as tall as a week)
      .offset(y: top - row - bubble)
      .allowsHitTesting(false)
      .transition(.opacity)
      .accessibilityHidden(true)
    }
  }

  // MARK: - A finger

  private func day(_ at: CGPoint) -> DeepMonthPart.Day? { HandSums.day(part, x: Double(at.x), y: Double(at.y), wide: Double(wide), head: Double(head), row: Double(row)) }
  private func pick(_ day: DeepMonthPart.Day) {
    guard day.day != on else { return }
    withAnimation(still ? nil : Animation.small) { mine = day.day }
    native.press(id, value: day.day)
  }
  private func carry(_ point: CGPoint) {
    let at = CGPoint(x: point.x - spot.origin.x, y: point.y - spot.origin.y)
    guard let now = held else {
      guard moved == nil, let day = day(at), day.carry != nil else { return }
      finger.at = at
      withAnimation(still ? nil : Animation.small) { held = Held(from: day) }
      return
    }
    // (only what’s carried goes with every step of a finger. The month itself is drawn again as it comes to another day)
    finger.at = at
    let under = day(at), over = HandSums.lands(now.from, under) ? under : nil
    if over != now.over { held?.over = over }
  }
  private func drop(_ isDone: Bool) {
    guard let was = held else { return }
    withAnimation(still ? nil : Animation.small) { held = nil }
    if isDone, let over = was.over { put(was.from, over) }
  }
  private func put(_ from: DeepMonthPart.Day, _ to: DeepMonthPart.Day) {
    guard let card = from.carry else { return }
    let now = Moved(from: from, to: to.day)
    withAnimation(still ? nil : Animation.page) { moved = now }
    // (as the week’s skyline tells it: the web moves it, or asks first)
    native.press("carry", value: "\(card) \(to.day)")
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 5_000_000_000)
      if moved == now { withAnimation(still ? nil : Animation.small) { moved = nil } }
    }
  }
}

/// Where the finger is, for what’s under it alone.
@MainActor @Observable private final class MonthFinger {
  var at: CGPoint = .zero
}
private struct MonthCarried: View {
  let finger: MonthFinger
  let ink: Color
  let wide: CGFloat
  let tall: CGFloat
  let still: Bool

  var body: some View {
    RoundedRectangle(cornerRadius: 7, style: .continuous)
      .fill(ink)
      .frame(width: wide, height: tall)
      .scaleEffect(still ? 1 : 1.18)
      .shadow(color: Color.black.opacity(0.22), radius: 12, y: 6)
      .offset(x: finger.at.x - wide / 2, y: finger.at.y - tall - 10)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// A day of it: its number, and a block as tall as there is of it.
private struct DeepMonthCell: View {
  let day: DeepMonthPart.Day
  /// The one whose session’s drawn here.
  let its: DeepMonthPart.Day?
  let isOn: Bool
  let isOver: Bool
  @Environment(\.colorScheme) private var scheme

  private var ink: AnyShapeStyle {
    if day.today == true { return AnyShapeStyle(Glow.words) }
    return AnyShapeStyle(day.past == true || day.out == true ? Ink.soft : Ink.main)
  }

  var body: some View {
    VStack(spacing: 3) {
      Text(String(day.n)).font(.footnote.weight(day.today == true ? .heavy : .medium)).monospacedDigit().foregroundStyle(ink).lineLimit(1).minimumScaleFactor(0.7)
      GeometryReader { room in
        ZStack(alignment: .bottom) {
          Color.clear
          if day.race == true { Glyph("flag", size: 17).foregroundStyle(Glow.words).frame(maxHeight: .infinity) } else if let its {
            // (what’s done is as it was; what’s to come is paler)
            RoundedRectangle(cornerRadius: 7, style: .continuous)
              .fill(LensInk.of(its.ink, scheme, lit: its.done == true || its.today == true ? 1 : 0.45))
              .frame(height: max(6, room.size.height * CGFloat(min(1, max(0, its.part ?? 0)))))
          } else { Capsule().fill(Ink.fill).frame(height: 4) }
        }
      }
    }
    .padding(.horizontal, 5)
    .padding(.top, 4)
    .padding(.bottom, 6)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background { if isOn { RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Room.paper).shadow(color: Color.black.opacity(scheme == .dark ? 0 : 0.08), radius: 10, y: 4) } }
    .background { if isOver { Color.clear.lens(16, held: true).padding(.horizontal, -5).padding(.vertical, -6) } }
  }
}
