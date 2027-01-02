import SwiftUI

/// What the page last said is over a ride, and whether it’s really on the screen. The page hides the engine’s own words and buttons only while this says so, and says it all again each second.
@MainActor @Observable final class RideGlassState {
  static let shared = RideGlassState()

  private(set) var over: RideOver?
  @ObservationIgnored private var said: Date?
  @ObservationIgnored private var goes: Task<Void, Never>?
  /// It’s drawn, and nothing’s in front.
  @ObservationIgnored var isSeen = false

  func say(_ now: RideOver?) -> Bool {
    goes?.cancel()
    said = now == nil ? nil : Date()
    if over != now { over = now }
    guard now != nil else { return false }
    goes = Task { [weak self] in
      try? await Task.sleep(nanoseconds: UInt64(RideOverSums.good * 1_000_000_000))
      guard !Task.isCancelled, let self, !RideOverSums.isGood(since: self.said, now: Date()) else { return }
      self.over = nil
    }
    return isSeen && UIApplication.shared.applicationState == .active
  }
}

/// The app’s own figures and buttons over the 3D world, which is all that the page draws under them. What’s between them isn’t touched here: a finger there turns the engine’s own picture, as ever.
struct RideGlass: View {
  let over: RideOver
  let press: (String, String?) -> Void
  @State private var opens = false
  @State private var at: Double?
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(spacing: 10) {
      top
      if let told = over.told { note(told).transition(.opacity) }
      if let step = over.step { part(step) }
      Spacer(minLength: 0)
      if let ways = over.ways { junction(ways) }
      foot
    }
    .padding(.horizontal, 14)
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    // (larger than this, and there’d be no road to be seen: each says itself too)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    .environment(\.colorScheme, .dark)
    .foregroundStyle(.white)
    .animation(still ? nil : .smooth(duration: 0.25), value: over.told)
    .animation(still ? nil : .smooth(duration: 0.25), value: over.ways == nil)
    .onAppear { RideGlassState.shared.isSeen = true }
    .onDisappear { RideGlassState.shared.isSeen = false }
    .sheet(isPresented: $opens) { RideGlassMore(over: RideGlassState.shared.over ?? over, press: press).presentationDetents([.medium, .large]) }
  }

  // MARK: - At the top

  private var top: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .firstTextBaseline) {
        Text(over.place).font(.headline).lineLimit(2)
        Spacer(minLength: 8)
        if let says = over.says { Text(says).font(.subheadline).monospacedDigit().foregroundStyle(.white.opacity(0.85)) }
      }
      .accessibilityElement(children: .combine)
      .accessibilityAddTraits(.isHeader)
      if let ahead = over.ahead { road(ahead) }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .glass(22)
  }

  private func road(_ ahead: RideOver.Ahead) -> some View {
    HStack(spacing: 12) {
      RideGlassHills(heights: RideOverSums.heights(ahead.points)).frame(height: 34)
      VStack(alignment: .trailing, spacing: 1) {
        Text(ahead.value).font(.subheadline.weight(.semibold))
        Text(ahead.detail).font(.footnote).foregroundStyle(.white.opacity(0.85))
      }
      .fixedSize(horizontal: type < .accessibility1, vertical: true)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(ahead.said)
  }

  private func note(_ told: String) -> some View {
    Text(told).font(.subheadline.weight(.medium)).multilineTextAlignment(.center)
      .padding(.horizontal, 16)
      .padding(.vertical, 10)
      .glass(20)
      .onChange(of: told, initial: true) { _, now in AccessibilityNotification.Announcement(now).post() }
  }

  private func part(_ step: RideOver.Step) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .firstTextBaseline) {
        Text(step.title).font(.headline)
        Spacer(minLength: 8)
        Text(step.left).font(.headline).monospacedDigit()
      }
      if let next = step.next { Text(next).font(.footnote).foregroundStyle(.white.opacity(0.85)) }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .glass(20)
    .accessibilityElement(children: .combine)
  }

  // MARK: - At its foot

  private func junction(_ ways: RideOver.Ways) -> some View {
    VStack(spacing: 8) {
      Text(ways.title).font(.subheadline.weight(.semibold)).padding(.horizontal, 14).padding(.vertical, 6).glass(16)
      ForEach(ways.items) { way in
        Button { press(way.id, nil) } label: {
          HStack(spacing: 12) {
            Image(systemName: way.turn == "left" ? "arrow.turn.up.left" : way.turn == "right" ? "arrow.turn.up.right" : "arrow.up").font(.title3.weight(.semibold)).frame(width: 30).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 1) {
              Text(way.label).font(.headline)
              Text(way.says).font(.footnote).foregroundStyle(.white.opacity(0.85))
            }
            Spacer(minLength: 0)
            if way.on == true { Image(systemName: "checkmark").font(.headline).foregroundStyle(Glow.gold).accessibilityHidden(true) }
          }
          .padding(.horizontal, 14)
          .frame(minHeight: 56)
          .frame(maxWidth: .infinity)
          .glass(20, live: true)
          .contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
        .accessibilityAddTraits(way.on == true ? .isSelected : [])
      }
    }
  }

  private var foot: some View {
    VStack(spacing: 12) {
      if let main = over.main { figures(main) }
      if let dial = over.dial { turn(dial) }
      if let slide = over.slide { along(slide) }
      HStack(spacing: 10) {
        ForEach(over.acts) { act in
          Button { press(act.id, nil) } label: { StudioActFace(label: act.label, glyph: act.glyph, isGo: act.kind == .go, isRound: false) }
            .buttonStyle(Pressing())
            .disabled(act.off == true)
        }
        if !over.more.isEmpty || over.choose != nil {
          Button { opens = true } label: { StudioActFace(label: "More", glyph: "more", isGo: false, isRound: true) }.buttonStyle(Pressing()).accessibilityLabel("More")
        }
      }
    }
    .padding(14)
    .glass(28)
  }

  private func figures(_ main: RideOver.Figure) -> some View {
    VStack(spacing: 10) {
      VStack(spacing: 0) {
        Text(main.value).font(.system(size: 64, weight: .bold, design: .rounded)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5).contentTransition(still ? .identity : .numericText())
        HStack(spacing: 6) {
          if let zone = main.zone { Circle().fill(FitsInk.zone(zone)).frame(width: 9, height: 9) }
          Text(main.unit).font(.subheadline).foregroundStyle(.white.opacity(0.85))
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(main.said)
      LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: type >= .accessibility1 ? 2 : 3), spacing: 10) {
        ForEach(over.figs) { fig in
          VStack(spacing: 0) {
            Text(fig.value).font(.title2.weight(.semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6).foregroundStyle(fig.heart == true ? Glow.hex(0xff9db0) : .white)
            Text(fig.unit).font(.footnote).foregroundStyle(.white.opacity(0.85)).lineLimit(1).minimumScaleFactor(0.7)
          }
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(fig.said)
        }
      }
    }
  }

  private func turn(_ dial: RideOver.Dial) -> some View {
    HStack {
      nudge(dial.less, "minus", dial.label)
      Spacer(minLength: 4)
      VStack(spacing: 0) {
        if !dial.value.isEmpty { Text(dial.value).font(.headline).monospacedDigit() }
        Text(dial.label).font(.footnote).foregroundStyle(.white.opacity(0.85))
      }
      .accessibilityElement(children: .combine)
      Spacer(minLength: 4)
      nudge(dial.more, "plus", dial.label)
    }
  }
  private func nudge(_ act: Act, _ sign: String, _ what: String) -> some View {
    Button { press(act.id, nil) } label: {
      Image(systemName: sign).font(.title3.weight(.semibold)).frame(width: 56, height: 48).background(.white.opacity(0.14), in: Capsule()).contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .accessibilityLabel("\(act.label): \(what)")
  }

  /// It stays where the finger has it, and the picture follows.
  private func along(_ slide: RideOver.Slide) -> some View {
    Slider(
      value: Binding(get: { min(slide.to, at ?? slide.value) }, set: { now in
        at = now
        press(slide.id, String(now))
      }), in: 0...max(1, slide.to)
    ) { Text(slide.label) } onEditingChanged: { held in if !held { at = nil } }
    .tint(Glow.gold)
    .frame(minHeight: 44)
    .accessibilityValue(slide.said)
  }
}

/// The road ahead, as high as it is.
private struct RideGlassHills: View {
  let heights: [Double]

  var body: some View {
    Canvas { context, size in
      guard heights.count > 1 else { return }
      var line = Path()
      for (i, high) in heights.enumerated() {
        let point = CGPoint(x: size.width * Double(i) / Double(heights.count - 1), y: size.height * (1 - high))
        if i == 0 { line.move(to: point) } else { line.addLine(to: point) }
      }
      var under = line
      under.addLine(to: CGPoint(x: size.width, y: size.height))
      under.addLine(to: CGPoint(x: 0, y: size.height))
      under.closeSubpath()
      context.fill(under, with: .color(.white.opacity(0.18)))
      context.stroke(line, with: .color(.white), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
    }
  }
}

/// Everything else that can be done during it. It shuts as one’s pressed, so that what it did is seen.
private struct RideGlassMore: View {
  let over: RideOver
  let press: (String, String?) -> Void
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      List {
        ForEach(over.choose ?? []) { one in
          Picker(one.label, selection: Binding(get: { one.on }, set: { press(one.id, $0) })) { ForEach(one.items) { Text($0.label).tag($0.id) } }
        }
        ForEach(over.more) { act in
          Button {
            dismiss()
            press(act.id, nil)
          } label: {
            HStack {
              Text(act.label)
              Spacer()
              if act.on == true { Image(systemName: "checkmark").foregroundStyle(Glow.gold).accessibilityHidden(true) }
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
          }
          .foregroundStyle(.primary)
          .disabled(act.off == true)
          .accessibilityAddTraits(act.on == true ? .isSelected : [])
        }
      }
      .navigationTitle("More")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
    }
    .environment(\.colorScheme, .dark)
    .preferredColorScheme(.dark)
  }
}
