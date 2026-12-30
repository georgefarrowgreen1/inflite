import SwiftUI

/// Storage. Where the page is read off the web’s own, it’s laid out as any other is.
struct StoragePage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { PaperPage(paper) }
}
