import SwiftUI

/// The weeks of a month. A week’s what’s pressed, and it opens out of its row; a mark under a day is one sort of thing that’s on it.
struct MonthPartView: View {
  private let part: MonthPart
  @Environment(Native.self) private var native

  init(_ part: MonthPart) { self.part = part }

  var body: some View {
    VStack(spacing: 2) {
      heads
      ForEach(part.weeks) { week in
        Button { native.open(week.href) } label: { WeekLine(week: week) }
          .buttonStyle(Pressing(small: 0.98))
          .grows(week.href, corner: 20)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(week.label)
          .accessibilityValue(week.days.filter { !$0.marks.isEmpty || $0.on == true }.map(\.says).joined(separator: ". "))
          .accessibilityAddTraits(.isButton)
          // (and any of its days, for someone who’s not going by where it is)
          .accessibilityActions { ForEach(week.days) { day in Button(day.says) { native.open(day.href) } } }
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
  }

  private var heads: some View {
    HStack(spacing: 0) {
      ForEach(Array(["M", "T", "W", "T", "F", "S", "S"].enumerated()), id: \.offset) { _, letter in
        Text(letter).font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft).frame(maxWidth: .infinity)
      }
    }
    .padding(.bottom, 4)
    .accessibilityHidden(true)
  }
}

private struct WeekLine: View {
  let week: MonthPart.Week

  var body: some View {
    HStack(spacing: 0) { ForEach(week.days) { MonthDay(day: $0) } }
      .padding(.vertical, 7)
      .frame(minHeight: 62)
      .contentShape(Rectangle())
  }
}

private struct MonthDay: View {
  let day: MonthPart.Day
  @ScaledMetric(relativeTo: .title3) private var size: CGFloat = 38

  @Environment(\.colorSchemeContrast) private var contrast

  private var isOn: Bool { day.on == true }

  var body: some View {
    VStack(spacing: 4) {
      Text("\(day.n)")
        .font(.title3.weight(isOn ? .bold : .semibold))
        .monospacedDigit()
        .foregroundStyle(isOn ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
        .frame(width: size, height: size)
        .background { if isOn { Circle().fill(Glow.accent) } }
      HStack(spacing: 3) { ForEach(Array(day.marks.prefix(3).enumerated()), id: \.offset) { _, mark in Circle().fill(Glow.of(mark)).frame(width: 6, height: 6) } }
        .frame(height: 6)
    }
    .opacity(day.out != true ? 1 : contrast == .increased ? 0.7 : 0.36)
    .frame(maxWidth: .infinity)
  }
}
