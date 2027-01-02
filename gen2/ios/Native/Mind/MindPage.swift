import Accessibility
import SwiftUI

/// Ask’s answer: a page made for what they asked, drawn and not only written. Its picture’s kept from when it looks until it’s done, and only what’s changed moves.
struct MindPage: View {
  let paper: Paper
  let mind: MindPart
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  private var ground: MindSums.Ground { MindSums.ground(mind, isLake: paper.look == .full) }
  private var isReady: Bool { mind.state == .ready }
  private var pic: String? { if case .photo(let photo) = mind.picture { photo.pic } else { nil } }
  /// (with the line there’s no box: that’s at the foot of every page, and so in the page’s safe area)
  private var isTyping: Bool { !mind.hasLine && (isReady || MindTalk.shared.types) }
  private var looks: MindLooks { !mind.hasLine ? .before : MindSaidSums.isKept(mind) ? .kept : .line }
  @State private var spots = MindSpots()

  var body: some View {
    page
      .modifier(MindTells(mind: mind))
      .modifier(MindOpens(mind: mind))
  }

  private var page: some View {
    MindScroll(isLake: ground == .lake, spots: mind.hasLine ? spots : nil, hasLit: mind.hasLit) { room in
      if isReady { MindReady(mind: mind, tall: room.tall) } else { MindAnswered(mind: mind, ground: ground, room: room) }
    }
    .background { MindGround(ground: ground, picture: mind.picture, isBright: SceneSums.isBright(paper.scene), hasLine: mind.hasLine) }
    .animation(still ? .easeInOut(duration: 0.2) : .easeInOut(duration: 0.45), value: ground)
    .safeAreaInset(edge: .bottom, spacing: mind.hasLine ? 0 : 8) {
      if isTyping, let field = mind.pill.field {
        MindBox(field: field, hint: isReady ? "Ask anything" : "Ask something else", isOpened: !isReady)
          .transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity))
      }
    }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: isTyping)
    .environment(\.paperLook, paper.look)
    .environment(\.mindLooks, looks)
    .environment(\.mindActs, MindSaidSums.opened(paper.acts ?? []))
    .environment(\.mindSpots, spots)
    // (the lake’s dimmed here at any hour, so what’s over it is always as it is after dark)
    .environment(\.colorScheme, .dark)
    .accessibilityAction(.magicTap) { MindTalk.shared.tap(on: "/ask") }
    // (asked from the end of a long answer: the next begins at its top. With the line, what they’re reading stays while it looks, and it’s the next title that’s gone up to)
    .onChange(of: mind.state) { _, now in if now == .look, shows, !mind.hasLine || mind.title == nil { stage.toTop += 1 } }
    .onChange(of: mind.title) { was, now in if mind.hasLine, shows, !stage.isAtTop, MindSaidSums.isAnother(was, now) { stage.toTop += 1 } }
    // (what they typed to go with a picture has gone with it; until then it’s still theirs, as they may think better of the picture)
    .onChange(of: pic) { _, now in if now != nil, mind.state == .look { MindTalk.shared.showed() } }
    // (with the line the page they said it on stays while it looks, and the picture with that: so it’s by their own words that it’s known)
    .onChange(of: mind.state) { _, now in if now == .look, mind.hasLine { MindTalk.shared.looks(into: mind.asked) } }
    .onChange(of: mind.asked) { _, now in if mind.state == .look, mind.hasLine { MindTalk.shared.looks(into: now) } }
  }
}

/// What a page says of its own places, so that what’s lit can be kept in sight.
enum MindPlace { static let page = "a page of Ask’s" }
@MainActor final class MindSpots {
  /// Where the first thing that’s lit ends, from the top of the page. (Kept, and not watched)
  var lit: CGFloat?
}
extension EnvironmentValues { @Entry var mindSpots: MindSpots? = nil }

extension MindPart {
  /// There’s something among its rows that would go in.
  fileprivate var hasLit: Bool { !MindSaidSums.isKept(self) && blocks.contains { block in if case .rows(let its) = block.what { its.contains { $0.new == true } } else { false } } }
}

/// What’s been said so far, over the page: only over the one that shows, and never over another sheet.
private struct MindOpens: ViewModifier {
  let mind: MindPart
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows

  func body(content: Content) -> some View {
    let so = MindSoFar.shared, can: Bool = shows && mind.hasLine && mind.said != nil
    content
      .sheet(isPresented: Binding(get: { can && so.isOpen }, set: { so.isOpen = $0 })) {
        MindSaidSheet(mind: mind).environment(native).environment(Stage.shared)
      }
      // (gone to another page, begun afresh, or something else is over it: it doesn’t come back by itself)
      .onChange(of: can) { _, now in if !now { so.isOpen = false } }
      .onChange(of: so.isOpen) { _, now in if now, !can { so.isOpen = false } }
      .onChange(of: native.over == nil) { _, none in if !none { so.isOpen = false } }
      .onDisappear { so.isOpen = false }
  }
}

/// How large the page is, and what’s kept clear at its top.
struct MindRoom {
  let wide: CGFloat
  /// Between the bars.
  let tall: CGFloat
  let top: CGFloat
}

/// Nothing’s been asked: what waits for them, and what they could ask, by the thumb with the lake over it.
private struct MindReady: View {
  let mind: MindPart
  let tall: CGFloat
  @Environment(\.mindLooks) private var looks

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      MindHead(mind: mind, isOver: true).padding(.top, 14)
      Spacer(minLength: 28)
      ForEach(mind.blocks) { MindBlockView(block: $0) }
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(mind.openers.enumerated()), id: \.element.id) { nth, act in MindOpener(act: act).modifier(MindArrives(nth: nth + mind.blocks.count, apart: 0.07)) }
      }
      .padding(.horizontal, Room.side)
    }
    .padding(.horizontal, looks == .before ? 0 : MindAnswered.more)
    .padding(.bottom, looks == .before ? 8 : 20)
    .frame(minHeight: tall, alignment: .top)
  }
}

private struct MindOpener: View {
  let act: Act
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.press(act) } label: {
      HStack(spacing: 14) {
        Image(systemName: MindGlyphs.symbol(act.glyph ?? "chat")).font(.system(.body, weight: .semibold)).foregroundStyle(MindInks.sun).frame(minWidth: 28).accessibilityHidden(true)
        Text(act.label).font(.system(.body, weight: .semibold)).foregroundStyle(Ink.main).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
      }
      .mindShade()
      .padding(.vertical, 10)
      .frame(minHeight: 50)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.98))
    .disabled(act.off == true)
  }
}

/// The answer, from the first thing it finds until it’s kept.
private struct MindAnswered: View {
  let mind: MindPart
  let ground: MindSums.Ground
  let room: MindRoom
  /// Where the words at the top end, for what’s lifted off the page to come under them.
  @State private var headEnds: CGFloat = 0
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.mindLooks) private var looks

  /// With the line, how much further in from the side everything is than on other pages.
  static let more: CGFloat = 6
  private var hasLine: Bool { looks != .before }
  private var side: CGFloat { hasLine ? Self.more : 0 }
  private var isUnder: Bool { MindSums.isUnder(ground) }
  /// The words over a picture have this much room from the start, so that the picture’s where it’ll stay before there are any.
  private var least: CGFloat { mind.picture == nil || isUnder ? 0 : hasLine ? 112 : 104 }
  /// What’s under the title is by the foot, and the lake’s seen between them.
  private var isLow: Bool { hasLine && (ground == .lake || ground == .plain) && MindSaidSums.isLow(mind.blocks) }
  /// (what fades out over the foot is only ever the room round a row, once it’s come to rest)
  private var foot: CGFloat { if hasLine, case .rows = mind.blocks.last?.what { 20 } else { hasLine ? 30 : 20 } }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if isUnder {
        picture
        head
      } else {
        VStack(alignment: .leading, spacing: 0) {
          head
          picture
        }
        .background { if case .sky(let sky) = ground { MindSkyBack(sky: sky).padding(.horizontal, -400).transition(.opacity) } }
      }
      if !hasLine, let undo = mind.undo { MindUndo(id: undo).padding(.top, 18).padding(.horizontal, Room.side).transition(.opacity) }
      if isLow { Spacer(minLength: mind.picture == nil ? 28 : 12) }
      blocks
        .padding(.top, isLow ? 0 : mind.picture == nil || isUnder ? 26 : 16)
        .padding(.horizontal, side)
        // (they’re what they’re talking about, so they’re still there while they do)
        .modifier(MindDims(mind: mind, talks: true))
      if hasLine { MindGoldLast(mind: mind) }
    }
    .padding(.bottom, foot)
    .frame(minHeight: room.tall, alignment: .top)
    .animation(still ? .easeOut(duration: 0.2) : .spring(response: 0.5, dampingFraction: 0.88), value: mind)
    .modifier(MindHeldOver(mind: mind, under: headEnds))
  }

  private var head: some View {
    MindHead(mind: mind, isOver: ground != .plain && !isUnder)
      // (another question has words of its own, and none of the last one’s. With the line it’s the same page that’s changed)
      .id(hasLine ? "" : mind.asked ?? "")
      .transition(.opacity)
      .padding(.top, isUnder ? 6 : 10)
      .padding(.horizontal, side)
      .onGeometryChange(for: CGFloat.self) { $0.frame(in: .named(MindPlace.page)).maxY } action: { headEnds = $0 }
      .frame(minHeight: least, alignment: .top)
  }

  @ViewBuilder private var picture: some View {
    if let its = mind.picture {
      Group {
        switch its {
        case .day(let p): MindDayView(day: p, overs: MindSaidSums.overs(mind)).padding(.horizontal, side)
        case .swap(let p): MindSwapView(swap: p).padding(.horizontal, side)
        case .ways(let p): MindWaysView(ways: p, tall: 400, top: room.top).padding(.top, -room.top)
        case .photo(let p): MindPhotoView(photo: p, most: max(200, room.tall * 0.56))
        default: MindSkyPicture(picture: its)
        }
      }
      .modifier(MindDims(mind: mind, talks: false))
      .id(its.kind)
      .transition(.opacity)
    }
  }

  private var blocks: some View {
    let last = mind.writing ? MindSums.written(mind.blocks) : nil
    return VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(mind.blocks.enumerated()), id: \.element.id) { nth, block in
        let next = nth + 1 < mind.blocks.count ? mind.blocks[nth + 1].what : nil
        MindBlockView(block: block, writing: block.id == last, leads: hasLine && Self.leads(block.what, to: next))
          .padding(.top, nth == 0 ? 0 : gap(mind.blocks[nth - 1].what, block.what))
          .transition(still ? .opacity : .asymmetric(insertion: .opacity.combined(with: .offset(y: 14)), removal: .opacity))
      }
    }
  }
}

extension MindAnswered {
  /// Words straight over what somebody wrote are what’s said of it.
  fileprivate static func leads(_ its: MindBlock.What, to next: MindBlock.What?) -> Bool { if case .words = its, case .source = next { true } else { false } }
  /// With the line, a session and what’s said of it are nearer each other, as one thing.
  fileprivate func gap(_ above: MindBlock.What, _ below: MindBlock.What) -> CGFloat {
    guard hasLine else { return CGFloat(MindSums.gap(above, below)) }
    switch (above, below) {
    case (.words, .source): return 12
    case (.words, .blocks): return 20
    case (.blocks, .words): return 14
    default: return CGFloat(MindSums.gap(above, below))
    }
  }
}

/// Fades to a quarter while they talk, with their own words coming up under it, and while a figure’s held, behind where that’s from. (By itself, so that nothing else is drawn again as they do)
private struct MindDims: ViewModifier {
  let mind: MindPart
  /// It fades as they talk too, and not only behind what’s held.
  let talks: Bool
  @Environment(\.mindLooks) private var looks

  func body(content: Content) -> some View {
    let isBehind: Bool = MindHolds.shared.on(mind) != nil, isDim: Bool = looks != .before && (isBehind || talks && MindTalk.shared.isOn)
    content.opacity(isDim ? 0.25 : 1).animation(.easeInOut(duration: 0.25), value: isDim).accessibilityHidden(true, isEnabled: isBehind)
  }
}

/// The gold button as the last thing on the page, where the words are so large that it and the line would have too much of the screen between them.
private struct MindGoldLast: View {
  let mind: MindPart

  var body: some View {
    if MindTalk.shared.goldInPage, case .gold(let id, let label, let going) = mind.pill.slot {
      MindSlotView(slot: .gold(id: id, label: label, going: going), tall: Screen.window?.bounds.height ?? 852)
        .padding(.horizontal, CGFloat(FootLine.side))
        .padding(.top, 28)
        .transition(.opacity)
    }
  }
}

/// What’s drawn on a sky of its own, from one side of the phone to the other.
private struct MindSkyPicture: View {
  let picture: MindPicture

  var body: some View {
    Group {
      switch picture {
      case .line(let p): MindTraceView(trace: p)
      case .bars(let p): MindBarsView(bars: p)
      case .climb(let p): MindClimbView(climb: p)
      case .effort(let p): MindEffortView(effort: p)
      default: EmptyView()
      }
    }
    .frame(maxWidth: .infinity)
  }
}

/// Puts back what was kept.
private struct MindUndo: View {
  let id: String
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.press(id) } label: {
      Label("Put it back", systemImage: "arrow.uturn.backward")
        .font(.system(.subheadline, weight: .semibold))
        .foregroundStyle(Ink.main)
        .padding(.horizontal, 16)
        .frame(minHeight: Look.tap)
        .glass(22, live: true)
    }
    .buttonStyle(Pressing())
  }
}

/// Ask’s page scrolls as the others do, and tells the lake behind it how far.
private struct MindScroll<Inside: View>: View {
  let isLake: Bool
  /// Where things are on a page with the line, and nil on one without.
  let spots: MindSpots?
  let hasLit: Bool
  @ViewBuilder let inside: (MindRoom) -> Inside
  @State private var offset: Double = 0
  @State private var position = ScrollPosition(edge: .top)
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { room in
      scrolls(room)
        .modifier(MindGoesOut(isOn: spots != nil, top: room.safeAreaInsets.top))
        // (the keyboard’s come up, so there’s less of the page: what’s lit is still seen over the line, and the title too where there’s room for both)
        .onChange(of: room.size.height) { _, tall in reach(tall) }
    }
    .onChange(of: shows, initial: true) { _, _ in tell() }
    .onChange(of: stage.toTop) { _, _ in
      if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .top) } }
    }
    #if DEBUG
      .task {
        // (`-IFDown 700`: that far down, for its picture)
        let down = UserDefaults.standard.double(forKey: "IFDown")
        guard down > 0 else { return }
        try? await Task.sleep(nanoseconds: 1_500_000_000)
        position.scrollTo(y: CGFloat(down))
      }
    #endif
  }

  private func scrolls(_ room: GeometryProxy) -> some View {
    ScrollView {
      inside(MindRoom(wide: room.size.width, tall: room.size.height, top: room.safeAreaInsets.top))
        .coordinateSpace(.named(MindPlace.page))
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
    }
  }

  private func reach(_ tall: CGFloat) {
    guard let spots, hasLit, shows, MindTalk.shared.isIn else { return }
    // (once the page has been laid out in the room there is now, as the rows come up under the picture first)
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 60_000_000)
      guard MindTalk.shared.isIn, let lit = spots.lit else { return }
      let to = MindSaidSums.scrolled(lit: Double(lit), tall: Double(tall))
      // (never up from where they are, if it’s seen from there)
      guard to > 0, offset < to else { return }
      withAnimation(still ? nil : Animation.page) { position.scrollTo(y: CGFloat(to)) }
    }
  }

  private func tell() {
    guard shows else { return }
    // (a finger that’s holding the orb never pulls the page down)
    if MindTalk.shared.how != .held { stage.isAtTop = offset < 6 }
    let step = (min(1, max(0, offset / (isLake ? 260 : 120))) * 10).rounded() / 10
    if stage.veil != step { stage.veil = step }
    let up = step > 0.55
    if stage.sheetUp != up { stage.sheetUp = up }
  }
}

/// With the line, what’s read goes out just over the foot, so that nothing’s behind the glass there but the lake. (What’s in this is what’s seen, and it reaches up under the clock)
private struct MindGoesOut: ViewModifier {
  let isOn: Bool
  let top: CGFloat

  func body(content: Content) -> some View {
    // (a page without it is drawn as it always was, with nothing over it at all)
    if isOn {
      content.mask {
        VStack(spacing: 0) {
          Color.black
          LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom).frame(height: 28)
        }
        .padding(.top, -top - 20)
        .padding(.horizontal, -400)
      }
    } else { content }
  }
}

/// What’s felt as it comes, and what’s said to someone who can’t see it: that it’s looking, and then the answer.
private struct MindTells: ViewModifier {
  let mind: MindPart
  @Environment(\.pageShows) private var shows

  private struct Told: Equatable {
    var state: MindPart.State
    /// It’s being kept, or put back.
    var isKeeping: Bool
    var isWhole: Bool
    var finds: Int
    /// Who something’s going to, and that it can be stopped.
    var going: String?
    var hasLine: Bool
  }
  private var going: String? { if mind.hasLine, case .doing(let words, let stop, let till) = mind.pill.slot, till != nil { stop == nil ? words : "\(words). You can stop it" } else { nil } }
  private var told: Told {
    var finds = 0
    for block in mind.blocks { if case .finds(let its) = block.what { finds += its.filter { $0.going != true }.count } }
    return Told(state: mind.state, isKeeping: mind.isKeeping, isWhole: !mind.writing, finds: finds, going: going, hasLine: mind.hasLine)
  }

  func body(content: Content) -> some View {
    content
      .sensoryFeedback(trigger: told) { was, now in shows ? Self.felt(was, now) : nil }
      .onChange(of: told) { was, now in if shows { say(was, now) } }
  }

  private static func felt(_ was: Told, _ now: Told) -> SensoryFeedback? {
    if MindSaidSums.isNewlyKept(was.state, now.state, wasKeeping: was.isKeeping || was.going != nil, hasLine: now.hasLine) { return .success }
    if now.state == .look, now.finds > was.finds { return .impact(weight: .light, intensity: 0.7) }
    if now.state == .made, was.state == .look { return .impact(flexibility: .soft, intensity: 0.9) }
    return nil
  }

  private func say(_ was: Told, _ now: Told) {
    let isOver = was.isKeeping && !now.isKeeping, isAnswer = now.isWhole && (now.state == .made || now.state == .done)
    if isOver, let missed = mind.missed {
      // (what’s written above it is the answer they’ve heard already)
      AccessibilityNotification.Announcement(missed).post()
    } else if let going = now.going, going != was.going {
      // (a message, inside its ten seconds)
      AccessibilityNotification.Announcement(going).post()
    } else if mind.hasLine, now.state != .look {
      // (with the line they’re taken to the title of what’s come, which is read to them there: MindHeadline)
    } else if isOver, now.state == .done {
      AccessibilityNotification.Announcement(mind.undo == nil ? "Done" : "Done. You can undo it").post()
    } else if now.state == .look, was.state != .look {
      if let words = mind.pill.words { AccessibilityNotification.Announcement(words).post() }
    } else if isAnswer, isOver || !was.isWhole || was.state != now.state {
      let words = [mind.figure, mind.title, mind.says].compactMap { $0 }.joined(separator: ". ")
      if !words.isEmpty { AccessibilityNotification.Announcement(words).post() }
    }
  }
}
