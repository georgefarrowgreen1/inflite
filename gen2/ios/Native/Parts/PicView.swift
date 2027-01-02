import SwiftUI
import UIKit
import VisionKit

/// A picture from a chat, a file or Ask, by itself on black. It opens out of where it was and goes back there: pinched, pressed twice to come closer, pulled down to
/// put it away. Words on it can be held and copied, a number or an address pressed, and what it’s of lifted out, as in Photos. It’s all done on the phone.
struct PicView: View {
  let key: String
  /// Whose it is, for whoever’s listening.
  let spoken: String
  /// What’s written on it, once it’s been read: for whoever can’t hold a word.
  @State private var words = ""
  @Environment(Native.self) private var native
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    ZStack(alignment: .topTrailing) {
      Color.black.ignoresSafeArea()
      if let image = native.picture(key) {
        PicZoom(image: image, words: $words)
          .ignoresSafeArea()
          .accessibilityElement()
          .accessibilityLabel(spoken)
          .accessibilityAddTraits(.isImage)
          .accessibilityActions { if !words.isEmpty { Button("Copy the words") { UIPasteboard.general.string = words } } }
      }
      Button { dismiss() } label: {
        Glyph("close", size: 18)
          .dynamicTypeSize(...DynamicTypeSize.xxLarge)
          .foregroundStyle(Color.white)
          .frame(width: 46, height: 46)
          .background(Color.black.opacity(0.45), in: Circle())
          .overlay { Circle().strokeBorder(Color.white.opacity(0.2), lineWidth: 1) }
          .contentShape(Circle())
      }
      .buttonStyle(Pressing(small: 0.9))
      .padding(.trailing, 16)
      .padding(.top, 6)
      .accessibilityLabel("Close")
    }
    .accessibilityAction(.escape) { dismiss() }
  }
}

/// Apple’s own scrolling and pinching, with the picture kept in the middle. A larger copy that comes while it’s being looked at takes its place where it is.
struct PicZoom: UIViewRepresentable {
  let image: UIImage
  @Binding var words: String
  /// Its words can be held and what’s on it lifted out. Not of one that’s seen once.
  var reads = true
  /// Pressed once, where that does something; and whether it’s been come closer to.
  var tapped: (() -> Void)?
  var near: ((Bool) -> Void)?

  func makeCoordinator() -> Keeper { Keeper() }

  func makeUIView(context: Context) -> PicScroll {
    let view = PicScroll(frame: .zero)
    view.delegate = context.coordinator
    view.maximumZoomScale = 4
    view.showsHorizontalScrollIndicator = false
    view.showsVerticalScrollIndicator = false
    view.contentInsetAdjustmentBehavior = .never
    view.backgroundColor = .clear
    view.pic.contentMode = .scaleAspectFit
    view.addSubview(view.pic)
    let twice = UITapGestureRecognizer(target: context.coordinator, action: #selector(Keeper.twice(_:)))
    twice.numberOfTapsRequired = 2
    view.addGestureRecognizer(twice)
    let once = OnePress(target: context.coordinator, action: #selector(Keeper.once(_:)))
    once.require(toFail: twice)
    once.delegate = context.coordinator
    view.addGestureRecognizer(once)
    if reads, ImageAnalyzer.isSupported { view.reads(for: context.coordinator) }
    return view
  }
  func updateUIView(_ view: PicScroll, context: Context) {
    context.coordinator.tapped = tapped
    context.coordinator.near = near
    guard view.pic.image !== image else { return }
    view.pic.image = image
    context.coordinator.read(image, on: view) { words = $0 }
  }
  static func dismantleUIView(_ view: PicScroll, coordinator: Keeper) { coordinator.reading?.cancel() }

  @MainActor final class Keeper: NSObject, UIScrollViewDelegate, UIGestureRecognizerDelegate, ImageAnalysisInteractionDelegate {
    private static let analyzer = ImageAnalyzer()
    var reading: Task<Void, Never>?
    var tapped: (() -> Void)?
    var near: ((Bool) -> Void)?
    private var isNear = false

    func scrollViewDidZoom(_ scrollView: UIScrollView) {
      let now = scrollView.zoomScale > 1.01
      if now != isNear {
        isNear = now
        near?(now)
      }
    }
    private var notes: [String] = []
    private func note(_ its: String, _ view: PicScroll) { if !notes.contains(its) { notes.append(its) }; view.pic.accessibilityIdentifier = notes.joined(separator: "; ") }
    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool { if let view = gesture.view as? PicScroll { note("BEGINS " + (view.pic.gestureRecognizers ?? []).map { "\(type(of: $0)):\($0.state.rawValue)" }.joined(separator: ","), view) }; return true }
    /// Apple’s reading of a picture listens for a finger on it as well, and would have it all to itself.
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { other.view !== gesture.view }
    /// (a word or a number that’s pressed is that, and not the picture)
    @objc func once(_ tap: UITapGestureRecognizer) {
      if let view = tap.view as? PicScroll { let at = tap.location(in: view.pic); note("ONCE held \((tap as? OnePress)?.wasHeld == true) item \(view.held?.hasInteractiveItem(at: at) == true) text \(view.held?.hasText(at: at) == true) chosen \(view.held?.hasActiveTextSelection == true)", view) }
      guard let tapped, let view = tap.view as? PicScroll, (tap as? OnePress)?.wasHeld != true else { return }
      let at = tap.location(in: view.pic)
      if view.held?.hasInteractiveItem(at: at) == true || view.held?.hasActiveTextSelection == true { return }
      tapped()
    }

    /// Read once it’s been still a moment, and again as a larger copy comes. Only ever one that’s open.
    func read(_ image: UIImage, on view: PicScroll, found: @escaping (String) -> Void) {
      reading?.cancel()
      guard let held = view.held else { return }
      reading = Task { [weak view] in
        repeat { try? await Task.sleep(for: .milliseconds(400)) } while !Task.isCancelled && view?.isMoving == true
        guard !Task.isCancelled, let its = try? await Self.analyzer.analyze(image, configuration: ImageAnalyzer.Configuration([.text, .machineReadableCode])) else { return }
        // (it’s shut, or another’s come; and what they’ve just chosen on it isn’t taken from under them)
        guard !Task.isCancelled, let view, view.pic.image === image, !held.hasActiveTextSelection else { return }
        held.analysis = its
        found(its.transcript)
      }
    }
    /// Pulling, pinching and pressing twice are the picture’s own, but on a word. Lifting something out of it is a long press, which is none of those.
    func interaction(_ interaction: ImageAnalysisInteraction, shouldBeginAt point: CGPoint, for interactionType: ImageAnalysisInteraction.InteractionTypes) -> Bool {
      if interactionType.contains(.imageSubject) { return true }
      return interaction.hasActiveTextSelection || interaction.hasText(at: point) || interaction.hasInteractiveItem(at: point)
    }
    /// What it opens goes over the picture, and not under it.
    func presentingViewController(for interaction: ImageAnalysisInteraction) -> UIViewController? {
      var next: UIResponder? = interaction.view
      while let its = next, !(its is UIViewController) { next = its.next }
      return next as? UIViewController
    }

    func viewForZooming(in scrollView: UIScrollView) -> UIView? { (scrollView as? PicScroll)?.pic }
    @objc func twice(_ tap: UITapGestureRecognizer) {
      // (a word that’s pressed twice is chosen)
      guard let view = tap.view as? PicScroll, view.held?.hasText(at: tap.location(in: view.pic)) != true else { return }
      if view.zoomScale > 1.01 { view.setZoomScale(1, animated: true) } else {
        let at = tap.location(in: view.pic), wide = view.bounds.width / 2.5, tall = view.bounds.height / 2.5
        view.zoom(to: CGRect(x: at.x - wide / 2, y: at.y - tall / 2, width: wide, height: tall), animated: true)
      }
    }
  }
}

/// One press on a picture. Nothing else that’s listening to the same finger can take it, as what lifts something out of a picture would; but one that’s held is that, and not a press.
final class OnePress: UITapGestureRecognizer {
  private var from: TimeInterval = 0
  private(set) var wasHeld = false

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    from = event.timestamp
    wasHeld = false
    super.touchesBegan(touches, with: event)
  }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    wasHeld = event.timestamp - from > 0.4
    super.touchesEnded(touches, with: event)
  }
  override func canBePrevented(by other: UIGestureRecognizer) -> Bool { false }
}

final class PicScroll: UIScrollView {
  let pic = UIImageView()
  /// Apple’s own, for what’s held on it. Nil on an iPhone that can’t.
  private(set) var held: ImageAnalysisInteraction?
  private var was = CGSize.zero

  var isMoving: Bool { isDragging || isDecelerating || isZooming }

  func reads(for whom: ImageAnalysisInteractionDelegate) {
    let its = ImageAnalysisInteraction()
    its.delegate = whom
    // (not looking things up, which asks Apple about the picture)
    its.preferredInteractionTypes = [.textSelection, .dataDetectors, .imageSubject]
    // (nor its extra button, which would be on the picture and grow with it)
    its.setSupplementaryInterfaceHidden(true, animated: false)
    pic.isUserInteractionEnabled = true
    pic.addInteraction(its)
    held = its
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    // (turned on its side, it begins again)
    guard bounds.size != was else { return }
    was = bounds.size
    zoomScale = 1
    pic.frame = CGRect(origin: .zero, size: bounds.size)
    contentSize = bounds.size
    held?.setContentsRectNeedsUpdate()
  }
}
