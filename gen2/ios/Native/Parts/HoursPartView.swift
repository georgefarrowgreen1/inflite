import SwiftUI

/// The weather through the hours, side by side. Pressing one shows the valley as it’ll be then.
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
        HStack(spacing: 2) {
          ForEach(Array(part.items.enumerated()), id: \.offset) { at, hour in
            Button {
              withAnimation(still ? nil : Animation.small) { stage.hour = hour.at }
            } label: {
              HourView(hour: hour, isOn: on == hour.at)
            }
            .buttonStyle(Pressing())
            .accessibilityLabel(Self.words(hour))
            .accessibilityHint("Shows the valley as it’ll be then")
            .accessibilityAddTraits(on == hour.at ? .isSelected : [])
            .id(at)
          }
        }
        .padding(8)
      }
      .scrollIndicators(.hidden)
      .onChange(of: on) { _, now in
        guard let now, let at = part.items.firstIndex(where: { $0.at == now }) else { return }
        withAnimation(still ? nil : Animation.small) { reader.scrollTo(at, anchor: .center) }
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    .card()
  }

  private static func words(_ hour: HoursPart.Hour) -> String {
    [hour.time, hour.says, hour.temp, hour.rain].compactMap { $0 }.joined(separator: ", ")
  }
}

private struct HourView: View {
  let hour: HoursPart.Hour
  let isOn: Bool

  var body: some View {
    VStack(spacing: 6) {
      Text(hour.time).font(.footnote).foregroundStyle(Ink.soft)
      Glyph(hour.glyph)
      Text(hour.temp).font(.callout.weight(.semibold))
      Text(hour.rain ?? " ").font(.caption).foregroundStyle(Ink.soft)
    }
    .monospacedDigit()
    .foregroundStyle(Ink.main)
    .padding(.horizontal, 10)
    .padding(.vertical, 8)
    .frame(minWidth: 56)
    .background(Ink.fill.opacity(isOn ? 1 : 0), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    .contentShape(Rectangle())
  }
}

/// A day to a row: what it’s like, and how much is in it.
struct DaysPartView: View {
  private let part: DaysPart
  @EnvironmentObject private var native: Native

  init(_ part: DaysPart) { self.part = part }

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Array(part.items.enumerated()), id: \.element.day) { at, day in
        VStack(spacing: 0) {
          if at > 0 { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, Room.card) }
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
      if let glyph = day.glyph { Glyph(glyph) }
      VStack(alignment: .leading, spacing: 2) {
        Text(day.name).font(.body.weight(.semibold))
        if !day.says.isEmpty { Text(day.says).font(.subheadline).foregroundStyle(Ink.soft) }
        if type.isAccessibilitySize { heat }
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      if !type.isAccessibilitySize { heat }
    }
    .foregroundStyle(Ink.main)
    .padding(.horizontal, Room.card)
    .padding(.vertical, 11)
    .frame(minHeight: 52)
    .background { if isOn { Rectangle().fill(Ink.fill).opacity(0.7) } }
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private var heat: some View {
    HStack(spacing: 8) {
      if let low = day.low { Text(low).foregroundStyle(Ink.soft).accessibilityLabel("Low \(low)") }
      if let high = day.high { Text(high).fontWeight(.semibold).accessibilityLabel("High \(high)") }
    }
    .font(.callout)
    .monospacedDigit()
  }
}
