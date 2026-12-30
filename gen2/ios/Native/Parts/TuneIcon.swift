import SwiftUI

/// One of the app’s icons, drawn: a phone won’t give an app the pictures of its own. The same as ios/App/Assets.xcassets.
struct TuneIcon: View {
  let name: String
  @Environment(\.colorScheme) private var scheme

  private static let petals: [(Double, UInt32, UInt32)] = [(315, 0x5aa9ff, 0x2b69de), (45, 0xff8f62, 0xef5236), (135, 0x4fdcd0, 0x119a95), (225, 0x9a8cff, 0x5a4fe0)]
  private static let washes: [(UnitPoint, UInt32)] = [(.topLeading, 0x4b98ff), (.topTrailing, 0xff7a4d), (.bottomTrailing, 0x27c4b8), (.bottomLeading, 0x7a6cf0)]

  var body: some View {
    GeometryReader { room in
      let size = min(room.size.width, room.size.height), k: CGFloat = size / 1024
      ZStack {
        ground(size)
        ForEach(Self.petals, id: \.0) { petal in
          RoundedRectangle(cornerRadius: 82 * k, style: .circular)
            .fill(LinearGradient(colors: [Glow.hex(petal.1), Glow.hex(petal.2)], startPoint: .top, endPoint: .bottom))
            .frame(width: 164 * k, height: 312 * k)
            .offset(y: -216 * k)
            .rotationEffect(.degrees(petal.0))
        }
        Circle().fill(LinearGradient(colors: [Glow.hex(0xffd84a), Glow.hex(0xf9ae24)], startPoint: .top, endPoint: .bottom)).frame(width: 208 * k, height: 208 * k)
      }
      .frame(width: size, height: size)
    }
    .accessibilityHidden(true)
  }

  @ViewBuilder private func ground(_ size: CGFloat) -> some View {
    let dark = scheme == .dark
    switch name {
    case "daybreak": down(dark ? [0x0c1230, 0x1d2150, 0x4a2c55] : [0xd3e6ff, 0xf3f3f6, 0xffe6cf])
    case "petal":
      ZStack {
        down(dark ? [0x16181c, 0x101210] : [0xffffff, 0xf8f9f6])
        ForEach(Self.washes, id: \.1) { wash in
          RadialGradient(colors: [Glow.hex(wash.1).opacity(dark ? 0.3 : 0.26), Glow.hex(wash.1).opacity(0)], center: wash.0, startRadius: 0, endRadius: size * 0.6)
        }
      }
    default: down(dark ? [0x2c2f33, 0x101210] : [0xffffff, 0xeff0f3])
    }
  }
  private func down(_ all: [UInt32]) -> LinearGradient { LinearGradient(colors: all.map { Glow.hex($0) }, startPoint: .top, endPoint: .bottom) }
}
