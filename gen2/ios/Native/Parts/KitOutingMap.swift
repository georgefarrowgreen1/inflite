import SwiftUI

/// The way they’ll go, on the real ground. It’s a picture on a page that scrolls, so a finger doesn’t move it: pressed, the outing opens.
struct OutingMap: View {
  let line: String
  /// How much of its foot has something over it. Apple’s own words are kept above that.
  let foot: CGFloat
  @State private var flight = Flight()

  var body: some View {
    RouteMap(flight: flight, says: "Where it goes", moves: false)
      .safeAreaPadding(.bottom, foot)
      .allowsHitTesting(false)
      .onGeometryChange(for: CGSize.self) { $0.size } action: { size in
        guard size.width > 0, size.height > 0 else { return }
        // (small enough that the faces under it are never over the line)
        flight.take(line, wide: Double(size.width / size.height), share: 0.62)
      }
      .onChange(of: line) { _, now in flight.take(now, wide: 1.21, share: 0.62) }
  }
}
