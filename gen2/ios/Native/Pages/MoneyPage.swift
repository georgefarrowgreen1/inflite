import SwiftUI

/// Figures first, and the valley steps back. They line up under each other, whatever they say.
struct MoneyPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PaperPage(paper)
      .monospacedDigit()
  }
}
