import SwiftUI

/// Where along a way the finger is, for whatever else shows the same place: the map over it follows without the page being drawn again.
@MainActor @Observable final class WaySpot {
  /// 0 to 1, or nil until it’s been touched.
  var part: Double?
}

/// Something along a way, start to finish: how it climbs, or what was measured. A finger slides a dot along it, and what’s said is the page’s own
/// words for that place.
struct ProfileView: View {
  struct Spot: Equatable {
    var left: String
    var right: String
    var under: String?
  }

  private let shape: [Double]
  private let spots: [Spot]
  private let says: String
  private let spot: WaySpot?
  @State private var at: Double
  @State private var began: Double?
  @State private var drawn: Double = 0
  @State private var wide: CGFloat = 1
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  init(_ shape: [Double], spots: [Spot], says: String, spot: WaySpot? = nil) {
    self.shape = shape
    self.spots = spots
    self.says = says
    self.spot = spot
    // (it begins at the top of it)
    let high = shape.max().flatMap { shape.firstIndex(of: $0) } ?? 0
    _at = State(initialValue: shape.count > 1 ? Double(high) / Double(shape.count - 1) : 0.5)
  }

  private var here: Int { min(spots.count - 1, max(0, Int((at * Double(spots.count - 1)).rounded()))) }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if spots.indices.contains(here) { words(spots[here]) }
      chart
        .frame(height: 104)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
    }
    .contentShape(Rectangle())
    .gesture(SidePull(right: true, left: true, moved: { pull($0) }, ended: { _ in began = nil }))
    .onTapGesture { place in
      let to = min(1, max(0, Double(place.x / wide)))
      withAnimation(still ? nil : Animation.small) { at = to }
      spot?.part = to
    }
    .firstSeen { withAnimation(still ? nil : .easeInOut(duration: 1)) { drawn = 1 } }
    .sensoryFeedback(.selection, trigger: Int(at * 24)) { _, _ in began != nil }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(says)
    .accessibilityValue(spots.indices.contains(here) ? [spots[here].left, spots[here].right, spots[here].under].compactMap { $0 }.joined(separator: ", ") : "")
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: step(0.05)
      case .decrement: step(-0.05)
      @unknown default: break
      }
    }
  }

  private func words(_ one: Spot) -> some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    return VStack(alignment: .leading, spacing: 1) {
      across {
        Text(one.left).font(.title2.weight(.bold)).frame(maxWidth: .infinity, alignment: .leading)
        Text(one.right).font(.body.weight(.semibold))
      }
      .foregroundStyle(Ink.main)
      Text(one.under ?? " ").font(.subheadline).foregroundStyle(Ink.soft).lineLimit(type.isAccessibilitySize ? 2 : 1, reservesSpace: true)
    }
    .monospacedDigit()
    .contentTransition(still ? .identity : .numericText())
    .animation(still ? nil : .easeOut(duration: 0.16), value: one)
  }

  private var chart: some View {
    let part: Double = still ? 1 : drawn
    return ZStack(alignment: .topLeading) {
      ClimbShape(heights: shape, isClosed: true, share: 0.86)
        .fill(LinearGradient(colors: [Glow.hex(0xee5b46).opacity(0.55), Glow.hex(0xf8c33b).opacity(0.12)], startPoint: .top, endPoint: .bottom))
        .opacity(part)
      ClimbShape(heights: shape, isClosed: false, share: 0.86)
        .trim(from: 0, to: part)
        .stroke(Glow.hex(0xee5b46), style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
      ProfileDot(heights: shape, at: at, isHeld: began != nil && !still).opacity(part >= 1 ? 1 : 0)
    }
  }

  private func pull(_ x: CGFloat) {
    let start = began ?? at
    if began == nil { began = start }
    move(start + Double(x / wide))
  }
  private func step(_ by: Double) { move(at + by) }
  private func move(_ to: Double) {
    at = min(1, max(0, to))
    spot?.part = at
  }
}

private struct ProfileDot: View {
  let heights: [Double]
  let at: Double
  let isHeld: Bool

  var body: some View {
    GeometryReader { room in
      let place = ClimbShape.place(heights, at, in: room.size, share: 0.86)
      ZStack(alignment: .topLeading) {
        Rectangle().fill(Ink.line).frame(width: 1.5, height: room.size.height).offset(x: place.x - 0.75)
        Circle()
          .fill(Color.white)
          .overlay { Circle().strokeBorder(Glow.hex(0xee5b46), lineWidth: 4) }
          .frame(width: 20, height: 20)
          .shadow(color: .black.opacity(0.25), radius: 3, y: 1)
          .scaleEffect(isHeld ? 1.25 : 1)
          .animation(Animation.small, value: isHeld)
          .offset(x: place.x - 10, y: place.y - 10)
      }
    }
    .allowsHitTesting(false)
  }
}
