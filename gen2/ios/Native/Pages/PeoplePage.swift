import SwiftUI

/// Chats, then people: who’s waiting for an answer first, as the page has them.
struct PeoplePage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PaperPage(paper)
  }
}
