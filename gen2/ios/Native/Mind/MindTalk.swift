import SwiftUI
import UIKit

/// Talking to Ask: held for as long as they speak, or pressed once to begin and once to ask. It knows when to ask and when to stop; Hearing does the hearing.
@MainActor @Observable final class MindTalk {
  static let shared = MindTalk()
  enum How { case none, held, tapped }

  private(set) var how = How.none
  /// The finger’s slid away: letting go there stops it.
  private(set) var isAway = false
  /// The box to type in is open on an answer, where it isn’t always.
  var types = false
  /// The cursor’s in the line, with the keyboard up.
  var isIn = false
  /// The cursor’s in something it’s written, by that block’s id: the slot says “Done”.
  var note: String?
  /// The text’s so large that gold and the line would have too much of the screen: gold’s the last thing on the page, and the line alone stays at the foot.
  var goldInPage = false
  /// There’s something in the line that hasn’t been asked: gold’s away until it has been, or it’s cleared.
  var hasWords = false
  /// What they’ve said has just gone to the page, which hasn’t shown it yet. Gold doesn’t come back for that moment.
  private(set) var isSent = false
  /// How much taller the line is than it comes, for what’s being typed in it.
  var grown: CGFloat = 0
  /// Where what’s typed is kept until it’s asked.
  static let typed = "/ask say"
  /// They’ve gone to take or choose a picture, with what’s typed to go with it.
  @ObservationIgnored var shows = false
  /// Goes up as what’s in the line has gone with a picture, for the line to be empty again.
  private(set) var spent = 0
  /// They’ve finished, and it’s on its way.
  private(set) var isAsking = false
  /// Goes up as each question’s asked, to be felt.
  private(set) var asked = 0
  @ObservationIgnored private var turn = 0
  @ObservationIgnored private var wasAtTop = true
  /// The page is kept where it is by a finger on the orb.
  @ObservationIgnored private var isKeeping = false
  @ObservationIgnored private var sends = 0

  /// Which made-up page it is, for its picture. (nil in an app anybody has)
  private static let gallery: String? = {
    #if DEBUG
      return UserDefaults.standard.string(forKey: "IFGallery")
    #else
      return nil
    #endif
  }()
  /// Somebody talking, on the page from before and on one with the line.
  static let madeUp: Bool = gallery == "mind-hear" || gallery == "talk-3"
  /// And somebody typing.
  static let typedUp: String? = gallery == "talk-2" ? "What about nine" : nil
  private static let said = gallery == "talk-3" ? (text: "That’s early. A shorter one?", settled: 28) : (text: "Ada’s coming on Saturday, can I still get my long ride in", settled: 25)
  private static let loud: [Float] = (0..<28).map { n in
    let at = Double(n), fast: Double = abs(sin(at * 0.9)), slow: Double = 0.5 + 0.5 * abs(cos(at * 0.37))
    return Float(0.12 + 0.5 * fast * slow)
  }

  var isOn: Bool { how != .none || Self.madeUp }
  var text: String { Self.madeUp ? Self.said.text : Hearing.shared.text }
  var settled: Int { Self.madeUp ? Self.said.settled : Hearing.shared.settled }
  var level: [Float] { Self.madeUp ? Self.loud : Hearing.shared.level }
  /// It isn’t hearing them quite yet, or has just stopped.
  var isWaiting: Bool { !Self.madeUp && Hearing.shared.state != .on }

  /// What they’re at, for the foot.
  var hands: MindFootNow.Hands { isOn ? .talks : isIn ? .types : note != nil ? .note : .rest }
  /// What the foot is just now, on a screen this tall and with text this much larger than it comes. Nil where the page has no line.
  func foot(_ mind: MindPart?, tall: CGFloat, text: CGFloat, isLargest: Bool) -> MindFootNow? {
    guard let mind, mind.hasLine else { return nil }
    return MindFootNow.of(mind, hands: hands, hasWords: hasWords, isSent: isSent, holdsGold: FootLine.holdsGold(tall: Double(tall), text: Double(text), isLargest: isLargest))
  }
  /// They’ve asked something. The page has it in a moment; if it never says so, what was there comes back.
  func sent() {
    // (asked by itself, so they thought better of the picture)
    shows = false
    sends += 1
    let mine = sends
    isSent = true
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 1_600_000_000)
      if sends == mine { isSent = false }
    }
  }
  /// The page has changed, so it has it.
  func reached() { if isSent { isSent = false } }

  /// A finger’s down on the orb, or they’ve begun to type: what it’ll need is got ready, in case.
  func touched() { Mind.shared.ready() }

  func hold(on path: String) {
    guard how == .none, Hearing.can else { return }
    // (the page isn’t pulled down by a finger that’s holding the orb)
    wasAtTop = Stage.shared.isAtTop
    isKeeping = true
    Stage.shared.isAtTop = false
    begin(.held, path)
  }
  /// It can be pulled down again. (A page that’s come since has said so for itself.)
  private func letsPage() {
    guard isKeeping else { return }
    isKeeping = false
    if !Stage.shared.isAtTop { Stage.shared.isAtTop = wasAtTop }
  }
  func slid(_ by: CGSize) {
    guard how == .held else { return }
    let now = MindHold.isAway(Double(by.width), Double(by.height))
    if now != isAway { isAway = now }
  }
  /// The finger’s gone. `cancelled` where the phone took it away.
  func letGo(cancelled: Bool) {
    // (it may have stopped listening by itself before the finger went)
    letsPage()
    guard how == .held else { return }
    switch MindHold.left(isAway: isAway, isCancelled: cancelled, isStarting: Hearing.shared.state == .starting) {
    case .waits: early()
    case .stops: stop()
    // (the last words may still be on their way, or all of them: Hearing waits for those, and says so if nothing came)
    case .asks: ask()
    }
  }

  /// Let go before it could hear anything: the first time, iOS asks whether it may, which takes the finger off the orb. Hearing says when it’s ready.
  private func early() {
    end()
    let mine = turn
    Task { @MainActor in
      await Hearing.shared.finish()
      while turn == mine, Hearing.shared.state != .off { try? await Task.sleep(nanoseconds: 200_000_000) }
      if turn == mine { explain() }
    }
  }

  /// Pressed once to begin, and again to ask.
  func tap(on path: String) {
    switch how {
    case .none: if Hearing.can { begin(.tapped, path) }
    // (pressed again before it could hear anything, they’ve thought better of it)
    case .tapped: if isAsking { break } else if Hearing.shared.state == .starting { stop() } else { ask() }
    case .held: break
    }
  }

  /// The picture’s being asked about, and so is what was typed for it.
  func showed() {
    guard shows else { return }
    shows = false
    spent += 1
    Drafts.shared[Self.typed] = nil
    types = false
  }

  /// It’s begun to look into something: a picture, if that’s what they typed to go with one.
  func looks(into asked: String?) {
    guard shows, MindSaidSums.wentWith(Drafts.shared[Self.typed] ?? "", asked: asked) else { return }
    showed()
  }
  /// What’s in the line, to go with a picture that’s asked for anywhere else: the corner, or the row over the line. Nil for anything that isn’t one, and on a page without the line, whose box sends its own.
  func words(for id: String) -> String? {
    guard id.hasPrefix("eye:"), Native.shared.papers["/ask"]?.mind?.hasLine == true, let typed = Typed.sends(Drafts.shared[Self.typed] ?? "") else { return nil }
    shows = true
    return typed
  }

  func stop() {
    letsPage()
    guard how != .none else { return }
    end()
    Hearing.shared.cancel()
  }

  private func begin(_ now: How, _ path: String) {
    turn += 1
    let mine = turn
    isAway = false
    types = false
    // (the keyboard goes as they talk. What’s typed stays in the line for afterwards)
    isIn = false
    // (a note they were putting right is kept as they left it)
    note = nil
    how = now
    Hearing.shared.why = nil
    Task { @MainActor in
      await Hearing.shared.start(on: path)
      guard turn == mine else { return }
      await watch(mine)
    }
  }

  /// Until it’s over: it may end by itself, and whoever only pressed has nothing to let go of.
  private func watch(_ mine: Int) async {
    var last = text, since = Date()
    while turn == mine, how != .none {
      let state = Hearing.shared.state
      if state == .off {
        end()
        return explain()
      }
      if text != last {
        last = text
        since = Date()
      }
      if how == .tapped, state == .on {
        switch MindHold.next(said: MindHold.said(text), quiet: Date().timeIntervalSince(since)) {
        case .goesOn: break
        case .asks: return ask()
        }
      }
      try? await Task.sleep(nanoseconds: 120_000_000)
    }
  }

  /// Its words stay up until they’ve been taken. With none yet, it isn’t felt as asked until there are some.
  private func ask() {
    guard !isAsking else { return }
    turn += 1
    isAsking = true
    let mine = turn, isSaid = MindHold.said(text)
    if isSaid { asked += 1 }
    Task { @MainActor in
      await Hearing.shared.finish()
      guard turn == mine else { return }
      if !isSaid, MindHold.said(text) { asked += 1 }
      if MindHold.said(text) { sent() }
      end()
      explain()
    }
  }
  /// Why it didn’t, where there’s something to say about it.
  private func explain() {
    guard let why = Hearing.shared.why else { return }
    Native.shared.said = Native.Said(text: why)
    Hearing.shared.why = nil
  }
  private func end() {
    turn += 1
    how = .none
    isAway = false
    isAsking = false
  }
}

/// What they’re saying, large at the foot of a page that’s dimmed behind it. What’s settled is white, and what may still change is softer.
struct MindHearing: View {
  /// How much room the menu has under it.
  let foot: CGFloat
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityReduceTransparency) private var solid
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 36

  private var talk: MindTalk { MindTalk.shared }

  var body: some View {
    ZStack(alignment: .bottomLeading) {
      LinearGradient(
        stops: [.init(color: MindInks.shade.opacity(solid ? 0.9 : 0.4), location: 0), .init(color: MindInks.shade.opacity(solid ? 0.95 : 0.66), location: 0.45), .init(color: MindInks.shade.opacity(0.96), location: 0.85), .init(color: MindInks.shade.opacity(0.98), location: 1)],
        startPoint: .top, endPoint: .bottom)
        .padding(.horizontal, -200)
        .padding(.bottom, -120)
        .contentShape(Rectangle())
        // (pressed anywhere else, it stops)
        .onTapGesture { if talk.how == .tapped || talk.isAsking { talk.stop() } }
        .accessibilityHidden(true)
      words
        .frame(maxWidth: Room.widest, alignment: .leading)
        .padding(.horizontal, 24)
        .padding(.bottom, foot + 30)
        .opacity(talk.isAway ? 0.4 : 1)
        .animation(.easeOut(duration: 0.2), value: talk.isAway)
        .allowsHitTesting(false)
    }
    .environment(\.colorScheme, .dark)
    .accessibilityAction(.escape) { talk.stop() }
  }

  private var words: some View {
    let text = talk.text, parts = MindHold.parts(text, settled: talk.settled), isAny = MindHold.said(text)
    return VStack(alignment: .leading, spacing: 14) {
      Group {
        if isAny {
          Text("\(Text(parts.settled).foregroundStyle(Color.white))\(Text(parts.rest).foregroundStyle(Color.white.opacity(0.62)))")
        } else { Text(talk.isWaiting ? "One moment" : "Listening").foregroundStyle(Color.white.opacity(0.62)) }
      }
      .font(.system(size: min(size, 60), weight: .bold))
      .tracking(-0.8)
      // (what was said last is what’s seen, where there’s more than there’s room for)
      .lineLimit(8)
      .truncationMode(.head)
      .minimumScaleFactor(0.6)
      .contentTransition(.opacity)
      .animation(still ? nil : .easeOut(duration: 0.18), value: text)
      Text(hint).font(.subheadline.weight(.medium)).foregroundStyle(Color.white.opacity(0.8)).contentTransition(.opacity)
    }
    .accessibilityElement(children: .combine)
  }

  private var hint: String {
    if talk.isAsking { return "Asking" }
    if talk.how == .tapped { return "Press the orb when you’ve finished" }
    return talk.isAway ? "Let go to forget it" : "Let go to ask"
  }
}

/// Their voice, as it’s heard. Only this is drawn again as it changes.
struct MindWave: View {
  var count = 28
  var wide: CGFloat = 3.2
  var gap: CGFloat = 3.5
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let bars = still ? Array(repeating: 0.3, count: count) : MindHold.bars(MindTalk.shared.level, count: count)
    HStack(spacing: gap) {
      ForEach(0..<count, id: \.self) { n in
        Capsule().fill(Color.white).frame(width: wide, height: 34).scaleEffect(y: CGFloat(bars[n]))
      }
    }
    .animation(still ? nil : .linear(duration: 0.1), value: bars)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .accessibilityHidden(true)
  }
}
