import SwiftUI

/// A month to pick a day from, or a week of one: a tap goes there.
struct NearMonthView: View {
  let part: NearMonthPart
  let id: String
  /// The day that’s been pressed, until the web says the same.
  @State private var mine: String?
  @ScaledMetric(relativeTo: .body) private var row: CGFloat = 50
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 2) {
      HStack(spacing: 0) {
        ForEach(Array(part.heads.enumerated()), id: \.offset) { _, head in
          Text(head).font(.footnote.weight(.medium)).foregroundStyle(Ink.soft).frame(maxWidth: .infinity)
        }
      }
      .accessibilityHidden(true)
      ForEach(Array(part.weeks.enumerated()), id: \.offset) { _, week in
        HStack(spacing: 0) { ForEach(week) { day in cell(day) } }
      }
    }
    .padding(.horizontal, 6)
    // (seven across can’t be wider than the phone, and each is said in full to whoever’s listening)
    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    .sensoryFeedback(.selection, trigger: mine) { _, now in now != nil }
    .onChange(of: part) { _, _ in mine = nil }
  }

  private func cell(_ day: NearMonthPart.Day) -> some View {
    let isOn: Bool = mine.map { $0 == day.id } ?? (day.on == true)
    return Button { pick(day) } label: { NearMonthCell(day: day, isOn: isOn).frame(maxWidth: .infinity, minHeight: max(44, row)) }
      .buttonStyle(Pressing())
      .accessibilityLabel(day.said)
      .accessibilityAddTraits(isOn ? .isSelected : [])
  }
  private func pick(_ day: NearMonthPart.Day) {
    withAnimation(still ? nil : Animation.small) { mine = day.id }
    native.press(id, value: day.id)
  }
}

/// Its number, and a dot for each thing on it, up to three.
private struct NearMonthCell: View {
  let day: NearMonthPart.Day
  let isOn: Bool

  private var ink: AnyShapeStyle {
    if isOn { return AnyShapeStyle(Glow.onAccent) }
    if day.today == true { return AnyShapeStyle(Glow.words) }
    return AnyShapeStyle(day.out == true ? Ink.soft : Ink.main)
  }
  private var dot: AnyShapeStyle {
    if isOn { return AnyShapeStyle(Glow.onAccent) }
    return day.out == true ? AnyShapeStyle(Ink.line) : AnyShapeStyle(Glow.words)
  }

  var body: some View {
    VStack(spacing: 4) {
      Text(day.n).font(.body.weight(isOn || day.today == true ? .bold : .regular)).monospacedDigit().foregroundStyle(ink).lineLimit(1).minimumScaleFactor(0.7)
      HStack(spacing: 3) {
        ForEach(0..<min(3, max(0, day.many)), id: \.self) { _ in Circle().fill(dot).frame(width: 5, height: 5) }
      }
      .frame(height: 5)
    }
    .padding(.vertical, 4)
    .frame(width: 42)
    .frame(maxHeight: .infinity)
    .background { if isOn { RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Glow.turned) } }
    .contentShape(Rectangle())
  }
}
