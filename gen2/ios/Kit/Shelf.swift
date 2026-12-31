import Foundation

/// An answer that’s kept, when it came, and whose it is.
struct Kept<Value: Codable>: Codable {
  let value: Value
  let at: Date
  let account: String
}

/// Small files the app and its extensions share. They can be read once the phone has been unlocked since it started.
struct Shelf {
  /// Nil when there’s no App Group, as in an unsigned build. Then nothing is kept, and nothing breaks.
  let folder: URL?

  init(folder: URL? = nil) { self.folder = folder ?? Shelf.shared }

  private static let shared: URL? = {
    guard !Settings.group.isEmpty else { return nil }
    return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Settings.group)?.appendingPathComponent("InFlite", isDirectory: true)
  }()

  private func place(_ name: String) -> URL? { folder?.appendingPathComponent("\(name).json") }

  func read<V: Codable>(_ name: String, as: V.Type) -> Kept<V>? {
    guard let at = place(name), let data = try? Data(contentsOf: at) else { return nil }
    return try? JSONDecoder.inflite.decode(Kept<V>.self, from: data)
  }

  /// Kept only if that account’s pass is still held: an answer that was on its way when someone signed out isn’t.
  func keep<V: Codable>(_ value: V, as name: String, account: String, vault: Vault) { keep(value, as: name, account: account) { vault.pass?.account } }

  /// The same for what needs no pass, for as long as `whose` says it’s them.
  func keep<V: Codable>(_ value: V, as name: String, account: String, whose: () -> String?) {
    guard whose() == account, let folder, let at = place(name) else { return }
    guard let data = try? JSONEncoder.inflite.encode(Kept(value: value, at: Date(), account: account)) else { return }
    ready(folder)
    try? data.write(to: at, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    if whose() != account { try? FileManager.default.removeItem(at: at) }
  }

  /// Made if it isn’t there, and left out of backups each time, as clearing takes the whole folder: InFlite has the true copy of all of it.
  private func ready(_ folder: URL) {
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    var its = folder, values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? its.setResourceValues(values)
  }

  func drop(_ name: String) { place(name).map { try? FileManager.default.removeItem(at: $0) } }

  /// Something of theirs has been changed on this iPhone, so the widgets ask again rather than show what’s kept.
  func stir(_ now: Date = Date()) {
    guard let folder else { return }
    ready(folder)
    try? Data(now.inflite.utf8).write(to: folder.appendingPathComponent("stirred"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
  }
  var stirred: Date? {
    folder.flatMap { try? Data(contentsOf: $0.appendingPathComponent("stirred")) }.flatMap { Date(inflite: String(decoding: $0, as: UTF8.self)) }
  }

  /// Everything, and anything shared that was waiting.
  func clear() {
    guard let folder else { return }
    try? FileManager.default.removeItem(at: folder)
  }
}
