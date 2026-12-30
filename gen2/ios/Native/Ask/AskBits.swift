import SwiftUI

/// The orb on Ask’s own page. It rises out of the menu as they come, is quick while it looks, and draws in to the side over the answer,
/// where it rests.
struct AskRising: View {
  let phase: AskPhase
  @State private var isUp = false
  @State private var place: CGRect = .zero
  /// They’ve left the page as it is for a while, so nothing on it goes on moving.
  @State private var isIdle = false
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.verticalSizeClass) private var tall

  /// Its room to swell in is a little more than the orb itself.
  private static let orb: CGFloat = 112
  private static let room: CGFloat = 146

  private var across: CGFloat {
    if phase == .answer { return 64 }
    return type.isAccessibilitySize || tall == .compact ? 88 : Self.room
  }
  private var isThere: Bool { isUp || still }
  /// From where it is to where the menu’s own orb is.
  private var away: CGSize {
    guard place.width > 0, let all = Screen.window?.bounds else { return .zero }
    let x: CGFloat = all.midX + min(all.width - 40, 460) / 2 - Room.menu / 2
    return CGSize(width: x - place.midX, height: all.maxY - 54 - place.midY)
  }

  var body: some View {
    AskOrb(size: Self.orb, awake: phase != .answer && !isIdle, busy: phase == .thinking)
      // (drawn once at its largest, and made smaller)
      .scaleEffect(across / Self.room * (isThere ? 1 : 0.4))
      .offset(isThere ? .zero : away)
      .opacity(isThere || place.width > 0 ? 1 : 0)
      .frame(width: across, height: across)
      .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { now in if !isUp { place = now } }
      .padding(.leading, phase == .answer ? -8 : 0)
      .padding(.top, phase == .answer ? -10 : 2)
      .frame(maxWidth: .infinity, alignment: phase == .answer ? .leading : .center)
      .task(id: shows) { await comes() }
      .task(id: Rest(phase: phase, shows: shows)) { await tires() }
  }

  private struct Rest: Equatable {
    let phase: AskPhase
    let shows: Bool
  }

  private func comes() async {
    guard shows else {
      // (once the page has gone, for the next time they come)
      try? await Task.sleep(nanoseconds: 500_000_000)
      if !Task.isCancelled { isUp = false }
      return
    }
    guard phase == .ready, !still else {
      isUp = true
      return
    }
    // (a moment, so that it’s known where it’s going)
    try? await Task.sleep(nanoseconds: 50_000_000)
    guard !Task.isCancelled else { return }
    withAnimation(.spring(response: 0.7, dampingFraction: 0.74)) { isUp = true }
  }

  private func tires() async {
    isIdle = false
    guard phase == .ready, shows else { return }
    try? await Task.sleep(nanoseconds: 60_000_000_000)
    if !Task.isCancelled { isIdle = true }
  }
}

/// What the page is called: in the middle under the orb, or down the side over an answer. Always white, as the lake’s dimmed behind it.
struct AskTitle: View {
  let title: String
  let says: String?
  let isMiddle: Bool
  @ScaledMetric(relativeTo: .title) private var size: CGFloat = 30

  /// A long question of theirs is only there to be known again.
  private var across: CGFloat { isMiddle && title.count > 44 ? size * 0.74 : size }

  var body: some View {
    VStack(alignment: isMiddle ? .center : .leading, spacing: 8) {
      // (theirs is there at once, and an answer comes a word at a time)
      Group { if isMiddle { Text(title) } else { ComingWords(title, by: .words) } }
        .font(.system(size: across, weight: .bold))
        .tracking(-0.7)
        .accessibilityAddTraits(.isHeader)
      if let says, !says.isEmpty {
        Text(says).font(.body).opacity(0.94).contentTransition(.opacity)
      }
    }
    .foregroundStyle(Color.white)
    .shadow(color: Color(red: 0.04, green: 0.05, blue: 0.13).opacity(0.5), radius: 10, y: 1)
    .multilineTextAlignment(isMiddle ? .center : .leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: isMiddle ? .center : .leading)
    .padding(.horizontal, isMiddle ? 12 : 4)
  }
}

/// What could be asked, a line each with a hairline between, straight over the lake.
struct AskLines: View {
  let acts: [Act]
  /// How many things on the page come before it.
  let nth: Int

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Array(acts.enumerated()), id: \.element.id) { at, act in
        VStack(spacing: 0) {
          if at > 0 { Rectangle().fill(Color.white.opacity(0.16)).frame(height: 0.5) }
          AskLine(act: act, at: at)
        }
        .modifier(AskArrives(nth: nth + at))
      }
    }
    .padding(.horizontal, 8)
  }
}

private struct AskLine: View {
  let act: Act
  let at: Int
  @EnvironmentObject private var native: Native
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 18

  var body: some View {
    Button { native.press(act) } label: {
      HStack(spacing: 14) {
        Glyph(act.glyph ?? "search", size: 23).frame(minWidth: 30).opacity(0.9)
        ComingWords(act.label, by: .letters, after: 0.35 + Double(at) * 0.28)
          .font(.system(size: size, weight: .medium))
          .tracking(-0.2)
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
      .foregroundStyle(Color.white)
      .shadow(color: Color(red: 0.04, green: 0.05, blue: 0.13).opacity(0.5), radius: 8, y: 1)
      .padding(.vertical, 10)
      .frame(minHeight: 56)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .accessibilityLabel(act.label)
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
  }
}

/// Words that come as they’d be typed, or one after another as they’d be said. All of them have their room from the start, so nothing under them moves.
struct ComingWords: View {
  enum Step { case letters, words }
  private let ends: [String.Index]
  private let text: String
  private let step: Step
  private let after: Double
  @State private var come = 0
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ text: String, by step: Step, after: Double = 0) {
    self.text = text
    self.step = step
    self.after = after
    ends = step == .letters ? text.indices.map { text.index(after: $0) } : text.indices.filter { text[$0] == " " } + [text.endIndex]
  }

  var body: some View {
    let to = still || come >= ends.count ? text.endIndex : come == 0 ? text.startIndex : ends[come - 1]
    (Text(String(text[..<to])) + Text(String(text[to...])).foregroundColor(.clear))
      .accessibilityLabel(text)
      .task(id: shows) { await comes() }
  }

  private func comes() async {
    guard shows, !still, come < ends.count else { return }
    try? await Task.sleep(nanoseconds: UInt64(after * 1_000_000_000))
    while !Task.isCancelled, come < ends.count {
      come += 1
      try? await Task.sleep(nanoseconds: step == .letters ? 24_000_000 : 62_000_000)
    }
  }
}

/// What they asked, at the side they say things from.
struct AskedWords: View {
  let text: String

  var body: some View {
    Text(text)
      .font(.body.weight(.medium))
      .multilineTextAlignment(.leading)
      .foregroundStyle(Glow.onAccent)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, 16)
      .padding(.vertical, 11)
      .background(Glow.accent, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
      .padding(.leading, 64)
      .frame(maxWidth: .infinity, alignment: .trailing)
      .accessibilityLabel("You asked: \(text)")
  }
}

/// A quiet way to stop, only as wide as its word.
struct AskStops: View {
  let acts: [Act]
  @EnvironmentObject private var native: Native

  var body: some View {
    HStack(spacing: 8) {
      ForEach(acts) { act in
        Button { native.press(act) } label: {
          Text(act.label)
            .font(.subheadline.weight(.semibold))
            .foregroundStyle(Color.white)
            .padding(.horizontal, 24)
            .padding(.vertical, 8)
            .frame(minHeight: Look.tap)
            .glass(22, live: true)
        }
        .buttonStyle(Pressing())
        .disabled(act.off == true)
      }
    }
  }
}

/// Comes up into its place, after those before it. There at once for someone who asked for less motion.
struct AskArrives: ViewModifier {
  let nth: Int
  @State private var here = false
  @Environment(\.accessibilityReduceMotion) private var still

  private var isHere: Bool { here || still }

  func body(content: Content) -> some View {
    content
      .scaleEffect(isHere ? 1 : 0.97)
      .opacity(isHere ? 1 : 0)
      .offset(y: isHere ? 0 : 22)
      .onAppear {
        guard !here else { return }
        let way: Animation? = still ? nil : Animation.spring(response: 0.55, dampingFraction: 0.82).delay(min(0.7, Double(nth) * 0.09))
        withAnimation(way) { here = true }
      }
  }
}

/// The lake a little darker behind Ask, for white words anywhere on it: more of it in broad day, and as they scroll.
struct AskDusk: View {
  let isBright: Bool
  @EnvironmentObject private var stage: Stage
  @Environment(\.colorSchemeContrast) private var contrast

  private var much: Double { min(0.88, (isBright ? 0.55 : 0.34) + stage.veil * 0.12 + (contrast == .increased ? 0.2 : 0)) }

  var body: some View {
    Color(red: 0.05, green: 0.05, blue: 0.13)
      .opacity(much)
      // (wider than the page, so that no edge of it’s seen as the page goes aside)
      .padding(.horizontal, -400)
      .ignoresSafeArea()
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

/// Ask’s page scrolls as the others do (PageScroll), without a title of its own at the top: the orb’s there.
struct AskScroll<Inside: View>: View {
  private let inside: Inside
  @State private var offset: Double = 0
  /// Where they last turned round, for the menu to draw in and come back by.
  @State private var turned: Double = 0
  @State private var position = ScrollPosition(edge: .top)
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(@ViewBuilder _ inside: () -> Inside) {
    self.inside = inside()
  }

  var body: some View {
    GeometryReader { room in
      ScrollView {
        VStack(spacing: 14) { inside }
          .padding(.horizontal, Room.side)
          .padding(.bottom, 12)
          .frame(minHeight: room.size.height, alignment: .top)
          .frame(maxWidth: Room.widest)
          .frame(maxWidth: .infinity)
      }
      .scrollIndicators(.hidden)
      .scrollDismissesKeyboard(.interactively)
      .scrollPosition($position)
      .onScrollGeometryChange(for: Double.self) { scroll in
        // (in steps, as the window’s told of each; a bounce at either end isn’t scrolling)
        let end = max(0, scroll.contentSize.height + scroll.contentInsets.top + scroll.contentInsets.bottom - scroll.containerSize.height)
        return (min(end, max(0, Double(scroll.contentOffset.y + scroll.contentInsets.top))) / 12).rounded() * 12
      } action: { _, now in
        offset = now
        tell()
        if shows { turned = stage.reads(to: now, since: turned) }
      }
    }
    .onChange(of: shows, initial: true) { _, _ in tell() }
    .onChange(of: stage.toTop) { _, _ in
      if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .top) } }
    }
  }

  private func tell() {
    guard shows else { return }
    let step = (min(1, max(0, offset / 260)) * 10).rounded() / 10
    if stage.veil != step { stage.veil = step }
    let up = step > 0.55
    if stage.sheetUp != up { stage.sheetUp = up }
  }
}
