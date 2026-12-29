import SwiftUI
import UIKit

/// The colours the app’s own pages take from the sky: one warm one for what stands out, and a few for icons and faces. Never lime here.
enum Glow {
  /// Behind the one thing on a page that stands out, a tick that’s on, a switch.
  static let accent = Color(red: 1, green: 0.745, blue: 0.478)
  static let onAccent = Color(red: 0.169, green: 0.078, blue: 0)
  /// The same, as words or a thin line.
  static let words = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 1, green: 0.745, blue: 0.478, alpha: 1) : UIColor(red: 0.59, green: 0.29, blue: 0.03, alpha: 1) })
  /// What’s been done, from the top of a bar down, and along a line.
  static let done = LinearGradient(colors: [gold, coral], startPoint: .top, endPoint: .bottom)
  static let along = LinearGradient(colors: [sun, gold, coral], startPoint: .leading, endPoint: .trailing)
  static let gold = hex(0xf3a13b), coral = hex(0xee5b62), sun = hex(0xfbdc55), lake = hex(0x6fb3c6), on = hex(0x2fd07a)

  static func hex(_ h: UInt32) -> Color {
    Color(red: Double((h >> 16) & 0xff) / 255, green: Double((h >> 8) & 0xff) / 255, blue: Double(h & 0xff) / 255)
  }

  /// The two colours behind a glyph. White reads on every one.
  static func pair(_ glyph: String) -> (Color, Color) {
    let two = pairs[glyph] ?? (0x7f869d, 0x5b6178)
    return (hex(two.0), hex(two.1))
  }
  private static let warm: (UInt32, UInt32) = (0xf0813a, 0xd9484f), amber: (UInt32, UInt32) = (0xd98a1c, 0xb8650c), green: (UInt32, UInt32) = (0x2ba272, 0x157a56)
  private static let blue: (UInt32, UInt32) = (0x4a8fe8, 0x2462c4), teal: (UInt32, UInt32) = (0x2f9fae, 0x17707f), violet: (UInt32, UInt32) = (0x8f78e6, 0x6347c2)
  private static let pink: (UInt32, UInt32) = (0xe0609a, 0xb83a76), red: (UInt32, UInt32) = (0xee5b62, 0xc4333d)
  private static let pairs: [String: (UInt32, UInt32)] = [
    "day": amber, "calendar": red, "clock": red, "repeat": red, "flag": red, "bell": red, "note": amber, "edit": amber, "key": amber, "home": amber, "sunrise": amber, "alert": amber,
    "list": teal, "check": teal, "waves": teal, "locate": teal, "pin": teal, "drop": blue, "folder": blue, "mail": blue, "attach": blue, "link": blue, "weather": blue, "cloud": blue,
    "people": green, "chat": green, "money": green, "route": green, "share": green, "trip": violet, "image": violet, "video": violet, "astra": violet, "bird": violet, "emoji": violet,
    "fitness": warm, "bike": warm, "shoes": warm, "lap": warm, "record": warm, "play": warm, "heart": pink, "doctor": pink, "ill": pink, "plaster": pink,
  ]
  /// These are pictures of what they mean already, so they’re drawn as they are and not on a tile.
  static let plain: Set<String> = ["sun", "cloud", "rain", "snow", "storm", "fog", "wind", "moon", "part"]

  private static let faces: [(UInt32, UInt32)] = [
    (0xf09a45, 0xd9484f), (0x4aa5cf, 0x2a63c4), (0xe582b4, 0x7a55c9), (0x4bbd8c, 0x16776a), (0xee6f8b, 0xa93a86), (0x7c93ee, 0x4a4fc0), (0xe0a53a, 0xb05f14), (0x45b0b5, 0x1d6a92),
  ]
  /// Always the same for the same person.
  static func face(_ id: String) -> LinearGradient {
    let n = id.unicodeScalars.reduce(UInt32(7)) { ($0 &* 31) &+ $1.value }
    let two = faces[Int(n % UInt32(faces.count))]
    return LinearGradient(colors: [hex(two.0), hex(two.1)], startPoint: .topLeading, endPoint: .bottomTrailing)
  }
}

/// A glyph on its own colour, at the start of a row. The weather’s are drawn as they are.
struct GlyphTile: View {
  private let glyph: String
  private let isLate: Bool
  @ScaledMetric private var size: CGFloat

  init(_ glyph: String, size: CGFloat = 32, isLate: Bool = false) {
    self.glyph = glyph
    self.isLate = isLate
    _size = ScaledMetric(wrappedValue: size, relativeTo: .body)
  }

  var body: some View {
    let across = min(size, 52)
    if Glow.plain.contains(glyph) {
      Image(systemName: Glyph.symbol(glyph) + (glyph == "wind" ? "" : ".fill")).symbolRenderingMode(.multicolor).font(.system(size: across * 0.66)).frame(width: across, height: across).accessibilityHidden(true)
    } else {
      let two = isLate ? (Glow.hex(0xee5b62), Glow.hex(0xc4333d)) : Glow.pair(glyph)
      Image(systemName: Glyph.symbol(glyph))
        .font(.system(size: across * 0.5, weight: .semibold))
        .foregroundStyle(.white)
        .frame(width: across, height: across)
        .background(LinearGradient(colors: [two.0, two.1], startPoint: .top, endPoint: .bottom), in: RoundedRectangle(cornerRadius: across * 0.29, style: .continuous))
        .accessibilityHidden(true)
    }
  }
}
