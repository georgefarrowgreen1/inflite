import SwiftUI

/// What’s kept in a space, two side by side, and one under another in the largest letters.
struct KeptWithin: View {
  let part: WithinBit
  @Environment(\.dynamicTypeSize) private var type

  private var across: [GridItem] { Array(repeating: GridItem(.flexible(), spacing: 12, alignment: .top), count: type.isAccessibilitySize ? 1 : 2) }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      LazyVGrid(columns: across, spacing: 12) { ForEach(part.items) { one in WithinTile(one: one) } }
      if let end = part.end { ActButton(end).padding(.top, 2) }
    }
  }
}

private struct WithinTile: View {
  let one: WithinBit.One
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.open(one.href) } label: {
      VStack(alignment: .leading, spacing: 1) {
        GlyphTile(one.glyph, size: 38).padding(.bottom, 12)
        Text(one.name).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main).lineLimit(2)
        if let says = one.says { Text(says).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(2) }
        Spacer(minLength: 0)
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, minHeight: 92, alignment: .topLeading)
      .padding(15)
      .card()
      .contentShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    }
    .buttonStyle(Pressing(small: 0.97))
    .grows(one.href, corner: 26)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(one.name)
    .accessibilityValue(one.says ?? "")
    .accessibilityAddTraits(.isButton)
    .accessibilityAction { native.open(one.href) }
  }
}
