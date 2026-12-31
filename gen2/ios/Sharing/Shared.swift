// Something shared into InFlite, kept on the phone until it's safely in. Each is a folder of its own in the App Group,
// shares/<id>/, holding shared.json and its files. Everything it's called on the way in follows from that id, so trying
// again never makes two. Nothing here locks a file: iOS ends an app that's suspended while it holds a lock there.
import Foundation

/// A file that came with it. `stored` is our own name for it, never the other app's.
struct SharedFile: Codable, Equatable {
  let name: String
  let mime: String
  let size: Int
  let stored: String
  /// How far it's got, so that trying again carries on.
  var round = 0
  var upload: String?
  var part: Int?
  var parts: Int?
  var etags: [String] = []
  /// what it became
  var item: String?

  /// From the beginning, under new keys: what was sent before isn't there any more.
  mutating func startAgain() {
    round += 1
    upload = nil
    part = nil
    parts = nil
    etags = []
  }
}

struct SharedThing: Codable, Equatable, Identifiable {
  /// `fitness`: for the page to take, as only it knows a ride that’s here already.
  enum Place: String, Codable { case library, task, fitness }

  let id: UUID
  let account: String
  let at: Date
  let place: Place
  let title: String
  let text: String?
  let link: String?
  /// a task's day, YYYY-MM-DD
  let due: String?
  var files: [SharedFile]
  /// Its words are safely with the page.
  var sealed = false
  /// InFlite wouldn’t take it, and why. It’s kept, as making room can put that right, and they say whether it’s tried again or goes.
  var refused: String?

  /// Words and links for Library are sealed, and only the page can do that.
  var toSeal: Bool { place == .library && !sealed && (text != nil || link != nil) }
  /// What native code can send by itself.
  var toSend: Bool { place == .task || place == .library && files.contains { $0.item == nil } }
  var size: Int { files.reduce(0) { $0 + $1.size } }

  private var name: String { id.uuidString.lowercased() }
  /// The id of the task it becomes.
  var item: String { "itm_" + name.replacingOccurrences(of: "-", with: "") }
  func key(_ part: String) -> String { "\(name):\(part)" }
  /// "<id>:f0:p1". A file started again has keys of its own.
  func key(file index: Int, _ part: String) -> String {
    let round = files[index].round
    return key("f\(index)\(round == 0 ? "" : "r\(round)"):\(part)")
  }
}

/// Words or a link, for the page to seal and keep.
struct ToSeal: Codable, Equatable {
  let id: UUID
  let at: Date
  let title: String
  let text: String?
  let link: String?
}

enum Sharing {
  /// How many things at once, and how much the share sheet sends itself. Anything bigger waits for the app.
  static let most = 10
  static let atOnce = 20 * 1024 * 1024
  /// The longest a task's notes can be, and the most words a sealed note is sure to hold.
  static let longestNotes = 20_000
  static let longestText = 200_000

  private static let record = "shared.json"

  // MARK: What the app asks

  /// Everything that’s on its way in: not what InFlite wouldn’t take, unless some of it is still for the page.
  static func waiting(shelf: Shelf = Shelf()) -> Int { things(shelf: shelf).filter { $0.refused == nil || $0.toSeal }.count }
  static func refused(shelf: Shelf = Shelf()) -> Int { things(shelf: shelf).filter { $0.refused != nil }.count }

  static func toSeal(shelf: Shelf = Shelf()) -> [ToSeal] {
    things(shelf: shelf).filter(\.toSeal).prefix(20).map { ToSeal(id: $0.id, at: $0.at, title: $0.title, text: $0.text == $0.title ? nil : $0.text, link: $0.link) }
  }

  /// The page has these. A thing goes once nothing else of it is waiting.
  static func sealed(_ ids: [UUID], shelf: Shelf = Shelf()) {
    for id in ids {
      guard let thing = change(id, shelf: shelf, { $0.sealed = true }) else { continue }
      if !thing.toSend { remove(id, shelf: shelf) }
    }
  }

  // MARK: Where it's kept

  static func folder(shelf: Shelf) -> URL? { shelf.folder?.appendingPathComponent("shares", isDirectory: true) }
  static func folder(of id: UUID, shelf: Shelf) -> URL? { folder(shelf: shelf)?.appendingPathComponent(id.uuidString.lowercased(), isDirectory: true) }

  /// Oldest first.
  static func things(shelf: Shelf) -> [SharedThing] {
    guard let folder = Sharing.folder(shelf: shelf), let all = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil, options: .skipsHiddenFiles) else { return [] }
    return all.compactMap { UUID(uuidString: $0.lastPathComponent) }.compactMap { thing($0, shelf: shelf) }.sorted { $0.at < $1.at }
  }

  static func thing(_ id: UUID, shelf: Shelf) -> SharedThing? {
    guard let file = folder(of: id, shelf: shelf)?.appendingPathComponent(record), let bytes = try? Data(contentsOf: file) else { return nil }
    return try? JSONDecoder().decode(SharedThing.self, from: bytes)
  }

  /// Changes what's kept, as it is now and not as it was when someone last looked. Nil when it's gone, as after signing out.
  @discardableResult static func change(_ id: UUID, shelf: Shelf, _ make: (inout SharedThing) -> Void) -> SharedThing? {
    guard var thing = Sharing.thing(id, shelf: shelf), let folder = Sharing.folder(of: id, shelf: shelf) else { return nil }
    make(&thing)
    return write(thing, in: folder) ? thing : nil
  }

  static func remove(_ id: UUID, shelf: Shelf) {
    if let folder = Sharing.folder(of: id, shelf: shelf) { try? FileManager.default.removeItem(at: folder) }
  }

  private static func write(_ thing: SharedThing, in folder: URL) -> Bool {
    guard let bytes = try? JSONEncoder().encode(thing) else { return false }
    do { try bytes.write(to: folder.appendingPathComponent(record), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication]); return true } catch { return false }
  }

  // MARK: Something new

  /// A hidden folder to put files in while someone decides. It isn't kept until `keep`.
  static func draft(shelf: Shelf) -> URL? {
    guard var folder = Sharing.folder(shelf: shelf) else { return nil }
    tidy(shelf: shelf)
    let draft = folder.appendingPathComponent(".draft-\(UUID().uuidString)", isDirectory: true)
    do {
      try FileManager.default.createDirectory(at: draft, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
      // (it's on its way somewhere else, so a backup has no use for it)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? folder.setResourceValues(values)
      return draft
    } catch { return nil }
  }

  /// All of it at once, so half a thing is never found.
  static func keep(_ thing: SharedThing, from draft: URL, shelf: Shelf) -> Bool {
    guard let folder = Sharing.folder(of: thing.id, shelf: shelf), write(thing, in: draft) else { return false }
    do { try FileManager.default.moveItem(at: draft, to: folder); return true } catch { return false }
  }

  /// Drafts left by a share sheet that was closed on the way.
  static func tidy(shelf: Shelf, now: Date = Date()) {
    guard let folder = Sharing.folder(shelf: shelf), let all = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.creationDateKey], options: []) else { return }
    for one in all where one.lastPathComponent.hasPrefix(".draft-") {
      let made = (try? one.resourceValues(forKeys: [.creationDateKey]))?.creationDate ?? .distantPast
      if now.timeIntervalSince(made) > 86400 { try? FileManager.default.removeItem(at: one) }
    }
  }

  // MARK: Words

  /// The first `most` characters as the service counts them, never half of one.
  static func clipped(_ text: String, _ most: Int) -> String {
    guard text.utf16.count > most else { return text }
    var out = "", count = 0
    for character in text {
      count += character.utf16.count
      if count > most { break }
      out.append(character)
    }
    return out
  }

  /// "2026-12-21", where the phone is.
  static func day(_ date: Date, zone: TimeZone = .current) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = zone
    let parts = calendar.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }

  /// A name for a file, with the ending it came with.
  static func fileName(_ title: String, was: String) -> String {
    let ending = (was as NSString).pathExtension, name = clipped(title, 200)
    return ending.isEmpty || name.lowercased().hasSuffix("." + ending.lowercased()) ? name : "\(name).\(ending)"
  }

  /// A web address and nothing else.
  static func web(_ url: URL?) -> String? {
    guard let url, let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http", url.host != nil, url.absoluteString.utf16.count <= 4000 else { return nil }
    return url.absoluteString
  }
}
