import SwiftUI

/// One job: the days it’s for (`Parts/TrustRotaView`), what it does and what came of it. Where the page is read off the web’s own, it’s laid out as any other is.
struct JobPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { PaperPage(paper) }
}
