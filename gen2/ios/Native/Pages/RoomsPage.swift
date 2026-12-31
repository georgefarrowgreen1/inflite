import Observation
import SwiftUI
import UIKit

/// Where they are on the page, for the bar that follows it. Only what draws by one of these is drawn again as it changes: the page itself isn’t, for a scroll.
@MainActor @Observable final class RoomHand {
  struct Turn: Equatable {
    /// The room that’s coming in, or RoomsSums.front for the top of the page.
    var to: Int
    /// On to the next, and not back.
    var on: Bool
    var offset: Double
    var place: Double
  }
  /// How far it’s been scrolled.
  var offset: Double = 0
  /// Where the buttons are on it, and the top of each room.
  var row: Double = 120
  var tops: [String: Double] = [:]
  /// The room that’s being read.
  var read: Double = 0
  /// Swiped to a side, this far, with another room coming in.
  var slid: Double = 0
  var turn: Turn?
  /// A finger’s on the bar, there.
  var held: Double?
  /// The round button a finger’s on.
  var pressed: String?
  /// Room under the end of the page, for the last few to come to the top.
  var foot: Double = 0
  @ObservationIgnored var tall: Double = 0
  @ObservationIgnored var seen: Double = 0
  @ObservationIgnored var wide: Double = 390
  @ObservationIgnored var settles = false
  /// Where it’s scrolling to by itself.
  @ObservationIgnored var wants: Double?
  /// What’s slid along by itself, on the screen: a swipe that begins on one is its own.
  @ObservationIgnored var keeps: [String: CGRect] = [:]
  /// Rooms that have come in from a side have drawn themselves already.
  var drew: Set<String> = []

  var part: Double { turn == nil ? 0 : RoomsSums.within(abs(slid) / max(1, wide)) }
  /// Where the page is as far as the bar’s concerned: on its way, while another room’s coming in.
  var at: Double { turn.map { RoomsSums.between(offset, $0.offset, part) } ?? offset }
}

extension EnvironmentValues {
  /// It’s a copy, that’s sliding in from a side: it’s drawn as it’ll be, and where it is isn’t noted.
  @Entry var isRoomCopy: Bool = false
}

/// Library, as it begins: what wants doing, then each sort of thing with what’s in it. Read down or swiped across, with one bar that says where they are.
struct RoomsPage: View {
  let paper: Paper
  let jump: RoomJump
  @State private var hand = RoomHand()
  @State private var position = ScrollPosition(edge: .top)
  @State private var turned: Double = 0
  @Environment(Stage.self) private var stage
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  private static let space = "rooms"

  /// (the buttons are in the order of the rooms, with those that have none after)
  private var rooms: [Part] { jump.items.compactMap { item in paper.parts.first { $0.id == item.id } } }
  private var others: [Part] {
    let all = Set(jump.items.map(\.id))
    return paper.parts.filter { part in
      if case .room(.jump) = part.what { return false }
      return !all.contains(part.id)
    }
  }
  private var before: [Part] { others.filter { $0.id != "rest" } }
  private var after: [Part] { others.filter { $0.id == "rest" } }

  var body: some View {
    GeometryReader { room in
      ZStack(alignment: .top) {
        scroll(room)
          .modifier(RoomSlid(hand: hand, isCopy: false))
        RoomComing(hand: hand) { turn in coming(turn, room) }
        SoftEdge(edge: .top, height: room.safeAreaInsets.top + 22)
          .offset(y: -room.safeAreaInsets.top)
          .modifier(RoomVeil(hand: hand))
        RoomBar(items: jump.items, search: paper.acts?.first { $0.id == "search" }, count: rooms.count, hand: hand, page: paper.at) { go($0) }
          .frame(maxWidth: Room.widest)
          // (read after the page, as the menu is: on iOS 27 what’s read last is what’s found on top where VoiceOver’s finger is)
          .accessibilitySortPriority(-1)
      }
      .onChange(of: room.size, initial: true) { _, now in
        hand.wide = Double(now.width)
        hand.seen = Double(now.height)
      }
    }
    .onChange(of: shows, initial: true) { _, _ in tell() }
    .onChange(of: stage.toTop) { _, _ in if shows { go(RoomsSums.front) } }
    #if DEBUG
      .task {
        // (`-IFDown 700`: that far down, for its picture; `-IFOpen files`: at that room)
        let down = UserDefaults.standard.double(forKey: "IFDown"), to = UserDefaults.standard.string(forKey: "IFOpen")
        guard down > 0 || to != nil || UserDefaults.standard.string(forKey: "IFSwipe") != nil else { return }
        try? await Task.sleep(nanoseconds: 1_500_000_000)
        if let to, let at = rooms.firstIndex(where: { $0.id == to }) { go(at) } else if down > 0 { position.scrollTo(y: CGFloat(down)) }
        // (`-IFSwipe half`, or `whole`: then swiped on to the next)
        guard let far = UserDefaults.standard.string(forKey: "IFSwipe") else { return }
        try? await Task.sleep(nanoseconds: 1_200_000_000)
        pulled(-hand.wide * 0.45)
        if far == "whole" { letGo(-hand.wide * 0.6) }
      }
    #endif
  }

  // MARK: The page

  private func scroll(_ room: GeometryProxy) -> some View {
    ScrollView {
      VStack(spacing: 0) {
        top
        RoomColumn(rooms: rooms, after: after, paper: paper, hand: hand, space: Self.space)
        RoomFoot(hand: hand)
      }
      .coordinateSpace(.named(Self.space))
      .padding(.horizontal, Room.side)
      .frame(maxWidth: Room.widest)
      .frame(maxWidth: .infinity)
      .contentShape(Rectangle())
      .gesture(RoomPull(begins: { begins($0) }, moved: { pulled(Double($0)) }, ended: { letGo(Double($0)) }))
    }
    .scrollIndicators(.hidden)
    .scrollPosition($position)
    .onScrollGeometryChange(for: Double.self) { scroll in
      (Double(scroll.contentOffset.y + scroll.contentInsets.top) * 2).rounded() / 2
    } action: { _, now in
      moved(to: now)
    }
    .onScrollPhaseChange { _, now in if now == .interacting { hand.wants = nil } }
    .onScrollGeometryChange(for: Double.self) { Double($0.contentSize.height) } action: { _, now in hand.tall = now - hand.foot }
  }

  private var top: some View {
    VStack(spacing: Room.between) {
      RoomTitle(title: paper.title)
      // (the buttons themselves are over the page, as they stay when it goes)
      RoomRow(items: jump.items, hand: hand) { go($0) }
        .modifier(RoomPlace(space: Self.space) { hand.row = $0 })
      ForEach(before) { part in PartView(part) }
    }
  }

  /// What comes in from the side: that room and the next few, just where they’ll be.
  @ViewBuilder private func coming(_ turn: RoomHand.Turn, _ room: GeometryProxy) -> some View {
    let all = rooms
    VStack(spacing: 0) {
      if turn.to == RoomsSums.front {
        top
        RoomColumn(rooms: Array(all.prefix(2)), after: [], paper: paper, hand: hand, space: "copy")
      } else {
        let last = min(all.count, turn.to + 3)
        RoomColumn(rooms: Array(all[min(turn.to, all.count)..<last]), after: last == all.count ? after : [], paper: paper, hand: hand, space: "copy", isFirst: true)
          .padding(.top, CGFloat(RoomsSums.rest))
      }
    }
    .padding(.horizontal, Room.side)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
    .fixedSize(horizontal: false, vertical: true)
    .frame(height: room.size.height, alignment: .top)
    .environment(\.isRoomCopy, true)
    .modifier(RoomSlid(hand: hand, isCopy: true))
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  // MARK: Going somewhere

  private func offset(of at: Int) -> Double {
    guard at != RoomsSums.front, rooms.indices.contains(at), let top = hand.tops[rooms[at].id] else { return 0 }
    return max(0, top - RoomsSums.rest)
  }

  /// To a room by its button, or to the top.
  private func go(_ at: Int) {
    if at >= rooms.count {
      if jump.items.indices.contains(at) { native.open(jump.items[at].href) }
      return
    }
    let to = offset(of: at)
    hand.wants = to
    guard makeRoom(to) else { return scrollOn(at, to) }
    Task { @MainActor in
      // (a moment, for the room under its end to be there)
      try? await Task.sleep(nanoseconds: 30_000_000)
      if hand.wants == to { scrollOn(at, to) }
    }
  }
  private func scrollOn(_ at: Int, _ to: Double) {
    withAnimation(still ? nil : Animation.page) {
      if at == RoomsSums.front { position.scrollTo(edge: .top) } else { position.scrollTo(y: CGFloat(to)) }
    }
  }

  /// Room under the end of the page, where there’s too little for that to come to the top. Whether any had to be made.
  @discardableResult private func makeRoom(_ to: Double) -> Bool {
    let foot = RoomsSums.foot(to: to, tall: hand.tall, seen: hand.seen)
    guard foot > hand.foot else { return false }
    hand.foot = foot
    return true
  }

  private func moved(to now: Double) {
    if hand.offset != now { hand.offset = now }
    let read = RoomsSums.place(offset: now, tops: rooms.map { hand.tops[$0.id] ?? .infinity })
    if hand.read != read { withAnimation(still ? nil : Animation.small) { hand.read = read } }
    if let wants = hand.wants, abs(wants - now) < 1 { hand.wants = nil }
    // (what was put under the end goes once it can’t be seen)
    if hand.foot > 0, hand.wants == nil, hand.turn == nil, !hand.settles, now + hand.seen < hand.tall { hand.foot = 0 }
    tell()
    if shows, hand.turn == nil { turned = stage.reads(to: max(0, now), since: turned) }
  }

  private func tell() {
    guard shows else { return }
    stage.isAtTop = hand.offset < 6
    if stage.veil != 0 { stage.veil = 0 }
    if stage.sheetUp { stage.sheetUp = false }
  }

  // MARK: Swiping across

  private func begins(_ at: CGPoint) -> Bool {
    !hand.settles && rooms.count > 0 && !hand.keeps.values.contains { $0.contains(at) }
  }

  private func pulled(_ x: Double) {
    guard !hand.settles else { return }
    let on = x < 0
    if hand.turn?.on != on || hand.turn == nil {
      let isTop = RoomsSums.drawn(row: hand.row, offset: hand.offset) < 0.5
      hand.turn = RoomsSums.beside(place: hand.read, isTop: isTop, on: on, count: rooms.count)
        .map { RoomHand.Turn(to: $0, on: on, offset: offset(of: $0), place: Double(max(0, $0))) }
    }
    if !still { hand.slid = hand.turn == nil ? RoomsSums.gives(x) : x }
  }

  private func letGo(_ x: Double) {
    guard !hand.settles else { return }
    guard let turn = hand.turn, turn.on == (x < 0), abs(x) > hand.wide * 0.36 else {
      withAnimation(still ? nil : Animation.page) { hand.slid = 0 } completion: { if !hand.settles { hand.turn = nil } }
      return
    }
    hand.settles = true
    if still { settle(turn) } else {
      withAnimation(.spring(response: 0.36, dampingFraction: 1), completionCriteria: .logicallyComplete) {
        hand.slid = turn.on ? -hand.wide : hand.wide
      } completion: {
        settle(turn)
      }
    }
  }

  /// The page itself goes there, behind the copy that’s in its place, and then the copy goes.
  private func settle(_ turn: RoomHand.Turn) {
    hand.drew.formUnion(rooms.map(\.id))
    makeRoom(turn.offset)
    Task { @MainActor in
      // (a moment, for the room under its end to be there)
      try? await Task.sleep(nanoseconds: 20_000_000)
      var ask = turn.offset
      for _ in 0..<8 {
        if turn.to == RoomsSums.front { position.scrollTo(edge: .top) } else { position.scrollTo(y: CGFloat(ask)) }
        try? await Task.sleep(nanoseconds: 34_000_000)
        let out = turn.offset - hand.offset
        if abs(out) < 1 { break }
        ask += out
      }
      var once = Transaction()
      once.disablesAnimations = true
      withTransaction(once) {
        hand.slid = 0
        hand.read = turn.place
        hand.turn = nil
      }
      hand.settles = false
      turned = hand.offset
      tell()
    }
  }
}

/// The one thing that wants doing.
private struct RoomTitle: View {
  let title: String
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 38
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Text(title)
      .font(.system(size: min(size, 60), weight: .bold))
      .tracking(-1.1)
      .foregroundStyle(Ink.main)
      .contentTransition(still ? .identity : .interpolate)
      .animation(still ? nil : Animation.page, value: title)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, 2)
      .padding(.top, 6)
      .padding(.bottom, 8)
      .accessibilityAddTraits(.isHeader)
  }
}

/// The rooms one under another, each noting where it is.
private struct RoomColumn: View {
  let rooms: [Part]
  let after: [Part]
  let paper: Paper
  let hand: RoomHand
  let space: String
  var isFirst = false

  var body: some View {
    ForEach(Array(rooms.enumerated()), id: \.element.id) { i, part in
      RoomView(part: part, hand: hand)
        .modifier(RoomPlace(space: space) { hand.tops[part.id] = $0 })
        .padding(.top, i == 0 && isFirst ? 0 : 30)
    }
    VStack(spacing: Room.between) {
      ForEach(after) { part in PartView(part) }
      PaperParts(paper: paper, parts: [])
    }
    .padding(.top, 34)
    .padding(.bottom, 12)
  }
}

/// Where the top of something is on the page. A copy doesn’t say.
private struct RoomPlace: ViewModifier {
  let space: String
  let says: (Double) -> Void
  @Environment(\.isRoomCopy) private var isCopy

  func body(content: Content) -> some View {
    content.onGeometryChange(for: Double.self) { Double($0.frame(in: .named(space)).minY) } action: { if !isCopy { says($0) } }
  }
}

private struct RoomFoot: View {
  let hand: RoomHand
  var body: some View { Color.clear.frame(height: CGFloat(hand.foot)) }
}

private struct RoomVeil: ViewModifier {
  let hand: RoomHand
  func body(content: Content) -> some View { content.opacity(RoomsSums.within(hand.at / 24)) }
}

/// Moved to a side with the finger; and a copy, from beyond that side.
private struct RoomSlid: ViewModifier {
  let hand: RoomHand
  let isCopy: Bool

  func body(content: Content) -> some View {
    let from: Double = isCopy ? (hand.turn?.on == false ? -hand.wide : hand.wide) : 0
    content.offset(x: CGFloat(from + hand.slid))
  }
}

private struct RoomComing<Inside: View>: View {
  let hand: RoomHand
  @ViewBuilder let inside: (RoomHand.Turn) -> Inside
  @Environment(\.accessibilityReduceMotion) private var still
  var body: some View { if let turn = hand.turn, !still { inside(turn).id(turn.to) } }
}

/// The page swiped across. It doesn’t begin on what’s slid along by itself, nor for a finger that goes more down than across.
private struct RoomPull: UIGestureRecognizerRepresentable {
  let begins: (CGPoint) -> Bool
  let moved: (CGFloat) -> Void
  /// How far, and as much further as it was thrown; or 0 if it was taken away.
  let ended: (CGFloat) -> Void

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var begins: (CGPoint) -> Bool = { _ in false }

    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer else { return false }
      let v = pan.velocity(in: nil), t = pan.translation(in: nil), at = pan.location(in: nil)
      guard abs(v.x) > abs(v.y) * 1.4 else { return false }
      return begins(CGPoint(x: at.x - t.x, y: at.y - t.y))
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer && other.view is UIScrollView
    }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    context.coordinator.begins = begins
    pan.delegate = context.coordinator
    return pan
  }

  func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) { context.coordinator.begins = begins }

  func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
    let x = recognizer.translation(in: nil).x
    switch recognizer.state {
    case .began, .changed: moved(x)
    case .ended: ended(x + max(-240, min(240, recognizer.velocity(in: nil).x * 0.12)))
    case .cancelled, .failed: ended(0)
    default: break
    }
  }
}
