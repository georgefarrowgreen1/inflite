import SwiftUI
import UIKit

/// From the left edge to the right: back, following the finger. `moved` has how far, 0 to 1 of the screen.
struct EdgePull: UIGestureRecognizerRepresentable {
  let isOn: Bool
  let began: () -> Void
  let moved: (Double) -> Void
  /// Whether it goes.
  let ended: (Bool) -> Void

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    /// (as it is in Apple’s own: whatever else is there waits to see whether it’s this)
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer
    }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIScreenEdgePanGestureRecognizer {
    let pan = UIScreenEdgePanGestureRecognizer()
    pan.edges = .left
    pan.delegate = context.coordinator
    pan.isEnabled = isOn
    return pan
  }

  func updateUIGestureRecognizer(_ recognizer: UIScreenEdgePanGestureRecognizer, context: Context) {
    if recognizer.isEnabled != isOn { recognizer.isEnabled = isOn }
  }

  func handleUIGestureRecognizerAction(_ recognizer: UIScreenEdgePanGestureRecognizer, context: Context) {
    let across = Double(max(1, recognizer.view?.window?.bounds.width ?? recognizer.view?.bounds.width ?? 390))
    let far = min(1, max(0, Double(recognizer.translation(in: nil).x) / across))
    let speed = Double(recognizer.velocity(in: nil).x) / across
    switch recognizer.state {
    case .began:
      began()
      moved(far)
    case .changed: moved(far)
    case .ended: ended(far + speed * 0.25 > 0.5)
    case .cancelled, .failed: ended(false)
    default: break
    }
  }
}

/// A row pulled to one side. Only a pull that’s more across than down begins it, so the page still scrolls.
struct SidePull: UIGestureRecognizerRepresentable {
  let right: Bool
  let left: Bool
  let moved: (CGFloat) -> Void
  /// How far, and as much further as it was thrown; or 0 if it was taken away.
  let ended: (CGFloat) -> Void

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var right = false
    var left = false

    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer else { return false }
      let v = pan.velocity(in: nil)
      guard abs(v.x) > abs(v.y) * 1.4 else { return false }
      return v.x > 0 ? right : left
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer && other.view is UIScrollView
    }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    context.coordinator.right = right
    context.coordinator.left = left
    pan.delegate = context.coordinator
    pan.isEnabled = right || left
    return pan
  }

  func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) {
    context.coordinator.right = right
    context.coordinator.left = left
    let on = right || left
    if recognizer.isEnabled != on { recognizer.isEnabled = on }
  }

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

/// The page swiped across. It doesn’t begin on what’s slid along by itself, nor for a finger that goes more down than across.
struct PagePull: UIGestureRecognizerRepresentable {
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

/// Held for a moment, and then wherever the finger goes. Until it’s been held the page scrolls, and what it’s on is slid as ever.
struct DayHold: UIGestureRecognizerRepresentable {
  var isOn = true
  /// What’s under the finger may be a button, which has the touch to itself otherwise. Whoever asks for this sees to it that letting go doesn’t press it as well.
  var overButtons = false
  /// Where the finger is on the whole screen, told before each of the others, for what’s carried down as well as across.
  var point: ((CGPoint) -> Void)?
  let began: (CGFloat) -> Void
  let moved: (CGFloat) -> Void
  /// Whether it was let go, and not taken away.
  let ended: (Bool) -> Void

  @MainActor final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    // (never with what scrolls: once it’s held, the page stays where it is)
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { !(other is UIPanGestureRecognizer) && !(other is UIPinchGestureRecognizer) }
  }
  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UILongPressGestureRecognizer {
    let hold = UILongPressGestureRecognizer()
    if overButtons { hold.delegate = context.coordinator }
    hold.minimumPressDuration = 0.38
    hold.allowableMovement = 8
    hold.isEnabled = isOn
    return hold
  }

  func updateUIGestureRecognizer(_ recognizer: UILongPressGestureRecognizer, context: Context) {
    if recognizer.isEnabled != isOn { recognizer.isEnabled = isOn }
  }

  func handleUIGestureRecognizerAction(_ recognizer: UILongPressGestureRecognizer, context: Context) {
    let at = recognizer.location(in: nil), x = at.x
    if let point, recognizer.state == .began || recognizer.state == .changed { point(at) }
    switch recognizer.state {
    case .began: began(x)
    case .changed: moved(x)
    case .ended: ended(true)
    case .cancelled, .failed: ended(false)
    default: break
    }
  }
}

/// A finger that takes hold of something, whichever way it’s pulled. Whoever asks says whether it does, from where it went down and which way it set off; where it doesn’t, the page scrolls.
struct HandPull: UIGestureRecognizerRepresentable {
  /// (asked more than once of the same finger, and of ones that are nowhere near: it only says)
  let wants: (_ from: CGPoint, _ isAcross: Bool) -> Bool
  let began: (_ from: CGPoint, _ isAcross: Bool) -> Void
  /// Where it is, and how far it’s gone.
  let moved: (_ at: CGPoint, _ by: CGSize) -> Void
  /// Whether it was let go, and not taken away.
  let ended: (Bool) -> Void

  @MainActor final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var wants: (CGPoint, Bool) -> Bool = { _, _ in false }
    var from = CGPoint.zero
    var isAcross = false
    /// All there are, for `takesDown`.
    static let all = NSHashTable<Coordinator>.weakObjects()

    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer else { return false }
      let v = pan.velocity(in: nil), at = pan.location(in: nil), by = pan.translation(in: nil)
      from = CGPoint(x: at.x - by.x, y: at.y - by.y)
      isAcross = abs(v.x) > abs(v.y)
      return wants(from, isAcross)
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool { other is UIPanGestureRecognizer && other.view is UIScrollView }
  }
  /// Something has hold of a finger that went down there and is going down. The page isn’t pulled away by it then (Frame/Opening.swift, `HoldPull`).
  @MainActor static func takesDown(_ from: CGPoint) -> Bool { Coordinator.all.allObjects.contains { $0.wants(from, false) } }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    context.coordinator.wants = wants
    Coordinator.all.add(context.coordinator)
    pan.delegate = context.coordinator
    return pan
  }
  func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) { context.coordinator.wants = wants }

  func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
    let at = recognizer.location(in: nil), by = recognizer.translation(in: nil)
    switch recognizer.state {
    case .began:
      began(context.coordinator.from, context.coordinator.isAcross)
      moved(at, CGSize(width: by.x, height: by.y))
    case .changed: moved(at, CGSize(width: by.x, height: by.y))
    case .ended: ended(true)
    case .cancelled, .failed: ended(false)
    default: break
    }
  }
}

/// The sun pulled along its way: at once and any way when it’s the sun itself that’s taken, and only across from anywhere else.
struct SunPull: UIGestureRecognizerRepresentable {
  let spot: SunSpot
  let sun: CGPoint
  /// How far across the way’s own view the finger is.
  let moved: (CGFloat) -> Void
  let ended: () -> Void

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var spot: SunSpot?
    var sun: CGPoint = .zero

    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer, let spot else { return false }
      let v = pan.velocity(in: nil)
      if abs(v.x) > abs(v.y) * 1.2 { return true }
      let at = pan.location(in: nil), by = pan.translation(in: nil)
      let x = at.x - by.x - spot.origin.x - sun.x, y = at.y - by.y - spot.origin.y - sun.y
      return x * x + y * y < 34 * 34
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer && other.view is UIScrollView
    }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    context.coordinator.spot = spot
    context.coordinator.sun = sun
    pan.delegate = context.coordinator
    return pan
  }

  func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) {
    context.coordinator.spot = spot
    context.coordinator.sun = sun
  }

  func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
    switch recognizer.state {
    case .began, .changed: moved(recognizer.location(in: nil).x - spot.origin.x)
    case .ended, .cancelled, .failed: ended()
    default: break
    }
  }
}
