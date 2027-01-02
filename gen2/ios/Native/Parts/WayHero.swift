import MapKit
import SwiftUI

/// A page about somewhere begins with it: the real ground up behind the clock, and the way drawing itself along it. A dot on it follows the
/// finger on whatever’s slid along further down. Pressed, it’s as large as the phone.
struct WayHero: View {
  let map: MapPart
  let spot: WaySpot
  @State private var line: LineSums?
  @State private var look: MapCameraPosition = .automatic
  /// The way as it’s on the screen, evenly along.
  @State private var places: [CGPoint] = []
  @State private var drawn: Double = 0
  @State private var isLarge = false
  @Environment(\.pageShows) private var shows
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  private static let many = 240

  var body: some View {
    GeometryReader { room in
      MapReader { reader in ground(reader, room.size) }
    }
    // (the clock and the corner’s buttons are over it: dark ones by day, as the map’s pale, and white ones by night)
    .overlay(alignment: .top) { LinearGradient(colors: [scheme == .dark ? Color.black.opacity(0.28) : Color.white.opacity(0.6), Color.clear], startPoint: .top, endPoint: .bottom).frame(height: 120).allowsHitTesting(false) }
    .overlay { Color.clear.contentShape(Rectangle()).onTapGesture { isLarge = true } }
    .overlay(alignment: .bottomTrailing) { larger }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(map.says)
    .accessibilityHint("Opens the map")
    .accessibilityAddTraits(.isButton)
    .accessibilityAction { isLarge = true }
    .fullScreenCover(isPresented: $isLarge) { LargeMap(part: map) }
  }

  private func ground(_ reader: MapProxy, _ size: CGSize) -> some View {
    Map(position: $look, interactionModes: []) {
      // (until its places on the screen are known, and if they never are, it’s the map’s own line)
      if places.isEmpty {
        MapPolyline(coordinates: plain, contourStyle: .straight)
          .stroke(Glow.coral.opacity(0.5), style: StrokeStyle(lineWidth: 4.5, lineCap: .round, lineJoin: .round))
      }
    }
    .mapStyle(.standard(elevation: .flat, emphasis: .muted, pointsOfInterest: .excludingAll, showsTraffic: false))
    .mapControlVisibility(.hidden)
    .onMapCameraChange(frequency: .onEnd) { _ in take(reader) }
    .onChange(of: size, initial: true) { _, now in aim(now) }
    .onChange(of: map.line) { _, _ in
      line = nil
      aim(size)
    }
    // (should the map never say that it’s come to rest)
    .task {
      try? await Task.sleep(nanoseconds: 700_000_000)
      if places.isEmpty { take(reader) }
    }
    .overlay { WayOver(places: places, drawn: still ? 1 : drawn, spot: spot) }
  }

  private var plain: [CLLocationCoordinate2D] { (line?.points ?? []).map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) } }

  private var larger: some View {
    Button { isLarge = true } label: { CornerLabel(glyph: "larger") }
      .buttonStyle(Pressing())
      .padding(14)
  }

  private func aim(_ size: CGSize) {
    guard size.width > 0, size.height > 0 else { return }
    if line == nil { line = LineSums(map.line) }
    guard let line else { return }
    places = []
    var from = line.whole(wide: Double(size.width / size.height), share: 0.56)
    // (straight down, and a little north of its middle, as the clock and the corner’s buttons have the top of it)
    from.pitch = 0
    look = .camera(MapCamera(centerCoordinate: CLLocationCoordinate2D(latitude: from.lat, longitude: from.lon), distance: from.far * 1.12, heading: 0, pitch: 0))
  }

  private func take(_ reader: MapProxy) {
    guard let line else { return }
    var all: [CGPoint] = []
    for i in 0...Self.many {
      let here = line.at(line.length * Double(i) / Double(Self.many))
      guard let place = reader.convert(CLLocationCoordinate2D(latitude: here.lat, longitude: here.lon), to: .local) else { return }
      all.append(place)
    }
    // (a map that isn’t laid out yet has everything in one place)
    guard let first = all.first, all.contains(where: { abs($0.x - first.x) + abs($0.y - first.y) > 12 }) else { return }
    if places != all { places = all }
    if drawn == 0 { withAnimation(still ? nil : .easeInOut(duration: 1.5)) { drawn = 1 } }
  }
}

/// The way over the map: drawn here, so that it can draw itself as smoothly as the phone can.
private struct WayOver: View {
  let places: [CGPoint]
  let drawn: Double
  let spot: WaySpot

  var body: some View {
    ZStack {
      let way = WayLine(places: places)
      way.trim(from: 0, to: drawn).stroke(Color.white.opacity(0.95), style: StrokeStyle(lineWidth: 9, lineCap: .round, lineJoin: .round)).shadow(color: .black.opacity(0.2), radius: 4, y: 2)
      way.trim(from: 0, to: drawn).stroke(Glow.hex(0xee5b46), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
      if let first = places.first { end(first).opacity(drawn > 0 ? 1 : 0) }
      WayDot(places: places, spot: spot)
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  private func end(_ at: CGPoint) -> some View {
    Circle().fill(Color.white).overlay { Circle().strokeBorder(Glow.hex(0x2ba272), lineWidth: 4) }.frame(width: 17, height: 17).position(at)
  }
}

/// (by itself, so that only this is drawn again as a finger moves it)
private struct WayDot: View {
  let places: [CGPoint]
  let spot: WaySpot

  var body: some View {
    if let part = spot.part, places.count > 1 {
      let x = min(1, max(0, part)) * Double(places.count - 1), a = min(Int(x), places.count - 2), k = CGFloat(x - Double(a))
      Circle()
        .fill(Color.white)
        .overlay { Circle().strokeBorder(Glow.hex(0xee5b46), lineWidth: 5) }
        .frame(width: 24, height: 24)
        .shadow(color: .black.opacity(0.35), radius: 5, y: 2)
        .position(x: places[a].x + (places[a + 1].x - places[a].x) * k, y: places[a].y + (places[a + 1].y - places[a].y) * k)
    }
  }
}

private struct WayLine: Shape {
  let places: [CGPoint]

  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.addLines(places)
    return path
  }
}
