import SwiftUI
import UIKit

/// Money’s dotted line taken hold of and pulled down. It begins only on the line, going down, and with the page at its top (`takes`); anywhere else, down is how the page is scrolled, and across is a day or the page beside it.
struct CostPulled: ViewModifier {
  /// There’s a cost to try.
  let isOn: Bool
  /// Whether a finger that went down there takes it, in the picture’s own points.
  let takes: (CGPoint) -> Bool
  /// How far it’s gone since, and how far along the picture it is.
  let moved: (_ by: CGSize, _ x: CGFloat) -> Void
  let ended: () -> Void
  @State private var spot = SunSpot()

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: CGPoint.self) { $0.frame(in: .global).origin } action: { spot.origin = $0 }
      .gesture(CostPull(isOn: isOn, spot: spot, takes: takes, moved: moved, ended: ended))
  }
}

private struct CostPull: UIGestureRecognizerRepresentable {
  let isOn: Bool
  let spot: SunSpot
  let takes: (CGPoint) -> Bool
  let moved: (_ by: CGSize, _ x: CGFloat) -> Void
  let ended: () -> Void

  @MainActor final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var spot: SunSpot?
    var takes: ((CGPoint) -> Bool)?

    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer, let spot, let takes else { return false }
      let v = pan.velocity(in: nil)
      guard ShelfTrySums.isDown(across: Double(v.x), down: Double(v.y)) else { return false }
      let at = pan.location(in: nil), by = pan.translation(in: nil)
      return takes(CGPoint(x: at.x - by.x - spot.origin.x, y: at.y - by.y - spot.origin.y))
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer && other.view is UIScrollView
    }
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
    its.spot = spot
    its.takes = takes
    if pan.isEnabled != isOn { pan.isEnabled = isOn }
  }

  func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
    switch recognizer.state {
    case .began, .changed:
      let by = recognizer.translation(in: nil)
      moved(CGSize(width: by.x, height: by.y), recognizer.location(in: nil).x - spot.origin.x)
    case .ended, .cancelled, .failed: ended()
    default: break
    }
  }
}

/// Two fingers on Money’s figure or its picture, drawn apart or together: the month turns over to the year, and back. Once for each time they’re put down. The page under them is held still meanwhile.
struct YearPinch: UIGestureRecognizerRepresentable {
  /// There’s a year to turn to.
  let isOn: Bool
  let holds: (Bool) -> Void
  let turned: () -> Void

  @MainActor final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var hasTurned = false

    // (with the scroll, and nothing else: whichever finger’s first is never waited for)
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer && other.view is UIScrollView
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
      its.hasTurned = false
      holds(true)
      turns(recognizer, its)
    case .changed: turns(recognizer, its)
    case .ended, .cancelled, .failed: holds(false)
    default: break
    }
  }
  private func turns(_ pinch: UIPinchGestureRecognizer, _ its: Coordinator) {
    guard !its.hasTurned, ShelfPinchSums.turns(Double(pinch.scale)) else { return }
    its.hasTurned = true
    turned()
  }
}
