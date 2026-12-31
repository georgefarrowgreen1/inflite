import SwiftUI

/// Settings, on the plain ground: who they are at the top, then a few calm cards, with what’s wanted least folded away under what it’s about.
/// Nothing here ever moves or comes and goes by itself: what’s changed is just changed.
struct SettingsPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    // (its name is in the bar, once who they are has gone up under it)
    PageScroll(paper, title: you == nil ? nil : "") {
      if let you { AccountTop(row: you, page: paper.title).padding(.top, -14).padding(.bottom, 12) }
      ForEach(cards) { card in SettingsCardView(card: card) }
      PaperParts(paper: paper, parts: [])
    }
    .environment(\.arrows, true)
    .transaction(value: paper) { $0.animation = nil }
  }

  private var you: PaperRow? {
    for part in paper.parts where part.id == "you" {
      if case .list(let list) = part.what, let row = list.rows.first, row.face != nil { return row }
    }
    return nil
  }

  /// Lists whose ids start the same, up to a colon, are on one card. Everything else is as it is on any page.
  private var cards: [SettingsCard] {
    var out: [SettingsCard] = []
    let hasTop = you != nil
    for part in paper.parts where !(hasTop && part.id == "you") {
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
          if at > 0 { RowLine(lead: 32) }
          if case .list(let list) = part.what { SettingsRows(id: part.id, list: list) }
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .card()
      .environment(\.rowLead, 32)
      .padding(.top, 8)
    } else if let part = card.parts.first {
      PartView(part).padding(.top, part.id == "back" ? 0 : 8)
    }
  }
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
      if let fold = list.fold {
        FoldRow(label: fold, glyph: glyph, isOpen: isOpen) { withAnimation(still ? nil : Animation.small) { isOpen.toggle() } }
      }
      if list.fold == nil || isOpen {
        ForEach(Array(list.rows.enumerated()), id: \.element.id) { at, row in
          VStack(spacing: 0) {
            if at > 0 || list.fold != nil { RowLine(lead: 32) }
            RowView(row)
          }
          .background { if list.fold != nil { Rectangle().fill(Ink.fill).opacity(0.35) } }
          .transition(.opacity)
        }
      }
    }
  }
}

/// Who they are: their photo, their name and what they sign in as. Pressed, it’s the page about them.
private struct AccountTop: View {
  let row: PaperRow
  /// What the page is called, which is only read out: it’s the page’s heading, for whoever goes by those.
  let page: String
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.go(row.href, row.press) } label: {
      VStack(spacing: 0) {
        if let face = row.face { FaceView(face, size: 104).padding(.bottom, 14) }
        Text(row.title).font(.largeTitle.weight(.bold)).tracking(-0.7).foregroundStyle(Ink.main)
        if let detail = row.detail { Text(detail).font(.body).foregroundStyle(Ink.soft).padding(.top, 1) }
      }
      .multilineTextAlignment(.center)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, 24)
      .padding(.vertical, 8)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .accessibilityLabel([page, row.title, row.detail ?? ""].filter { !$0.isEmpty }.joined(separator: ", "))
    .accessibilityHint("Opens the page about you")
    .accessibilityAddTraits(.isHeader)
    .grows(row.href, corner: 26)
    .frame(maxWidth: .infinity)
  }
}
