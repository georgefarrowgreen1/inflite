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
