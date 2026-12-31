import SwiftUI

/// What stays behind the page as it scrolls: the lake with the evening drawn over it, plain dark, or the photograph itself out of focus.
struct MindGround: View {
  let ground: MindSums.Ground
  let picture: MindPicture?
  let isBright: Bool
  /// It has the line at its foot, and the lake’s seen there behind that: it’s less dark (MindSaidSums.shade), as each row brings a little shade of its own.
  var hasLine = false
  @Environment(Native.self) private var native

  private var shade: [Gradient.Stop] {
    hasLine
      ? MindSaidSums.shade.map { Gradient.Stop(color: MindInks.shade.opacity($0.dark), location: CGFloat($0.at)) }
      : [.init(color: .clear, location: 0.34), .init(color: MindInks.shade.opacity(0.62), location: 0.66), .init(color: MindInks.shade.opacity(0.9), location: 1)]
  }

  var body: some View {
    ZStack {
      if ground == .lake {
        AskDusk(isBright: isBright).transition(.opacity)
        // (what’s written goes on down over the water, which is darker the further down it is, whatever the hour)
        LinearGradient(stops: shade, startPoint: .top, endPoint: .bottom)
          .padding(.horizontal, -400)
          .ignoresSafeArea()
          .transition(.opacity)
      } else {
        MindInks.ground.padding(.horizontal, -400).ignoresSafeArea().transition(.opacity)
        if ground == .photo, case .photo(let p) = picture { MindBlurred(pic: p.pic).transition(.opacity) }
      }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// What passes under the buttons is gone before it gets there, so that nothing’s read through them.
struct MindFade: View {
  let isLake: Bool
  let high: CGFloat
  private var ink: Color { isLake ? MindInks.shade : MindInks.ground }
  var body: some View {
    LinearGradient(stops: [.init(color: ink.opacity(0), location: 0), .init(color: ink.opacity(0.9), location: 0.34), .init(color: ink, location: 0.56)], startPoint: .top, endPoint: .bottom)
      .frame(height: high)
      .padding(.horizontal, -400)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// The photograph large and out of focus. It’s made small first, so there’s little to blur.
private struct MindBlurred: View {
  let pic: String
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceTransparency) private var solid

  var body: some View {
    if !solid, let image = native.picture(pic) {
      GeometryReader { room in
        Image(uiImage: image)
          .resizable()
          .interpolation(.low)
          .scaledToFill()
          .frame(width: 80, height: 170)
          .clipped()
          .blur(radius: 9, opaque: true)
          .drawingGroup()
          .scaleEffect(x: (room.size.width + 40) / 80, y: (room.size.height + 80) / 170)
          .frame(width: room.size.width, height: room.size.height)
          .overlay { LinearGradient(colors: [MindInks.ground.opacity(0.35), MindInks.ground.opacity(0.8), MindInks.ground.opacity(0.94)], startPoint: .top, endPoint: .bottom) }
      }
      .ignoresSafeArea()
    }
  }
}

/// The sky that a season, a climb or an effort’s drawn on. It scrolls with the page, and it’s dark by the foot of what’s drawn.
struct MindSkyBack: View {
  let sky: MindSums.Ground.Sky
  /// How far it goes on over the top, for when the page is pulled.
  private static let over: CGFloat = 900

  private var colours: [Color] {
    switch sky {
    case .dusk: [Glow.hex(0x1f1733), Glow.hex(0x5b3a68), Glow.hex(0xb85c5e), Glow.hex(0xe8814f)]
    case .day: [Glow.hex(0x142b57), Glow.hex(0x23508f), Glow.hex(0x3f74b4), Glow.hex(0x79a3d6)]
    case .night: [Glow.hex(0x0d1030), Glow.hex(0x19204d), Glow.hex(0x2b3679), Glow.hex(0x5661a8)]
    case .red: [Glow.hex(0x2e1229), Glow.hex(0x5a2137), Glow.hex(0x8a3340), Glow.hex(0xc4493f)]
    }
  }

  var body: some View {
    VStack(spacing: 0) {
      colours[0].frame(height: Self.over)
      LinearGradient(colors: colours, startPoint: .top, endPoint: .bottom)
    }
    .padding(.top, -Self.over)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// Far hills, for a sky to have something under it.
struct MindHills: Shape {
  let heights: [Double]
  func path(in rect: CGRect) -> Path { MindCurveShape(curve: MindCurve(heights), closes: true).path(in: rect) }
}

/// A line through points, or the ground under it.
struct MindCurveShape: Shape {
  let curve: MindCurve
  /// Which part of it, 0 to 1.
  var from: Double = 0
  var to: Double = 1
  var closes = false

  func path(in rect: CGRect) -> Path {
    guard to > from, curve.values.count > 1 else { return Path() }
    let steps = max(2, Int((to - from) * 140))
    return Path { path in
      for n in 0...steps {
        let x = from + (to - from) * Double(n) / Double(steps)
        let spot = CGPoint(x: rect.minX + CGFloat(x) * rect.width, y: rect.maxY - CGFloat(curve.at(x)) * rect.height)
        if n == 0 { path.move(to: spot) } else { path.addLine(to: spot) }
      }
      guard closes else { return }
      path.addLine(to: CGPoint(x: rect.minX + CGFloat(to) * rect.width, y: rect.maxY))
      path.addLine(to: CGPoint(x: rect.minX + CGFloat(from) * rect.width, y: rect.maxY))
      path.closeSubpath()
    }
  }
}

/// What draws itself once, when it’s first seen.
struct MindDraws<Inside: View>: View {
  var takes: Double = 1.3
  @ViewBuilder let inside: (Double) -> Inside
  @State private var drawn: Double = 0
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    inside(still ? 1 : drawn)
      .opacity(still && drawn == 0 ? 0 : 1)
      .onAppear {
        guard drawn == 0 else { return }
        withAnimation(still ? .easeOut(duration: 0.3) : .easeInOut(duration: takes).delay(0.15)) { drawn = 1 }
      }
  }
}
