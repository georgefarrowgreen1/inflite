import Metal
import QuartzCore
import SwiftUI

/// Astra’s bike and rider, turned about with a finger. Which way they’re left is the page’s to keep.
struct ModelPartView: View {
  let part: ModelPart
  let id: String
  /// On a page that’s its own ground, it stands on that, and is as tall as it’s given.
  var isBare = false
  var tall: CGFloat = 330
  /// Which way they’re turned here, while it isn’t what the page has.
  @State private var mine: Double?
  @State private var from: Double?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var angle: Double { mine ?? part.angle }

  var body: some View {
    Turning(record: part.record, focus: part.focus, angle: angle, still: still)
      .frame(height: tall)
      .background { if !isBare { ground } }
      .clipShape(RoundedRectangle(cornerRadius: isBare ? 0 : 26, style: .continuous))
      .contentShape(Rectangle())
      // (up and down are the page’s own)
      .gesture(
        SidePull(right: true, left: true) { x in
          let start = from ?? angle
          from = start
          mine = start - Double(x) * 0.6
        } ended: { x in
          let start = from ?? angle
          from = nil
          left(start - Double(x) * 0.6)
        }
      )
      .onChange(of: part.angle) { _, _ in if from == nil { mine = nil } }
      .accessibilityElement()
      .accessibilityLabel(part.says)
      .accessibilityValue(Text("Turned \(ModelSums.whole(angle)) degrees"))
      .accessibilityAdjustableAction { way in left(angle + (way == .increment ? 30 : -30)) }
      .accessibilityIdentifier("model")
  }

  private func left(_ angle: Double) {
    let now = ModelSums.whole(angle)
    // (gone on from where it is, the short way)
    let to = self.angle + ModelSums.turn(self.angle, Double(now))
    withAnimation(still ? nil : .easeOut(duration: 0.5)) { mine = to }
    native.press(id, value: String(now))
  }

  private var ground: some View {
    RadialGradient(
      colors: [Color(red: 0.25, green: 0.47, blue: 0.52), Color(red: 0.09, green: 0.2, blue: 0.27), Color(red: 0.03, green: 0.08, blue: 0.13)], center: UnitPoint(x: 0.5, y: 0.42),
      startRadius: 10, endRadius: 330)
  }
}

/// (each step of the way round is drawn)
private struct Turning: View, Animatable {
  let record: Data
  let focus: String
  var angle: Double
  let still: Bool

  var animatableData: Double {
    get { angle }
    set { angle = newValue }
  }
  var body: some View { ModelCanvasView(record: record, focus: focus, angle: angle, still: still) }
}

private struct ModelCanvasView: UIViewRepresentable {
  let record: Data
  let focus: String
  let angle: Double
  let still: Bool

  func makeUIView(context: Context) -> ModelCanvas {
    let view = ModelCanvas(frame: .zero)
    view.take(record, focus, angle, still: true)
    return view
  }
  func updateUIView(_ view: ModelCanvas, context: Context) { view.take(record, focus, angle, still: still) }
}

/// One of them is made, the first time it’s wanted, and kept.
@MainActor private enum ModelStage {
  static var making: Task<ModelRenderer?, Never>?
  static func renderer() async -> ModelRenderer? {
    let task = making ?? Task.detached(priority: .userInitiated) { try? ModelRenderer.make() }
    making = task
    let made = await task.value
    // (it’s tried again the next time one’s wanted)
    if made == nil, making == task { making = nil }
    return made
  }
}

@MainActor private final class ModelCanvas: UIView {
  private let picture = CAMetalLayer()
  private var renderer: ModelRenderer?
  private var record = Data()
  private var angle = 0.0
  /// Where it’s seen from, and where it’s on its way to.
  private var seen = ModelSums.View("all")
  private var from = ModelSums.View("all")
  private var to = ModelSums.View("all")
  private var began: CFTimeInterval?
  private var link: CADisplayLink?
  private var isShown = false
  /// What draws it is being asked for, and that’s to be asked for once more if it can’t be had.
  private var isAsking = false
  private var asksAgain = false
  /// One’s being drawn. The next waits for it, so that a finger never does.
  private var isDrawing = false

  override init(frame: CGRect) {
    super.init(frame: frame)
    isUserInteractionEnabled = false
    isAccessibilityElement = false
    picture.pixelFormat = ModelRenderer.format
    picture.colorspace = CGColorSpace(name: CGColorSpace.sRGB)
    picture.isOpaque = false
    picture.opacity = 0
    layer.addSublayer(picture)
    NotificationCenter.default.addObserver(self, selector: #selector(fronted), name: UIApplication.didBecomeActiveNotification, object: nil)
  }
  required init?(coder: NSCoder) { return nil }

  func take(_ record: Data, _ focus: String, _ angle: Double, still: Bool) {
    let next = ModelSums.View(focus)
    if next != to {
      from = seen
      to = next
      began = still ? nil : CACurrentMediaTime()
      if still { seen = next }
    } else if record == self.record, angle == self.angle, isShown {
      return
    }
    self.record = record
    self.angle = angle
    wake()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    guard window != nil else {
      link?.invalidate()
      link = nil
      return
    }
    if renderer == nil { ask() } else { wake() }
  }
  /// Leaving the app as it was first being made has iOS refuse it, so whatever’s still missing is asked for again as they’re back.
  @objc private func fronted() { ask() }
  private func ask() {
    guard window != nil, renderer == nil else { return }
    if isAsking {
      asksAgain = true
      return
    }
    isAsking = true
    asksAgain = false
    Task { [weak self] in
      let made = await ModelStage.renderer()
      self?.asked(made)
    }
  }
  private func asked(_ made: ModelRenderer?) {
    isAsking = false
    renderer = made
    if made == nil, asksAgain { ask() } else { wake() }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    let scale = window?.screen.scale ?? traitCollection.displayScale
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    picture.frame = bounds
    picture.contentsScale = scale
    picture.drawableSize = CGSize(width: bounds.width * scale, height: bounds.height * scale)
    CATransaction.commit()
    wake()
  }

  /// It’s drawn at the screen’s next turn, and at each after it while it’s on its way somewhere.
  private func wake() {
    guard link == nil, window != nil, renderer != nil, bounds.width > 1, bounds.height > 1 else { return }
    let link = CADisplayLink(target: self, selector: #selector(tick))
    link.add(to: .main, forMode: .common)
    self.link = link
  }

  @objc private func tick(_ link: CADisplayLink) {
    guard !isDrawing else { return }
    if let began {
      let part = min(1, max(0, (link.targetTimestamp - began) / 0.55))
      seen = from.towards(to, 1 - pow(1 - part, 3))
      if part == 1 { self.began = nil }
    }
    // (with nothing to draw it on this time, it’s tried again at the next)
    guard let renderer, picture.drawableSize.width > 1, let drawable = picture.nextDrawable() else { return }
    if began == nil {
      link.invalidate()
      self.link = nil
    }
    let shape = Double(picture.drawableSize.width / picture.drawableSize.height)
    isDrawing = true
    let isSent = renderer.draw(record, ModelSums.eye(seen, angle: angle, shape: shape), rider: to != ModelSums.View("bike"), on: drawable.texture) { [weak self] buffer in
      buffer.present(drawable)
      buffer.addCompletedHandler { _ in Task { @MainActor in self?.isDrawing = false } }
    }
    guard isSent else { return isDrawing = false }
    if !isShown {
      isShown = true
      picture.opacity = 1
    }
  }
}
