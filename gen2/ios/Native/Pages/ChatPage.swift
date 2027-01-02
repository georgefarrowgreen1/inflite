import Accessibility
import SwiftUI

/// A conversation, over the lake’s frost. Who it’s with stays at the top, in glass, and the box to write in at the foot. The newest is at
/// the foot, and stays in view as more come unless they’ve gone back up to read.
struct ChatPage: View {
  private let paper: Paper
  private let talk: TalkPart?
  private let box: Part?
  private let add: Act?
  /// What goes with the words, whoever could be named in them, and what there is in place of the box.
  private let tray: (id: String, its: TrayPart)?
  private let names: [Act]
  private let instead: Part?
  private let rest: [Part]

  @State private var position = ScrollPosition(idType: String.self, edge: .bottom)
  @State private var isAtFoot = true
  /// Something’s come that they haven’t scrolled down to.
  @State private var hasNew = false
  /// The first there was when earlier ones were last asked for, so that they’re only asked for once.
  @State private var asked: String?
  @State private var place = ThreadPlace()
  /// The rest of what can be sent is showing, over the box.
  @State private var isAdding = false
  /// How tall the box is, with whatever’s over it.
  @State private var footTall: CGFloat = 0
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  /// Who it’s with and what else can be sent have places of their own; the rest is one after the other, as it’s said.
  init(_ paper: Paper) {
    self.paper = paper
    var talk: TalkPart?, box: Part?, add: Act?, rest: [Part] = [], tray: (id: String, its: TrayPart)?, names: [Act] = [], instead: Part?
    for part in paper.parts {
      switch part.what {
      case .talk(let p):
        talk = p
        rest.append(part)
      case .field where box == nil: box = part
      // (who it’s with is at the top, beside the way back: ChatTop)
      case .faces where part.id == "who": break
      case .acts(let p) where part.id == "add": add = p.acts.first
      case .acts(let p) where part.id == "names": names = p.acts
      case .deep(.tray(let p)): tray = (part.id, p)
      case .note where part.id == "instead": instead = part
      case .other: break
      default: rest.append(part)
      }
    }
    self.talk = talk
    self.box = box
    self.add = add
    self.tray = tray
    self.names = names
    self.instead = instead
    self.rest = rest
  }

  private var items: [TalkPart.Said] { talk?.items ?? [] }

  var body: some View {
    thread
      .safeAreaInset(edge: .bottom, spacing: 6) { measured }
      .environment(\.paperLook, paper.look == .plain ? .plain : .strip)
      .task {
        try? await Task.sleep(nanoseconds: 700_000_000)
        place.isReady = true
      }
      .onChange(of: items) { was, now in came(TalkChange.of(was, now), now) }
      .onChange(of: aim, initial: true) { _, now in if let now { opens(at: now) } }
      .onChange(of: tray?.its.open, initial: true) { _, now in if now == true { isAdding = true } }
      .onChange(of: TalkHolds.shared.going) { _, now in if let now, shows { goes(to: now.re) } }
      .onChange(of: stage.toTop) { _, _ in if shows { toFoot() } }
      .onChange(of: shows, initial: true) { _, _ in
        tell()
        if shows { stage.boxTall = footTall }
        // (it’s taken to be at its foot, unless it’s said not to be)
        if shows, !isAtFoot { native.press("foot", value: "off") }
      }
      // (what comes while they’re further up hasn’t been read yet)
      .onChange(of: isAtFoot) { _, now in if shows { native.press("foot", value: now ? "on" : "off") } }
  }

  /// The message it’s opened at, once it’s here.
  private var aim: String? { talk?.at.flatMap { at in items.contains { $0.id == at } ? at : nil } }

  private var measured: some View {
    foot.onGeometryChange(for: CGFloat.self) { $0.size.height } action: { now in
      footTall = now
      if shows { stage.boxTall = now }
    }
  }
  @ViewBuilder private var foot: some View {
    if let instead {
      // (what’s wrong, and what to do about it, where they’d have written)
      PartView(instead).environment(\.onCard, true).glass(24).frame(maxWidth: Room.widest).padding(.horizontal, Room.side).padding(.bottom, 8)
    } else if let box, case .field(let field) = box.what {
      VStack(spacing: 8) {
        if !names.isEmpty { naming }
        if let tray { SendTray(part: tray.its, id: tray.id, isOpen: isAdding) }
        FieldPartView(field, id: box.id, add: plus, isKept: true, wants: TalkHolds.shared.writes, more: tray?.its.items.count ?? 0, onAdd: tray == nil ? nil : { isAdding.toggle() })
      }
      .animation(still ? nil : Animation.small, value: isAdding)
      .animation(still ? nil : Animation.small, value: tray?.its.items.map { $0.id })
      .frame(maxWidth: Room.widest)
      .padding(.horizontal, Room.side)
      .padding(.bottom, 8)
    }
  }
  /// What else can be sent, or the way to put that away again.
  private var plus: Act? {
    guard tray != nil, isAdding else { return add }
    return Act(id: "whole", label: "Put these away", glyph: "close")
  }
  private var naming: some View {
    ScrollView(.horizontal) {
      HStack(spacing: 8) {
        ForEach(names) { who in
          Button { native.press(who) } label: {
            Text(who.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main).padding(.horizontal, 16).frame(minHeight: Look.tap).contentShape(Capsule())
          }
          .buttonStyle(Pressing())
          .glass(22, live: true)
          .accessibilityLabel("Name \(who.label)")
        }
      }
    }
    .scrollIndicators(.hidden)
    .scrollClipDisabled()
  }

  // MARK: The thread

  private var thread: some View {
    ScrollView {
      VStack(spacing: Room.between) {
        ForEach(rest) { part in PartView(part) }
        if let later = talk?.later { ActButton(later).padding(.top, 8) }
        if paper.hasMore { NewerLine() }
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
    // (only a few of them are by the box, with the lake over them)
    .defaultScrollAnchor(.bottom, for: .alignment)
    .scrollPosition($position, anchor: .bottom)
    .onScrollPhaseChange { _, now in
      place.isTheirs = now == .tracking || now == .interacting || now == .decelerating
      if place.isTheirs { place.hasMoved = true }
      if now == .tracking || now == .interacting { arrived() }
    }
    .onScrollGeometryChange(for: ThreadPlace.Seen.self) { scroll in
      ThreadPlace.Seen(
        top: scroll.contentOffset.y + scroll.contentInsets.top, tall: scroll.contentSize.height,
        room: scroll.containerSize.height - scroll.contentInsets.top - scroll.contentInsets.bottom)
    } action: { was, now in
      place.under = now.under
      moved(was, now)
      place.top = now.top
      tell()
    }
    .overlay(alignment: .bottomTrailing) { if !isAtFoot { down } }
  }

  /// The frost comes up, and the top softens, as soon as there’s more over what’s seen; the same as on any page that’s scrolled.
  private func tell() {
    guard shows else { return }
    let step: Double = (min(1, max(0, Double(place.top) / 130)) * 10).rounded() / 10
    if stage.veil != step { stage.veil = step }
    let up: Bool = step > 0.55
    if stage.sheetUp != up { stage.sheetUp = up }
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
      .glass(22, live: true)
    }
    .buttonStyle(Pressing(small: 0.9))
    .padding(.trailing, Room.side)
    .padding(.bottom, 8)
    .transition(.opacity)
    .accessibilityLabel(hasNew ? "New messages" : "Newest messages")
  }

  /// What an answer’s to: shown in the middle and lit for a moment, or on the web’s page of this chat where it isn’t here.
  private func goes(to re: TalkPart.Re) {
    guard items.contains(where: { $0.id == re.id }) else { return native.open(re.href) }
    place.goes = true
    place.turn += 1
    let mine = place.turn
    // (they’ve left the foot, though it wasn’t their finger that did it: nothing that comes or changes size takes them back there, and it isn’t read)
    withAnimation(still ? nil : Animation.small) { isAtFoot = false }
    withAnimation(still ? nil : Animation.page) { position.scrollTo(id: re.id, anchor: .center) }
    TalkHolds.shared.light(re.id)
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 700_000_000)
      if place.turn == mine { arrived() }
    }
  }
  /// Come to from a notice, or from what was found: it’s there as the page is, and lit for a moment.
  private func opens(at id: String) {
    place.goes = true
    place.turn += 1
    let mine = place.turn
    isAtFoot = false
    Task { @MainActor in
      // (once it’s been laid out, as it would otherwise still be put at its foot)
      try? await Task.sleep(for: .milliseconds(60))
      position.scrollTo(id: id, anchor: .center)
      TalkHolds.shared.light(id)
      try? await Task.sleep(for: .milliseconds(600))
      if place.turn == mine { arrived() }
    }
  }
  /// It’s there, or they’ve taken hold of it on the way.
  private func arrived() {
    guard place.goes else { return }
    place.goes = false
    let foot = place.under < 48
    if foot != isAtFoot { withAnimation(still ? nil : Animation.small) { isAtFoot = foot } }
  }

  private func toFoot() {
    place.goes = false
    // (the newest aren’t here: the page fetches them, and opens at its foot)
    if talk?.later != nil { native.press("newest") }
    withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .bottom) }
    isAtFoot = true
    hasNew = false
  }

  private func came(_ change: TalkChange, _ now: [TalkPart.Said]) {
    // (some were let go of at the other end for these: what they were reading is where it was)
    if let stay = talk?.stay, place.stayed != stay, now.contains(where: { $0.id == stay }) {
      place.stayed = stay
      place.hasEarlier = false
      asked = nil
      position.scrollTo(id: stay, anchor: place.top < 800 ? .top : .bottom)
      return
    }
    switch change {
    case .none: break
    case .top: place.hasEarlier = true
    case .foot(let mine):
      if mine || isAtFoot { toFoot() } else { hasNew = true }
      if !mine, shows, let last = TalkRow.all(now.filter { !$0.isTyping }).last { AccessibilityNotification.Announcement(last.spoken).post() }
    }
  }

  /// The thread’s been scrolled, or it or its room has changed size.
  private func moved(_ was: ThreadPlace.Seen, _ now: ThreadPlace.Seen) {
    // (on its way to one that’s been answered it’s let be)
    if place.goes {
      place.hasEarlier = false
      return
    }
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
  /// How much of it is over what’s seen.
  var top: CGFloat = 0
  var under: CGFloat = 0
  /// It’s on its way to what somebody answered, and which time that was.
  var goes = false
  var turn = 0
  var isTheirs = false
  /// The last that was kept where it was as others came and went round it.
  var stayed: String?
  /// They’ve scrolled it themselves, so what’s before may be wanted.
  var hasMoved = false
  /// Earlier ones have just been put in over what they’re reading.
  var hasEarlier = false
  /// It’s been laid out and read for a moment, so what changes now is seen to change.
  var isReady = false
}
