import SwiftUI

/// The workouts: how long they have, slid along, and what fits in it.
struct WorkoutsPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  private var hasShelf: Bool { paper.parts.contains { if case .plan(.shelf) = $0.what { return true } else { return false } } }

  var body: some View {
    if hasShelf {
      PageScroll(paper) { ForEach(paper.parts) { part in PartView(part) } }
    } else { PaperPage(paper) }
  }
}
