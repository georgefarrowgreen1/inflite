import SwiftUI

/// The planner’s own colours: the route, and those there might be instead.
enum PlannerInk {
  static let way = Glow.hex(0xef7b1e)
  static let other = Glow.hex(0x8a8f9e)
}

/// The route’s hills, start to finish, as the top edge of the panel. A finger slid along them is that far along the route on the map.
struct PlannerRidgeView: View {
  let hills: PlannerBit.Hills
  let spot: WaySpot
  let isStale: Bool
  @State private var isHeld = false
  @State private var wide: CGFloat = 390
  @Environment(\.accessibilityReduceMotion) private var still

  /// How much of it the hills may fill, and what’s under the lowest.
  private static let tall: CGFloat = 74
  private static let under: CGFloat = 10

  var body: some View {
    let shape = PlannerHill(heights: LineSums.shape(hills.heights), tall: Self.tall, under: Self.under)
    ZStack(alignment: .topLeading) {
      shape.fill(Room.paper)
      shape.edge.stroke(isStale ? PlannerInk.other : PlannerInk.way, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
      if let part = spot.part { here(part, shape) }
    }
    .animation(.easeInOut(duration: 0.25), value: isStale)
    .contentShape(Rectangle())
    .onTapGesture { place in spot.part = along(place.x) }
    .modifier(Slid { x in
      isHeld = x != nil
      if let x { spot.part = along(x) }
    })
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
    .sensoryFeedback(.selection, trigger: Int((spot.part ?? 0) * 24)) { _, _ in isHeld }
    // (it stays to be read, and then goes)
    .task(id: isHeld ? -1 : spot.part) {
      guard !isHeld, spot.part != nil else { return }
      try? await Task.sleep(nanoseconds: 6_000_000_000)
      if !Task.isCancelled { withAnimation(.easeInOut(duration: 0.25)) { spot.part = nil } }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("Up and down. \(hills.says)")
    .accessibilityValue(spot.part.flatMap { hills.spot($0) }.map { [$0.far, $0.high, $0.on].compactMap { $0 }.joined(separator: ", ") } ?? "")
    .accessibilityAdjustableAction { way in spot.part = min(1, max(0, (spot.part ?? 0) + (way == .increment ? 0.05 : -0.05))) }
  }

  private func along(_ x: CGFloat) -> Double { min(1, max(0, Double(x / wide))) }

  /// A dot on the hills, and what it’s like just there, over it.
  private func here(_ part: Double, _ shape: PlannerHill) -> some View {
    let at = shape.spot(part, in: CGSize(width: wide, height: Self.tall + Self.under + 8)), half: CGFloat = min(120, wide / 2 - 12)
    return ZStack(alignment: .topLeading) {
      Circle().fill(Color.white).overlay { Circle().strokeBorder(PlannerInk.way, lineWidth: 4) }.frame(width: 20, height: 20).position(at)
      if let said = hills.spot(part) {
        PlannerSpotWords(said: said).frame(width: half * 2).position(x: min(wide - half - 8, max(half + 8, at.x)), y: at.y - 40)
      }
    }
    .transition(.opacity)
    .allowsHitTesting(false)
  }
}

private struct PlannerSpotWords: View {
  let said: PlannerBit.Spot
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 0) {
      Text([said.far, said.high].joined(separator: ", ")).font(.footnote.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main)
      if let on = said.on { Text(on).font(.caption).foregroundStyle(Ink.soft) }
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .padding(.horizontal, 12)
    .padding(.vertical, 6)
    .background(Room.paper.opacity(0.94), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    .shadow(color: .black.opacity(0.14), radius: 6, y: 2)
  }
}

/// All that’s under the hills, or only their edge.
struct PlannerHill: Shape {
  let heights: [Double]
  let tall: CGFloat
  let under: CGFloat

  // (a shape’s worked out wherever it’s wanted, and not only where pages are drawn)
  nonisolated fileprivate func spots(_ size: CGSize) -> [CGPoint] {
    let last = CGFloat(max(1, heights.count - 1))
    return heights.enumerated().map { at, high in CGPoint(x: size.width * CGFloat(at) / last, y: size.height - under - tall * CGFloat(high)) }
  }
  nonisolated func path(in rect: CGRect) -> Path {
    var path = OutCurve.through(spots(rect.size))
    path.addLine(to: CGPoint(x: rect.width, y: rect.height + 1))
    path.addLine(to: CGPoint(x: 0, y: rect.height + 1))
    path.closeSubpath()
    return path
  }
  func spot(_ part: Double, in size: CGSize) -> CGPoint {
    guard heights.count > 1 else { return CGPoint(x: size.width * CGFloat(part), y: size.height - under) }
    let x = min(1, max(0, part)) * Double(heights.count - 1), a = Int(x), b = min(a + 1, heights.count - 1), high = heights[a] + (heights[b] - heights[a]) * (x - Double(a))
    return CGPoint(x: size.width * CGFloat(part), y: size.height - under - tall * CGFloat(high))
  }
  var edge: PlannerEdge { PlannerEdge(hill: self) }

  struct PlannerEdge: Shape {
    let hill: PlannerHill
    nonisolated func path(in rect: CGRect) -> Path { OutCurve.through(hill.spots(rect.size)) }
  }
}
