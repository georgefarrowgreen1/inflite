import SwiftUI

/// What a bill comes to, large, and who shares it: one bar in two halves, with a handle of glass on the line between them that a finger pulls to any round sum, or back to even.
struct PurseBillView: View {
  let part: PurseBillPart
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 84

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .firstTextBaseline, spacing: 7) {
        Text.close(part.value, by: -3.4).font(.system(size: min(size, 120), weight: .bold)).monospacedDigit().foregroundStyle(Ink.main)
        if let unit = part.unit { Text(unit).font(.title3.weight(.semibold)).foregroundStyle(Ink.soft) }
      }
      .lineLimit(1)
      .minimumScaleFactor(0.4)
      .padding(.horizontal, FitsRoom.side)
      .accessibilityElement(children: .combine)
      if let split = part.split { PurseSplitView(split: split) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct PurseSplitView: View {
  let split: PurseBillPart.Split
  /// The place a finger’s at, or has let go at and that’s on its way. Nil: as it’s kept.
  @State private var on: Int?
  @State private var isHeld = false
  @State private var rest = FitsRest()
  /// Moved by whoever’s listening, a step at a time: told once they’ve stopped.
  @State private var steps = 0
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  private var hand: PurseBillPart.Split.Hand? { split.hand }
  private var stop: PurseBillPart.Split.Stop? { hand.map { $0.stops[min(max(0, on ?? $0.home), $0.stops.count - 1)] } }
  private var part: Double { stop?.part ?? split.people[0].part }
  private func value(_ n: Int) -> String { stop.map { $0.values[min(n, $0.values.count - 1)] } ?? split.people[n].value }
  /// Each is by name under the bar too, where there isn’t room on it for all of them: by how it’s kept, so that nothing under it moves with a finger.
  private var isListed: Bool {
    let kept = hand.map { $0.stops[$0.home].part } ?? split.people[0].part
    return type.isAccessibilitySize || split.people.count > 2 || min(kept, 1 - kept) < 0.3
  }
  private var tall: CGFloat { type.isAccessibilitySize ? 64 : 82 }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if hand != nil { pulled } else { bar.accessibilityHidden(true) }
      if isListed { names }
      foot
    }
    .sensoryFeedback(.selection, trigger: stop?.id) { _, _ in isHeld }
    .sensoryFeedback(.impact(weight: .light), trigger: stop?.even == true) { _, now in isHeld && now }
    .onChange(of: split) { _, _ in if !isHeld { on = nil } }
    // (what was asked for and never came: it goes back to what’s kept)
    .task(id: rest) { if await rest.isOver, !isHeld { withAnimation(still ? nil : Animation.small) { on = nil } } }
    .task(id: steps) {
      guard steps > 0 else { return }
      try? await Task.sleep(nanoseconds: 1_200_000_000)
      if !Task.isCancelled { tells() }
    }
  }

  /// Between two, the line’s pulled. Anybody listening has it as one thing, that goes up and down.
  private var pulled: some View {
    bar
      .fitsKeeps("money:split")
      .accessibilityElement(children: .ignore)
      .accessibilityIdentifier("purse-split")
      .accessibilityLabel(split.name)
      .accessibilityValue(stop?.said ?? "")
      .accessibilityAdjustableAction { way in
        guard let hand else { return }
        let now = on ?? hand.home
        switch way {
        case .increment: on = min(hand.stops.count - 1, now + 1)
        case .decrement: on = max(0, now - 1)
        @unknown default: break
        }
        steps += 1
      }
  }

  private var bar: some View {
    GeometryReader { room in laid(Double(room.size.width)) }.frame(height: tall)
  }
  @ViewBuilder private func laid(_ wide: Double) -> some View {
    if split.people.count == 2 { two(wide) } else {
      let widths = PurseSpots.widths(split.people.map(\.part), wide: wide, gap: 4)
      HStack(spacing: 4) {
        ForEach(split.people.indices, id: \.self) { n in
          RoundedRectangle(cornerRadius: 14, style: .continuous).fill(ink(n)).frame(width: CGFloat(widths[n]))
            .overlay { if widths[n] > 54 { FaceView(face(n), size: 38) } }
        }
      }
    }
  }
  private func two(_ wide: Double) -> some View {
    let line = PurseSpots.line(part, wide: wide)
    return ZStack(alignment: .topLeading) {
      HStack(spacing: 0) {
        half(0, line, .leading)
        half(1, wide - line, .trailing)
      }
      .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
      if hand != nil { handle.offset(x: CGFloat(line) - 13, y: -8) }
    }
    .contentShape(Rectangle().inset(by: -6))
    .modifier(Slid(moved: { x in
      guard hand != nil else { return }
      if let x { goes(Double(x) / max(1, wide)) } else { lets() }
    }, taken: {
      isHeld = false
      withAnimation(still ? nil : Animation.small) { on = nil }
    }))
    .animation(still || isHeld ? nil : Animation.small, value: part)
  }
  private func half(_ n: Int, _ wide: Double, _ side: HorizontalAlignment) -> some View {
    let isGold = n == 0, words = isGold ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Color.white)
    return ZStack(alignment: Alignment(horizontal: side, vertical: .center)) {
      if isGold { Glow.go } else { PurseInk.theirs }
      if !type.isAccessibilitySize, wide > 96 {
        HStack(spacing: 10) {
          VStack(alignment: side, spacing: 0) {
            Text(value(n)).font(.title2.weight(.bold)).monospacedDigit()
            Text(split.people[n].name).font(.subheadline.weight(.semibold))
          }
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .foregroundStyle(words)
          if !isGold, wide > 150 { FaceView(face(n), size: 38) }
        }
        .padding(.horizontal, 18)
      }
    }
    .frame(width: CGFloat(max(0, wide)))
  }
  /// What a finger takes hold of: wider to the touch than it looks.
  private var handle: some View {
    ZStack {
      Color.clear.frame(width: 26, height: tall + 16).lens(13, held: isHeld || FitsHand.isHeldForItsPicture)
      Capsule().fill(Color.white.opacity(0.92)).frame(width: 4, height: 30).shadow(color: .black.opacity(0.3), radius: 2)
    }
    .allowsHitTesting(false)
  }

  /// Everybody by name, where the bar hasn’t room for them.
  private var names: some View {
    VStack(spacing: 8) {
      ForEach(split.people.indices, id: \.self) { n in
        HStack(spacing: 10) {
          Circle().fill(ink(n)).frame(width: 12, height: 12)
          Text(split.people[n].name).foregroundStyle(Ink.main)
          Spacer(minLength: 8)
          Text(value(n)).fontWeight(.semibold).monospacedDigit().foregroundStyle(Ink.main)
        }
        .font(.body)
        .accessibilityElement(children: .combine)
      }
    }
    .padding(.horizontal, FitsRoom.side)
  }
  /// How it’s split, and the way to who shares it. What’s too thin for its words on the bar has them here.
  private var foot: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let bad = split.bad { Text(bad).font(.subheadline.weight(.semibold)).foregroundStyle(Look.bad) }
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        Text(says).font(.subheadline).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
        if let change = split.change {
          Button { native.press(change) } label: { Text(change.label).font(.subheadline.weight(.semibold)).foregroundStyle(Glow.words).frame(minHeight: 44).contentShape(Rectangle()) }.buttonStyle(Pressing())
        }
      }
    }
    .padding(.horizontal, FitsRoom.side)
  }
  private var says: String {
    guard let hand else { return split.name }
    return stop?.id == hand.rest ? split.name : stop?.even == true ? "Evenly" : stop?.said ?? split.name
  }

  private func face(_ n: Int) -> Face { Face(id: split.people[n].id, name: split.people[n].name, pic: split.people[n].pic) }
  private func ink(_ n: Int) -> Color { n == 0 ? Glow.accent : PurseInk.others[(n - 1) % PurseInk.others.count] }

  private func goes(_ to: Double) {
    guard let hand, let next = PurseSpots.nearest(to, hand.stops) else { return }
    isHeld = true
    if next != on ?? hand.home { on = next }
  }
  private func lets() {
    isHeld = false
    tells()
  }
  private func tells() {
    guard let hand, let on, hand.stops.indices.contains(on) else { return }
    let to = hand.stops[on].id
    if to == hand.rest { self.on = nil } else {
      native.press(hand.press, value: to)
      rest.begins(4)
    }
  }
}
