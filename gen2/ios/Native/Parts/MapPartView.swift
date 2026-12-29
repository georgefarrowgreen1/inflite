import MapKit
import SwiftUI

/// A flight along a route. The map’s only told where to look from; how it goes is all in FlightSums.
@MainActor @Observable final class Flight {
  /// Where the map’s looked at from. A finger on it changes this too.
  var position: MapCameraPosition = .automatic
  private(set) var isFlying = false
  /// How far along, 0 to 1. Nil until it’s been flown.
  private(set) var part: Double?
  /// All of the route is in view.
  private(set) var isWhole = true
  private(set) var points: [CLLocationCoordinate2D] = []

  @ObservationIgnored private var encoded = ""
  @ObservationIgnored private var line: LineSums?
  @ObservationIgnored private var sums: FlightSums?
  @ObservationIgnored private var link: CADisplayLink?
  @ObservationIgnored private var last: CFTimeInterval = 0
  /// Where it set off from, and for how long it’s been coming away from there.
  @ObservationIgnored private var from: Aloft?
  @ObservationIgnored private var since = 0.0
  @ObservationIgnored private var seen: Aloft?
  @ObservationIgnored private var wide = 0.46
  @ObservationIgnored private var share = 0.5

  /// Its line, and how wide the picture is for its height.
  func take(_ encoded: String, wide: Double, share: Double) {
    let same = encoded == self.encoded, turned = abs(wide - self.wide) > 0.05
    guard !same || turned else { return }
    self.wide = wide
    self.share = share
    if !same {
      rest()
      self.encoded = encoded
      line = LineSums(encoded)
      points = (line?.points ?? []).map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) }
      sums = nil
      part = nil
    }
    if !isFlying, !same || isWhole { whole(moving: false) }
  }

  func fly() {
    guard !isFlying, let line else { return }
    if sums == nil || sums?.isDone == true { sums = FlightSums(line) }
    from = seen ?? line.whole(wide: wide, share: share)
    since = 0
    last = 0
    isWhole = false
    isFlying = true
    let link = CADisplayLink(target: FlightTick { [weak self] now in self?.step(now) }, selector: #selector(FlightTick.tick(_:)))
    let most: Float = ProcessInfo.processInfo.isLowPowerModeEnabled ? 30 : 120
    link.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: most, preferred: most)
    link.add(to: .main, forMode: .common)
    self.link = link
  }

  /// Stays where it’s got to. “Fly it” carries on from there.
  func rest() {
    link?.invalidate()
    link = nil
    isFlying = false
  }

  /// Back to all of it.
  func whole(moving: Bool) {
    rest()
    guard let line else { return }
    let to = line.whole(wide: wide, share: share)
    seen = to
    sums = nil
    part = nil
    isWhole = true
    if moving { withAnimation(.easeInOut(duration: 1.6)) { position = Self.camera(to) } } else { position = Self.camera(to) }
  }

  /// Where a finger’s left it.
  func left(_ camera: MapCamera) {
    guard !isFlying else { return }
    seen = Aloft(
      lat: camera.centerCoordinate.latitude, lon: camera.centerCoordinate.longitude, far: max(1, camera.distance), heading: camera.heading, pitch: camera.pitch)
  }
  func moved() { if !isFlying { isWhole = false } }

  private func step(_ now: CFTimeInterval) {
    defer { last = now }
    guard isFlying, last > 0, var next = sums else { return }
    let dt = min(0.1, now - last)
    since += dt
    // (it comes down to the start first, and sets off as it gets there)
    if since > 1.4 { next.step(dt) }
    sums = next
    part = next.part
    if next.isDone { return whole(moving: true) }
    let here = next.here
    var look = Aloft(lat: here.lat, lon: here.lon, far: next.far, heading: next.heading, pitch: 62)
    if let from, since < 2.6 {
      let k = since / 2.6
      look = from.to(look, k * k * (3 - 2 * k))
    }
    seen = look
    position = Self.camera(look)
  }

  private static func camera(_ a: Aloft) -> MapCameraPosition {
    .camera(MapCamera(centerCoordinate: CLLocationCoordinate2D(latitude: a.lat, longitude: a.lon), distance: a.far, heading: a.heading, pitch: a.pitch))
  }
}

/// What a display link tells. (It holds on to what it tells, so that can’t be the flight itself.)
private final class FlightTick: NSObject {
  private let does: @MainActor (CFTimeInterval) -> Void
  init(_ does: @escaping @MainActor (CFTimeInterval) -> Void) { self.does = does }
  @objc func tick(_ link: CADisplayLink) {
    let now = link.targetTimestamp
    MainActor.assumeIsolated { does(now) }
  }
}

/// The route on the real ground, in quiet colours, so that it’s the line that’s seen.
struct RouteMap: View {
  @Bindable var flight: Flight
  let says: String
  /// Whether a finger can move it. Not on a page that scrolls, where it’d be in the way.
  var moves = true

  var body: some View {
    Map(position: $flight.position, interactionModes: moves ? .all : []) {
      MapPolyline(coordinates: flight.points, contourStyle: .straight)
        .stroke(Color.white.opacity(0.9), style: StrokeStyle(lineWidth: 8, lineCap: .round, lineJoin: .round))
      MapPolyline(coordinates: flight.points, contourStyle: .straight)
        .stroke(Glow.coral, style: StrokeStyle(lineWidth: 4.5, lineCap: .round, lineJoin: .round))
    }
    .mapStyle(.standard(elevation: .realistic, emphasis: .muted, pointsOfInterest: .excludingAll, showsTraffic: false))
    .mapControlVisibility(.hidden)
    .onMapCameraChange(frequency: .onEnd) { context in flight.left(context.camera) }
    .onChange(of: flight.position.positionedByUser) { _, theirs in if theirs { flight.moved() } }
    .overlay { if flight.isFlying { catcher } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityAddTraits(.isImage)
  }

  /// While it flies, the first touch anywhere stops it there. The next is the map’s own.
  private var catcher: some View {
    Color.clear
      .contentShape(Rectangle())
      .gesture(DragGesture(minimumDistance: 0).onChanged { _ in flight.rest() })
      .ignoresSafeArea()
  }
}

/// “Fly it”, or “Stop”, and a way back to all of it once it’s been moved.
struct FlightButtons: View {
  let flight: Flight
  /// It stands out, unless something else on the page does.
  var stands = true
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 9)) : AnyLayout(HStackLayout(spacing: 9))
    across {
      // (with less motion it’s never flown: all of it is shown, and stays)
      if !still {
        Button { if flight.isFlying { flight.whole(moving: true) } else { flight.fly() } } label: {
          FlightLabel(text: flight.isFlying ? "Stop" : "Fly it", stands: stands)
        }
        .buttonStyle(Pressing())
        .sensoryFeedback(.impact(weight: .light), trigger: flight.isFlying)
      }
      if !flight.isWhole, !flight.isFlying {
        Button { flight.whole(moving: !still) } label: { FlightLabel(text: "See all of the route", stands: false) }
          .buttonStyle(Pressing())
      }
    }
  }
}

private struct FlightLabel: View {
  let text: String
  let stands: Bool
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard

  private var words: some View {
    Text(text)
      .font(.body.weight(.semibold))
      .foregroundStyle(stands ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
      .multilineTextAlignment(.center)
      .padding(.horizontal, 14)
      .padding(.vertical, 10)
      .frame(maxWidth: .infinity, minHeight: 48)
  }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 24, style: .continuous)
    if stands {
      words.background(Glow.accent, in: shape).contentShape(shape)
    } else if look == .full, !onCard {
      words.glass(24, live: true)
    } else {
      words.background(Ink.fill, in: shape).contentShape(shape)
    }
  }
}

/// The ups and downs, start to finish, and where the flight’s got to. It has no figures: the page’s own words have those.
struct FlightHeights: View {
  private let shape: [Double]
  let flight: Flight

  init(_ heights: [Double], flight: Flight) {
    shape = LineSums.shape(heights)
    self.flight = flight
  }

  var body: some View {
    ZStack {
      HeightsShape(heights: shape, closed: true).fill(Ink.fill)
      HeightsShape(heights: shape, closed: false).stroke(Ink.soft, style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
      if let part = flight.part {
        HeightsShape(heights: shape, closed: false)
          .stroke(LinearGradient(colors: [Glow.gold, Glow.coral], startPoint: .leading, endPoint: .trailing), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
          .mask { GeometryReader { room in Rectangle().frame(width: room.size.width * CGFloat(part) + 1).padding(.vertical, -4) } }
        GeometryReader { room in
          Circle()
            .fill(Color.white)
            .frame(width: 12, height: 12)
            .shadow(color: Color.black.opacity(0.4), radius: 2)
            .position(HeightsShape.place(shape, part, in: room.size))
        }
      }
    }
    .frame(height: 44)
    .accessibilityHidden(true)
  }
}

private struct HeightsShape: Shape {
  let heights: [Double]
  let closed: Bool

  nonisolated static func place(_ heights: [Double], _ part: Double, in size: CGSize) -> CGPoint {
    guard heights.count > 1 else { return .zero }
    let x = min(1, max(0, part)) * Double(heights.count - 1), a = min(Int(x), heights.count - 2)
    let y = heights[a] + (heights[a + 1] - heights[a]) * (x - Double(a))
    return CGPoint(x: size.width * CGFloat(part), y: size.height * CGFloat(1 - y * 0.92) - 1)
  }

  func path(in rect: CGRect) -> Path {
    var path = Path()
    guard heights.count > 1 else { return path }
    for i in heights.indices {
      let p = Self.place(heights, Double(i) / Double(heights.count - 1), in: rect.size)
      if i == 0 { path.move(to: p) } else { path.addLine(to: p) }
    }
    if closed {
      path.addLine(to: CGPoint(x: rect.width, y: rect.height))
      path.addLine(to: CGPoint(x: 0, y: rect.height))
      path.closeSubpath()
    }
    return path
  }
}

/// A route among other things on a page: a rounded map, that can be flown along, or opened as large as the phone.
struct MapPartView: View {
  private let part: MapPart
  private let reads: Bool
  /// How it climbs is on the page already, so it’s only here while it’s being flown.
  private let isQuiet: Bool
  @State private var flight = Flight()
  @State private var isLarge = false
  @Environment(\.scenePhase) private var phase
  @Environment(\.pageShows) private var shows

  init(_ part: MapPart, isQuiet: Bool = false) {
    self.part = part
    self.isQuiet = isQuiet
    reads = LineSums(part.line) != nil
  }

  var body: some View {
    if reads { drawn } else {
      Text(part.says)
        .font(.body)
        .foregroundStyle(Ink.main)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Room.card)
        .card()
    }
  }

  private var heights: [Double]? {
    guard let heights = part.heights, heights.count > 1, !isQuiet || flight.part != nil else { return nil }
    return heights
  }

  private var drawn: some View {
    VStack(spacing: 12) {
      GeometryReader { room in
        RouteMap(flight: flight, says: part.says, moves: false)
          .onAppear { flight.take(part.line, wide: room.size.width / max(1, room.size.height), share: 0.8) }
          .onChange(of: part.line) { _, line in flight.take(line, wide: room.size.width / max(1, room.size.height), share: 0.8) }
      }
      .frame(height: 260)
      .overlay(alignment: .topTrailing) { larger }
      .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
      if let heights { FlightHeights(heights, flight: flight).padding(.horizontal, 6) }
      if part.fly == true { FlightButtons(flight: flight, stands: false) }
    }
    .padding(8)
    .card(28)
    .onChange(of: phase) { _, now in if now != .active { flight.rest() } }
    .onChange(of: shows) { _, now in if !now { flight.rest() } }
    .onDisappear { flight.rest() }
    .fullScreenCover(isPresented: $isLarge) { LargeMap(part: part) }
  }

  private var larger: some View {
    Button {
      flight.rest()
      isLarge = true
    } label: {
      CornerLabel(glyph: "larger")
    }
    .buttonStyle(Pressing())
    .padding(8)
    .accessibilityLabel("See the map larger")
  }
}

/// The whole phone for the map, to be pushed about, pinched and flown.
private struct LargeMap: View {
  let part: MapPart
  @State private var flight = Flight()
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var phase

  var body: some View {
    RouteMap(flight: flight, says: part.says)
      .safeAreaInset(edge: .top, spacing: 0) {
        HStack {
          Spacer(minLength: 0)
          Button { dismiss() } label: { CornerLabel(glyph: "close") }
            .buttonStyle(Pressing())
            .accessibilityLabel("Close the map")
        }
        .padding(.horizontal, Room.side)
        .padding(.top, 4)
      }
      .safeAreaInset(edge: .bottom, spacing: 0) { foot }
      .environment(\.paperLook, .full)
      .onGeometryChange(for: CGSize.self) { $0.size } action: { size in
        guard size.height > 0 else { return }
        flight.take(part.line, wide: Double(size.width / size.height), share: 0.6)
      }
      .onChange(of: phase) { _, now in if now != .active { flight.rest() } }
      .onDisappear { flight.rest() }
      .accessibilityAction(.escape) { dismiss() }
  }

  private var foot: some View {
    VStack(spacing: Room.between) {
      if let heights = part.heights, heights.count > 1, flight.part != nil {
        FlightHeights(heights, flight: flight).padding(.horizontal, Room.card).padding(.vertical, 12).glass(26)
      }
      if part.fly == true { FlightButtons(flight: flight) }
    }
    .padding(.horizontal, Room.side)
    .padding(.bottom, 8)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
  }
}
