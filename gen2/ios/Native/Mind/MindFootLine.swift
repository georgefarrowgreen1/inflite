import SwiftUI
import UIKit

/// What they’re typing in the line. It’s kept until it’s asked or cleared, whatever page they go to meanwhile.
@MainActor @Observable final class MindTyped {
  var text = ""
  /// Goes up as each is asked, to be felt.
  private(set) var sent = 0
  /// What’s just been asked, on its way up to stand over the title.
  private(set) var risen: Risen?
  struct Risen: Equatable, Identifiable {
    let id: Int
    let words: String
  }
  /// How many lines there are with this in them: one goes as the next comes, now and then.
  @ObservationIgnored private var lines = 0

  private var talk: MindTalk { MindTalk.shared }
  var asks: String? { Typed.sends(text) }

  func comes() {
    lines += 1
    text = Drafts.shared[MindTalk.typed] ?? MindTalk.typedUp ?? ""
    tells()
    if MindTalk.typedUp != nil { talk.isIn = true }
  }
  func goes() {
    lines -= 1
    guard lines <= 0 else { return }
    talk.isIn = false
    talk.hasWords = false
    talk.grown = 0
  }
  private func tells() {
    let now = asks != nil
    guard talk.hasWords != now else { return }
    // (the page has a little more room, or a little less)
    withAnimation(UIAccessibility.isReduceMotionEnabled ? nil : Animation.small) { talk.hasWords = now }
  }

  /// It’s different by a letter, a word or a paste. True where that was Return, which asks it.
  func changed(_ now: String, was: String) -> Bool {
    if let words = FootTyped.returned(now, was: was) {
      text = words
      return asks != nil
    }
    if now.count > FootTyped.most { text = String(now.prefix(FootTyped.most)) }
    Drafts.shared[MindTalk.typed] = text.isEmpty ? nil : text
    tells()
    return false
  }
  func forget() {
    text = ""
    Drafts.shared[MindTalk.typed] = nil
    tells()
  }
  func ask(_ native: Native, field: String) {
    guard let words = asks else { return }
    native.press(field, value: words)
    // (it’s been said of what’s held, which goes back as the answer comes)
    MindHolds.shared.shut()
    talk.sent()
    sent += 1
    risen = Risen(id: sent, words: words)
    talk.isIn = false
    forget()
  }
  func isUp(_ its: Risen) { if risen == its { risen = nil } }
}

/// What’s in the line: a cursor and what it says; or what they’re typing; or their voice. Its glass is the menu’s own, and what’s at its end is the orb’s (PageMenu).
struct MindLineInside: View {
  let saying: MindSaying
  let line: MindFootNow.Line
  let field: String
  let typed: MindTyped
  /// How wide the screen is.
  let wide: CGFloat
  @FocusState private var isIn: Bool
  @State private var coming: Task<Void, Never>?
  @ScaledMetric(relativeTo: .body) private var text: CGFloat = 100
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var talk: MindTalk { MindTalk.shared }
  private var isTalking: Bool { line == .talks }
  private var isTyping: Bool { if case .types = line { true } else { false } }
  private var hasWords: Bool { !typed.text.isEmpty }
  /// ✕ only ever means that what they’re saying is forgotten.
  private var hasCross: Bool { isTalking || isTyping || hasWords }
  private var size: CGFloat { CGFloat(FootLine.size(wide: Double(wide), text: Double(text) / 100)) }
  /// The line’s as tall as ever with one line of words in it, however large they are.
  private var above: CGFloat { max(6, (Room.menu - size * 1.22) / 2 - 0.5) }

  var body: some View {
    HStack(alignment: .bottom, spacing: 0) {
      start
      middle
      // (the orb’s here, and what goes with it, over the line and not in it)
      Color.clear.frame(width: CGFloat(FootLine.capsule(wide: Double(wide)) + FootLine.capsuleIn), height: Room.menu).allowsHitTesting(false)
    }
    // (anywhere on it that isn’t something else to press puts the cursor there)
    .background { Color.clear.contentShape(Rectangle()).onTapGesture { if !isTalking { isIn = true } } }
    .background { keys }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.small, value: hasCross)
    .animation(.easeInOut(duration: 0.2), value: isTalking)
    .onAppear {
      typed.comes()
      if talk.isIn { comesIn() }
    }
    .onDisappear {
      coming?.cancel()
      typed.goes()
    }
    .onChange(of: typed.text) { was, now in if typed.changed(now, was: was) { typed.ask(native, field: field) } }
    .onChange(of: isIn) { was, now in
      if talk.isIn != now { talk.isIn = now }
      // (it’s got ready while they type, as it is while they talk)
      if now, !was { talk.touched() }
    }
    .onChange(of: talk.isIn) { _, now in if now { comesIn() } else { leaves() } }
    .onChange(of: talk.spent) { _, _ in typed.forget() }
  }

  /// Something else said to put the cursor here. The phone may not, while a sheet’s still going, so it’s asked again; and if it never does, nobody’s typing.
  private func comesIn() {
    guard !isIn else { return }
    coming?.cancel()
    coming = Task { @MainActor in
      for _ in 0..<4 {
        isIn = true
        try? await Task.sleep(nanoseconds: 250_000_000)
        if Task.isCancelled || isIn { return }
      }
      talk.isIn = false
    }
  }

  private func leaves() {
    coming?.cancel()
    if isIn { isIn = false }
  }

  private var start: some View {
    ZStack(alignment: .leading) {
      if hasCross {
        Button(action: forgets) {
          Image(systemName: "xmark")
            .font(.system(size: 18, weight: .semibold))
            .foregroundStyle(Color.white)
            // (their finger’s slid away, so letting go there does this)
            .scaleEffect(talk.isAway && !still ? 1.35 : 1)
            .animation(.easeOut(duration: 0.2), value: talk.isAway)
            .frame(width: CGFloat(FootLine.typed) - 6, height: Room.menu)
            .padding(.leading, 6)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.88))
        .accessibilityLabel(isTalking ? "Stop listening" : hasWords ? "Clear what you’ve typed" : "Stop typing")
        .accessibilitySortPriority(2)
        .transition(.opacity)
      } else { MindCursor(wide: wide).allowsHitTesting(false).transition(.opacity) }
    }
    .frame(width: hasCross ? CGFloat(FootLine.typed) : MindCursor.across(wide), height: Room.menu, alignment: .leading)
  }

  private func forgets() {
    if isTalking { return talk.stop() }
    coming?.cancel()
    typed.forget()
    isIn = false
  }

  private var middle: some View {
    ZStack(alignment: .leading) {
      write
      if !hasWords, !isTalking { MindLineWords(saying: saying, wide: wide).opacity(isTyping ? 0.66 : 1).allowsHitTesting(false).accessibilityHidden(true).transition(.opacity) }
      if isTalking { voice.transition(.opacity) }
    }
    .frame(maxWidth: .infinity, minHeight: Room.menu, alignment: .leading)
    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { now in
      let more = max(0, now - Room.menu)
      if talk.grown != more { talk.grown = more }
    }
  }

  /// It’s always there, so that the cursor comes the moment it’s pressed.
  private var write: some View {
    TextField("", text: Binding(get: { typed.text }, set: { typed.text = $0 }), prompt: Text(verbatim: ""), axis: .vertical)
      .font(.system(size: size, weight: .medium))
      .foregroundStyle(Color.white)
      .tint(Color.white)
      .lineLimit(isTyping ? 1...4 : 1...1)
      .submitLabel(.go)
      .focused($isIn)
      .padding(.vertical, above)
      .padding(.trailing, 6)
      .opacity(isTalking ? 0 : 1)
      .allowsHitTesting(!isTalking)
      .accessibilityHidden(true, isEnabled: isTalking)
      .accessibilityLabel(saying.words)
      .accessibilitySortPriority(2)
  }

  /// As many bars as there’s room for, up to those drawn.
  private var voice: some View {
    let room = FootLine.room(wide: Double(wide), hasCross: true), each = 7.9
    return MindWave(count: max(6, min(25, Int(room / each))), wide: 3.7, gap: 4.2)
      .frame(height: Room.menu)
      .opacity(talk.isAway ? 0.35 : talk.isWaiting ? 0.5 : 1)
      .animation(.easeOut(duration: 0.2), value: talk.isAway)
      .allowsHitTesting(false)
  }

  /// ⌘ and Return asks too, on a keyboard that has them.
  @ViewBuilder private var keys: some View {
    if isIn {
      Button("Ask") { typed.ask(native, field: field) }
        .keyboardShortcut(.return, modifiers: .command)
        .opacity(0)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
  }
}

/// The still, thin cursor that says it’s somewhere to write. The phone’s own takes its place, and blinks, once the keyboard’s up.
struct MindCursor: View {
  let wide: CGFloat
  /// From the line’s start to its words.
  static func across(_ wide: CGFloat) -> CGFloat { CGFloat(FootLine.lead(wide: Double(wide)) + FootLine.cursor + FootLine.after) }

  var body: some View {
    Capsule()
      .fill(Color.white.opacity(0.9))
      .frame(width: CGFloat(FootLine.cursor), height: 25)
      .padding(.leading, CGFloat(FootLine.lead(wide: Double(wide))))
      .frame(width: Self.across(wide), height: Room.menu, alignment: .leading)
      .accessibilityHidden(true)
  }
}

/// What the line says, in the longest way that fits. It’s never cut short.
struct MindLineWords: View {
  let saying: MindSaying
  let wide: CGFloat
  @ScaledMetric(relativeTo: .body) private var text: CGFloat = 100
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let ways = Array(FootLine.ways(saying, isLargest: type.isAccessibilitySize).enumerated())
    ViewThatFits(in: .horizontal) {
      ForEach(ways, id: \.offset) { way in
        Text(way.element)
          .font(.system(size: CGFloat(FootLine.size(wide: Double(wide), text: Double(text) / 100)), weight: .medium))
          .tracking(-0.2)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
    }
    .foregroundStyle(Color.white.opacity(0.94))
  }
}

/// Their own words, left in it.
struct MindLeft: View {
  let words: String
  let wide: CGFloat
  @ScaledMetric(relativeTo: .body) private var text: CGFloat = 100

  var body: some View {
    Text(words)
      .font(.system(size: CGFloat(FootLine.size(wide: Double(wide), text: Double(text) / 100)), weight: .medium))
      .foregroundStyle(Color.white)
      .lineLimit(1)
      .padding(.trailing, 8)
  }
}

/// The sign beside the orb, in the soft capsule that has both in it: one place to press. It glows gold while it hears them.
struct MindSign: View {
  let name: String
  let wide: CGFloat
  let glows: Bool

  var body: some View {
    let across = CGFloat(FootLine.capsule(wide: Double(wide))), high = CGFloat(FootLine.capsuleHigh), middle = CGFloat(FootLine.sign(wide: Double(wide)))
    Capsule()
      .fill(Color.white.opacity(0.2))
      .overlay(alignment: .leading) {
        Image(systemName: name)
          .font(.system(size: 19, weight: .semibold))
          .foregroundStyle(Color.white)
          .contentTransition(.symbolEffect(.replace))
          .frame(width: middle * 2, height: high)
      }
      .frame(width: across, height: high)
      .background { MindGlowing(isOn: glows) }
      .accessibilityHidden(true)
  }
}

/// The halo that’s round the menu’s orb, round the whole of the capsule.
private struct MindGlowing: View {
  let isOn: Bool
  @State private var isWide = false
  @Environment(\.accessibilityReduceMotion) private var still

  private static let light = Color(red: 1, green: 0.84, blue: 0.63)

  var body: some View {
    ZStack {
      Capsule().fill(MindInks.sun.opacity(0.5)).padding(-7).blur(radius: 13).opacity(isWide || still ? 1 : 0.65)
      Capsule().stroke(Self.light.opacity(0.22), lineWidth: 5).padding(-4)
      Capsule().stroke(Self.light.opacity(0.85), lineWidth: 2).padding(-1)
    }
    .opacity(isOn ? 1 : 0)
    .animation(.easeInOut(duration: 0.3), value: isOn)
    .onChange(of: isOn, initial: true) { _, now in
      guard now, !still else { return isWide = false }
      withAnimation(.easeInOut(duration: 1.3).repeatForever(autoreverses: true)) { isWide = true }
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// What they’ve just asked goes up from the line as it empties, to stand over the title.
struct MindSends: View {
  let typed: MindTyped
  let wide: CGFloat

  var body: some View {
    ZStack { if let its = typed.risen { MindRising(its: its, wide: wide, over: { typed.isUp(its) }).id(its.id) } }
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

private struct MindRising: View {
  let its: MindTyped.Risen
  let wide: CGFloat
  let over: () -> Void
  @State private var isUp = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    MindLeft(words: its.words, wide: wide)
      .padding(.leading, CGFloat(FootLine.typed))
      .frame(maxWidth: .infinity, minHeight: Room.menu, alignment: .leading)
      .offset(y: isUp && !still ? -34 : 0)
      .opacity(isUp ? 0 : 1)
      .task {
        withAnimation(.easeOut(duration: 0.25)) { isUp = true }
        try? await Task.sleep(nanoseconds: 350_000_000)
        over()
      }
  }
}

/// What they’re saying, over the line. The page stays where it is behind it, and it’s dark only behind these words. What’s settled is white, and what may still change is softer.
struct MindSpoken: View {
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityReduceTransparency) private var solid
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 30

  private var talk: MindTalk { MindTalk.shared }
  private static let fades: CGFloat = 90

  var body: some View {
    ZStack(alignment: .bottomLeading) {
      // (pressed anywhere else, it stops)
      Color.clear.contentShape(Rectangle()).onTapGesture { if talk.how == .tapped || talk.isAsking { talk.stop() } }.accessibilityHidden(true)
      words
        .frame(maxWidth: Room.widest, alignment: .leading)
        .padding(.horizontal, 24)
        .padding(.bottom, Room.menu + CGFloat(FootLine.gap))
        .frame(maxWidth: .infinity, alignment: .leading)
        .background { dark }
        .allowsHitTesting(false)
    }
    .environment(\.colorScheme, .dark)
    .accessibilityAction(.escape) { talk.stop() }
  }

  private var dark: some View {
    let much = solid ? 0.95 : 0.82
    return VStack(spacing: 0) {
      LinearGradient(colors: [MindInks.shade.opacity(0), MindInks.shade.opacity(much)], startPoint: .top, endPoint: .bottom).frame(height: Self.fades)
      MindInks.shade.opacity(much)
    }
    .padding(.top, -Self.fades)
    .padding(.horizontal, -200)
    .padding(.bottom, -120)
    .accessibilityHidden(true)
  }

  private var words: some View {
    let text = talk.text, parts = MindHold.parts(text, settled: talk.settled), isAny = MindHold.said(text)
    return Group {
      if isAny {
        Text("\(Text(parts.settled).foregroundStyle(Color.white))\(Text(parts.rest).foregroundStyle(Color.white.opacity(0.62)))")
      } else { Text(talk.isWaiting ? "One moment" : "Listening").foregroundStyle(Color.white.opacity(0.62)) }
    }
    .font(.system(size: min(size, 44), weight: .bold))
    .tracking(-0.8)
    // (what was said last is what’s seen, where there’s more than there’s room for)
    .lineLimit(4)
    .truncationMode(.head)
    .contentTransition(.opacity)
    .mindShade()
    .animation(still ? nil : .easeOut(duration: 0.18), value: text)
    .opacity(talk.isAway ? 0.4 : 1)
    .animation(.easeOut(duration: 0.2), value: talk.isAway)
    .accessibilityHint(hint)
  }

  private var hint: String {
    if talk.isAsking { return "Asking" }
    if talk.how == .tapped { return "Press Ask when you’ve finished" }
    return talk.isAway ? "Let go to forget it" : "Let go to ask"
  }
}
