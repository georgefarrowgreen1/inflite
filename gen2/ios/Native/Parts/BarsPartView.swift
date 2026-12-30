import SwiftUI

/// How much of each: lying down with its figure, or standing side by side, as the days of a week.
struct BarsPartView: View {
  private let part: BarsPart
  @State private var grown = false
  /// The day that’s been pressed, whose words show under them all.
  @State private var picked: Int?
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  init(_ part: BarsPart) { self.part = part }

  private var stands: Bool { part.stand == true && !type.isAccessibilitySize }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = part.title { PartTitle(title: title) }
      Group {
        if stands { standing } else { lying }
      }
      .padding(Room.card)
      .card()
      .firstSeen { grown = true }
    }
  }

  // MARK: - Standing

  private static let tall: CGFloat = 84

  private var standing: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .bottom, spacing: 7) {
        ForEach(Array(part.rows.enumerated()), id: \.offset) { at, bar in day(bar, at) }
      }
      if let picked, part.rows.indices.contains(picked) {
        Text("\(part.rows[picked].name). \(part.rows[picked].value)")
          .font(.subheadline)
          .foregroundStyle(Ink.main)
          .fixedSize(horizontal: false, vertical: true)
          .transition(.opacity)
          .accessibilityHidden(true)
      }
    }
    .sensoryFeedback(.selection, trigger: picked)
  }

  private func day(_ bar: BarsPart.Bar, _ at: Int) -> some View {
    let share = CGFloat(min(1, max(0, bar.part)))
    // (a day with nothing in it is only its slot, so that the week’s always seven)
    let whole = share == 0 ? CGFloat(0) : max(16, Self.tall * share)
    return Button {
      withAnimation(still ? nil : Animation.small) { picked = picked == at ? nil : at }
    } label: {
      VStack(spacing: 7) {
        RoundedRectangle(cornerRadius: 14, style: .continuous)
          .fill(Ink.fill)
          .overlay(alignment: .bottom) {
            StandingBar(isAhead: bar.ahead == true, isNone: share == 0)
              .frame(height: grown || still ? whole : 0)
              .animation(still ? nil : .spring(response: 0.6, dampingFraction: 0.72).delay(Double(at) * 0.045), value: grown)
              .animation(still ? nil : Animation.small, value: bar.part)
          }
          .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
          .frame(height: Self.tall)
        Text(String(bar.name.prefix(1)))
          .font(.footnote.weight(picked == at ? .bold : .semibold))
          .foregroundStyle(picked == at ? Ink.main : Ink.soft)
      }
      .frame(maxWidth: .infinity)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(bar.name)
    .accessibilityValue(bar.value)
    .accessibilityAddTraits(picked == at ? .isSelected : [])
  }

  // MARK: - Lying down

  private var lying: some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(Array(part.rows.enumerated()), id: \.offset) { _, bar in one(bar) }
    }
  }

  private func one(_ bar: BarsPart.Bar) -> some View {
    let share = CGFloat(min(1, max(0, bar.part)))
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline))
    return VStack(spacing: 6) {
      across {
        Text(bar.name).font(.callout).frame(maxWidth: .infinity, alignment: .leading)
        Text(bar.value).font(.callout.weight(.semibold)).monospacedDigit()
      }
      .foregroundStyle(Ink.main)
      Capsule()
        .fill(Ink.fill)
        .frame(height: 8)
        .overlay(alignment: .leading) {
          GeometryReader { room in
            LyingBar(isAhead: bar.ahead == true).frame(width: share == 0 ? 0 : max(8, room.size.width * (grown || still ? share : 0)))
          }
        }
        .animation(still ? nil : .easeOut(duration: 0.7), value: grown)
        .animation(still ? nil : Animation.small, value: bar.part)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(bar.name)
    .accessibilityValue(bar.value)
  }
}

/// Lit when it’s done, and only its outline while it’s still to come.
private struct StandingBar: View {
  let isAhead: Bool
  let isNone: Bool
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 14, style: .continuous)
    if isAhead {
      shape.fill(Ink.fill).overlay { shape.strokeBorder(Ink.soft.opacity(contrast == .increased ? 1 : 0.42), lineWidth: 1.2) }
    } else {
      shape.fill(Glow.done).opacity(isNone ? 0 : 1)
    }
  }
}

private struct LyingBar: View {
  let isAhead: Bool

  var body: some View {
    if isAhead {
      Capsule().fill(Ink.soft).opacity(0.4)
    } else {
      Capsule().fill(LinearGradient(colors: [Glow.gold, Glow.coral], startPoint: .leading, endPoint: .trailing))
    }
  }
}
