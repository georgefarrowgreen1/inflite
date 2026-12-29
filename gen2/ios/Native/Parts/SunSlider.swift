import SwiftUI

/// The sun that’s dragged, white at its heart with the light of it all round. Or the moon.
struct SunOrb: View {
  var isMoon = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack {
      disc([.init(color: .white, location: 0.3), .init(color: Glow.hex(0xffe9b8), location: 0.62), .init(color: Glow.hex(0xffcf7d), location: 1)])
        .shadow(color: Glow.hex(0xffd68c).opacity(0.75), radius: 11)
        .shadow(color: Glow.hex(0xffaa50).opacity(0.42), radius: 34)
        .opacity(isMoon ? 0 : 1)
      disc([.init(color: .white, location: 0.2), .init(color: Glow.hex(0xdfe6f7), location: 0.6), .init(color: Glow.hex(0xb9c4e2), location: 1)])
        .shadow(color: Glow.hex(0xc8d7ff).opacity(0.5), radius: 10)
        .shadow(color: Glow.hex(0x8ca5ff).opacity(0.25), radius: 28)
        .opacity(isMoon ? 1 : 0)
    }
    .animation(.easeInOut(duration: still ? 0.15 : 0.4), value: isMoon)
    .accessibilityHidden(true)
  }

  private func disc(_ stops: [Gradient.Stop]) -> some View {
    GeometryReader { room in
      Circle().fill(RadialGradient(stops: stops, center: UnitPoint(x: 0.42, y: 0.38), startRadius: 0, endRadius: room.size.width * 0.8))
    }
  }
}
