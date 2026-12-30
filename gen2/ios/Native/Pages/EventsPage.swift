import SwiftUI

/// Rides and races with others: how long until the next, over the hills it’s on, and then the rest by their days.
struct EventsPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View { StudioEvents(paper: paper) }
}

/// The same for all of them and for one: what’s first is over its hills, and the rest is as it comes.
struct StudioEvents: View {
  let paper: Paper

  private var first: EventBit? {
    for part in paper.parts { if case .studio(.event(let p)) = part.what { return p } }
    return nil
  }
  private var rest: [Part] { paper.parts.filter { if case .studio(.event) = $0.what { false } else { true } } }

  var body: some View {
    if let first {
      StudioDark(light: [StudioInk.dusk, StudioInk.dusk]) { EmptyView() } inside: {
        StudioNext(part: first)
        PaperParts(paper: paper, parts: rest)
      }
      .environment(\.arrows, true)
    } else { PaperPage(paper) }
  }
}
