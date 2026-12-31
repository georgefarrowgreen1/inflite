import SwiftUI

/// One figure, large, and a line to slide along: it rolls to what it was then, and says when. Let go, it comes back to now.
struct TrackPartView: View {
  private let part: TrackPart
  private let id: String?
  /// There’s a larger figure over it, so this one’s quieter.
  private let isLow: Bool
  @State private var held: Int?
  @State private var isHeld = false
  @State private var wide: CGFloat = 390
  @State private var drawn = false
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 60
  @ScaledMetric(relativeTo: .title) private var low: CGFloat = 34
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: TrackPart, id: String? = nil, isLow: Bool = false) {
    self.part = part
    self.id = id
    self.isLow = isLow
  }

  private static let tall: CGFloat = 214
  private var sums: TrackSums { TrackSums(parts: part.items.map(\.part), width: Double(wide), height: Double(Self.tall)) }
  private var at: Int { min(held ?? part.items.count - 1, part.items.count - 1) }

  var body: some View {
    if let spot = part.items.indices.contains(at) ? part.items[at] : nil {
      VStack(alignment: .leading, spacing: 0) {
        said(spot)
        line
        if let id, let choose = part.choose {
          ChoosePartView(ChoosePart(label: part.title, items: choose.items.map { .init(id: $0.id, label: $0.label) }, on: choose.on), id: id).padding(.top, 8)
        }
      }
      .sensoryFeedback(.selection, trigger: sums.notch(at)) { _, _ in isHeld }
      .task(id: isHeld) {
        // (it stays a moment, to be read, before it goes back)
        guard !isHeld, held != nil else { return }
        try? await Task.sleep(nanoseconds: 900_000_000)
        if !Task.isCancelled { withAnimation(still ? .easeInOut(duration: 0.15) : Animation.page) { held = nil } }
      }
    }
  }

  private func said(_ spot: TrackPart.Spot) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(held == nil ? part.title : spot.label)
        .font(.body)
        .foregroundStyle(Ink.soft)
        .contentTransition(.opacity)
      Text(spot.value)
        .font(.system(size: isLow ? low : large, weight: .bold))
        .tracking(isLow ? -0.6 : -1.8)
        .monospacedDigit()
        .foregroundStyle(Ink.main)
        .lineLimit(1)
        .minimumScaleFactor(0.4)
        .contentTransition(still ? .identity : .numericText())
      if let detail = spot.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .animation(still ? nil : Animation.small, value: at)
    .padding(.horizontal, 6)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue("\(held == nil ? part.title : spot.label): \(spot.value)")
    .accessibilityAdjustableAction { way in
      isHeld = false
      held = sums.step(from: at, on: way == .increment)
    }
  }

  private var line: some View {
    let sums = sums, x = CGFloat(sums.x(at)), y = CGFloat(sums.y(at)), ink = part.tone == .down ? Glow.coral : Glow.hex(0x2fa37a)
    return ZStack(alignment: .topLeading) {
      TrackShape(parts: sums.parts, isShade: true)
        .fill(LinearGradient(colors: [ink.opacity(0.34), ink.opacity(0)], startPoint: .top, endPoint: .bottom))
        .opacity(drawn || still ? 1 : 0)
      TrackShape(parts: sums.parts, isShade: false)
        .trim(from: 0, to: drawn || still ? 1 : 0)
        .stroke(ink, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
      Rectangle().fill(Ink.soft).opacity(held == nil ? 0 : 0.5).frame(width: 1, height: Self.tall).offset(x: x - 0.5)
      Circle()
        .fill(Color.white)
        .overlay { Circle().strokeBorder(ink, lineWidth: 4) }
        .frame(width: 20, height: 20)
        .scaleEffect(isHeld ? 1.25 : drawn || still ? 1 : 0.2)
        .offset(x: x - 10, y: y - 10)
        .opacity(drawn || still ? 1 : 0)
    }
    .animation(still ? nil : Animation.small, value: isHeld)
    .frame(height: Self.tall)
    .contentShape(Rectangle())
    .modifier(Slid { x in
      if let x {
        if !isHeld { isHeld = true }
        let now = sums.near(Double(x))
        if held != now { held = now }
      } else {
        isHeld = false
      }
    })
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .padding(.horizontal, -Room.side)
    .firstSeen { withAnimation(still ? nil : .easeOut(duration: 0.9)) { drawn = true } }
    .accessibilityHidden(true)
  }
}

/// The line, or what’s under it.
private struct TrackShape: Shape {
  let parts: [Double]
  let isShade: Bool

  func path(in rect: CGRect) -> Path {
    let sums = TrackSums(parts: parts, width: Double(rect.width), height: Double(rect.height))
    var path = Path()
    for at in parts.indices {
      let to = CGPoint(x: rect.minX + CGFloat(sums.x(at)), y: rect.minY + CGFloat(sums.y(at)))
      if at == 0 { path.move(to: to) } else { path.addLine(to: to) }
    }
    if isShade, parts.count > 1 {
      path.addLine(to: CGPoint(x: rect.minX + CGFloat(sums.x(sums.last)), y: rect.maxY))
      path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
      path.closeSubpath()
    }
    return path
  }
}

/// A finger drawn across it: how far along it is, and nothing once it’s let go. The page still scrolls for one that goes up or down.
struct Slid: ViewModifier {
  let moved: (CGFloat?) -> Void
  /// It was taken from under the finger, by a call or the like, and not let go. Without this it’s said as if it had been.
  var taken: (() -> Void)?
  @State private var spot = SunSpot()

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: CGPoint.self) { $0.frame(in: .global).origin } action: { spot.origin = $0 }
      .gesture(AcrossPull(spot: spot, moved: moved, taken: taken))
  }
}

private struct AcrossPull: UIGestureRecognizerRepresentable {
  let spot: SunSpot
  let moved: (CGFloat?) -> Void
  let taken: (() -> Void)?

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer else { return false }
      let v = pan.velocity(in: nil)
      return abs(v.x) > abs(v.y) * 1.1
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer && other.view is UIScrollView
    }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    pan.delegate = context.coordinator
    return pan
  }

  func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) {}

  func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
    switch recognizer.state {
    case .began, .changed: moved(recognizer.location(in: nil).x - spot.origin.x)
    case .cancelled, .failed: if let taken { taken() } else { moved(nil) }
    case .ended: moved(nil)
    default: break
    }
  }
}
