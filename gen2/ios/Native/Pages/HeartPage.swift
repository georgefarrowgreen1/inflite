import SwiftUI

/// Their heart, beating as it does at rest, then two weeks of what says most about it.
struct HeartPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { PaperPage(paper).environment(\.arrows, true) }
}
