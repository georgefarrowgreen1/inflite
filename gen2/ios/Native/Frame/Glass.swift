import SwiftUI

extension View {
  /// Liquid Glass, for what floats: clear, with the lake seen through it. A material before iOS 26, or solid for someone who asked for
  /// less transparency or more contrast. `live`: it’s pressed, so it gives and shines under the finger.
  func glass(_ corner: CGFloat = 26, live: Bool = false) -> some View { modifier(GlassBack(corner: corner, live: live)) }
  /// The line at the foot of Ask’s pages: the lightest glass there is, with a bright top edge, so that it’s the first thing seen down there. Nothing else has this.
  func lineGlass() -> some View { footGlass(.line) }
  /// What floats at the foot. The menu’s glass becomes the line’s as Ask opens, and the orb’s goes into that: it’s one piece all along, so only what it’s like changes.
  func footGlass(_ kind: FootGlass.Kind, live: Bool = false) -> some View { modifier(FootGlass(kind: kind, live: live)) }
  /// What a list sits on: calm and flat, never glass.
  func card(_ corner: CGFloat = 26) -> some View { modifier(CardBack(corner: corner)) }
  /// Pressed to open a page: the page opens out of this, and closes into it again. `href` is where it goes, and `corner` how round it is.
  func grows(_ href: String? = nil, corner: CGFloat = 20) -> some View { modifier(Grows(href: href.map { String($0.prefix { $0 != "?" && $0 != "#" }) }, corner: corner)) }
}

/// Pieces of glass near each other are drawn as one, and run together as they move.
struct GlassTogether<Inside: View>: View {
  private let spacing: CGFloat
  private let inside: Inside
  init(spacing: CGFloat = 6, @ViewBuilder _ inside: () -> Inside) {
    self.spacing = spacing
    self.inside = inside()
  }

  var body: some View {
    if #available(iOS 26, *) { GlassEffectContainer(spacing: spacing) { inside } } else { inside }
  }
}

private struct GlassBack: ViewModifier {
  let corner: CGFloat
  let live: Bool
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.colorScheme) private var scheme

  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: corner, style: .continuous) }
  /// Only a breath of the evening, or of the day: what’s behind is always seen through it.
  private var tint: Color { Self.tint(scheme) }
  private var edge: LinearGradient { Self.edge }
  static func tint(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color(red: 0.08, green: 0.085, blue: 0.17).opacity(0.2) : Color.white.opacity(0.3) }
  static var edge: LinearGradient {
    LinearGradient(colors: [.white.opacity(0.75), .white.opacity(0.18), .white.opacity(0.45)], startPoint: .topLeading, endPoint: .bottomTrailing)
  }

  func body(content: Content) -> some View {
    if solid || contrast == .increased {
      content
        .background(Look.surface, in: shape)
        .overlay { shape.strokeBorder(Look.line, lineWidth: 1) }
        .contentShape(shape)
    } else if #available(iOS 26, *) {
      content
        .glassEffect(.regular.tint(tint).interactive(live), in: shape)
        .contentShape(shape)
    } else {
      content
        .background(tint, in: shape)
        .background(.ultraThinMaterial, in: shape)
        .overlay { shape.strokeBorder(edge, lineWidth: 0.8) }
        .contentShape(shape)
    }
  }
}

/// The glass at the foot. What it’s on is never made again as it changes from one sort to another, so a finger that’s on the orb stays on it.
struct FootGlass: ViewModifier {
  enum Kind { case menu, line, none }
  let kind: Kind
  let live: Bool
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.colorScheme) private var scheme

  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: Room.menu / 2, style: .continuous) }
  private var isThere: Double { kind == .none ? 0 : 1 }
  private var isLine: Double { kind == .line ? 1 : 0 }
  private var isMenu: Double { kind == .menu ? 1 : 0 }

  /// White over the glass, and the light along its top. The sums say how much there has to be (FootLine).
  private var light: some View {
    shape
      .fill(LinearGradient(colors: [Color.white.opacity(FootLine.light.top), Color.white.opacity(FootLine.light.foot)], startPoint: .top, endPoint: .bottom))
      .overlay { shape.strokeBorder(LinearGradient(colors: [Color.white.opacity(FootLine.edge.top), Color.white.opacity(FootLine.edge.foot)], startPoint: .top, endPoint: .bottom), lineWidth: 1) }
      .opacity(isLine)
      .allowsHitTesting(false)
  }
  @available(iOS 26, *) private var glass: Glass {
    switch kind {
    case .menu: .regular.tint(GlassBack.tint(scheme)).interactive(live)
    // (what gives and shines under the finger isn’t for somewhere they write)
    case .line: .regular
    case .none: .identity
    }
  }

  func body(content: Content) -> some View {
    if solid || contrast == .increased {
      content
        .background { shape.fill(Look.surface).opacity(isThere) }
        .overlay { shape.strokeBorder(Look.line, lineWidth: 1).opacity(isThere).allowsHitTesting(false) }
        .contentShape(shape)
    } else if #available(iOS 26, *) {
      content
        .background { light }
        .glassEffect(glass, in: shape)
        .contentShape(shape)
    } else {
      content
        .background { light }
        .background { shape.fill(GlassBack.tint(scheme)).opacity(isMenu) }
        .background { shape.fill(.ultraThinMaterial).opacity(isThere) }
        .overlay { shape.strokeBorder(GlassBack.edge, lineWidth: 0.8).opacity(isMenu).allowsHitTesting(false) }
        .contentShape(shape)
    }
  }
}

private struct CardBack: ViewModifier {
  let corner: CGFloat
  @Environment(\.paperLook) private var look
  @Environment(\.colorScheme) private var scheme
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.overSky) private var overSky

  /// On a page it’s Apple’s own card. Over the lake it’s deep enough for the smallest words to be read over snow and dark water alike.
  private var back: Color {
    if look != .full { return Room.paper }
    if solid || contrast == .increased { return Look.surface }
    if overSky { return SkyInk.card }
    return scheme == .dark ? Color(red: 0.094, green: 0.078, blue: 0.165).opacity(0.62) : Color.white.opacity(0.76)
  }

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: corner, style: .continuous)
    content
      .environment(\.onCard, true)
      .background(back, in: shape)
      .overlay { if contrast == .increased { shape.strokeBorder(Look.line, lineWidth: 1) } }
  }
}

private struct Grows: ViewModifier {
  let href: String?
  let corner: CGFloat
  @State private var place = Place()
  @Environment(\.pageShows) private var shows

  /// (not watched: it changes at every step of a scroll, and nothing’s drawn by it)
  private final class Place { var rect: CGRect = .zero }

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { now in
        place.rect = now
        if let href, shows { Stage.shared.spots[href] = Touched(rect: now, corner: Double(corner)) }
      }
      .simultaneousGesture(TapGesture().onEnded { Stage.shared.touched(place.rect, corner: Double(corner)) })
  }
}

extension Stage {
  /// (its picture is taken as it’s pressed, as it’s drawn just then)
  func touched(_ rect: CGRect, corner: Double) {
    guard let window = Screen.window, rect.width > 1, rect.height > 1, window.bounds.intersects(rect) else { return }
    let seen = window.bounds.intersection(rect)
    from = Touched(rect: seen, corner: corner, picture: window.resizableSnapshotView(from: seen, afterScreenUpdates: false, withCapInsets: .zero))
  }
}

/// Gives a little under the finger.
struct Pressing: ButtonStyle {
  var small: CGFloat = 0.96
  @Environment(\.accessibilityReduceMotion) private var still

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .scaleEffect(configuration.isPressed && !still ? small : 1)
      .opacity(configuration.isPressed ? 0.8 : 1)
      .animation(.spring(response: 0.35, dampingFraction: 0.55), value: configuration.isPressed)
  }
}
