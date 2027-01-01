import SwiftUI

extension View {
  /// Liquid Glass, for what floats: clear, with the lake seen through it. A material before iOS 26, or solid for someone who asked for
  /// less transparency or more contrast. `live`: it’s pressed, so it gives and shines under the finger.
  func glass(_ corner: CGFloat = 26, live: Bool = false) -> some View { modifier(GlassBack(corner: corner, live: live)) }
  /// The one thing that’s held or slid over a picture, on Fitness’s seven: it goes under the lines and bars themselves, since Apple’s glass smears whatever it’s
  /// laid on. It sees for itself when it can be real glass.
  /// Never on a card, nor on other glass.
  func lens(_ corner: CGFloat, held: Bool = false) -> some View { modifier(LensBack(corner: corner, held: held)) }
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

/// The light on the edge of a piece of glass.
@MainActor private let glassEdge = LinearGradient(colors: [.white.opacity(0.75), .white.opacity(0.18), .white.opacity(0.45)], startPoint: .topLeading, endPoint: .bottomTrailing)

private struct GlassBack: ViewModifier {
  let corner: CGFloat
  let live: Bool
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.colorScheme) private var scheme

  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: corner, style: .continuous) }
  /// Only a breath of the evening, or of the day: what’s behind is always seen through it.
  private var tint: Color { scheme == .dark ? Color(red: 0.08, green: 0.085, blue: 0.17).opacity(0.2) : Color.white.opacity(0.3) }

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
        .overlay { shape.strokeBorder(glassEdge, lineWidth: 0.8) }
        .contentShape(shape)
    }
  }
}

/// Glass can’t see other glass, and a picture scrolls under the bar and over the menu. So it’s real only while its page is open and still, and all of it is clear of those two;
/// or while a finger’s on it. At any other time it’s the plain fill and edge that an iPhone before iOS 26 has, which are always there under it, and only the glass comes and goes.
private struct LensBack: ViewModifier {
  let corner: CGFloat
  let held: Bool
  /// (one word of where it is, and never where: nothing’s drawn again for a scroll)
  @State private var isClear = false
  @Environment(FitsHand.self) private var hand: FitsHand?
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.colorScheme) private var scheme

  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: corner, style: .continuous) }
  private var isReal: Bool { held || shows && isClear && hand?.isStill != false }

  func body(content: Content) -> some View {
    if solid || contrast == .increased {
      content
        .overlay { shape.strokeBorder(Ink.main, lineWidth: 2) }
        .contentShape(shape)
    } else {
      let bar: Double = hand?.barFoot ?? 0, menu: Double = hand?.menuTop ?? .infinity
      plain(content)
        .modifier(LensGlass(shape: shape, isReal: isReal, held: held))
        .onGeometryChange(for: Bool.self) { room in
          let place = room.frame(in: .global)
          return FitsSums.isClear(top: Double(place.minY), foot: Double(place.maxY), bar: bar, menu: menu)
        } action: { isClear = $0 }
        .contentShape(shape)
    }
  }

  /// No material: that would blur the very figure they’re reading.
  private func plain(_ content: Content) -> some View {
    let isDark = scheme == .dark
    return content
      .background(LinearGradient(colors: isDark ? [.white.opacity(0.1), .white.opacity(0.1)] : [.white.opacity(0.58), .white.opacity(0.36), .white.opacity(0.5)], startPoint: .top, endPoint: .bottom), in: shape)
      .overlay { shape.strokeBorder(glassEdge, lineWidth: 1.2) }
      // (white on white has no edge without one)
      .overlay { shape.stroke(isDark ? Color.black.opacity(0.4) : Color(red: 0.2, green: 0.2, blue: 0.31).opacity(0.17), lineWidth: 0.6) }
  }
}

private struct LensGlass: ViewModifier {
  let shape: RoundedRectangle
  let isReal: Bool
  let held: Bool
  @Environment(\.colorScheme) private var scheme

  func body(content: Content) -> some View {
    if #available(iOS 26, *) {
      // (in light even Apple’s clear glass is all but white, and hides the shade it’s laid on. So there it’s the fill and the edge alone, which show what’s under them)
      let glass: Glass = isReal && scheme == .dark ? Glass.clear.interactive(held) : Glass.identity
      content
        .glassEffect(glass, in: shape)
        // (they change places at once)
        .animation(nil, value: isReal)
    } else { content }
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
