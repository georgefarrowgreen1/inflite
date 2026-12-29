import SwiftUI

/// A few places, each with the one thing worth knowing about it.
struct TilesPartView: View {
  private let part: TilesPart
  init(_ part: TilesPart) { self.part = part }
  var body: some View { EmptyView() }
}
/// Things as they look, side by side to be pushed along.
struct CardsPartView: View {
  private let part: CardsPart
  init(_ part: CardsPart) { self.part = part }
  var body: some View { EmptyView() }
}
/// The few they’re in touch with most.
struct FacesPartView: View {
  private let part: FacesPart
  init(_ part: FacesPart) { self.part = part }
  var body: some View { EmptyView() }
}
