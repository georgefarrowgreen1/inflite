import SwiftUI

/// Seven days, each under its own sky (WeekRows), between the month they’re in and the day that’s pressed.
struct WeekPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { TurnPage(paper) }
}
