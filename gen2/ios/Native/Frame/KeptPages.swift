import UIKit

/// Keeps Today, and the other pages the web page gives, so that the app opens on them at once; and where they were, for when they’re soon back. It’s all in
/// one folder on this phone only, can’t be read while that’s locked, isn’t copied to iCloud or a computer, and goes when they sign out.
@MainActor enum KeptPages {
  /// Whether it keeps the pages it’s given besides Today, which is what the web page is told as `can.keeps`.
  nonisolated static let can = true

  /// Everything’s read and written here, one thing after another, but for what’s opened on.
  private nonisolated static let line = DispatchQueue(label: "ai.inflite.kept", qos: .utility)
  private nonisolated static let support = try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
  private nonisolated static var folder: URL? { support?.appendingPathComponent("Kept", isDirectory: true) }

  /// Whose pass is here: nobody else’s would be opened on. (A build that isn’t signed has nowhere to hold one)
  nonisolated static var account: String? {
    #if DEBUG
      if Pretend.isOn { return Pretend.account }
    #endif
    return Keychain().pass?.account
  }

  // MARK: - Keeping

  /// Today, `paper` as the page sent it (`native.paper` for `/`).
  static func keep(_ paper: JSONSent, for account: String) { keep(paper, in: KeptPage.today, till: nil, for: account) }

  /// Another page, as the web page wants it opened on (`native.keep`): `path` is its `at`, and it’s only good until `till`. Which pages there are is the web
  /// page’s to say.
  static func keep(_ paper: JSONSent, at path: String, till: Date, for account: String) {
    // (Today goes by a rule of its own, and says itself)
    guard path != "/", let name = KeptPage.file(path), KeptPage.takes(till, now: Date()) else { return }
    keep(paper, in: name, till: till, for: account)
  }

  private static func keep(_ paper: JSONSent, in name: String, till: Date?, for account: String) {
    line.async {
      guard Self.account == account, let json = paper.body as? [String: Any], JSONSerialization.isValidJSONObject(json), let data = try? JSONSerialization.data(withJSONObject: json) else { return }
      write(KeptPage(account: account, at: Date(), paper: data, till: till), name)
      for old in oldest(names()) { remove(old) }
    }
  }

  /// Where they are, as the app’s put away. Nothing’s kept while a ride’s on, or one that’s over hasn’t gone to InFlite: that’s what they’d come back for, and
  /// Today has it. Until the page has spoken there’s nothing to say of where they are, and a page that never let it is one not to open on again.
  static func keepPlace(now: Date = Date()) {
    let native = Native.shared
    guard Gallery.paper == nil, native.isOn, native.hasSpoken, native.wayIn == nil, let account, account == native.whose else { return }
    let place = KeptPlace(account: account, at: now, paths: native.way)
    line.async { if let place, RideShelf().all().isEmpty { write(place, KeptPlace.file) } else { remove(KeptPlace.file) } }
  }

  // MARK: - Letting go

  /// One that’s stale or can’t be read, and none of the others.
  static func drop(_ path: String) { if let name = KeptPage.file(path) { line.async { remove(name) } } }
  /// All of them: they’ve signed out.
  static func forgetAll() {
    line.async {
      if let folder { try? FileManager.default.removeItem(at: folder) }
      if let older { try? FileManager.default.removeItem(at: older) }
    }
  }
  /// The page has said who’s here. What’s kept is theirs, or goes; with nobody, all of it does. (It’s said at every opening that had no Today to open on, so
  /// what’s theirs has to stay)
  static func match(_ account: String?) {
    guard let account else { return forgetAll() }
    line.async { for name in names() where read(name, as: Whose.self)?.account != account { remove(name) } }
  }
  private struct Whose: Decodable { var account: String }

  // MARK: - Opening

  /// As the app opens, before anything’s drawn, and again as it comes to the front: iOS may have started it by itself with the phone locked, when none of
  /// this can be read. Today’s read at once, and so is where they were; the rest a moment later, out of the way.
  static func open(now: Date = Date()) {
    let native = Native.shared
    guard Gallery.paper == nil, UIApplication.shared.isProtectedDataAvailable, native.isOn, !native.hasSpoken, native.whose == nil, let account else { return }
    #if DEBUG
      if Pretend.isNew, let folder { try? FileManager.default.removeItem(at: folder) }
    #endif
    bringOlder()
    for name in names() where name != KeptPage.today && name != KeptPlace.file { readLater(name, for: account) }
    if let kept = read(KeptPage.today, as: KeptPage.self) {
      if kept.isGood(for: account, now: now), let paper = try? JSONDecoder().decode(Paper.self, from: kept.paper), paper.at == "/" { native.open(on: paper, whose: account, said: kept.at) } else { drop("/") }
    }
    openPlace(for: account, now: now)
  }

  /// Today as it was kept, for something that’s just been locked: it was only ever kept with all of that shut. Read there and then, as what’s on the screen is covered until there’s something else to show.
  static func clean(now: Date = Date()) -> Paper? {
    guard Gallery.paper == nil, UIApplication.shared.isProtectedDataAvailable, Native.shared.isOn, let account, let kept = read(KeptPage.today, as: KeptPage.self), kept.isGood(for: account, now: now) else { return nil }
    return (try? JSONDecoder().decode(Paper.self, from: kept.paper)).flatMap { $0.at == "/" ? $0 : nil }
  }

  private static func readLater(_ name: String, for account: String) {
    line.async {
      guard let kept = read(name, as: KeptPage.self), kept.isGood(for: account, now: Date()), let till = kept.till, let paper = try? JSONDecoder().decode(Paper.self, from: kept.paper), KeptPage.file(paper.at) == name else { return remove(name) }
      Task { @MainActor in Native.shared.open(also: paper, till: till, whose: account) }
    }
  }

  /// Taken once: if that page is what stops the app, the next opening is on Today. A link says where to go itself, whenever it comes.
  private static func openPlace(for account: String, now: Date) {
    guard Web.shared.canStart, let place = read(KeptPlace.file, as: KeptPlace.self) else { return }
    line.async { remove(KeptPlace.file) }
    guard place.isGood(for: account, now: now), let path = place.paths.last, RideShelf().all().isEmpty else { return }
    Native.shared.open(at: place)
    Web.shared.start(at: path)
  }

  // MARK: - The files

  private nonisolated static func names() -> [String] { (folder.flatMap { try? FileManager.default.contentsOfDirectory(atPath: $0.path) } ?? []).filter { $0.hasSuffix(".json") } }
  private nonisolated static func read<Kept: Decodable>(_ name: String, as kind: Kept.Type) -> Kept? {
    guard let folder, let data = try? Data(contentsOf: folder.appendingPathComponent(name)) else { return nil }
    return try? JSONDecoder().decode(kind, from: data)
  }
  private nonisolated static func remove(_ name: String) { if let folder { try? FileManager.default.removeItem(at: folder.appendingPathComponent(name)) } }
  private nonisolated static func write(_ kept: some Encodable, _ name: String) {
    guard var folder, let all = try? JSONEncoder().encode(kept) else { return }
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
    var only = URLResourceValues()
    only.isExcludedFromBackup = true
    try? folder.setResourceValues(only)
    try? all.write(to: folder.appendingPathComponent(name), options: [.atomic, .completeFileProtection])
  }
  /// Those there are too many of, the longest unwritten first. Never Today, nor where they were.
  private nonisolated static func oldest(_ names: [String]) -> [String] {
    let all = names.filter { $0 != KeptPage.today && $0 != KeptPlace.file }
    guard all.count > KeptPage.most else { return [] }
    let at = all.map { ($0, read($0, as: KeptPage.self)?.at ?? .distantPast) }
    return at.sorted { $0.1 < $1.1 }.prefix(all.count - KeptPage.most).map(\.0)
  }

  /// Where Today was before it had others beside it.
  private nonisolated static var older: URL? { support?.appendingPathComponent("today.json") }
  private static func bringOlder() {
    guard let older, FileManager.default.fileExists(atPath: older.path) else { return }
    if let data = try? Data(contentsOf: older), let kept = try? JSONDecoder().decode(KeptPage.self, from: data) { write(kept, KeptPage.today) }
    try? FileManager.default.removeItem(at: older)
  }
}

/// Something the page sent, on its way to be read away from the screen’s own thread. Nothing changes it.
struct JSONSent: @unchecked Sendable { let body: Any }
