import Accessibility
import Observation
import SwiftUI

/// Fitness as an app at 12 has it: seven pages side by side, with a bar over them that has a small picture of each. A swipe turns to the one beside it, and the bar to any.
struct FitsPage: View {
  private let paper: Paper
  private let pages: [FitsId: FitsMore]
  @State private var way = FitsWay()
  @Environment(Stage.self) private var stage
  @Environment(Native.self) private var native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ paper: Paper) {
    self.paper = paper
    pages = paper.fits
  }

  private var hand: FitsHand { way.hand }

  var body: some View {
    // (nothing here reads how far it’s been swiped or scrolled: it’d all be made again at every step of a finger)
    GeometryReader { room in
      ZStack(alignment: .top) {
        FitsLights(hand: hand)
        ZStack(alignment: .top) {
          ForEach(way.drawn.sorted(), id: \.self) { place in
            one(FitsId.at(place)).transition(.identity)
          }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(Rectangle())
        .gesture(PagePull(begins: { begins($0) }, moved: { way.pulled(Double($0)) }, ended: { way.letGo(Double($0)) }))
        SoftEdge(edge: .top, height: room.safeAreaInsets.top + 22)
          .offset(y: -room.safeAreaInsets.top)
          .modifier(FitsVeil(way: way))
        // (its top is where the bar in Library is, over the page)
        FitsBar(pages: pages, hand: hand) { go($0) }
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
      if way.down > 1 { way.tops += 1 } else { go(.all) }
    }
    // (they’ve gone somewhere else: it begins at All when they come back to it, and stays where it was behind a page of its own)
    .onChange(of: native.path) { _, now in if now != paper.at, !now.hasPrefix(paper.at + "/") { way.isLeft = true } }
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

  private func one(_ id: FitsId) -> some View {
    let isOpen = hand.open == id
    return FitsScroll(id: id, paper: paper, pages: pages, way: way)
      .equatable()
      .environment(\.pageShows, shows && isOpen)
      .modifier(FitsPlace(place: id.place, way: way, at: way.at(id.place), isOpen: isOpen))
      .allowsHitTesting(isOpen)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(pages[id]?.label ?? id.rawValue.capitalized)
      .accessibilityAction(named: "Next page") { turnsAloud(1) }
      .accessibilityAction(named: "Page before") { turnsAloud(-1) }
      .accessibilityScrollAction { edge in
        if edge == .trailing { turnsAloud(1) }
        if edge == .leading { turnsAloud(-1) }
      }
      .accessibilityHidden(!isOpen)
  }

  // MARK: Turning

  /// To one by its place in the bar, by something on a page, or by a press of `page:ready` and the like.
  private func go(_ to: FitsId) { way.turn(to: to.place) }

  /// (`up`: there’s a page behind this one, and from the very edge is how to go back to it)
  private func begins(_ at: CGPoint) -> Bool { !way.isFar && !hand.isKept(at) && (paper.up == nil || at.x > 20) }

  /// (whoever can’t see it turn hears which it is)
  private func turnsAloud(_ by: Int) {
    let to = hand.place + by
    guard FitsId.allCases.indices.contains(to) else { return }
    go(FitsId.at(to))
    AccessibilityNotification.Announcement(pages[FitsId.at(to)]?.label ?? FitsId.at(to).rawValue.capitalized).post()
  }

  // MARK: What the rest of the app and the web page are told

  /// The bar’s where the corner’s buttons are, which the frame leaves out while it is; and what’s pressed as `page:ready` comes here.
  private func tell(_ now: Bool) {
    if now {
      if way.isLeft { way.starts(at: .all) }
      stage.barred = paper.at
      native.turns = { to in
        guard let to = FitsId(rawValue: to) else { return false }
        go(to)
        return true
      }
    } else {
      way.told = nil
      guard stage.barred == paper.at else { return }
      stage.barred = nil
      native.turns = nil
    }
  }

  private struct Told: Equatable {
    var open: FitsId
    var isStill: Bool
    var shows: Bool
    var spoken: Bool
  }
  /// Which is open: at once as Fitness shows, a moment after any other’s settled, and again to a web page that’s begun again. Before there’s a web page to hear it (Fitness was
  /// opened as it was kept) it’s nobody’s to know, and nothing waits to be told: which one it is by the time there is comes first, whatever they’ve turned to since.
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
    native.press("page", value: open.rawValue)
  }

  private func measure(_ room: CGRect) {
    let wide = Double(room.width), tall = Double(room.height), foot = Double(room.minY) + RoomsSums.barAt + Double(FitsBar.tall), menu = Double(room.maxY)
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

// MARK: - Where the seven are

/// Which pages are there, and where each is on its way from one to another. The hand itself (Frame/FitsHand.swift) is what the bar and the pictures read.
@MainActor @Observable final class FitsWay {
  let hand = FitsHand()
  /// The ones that are there at all: the open one, and those beside it.
  private(set) var drawn: Set<Int> = [0]
  /// From one page to the next.
  var step: Double = 390
  /// Reduce Motion: nothing’s slid, and one fades to the next.
  var still = false {
    didSet { if still != oldValue, hand.isStill, isReady { drawn = near(hand.place) } }
  }
  /// Fitness is pressed again in the menu: to the top of the one that’s open. And they’ve all begun again: to the top of each, at once.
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
  @ObservationIgnored var downs: [FitsId: Double] = [:]
  /// Which one the web page that’s there was last told of.
  @ObservationIgnored var told: FitsId?
  /// They’ve been somewhere that isn’t Fitness since.
  @ObservationIgnored var isLeft = false
  /// Where the open one is just now, on its way or not: a finger takes hold of it there.
  @ObservationIgnored fileprivate var shown: [Int: Double] = [:]
  @ObservationIgnored private var base: Double?
  @ObservationIgnored private var turns = 0
  @ObservationIgnored private var isReady = false

  #if DEBUG
    /// (`-IFOpen ready`: it’s there from the first, whatever else is done as the page comes)
    init() {
      guard let to = UserDefaults.standard.string(forKey: "IFOpen").flatMap(FitsId.init(rawValue:)) else { return }
      hand.place = to.place
      middle = to.place
      drawn = [to.place]
    }
  #endif

  var down: Double { downs[hand.open] ?? 0 }
  fileprivate func at(_ place: Int) -> Double { Double(seat(place) - middle) * step }
  private func seat(_ place: Int) -> Int { seats[place] ?? place }
  /// (where nothing’s slid only the open one’s there, or what’s on another would be in the way of a finger on this)
  private func near(_ place: Int) -> Set<Int> { still ? [place] : Set([place - 1, place, place + 1].filter { FitsId.allCases.indices.contains($0) }) }

  /// The ones to either side are there from now on.
  func readies() {
    guard !isReady else { return }
    isReady = true
    if hand.isStill { drawn = near(hand.place) }
  }

  /// There, at once, and at its top.
  func starts(at id: FitsId) {
    turns += 1
    base = nil
    isLeft = false
    afresh += 1
    downs = [:]
    veil = 0
    at(once: { self.hand.place = id.place })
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
    if !still { hand.slid = FitsSums.slid(from + x, at: hand.place, step: step) }
  }

  func letGo(_ x: Double) {
    guard let from = base else { return }
    base = nil
    // (0: the finger was taken away, by a call or the like)
    let to = x == 0 ? hand.place : FitsSums.turned(from + x, at: hand.place, wide: hand.wide)
    if to == hand.place { moves(to) } else { turn(to: to) }
  }

  // MARK: To one of them

  func turn(to: Int) {
    guard to != hand.place, FitsId.allCases.indices.contains(to) else { return }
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
      veil = RoomsSums.within((downs[FitsId.at(to)] ?? 0) / 24)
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
  func scrolled(_ id: FitsId, to now: Double) {
    downs[id] = now
    guard id == hand.open else { return }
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

/// One of the seven, scrolled by itself. It’s only made again when there’s other news: turning the page changes nothing on it.
private struct FitsScroll: View, Equatable {
  let id: FitsId
  let paper: Paper
  let pages: [FitsId: FitsMore]
  let way: FitsWay
  @State private var position = ScrollPosition(edge: .top)
  @State private var mind: Mind
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  /// (not watched: nothing’s drawn by it)
  private final class Mind {
    var seen: Double = 0
    /// Where it was left, until it’s there again.
    var back: Double?
    var turned: Double = 0
    init(back: Double?) { self.back = back }
  }

  init(id: FitsId, paper: Paper, pages: [FitsId: FitsMore], way: FitsWay) {
    self.id = id
    self.paper = paper
    self.pages = pages
    self.way = way
    // (known from the first: it says it’s at its top before it’s told it’s come, and where it was left was lost to that)
    _mind = State(initialValue: Mind(back: way.downs[id].flatMap { $0 > 1 ? $0 : nil }))
  }

  nonisolated static func == (a: FitsScroll, b: FitsScroll) -> Bool { a.id == b.id && a.paper == b.paper }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 22) {
        FitsUnder(paper.fitsNotes)
        inside
        if id == .all { PaperParts(paper: paper, parts: []) }
      }
      .padding(.horizontal, Room.side)
      // (as far under the bar as it’s drawn, which comes 3 into the page)
      .padding(.top, 25)
      .padding(.bottom, 17)
      .frame(maxWidth: Room.widest)
      .frame(maxWidth: .infinity)
    }
    .scrollIndicators(.hidden)
    .scrollPosition($position)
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

  @ViewBuilder private var inside: some View {
    switch pages[id] {
    case .all(let p)?: FitsAllView(p, week: week, shape: shape) { way.turn(to: $0.place) }
    case .ready(let p)?: FitsReadyView(p)
    case .week(let p)?: FitsWeekView(p)
    case .shape(let p)?: FitsShapeView(p)
    case .power(let p)?: FitsPowerView(p)
    case .race(let p)?: FitsRaceView(p)
    case .ride(let p)?: FitsRideView(p)
    // (one that couldn’t be read)
    case nil: SeeAll()
    }
  }
  private var week: FitsPiece<FitsWeek>? { if case .week(let p)? = pages[.week] { p } else { nil } }
  private var shape: FitsPiece<FitsShape>? { if case .shape(let p)? = pages[.shape] { p } else { nil } }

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
      mind.turned = now
      if stage.tucked { stage.tucked = false }
    } else { mind.turned = stage.reads(to: now, since: mind.turned) }
  }
}

/// All’s two lights behind the words, faint and still. They go as it’s swiped away.
private struct FitsLights: View {
  let hand: FitsHand
  @Environment(\.colorScheme) private var scheme
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.accessibilityReduceTransparency) private var solid

  var body: some View {
    if contrast != .increased, !solid {
      let isDark = scheme == .dark
      Canvas { context, size in
        let all: [(ink: Color, clear: Double, x: Double, y: Double, wide: Double, tall: Double)] = [
          (isDark ? Glow.hex(0xff8460) : Glow.hex(0xffaa82), isDark ? 0.22 : 0.34, 0.78, 0.2, 345, 225), (isDark ? Glow.hex(0x4f83ff) : Glow.hex(0x78a0ff), isDark ? 0.17 : 0.26, 0, 0.34, 315, 270),
        ]
        for one in all {
          var its = context
          its.translateBy(x: size.width * CGFloat(one.x), y: size.height * CGFloat(one.y))
          its.scaleBy(x: 1, y: CGFloat(one.tall / one.wide))
          let round = CGFloat(one.wide)
          its.fill(
            Path(ellipseIn: CGRect(x: -round, y: -round, width: round * 2, height: round * 2)),
            with: .radialGradient(Gradient(colors: [one.ink.opacity(one.clear), one.ink.opacity(0)]), center: .zero, startRadius: 0, endRadius: round))
        }
      }
      .modifier(Going(hand: hand))
      .ignoresSafeArea()
      .allowsHitTesting(false)
      .accessibilityHidden(true)
    }
  }

  private struct Going: ViewModifier {
    let hand: FitsHand
    func body(content: Content) -> some View { content.opacity(max(0, 1 - abs(Double(hand.place) - hand.slid / max(1, hand.wide)))) }
  }
}
