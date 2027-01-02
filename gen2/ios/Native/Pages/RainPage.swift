import SwiftUI

/// The rain map: the whole screen’s the map, and the next few hours are slid along its foot. Where the page is read off the web’s own, it’s laid out as any other is.
struct RainPage: View {
  private let paper: Paper
  private let rain: RainBit?
  private let rest: [Part]

  init(_ paper: Paper) {
    self.paper = paper
    var rain: RainBit?, rest: [Part] = []
    for part in paper.parts { if case .late(.rain(let p)) = part.what, rain == nil { rain = p } else { rest.append(part) } }
    self.rain = rain
    self.rest = rest
  }

  var body: some View {
    // (it’s dark whatever the hour, so that the rain’s what’s seen)
    if let rain { RainWhole(title: paper.title, says: paper.says, rain: rain, rest: rest, hasMore: paper.hasMore).environment(\.colorScheme, .dark) } else { PaperPage(paper) }
  }
}

private struct RainWhole: View {
  let title: String
  let says: String?
  let rain: RainBit
  let rest: [Part]
  let hasMore: Bool
  @State private var clock = RainClock()
  @State private var eye = RainEye()
  @State private var foot: CGFloat = 290
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows

  var body: some View {
    GeometryReader { room in
      let edges = room.safeAreaInsets
      ZStack(alignment: .bottom) {
        RainGround(rain: rain, clock: clock, eye: eye, top: edges.top, foot: foot + edges.bottom).ignoresSafeArea()
        RainFoot(title: title, says: says, rain: rain, rest: rest, hasMore: hasMore, clock: clock, eye: eye)
          .frame(maxWidth: Room.widest)
          .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { foot = min($0, room.size.height * 0.62) }
          .background(alignment: .bottom) { RainShade(under: edges.bottom) }
      }
      .frame(width: room.size.width, height: room.size.height, alignment: .bottom)
    }
    .foregroundStyle(Ink.main)
    .onChange(of: shows, initial: true) { _, now in if now { settles() } else { clock.stop() } }
    .onChange(of: rain.steps.count, initial: true) { _, now in clock.many = now }
    .onDisappear { clock.stop() }
  }

  /// (the map’s moved with one finger, so the page isn’t pulled away by it; the clock and the corner’s buttons are white over it)
  private func settles() {
    stage.isAtTop = false
    stage.hero = true
    stage.tucked = true
  }
}

/// Dark enough under the words to read them over any rain.
private struct RainShade: View {
  let under: CGFloat
  var body: some View {
    LinearGradient(stops: [.init(color: RainInk.night.opacity(0), location: 0), .init(color: RainInk.night.opacity(0.78), location: 0.3), .init(color: RainInk.night.opacity(0.96), location: 1)], startPoint: .top, endPoint: .bottom)
      .padding(.top, -70)
      .padding(.bottom, -under)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

private struct RainFoot: View {
  let title: String
  let says: String?
  let rain: RainBit
  let rest: [Part]
  let hasMore: Bool
  let clock: RainClock
  let eye: RainEye
  @Environment(Native.self) private var native

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .bottom) {
        if let warn = rain.warn { RainWarn(warn: warn) }
        Spacer(minLength: 0)
        if eye.isAway { RainBack(place: rain.place) { eye.back() } }
      }
      PartsLaid(parts: rest)
      if hasMore { NewerLine() }
      RainWords(title: title, says: says, steps: rain.steps, clock: clock)
      if rain.steps.count > 1 {
        RainBars(steps: rain.steps, clock: clock)
        RainPlay(clock: clock, waits: rain.wait == true).frame(maxWidth: .infinity)
      }
      if let note = rain.note {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
          Text(note).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
          if let again = rain.again {
            Button { native.press(again) } label: {
              Text(again.label).font(.footnote.weight(.semibold)).foregroundStyle(Glow.accent).frame(minHeight: 44).contentShape(Rectangle())
            }
          }
        }
        .frame(maxWidth: .infinity)
      }
    }
    .padding(.horizontal, Room.side)
    .padding(.bottom, 10)
    .dynamicTypeSize(...DynamicTypeSize.accessibility2)
  }
}

/// When it’s here; or, while the time’s slid or plays, how it is then.
private struct RainWords: View {
  let title: String
  let says: String?
  let steps: [RainBit.Step]
  let clock: RainClock
  @Environment(\.accessibilityReduceMotion) private var still

  private var then: RainBit.Step? { clock.isNow || !steps.indices.contains(clock.near) ? nil : steps[clock.near] }

  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(then?.time ?? title)
        .font(.system(.largeTitle, weight: .bold))
        .monospacedDigit()
        .contentTransition(still ? .opacity : .numericText())
        .accessibilityAddTraits(.isHeader)
      Text(then?.says ?? says ?? " ")
        .font(.body)
        .foregroundStyle(Ink.soft)
        .contentTransition(.opacity)
    }
    .fixedSize(horizontal: false, vertical: true)
    .animation(.easeOut(duration: 0.16), value: clock.near)
    .animation(.easeOut(duration: 0.22), value: clock.isNow)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct RainPlay: View {
  let clock: RainClock
  let waits: Bool

  var body: some View {
    Button { clock.isPlaying ? clock.stop() : clock.play() } label: {
      ZStack {
        Circle().fill(Glow.go)
        if waits { ProgressView().tint(Glow.onAccent) } else {
          Image(systemName: clock.isPlaying ? "pause.fill" : "play.fill").font(.system(size: 23, weight: .semibold)).foregroundStyle(Glow.onAccent).contentTransition(.symbolEffect(.replace)).offset(x: clock.isPlaying ? 0 : 2)
        }
      }
      .frame(width: 60, height: 60)
    }
    .buttonStyle(Pressing())
    .disabled(waits)
    .sensoryFeedback(.impact(weight: .light), trigger: clock.isPlaying)
    .accessibilityLabel(waits ? "Getting the rain" : clock.isPlaying ? "Pause" : "Play the next few hours")
  }
}

private struct RainWarn: View {
  let warn: RainBit.Warn
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.press(warn.id) } label: {
      HStack(spacing: 8) {
        Image(systemName: "exclamationmark.triangle.fill").font(.footnote).foregroundStyle(RainInk.of(warn.level)).accessibilityHidden(true)
        Text(warn.label).font(.subheadline.weight(.semibold)).multilineTextAlignment(.leading)
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 8)
      .frame(minHeight: 44)
      .glass(22, live: true)
    }
    .buttonStyle(Pressing())
  }
}

private struct RainBack: View {
  let place: String
  let does: () -> Void

  var body: some View {
    Button(action: does) { Image(systemName: "location.fill").font(.system(size: 18, weight: .medium)).frame(width: 46, height: 46).glass(23, live: true) }
      .buttonStyle(Pressing())
      .accessibilityLabel("Back to \(place)")
      .transition(.opacity)
  }
}
