import SwiftUI

/// The weeks up to the race, as bars. Slid along, it says what each is; and the one it’s at can be opened.
struct PlanWeeksView: View {
  let part: PlanWeeksBit
  let id: String
  @State private var picked: Int?
  @State private var wide: CGFloat = 358
  @State private var grown = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private static let tall: CGFloat = 104
  private var at: Int { min(max(0, picked ?? part.on), max(0, part.items.count - 1)) }

  var body: some View {
    if part.items.indices.contains(at) {
      VStack(alignment: .leading, spacing: 10) {
        title
        bars
        said(part.items[at])
      }
      .sensoryFeedback(.selection, trigger: at) { _, _ in picked != nil }
      .onChange(of: part.on) { _, _ in picked = nil }
      .onChange(of: part.items.count) { _, _ in picked = nil }
    }
  }

  private var title: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline) {
        PartTitle(title: part.title).fixedSize()
        Spacer(minLength: 12)
        end
      }
      VStack(alignment: .leading, spacing: 2) {
        PartTitle(title: part.title)
        end.padding(.horizontal, 4)
      }
    }
  }
  @ViewBuilder private var end: some View { if let end = part.end { Text(end).font(.subheadline).foregroundStyle(Ink.soft) } }

  private var bars: some View {
    HStack(alignment: .bottom, spacing: part.items.count > 16 ? 3 : 5) {
      ForEach(Array(part.items.enumerated()), id: \.element.id) { n, week in
        PlanBarView(week: week, isOn: n == at, tall: Self.tall, grown: grown || still)
          .animation(still ? nil : .spring(response: 0.5, dampingFraction: 0.74).delay(min(0.03, 0.4 / Double(part.items.count)) * Double(n)), value: grown)
      }
    }
    .frame(height: Self.tall + 20, alignment: .bottom)
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
    .contentShape(Rectangle())
    .modifier(Slid { x in if let x { pick(PlanSums.under(Double(x), wide: Double(wide), count: part.items.count)) } })
    .onTapGesture { place in pick(PlanSums.under(Double(place.x), wide: Double(wide), count: part.items.count)) }
    .firstSeen { grown = true }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue(words(part.items[at]))
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: pick(min(part.items.count - 1, at + 1))
      case .decrement: pick(max(0, at - 1))
      @unknown default: break
      }
    }
  }

  private func pick(_ n: Int?) {
    guard let n, n != at else { return }
    withAnimation(still ? nil : Animation.small) { picked = n }
  }
  private func words(_ week: PlanWeeksBit.Week) -> String { [week.label, week.value, week.detail, week.flag].compactMap { $0 }.joined(separator: ", ") }

  /// What the one it’s at is, which opens it.
  private func said(_ week: PlanWeeksBit.Week) -> some View {
    Button { native.press(id, value: week.from) } label: {
      HStack(spacing: 10) {
        VStack(alignment: .leading, spacing: 2) {
          Text("\(week.label): \(week.value)")
            .font(.body.weight(.semibold))
            .monospacedDigit()
            .foregroundStyle(Ink.main)
            .contentTransition(still ? .identity : .numericText())
          Text(week.flag ?? week.detail ?? " ").font(.subheadline).foregroundStyle(Ink.soft).contentTransition(.opacity)
        }
        .multilineTextAlignment(.leading)
        Spacer(minLength: 0)
        Glyph("next", size: 16).foregroundStyle(Ink.soft)
      }
      .padding(.horizontal, 4)
      .frame(minHeight: Look.tap)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.98))
    .accessibilityLabel(words(week))
    .accessibilityHint("Shows that week")
  }
}

private struct PlanBarView: View {
  let week: PlanWeeksBit.Week
  let isOn: Bool
  let tall: CGFloat
  let grown: Bool

  private var fill: AnyShapeStyle {
    switch week.time {
    case .past: return AnyShapeStyle(Glow.gold.opacity(0.45))
    case .now: return AnyShapeStyle(Glow.go)
    case .ahead: return AnyShapeStyle(Room.paper)
    }
  }

  var body: some View {
    let high = max(8, tall * CGFloat(min(1, max(0, week.part)))), shape = RoundedRectangle(cornerRadius: 9, style: .continuous)
    VStack(spacing: 4) {
      if week.flag != nil { Glyph("flag", size: 14).foregroundStyle(Glow.words).fixedSize().frame(width: 0) }
      shape
        .fill(fill)
        .overlay { shape.strokeBorder(isOn ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.line), lineWidth: isOn ? 2 : week.time == .ahead ? 1 : 0) }
        .frame(height: grown ? high : 6)
    }
    .frame(maxWidth: .infinity)
  }
}
