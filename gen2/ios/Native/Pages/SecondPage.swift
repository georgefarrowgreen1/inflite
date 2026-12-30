import SwiftUI

/// The phone as Astra’s second screen. Where the page is read off the web’s own, it’s laid out as any other is.
struct SecondPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { PaperPage(paper) }
}
