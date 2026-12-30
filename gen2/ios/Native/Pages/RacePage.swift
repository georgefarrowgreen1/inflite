import SwiftUI

/// One race: how long there is or how long it took, over its own hills, and then how to go at it. Where the page is read off the web’s own, it’s
/// laid out as any other is.
struct RacePage: View {
  private let paper: Paper
  private let race: RaceBit?

  init(_ paper: Paper) {
    self.paper = paper
    race = paper.race
  }

  var body: some View {
    if let race {
      HeroScroll(paper, tall: 480, titled: false) { RaceHero(race, tall: 480, top: 112) } inside: { RaceUnder(paper) }
        .environment(\.arrows, true)
    } else { PaperPage(paper) }
  }
}
