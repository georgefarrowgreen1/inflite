import Accessibility
import SwiftUI
import UIKit

/// The hour as the sun’s dragged, for the pages to hear without being drawn again each time.
private struct HourEar: View {
  let hears: (Double?) -> Void
  @Environment(Stage.self) private var stage

  var body: some View { Color.clear.accessibilityHidden(true).onChange(of: stage.hour) { _, now in hears(now) } }
}

/// What Library’s page goes into over the menu: its own ground, and nothing of it’s left behind what’s there. All of it goes from 72 over the menu, and what’s at the end of a row before it gets to Search and +. Drawn in, it only goes
/// as it comes to the menu; and while something’s said in passing it’s gone before that. (By itself, so that nothing but this is drawn again as they’re drawn in)
private struct ShelfFade: View {
  let path: String
  /// From the foot of the screen to the menu’s top, and from its side to the orb’s.
  let menu: CGFloat
  let side: CGFloat
  let isAside: Bool
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityVoiceOverEnabled) private var spoken
  @Environment(\.accessibilitySwitchControlEnabled) private var switched
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let stays = spoken || switched || type.isAccessibilitySize, isSaid = native.said != nil && native.over == nil
    let place = ShelfSpots.place(isThere: stage.tools?.at == path, isTucked: stage.tucked && !stays, isAside: isAside, isSaid: isSaid, stays: stays)
    let over = CGFloat(ShelfSpots.tall + ShelfSpots.gap), words = place == .over ? over : 0
    ZStack(alignment: .bottomTrailing) {
      edge(from: 24, middle: nil, to: 0)
      edge(from: 72, middle: 24, to: 0).opacity(stage.tucked && !stays ? 0 : 1)
      corner(over).opacity(place == .over ? 1 : 0)
      edge(from: words + 110, middle: nil, to: words + 68).opacity(isSaid ? 1 : 0)
    }
    .animation(.easeInOut(duration: still ? 0.15 : 0.28), value: place)
    .animation(.easeInOut(duration: still ? 0.15 : 0.28), value: isSaid)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  /// From nothing so far over the menu, a little over half at `middle`, to all of it.
  private func edge(from: CGFloat, middle: CGFloat?, to: CGFloat) -> some View {
    let tall = menu + from
    var stops = [Gradient.Stop(color: Room.ground.opacity(0), location: 0)]
    if let middle { stops.append(Gradient.Stop(color: Room.ground.opacity(0.55), location: (from - middle) / tall)) }
    stops.append(Gradient.Stop(color: Room.ground, location: (from - to) / tall))
    return LinearGradient(stops: stops, startPoint: .top, endPoint: .bottom).frame(maxWidth: .infinity).frame(height: tall)
  }
  /// What’s behind the two of them, from 52 left of them and 62 over them: softly enough that a figure going behind it fades, and isn’t cut in two.
  private func corner(_ over: CGFloat) -> some View {
    let wide = side + CGFloat(ShelfSpots.wide) + 52, tall = menu + over + 62
    return LinearGradient(stops: [.init(color: Room.ground.opacity(0), location: 0), .init(color: Room.ground, location: 50 / tall)], startPoint: .top, endPoint: .bottom)
      .mask { LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 30 / wide)], startPoint: .leading, endPoint: .trailing) }
      .frame(width: wide, height: tall)
  }
}

/// The app’s own pages: the one that shows, the ones behind it, and how one opens out of another. A page opens out of what was touched and closes
/// back into it; pulled down, in from the edge or pinched, it’s in the hand and can be thrown away. The lake is behind the pages that are over
/// it, and goes with them. The menu stays where it is.
struct OwnPages: View {
  let native: Native
  /// False while the web page shows: they stay ready, and draw nothing.
  let shows: Bool

  @State private var trail: Trail
  @State private var layers: [Layer]
  /// The page that shows. The web page is there too, or on its way.
  @State private var front: String
  /// While it’s in the hand: what’s behind it.
  @State private var held: String?
  /// With less motion nothing follows the finger, so this is whether it’s been pulled far enough.
  @State private var isFar = false
  @State private var room = CGSize(width: 390, height: 844)
  @State private var turn = 0
  @State private var typing = false
  @State private var heldScene: Scene?
  /// Nothing’s on its way anywhere, so a lake that’s covered needn’t be drawn.
  @State private var isStill = true
  /// Whether it’s broad day at the hour the sun’s been dragged to, while it has been.
  @State private var isLit: Bool?
  @ScaledMetric(relativeTo: .body) private var text: CGFloat = 100
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.colorScheme) private var scheme
  @Environment(\.scenePhase) private var phase

  /// (not watched here: only what draws with it is drawn again as the sun’s dragged)
  private var stage: Stage { Stage.shared }

  private struct Layer: Identifiable {
    let id: String
    /// Where it is while it isn’t the whole screen.
    var hand: Hand?
    /// How far another has opened over it.
    var depth: Double = 0
    var seen: Double = 1
    var from: Touched?
    /// How many screens to the side: the day, week or month before or after goes past as the next one comes.
    var slid: Double = 0
  }

  /// As many as are kept ready behind the one that shows, as they were left.
  private static let most = 6

  init(native: Native, shows: Bool) {
    self.native = native
    self.shows = shows
    let path = native.path
    // (opened where they were as they left, back goes where it did)
    _trail = State(initialValue: Trail(native.came, now: path))
    _layers = State(initialValue: [Layer(id: path)])
    _front = State(initialValue: path)
  }

  // MARK: - What’s drawn

  private var paper: Paper? { native.papers[front] }
  private func look(_ path: String) -> Paper.Look { native.papers[path]?.look ?? (path == "/" || path.hasPrefix("/day/") || path == "/weather" || path == "/ask" || path.hasPrefix("/astra") ? .full : .plain) }
  private func isFull(_ path: String) -> Bool { !isShut(path) && look(path) == .full }
  /// It’s locked, and covered whatever’s on it.
  private func isShut(_ path: String) -> Bool { Locks.shared.isShut(path) }
  private func isSky(_ path: String) -> Bool { path.hasPrefix("/weather") && native.papers[path]?.isOverSky == true }
  /// Ask has a line at its foot in the menu’s place, which goes up with the keyboard and never away.
  private func hasLine(_ path: String) -> Bool { path == "/ask" && native.papers[path]?.mind?.hasLine == true }
  /// Not over a conversation, whose own box is at the foot, nor in Astra, but for a ride that’s only being set up.
  private var hasMenu: Bool { (!typing || hasLine(front)) && (!front.hasPrefix("/astra") || paper?.setsUpRide == true) && (!NativePaths.isChat(front) || isShut(front)) && !isOut(front) && !isAlone(front) }
  /// One workout, planning a route, the rain and the first time in have the whole screen, with what there is to press at their own foot.
  private func isAlone(_ path: String) -> Bool { isWorkout(path) || isPlanner(path) || isRain(path) || path == "/welcome" }
  /// Astra’s garage, events, times and the big screen are as dark as her valley is, where they’re drawn by the app.
  private func isStudio(_ path: String) -> Bool { path.hasPrefix("/astra/") && native.papers[path]?.parts.contains { if case .studio = $0.what { true } else { false } } == true }
  /// The rain map, which is dark and all of the screen. One that’s read off the web is as any page is.
  private func isRain(_ path: String) -> Bool { path == "/weather/map" && native.papers[path]?.parts.contains { if case .late(.rain) = $0.what { true } else { false } } == true }
  /// Astra’s front page, and a ride: what they draw is over all of the lake, so there’s none to see once they’ve arrived.
  private func hasOwnGround(_ path: String) -> Bool { ["/astra", "/astra/ride", "/astra/phone"].contains(path) && native.papers[path] != nil && isFull(path) }
  /// Library’s seven, which have Search and + over the menu.
  private func isShelf(_ path: String) -> Bool { native.papers[path]?.tools != nil || path == "/library" && native.papers[path]?.parts.contains { if case .shelf = $0.what { true } else { false } } == true }
  private func isPlanner(_ path: String) -> Bool { native.papers[path]?.isPlanner == true }
  /// It’s dark whatever the hour.
  private func isWorkout(_ path: String) -> Bool { path.hasPrefix("/fitness/workouts/") && native.papers[path]?.parts.contains { if case .plan = $0.what { true } else { false } } == true }
  /// Recording: the whole screen’s its own, with nothing over it, and it’s left by its own button.
  private func isOut(_ path: String) -> Bool { path == NativePaths.record && native.papers[path]?.ride != nil }
  // (a ride’s left by its own button: a slip of the hand would stop it. While it’s being set up there’s nothing to stop)
  private var isRiding: Bool { front == "/astra/ride" && look(front) == .full && native.papers[front].map { !$0.stands } ?? false }
  /// Over the lake a page is light by day and dark otherwise. Any other goes by the phone.
  private func tone(_ path: String) -> ColorScheme {
    // (Ask dims the lake, whatever the hour, and the weather’s cards are the colour of the sky)
    if isShut(path) { return .dark }
    if path == "/ask" || isSky(path) || isWorkout(path) || isRain(path) || isStudio(path) { return .dark }
    if isOut(path), let ride = native.papers[path]?.ride, isFull(path) || ride.dim == true { return .dark }
    guard isFull(path) else { return scheme }
    let isBright = SceneSums.isBright(native.papers[path]?.scene ?? heldScene)
    return (path == front ? isLit ?? isBright : isBright) ? .light : .dark
  }
  /// Where back goes: up to the week or the month from a day or a week, and otherwise to wherever they were.
  private func behind(_ path: String) -> String? {
    if Trail.near(path) != nil { return native.papers[path]?.up?.href }
    if Trail.isPlace(path) { return native.papers[path]?.up?.href }
    return trail.before ?? native.papers[path]?.up?.href
  }
  private func canGoBack(_ path: String) -> Bool { !(path == front && isRiding) && !isOut(path) && (!Trail.isPlace(path) || native.papers[path]?.up != nil) }

  /// The whole screen, and what’s kept clear round it.
  private struct Space {
    let edges: EdgeInsets
    let all: CGSize
    @MainActor init(_ space: GeometryProxy) {
      edges = space.safeAreaInsets
      all = CGSize(width: space.size.width + edges.leading + edges.trailing, height: space.size.height + edges.top + edges.bottom)
    }
    /// The keyboard’s what’s at the foot, or the bar there is for one that’s plugged in. (By itself the phone keeps 34 clear, at most)
    var isOverKeys: Bool { edges.bottom > 44 }
    /// How far the menu’s let down towards the foot of the screen, as in Apple’s own. Over the keyboard there’s only ever the line, which is held a little above it.
    var down: CGFloat { isOverKeys ? -CGFloat(FootLine.overKeys) : edges.bottom > 20 ? 12 : -8 }
    /// It’s on its side, with room right of the orb for what would be over the menu.
    var isAside: Bool { ShelfSpots.isAside(wide: Double(all.width), tall: Double(all.height), edge: Double(max(edges.leading, edges.trailing))) }
  }

  // (in small pieces: it’s too much for the compiler as one)
  var body: some View {
    listening
      .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in types(true) }
      .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in types(false) }
      .accessibilityAction(.escape) { if canGoBack(front) { goBack() } }
  }

  private var listening: some View {
    GeometryReader { proxy in inHand(Space(proxy)) }
      .background { ClockWords(isOver: shows, isFull: isFull(front), scheme: tone(front)) }
      .background { HourEar(hears: lights) }
      .background { if shows { keys } }
      .onChange(of: native.path) { (_: String, now: String) in follow(now) }
      .onAppear { native.been = trail.paths }
      .onChange(of: paper?.scene, initial: true) { (_: Scene?, now: Scene?) in if let now { heldScene = now } }
  }

  /// (what’s open over the page is shut first, whoever hears the key)
  private var keys: some View {
    let isOver = native.over != nil, isHeld = isRiding || isOut(front)
    var its = KeyWays(back: nil)
    if isOver || MindHolds.shared.open != nil || isHolding || canGoBack(front) { its.back = { leaves() } }
    if !isOver, !isHeld { its.place = { goes($0) } }
    return its
  }
  /// A message is held, over all of this.
  private var isHolding: Bool { TalkHolds.shared.open != nil }
  private func leaves() { if native.over != nil { native.shut() } else if isHolding { TalkHolds.shared.shut() } else if MindHolds.shared.open != nil { MindHolds.shared.shut() } else if held == nil { goBack() } }
  private func goes(_ to: String) { if native.path == to { stage.toTop += 1 } else { native.open(to) } }

  private func lights(_ hour: Double?) {
    let now: Bool? = hour.map { SceneSums.isBright(paper?.scene ?? heldScene, hour: $0) }
    if now != isLit { withAnimation(.easeInOut(duration: 0.35)) { isLit = now } }
  }

  /// All of it, with the hand that holds it.
  private func inHand(_ space: Space) -> some View {
    stack(space)
      .frame(width: space.all.width, height: space.all.height, alignment: .topLeading)
      .contentShape(Rectangle())
      .offset(x: -space.edges.leading, y: -space.edges.top)
      .gesture(pull)
      .gesture(pinch)
      .onChange(of: space.all, initial: true) { (_: CGSize, now: CGSize) in room = now }
  }

  private var pull: HoldPull {
    HoldPull(edge: shows && canGoBack(front) && !isHolding, down: shows && canPull && !isHolding, began: { _ in holdBegan() }, moved: { holdMoved($0, $1) }, ended: { pullEnded($0) })
  }
  private var pinch: HoldPinch {
    HoldPinch(isOn: shows && canPinch && !isHolding, began: { holdBegan() }, moved: { pinched($0, $1, $2) }, ended: { holdEnded($0) })
  }

  private func stack(_ space: Space) -> some View {
    ZStack(alignment: .topLeading) {
      lakeLayer(lakeOf, space)
      ForEach(Array(layers.enumerated()), id: \.element.id) { at, layer in pageLayer(layer, at: at, space) }
      foot(space)
        .padding(.bottom, space.edges.bottom)
        .frame(width: space.all.width, height: space.all.height, alignment: .bottom)
        // (read last, after everything the pages put in an order of their own. iOS 27 also goes by that order for what’s on top where VoiceOver’s finger is: level with a page’s, the menu was found to be what’s under it)
        .accessibilitySortPriority(-1)
        .accessibilityHidden(true, isEnabled: isHolding)
        .zIndex(1000)
      // (a page with no menu has its own buttons at its foot, so it’s said under Back there)
      if let note, !hasMenu {
        TroubleNote(trouble: note, from: native.from(front))
          .padding(.top, space.edges.top + PageTop.tall + 6)
          .frame(width: space.all.width)
          .environment(\.colorScheme, tone(front))
          .transition(.opacity)
          .zIndex(1000)
      }
      TalkHeld(native: native, room: space.all, edges: space.edges, shows: shows)
        .environment(\.colorScheme, tone(front))
        .zIndex(1100)
    }
  }

  private func lakeLayer(_ lake: Lake, _ space: Space) -> some View {
    // (nor under a sheet, where each touch in that would have it at its quickest)
    let rests: Bool = lake.rests || !shows || phase == .background || native.over != nil
    let ground = Backdrop(scene: lake.scene ?? heldScene, look: .full, rests: rests, isRead: lake.isRead)
    return HeldPage(hand: lake.hand ?? .whole(space.all), depth: lake.depth, room: space.all, from: lake.from, ground: ground, inside: EmptyView())
      .environment(\.colorScheme, tone(lake.id ?? front))
      .environment(\.overSky, isSky(lake.id ?? front))
      .environment(\.valleyIsUnder, native.over != nil && !lake.rests)
      .opacity(lake.seen)
      .zIndex(Double(lake.at * 2 - 1))
  }

  /// How much of its foot a page keeps clear for the menu, or for the line and what’s over it.
  private func clear(_ path: String, _ space: Space) -> CGFloat {
    guard hasMenu else { return 0 }
    guard hasLine(path), let mind = native.papers[path]?.mind, let now = lineNow(mind, space) else { return Room.menu - space.down + 12 }
    let holds = FootLine.holdsGold(tall: Double(space.all.height), text: Double(text) / 100, isLargest: type.isAccessibilitySize), rest = MindFootNow.of(mind, hands: .rest, hasWords: false, holdsGold: holds)
    // (where gold’s the last thing on the page itself, no room’s kept for it here as well)
    return CGFloat(FootLine.clear(slot: now.slot, atRest: rest?.slot ?? .nothing, isStart: mind.state == .ready || rest?.isGoldInPage == true, isOverKeys: space.isOverKeys, down: Double(space.down), tall: Double(space.all.height), text: Double(text) / 100, grown: Double(MindTalk.shared.grown)))
  }
  private func lineNow(_ mind: MindPart?, _ space: Space) -> MindFootNow? { MindTalk.shared.foot(mind, tall: space.all.height, text: text / 100, isLargest: type.isAccessibilitySize) }

  private func pageLayer(_ layer: Layer, at: Int, _ space: Space) -> some View {
    let menu = clear(layer.id, space)
    let isFront = layer.id == front
    return HeldPage(hand: layer.hand ?? .whole(space.all), depth: layer.depth, room: space.all, from: layer.from, ground: ground(layer.id), inside: page(layer, space, menu: menu))
      .offset(x: layer.slid * space.all.width)
      .opacity(layer.seen)
      .environment(\.colorScheme, tone(layer.id))
      .environment(\.overSky, isSky(layer.id))
      .allowsHitTesting(isFront && held == nil)
      .accessibilityHidden(true, isEnabled: !isFront || isHolding)
      .zIndex(Double(at * 2))
  }

  @ViewBuilder private func ground(_ path: String) -> some View { if isFull(path) { Color.clear } else { Room.ground } }

  private struct Lake {
    var id: String?
    var at = 0
    var hand: Hand?
    var depth: Double = 0
    var seen: Double = 0
    var from: Touched?
    var scene: Scene?
    var rests = true
    /// Its page’s words are straight on it.
    var isRead = false
  }
  /// Whose the one lake is: the last page that’s over it. Two that are, one after the other, share it.
  private var lakeOf: Lake {
    guard let last = layers.lastIndex(where: { $0.seen > 0 && isFull($0.id) }) ?? layers.lastIndex(where: { isFull($0.id) }) else { return Lake() }
    var first = last
    while first > 0, isFull(layers[first - 1].id), layers[first - 1].hand == nil { first -= 1 }
    let its = layers[last], shares = first < last
    let covered = layers[(last + 1)...].contains { $0.seen > 0 }
    return Lake(id: its.id, at: first, hand: its.hand, depth: its.depth, seen: shares ? 1 : its.seen, from: its.from, scene: native.papers[its.id]?.scene, rests: its.seen == 0 || isStill && (covered || hasOwnGround(its.id)) || native.papers[its.id]?.mind?.hidesLake == true, isRead: native.papers[its.id]?.isOnLake == true)
  }

  private func page(_ layer: Layer, _ space: Space, menu: CGFloat) -> some View {
    let edges = space.edges
    let its = native.papers[layer.id], isFront = layer.id == front, hasBack = canGoBack(layer.id)
    let isOut = isOut(layer.id), hasTop = !isOut && (PageTop.has(its, back: hasBack) || !isFull(layer.id))
    // (it’s covered and not taken away: what’s half written or half planned on it is there as it’s opened again. As something’s shut it’s gone at once, and it comes back softly)
    let isShut = isShut(layer.id), isHidden = isShut || native.stale.contains(layer.id)
    return ZStack(alignment: .top) {
      ZStack {
        ZStack {
          // (said to be on its way, or not to be had, it’s no page of its own: LatePage says so in its picture)
          if let its, !its.stands { OwnPage(paper: its).equatable() } else if !isShut { LatePage(path: layer.id, paper: its, isFull: isFull(layer.id)) }
        }
        .opacity(isHidden ? 0 : 1)
        .allowsHitTesting(!isHidden)
        // (said only when it’s so, here and wherever one of these is inside another: “not hidden” is an answer of its own, and with the one round it saying so a page under its cover could still be read out)
        .accessibilityHidden(true, isEnabled: isHidden)
        .transaction(value: isHidden) { if isHidden { $0.animation = nil } }
        if isHidden, !isShut, its != nil { LatePage(path: layer.id, isFull: isFull(layer.id)).transition(.identity) }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .safeAreaPadding(.top, edges.top + (hasTop ? PageTop.tall : 0))
      .safeAreaPadding(.bottom, edges.bottom + (isFull(layer.id) && layer.id.hasPrefix("/astra") ? 0 : menu))
      .safeAreaPadding(.leading, edges.leading)
      .safeAreaPadding(.trailing, edges.trailing)
      if isShut {
        LockFace(areas: Locks.shared.shut(on: layer.id), top: edges.top + PageTop.tall, foot: edges.bottom + menu, isFront: isFront && shows).transition(LockFace.goes)
      } else if isShelf(layer.id) {
        ShelfFade(path: layer.id, menu: Room.menu + edges.bottom - space.down, side: max(20, (space.all.width - CGFloat(ShelfSpots.menu)) / 2), isAside: space.isAside)
          .opacity(menu > 0 ? 1 : 0)
          .frame(maxHeight: .infinity, alignment: .bottom)
      } else if !isFull(layer.id), !isOut {
        SoftEdge(edge: .bottom, height: Room.menu + edges.bottom + 30)
          .opacity(menu > 0 ? 1 : 0)
          .frame(maxHeight: .infinity, alignment: .bottom)
      } else if !isOut, let mind = its?.mind, mind.state != .ready, !mind.hasLine {
        // (with the line at its foot, the page itself fades what goes under it, and the lake’s seen there)
        MindFade(isLake: MindSums.ground(mind, isLake: true) == .lake, high: Room.menu + edges.bottom + 44)
          .opacity(menu > 0 ? 1 : 0)
          .frame(maxHeight: .infinity, alignment: .bottom)
      }
      // (one that rests behind another has no buttons of its own: hidden or not, the phone still offers them to whatever reads or presses for somebody)
      // (nor has one that’s only kept, while others move)
      if !isOut, isFront || !isStill && (layer.seen > 0 || layer.id == native.path) {
        TopBar(paper: isHidden || its?.stands == true ? nil : its, isFront: isFront, isFull: isFull(layer.id), top: edges.top, back: hasBack ? BackWay(label: backLabel(layer.id), words: backWords(layer.id), go: { goBack() }) : nil)
          .padding(.leading, edges.leading)
          .padding(.trailing, edges.trailing)
      }
    }
    .foregroundStyle(Ink.main)
    .environment(\.paperLook, look(layer.id))
    .environment(\.pageScene, its?.scene)
    .environment(\.focusOn, isFront ? its?.focus : nil)
    .environment(\.pageShows, isFront && shows)
  }

  /// Something’s wrong with all of it, and what shows was kept: LatePage says so itself on one that wasn’t.
  private var note: LateTrouble? {
    guard shows, native.over == nil, native.said == nil, !typing, !isRiding, !isOut(front), !isShut(front), !native.stale.contains(front), let its = native.papers[front], !its.stands else { return nil }
    if let trouble = stage.trouble { return trouble }
    return stage.isCut && native.isKept(front) ? .off : nil
  }
  /// Clear of Search and +, where a page has those.
  private func overNote(_ space: Space) -> CGFloat {
    let hasTools: Bool = stage.tools?.at == front && !stage.tucked && !space.isAside
    return over(space) + (hasTools ? CGFloat(ShelfSpots.tall + ShelfSpots.gap) : 0)
  }

  private func backLabel(_ path: String) -> String {
    if let words = backWords(path) { return "Back to \(words)" }
    if path == front, native.stays { return "Back" }
    // (where `behind` says it goes, by the name the menu or that page has for it)
    if Trail.near(path) == nil, !Trail.isPlace(path), let before = trail.before, path == front {
      if let name = PageMenu.name(before) { return "Back to \(name)" }
      if before == "/weather" { return "Back to Weather" }
      // (a chat’s is who it’s with)
      if isShut(before) { return "Back" }
      let title = native.papers[before]?.title ?? ""
      return title.isEmpty ? "Back" : "Back to \(title)"
    }
    return native.papers[path]?.up.map { "Back to \($0.label)" } ?? "Back"
  }
  /// Only from a day or a week is where it goes said beside the arrow, and from the weather where that’s where it goes.
  private func backWords(_ path: String) -> String? {
    if path == "/weather", path == front, let before = trail.before, before != native.papers[path]?.up?.href { return nil }
    return Trail.near(path) == nil && path != "/weather" ? nil : native.papers[path]?.up?.label
  }

  /// How far over the line what’s said in passing is, to be clear of what’s between them.
  private func over(_ space: Space) -> CGFloat {
    guard hasLine(front), let now = lineNow(native.papers[front]?.mind, space) else { return 0 }
    let row: Double = now.slot == .nothing ? 0 : FootLine.gap + FootLine.slot(tall: Double(space.all.height), text: Double(text) / 100)
    return CGFloat(row) + MindTalk.shared.grown
  }

  /// Clear of the box in a chat, which is taller with what’s being answered over it.
  private var overBox: CGFloat {
    guard NativePaths.isChat(front) else { return 10 }
    let isAnswering: Bool = native.papers[front]?.parts.contains { if case .field(let box) = $0.what { box.re != nil } else { false } } ?? false
    return isAnswering ? 128 : 72
  }

  private func foot(_ space: Space) -> some View {
    VStack(spacing: 10) {
      // (under a sheet it’d never be seen: it’s over that instead)
      if let said = native.said, shows, native.over == nil {
        SaidView(said: said)
          // (clear of the box they write in)
          .padding(.bottom, hasMenu ? over(space) : overBox)
          .transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity))
      } else if let note, hasMenu {
        TroubleNote(trouble: note, from: native.from(front))
          .padding(.bottom, overNote(space))
          .transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity))
      }
      if hasMenu {
        PageMenu(path: front, screen: space.all, isAside: space.isAside)
          .transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity))
      }
    }
    .offset(y: hasMenu ? space.down : 0)
    .animation(still ? nil : Animation.small, value: native.said)
    .animation(still ? nil : Animation.small, value: note)
    .animation(still ? nil : Animation.menu, value: hasMenu)
    .environment(\.pageShows, shows)
    .environment(\.paperLook, look(front))
    .environment(\.colorScheme, tone(front))
  }

  // MARK: - Going between them

  /// The web page is somewhere else, so this goes there too.
  private func follow(_ path: String) {
    let beside = side(path)
    var move = trail.go(to: path)
    native.been = trail.paths
    guard NativePaths.has(path), path != front, held == nil else { return }
    if let was = Trail.near(front), let now = Trail.near(path), was != now { move = now > was ? .deeper : .back } else if move == .across, stage.from != nil, !Trail.isPlace(path) { move = .deeper }
    if !shows { settle(path) } else if let beside, !still { pass(path, beside) } else { come(path, still ? .across : move) }
  }

  /// Whether it’s the one before or after what shows, as its own two buttons say: from the left, or the right.
  private func side(_ path: String) -> Double? {
    guard Trail.near(path) != nil, Trail.near(path) == Trail.near(front), let turn = paper?.parts.first(where: { $0.id == "turn" }), case .acts(let its) = turn.what else { return nil }
    let which = its.acts.first { $0.href == path }?.id
    return which == "before" ? -1 : which == "after" ? 1 : nil
  }
  /// One goes past and the other comes, side by side. The lake behind stays.
  private func pass(_ path: String, _ side: Double) {
    turn += 1
    let mine = turn, was = front, fades = isFull(was) || isFull(path)
    stage.from = nil
    isStill = false
    Nimble.shared.moves()
    quietly {
      layers.removeAll { $0.id == path }
      for i in layers.indices where layers[i].id != was { layers[i].seen = 0 }
      layers.append(Layer(id: path, seen: fades ? 0 : 1, slid: side))
    }
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 18_000_000)
      guard turn == mine, trail.now == path else { return }
      withAnimation(Animation.page) {
        change(path) {
          $0.slid = 0
          $0.seen = 1
        }
        change(was) {
          $0.slid = -side
          if fades { $0.seen = 0 }
        }
        front = path
        stage.clear()
      } completion: {
        arrived(mine)
      }
    }
  }

  /// At once, with nothing moving.
  private func settle(_ path: String) {
    turn += 1
    quietly {
      layers.removeAll { $0.id == path }
      layers.append(Layer(id: path))
      front = path
      stage.clear()
      tidy()
    }
  }

  private func come(_ path: String, _ move: Trail.Move) {
    turn += 1
    let mine = turn, was = front, from = stage.from, into = spot(path: was)
    stage.from = nil
    // (over the same lake, the lake stays and only what’s on it changes)
    let shares = isFull(was) && isFull(path)
    let how = shares ? Trail.Move.across : move
    isStill = false
    Nimble.shared.moves()
    quietly {
      layers.removeAll { $0.id == path }
      // (whatever else was on its way is where it was going)
      for i in layers.indices where layers[i].id != was {
        layers[i].seen = 0
        layers[i].hand = nil
        layers[i].depth = 0
        layers[i].slid = 0
      }
      switch how {
      case .deeper: layers.append(Layer(id: path, hand: from.map { Hand.on($0.rect, corner: $0.corner) } ?? Hand.aside(room), from: from))
      case .back: layers.insert(Layer(id: path, depth: 1), at: layers.firstIndex { $0.id == was } ?? layers.endIndex)
      case .across, .none: layers.append(Layer(id: path, seen: 0))
      }
    }
    Task { @MainActor in
      // (a frame, so that it’s where it starts from before it moves)
      try? await Task.sleep(nanoseconds: 18_000_000)
      guard turn == mine, trail.now == path else { return }
      withAnimation(how == .deeper || how == .back ? Animation.page : .easeInOut(duration: 0.24)) {
        switch how {
        case .deeper:
          change(path) { $0.hand = nil }
          change(was) { $0.depth = 1 }
        case .back:
          change(path) { $0.depth = 0 }
          change(was) {
            if $0.from == nil, let into { $0.from = into }
            $0.hand = (into ?? $0.from).map { Hand.on($0.rect, corner: $0.corner) } ?? Hand.aside(room)
          }
        case .across, .none:
          change(path) { $0.seen = 1 }
          if shares { change(was) { $0.seen = 0 } }
        }
        front = path
        stage.clear()
      } completion: {
        arrived(mine)
      }
    }
  }

  private func arrived(_ mine: Int) {
    guard turn == mine else { return }
    quietly { tidy() }
    if UIAccessibility.isVoiceOverRunning { AccessibilityNotification.ScreenChanged().post() }
  }

  /// Where on the screen a page would close into: what opens it, on the page behind, if that’s where it can be seen.
  private func spot(path: String) -> Touched? {
    let its = layers.first { $0.id == path }?.from
    guard var now = stage.spots[path], now.rect.minY > 40, now.rect.maxY < room.height - 40, now.rect.width > 8 else { return its }
    now.picture = its?.picture
    return now
  }

  private func change(_ path: String, _ what: (inout Layer) -> Void) {
    guard let i = layers.firstIndex(where: { $0.id == path }) else { return }
    what(&layers[i])
  }

  /// Only the one in front is seen, and only so many are kept: those they could still go back to.
  private func tidy() {
    layers.removeAll { $0.id != front && !trail.paths.contains($0.id) && !Trail.isPlace($0.id) && $0.id != behind(front) }
    for i in layers.indices {
      layers[i].hand = nil
      layers[i].depth = 0
      layers[i].slid = 0
      layers[i].seen = layers[i].id == front ? 1 : 0
    }
    if let at = layers.firstIndex(where: { $0.id == front }), at != layers.count - 1 {
      let its = layers.remove(at: at)
      layers.append(its)
    }
    if layers.count > Self.most { layers.removeFirst(layers.count - Self.most) }
    isStill = true
  }

  private func quietly(_ what: () -> Void) {
    var t = Transaction()
    t.disablesAnimations = true
    withTransaction(t, what)
  }

  private func types(_ now: Bool) {
    stage.isTyping = now
    withAnimation(still ? nil : Animation.small) { typing = now }
  }

  // MARK: - Back

  private func goBack() {
    guard !native.stays, let to = behind(front) else { return native.back() }
    if to == trail.before { native.back(to: to) } else { native.open(to) }
  }

  /// Pulled down from its top. Not a place in the menu, a conversation, or what’s over the lake.
  // (planning a route, a finger moves the map)
  private var canPull: Bool { canGoBack(front) && !isPlanner(front) && !isFull(front) && !NativePaths.isChat(front) && Trail.near(front) != 0 }
  private var canPinch: Bool { canGoBack(front) && !isPlanner(front) && !NativePaths.isChat(front) && (Trail.near(front) != nil || !isFull(front)) }

  private func holdBegan() {
    isFar = false
    // (it’s the same page they’d go back to, so there’s nothing to pull it off: it goes once they let go)
    guard !native.stays, let to = behind(front) else { return }
    turn += 1
    held = to
    isStill = false
    Nimble.shared.moves()
    Screen.window?.endEditing(true)
    guard !still else { return }
    let into = spot(path: front)
    quietly {
      tidy()
      isStill = false
    Nimble.shared.moves()
      layers.removeAll { $0.id == to }
      layers.insert(Layer(id: to, depth: 1), at: max(0, layers.count - 1))
      change(front) {
        $0.from = into
        $0.hand = .whole(room)
      }
    }
  }

  private var shares: Bool { held.map { isFull($0) && isFull(front) } ?? false }

  private func holdMoved(_ from: CGPoint, _ by: CGSize) {
    let far = min(1, max(0, Double(hypot(max(0, by.width), max(0, by.height))) / 620))
    guard let to = held else {
      isFar = far > 0.3
      return
    }
    if still {
      if isFar != (far > 0.3) { isFar = far > 0.3 }
      return
    }
    if shares { return fades(to, min(1, far * 1.6)) }
    hold(to, size: 1 - far * 0.42, from: from, now: CGPoint(x: from.x + by.width, y: from.y + by.height))
  }
  private func pinched(_ from: CGPoint, _ now: CGPoint, _ size: Double) {
    guard let to = held, !still else { return }
    if shares { return fades(to, min(1, max(0, (1 - size) * 1.8))) }
    hold(to, size: min(1.02, max(0.34, size)), from: from, now: now)
  }
  /// What’s under the finger stays under it.
  private func hold(_ to: String, size: Double, from: CGPoint, now: CGPoint) {
    let w = Double(room.width) * size, h = Double(room.height) * size
    change(front) { $0.hand = Hand(x: Double(now.x) - Double(from.x) * size, y: max(-20, Double(now.y) - Double(from.y) * size), w: w, h: h, r: 55 - 15 * min(1, (1 - size) * 8)) }
    change(to) { $0.depth = max(0, 1 - (1 - size) * 1.5) }
  }
  private func fades(_ to: String, _ far: Double) {
    change(front) { $0.seen = 1 - far }
    change(to) {
      $0.depth = 0
      $0.seen = far
    }
  }

  private func pullEnded(_ speed: CGSize?) {
    let hand = layers.first { $0.id == front }?.hand
    let isSmall = still || held == nil ? isFar : shares ? (layers.first { $0.id == front }?.seen ?? 1) < 0.6 : (hand?.w ?? Double(room.width)) < Double(room.width) * 0.872
    holdEnded(speed.map { isSmall || $0.height > 620 || $0.width > 620 } ?? false)
  }

  private func holdEnded(_ goes: Bool) {
    guard let to = held else {
      if goes, native.stays { native.back() }
      return
    }
    let was = front, mine = turn, shared = shares
    held = nil
    guard goes else {
      withAnimation(still ? nil : Animation.page) {
        change(was) {
          $0.hand = nil
          $0.seen = 1
        }
        change(to) { $0.depth = shared ? 0 : 1; if shared { $0.seen = 0 } }
      } completion: {
        arrivedBack(mine)
      }
      return
    }
    if still {
      goBack()
      return
    }
    let into = layers.first { $0.id == was }?.from
    withAnimation(Animation.page) {
      change(was) {
        if shared { $0.seen = 0 } else { $0.hand = into.map { Hand.on($0.rect, corner: $0.corner) } ?? Hand.aside(room) }
      }
      change(to) {
        $0.depth = 0
        $0.seen = 1
      }
      front = to
      stage.clear()
    } completion: {
      arrived(mine)
    }
    if to == trail.before { native.back(to: to) } else { native.open(to) }
    // (if the web page didn’t go, it had something to say about it: this is where it is again)
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 3_200_000_000)
      if turn == mine, native.path != front, NativePaths.has(native.path) { settle(native.path) }
    }
  }

  /// Let go too soon: it’s as it was, unless the web page went somewhere meanwhile.
  private func arrivedBack(_ mine: Int) {
    guard turn == mine else { return }
    if native.path != front, NativePaths.has(native.path) { settle(native.path) } else { quietly { tidy() } }
  }
}

/// The back button, the page’s name once it’s been scrolled away, and the corner’s acts; and what softens words that are scrolled up under them.
private struct TopBar: View {
  let paper: Paper?
  let isFront: Bool
  let isFull: Bool
  let top: CGFloat
  let back: BackWay?
  @Environment(Stage.self) private var stage
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  /// How far it’s been scrolled.
  private var veil: Double { isFront ? stage.veil : 0 }
  /// A picture’s behind it, so it’s white on glass.
  private var isHero: Bool { isFront && stage.hero && veil < 0.6 }
  private var isSky: Bool { paper?.isSky == true }
  private var named: Bool { (!isFull || isSky) && veil > 0.55 }
  /// Its own bar’s there.
  private var isBarred: Bool { stage.barred != nil && stage.barred == paper?.at }
  private var isChat: Bool { paper.map { NativePaths.isChat($0.at) } ?? false }

  var body: some View {
    ZStack(alignment: .top) {
      if let paper {
        if isChat { ChatTop(paper: paper) } else {
          // (only while it’s seen: unseen, it was still counted as part of Back, which then reached under Search’s box)
          ZStack {
            if named {
              Text(isSky ? [paper.title, paper.says ?? ""].joined(separator: " ") : paper.title)
                .font(.body.weight(.semibold))
                .lineLimit(1)
                .dynamicTypeSize(...DynamicTypeSize.xxLarge)
                .padding(.horizontal, 120)
                .frame(maxWidth: .infinity)
                .frame(height: PageTop.tall)
                .transition(still ? .opacity : .opacity.combined(with: .offset(y: 10)))
            }
          }
          .animation(.easeOut(duration: 0.22), value: named)
          .accessibilityHidden(true)
        }
      }
      PageTop(paper: paper, back: back)
        .accessibilityElement(children: .contain)
        .opacity(isBarred ? 0 : 1)
        .animation(.easeOut(duration: 0.16), value: isBarred)
        .allowsHitTesting(!isBarred)
        .accessibilityHidden(true, isEnabled: isBarred)
    }
    .padding(.top, top)
    .environment(\.colorScheme, isHero ? .dark : scheme)
    .animation(.easeInOut(duration: 0.2), value: isHero)
    // (over a picture that’s one thing to VoiceOver, and goes up under the clock, it’s read last as the menu is: from iOS 27 what’s read last is what’s on top where a finger is, and Back was found to be the picture. Two fingers drawn in a Z goes back from anywhere)
    // (-1 is what does it: at -0.5 the picture was still found. Tried on a Mac side by side)
    // (so is anything else that’s gone up behind it. At a page’s top nothing has, and Back’s read first as ever)
    .accessibilitySortPriority(isFront && (stage.hero || stage.over || stage.veil > 0) ? -1 : 0)
    .background(alignment: .top) {
      SoftEdge(edge: .top, height: top + PageTop.tall + 26)
        .opacity(isChat ? 1 : min(1, veil * 1.6))
        .animation(.easeOut(duration: 0.18), value: veil)
        .environment(\.overSky, paper?.isOverSky == true)
        .allowsHitTesting(false)
    }
  }
}

/// White over the lake or a picture; and as the phone has it once a page is scrolled up under the clock.
private struct ClockWords: View {
  let isOver: Bool
  let isFull: Bool
  let scheme: ColorScheme
  @Environment(Stage.self) private var stage

  private var isWhite: Bool { isOver && (scheme == .dark || !stage.sheetUp && (isFull || stage.hero)) }

  var body: some View {
    Color.clear
      .onChange(of: isWhite, initial: true) { _, now in StatusWords.shared.use(white: now, by: "pages") }
      .onDisappear { StatusWords.shared.use(white: false, by: "pages") }
      .accessibilityHidden(true)
  }
}
