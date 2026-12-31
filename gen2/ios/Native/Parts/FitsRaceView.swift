import SwiftUI

/// Race: how long there is, every week until it as tall as it’s long, and the time they’d do.
struct FitsRaceView: View {
  let page: FitsPiece<FitsRace>
  @Environment(Native.self) private var native
  init(_ page: FitsPiece<FitsRace>) { self.page = page }

  var body: some View {
    FitsLaid(page) { got in
      if got.days != nil || !got.weeks.isEmpty {
        VStack(alignment: .leading, spacing: 12) {
          if let days = got.days { FitsDaysToGo(days: days) }
          if !got.weeks.isEmpty { FitsRaceWeeks(got: got).fitsDraws(.race) }
        }
      }
      if let href = got.href {
        Button { native.open(href) } label: { FitsSay(title: got.title, text: got.text).contentShape(Rectangle()) }
          .buttonStyle(Pressing(small: 0.99))
          .grows(href)
          .accessibilityAddTraits(.isHeader)
      } else { FitsSay(title: got.title, text: got.text) }
      FitsUnder(page.now)
      if let times = got.times, !times.isEmpty { FitsRaceTimes(times: times).fitsDraws(.race) }
    }
  }
}

private struct FitsDaysToGo: View {
  let days: FitsFig
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 84
  @ScaledMetric(relativeTo: .title3) private var small: CGFloat = 19

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 9) {
      Text(days.value).font(.system(size: large, weight: .semibold)).tracking(-5).monospacedDigit().foregroundStyle(Ink.main)
      Text(days.label).font(.system(size: small, weight: .semibold)).foregroundStyle(Ink.soft)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.5)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    // (figures so large have as much again over them as they need)
    .padding(.vertical, -9)
    .padding(.horizontal, FitsRoom.side)
    .accessibilityElement(children: .combine)
  }
}

/// Each week, what’s done whole and what’s to come paler, with glass on this one. A finger across them takes it to any other, and what that one is comes under them.
private struct FitsRaceWeeks: View {
  let got: FitsRace
  /// The one that’s being read. Nil: this week.
  @State private var on: Int?
  @State private var isHeld = false
  @State private var rest = FitsRest()
  @ScaledMetric(relativeTo: .footnote) private var size: CGFloat = 14
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.colorScheme) private var scheme
  @Environment(\.pageShows) private var shows
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.verticalSizeClass) private var high
  @Environment(\.accessibilityReduceMotion) private var still

  /// (never past the end of them, though they may have changed under a finger)
  private var at: Int { min(on ?? got.now, got.weeks.count - 1) }
  private var tall: CGFloat { CGFloat(FitsSums.tall(246, room: hand?.tall ?? 700, isLow: high == .compact) - 24) }

  var body: some View {
    let wide = min(Double(Room.widest), hand?.wide ?? 390) - Double(Room.side + FitsRoom.side) * 2
    VStack(alignment: .leading, spacing: 14) {
      GeometryReader { room in laid(Double(room.size.width)) }.frame(height: tall)
      ZStack(alignment: .topLeading) {
        // (as much room as the longest takes, so that nothing under it moves with a finger)
        if let long = got.weeks.max(by: { $0.title.count + $0.text.count < $1.title.count + $1.text.count }) { FitsCentred(x: 0) { FitsSpot(title: long.title, text: long.text, size: size) }.hidden() }
        if on == nil { names(wide) } else {
          FitsCentred(x: CGFloat(FitsLines.week(at, count: got.weeks.count, wide: wide))) { FitsSpot(title: got.weeks[at].title, text: got.weeks[at].text, size: size) }
        }
      }
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
    .padding(.horizontal, FitsRoom.side)
    .sensoryFeedback(.selection, trigger: at) { _, _ in isHeld }
    .task(id: rest) { if await rest.isOver, !isHeld { withAnimation(still ? nil : Animation.small) { on = nil } } }
    .onChange(of: shows) { _, now in if !now { on = nil } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("The weeks")
    .accessibilityValue(FitsLines.spoken(got.weeks[at].says))
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: on = min(got.weeks.count - 1, at + 1)
      case .decrement: on = max(0, at - 1)
      @unknown default: break
      }
    }
  }

  private func laid(_ wide: Double) -> some View {
    let its = FitsRaceBars(weeks: got.weeks, now: got.now, scheme: scheme), bar = its.box(at, wide: wide, tall: Double(tall)), glass = max(23, bar.width + 10.5)
    return ZStack(alignment: .topLeading) {
      // (under the bars, which stay sharp)
      Color.clear
        .frame(width: glass, height: bar.height + 24)
        .lens(glass / 2, held: isHeld || FitsHand.isHeldForItsPicture)
        .offset(x: bar.midX - glass / 2, y: bar.minY - 12)
        .opacity(isDrawn ? 1 : 0)
        .allowsHitTesting(false)
      its.equatable().scaleEffect(y: isDrawn ? 1 : 0.02, anchor: .bottom)
    }
    .contentShape(Rectangle())
    .modifier(Slid { x in
      isHeld = x != nil
      if let x { goes(x, wide) } else { rest.begins(0.9) }
    })
    .onTapGesture(coordinateSpace: .local) { spot in
      goes(spot.x, wide)
      rest.begins(2.4)
    }
    .fitsKeeps("race")
  }
  private func goes(_ x: CGFloat, _ wide: Double) {
    guard let to = PlanSums.under(Double(x), wide: wide, count: got.weeks.count), to != on else { return }
    withAnimation(still ? nil : Animation.small) { on = to }
  }

  /// What each stretch of them is for, under where it begins. The one they’re in stands out.
  private func names(_ wide: Double) -> some View {
    let marks = got.phases, now = marks.lastIndex { $0.at <= got.now }, step = wide / Double(max(1, got.weeks.count))
    let at = FitsLines.names(marks.map { (at: step * Double($0.at), wide: FitsWords.wide($0.label, size, .bold)) }, wide: wide)
    return ZStack(alignment: .topLeading) {
      ForEach(marks.indices, id: \.self) { n in
        if let x = at[n] {
          Text(marks[n].label)
            .font(.system(size: size, weight: n == now ? .bold : .semibold))
            .foregroundStyle(n == now ? Ink.main : Ink.soft)
            .lineLimit(1)
            .fixedSize()
            .offset(x: CGFloat(x))
        }
      }
    }
  }
}

/// (by itself, so that a finger going along it doesn’t have it drawn again)
private struct FitsRaceBars: View, Equatable {
  let weeks: [FitsRace.Week]
  let now: Int
  let scheme: ColorScheme

  /// One of them, from the foot up. A week with nothing in it still has its place.
  func box(_ at: Int, wide: Double, tall: Double) -> CGRect {
    let bar = FitsLines.weekWide(weeks.count, wide: wide), most = max(1, weeks.map(\.minutes).max() ?? 1), high = max(4, RoomsSums.within(weeks[at].minutes / most) * tall)
    return CGRect(x: FitsLines.week(at, count: weeks.count, wide: wide) - bar / 2, y: tall - high, width: bar, height: high)
  }

  var body: some View {
    let its = self
    Canvas { context, size in
      let pale = its.scheme == .dark ? 0.34 : 0.3
      for n in its.weeks.indices {
        let box = its.box(n, wide: Double(size.width), tall: Double(size.height))
        var paint = context
        paint.opacity = n <= its.now ? 1 : pale
        // (nobody said what sort of week it was: the ghost’s grey, darker)
        let ink = its.weeks[n].phase.map { FitsInk.of(FitsScale.of($0), its.scheme) } ?? FitsInk.plain
        paint.fill(Path(roundedRect: box, cornerRadius: min(8, box.width * 0.4, box.height / 2), style: .continuous), with: .color(ink))
      }
    }
  }
}

/// How long it’d take as they are, and what they’re after, at the ends of one line. Only the one is a figure by itself.
private struct FitsRaceTimes: View {
  let times: [FitsRace.Time]
  @Environment(\.colorScheme) private var scheme
  @Environment(\.fitsDrawn) private var isDrawn
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    Group {
      if times.count == 2, !type.isAccessibilitySize { line(times[0], times[1]) } else {
        VStack(alignment: .leading, spacing: 14) {
          ForEach(times.indices, id: \.self) { n in
            VStack(alignment: .leading, spacing: 1) {
              Text(times[n].value).font(.title2.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main)
              Text(times[n].label).font(.subheadline).foregroundStyle(Ink.soft)
              if let text = times[n].text { Text(text).font(.subheadline).foregroundStyle(Ink.soft) }
            }
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .padding(.horizontal, FitsRoom.side)
    .accessibilityElement(children: .ignore)
    // “As you are, 7 hours 55. Your goal, 7 hours 20. It asks for 12 watts more.”
    .accessibilityLabel(times.map { FitsLines.spoken("\($0.label), \($0.value)") + ($0.text.map { ". \(FitsLines.spoken($0))" } ?? "") }.joined(separator: ". "))
  }

  private func line(_ now: FitsRace.Time, _ goal: FitsRace.Time) -> some View {
    VStack(spacing: 8) {
      HStack(spacing: 10) {
        Text(now.value)
        Spacer(minLength: 0)
        Text(goal.value)
      }
      .font(.title3.weight(.bold))
      .tracking(-0.4)
      .monospacedDigit()
      .foregroundStyle(Ink.main)
      ZStack {
        Capsule().fill(FitsInk.along(FitsScale.easy, 0.96, scheme)).frame(height: 12).scaleEffect(x: isDrawn ? 1 : 0.06, anchor: .leading)
        HStack(spacing: 0) {
          end(FitsScale.easy)
          Spacer(minLength: 0)
          end(0.96).opacity(isDrawn ? 1 : 0)
        }
      }
      HStack(alignment: .firstTextBaseline, spacing: 16) {
        Text(now.label)
        Spacer(minLength: 0)
        VStack(alignment: .trailing, spacing: 1) {
          Text(goal.label)
          if let text = goal.text { Text(text) }
        }
        .multilineTextAlignment(.trailing)
      }
      .font(.subheadline)
      .foregroundStyle(Ink.soft)
    }
    .fixedSize(horizontal: false, vertical: true)
  }
  /// (a dot with a ring of the ground round it, out as far as the line is)
  private func end(_ hue: Double) -> some View { Circle().fill(FitsInk.of(hue, scheme)).frame(width: 16, height: 16).padding(3).background(Room.ground, in: Circle()).padding(.horizontal, -2) }
}
