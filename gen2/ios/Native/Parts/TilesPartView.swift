import SwiftUI

/// A few places, each with the one thing worth knowing about it: two abreast, or one under the other in the largest letters.
struct TilesPartView: View {
  private let part: TilesPart
  @Environment(\.dynamicTypeSize) private var type

  init(_ part: TilesPart) { self.part = part }

  private var columns: [GridItem] {
    Array(repeating: GridItem(.flexible(), spacing: 12), count: type.isAccessibilitySize ? 1 : 2)
  }

  var body: some View {
    LazyVGrid(columns: columns, spacing: 12) {
      ForEach(part.items) { tile in TileView(tile: tile) }
    }
  }
}

/// One of them. It says nothing of itself until the page knows: a name, and no figure.
private struct TileView: View {
  let tile: TilesPart.Tile
  @Environment(Native.self) private var native
  @Environment(\.pageScene) private var scene
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  private var onLake: Bool { tile.lake == true }
  private var main: AnyShapeStyle { onLake ? AnyShapeStyle(Color.white) : AnyShapeStyle(Ink.main) }
  private var soft: AnyShapeStyle { onLake ? AnyShapeStyle(Color.white.opacity(0.92)) : AnyShapeStyle(Ink.soft) }

  var body: some View {
    Button { native.open(tile.href) } label: {
      inside.modifier(TileBack(onLake: onLake, scene: scene))
    }
    .buttonStyle(Pressing())
    .grows(tile.href, corner: 28)
    .accessibilityLabel(tile.name)
    .accessibilityValue([tile.value, tile.detail].compactMap { $0 }.joined(separator: ", "))
  }

  private var inside: some View {
    VStack(alignment: .leading, spacing: 1) {
      top
      Spacer(minLength: 8)
      if let value = tile.value {
        Text(value)
          .font(.title.weight(.semibold))
          .tracking(-0.4)
          .monospacedDigit()
          .foregroundStyle(main)
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .contentTransition(still ? .identity : .numericText())
      }
      if let detail = tile.detail {
        Text(detail)
          .font(.subheadline)
          .foregroundStyle(soft)
          .lineLimit(type.isAccessibilitySize ? 4 : 2)
          .minimumScaleFactor(0.85)
          .multilineTextAlignment(.leading)
      }
    }
    .animation(still ? nil : Animation.small, value: tile)
    .shadow(color: .black.opacity(onLake ? 0.35 : 0), radius: 5, y: 1)
    .padding(.horizontal, 16)
    .padding(.vertical, 15)
    .frame(maxWidth: .infinity, minHeight: 132, alignment: .topLeading)
  }

  private var top: some View {
    HStack(alignment: .top, spacing: 7) {
      Glyph(tile.glyph, size: 19)
        .foregroundStyle(onLake ? AnyShapeStyle(Color.white) : AnyShapeStyle(Glow.pair(tile.glyph).0))
      Text(tile.name)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(main)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      Spacer(minLength: 4)
      figure
    }
    .frame(minHeight: 34, alignment: .top)
  }

  @ViewBuilder private var figure: some View {
    if let ring = tile.ring {
      RingView(part: ring).frame(width: 33, height: 33)
    } else if let line = tile.line, line.count > 1 {
      SmallLine(points: line)
        .stroke(Glow.along, style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
        .frame(width: 52, height: 30)
        .accessibilityHidden(true)
    }
  }
}

private struct TileBack: ViewModifier {
  let onLake: Bool
  let scene: Scene?

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: 28, style: .continuous)
    if onLake {
      content
        .background { LakeStill(scene: scene).clipShape(shape) }
        .contentShape(shape)
    } else {
      content.card(28).contentShape(shape)
    }
  }
}

/// How much of something there is, round a ring.
private struct RingView: View {
  let part: Double
  @State private var grown = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let much = min(1, max(0, part))
    ZStack {
      Circle().stroke(Ink.line, lineWidth: 5)
      Circle()
        .trim(from: 0, to: grown || still ? CGFloat(much) : 0)
        .stroke(Glow.lake, style: StrokeStyle(lineWidth: 5, lineCap: .round))
        .rotationEffect(.degrees(-90))
    }
    .padding(2.5)
    .onAppear { withAnimation(still ? nil : .easeOut(duration: 0.8)) { grown = true } }
    .accessibilityHidden(true)
  }
}

private struct SmallLine: Shape {
  let points: [Double]

  func path(in rect: CGRect) -> Path {
    var path = Path()
    let low = points.min() ?? 0, high = points.max() ?? 0, tall = high - low
    for (i, point) in points.enumerated() {
      let up: CGFloat = tall > 0 ? CGFloat((point - low) / tall) : 0.5
      let at = CGPoint(x: rect.minX + 2 + (rect.width - 4) * CGFloat(i) / CGFloat(max(1, points.count - 1)), y: rect.maxY - 2 - (rect.height - 4) * up)
      if i == 0 { path.move(to: at) } else { path.addLine(to: at) }
    }
    return path
  }
}

/// The lake as it is now, as a still: the sky’s own colours, hills and water. The valley itself is only ever drawn in one place, behind the page.
private struct LakeStill: View {
  let scene: Scene?

  private var sky: [Color] {
    guard let scene else { return [Glow.hex(0x3d6ea8), Glow.hex(0x5f8fbd), Glow.hex(0x8fb4cf), Glow.hex(0xb6cfdb), Glow.hex(0x5f87a0), Glow.hex(0x2f5674)] }
    return SceneSums.gradient(SceneSums.state(scene)).map { Color(red: $0.x, green: $0.y, blue: $0.z) }
  }

  var body: some View {
    let colours = sky
    ZStack {
      LinearGradient(colors: Array(colours.prefix(4)), startPoint: .top, endPoint: .center)
      HillShape(heights: [0.44, 0.3, 0.38, 0.2, 0.33, 0.27, 0.42], foot: 0.6).fill(Glow.hex(0x33476b).opacity(0.6))
      HillShape(heights: [0.36, 0.47, 0.52, 0.55, 0.5, 0.4, 0.34], foot: 0.62).fill(Glow.hex(0x1d3240).opacity(0.8))
      WaterShape(from: 0.6).fill(LinearGradient(colors: Array(colours.suffix(2)), startPoint: .center, endPoint: .bottom))
      // (white words are over all of it)
      LinearGradient(colors: [Color.black.opacity(0.26), Color.black.opacity(0.12), Color.black.opacity(0.42)], startPoint: .top, endPoint: .bottom)
    }
    .accessibilityHidden(true)
  }
}

private struct HillShape: Shape {
  /// How far down each top is, evenly along, 0 to 1.
  let heights: [CGFloat]
  let foot: CGFloat

  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: rect.minY + rect.height * foot))
    for (i, height) in heights.enumerated() {
      path.addLine(to: CGPoint(x: rect.minX + rect.width * CGFloat(i) / CGFloat(max(1, heights.count - 1)), y: rect.minY + rect.height * height))
    }
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY + rect.height * foot))
    return path
  }
}

private struct WaterShape: Shape {
  let from: CGFloat

  func path(in rect: CGRect) -> Path {
    let top = rect.minY + rect.height * from
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: top))
    path.addLine(to: CGPoint(x: rect.maxX, y: top))
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
    path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
    return path
  }
}
