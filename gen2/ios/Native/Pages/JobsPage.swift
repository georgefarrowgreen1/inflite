import SwiftUI

/// What the jobs left, answered where it is (`Parts/TrustTicksView`), and then the jobs they’ve set up. Where the page is read off the web’s own, it’s laid out as any other is.
struct JobsPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { PaperPage(paper) }
}
