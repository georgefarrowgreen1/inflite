import SwiftUI

/// What they’ve kept, newest first, under the valley as it was on the day it was made.
struct LibraryPage: View {
  private let paper: Paper
  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    PaperPage(paper)
  }
}
