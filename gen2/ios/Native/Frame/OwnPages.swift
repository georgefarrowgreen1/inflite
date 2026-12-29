import Accessibility
import SwiftUI
import UIKit

/// The app’s own pages, over the valley: the one that shows, the ones behind it, and how one gives way to another. The menu and the back
/// button stay where they are.
struct OwnPages: View {
  @ObservedObject var native: Native
  /// False while the web page shows: they stay ready, and draw nothing.
  let shows: Bool

  @State private var trail: Trail
  @State private var layers: [Layer]
  /// The page that shows. The web page is there too, or on its way.
  @State private var front: String
  /// While a finger’s pulling the page aside: what’s coming from behind it, if that’s known.
  @State private var pulls = false
  @State private var under: String?
  @State private var turn = 0
  @State private var typing = false
  @State private var heldScene: Scene?
  @State private var heldLook: Paper.Look = .full
  /// Whether it’s broad day at the hour the sun’s been dragged to, while it has been.
  @State private var isLit: Bool?
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.colorScheme) private var scheme
  @Environment(\.scenePhase) private var phase
  @Environment(\.dynamicTypeSize) private var type

  /// (not watched here: only what draws with it is drawn again as the sun’s dragged)
  private var stage: Stage { Stage.shared }

  private struct Layer: Identifiable, Equatable {
    let id: String
    /// Where on the screen it grew out of, if it did: it goes back in there too.
    var from: UnitPoint?
    var size: Double = 1
    /// How far aside, in screens, and how much of it’s seen.
    var x: Double = 0
    var seen: Double = 1
  }

  /// As many as are kept ready behind the one that shows, as they were left.
  private static let most = 5
  /// How far the page behind is moved aside, in screens.
  private static let aside = -0.3

  init(native: Native, shows: Bool) {
    self.native = native
    self.shows = shows
    let path = native.path
    _trail = State(initialValue: Trail(path))
    _layers = State(initialValue: [Layer(id: path)])
    _front = State(initialValue: path)
  }

  // MARK: - What’s drawn

  private var paper: Paper? { native.papers[front] }
  private var look: Paper.Look { paper?.look ?? heldLook }
  /// Not over a conversation, whose own box is at the foot.
  private var hasMenu: Bool { !typing && !front.hasPrefix("/astra") && !front.hasPrefix("/people/chat/") && !front.hasPrefix("/people/group/") }
  // (a ride’s left by its own button: a slip of the hand would stop it. While it’s being set up there’s nothing to stop)
  private var isRiding: Bool { front == "/astra/ride" && (paper?.look ?? .full) == .full }
  /// What’s next today, over the menu on the places that are lists.
  private var hasStrip: Bool { hasMenu && !type.isAccessibilitySize && PageMenu.strips(front) && PageMenu.next(native) != nil }
  /// Over the lake a page is light by day and dark otherwise. A list goes by the phone.
  private func tone(_ path: String) -> ColorScheme {
    let its = native.papers[path]
    // (Ask dims the lake, whatever the hour)
    if path == "/ask" { return .dark }
    guard (its?.look ?? heldLook) == .full else { return scheme }
    let isBright = SceneSums.isBright(its?.scene ?? heldScene)
    return (path == front ? isLit ?? isBright : isBright) ? .light : .dark
  }
  private var canGoBack: Bool { !isRiding && (!Trail.isPlace(front) || paper?.up != nil) }

  var body: some View {
    GeometryReader { room in
      let low = room.safeAreaInsets.bottom
      // (the menu’s let down towards the foot of the screen, as in Apple’s own)
      let down: CGFloat = low > 20 ? 12 : -8
      ZStack {
        Backdrop(scene: paper == nil ? heldScene : paper?.scene, look: look, rests: !shows || phase == .background)
          .environment(\.colorScheme, tone(front))
        ForEach(layers) { layer in
          page(layer, menu: hasMenu ? Room.menu - down + 12 + (hasStrip ? Room.strip + 10 : 0) : 0)
            .scaleEffect(layer.size, anchor: layer.from ?? .center)
            .offset(x: CGFloat(layer.x) * (room.size.width + room.safeAreaInsets.leading + room.safeAreaInsets.trailing))
            .opacity(layer.seen)
            .accessibilitySortPriority(2)
        }
        SoftFeet(look: look, height: Room.menu + low + 34)
          .opacity(hasMenu ? 1 : 0)
          .environment(\.colorScheme, tone(front))
          .frame(maxHeight: .infinity, alignment: .bottom)
          .ignoresSafeArea()
        VStack(spacing: 0) {
          topBar.accessibilitySortPriority(3)
          Spacer(minLength: 0)
          foot(down).accessibilitySortPriority(1)
        }
      }
      .frame(width: room.size.width, height: room.size.height)
      .contentShape(Rectangle())
      .gesture(EdgePull(isOn: shows && canGoBack, began: { pullBegan() }, moved: { pullMoved($0) }, ended: { pullEnded($0) }))
    }
    .background { ClockWords(isOver: shows, scheme: tone(front)) }
    .onReceive(stage.$hour) { hour in
      let now = hour.map { SceneSums.isBright(paper?.scene ?? heldScene, hour: $0) }
      if now != isLit { withAnimation(.easeInOut(duration: 0.35)) { isLit = now } }
    }
    .onChange(of: native.path) { _, now in follow(now) }
    .onChange(of: paper, initial: true) { _, now in
      guard let now else { return }
      heldLook = now.look
      if let scene = now.scene { heldScene = scene }
    }
    .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in types(true) }
    .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in types(false) }
    .accessibilityAction(.escape) { if canGoBack { goBack() } }
  }

  private func page(_ layer: Layer, menu: CGFloat) -> some View {
    let its = native.papers[layer.id]
    let look = its?.look ?? heldLook
    let hasBack = !Trail.isPlace(layer.id) || its?.up != nil
    let beside: CGFloat? = type.isAccessibilitySize ? nil : PageTop.beside(its, back: hasBack)
    let hasTop = PageTop.has(its, back: hasBack) && beside == nil
    let isFront = layer.id == front
    return ZStack {
      if let its { OwnPage(paper: its) } else { ComingPage() }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .safeAreaPadding(.top, hasTop ? PageTop.tall : 0)
    .safeAreaPadding(.bottom, menu)
    .foregroundStyle(Ink.main)
    .environment(\.paperLook, look)
    .environment(\.headRoom, beside ?? 0)
    .environment(\.focusOn, isFront ? its?.focus : nil)
    .environment(\.pageShows, isFront && shows)
    .environment(\.colorScheme, tone(layer.id))
    .allowsHitTesting(isFront && !pulls)
    .accessibilityHidden(!isFront)
  }

  private var topBar: some View {
    TopBar(paper: paper, look: look, back: canGoBack ? BackWay(label: backLabel, go: { goBack() }) : nil)
      .id(front)
      .transition(.opacity)
      .environment(\.colorScheme, tone(front))
  }

  private var backLabel: String {
    if let before = trail.before, let title = native.papers[before]?.title, Trail.isPlace(before) == false { return "Back to \(title)" }
    if let up = paper?.up { return "Back to \(up.label)" }
    return "Back"
  }

  private func foot(_ down: CGFloat) -> some View {
    VStack(spacing: 10) {
      if let said = native.said, shows {
        SaidView(said: said)
          .padding(.bottom, hasMenu ? 0 : 10)
          .transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity))
      }
      if hasMenu {
        PageMenu(path: front)
          .transition(still ? .opacity : .move(edge: .bottom).combined(with: .opacity))
      }
    }
    .offset(y: hasMenu ? down : 0)
    .animation(still ? nil : Animation.small, value: native.said)
    .environment(\.pageShows, shows)
    .environment(\.paperLook, look)
    .environment(\.colorScheme, tone(front))
  }

  // MARK: - Going between them

  /// The web page is somewhere else, so this goes there too.
  private func follow(_ path: String) {
    let move = trail.go(to: path)
    guard NativePaths.has(path), path != front, !pulls else { return }
    if shows { come(path, still ? .across : move) } else { settle(path) }
  }

  /// At once, with nothing moving.
  private func settle(_ path: String) {
    turn += 1
    quietly {
      layers.removeAll { $0.id == path }
      for i in layers.indices { layers[i].seen = 0 }
      layers.append(Layer(id: path))
      front = path
      stage.clear()
      tidy()
    }
  }

  private func come(_ path: String, _ move: Trail.Move) {
    turn += 1
    let mine = turn, was = front
    // (out of what was pressed, where that’s known; back into it on the way back)
    let from: UnitPoint? = still || move != .deeper ? nil : pressedAt(), into = move == .back && !still ? layers.first { $0.id == was }?.from : nil
    stage.from = nil
    quietly {
      layers.removeAll { $0.id == path }
      switch move {
      case .deeper: layers.append(from == nil ? Layer(id: path, x: 1, seen: 1) : Layer(id: path, from: from, size: 0.62, x: 0, seen: 0))
      case .back: layers.insert(Layer(id: path, x: into == nil ? Self.aside : 0, seen: 0), at: layers.firstIndex { $0.id == was } ?? layers.endIndex)
      case .across, .none: layers.append(Layer(id: path, x: 0, seen: 0))
      }
    }
    Task { @MainActor in
      // (a frame, so that it’s where it starts from before it moves)
      try? await Task.sleep(nanoseconds: 20_000_000)
      guard turn == mine, trail.now == path else { return }
      withAnimation(move == .deeper || move == .back ? Animation.page : .easeInOut(duration: 0.24)) {
        for i in layers.indices where layers[i].id != path && layers[i].id != was { layers[i].seen = 0 }
        put(path, 0, 1)
        if from != nil {
          put(was, 0, 0)
        } else if into != nil {
          put(was, 0, 0, size: 0.62)
        } else {
          put(was, move == .deeper ? Self.aside : move == .back ? 1 : 0, move == .back ? 1 : 0)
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

  /// Where on the screen what was just pressed is.
  private func pressedAt() -> UnitPoint? {
    guard let rect = stage.from, let all = Screen.window?.bounds, all.width > 0, all.height > 0 else { return nil }
    return UnitPoint(x: min(1, max(0, rect.midX / all.width)), y: min(1, max(0, rect.midY / all.height)))
  }

  private func put(_ path: String, _ x: Double, _ seen: Double, size: Double = 1) {
    guard let i = layers.firstIndex(where: { $0.id == path }) else { return }
    layers[i].x = x
    layers[i].seen = seen
    layers[i].size = size
  }

  /// Only the one in front is seen, and only so many are kept: those they could still go back to.
  private func tidy() {
    layers.removeAll { $0.id != front && !trail.paths.contains($0.id) && !Trail.isPlace($0.id) }
    for i in layers.indices {
      let isFront = layers[i].id == front
      layers[i].x = isFront ? 0 : Self.aside
      layers[i].seen = isFront ? 1 : 0
      layers[i].size = 1
    }
    if let at = layers.firstIndex(where: { $0.id == front }), at != layers.count - 1 {
      let its = layers.remove(at: at)
      layers.append(its)
    }
    if layers.count > Self.most { layers.removeFirst(layers.count - Self.most) }
  }

  private func quietly(_ what: () -> Void) {
    var t = Transaction()
    t.disablesAnimations = true
    withTransaction(t, what)
  }

  private func types(_ now: Bool) { withAnimation(still ? nil : Animation.small) { typing = now } }

  // MARK: - Back

  private func goBack() {
    if let before = trail.before {
      // (its own page is shown at once if it’s known; the web page follows)
      if native.papers[before] != nil { native.at(before) }
      native.back()
    } else if let up = paper?.up {
      native.open(up.href)
    } else {
      native.back()
    }
  }

  private func pullBegan() {
    turn += 1
    pulls = true
    Screen.window?.endEditing(true)
    under = (trail.before ?? paper?.up?.href).flatMap { native.papers[$0] == nil ? nil : $0 }
    guard !still else { return }
    quietly {
      tidy()
      guard let under else { return }
      layers.removeAll { $0.id == under }
      layers.insert(Layer(id: under, x: Self.aside, seen: 0), at: max(0, layers.count - 1))
    }
  }

  private func pullMoved(_ far: Double) {
    guard pulls, !still else { return }
    put(front, far, 1)
    if let under { put(under, Self.aside * (1 - far), far) }
  }

  private func pullEnded(_ goes: Bool) {
    guard pulls else { return }
    pulls = false
    let was = front, to = under, mine = turn
    under = nil
    guard goes else {
      withAnimation(still ? nil : Animation.page) {
        put(was, 0, 1)
        if let to { put(to, Self.aside, 0) }
      } completion: {
        arrivedBack(mine)
      }
      return
    }
    if still {
      goBack()
      return
    }
    withAnimation(Animation.page) {
      put(was, 1, 1)
      if let to {
        put(to, 0, 1)
        front = to
        stage.clear()
      }
    } completion: {
      if to != nil { arrived(mine) }
    }
    goBack()
    guard to == nil else { return }
    // (what’s behind wasn’t known here. If the web page didn’t go anywhere either, this one comes back)
    Task { @MainActor in
      try? await Task.sleep(nanoseconds: 1_500_000_000)
      if turn == mine, front == was { settle(was) }
    }
  }

  /// Let go too soon: it’s as it was, unless the web page went somewhere meanwhile.
  private func arrivedBack(_ mine: Int) {
    guard turn == mine else { return }
    if native.path != front, NativePaths.has(native.path) { settle(native.path) } else { quietly { tidy() } }
  }
}

/// The back button and the corner’s acts, over the lake or over frost, and what softens words that are scrolled up under them.
private struct TopBar: View {
  let paper: Paper?
  let look: Paper.Look
  let back: BackWay?
  @EnvironmentObject private var stage: Stage

  var body: some View {
    ZStack(alignment: .top) {
      if let paper, NativePaths.isChat(paper.at) { ChatTop(paper: paper) }
      PageTop(paper: paper, back: back)
    }
    .opacity(PageTop.has(paper, back: back != nil) ? 1 : 0)
    .environment(\.paperLook, look)
    .background(alignment: .top) {
      GeometryReader { room in
        SoftEdge(edge: .top, height: room.size.height + room.safeAreaInsets.top + 16)
          .offset(y: -room.safeAreaInsets.top)
      }
      .opacity(min(1, stage.veil * 1.6))
      .animation(.easeOut(duration: 0.18), value: stage.veil)
      .allowsHitTesting(false)
    }
  }
}

/// The same behind the menu: always on a list, and over the lake only once they’ve scrolled.
private struct SoftFeet: View {
  let look: Paper.Look
  let height: CGFloat
  @EnvironmentObject private var stage: Stage

  var body: some View {
    SoftEdge(edge: .bottom, height: height)
      .opacity(look == .full ? stage.veil : 1)
      .animation(.easeOut(duration: 0.18), value: stage.veil)
  }
}

/// White over the lake, which is always a little darker up there; dark once a light page is scrolled up under the clock.
private struct ClockWords: View {
  let isOver: Bool
  let scheme: ColorScheme
  @EnvironmentObject private var stage: Stage

  private var isWhite: Bool { isOver && (scheme == .dark || !stage.sheetUp) }

  var body: some View {
    Color.clear
      .onChange(of: isWhite, initial: true) { _, now in StatusWords.shared.use(white: now, by: "pages") }
      .onDisappear { StatusWords.shared.use(white: false, by: "pages") }
      .accessibilityHidden(true)
  }
}
