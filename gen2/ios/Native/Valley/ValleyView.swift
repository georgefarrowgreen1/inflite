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
/// shows only that much of the top of it, the sky and the mountains, and draws no more. Going from one of these to another goes on from where it was.
struct ValleyView: View {
  let scene: Scene
  let hour: Double?
  let day: Int?
  let height: CGFloat?
  @Environment(\.valleyRests) private var rests

  init(scene: Scene, hour: Double? = nil, day: Int? = nil, height: CGFloat? = nil) {
    self.scene = scene
    self.hour = hour
    self.day = day
    self.height = height
  }

  var body: some View {
    ValleyCanvasView(scene: scene, hour: hour, day: day, isStrip: height != nil, rests: rests)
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
  let rests: Bool

  func makeUIView(context: Context) -> ValleyCanvas {
    let view = ValleyCanvas(frame: .zero)
    tell(view)
    return view
  }
  func updateUIView(_ view: ValleyCanvas, context: Context) { tell(view) }
  private func tell(_ view: ValleyCanvas) {
    view.rests = rests
    view.take(scene, hour: hour, day: day, isStrip: isStrip)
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

  fileprivate func take(_ scene: Scene, hour: Double?, day: Int?, isStrip: Bool) {
    if let asked, asked.scene == scene, asked.hour == hour, asked.day == day, self.isStrip == isStrip { return }
    // Dragging the hour is followed closely. Anything else takes its time.
    let quick = asked.map { $0.scene == scene && $0.day == day && $0.hour != nil && hour != nil } ?? false
    asked = (scene, hour, day)
    self.isStrip = isStrip
    want = SceneSums.state(scene, hour: hour, day: day, strip: isStrip)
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

  init() {
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
    delegate = self
  }
  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) { down(true) }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) { lifted(event) }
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
  /// All of it’s under frost, where it can be seen at all.
  var isFrosted = false { didSet { if isFrosted != oldValue { wake() } } }
  /// Which of those, moving and at rest; when a better one may be tried again; and how many of the best a warm iPhone goes without.
  private var steps = [0, 0]
  private var hold = [0.0, 0.0]
  private var warm = 0
  private var warmed = 0.0
  private var frames = 0
  private var wasResting = false

  private override init() {
    super.init()
    let tell = NotificationCenter.default
    tell.addObserver(self, selector: #selector(away), name: UIApplication.didEnterBackgroundNotification, object: nil)
    tell.addObserver(self, selector: #selector(back), name: UIApplication.willEnterForegroundNotification, object: nil)
    tell.addObserver(self, selector: #selector(eased), name: UIAccessibility.reduceMotionStatusDidChangeNotification, object: nil)
    // (said on a thread of its own)
    tell.addObserver(self, selector: #selector(powered), name: Notification.Name.NSProcessInfoPowerStateDidChange, object: nil)
  }
  @objc private func away() {
    isAway = true
    for one in canvases { one.canvas?.sheets.drop() }
    link?.isPaused = true
    finger = false
    renderer?.rest()
  }
  @objc private func back() {
    isAway = false
    for held in canvases { held.canvas?.owes = true }
    wake()
  }
  @objc private func eased() { wake() }
  @objc nonisolated private func powered() { DispatchQueue.main.async { ValleyStage.shared.wake() } }

  /// One picture and no more: they’ve asked for less to move, or for the battery to last.
  private var isStill: Bool { UIAccessibility.isReduceMotionEnabled || ProcessInfo.processInfo.isLowPowerModeEnabled }

  // MARK: - Where it’s drawn

  fileprivate func arrive(_ canvas: ValleyCanvas) {
    canvases.removeAll { $0.canvas == nil || $0.canvas === canvas }
    canvases.append(Held(canvas: canvas))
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
    want.face = ValleyPlace.shared.hasOwnMoon ? 0 : 1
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
    goal.face = ValleyPlace.shared.hasOwnMoon ? 0 : 1
    goal.camera = SceneSums.lifted(goal.camera, ground: renderer.ground.at(goal.camera.at.x, goal.camera.at.z), level: goal.level)
    _ = SceneSums.step(&its, towards: goal, by: 0, still: true)
    canvas.picture.presentsWithTransaction = together
    if renderer.show(its, shot(canvas, Self.resting[step(1)]), on: canvas.sheets, together: together) {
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
    guard renderer == nil, !loading else { return }
    loading = true
    DispatchQueue.global(qos: .userInitiated).async {
      let made = try? ValleyRenderer.make()
      DispatchQueue.main.async { ValleyStage.shared.ready(made) }
    }
  }
  private func ready(_ made: ValleyRenderer?) {
    // (it’s not tried again until the app’s next opened)
    guard let made else {
      failed = true
      link?.isPaused = true
      return
    }
    renderer = made
    let first = made.mayTrace ? 0 : made.device.supportsFamily(.apple7) ? 1 : 3
    steps = [first, first == 0 ? 0 : 1]
    lift()
    state = want
    wake()
    DispatchQueue.global(qos: .utility).async {
      let traced = made.trace()
      DispatchQueue.main.async {
        traced?()
        ValleyStage.shared.stale = true
      }
    }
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
      // (hours of water make a clock too coarse to move smoothly)
      if state.clock > 7200 { state.clock = 4 }
    }
    link?.isPaused = false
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
    let dt = min(0.05, max(0, now - last))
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
    // (rain at thirty a second is a row of dashes. Water that nobody’s touched for a while goes a little slower, to spare the battery)
    let falls = ValleyRenderer.falls(state)
    often(isFrosted ? 30 : resting && falls && look.scale >= 1.5 ? 60 : resting && !falls && now - moved > 30 ? 20 : look.rate)
    place(canvas)
    if renderer.show(state, shot(canvas, look), on: canvas.sheets, next: true) {
      stale = false
      canvas.drew(atOnce: false)
      if !going { canvas.owes = false }
    }
    if !isFrosted { judge(renderer, resting ? 1 : 0, canvas, now) }
  }

  private func step(_ which: Int) -> Int { min((which == 0 ? Self.moving : Self.resting).count - 1, max(steps[which], warm)) }

  /// Whether it’s too much for this iPhone, or could be better: by how long the GPU takes, and how warm it’s got.
  private func judge(_ renderer: ValleyRenderer, _ which: Int, _ canvas: ValleyCanvas, _ now: Double) {
    let state = ProcessInfo.processInfo.thermalState
    if state == .serious || state == .critical {
      if now - warmed > (state == .critical ? 5 : 15) {
        warm = min(Self.moving.count - 1, warm + 1)
        warmed = now
      }
    } else if warm > 0, now - warmed > 30 {
      warm -= 1
      warmed = now
    }
    // (the first few after a change are the last way’s)
    if (which == 1) != wasResting {
      wasResting = which == 1
      frames = 0
    }
    frames += 1
    if frames == 4 { _ = renderer.cost() }
    guard frames >= 16 else { return }
    frames = 0
    let cost = renderer.cost()
    guard cost > 0 else { return }
    let most = min(rate, canvas.window?.screen.maximumFramesPerSecond ?? 60)
    let room = 0.85 / Double(max(24, most))
    let count = (which == 0 ? Self.moving : Self.resting).count
    if cost > room, steps[which] < count - 1 {
      steps[which] += 1
      hold[which] = now + 20
    } else if cost < room * 0.4, steps[which] > (renderer.canTrace ? 0 : 1), now > hold[which] {
      steps[which] -= 1
      hold[which] = now + 20
    }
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
