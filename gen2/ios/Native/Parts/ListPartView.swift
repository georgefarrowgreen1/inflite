import SwiftUI

/// Rows on one card, under a title: folded away until it’s asked for, where the page says so.
struct ListPartView: View {
  private let part: ListPart
  @State private var isOpen = false
  @Environment(\.onCard) private var onCard
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: ListPart) { self.part = part }

  private var shows: Bool { part.fold == nil || isOpen }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      let all = VStack(spacing: 0) {
        if let fold = part.fold {
          FoldRow(label: fold, isOpen: isOpen) { withAnimation(still ? nil : Animation.small) { isOpen.toggle() } }
          if shows { RowLine(lead: 0) }
        }
        if shows { ListRows(part: part) }
      }
      // (on a card already, its rows go to that one’s edges)
      if onCard { all.padding(.horizontal, -Room.card) } else { all.clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous)).card() }
    }
  }
}

/// The rows of a list, with a line between each and the next, and what’s at its foot.
struct ListRows: View {
  let part: ListPart
  @Environment(\.accessibilityReduceMotion) private var still

  private var lead: CGFloat { part.rows.map(\.lead).max() ?? 0 }

  var body: some View {
    ForEach(Array(part.rows.enumerated()), id: \.element.id) { at, row in
      VStack(spacing: 0) {
        if at > 0 { RowLine(lead: row.lead == 0 ? 0 : lead) }
        RowView(row)
      }
      .environment(\.rowLead, lead)
      .transition(still ? .opacity : .opacity.combined(with: .move(edge: .top)))
    }
    if let end = part.end {
      if !part.rows.isEmpty { RowLine(lead: 0) }
      ListEnd(act: end)
    }
  }
}

/// What opens where it is, as a row.
struct FoldRow: View {
  let label: String
  var glyph: String?
  let isOpen: Bool
  let does: () -> Void

  var body: some View {
    Button(action: does) {
      HStack(spacing: RowView.gap) {
        if let glyph { GlyphTile(glyph).frame(minWidth: 32) }
        Text(label)
          .font(.body.weight(.semibold))
          .tracking(-0.2)
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
        Glyph("down", size: 15).foregroundStyle(Ink.soft).opacity(0.75).rotationEffect(.degrees(isOpen ? 180 : 0))
      }
      .foregroundStyle(Ink.main)
      .padding(.horizontal, Room.card)
      .padding(.vertical, 9)
      .frame(minHeight: RowView.tall)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .accessibilityValue(isOpen ? "Open" : "Closed")
  }
}

/// The last line of a list: more of it, or something to add.
private struct ListEnd: View {
  let act: Act
  @State private var asks = false
  @EnvironmentObject private var native: Native

  var body: some View {
    Button {
      if act.sure != nil { asks = true } else { native.press(act) }
    } label: {
      HStack(spacing: 10) {
        if let glyph = act.glyph { Glyph(glyph, size: 18) }
        Text(act.label).font(.body.weight(.semibold)).multilineTextAlignment(.leading)
        Spacer(minLength: 12)
        if act.href != nil { Glyph("next", size: 16) }
      }
      .foregroundStyle(act.kind == .danger ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Glow.words))
      .padding(.horizontal, Room.card)
      .padding(.vertical, 9)
      .frame(minHeight: 54)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .modifier(Asking(act: act, asks: $asks))
  }
}
