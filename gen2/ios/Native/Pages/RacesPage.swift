import SwiftUI

/// Races. The next one is the page: how long there is, over its own hills, and then the others. With none to come, or where the page is read off the
/// web’s own, it’s laid out as any other is.
struct RacesPage: View {
  private let paper: Paper
  private let race: RaceBit?

  init(_ paper: Paper) {
    self.paper = paper
    race = paper.race
  }

  var body: some View {
    if let race {
      HeroScroll(paper, tall: 500, titled: false) { RaceHero(race, tall: 500, top: 112) } inside: { RaceUnder(paper) }
        .environment(\.arrows, true)
    } else { PaperPage(paper) }
  }
}
