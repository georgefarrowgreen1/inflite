import CoreSpotlight
import SwiftUI
import UIKit
import UserNotifications
import WidgetKit

@main struct InFliteApp: App {
  @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
  @Environment(\.scenePhase) private var phase

  var body: some SwiftUI.Scene {
    WindowGroup {
      NativeScreen(web: Web.shared, native: Native.shared)
        .onOpenURL { delegate.open($0) }
        .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
          if let url = activity.webpageURL { delegate.open(url) }
        }
        // (something found from the Home Screen)
        .onContinueUserActivity(CSSearchableItemActionType) { activity in
          if let path = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String, AppLink.path(path) != nil { delegate.open(AppLink.url(path)) }
        }
    }
    .onChange(of: phase) { _, now in
      switch now {
      case .active: delegate.front()
      case .inactive: Native.shared.sendWritten()
      case .background:
        Native.shared.sendWritten()
        RideRecorder.shared.settle()
        Web.shared.keepHere()
        KeptPages.keepPlace()
        Shelf().stir()
        AppNotices.shared.tidy()
        WidgetCenter.shared.reloadAllTimelines()
      default: break
      }
    }
  }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
  private let ear = NoticeEar()
  private var last: (url: URL, at: Date)?
  private var checked = Date.distantPast

  /// A TV gets a scene of its own, for a ride. The phone’s is SwiftUI’s.
  func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
    let its = UISceneConfiguration(name: nil, sessionRole: session.role)
    if session.role == .windowExternalDisplayNonInteractive { its.delegateClass = TVScene.self }
    return its
  }

  func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    UNUserNotificationCenter.current().delegate = ear
    #if DEBUG
      // (iOS silently ignores one whose name it doesn’t know)
      precondition(ear.responds(to: NSSelectorFromString("userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:")))
      precondition(ear.responds(to: NSSelectorFromString("userNotificationCenter:willPresentNotification:withCompletionHandler:")))
    #endif
    firstOpening()
    Locks.shared.begin()
    KeptPages.open()
    Nimble.shared.begin()
    NotificationCenter.default.addObserver(forName: Here.changed, object: nil, queue: .main) { [weak self] _ in
      MainActor.assumeIsolated { self?.settle(changed: true) }
    }
    AppNotices.shared.buttons()
    PlaceHands.open = { path in if AppLink.path(path) != nil { Web.shared.open(AppLink.url(path)) } }
    HealthHands.shared.begin()
    RideRecorder.shared.begin()
    Downloads.tidy()
    Chooser.tidy(all: true)
    settle()
    return true
  }

  func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
    AppNotices.shared.registered(token)
    Task { await Bridge.sayIfChanged() }
  }

  func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
    AppNotices.shared.notRegistered()
  }

  func applicationWillTerminate(_ application: UIApplication) {
    RideRecorder.shared.settle()
    Trainer.shared.ending()
  }

  /// iOS can say the same link twice, in two ways.
  func open(_ url: URL) {
    if let last, last.url == url, last.at.timeIntervalSinceNow > -1 { return }
    last = (url, Date())
    Web.shared.open(url)
  }

  func front() {
    firstOpening()
    // (nothing’s done if the page has spoken, or if it’s there already)
    KeptPages.open()
    if Native.shared.isLongGone() { Web.shared.open(AppLink.url("/")) }
    // (an extension may have found the pass gone, and it can’t tell the app)
    settle()
    RideRecorder.shared.front()
    Web.shared.front()
    AppNotices.shared.seen(Native.shared.path)
    AppNotices.shared.tidy()
    Task {
      await stillSignedIn()
      await RefusedShares.send()
      await Bridge.sayIfChanged()
      Bridge.offerShares()
    }
  }

  /// Only with the phone unlocked. Before that iOS can’t say whether this is the first time, and what’s held would be lost.
  private func firstOpening() {
    if UIApplication.shared.isProtectedDataAvailable { Here.firstOpening() }
  }

  /// Whether a pass was held when this was last looked at.
  private static let held = "pass.held"

  /// Puts right whatever depends on being signed in. `changed`: something held here has just been kept or forgotten.
  private func settle(changed: Bool = false) {
    let holds = Keychain().pass != nil, notes = UserDefaults.standard
    if UIApplication.shared.isProtectedDataAvailable {
      Finds.match(Keychain().pass?.account)
      WatchPlans.match(Keychain().pass?.account)
      if !holds {
        HealthHands.shared.turnOff()
        // (signed out, perhaps from another device: nothing of theirs stays where the next person could see it)
        if changed || notes.bool(forKey: Self.held) {
          AppNotices.shared.clear()
          Downloads.tidy()
          Chooser.shared.pageGone()
          KeptPages.forgetAll()
        }
      } else {
        // (a new pass ends the old one, and what the old one had asked for goes with it)
        Glance.settle()
      }
      notes.set(holds, forKey: Self.held)
      AppNotices.shared.settle()
    }
    Task { await Bridge.sayIfChanged() }
  }

  /// Whether the pass has been taken away since, by signing this iPhone out from another device. Api forgets it here if so.
  private func stillSignedIn() async {
    guard checked.timeIntervalSinceNow < -15 * 60 else { return }
    struct Anyone: Decodable {}
    if (try? await Api().get("/v2/me", as: Anyone.self)) != nil { checked = Date() }
  }
}
