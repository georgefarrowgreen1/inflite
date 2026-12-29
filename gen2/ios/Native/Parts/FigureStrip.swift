import SwiftUI

/// Two or three figures on a strip of glass over the lake, each with a word under it.
struct FigureStrip: View {
  let items: [FiguresPart.Item]
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 12)) : AnyLayout(HStackLayout(alignment: .top, spacing: 6))
    across {
      ForEach(Array(items.enumerated()), id: \.offset) { _, item in StripFigure(item: item) }
    }
    .padding(.horizontal, 10)
    .padding(.vertical, 15)
    .frame(maxWidth: .infinity)
    .glass(28)
  }
}

private struct StripFigure: View {
  let item: FiguresPart.Item
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 2) {
      Text(item.value)
        .font(.title2.weight(.bold))
        .tracking(-0.4)
        .monospacedDigit()
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .foregroundStyle(Ink.main)
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: item.value)
      Text(item.label)
        .font(.subheadline)
        .lineLimit(2)
        .minimumScaleFactor(0.8)
        .multilineTextAlignment(.center)
        .foregroundStyle(Ink.soft)
    }
    .frame(maxWidth: .infinity)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(item.label)
    .accessibilityValue([item.value, item.detail].compactMap { $0 }.joined(separator: ", "))
  }
}
