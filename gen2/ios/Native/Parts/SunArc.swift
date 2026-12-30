import SwiftUI
import UIKit

/// The sun’s way over the lake, with the day’s things along it. The sun’s dragged, and at night the moon: what’s behind goes with it. What’s
/// said of the hour it’s at is the page’s to choose.
struct SunArc: View {
  let items: [ArcPart.Bead]
  /// The hours there’s weather for.
  let skies: [Sky]
  /// When the sun’s up and down, where that’s known.
  let up: Double?
  let down: Double?
  let now: Double
  /// How they read how warm it is. Nil where the page hasn’t said, and then it isn’t shown.
  let celsius: Bool?
  /// What’s next at the hour it’s at, for someone who can’t see it change.
  let then: String?
  /// From its top to its lower end.
  let rise: CGFloat
  /// Any other day has all of its things still to come, and an hour to go back to in place of now.
  var isToday = true
  /// It’s been taken hold of, and let go: a wheel under it turns with it, and comes to rest.
  var held: (Bool) -> Void = { _ in }
  @Binding var hour: Double?

  @State private var holds = false
  @State private var spot = SunSpot()
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows
  @EnvironmentObject private var native: Native

  /// Room over the top of it, under its lower end for the hour, and at either side of it.
  static let over: CGFloat = 26
  static let under: CGFloat = 70
  private static let side: CGFloat = 8

  private var at: Double { hour ?? now }
  private var warmth: String? { celsius.flatMap { ArcSums.warmth(at, skies, celsius: $0) } }
  private var isMoon: Bool { ArcSums.isMoon(at, up: up, down: down) }

  var body: some View {
    GeometryReader { room in laid(room.size.width) }
      // (the sky behind leaves its own moon out while this one’s there)
      .onChange(of: shows, initial: true) { _, now in ValleyPlace.shared.hasOwnMoon = now }
      .onDisappear { ValleyPlace.shared.hasOwnMoon = false }
      .frame(height: Self.over + rise + Self.under)
      .sensoryFeedback(.selection, trigger: Int(at)) { _, _ in holds && items.isEmpty }
  }

  private func laid(_ width: CGFloat) -> some View {
    let arc = ArcSums(width: Double(max(1, width - Self.side * 2)), height: Double(rise))
    let sun = CGPoint(x: Self.side + CGFloat(arc.along(at)), y: Self.over + CGFloat(arc.down(at)))
    let tag = CGPoint(x: min(max(sun.x, 56), max(56, width - 56)), y: sun.y + 50)
    return ZStack(alignment: .topLeading) {
      SunWay()
        .stroke(Color.white.opacity(0.62), style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [0.1, 7]))
        .frame(width: CGFloat(arc.width), height: rise)
        .offset(x: Self.side, y: Self.over)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
      track(arc, sun, tag)
      GlassTogether(spacing: 2) {
        ZStack(alignment: .topLeading) {
          Color.clear.allowsHitTesting(false)
          beads(arc, sun, tag)
          HourTag(time: ArcSums.clock(at), warmth: warmth).position(tag).allowsHitTesting(false).accessibilityHidden(true)
        }
      }
      SunOrb(isMoon: isMoon)
        .frame(width: 30, height: 30)
        .scaleEffect(holds && !still ? 1.25 : 1)
        .position(sun)
        .allowsHitTesting(false)
    }
  }

  // MARK: - The day’s things

  private func beads(_ arc: ArcSums, _ sun: CGPoint, _ tag: CGPoint) -> some View {
    let places = arc.beads(items.map(\.at), now: isToday ? now : ArcSums.first)
    let its = (x: Double(sun.x - Self.side), y: Double(sun.y - Self.over))
    let words = (x: Double(tag.x - Self.side), y: Double(tag.y - Self.over), wide: warmth == nil ? 36.0 : 50.0, high: 17.0)
    return ForEach(places.filter { $0.at < items.count }, id: \.at) { place in
      let seen = ArcSums.seen(place, sun: its, tag: words)
      Bead(bead: items[place.at])
        .scaleEffect(still ? 1 : 0.7 + 0.3 * CGFloat(seen))
        .opacity(seen)
        .animation(still ? nil : Animation.small, value: seen)
        .position(x: Self.side + CGFloat(place.x), y: Self.over + CGFloat(place.y))
        .allowsHitTesting(seen > 0.5)
    }
  }

  // MARK: - Dragging it

  /// All of the way takes the finger, so the sun needn’t be hit exactly, and a page that’s pulled up from here still scrolls.
  private func track(_ arc: ArcSums, _ sun: CGPoint, _ tag: CGPoint) -> some View {
    Color.clear
      .contentShape(Rectangle())
      .onGeometryChange(for: CGPoint.self) { $0.frame(in: .global).origin } action: { spot.origin = $0 }
      // (the sun, and the words under it, are the weather’s way in)
      .onTapGesture { at in
        let x = at.x - sun.x, y = at.y - sun.y
        if x * x + y * y < 30 * 30 || (abs(at.x - tag.x) < 58 && abs(at.y - tag.y) < 22) { weather() }
      }
      .gesture(SunPull(spot: spot, sun: sun, moved: { drag($0, arc) }, ended: { letGo() }))
      .accessibilityElement()
      .accessibilityLabel("Time of day")
      .accessibilityHint("Changes the light and the weather behind the page, and says what’s next then")
      .accessibilityValue([ArcSums.clock(at), warmth, then].compactMap { $0 }.joined(separator: ", "))
      .accessibilityAdjustableAction { way in
        switch way {
        case .increment: hour = min(ArcSums.last - 1.0 / 12, at.rounded(.down) + 1)
        case .decrement: hour = max(ArcSums.first, at.rounded(.up) - 1)
        @unknown default: break
        }
      }
      .accessibilityAction(named: "Weather") { weather() }
      .accessibilityAction(named: isToday ? "Back to now" : "Back to the whole day") { goBack() }
  }

  private func drag(_ x: CGFloat, _ arc: ArcSums) {
    let to = arc.hour(Double(x - Self.side))
    // (it catches where it is now)
    let next: Double? = abs(to - now) < 0.13 ? nil : to
    if holds {
      if hour != next { hour = next }
    } else {
      held(true)
      withAnimation(still ? nil : Animation.small) {
        holds = true
        hour = next
      }
    }
  }
  private func letGo() {
    withAnimation(still ? nil : Animation.small) { holds = false }
    held(false)
  }
  private func weather() { if !skies.isEmpty { native.open("/weather") } }
  private func goBack() { withAnimation(still ? nil : Animation.page) { hour = nil } }
}

/// The line of it.
private struct SunWay: Shape {
  func path(in rect: CGRect) -> Path {
    let arc = ArcSums(width: Double(rect.width), height: Double(rect.height))
    var path = Path()
    for step in 0...76 {
      let hour = ArcSums.first + Double(step) * 0.25
      let point = CGPoint(x: rect.minX + CGFloat(arc.along(hour)), y: rect.minY + CGFloat(arc.down(hour)))
      if step == 0 { path.move(to: point) } else { path.addLine(to: point) }
    }
    return path
  }
}

/// One of the day’s things, small and round: it opens its page.
private struct Bead: View {
  let bead: ArcPart.Bead
  @EnvironmentObject private var native: Native

  var body: some View {
    Button { native.open(bead.href) } label: {
      Group {
        if let face = bead.face {
          FaceView(face, size: 26)
        } else {
          Image(systemName: Glyph.symbol(bead.glyph ?? "clock")).font(.system(size: 14, weight: .semibold)).foregroundStyle(Ink.main)
        }
      }
      .frame(width: 32, height: 32)
      .glass(16, live: true)
      .frame(width: Look.tap, height: Look.tap)
      .contentShape(Circle())
    }
    .buttonStyle(Pressing(small: 0.88))
    .grows()
    .accessibilityLabel("\(bead.title), \(bead.time)")
  }
}

/// Under the sun: the hour it’s at, and how warm it is then.
struct HourTag: View {
  let time: String
  let warmth: String?
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(spacing: 8) {
      Text(time)
      if let warmth { Text(warmth).contentTransition(still ? .identity : .numericText()) }
    }
    .font(.subheadline.weight(.semibold))
    .monospacedDigit()
    .foregroundStyle(Ink.main)
    .fixedSize()
    .padding(.horizontal, 14)
    .frame(minHeight: 34)
    .glass(17)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
  }
}

/// Where the way is on the screen. (Kept, and not watched: nothing’s drawn again because it moved)
final class SunSpot {
  var origin: CGPoint = .zero
}

/// The sun pulled along its way: at once and any way when it’s the sun itself that’s taken, and only across from anywhere else.
private struct SunPull: UIGestureRecognizerRepresentable {
  let spot: SunSpot
  let sun: CGPoint
  /// How far across the way’s own view the finger is.
  let moved: (CGFloat) -> Void
  let ended: () -> Void

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var spot: SunSpot?
    var sun: CGPoint = .zero

    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer, let spot else { return false }
      let v = pan.velocity(in: nil)
      if abs(v.x) > abs(v.y) * 1.2 { return true }
      let at = pan.location(in: nil), by = pan.translation(in: nil)
      let x = at.x - by.x - spot.origin.x - sun.x, y = at.y - by.y - spot.origin.y - sun.y
      return x * x + y * y < 34 * 34
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer && other.view is UIScrollView
    }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    context.coordinator.spot = spot
    context.coordinator.sun = sun
    pan.delegate = context.coordinator
    return pan
  }

  func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) {
    context.coordinator.spot = spot
    context.coordinator.sun = sun
  }

  func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
    switch recognizer.state {
    case .began, .changed: moved(recognizer.location(in: nil).x - spot.origin.x)
    case .ended, .cancelled, .failed: ended()
    default: break
    }
  }
}
