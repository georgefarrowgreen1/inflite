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

/// How a page of Ask’s is drawn: as it was before there was a line at its foot, or with that, or with that once what it’s about has been done, when nothing on it’s gold any more.
enum MindLooks { case before, line, kept }

extension EnvironmentValues {
  @Entry var mindLooks: MindLooks = .before
  /// What’s in the page’s corner, for the words over its title to have behind them.
  @Entry var mindActs: [Act] = []
}

extension MindInks {
  static func of(_ ink: MindSaidSums.Ink) -> Color { Color(red: ink.red, green: ink.green, blue: ink.blue) }
  /// What’s on a disc: on gold it’s a brown, and on white it’s the night’s.
  static let onSun = Glow.hex(0x3a1d00), onWhite = Glow.hex(0x1b1f2b)
}

/// What’s lit: gold until what it’s about has been done, and then the gold goes into it, once, and it’s white for good.
private struct MindGilds: ViewModifier {
  @Environment(\.mindLooks) private var looks
  @Environment(\.accessibilityReduceMotion) private var still

  func body(content: Content) -> some View {
    content.modifier(MindGilt(part: looks == .kept ? 1 : 0, still: still)).animation(.easeInOut(duration: 0.5), value: looks)
  }
}
/// (each step of the way from the one to the other is drawn)
private struct MindGilt: ViewModifier, Animatable {
  var part: Double
  let still: Bool
  var animatableData: Double {
    get { part }
    set { part = newValue }
  }
  func body(content: Content) -> some View { content.foregroundStyle(MindInks.of(MindSaidSums.turned(part, still: still))) }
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
  /// How far it comes up. One that joins what’s there already only fades in.
  var rises: CGFloat = 16
  @State private var here = false
  @Environment(\.accessibilityReduceMotion) private var still

  func body(content: Content) -> some View {
    content
      .opacity(here ? 1 : 0)
      .offset(y: here || still ? 0 : rises)
      .onAppear {
        guard !here else { return }
        let wait: Double = still ? 0 : min(0.6, Double(nth) * apart)
        withAnimation(still ? .easeOut(duration: 0.2) : .spring(response: 0.5, dampingFraction: 0.84).delay(wait)) { here = true }
      }
  }
}

extension View {
  /// Gold, and white once it’s been kept (`mindLooks`): for words, and for a shape that’s filled or drawn with nothing said of its colour.
  func mindGilt() -> some View { modifier(MindGilds()) }
  /// White words straight over the lake or a sky.
  func mindShade(_ on: Bool = true) -> some View { shadow(color: MindInks.shade.opacity(on ? 0.45 : 0), radius: 9, y: 1) }
}

// MARK: - What’s on a page with the line

extension View {
  /// What something somebody wrote is on, over the lake. A page with the line is masked at its foot (MindPage), and glass that’s under a mask can’t be trusted to see what’s behind it, so there it’s drawn: the evening, deeper to its foot, with a light edge.
  /// `over`: laid on other words, which mustn’t show through its own.
  func mindBack(_ corner: CGFloat, over: Bool = false) -> some View { modifier(MindBack(corner: corner, over: over)) }
}
private struct MindBack: ViewModifier {
  let corner: CGFloat
  let over: Bool
  @Environment(\.mindLooks) private var looks
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: corner, style: .continuous)
    if looks == .before || solid || contrast == .increased { content.glass(corner) } else {
      content
        .background {
          shape
            .fill(LinearGradient(colors: [Glow.hex(0x544868).opacity(over ? 0.97 : 0.72), Glow.hex(0x28243a).opacity(over ? 0.98 : 0.8)], startPoint: .topLeading, endPoint: UnitPoint(x: 0.7, y: 0.9)))
            .shadow(color: .black.opacity(0.3), radius: 20, y: 14)
        }
        .overlay { shape.strokeBorder(LinearGradient(colors: [Color.white.opacity(0.42), Color.white.opacity(0.24)], startPoint: .top, endPoint: .bottom), lineWidth: 0.8) }
        .contentShape(shape)
    }
  }
}
