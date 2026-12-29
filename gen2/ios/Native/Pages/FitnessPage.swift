import SwiftUI

/// How ready they are and what’s next, over the valley.
struct FitnessPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PaperPage(paper)
  }
}
