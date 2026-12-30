import SwiftUI

/// The weather through the hours, side by side on glass. Over the lake it’s run through with a finger, and the light goes with it; one that’s pressed shows the lake
/// as it’ll be then, and pressed again how it is now.
struct HoursPartView: View {
  private let part: HoursPart
  @State private var position = ScrollPosition(edge: .leading)
  /// How far through them it is, 0 to 1, in steps.
  @State private var far: Double = 0
  /// How much further it goes than shows.
  @State private var more: CGFloat = 0
  /// It’s in their hand, or still going from it.
  @State private var runs = false
  @EnvironmentObject private var stage: Stage
  @Environment(\.paperLook) private var look
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: HoursPart) { self.part = part }

  private struct Way: Equatable {
    var far: Double
    var more: CGFloat
  }

  /// The one that’s nearest to an hour.
  static func near(_ hour: Double, _ items: [HoursPart.Hour]) -> HoursPart.Hour? {
    items.min { abs($0.at - hour) < abs($1.at - hour) }
  }

  /// There’s a lake behind for it to light.
  private var isOver: Bool { look == .full }
  /// The one that’s on. An hour of some other day isn’t any of these.
  private var on: Double? {
    guard let hour = stage.hour, let first = part.items.first?.at, let last = part.items.last?.at, hour >= first - 1, hour <= last + 1 else { return nil }
    return Self.near(hour, part.items)?.at
  }

  var body: some View {
    let on = on, first = part.items.first?.at
    ScrollView(.horizontal) {
      HStack(spacing: 0) {
        ForEach(Array(part.items.enumerated()), id: \.offset) { at, hour in
          let isOn = on == hour.at
          Button { press(at, isOn) } label: { HourView(hour: hour, isOn: isOn, isMain: !isOver || isOn || (on == nil && hour.at == first)) }
            .buttonStyle(Pressing())
            .accessibilityLabel(Self.words(hour))
            .accessibilityHint(isOver ? isOn ? "Back to how it is now" : "Shows the lake as it’ll be then" : "")
            .accessibilityAddTraits(isOn ? .isSelected : [])
        }
      }
      .padding(6)
    }
    .scrollIndicators(.hidden)
    .scrollPosition($position)
    .onScrollGeometryChange(for: Way.self) { scroll in
      let more = max(0, scroll.contentSize.width - scroll.containerSize.width)
      let far = more > 0 ? min(1, max(0, Double(scroll.contentOffset.x / more))) : 0
      return Way(far: (far * 240).rounded() / 240, more: more.rounded())
    } action: { _, now in
      more = now.more
      far = now.far
      if runs, isOver, shows { run() }
    }
    .onScrollPhaseChange { _, now in runs = now == .interacting || now == .decelerating || (runs && now == .tracking) }
    // (the sun’s been moved, so they go along with it)
    .onChange(of: on) { _, now in if !runs { show(now) } }
    .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
    .modifier(StripBack())
    .sensoryFeedback(.selection, trigger: on) { _, _ in shows }
  }

  /// As far through the hours as it’s been run: the first at its start, and the last at its end.
  private func run() {
    let last = part.items.count - 1
    guard last > 0 else { return }
    let at = far * Double(last), i = min(last, Int(at)), j = min(last, i + 1), a = part.items[i].at
    let next: Double? = far < 0.01 ? nil : a + (part.items[j].at - a) * (at - Double(i))
    if stage.hour != next { stage.hour = next }
  }

  private func press(_ at: Int, _ isOn: Bool) {
    guard isOver else { return }
    withAnimation(still ? nil : Animation.small) { stage.hour = isOn ? nil : part.items[at].at }
  }
  private func show(_ hour: Double?) {
    let at = hour.flatMap { now in part.items.firstIndex { $0.at == now } } ?? 0
    withAnimation(still ? nil : Animation.small) { position.scrollTo(x: more * CGFloat(at) / CGFloat(max(1, part.items.count - 1))) }
  }

  private static func words(_ hour: HoursPart.Hour) -> String {
    [hour.time, hour.says, hour.temp, hour.rain.map { "\($0) chance" }].compactMap { $0 }.joined(separator: ", ")
  }
}

/// Glass over the lake, and a card on a page that’s a list, or nothing where it’s on a card already.
private struct StripBack: ViewModifier {
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard

  func body(content: Content) -> some View {
    if onCard { content } else if look == .full { content.glass(28) } else { content.card(28) }
  }
}

private struct HourView: View {
  let hour: HoursPart.Hour
  let isOn: Bool
  /// The others step back for it.
  let isMain: Bool
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 7) {
      Text(hour.time).font(.footnote.weight(.semibold))
      Glyph(hour.glyph, size: 23)
      Text(hour.temp).font(.subheadline.weight(.semibold))
      // (kept as high where it’s dry, so that they’re all in line)
      Text(hour.rain ?? " ").font(.caption.weight(.semibold)).foregroundStyle(Look.rain)
    }
    .monospacedDigit()
    .foregroundStyle(isMain ? Ink.main : Ink.soft)
    .lineLimit(1)
    .fixedSize()
    .scaleEffect(isOn && !still ? 1.12 : 1)
    .offset(y: isOn && !still ? -3 : 0)
    .animation(still ? nil : Animation.small, value: isOn)
    .padding(.horizontal, 8)
    .padding(.top, 13)
    .padding(.bottom, 7)
    .frame(minWidth: 56)
    .contentShape(Rectangle())
  }
}

/// A day to a row: what it’s like, how much is in it, and how warm it’ll be beside the others.
struct DaysPartView: View {
  private let part: DaysPart
  @EnvironmentObject private var native: Native

  init(_ part: DaysPart) { self.part = part }

  /// Each has a sky of its own, or what’s on it: they’re a week of their own, and not a list of weather.
  private var isWeek: Bool { part.items.contains { $0.skies != nil || $0.plans != nil } }

  var body: some View {
    if isWeek { WeekRows(part: part) } else { list }
  }

  private var list: some View {
    VStack(spacing: 0) {
      ForEach(Array(part.items.enumerated()), id: \.element.day) { at, day in
        VStack(spacing: 0) {
          if at > 0 { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.horizontal, Room.card) }
          Button { native.open(day.href) } label: { DayRow(day: day, isOn: part.on == day.day) }
            .buttonStyle(Pressing(small: 0.985))
        }
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    .card()
  }
}

private struct DayRow: View {
  let day: DaysPart.Day
  let isOn: Bool
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    HStack(spacing: 12) {
      if !day.says.isEmpty { sky }
      VStack(alignment: .leading, spacing: 2) {
        Text(day.name).font(.body.weight(.semibold)).tracking(-0.2)
        if !day.says.isEmpty { Text(day.says).font(.subheadline).foregroundStyle(Ink.soft) }
        if type.isAccessibilitySize { DayHeat(day: day, line: 92) }
      }
      .multilineTextAlignment(.leading)
      .frame(minWidth: 96, maxWidth: day.says.isEmpty && !type.isAccessibilitySize ? nil : .infinity, alignment: .leading)
      if day.says.isEmpty {
        sky
        Spacer(minLength: 0)
      }
      if !type.isAccessibilitySize { DayHeat(day: day, line: day.says.isEmpty ? 92 : 52) }
    }
    .foregroundStyle(Ink.main)
    .padding(.horizontal, Room.card)
    .padding(.vertical, 11)
    .frame(minHeight: 52)
    .background { if isOn { Rectangle().fill(Ink.fill).opacity(0.7) } }
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private var sky: some View {
    if let glyph = day.glyph { Glyph(glyph, size: 24).frame(minWidth: 28) }
  }
}

/// How cold and how warm a day is, with a line between them that’s as long and as far along as it is beside the other days.
struct DayHeat: View {
  let day: DaysPart.Day
  /// How long the line is at most.
  var line: CGFloat = 52

  var body: some View {
    HStack(spacing: 10) {
      if let low = day.low { Text(low).foregroundStyle(Ink.soft).frame(minWidth: 32, alignment: .trailing).accessibilityLabel("Low \(low)") }
      if let from = day.from, let to = day.to { WarmLine(from: from, to: to).frame(width: line, height: 6) }
      if let high = day.high { Text(high).fontWeight(.semibold).frame(minWidth: 32, alignment: .trailing).accessibilityLabel("High \(high)") }
    }
    .font(.callout)
    .monospacedDigit()
    .lineLimit(1)
    .fixedSize(horizontal: false, vertical: true)
  }
}

private struct WarmLine: View {
  let from: Double
  let to: Double

  var body: some View {
    GeometryReader { room in
      let across = room.size.width, long = max(6, across * CGFloat(min(1, max(0, to - from))))
      ZStack(alignment: .leading) {
        Capsule().fill(Ink.line)
        Capsule()
          .fill(LinearGradient(colors: [Glow.lake, Glow.sun, Glow.gold], startPoint: .leading, endPoint: .trailing))
          .frame(width: long)
          .offset(x: min(across - long, across * CGFloat(min(1, max(0, from)))))
      }
    }
    .accessibilityHidden(true)
  }
}
