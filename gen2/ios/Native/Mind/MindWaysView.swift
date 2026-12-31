import MapKit
import SwiftUI

/// A trip on the real map, a colour a day, from the top of the screen. The days are drawn one after another. It’s only looked at: the page scrolls under a finger.
struct MindWaysView: View {
  let ways: MindWays
  let tall: CGFloat
  /// What’s over the top of it: the clock and the corner’s buttons.
  let top: CGFloat
  @State private var shown = 0
  @State private var position: MapCameraPosition = .automatic
  @State private var wide: CGFloat = 0
  @Environment(\.accessibilityReduceMotion) private var still

  private var start: CLLocationCoordinate2D? { ways.at.flatMap { $0.count == 2 && abs($0[0]) <= 90 && abs($0[1]) <= 180 ? CLLocationCoordinate2D(latitude: $0[0], longitude: $0[1]) : nil } }

  var body: some View {
    Map(position: $position, interactionModes: []) {
      ForEach(Array(ways.lines.prefix(shown).enumerated()), id: \.offset) { _, way in
        MapPolyline(coordinates: MindTracks.points(way.line), contourStyle: .straight).stroke(MindInks.ground.opacity(0.75), style: StrokeStyle(lineWidth: 8, lineCap: .round, lineJoin: .round))
        MapPolyline(coordinates: MindTracks.points(way.line), contourStyle: .straight).stroke(MindInks.way(way.ink), style: StrokeStyle(lineWidth: 4.5, lineCap: .round, lineJoin: .round))
      }
      if let start {
        Annotation("", coordinate: start, anchor: .center) { Circle().fill(Color.white).frame(width: 15, height: 15).overlay { Circle().strokeBorder(MindInks.dark, lineWidth: 3.5) } }
      }
    }
    .mapStyle(.standard(elevation: .realistic, emphasis: .muted, pointsOfInterest: .excludingAll, showsTraffic: false))
    .mapControlVisibility(.hidden)
    .environment(\.colorScheme, .dark)
    .allowsHitTesting(false)
    .frame(height: tall)
    .overlay(alignment: .bottom) { LinearGradient(colors: [MindInks.ground.opacity(0), MindInks.ground], startPoint: .top, endPoint: .bottom).frame(height: 110) }
    .overlay(alignment: .top) { LinearGradient(colors: [MindInks.ground.opacity(0.7), MindInks.ground.opacity(0)], startPoint: .top, endPoint: .bottom).frame(height: 130) }
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { now in
      wide = now
      look()
    }
    .onChange(of: ways) { _, _ in look() }
    .task(id: ways.lines.count) { await draws() }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(ways.says)
    .accessibilityAddTraits(.isImage)
  }

  private func draws() async {
    guard !still else { return shown = ways.lines.count }
    while shown < ways.lines.count {
      try? await Task.sleep(nanoseconds: shown == 0 ? 400_000_000 : 260_000_000)
      if Task.isCancelled { return }
      shown += 1
    }
  }

  private func look() {
    guard wide > 0, let box = MindTracks.box(ways.lines.map(\.line)) else { return }
    let its = MindSums.seen(x: box.origin.x, y: box.origin.y, wide: box.size.width, high: box.size.height, in: (Double(wide), Double(tall)), side: 26, top: Double(top) + 14, foot: 64)
    position = .rect(MKMapRect(x: its.x, y: its.y, width: its.wide, height: its.high))
  }
}

/// Each line read once.
@MainActor private enum MindTracks {
  private static var read: [String: [CLLocationCoordinate2D]] = [:]

  static func points(_ line: String) -> [CLLocationCoordinate2D] {
    if let had = read[line] { return had }
    let its = (LineSums(line)?.points ?? []).map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) }
    if read.count > 24 { read = [:] }
    read[line] = its
    return its
  }
  static func box(_ lines: [String]) -> MKMapRect? {
    let all = lines.flatMap { points($0) }.map { MKMapPoint($0) }
    guard let first = all.first else { return nil }
    var from = first, to = first
    for at in all {
      from = MKMapPoint(x: min(from.x, at.x), y: min(from.y, at.y))
      to = MKMapPoint(x: max(to.x, at.x), y: max(to.y, at.y))
    }
    return MKMapRect(x: from.x, y: from.y, width: max(4000, to.x - from.x), height: max(4000, to.y - from.y))
  }
}
