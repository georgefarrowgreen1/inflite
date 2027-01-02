import SwiftUI

/// The one figure that matters first, with a line to slide along to what it was, then calm lists. Figures line up under each other, whatever they say.
struct MoneyPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  /// What they have altogether is over the line, so the line’s own figure is the quieter of the two.
  private var isLow: Bool { paper.parts.contains { $0.id == "whole" } }

  var body: some View {
    PageScroll(paper) {
      ForEach(paper.parts) { part in
        if case .track(let track) = part.what { TrackPartView(track, id: part.id, isLow: isLow) } else { PartView(part) }
      }
      if paper.hasMore { NewerLine() }
    }
    .monospacedDigit()
    .environment(\.arrows, true)
  }
}
