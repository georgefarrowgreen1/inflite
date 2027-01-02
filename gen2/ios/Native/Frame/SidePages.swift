import Accessibility
import Observation
import SwiftUI

/// One of the pages that stand side by side: its name in the bar, and what its button says to whoever’s listening. Nil: it couldn’t be read, and has nothing to say but its name.
struct SideSeat: Equatable, Identifiable {
  let id: String
  let label: String
  var says: String?
  /// Between its small picture and its name. (Money’s is the longest there is for the room, and has a little less)
  var gap: CGFloat = 7
}

/// Five to seven pages side by side, with a bar over them that has a small picture of each: Fitness’s, and Library’s. A swipe turns to the one beside it, and the bar to any.
/// Whoever it’s for hands it the pages, their small pictures, and what’s behind them.
struct SidePages<Behind: View, Mini: View, Inside: View>: View {
  private let paper: Paper
  private let seats: [SideSeat]
  /// What’s said over all of them, straight under the bar.
  private let notes: [Part]
  /// What’s over the menu while they’re open, by which one is: Library’s Search and +.
  private let tools: ((String) -> StageTools?)?
  /// How much room there is under what’s last on each.
  private let foot: CGFloat
  /// What stands over the menu (`tools`) takes this much: a page that would end under it can be read down by that at least, so that nothing’s ever left behind it.
  private let slack: CGFloat
  /// Whether having gone there means that it begins again when they come back.
  private let leaves: (String) -> Bool
  private let behind: (FitsHand) -> Behind
  private let mini: (String) -> Mini
  private let inside: (String, FitsWay) -> Inside
  @State private var way: FitsWay
  @Environment(Stage.self) private var stage
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityVoiceOverEnabled) private var spoken
  @Environment(\.accessibilitySwitchControlEnabled) private var switched
  @Environment(\.dynamicTypeSize) private var type

  init(
    _ paper: Paper, seats: [SideSeat], notes: [Part], tools: ((String) -> StageTools?)? = nil, foot: CGFloat = 17, slack: CGFloat = 0, leaves: @escaping (String) -> Bool, @ViewBuilder behind: @escaping (FitsHand) -> Behind,
    @ViewBuilder mini: @escaping (String) -> Mini, @ViewBuilder inside: @escaping (String, FitsWay) -> Inside
  ) {
    self.paper = paper
    self.seats = seats
    self.notes = notes
    self.tools = tools
    self.foot = foot
    self.slack = slack
    self.leaves = leaves
    self.behind = behind
    self.mini = mini
    self.inside = inside
    _way = State(initialValue: FitsWay(seats.map(\.id)))
  }

  private var hand: FitsHand { way.hand }

  var body: some View {
    // (nothing here reads how far it’s been swiped or scrolled: it’d all be made again at every step of a finger)
    GeometryReader { room in
      ZStack(alignment: .top) {
        behind(hand)
        ZStack(alignment: .top) {
          ForEach(drawn, id: \.self) { id in one(id).transition(.identity) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(Rectangle())
        .gesture(PagePull(begins: { begins($0) }, moved: { way.pulled(Double($0)) }, ended: { way.letGo(Double($0)) }))
        SoftEdge(edge: .top, height: room.safeAreaInsets.top + 22)
          .offset(y: -room.safeAreaInsets.top)
          .modifier(FitsVeil(way: way))
        // (its top is where the corner’s buttons are on any other page, over this one)
        FitsBar(seats: seats, hand: hand, go: { go($0) }, mini: mini)
          .frame(maxWidth: Room.widest)
          .offset(y: CGFloat(RoomsSums.barAt))
          // (read after the page, as the menu is: on iOS 27 what’s read last is what’s found on top where VoiceOver’s finger is)
          .accessibilitySortPriority(-1)
      }
      // (a page to the side is past the clock’s side of a phone that’s lying down as well)
      .onChange(of: Double(room.size.width + room.safeAreaInsets.leading + room.safeAreaInsets.trailing), initial: true) { _, now in way.step = max(1, now) }
    }
    // (where it is on the screen, and not only how large: Back brings a page in a little small, and it’s measured again as it comes to rest)
    .onGeometryChange(for: CGRect.self) { CGRect(origin: $0.frame(in: .global).origin, size: $0.size) } action: { measure($0) }
    .environment(hand)
    .onChange(of: still, initial: true) { _, now in way.still = now }
    .onChange(of: shows, initial: true) { _, now in tell(now) }
    .onDisappear { tell(false) }
    .onChange(of: stage.toTop) { _, _ in
      guard shows else { return }
      if way.down > 1 { way.tops += 1 } else { way.turn(to: 0) }
    }
    // (they’ve gone somewhere else: it begins at the first when they come back to it, and stays where it was behind a page of its own)
    .onChange(of: native.path) { _, now in if now != paper.at, leaves(now) { way.isLeft = true } }
    .onChange(of: seats.map(\.id), initial: true) { _, now in way.takes(now) }
    .onChange(of: Tooled(shows: shows, tools: tools?(hand.open)), initial: true) { _, now in tooled(now) }
    .task(id: Told(open: hand.open, isStill: hand.isStill, shows: shows, spoken: native.hasSpoken)) { await saysPage() }
    // (the ones beside it are made a moment after it, so that it opens as quickly as one page does)
    .task {
      try? await Task.sleep(nanoseconds: 700_000_000)
      if !Task.isCancelled { way.readies() }
    }
    #if DEBUG
      .task { await plays() }
    #endif
  }

  /// (by their names, so that each stays itself where there’s one more or one fewer)
  private var drawn: [String] { way.drawn.sorted().filter { hand.ids.indices.contains($0) }.map { hand.ids[$0] } }
  private func label(_ id: String) -> String { seats.first { $0.id == id }?.label ?? id.capitalized }

  private func one(_ id: String) -> some View {
    let isOpen = hand.open == id, place = hand.ids.firstIndex(of: id) ?? 0
    // (where the menu never draws in, what’s over it is never out of the way: there’s all of its room under every page)
    let foot = spoken || switched || type.isAccessibilitySize ? foot + slack : foot
    return SideScroll(id: id, paper: paper, notes: notes, isFirst: place == 0, foot: foot, slack: slack, way: way, inside: inside(id, way))
      .equatable()
      .environment(\.pageShows, shows && isOpen)
      .modifier(FitsPlace(place: place, way: way, at: way.at(place), isOpen: isOpen))
      .allowsHitTesting(isOpen)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(label(id))
      .accessibilityAction(named: "Next page") { turnsAloud(1) }
      .accessibilityAction(named: "Page before") { turnsAloud(-1) }
      .accessibilityScrollAction { edge in
        if edge == .trailing { turnsAloud(1) }
        if edge == .leading { turnsAloud(-1) }
      }
      .accessibilityHidden(true, isEnabled: !isOpen)
  }

  // MARK: Turning

  /// To one by its place in the bar, by something on a page, or by a press of `page:ready` and the like.
  private func go(_ to: String) { way.turn(to: to) }

  /// (`up`: there’s a page behind this one, and from the very edge is how to go back to it)
  private func begins(_ at: CGPoint) -> Bool { !way.isFar && !hand.isKept(at) && (paper.up == nil || at.x > 20) }

  /// (whoever can’t see it turn hears which it is)
  private func turnsAloud(_ by: Int) {
    let to = hand.place + by
    guard hand.ids.indices.contains(to) else { return }
    way.turn(to: to)
    AccessibilityNotification.Announcement(label(hand.ids[to])).post()
  }

  // MARK: What the rest of the app and the web page are told

  /// The bar’s where the corner’s buttons are, which the frame leaves out while it is; and what’s pressed as `page:ready` comes here.
  private func tell(_ now: Bool) {
    if now {
      if way.isLeft { way.starts() }
      stage.barred = paper.at
      native.turns = { to in
        guard hand.ids.contains(to) else { return false }
        go(to)
        return true
      }
    } else {
      way.told = nil
      if stage.tools?.at == paper.at { stage.tools = nil }
      guard stage.barred == paper.at else { return }
      stage.barred = nil
      native.turns = nil
    }
  }

  /// What’s over the menu, while this shows.
  private struct Tooled: Equatable {
    var shows: Bool
    var tools: StageTools?
  }
  private func tooled(_ now: Tooled) {
    if now.shows, let tools = now.tools { stage.tools = tools } else if stage.tools?.at == paper.at { stage.tools = nil }
  }

  private struct Told: Equatable {
    var open: String
    var isStill: Bool
    var shows: Bool
    var spoken: Bool
  }
  /// Which is open: at once as they show, a moment after any other’s settled, and again to a web page that’s begun again. Before there’s a web page to hear it (they were
  /// opened as they were kept) it’s nobody’s to know, and nothing waits to be told: which one it is by the time there is comes first, whatever they’ve turned to since.
  private func saysPage() async {
    guard native.hasSpoken else {
      way.told = nil
      return
    }
    let open = hand.open
    guard shows, hand.isStill, way.told != open else { return }
    if way.told != nil { try? await Task.sleep(nanoseconds: 300_000_000) }
    guard !Task.isCancelled else { return }
    way.told = open
    native.press("page", value: open)
  }

  private func measure(_ room: CGRect) {
    let wide = Double(room.width), tall = Double(room.height), foot = Double(room.minY) + RoomsSums.barAt + Double(FitsBarRoom.tall), menu = Double(room.maxY)
    // (only what’s changed: whatever reads one is drawn again each time it’s set)
    if hand.wide != wide { hand.wide = wide }
    if hand.tall != tall { hand.tall = tall }
    if hand.barFoot != foot { hand.barFoot = foot }
    if hand.menuTop != menu { hand.menuTop = menu }
  }

  #if DEBUG
    /// For their pictures: `-IFOpen ready` begins on that page, `-IFDown 700` is that far down it, and `-IFSwipe half`, or `whole`, is swiped on to the next.
    private func plays() async {
      let asks = UserDefaults.standard, down = asks.double(forKey: "IFDown"), far = asks.string(forKey: "IFSwipe")
      guard down > 0 || far != nil else { return }
      try? await Task.sleep(nanoseconds: 1_500_000_000)
      if down > 0 { way.goes = down }
      guard let far else { return }
      try? await Task.sleep(nanoseconds: 1_200_000_000)
      way.pulled(-hand.wide * 0.45)
      if far == "whole" { way.letGo(-hand.wide * 0.6) }
    }
  #endif
}

// MARK: - Where they are

/// Which pages are there, and where each is on its way from one to another. The hand itself (Frame/FitsHand.swift) is what the bar and the pictures read.
@MainActor @Observable final class FitsWay {
  let hand: FitsHand
  /// The ones that are there at all: the open one, and those beside it.
  private(set) var drawn: Set<Int> = [0]
  /// From one page to the next.
  var step: Double = 390
  /// Reduce Motion: nothing’s slid, and one fades to the next.
  var still = false {
    didSet { if still != oldValue, hand.isStill, isReady { drawn = near(hand.place) } }
  }
  /// The place is pressed again in the menu: to the top of the one that’s open. And they’ve all begun again: to the top of each, at once.
  var tops = 0
  private(set) var afresh = 0
  /// (for a picture) That far down the one that’s open.
  var goes: Double?
  /// How far the open one’s been scrolled, as much as the edge under the bar takes to come in.
  private(set) var veil: Double = 0

  /// Where they stand in a row, in pages, and which of those places is in the middle. One that’s far off comes in beside the one that’s open, so that none between are run through.
  private var seats: [Int: Int] = [:]
  private var middle = 0
  /// One that’s far off is on its way: a swipe waits until it’s come.
  private(set) var isFar = false

  /// How far down each was left.
  @ObservationIgnored var downs: [String: Double] = [:]
  /// Which one the web page that’s there was last told of.
  @ObservationIgnored var told: String?
  /// They’ve been somewhere else since.
  @ObservationIgnored var isLeft = false
  /// Where the open one is just now, on its way or not: a finger takes hold of it there.
  @ObservationIgnored fileprivate var shown: [Int: Double] = [:]
  @ObservationIgnored private var base: Double?
  @ObservationIgnored private var turns = 0
  @ObservationIgnored private var isReady = false

  init(_ ids: [String]) {
    hand = FitsHand(ids)
    #if DEBUG
      // (`-IFOpen ready`: it’s there from the first, whatever else is done as the page comes)
      guard let to = UserDefaults.standard.string(forKey: "IFOpen").flatMap({ ids.firstIndex(of: $0) }) else { return }
      hand.place = to
      middle = to
      drawn = [to]
    #endif
  }

  var down: Double { downs[hand.open] ?? 0 }
  fileprivate func at(_ place: Int) -> Double { Double(seat(place) - middle) * step }
  private func seat(_ place: Int) -> Int { seats[place] ?? place }
  /// (where nothing’s slid only the open one’s there, or what’s on another would be in the way of a finger on this)
  private func near(_ place: Int) -> Set<Int> { still ? [place] : Set([place - 1, place, place + 1].filter { hand.ids.indices.contains($0) }) }

  /// The ones to either side are there from now on.
  func readies() {
    guard !isReady else { return }
    isReady = true
    if hand.isStill { drawn = near(hand.place) }
  }

  /// The first of them, at once, and each at its top.
  func starts() {
    turns += 1
    base = nil
    isLeft = false
    afresh += 1
    downs = [:]
    veil = 0
    at(once: { self.hand.place = 0 })
    rests()
  }

  /// There’s one more of them, or one fewer: they stay on the page they’re on, or begin again where it’s that one that’s gone.
  func takes(_ ids: [String]) {
    guard ids != hand.ids, !ids.isEmpty else { return }
    guard let to = ids.firstIndex(of: hand.open) else {
      hand.takes(ids)
      return starts()
    }
    turns += 1
    base = nil
    at(once: {
      self.hand.takes(ids)
      self.hand.place = to
    })
    rests()
  }

  // MARK: By a finger

  func pulled(_ x: Double) {
    let from: Double
    if let base { from = base } else {
      turns += 1
      from = hand.isStill || still ? 0 : shown[hand.place] ?? 0
      base = from
      isReady = true
      let all = drawn.union(near(hand.place))
      if drawn != all { drawn = all }
      hand.begins()
    }
    // (with Reduce Motion nothing’s slid: it turns as it’s let go)
    if !still { hand.slid = FitsSums.slid(from + x, at: hand.place, step: step, count: hand.count) }
  }

  func letGo(_ x: Double) {
    guard let from = base else { return }
    base = nil
    // (0: the finger was taken away, by a call or the like)
    let to = x == 0 ? hand.place : FitsSums.turned(from + x, at: hand.place, wide: hand.wide, count: hand.count)
    if to == hand.place { moves(to) } else { turn(to: to) }
  }

  // MARK: To one of them

  /// (one by its name, which may not be there)
  func turn(to id: String) { if let to = hand.ids.firstIndex(of: id) { turn(to: to) } }
  func turn(to: Int) {
    guard to != hand.place, hand.ids.indices.contains(to) else { return }
    turns += 1
    base = nil
    hand.begins()
    let beside = seat(hand.place) + (to > hand.place ? 1 : -1)
    if drawn.contains(to), seat(to) == beside { return moves(to) }
    // It’s made first, out of sight, and comes in a moment later. What’s where it’ll be, or can’t be seen, goes.
    let mine = turns, open = hand.place
    isFar = true
    drawn = drawn.filter { $0 == open || $0 != to && seat($0) != beside && abs(at($0)) < step * 2 }.union([to])
    seats[to] = beside
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 25_000_000)
      if turns == mine { moves(to) }
    }
  }

  private func moves(_ to: Int) {
    let mine = turns
    withAnimation(still ? .easeInOut(duration: 0.15) : .spring(response: 0.36, dampingFraction: 1), completionCriteria: .logicallyComplete) {
      hand.slid = 0
      hand.place = to
      middle = seat(to)
      veil = RoomsSums.within((self.hand.ids.indices.contains(to) ? self.downs[self.hand.ids[to]] ?? 0 : 0) / 24)
    } completion: {
      if self.turns == mine { self.rests() }
    }
  }

  /// Only the open one and those beside it are kept, each in a place of its own again: nothing’s seen to move.
  private func rests() {
    at(once: {
      self.seats = [:]
      self.middle = self.hand.place
      self.hand.slid = 0
      self.isFar = false
      self.drawn = self.isReady ? self.near(self.hand.place) : [self.hand.place]
    })
    shown = [:]
    hand.rests()
  }
  private func at(once does: () -> Void) {
    var once = Transaction()
    once.disablesAnimations = true
    withTransaction(once, does)
  }

  /// The open one’s been scrolled.
  func scrolled(_ id: String, to now: Double) {
    downs[id] = now
    guard id == hand.open else { return }
    hand.read = now
    let veil = RoomsSums.within(now / 24)
    if self.veil != veil { self.veil = veil }
  }
}

/// One of them in its place in the row, and as far to a side as they’ve been swiped. Only this is drawn again as a finger moves.
private struct FitsPlace: ViewModifier {
  let place: Int
  let way: FitsWay
  let at: Double
  let isOpen: Bool

  func body(content: Content) -> some View {
    content
      // (with Reduce Motion they’re one on the other, and one fades to the next)
      .modifier(FitsSlid(place: place, way: way, x: way.still ? 0 : at + way.hand.slid))
      .opacity(way.still && !isOpen ? 0 : 1)
  }
}
/// (it knows where it is on its way there, so that a finger can take hold of it as it goes)
private struct FitsSlid: ViewModifier, Animatable {
  let place: Int
  let way: FitsWay
  var x: Double
  var animatableData: Double {
    get { x }
    set { x = newValue }
  }

  func body(content: Content) -> some View {
    way.shown[place] = x
    return content.offset(x: CGFloat(x))
  }
}

private struct FitsVeil: ViewModifier {
  let way: FitsWay
  func body(content: Content) -> some View { content.opacity(way.veil) }
}

// MARK: - One page

/// One of them, scrolled by itself. It’s only made again when there’s other news: turning the page changes nothing on it.
private struct SideScroll<Inside: View>: View, Equatable {
  let id: String
  let paper: Paper
  let notes: [Part]
  /// It’s the first, which has what’s to be said of the whole paper at its foot.
  let isFirst: Bool
  let foot: CGFloat
  let slack: CGFloat
  let way: FitsWay
  let inside: Inside
  @State private var position = ScrollPosition(edge: .top)
  @State private var mind: SideMind
  /// All that’s on it, where that has to be known.
  @State private var tall: Double = 0
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(id: String, paper: Paper, notes: [Part], isFirst: Bool, foot: CGFloat, slack: CGFloat, way: FitsWay, inside: Inside) {
    self.id = id
    self.paper = paper
    self.notes = notes
    self.isFirst = isFirst
    self.foot = foot
    self.slack = slack
    self.way = way
    self.inside = inside
    // (known from the first: it says it’s at its top before it’s told it’s come, and where it was left was lost to that)
    _mind = State(initialValue: SideMind(back: way.downs[id].flatMap { $0 > 1 ? $0 : nil }))
  }

  nonisolated static func == (a: SideScroll, b: SideScroll) -> Bool { a.id == b.id && a.paper == b.paper && a.foot == b.foot && a.slack == b.slack && a.isFirst == b.isFirst }

  private var more: CGFloat { slack > 0 ? CGFloat(ShelfSpots.more(tall: tall, room: way.hand.tall, foot: Double(foot), slack: Double(slack))) : 0 }

  var body: some View {
    let isMeasured = slack > 0
    ScrollView {
      VStack(alignment: .leading, spacing: 22) {
        FitsUnder(notes)
        inside
        if isFirst { PaperParts(paper: paper, parts: []) }
      }
      .padding(.horizontal, Room.side)
      // (as far under the bar as it’s drawn, which comes 3 into the page)
      .padding(.top, 25)
      .onGeometryChange(for: Double.self) { isMeasured ? Double($0.size.height) : 0 } action: { tall = $0 }
      .padding(.bottom, foot + more)
      .frame(maxWidth: Room.widest)
      .frame(maxWidth: .infinity)
    }
    .scrollIndicators(.hidden)
    .scrollPosition($position)
    .modifier(FitsHolds(hand: way.hand))
    .onScrollGeometryChange(for: Double.self) { scroll in
      (Double(scroll.contentOffset.y + scroll.contentInsets.top) * 2).rounded() / 2
    } action: { _, now in
      moved(to: now)
    }
    .onAppear {
      if let y = mind.back { position.scrollTo(y: CGFloat(y)) }
    }
    .task {
      guard mind.back != nil else { return }
      // (again, where it hadn’t been laid out yet, and then wherever it’s come to is where it is. The same place asked for twice is asked for once, so it’s a hair further every other time)
      for n in 1...4 {
        try? await Task.sleep(nanoseconds: 50_000_000)
        guard !Task.isCancelled, let y = mind.back else { return }
        if abs(mind.seen - y) > 1 { position.scrollTo(y: CGFloat(y + (n % 2 == 1 ? 0.5 : 0))) }
      }
      try? await Task.sleep(nanoseconds: 50_000_000)
      guard mind.back != nil else { return }
      mind.back = nil
      moved(to: mind.seen)
    }
    .onChange(of: shows, initial: true) { _, now in if now { tell(isNew: true) } }
    .onChange(of: way.tops) { _, _ in if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .top) } } }
    .onChange(of: way.afresh) { _, _ in
      mind.back = nil
      position.scrollTo(edge: .top)
    }
    .onChange(of: way.goes) { _, now in if shows, let now { position.scrollTo(y: CGFloat(now)) } }
  }

  private func moved(to now: Double) {
    mind.seen = now
    if let back = mind.back {
      guard abs(back - now) < 1 else { return }
      mind.back = nil
    }
    way.scrolled(id, to: max(0, now))
    tell(isNew: false)
  }

  /// What the rest of the app does by how far down it is: the menu tucks itself away as it’s read. One that’s just been turned to says so with the menu there.
  private func tell(isNew: Bool) {
    guard shows else { return }
    let now = max(0, way.downs[id] ?? 0)
    stage.isAtTop = now < 6
    if stage.veil != 0 { stage.veil = 0 }
    if stage.sheetUp { stage.sheetUp = false }
    if isNew {
      way.hand.read = now
      mind.turned = now
      if stage.tucked { stage.tucked = false }
    } else { mind.turned = stage.reads(to: now, since: mind.turned) }
  }
}

/// Where one of them has been read to. (Not watched: nothing’s drawn by it)
private final class SideMind {
  var seen: Double = 0
  /// Where it was left, until it’s there again.
  var back: Double?
  var turned: Double = 0
  init(back: Double?) { self.back = back }
}
