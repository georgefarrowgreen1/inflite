// The lake in small, drawn from an HourSky in plain shapes: the sky, the ridge as it’s seen from the shore, and the ridge in the
// water. It stands still and costs nothing, so it can be behind a widget. And the few colours that go over it.
import SwiftUI

extension HourSky.Shade {
  var color: Color { Color(red: red, green: green, blue: blue) }
}

/// Words and buttons over a sky. The same by day and by night, as the sky is always deep enough for white.
enum OnSky {
  static let words = Color.white
  static let quiet = Color.white.opacity(0.86)
  /// The one warm colour, as Glow has it, for the one thing that stands out.
  static let accent = Color(red: 1, green: 0.745, blue: 0.478)
  static let onAccent = Color(red: 0.169, green: 0.078, blue: 0)
}

struct SkyPicture: View {
  let sky: HourSky
  /// Where the water begins, from the top.
  var shore: CGFloat = 0.78

  var body: some View {
    GeometryReader { room in
      let size: CGSize = room.size
      let line: CGFloat = size.height * shore
      let tall: CGFloat = min(line * 0.5, size.width * 0.36)
      let deep: CGFloat = max(0, size.height - line)
      ZStack(alignment: .top) {
        LinearGradient(colors: sky.sky.map { $0.color }, startPoint: .top, endPoint: UnitPoint(x: 0.5, y: shore))
        if sky.stars > 0 { SkyStars().fill(Color.white).frame(height: line).opacity(0.7 * sky.stars) }
        SkyRidge().fill(land).frame(height: tall).offset(y: line - tall)
        water(tall: tall, deep: deep).frame(height: deep).offset(y: line)
      }
      .frame(width: size.width, height: size.height, alignment: .top)
      .clipped()
    }
    .accessibilityHidden(true)
  }

  /// A little of the sky’s colour on the heights.
  private var land: LinearGradient {
    let high: HourSky.Shade = sky.hill.mixed(sky.sky.last ?? sky.hill, 0.3)
    return LinearGradient(colors: [high.color, sky.hill.color], startPoint: .top, endPoint: .bottom)
  }

  private func water(tall: CGFloat, deep: CGFloat) -> some View {
    let near: HourSky.Shade = sky.water.mixed(sky.sky.last ?? sky.water, 0.45)
    return ZStack(alignment: .top) {
      LinearGradient(colors: [near.color, sky.water.color], startPoint: .top, endPoint: .bottom)
      SkyRidge().fill(sky.hill.color).frame(height: tall * 0.8).scaleEffect(x: 1, y: -1).opacity(0.5)
    }
    .frame(height: deep, alignment: .top)
    .clipped()
  }
}

/// The ridge over the lake as the valley’s own heights have it, from the shore: how high it stands, from left to right.
private let ridgeHeights: [CGFloat] = [
  0.65, 0.65, 0.65, 0.66, 0.68, 0.68, 0.68, 0.69, 0.68, 0.69, 0.74, 0.78, 0.80, 0.83, 0.86, 0.88, 0.88, 0.91, 0.94, 0.91, 0.90, 0.92, 0.89, 0.89, 0.90, 0.90, 0.93, 0.95, 0.95, 0.99, 1.0,
  1.0, 0.99, 0.96, 0.93, 0.90, 0.85, 0.80, 0.75, 0.70, 0.65, 0.61, 0.58, 0.56, 0.56, 0.55, 0.56, 0.56, 0.57, 0.55, 0.59, 0.64, 0.67, 0.70, 0.74, 0.78, 0.82, 0.88, 0.91, 0.90, 0.89,
]

private struct SkyRidge: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path()
    path.move(to: CGPoint(x: rect.minX, y: rect.maxY))
    let step: CGFloat = rect.width / CGFloat(ridgeHeights.count - 1)
    for (i, height) in ridgeHeights.enumerated() {
      // (the heights stand out more than they do from so far off)
      let up: CGFloat = (height - 0.4) / 0.6
      path.addLine(to: CGPoint(x: rect.minX + CGFloat(i) * step, y: rect.maxY - rect.height * up))
    }
    path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
    path.closeSubpath()
    return path
  }
}

/// A few stars, always the same ones, thinner towards the land.
private struct SkyStars: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path()
    let many: Int = min(70, Int(rect.width * rect.height / 1500))
    var seed: UInt32 = 41
    func next() -> CGFloat {
      seed = seed &* 1_664_525 &+ 1_013_904_223
      return CGFloat(seed >> 16) / 65_536
    }
    for _ in 0..<many {
      let x: CGFloat = next(), y: CGFloat = next(), big: CGFloat = 0.7 + next() * next() * 1.3
      path.addEllipse(in: CGRect(x: rect.minX + x * rect.width, y: rect.minY + y * y * rect.height * 0.8, width: big, height: big))
    }
    return path
  }
}

extension View {
  /// Glass over a SkyPicture. Plain and solid for someone who asked for that. For the app and its sheets: a widget can’t have glass.
  func skyGlass(_ corner: CGFloat = 22, live: Bool = false) -> some View { modifier(SkyGlass(corner: corner, live: live)) }
}

private struct SkyGlass: ViewModifier {
  let corner: CGFloat
  let live: Bool
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast

  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: corner, style: .continuous) }

  func body(content: Content) -> some View {
    if solid || contrast == .increased {
      content
        .background(Color(red: 0.08, green: 0.10, blue: 0.20), in: shape)
        .overlay { shape.strokeBorder(Color.white.opacity(0.6), lineWidth: 1) }
        .contentShape(shape)
    } else if #available(iOS 26, *) {
      content
        .glassEffect(.regular.tint(Color(red: 0.08, green: 0.085, blue: 0.17).opacity(0.3)).interactive(live), in: shape)
        .contentShape(shape)
    } else {
      content
        .background(Color(red: 0.08, green: 0.085, blue: 0.17).opacity(0.3), in: shape)
        .overlay { shape.strokeBorder(Color.white.opacity(0.28), lineWidth: 0.8) }
        .contentShape(shape)
    }
  }
}
