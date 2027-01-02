import SwiftUI
import UIKit

/// Over a page that’s locked: what it is, and the one button that opens it. It’s as large as it’s given, so whoever shows it over the whole screen says so (`.ignoresSafeArea()`). Dark whatever the phone’s set to. Nothing of what’s under it can be seen, pressed or read out (OwnPages and WebScreen see to that), and it asks for no
/// face by itself: it waits for the button.
struct LockFace: View {
  let areas: Set<LockArea>
  /// The page can’t be trusted to know that anything’s locked, so it’s over all of InFlite, with no menu and nowhere to go back to.
  var isAll = false
  /// What’s kept clear at the top and at the foot, for what’s drawn over it there.
  var top: CGFloat = 0
  var foot: CGFloat = 0
  var isFront = true
  /// Where there’s no bar over it with a way back.
  var back: (() -> Void)?
  @Environment(\.dynamicTypeSize) private var type
  @AccessibilityFocusState private var isRead: Bool

  private var locks: Locks { Locks.shared }
  private var across: CGFloat { type.isAccessibilitySize ? 72 : 104 }

  /// It’s there at once as something’s shut, and goes softly as it opens.
  static let goes: AnyTransition = .asymmetric(insertion: .identity, removal: .opacity)
  private static let soft = Color(red: 0.92, green: 0.93, blue: 1).opacity(0.76)

  private struct Tint {
    let pale: Color
    let glow: Color
  }
  private var tint: Tint {
    if isAll || areas.count != 1 { return Tint(pale: Glow.hex(0xffd6a3), glow: Glow.hex(0xd98a1c)) }
    switch areas.first {
    case .money: return Tint(pale: Glow.hex(0x7ee8c0), glow: Glow.hex(0x2ba272))
    case .mail: return Tint(pale: Glow.hex(0x9cc8ff), glow: Glow.hex(0x4a8fe8))
    default: return Tint(pale: Glow.hex(0xffc98d), glow: Glow.hex(0xf0813a))
    }
  }
  private var title: String { isAll ? "InFlite is locked" : LockArea.isLocked(areas) }
  private var mark: String {
    switch locks.how {
    case .face: return "faceid"
    case .touch: return "touchid"
    case .code: return "lock.fill"
    }
  }
  private var button: String {
    switch locks.how {
    case .face: return "Open with Face ID"
    case .touch: return "Open with Touch ID"
    case .code: return "Open with passcode"
    }
  }
  private var wrong: String? {
    switch locks.wrong {
    case .failed: return "That didn’t work. Try again."
    case .noPasscode: return "This iPhone has no passcode, so this can’t be opened. Set one in iOS Settings."
    case nil: return nil
    }
  }

  var body: some View {
    GeometryReader { space in
      let tall = space.size.height
      ZStack(alignment: .topLeading) {
        LockGround(glow: tint.glow)
        ScrollView {
          inside
            .padding(.top, max(top + 24, tall * 0.37 - across / 2))
            .padding(.bottom, foot + 24)
            .padding(.horizontal, 24)
            .frame(maxWidth: .infinity, minHeight: tall, alignment: .top)
        }
        .scrollBounceBehavior(.basedOnSize)
        if let back { backButton(back).padding(.leading, Room.side).padding(.top, max(top, Screen.window?.safeAreaInsets.top ?? 0) + 4) }
      }
      .frame(width: space.size.width, height: tall)
    }
    .foregroundStyle(Color.white)
    .environment(\.colorScheme, .dark)
    .accessibilityElement(children: .contain)
    .accessibilityAddTraits(isAll ? .isModal : [])
    .background { if isAll || back != nil { LockClock() } }
    .task {
      // (once it’s there to go to)
      try? await Task.sleep(nanoseconds: 400_000_000)
      if !Task.isCancelled, isFront { isRead = true }
    }
  }

  private var inside: some View {
    VStack(spacing: 34) {
      disc
      Text(title)
        .font(.title.weight(.bold))
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityAddTraits(.isHeader)
        .accessibilityFocused($isRead)
        .accessibilityIdentifier("locked")
      VStack(spacing: 16) {
        opens
        if let wrong {
          Text(wrong)
            .font(.footnote)
            .foregroundStyle(Self.soft)
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: 300)
            .accessibilityIdentifier("lock:wrong")
        }
      }
    }
  }

  private var disc: some View {
    Image(systemName: mark)
      .font(.system(size: across * 44 / 104))
      .foregroundStyle(tint.pale)
      .frame(width: across, height: across)
      .glass(across / 2)
      .overlay { Circle().strokeBorder(Color.white.opacity(0.14), lineWidth: 1) }
      .accessibilityHidden(true)
  }

  private var opens: some View {
    Button {
      let all = isAll ? Set(LockArea.allCases) : areas
      Task { try? await Locks.shared.open(all) }
    } label: {
      Text(button)
        .font(.title3.weight(.semibold))
        .foregroundStyle(Glow.onAccent)
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, 24)
        .padding(.vertical, 12)
        .frame(minWidth: 236, minHeight: 58)
        .background(Glow.go, in: Capsule())
        .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .shadow(color: Glow.hex(0xffad55).opacity(0.35), radius: 22, y: 8)
    .frame(maxWidth: 320)
    .disabled(locks.asking)
    .accessibilityIdentifier("lock:open")
  }

  private func backButton(_ go: @escaping () -> Void) -> some View {
    Button(action: go) {
      Glyph("back", size: 19).foregroundStyle(Color.white).frame(width: Look.tap, height: Look.tap).glass(Look.tap / 2, live: true).contentShape(Circle())
    }
    .buttonStyle(Pressing())
    .accessibilityLabel("Back")
  }
}

/// What’s behind that, and over the web page for as long as it can’t be seen: nothing’s seen through it.
struct LockGround: View {
  var glow: Color?
  static let ink = Glow.hex(0x0a0c12)

  var body: some View {
    ZStack {
      Self.ink
      if let glow {
        GeometryReader { space in
          // (from the middle of the disc, and a little taller than it’s wide)
          RadialGradient(colors: [glow.opacity(0.45), glow.opacity(0)], center: .center, startRadius: 0, endRadius: 300)
            .frame(width: 600, height: 600)
            .scaleEffect(x: 1, y: 1.12)
            .position(x: space.size.width / 2, y: space.size.height * 0.37)
        }
      }
    }
    .accessibilityHidden(true)
  }
}

/// The clock’s white over it, where no page of the app’s says so.
private struct LockClock: View {
  var body: some View {
    Color.clear
      .onAppear { StatusWords.shared.use(white: true, by: "lock") }
      .onDisappear { StatusWords.shared.use(white: false, by: "lock") }
      .accessibilityHidden(true)
  }
}

// MARK: - Over everything, as the app’s left

/// A window over all of it, sheets and photos too, for as long as the app isn’t in front with something of what’s locked open: it’s what iOS takes its picture of for the app switcher. It never has the keys, as a
/// passkey is asked for by the window that does (`Screen.window`). As they come back it stays until the page has said what’s there now; and where a sheet’s open over a page that’s been shut, it says so itself, so that what
/// was being written in the sheet isn’t lost.
@MainActor final class LockShield {
  static let shared = LockShield()

  @MainActor @Observable final class Shows { var areas: Set<LockArea> = [] }
  private final class Over: UIWindow { override var canBecomeKey: Bool { false } }
  private final class Floor: UIHostingController<LockShieldView> {
    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
  }

  private let shows = Shows()
  private var window: UIWindow?
  /// Which time it went up, and so whether it’s the same one that’s been up too long.
  private var times = 0
  private var isLate = false
  private var isUp: Bool { window?.isHidden == false }

  func begin() {
    hears(UIScene.willDeactivateNotification) { LockShield.shared.up(evenAsked: false) }
    // (always, asked or not: they can go home from Face ID itself, and iOS takes its picture just after)
    hears(UIScene.didEnterBackgroundNotification) { LockShield.shared.up(evenAsked: true) }
    hears(UIScene.didActivateNotification) { LockShield.shared.came() }
  }
  private func hears(_ name: Notification.Name, _ does: @escaping @MainActor @Sendable () -> Void) {
    NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { note in
      // (a TV has a scene of its own, which has nothing of this on it)
      let isPhone = MainActor.assumeIsolated { (note.object as? UIScene)?.session.role == .windowApplication }
      if isPhone { MainActor.assumeIsolated { does() } }
    }
  }

  /// With nothing moving: there’s no time for it. (Face ID makes the app inactive by itself, and its own button is under this)
  private func up(evenAsked: Bool) {
    let locks = Locks.shared
    // (and, whatever’s locked, over what’s only ever seen once: a key, or a picture that goes)
    let isOnce = Native.shared.over?.isOnce == true || Native.shared.paper?.isOnce == true
    guard isOnce || !locks.state.on.isEmpty && (evenAsked || !locks.asking) && (locks.state.isOpen || Screen.isOver || Native.shared.over != nil) else { return }
    guard let under = Screen.window, let scene = under.windowScene else { return }
    if !shows.areas.isEmpty { shows.areas = [] }
    if window?.windowScene !== scene {
      let new = Over(windowScene: scene)
      new.windowLevel = UIWindow.Level(rawValue: 3)
      new.backgroundColor = UIColor(LockGround.ink)
      new.rootViewController = Floor(rootView: LockShieldView(shows: shows))
      new.accessibilityViewIsModal = true
      window = new
    }
    times += 1
    isLate = false
    UIView.performWithoutAnimation {
      window?.isHidden = false
      window?.layoutIfNeeded()
    }
  }

  private func came() {
    guard isUp else { return }
    settle()
    let mine = times
    Task { @MainActor [weak self] in
      try? await Task.sleep(nanoseconds: 1_500_000_000)
      guard let self, self.times == mine, self.isUp else { return }
      self.isLate = true
      self.settle()
    }
  }

  /// Nobody has to open it to get on with the rest: the sheet’s put away, as its own button would, and they’re on Today. With nothing moving, so that none of it’s seen as it goes.
  func goesBack() {
    let native = Native.shared
    native.shut()
    native.open("/")
    guard let under = Screen.window?.rootViewController, under.presentedViewController != nil else { return settle() }
    under.dismiss(animated: false) { LockShield.shared.settle() }
  }

  /// Down, once there’s nothing under it that mayn’t be seen: asked whenever any of that changes.
  func settle() {
    guard isUp, window?.windowScene?.activationState == .foregroundActive else { return }
    let locks = Locks.shared, native = Native.shared, shut = locks.shut(on: native.path)
    if !shut.isEmpty, Screen.isOver {
      if shows.areas != shut { shows.areas = shut }
      return
    }
    let isStale = native.over != nil && native.stale.contains(NativePaths.over)
    guard isLate || locks.state.trusts && !isStale else { return }
    if isStale { native.dropStaleOver() }
    window?.isHidden = true
    if !shows.areas.isEmpty { shows.areas = [] }
  }
}

struct LockShieldView: View {
  let shows: LockShield.Shows

  var body: some View {
    ZStack {
      if shows.areas.isEmpty {
        LockGround()
        PetalMark().fill(Color.white.opacity(0.16)).frame(width: 84, height: 84).accessibilityHidden(true)
      } else {
        LockFace(areas: shows.areas, back: { LockShield.shared.goesBack() })
      }
    }
    .ignoresSafeArea()
    .environment(\.colorScheme, .dark)
  }
}
