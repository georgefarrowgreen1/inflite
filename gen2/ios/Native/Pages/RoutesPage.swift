import SwiftUI

/// Their routes. When the page has one of them to show on the ground, that’s the page, with the rest over it.
struct RoutesPage: View {
  private let paper: Paper
  private let map: MapPart?

  init(_ paper: Paper) {
    self.paper = paper
    map = GroundPage.map(of: paper)
  }

  var body: some View {
    if let map { GroundPage(paper: paper, map: map) } else { PaperPage(paper) }
  }
}
