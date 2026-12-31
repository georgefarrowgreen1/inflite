import MapKit
import SwiftUI

/// The way ahead on a map, leaning back as they move and flat while they stand still. It’s only looked at: a finger on it moves between the page’s faces.
struct OutLandView: View {
  let land: OutPart.Land
  let one: String
  let isMoving: Bool
  /// What’s over its foot, so that they aren’t under it.
  let foot: CGFloat
  /// And over either side, with the phone on its side.
  var lead: CGFloat = 0
  var trail: CGFloat = 0
  /// Another face of the page is over it.
  var isHidden = false
  @State private var position: MapCameraPosition = .automatic
  @State private var isSet = false
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows

  var body: some View {
    Map(position: $position, interactionModes: isMoving ? [] : [.pan, .zoom]) {
      if let way = land.way {
        let parts = OutLands.parted(way, land.along ?? 0)
        MapPolyline(coordinates: parts.ahead, contourStyle: .straight).stroke(OutInk.edge, style: Self.stroke(11))
        MapPolyline(coordinates: parts.ahead, contourStyle: .straight).stroke(OutInk.way, style: Self.stroke(7.5))
        MapPolyline(coordinates: parts.behind, contourStyle: .straight).stroke(OutInk.behind, style: Self.stroke(6))
      }
      if let been = land.been { MapPolyline(coordinates: OutLands.points(been), contourStyle: .straight).stroke(OutInk.me, style: Self.stroke(6)) }
      if let back = land.back { MapPolyline(coordinates: OutLands.points(back), contourStyle: .straight).stroke(OutInk.way, style: StrokeStyle(lineWidth: 6, lineCap: .round, dash: [1, 11])) }
      if let me = land.me {
        Annotation("", coordinate: OutLands.place(me.at), anchor: .center) { OutArrow(course: me.course.map { $0 - facing(me) }, isFlat: isMoving) }
      } else { UserAnnotation() }
    }
    .mapStyle(.standard(elevation: .flat, emphasis: .muted, pointsOfInterest: .excludingAll, showsTraffic: false))
    .mapControlVisibility(.hidden)
    .safeAreaPadding(.bottom, foot)
    .safeAreaPadding(.leading, lead)
    .safeAreaPadding(.trailing, trail)
    .onChange(of: land.me, initial: true) { _, _ in look() }
    .onChange(of: isMoving) { _, _ in look() }
    .onChange(of: land.way) { _, _ in look() }
    .onChange(of: land.north) { _, _ in look() }
    .onChange(of: foot) { _, _ in look() }
    .onChange(of: lead) { _, _ in look() }
    .onChange(of: isHidden) { _, _ in look() }
    .accessibilityHidden(true)
  }

  private static func stroke(_ wide: CGFloat) -> StrokeStyle { StrokeStyle(lineWidth: wide, lineCap: .round, lineJoin: .round) }
  private func facing(_ me: OutPart.Me) -> Double { isMoving && land.north != true ? me.course ?? 0 : 0 }

  private func look() {
    guard shows && !isHidden || !isSet else { return }
    let to: MapCameraPosition
    if let me = land.me {
      let far: Double = one == "ride" ? 1100 : 650, leans = isMoving && land.north != true
      to = .camera(MapCamera(centerCoordinate: leans && me.course != nil ? OutLands.ahead(me.at, far * 0.13, facing(me)) : OutLands.place(me.at), distance: isMoving ? far : far * 2.4, heading: facing(me), pitch: leans ? 58 : 0))
    } else if let way = land.way, let box = OutLands.box(way) {
      to = .rect(box)
    } else { to = .userLocation(fallback: .automatic) }
    // (it glides from one second to the next, as they do)
    if isSet, !still, !ProcessInfo.processInfo.isLowPowerModeEnabled { withAnimation(isMoving ? .linear(duration: 1) : .easeInOut(duration: 0.7)) { position = to } } else { position = to }
    isSet = true
  }
}

private struct OutArrow: View {
  let course: Double?
  let isFlat: Bool

  var body: some View {
    ZStack {
      Circle().fill(OutInk.me.opacity(0.18)).frame(width: 54, height: 54)
      if let course {
        OutArrowShape().fill(OutInk.me).stroke(OutInk.rim, style: StrokeStyle(lineWidth: 2.5, lineJoin: .round)).frame(width: 25, height: 31).rotationEffect(.degrees(course)).shadow(color: .black.opacity(0.35), radius: 4, y: 2)
      } else {
        Circle().fill(OutInk.me).stroke(OutInk.rim, lineWidth: 3).frame(width: 20, height: 20)
      }
    }
    .allowsHitTesting(false)
  }
}
private struct OutArrowShape: Shape {
  func path(in rect: CGRect) -> Path {
    var p = Path()
    p.move(to: CGPoint(x: rect.midX, y: rect.minY))
    p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
    p.addLine(to: CGPoint(x: rect.midX, y: rect.maxY - rect.height * 0.22))
    p.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
    p.closeSubpath()
    return p
  }
}

/// The same line comes every second, so it’s read once.
@MainActor enum OutLands {
  private static var read: [String: LineSums] = [:]
  private static var last: (line: String, step: Int, behind: [CLLocationCoordinate2D], ahead: [CLLocationCoordinate2D])?

  static func sums(_ line: String) -> LineSums? {
    if let had = read[line] { return had }
    guard let sums = LineSums(line) else { return nil }
    if read.count > 6 { read = [:] }
    read[line] = sums
    return sums
  }
  static func place(_ at: ChartPart.Spot) -> CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: at.lat, longitude: at.lon) }
  /// So many metres on from there, the way they’re facing: what’s ahead is worth more of the page than what’s behind.
  static func ahead(_ at: ChartPart.Spot, _ metres: Double, _ course: Double) -> CLLocationCoordinate2D {
    let turn = course * .pi / 180, narrow = max(0.05, cos(at.lat * .pi / 180))
    return CLLocationCoordinate2D(latitude: min(90, max(-90, at.lat + metres * cos(turn) / 111_320)), longitude: LineSums.wrap(at.lon + metres * sin(turn) / 111_320 / narrow))
  }
  static func points(_ line: String) -> [CLLocationCoordinate2D] { (sums(line)?.points ?? []).map(Self.spot) }
  private static func spot(_ p: LineSums.Point) -> CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon) }

  /// What’s behind them and what’s ahead, cut again each ten metres.
  static func parted(_ line: String, _ along: Double) -> (behind: [CLLocationCoordinate2D], ahead: [CLLocationCoordinate2D]) {
    guard let sums = sums(line) else { return ([], []) }
    let step = Int(sums.length * along / 10)
    if let last, last.line == line, last.step == step { return (last.behind, last.ahead) }
    let behind = OutLine.cut(sums, 0, along).map(spot), ahead = OutLine.cut(sums, along, 1).map(spot)
    last = (line, step, behind, ahead)
    return (behind, ahead)
  }
  static func box(_ line: String) -> MKMapRect? {
    let all = points(line)
    guard let first = all.first else { return nil }
    let box = all.reduce(MKMapRect(origin: MKMapPoint(first), size: MKMapSize(width: 0, height: 0))) { $0.union(MKMapRect(origin: MKMapPoint($1), size: MKMapSize(width: 0, height: 0))) }
    return box.insetBy(dx: -max(box.size.width * 0.16, 800), dy: -max(box.size.height * 0.16, 800))
  }
}
