import SwiftUI

/// What’s behind every page: the one lake, which stays as pages change, or a plain sky where the weather isn’t known. On a list it’s sharp
/// at the top and runs into frost below, for words to be read on; over the whole lake the frost only comes up as they scroll.
struct Backdrop: View {
  let scene: Scene?
  let look: Paper.Look
  let rests: Bool
  @EnvironmentObject private var stage: Stage
  @State private var last: Scene?
  /// Under frost from top to bottom it needn’t move, so it’s drawn once and left.
  @State private var isSettled = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let known = scene != nil || look != .full
    ZStack(alignment: .top) {
      PlainSky()
      if let shown = scene ?? last {
        ValleyView(scene: shown, hour: scene == nil ? nil : stage.hour, day: scene == nil ? nil : stage.day)
          .environment(\.valleyRests, rests || isSettled || !known)
          .opacity(known ? 1 : 0)
      }
      Dusk(look: look)
      Frost(look: look, veil: stage.veil)
    }
    .ignoresSafeArea()
    .animation(still ? nil : .easeInOut(duration: 0.4), value: look)
    .animation(still ? nil : .easeInOut(duration: 0.5), value: known)
    .onChange(of: scene, initial: true) { _, now in if let now { last = now } }
    .task(id: Rest(plain: look == .plain, scene: scene ?? last)) {
      isSettled = false
      guard look == .plain else { return }
      try? await Task.sleep(nanoseconds: 1_600_000_000)
      if !Task.isCancelled { isSettled = true }
    }
    .accessibilityHidden(true)
    .allowsHitTesting(false)
  }

  private struct Rest: Equatable {
    let plain: Bool
    let scene: Scene?
  }
}

/// A little of the evening over the top of the lake, so that a white title and the clock are read over bright cloud and snow.
private struct Dusk: View {
  let look: Paper.Look
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let night = Color(red: 0.05, green: 0.055, blue: 0.13)
    let more: Double = (contrast == .increased ? 0.25 : 0) + (look != .full && scheme == .dark ? 0.1 : 0)
    LinearGradient(
      stops: [
        .init(color: night.opacity(0.36 + more), location: 0), .init(color: night.opacity(0.22 + more), location: 0.16), .init(color: night.opacity(more), location: 0.34),
        .init(color: night.opacity(more), location: 1),
      ], startPoint: .top, endPoint: .bottom)
  }
}

/// Frost over the lake: a real blur of it, a little dark or a little light.
private struct Frost: View {
  let look: Paper.Look
  /// How far they’ve scrolled, 0 to 1.
  let veil: Double
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.accessibilityReduceMotion) private var still

  private var tint: LinearGradient {
    scheme == .dark
      ? LinearGradient(colors: [Color(red: 0.06, green: 0.06, blue: 0.14).opacity(0.3), Color(red: 0.035, green: 0.035, blue: 0.08).opacity(0.72)], startPoint: .top, endPoint: .bottom)
      : LinearGradient(colors: [Color.white.opacity(0.3), Color(red: 0.95, green: 0.95, blue: 0.97).opacity(0.72)], startPoint: .top, endPoint: .bottom)
  }
  /// Where it begins and where it’s whole, down the screen.
  private var from: Double { look == .full ? 0 : look == .plain ? 0 : 0.14 * (1 - veil) }
  private var to: Double { look == .full ? 0.001 : look == .plain ? 0.2 * (1 - veil) + 0.001 : 0.4 * (1 - veil) + 0.001 }
  private var much: Double { look == .full ? veil * 0.9 : 1 }

  var body: some View {
    ZStack {
      if solid || contrast == .increased { Look.ground } else {
        Rectangle().fill(.ultraThinMaterial)
        tint
      }
    }
    .mask { LinearGradient(stops: [.init(color: .black.opacity(look == .full ? 1 : veil), location: from), .init(color: .black, location: max(from + 0.0005, to))], startPoint: .top, endPoint: .bottom) }
    .opacity(much)
    .animation(still ? nil : .easeOut(duration: 0.22), value: veil)
  }
}

/// Where a page runs under the clock and the corner’s buttons, or under the menu: what’s there softens away, as in Apple’s own.
struct SoftEdge: View {
  let edge: VerticalEdge
  let height: CGFloat
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    let isTop = edge == .top
    ZStack {
      if solid || contrast == .increased { Look.ground } else {
        Rectangle().fill(.ultraThinMaterial)
        (scheme == .dark ? Color(red: 0.05, green: 0.05, blue: 0.11) : Color.white).opacity(0.34)
      }
    }
    .mask {
      LinearGradient(
        stops: [.init(color: .black, location: 0), .init(color: .black.opacity(0.86), location: 0.42), .init(color: .clear, location: 1)],
        startPoint: isTop ? .top : .bottom, endPoint: isTop ? .bottom : .top)
    }
    .frame(height: height)
    .padding(.horizontal, -200)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// A sky with no weather in it: while InFlite opens, and where the weather isn’t known.
struct PlainSky: View {
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    LinearGradient(
      colors: scheme == .dark
        ? [Glow.hex(0x141a3c), Glow.hex(0x4a3d6e), Glow.hex(0xa86a76), Glow.hex(0x2a2446)]
        : [Glow.hex(0x4b84bd), Glow.hex(0x8db7dc), Glow.hex(0xd5e4ee), Glow.hex(0x6d9bbd)],
      startPoint: .top, endPoint: .bottom)
  }
}
