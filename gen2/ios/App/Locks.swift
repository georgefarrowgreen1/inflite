import LocalAuthentication
import Observation
import SwiftUI
import UIKit

/// Money, Mail and Chats behind Face ID. Kit/LockRule.swift has the rule, and this is where it’s kept, asked and told: what’s shut, whether the page knows, and
/// what’s drawn over it until it does (Native/Frame/LockFace.swift). It hides them in this app on this iPhone. Nothing’s encrypted by it, and it isn’t said to be.
///
/// As something shuts, in this order: it’s shut here; what the page said before is covered (`Native.shutAway`); the page is told; and nothing it says is
/// drawn until it’s said that it knows (`locks.known`). In doubt it’s shut.
@MainActor @Observable final class Locks {
  /// Whether this app has them at all, which is what the page is told as `can.locks`.
  nonisolated static let isOn = LockArea.isHere
  static let shared = Locks()

  enum Wrong { case failed, noPasscode }
  /// What’s been opened since the app began, for it to be felt and said: how many times, and what.
  struct Opened: Equatable {
    var times = 0
    var said = ""
  }

  private(set) var state: LockState
  /// Face ID, or the passcode, is being asked for.
  private(set) var asking = false
  private(set) var wrong: Wrong?
  private(set) var opened = Opened()
  /// The page here is from before any of this, and says nothing of what it knows.
  private(set) var isOldPage = false
  /// It’s had long enough to say so, and hasn’t.
  private(set) var isLate = false
  private(set) var how: LockHow = .face
  /// What the web page itself is showing is of, for when it’s what’s seen.
  private(set) var webAreas: Set<LockArea> = []

  @ObservationIgnored private let vault: Vault
  @ObservationIgnored private var leftAt: ContinuousClock.Instant?
  /// How many times they’ve left: an answer to a question from before then isn’t for now.
  @ObservationIgnored private var lefts = 0
  @ObservationIgnored private var begun = false
  /// An older page said something that wasn’t drawn, and it won’t say it again by itself.
  @ObservationIgnored private var hasDropped = false

  private init() {
    let its = Self.vault()
    vault = its
    state = LockState(kept: Self.isOn ? LockKept.now(its) : LockKept.none)
  }
  private static func vault() -> Vault {
    #if DEBUG
      if let pretend = PretendLocks.vault() { return pretend }
    #endif
    return Keychain()
  }

  /// Before anything’s drawn. (Coming back is heard by Native, which has it first of all it does then)
  func begin() {
    guard Self.isOn, !begun else { return }
    begun = true
    looks()
    hears(UIApplication.didEnterBackgroundNotification) { Locks.shared.left() }
    hears(UIApplication.protectedDataDidBecomeAvailableNotification) { Locks.shared.reread() }
    hears(Here.changed) { Locks.shared.reread() }
    LockShield.shared.begin()
    if Gallery.paper != nil { state.heard(state.turn) }
  }
  private func hears(_ name: Notification.Name, _ does: @escaping @MainActor @Sendable () -> Void) {
    NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { _ in MainActor.assumeIsolated { does() } }
  }

  // MARK: - What’s asked of it

  func isShut(_ path: String) -> Bool { !state.shut.isEmpty && state.isShut(path: path) }
  /// Which of what’s on this page is shut: two, where it has both.
  func shut(on path: String) -> Set<LockArea> { LockArea.of(path: path).intersection(state.shut) }
  /// The web page may not be seen: it hasn’t said that it knows, or it’s on something that’s shut.
  var hidesPage: Bool { !state.trusts || !webAreas.isDisjoint(with: state.shut) }
  /// The whole app is covered: the page is an older one, or has been there long enough to say it knows, and hasn’t.
  var coversAll: Bool { !state.trusts && (isOldPage || isLate) }
  /// Whether what the page says of this path is drawn. The way in is: nobody’s here then. What’s open over a page is as shut as the page is.
  func takes(_ path: String) -> Bool {
    if state.shut.isEmpty || path == NativePaths.wayIn { return true }
    let its = state.trusts && !isShut(path == NativePaths.over ? Native.shared.path : path)
    if !its { hasDropped = true }
    return its
  }
  /// What’s kept to open on was always said while all that’s locked was shut.
  func keeps(_ path: String) -> Bool { takes(path) && !state.isOpen }
  var said: LocksSaid { LocksSaid(state, how: how) }

  // MARK: - What the page says of it

  func pageSaidHello(knowsLocks: Bool) { if isOldPage == knowsLocks { isOldPage = !knowsLocks } }
  func known(_ n: Int) {
    state.heard(n)
    if state.trusts, isLate { isLate = false }
    LockShield.shared.settle()
  }
  /// It was loaded again, or it ended.
  func pageGone() {
    state.pageGone()
    if isOldPage { isOldPage = false }
    if isLate { isLate = false }
  }
  /// It’s been there all this time and hasn’t said (NativeScreen).
  func late() { if !state.trusts { isLate = true } }
  /// Where it is now, as the web view has it.
  func web(at path: String) {
    let now = LockArea.of(path: path)
    if webAreas != now { webAreas = now }
  }

  // MARK: - Opening, and what’s locked

  func open(_ areas: Set<LockArea>) async throws {
    let areas = areas.intersection(state.shut)
    guard !areas.isEmpty else { return }
    try await asks("Open \(LockArea.names(areas))")
    withAnimation(.easeInOut(duration: UIAccessibility.isReduceMotionEnabled ? 0.12 : 0.25)) {
      state.opened(areas)
      Native.shared.opened()
    }
    opened = Opened(times: opened.times + 1, said: LockArea.isOpen(areas))
    tells()
    LockShield.shared.settle()
    // (nor will one that was told, and never said that it knew: whatever stuck it may be stuck still)
    if isOldPage || isLate, hasDropped { Web.shared.again() }
    hasDropped = false
  }

  func set(_ area: LockArea, on: Bool, account: String) async throws {
    guard Self.isOn else { throw BridgeCode.unknown }
    guard on != state.on.contains(area) || state.kept == .unreadable else { return }
    try await asks(on ? "Lock \(area.name)" : "Stop locking \(area.name)")
    try keep(LockSet(account: account, on: on ? state.on.union([area]) : state.on.subtracting([area]), again: state.again), opening: on ? [area] : [])
    guard on else { return }
    // (what was kept to open on, and the notices that are there, were said before it was)
    KeptPages.forgetAll()
    await AppNotices.shared.clear(areas: [area])
  }

  /// Later than it was is left open for longer, so that’s Face ID’s to say.
  func set(again: LockAgain, account: String) async throws {
    guard Self.isOn else { throw BridgeCode.unknown }
    guard again != state.again else { return }
    if again.isLater(than: state.again) { try await asks("Change when it locks again") }
    try keep(LockSet(account: account, on: state.on, again: again))
  }

  private func keep(_ set: LockSet, opening: Set<LockArea> = []) throws {
    guard let data = try? JSONEncoder().encode(set), vault.write(.lock, data) else { throw BridgeCode.failed }
    state.keep(.set(set), opening: opening)
    Native.shared.opened()
    tells()
    LockShield.shared.settle()
  }

  /// A new one is asked each time, as Apple says to. Five wrong faces need nothing from here: iOS goes on to the passcode by itself.
  private func asks(_ reason: String) async throws {
    guard !asking else { throw BridgeCode.stopped }
    let was = lefts
    asking = true
    wrong = nil
    defer { asking = false }
    switch await Self.face(reason) {
    case .yes: break
    case .stopped: throw BridgeCode.stopped
    case .failed:
      wrong = .failed
      throw BridgeCode.failed
    case .noPasscode:
      wrong = .noPasscode
      throw BridgeCode.off
    }
    // (they left meanwhile, so it may not be they who’ve come back)
    guard lefts == was else { throw BridgeCode.stopped }
  }

  enum Face: String { case yes, no, cancel, code }
  private enum Came { case yes, stopped, failed, noPasscode }
  private static func face(_ reason: String) async -> Came {
    #if DEBUG
      if let answer = await PretendLocks.face() {
        switch answer {
        case .yes: return .yes
        case .no: return .failed
        case .cancel: return .stopped
        case .code: return .noPasscode
        }
      }
    #endif
    let its = LAContext()
    var why: NSError?
    guard its.canEvaluatePolicy(.deviceOwnerAuthentication, error: &why) else { return came(of: why) }
    do {
      return try await its.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) ? .yes : .failed
    } catch { return came(of: error) }
  }
  private nonisolated static func came(of why: Error?) -> Came {
    switch (why as? LAError)?.code {
    case .passcodeNotSet: return .noPasscode
    case .userCancel, .appCancel, .systemCancel: return .stopped
    default: return .failed
    }
  }

  /// What this phone opens them with. (Which it has is only known once it’s been asked whether it can)
  private func looks() {
    let its = LAContext(), can = its.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
    let now: LockHow = PretendLocks.isOn ? .face : !can ? .code : its.biometryType == .touchID ? .touch : .face
    if how != now { how = now }
  }

  // MARK: - Leaving, and coming back

  /// iOS’s clock for this goes on while the phone sleeps, and isn’t put back by changing the time.
  func left() {
    lefts += 1
    leftAt = .now
    if wrong != nil { wrong = nil }
    if state.again == .now { shuts(after: 0) }
  }
  /// The first thing that’s done as the app comes back, before anything of it’s seen.
  func back() {
    guard Self.isOn else { return }
    if let leftAt { shuts(after: TimeInterval((ContinuousClock.now - leftAt).components.seconds)) }
    leftAt = nil
    looks()
    if state.kept == .unreadable { reread() }
    // (it may have been told as it was put to sleep, and never have heard)
    if !state.trusts { tells() }
  }
  private func shuts(after seconds: TimeInterval) {
    guard state.away(for: seconds) else { return }
    covers()
  }
  private func covers() {
    hasDropped = false
    Native.shared.shutAway()
    Screen.dropOthers()
    tells()
  }
  /// They’ve signed out or somebody else has signed in, or the keychain can be read now and couldn’t.
  func reread() {
    guard Self.isOn else { return }
    let was = state
    state.keep(LockKept.now(vault))
    guard state != was else { return }
    if state.strict != was.strict { covers() } else { tells() }
    LockShield.shared.settle()
  }

  private func tells() {
    // (made-up pages have no web page to say that it knows)
    if Gallery.paper != nil { state.heard(state.turn) }
    Web.shared.tell(.locks(said))
  }
}

/// For Touches/LockTouches.swift and the pictures: `-IFLocks money,chats` has those on, and shut; `-IFFace yes`, `no`, `cancel` or `code` (there’s no passcode) is what comes of asking, and
/// `-IFAgain now` is when they shut again. Nothing’s kept, and no face is asked for. A Debug build only.
enum PretendLocks {
  #if DEBUG
    static let isOn = UserDefaults.standard.string(forKey: "IFLocks") != nil
    static func vault() -> Vault? {
      // (a build that isn’t signed has no keychain to read, and what can’t be read is taken for locked: made-up pages have none to ask)
      guard let said = UserDefaults.standard.string(forKey: "IFLocks") else { return Pretend.isOn || UserDefaults.standard.string(forKey: "IFGallery") != nil ? MemoryVault() : nil }
      let its = MemoryVault(), on = Set(said.split(separator: ",").compactMap { LockArea(rawValue: String($0)) })
      let set = LockSet(account: Pretend.account, on: on, again: UserDefaults.standard.string(forKey: "IFAgain").flatMap(LockAgain.init(rawValue:)) ?? .minute)
      if let data = try? JSONEncoder().encode(set) { its.write(.lock, data) }
      return its
    }
    /// Nil: it’s really asked.
    static func face() async -> Locks.Face? {
      guard isOn else { return nil }
      try? await Task.sleep(nanoseconds: 300_000_000)
      return UserDefaults.standard.string(forKey: "IFFace").flatMap(Locks.Face.init(rawValue:)) ?? .yes
    }
  #else
    static let isOn = false
  #endif
}
