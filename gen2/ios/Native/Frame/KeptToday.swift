import Foundation

/// Keeps Today, so that the app opens on it at once. It’s on this phone only, can’t be read while that’s locked, isn’t copied to iCloud or a
/// computer, and goes when they sign out.
@MainActor enum KeptToday {
  private nonisolated static let line = DispatchQueue(label: "ai.inflite.kept", qos: .utility)
  private nonisolated static var file: URL? {
    try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("today.json")
  }

  /// `paper` as the page sent it. Only for whoever’s pass is here: nobody else’s would be opened on.
  static func keep(_ paper: JSONSent, for account: String) {
    line.async {
      guard Keychain().pass?.account == account, var file, let json = paper.body as? [String: Any], JSONSerialization.isValidJSONObject(json), let data = try? JSONSerialization.data(withJSONObject: json),
        let all = try? JSONEncoder().encode(KeptPage(account: account, at: Date(), paper: data))
      else { return }
      guard (try? all.write(to: file, options: [.atomic, .completeFileProtection])) != nil else { return }
      var only = URLResourceValues()
      only.isExcludedFromBackup = true
      try? file.setResourceValues(only)
    }
  }
  static func forget() { line.async { if let file { try? FileManager.default.removeItem(at: file) } } }

  /// As the app opens, before anything’s drawn, and again as it comes to the front: iOS may have started it by itself with the phone locked, when this can’t be read.
  static func open() {
    guard Gallery.paper == nil, !Native.shared.hasSpoken, Native.shared.whose == nil, let file, let account = Keychain().pass?.account, let data = try? Data(contentsOf: file), let kept = try? JSONDecoder().decode(KeptPage.self, from: data) else { return }
    guard kept.isGood(for: account, now: Date()), let paper = try? JSONDecoder().decode(Paper.self, from: kept.paper), paper.at == "/" else { return forget() }
    Native.shared.open(on: paper, whose: account, said: kept.at)
  }
}

/// Something the page sent, on its way to be read away from the screen’s own thread. Nothing changes it.
struct JSONSent: @unchecked Sendable { let body: Any }
