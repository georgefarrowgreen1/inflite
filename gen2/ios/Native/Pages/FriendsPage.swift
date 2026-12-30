import SwiftUI

/// Who they train with: the next time out, what’s coming up, and what’s been shared. Its parts are in that order already, each of them drawn for
/// here, so it’s only how rows are that’s different.
struct FriendsPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PageScroll(paper) { PaperParts(paper: paper, parts: paper.parts) }.environment(\.arrows, true)
  }
}
