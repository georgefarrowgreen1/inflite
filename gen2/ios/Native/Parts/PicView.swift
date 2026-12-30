import SwiftUI
import UIKit

/// A picture from a chat, by itself on black. It opens out of where it was and goes back there: pinched, pressed twice to come closer, pulled down to put it away.
struct PicView: View {
  let key: String
  /// Whose it is, for whoever’s listening.
  let spoken: String
  @Environment(Native.self) private var native
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    ZStack(alignment: .topTrailing) {
      Color.black.ignoresSafeArea()
      if let image = native.picture(key) {
        PicZoom(image: image)
          .ignoresSafeArea()
          .accessibilityElement()
          .accessibilityLabel(spoken)
          .accessibilityAddTraits(.isImage)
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
private struct PicZoom: UIViewRepresentable {
  let image: UIImage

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
    return view
  }
  func updateUIView(_ view: PicScroll, context: Context) { if view.pic.image !== image { view.pic.image = image } }

  @MainActor final class Keeper: NSObject, UIScrollViewDelegate {
    func viewForZooming(in scrollView: UIScrollView) -> UIView? { (scrollView as? PicScroll)?.pic }
    @objc func twice(_ tap: UITapGestureRecognizer) {
      guard let view = tap.view as? PicScroll else { return }
      if view.zoomScale > 1.01 { view.setZoomScale(1, animated: true) } else {
        let at = tap.location(in: view.pic), wide = view.bounds.width / 2.5, tall = view.bounds.height / 2.5
        view.zoom(to: CGRect(x: at.x - wide / 2, y: at.y - tall / 2, width: wide, height: tall), animated: true)
      }
    }
  }
}

private final class PicScroll: UIScrollView {
  let pic = UIImageView()
  private var was = CGSize.zero

  override func layoutSubviews() {
    super.layoutSubviews()
    // (turned on its side, it begins again)
    guard bounds.size != was else { return }
    was = bounds.size
    zoomScale = 1
    pic.frame = CGRect(origin: .zero, size: bounds.size)
    contentSize = bounds.size
  }
}
