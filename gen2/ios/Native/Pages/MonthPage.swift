import SwiftUI

/// A month, and the one after it: weeks to press (MonthPartView).
struct MonthPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { TurnPage(paper) }
}
