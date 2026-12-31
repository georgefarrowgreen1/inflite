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
  private var isTyping: Bool { isReady || MindTalk.shared.types }

  var body: some View {
    MindScroll(isLake: ground == .lake) { room in
      if isReady { MindReady(mind: mind, tall: room.tall) } else { MindAnswered(mind: mind, ground: ground, room: room) }
    }
    .background { MindGround(ground: ground, picture: mind.picture, isBright: SceneSums.isBright(paper.scene)) }
    .animation(still ? .easeInOut(duration: 0.2) : .easeInOut(duration: 0.45), value: ground)
    .safeAreaInset(edge: .bottom, spacing: 8) {
      if isTyping, let field = mind.pill.field {
        MindBox(field: field, hint: isReady ? "Ask anything" : "Ask something else", isOpened: !isReady)
          .transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity))
      }
    }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: isTyping)
    .environment(\.paperLook, paper.look)
    // (the lake’s dimmed here at any hour, so what’s over it is always as it is after dark)
    .environment(\.colorScheme, .dark)
    .accessibilityAction(.magicTap) { MindTalk.shared.tap(on: "/ask") }
    // (asked from the end of a long answer: the next begins at its top)
    .onChange(of: mind.state) { _, now in if now == .look, shows { stage.toTop += 1 } }
    // (what they typed to go with a picture has gone with it; until then it’s still theirs, as they may think better of the picture)
    .onChange(of: pic) { _, now in if now != nil, mind.state == .look { MindTalk.shared.showed() } }
    .modifier(MindTells(mind: mind))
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
    .padding(.bottom, 8)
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
  @Environment(\.accessibilityReduceMotion) private var still

  private var isUnder: Bool { MindSums.isUnder(ground) }
  /// The words over a picture have this much room from the start, so that the picture’s where it’ll stay before there are any.
  private var least: CGFloat { mind.picture == nil || isUnder ? 0 : 104 }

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
      if let undo = mind.undo { MindUndo(id: undo).padding(.top, 18).padding(.horizontal, Room.side).transition(.opacity) }
      blocks.padding(.top, mind.picture == nil || isUnder ? 26 : 16)
    }
    .padding(.bottom, 20)
    .frame(minHeight: room.tall, alignment: .top)
    .animation(still ? .easeOut(duration: 0.2) : .spring(response: 0.5, dampingFraction: 0.88), value: mind)
  }

  private var head: some View {
    MindHead(mind: mind, isOver: ground != .plain && !isUnder)
      // (another question has words of its own, and none of the last one’s)
      .id(mind.asked ?? "")
      .transition(.opacity)
      .padding(.top, isUnder ? 6 : 10)
      .frame(minHeight: least, alignment: .top)
  }

  @ViewBuilder private var picture: some View {
    if let its = mind.picture {
      Group {
        switch its {
        case .day(let p): MindDayView(day: p)
        case .swap(let p): MindSwapView(swap: p)
        case .ways(let p): MindWaysView(ways: p, tall: 400, top: room.top).padding(.top, -room.top)
        case .photo(let p): MindPhotoView(photo: p, most: max(200, room.tall * 0.56))
        default: MindSkyPicture(picture: its)
        }
      }
      .id(its.kind)
      .transition(.opacity)
    }
  }

  private var blocks: some View {
    let last = mind.writing ? MindSums.written(mind.blocks) : nil
    return VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(mind.blocks.enumerated()), id: \.element.id) { nth, block in
        MindBlockView(block: block, writing: block.id == last)
          .padding(.top, nth == 0 ? 0 : CGFloat(MindSums.gap(mind.blocks[nth - 1].what, block.what)))
          .transition(still ? .opacity : .asymmetric(insertion: .opacity.combined(with: .offset(y: 14)), removal: .opacity))
      }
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
  @ViewBuilder let inside: (MindRoom) -> Inside
  @State private var offset: Double = 0
  @State private var position = ScrollPosition(edge: .top)
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { room in
      ScrollView {
        inside(MindRoom(wide: room.size.width, tall: room.size.height, top: room.safeAreaInsets.top))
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
  }
  private var told: Told {
    var finds = 0
    for block in mind.blocks { if case .finds(let its) = block.what { finds += its.filter { $0.going != true }.count } }
    return Told(state: mind.state, isKeeping: mind.isKeeping, isWhole: !mind.writing, finds: finds)
  }

  func body(content: Content) -> some View {
    content
      .sensoryFeedback(trigger: told) { was, now in shows ? Self.felt(was, now) : nil }
      .onChange(of: told) { was, now in if shows { say(was, now) } }
  }

  private static func felt(_ was: Told, _ now: Told) -> SensoryFeedback? {
    if now.state == .done, was.state != .done { return .success }
    if now.state == .look, now.finds > was.finds { return .impact(weight: .light, intensity: 0.7) }
    if now.state == .made, was.state == .look { return .impact(flexibility: .soft, intensity: 0.9) }
    return nil
  }

  private func say(_ was: Told, _ now: Told) {
    let isOver = was.isKeeping && !now.isKeeping, isAnswer = now.isWhole && (now.state == .made || now.state == .done)
    if isOver, let missed = mind.missed {
      // (what’s written above it is the answer they’ve heard already)
      AccessibilityNotification.Announcement(missed).post()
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
