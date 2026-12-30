import MapKit
import SwiftUI

/// The map that’s the planner’s page. Pressed, or a place on it dragged, or a line held and pulled, it’s said to the page as any map’s is (app/src/native/chart.ts).
struct PlannerMapView: View {
  let ground: PlannerBit.Ground
  /// All of the route in one, for how far along it something is.
  let line: String?
  let spot: WaySpot
  let eye: PlannerEye
  let top: CGFloat
  let foot: CGFloat
  let id: String

  /// Something that’s been taken hold of, and where the finger is.
  private struct Carry: Equatable {
    var isLine: Bool
    var id: String
    var from: CLLocationCoordinate2D
    var at: CLLocationCoordinate2D
    static func == (a: Carry, b: Carry) -> Bool { a.isLine == b.isLine && a.id == b.id && a.at.latitude == b.at.latitude && a.at.longitude == b.at.longitude }
  }
  @State private var position: MapCameraPosition = .automatic
  @State private var size = CGSize.zero
  @State private var carry: Carry?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    MapReader { map in
      drawn(map)
        .mapStyle(.standard(elevation: .realistic, emphasis: .muted, pointsOfInterest: .excludingAll, showsTraffic: false))
        .mapControlVisibility(.hidden)
        // (what’s fitted goes in the part that can be seen, and Apple’s own words stay over the panel)
        .safeAreaPadding(.top, top)
        .safeAreaPadding(.bottom, foot)
        .coordinateSpace(.named("planner"))
        .onTapGesture(coordinateSpace: .named("planner")) { place in tapped(place, map) }
        .simultaneousGesture(pulling(map), including: ground.lines.contains { $0.hold == true } ? .all : .subviews)
    }
    .onGeometryChange(for: CGSize.self) { $0.size } action: { now in
      let was = size
      size = now
      if now.height > 0, abs(was.width - now.width) > 1 || abs(was.height - now.height) > 1, !eye.isTheirs { look(moving: false) }
    }
    .onChange(of: foot) { _, _ in if !eye.isTheirs { look(moving: true) } }
    .onChange(of: ground.view) { _, _ in
      eye.isTheirs = false
      look(moving: true)
    }
    .onChange(of: ground.lines.isEmpty && ground.points.isEmpty) { _, none in if !none, !eye.isTheirs { look(moving: true) } }
    .onChange(of: position.positionedByUser) { _, theirs in if theirs { eye.isTheirs = true } }
    .onChange(of: eye.whole) { _, _ in
      eye.isTheirs = false
      look(moving: true, whole: true)
    }
    .onChange(of: eye.me) { _, _ in goes(to: ground.me) }
    .sensoryFeedback(.impact(weight: .medium), trigger: carry?.id) { _, now in now != nil }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(ground.label)
  }

  // MARK: What’s on it

  private func drawn(_ map: MapProxy) -> some View {
    Map(position: $position, interactionModes: carry != nil ? [] : .all) {
      lines(ground.lines.filter { $0.behind == true })
      lines(ground.lines.filter { $0.behind != true })
      if let me = ground.me {
        MapCircle(center: OutLands.place(me.at), radius: min(4000, max(1, me.near))).foregroundStyle(Glow.lake.opacity(0.18))
        Annotation("Where you are", coordinate: OutLands.place(me.at)) { PlannerDot(ink: OutInk.me, size: 20) }.annotationTitles(.hidden)
      }
      ForEach(ground.points) { point in
        Annotation(point.label, coordinate: carry?.isLine == false && carry?.id == point.id ? carry!.at : OutLands.place(point.at)) { pin(point, map) }.annotationTitles(.hidden)
      }
      if let carry, carry.isLine {
        MapPolyline(coordinates: [carry.from, carry.at]).stroke(PlannerInk.way, style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: [2, 6]))
        Annotation("", coordinate: carry.at) { PlannerDot(ink: PlannerInk.way, size: 28) }.annotationTitles(.hidden)
      }
      if let part = spot.part, let line, let sums = PlannerPen.sums(line) {
        Annotation("", coordinate: PlannerPen.place(sums, part)) { PlannerDot(ink: PlannerInk.way, size: 22) }.annotationTitles(.hidden)
      }
    }
  }

  /// (all their edges first, so that where one piece of the way meets the next there’s no seam)
  @MapContentBuilder private func lines(_ all: [ChartPart.Line]) -> some MapContent {
    ForEach(Array(all.enumerated()), id: \.offset) { _, one in
      MapPolyline(coordinates: PlannerPen.points(one.line), contourStyle: .straight).stroke(PlannerPen.rim(one), style: PlannerPen.stroke(one, more: one.busy == true ? 9 : 4))
    }
    ForEach(Array(all.enumerated()), id: \.offset) { _, one in
      MapPolyline(coordinates: PlannerPen.points(one.line), contourStyle: .straight).stroke(PlannerPen.ink(one), style: PlannerPen.stroke(one, more: 0))
    }
  }

  private func pin(_ point: ChartPart.Point, _ map: MapProxy) -> some View {
    Button { say(PlannerDone(t: "point", id: point.id)) } label: { PlannerPin(point: point, isHeld: carry?.id == point.id).frame(width: 44, height: 44).contentShape(Circle()) }
      .buttonStyle(.plain)
      .accessibilityLabel(point.wrong == true ? "\(point.label), needs changing" : point.label)
      .accessibilityAddTraits(point.picked == true ? .isSelected : [])
      .highPriorityGesture(dragging(point, map), including: point.moves == true ? .all : .subviews)
  }

  // MARK: What a finger does

  private func dragging(_ point: ChartPart.Point, _ map: MapProxy) -> some Gesture {
    DragGesture(minimumDistance: 5, coordinateSpace: .named("planner"))
      .onChanged { drag in
        guard let at = map.convert(drag.location, from: .named("planner")) else { return }
        eye.isTheirs = true
        carry = Carry(isLine: false, id: point.id, from: OutLands.place(point.at), at: at)
      }
      .onEnded { drag in
        if let at = map.convert(drag.location, from: .named("planner")) { say(PlannerDone(t: "move", id: point.id, at: at)) }
        letGo()
      }
  }
  /// A finger rests on a line first, or the map could never be moved from there.
  private func pulling(_ map: MapProxy) -> some Gesture {
    LongPressGesture(minimumDuration: 0.25, maximumDistance: 8)
      .sequenced(before: DragGesture(minimumDistance: 0, coordinateSpace: .named("planner")))
      .onChanged { now in
        guard case .second(true, let drag?) = now, let at = map.convert(drag.location, from: .named("planner")) else { return }
        if var on = carry {
          guard on.isLine else { return }
          on.at = at
          carry = on
        } else if let from = map.convert(drag.startLocation, from: .named("planner")), let line = held(from, near: width(drag.startLocation, map)) {
          eye.isTheirs = true
          carry = Carry(isLine: true, id: line, from: from, at: at)
        }
      }
      .onEnded { _ in
        guard let on = carry, on.isLine else { return }
        if MKMapPoint(on.from).distance(to: MKMapPoint(on.at)) > 20 { say(PlannerDone(t: "hold", id: on.id, at: on.at, from: on.from)) }
        letGo()
      }
  }
  /// (it stays where it was put until the page has had time to say so itself)
  private func letGo() {
    let was = carry
    Task { @MainActor in
      try? await Task.sleep(for: .milliseconds(600))
      if carry == was { carry = nil }
    }
  }
  private func held(_ at: CLLocationCoordinate2D, near: Double) -> String? {
    // (a place that’s there is taken hold of by itself)
    guard !ground.points.contains(where: { $0.moves == true && MKMapPoint(OutLands.place($0.at)).distance(to: MKMapPoint(at)) <= near }) else { return nil }
    return ground.lines.filter { $0.hold == true }.map { ($0.id, PlannerPen.off(at, PlannerPen.points($0.line))) }.filter { $0.1 <= near }.min { $0.1 < $1.1 }?.0
  }
  /// How many metres a finger’s as wide as, there.
  private func width(_ place: CGPoint, _ map: MapProxy) -> Double {
    guard let a = map.convert(place, from: .named("planner")), let b = map.convert(CGPoint(x: place.x + 22, y: place.y), from: .named("planner")) else { return 0 }
    return MKMapPoint(a).distance(to: MKMapPoint(b))
  }
  private func tapped(_ place: CGPoint, _ map: MapProxy) {
    guard carry == nil, let at = map.convert(place, from: .named("planner")) else { return }
    say(PlannerDone(t: "tap", at: at, near: width(place, map).rounded()))
  }
  private func say(_ done: PlannerDone) {
    if let data = try? JSONEncoder().encode(done), let words = String(data: data, encoding: .utf8) { native.press(id, value: words) }
  }

  // MARK: Where it’s looked at from

  private var seen: CGSize { CGSize(width: size.width, height: max(120, size.height - top - foot)) }
  private func look(moving: Bool, whole: Bool = false) {
    guard size.height > 0 else { return }
    let to = PlannerPen.camera(ground, seen, whole: whole)
    if moving, !still { withAnimation(.easeInOut(duration: 0.55)) { position = to } } else { position = to }
  }
  private func goes(to me: ChartPart.Me?) {
    guard let me else { return }
    eye.isTheirs = true
    withAnimation(still ? nil : .easeInOut(duration: 0.55)) { position = PlannerPen.at(OutLands.place(me.at), zoom: 14, seen) }
  }
}

/// What a finger did, as the page reads it.
private struct PlannerDone: Encodable {
  var t: String
  var id: String?
  var at: [Double]?
  var from: [Double]?
  var near: Double?

  init(t: String, id: String? = nil, at: CLLocationCoordinate2D? = nil, from: CLLocationCoordinate2D? = nil, near: Double? = nil) {
    self.t = t
    self.id = id
    self.at = at.map(Self.two)
    self.from = from.map(Self.two)
    self.near = near
  }
  private static func two(_ c: CLLocationCoordinate2D) -> [Double] { [(c.latitude * 1e6).rounded() / 1e6, (c.longitude * 1e6).rounded() / 1e6] }
}

private struct PlannerDot: View {
  let ink: Color
  let size: CGFloat

  var body: some View {
    Circle().fill(ink).stroke(Color.white, lineWidth: 3.5).frame(width: size, height: size).shadow(color: .black.opacity(0.3), radius: 3, y: 1).allowsHitTesting(false)
  }
}

private struct PlannerPin: View {
  let point: ChartPart.Point
  let isHeld: Bool

  private var isLit: Bool { point.picked == true || isHeld }
  private var ground: Color { point.wrong == true ? Look.bad : isLit ? PlannerInk.way : Color(red: 0.063, green: 0.075, blue: 0.11) }
  var body: some View {
    ZStack {
      Circle().fill(ground).stroke(Color.white, lineWidth: 2.5).shadow(color: .black.opacity(0.3), radius: 3, y: 1)
      mark.foregroundStyle(isLit && point.wrong != true ? Glow.onAccent : Color.white)
    }
    .frame(width: 30, height: 30)
    .scaleEffect(isHeld ? 1.35 : 1)
    .animation(.spring(duration: 0.25), value: isHeld)
  }
  @ViewBuilder private var mark: some View {
    if point.wrong == true { Image(systemName: "exclamationmark").font(.system(size: 14, weight: .bold)) } else {
      switch point.kind {
      case "number": Text(point.n.map(String.init) ?? "").font(.system(size: 14, weight: .bold))
      case "start": Image(systemName: "flag.fill").font(.system(size: 12, weight: .bold))
      default: Glyph(point.glyph ?? "pin", size: 15)
      }
    }
  }
}

@MainActor private enum PlannerPen {
  private static var read: [String: (sums: LineSums, points: [CLLocationCoordinate2D])] = [:]
  /// (the same lines come again every time anything on the map changes, and for each step of a finger along the hills)
  private static func had(_ line: String) -> (sums: LineSums, points: [CLLocationCoordinate2D])? {
    if let had = read[line] { return had }
    guard let sums = LineSums(line) else { return nil }
    if read.count > 80 { read = [:] }
    let now = (sums: sums, points: sums.points.map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) })
    read[line] = now
    return now
  }
  static func sums(_ line: String) -> LineSums? { had(line)?.sums }
  static func points(_ line: String) -> [CLLocationCoordinate2D] { had(line)?.points ?? [] }

  /// A main road has a dark edge, and everything else a white one, so that it’s seen over any land.
  static func rim(_ line: ChartPart.Line) -> Color { line.busy == true ? Color(red: 0.36, green: 0.38, blue: 0.44) : Color.white.opacity(line.behind == true ? 0.8 : 1) }
  static func ink(_ line: ChartPart.Line) -> Color { line.busy == true ? Color.clear : line.behind == true ? PlannerInk.other : PlannerInk.way }
  static func stroke(_ line: ChartPart.Line, more: CGFloat) -> StrokeStyle {
    let wide = 4.5 * CGFloat(line.wide), dash: [CGFloat] = more > 0 ? [] : line.dash == "long" ? [2.6, 2.2] : line.dash == "dots" ? [0.01, 1.9] : line.dash == "short" ? [0.9, 2.1] : []
    return StrokeStyle(lineWidth: wide + more, lineCap: .round, lineJoin: .round, dash: dash.map { $0 * wide })
  }
  static func place(_ sums: LineSums, _ part: Double) -> CLLocationCoordinate2D {
    let p = sums.at(sums.length * part)
    return CLLocationCoordinate2D(latitude: p.lat, longitude: p.lon)
  }
  /// How many metres somewhere is off a line.
  static func off(_ at: CLLocationCoordinate2D, _ line: [CLLocationCoordinate2D]) -> Double {
    let p = MKMapPoint(at), per = MKMapPointsPerMeterAtLatitude(at.latitude), all = line.map { MKMapPoint($0) }
    var least = Double.infinity
    for (a, b) in zip(all, all.dropFirst()) {
      let dx = b.x - a.x, dy = b.y - a.y, long = dx * dx + dy * dy
      let f = long > 0 ? max(0, min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / long)) : 0
      least = min(least, hypot(p.x - a.x - f * dx, p.y - a.y - f * dy))
    }
    return least / per
  }
  static func at(_ place: CLLocationCoordinate2D, zoom: Double, _ size: CGSize) -> MapCameraPosition {
    let each = ChartSums.metres(zoom: zoom, lat: place.latitude)
    return .region(MKCoordinateRegion(center: place, latitudinalMeters: each * Double(size.height), longitudinalMeters: each * Double(size.width)))
  }
  static func camera(_ ground: PlannerBit.Ground, _ size: CGSize, whole: Bool) -> MapCameraPosition {
    if !whole, ground.view.is == "at", let to = ground.view.at { return at(OutLands.place(to), zoom: ground.view.zoom ?? 11, size) }
    let all = ground.lines.flatMap { PlannerPen.points($0.line) } + ground.points.map { OutLands.place($0.at) }
    // (Britain, when there’s nothing on it yet)
    guard let first = all.first else { return .region(MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 54.4, longitude: -3.2), span: MKCoordinateSpan(latitudeDelta: 9.5, longitudeDelta: 9))) }
    var box = MKMapRect(origin: MKMapPoint(first), size: MKMapSize(width: 0, height: 0))
    for p in all { box = box.union(MKMapRect(origin: MKMapPoint(p), size: MKMapSize(width: 0, height: 0))) }
    if box.width < 800, box.height < 800 { return at(first, zoom: 13, size) }
    return .rect(box.insetBy(dx: -max(box.width, box.height * 0.3) * 0.09, dy: -max(box.height, box.width * 0.3) * 0.09))
  }
}
