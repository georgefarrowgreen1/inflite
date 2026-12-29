import Accessibility
import SwiftUI
import UIKit

/// A conversation. Who it’s with stays at the top, over their weather where they share where they are. The newest is at the foot, and
/// stays in view as more come unless they’ve gone back up to read.
struct ChatPage: View {
  private let paper: Paper
  private let talk: TalkPart?
  private let boxes: [Part]
  private let rest: [Part]

  @State private var position = ScrollPosition(idType: String.self, edge: .bottom)
  @State private var isAtFoot = true
  /// Something’s come that they haven’t scrolled down to.
  @State private var hasNew = false
  /// The first there was when earlier ones were last asked for, so that they’re only asked for once.
  @State private var asked: String?
  @State private var isTyping = false
  @State private var place = ThreadPlace()
  @EnvironmentObject private var native: Native
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ paper: Paper) {
    self.paper = paper
    var talk: TalkPart?, boxes: [Part] = [], rest: [Part] = []
    for part in paper.parts {
      switch part.what {
      case .talk(let p):
        talk = p
        rest.append(part)
      case .field: boxes.append(part)
      case .other: break
      default: rest.append(part)
      }
    }
    self.talk = talk
    self.boxes = boxes
    self.rest = rest
  }

  private var items: [TalkPart.Said] { talk?.items ?? [] }
  private var sheetShape: UnevenRoundedRectangle { UnevenRoundedRectangle(topLeadingRadius: 34, topTrailingRadius: 34, style: .continuous) }

  var body: some View {
    VStack(spacing: 0) {
      // (while they type, the thread needs the room more)
      PaperHead(title: paper.title, says: isTyping ? nil : paper.says)
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .padding(.horizontal, Room.side)
        .padding(.top, isTyping ? 4 : 14)
        .padding(.bottom, isTyping ? 12 : 22)
      VStack(spacing: 0) {
        thread
        if !boxes.isEmpty {
          VStack(spacing: 8) { ForEach(boxes) { part in PartView(part) } }
            .padding(.horizontal, Room.side)
            .padding(.top, 8)
            .padding(.bottom, 8)
            .frame(maxWidth: Room.widest)
        }
      }
      .frame(maxWidth: .infinity)
      .background { sheetShape.fill(Look.ground).ignoresSafeArea(.all, edges: .bottom) }
    }
    .environment(\.paperLook, paper.look == .plain ? .plain : .strip)
    .animation(still ? nil : Animation.small, value: isTyping)
    .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in if shows { isTyping = true } }
    .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in isTyping = false }
    .task {
      try? await Task.sleep(nanoseconds: 700_000_000)
      place.isReady = true
    }
    .onChange(of: items) { was, now in came(TalkChange.of(was, now), now) }
    .onChange(of: stage.toTop) { _, _ in if shows { toFoot() } }
  }

  // MARK: The thread

  private var thread: some View {
    ScrollView {
      VStack(spacing: Room.between) {
        ForEach(rest) { part in PartView(part) }
        if paper.hasMore { SeeAll() }
        if paper.waiting == true { ProgressView().frame(maxWidth: .infinity, minHeight: 60).accessibilityLabel("Opening") }
      }
      .padding(.horizontal, Room.side)
      .padding(.top, 10)
      .padding(.bottom, 6)
      .frame(maxWidth: Room.widest)
      .frame(maxWidth: .infinity)
    }
    .scrollDismissesKeyboard(.interactively)
    .defaultScrollAnchor(.bottom, for: .initialOffset)
    .defaultScrollAnchor(.bottom, for: .sizeChanges)
    .defaultScrollAnchor(.top, for: .alignment)
    .scrollPosition($position, anchor: .bottom)
    .onScrollPhaseChange { _, now in
      place.isTheirs = now == .tracking || now == .interacting || now == .decelerating
      if place.isTheirs { place.hasMoved = true }
    }
    .onScrollGeometryChange(for: ThreadPlace.Seen.self) { scroll in
      ThreadPlace.Seen(
        top: scroll.contentOffset.y + scroll.contentInsets.top, tall: scroll.contentSize.height,
        room: scroll.containerSize.height - scroll.contentInsets.top - scroll.contentInsets.bottom)
    } action: { was, now in moved(was, now) }
    .clipShape(sheetShape)
    .overlay(alignment: .bottomTrailing) { if !isAtFoot { down } }
  }

  /// Back to the newest.
  private var down: some View {
    Button(action: toFoot) {
      HStack(spacing: 6) {
        if hasNew { Text("New").font(.subheadline.weight(.semibold)) }
        Glyph("down", size: 20)
      }
      .foregroundStyle(Ink.main)
      .padding(.horizontal, hasNew ? 14 : 0)
      .frame(minWidth: Look.tap, minHeight: Look.tap)
      .glass(22)
    }
    .buttonStyle(Pressing(small: 0.9))
    .padding(.trailing, Room.side)
    .padding(.bottom, 8)
    .transition(.opacity)
    .accessibilityLabel(hasNew ? "New messages" : "Newest messages")
  }

  private func toFoot() {
    withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .bottom) }
    isAtFoot = true
    hasNew = false
  }

  private func came(_ change: TalkChange, _ now: [TalkPart.Said]) {
    switch change {
    case .none: break
    case .top: place.hasEarlier = true
    case .foot(let mine):
      if mine || isAtFoot { toFoot() } else { hasNew = true }
      if !mine, shows, let last = TalkRow.all(now).last { AccessibilityNotification.Announcement(last.spoken).post() }
    }
  }

  /// The thread’s been scrolled, or it or its room has changed size.
  private func moved(_ was: ThreadPlace.Seen, _ now: ThreadPlace.Seen) {
    if was.tall != now.tall || was.room != now.room {
      if isAtFoot {
        // (more came, a picture filled in, or the keyboard’s up)
        if now.under > 1 { withAnimation(still || !place.isReady ? nil : Animation.small) { position.scrollTo(edge: .bottom) } }
      } else if was.tall != now.tall {
        // What they’re reading stays where it is. SwiftUI keeps it there by itself; if it ever hasn’t, this puts it back.
        let want = place.hasEarlier ? now.tall - now.room - was.under : was.top
        if abs(now.top - want) > 2, want >= 0 { position.scrollTo(y: want) }
      }
      place.hasEarlier = false
      return
    }
    // (only they can leave the foot: on its way down it isn’t there yet)
    let foot = now.under < 48 || isAtFoot && !place.isTheirs
    if foot != isAtFoot { withAnimation(still ? nil : Animation.small) { isAtFoot = foot } }
    if foot, hasNew { hasNew = false }
    if now.top < 500, place.hasMoved, let more = talk?.more, more.off != true, let first = items.first?.id, asked != first {
      asked = first
      native.press(more)
    }
  }
}

/// Where a thread’s scrolled to, kept without drawing the page again each time it moves.
@MainActor private final class ThreadPlace {
  struct Seen: Equatable {
    let top, tall, room: CGFloat
    /// How much of it is below what’s seen.
    var under: CGFloat { tall - top - room }
  }
  var isTheirs = false
  /// They’ve scrolled it themselves, so what’s before may be wanted.
  var hasMoved = false
  /// Earlier ones have just been put in over what they’re reading.
  var hasEarlier = false
  /// It’s been laid out and read for a moment, so what changes now is seen to change.
  var isReady = false
}
