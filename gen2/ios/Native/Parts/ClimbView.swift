import SwiftUI

/// How a route goes up and down, drawn over the mountain, with a dot to pull along it. What the dot says is the page’s own words for that
/// place: with none, it’s only a dot.
struct ClimbView: View {
  private let shape: [Double]
  /// What there is to say of each place, start to finish: how far along, how high, and what’s there.
  private let along: [FiguresPart.Item]
  private let says: String
  @State private var drawn: Double = 0
  /// How far along the dot is, 0 to 1.
  @State private var at: Double
  /// Where it was when a finger took hold of it.
  @State private var began: Double?
  @State private var wide: CGFloat = 1
  @Environment(\.accessibilityReduceMotion) private var still

  init(heights: [Double], along: [FiguresPart.Item], says: String) {
    let shape = LineSums.shape(heights)
    self.shape = shape
    self.along = along
    self.says = says
    // (it begins at somewhere with a name, or at the top)
    var start = 0.5
    if along.count > 1, let named = along.firstIndex(where: { $0.detail != nil }) {
      start = Double(named) / Double(along.count - 1)
    } else if shape.count > 1, let top = shape.max(), let high = shape.firstIndex(of: top) {
      start = Double(high) / Double(shape.count - 1)
    }
    _at = State(initialValue: start)
  }

  private static let tall: CGFloat = 150

  private var here: FiguresPart.Item? {
    guard !along.isEmpty else { return nil }
    return along[min(along.count - 1, max(0, Int((at * Double(along.count - 1)).rounded())))]
  }

  var body: some View {
    VStack(spacing: 0) {
      // (room over the line for what the dot says)
      Color.clear.frame(height: 66)
      picture.frame(height: Self.tall)
    }
    .contentShape(Rectangle())
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = max(1, $0) }
    .gesture(SidePull(right: true, left: true, moved: { pull($0) }, ended: { _ in began = nil }))
    .onTapGesture { place in
      withAnimation(still ? nil : Animation.small) { at = Double(min(1, max(0, place.x / wide))) }
    }
    .firstSeen { withAnimation(still ? nil : .easeInOut(duration: 1.3)) { drawn = 1 } }
    .sensoryFeedback(.selection, trigger: Int(at * 24)) { _, _ in began != nil }
    .modifier(ClimbSaid(label: says, value: here.map { Self.words($0) }, step: { step($0) }))
  }

  private var picture: some View {
    let part: Double = still ? 1 : drawn
    return ZStack(alignment: .topLeading) {
      ClimbShape(heights: shape, isClosed: true)
        .fill(LinearGradient(colors: [Color.white.opacity(0.5), Color.white.opacity(0)], startPoint: .top, endPoint: .bottom))
        .opacity(part)
      ClimbShape(heights: shape, isClosed: false)
        .trim(from: 0, to: part)
        .stroke(Glow.along, style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
        .shadow(color: .black.opacity(0.18), radius: 5, y: 2)
      dot.opacity(part >= 1 ? 1 : 0)
    }
  }

  private var dot: some View {
    GeometryReader { room in
      let place = ClimbShape.place(shape, at, in: room.size)
      ZStack(alignment: .topLeading) {
        if let here {
          ClimbTag(item: here)
            .alignmentGuide(.leading) { d in d.width / 2 }
            .alignmentGuide(.top) { d in d.height + 16 }
            .offset(x: min(max(place.x, 96), max(96, room.size.width - 96)), y: place.y)
        }
        Circle()
          .fill(Color.white)
          .overlay { Circle().strokeBorder(Glow.coral, lineWidth: 4) }
          .frame(width: 20, height: 20)
          .shadow(color: .black.opacity(0.3), radius: 4, y: 1)
          .scaleEffect(began != nil && !still ? 1.25 : 1)
          .animation(still ? nil : Animation.small, value: began != nil)
          .offset(x: place.x - 10, y: place.y - 10)
      }
      .frame(width: room.size.width, height: room.size.height, alignment: .topLeading)
    }
    .allowsHitTesting(false)
  }

  private static func words(_ item: FiguresPart.Item) -> String { [item.detail, item.value, item.label].compactMap { $0 }.joined(separator: ", ") }

  private func pull(_ x: CGFloat) {
    let start = began ?? at
    if began == nil { began = start }
    at = min(1, max(0, start + Double(x / wide)))
  }
  private func step(_ by: Double) { at = min(1, max(0, at + by)) }
}

/// What’s there, and how high and how far along it is.
private struct ClimbTag: View {
  let item: FiguresPart.Item

  var body: some View {
    VStack(spacing: 0) {
      if let name = item.detail { Text(name).font(.subheadline.weight(.semibold)).lineLimit(1) }
      Text("\(item.value), \(item.label)").font(.footnote.weight(.medium)).monospacedDigit().lineLimit(1).opacity(0.95)
    }
    .foregroundStyle(Ink.main)
    .fixedSize()
    .padding(.horizontal, 13)
    .padding(.vertical, 6)
    .glass(18)
    // (it’s a name on a picture: at the largest sizes it’d cover it. VoiceOver and the page have it in words)
    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
  }
}

/// For someone who can’t see it: what the route’s like, and where the dot is, to be moved with a swipe up or down.
private struct ClimbSaid: ViewModifier {
  let label: String
  let value: String?
  let step: (Double) -> Void

  func body(content: Content) -> some View {
    let said = content.accessibilityElement(children: .ignore).accessibilityLabel(label)
    if let value {
      said.accessibilityValue(value).accessibilityAdjustableAction { way in
        switch way {
        case .increment: step(0.05)
        case .decrement: step(-0.05)
        @unknown default: break
        }
      }
    } else {
      said.accessibilityAddTraits(.isImage)
    }
  }
}

struct ClimbShape: Shape {
  let heights: [Double]
  let isClosed: Bool
  /// How much of its height it has for its own ups and downs.
  var share: CGFloat = 0.72

  nonisolated static func place(_ heights: [Double], _ part: Double, in size: CGSize, share: CGFloat = 0.72) -> CGPoint {
    guard heights.count > 1 else { return CGPoint(x: size.width * CGFloat(part), y: size.height) }
    let x = min(1, max(0, part)) * Double(heights.count - 1), a = min(Int(x), heights.count - 2)
    let y = heights[a] + (heights[a + 1] - heights[a]) * (x - Double(a))
    // (inside its own thickness at each side, and with something under the lowest of it)
    return CGPoint(x: 3 + (size.width - 6) * CGFloat(min(1, max(0, part))), y: 4 + (size.height * share - 4) * CGFloat(1 - y))
  }

  func path(in rect: CGRect) -> Path {
    var path = Path()
    guard heights.count > 1 else { return path }
    let all: [CGPoint] = heights.indices.map { Self.place(heights, Double($0) / Double(heights.count - 1), in: rect.size, share: share) }
    path.move(to: all[0])
    // (round each corner, from halfway to it to halfway from it)
    for i in 1..<all.count {
      let a = all[i - 1], b = all[i]
      let half = CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2)
      if i == 1 { path.addLine(to: half) } else { path.addQuadCurve(to: half, control: a) }
    }
    path.addLine(to: all[all.count - 1])
    if isClosed {
      path.addLine(to: CGPoint(x: all[all.count - 1].x, y: rect.height))
      path.addLine(to: CGPoint(x: all[0].x, y: rect.height))
      path.closeSubpath()
    }
    return path
  }
}
