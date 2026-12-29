import SwiftUI

/// Settings, on the plain ground: who they are, then a few calm cards, with what’s wanted least folded away under what it’s about.
/// Nothing here ever moves or comes and goes by itself: what’s changed is just changed.
struct SettingsPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PageScroll(paper) {
      ForEach(cards) { card in SettingsCardView(card: card) }
      PaperParts(paper: paper, parts: [])
    }
    .environment(\.arrows, true)
    .transaction(value: paper) { $0.animation = nil }
  }

  /// Lists whose ids start the same, up to a colon, are on one card. Everything else is as it is on any page.
  private var cards: [SettingsCard] {
    var out: [SettingsCard] = []
    for part in paper.parts {
      if let name = Self.cardName(part), let last = out.last, last.name == name {
        out[out.count - 1].parts.append(part)
      } else {
        out.append(SettingsCard(id: part.id, name: Self.cardName(part), parts: [part]))
      }
    }
    return out
  }

  private static func cardName(_ part: Part) -> String? {
    guard case .list = part.what, let colon = part.id.firstIndex(of: ":") else { return nil }
    return String(part.id[..<colon])
  }
}

private struct SettingsCard: Identifiable {
  let id: String
  let name: String?
  var parts: [Part]
}

private struct SettingsCardView: View {
  let card: SettingsCard

  var body: some View {
    if card.name != nil {
      VStack(spacing: 0) {
        ForEach(Array(card.parts.enumerated()), id: \.element.id) { at, part in
          if at > 0 { SettingsLine() }
          if case .list(let list) = part.what { SettingsRows(id: part.id, list: list) }
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .card()
      .padding(.top, 8)
    } else if let part = card.parts.first {
      if part.id == "you", case .list(let list) = part.what, let row = list.rows.first, row.face != nil {
        AccountCard(row: row)
      } else {
        PartView(part).padding(.top, part.id == "out" ? 14 : 0)
      }
    }
  }
}

private struct SettingsLine: View {
  var body: some View { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, Room.card + Room.lead + 12) }
}

/// Rows of a card, or a row that opens where it is with the rest under it.
private struct SettingsRows: View {
  let id: String
  let list: ListPart
  @State private var isOpen = false
  @Environment(\.accessibilityReduceMotion) private var still

  /// What’s on the fold’s own tile: a fold has only words of its own.
  private var glyph: String {
    let glyphs: [String: String] = ["life:day": "calendar", "life:people": "people", "rest:ai": "chat", "rest:privacy": "lock", "rest:storage": "folder", "help:help": "bird"]
    return glyphs[id] ?? list.rows.first?.glyph ?? "gear"
  }

  var body: some View {
    VStack(spacing: 0) {
      if let fold = list.fold { button(fold) }
      if list.fold == nil || isOpen {
        ForEach(Array(list.rows.enumerated()), id: \.element.id) { at, row in
          VStack(spacing: 0) {
            if at > 0 || list.fold != nil { SettingsLine() }
            RowView(row)
          }
          .background { if list.fold != nil { Rectangle().fill(Ink.fill).opacity(0.35) } }
          .transition(.opacity)
        }
      }
    }
  }

  private func button(_ words: String) -> some View {
    Button {
      withAnimation(still ? nil : Animation.small) { isOpen.toggle() }
    } label: {
      HStack(spacing: 12) {
        GlyphTile(glyph).frame(minWidth: Room.lead)
        Text(words)
          .font(.body.weight(.semibold))
          .tracking(-0.2)
          .foregroundStyle(Ink.main)
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
        Glyph("down", size: 15).foregroundStyle(Ink.soft).opacity(0.7).rotationEffect(.degrees(isOpen ? 180 : 0))
      }
      .padding(.horizontal, Room.card)
      .padding(.vertical, 11)
      .frame(minHeight: 52)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .accessibilityValue(isOpen ? "Open" : "Closed")
  }
}

/// Who they are: their photo, larger than on a row, and what’s known of them.
private struct AccountCard: View {
  let row: PaperRow
  @EnvironmentObject private var native: Native

  var body: some View {
    Button { if let href = row.href { native.open(href) } } label: {
      HStack(spacing: 14) {
        if let face = row.face { FaceView(face, size: 54) }
        VStack(alignment: .leading, spacing: 2) {
          Text(row.title).font(.title3.weight(.semibold)).foregroundStyle(Ink.main)
          if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        Glyph("next", size: 15).foregroundStyle(Ink.soft).opacity(0.7)
      }
      .padding(.horizontal, Room.card)
      .padding(.vertical, 12)
      .frame(minHeight: 78)
      .card()
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows()
  }
}
