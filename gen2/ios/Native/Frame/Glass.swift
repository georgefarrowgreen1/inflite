import SwiftUI

extension View {
  /// Liquid Glass, or a material before iOS 26, or solid for someone who asked for less transparency or more contrast.
  func glass(_ corner: CGFloat = 26) -> some View { modifier(GlassBack(corner: corner)) }
  /// What a part sits on: glass over the valley, a plain card on a sheet.
  func card(_ corner: CGFloat = 26) -> some View { modifier(CardBack(corner: corner)) }
}

private struct GlassBack: ViewModifier {
  let corner: CGFloat
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.colorScheme) private var scheme

  private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: corner, style: .continuous) }
  /// Enough of the night, or of the day, for words to be read over snow and over dark water alike.
  private var tint: Color { scheme == .dark ? Color(red: 0.063, green: 0.078, blue: 0.173).opacity(0.64) : Color.white.opacity(0.55) }

  func body(content: Content) -> some View {
    if solid || contrast == .increased {
      content
        .background(Look.surface, in: shape)
        .overlay { shape.strokeBorder(Look.line, lineWidth: 1) }
        .contentShape(shape)
    } else if #available(iOS 26, *) {
      content
        .glassEffect(.regular.tint(tint), in: shape)
        .contentShape(shape)
    } else {
      content
        .background(tint, in: shape)
        .background(.ultraThinMaterial, in: shape)
        .overlay { shape.strokeBorder(Color.white.opacity(scheme == .dark ? 0.24 : 0.5), lineWidth: 0.5) }
        .contentShape(shape)
    }
  }
}

private struct CardBack: ViewModifier {
  let corner: CGFloat
  @Environment(\.paperLook) private var look

  func body(content: Content) -> some View {
    if look == .full {
      content.environment(\.onCard, true).glass(corner)
    } else {
      content
        .environment(\.onCard, true)
        .background(Look.surface, in: RoundedRectangle(cornerRadius: corner, style: .continuous))
    }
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
      .animation(Animation.small, value: configuration.isPressed)
  }
}
