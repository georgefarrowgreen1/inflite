// The lake behind every widget, cut from one picture: the weather has its sky, the day its peaks, and the small ones its water. All of
// it’s plain shapes in the hour’s own colours, drawn once for each picture and holding nothing, as a widget has little room to work in.
import SwiftUI
import WidgetKit

/// How a widget’s being drawn. iOS says so, and a picture of one says it for itself.
enum LakeInk {
  case full
  /// one colour of theirs, or clear glass: everything’s seen by how solid it is, so nothing that has words on it may be solid
  case tinted
  /// the Lock Screen
  case lock
}

extension EnvironmentValues {
  @Entry var lakeInk: LakeInk = .full
}

struct LakeBack: View {
  enum Part { case sky, peaks, water }
  let sky: HourSky
  var doing: SkyDoing?
  var part: Part = .peaks
  /// darker all over, for words anywhere
  var isCalm = false

  var body: some View {
    ZStack {
      switch part {
      case .sky:
        heavens(to: 1)
        weather(isWhole: true)
      case .peaks:
        heavens(to: 0.8)
        weather(isWhole: false)
        peaks
      case .water: water
      }
      LinearGradient(stops: shade, startPoint: .top, endPoint: .bottom)
      if part == .sky, !isCalm, let doing { LakeSun(sky: sky, doing: doing) }
    }
    .accessibilityHidden(true)
  }

  /// What it’s doing. Without any that’s to be seen from here, a few thin clouds.
  @ViewBuilder private func weather(isWhole: Bool) -> some View {
    if !isCalm, let doing, ["rain", "storm", "snow", "fog"].contains(doing.kind) || isWhole && doing.kind == "cloud" {
      LakeFall(sky: sky, doing: doing, isWhole: isWhole)
    } else if !(isWhole && !isCalm && doing?.kind == "sun") {
      clouds
    }
  }

  private func heavens(to end: CGFloat) -> some View {
    ZStack {
      LinearGradient(colors: sky.sky.map { $0.color }, startPoint: .top, endPoint: UnitPoint(x: 0.5, y: end))
      if sky.stars > 0 { SkyStars().fill(Color.white).opacity(0.7 * sky.stars) }
    }
  }

  /// Long thin streaks, lit from below, always the same ones.
  private var clouds: some View {
    Canvas { context, size in
      let lit: Color = (sky.sky.last ?? sky.hill).mixed(HourSky.Shade(1, 1, 1), 0.5).color
      let strength: Double = 0.34 - 0.2 * sky.stars
      let streaks: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [(0.1, 0.1, 0.7, 0.07), (0.62, 0.2, 0.8, 0.09), (0.3, 0.34, 0.9, 0.06), (0.86, 0.42, 0.6, 0.07), (0.16, 0.52, 0.7, 0.05)]
      for (x, y, wide, tall) in streaks {
        var layer = context
        layer.translateBy(x: x * size.width, y: y * size.height)
        layer.rotate(by: .degrees(-9))
        layer.scaleBy(x: 1, y: tall * size.height / max(1, wide * size.width))
        let far: CGFloat = wide * size.width / 2
        layer.fill(
          Path(ellipseIn: CGRect(x: -far, y: -far, width: far * 2, height: far * 2)),
          with: .radialGradient(Gradient(colors: [lit.opacity(strength), lit.opacity(0)]), center: .zero, startRadius: 0, endRadius: far))
      }
    }
  }

  /// The far ridge, thin with distance, then the near one with the light on one side of each of its tops.
  private var peaks: some View {
    let low: HourSky.Shade = sky.sky.last ?? sky.hill
    return GeometryReader { room in
      let size: CGSize = room.size
      ZStack(alignment: .bottom) {
        SkyRidge().fill(sky.hill.mixed(low, 0.6).color).frame(width: size.width * 1.5, height: size.height * 0.62).scaleEffect(x: -1, y: 1).offset(x: size.width * 0.1)
        SkyRidge()
          .fill(LinearGradient(colors: [sky.hill.mixed(low, 0.42).color, sky.hill.color], startPoint: .top, endPoint: .bottom))
          .frame(width: size.width * 1.25, height: size.height * 0.52)
        LakeCrags()
          .fill(LinearGradient(colors: [low.color.opacity(0.3), low.color.opacity(0)], startPoint: .top, endPoint: .bottom))
          .frame(width: size.width * 1.25, height: size.height * 0.52)
      }
      .frame(width: size.width, height: size.height, alignment: .bottom)
      .clipped()
    }
  }

  private var water: some View {
    let near: HourSky.Shade = sky.water.mixed(sky.sky.last ?? sky.water, 0.34)
    return ZStack {
      LinearGradient(colors: [near.color, sky.water.color], startPoint: .top, endPoint: .bottom)
      Canvas { context, size in
        // (the ripples are longer and further apart the nearer they are)
        for i in 0..<16 {
          let down: CGFloat = CGFloat(i) / 16, y: CGFloat = size.height * down * down, long: CGFloat = size.width * (0.12 + 0.3 * down)
          let x: CGFloat = size.width * (0.62 + 0.22 * CGFloat(sin(Double(i) * 2.4))) - long / 2
          context.fill(Path(roundedRect: CGRect(x: x, y: y, width: long, height: 1 + down * 1.6), cornerRadius: 1), with: .color((sky.sky.last ?? sky.water).color.opacity(0.3 * (1 - 0.6 * Double(down)))))
        }
      }
    }
  }

  private var shade: [Gradient.Stop] {
    let deep = Color(red: 0.07, green: 0.05, blue: 0.13)
    if isCalm { return [.init(color: deep.opacity(0.4), location: 0), .init(color: deep.opacity(0.54), location: 1)] }
    if part == .sky { return [.init(color: deep.opacity(0.34), location: 0), .init(color: deep.opacity(0.14), location: 0.6), .init(color: deep.opacity(0.3), location: 1)] }
    return [.init(color: deep.opacity(0.1), location: 0), .init(color: deep.opacity(0.08), location: 0.42), .init(color: deep.opacity(0.66), location: 1)]
  }
}

/// The side of each top that’s in the light, over the near ridge.
private struct LakeCrags: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path()
    for (x, y, wide, tall) in [(0.16, 0.2, 0.09, 0.62), (0.31, 0.12, 0.08, 0.5), (0.5, 0.02, 0.12, 0.8), (0.72, 0.58, 0.07, 0.3), (0.96, 0.16, 0.1, 0.6)] as [(CGFloat, CGFloat, CGFloat, CGFloat)] {
      func at(_ dx: CGFloat, _ dy: CGFloat) -> CGPoint { CGPoint(x: rect.minX + (x + dx * wide) * rect.width, y: rect.minY + (y + dy * tall) * rect.height) }
      path.move(to: at(0, 0))
      for p in [at(0.3, 0.22), at(0.16, 0.4), at(0.52, 0.62), at(0.4, 0.8), at(0.8, 1), at(-0.12, 0.92), at(0.1, 0.6), at(-0.1, 0.34)] { path.addLine(to: p) }
      path.closeSubpath()
    }
    return path
  }
}

// MARK: What goes over it

/// A piece of darker glass: under a symbol, or behind lines of words. Solid for somebody who asks for less to show through.
struct LakeGlass<Outline: InsettableShape>: View {
  let shape: Outline
  @Environment(\.lakeInk) private var ink
  @Environment(\.accessibilityReduceTransparency) private var solid

  var body: some View {
    if ink == .full {
      shape.fill(Color(red: 0.235, green: 0.157, blue: 0.329).opacity(solid ? 1 : 0.62)).overlay { shape.strokeBorder(Color.white.opacity(solid ? 0.6 : 0.3), lineWidth: 1) }
    } else {
      shape.fill(Color.white.opacity(0.14))
    }
  }
}

/// The amber button. An outline where everything’s one colour, or its words would be lost in it.
struct LakeButton: View {
  var words: String?
  let symbol: String
  @Environment(\.lakeInk) private var ink

  var body: some View {
    HStack(spacing: Look.space2) {
      Image(systemName: symbol)
      if let words { Text(words) }
    }
    .font(Look.text(3).bold())
    .foregroundStyle(ink == .full ? OnSky.onAccent : OnSky.words)
    .padding(.horizontal, words == nil ? 0 : Look.space4)
    .frame(width: words == nil ? Look.tap : nil, height: Look.tap)
    .background { if ink == .full { Capsule().fill(OnSky.accent) } else { Capsule().fill(Color.white.opacity(0.2)) } }
    .widgetAccentable()
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }
}

extension View {
  /// Words over a picture.
  func overLake(_ ink: LakeInk) -> some View {
    foregroundStyle(OnSky.words).shadow(color: ink == .full ? Color(red: 0.04, green: 0.02, blue: 0.12).opacity(0.45) : .clear, radius: 5, y: 1)
  }
}

// MARK: The orb

/// The orb as it rests, from the same six colours and the same sum as the live one (Native/Frame/Orb.metal): a widget can’t run that.
struct StillOrb: View {
  let size: CGFloat
  @Environment(\.lakeInk) private var ink

  var body: some View {
    if let made = StillOrb.made {
      Image(decorative: made, scale: 1)
        .resizable()
        // (its colours are what it is, so it keeps them on a tinted Home Screen)
        .widgetAccentedRenderingMode(.fullColor)
        .frame(width: size, height: size)
    } else {
      Circle().fill(OnSky.accent).frame(width: size * 0.8, height: size * 0.8)
    }
  }

  private static let made: CGImage? = {
    let side = 240
    let pixels = OrbStill.pixels(side: side, colours: Look.orb)
    guard let data = CGDataProvider(data: Data(pixels) as CFData) else { return nil }
    return CGImage(
      width: side, height: side, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: side * 4, space: CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB(),
      bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue), provider: data, decode: nil, shouldInterpolate: true, intent: .defaultIntent)
  }()
}
