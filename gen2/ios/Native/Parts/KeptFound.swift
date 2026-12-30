import SwiftUI

/// What was found, each with the line it was found in and the words that did it picked out.
struct KeptFound: View {
  let part: FoundBit

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      VStack(spacing: 0) {
        ForEach(Array(part.rows.enumerated()), id: \.element.id) { n, row in
          if n > 0 { RowLine(lead: FoundRow.lead) }
          FoundRow(row: row)
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .card()
      .environment(\.onCard, true)
    }
  }
}

private struct FoundRow: View {
  let row: FoundBit.One
  static let lead: CGFloat = 40
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    Button { native.open(row.href) } label: {
      HStack(spacing: RowView.gap) {
        Group { if let face = row.face { FaceView(face, size: 40) } else { GlyphTile(row.glyph ?? "file", size: 34) } }.frame(minWidth: Self.lead)
        VStack(alignment: .leading, spacing: 2) {
          Text(row.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
          if !row.says.isEmpty { Text(line).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(type.isAccessibilitySize ? nil : 3) }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        if let end = row.end, !type.isAccessibilitySize { Text(end).font(.footnote).foregroundStyle(Ink.soft).lineLimit(1).fixedSize() }
        Glyph("next", size: 15).foregroundStyle(Ink.soft).opacity(0.7)
      }
      .padding(.horizontal, Room.card)
      .padding(.vertical, 11)
      .frame(minHeight: 65)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(row.href, corner: 18)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(row.title)
    .accessibilityValue([row.says, row.end ?? ""].filter { !$0.isEmpty }.joined(separator: ", "))
    .accessibilityAddTraits(.isButton)
    .accessibilityAction { native.open(row.href) }
  }

  private var line: AttributedString {
    guard let words = row.words else { return AttributedString(row.detail ?? "") }
    var all = AttributedString()
    for word in words {
      var it = AttributedString(word.t)
      if word.on == true {
        it.backgroundColor = scheme == .dark ? Glow.accent.opacity(0.3) : Glow.hex(0xffd9ad)
        it.foregroundColor = scheme == .dark ? Glow.accent : Glow.hex(0x3a1c00)
      }
      all += it
    }
    return all
  }
}
