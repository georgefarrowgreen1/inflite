import SwiftUI

/// Two days that would trade places: a disc for each under its day’s name, and a pair of arrows between. They’re seen as they are, and then what’s on them crosses over, one
/// going round over the other. The names of the days stay where they are.
struct MindSwapView: View {
  let swap: MindSwap
  /// 0 as it is now, 1 as it’d be.
  @State private var crossed: Double = 0
  /// How far it is from the middle of one side to the middle of the other.
  @State private var each: CGFloat = 180
  @State private var isSeen = false
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 84

  private var isTall: Bool { type.isAccessibilitySize }
  private var disc: CGFloat { min(size, 118) }
  /// (with less motion they’re where they’d be from the start, and the arrows are what says so)
  private var part: Double { still || isTall ? 1 : crossed }

  var body: some View {
    Group { if isTall { tall } else { wide } }
      .padding(.horizontal, Room.side)
      .padding(.top, 22)
      .padding(.bottom, 10)
      .onAppear {
        guard !isSeen else { return }
        withAnimation(.easeOut(duration: 0.4).delay(still ? 0 : 0.35)) { isSeen = true }
        withAnimation(still ? nil : .spring(response: 0.95, dampingFraction: 0.8).delay(0.6)) { crossed = 1 }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(swap.says)
      .accessibilityAddTraits(.isImage)
  }

  private var wide: some View {
    HStack(alignment: .top, spacing: 0) {
      side(swap.a, way: 1)
      side(swap.b, way: -1)
    }
    .overlay(alignment: .top) { arrows.padding(.top, MindSwapSide.name + (disc - 36) / 2) }
  }
  /// In the largest type there’s no room for two side by side, so one’s under the other.
  private var tall: some View {
    VStack(spacing: 18) {
      side(swap.a, way: 1)
      arrows.rotationEffect(.degrees(90))
      side(swap.b, way: -1)
    }
  }

  private var arrows: some View {
    MindArrows()
      .stroke(Color.white, style: StrokeStyle(lineWidth: 2.2, lineCap: .round, lineJoin: .round))
      .frame(width: 50, height: 36)
      .mindShade()
      .opacity(isSeen ? 1 : 0)
      .scaleEffect(isSeen || still ? 1 : 0.7)
  }

  private func side(_ side: MindSwap.Side, way: Double) -> some View {
    MindSwapSide(side: side, disc: disc, cross: MindCrosses(part: part, way: way, far: each))
      .frame(maxWidth: .infinity)
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { each = $0 }
      .zIndex(way)
  }
}

/// One of the two: its day over the disc, and what’s on it underneath.
private struct MindSwapSide: View {
  let side: MindSwap.Side
  let disc: CGFloat
  let cross: MindCrosses
  /// How much there is over the disc, for the arrows to be level with its middle.
  static let name: CGFloat = 34

  var body: some View {
    let isOn = side.on == true
    VStack(spacing: 0) {
      Text(side.day).font(.system(.body, weight: .semibold)).foregroundStyle(Color.white.opacity(0.85)).lineLimit(1).minimumScaleFactor(0.6).frame(height: Self.name, alignment: .top)
      VStack(spacing: 3) {
        Image(systemName: MindGlyphs.symbol(side.glyph))
          .font(.system(size: disc * 0.42, weight: .medium))
          .foregroundStyle(isOn ? MindInks.dark : Color.white)
          .frame(width: disc, height: disc)
          .background { if isOn { Circle().fill().mindGilt() } else { Circle().fill(Color.white.opacity(0.26)) } }
          .padding(.bottom, 11)
        Text(side.title).font(.system(.title3, weight: .bold)).foregroundStyle(Color.white)
        if let detail = side.detail, !detail.isEmpty { Text(detail).font(.callout).foregroundStyle(Color.white.opacity(0.85)) }
      }
      .fixedSize(horizontal: false, vertical: true)
      .modifier(cross)
    }
    .multilineTextAlignment(.center)
    .mindShade()
    .padding(.horizontal, 4)
  }
}

/// One each way, the upper to the right and the lower to the left.
private struct MindArrows: Shape {
  func path(in rect: CGRect) -> Path {
    let head = rect.height * 0.25, up = rect.minY + head, down = rect.maxY - head
    return Path { path in
      path.move(to: CGPoint(x: rect.minX, y: up))
      path.addLine(to: CGPoint(x: rect.maxX, y: up))
      path.move(to: CGPoint(x: rect.maxX - head, y: up - head))
      path.addLine(to: CGPoint(x: rect.maxX, y: up))
      path.addLine(to: CGPoint(x: rect.maxX - head, y: up + head))
      path.move(to: CGPoint(x: rect.maxX, y: down))
      path.addLine(to: CGPoint(x: rect.minX, y: down))
      path.move(to: CGPoint(x: rect.minX + head, y: down - head))
      path.addLine(to: CGPoint(x: rect.minX, y: down))
      path.addLine(to: CGPoint(x: rect.minX + head, y: down + head))
    }
  }
}

private struct MindCrosses: ViewModifier, Animatable {
  var part: Double
  let way: Double
  let far: CGFloat
  var animatableData: Double {
    get { part }
    set { part = newValue }
  }
  func body(content: Content) -> some View {
    let left = 1 - part, high = sin(min(1, max(0, part)) * .pi)
    return content.scaleEffect(1 + CGFloat(high * way) * 0.06).offset(x: far * CGFloat(left * way), y: -CGFloat(high * way) * 30)
  }
}
