import SwiftUI

/// Fitness, as it begins: one answer for today over the last six weeks, then what they did or what’s next, how they are, their week, and everywhere
/// else as a picture each.
struct FrontPage: View {
  let paper: Paper
  let land: FrontLand
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 40

  private var parts: [Part] {
    paper.parts.filter { if case .front(.land) = $0.what { return false } else { return true } }
  }
  /// More than one was done today, so how it felt says which.
  private var isNamed: Bool {
    for part in paper.parts { if part.id == "did", case .front(.outs(let p)) = part.what { return p.items.count > 1 } }
    return false
  }
  /// (its words may need more room, and the mountains keep theirs)
  private var tall: CGFloat { 424 + max(0, min(large, 58) - 40) * 5 }

  var body: some View {
    HeroScroll(paper, tall: tall, titled: false) { LandView(part: land, tall: tall, top: 112) } inside: {
      ForEach(parts) { part in one(part) }
      PaperParts(paper: paper, parts: [])
    }
    .environment(\.arrows, true)
  }

  @ViewBuilder private func one(_ part: Part) -> some View {
    if part.id == "felt", case .choose(let p) = part.what, p.items.count == 5 { FrontFelt(part: p, id: part.id, isNamed: isNamed) } else { PartView(part) }
  }
}
