import MapKit
import SwiftUI

/// Where it covers, and where they are in it. Pressed, it’s the whole map.
struct NearWhere: View {
  let map: NearWarnPart.Where
  let level: RainBit.Area.Level
  let name: String
  @Environment(Native.self) private var native

  private var rings: [(id: String, all: [CLLocationCoordinate2D])] {
    map.areas.map { area in (area.id, stride(from: 0, to: area.ring.count - 1, by: 2).map { CLLocationCoordinate2D(latitude: area.ring[$0], longitude: area.ring[$0 + 1]) }) }
  }
  private var here: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: map.lat, longitude: map.lon) }
  /// All of it, and them, with some room round it.
  private var region: MKCoordinateRegion {
    let spots = rings.flatMap(\.all) + [here], lats = spots.map(\.latitude), lons = spots.map(\.longitude)
    let south = lats.min() ?? map.lat, north = lats.max() ?? map.lat, west = lons.min() ?? map.lon, east = lons.max() ?? map.lon
    return MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: (south + north) / 2, longitude: (west + east) / 2), span: MKCoordinateSpan(latitudeDelta: max(0.5, (north - south) * 1.3), longitudeDelta: max(0.5, (east - west) * 1.2)))
  }

  var body: some View {
    let ink = NearLevel.ink(level)
    Button { native.open(map.href) } label: {
      Map(initialPosition: .region(region), interactionModes: []) {
        ForEach(rings, id: \.id) { ring in
          MapPolygon(coordinates: ring.all).foregroundStyle(ink.opacity(0.36)).stroke(ink, lineWidth: 3)
        }
        Marker(map.place, systemImage: "house.fill", coordinate: here).tint(Glow.accent)
      }
      .mapStyle(.standard(elevation: .flat, emphasis: .muted, pointsOfInterest: .excludingAll))
      .allowsHitTesting(false)
      .frame(height: 252)
      .mask { LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.12), .init(color: .black, location: 0.88), .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom) }
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.99))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Where the \(name.lowercased()) warning covers, with \(map.place) on it")
    .accessibilityHint("Opens the map")
    .accessibilityAddTraits(.isButton)
  }
}
