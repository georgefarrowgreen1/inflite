import SwiftUI

/// How large things are at the foot, by how wide the phone is.
@MainActor enum MindFootRoom {
  static var wide: CGFloat { Screen.window?.bounds.width ?? 390 }
}

/// The one row over the line: gold, or one or two quiet things, or what it’s doing. As wide as it’s given.
struct MindSlotView: View {
  let slot: MindFootNow.Slot
  /// How tall the screen is, which says how tall this is.
  let tall: CGFloat
  @ScaledMetric(relativeTo: .body) private var text: CGFloat = 100
  @Environment(\.accessibilityReduceMotion) private var still

  private var much: Double { Double(text) / 100 }
  /// It comes up into its place a little, and goes the same way.
  private var way: AnyTransition { still ? .opacity : .opacity.combined(with: .offset(y: 6)) }

  var body: some View {
    let high = CGFloat(FootLine.slot(tall: Double(tall), text: much))
    ZStack {
      switch slot {
      case .nothing: EmptyView()
      case .gold(let id, let label, let going): MindGold(id: id, label: label, going: going, high: high, much: much).transition(way)
      case .quiet(let acts): MindQuiets(acts: acts, high: high, much: much).id(acts.map(\.id).joined(separator: " ")).transition(way)
      case .doing(let words, let stop, let till): MindUnderWay(words: words, stop: stop, till: till, much: much).transition(way)
      case .done: MindQuiet(label: "Done", high: high, much: much) { MindTalk.shared.note = nil }.transition(way)
      }
    }
    .frame(maxWidth: .infinity)
    .frame(height: high)
    .animation(.easeInOut(duration: still ? 0.15 : 0.25), value: slot)
  }
}

/// When a finger came down on something here. (Kept, and not watched)
@MainActor private final class MindDown {
  var at: Date?
  /// (pressed by something that has no finger, it’s now)
  var began: Date { at ?? Date() }
}

/// Gives a little under the finger, and remembers when the finger came: what it says may have changed since.
private struct MindPressing: ButtonStyle {
  let down: MindDown
  var small: CGFloat = 0.97
  @Environment(\.accessibilityReduceMotion) private var still

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .scaleEffect(configuration.isPressed && !still ? small : 1)
      .opacity(configuration.isPressed ? 0.8 : 1)
      .animation(.spring(response: 0.35, dampingFraction: 0.55), value: configuration.isPressed)
      .onChange(of: configuration.isPressed) { _, now in
        if now { down.at = Date() } else {
          // (once what it does has been told of)
          Task { @MainActor in down.at = nil }
        }
      }
  }
}

/// The one gold button. Nothing’s changed or sent until it’s pressed, and it says what it does. It can’t be pressed for a moment after its words change, and looks no different for that.
private struct MindGold: View {
  let id: String
  let label: String
  let going: Bool
  let high: CGFloat
  let much: Double
  @Environment(Native.self) private var native
  @State private var pressed = 0
  @State private var down = MindDown()
  @State private var rest = MindRest(changed: Date())

  var body: some View {
    Button(action: press) {
      HStack(spacing: 10) {
        if going { ProgressView().controlSize(.small).tint(Glow.onAccent).transition(.opacity) }
        Text(label)
          .font(.system(size: CGFloat(FootLine.gold(wide: Double(MindFootRoom.wide), text: much)), weight: .semibold))
          .tracking(-0.3)
          .lineLimit(FootLine.isTwo(text: much) ? 2 : 1)
          .minimumScaleFactor(0.65)
          .multilineTextAlignment(.center)
          .contentTransition(.opacity)
          .opacity(going ? 0.7 : 1)
      }
      .foregroundStyle(Glow.onAccent)
      .padding(.horizontal, 18)
      .frame(maxWidth: .infinity)
      .frame(height: high)
      .background { Capsule().fill(Glow.go).shadow(color: MindInks.sun.opacity(0.22), radius: 13, y: 8) }
      .contentShape(Capsule())
    }
    .buttonStyle(MindPressing(down: down))
    .disabled(going)
    // (only its own words are read: the sign going round would put some of iOS’s before them)
    .accessibilityLabel(label)
    .onChange(of: [id, label], initial: true) { _, _ in rest = MindRest(changed: Date()) }
    .sensoryFeedback(.impact(weight: .medium), trigger: pressed)
    .accessibilityShowsLargeContentViewer { Label(label, systemImage: "checkmark") }
  }

  private func press() {
    guard !going, rest.may(began: down.began, rests: true) else { return }
    // (nor twice in a row, before the page has said that it’s being done)
    rest = MindRest(changed: Date())
    pressed += 1
    native.press(id)
  }
}

/// One or two things they might do or say, the same width as each other. They’re fainter than the line, so that’s seen first.
private struct MindQuiets: View {
  let acts: [Act]
  let high: CGFloat
  let much: Double

  var body: some View {
    HStack(spacing: 10) {
      ForEach(acts.prefix(2)) { act in MindQuietAct(act: act, high: high, much: much) }
    }
  }
}

private struct MindQuietAct: View {
  let act: Act
  let high: CGFloat
  let much: Double
  @State private var asks = false
  @Environment(Native.self) private var native

  var body: some View {
    MindQuiet(label: act.label, high: high, much: much) { if act.sure != nil { asks = true } else { native.press(act) } }
      .disabled(act.off == true)
      .opacity(act.off == true ? 0.5 : 1)
      .modifier(Asking(act: act, asks: $asks))
  }
}

private struct MindQuiet: View {
  let label: String
  let high: CGFloat
  let much: Double
  let does: () -> Void
  @State private var down = MindDown()
  @State private var rest = MindRest(changed: Date())
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.accessibilityReduceTransparency) private var solid

  private var isPlain: Bool { solid || contrast == .increased }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: high / 2, style: .continuous)
    Button {
      // (gold may have been where this is a moment ago)
      if rest.may(began: down.began, rests: true) { does() }
    } label: {
      Text(label)
        .font(.system(size: CGFloat(FootLine.quiet(wide: Double(MindFootRoom.wide), text: much)), weight: .semibold))
        .tracking(-0.2)
        // (two side by side on a narrow phone may be too long for one line each, and what a button says is never cut)
        .lineLimit(2)
        .minimumScaleFactor(0.8)
        .multilineTextAlignment(.center)
        .foregroundStyle(Color.white)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity)
        .frame(height: high)
        .background { shape.fill(isPlain ? AnyShapeStyle(Look.surface) : AnyShapeStyle(Color.white.opacity(FootLine.quietLight))) }
        .overlay { if isPlain { shape.strokeBorder(Look.line, lineWidth: 1) } }
        .contentShape(shape)
    }
    .buttonStyle(MindPressing(down: down))
    .onChange(of: label, initial: true) { _, _ in rest = MindRest(changed: Date()) }
    .accessibilityShowsLargeContentViewer { Text(label) }
  }
}

/// What it’s doing, and what stops it. Where something’s going to somebody, how long there is to stop it empties round the sign.
private struct MindUnderWay: View {
  let words: String
  let stop: String?
  let till: Date?
  let much: Double
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var size: CGFloat { CGFloat(FootLine.quiet(wide: Double(MindFootRoom.wide), text: min(much, 1.7))) }

  var body: some View {
    HStack(spacing: 12) {
      Text(words)
        .font(.system(size: size, weight: .semibold))
        .tracking(-0.2)
        .foregroundStyle(Color.white)
        .lineLimit(2)
        .minimumScaleFactor(0.8)
        .multilineTextAlignment(.leading)
        .mindShade()
        .id(words)
        .transition(.opacity)
      Spacer(minLength: 0)
      if let stop { stops(stop).transition(.opacity) }
    }
    .padding(.leading, CGFloat(FootLine.lead(wide: Double(MindFootRoom.wide))))
    .animation(.easeInOut(duration: 0.25), value: words)
  }

  private func stops(_ id: String) -> some View {
    Button { native.press(id) } label: {
      HStack(spacing: 8) {
        if let till { MindSeconds(till: till, still: still) }
        Text("Stop").font(.system(size: size - 1, weight: .semibold)).lineLimit(1)
      }
      .foregroundStyle(Color.white)
      .padding(.horizontal, 16)
      .frame(minHeight: 34)
      .background { Capsule().fill(Color.white.opacity(0.16)) }
      .frame(minWidth: Look.tap, minHeight: Look.tap)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.94))
    .accessibilityLabel("Stop")
  }
}

/// How much of the ten seconds is left.
private struct MindSeconds: View {
  let till: Date
  let still: Bool

  var body: some View {
    TimelineView(.periodic(from: till.addingTimeInterval(-FootLine.waits), by: still ? 1 : 0.1)) { now in
      let left = FootLine.left(till: till, now: now.date)
      ZStack {
        Circle().stroke(Color.white.opacity(0.28), lineWidth: 2)
        Circle().trim(from: 0, to: CGFloat(left)).stroke(Color.white, style: StrokeStyle(lineWidth: 2, lineCap: .round)).rotationEffect(.degrees(-90))
        RoundedRectangle(cornerRadius: 1.5, style: .continuous).fill(Color.white).frame(width: 6, height: 6)
      }
      .frame(width: 18, height: 18)
    }
    .accessibilityHidden(true)
  }
}

/// Somewhere to say more, by typing or by voice, over the page and not on it, as on what’s been said so far. As wide as it’s given. It’s only pressed there: `leaves` is called first, and then the page’s own line has the cursor, or listens.
struct MindLineView: View {
  let mind: MindPart
  let path: String
  var leaves: (() -> Void)?

  private var talk: MindTalk { MindTalk.shared }
  /// What they’ve left in the page’s own.
  private var left: String? { talk.hasWords ? Drafts.shared[MindTalk.typed] : nil }
  private var types: Bool { !Hearing.can || Hearing.isRefused }

  var body: some View {
    let wide = MindFootRoom.wide
    if let saying = mind.pill.line {
      HStack(spacing: 0) {
        Button { goes(typing: true) } label: { words(saying, wide: wide) }
          .buttonStyle(Pressing(small: 0.99))
          .accessibilityLabel(left ?? saying.words)
          .accessibilityHint("Shuts this, to type")
          .accessibilitySortPriority(2)
        Button { goes(typing: types || left != nil) } label: {
          MindSign(name: left != nil ? "arrow.up" : types ? "keyboard" : "mic", wide: wide, glows: false)
            .overlay(alignment: .trailing) { AskOrb(size: 38, awake: false).padding(.trailing, CGFloat(FootLine.orb - FootLine.capsuleIn) - 19) }
            .padding(.trailing, CGFloat(FootLine.capsuleIn))
            .frame(height: Room.menu)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.97))
        .accessibilityLabel(saying.about.map { "Ask, about \($0)" } ?? "Ask")
        .accessibilitySortPriority(1)
      }
      .frame(height: Room.menu)
      .lineGlass()
      .frame(maxWidth: 460)
    }
  }

  private func words(_ saying: MindSaying, wide: CGFloat) -> some View {
    HStack(spacing: 0) {
      MindCursor(wide: wide)
      if let left { MindLeft(words: left, wide: wide) } else { MindLineWords(saying: saying, wide: wide) }
      Spacer(minLength: 0)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .contentShape(Rectangle())
  }

  private func goes(typing: Bool) {
    leaves?()
    Task { @MainActor in
      // (once it’s out of the way: what isn’t on the screen yet can’t be typed in)
      try? await Task.sleep(nanoseconds: 350_000_000)
      if typing { talk.isIn = true } else { talk.tap(on: path) }
    }
  }
}
