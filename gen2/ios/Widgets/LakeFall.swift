// The weather itself, over a widget’s sky: rain as hard as it’ll be that hour, snow, a storm, mist, cloud, or the sun. Always the same
// drops for the same hour, as a widget is a still picture, drawn again when what it shows changes.
import SwiftUI

struct LakeFall: View {
  let sky: HourSky
  let doing: SkyDoing
  /// all of it. Behind the peaks only what falls is drawn.
  var isWhole = true

  var body: some View {
    Canvas { paint, size in
      let its = FallPaint(sky: sky, size: size)
      switch doing.kind {
      case "rain":
        its.bank(paint, 0.85, isWet: true)
        its.rain(paint, doing.much)
      case "storm":
        if isWhole { its.bolt(paint) }
        its.bank(paint, 0.85, isWet: true)
        its.rain(paint, max(0.7, doing.much))
      case "snow":
        its.bank(paint, 0.7, isWet: false)
        its.snow(paint, doing.much)
      case "fog": its.mist(paint)
      case "cloud": if isWhole { its.bank(paint, 0.5, isWet: false) }
      default: break
      }
    }
  }
}

/// The sun, over the shade that’s for the words, or it’d be grey. Only a small widget has a corner with nothing written in it, so on the others it’s its light alone.
struct LakeSun: View {
  let sky: HourSky
  let doing: SkyDoing

  var body: some View {
    if doing.kind == "sun" || doing.kind == "part" {
      Canvas { paint, size in
        let its = FallPaint(sky: sky, size: size), isSmall = size.width < size.height * 1.3 && size.height < 240
        its.sun(paint, isDisc: isSmall)
        if isSmall && doing.kind == "part" { its.heap(paint) }
      }
    }
  }
}

private struct FallPaint {
  let sky: HourSky
  let size: CGSize

  private static let white = HourSky.Shade(1, 1, 1), deep = HourSky.Shade(0.03, 0.04, 0.09)
  private var wide: CGFloat { size.width }
  private var tall: CGFloat { size.height }
  private var least: CGFloat { min(size.width, size.height) }
  private var low: HourSky.Shade { sky.sky.last ?? sky.hill }
  private var high: HourSky.Shade { sky.sky.first ?? sky.hill }
  /// How much more there is of it than on the smallest widget.
  private var room: Double { Double(wide * tall) / 28_900 }

  private struct Chance {
    private var now: UInt32
    init(_ seed: UInt32) { now = seed &* 2_654_435_761 }
    mutating func next() -> CGFloat {
      now ^= now << 13
      now ^= now >> 17
      now ^= now << 5
      return CGFloat(now) / 4_294_967_296
    }
  }

  /// One soft round, squashed.
  private func puff(_ paint: GraphicsContext, _ at: CGPoint, _ big: CGFloat, _ flat: CGFloat, _ stops: [Gradient.Stop]) {
    var layer = paint
    layer.translateBy(x: at.x, y: at.y)
    layer.scaleBy(x: 1, y: flat)
    layer.fill(
      Path(ellipseIn: CGRect(x: -big, y: -big, width: big * 2, height: big * 2)),
      with: .radialGradient(Gradient(stops: stops), center: CGPoint(x: 0, y: -big * 0.3), startRadius: 0, endRadius: big))
  }

  /// The cloud it falls from, along the top.
  func bank(_ paint: GraphicsContext, _ solid: Double, isWet: Bool) {
    var chance = Chance(7)
    let lit = low.mixed(Self.white, isWet ? 0.34 : 0.62), dark = isWet ? high.mixed(Self.deep, 0.5) : low.mixed(Self.white, 0.2)
    let many = max(5, Int((wide / least * 5).rounded()))
    for isFront in [false, true] {
      for i in 0...many {
        let big: CGFloat = least * (0.2 + 0.12 * chance.next()) * (isFront ? 1 : 1.25)
        let x: CGFloat = wide * CGFloat(i) / CGFloat(many) + (chance.next() - 0.5) * least * 0.14
        let y: CGFloat = tall * (isFront ? 0.05 : 0.16) + (chance.next() - 0.5) * least * 0.08
        let its = isFront ? dark : dark.mixed(lit, 0.55)
        puff(paint, CGPoint(x: x, y: y), big, 0.62, [
          .init(color: its.mixed(lit, isFront ? 0.12 : 0.35).color.opacity(solid), location: 0),
          .init(color: its.color.opacity(solid * 0.75), location: 0.55),
          .init(color: its.color.opacity(0), location: 1),
        ])
      }
    }
  }

  /// Far drops, small and many; nearer ones; and a few close by.
  func rain(_ paint: GraphicsContext, _ much: Double) {
    var chance = Chance(23)
    let drop = Color(red: 0.87, green: 0.935, blue: 1)
    let depths: [(many: Double, long: CGFloat, thick: CGFloat, solid: Double, lean: CGFloat)] = [(80, 14, 0.8, 0.5, 0.16), (36, 26, 1.2, 0.66, 0.18), (12, 42, 1.8, 0.8, 0.2)]
    for depth in depths {
      let many = Int((depth.many * room * (0.35 + 0.65 * much)).rounded())
      for _ in 0..<many {
        let long: CGFloat = depth.long * (0.7 + 0.6 * chance.next()) * (0.8 + 0.4 * CGFloat(much))
        let from = CGPoint(x: chance.next() * (wide + tall * depth.lean), y: -long + chance.next() * (tall + long))
        let to = CGPoint(x: from.x - long * depth.lean, y: from.y + long)
        let solid: Double = depth.solid * (0.55 + 0.45 * Double(chance.next()))
        var line = Path()
        line.move(to: from)
        line.addLine(to: to)
        paint.stroke(line, with: .linearGradient(Gradient(colors: [drop.opacity(0), drop.opacity(solid)]), startPoint: from, endPoint: to), style: StrokeStyle(lineWidth: depth.thick, lineCap: .round))
      }
    }
    // (what’s thrown up where it lands)
    let foot = CGRect(x: 0, y: tall * 0.6, width: wide, height: tall * 0.4), spray = Color(red: 0.78, green: 0.86, blue: 0.96)
    paint.fill(Path(foot), with: .linearGradient(Gradient(colors: [spray.opacity(0), spray.opacity(0.1 + 0.12 * much)]), startPoint: CGPoint(x: 0, y: foot.minY), endPoint: CGPoint(x: 0, y: foot.maxY)))
  }

  func snow(_ paint: GraphicsContext, _ much: Double) {
    var chance = Chance(31)
    let depths: [(many: Double, big: CGFloat, solid: Double)] = [(70, 1.2, 0.65), (34, 2.2, 0.9), (8, 4.4, 0.5)]
    for depth in depths {
      let many = Int((depth.many * room * (0.4 + 0.6 * much)).rounded())
      for _ in 0..<many {
        let big: CGFloat = depth.big * (0.7 + 0.6 * chance.next()), at = CGPoint(x: chance.next() * wide, y: chance.next() * tall)
        puff(paint, at, big, 1, [
          .init(color: .white.opacity(depth.solid), location: 0),
          .init(color: .white.opacity(depth.solid * 0.8), location: depth.big > 4 ? 0.2 : 0.6),
          .init(color: .white.opacity(0), location: 1),
        ])
      }
    }
  }

  func bolt(_ paint: GraphicsContext) {
    let top = CGPoint(x: wide * 0.76, y: tall * 0.2), glow = Color(red: 0.87, green: 0.84, blue: 1)
    puff(paint, top, least * 0.6, 1, [.init(color: glow.opacity(0.6), location: 0), .init(color: glow.opacity(0), location: 1)])
    var way = Path()
    way.addLines([(0, 0), (-0.07, 0.17), (0, 0.16), (-0.09, 0.36), (-0.03, 0.35), (-0.12, 0.56)].map { (x: CGFloat, y: CGFloat) in CGPoint(x: top.x + x * least, y: top.y + y * least) })
    paint.stroke(way, with: .color(glow.opacity(0.35)), style: StrokeStyle(lineWidth: 6, lineCap: .round, lineJoin: .round))
    paint.stroke(way, with: .color(.white.opacity(0.95)), style: StrokeStyle(lineWidth: 1.8, lineCap: .round, lineJoin: .round))
  }

  func mist(_ paint: GraphicsContext) {
    let lit = low.mixed(Self.white, 0.6).color
    for (y, half, solid) in [(0.2, 0.16, 0.3), (0.42, 0.2, 0.36), (0.62, 0.2, 0.42), (0.84, 0.24, 0.46)] as [(CGFloat, CGFloat, Double)] {
      let band = CGRect(x: 0, y: (y - half) * tall, width: wide, height: half * 2 * tall)
      paint.fill(Path(band), with: .linearGradient(Gradient(colors: [lit.opacity(0), lit.opacity(solid), lit.opacity(0)]), startPoint: CGPoint(x: 0, y: band.minY), endPoint: CGPoint(x: 0, y: band.maxY)))
    }
  }

  private var sunAt: CGPoint { CGPoint(x: wide - least * 0.15, y: least * 0.17) }

  func sun(_ paint: GraphicsContext, isDisc: Bool) {
    let light = Color(red: 1, green: 0.86, blue: 0.54), far: CGFloat = least * 0.95
    let glow = Gradient(stops: [.init(color: light.opacity(isDisc ? 0.62 : 0.4), location: 0), .init(color: light.opacity(isDisc ? 0.22 : 0.16), location: 0.35), .init(color: light.opacity(0), location: 1)])
    paint.fill(Path(CGRect(origin: .zero, size: size)), with: .radialGradient(glow, center: sunAt, startRadius: 0, endRadius: far))
    guard isDisc else { return }
    puff(paint, sunAt, least * 0.14, 1, [
      .init(color: Color(red: 1, green: 0.985, blue: 0.91), location: 0),
      .init(color: Color(red: 1, green: 0.91, blue: 0.68), location: 0.86),
      .init(color: Color(red: 1, green: 0.91, blue: 0.68).opacity(0), location: 1),
    ])
  }

  /// A cloud across the foot of it.
  func heap(_ paint: GraphicsContext) {
    let lit = low.mixed(Self.white, 0.8).color, under = low.mixed(Self.white, 0.42).color
    for (x, y, big) in [(-0.13, 0.17, 0.11), (-0.01, 0.12, 0.15), (0.13, 0.15, 0.13), (0.04, 0.2, 0.13)] as [(CGFloat, CGFloat, CGFloat)] {
      puff(paint, CGPoint(x: sunAt.x + x * least, y: sunAt.y + y * least), big * least, 0.72, [.init(color: lit.opacity(0.95), location: 0), .init(color: under.opacity(0.85), location: 0.7), .init(color: under.opacity(0), location: 1)])
    }
  }
}
