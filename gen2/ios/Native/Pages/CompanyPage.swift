import SwiftUI

/// A company, whether or not they own any of it. Where the page is read off the web’s own, it’s laid out as any other is.
struct CompanyPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { InvestPage(paper) }
}
