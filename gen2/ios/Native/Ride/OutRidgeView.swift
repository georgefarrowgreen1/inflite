import SwiftUI

/// The road ahead, as the top edge of what’s under it: they’re the dot on it, and it’s warmer where it’s steep.
struct OutRidgeView: View {
  let ridge: OutRidge?
  /// How much of its own height the hills may fill.
  var tall: CGFloat = 84
  var word: String?

  var body: some View {
    Canvas { context, size in
      let foot = size.height - 26
      func spot(_ p: OutRidge.Place) -> CGPoint { CGPoint(x: CGFloat(p.x) * size.width, y: foot - CGFloat(p.y) * tall) }
      guard let ridge else {
        context.fill(Path(CGRect(x: 0, y: foot, width: size.width, height: size.height - foot)), with: .color(OutInk.panel))
        return
      }
      let line = OutCurve.through(ridge.places.map(spot))
      var hill = line
      hill.addLine(to: CGPoint(x: size.width, y: size.height + 1))
      hill.addLine(to: CGPoint(x: 0, y: size.height + 1))
      hill.closeSubpath()
      context.fill(hill, with: .linearGradient(Gradient(colors: [OutInk.hill, OutInk.panel]), startPoint: CGPoint(x: 0, y: foot - tall), endPoint: CGPoint(x: 0, y: size.height)))
      let stops = ridge.places.map { Gradient.Stop(color: $0.isBehind ? OutInk.behind : OutInk.of($0.steep), location: min(1, max(0, $0.x))) }
      let ink = GraphicsContext.Shading.linearGradient(Gradient(stops: stops), startPoint: .zero, endPoint: CGPoint(x: size.width, y: 0))
      var glow = context
      glow.opacity = 0.28
      glow.stroke(line, with: ink, style: StrokeStyle(lineWidth: 9, lineCap: .round, lineJoin: .round))
      context.stroke(line, with: ink, style: StrokeStyle(lineWidth: 3.5, lineCap: .round, lineJoin: .round))
      // (all of the dot shows, at the very start and the very end too)
      let on = spot(ridge.me), me = CGPoint(x: min(size.width - 16, max(16, on.x)), y: on.y)
      context.fill(Path(ellipseIn: CGRect(x: me.x - 14, y: me.y - 14, width: 28, height: 28)), with: .color(OutInk.me.opacity(0.28)))
      context.fill(Path(ellipseIn: CGRect(x: me.x - 9, y: me.y - 9, width: 18, height: 18)), with: .color(OutInk.rim))
      context.fill(Path(ellipseIn: CGRect(x: me.x - 6.5, y: me.y - 6.5, width: 13, height: 13)), with: .color(OutInk.me))
    }
    .frame(height: tall + 26 + 16)
    .overlay(alignment: .topLeading) { if let ridge, let word, let top = ridge.top { label(word, top) } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(word.map { "The road ahead: a climb, \($0)" } ?? "")
    .accessibilityHidden(true, isEnabled: word == nil)
  }

  private func label(_ word: String, _ top: OutRidge.Place) -> some View {
    GeometryReader { room in
      let half: CGFloat = 60, side: CGFloat = room.size.width, x: CGFloat = min(side - half, max(half, CGFloat(top.x) * side))
      let y: CGFloat = room.size.height - 50 - CGFloat(top.y) * tall
      Text(word)
        .font(.footnote.weight(.semibold))
        .foregroundStyle(Ink.main)
        .lineLimit(1)
        .fixedSize()
        .padding(.horizontal, 10)
        .frame(height: 26)
        .background(OutInk.panel.opacity(0.88), in: Capsule())
        .position(x: x, y: y)
    }
  }
}

/// A line that goes through each of its points without a corner.
enum OutCurve {
  static func through(_ spots: [CGPoint]) -> Path {
    var path = Path()
    guard let first = spots.first else { return path }
    path.move(to: first)
    guard spots.count > 2 else {
      spots.dropFirst().forEach { path.addLine(to: $0) }
      return path
    }
    for i in 1..<(spots.count - 1) {
      let a = spots[i], b = spots[i + 1]
      path.addQuadCurve(to: i == spots.count - 2 ? b : CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2), control: a)
    }
    return path
  }
}
