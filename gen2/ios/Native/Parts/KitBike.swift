import SwiftUI

/// Colours for a bike. What’s nearly black by day is a grey at night, to be seen on a black page.
enum BikeInk {
  /// Quiet ones, and the same one always for the same bike.
  static let frames: [Color] = [Glow.hex(0x3f6f8f), Glow.hex(0x8f4a4f), Glow.hex(0x4f7a5c), Glow.hex(0x6a5a8c), Glow.hex(0xb0703c), Glow.hex(0x4a5568), Glow.hex(0x2f7f86)]
  static func frame(_ ink: Int) -> Color { frames[((ink % frames.count) + frames.count) % frames.count] }
  /// Worn enough to think about: the chain is that colour too.
  static let hot = Glow.hex(0xef8f2e)
  static let quiet = Glow.hex(0x8a8fa0)
  static let dark = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.45, green: 0.47, blue: 0.53, alpha: 1) : UIColor(red: 0.067, green: 0.075, blue: 0.094, alpha: 1) })
  static let tyre = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.36, green: 0.38, blue: 0.44, alpha: 1) : UIColor(red: 0.106, green: 0.114, blue: 0.141, alpha: 1) })
  static let spoke = Glow.hex(0x8b8f9c)
}

/// A bike from its side, in a box of 340 by 204. `turned` is how far its wheels have, in radians.
struct BikeView: View {
  let ink: Int
  let turned: Double
  /// Its own colour, where that’s known.
  var own: Color?
  private var paint: Color { own ?? BikeInk.frame(ink) }

  static let box = CGSize(width: 340, height: 204)
  static let wheel: Double = 61

  var body: some View {
    GeometryReader { room in
      let scale: CGFloat = min(room.size.width / Self.box.width, room.size.height / Self.box.height)
      ZStack(alignment: .topLeading) {
        Ellipse().fill(Color.black.opacity(0.12)).frame(width: 300, height: 10).offset(x: 20, y: 194)
        wheel(72)
        wheel(268)
        BikeFrame(colour: paint)
        // (the pedals go round slower than the wheels do)
        BikeCrank().rotationEffect(.radians(turned / 2.6)).frame(width: 90, height: 90).offset(x: 152 - 45, y: 138 - 45)
      }
      .frame(width: Self.box.width, height: Self.box.height, alignment: .topLeading)
      .scaleEffect(scale, anchor: .topLeading)
      .offset(x: (room.size.width - Self.box.width * scale) / 2, y: (room.size.height - Self.box.height * scale) / 2)
    }
    .aspectRatio(Self.box.width / Self.box.height, contentMode: .fit)
    .accessibilityHidden(true)
  }

  private func wheel(_ x: CGFloat) -> some View {
    BikeWheel(colour: paint).rotationEffect(.radians(turned)).frame(width: 130, height: 130).offset(x: x - 65, y: 134 - 65)
  }
}

/// Drawn once, and only turned after that.
private struct BikeWheel: View {
  let colour: Color

  var body: some View {
    Canvas { scene, size in
      let middle = CGPoint(x: size.width / 2, y: size.height / 2)
      func ring(_ r: CGFloat) -> Path { Path(ellipseIn: CGRect(x: middle.x - r, y: middle.y - r, width: r * 2, height: r * 2)) }
      var spokes = Path()
      for n in 0..<12 {
        let way = Double(n) * .pi / 6
        spokes.move(to: middle)
        spokes.addLine(to: CGPoint(x: middle.x + 47 * CGFloat(cos(way)), y: middle.y + 47 * CGFloat(sin(way))))
      }
      scene.stroke(spokes, with: .color(BikeInk.spoke), lineWidth: 0.9)
      scene.stroke(ring(61), with: .color(BikeInk.tyre), lineWidth: 5)
      scene.stroke(ring(53.5), with: .color(colour), lineWidth: 11)
      scene.stroke(ring(47.5), with: .color(Color.white.opacity(0.16)), lineWidth: 1)
      // (the valve, which is how a turning wheel’s seen to turn)
      scene.fill(Path(roundedRect: CGRect(x: middle.x - 1.5, y: middle.y - 49, width: 3, height: 9), cornerRadius: 1.5), with: .color(BikeInk.spoke))
      scene.fill(ring(5), with: .color(colour))
    }
  }
}

private struct BikeCrank: View {
  var body: some View {
    Canvas { scene, size in
      let middle = CGPoint(x: size.width / 2, y: size.height / 2)
      func arm(_ way: CGFloat) -> Path {
        var path = Path()
        path.move(to: middle)
        path.addLine(to: CGPoint(x: middle.x + 14 * way, y: middle.y + 27 * way))
        path.move(to: CGPoint(x: middle.x + 14 * way - 7, y: middle.y + 28 * way))
        path.addLine(to: CGPoint(x: middle.x + 14 * way + 7, y: middle.y + 28 * way))
        return path
      }
      let style = StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round)
      scene.stroke(arm(-1), with: .color(BikeInk.dark.opacity(0.45)), style: style)
      scene.stroke(arm(1), with: .color(BikeInk.dark), style: style)
    }
  }
}

private struct BikeFrame: View {
  let colour: Color

  private nonisolated static func line(_ points: [(CGFloat, CGFloat)]) -> Path {
    var path = Path()
    for (n, p) in points.enumerated() {
      let at = CGPoint(x: p.0, y: p.1)
      if n == 0 { path.move(to: at) } else { path.addLine(to: at) }
    }
    return path
  }
  private nonisolated static func bend(_ a: (CGFloat, CGFloat), _ b: (CGFloat, CGFloat), _ c: (CGFloat, CGFloat), _ d: (CGFloat, CGFloat)) -> Path {
    var path = Path()
    path.move(to: CGPoint(x: a.0, y: a.1))
    path.addCurve(to: CGPoint(x: d.0, y: d.1), control1: CGPoint(x: b.0, y: b.1), control2: CGPoint(x: c.0, y: c.1))
    return path
  }

  var body: some View {
    Canvas { scene, _ in
      func draw(_ path: Path, _ wide: CGFloat, _ ink: Color) { scene.stroke(path, with: .color(ink), style: StrokeStyle(lineWidth: wide, lineCap: .round, lineJoin: .round)) }
      // the back of it, then what’s in front
      draw(Self.line([(72, 134), (128, 66)]), 6, colour)
      draw(Self.line([(72, 134), (152, 138)]), 6, colour)
      draw(Self.line([(72, 128), (152, 120)]), 2.6, BikeInk.hot)
      draw(Self.line([(72, 141), (150, 158)]), 2.6, BikeInk.hot)
      draw(Path(ellipseIn: CGRect(x: 61, y: 123, width: 22, height: 22)), 4, BikeInk.dark)
      draw(Self.bend((238, 76), (244, 98), (254, 116), (268, 134)), 7, colour)
      draw(Self.line([(121, 44), (128, 66)]), 6, BikeInk.dark)
      draw(Self.line([(128, 64), (152, 138)]), 9, colour)
      draw(Self.line([(127, 66), (232, 58)]), 9, colour)
      draw(Self.line([(152, 138), (236, 74)]), 13, colour)
      draw(Self.line([(231, 52), (238, 78)]), 13, colour)
      draw(Self.bend((98, 40), (110, 41), (124, 43), (144, 41)), 8, BikeInk.dark)
      draw(Self.line([(230, 50), (228, 41), (252, 36)]), 6, BikeInk.dark)
      var bars = Self.bend((250, 36), (268, 34), (275, 44), (269, 55))
      bars.addCurve(to: CGPoint(x: 251, y: 63), control1: CGPoint(x: 265, y: 63), control2: CGPoint(x: 260, y: 64))
      draw(bars, 6, BikeInk.dark)
      draw(Path(ellipseIn: CGRect(x: 133, y: 119, width: 38, height: 38)), 5, BikeInk.dark)
    }
  }
}
