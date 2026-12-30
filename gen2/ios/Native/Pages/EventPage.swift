import SwiftUI

/// One of Astra’s events. Where the page is read off the web’s own, it’s laid out as any other is.
struct EventPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { PaperPage(paper) }
}
