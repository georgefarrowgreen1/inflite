import SwiftUI

/// Rows on one card, under a title: folded away until it’s asked for, where the page says so.
struct ListPartView: View {
  private let part: ListPart
  @State private var isOpen = false
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: ListPart) { self.part = part }

  @Environment(\.onCard) private var onCard

  private var shows: Bool { part.fold == nil || isOpen }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = part.title { PartTitle(title: title) }
      let all = VStack(spacing: 0) {
        if let fold = part.fold { foldButton(fold) }
        if shows { rows }
      }
      // (on a card already, its rows go to that one’s edges)
      if onCard { all.padding(.horizontal, -Room.card) } else { all.clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous)).card() }
    }
  }

  @ViewBuilder private var rows: some View {
    ForEach(Array(part.rows.enumerated()), id: \.element.id) { at, row in
      VStack(spacing: 0) {
        if at > 0 || part.fold != nil { hairline(row) }
        RowView(row)
      }
      .transition(still ? .opacity : .opacity.combined(with: .move(edge: .top)))
    }
    if let end = part.end {
      Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, Room.card)
      ListEnd(act: end)
    }
  }

  private func hairline(_ row: PaperRow) -> some View {
    Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, row.glyph == nil && row.face == nil && row.pic == nil && row.tick == nil ? Room.card : Room.card + Room.lead + 12)
  }

  private func foldButton(_ words: String) -> some View {
    Button {
      withAnimation(still ? nil : Animation.small) { isOpen.toggle() }
    } label: {
      HStack {
        Text(words).font(.body.weight(.semibold)).multilineTextAlignment(.leading)
        Spacer(minLength: 12)
        Glyph("down", size: 18).rotationEffect(.degrees(isOpen ? 180 : 0))
      }
      .foregroundStyle(Ink.main)
      .padding(.horizontal, Room.card)
      .padding(.vertical, 12)
      .frame(minHeight: 52)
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
      .padding(.vertical, 11)
      .frame(minHeight: 48)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .modifier(Asking(act: act, asks: $asks))
  }
}
