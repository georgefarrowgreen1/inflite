import MapKit
import SwiftUI

/// A map of whatever a page has on one: its lines and its places. On a page that’s all about it, it can be pressed, and what’s on it dragged about.
/// What a finger does is said to the page in a few words (app/src/native/chart.ts), and the page says what’s on it now.
struct ChartPartView: View {
  let part: ChartPart
  let id: String
  @State private var isLarge = false
  @Environment(Native.self) private var native

  var body: some View {
    ChartMap(part: part, id: id, isLarge: false) { isLarge = true }
      .modifier(ChartRoom(size: part.size))
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .fullScreenCover(isPresented: $isLarge) {
        ChartMap(part: part, id: id, isLarge: true) { isLarge = false }
          .ignoresSafeArea(edges: .horizontal)
          .environment(native)
          .environment(Stage.shared)
          .environment(\.paperLook, .full)
          .accessibilityAction(.escape) { isLarge = false }
      }
      // (a sheet can’t come up from under it)
      .onChange(of: native.over != nil) { _, on in if on { isLarge = false } }
  }
}

private struct ChartRoom: ViewModifier {
  let size: String
  func body(content: Content) -> some View {
    if size == "fill" { content.containerRelativeFrame(.vertical) { tall, _ in max(300, tall * 0.52) } } else { content.frame(height: size == "row" ? 140 : 260) }
  }
}

private struct ChartMap: View {
  let part: ChartPart
  let id: String
  let isLarge: Bool
  let turn: () -> Void

  /// Something that’s been taken hold of, and where the finger is.
  private struct Carry: Equatable {
    var what: String
    var id: String
    var from: CLLocationCoordinate2D
    var at: CLLocationCoordinate2D
    static func == (a: Carry, b: Carry) -> Bool { a.what == b.what && a.id == b.id && a.at.latitude == b.at.latitude && a.at.longitude == b.at.longitude }
  }
  @State private var position: MapCameraPosition = .automatic
  @State private var size = CGSize.zero
  @State private var carry: Carry?
  /// (a finger that’s taken away never says that it ended)
  @GestureState private var drags = false
  @GestureState private var pulls = false
  /// They’ve moved it themselves, so it stays where they’ve put it until something else is asked for.
  @State private var isTheirs = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var moves: Bool { isLarge || part.size == "fill" }

  var body: some View {
    MapReader { map in
      drawn(map)
        .mapStyle(.standard(elevation: .realistic, emphasis: .muted, pointsOfInterest: .excludingAll, showsTraffic: false))
        .mapControlVisibility(.hidden)
        .coordinateSpace(.named("chart"))
        .onTapGesture(coordinateSpace: .named("chart")) { spot in tapped(spot, map) }
        .simultaneousGesture(pulling(map), including: moves && part.lines.contains { $0.hold == true } ? .all : .subviews)
    }
    .safeAreaInset(edge: .bottom, spacing: 0) { foot }
    .overlay(alignment: .topLeading) { chip }
    .overlay(alignment: .topTrailing) { tools }
    .onGeometryChange(for: CGSize.self) { $0.size } action: { now in
      let was = size
      size = now
      if now.height > 0, abs(was.width - now.width) > 1 || abs(was.height - now.height) > 1, !isTheirs { look(moving: false) }
    }
    .onChange(of: drags || pulls) { _, now in if !now, carry != nil { letGo() } }
    .onChange(of: part.view) { _, _ in
      isTheirs = false
      look(moving: true)
    }
    .onChange(of: part.lines.isEmpty && part.points.isEmpty) { _, none in if !none, !isTheirs { look(moving: true) } }
    .onChange(of: part.me) { _, _ in if part.view.is == "follow", !isTheirs { look(moving: true) } }
    .onChange(of: position.positionedByUser) { _, theirs in if theirs { isTheirs = true } }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(part.label)
  }

  // MARK: What’s on it

  private func drawn(_ map: MapProxy) -> some View {
    Map(position: $position, interactionModes: !moves || carry != nil ? [] : .all) {
      ForEach(Array(part.lines.enumerated()), id: \.offset) { _, line in
        if line.busy == true { MapPolyline(coordinates: ChartLook.points(line.line), contourStyle: .straight).stroke(Color.gray, style: ChartLook.stroke(line, more: 9)) }
        if line.behind != true, line.busy != true { MapPolyline(coordinates: ChartLook.points(line.line), contourStyle: .straight).stroke(Color.white.opacity(0.9), style: ChartLook.stroke(line, more: 3.5)) }
        if line.busy != true { MapPolyline(coordinates: ChartLook.points(line.line), contourStyle: .straight).stroke(ChartLook.ink(line), style: ChartLook.stroke(line, more: 0)) }
      }
      if let me = part.me {
        MapCircle(center: me.at.place, radius: min(4000, max(1, me.near))).foregroundStyle(Glow.lake.opacity(0.18))
        Annotation("Where you are", coordinate: me.at.place) { MeDot(course: me.course) }.annotationTitles(.hidden)
      }
      ForEach(part.dots ?? []) { dot in
        Annotation("", coordinate: dot.at.place) { Circle().fill(Glow.coral).stroke(Color.white, lineWidth: 1.5).frame(width: 9, height: 9) }.annotationTitles(.hidden)
      }
      ForEach(part.points) { point in
        Annotation(point.label, coordinate: carry?.what == "point" && carry?.id == point.id ? carry!.at : point.at.place) { pin(point, map) }.annotationTitles(.hidden)
      }
      if let carry, carry.what == "line" {
        MapPolyline(coordinates: [carry.from, carry.at]).stroke(Glow.gold, style: StrokeStyle(lineWidth: 3, lineCap: .round, dash: [2, 6]))
        Annotation("", coordinate: carry.at) { Circle().fill(Glow.gold).stroke(Color.white, lineWidth: 3).frame(width: 24, height: 24) }.annotationTitles(.hidden)
      }
      if let cursor = part.cursor {
        Annotation("", coordinate: cursor.place) { Circle().fill(Glow.sun).stroke(Color.white, lineWidth: 3).frame(width: 18, height: 18) }.annotationTitles(.hidden)
      }
    }
  }

  @ViewBuilder private func pin(_ point: ChartPart.Point, _ map: MapProxy) -> some View {
    let look = PinLook(point: point, isHeld: carry?.id == point.id)
    if part.picks == true || point.moves == true, moves {
      Button { if part.picks == true { say("point", id: point.id) } } label: { look.frame(width: 44, height: 44).contentShape(Circle()) }
        .buttonStyle(.plain)
        .accessibilityLabel(point.wrong == true ? "\(point.label), needs changing" : point.label)
        .accessibilityAddTraits(point.picked == true ? .isSelected : [])
        .highPriorityGesture(dragging(point, map), including: point.moves == true ? .all : .subviews)
    } else { look.accessibilityElement(children: .ignore).accessibilityLabel(point.label) }
  }

  // MARK: What a finger does

  private func dragging(_ point: ChartPart.Point, _ map: MapProxy) -> some Gesture {
    DragGesture(minimumDistance: 5, coordinateSpace: .named("chart"))
      .updating($drags) { _, now, _ in now = true }
      .onChanged { drag in
        guard let at = map.convert(drag.location, from: .named("chart")) else { return }
        carry = Carry(what: "point", id: point.id, from: point.at.place, at: at)
      }
      .onEnded { drag in
        defer { letGo() }
        if let at = map.convert(drag.location, from: .named("chart")) { say("move", id: point.id, at: at) }
      }
  }
  /// A finger rests on a line first, or the map could never be moved from there.
  private func pulling(_ map: MapProxy) -> some Gesture {
    LongPressGesture(minimumDuration: 0.25, maximumDistance: 8)
      .sequenced(before: DragGesture(minimumDistance: 0, coordinateSpace: .named("chart")))
      .updating($pulls) { value, now, _ in if case .second(true, _) = value { now = true } }
      .onChanged { now in
        guard case .second(true, let drag?) = now, let at = map.convert(drag.location, from: .named("chart")) else { return }
        if var on = carry {
          guard on.what == "line" else { return }
          on.at = at
          carry = on
        } else if let from = map.convert(drag.startLocation, from: .named("chart")), let line = held(from, near: width(drag.startLocation, map)) {
          isTheirs = true
          carry = Carry(what: "line", id: line, from: from, at: at)
        }
      }
      .onEnded { _ in
        guard let on = carry, on.what == "line" else { return }
        let far = MKMapPoint(on.from).distance(to: MKMapPoint(on.at))
        if far > 20 { say("hold", id: on.id, at: on.at, from: on.from) }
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
    part.lines.filter { $0.hold == true }.map { ($0.id, ChartLook.off(at, ChartLook.points($0.line))) }.filter { $0.1 <= near }.min { $0.1 < $1.1 }?.0
  }
  /// How many metres a finger’s as wide as, there.
  private func width(_ spot: CGPoint, _ map: MapProxy) -> Double {
    guard let a = map.convert(spot, from: .named("chart")), let b = map.convert(CGPoint(x: spot.x + 22, y: spot.y), from: .named("chart")) else { return 0 }
    return MKMapPoint(a).distance(to: MKMapPoint(b))
  }
  private func tapped(_ spot: CGPoint, _ map: MapProxy) {
    guard moves else { return turn() }
    guard part.taps == true, carry == nil, let at = map.convert(spot, from: .named("chart")) else { return }
    say("tap", at: at, near: width(spot, map))
  }
  private struct Done: Encodable {
    var t: String
    var id: String?
    var at: [Double]?
    var from: [Double]?
    var near: Double?
  }
  private func say(_ t: String, id: String? = nil, at: CLLocationCoordinate2D? = nil, from: CLLocationCoordinate2D? = nil, near: Double? = nil) {
    func two(_ c: CLLocationCoordinate2D) -> [Double] { [(c.latitude * 1e6).rounded() / 1e6, (c.longitude * 1e6).rounded() / 1e6] }
    let done = Done(t: t, id: id, at: at.map(two), from: from.map(two), near: near.map { $0.rounded() })
    if let data = try? JSONEncoder().encode(done), let words = String(data: data, encoding: .utf8) { native.press(self.id, value: words) }
  }

  // MARK: Where it’s looked at from

  private func look(moving: Bool, whole: Bool = false) {
    guard size.height > 0, let to = ChartLook.camera(part, size, whole: whole) else { return }
    if moving, !still { withAnimation(.easeInOut(duration: part.view.is == "follow" && !whole ? 0.9 : 0.5)) { position = to } } else { position = to }
  }

  // MARK: Round it

  @ViewBuilder private var chip: some View {
    if let chip = part.chip {
      Text(chip).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main).padding(.horizontal, 14).frame(minHeight: 40).glass(20).padding(12).padding(.trailing, 64)
    }
  }
  private var tools: some View {
    VStack(spacing: 8) {
      tool(isLarge ? "close" : "larger", isLarge ? "Close the map" : "See the map larger", turn)
      if moves {
        if part.me != nil {
          tool("locate", "Where I am") {
            isTheirs = part.view.is != "follow"
            if part.view.is == "follow" { look(moving: true) } else if let me = part.me { withAnimation(still ? nil : .easeInOut(duration: 0.5)) { position = ChartLook.at(me.at.place, zoom: 14, size) } }
          }
        }
        if !part.lines.isEmpty || part.points.count > 1 {
          tool("route", "Show it all") {
            isTheirs = part.view.is == "follow"
            look(moving: true, whole: true)
          }
        }
        ForEach(part.acts ?? [], id: \.id) { act in
          tool(act.glyph ?? "more", act.label) { native.press(act) }.disabled(act.off == true).opacity(act.off == true ? 0.45 : 1)
        }
      }
    }
    .padding(10)
  }
  private func tool(_ glyph: String, _ label: String, _ does: @escaping () -> Void) -> some View {
    Button(action: does) { CornerLabel(glyph: glyph).dynamicTypeSize(...DynamicTypeSize.xxLarge) }.buttonStyle(Pressing()).accessibilityLabel(label)
  }
  @ViewBuilder private var foot: some View {
    if let foot = part.foot, !foot.isEmpty {
      PartStack(parts: foot).environment(\.onCard, true).padding(Room.card).glass(24).padding(10).frame(maxWidth: Room.widest).frame(maxWidth: .infinity)
    }
  }
}

private struct PinLook: View {
  let point: ChartPart.Point
  let isHeld: Bool

  private var ground: Color { point.wrong == true ? Look.bad : point.picked == true || isHeld ? Glow.gold : Color(red: 0.063, green: 0.075, blue: 0.11) }
  var body: some View {
    ZStack {
      Circle().fill(ground).stroke(Color.white, lineWidth: 2.5).shadow(color: .black.opacity(0.3), radius: 3, y: 1)
      mark.foregroundStyle(point.picked == true || isHeld ? Glow.onAccent : Color.white)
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
      case "end": Image(systemName: "flag.checkered").font(.system(size: 13, weight: .bold))
      default: Glyph(point.glyph ?? (point.kind == "photo" ? "image" : point.kind == "person" ? "people" : "pin"), size: 15)
      }
    }
  }
}

/// Where they are, and which way they’re facing if that’s known.
private struct MeDot: View {
  let course: Double?
  var body: some View {
    ZStack {
      if let course {
        Image(systemName: "arrowtriangle.up.fill").font(.system(size: 13)).foregroundStyle(Glow.lake).offset(y: -18).rotationEffect(.degrees(course))
      }
      Circle().fill(Glow.lake).stroke(Color.white, lineWidth: 3).frame(width: 20, height: 20).shadow(color: .black.opacity(0.3), radius: 3)
    }
    .frame(width: 44, height: 44)
    .allowsHitTesting(false)
  }
}

@MainActor private enum ChartLook {
  private static var read: [String: [CLLocationCoordinate2D]] = [:]
  /// (the same line comes again every time anything on the map changes)
  static func points(_ encoded: String) -> [CLLocationCoordinate2D] {
    if let had = read[encoded] { return had }
    let all = (LineSums(encoded)?.points ?? []).map { CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon) }
    if read.count > 40 { read = [:] }
    read[encoded] = all
    return all
  }
  static func ink(_ line: ChartPart.Line) -> Color {
    if line.behind == true { return Color.gray.opacity(0.85) }
    return line.ink.flatMap(DrawnSums.colour).map { Color(.sRGB, red: $0.red, green: $0.green, blue: $0.blue, opacity: $0.much) } ?? Glow.coral
  }
  static func stroke(_ line: ChartPart.Line, more: CGFloat) -> StrokeStyle {
    let wide = 4.5 * CGFloat(line.wide), dash: [CGFloat] = more > 0 ? [] : line.dash == "long" ? [2.6, 2.2] : line.dash == "dots" ? [0.01, 1.9] : line.dash == "short" ? [0.9, 2.1] : []
    return StrokeStyle(lineWidth: wide + more, lineCap: .round, lineJoin: .round, dash: dash.map { $0 * wide })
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
    return .region(MKCoordinateRegion(center: place, latitudinalMeters: each * size.height, longitudinalMeters: each * size.width))
  }
  static func camera(_ part: ChartPart, _ size: CGSize, whole: Bool) -> MapCameraPosition? {
    if !whole, part.view.is == "at", let at = part.view.at { return Self.at(at.place, zoom: part.view.zoom ?? 11, size) }
    if !whole, part.view.is == "follow", let me = part.me {
      let far = ChartSums.metres(zoom: part.view.zoom ?? 15, lat: me.at.lat) * size.height * 1.87
      return .camera(MapCamera(centerCoordinate: me.at.place, distance: far, heading: part.view.turn == true ? me.course ?? 0 : 0, pitch: part.view.turn == true ? 45 : 0))
    }
    let all = part.lines.flatMap { points($0.line) } + part.points.map(\.at.place) + (part.dots ?? []).map(\.at.place)
    // (Britain, when there’s nothing on it yet)
    guard let first = all.first else { return .region(MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 54.4, longitude: -3.2), span: MKCoordinateSpan(latitudeDelta: 9.5, longitudeDelta: 9))) }
    var box = MKMapRect(origin: MKMapPoint(first), size: MKMapSize(width: 0, height: 0))
    for p in all { box = box.union(MKMapRect(origin: MKMapPoint(p), size: MKMapSize(width: 0, height: 0))) }
    if box.width < 800, box.height < 800 { return Self.at(first, zoom: 13, size) }
    return .rect(box.insetBy(dx: -max(box.width, box.height * 0.3) * 0.16, dy: -max(box.height, box.width * 0.3) * 0.2))
  }
}

private extension ChartPart.Spot {
  var place: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: lat, longitude: lon) }
}
