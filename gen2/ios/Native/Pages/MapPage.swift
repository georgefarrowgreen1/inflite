import MapKit
import SwiftUI

/// Where they went, on Apple’s own map over the whole screen: the line in the colours of how hard it was, and a finger along it says what was so there.
struct MapPage: View {
  let title: String
  let part: GroundPart
  @State private var position: MapCameraPosition = .automatic
  @State private var stop: Int?
  @State private var places: [CLLocationCoordinate2D] = []
  @State private var runs: [Drawn] = []
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  private struct Drawn: Identifiable {
    let id: Int
    let points: [CLLocationCoordinate2D]
    let level: Int
  }
  private var stops: [GroundPart.Stop] { part.stops ?? [] }
  private var now: GroundPart.Stop? { stop.flatMap { stops.indices.contains($0) ? stops[$0] : nil } }

  init(title: String, part: GroundPart) {
    self.title = title
    self.part = part
    let lines: [[CLLocationCoordinate2D]] = part.lines.map { line in line.line.map { CLLocationCoordinate2D(latitude: $0[0], longitude: $0[1]) } }
    _runs = State(initialValue: part.drawn.enumerated().map { n, run in Drawn(id: n, points: Array(lines[run.line][run.from...run.to]), level: run.level) })
    _places = State(initialValue: (part.stops ?? []).map { lines[0][$0.i] })
  }

  var body: some View {
    MapReader { proxy in
      Map(position: $position, interactionModes: [.pan, .zoom, .rotate]) {
        // (a pale edge under all of it, so it’s seen over woods and roads alike)
        ForEach(runs) { run in MapPolyline(coordinates: run.points, contourStyle: .straight).stroke(Color(uiColor: .systemBackground).opacity(0.9), style: StrokeStyle(lineWidth: 9, lineCap: .round, lineJoin: .round)) }
        ForEach(runs) { run in MapPolyline(coordinates: run.points, contourStyle: .straight).stroke(ink(run.level), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round)) }
        ForEach(Array((part.ends ?? []).enumerated()), id: \.offset) { _, end in
          Annotation(end.label, coordinate: CLLocationCoordinate2D(latitude: end.at[0], longitude: end.at[1]), anchor: .center) { dot(end.is) }.annotationTitles(.hidden)
        }
        if let stop, places.indices.contains(stop) {
          Annotation("", coordinate: places[stop], anchor: .center) {
            Circle().fill(Color.white).frame(width: 22, height: 22).overlay { Circle().strokeBorder(Glow.coral, lineWidth: 5) }.shadow(radius: 3).accessibilityHidden(true)
          }
        }
      }
      .mapStyle(.standard(elevation: .realistic, emphasis: .muted, pointsOfInterest: .excludingAll, showsTraffic: false))
      .mapControlVisibility(.hidden)
      .gesture(
        LineHand(isOn: !places.isEmpty, near: { find($0, proxy, reach: 30, was: nil) != nil }) { at in
          // (once it’s on the line it stays with it, however far the finger strays)
          if let its = find(at, proxy, reach: 400, was: stop), its != stop { stop = its }
        }
      )
      .sensoryFeedback(.selection, trigger: stop)
    }
    .ignoresSafeArea()
    .overlay(alignment: .top) { top }
    .overlay(alignment: .bottom) { foot }
    .background { KeyWays(back: { native.shut() }) }
    .accessibilityElement(children: .contain)
    .accessibilityAddTraits(.isModal)
    .accessibilityAction(.escape) { native.shut() }
  }

  private func ink(_ level: Int) -> Color { level == 0 ? Glow.coral : FitsInk.zone(level) }
  private func find(_ at: CGPoint, _ proxy: MapProxy, reach: Double, was: Int?) -> Int? {
    let spots: [(x: Double, y: Double)] = places.map { place in
      guard let its = proxy.convert(place, to: .global) else { return (x: .infinity, y: .infinity) }
      return (x: Double(its.x), y: Double(its.y))
    }
    return WholeSums.stop(at: (x: Double(at.x), y: Double(at.y)), in: spots, was: was, reach: reach)
  }
  private func dot(_ kind: GroundPart.End.Kind) -> some View {
    Circle().fill(kind == .start ? Color.green : kind == .end ? Color.black : Glow.coral).frame(width: 16, height: 16).overlay { Circle().strokeBorder(Color.white, lineWidth: 3) }
  }

  private var top: some View {
    HStack(alignment: .top, spacing: 12) {
      if !title.isEmpty { Text(title).font(.headline).foregroundStyle(Ink.main).lineLimit(2).padding(.horizontal, 16).frame(minHeight: 46).glass(23).accessibilityAddTraits(.isHeader) }
      Spacer(minLength: 0)
      Button { native.shut() } label: { Glyph("close", size: 18).foregroundStyle(Ink.main).frame(width: 46, height: 46).glass(23, live: true).contentShape(Circle()) }
        .buttonStyle(Pressing(small: 0.9))
        .accessibilityLabel("Close")
    }
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .padding(.horizontal, 16)
    .padding(.top, 6)
  }
  @ViewBuilder private var foot: some View {
    if !stops.isEmpty || part.key?.isEmpty == false {
      VStack(alignment: .leading, spacing: 10) {
        if !stops.isEmpty { says }
        if let key = part.key, !key.isEmpty { keys(key) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(16)
      .glass(26)
      .padding(.horizontal, 16)
      .padding(.bottom, 8)
      .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    }
  }
  private var says: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(now?.title ?? "Run a finger along the line").font(now == nil ? .subheadline : .title2.weight(.semibold).monospacedDigit()).foregroundStyle(now == nil ? Ink.soft : Ink.main)
      if let text = now?.text { Text(text).font(.subheadline.monospacedDigit()).foregroundStyle(Ink.soft) }
    }
    .accessibilityElement()
    .accessibilityLabel(part.label)
    .accessibilityValue(now.map { [$0.title, $0.text].compactMap { $0 }.joined(separator: ", ") } ?? "")
    .accessibilityAdjustableAction { way in
      let step = max(1, stops.count / 20), was = stop ?? 0
      stop = way == .increment ? min(stops.count - 1, stop == nil ? 0 : was + step) : max(0, was - step)
    }
  }
  /// What each colour is, in words, as they’re never told by the colour alone.
  private func keys(_ key: [GroundPart.Key]) -> some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 14) { ForEach(key, id: \.level) { one($0) } }
      LazyVGrid(columns: [GridItem(.adaptive(minimum: type.isAccessibilitySize ? 200 : 110), alignment: .leading)], alignment: .leading, spacing: 6) { ForEach(key, id: \.level) { one($0) } }
    }
  }
  private func one(_ key: GroundPart.Key) -> some View {
    HStack(spacing: 6) {
      Circle().fill(ink(key.level)).frame(width: 9, height: 9).accessibilityHidden(true)
      Text(key.name).font(.footnote).foregroundStyle(Ink.main).fixedSize()
    }
  }
}

/// A finger on the line itself, and nowhere else: anywhere else moves the map. Where it is is where on the whole screen, as SwiftUI may put this on a view that’s larger than the map.
private struct LineHand: UIGestureRecognizerRepresentable {
  let isOn: Bool
  let near: (CGPoint) -> Bool
  let moved: (CGPoint) -> Void

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var near: ((CGPoint) -> Bool)?
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
      near?(touch.location(in: nil)) == true
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool { true }
  }
  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }
  func makeUIGestureRecognizer(context: Context) -> UILongPressGestureRecognizer {
    let hand = UILongPressGestureRecognizer()
    hand.minimumPressDuration = 0.06
    hand.allowableMovement = 1000
    hand.numberOfTouchesRequired = 1
    hand.delegate = context.coordinator
    context.coordinator.near = near
    hand.isEnabled = isOn
    return hand
  }
  func updateUIGestureRecognizer(_ recognizer: UILongPressGestureRecognizer, context: Context) {
    context.coordinator.near = near
    if recognizer.isEnabled != isOn { recognizer.isEnabled = isOn }
  }
  func handleUIGestureRecognizerAction(_ recognizer: UILongPressGestureRecognizer, context: Context) {
    switch recognizer.state {
    case .began, .changed: moved(recognizer.location(in: nil))
    default: break
    }
  }
}
