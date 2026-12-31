import SwiftUI

/// The orb: it always means Ask, and never appears for any other reason. It’s the web’s own (packages/ui/src/orb-live.ts), drawn by the phone:
/// at rest until it’s awake, and quicker while it’s busy.
struct AskOrb: View {
  let size: CGFloat
  var awake = true
  var busy = false
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows

  private var moves: Bool { awake && shows && !still && !ProcessInfo.processInfo.isLowPowerModeEnabled }

  var body: some View {
    ZStack {
      if moves { Awake(size: size, pace: busy ? 3 : 1).transition(.opacity) } else { Drawn(size: size, t: 0).transition(.opacity) }
    }
    .frame(width: size, height: size)
    .animation(.easeOut(duration: 0.4), value: moves)
    .accessibilityHidden(true)
  }

  private struct Awake: View {
    let size: CGFloat
    let pace: Double
    @State private var since = Date()
    /// How far it had got when it last changed its pace, so that it goes on from there.
    @State private var had: Double = 0
    @Environment(\.scenePhase) private var phase

    var body: some View {
      // (it’s slow, so the screen needn’t be at its fastest for it, with all the glass over the lake to be put together each time)
      TimelineView(.animation(minimumInterval: pace > 1 ? 1.0 / 60 : 1.0 / 30, paused: phase == .background)) { now in Drawn(size: size, t: had + max(0, now.date.timeIntervalSince(since)) * pace) }
        // (it wakes afresh when they come back, so that its time never grows too long to count finely)
        .onChange(of: phase) { was, _ in
          guard was == .background else { return }
          since = Date()
          had = 0
        }
        .onChange(of: pace) { was, _ in
          let now = Date()
          had += max(0, now.timeIntervalSince(since)) * was
          since = now
        }
    }
  }

  private struct Drawn: View {
    let size: CGFloat
    let t: Double
    @Environment(\.displayScale) private var scale

    /// Room round it to swell into.
    private var room: CGFloat { size * 1.3 }

    var body: some View {
      Rectangle()
        .frame(width: room, height: room)
        .colorEffect(ShaderLibrary.askOrb(.float(room), .float(scale), .float(t), .floatArray(Look.orb)))
        .allowsHitTesting(false)
    }
  }
}
