import SwiftUI

extension EnvironmentValues {
  /// Settings’ rows are straight on the ground, with hairlines between them and nothing behind them.
  @Entry var setsAreFlat: Bool = false
}

/// Any page of Settings but the first: its name large at the top, then plain rows, what they’re for over them, and a quiet line where something has to be said. Nothing’s on a card, and nothing has a picture.
struct SettledPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    let foot = FootActs(paper.parts)
    PageScroll(paper) { SettledParts(paper: paper, parts: foot.rest) }
      .safeAreaInset(edge: .bottom, spacing: 0) {
        if !foot.acts.isEmpty { FootBar(acts: foot.acts).environment(\.paperLook, paper.look) }
      }
      .environment(\.arrows, true)
      .environment(\.setsAreFlat, true)
  }
}

/// How far in everything on it stands, inside the page’s own: with the name at its top.
enum SettledRoom {
  static let side: CGFloat = 4
}

private struct SettledParts: View {
  let paper: Paper
  let parts: [Part]

  var body: some View {
    VStack(alignment: .leading, spacing: 18) { ForEach(parts.filter(isDrawn)) { part in one(part) } }
      .frame(maxWidth: .infinity, alignment: .leading)
      .environment(\.onCard, false)
      .environment(\.actsAreFlat, true)
    if paper.hasMore { NewerLine() }
    if paper.waiting == true { ProgressView().frame(maxWidth: .infinity, minHeight: 60).accessibilityLabel("Opening") }
  }

  /// (what this app can’t draw has no room kept for it)
  private func isDrawn(_ part: Part) -> Bool { if case .other = part.what { false } else { true } }

  @ViewBuilder private func one(_ part: Part) -> some View {
    if case .list(let p) = part.what { SettledRows(part: p) } else if case .acts = part.what { PartView(part).padding(.horizontal, SettledRoom.side) } else { PartView(part) }
  }
}

/// A list with nothing behind it. Its rows are pressed from one side of the page to the other.
private struct SettledRows: View {
  let part: ListPart
  @State private var isOpen = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let title = part.title { PartTitle(title: title) }
      VStack(spacing: 0) {
        if let fold = part.fold {
          FoldRow(label: fold, isOpen: isOpen) { withAnimation(still ? nil : Animation.small) { isOpen.toggle() } }
          if isOpen { RowLine(lead: 0) }
        }
        if part.fold == nil || isOpen { ListRows(part: part) }
      }
      .padding(.horizontal, SettledRoom.side - Room.card)
    }
  }
}
