import Accessibility
import SwiftUI

/// An invitation, or a plan that’s shared: pressed yes, it turns over to say so, and can be turned back and changed. It turns as it’s pressed, and turns back if that’s never
/// said to have been done.
struct TalkPlanView: View {
  let plan: TalkPart.Plan
  /// Who from, and when, for whoever’s listening.
  let spoken: String
  /// What can be done with the message it’s in, for whoever can’t hold it.
  let hands: TalkHands
  /// What they’ve just pressed, until the page says it.
  @State private var pressed: TalkPart.Plan.Mine?
  @State private var changes = false
  /// How many times it’s been answered, to be felt each time.
  @State private var answered = 0
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  private var mine: TalkPart.Plan.Mine? { PlanSaid.shown(plan.mine, pressed: pressed) }
  private var isBack: Bool { mine != nil && !changes }
  private var acts: [Act] { plan.acts ?? [] }

  var body: some View {
    PlanTurn(part: isBack ? 1 : 0, fades: still) { front } back: { back }
      .frame(maxWidth: type.isAccessibilitySize ? 400 : 292)
      .animation(still ? .easeOut(duration: 0.25) : .spring(response: 0.62, dampingFraction: 0.74), value: isBack)
      .sensoryFeedback(.success, trigger: answered)
      .onChange(of: plan.mine) { _, _ in
        pressed = nil
        changes = false
      }
      .task(id: pressed) {
        guard pressed != nil else { return }
        try? await Task.sleep(nanoseconds: 5_000_000_000)
        if !Task.isCancelled { pressed = nil }
      }
  }

  private func press(_ act: Act) {
    // (not as it’s let go, once it’s been held or pulled)
    guard TalkHolds.shared.isFree else { return }
    let answer = PlanSaid.answer(act.id)
    // (taken back, there’s nothing on its other side to turn to)
    changes = act.id.hasPrefix("back:")
    // (what they’d said already is kept, by turning it back over)
    if act.on == true, answer != nil { return }
    if let answer {
      pressed = answer
      answered += 1
      AccessibilityNotification.Announcement(PlanSaid.title(answer)).post()
    }
    native.press(act)
  }

  // MARK: Its two sides

  private var front: some View {
    VStack(alignment: .leading, spacing: 12) {
      about
      if let says = plan.says, !says.isEmpty { note(says) }
      if !acts.isEmpty { buttons }
    }
    .padding(14)
  }

  @ViewBuilder private var about: some View {
    let its = HStack(alignment: .top, spacing: 11) {
      if let glyph = plan.glyph { GlyphTile(glyph) }
      VStack(alignment: .leading, spacing: 2) {
        Text(plan.title).font(.headline).foregroundStyle(Ink.main)
        if let when = plan.when { Text(when).font(.subheadline.weight(.medium)).foregroundStyle(Glow.words) }
        if let detail = plan.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
      if opens { Glyph("next", size: 15).foregroundStyle(Ink.soft).padding(.top, 4) }
    }
    .frame(minHeight: Look.tap, alignment: .top)
    .contentShape(Rectangle())
    if let href = plan.href, opens {
      Button { if TalkHolds.shared.isFree { native.open(href) } } label: { its }
        .buttonStyle(Pressing(small: 0.985))
        .grows(href, corner: 26)
        .accessibilityLabel(spoken)
        .modifier(hands)
    } else {
      its.accessibilityElement(children: .ignore).accessibilityLabel(spoken).modifier(hands)
    }
  }
  /// (an invitation’s own place is this chat, which is where they are)
  private var opens: Bool { plan.href.map { !$0.hasPrefix("/people/") } ?? false }

  private func note(_ words: String) -> some View {
    Text(words)
      .font(.footnote)
      .foregroundStyle(Ink.soft)
      .fixedSize(horizontal: false, vertical: true)
      .contentTransition(.opacity)
      .accessibilityHidden(true)
  }

  /// The first across, and the others beside each other under it.
  @ViewBuilder private var buttons: some View {
    let answers = acts.filter { PlanSaid.answer($0.id) != nil }, first = answers.first ?? acts.first, rest = answers.dropFirst(), other = acts.filter { act in act.id != first?.id && !rest.contains { $0.id == act.id } }
    VStack(spacing: 8) {
      if let first { PlanButton(act: first, press: press) }
      if !rest.isEmpty {
        ViewThatFits(in: .horizontal) {
          HStack(spacing: 8) { ForEach(Array(rest)) { PlanButton(act: $0, press: press) } }
          VStack(spacing: 8) { ForEach(Array(rest)) { PlanButton(act: $0, press: press) } }
        }
      }
      ForEach(other) { PlanButton(act: $0, press: press) }
    }
  }

  private var back: some View {
    HStack(alignment: .top, spacing: 12) {
      ZStack {
        Circle().fill(mine == .yes ? AnyShapeStyle(Glow.go) : AnyShapeStyle(Ink.fill))
        Glyph(mine == .yes ? "check" : mine == .no ? "close" : "clock", size: 22).foregroundStyle(mine == .yes ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
      }
      .frame(width: 44, height: 44)
      .accessibilityHidden(true)
      VStack(alignment: .leading, spacing: 2) {
        Text(PlanSaid.title(mine ?? .yes)).font(.headline).foregroundStyle(Ink.main)
        Text([plan.title, plan.when].compactMap { $0 }.joined(separator: ", ")).font(.subheadline).foregroundStyle(Ink.soft)
        if pressed == nil, let says = plan.says, !says.isEmpty { Text(says).font(.subheadline).foregroundStyle(Ink.soft).transition(.opacity) }
        if !acts.isEmpty { change }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
    }
    .padding(14)
  }
  private var change: some View {
    Button { if TalkHolds.shared.isFree { changes = true } } label: {
      Text("Change")
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(Glow.words)
        .frame(minWidth: Look.tap, minHeight: Look.tap, alignment: .leading)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .accessibilityLabel("Change what you’ve said about \(plan.title)")
    .padding(.bottom, -8)
  }
}

private struct PlanButton: View {
  let act: Act
  let press: (Act) -> Void
  private var isWarm: Bool { act.kind == .go || act.on == true }

  var body: some View {
    Button { press(act) } label: {
      HStack(spacing: 6) {
        if act.on == true { Glyph("check", size: 17) }
        Text(act.label).font(.body.weight(.semibold)).lineLimit(1).fixedSize()
      }
      .foregroundStyle(isWarm ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
      .padding(.horizontal, 10)
      .padding(.vertical, 8)
      .frame(maxWidth: .infinity, minHeight: 46)
      .background(isWarm ? AnyShapeStyle(Glow.go) : AnyShapeStyle(Ink.fill), in: Capsule())
      .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .accessibilityAddTraits(act.on == true ? .isSelected : [])
  }
}

/// A card with two sides. Halfway round it’s edge on, and that’s when one side becomes the other; its height goes from the one’s to the other’s as it turns, so what’s under
/// it is never jumped. It can be turned back at any point.
private struct PlanTurn<Front: View, Back: View>: View, Animatable {
  /// 0 for its front, 1 for its back.
  var part: Double
  let fades: Bool
  let front: Front
  let back: Back
  @State private var frontTall: CGFloat = 0
  @State private var backTall: CGFloat = 0

  init(part: Double, fades: Bool, @ViewBuilder front: () -> Front, @ViewBuilder back: () -> Back) {
    self.part = part
    self.fades = fades
    self.front = front()
    self.back = back()
  }

  var animatableData: Double {
    get { part }
    set { part = newValue }
  }

  private var tall: CGFloat? {
    guard frontTall > 0, backTall > 0 else { return nil }
    return frontTall + (backTall - frontTall) * CGFloat(min(1, max(0, part)))
  }
  private var isBack: Bool { part >= 0.5 }

  var body: some View {
    ZStack(alignment: .top) {
      side(front, shows: !isBack, turn: part * 180, fade: 1 - part) { frontTall = $0 }
      side(back, shows: isBack, turn: part * 180 - 180, fade: part) { backTall = $0 }
    }
    .frame(height: tall, alignment: .top)
  }

  private func side<Its: View>(_ its: Its, shows: Bool, turn: Double, fade: Double, seen: @escaping (CGFloat) -> Void) -> some View {
    its
      .fixedSize(horizontal: false, vertical: true)
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { seen($0) }
      .frame(maxWidth: .infinity)
      .frame(height: tall, alignment: .top)
      .clipped()
      .card(26)
      .rotation3DEffect(.degrees(fades ? 0 : turn), axis: (x: 0, y: 1, z: 0), perspective: 0.55)
      .opacity(fades ? min(1, max(0, fade)) : shows ? 1 : 0)
      .allowsHitTesting(shows)
      .accessibilityHidden(true, isEnabled: !shows)
  }
}
