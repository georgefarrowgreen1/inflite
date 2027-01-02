import SwiftUI

/// What’s behind a page that’s over the lake: the lake, live, or a plain sky where the weather isn’t known. The frost comes up over it as they
/// scroll. Any other page is on plain ground.
struct Backdrop: View {
  let scene: Scene?
  let look: Paper.Look
  let rests: Bool
  /// The page’s words are straight on it, with no cards: a day’s weather.
  var isRead = false
  @Environment(Stage.self) private var stage
  @State private var last: Scene?
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack(alignment: .top) {
      if look == .full {
        PlainSky()
        if let shown = scene ?? last {
          ValleyView(scene: shown, hour: scene == nil ? nil : stage.hour, day: scene == nil ? nil : stage.day, moon: isRead ? SceneSums.quietMoon : 1)
            .environment(\.valleyRests, rests || scene == nil)
            .opacity(scene == nil ? 0 : 1)
        }
        Dusk(look: look)
        FrostOver(look: look)
        if isRead, let shown = scene ?? last { Shaded(shade: SceneSums.shade(shown, hour: stage.hour)).transition(.opacity) }
      } else { Room.ground }
    }
    .ignoresSafeArea()
    .animation(still ? nil : .easeInOut(duration: 0.5), value: scene == nil)
    .animation(still ? nil : .easeInOut(duration: 0.5), value: isRead)
    .onChange(of: scene, initial: true) { _, now in if let now { last = now } }
    .accessibilityHidden(true)
    .allowsHitTesting(false)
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

/// As much of the evening over all of the lake as white words need to be read anywhere on it, and no more: it goes with the hour that’s looked at, as the light there does.
private struct Shaded: View {
  let shade: SceneSums.Shade
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    // (two, so that how much there is of each can move)
    ZStack {
      Self.fade(SceneSums.Shade.skyStops).opacity(shade.sky)
      Self.fade(SceneSums.Shade.lowStops).opacity(shade.low)
    }
    .animation(still ? nil : .easeInOut(duration: 0.35), value: shade)
  }
  private static func fade(_ stops: [(at: Double, much: Double)]) -> LinearGradient {
    let night = Color(red: SceneSums.dusk.x, green: SceneSums.dusk.y, blue: SceneSums.dusk.z)
    return LinearGradient(stops: stops.map { Gradient.Stop(color: night.opacity($0.much), location: CGFloat($0.at)) }, startPoint: .top, endPoint: .bottom)
  }
}

/// (by itself, so that scrolling draws only this again)
private struct FrostOver: View {
  let look: Paper.Look
  @Environment(Stage.self) private var stage

  var body: some View {
    Frost(look: look, veil: stage.veil)
      .onChange(of: stage.veil > 0.97, initial: true) { _, now in ValleyStage.shared.isFrosted = now }
      .onDisappear { ValleyStage.shared.isFrosted = false }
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
  @Environment(\.overSky) private var overSky

  private var tint: LinearGradient {
    if overSky { return LinearGradient(colors: [SkyInk.night.opacity(0.16), SkyInk.night.opacity(0.4)], startPoint: .top, endPoint: .bottom) }
    return scheme == .dark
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
  @Environment(\.paperLook) private var look
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.overSky) private var overSky

  var body: some View {
    let isTop = edge == .top
    ZStack {
      if solid || contrast == .increased { Look.ground } else {
        Rectangle().fill(.ultraThinMaterial)
        if overSky { SkyInk.night.opacity(isTop ? 0.72 : 0.4) } else if look == .full { (scheme == .dark ? Color(red: 0.05, green: 0.05, blue: 0.11) : Color.white).opacity(0.34) } else { Room.ground.opacity(isTop ? 0.86 : 0.72) }
      }
    }
    .mask {
      LinearGradient(
        stops: [.init(color: .black, location: 0), .init(color: .black.opacity(isTop ? 0.97 : 0.86), location: isTop ? 0.7 : 0.42), .init(color: .clear, location: 1)],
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
