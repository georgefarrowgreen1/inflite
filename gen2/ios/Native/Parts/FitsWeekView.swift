import SwiftUI

/// Week: seven bars, easy under hard, with glass on the one that’s being read, and how much of each there’s been.
struct FitsWeekView: View {
  let page: FitsPiece<FitsWeek>
  /// The day that’s been pressed, or slid to. Nil: it’s about the week, and the glass is on today.
  @State private var picked: String?
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ page: FitsPiece<FitsWeek>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      let day = got.days.first { $0.id == picked }
      FitsWeekPicture(got: got, says: page.says, picked: day?.id) { id in withAnimation(still ? nil : Animation.small) { picked = id } }
        .padding(.top, -4)
        .fitsDraws(.week)
      VStack(alignment: .leading, spacing: 14) {
        FitsSay(title: day?.title ?? got.title, text: day.map(Self.line) ?? got.text)
          .contentShape(Rectangle())
          .onTapGesture { if picked != nil { withAnimation(still ? nil : Animation.small) { picked = nil } } }
        if let day {
          // (a rest has nothing to open, and its room stays, so that nothing under it jumps as a finger goes along the days)
          let opens = Self.opens(day, in: got)
          ActButton(Self.act(day))
            .padding(.horizontal, FitsRoom.side)
            .opacity(opens ? 1 : 0)
            .allowsHitTesting(opens)
            .accessibilityHidden(true, isEnabled: !opens)
        }
      }
      FitsUnder(page.now)
      if !got.strips.isEmpty { VStack(alignment: .leading, spacing: 18) { ForEach(got.strips) { FitsStrip(strip: $0) } }.fitsDraws(.week) }
      FitsHead(title: "Open your week") { native.open(got.href) }
    }
    .onChange(of: shows) { _, now in if !now { picked = nil } }
  }

  /// “Tuesday. 38 min easy and 42 min hard.”
  private static func line(_ day: FitsWeek.Day) -> String { day.text.map { "\(day.name). \($0)" } ?? [day.name, day.time].compactMap { $0 }.joined(separator: ", ") }
  /// (a rest goes nowhere but to the week itself, which is at the foot of the page)
  fileprivate static func opens(_ day: FitsWeek.Day, in got: FitsWeek) -> Bool { day.href != got.href }
  private static func act(_ day: FitsWeek.Day) -> Act { Act(id: "open", label: "Open it", href: day.href) }
}

/// The seven days, and the glass on one of them. A finger across them moves it and reads each; lifted, it stays.
private struct FitsWeekPicture: View {
  let got: FitsWeek
  let says: String
  let picked: String?
  let picks: (String) -> Void
  @State private var isHeld = false
  @Environment(Native.self) private var native
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.verticalSizeClass) private var high

  private var today: Int? { got.days.firstIndex { $0.today == true } }
  /// Where the glass is.
  private var on: Int? { got.days.firstIndex { $0.id == picked } ?? today }

  var body: some View {
    let tall = CGFloat(FitsSums.tall(292, room: hand?.tall ?? 700, isLow: high == .compact, least: 136))
    GeometryReader { room in laid(Double(room.size.width), tall: tall) }
      .frame(height: tall)
      .padding(.horizontal, FitsRoom.side)
      .contentShape(Rectangle())
      .fitsKeeps("week")
      .sensoryFeedback(.selection, trigger: picked) { _, now in now != nil }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(says)
      .accessibilityValue(on.map { got.days[$0].says } ?? "")
      .accessibilityAdjustableAction { way in
        guard let on else { return }
        switch way {
        case .increment: if on < 6 { picks(got.days[on + 1].id) }
        case .decrement: if on > 0 { picks(got.days[on - 1].id) }
        @unknown default: break
        }
      }
      .accessibilityAction(named: "Open it") { if let on { native.open(got.days[on].href) } }
      .onAppear { if FitsHand.isHeldForItsPicture { picks(got.days[6].id) } }
  }

  private func laid(_ wide: Double, tall: CGFloat) -> some View {
    // The bars stand in the middle of it, with their times over them and their letters under
    let top: CGFloat = 28, high = tall - 78, foot = top + high, step = wide / 7
    let bars = FitsSums.bars(got.days, tall: Double(high))
    // (the middle of each day’s time, over its bar)
    let times: [CGFloat?] = got.days.enumerated().map { n, day in day.time == nil ? nil : bars.filter { $0.day == n && $0.sort != nil }.map(\.top).min().map { top + CGFloat($0) - 18 } }
    return ZStack(alignment: .topLeading) {
      if let on {
        let its = CGFloat(min(54, step * 1.105)), from = CGFloat(FitsSums.glass(over: times[on].map { Double($0) }))
        Color.clear
          .frame(width: its, height: tall - from)
          .lens(its / 2, held: isHeld || FitsHand.isHeldForItsPicture)
          .offset(x: CGFloat(FitsSums.day(on, wide: wide)) - its / 2, y: from)
      }
      FitsDays(days: got.days).frame(width: CGFloat(wide), height: high).offset(y: top)
      ForEach(Array(got.days.enumerated()), id: \.element.id) { n, day in
        let isOn = n == on, x = CGFloat(FitsSums.day(n, wide: wide))
        if let time = day.time, let y = times[n] {
          FitsDayTime(time: time, isOn: isOn).frame(width: CGFloat(step), height: 18, alignment: .bottom).position(x: x, y: y)
        }
        Text(day.short)
          .font(.subheadline.weight(isOn ? .bold : .semibold))
          .foregroundStyle(isOn ? Ink.main : Ink.soft)
          .fixedSize()
          .position(x: x, y: foot + 22)
      }
    }
    .frame(width: CGFloat(wide), height: tall, alignment: .topLeading)
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    .contentShape(Rectangle())
    .modifier(Slid { x in
      isHeld = x != nil
      if let x { reads(FitsSums.day(under: Double(x), wide: wide)) }
    })
    .onTapGesture(coordinateSpace: .local) { spot in reads(FitsSums.day(under: Double(spot.x), wide: wide)) }
  }

  private func reads(_ day: Int?) {
    guard let day, got.days.indices.contains(day), got.days[day].id != picked else { return }
    picks(got.days[day].id)
  }
}

/// How long it is, over its bar: a little smaller where that’s what it takes, and not at all where even that’s wider than its day.
private struct FitsDayTime: View {
  let time: String
  let isOn: Bool
  @ScaledMetric(relativeTo: .footnote) private var size: CGFloat = 13

  var body: some View {
    ViewThatFits(in: .horizontal) {
      word(size)
      word(max(11, size * 0.85))
      Color.clear.frame(width: 0, height: 0)
    }
    .foregroundStyle(isOn ? Ink.main : Ink.soft)
  }
  private func word(_ size: CGFloat) -> some View { Text(time).font(.system(size: size, weight: .semibold)).monospacedDigit().lineLimit(1).fixedSize() }
}

/// Seven days as bars from one foot, easy under hard, each in its own colour. What’s still to come after today is paler. All’s picture of the week is the same, smaller.
struct FitsDays: View {
  let days: [FitsWeek.Day]
  /// Points to a minute, at the most.
  var most: Double = 1.38
  var wide: Double = 32
  var round: CGFloat = 10
  var gap: Double = 3
  var rest: Double = 20
  @Environment(\.colorScheme) private var scheme
  @Environment(\.fitsDrawn) private var isDrawn

  var body: some View { Bars(days: days, most: most, wide: wide, round: round, gap: gap, rest: rest, scheme: scheme, part: isDrawn ? 1 : 0).accessibilityHidden(true) }

  private struct Bars: View, Animatable {
    let days: [FitsWeek.Day]
    let most: Double
    let wide: Double
    let round: CGFloat
    let gap: Double
    let rest: Double
    let scheme: ColorScheme
    var part: Double
    var animatableData: Double {
      get { part }
      set { part = newValue }
    }

    var body: some View {
      let its = self
      Canvas { context, size in
        let tall = Double(size.height), step = Double(size.width) / 7, wide = min(its.wide, step * 0.8), pale = its.scheme == .dark ? 0.3 : 0.26
        for bar in FitsSums.bars(its.days, tall: tall, most: its.most, gap: its.gap, rest: its.rest) {
          // (they grow from their foot, all together)
          let high = bar.tall * its.part, foot = tall - (tall - bar.top - bar.tall) * its.part
          guard high > 0.5 else { continue }
          let box = CGRect(x: FitsSums.day(bar.day, wide: Double(size.width)) - wide / 2, y: foot - high, width: wide, height: high)
          let path = Path(roundedRect: box, cornerRadius: min(its.round, box.height / 2, box.width / 2), style: .continuous)
          var paint = context
          paint.opacity = bar.isPale ? pale : 1
          paint.fill(path, with: .color(its.ink(bar.sort)))
        }
      }
    }

    private func ink(_ sort: FitsSums.Sort?) -> Color {
      switch sort {
      case .easy?: return FitsInk.of(FitsScale.easy, scheme)
      case .hard?: return FitsInk.of(FitsScale.hard, scheme)
      case .plain?: return FitsInk.plain
      case nil: return FitsInk.ghost
      }
    }
  }
}

/// How much easy there’s been, or hard, of what the week asks. With nothing asked there’s only how much.
private struct FitsStrip: View {
  let strip: FitsWeek.Strip
  @Environment(\.colorScheme) private var scheme
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.dynamicTypeSize) private var type

  private var ink: Color {
    switch strip.id {
    case .easy: return FitsInk.of(FitsScale.easy, scheme)
    case .hard: return FitsInk.of(FitsScale.hard, scheme)
    case .all: return FitsInk.plain
    }
  }
  /// (what isn’t known as easy or hard has a grey track behind its own grey)
  private var track: Color { strip.id == .all ? FitsInk.ghost : ink.opacity(scheme == .dark ? 0.24 : 0.2) }

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    VStack(alignment: .leading, spacing: 8) {
      across {
        Text(strip.label).font(.body.weight(.semibold)).foregroundStyle(Ink.main)
        if !type.isAccessibilitySize { Spacer(minLength: 0) }
        HStack(alignment: .firstTextBaseline, spacing: 4) {
          Text(strip.value).font(.body.weight(.bold)).foregroundStyle(Ink.main)
          if let end = strip.end { Text(end).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .monospacedDigit()
      }
      if let at = strip.at {
        GeometryReader { room in
          let part = CGFloat(RoomsSums.within(at))
          ZStack(alignment: .leading) {
            Capsule().fill(track)
            if part > 0 { Capsule().fill(ink).frame(width: isDrawn ? max(14, room.size.width * part) : 14) }
          }
        }
        .frame(height: 14)
      }
    }
    .padding(.horizontal, FitsRoom.side)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(strip.says)
  }
}
