import SwiftUI

/// Their season. As hills, it’s the page’s own beginning: every week of it, slid along to the race. Before that it was a climb: the race is the top, and what they’ve done is how far up they are. The two names on it follow the
/// mountain as the valley draws it, behind the words, and fade as those come up over them.
struct SeasonPage: View {
  private let paper: Paper
  private let peaks: PeaksPart?
  private let hills: HillsPart?
  @EnvironmentObject private var stage: Stage

  init(_ paper: Paper) {
    var rest = paper, peaks: PeaksPart?, hills: HillsPart?
    for part in paper.parts { if case .peaks(let p) = part.what { peaks = p } }
    if paper.look != .full, let first = paper.parts.first, case .hills(let p) = first.what {
      hills = p
      rest.parts.removeFirst()
    }
    if paper.look == .full, peaks != nil {
      rest.parts = paper.parts.filter { part in if case .peaks = part.what { return false } else { return true } }
    }
    self.paper = rest
    self.hills = hills
    self.peaks = paper.look == .full ? peaks : nil
  }

  var body: some View {
    if let hills {
      HeroScroll(paper, tall: 476, titled: false) { HillsView(hills, tall: 476, top: 116) } inside: { PaperParts(paper: paper, parts: paper.parts) }
        .environment(\.arrows, true)
    } else { climb }
  }

  private var climb: some View {
    PaperPage(paper)
      .environment(\.arrows, true)
      // (room for how far up they are, as well as the top)
      .environment(\.skyRoom, peaks == nil ? 0.26 : 0.44)
      .background {
        if let peaks {
          GeometryReader { room in PeaksNames(part: peaks, size: room.size) }
            .ignoresSafeArea()
            .opacity(1 - stage.veil)
            .environment(\.paperLook, .full)
        }
      }
  }
}
