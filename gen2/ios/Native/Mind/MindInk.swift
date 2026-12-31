import SwiftUI
import UIKit

/// The colours of Ask’s answers. They’re always on something dark, at any hour: the lake’s dimmed behind Ask.
enum MindInks {
  static let ground = Glow.hex(0x0a0d14)
  /// What’s written on a light disc.
  static let dark = Glow.hex(0x171b2c)
  static let sun = Glow.hex(0xffbe7a), rain = Glow.hex(0x8ec5ff), go = Glow.hex(0x8fe0b0), calm = Glow.hex(0xd9c8ff), heart = Glow.hex(0xff97a0)
  /// Behind lines that the answer’s from, and their bar.
  static let lit = Glow.hex(0x3d2f23)
  static let shade = Color(red: 0.03, green: 0.04, blue: 0.1)

  static func of(_ tone: MindTone) -> Color {
    switch tone {
    case .sun: sun
    case .rain: rain
    case .go: go
    case .calm: calm
    case .heart: heart
    }
  }
  /// How hard: resting, easy, steady, brisk, hard, very hard, all out.
  static func zone(_ n: Int) -> Color { Glow.hex([0xc2c7d6, 0x6fb3ee, 0x58b98c, 0xf3b43f, 0xf08a35, 0xe9534a, 0xb866c6][min(6, max(0, n - 1))]) }
  /// A trip’s days, a colour each.
  static func way(_ n: Int) -> Color { [sun, go, rain, Glow.hex(0xe3a6ff), heart, Glow.hex(0xf5d75b), Glow.hex(0x5fd0d0)][((n - 1) % 7 + 7) % 7] }
  static func phase(_ phase: MindInk.Phase) -> Color {
    switch phase {
    case .base: rain
    case .build: go
    case .race: sun
    case .taper: Glow.hex(0xe3a6ff)
    case .easier: rain.opacity(0.4)
    case .rest: Color.white.opacity(0.3)
    }
  }
  /// `isWays`: the numbers are the map’s own colours, and not how hard something is.
  static func of(_ ink: MindInk, isWays: Bool) -> Color {
    switch ink {
    case .number(let n): isWays ? way(n) : zone(n)
    case .phase(let p): phase(p)
    }
  }
}

/// InFlite’s glyphs, and a few more for what an answer may be about.
enum MindGlyphs {
  private static let more: [String: String] = [
    "train": "tram", "car": "car", "bus": "bus", "plane": "airplane", "boat": "ferry", "meal": "fork.knife", "coffee": "cup.and.saucer", "work": "briefcase", "bag": "briefcase", "bed": "bed.double", "tent": "tent",
    "ticket": "ticket", "gift": "gift", "shop": "cart", "swim": "figure.pool.swim", "camera": "camera", "keyboard": "keyboard", "book": "book", "music": "music.note",
  ]
  @MainActor static func symbol(_ name: String) -> String { more[name] ?? Glyph.symbol(name) }
}

/// A glyph on a disc of its colour, the size of a face beside it.
struct MindDisc: View {
  let glyph: String
  let fill: Color
  var ink: Color = MindInks.dark
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 38

  var body: some View {
    let across = min(size, 60)
    Image(systemName: MindGlyphs.symbol(glyph))
      .font(.system(size: across * 0.45, weight: .semibold))
      .foregroundStyle(ink)
      .frame(width: across, height: across)
      .background(fill, in: Circle())
      .accessibilityHidden(true)
  }
}

/// Comes into its place once, the first few one after another, and any that are found later at once. With less motion it only fades.
struct MindArrives: ViewModifier {
  let nth: Int
  var apart: Double = 0.08
  @State private var here = false
  @Environment(\.accessibilityReduceMotion) private var still

  func body(content: Content) -> some View {
    content
      .opacity(here ? 1 : 0)
      .offset(y: here || still ? 0 : 16)
      .onAppear {
        guard !here else { return }
        let wait: Double = still ? 0 : min(0.6, Double(nth) * apart)
        withAnimation(still ? .easeOut(duration: 0.2) : .spring(response: 0.5, dampingFraction: 0.84).delay(wait)) { here = true }
      }
  }
}

extension View {
  /// White words straight over the lake or a sky.
  func mindShade(_ on: Bool = true) -> some View { shadow(color: MindInks.shade.opacity(on ? 0.45 : 0), radius: 9, y: 1) }
}
