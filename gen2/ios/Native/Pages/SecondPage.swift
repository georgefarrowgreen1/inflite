import SwiftUI

/// This iPhone beside a ride that’s on another screen. Until there’s one it says where to open it; then it’s the ride’s own page.
struct SecondPage: View {
  private let paper: Paper

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    if paper.look == .full { SecondRide(paper: paper) } else {
      StudioDark(light: [Glow.hex(0x24130a), Glow.hex(0x160f10)]) { EmptyView() } inside: {
        Text(paper.title).font(.title.weight(.bold)).tracking(-0.6).foregroundStyle(Color.white).multilineTextAlignment(.center).padding(.top, 6).accessibilityAddTraits(.isHeader)
        PaperParts(paper: paper, parts: paper.parts)
      }
    }
  }
}

private struct SecondRide: View {
  let paper: Paper
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows

  /// The same page as a ride on the TV has.
  private var ride: Paper {
    var ride = paper
    ride.at = "/astra/ride"
    return ride
  }

  var body: some View {
    AstraPage(ride).onChange(of: shows, initial: true) { _, now in
      guard now else { return }
      stage.isAtTop = true
      stage.hero = true
      stage.veil = 0
      stage.sheetUp = false
    }
  }
}
