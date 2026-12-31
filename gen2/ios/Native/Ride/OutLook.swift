import SwiftUI

/// The ride page’s own colours, and what’s used on every face of it. It’s read at arm’s length, on a road, in the sun or in the dark, so there’s little of anything and it’s large.
enum OutInk {
  static let panel = both(0xfafbfd, 0x090c14)
  static let hill = both(0xe6ebf3, 0x182134)
  /// A road that’s flat, and one that’s behind them.
  static let flat = both(0x4a5668, 0xe8f1ff), behind = both(0xa3acb9, 0x5b6675)
  static let heart = both(0xc22a3a, 0xff7d86), power = both(0xa14a00, 0xffbe7a)
  static let way = both(0xf07f1c, 0xffbe7a), edge = both(0xa84f05, 0x7a4312)
  static let me = both(0x1f66d6, 0xffffff), rim = both(0xffffff, 0x0d1422)

  static func both(_ light: UInt32, _ dark: UInt32) -> Color {
    Color(uiColor: UIColor { UIColor(Glow.hex($0.userInterfaceStyle == .dark ? dark : light)) })
  }
  static func of(_ steep: OutRidge.Steep) -> Color {
    switch steep {
    case .flat: flat
    case .some: both(0xe08a2a, 0xffbe7a)
    case .much: both(0xdc6a1e, 0xff9e5e)
    case .most: both(0xd8402a, 0xff7a5c)
    }
  }
  static func of(_ tone: OutPart.Tone?) -> AnyShapeStyle {
    switch tone {
    case .heart: AnyShapeStyle(heart)
    case .power: AnyShapeStyle(power)
    case nil: AnyShapeStyle(Ink.main)
    }
  }
}

/// A number that’s to be read in passing. It rolls to the next one.
struct OutNumber: View {
  let value: String
  let size: CGFloat
  /// How small it can go, of its size, before it’s cut short.
  var least: CGFloat = 0.5
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Text(value)
      .font(.system(size: size, weight: .bold))
      .monospacedDigit()
      .tracking(-size * 0.035)
      .lineLimit(1)
      .minimumScaleFactor(least)
      .contentTransition(still ? .identity : .numericText())
      .animation(still ? nil : .snappy(duration: 0.3), value: value)
  }
}

/// A figure over its word.
struct OutCell: View {
  let fig: OutPart.Fig
  var size: CGFloat = 27
  /// The colour of what it is, or as the others are.
  var isPlain = true
  @ScaledMetric(relativeTo: .title2) private var scale: CGFloat = 1

  var body: some View {
    VStack(alignment: .leading, spacing: 1) {
      OutNumber(value: fig.value, size: size * scale).foregroundStyle(isPlain ? AnyShapeStyle(Ink.main) : OutInk.of(fig.tone))
      Text(fig.unit).font(.footnote).foregroundStyle(Ink.soft).lineLimit(2).minimumScaleFactor(0.8)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(fig.said)
  }
}
struct OutCells: View {
  let cells: [OutPart.Fig]
  var size: CGFloat = 27
  var isPlain = true

  var body: some View {
    HStack(alignment: .top, spacing: 12) { ForEach(cells) { OutCell(fig: $0, size: size, isPlain: isPlain) } }
  }
}

/// One of the round ones at the top.
struct OutCorner: View {
  let glyph: String
  let label: String
  let act: () -> Void

  var body: some View {
    Button(action: act) {
      Glyph(glyph, size: 20).foregroundStyle(Ink.main).frame(width: 46, height: 46).glass(23, live: true).contentShape(Circle())
    }
    .buttonStyle(Pressing())
    .accessibilityLabel(label)
  }
}

/// The one that stands out, as wide as there’s room for.
struct OutWide: View {
  let act: Act
  var isQuiet = false
  @Environment(Native.self) private var native

  var body: some View {
    let isGo = act.kind == .go && !isQuiet
    Button { native.press(act) } label: {
      HStack(spacing: 10) {
        if let glyph = act.glyph { Glyph(glyph, size: 20) }
        Text(act.label).font(.title3.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
      }
      .foregroundStyle(isGo ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
      .padding(.horizontal, 18)
      .frame(maxWidth: .infinity, minHeight: 64)
      .background(isGo ? AnyShapeStyle(Glow.go) : AnyShapeStyle(Ink.fill), in: Capsule())
      .shadow(color: isGo ? Glow.hex(0xffad55).opacity(0.32) : .clear, radius: 14, y: 4)
      .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.6 : 1)
  }
}

/// One thing they’re to know, with what can be done about it.
struct OutNote: View {
  let note: OutPart.Note
  @Environment(Native.self) private var native

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        if note.bad == true { Glyph("alert", size: 18).foregroundStyle(OutInk.heart) }
        Text(note.text).font(.subheadline.weight(.medium)).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true)
      }
      if let acts = note.acts, !acts.isEmpty {
        HStack(spacing: 18) {
          ForEach(acts) { act in
            Button { native.press(act) } label: { Text(act.label).font(.subheadline.weight(.bold)).foregroundStyle(Glow.words).frame(minHeight: 44).contentShape(Rectangle()) }
              .buttonStyle(Pressing())
              .disabled(act.off == true)
          }
        }
      } else { Color.clear.frame(height: 8) }
    }
    .padding(.horizontal, 16)
    .padding(.top, 12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Room.paper.opacity(0.96), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    .shadow(color: .black.opacity(0.18), radius: 12, y: 4)
    .accessibilityElement(children: .contain)
  }
}

/// Held until its ring is full. Let go before that and nothing’s happened.
struct OutHold: View {
  let glyph: String
  let label: String
  let done: () -> Void
  @State private var hold = HoldSums()
  @State private var turns = false
  @State private var asks = false

  private static var now: Double { Date().timeIntervalSinceReferenceDate }

  var body: some View {
    VStack(spacing: 14) {
      TimelineView(.animation(paused: !turns)) { time in
        ZStack {
          Circle().fill(Color.white.opacity(0.07))
          Circle().stroke(Color.white.opacity(0.18), lineWidth: 5).padding(2.5)
          Circle().trim(from: 0, to: CGFloat(hold.part(time.date.timeIntervalSinceReferenceDate))).stroke(Glow.accent, style: StrokeStyle(lineWidth: 5, lineCap: .round)).rotationEffect(.degrees(-90)).padding(2.5)
          Glyph(glyph, size: 30).foregroundStyle(Color.white)
        }
      }
      .frame(width: 104, height: 104)
      .contentShape(Circle())
      .gesture(
        DragGesture(minimumDistance: 0)
          .onChanged { pull in
            let far = hypot(pull.location.x - 52, pull.location.y - 52)
            if far > 90 { hold.letGo(Self.now) } else if !hold.isHeld, hypot(pull.translation.width, pull.translation.height) < 40 { hold.press(Self.now) }
          }
          .onEnded { _ in hold.letGo(Self.now) })
      Text(label).font(.subheadline).foregroundStyle(Color.white.opacity(0.7))
    }
    .task(id: hold.began) {
      guard let began = hold.began else { return }
      try? await Task.sleep(nanoseconds: UInt64(max(0.01, began + HoldSums.lasts - Self.now) * 1_000_000_000))
      if !Task.isCancelled, hold.isHeld { done() }
    }
    .task(id: hold.isHeld) {
      if hold.isHeld { turns = true } else {
        try? await Task.sleep(nanoseconds: 500_000_000)
        if !Task.isCancelled { turns = false }
      }
    }
    .sensoryFeedback(.impact(weight: .medium), trigger: hold.isHeld) { _, now in now }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label)
    .accessibilityAddTraits(.isButton)
    // (what can’t be held is asked instead)
    .accessibilityAction { asks = true }
    .confirmationDialog("Unlock the screen?", isPresented: $asks, titleVisibility: .visible) {
      Button("Unlock", action: done)
      Button("Cancel", role: .cancel) {}
    }
  }
}

/// A session, a piece at a time: as wide as it’s long, and as high as it’s hard. `at`: how far through it they are.
struct OutBits: View {
  let bits: [OutPart.Bit]
  var at: Double?
  var tall: CGFloat = 26

  var body: some View {
    GeometryReader { room in
      let gap: CGFloat = 3, wide = max(0, room.size.width - gap * CGFloat(max(0, bits.count - 1)))
      ZStack(alignment: .bottomLeading) {
        HStack(alignment: .bottom, spacing: gap) {
          ForEach(Array(bits.enumerated()), id: \.offset) { i, bit in
            RoundedRectangle(cornerRadius: min(5, wide * bit.wide / 2.4), style: .continuous)
              .fill(bit.hard == true ? AnyShapeStyle(Glow.accent) : AnyShapeStyle(Ink.main.opacity(0.42)))
              .opacity(isDone(i) ? 0.4 : 1)
              .frame(width: max(2, wide * bit.wide), height: max(4, tall * bit.high))
          }
        }
        if let at {
          Capsule().fill(Ink.main).frame(width: 3, height: tall + 8).offset(x: room.size.width * min(1, max(0, at)) - 1.5, y: 1)
        }
      }
      .frame(maxHeight: .infinity, alignment: .bottom)
    }
    .frame(height: tall + 8)
    .accessibilityHidden(true)
  }

  private func isDone(_ i: Int) -> Bool {
    guard let at else { return false }
    return bits[...i].reduce(0) { $0 + $1.wide } <= at
  }
}
