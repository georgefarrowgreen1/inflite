import SwiftUI

/// One ride or race with others: how long there is, over its own hills, whoever’s in it, and how it stands once it’s on.
struct EventPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { StudioEvents(paper: paper) }
}
