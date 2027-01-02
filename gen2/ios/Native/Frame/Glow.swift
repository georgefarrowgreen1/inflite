import SwiftUI
import UIKit

/// The colours the app’s own pages take from the sky: one warm one for what stands out, and a few for icons and faces. Never lime here.
enum Glow {
  /// Behind the one thing on a page that stands out, a tick that’s on, a switch.
  static let accent = Color(red: 1, green: 0.745, blue: 0.478)
  static let onAccent = Color(red: 0.169, green: 0.078, blue: 0)
  /// The same, as words or a thin line.
  static let words = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 1, green: 0.745, blue: 0.478, alpha: 1) : UIColor(red: 0.62, green: 0.264, blue: 0, alpha: 1) })
  /// Behind the one main button.
  static let go = LinearGradient(colors: [hex(0xffc98d), hex(0xffad55)], startPoint: .top, endPoint: .bottom)
  /// What’s been done, from the top of a bar down, and along a line.
  static let done = LinearGradient(colors: [gold, coral], startPoint: .top, endPoint: .bottom)
  static let along = LinearGradient(colors: [sun, gold, coral], startPoint: .leading, endPoint: .trailing)
  static let gold = hex(0xf3a13b), coral = hex(0xee5b62), sun = hex(0xfbdc55), lake = hex(0x6fb3c6), on = hex(0x2fd07a)

  static func hex(_ h: UInt32) -> Color {
    Color(red: Double((h >> 16) & 0xff) / 255, green: Double((h >> 8) & 0xff) / 255, blue: Double(h & 0xff) / 255)
  }

  /// The two colours of a sort of thing, on its page and under its marks.
  static func of(_ sort: Hero.Sort) -> (Color, Color) {
    switch sort {
    case .event: return (hex(0xee6a5b), hex(0xa82f5c))
    case .task: return (hex(0x2f9fae), hex(0x145a78))
    case .train: return (hex(0xf09a3c), hex(0xc9412f))
    case .person: return (hex(0x2ba272), hex(0x0f5f5c))
    case .trip: return (hex(0x8f78e6), hex(0x4b34a4))
    case .note: return (hex(0xe8a23a), hex(0xa4570f))
    case .money: return (hex(0x2ba272), hex(0x0d4f3e))
    case .mail: return (hex(0x4a90d9), hex(0x274f9e))
    case .route: return (hex(0x3f9d6b), hex(0x175a4a))
    case .other: return (hex(0x7f869d), hex(0x474d63))
    }
  }
  static func of(_ mark: Mark) -> Color {
    switch mark {
    case .event: return hex(0xee6a5b)
    case .task: return hex(0x2f9fae)
    case .train: return hex(0xe8913a)
    case .person: return hex(0x2fa37a)
    case .trip: return hex(0x8f78e6)
    case .other: return hex(0x8b92a8)
    }
  }
  /// How hard, in seven: easy blue to the very hardest.
  static func zone(_ n: Int) -> Color { hex([0x8fa3bd, 0x6fb3e6, 0x58b893, 0xf0c13c, 0xf0913c, 0xe5553f, 0xa53fa8][min(6, max(0, n - 1))]) }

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
    "people": green, "chat": green, "phone": green, "money": green, "route": green, "share": green, "trip": violet, "image": violet, "video": violet, "astra": violet, "bird": violet, "emoji": violet,
    "fitness": warm, "bike": warm, "shoes": warm, "lap": warm, "record": warm, "play": warm, "chats": warm, "heart": pink, "doctor": pink, "ill": pink, "plaster": pink,
  ]
  /// The sky behind a picture of the weather. A cloud’s white and so is a moon, so neither’s ever drawn straight on a card.
  static func sky(_ glyph: String) -> (Color, Color)? {
    switch glyph {
    case "sun", "part": (hex(0x4f9be0), hex(0x2f6fc0))
    case "cloud", "fog", "wind", "snow": (hex(0x7f98b8), hex(0x566f92))
    case "frost": (hex(0x6fb4e6), hex(0x3f7fb8))
    case "rain", "storm": (hex(0x5d7396), hex(0x394d70))
    case "moon": (hex(0x4b5596), hex(0x272d5c))
    default: nil
    }
  }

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

/// A glyph on its own colour, at the start of a row. The weather’s are pictures, on their own sky.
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
    let sky = isLate ? nil : Glow.sky(glyph)
    let two = sky ?? (isLate ? (Glow.hex(0xee5b62), Glow.hex(0xc4333d)) : Glow.pair(glyph))
    // (there’s no filled wind)
    let isPicture = sky != nil && glyph != "wind" && glyph != "frost"
    Image(systemName: Glyph.symbol(glyph) + (isPicture ? ".fill" : ""))
      .symbolRenderingMode(isPicture ? .multicolor : .monochrome)
      .font(.system(size: across * 0.5, weight: .semibold))
      .foregroundStyle(.white)
      .frame(width: across, height: across)
      .background(LinearGradient(colors: [two.0, two.1], startPoint: .top, endPoint: .bottom), in: RoundedRectangle(cornerRadius: across * 0.29, style: .continuous))
      .accessibilityHidden(true)
  }
}
