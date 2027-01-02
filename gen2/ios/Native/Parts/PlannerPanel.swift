import SwiftUI
import UIKit

/// The planner’s foot: the route’s own hills are its top edge. What’s wanted most is on it, and it’s pulled up for the rest.
struct PlannerPanel: View {
  let plan: PlannerBit
  let rest: [Part]
  let hasMore: Bool
  let spot: WaySpot
  let eye: PlannerEye
  @Binding var isTall: Bool
  /// How much of the page it has while it’s down, hills and all.
  @Binding var low: CGFloat
  /// As high as it can go.
  let room: CGFloat
  /// What’s kept clear under it.
  let foot: CGFloat

  @State private var basics: CGFloat = 250
  @State private var pulled: CGFloat = 0
  @State private var isPulled = false
  @State private var position = ScrollPosition(edge: .top)
  @State private var isAtTop = true
  @Environment(\.accessibilityReduceMotion) private var still

  private static let ridge: CGFloat = 92
  private var edge: CGFloat { plan.hills == nil ? 22 : Self.ridge }
  private var sums: PanelSums { PanelSums(basics: Double(basics), room: Double(room - edge)) }
  private var isOpen: Bool { isTall || !sums.canGrow }
  private var height: CGFloat { CGFloat(sums.height(isTall: isTall, pulled: Double(pulled))) }

  var body: some View {
    VStack(spacing: 0) {
      PlannerOver(plan: plan, eye: eye, isQuiet: isTall).padding(.horizontal, 14).padding(.bottom, 12)
      top
      inside.frame(height: height + foot, alignment: .top).background(Room.paper)
    }
    .gesture(PanelPull(may: { down in sums.canGrow && (isTall ? down && isAtTop : !down) }, moved: { moves($0) }, ended: { leaves($0) }))
    .onChange(of: basics + edge, initial: true) { _, now in low = now }
    .onChange(of: isTall) { _, now in if !now { position.scrollTo(edge: .top) } }
    .animation(isPulled || still ? nil : Animation.page, value: basics)
    .animation(isPulled || still ? nil : Animation.page, value: edge)
  }

  @ViewBuilder private var top: some View {
    if let hills = plan.hills {
      PlannerRidgeView(hills: hills, spot: spot, isStale: plan.stale == true).frame(height: Self.ridge)
    } else {
      UnevenRoundedRectangle(topLeadingRadius: 26, topTrailingRadius: 26, style: .continuous).fill(Room.paper).frame(height: edge + 1).padding(.bottom, -1)
    }
  }

  private var inside: some View {
    ScrollView {
      VStack(spacing: 0) {
        VStack(spacing: 0) {
          grip
          PlannerBasics(plan: plan) { turns() }.padding(.horizontal, 20).padding(.bottom, 16)
        }
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { basics = $0 }
        others
      }
    }
    .scrollIndicators(.hidden)
    .scrollDisabled(!isOpen)
    .scrollPosition($position)
    .scrollDismissesKeyboard(.interactively)
    .onScrollGeometryChange(for: Bool.self) { $0.contentOffset.y <= 1 } action: { _, now in isAtTop = now }
  }

  /// Everything else. It isn’t there to be read or pressed until it can be seen.
  private var others: some View {
    VStack(alignment: .leading, spacing: 14) {
      PartsLaid(parts: rest)
      if hasMore { NewerLine() }
    }
      .environment(\.onCard, true)
      .padding(.horizontal, 20)
      .padding(.top, 6)
      .padding(.bottom, foot + 24)
      .opacity(isOpen || pulled < 0 ? 1 : 0)
      .accessibilityHidden(true, isEnabled: !isOpen)
      .allowsHitTesting(isOpen)
  }

  private var grip: some View {
    Button { turns() } label: {
      Capsule().fill(Ink.line).frame(width: 38, height: 5).frame(maxWidth: .infinity).frame(height: 22).frame(height: Look.tap, alignment: .top).contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    // (as much to press as a finger needs, over the top of the words under it)
    .padding(.bottom, 22 - Look.tap)
    .zIndex(1)
    .accessibilityLabel(plan.more)
    .accessibilityValue(isTall ? "Open" : "Closed")
  }

  // MARK: Pulled

  private func turns() { withAnimation(still ? .easeInOut(duration: 0.15) : Animation.page) { isTall.toggle() } }
  private func moves(_ y: CGFloat) {
    isPulled = true
    pulled = y
  }
  private func leaves(_ thrown: CGFloat) {
    let next = sums.isTall(was: isTall, pulled: Double(thrown))
    isPulled = false
    withAnimation(still ? .easeInOut(duration: 0.15) : Animation.page) {
      isTall = next
      pulled = 0
    }
  }
}

/// Up and down, and only where the panel itself is to go: what’s in it is scrolled otherwise, and a finger across it is for its hills and its line.
private struct PanelPull: UIGestureRecognizerRepresentable {
  /// Whether it goes that way from where it is.
  let may: (_ down: Bool) -> Bool
  let moved: (CGFloat) -> Void
  /// How far, and as much further as it was thrown.
  let ended: (CGFloat) -> Void

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    var may: (Bool) -> Bool = { _ in false }
    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer else { return false }
      let v = pan.velocity(in: nil)
      return abs(v.y) > abs(v.x) * 1.1 && may(v.y > 0)
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer && other.view is UIScrollView
    }
  }

  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    context.coordinator.may = may
    pan.delegate = context.coordinator
    return pan
  }

  func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) { context.coordinator.may = may }

  func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
    let y = recognizer.translation(in: nil).y
    switch recognizer.state {
    case .began, .changed: moved(y)
    case .ended: ended(y + max(-300, min(300, recognizer.velocity(in: nil).y * 0.15)))
    case .cancelled, .failed: ended(0)
    default: break
    }
  }
}
