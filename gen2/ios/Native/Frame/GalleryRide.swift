import SwiftUI

#if DEBUG
  /// What’s over a ride in Astra, for its picture: said again each second as the page does, over a road and hills nobody’s ridden. In light the sky’s as pale as it ever is, with snow under it, which is the hardest there is to read words on; and in dark it’s
  /// evening.
  struct GalleryRide: View {
    private let state = RideGlassState.shared

    var body: some View {
      ZStack {
        GalleryRoad().ignoresSafeArea()
        if let over = state.over { RideGlass(over: over) { id, value in Gallery.heard.last = "press \(id)" + (value.map { " \($0)" } ?? "") } }
      }
      .task {
        while !Task.isCancelled {
          _ = state.say(Gallery.over)
          try? await Task.sleep(nanoseconds: 1_000_000_000)
        }
      }
    }
  }

  private struct GalleryRoad: View {
    @Environment(\.colorScheme) private var scheme

    var body: some View {
      let isDark = scheme == .dark
      let sky: [UInt32] = isDark ? [0x2b3763, 0xb9708a, 0xf2b58a] : [0xdfeefa, 0xf6fafd, 0xffffff]
      let hills: [UInt32] = isDark ? [0x6a5f8e, 0x454a76, 0x2f3c4f] : [0xe9eff5, 0xc9d8dd, 0x9dbb95]
      Canvas { context, size in
        let wide = size.width, line = size.height * 0.4
        let whole = CGRect(origin: .zero, size: size)
        context.fill(Path(whole), with: .linearGradient(Gradient(colors: sky.map { Glow.hex($0) }), startPoint: .zero, endPoint: CGPoint(x: 0, y: line)))
        let tops: [(high: CGFloat, x: CGFloat)] = [(0.19, 0.68), (0.12, 0.2), (0.03, 0.85)]
        for (hue, top) in zip(hills, tops) {
          var hill = Path()
          let peak = CGPoint(x: wide * top.x, y: line - size.height * top.high)
          hill.move(to: CGPoint(x: -wide * 0.4, y: line + 4))
          hill.addCurve(to: peak, control1: CGPoint(x: peak.x - wide * 0.5, y: line), control2: CGPoint(x: peak.x - wide * 0.22, y: peak.y))
          hill.addCurve(to: CGPoint(x: wide * 1.5, y: line + 4), control1: CGPoint(x: peak.x + wide * 0.22, y: peak.y), control2: CGPoint(x: peak.x + wide * 0.4, y: line))
          hill.addLine(to: CGPoint(x: wide * 1.5, y: size.height))
          hill.addLine(to: CGPoint(x: -wide * 0.4, y: size.height))
          hill.closeSubpath()
          context.fill(hill, with: .color(Glow.hex(hue)))
        }
        // (the road goes up to the left and round the near hill)
        var road = Path()
        road.move(to: CGPoint(x: wide * 0.1, y: size.height))
        road.addCurve(to: CGPoint(x: wide * 0.4, y: line + 2), control1: CGPoint(x: wide * 0.34, y: size.height * 0.7), control2: CGPoint(x: wide * 0.66, y: size.height * 0.5))
        road.addLine(to: CGPoint(x: wide * 0.425, y: line + 2))
        road.addCurve(to: CGPoint(x: wide * 0.95, y: size.height), control1: CGPoint(x: wide * 0.78, y: size.height * 0.5), control2: CGPoint(x: wide * 0.72, y: size.height * 0.68))
        road.closeSubpath()
        context.fill(road, with: .color(Glow.hex(isDark ? 0x23283a : 0x8d949c)))
      }
      .accessibilityHidden(true)
    }
  }
#endif
