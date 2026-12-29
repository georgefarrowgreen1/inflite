import SwiftUI

/// The one thing that’s next, on glass over the lake: its page grows out of it.
struct SessionGlass: View {
  let row: PaperRow
  @EnvironmentObject private var native: Native

  var body: some View {
    if let href = row.href {
      Button { native.open(href) } label: { SessionLabel(row: row) }
        .buttonStyle(Pressing(small: 0.975))
        .grows()
    } else {
      SessionLabel(row: row).accessibilityElement(children: .combine)
    }
  }
}

private struct SessionLabel: View {
  let row: PaperRow
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 14))
    across {
      if let glyph = row.glyph { tile(glyph) }
      VStack(alignment: .leading, spacing: 1) {
        Text(row.title).font(.headline)
        if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      if let end = row.end {
        Text(end)
          .font(.title2.weight(.semibold))
          .monospacedDigit()
          .contentTransition(still ? .identity : .numericText())
          .animation(still ? nil : Animation.small, value: end)
          .layoutPriority(1)
      }
    }
    .foregroundStyle(Ink.main)
    .padding(.horizontal, 18)
    .padding(.vertical, 14)
    .frame(maxWidth: .infinity, minHeight: 78, alignment: .leading)
    .glass(30, live: row.href != nil)
  }

  private func tile(_ glyph: String) -> some View {
    Image(systemName: Glyph.symbol(glyph))
      .font(.system(size: 21, weight: .semibold))
      .foregroundStyle(Color.white)
      .frame(width: 44, height: 44)
      .background(LinearGradient(colors: [Glow.gold, Glow.coral], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
      .accessibilityHidden(true)
  }
}
