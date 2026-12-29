import SwiftUI

/// The one figure that matters first, then the shape of the month, then calm lists. Figures line up under each other, whatever they say.
struct MoneyPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PaperPage(paper)
      .monospacedDigit()
      .environment(\.arrows, true)
  }
}
