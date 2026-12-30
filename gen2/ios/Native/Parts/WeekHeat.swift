import SwiftUI

/// The days of weather, on glass over the lake: a day to a row, with how cold and how warm it’ll be out of all of them. One that’s pressed opens out where it is, and
/// the lake’s as it’ll be that day.
struct WeekHeat: View {
  let part: DaysPart
  /// More days, or fewer.
  var more: [Act] = []
  /// Which is open, by where it is among them.
  let open: Int?
  let press: (Int) -> Void
  @State private var seen = false
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Array(part.items.enumerated()), id: \.element.day) { at, day in
        VStack(spacing: 0) {
          if at > 0 { line.opacity(open == at || open == at - 1 ? 0 : 1) }
          VStack(spacing: 0) {
            Button { press(at) } label: { HeatRow(day: day, isSeen: seen || still) }
              .buttonStyle(Pressing(small: 0.985))
              .accessibilityHint(open == at ? "Closes it" : "Shows the lake as it’ll be that day")
              .accessibilityAddTraits(open == at ? .isSelected : [])
            if open == at { opened(day).transition(.opacity) }
          }
          .background { if open == at { RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Ink.fill).padding(.horizontal, 6) } }
            .animation(still ? nil : .spring(response: 0.6, dampingFraction: 0.82).delay(Double(min(at, 9)) * 0.04), value: seen)
        }
      }
      ForEach(more) { act in
        line
        Button { native.press(act) } label: {
          Text(act.label)
            .font(.body.weight(.semibold))
            .foregroundStyle(Glow.words)
            .multilineTextAlignment(.leading)
            .padding(.horizontal, Room.card)
            .padding(.vertical, 11)
            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.985))
        .disabled(act.off == true)
      }
    }
    .padding(.vertical, 6)
    .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
    .glass(28)
    .sensoryFeedback(.selection, trigger: open)
    .firstSeen { seen = true }
  }

  /// What it’ll be like, and the way to all of it.
  private func opened(_ day: DaysPart.Day) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      if !day.says.isEmpty { Text(day.says).font(.subheadline).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true) }
      Button { native.open(day.href) } label: { Chip(label: "Hour by hour", isOn: false) }
        .buttonStyle(Pressing())
        .accessibilityHint("Opens \(day.name)")
    }
    .multilineTextAlignment(.leading)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, Room.card)
    .padding(.bottom, 12)
  }

  private var line: some View { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, Room.card) }
}

private struct HeatRow: View {
  let day: DaysPart.Day
  let isSeen: Bool
  @ScaledMetric(relativeTo: .body) private var name: CGFloat = 92
  @ScaledMetric(relativeTo: .callout) private var figure: CGFloat = 34
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    Group {
      if type.isAccessibilitySize { tall } else { wide }
    }
    .foregroundStyle(Ink.main)
    .padding(.horizontal, Room.card)
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity, minHeight: 46, alignment: .leading)
    .contentShape(Rectangle())
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(day.name)
    .accessibilityValue(words)
    .accessibilityAddTraits(.isButton)
  }

  private var words: String {
    [day.says.isEmpty ? nil : day.says, day.low.map { "Low \($0)" }, day.high.map { "High \($0)" }].compactMap { $0 }.joined(separator: ", ")
  }

  private var wide: some View {
    HStack(spacing: 10) {
      Text(day.name).font(.body.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7).frame(width: name, alignment: .leading)
      glyph.frame(width: 28)
      low.frame(width: figure, alignment: .trailing)
      HeatBar(from: day.from, to: day.to, isSeen: isSeen)
      high.frame(width: figure, alignment: .trailing)
    }
  }

  private var tall: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(spacing: 10) {
        Text(day.name).font(.body.weight(.semibold))
        glyph
      }
      if !day.says.isEmpty { Text(day.says).font(.subheadline).foregroundStyle(Ink.soft) }
      HStack(spacing: 12) {
        low
        HeatBar(from: day.from, to: day.to, isSeen: isSeen)
        high
      }
    }
    .multilineTextAlignment(.leading)
  }

  @ViewBuilder private var glyph: some View {
    if let name = day.glyph { Glyph(name) } else { Color.clear.frame(height: 1) }
  }
  private var low: some View { Text(day.low ?? "").font(.callout).monospacedDigit().lineLimit(1).foregroundStyle(Ink.soft) }
  private var high: some View { Text(day.high ?? "").font(.callout.weight(.semibold)).monospacedDigit().lineLimit(1) }
}

/// The day’s own part of all the days there are, in the sky’s colours: cool at one end and warm at the other, the same for every day.
private struct HeatBar: View {
  let from: Double?
  let to: Double?
  let isSeen: Bool

  var body: some View {
    GeometryReader { room in
      let across: CGFloat = room.size.width
      ZStack(alignment: .leading) {
        Capsule().fill(Ink.line)
        if let from, let to {
          let low = CGFloat(min(1, max(0, from))), high = CGFloat(min(1, max(0, to)))
          let wide: CGFloat = max(6, across * max(0, high - low))
          LinearGradient(colors: [Glow.lake, Glow.sun, Glow.gold, Glow.coral], startPoint: .leading, endPoint: .trailing)
            .mask(alignment: .leading) {
              Capsule()
                .frame(width: isSeen ? wide : 6)
                .offset(x: min(across * low, max(0, across - wide)))
            }
        }
      }
    }
    .frame(height: 6)
    .accessibilityHidden(true)
  }
}
