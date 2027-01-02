import SwiftUI
import UIKit

/// Any of the parts in Sums/NearBits.swift.
struct NearMoreView: View {
  let part: NearMore
  let id: String

  var body: some View {
    switch part {
    case .day(let its): NearDayView(part: its)
    case .warn(let its): NearWarnView(part: its)
    case .yes(let its): NearYesView(part: its)
    case .way(let its): NearWayView(part: its)
    case .add(let its): NearAddView(part: its)
    case .order(let its): NearOrderView(part: its)
    case .month(let its): NearMonthView(part: its, id: id)
    }
  }
}

/// One day of weather over the lake: how warm it gets, what the forecast says of it, and its hours as one line from one side of the phone to the other. A finger along that is what the glass over it says,
/// and how the lake is.
struct NearDayView: View {
  let part: NearDayPart
  @State private var what: SkyDayCard.What = .temp
  /// The stop a finger’s been to. Nil: where it opens.
  @State private var at: Int?
  @Environment(Stage.self) private var stage
  @Environment(\.paperLook) private var look
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Group {
        NearHeat(high: part.high, low: part.low)
        FitsSay(title: part.title, text: part.text).padding(.top, 2)
      }
      // (as the weather’s own front page has it)
      .shadow(color: SkyInk.night.opacity(look == .full ? 0.5 : 0), radius: 10, y: 1)
      if part.stops.count > 1 {
        NearSees(what: $what).padding(.top, 18)
        NearHours(part: part, what: what, at: $at).padding(.top, 20).padding(.horizontal, -Room.side)
      } else { nothing }
      if let none = part.none, !part.stops.isEmpty { Text(none).font(.subheadline).foregroundStyle(Ink.soft).padding(.horizontal, FitsRoom.side).padding(.top, 10) }
      NearFacts(facts: part.facts).padding(.top, 26)
      if let sun = part.sun { NearSun(sun: sun).padding(.top, 28) }
    }
    .onChange(of: at) { _, _ in lights() }
    .onChange(of: part.turn.label) { _, _ in
      at = nil
      lights()
    }
    .onChange(of: shows, initial: true) { _, _ in lights() }
  }

  /// The lake’s as it is at the hour that’s looked at.
  private func lights() {
    guard shows, look == .full else { return }
    let stop = at ?? part.home
    let to: Double? = part.stops.indices.contains(stop) ? part.lake + part.stops[stop].at : part.lake > 0 ? part.lake + 13 : nil
    if stage.hour != to { stage.hour = to }
  }

  @ViewBuilder private var nothing: some View {
    if let none = part.none {
      VStack(alignment: .leading, spacing: 10) {
        Text(none).font(.body).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
        if let again = part.again { ActsRow(acts: [again]) }
      }
      .padding(.horizontal, FitsRoom.side)
      .padding(.top, 22)
    } else {
      // (as tall as they’ll be)
      ProgressView().frame(maxWidth: .infinity, minHeight: 268).accessibilityLabel("Its hours are on their way")
    }
  }
}

/// How warm it gets, as large as anything in InFlite, and how cold beside it.
private struct NearHeat: View {
  let high: String
  let low: String
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 128
  @ScaledMetric(relativeTo: .title) private var small: CGFloat = 46
  @Environment(\.verticalSizeClass) private var tall
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 6) {
      Text.close(high, by: -6).font(.system(size: min(size, tall == .compact ? 84 : 150), weight: .semibold)).foregroundStyle(Ink.main).contentTransition(still ? .identity : .numericText())
      Text.close(low, by: -1.5).font(.system(size: min(small, 60), weight: .medium)).foregroundStyle(Ink.soft).contentTransition(still ? .identity : .numericText())
    }
    .monospacedDigit()
    .lineLimit(1)
    .minimumScaleFactor(0.5)
    .animation(still ? nil : Animation.small, value: high + low)
    .padding(.horizontal, FitsRoom.side)
    .padding(.bottom, -8)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("High \(high), low \(low)")
  }
}

/// Temp, rain or wind: in words, on glass.
private struct NearSees: View {
  @Binding var what: SkyDayCard.What
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(spacing: 0) {
      ForEach(SkyDayCard.What.allCases) { one in
        Button { withAnimation(still ? nil : Animation.page) { what = one } } label: {
          Text(one == .temp ? "Temp" : one.label)
            .font(.body.weight(what == one ? .semibold : .medium))
            .foregroundStyle(Ink.main)
            .lineLimit(1)
            .frame(maxWidth: .infinity, minHeight: 36)
            .background { if what == one { Capsule().fill(Color.primary.opacity(0.24)) } }
            .padding(4)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
        .accessibilityLabel(one.label)
        .accessibilityAddTraits(what == one ? .isSelected : [])
      }
    }
    .glass(22)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .sensoryFeedback(.selection, trigger: what)
    .padding(.horizontal, FitsRoom.side)
  }
}

/// The hours, edge to edge. What’s under the finger is said over it, on glass that goes along.
private struct NearHours: View {
  let part: NearDayPart
  let what: SkyDayCard.What
  @Binding var at: Int?
  @State private var isHeld = false
  @State private var rest = FitsRest()
  @State private var wide: CGFloat = 393
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  private static let tall: CGFloat = 168
  private var near: Int { min(max(0, part.stops.count - 1), at ?? part.home) }
  private func says(_ n: Int) -> String {
    let its = part.stops[n].says
    return what == .temp ? its.temp : what == .rain ? its.rain : its.wind
  }

  var body: some View {
    let near = near, x = wide * CGFloat(part.stops[near].at / 24)
    VStack(spacing: 8) {
      NearBubble(text: "\(part.stops[near].time), \(says(near))", x: x, wide: wide)
      ZStack(alignment: .topLeading) {
        NearPlot(stops: part.stops, what: what, wide: wide)
        Color.clear.frame(width: 46, height: Self.tall + 12).lens(23, held: isHeld).position(x: min(wide - 25, max(25, x)), y: Self.tall / 2).allowsHitTesting(false)
        dot(near, x)
      }
      .frame(height: Self.tall)
      NearTicks(ticks: ticks, bold: part.stops[near].time)
    }
    .contentShape(Rectangle())
    .onTapGesture(coordinateSpace: .local) { spot in
      goes(spot.x)
      rest.begins(6)
    }
    .modifier(Slid { x in
      if let x {
        isHeld = true
        goes(x)
      } else {
        isHeld = false
        rest.begins(6)
      }
    })
    .fitsKeeps("near:day")
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .sensoryFeedback(.selection, trigger: near) { _, _ in isHeld }
    .task(id: rest) { if await rest.isOver, !isHeld, !UIAccessibility.isVoiceOverRunning { withAnimation(still ? nil : Animation.page) { at = nil } } }
    .onChange(of: shows) { _, now in if !now { at = nil } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(part.turn.label), hour by hour")
    .accessibilityValue("\(part.stops[near].time), \(says(near))")
    .accessibilityAdjustableAction { way in
      let to = near + (way == .increment ? 1 : -1)
      if part.stops.indices.contains(to) { at = to }
    }
    .accessibilityIdentifier("near-hours")
  }

  private var ticks: [NearWarnPart.Tick] {
    part.stops.compactMap { stop -> NearWarnPart.Tick? in
      let hour = Int(stop.at.rounded())
      guard hour % 4 == 2, hour < 24 else { return nil }
      return NearWarnPart.Tick(at: stop.at / 24, label: String(stop.time.prefix(2)))
    }
  }
  private func dot(_ n: Int, _ x: CGFloat) -> some View {
    let stop = part.stops[n], high = what == .rain ? NearPlot.bars([stop], what)[0] : NearPlot.line([stop], what)[0]
    return Circle()
      .fill(Color.white)
      .overlay { Circle().fill(what == .temp ? SkyInk.heat(stop.warm) : what == .rain ? SkyInk.rain : Glow.accent).padding(4.5) }
      .frame(width: 18, height: 18)
      .position(x: x, y: Self.tall * (1 - CGFloat(high)))
      .allowsHitTesting(false)
  }
  private func goes(_ x: CGFloat) {
    guard let to = NearSums.near(NearSums.part(Double(x), of: Double(wide)) * 24, part.stops.map(\.at)), to != near || at == nil else { return }
    withAnimation(still ? nil : .interactiveSpring(response: 0.2, dampingFraction: 0.86)) { at = to }
  }
}

/// The line of it, and the rain from the foot up.
private struct NearPlot: View {
  let stops: [NearDayPart.Stop]
  let what: SkyDayCard.What
  let wide: CGFloat

  static func line(_ stops: [NearDayPart.Stop], _ what: SkyDayCard.What) -> [Double] {
    switch what {
    case .temp: return stops.map { 0.36 + 0.56 * $0.t }
    case .rain: return stops.map { _ in 0 }
    case .wind: return stops.map { 0.06 + 0.86 * $0.w }
    }
  }
  static func bars(_ stops: [NearDayPart.Stop], _ what: SkyDayCard.What) -> [Double] {
    switch what {
    case .temp: return stops.map { 0.3 * $0.r }
    case .rain: return stops.map { 0.92 * $0.r }
    case .wind: return stops.map { _ in 0 }
    }
  }

  var body: some View {
    let xs: [CGFloat] = stops.map { wide * CGFloat($0.at / 24) }
    let line = Heights(all: Self.line(stops, what)), bars = Heights(all: Self.bars(stops, what))
    let inks: [Color] = what == .temp ? stops.map { SkyInk.heat($0.warm) } : [.primary, .primary]
    let ink = LinearGradient(colors: inks, startPoint: .leading, endPoint: .trailing)
    ZStack {
      RibbonBars(heights: bars, xs: xs, wide: 12).fill(SkyInk.rain)
      RibbonLine(heights: line, xs: xs, isShade: true)
        .fill(LinearGradient(colors: [.primary.opacity(0.24), .primary.opacity(0)], startPoint: .top, endPoint: .bottom))
        .opacity(what == .rain ? 0 : 1)
      RibbonLine(heights: line, xs: xs).stroke(ink, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round)).opacity(what == .rain ? 0 : 1)
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// What’s said of the place a finger’s at, on glass over it. It never goes off either side.
struct NearBubble: View {
  let text: String
  let x: CGFloat
  let wide: CGFloat
  @State private var own: CGFloat = 180
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Text(text)
      .font(.subheadline.weight(.semibold))
      .monospacedDigit()
      .foregroundStyle(Ink.main)
      .multilineTextAlignment(.center)
      .contentTransition(still ? .identity : .numericText())
      .padding(.horizontal, 15)
      .padding(.vertical, 8)
      .frame(minHeight: 36)
      .glass(18)
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { own = $0 }
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: max(80, wide - 2 * Room.side), alignment: .leading)
      .offset(x: CGFloat(NearSums.left(Double(min(own, wide - 2 * Room.side)), over: Double(x), in: Double(wide), side: Double(Room.side))))
      .frame(maxWidth: .infinity, alignment: .leading)
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// Words along the foot of a picture, each under its place, and only those there’s room for.
struct NearTicks: View {
  let ticks: [NearWarnPart.Tick]
  /// The one that’s on, by its first two figures.
  var bold: String?
  @State private var wide: CGFloat = 393
  @ScaledMetric(relativeTo: .footnote) private var size: CGFloat = 14

  var body: some View {
    let all: [(at: Double, wide: Double)] = ticks.map { (at: $0.at, wide: FitsWords.wide($0.label, size, .semibold)) }
    let seen = NearSums.clear(all, in: Double(wide) - 2 * Self.side)
    ZStack(alignment: .topLeading) {
      Color.clear.frame(height: size + 6)
      ForEach(seen, id: \.self) { n in
        let isOn: Bool = bold.map { $0.prefix(2) == ticks[n].label.prefix(2) } ?? false
        Text(ticks[n].label)
          .font(.system(size: size, weight: isOn ? .bold : .semibold))
          .monospacedDigit()
          .foregroundStyle(isOn ? Ink.main : Ink.soft)
          .fixedSize()
          .offset(x: CGFloat(Self.side + NearSums.left(all[n].wide, over: all[n].at * (Double(wide) - 2 * Self.side), in: Double(wide) - 2 * Self.side, side: 0)))
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
  private static let side = 12.0
}

/// Wind, rain and what else is known of it: a name, a figure and a line, two across.
private struct NearFacts: View {
  let facts: [NearDayPart.Fact]
  @ScaledMetric(relativeTo: .title2) private var size: CGFloat = 25
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = Array(repeating: GridItem(.flexible(), spacing: 16, alignment: .topLeading), count: type.isAccessibilitySize ? 1 : 2)
    LazyVGrid(columns: across, alignment: .leading, spacing: 20) {
      ForEach(facts) { fact in
        VStack(alignment: .leading, spacing: 2) {
          Text(fact.label).font(.subheadline).foregroundStyle(Ink.soft)
          Text(fact.value).font(.system(size: size, weight: .bold)).tracking(-0.6).monospacedDigit().foregroundStyle(Ink.main)
          if let text = fact.text { Text(text).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
      }
    }
    .padding(.horizontal, FitsRoom.side)
  }
}

/// The sun’s day: where it comes up and goes down, and how far along it is, today.
private struct NearSun: View {
  let sun: NearDayPart.Sun
  @State private var wide: CGFloat = 330

  private static let rise: CGFloat = 84

  var body: some View {
    let done = NearSums.done(up: sun.up, down: sun.down, now: sun.now)
    VStack(spacing: 6) {
      ZStack(alignment: .topLeading) {
        NearArc(from: 0, to: 1).stroke(Color.primary.opacity(0.42), style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: [0.1, 9]))
        if let done {
          NearArc(from: 0, to: done).stroke(Glow.sun, style: StrokeStyle(lineWidth: 4, lineCap: .round))
          let at = NearSums.sun(done)
          Circle().fill(Glow.sun).frame(width: 26, height: 26).shadow(color: Glow.sun.opacity(0.7), radius: 12).position(x: wide * CGFloat(at.x), y: Self.rise * CGFloat(1 - at.y))
        }
      }
      .frame(height: Self.rise)
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
      .padding(.horizontal, 24)
      HStack(alignment: .firstTextBaseline) {
        Text(sun.upSays).fontWeight(.semibold).foregroundStyle(Ink.main)
        Spacer(minLength: 8)
        Text(sun.text).foregroundStyle(Ink.soft).multilineTextAlignment(.center)
        Spacer(minLength: 8)
        Text(sun.downSays).fontWeight(.semibold).foregroundStyle(Ink.main)
      }
      .font(.subheadline)
      .monospacedDigit()
    }
    .padding(.horizontal, FitsRoom.side)
    .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("The sun’s up at \(sun.upSays) and down at \(sun.downSays). \(sun.text)")
  }
}
private struct NearArc: Shape {
  let from: Double
  let to: Double
  func path(in rect: CGRect) -> Path {
    var path = Path()
    let steps = 48
    for step in 0...steps {
      let at = NearSums.sun(from + (to - from) * Double(step) / Double(steps))
      let point = CGPoint(x: rect.minX + rect.width * CGFloat(at.x), y: rect.maxY - rect.height * CGFloat(at.y))
      if step == 0 { path.move(to: point) } else { path.addLine(to: point) }
    }
    return path
  }
}

/// Which day it is, in place of the page’s name: on glass beside Back, with the one before and the one after.
struct NearTurn: View {
  let turn: NearDayPart.Turn
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    // (a place with a long name has the room, and the days either side of it are only their arrows)
    ViewThatFits(in: .horizontal) {
      row(isNamed: true)
      row(isNamed: false)
    }
    .frame(height: 44)
    .glass(22)
    .sensoryFeedback(.selection, trigger: turn.label)
  }

  private func row(isNamed: Bool) -> some View {
    HStack(spacing: 0) {
      way(turn.before, "back", leads: true, isNamed: isNamed)
      VStack(spacing: 0) {
        Text(turn.label).font(.body.weight(.semibold)).foregroundStyle(Ink.main).contentTransition(still ? .identity : .opacity)
        Text(turn.text).font(.caption).foregroundStyle(Ink.soft).environment(\.onLake, true)
      }
      .lineLimit(1)
      .minimumScaleFactor(0.75)
      .layoutPriority(1)
      .accessibilityElement(children: .combine)
      .accessibilityAddTraits(.isHeader)
      way(turn.after, "next", leads: false, isNamed: isNamed)
    }
  }

  @ViewBuilder private func way(_ act: Act?, _ glyph: String, leads: Bool, isNamed: Bool) -> some View {
    if let act {
      Button { native.press(act) } label: {
        HStack(spacing: 5) {
          if leads { Glyph(glyph, size: 13) }
          if isNamed { Text(act.label).font(.subheadline).lineLimit(1) }
          if !leads { Glyph(glyph, size: 13) }
        }
        .foregroundStyle(Ink.main)
        .padding(.horizontal, 12)
        .frame(minWidth: 44, maxWidth: .infinity, minHeight: 44, alignment: leads ? .leading : .trailing)
        .contentShape(Rectangle())
      }
      .buttonStyle(Pressing())
      .accessibilityLabel(act.label)
    } else { Color.clear.frame(minWidth: 12, maxWidth: .infinity, maxHeight: 1) }
  }
}
