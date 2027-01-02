import SwiftUI
import UIKit

/// Where a page is while it opens, closes or is held: its top left corner, how big it is there, and how round. All in the screen’s points.
struct Hand: Equatable {
  var x: Double = 0
  var y: Double = 0
  var w: Double
  var h: Double
  var r: Double = 0

  static func whole(_ room: CGSize) -> Hand { Hand(w: Double(room.width), h: Double(room.height)) }
  /// Just off the right of the screen: where a page that opened out of nothing they touched comes from.
  static func aside(_ room: CGSize) -> Hand { Hand(x: Double(room.width), w: Double(room.width), h: Double(room.height)) }
  static func on(_ rect: CGRect, corner: Double) -> Hand { Hand(x: Double(rect.minX), y: Double(rect.minY), w: Double(rect.width), h: Double(rect.height), r: corner) }
}

/// What was touched, for its page to open out of and go back into.
struct Touched {
  var rect: CGRect
  var corner: Double
  /// How it looked, which the page fades in from.
  var picture: UIView?
}

/// A page in the hand: laid out whole, then made smaller, cut to the shape of where it is, and put there. `depth` is how far another has opened
/// over it. The page itself never lays itself out again for any of it.
struct HeldPage<Ground: View, Inside: View>: View, Animatable {
  var hand: Hand
  var depth: Double
  let room: CGSize
  let from: Touched?
  let ground: Ground
  let inside: Inside

  init(hand: Hand, depth: Double, room: CGSize, from: Touched?, ground: Ground, inside: Inside) {
    self.hand = hand
    self.depth = depth
    self.room = room
    self.from = from
    self.ground = ground
    self.inside = inside
  }

  var animatableData: AnimatablePair<AnimatablePair<AnimatablePair<Double, Double>, AnimatablePair<Double, Double>>, AnimatablePair<Double, Double>> {
    get { AnimatablePair(AnimatablePair(AnimatablePair(hand.x, hand.y), AnimatablePair(hand.w, hand.h)), AnimatablePair(hand.r, depth)) }
    set {
      hand.x = newValue.first.first.first
      hand.y = newValue.first.first.second
      hand.w = newValue.first.second.first
      hand.h = newValue.first.second.second
      hand.r = newValue.second.first
      depth = newValue.second.second
    }
  }

  private var size: Double { max(0.02, hand.w / max(1, Double(room.width))) }
  /// How open it is: 0 as what was touched, 1 whole.
  private var open: Double {
    guard let from else { return 1 }
    let small = Double(from.rect.height), all = Double(room.height)
    return min(1, max(0, (hand.h - small) / max(1, all - small)))
  }
  private var round: Double { max(max(0, hand.r) / size, depth > 0.002 ? 46 * min(1, depth * 4) : 0) }

  var body: some View {
    let k = open, tall = min(Double(room.height), max(1, hand.h / size))
    return ZStack(alignment: .topLeading) {
      ground
      inside.opacity(from == nil ? 1 : min(1, max(0, k * 3.4 - 0.25)))
      if let from, let picture = from.picture, k < 0.42, from.rect.width > 0 {
        PictureOf(view: picture)
          .frame(width: from.rect.width, height: from.rect.height)
          .scaleEffect(room.width / from.rect.width, anchor: .topLeading)
          .opacity(max(0, 1 - k * 2.6))
          .allowsHitTesting(false)
          .accessibilityHidden(true)
      }
      Color.black.opacity(0.42 * min(1, max(0, depth))).allowsHitTesting(false)
    }
    .frame(width: room.width, height: room.height, alignment: .topLeading)
    .clipShape(Cut(tall: tall, corner: round))
    .scaleEffect(size, anchor: .topLeading)
    .offset(x: hand.x, y: hand.y)
    .scaleEffect(1 - 0.07 * max(0, depth), anchor: UnitPoint(x: 0.5, y: 0.4))
  }
}

/// The top of a page, as far down as it’s seen.
private struct Cut: Shape {
  let tall: Double
  let corner: Double

  func path(in rect: CGRect) -> Path {
    Path(roundedRect: CGRect(x: 0, y: 0, width: rect.width, height: CGFloat(tall)), cornerRadius: CGFloat(max(0, corner)), style: .continuous)
  }
}

private struct PictureOf: UIViewRepresentable {
  let view: UIView

  func makeUIView(context: Context) -> UIView {
    let holds = UIView()
    holds.isUserInteractionEnabled = false
    return holds
  }
  func updateUIView(_ holds: UIView, context: Context) {
    guard view.superview !== holds else { return }
    for old in holds.subviews { old.removeFromSuperview() }
    view.frame = holds.bounds
    view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    holds.addSubview(view)
  }
}

/// A page pulled down from its top, or in from the left edge, is in the hand from then on. Anything that scrolls waits to see whether it’s this.
struct HoldPull: UIGestureRecognizerRepresentable {
  /// In from the edge, and down from the top.
  let edge: Bool
  let down: Bool
  let began: (_ isEdge: Bool) -> Void
  /// Where the finger went down, and how far it’s gone since.
  let moved: (_ from: CGPoint, _ by: CGSize) -> Void
  /// How fast it was going.
  let ended: (_ speed: CGSize?) -> Void

  @MainActor final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var edge = false
    var down = false
    var isEdge = false
    var from = CGPoint.zero

    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer else { return false }
      let v = pan.velocity(in: nil), at = pan.location(in: nil), by = pan.translation(in: nil)
      from = CGPoint(x: at.x - by.x, y: at.y - by.y)
      isEdge = edge && from.x < 30 && v.x > abs(v.y)
      if isEdge { return true }
      guard down, v.y > abs(v.x) * 1.3, Stage.shared.isAtTop, !Stage.shared.isTyping else { return false }
      // (a bar that’s being pulled down on a page that hasn’t been scrolled isn’t the page being pulled away)
      return !HandPull.takesDown(from) && !Self.keeps(pan.view?.window?.hitTest(at, with: nil), pan.view?.window)
    }
    /// Maps and what’s being written go by their own fingers, and a list that’s been scrolled has further up to go.
    static func keeps(_ hit: UIView?, _ window: UIWindow?) -> Bool {
      var at = hit
      while let view = at, view !== window {
        let kind = String(describing: type(of: view))
        if kind.hasPrefix("MK") || kind.contains("Map") { return true }
        if let scroll = view as? UIScrollView, scroll.isScrollEnabled, scroll.contentSize.height > scroll.bounds.height + 1, scroll.contentOffset.y > -scroll.adjustedContentInset.top + 1 { return true }
        at = view.superview
      }
      return false
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool { other is UIPanGestureRecognizer }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    pan.delegate = context.coordinator
    use(pan, context.coordinator)
    return pan
  }
  func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) { use(recognizer, context.coordinator) }
  private func use(_ pan: UIPanGestureRecognizer, _ its: Coordinator) {
    its.edge = edge
    its.down = down
    let on = edge || down
    if pan.isEnabled != on { pan.isEnabled = on }
  }

  func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
    let its = context.coordinator, by = recognizer.translation(in: nil), v = recognizer.velocity(in: nil)
    switch recognizer.state {
    case .began:
      began(its.isEdge)
      moved(its.from, CGSize(width: by.x, height: by.y))
    case .changed: moved(its.from, CGSize(width: by.x, height: by.y))
    case .ended: ended(CGSize(width: v.x, height: v.y))
    case .cancelled, .failed: ended(nil)
    default: break
    }
  }
}

/// Two fingers drawn together: the page is in the hand.
struct HoldPinch: UIGestureRecognizerRepresentable {
  let isOn: Bool
  let began: () -> Void
  let moved: (_ from: CGPoint, _ now: CGPoint, _ size: Double) -> Void
  let ended: (_ goes: Bool) -> Void

  @MainActor final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var from = CGPoint.zero

    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pinch = gesture as? UIPinchGestureRecognizer, pinch.scale < 1 else { return false }
      from = pinch.location(in: nil)
      var at = pinch.view?.window?.hitTest(from, with: nil)
      while let view = at {
        let kind = String(describing: type(of: view))
        if kind.hasPrefix("MK") || kind.contains("Map") { return false }
        at = view.superview
      }
      return true
    }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPinchGestureRecognizer {
    let pinch = UIPinchGestureRecognizer()
    pinch.delegate = context.coordinator
    pinch.isEnabled = isOn
    return pinch
  }
  func updateUIGestureRecognizer(_ recognizer: UIPinchGestureRecognizer, context: Context) {
    if recognizer.isEnabled != isOn { recognizer.isEnabled = isOn }
  }

  func handleUIGestureRecognizerAction(_ recognizer: UIPinchGestureRecognizer, context: Context) {
    let its = context.coordinator
    switch recognizer.state {
    case .began:
      began()
      moved(its.from, recognizer.location(in: nil), Double(recognizer.scale))
    case .changed: moved(its.from, recognizer.location(in: nil), Double(recognizer.scale))
    case .ended: ended(recognizer.scale < 0.74 || recognizer.velocity < -1.4)
    case .cancelled, .failed: ended(false)
    default: break
    }
  }
}
