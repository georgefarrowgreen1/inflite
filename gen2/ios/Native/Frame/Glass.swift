import SwiftUI

extension View {
  /// Liquid Glass, for what floats: clear, with the lake seen through it. A material before iOS 26, or solid for someone who asked for
  /// less transparency or more contrast. `live`: it’s pressed, so it gives and shines under the finger.
  func glass(_ corner: CGFloat = 26, live: Bool = false) -> some View { modifier(GlassBack(corner: corner, live: live)) }
  /// What a list sits on: calm and flat, never glass.
  func card(_ corner: CGFloat = 26) -> some View { modifier(CardBack(corner: corner)) }
  /// Pressed to open a page: the page grows out of where this is.
  func grows() -> some View { modifier(Grows()) }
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
  private var tint: Color { scheme == .dark ? Color(red: 0.08, green: 0.085, blue: 0.17).opacity(0.2) : Color.white.opacity(0.3) }
  private var edge: LinearGradient {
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

private struct CardBack: ViewModifier {
  let corner: CGFloat
  @Environment(\.paperLook) private var look
  @Environment(\.colorScheme) private var scheme
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.isInSheet) private var isInSheet

  /// Over the lake itself it’s deeper than over frost, so that the smallest words are read over snow and dark water alike.
  private var back: Color {
    // (a sheet’s white itself, so what’s on it is a little darker)
    if isInSheet && scheme != .dark { return Color(red: 0.063, green: 0.075, blue: 0.11).opacity(0.055) }
    if solid || contrast == .increased { return Look.surface }
    if scheme == .dark { return look == .full ? Color(red: 0.094, green: 0.078, blue: 0.165).opacity(0.62) : Color.white.opacity(0.085) }
    return Color.white.opacity(look == .full ? 0.76 : 0.66)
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
  @State private var place: CGRect = .zero

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { place = $0 }
      .simultaneousGesture(TapGesture().onEnded { Stage.shared.from = place })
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
