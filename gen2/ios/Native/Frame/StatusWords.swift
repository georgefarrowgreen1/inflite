import SwiftUI
import UIKit

/// Whether the clock and the battery are white. SwiftUI has no way to say so that leaves the web page’s own light and dark alone, so
/// a clear window over ours says it, which takes no touches and is only there while a page of the app’s own is over the valley.
@MainActor final class StatusWords {
  static let shared = StatusWords()
  private var window: UIWindow?
  /// What wants them white. One page goes as the next comes, in either order.
  private var wanted: Set<String> = []
  var isWhite: Bool { !wanted.isEmpty }

  private final class Clear: UIViewController {
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override func viewDidLoad() {
      super.viewDidLoad()
      view.backgroundColor = .clear
      view.isUserInteractionEnabled = false
      view.accessibilityElementsHidden = true
    }
  }

  func use(white: Bool, by who: String) {
    if white { wanted.insert(who) } else { wanted.remove(who) }
    guard !wanted.isEmpty else {
      window?.isHidden = true
      return
    }
    if window == nil {
      guard let scene = Screen.window?.windowScene else { return }
      let over = UIWindow(windowScene: scene)
      over.windowLevel = UIWindow.Level(rawValue: 1)
      over.backgroundColor = .clear
      over.isUserInteractionEnabled = false
      over.accessibilityElementsHidden = true
      over.rootViewController = Clear()
      window = over
    }
    window?.isHidden = false
  }
}
