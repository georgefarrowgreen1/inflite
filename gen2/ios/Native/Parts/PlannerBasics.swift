import SwiftUI

/// What’s wanted most: how far, how much up and about how long, how far to look for, and what to do with it.
struct PlannerBasics: View {
  let plan: PlannerBit
  /// The places it goes through were pressed: the panel’s to be pulled up.
  let opens: () -> Void
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      if let lead = plan.lead { words(lead) }
      if !plan.figs.isEmpty {
        PlannerFigures(figs: plan.figs).opacity(plan.stale == true ? 0.4 : 1).animation(.easeInOut(duration: 0.25), value: plan.stale)
      }
      if let far = plan.far { PlannerFarView(far: far) }
      if let through = plan.through { places(through) }
      if !plan.acts.isEmpty { PlannerActs(acts: plan.acts) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func words(_ lead: PlannerBit.Lead) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(lead.title).font(.title2.weight(.bold)).tracking(-0.4).foregroundStyle(Ink.main).accessibilityAddTraits(.isHeader)
      if let text = lead.text { Text(text).font(.body).foregroundStyle(Ink.soft) }
    }
    .fixedSize(horizontal: false, vertical: true)
  }

  private func places(_ through: PlannerBit.Through) -> some View {
    Button(action: opens) {
      HStack(spacing: 12) {
        VStack(alignment: .leading, spacing: 2) {
          Text(through.title).font(.body.weight(.semibold)).foregroundStyle(Ink.main)
          if let detail = through.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(1) }
        }
        .multilineTextAlignment(.leading)
        Spacer(minLength: 0)
        Glyph("up", size: 16).foregroundStyle(Ink.soft)
      }
      .frame(minHeight: 48)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
  }
}

/// Three figures across: the first at the left, the last at the right.
private struct PlannerFigures: View {
  let figs: [OutPart.Fig]
  @ScaledMetric(relativeTo: .title) private var size: CGFloat = 38
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if type.isAccessibilitySize {
      VStack(alignment: .leading, spacing: 8) { ForEach(figs) { fig in one(fig, .leading) } }
    } else {
      HStack(alignment: .top, spacing: 10) {
        ForEach(Array(figs.enumerated()), id: \.element.id) { at, fig in
          let side: HorizontalAlignment = at == 0 ? .leading : at == figs.count - 1 ? .trailing : .center
          let place: Alignment = at == 0 ? .leading : at == figs.count - 1 ? .trailing : .center
          one(fig, side).frame(maxWidth: .infinity, alignment: place)
        }
      }
    }
  }
  private func one(_ fig: OutPart.Fig, _ side: HorizontalAlignment) -> some View {
    VStack(alignment: side, spacing: 0) {
      OutNumber(value: fig.value, size: size).foregroundStyle(Ink.main)
      Text(fig.unit).font(.subheadline).foregroundStyle(Ink.soft)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(fig.said)
  }
}

/// The one that stands out is as wide as there’s room for, and the other’s beside it.
private struct PlannerActs: View {
  let acts: [Act]
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
    laid { ForEach(acts) { act in one(act) } }
  }

  private func one(_ act: Act) -> some View {
    let isGo = act.kind == .go, fills = isGo || acts.count == 1 || type.isAccessibilitySize
    return Button { native.press(act) } label: {
      Text(act.label)
        .font(.body.weight(.semibold))
        .contentTransition(.opacity)
        .lineLimit(2)
        .minimumScaleFactor(0.8)
        .multilineTextAlignment(.center)
        .foregroundStyle(isGo ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
        .padding(.horizontal, 20)
        .frame(minWidth: 112, maxWidth: fills ? .infinity : nil, minHeight: 58)
        .background { PlannerActBack(isGo: isGo) }
        .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .layoutPriority(isGo ? 0 : 1)
  }
}
private struct PlannerActBack: View {
  let isGo: Bool

  var body: some View {
    if isGo { Capsule().fill(Glow.go).shadow(color: Glow.accent.opacity(0.45), radius: 14, y: 6) } else { Capsule().fill(Ink.fill) }
  }
}

/// How far a loop is to be, slid along. Let go of, and one’s looked for.
struct PlannerFarView: View {
  let far: PlannerBit.Far
  /// Where the finger has it, until the page says so itself.
  @State private var mine: Double?
  @State private var isHeld = false
  @State private var wide: CGFloat = 350
  /// Changed without a finger, so it’s told once they’ve stopped.
  @State private var steps = 0
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private static let tall: CGFloat = 36
  private var value: Double { mine ?? far.value }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .firstTextBaseline) {
        Text(far.label).foregroundStyle(Ink.soft)
        Spacer(minLength: 8)
        Text(far.said(value)).fontWeight(.semibold).foregroundStyle(Ink.main).monospacedDigit().contentTransition(still ? .identity : .numericText())
      }
      .font(.body)
      track
      if let hint = far.hint, mine == nil { Text(hint).font(.footnote).foregroundStyle(Ink.soft) }
    }
    .animation(still ? nil : Animation.small, value: value)
    .sensoryFeedback(.selection, trigger: value) { _, _ in isHeld }
    .onChange(of: far.value) { _, _ in if !isHeld { mine = nil } }
    .task(id: mine) { await forgets() }
    .task(id: steps) { await tells() }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(far.label)
    .accessibilityValue(far.said(value))
    .accessibilityAdjustableAction { way in
      mine = far.sums.next(value, up: way == .increment)
      steps += 1
    }
  }

  private var track: some View {
    let knob: CGFloat = 32, x = CGFloat(far.sums.place(value)) * max(0, wide - Self.tall)
    return ZStack(alignment: .leading) {
      Capsule().fill(Ink.fill)
      Capsule().fill(LinearGradient(colors: [Glow.hex(0xffe3c4), Glow.hex(0xffb060)], startPoint: .leading, endPoint: .trailing)).frame(width: x + Self.tall)
      Circle()
        .fill(Color.white)
        .overlay { Circle().strokeBorder(PlannerInk.way, lineWidth: 3) }
        .shadow(color: .black.opacity(0.18), radius: 4, y: 2)
        .frame(width: knob, height: knob)
        .scaleEffect(isHeld ? 1.12 : 1)
        .offset(x: x + (Self.tall - knob) / 2)
    }
    .frame(height: Self.tall)
    // (as much to take hold of as a finger needs)
    .padding(.vertical, 6)
    .contentShape(Rectangle())
    .onTapGesture { place in
      mine = at(place.x)
      send()
    }
    .modifier(Slid { x in slides(x) })
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .padding(.vertical, -6)
  }

  private func at(_ x: CGFloat) -> Double { far.sums.value(at: Double((x - Self.tall / 2) / max(1, wide - Self.tall))) }
  private func slides(_ x: CGFloat?) {
    guard let x else {
      isHeld = false
      return send()
    }
    isHeld = true
    let now = at(x)
    if mine != now { mine = now }
  }
  private func send() { if let mine { native.press("far", value: FarSums.written(mine)) } }
  private func tells() async {
    guard steps > 0 else { return }
    try? await Task.sleep(nanoseconds: 900_000_000)
    if !Task.isCancelled { send() }
  }
  private func forgets() async {
    guard mine != nil else { return }
    try? await Task.sleep(nanoseconds: 4_000_000_000)
    if !Task.isCancelled, !isHeld { mine = nil }
  }
}
