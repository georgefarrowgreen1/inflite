import SwiftUI

/// What’s behind every page: the one valley, which stays as pages change, or a plain sky where the weather isn’t known.
struct Backdrop: View {
  let scene: Scene?
  let look: Paper.Look
  let rests: Bool
  @EnvironmentObject private var stage: Stage
  @State private var last: Scene?
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.colorSchemeContrast) private var contrast

  /// As much of it as a strip ever shows, and a little more for when the sheet’s pulled down.
  static let strip: CGFloat = 400

  private static let night = Color(red: 0.043, green: 0.063, blue: 0.149)

  var body: some View {
    let isPlain = look == .plain
    ZStack(alignment: .top) {
      Look.ground
      PlainSky().opacity(isPlain ? 0 : 1)
      if let shown = scene ?? last {
        ValleyView(scene: shown, hour: stage.hour, day: stage.day, height: look == .strip ? Self.strip : nil)
          .frame(height: look == .strip ? Self.strip : nil)
          .environment(\.valleyRests, rests || isPlain || scene == nil)
          .opacity(isPlain || scene == nil ? 0 : 1)
      }
      scrim.opacity(isPlain ? 0 : 1)
    }
    .ignoresSafeArea()
    .animation(still ? nil : .easeInOut(duration: 0.4), value: look)
    .animation(still ? nil : .easeInOut(duration: 0.5), value: scene == nil)
    .onChange(of: scene, initial: true) { _, now in if let now { last = now } }
    .accessibilityHidden(true)
    .allowsHitTesting(false)
  }

  /// So that white words are read over snow and bright cloud, and more so once they’re scrolled up over it.
  private var scrim: some View {
    let more: Double = contrast == .increased ? 0.25 : 0
    return ZStack(alignment: .top) {
      if look == .strip {
        LinearGradient(colors: [Self.night.opacity(0.5 + more), Self.night.opacity(0.42 + more)], startPoint: .top, endPoint: .bottom)
          .frame(height: Self.strip)
      } else {
        LinearGradient(
          stops: [
            .init(color: Self.night.opacity(0.42 + more), location: 0),
            .init(color: Self.night.opacity(0.32 + more), location: 0.22),
            .init(color: Self.night.opacity(0.06 + more), location: 0.36),
            .init(color: Self.night.opacity(more), location: 0.48),
            .init(color: Self.night.opacity(0.55 + more), location: 1),
          ], startPoint: .top, endPoint: .bottom)
        Self.night.opacity(stage.veil * 0.5)
          .animation(still ? nil : .easeOut(duration: 0.2), value: stage.veil)
      }
    }
  }
}

/// A sky with no weather in it: while InFlite opens, and where the weather isn’t known.
struct PlainSky: View {
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    LinearGradient(
      colors: scheme == .dark
        ? [Color(red: 0.05, green: 0.07, blue: 0.17), Color(red: 0.13, green: 0.17, blue: 0.33)]
        : [Color(red: 0.24, green: 0.42, blue: 0.64), Color(red: 0.55, green: 0.68, blue: 0.8)],
      startPoint: .top, endPoint: .bottom)
  }
}
