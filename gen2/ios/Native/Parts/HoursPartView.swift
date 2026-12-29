import SwiftUI

/// The weather through the hours, side by side on glass. Pressing one shows the lake as it’ll be then, and pressing it again how it is now.
struct HoursPartView: View {
  private let part: HoursPart
  @EnvironmentObject private var stage: Stage
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: HoursPart) { self.part = part }

  /// The one that’s nearest to an hour.
  static func near(_ hour: Double, _ items: [HoursPart.Hour]) -> HoursPart.Hour? {
    items.min { abs($0.at - hour) < abs($1.at - hour) }
  }

  var body: some View {
    let on: Double? = stage.hour.flatMap { Self.near($0, part.items)?.at }
    ScrollViewReader { reader in
      ScrollView(.horizontal) {
        HStack(spacing: 0) {
          ForEach(Array(part.items.enumerated()), id: \.offset) { at, hour in
            Button {
              withAnimation(still ? nil : Animation.small) { stage.hour = on == hour.at ? nil : hour.at }
            } label: {
              HourView(hour: hour, isOn: on == hour.at)
            }
            .buttonStyle(Pressing())
            .accessibilityLabel(Self.words(hour))
            .accessibilityHint(on == hour.at ? "Back to how it is now" : "Shows the lake as it’ll be then")
            .accessibilityAddTraits(on == hour.at ? .isSelected : [])
            .id(at)
          }
        }
        .padding(6)
      }
      .scrollIndicators(.hidden)
      .onChange(of: on) { _, now in
        guard let now, let at = part.items.firstIndex(where: { $0.at == now }) else { return }
        withAnimation(still ? nil : Animation.small) { reader.scrollTo(at, anchor: .center) }
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
    .modifier(StripBack())
    .sensoryFeedback(.selection, trigger: on)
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

  var body: some View {
    VStack(spacing: 7) {
      Text(hour.time).font(.footnote.weight(.semibold)).foregroundStyle(isOn ? Ink.main : Ink.soft)
      Glyph(hour.glyph, size: 24)
      Text(hour.temp).font(.subheadline.weight(.semibold))
      // (kept as high where it’s dry, so that they’re all in line)
      Text(hour.rain ?? " ").font(.caption.weight(.semibold)).foregroundStyle(Look.rain)
    }
    .monospacedDigit()
    .foregroundStyle(Ink.main)
    .lineLimit(1)
    .fixedSize()
    .padding(.horizontal, 8)
    .padding(.top, 11)
    .padding(.bottom, 7)
    .frame(minWidth: 56)
    .background { Capsule().fill(Ink.fill).opacity(isOn ? 1 : 0) }
    .contentShape(Rectangle())
  }
}

/// A day to a row: what it’s like, how much is in it, and how warm it’ll be beside the others.
struct DaysPartView: View {
  private let part: DaysPart
  @EnvironmentObject private var native: Native

  init(_ part: DaysPart) { self.part = part }

  var body: some View {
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
