import Foundation

/// How warm the phone is and whether it’s saving power, for Astra to ease off by, and only while Astra’s what they’re looking at.
///
/// It’s said as either changes and every minute besides. The page has nobody listening until its engine’s on its way, and what’s said before that is lost,
/// so it’s said once more soon after each page of Astra’s comes. The page needn’t ask, and an older one lets it go by.
@MainActor final class AstraHeat {
  static let shared = AstraHeat()

  private var path: String?
  private var saying: Task<Void, Never>?

  private init() {
    // (iOS says nothing of it changing until it’s been asked for once)
    _ = ProcessInfo.processInfo.thermalState
    for name in [ProcessInfo.thermalStateDidChangeNotification, Notification.Name.NSProcessInfoPowerStateDidChange] {
      NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { _ in MainActor.assumeIsolated { AstraHeat.shared.say() } }
    }
  }

  /// Where the page is, each time that changes. Nil when there’s no page.
  func at(_ path: String?) {
    let its = path.flatMap { $0 == "/astra" || $0.hasPrefix("/astra/") ? $0 : nil }
    guard its != self.path else { return }
    self.path = its
    saying?.cancel()
    saying = nil
    guard its != nil else { return }
    saying = Task { @MainActor [weak self] in
      var wait: UInt64 = 10
      while !Task.isCancelled {
        self?.say()
        try? await Task.sleep(nanoseconds: wait * 1_000_000_000)
        wait = 60
      }
    }
  }

  private func say() {
    guard path != nil else { return }
    let its = ProcessInfo.processInfo
    Web.shared.tell(.heat(level: Self.level(its.thermalState), low: its.isLowPowerModeEnabled))
  }
  private static func level(_ state: ProcessInfo.ThermalState) -> Int {
    switch state {
    case .nominal: return 0
    case .fair: return 1
    case .serious: return 2
    case .critical: return 3
    @unknown default: return 0
    }
  }
}
