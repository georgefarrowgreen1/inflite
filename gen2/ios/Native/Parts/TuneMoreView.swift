import SwiftUI

/// A part of the pages for connections, signing in, storage and the look, drawn. `id` is the part’s, for what’s pressed.
struct TuneMoreView: View {
  let part: TuneMore
  let id: String

  var body: some View {
    switch part {
    case .set(let p): TuneSet(part: p)
    case .room(let p): TuneRoom(part: p)
    case .looks(let p): TuneLooks(part: p, id: id)
    case .icons(let p): TuneIcons(part: p, id: id)
    }
  }
}

extension TuneHue {
  /// Its two colours, top to bottom. White reads on every one.
  var two: (Color, Color) {
    switch self {
    case .blue: (Glow.hex(0x4a8bd0), Glow.hex(0x3272b6))
    case .red: (Glow.hex(0xe0535f), Glow.hex(0xc93d4d))
    case .gold: (Glow.hex(0xcf8f18), Glow.hex(0xa9700c))
    case .slate: (Glow.hex(0x59617a), Glow.hex(0x414859))
    case .orange: (Glow.hex(0xdc6a2c), Glow.hex(0xbf4d18))
    case .violet: (Glow.hex(0x7b67d6), Glow.hex(0x5f4bba))
    case .grey: (Glow.hex(0x737d97), Glow.hex(0x565f76))
    case .steel: (Glow.hex(0x8791a8), Glow.hex(0x5d6780))
    case .teal: (Glow.hex(0x2f9fa0), Glow.hex(0x1c7a76))
    case .indigo: (Glow.hex(0x6f83f0), Glow.hex(0x4c5fd4))
    case .amber: (Glow.hex(0xe09a28), Glow.hex(0xb8700c))
    case .green: (Glow.hex(0x2fa37a), Glow.hex(0x187a57))
    }
  }
  /// A piece of the bar and its dot. Brighter, as nothing’s written on it.
  var flat: Color {
    switch self {
    case .orange: Glow.hex(0xef8f2e)
    case .blue: Glow.hex(0x4f8fd6)
    case .violet: Glow.hex(0x8a7ad8)
    case .green: Glow.hex(0x1f9d74)
    default: two.0
    }
  }
}

/// A letter or a glyph on its colour, at the start of a row.
struct TuneTile: View {
  let tile: TuneRow.Tile
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 40
  /// What somebody’s signed in on, which InFlite’s own glyphs haven’t got.
  private static let machines = ["iphone": "iphone", "ipad": "ipad", "desktop": "desktopcomputer"]

  var body: some View {
    let across = min(size, 56), two = tile.hue.two
    Group {
      if let text = tile.text {
        Text(text).font(.system(size: across * 0.43, weight: .bold)).minimumScaleFactor(0.6).lineLimit(1)
      } else if let glyph = tile.glyph {
        Image(systemName: Self.machines[glyph] ?? Glyph.symbol(glyph)).font(.system(size: across * 0.45, weight: .semibold))
      }
    }
    .foregroundStyle(.white)
    .frame(width: across, height: across)
    .background(LinearGradient(colors: [two.0, two.1], startPoint: .top, endPoint: .bottom), in: RoundedRectangle(cornerRadius: across * 0.3, style: .continuous))
    .accessibilityHidden(true)
  }
}
