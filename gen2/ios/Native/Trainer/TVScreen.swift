// A ride in Astra on the TV: the web view, which is drawing it, moves to a window on the other screen and the phone has the
// controls. It’s the same web view throughout, so nothing’s loaded again and the ride never stops. Until it’s asked for there’s
// no window over there, so a phone that’s being mirrored goes on being mirrored.
import SwiftUI
import UIKit
import WebKit

@MainActor final class TVScreen: NSObject, ObservableObject {
  static let shared = TVScreen()

  /// The page is on the other screen, and not on the phone.
  @Published private(set) var isShowing = false
  /// There’s another screen to show it on.
  @Published private(set) var isHere = false

  private var window: UIWindow?
  /// Where the web view lives on the phone.
  fileprivate weak var home: WebHome?
  private var wasIdle = false

  private override init() {
    super.init()
    let notes = NotificationCenter.default
    notes.addObserver(self, selector: #selector(came(_:)), name: UIScene.willConnectNotification, object: nil)
    notes.addObserver(self, selector: #selector(went(_:)), name: UIScene.didDisconnectNotification, object: nil)
    isHere = Self.scene != nil
  }

  /// What the page asks. Throws `off` where there’s no other screen, or nothing on the phone to bring it back to.
  func show(_ on: Bool) throws -> [String: Any] {
    if on {
      guard let scene = Self.scene, home != nil else {
        look()
        throw BridgeCode.off
      }
      if !isShowing { go(to: scene) }
    } else {
      comeBack()
    }
    look()
    return ["here": isHere, "on": isShowing]
  }

  /// The page was loaded again, or its ride has gone: the phone has it back.
  func comeBack() {
    guard isShowing || window != nil else { return }
    isShowing = false
    home?.take()
    window?.isHidden = true
    window?.rootViewController = nil
    window = nil
    UIApplication.shared.isIdleTimerDisabled = wasIdle
    tell()
  }

  private func go(to scene: UIWindowScene) {
    let there = UIWindow(windowScene: scene), under = UIViewController()
    under.view.backgroundColor = .black
    there.rootViewController = under
    there.backgroundColor = .black
    // (it’s seen before the page is put in it, as a page that’s nowhere would think it had been hidden, and stop the ride)
    there.isHidden = false
    window = there
    isShowing = true
    home?.lend(to: under.view)
    // (nobody touches the phone for minutes at a time, and it’s holding the controls)
    wasIdle = UIApplication.shared.isIdleTimerDisabled
    UIApplication.shared.isIdleTimerDisabled = true
    tell()
  }

  private static var scene: UIWindowScene? {
    let all = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return all.first { $0.session.role == .windowExternalDisplayNonInteractive && $0.activationState != .unattached }
  }

  private func look() {
    let here = Self.scene != nil
    if here != isHere { isHere = here }
  }

  private func tell() { Web.shared.tell(.tv(here: isHere, on: isShowing)) }

  @objc private func came(_ note: Notification) {
    guard let scene = note.object as? UIWindowScene, scene.session.role == .windowExternalDisplayNonInteractive else { return }
    isHere = true
    tell()
  }

  @objc private func went(_ note: Notification) {
    guard let scene = note.object as? UIWindowScene, scene.session.role == .windowExternalDisplayNonInteractive else { return }
    // (another may be there still, if they changed from one to the other)
    let other = UIApplication.shared.connectedScenes.contains { one in
      one !== scene && (one as? UIWindowScene)?.session.role == .windowExternalDisplayNonInteractive
    }
    isHere = other
    if isShowing { comeBack() } else { tell() }
  }
}

/// What iOS makes for the other screen. Nothing’s drawn on it until a ride is.
final class TVScene: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?
}

/// Where the web view is on the phone: it fills this, or while it’s on the TV this says so.
final class WebHome: UIView {
  private var away: UIView?

  init() {
    super.init(frame: .zero)
    backgroundColor = .clear
    TVScreen.shared.home = self
    if !TVScreen.shared.isShowing { take() }
  }

  @available(*, unavailable) required init?(coder: NSCoder) { fatalError("It’s only made in code") }

  fileprivate func take() {
    away?.removeFromSuperview()
    away = nil
    fill(self, Web.shared.view)
  }

  fileprivate func lend(to there: UIView) {
    fill(there, Web.shared.view)
    let words = Away()
    away = words
    fill(self, words)
  }

  /// Moved straight from one to the other: it’s never in neither.
  private func fill(_ place: UIView, _ view: UIView) {
    view.translatesAutoresizingMaskIntoConstraints = true
    view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    place.addSubview(view)
    view.frame = place.bounds
  }

  /// For the moment before the controls come, or if they never do.
  private final class Away: UIView {
    init() {
      super.init(frame: .zero)
      backgroundColor = UIColor(red: 0.051, green: 0.063, blue: 0.125, alpha: 1)
      let words = UILabel()
      words.text = "Your ride is on the TV"
      words.font = UIFontMetrics(forTextStyle: .largeTitle).scaledFont(for: .systemFont(ofSize: 34, weight: .bold))
      words.adjustsFontForContentSizeCategory = true
      words.textColor = .white
      words.numberOfLines = 0
      words.textAlignment = .center
      var look = UIButton.Configuration.filled()
      look.title = "Show it on this iPhone"
      look.baseBackgroundColor = UIColor(Glow.accent)
      look.baseForegroundColor = UIColor(Glow.onAccent)
      look.cornerStyle = .capsule
      look.buttonSize = .large
      let back = UIButton(configuration: look, primaryAction: UIAction { _ in TVScreen.shared.comeBack() })
      let all = UIStackView(arrangedSubviews: [words, back])
      all.axis = .vertical
      all.alignment = .center
      all.spacing = 20
      all.translatesAutoresizingMaskIntoConstraints = false
      addSubview(all)
      NSLayoutConstraint.activate([
        all.centerYAnchor.constraint(equalTo: centerYAnchor),
        all.leadingAnchor.constraint(equalTo: layoutMarginsGuide.leadingAnchor),
        all.trailingAnchor.constraint(equalTo: layoutMarginsGuide.trailingAnchor),
        back.heightAnchor.constraint(greaterThanOrEqualToConstant: Look.tap),
      ])
    }

    @available(*, unavailable) required init?(coder: NSCoder) { fatalError("It’s only made in code") }
  }
}
