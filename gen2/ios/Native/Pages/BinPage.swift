import SwiftUI

/// The bin: what’s nearly gone is faint, and each has its days in a ring (KeptGone). It’s laid out as any other page is.
struct BinPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { PaperPage(paper) }
}
