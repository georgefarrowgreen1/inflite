import Metal
import QuartzCore
import SwiftUI
import UIKit
import UIKit.UIGestureRecognizerSubclass

/// Where the climb’s two ends are, 0 to 1 across and down the view: the top of what’s lit, and where they are on it. Nil with no climb.
@MainActor final class ValleyPlace: ObservableObject {
  static let shared = ValleyPlace()
  @Published var top: CGPoint?
  @Published var you: CGPoint?
  /// A page that draws the moon itself, on its own arc, says so, and the lake’s own isn’t drawn as well. Its light on the water stays.
  var hasOwnMoon = false { didSet { if hasOwnMoon != oldValue { ValleyStage.shared.moonChanged() } } }

  fileprivate func say(_ top: CGPoint?, _ you: CGPoint?) {
    if Self.differs(self.top, top) { self.top = top }
    if Self.differs(self.you, you) { self.you = you }
  }
  private static func differs(_ a: CGPoint?, _ b: CGPoint?) -> Bool {
    guard let a, let b else { return (a == nil) != (b == nil) }
    return abs(a.x - b.x) > 0.0005 || abs(a.y - b.y) > 0.0005
  }
}

/// The valley, live, behind a page. `hour` draws the scene as at that hour, from its own hours, and `day` is which of its days is open. A `height`
/// shows only that much of the top of it, the sky and the mountains, and draws no more. `moon` is how bright its own face is, 0 to 1. Going from one of these
/// to another goes on from where it was.
struct ValleyView: View {
  let scene: Scene
  let hour: Double?
  let day: Int?
  let height: CGFloat?
  let moon: Double
  @Environment(\.valleyRests) private var rests
  @Environment(\.valleyIsUnder) private var isUnder
  @Environment(\.pageShows) private var shows

  init(scene: Scene, hour: Double? = nil, day: Int? = nil, height: CGFloat? = nil, moon: Double = 1) {
    self.scene = scene
    self.hour = hour
    self.day = day
    self.height = height
    self.moon = moon
  }

  var body: some View {
    ValleyCanvasView(scene: scene, hour: hour, day: day, isStrip: height != nil, moon: moon, rests: rests, isUnder: isUnder, shows: shows)
      .frame(height: height)
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }
}

private struct ValleyCanvasView: UIViewRepresentable {
  let scene: Scene
  let hour: Double?
  let day: Int?
  let isStrip: Bool
  let moon: Double
  let rests: Bool
  let isUnder: Bool
  let shows: Bool

  func makeUIView(context: Context) -> ValleyCanvas {
    let view = ValleyCanvas(frame: .zero)
    tell(view)
    return view
  }
  func updateUIView(_ view: ValleyCanvas, context: Context) { tell(view) }
  private func tell(_ view: ValleyCanvas) {
    view.rests = rests
    view.isUnder = isUnder
    view.shows = shows
    view.take(scene, hour: hour, day: day, isStrip: isStrip, moon: moon)
  }
  static func dismantleUIView(_ view: ValleyCanvas, coordinator: ()) { ValleyStage.shared.leave(view) }
}

/// One place it’s drawn: a layer for Metal, over a plain sky of the same light for the moment before there’s a valley.
@MainActor final class ValleyCanvas: UIView {
  fileprivate let picture = CAMetalLayer()
  fileprivate private(set) lazy var sheets = ValleySheets(picture)
  private let sky = CAGradientLayer()
  private var isStrip = false
  /// It’s covered, or under frost: nothing’s drawn but what it still owes.
  fileprivate var rests = false {
    didSet {
      guard rests != oldValue else { return }
      if rests {
        owes = true
        sheets.drop()
      }
      ValleyStage.shared.rested(self)
    }
  }
  /// It rests under a sheet, and can still be seen above it: what falls goes first, so that no drop’s left hanging there.
  fileprivate var isUnder = false {
    didSet {
      guard isUnder, !oldValue, rests else { return }
      owes = true
      ValleyStage.shared.rested(self)
    }
  }
  /// Its page is the one that shows. One that’s kept behind another gets a picture it’s owed as it’s come back to.
  fileprivate var shows = true { didSet { if shows, !oldValue, owes { ValleyStage.shared.rested(self) } } }
  /// It rests without a whole, settled picture of what it shows. It gets that one, and then it rests.
  fileprivate var owes = true
  /// What’s wanted here.
  fileprivate private(set) var want = ValleyState()
  private var asked: (scene: Scene, hour: Double?, day: Int?)?
  /// Whether the picture here is of the valley yet.
  fileprivate private(set) var isDrawn = false

  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
    isAccessibilityElement = false
    clipsToBounds = true
    picture.pixelFormat = .bgra8Unorm
    // What’s drawn is already as it’s shown, in the screen’s usual colours, like the web page’s.
    picture.colorspace = CGColorSpace(name: CGColorSpace.sRGB)
    picture.framebufferOnly = true
    picture.isOpaque = true
    picture.opacity = 0
    picture.maximumDrawableCount = 3
    layer.addSublayer(sky)
    layer.addSublayer(picture)
  }
  required init?(coder: NSCoder) { return nil }

  fileprivate func take(_ scene: Scene, hour: Double?, day: Int?, isStrip: Bool, moon: Double) {
    if let asked, asked.scene == scene, asked.hour == hour, asked.day == day, self.isStrip == isStrip, want.face == moon { return }
    // Dragging the hour is followed closely. Anything else takes its time.
    let quick = asked.map { $0.scene == scene && $0.day == day && $0.hour != nil && hour != nil } ?? false
    asked = (scene, hour, day)
    self.isStrip = isStrip
    want = SceneSums.state(scene, hour: hour, day: day, strip: isStrip)
    want.face = moon
    owes = true
    if !isDrawn { paint(want) }
    ValleyStage.shared.changed(self, quick: quick)
  }

  fileprivate func paint(_ s: ValleyState) {
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    sky.colors = SceneSums.gradient(s).map { UIColor(red: CGFloat($0.x), green: CGFloat($0.y), blue: CGFloat($0.z), alpha: 1).cgColor }
    sky.locations = [0, 0.3, 0.55, 0.66, 0.72, 1]
    CATransaction.commit()
  }

  /// The chip it’s to be drawn with. A layer that isn’t told finds out as it’s first asked for something to draw on, and that picture waits for it. It’s
  /// told as soon as the valley knows, and not looked up here, as that would hold up the thread that moves the screen.
  fileprivate func uses(_ device: MTLDevice?) { if let device, picture.device !== device { picture.device = device } }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil { ValleyStage.shared.leave(self) } else { ValleyStage.shared.arrive(self) }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    let scale = window?.screen.nativeScale ?? traitCollection.displayScale
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    sky.frame = bounds
    picture.frame = bounds
    picture.contentsScale = scale
    CATransaction.commit()
    let size = CGSize(width: (bounds.width * scale).rounded(), height: (bounds.height * scale).rounded())
    guard size.width >= 8, size.height >= 8 else { return }
    if picture.drawableSize != size {
      picture.drawableSize = size
      owes = true
    }
    ValleyStage.shared.sized(self)
  }

  /// How much of the whole view’s height this is. One that’s as wide as the screen is the top of a whole one, whatever it’s asked for, so it
  /// stays the same picture while a page is opening or shutting over it.
  fileprivate var part: Double {
    guard let whole = window?.bounds.size, whole.height > 0, isStrip || abs(whole.width - bounds.width) < 1 else { return 1 }
    return min(1, max(0.02, Double(bounds.height / whole.height)))
  }

  /// There’s a picture on it. The first comes up out of the plain sky, or is just there if the valley was ready.
  fileprivate func drew(atOnce: Bool) {
    guard !isDrawn else { return }
    isDrawn = true
    CATransaction.begin()
    if atOnce { CATransaction.setDisableActions(true) } else { CATransaction.setAnimationDuration(0.6) }
    picture.opacity = 1
    CATransaction.commit()
  }

  /// Whether any of it could be seen: on the screen, and not under something that hid it.
  fileprivate var isSeen: Bool {
    guard let window, !window.isHidden, bounds.width > 0, bounds.height > 0 else { return false }
    var at: UIView? = self
    while let view = at {
      if view.isHidden || view.alpha < 0.01 || view.layer.opacity < 0.01 { return false }
      at = view.superview
    }
    return convert(bounds, to: window).intersects(window.bounds)
  }
}

/// Notices a finger anywhere on the screen, and never takes it from anything.
final class ValleyFinger: UIGestureRecognizer, UIGestureRecognizerDelegate {
  var down: (Bool) -> Void = { _ in }
  /// As one comes down, and as it goes up.
  var touched: (UITouch) -> Void = { _ in }

  init() {
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
    delegate = self
  }
  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    if let one = touches.first { touched(one) }
    down(true)
  }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    if let one = touches.first { touched(one) }
    lifted(event)
  }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) { lifted(event) }
  override func reset() {
    super.reset()
    down(false)
  }
  private func lifted(_ event: UIEvent) {
    let held = event.allTouches?.contains { $0.phase != .ended && $0.phase != .cancelled } ?? false
    if !held { state = .failed }
  }
  override func canPrevent(_ other: UIGestureRecognizer) -> Bool { false }
  override func canBePrevented(by other: UIGestureRecognizer) -> Bool { false }
  func gestureRecognizer(_ one: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }
}

/// The one valley there is: what it’s like this moment, where it’s being drawn, and how often.
@MainActor final class ValleyStage: NSObject {
  static let shared = ValleyStage()

  private var renderer: ValleyRenderer?
  private var loading = false
  /// It couldn’t be made: the plain sky’s what there is.
  private var failed = false
  private var isAway = false
  /// They left while something was being got ready, and iOS may have refused it for that.
  private var hasLeft = false
  /// Rays are being got ready.
  private var tracing = false
  private var state = ValleyState()
  private var want = ValleyState()
  private var hasState = false
  private var quick = false
  private struct Held { weak var canvas: ValleyCanvas? }
  /// Everywhere it could be drawn, the newest last. Only one’s live: the newest that isn’t resting.
  private var canvases: [Held] = []
  private var front: ValleyCanvas? {
    let all: [ValleyCanvas] = canvases.compactMap(\.canvas)
    return all.last(where: { !$0.rests }) ?? all.last(where: { $0.owes }) ?? all.last
  }
  /// The one that `want` is of.
  private weak var aimed: ValleyCanvas?
  private weak var touched: UIWindow?
  private var finger = false

  private var link: CADisplayLink?
  private var rate = 0
  private var last = 0.0
  private var moved = 0.0
  /// Something’s changed that a still picture hasn’t shown yet.
  private var stale = true
  /// How much of the rain or snow shows. It goes once they’ve been reading over the frost for a moment, or as a sheet comes over, so that no
  /// drop’s left hanging there.
  private var fall = 1.0
  /// When the screen’s turn before this one was, by the screen’s own clock, and how long each was then. 0 if it wasn’t drawing.
  private var turned = 0.0
  private var each = 0.0
  /// How many pictures in a row the GPU’s given up on, and when the last was.
  private var fails = 0
  private var failedAt = 0.0

  /// How well it’s drawn, the best first: how many times the screen’s own size, whether with rays, and how often at most.
  private struct Look {
    let scale: Double
    let rays: Bool
    let rate: Int
  }
  private static let moving = [
    Look(scale: 1.5, rays: true, rate: 120), Look(scale: 1.5, rays: false, rate: 120), Look(scale: 1.5, rays: false, rate: 60), Look(scale: 1.25, rays: false, rate: 60),
    Look(scale: 1, rays: false, rate: 60), Look(scale: 1, rays: false, rate: 30),
  ]
  private static let resting = [
    Look(scale: 1.5, rays: true, rate: 30), Look(scale: 1.5, rays: false, rate: 30), Look(scale: 1.25, rays: false, rate: 30), Look(scale: 1, rays: false, rate: 30),
  ]
  /// Under frost nothing small can be seen, so a plain one is as good.
  private static let frosted = Look(scale: 1, rays: false, rate: 30)
  /// All of it’s under frost, where it can be seen at all. Once nothing’s on its way under there and no finger’s down, it stops.
  var isFrosted = false { didSet { if isFrosted != oldValue { wake() } } }
  /// Which of those, moving and at rest, and how many of the best a warm iPhone goes without.
  private var pace = LakePace()
  private var heat = LakeHeat()
  /// When there was first somewhere to draw it, by the phone’s clock. 0 once they’ve left before there was a valley, as that’s no measure of it.
  private var asked = 0.0

  private override init() {
    super.init()
    let tell = NotificationCenter.default
    tell.addObserver(self, selector: #selector(away), name: UIApplication.didEnterBackgroundNotification, object: nil)
    tell.addObserver(self, selector: #selector(back), name: UIApplication.willEnterForegroundNotification, object: nil)
    tell.addObserver(self, selector: #selector(fronted), name: UIApplication.didBecomeActiveNotification, object: nil)
    tell.addObserver(self, selector: #selector(short), name: UIApplication.didReceiveMemoryWarningNotification, object: nil)
    tell.addObserver(self, selector: #selector(eased), name: UIAccessibility.reduceMotionStatusDidChangeNotification, object: nil)
    // (said on a thread of its own)
    tell.addObserver(self, selector: #selector(powered), name: Notification.Name.NSProcessInfoPowerStateDidChange, object: nil)
  }
  @objc private func away() {
    isAway = true
    asked = 0
    if loading || tracing { hasLeft = true }
    for one in canvases { one.canvas?.sheets.drop() }
    link?.isPaused = true
    finger = false
    renderer?.rest()
  }
  @objc private func back() {
    isAway = false
    for held in canvases { held.canvas?.owes = true }
    wake()
    again()
  }
  @objc private func fronted() { again() }
  /// What couldn’t be got ready while they were somewhere else: iOS refuses the GPU anything then.
  private func again() {
    guard !canvases.isEmpty else { return }
    if renderer == nil { load() } else { trace() }
  }
  /// iOS wants some memory back. What the lake’s drawn on is most of what it has, and it’s made again when it’s next drawn. While it’s being drawn
  /// that’d be at once, so then it’s kept.
  @objc private func short() {
    guard link?.isPaused ?? true else { return }
    for one in canvases { one.canvas?.sheets.drop() }
    renderer?.rest()
  }
  @objc private func eased() { wake() }
  @objc nonisolated private func powered() { DispatchQueue.main.async { ValleyStage.shared.wake() } }

  /// One picture and no more: they’ve asked for less to move, or for the battery to last.
  private var isStill: Bool { UIAccessibility.isReduceMotionEnabled || ProcessInfo.processInfo.isLowPowerModeEnabled }

  // MARK: - Where it’s drawn

  fileprivate func arrive(_ canvas: ValleyCanvas) {
    canvases.removeAll { $0.canvas == nil || $0.canvas === canvas }
    canvases.append(Held(canvas: canvas))
    canvas.uses(renderer?.device)
    if asked == 0, renderer == nil, !loading, !isAway { asked = CACurrentMediaTime() }
    if let window = canvas.window, window !== touched {
      touched = window
      let finger = ValleyFinger()
      finger.down = { [weak self] down in
        self?.finger = down
        if down { self?.wake() }
      }
      window.addGestureRecognizer(finger)
    }
    load()
    turn()
    wake()
  }
  fileprivate func leave(_ canvas: ValleyCanvas) {
    canvases.removeAll { $0.canvas == nil || $0.canvas === canvas }
    if front != nil {
      turn()
    } else {
      link?.isPaused = true
      // (said a moment later: a view may be going just now, and this is something others watch)
      DispatchQueue.main.async { if ValleyStage.shared.front == nil { ValleyPlace.shared.say(nil, nil) } }
    }
  }
  /// It’s been covered, or isn’t any more.
  fileprivate func rested(_ canvas: ValleyCanvas) {
    turn()
    wake()
  }
  /// To the one that’s in front now, if that’s another.
  private func turn() {
    if let front, front !== aimed { aim(front, quick: false) }
  }
  fileprivate func moonChanged() {
    guard let aimed else { return }
    aim(aimed, quick: false)
  }
  fileprivate func changed(_ canvas: ValleyCanvas, quick: Bool) { if canvas === front { aim(canvas, quick: quick) } else { wake() } }

  /// It’s got its size. If the valley’s ready it’s drawn there and then, so a new page never opens on a bare sky.
  fileprivate func sized(_ canvas: ValleyCanvas) {
    stale = true
    if !canvas.isDrawn, !isAway, canvas.rests {
      once(canvas, together: true)
    } else if canvas === front, let renderer, !canvas.isDrawn, !isAway {
      settle()
      canvas.picture.presentsWithTransaction = true
      if renderer.show(state, shot(canvas, Self.moving[step(0)]), on: canvas.sheets, together: true) { canvas.drew(atOnce: true) }
      canvas.picture.presentsWithTransaction = false
    }
    wake()
  }

  /// Goes towards what a place wants.
  private func aim(_ canvas: ValleyCanvas, quick: Bool) {
    aimed = canvas
    want = canvas.want
    if ValleyPlace.shared.hasOwnMoon { want.face = 0 }
    self.quick = quick
    lift()
    if !hasState {
      hasState = true
      state = want
    }
    wake()
  }
  private func lift() {
    guard let ground = renderer?.ground else { return }
    want.camera = SceneSums.lifted(want.camera, ground: ground.at(want.camera.at.x, want.camera.at.z), level: want.level)
  }
  /// Straight there, where nothing’s to move.
  private func settle() {
    lift()
    if isStill { _ = SceneSums.step(&state, towards: want, by: 0, still: true) }
    clear()
  }
  /// The one whole picture that a resting place is owed: of its own scene as it’ll stay, whatever the live one’s on its way to.
  private func once(_ canvas: ValleyCanvas, together: Bool = false) {
    guard let renderer, canvas.owes, canvas.window != nil, canvas.picture.drawableSize.width >= 8 else { return }
    var its = state
    var goal = canvas.want
    if ValleyPlace.shared.hasOwnMoon { goal.face = 0 }
    goal.camera = SceneSums.lifted(goal.camera, ground: renderer.ground.at(goal.camera.at.x, goal.camera.at.z), level: goal.level)
    _ = SceneSums.step(&its, towards: goal, by: 0, still: true)
    var shot = self.shot(canvas, Self.resting[step(1)])
    // (lit from somewhere else, it has shadows of its own)
    shot.alone = !renderer.isLit(its)
    if canvas.isUnder, !isStill { shot.fall = 0 }
    canvas.picture.presentsWithTransaction = together
    if renderer.show(its, shot, on: canvas.sheets, together: together) {
      canvas.owes = false
      canvas.drew(atOnce: together)
    }
    canvas.picture.presentsWithTransaction = false
  }
  /// On the way from one place to another, over whatever’s between.
  private func clear() {
    guard let ground = renderer?.ground else { return }
    state.camera = SceneSums.lifted(state.camera, ground: ground.at(state.camera.at.x, state.camera.at.z), level: state.level)
  }

  // MARK: - Somewhere else, small

  private var smalls: [(scene: Scene, image: UIImage)] = []

  /// One picture of another place’s own weather, as it’d be here. It waits its turn: the live one always comes first. Nil when there’s none to be had.
  func small(_ scene: Scene) async -> UIImage? {
    // (long enough for the valley to have been made, when a page is opened at once)
    for _ in 0..<60 {
      if let had = smalls.first(where: { $0.scene == scene }) { return had.image }
      if failed || Task.isCancelled { return nil }
      if let renderer, !isAway, !finger, let made = await draw(scene, with: renderer) {
        smalls.append((scene, made))
        if smalls.count > 16 { smalls.removeFirst() }
        return made
      }
      try? await Task.sleep(nanoseconds: 150_000_000)
    }
    return nil
  }
  private func draw(_ scene: Scene, with renderer: ValleyRenderer) async -> UIImage? {
    var its = SceneSums.state(scene)
    its.face = 1
    its.camera = SceneSums.lifted(its.camera, ground: renderer.ground.at(its.camera.at.x, its.camera.at.z), level: its.level)
    let shot = ValleyRenderer.Shot(across: 456, down: 456, scale: 1.25, rays: false)
    return await withCheckedContinuation { (back: CheckedContinuation<UIImage?, Never>) in
      if !renderer.small(its, shot, done: { back.resume(returning: $0) }) { back.resume(returning: nil) }
    }
  }

  // MARK: - Getting it ready

  private func load() {
    guard renderer == nil, !loading, !failed, !isAway else { return }
    loading = true
    hasLeft = UIApplication.shared.applicationState == .background
    DispatchQueue.global(qos: .userInitiated).async {
      let made = try? ValleyRenderer.make()
      DispatchQueue.main.async { ValleyStage.shared.ready(made) }
    }
  }
  private func ready(_ made: ValleyRenderer?) {
    loading = false
    guard let made else {
      // (they’d gone somewhere else before it was done: it’s made when they’re back. Otherwise it’s not tried again until the app’s next opened)
      if isAway || UIApplication.shared.applicationState == .background { return }
      // (or gone and come straight back, while it was still being made)
      if hasLeft { return load() }
      failed = true
      link?.isPaused = true
      return
    }
    renderer = made
    made.asked = asked
    for one in canvases { one.canvas?.uses(made.device) }
    made.lost = { ValleyStage.shared.gone() }
    let first = made.mayTrace ? 0 : made.device.supportsFamily(.apple7) ? 1 : 3
    pace.steps = [first, first == 0 ? 0 : 1]
    lift()
    state = want
    wake()
    trace()
  }
  /// Gets rays ready, where this iPhone has them and they aren’t yet.
  private func trace() {
    guard let renderer, renderer.mayTrace, !renderer.canTrace, !tracing, !isAway else { return }
    tracing = true
    hasLeft = UIApplication.shared.applicationState == .background
    DispatchQueue.global(qos: .utility).async {
      let traced = renderer.trace()
      DispatchQueue.main.async {
        traced?()
        ValleyStage.shared.traced(traced != nil)
      }
    }
  }
  private func traced(_ isDone: Bool) {
    tracing = false
    stale = true
    // (tried once more if they’d left while it was being got ready, and are back)
    if !isDone, hasLeft { trace() }
  }
  /// The GPU gave up on a picture. It’s drawn again, a few times at most: one that can’t be drawn would never stop.
  private func gone() {
    let now = CACurrentMediaTime()
    fails = now - failedAt > 30 ? 1 : fails + 1
    failedAt = now
    guard !isAway, fails <= 3 else { return }
    for held in canvases { held.canvas?.owes = true }
    wake()
  }

  /// How it’s all gone, for Speed’s Copy: a few lines, or none if there’s been no lake.
  var says: [String] {
    guard var its = renderer?.tallied else { return [] }
    its.steps = pace.steps
    its.warm = heat.less
    return its.says
  }

  // MARK: - Each time the screen changes

  private func wake() {
    stale = true
    moved = CACurrentMediaTime()
    guard !isAway, !failed, let front, !front.rests || canvases.contains(where: { $0.canvas?.owes == true }) else { return }
    if link == nil {
      let link = CADisplayLink(target: self, selector: #selector(tick))
      link.add(to: .main, forMode: .common)
      self.link = link
    }
    if link?.isPaused == true || last == 0 {
      last = moved
      turned = 0
      // (hours of water make a clock too coarse to move smoothly)
      if state.clock > 7200 { state.clock = 4 }
    }
    link?.isPaused = false
    // (it answers at once, however slowly it was going)
    if rate < 60 { often(60) }
  }

  private func often(_ rate: Int) {
    guard rate != self.rate, let link else { return }
    self.rate = rate
    switch rate {
    case 120: link.preferredFrameRateRange = CAFrameRateRange(minimum: 80, maximum: 120, preferred: 120)
    case 60: link.preferredFrameRateRange = CAFrameRateRange(minimum: 48, maximum: 60, preferred: 60)
    case 30: link.preferredFrameRateRange = CAFrameRateRange(minimum: 24, maximum: 30, preferred: 30)
    case 20: link.preferredFrameRateRange = CAFrameRateRange(minimum: 15, maximum: 24, preferred: 20)
    default: link.preferredFrameRateRange = CAFrameRateRange(minimum: 8, maximum: 15, preferred: 10)
    }
  }

  private func shot(_ canvas: ValleyCanvas, _ look: Look) -> ValleyRenderer.Shot {
    let size = canvas.picture.drawableSize
    return ValleyRenderer.Shot(across: Int(size.width), down: Int(size.height), part: canvas.part, scale: look.scale, rays: look.rays)
  }

  @objc private func tick() {
    guard let canvas = front, !isAway, !canvas.rests || canvas.owes else {
      link?.isPaused = true
      return
    }
    if canvas !== aimed { aim(canvas, quick: false) }
    let now = CACurrentMediaTime()
    let since = turned > 0 ? (link?.timestamp ?? 0) - turned : 0
    let long = max(each, (link?.targetTimestamp ?? 0) - (link?.timestamp ?? 0))
    turned = link?.timestamp ?? 0
    each = (link?.targetTimestamp ?? 0) - turned
    if canvas.rests, now - moved > 6 {
      // (nobody’s seen it in all that time: it’s asked for again when it’s uncovered)
      link?.isPaused = true
      return
    }
    // Another place that’s come to rest and never got its picture has it now, in this turn’s stead.
    if let other = canvases.compactMap(\.canvas).first(where: { $0 !== canvas && $0.rests && $0.owes && $0.isSeen }), renderer != nil {
      once(other)
      if !other.owes { return }
    }
    let dt = min(isFrosted ? 0.13 : 0.05, max(0, now - last))
    // Nothing to draw with, or nobody to see it: it only looks now and then whether that’s changed.
    guard let renderer, canvas.picture.drawableSize.width >= 8, canvas.isSeen else {
      last = now
      often(10)
      return
    }
    // One that’s never been drawn, or that rests with nothing to move, is just there. One that came to rest on its way goes on until it’s arrived.
    if canvas.rests, !canvas.isDrawn || isStill {
      once(canvas)
      last = now
      return
    }
    if isStill {
      guard stale else {
        link?.isPaused = true
        return
      }
      settle()
      place(canvas)
      if renderer.show(state, shot(canvas, Self.resting[step(1)]), on: canvas.sheets) {
        stale = false
        canvas.drew(atOnce: false)
      }
      last = now
      return
    }

    let going = SceneSums.step(&state, towards: want, by: dt, quick: quick)
    clear()
    last = now
    if going || finger { moved = now }
    let resting = now - moved > 2.5
    let look = isFrosted ? Self.frosted : resting ? Self.resting[step(1)] : Self.moving[step(0)]
    let falls = ValleyRenderer.falls(state)
    // Reading over the frost, or under a sheet: what falls goes, and then nothing’s left that anybody could see move.
    let clears = canvas.rests && canvas.isUnder
    fall = LakeSums.fall(fall, goes: clears || isFrosted && resting, by: dt)
    let isDone = isFrosted && resting && (fall == 0 || !falls)
    let hot = ProcessInfo.processInfo.thermalState.rawValue
    if isFrosted {
      often(isDone ? 10 : 30)
    } else {
      often(resting ? LakeSums.rate(look: look.rate, scale: look.scale, falls: falls, still: now - moved, heat: hot) : look.rate)
    }
    place(canvas)
    var shot = self.shot(canvas, look)
    shot.keeps = true
    shot.fall = fall
    let isDrawn = renderer.show(state, shot, on: canvas.sheets, next: true)
    renderer.tell { $0.turned(since: since, each: long, isDrawn: isDrawn, isSeen: !canvas.rests && !(isFrosted && resting), heat: hot) }
    if isDrawn {
      stale = false
      canvas.drew(atOnce: false)
      if !going, !(clears && falls && fall > 0) { canvas.owes = false }
      // (unless there’s one that still wants a picture of its own. One on a page kept behind another can’t have it yet, and asks as it’s come back to)
      let isWanted = canvases.contains { (held: Held) -> Bool in held.canvas.map { $0.owes && $0.isSeen } ?? false }
      if isDone, !isWanted { link?.isPaused = true }
    }
    if !isFrosted { judge(renderer, resting ? 1 : 0, look, canvas, now, hot) }
  }

  private func step(_ which: Int) -> Int { min((which == 0 ? Self.moving : Self.resting).count - 1, max(pace.steps[which], heat.less)) }

  /// Whether it’s too much for this iPhone, or could be better: by how long the GPU takes, and how warm it’s got.
  private func judge(_ renderer: ValleyRenderer, _ which: Int, _ look: Look, _ canvas: ValleyCanvas, _ now: Double, _ hot: Int) {
    heat.felt(hot, now: now, most: Self.moving.count - 1)
    let room = LakeSums.room(look: look.rate, rate: rate, screen: canvas.window?.screen.maximumFramesPerSecond ?? 60)
    let count = (which == 0 ? Self.moving : Self.resting).count
    pace.drew(resting: which == 1, now: now, room: room, best: renderer.canTrace ? 0 : 1, last: count - 1) { renderer.cost() }
  }

  /// Says where the climb’s two ends are.
  private func place(_ canvas: ValleyCanvas) {
    guard want.reach > 0, let climb = renderer?.climb else { return ValleyPlace.shared.say(nil, nil) }
    let size = canvas.picture.drawableSize
    let part = canvas.part
    let frame = SceneSums.Frame(aspect: Double(size.width) / max(1, Double(size.height) / part), part: part)
    let u = SceneSums.uniforms(state, ValleyLight(), frame: frame, across: 1, down: 1)
    let at = { (k: Double) -> CGPoint? in SceneSums.place(climb.at(k), u).map { CGPoint(x: $0.x, y: $0.y) } }
    ValleyPlace.shared.say(at(state.reach), at(state.done))
  }
}
