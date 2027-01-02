import Observation
import SwiftUI
import UIKit

/// What’s too big for a paper, as the page hands it over by its key: pictures at the size they’re looked at, films from a chat, and letters. None of it’s ever kept: pictures and letters are only in memory, a film’s a file only this app can read
/// while the phone’s open, and all of it goes with whoever it was for. Anything let go of for room is asked for again.
@MainActor @Observable final class Wholes {
  static let shared = Wholes()

  /// One of them, watched by itself.
  @MainActor @Observable final class One {
    fileprivate(set) var image: UIImage?
    fileprivate(set) var letter: String?
    fileprivate(set) var film: URL?
    fileprivate(set) var isLost = false
    /// How tall a letter was when it was last seen: come back to, it has that much room from the first.
    @ObservationIgnored var tall: Double?
    @ObservationIgnored private var kept: (size: Double, wide: Double, room: Double)?
    /// The room to keep for a letter till it’s in its frame.
    func room(size: Double, wide: Double) -> Double {
      if let tall { return tall }
      guard let letter else { return LetterRules.usual }
      if let kept, kept.size == size, kept.wide == wide { return kept.room }
      let room = LetterRules.room(letter, size: size, wide: wide)
      kept = (size, wide, room)
      return room
    }
    @ObservationIgnored fileprivate var pieces: BigPieces?
    @ObservationIgnored fileprivate var data = Data()
    @ObservationIgnored fileprivate var file: FileHandle?
    @ObservationIgnored fileprivate var path: URL?
    @ObservationIgnored fileprivate var wanted = 0
    fileprivate var isHere: Bool { image != nil || letter != nil || film != nil }
  }
  @ObservationIgnored private var all: [String: One] = [:]
  /// They were here, and were let go of.
  @ObservationIgnored private var gone: Set<String> = []
  @ObservationIgnored private var wants = 0
  /// The one that’s in front of them, which never goes for room.
  @ObservationIgnored private var at: String?
  /// A few pictures are as much as anyone’s looking at.
  private static let pictures = 5
  private static let folder = FileManager.default.temporaryDirectory.appendingPathComponent("wholes", isDirectory: true)

  private init() {
    // (any that were left as iOS ended the app)
    try? FileManager.default.removeItem(at: Self.folder)
    NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { _ in MainActor.assumeIsolated { Wholes.shared.trim(1) } }
  }

  func one(_ key: String) -> One {
    if let its = all[key] { return its }
    let its = One()
    all[key] = its
    return its
  }
  /// It’s being looked at, so it’s the last to go; or it’s beside what is (`isOn` false). True if it was let go of, and is to be asked for now.
  func look(_ key: String, isOn: Bool = true) -> Bool {
    wants += 1
    one(key).wanted = wants
    guard isOn else { return false }
    at = key
    return gone.remove(key) != nil
  }

  func take(_ key: String, _ sort: BigPieces.Sort, at: Int, whole: Int, _ bytes: Data) {
    let its = one(key)
    if its.isHere { return }
    if at == 0 {
      its.pieces = BigPieces(sort)
      its.data = Data()
      if its.isLost { its.isLost = false }
    }
    guard var pieces = its.pieces, pieces.sort == sort else { return lose(its) }
    let next = pieces.take(at: at, whole: whole, count: bytes.count)
    its.pieces = pieces
    guard next != .lost else { return lose(its) }
    if sort == .film { film(its, bytes, next: next, first: at == 0) } else {
      its.data.append(bytes)
      if next == .all { made(its, key, sort) }
    }
  }
  private func lose(_ its: One) {
    its.data = Data()
    its.pieces = nil
    try? its.file?.close()
    its.file = nil
    its.isLost = true
  }
  private func made(_ its: One, _ key: String, _ sort: BigPieces.Sort) {
    let data = its.data
    its.data = Data()
    if sort == .letter {
      guard let text = String(data: data, encoding: .utf8) else { return lose(its) }
      its.letter = text
      return
    }
    Task { @MainActor in
      let image = await Self.opened(data)
      guard all[key] === its else { return }
      guard let image else { return lose(its) }
      its.image = image
      if its.wanted == 0 {
        wants += 1
        its.wanted = wants
      }
      trim(Self.pictures)
    }
  }
  private nonisolated static func opened(_ data: Data) async -> UIImage? {
    guard let image = UIImage(data: data) else { return nil }
    return await image.byPreparingForDisplay() ?? image
  }
  private func film(_ its: One, _ bytes: Data, next: BigPieces.Next, first: Bool) {
    do {
      if first {
        try FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
        let file = Self.folder.appendingPathComponent(UUID().uuidString).appendingPathExtension("mp4")
        guard FileManager.default.createFile(atPath: file.path, contents: nil, attributes: [.protectionKey: FileProtectionType.complete]) else { return lose(its) }
        its.file = try FileHandle(forWritingTo: file)
        its.path = file
      }
      guard let to = its.file else { return lose(its) }
      try to.write(contentsOf: bytes)
      guard next == .all else { return }
      try to.close()
      its.file = nil
      its.film = its.path
    } catch { lose(its) }
  }

  /// The ones looked at longest ago go first, and letters stay: what’s being read is never taken from under them.
  private func trim(_ most: Int) {
    drop(WholeSums.spare(all.filter { $0.value.image != nil }.mapValues(\.wanted), at: at, most: most))
  }
  /// They’ve been shut. What was to be seen once can’t be had again: there’s nothing on the page to ask for it.
  func drop(_ keys: [String]) {
    for key in keys {
      guard let its = all.removeValue(forKey: key) else { continue }
      clear(its)
      gone.insert(key)
    }
  }
  private func clear(_ its: One) {
    try? its.file?.close()
    its.file = nil
    if let path = its.path { try? FileManager.default.removeItem(at: path) }
    its.path = nil
    its.data = Data()
    if its.image != nil { its.image = nil }
    if its.letter != nil { its.letter = nil }
    if its.film != nil { its.film = nil }
  }
  /// Somebody else, nobody, or what’s locked has been shut: nothing of it stays.
  func forget() {
    for its in all.values { clear(its) }
    all = [:]
    gone = []
    at = nil
    try? FileManager.default.removeItem(at: Self.folder)
  }
}
