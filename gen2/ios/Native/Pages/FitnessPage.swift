import SwiftUI

/// How ready they are, over the mountain: what’s next on glass, their week, the way to their race, and the rest under that.
struct FitnessPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  /// What’s next, where this part is that: one thing, by itself.
  private static func next(_ part: Part) -> PaperRow? {
    guard part.id == "what", case .list(let list) = part.what, list.rows.count == 1, let row = list.rows.first, row.acts == nil, row.tick == nil, row.turn == nil else { return nil }
    return row
  }

  var body: some View {
    PageScroll(paper) {
      ForEach(paper.parts) { part in
        if paper.look == .full, let row = Self.next(part) { SessionGlass(row: row) } else { PartView(part) }
      }
      PaperParts(paper: paper, parts: [])
    }
    .environment(\.arrows, true)
  }
}
