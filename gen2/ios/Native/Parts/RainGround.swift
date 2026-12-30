import MapKit
import SwiftUI

/// Where the map’s been moved to, and the way back.
@MainActor @Observable final class RainEye {
  fileprivate(set) var isAway = false
  @ObservationIgnored fileprivate var goes: (() -> Void)?
  func back() { goes?() }
}

/// Apple’s map, dark and quiet, with the web’s own pictures of the rain laid over it. The app asks nobody for the rain: the page makes the pictures and hands them over.
struct RainGround: View {
  let rain: RainBit
  let clock: RainClock
  let eye: RainEye
  let top: CGFloat
  let foot: CGFloat
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    RainMapView(rain: rain, pics: rain.steps.map { step in step.pic.flatMap { native.picture($0) } }, at: clock.at, eye: eye, top: top, foot: foot, still: still) { lat, lon in
      native.press("moved", value: String(format: "%.3f,%.3f", locale: Locale(identifier: "en_GB_POSIX"), lat, lon))
    } open: { href in native.open(href) }
  }
}

private struct RainMapView: UIViewRepresentable {
  let rain: RainBit
  let pics: [UIImage?]
  let at: Double
  let eye: RainEye
  let top: CGFloat
  let foot: CGFloat
  let still: Bool
  let moved: (Double, Double) -> Void
  let open: (String) -> Void

  func makeCoordinator() -> RainPilot { RainPilot(eye) }

  func makeUIView(context: Context) -> MKMapView {
    let map = MKMapView(frame: .zero)
    let look = MKStandardMapConfiguration(elevationStyle: .flat, emphasisStyle: .muted)
    look.pointOfInterestFilter = .excludingAll
    look.showsTraffic = false
    map.preferredConfiguration = look
    map.overrideUserInterfaceStyle = .dark
    // (each picture’s a square with north at its top: turned or tipped, the map wouldn’t fit under it)
    map.isRotateEnabled = false
    map.isPitchEnabled = false
    map.showsCompass = false
    map.setCameraZoomRange(MKMapView.CameraZoomRange(minCenterCoordinateDistance: 25_000, maxCenterCoordinateDistance: 2_400_000), animated: false)
    map.delegate = context.coordinator
    context.coordinator.begins(map)
    return map
  }

  func updateUIView(_ map: MKMapView, context: Context) {
    let its = context.coordinator
    its.moved = moved
    its.open = open
    its.still = still
    let edges = UIEdgeInsets(top: top, left: 12, bottom: foot + 6, right: 12)
    if abs(map.layoutMargins.bottom - edges.bottom) > 1 || map.layoutMargins.top != edges.top { map.layoutMargins = edges }
    its.take(rain)
    its.over.show(pics, at: at)
  }

  static func dismantleUIView(_ map: MKMapView, coordinator: RainPilot) { map.delegate = nil }
}

/// Keeps what’s over the map in its place as the map moves.
@MainActor final class RainPilot: NSObject, @preconcurrency MKMapViewDelegate {
  let over = RainOver()
  var moved: (Double, Double) -> Void = { _, _ in }
  var open: (String) -> Void = { _ in }
  var still = false
  private let eye: RainEye
  private weak var map: MKMapView?
  private var rain: RainBit?
  /// It’s been put over its place, once it had a size to be.
  private var isSet = false
  /// Until then it’s the page that’s moving it, and not a finger. (By the clock, as the map may not say it moved if it was there already)
  private var ours = Date.distantPast

  init(_ eye: RainEye) { self.eye = eye }

  func begins(_ map: MKMapView) {
    self.map = map
    over.frame = map.bounds
    over.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    over.laid = { [weak self] in self?.settles() }
    over.pressed = { [weak self] href in self?.open(href) }
    map.addSubview(over)
    eye.goes = { [weak self] in self?.home(moving: true) }
  }

  func take(_ now: RainBit) {
    let was = rain
    guard was != now else { return }
    rain = now
    if was?.others != now.others || was?.place != now.place { over.name(now) }
    if was?.areas != now.areas, let map {
      map.removeOverlays(map.overlays)
      map.addOverlays((now.areas ?? []).map(RainEdge.of), level: .aboveRoads)
    }
    if let was, was.lat != now.lat || was.lon != now.lon { home(moving: true) }
    lay()
  }

  /// The first time there’s room to be anywhere.
  private func settles() {
    guard let map, map.bounds.width > 1, map.bounds.height > 1 else { return }
    if !isSet, rain != nil {
      isSet = true
      home(moving: false)
    }
    lay()
  }

  private func home(moving: Bool) {
    guard let map, let rain, isSet else { return }
    ours = Date().addingTimeInterval(1.5)
    let near = MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: rain.lat, longitude: rain.lon), latitudinalMeters: 115_000, longitudinalMeters: 115_000)
    map.setRegion(map.regionThatFits(near), animated: moving && !still)
    if eye.isAway { eye.isAway = false }
  }

  private func lay() {
    guard let map, let rain, isSet else { return }
    let at = { (lat: Double, lon: Double) in map.convert(CLLocationCoordinate2D(latitude: lat, longitude: lon), toPointTo: self.over) }
    var box: CGRect?
    if let its = rain.box {
      let a = at(its.north, its.west), b = at(its.south, its.east)
      box = CGRect(x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y)
    }
    over.lay(box, here: at(rain.lat, rain.lon), blows: rain.blows, others: rain.others.map { at($0.lat, $0.lon) }, foot: map.layoutMargins.bottom)
  }

  func mapViewDidChangeVisibleRegion(_ map: MKMapView) { lay() }

  func mapView(_ map: MKMapView, regionDidChangeAnimated animated: Bool) {
    lay()
    if Date() < ours {
      ours = .distantPast
      return
    }
    guard isSet, let rain else { return }
    // (the middle of what’s seen of it, between the clock and the foot)
    let room = map.bounds.inset(by: map.layoutMargins), here = map.convert(CGPoint(x: room.midX, y: room.midY), toCoordinateFrom: map)
    let dot = map.convert(CLLocationCoordinate2D(latitude: rain.lat, longitude: rain.lon), toPointTo: map), isAway = hypot(dot.x - room.midX, dot.y - room.midY) > 40
    if eye.isAway != isAway { eye.isAway = isAway }
    moved(here.latitude, here.longitude)
  }

  func mapView(_ map: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
    guard let edge = overlay as? RainEdge else { return MKOverlayRenderer(overlay: overlay) }
    let its = MKPolygonRenderer(polygon: edge), ink = UIColor(RainInk.of(edge.level))
    its.strokeColor = ink.withAlphaComponent(0.9)
    its.fillColor = ink.withAlphaComponent(0.1)
    its.lineWidth = 2
    return its
  }
}

/// Where an official warning covers.
private final class RainEdge: MKPolygon {
  var level = RainBit.Area.Level.yellow

  static func of(_ area: RainBit.Area) -> RainEdge {
    let points = stride(from: 0, to: area.ring.count - 1, by: 2).map { CLLocationCoordinate2D(latitude: area.ring[$0], longitude: area.ring[$0 + 1]) }
    let its = RainEdge(coordinates: points, count: points.count)
    its.level = area.level
    return its
  }
}
