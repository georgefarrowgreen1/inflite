// A ride as it’s kept on the phone while it’s recorded, and until the page has all of it: Rides/<id>.rows is what the
// sensors said, a reading after another and never changed, and Rides/<id>.json is what was asked for and what happened when.
// No location and no Bluetooth here, so it’s all tested without a phone. The page keeps the same rows (app/src/parts/ride/db.ts).
import CryptoKit
import Foundation

/// One reading as the sensors said it, before anything’s worked out: eleven little-endian 64-bit numbers, in this order,
/// with NaN for what wasn’t there.
struct RideReading: Equatable {
  /// since 1970, in milliseconds, by the ride’s own steady clock
  var ms: Double
  var lat, lon, acc, ele, eleAcc, spd, head, hr, pwr, cad: Double?

  static let size = 88
  private static let rest: [WritableKeyPath<RideReading, Double?>] = [\.lat, \.lon, \.acc, \.ele, \.eleAcc, \.spd, \.head, \.hr, \.pwr, \.cad]

  init(ms: Double) { self.ms = ms }

  init(_ bytes: Data) {
    func number(_ at: Int) -> Double {
      let start = bytes.startIndex + at * 8
      return Double(bitPattern: bytes[start..<start + 8].reversed().reduce(UInt64(0)) { $0 << 8 | UInt64($1) })
    }
    ms = number(0)
    for (i, part) in Self.rest.enumerated() {
      let value = number(i + 1)
      if !value.isNaN { self[keyPath: part] = value }
    }
  }

  var bytes: Data {
    var out = Data(capacity: Self.size)
    for value in [ms] + Self.rest.map({ self[keyPath: $0] ?? .nan }) { withUnsafeBytes(of: value.bitPattern.littleEndian) { out.append(contentsOf: $0) } }
    return out
  }

  /// (one cut short, by a phone that went off while it was being written, is left out)
  static func all(in bytes: Data) -> [RideReading] {
    stride(from: bytes.startIndex, through: bytes.endIndex - size, by: size).map { RideReading(bytes[$0..<$0 + size]) }
  }

  /// Whether there’s anything in it but the time.
  var isEmpty: Bool { Self.rest.allSatisfy { self[keyPath: $0] == nil } }
}

/// Something that happened at a moment.
struct RideMark: Codable, Equatable {
  /// `gap`: it couldn’t record. `low`: the battery was.
  enum What: String, Codable { case start, pause, resume, lap, gap, low, end }
  let at: Double
  let what: What
  enum CodingKeys: String, CodingKey { case at, what = "is" }

  var words: [String: Any] { ["at": at, "is": what.rawValue] }
}

/// One part of a workout. `watts`: from and to.
struct RideStep: Codable, Equatable {
  let name: String
  let seconds: Double
  let watts: [Double]?
  let cue: String?
  /// indoors: easy, rest, mid or hard, and how high it’s drawn, 0 to 1
  var tone: String? = nil
  var high: Double? = nil
}

/// It’s indoors: no place is asked for or kept, and a trainer’s held to the session. `easier`: never to more than it asks.
struct InsideStart: Codable, Equatable { let easier: Bool }

/// What the page asks for when a ride begins.
struct RideStart: Codable, Equatable {
  let id: String
  let account: String
  let sport: String
  let steps: [RideStep]
  /// a route to follow, encoded
  let line: String?
  /// a lap by itself each so many metres
  let lap: Double?
  let words: [String: String]
  var inside: InsideStart? = nil
}

struct RideRecord: Codable, Equatable {
  enum State: String { case on, paused, finished }
  var version = 1
  let ride: RideStart
  var marks: [RideMark]
  /// indoors: how much of what the session asks they’ve made it, by − and +. Kept, so that one begun again isn’t harder than they’d left it
  var percent: Double? = nil

  var state: State {
    switch marks.last(where: { [.start, .pause, .resume, .end].contains($0.what) })?.what {
    case .end: return .finished
    case .pause: return .paused
    default: return .on
    }
  }
  /// When the phone stopped the app in the middle of it, if that’s why it’s paused.
  var cut: Double? {
    guard let i = marks.lastIndex(where: { $0.what == .pause }), state == .paused, i > 0, marks[i - 1] == RideMark(at: marks[i].at, what: .gap) else { return nil }
    return marks[i].at
  }
}

/// Every ride on this phone that the page hasn’t taken yet.
struct RideShelf {
  let folder: URL

  /// In the app’s own folder, which nothing else on the phone can open and iOS never clears.
  init(folder: URL? = nil) {
    self.folder = folder ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Rides", isDirectory: true)
  }

  func record(_ id: String) -> URL { folder.appendingPathComponent("\(id).json") }
  func rows(_ id: String) -> URL { folder.appendingPathComponent("\(id).rows") }

  /// Oldest first.
  func all() -> [RideRecord] {
    let names = (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []
    return names.filter { $0.hasSuffix(".json") }.compactMap { read(String($0.dropLast(5))) }.sorted { ($0.marks.first?.at ?? 0) < ($1.marks.first?.at ?? 0) }
  }

  func read(_ id: String) -> RideRecord? {
    guard let data = try? Data(contentsOf: record(id)), let found = try? JSONDecoder().decode(RideRecord.self, from: data), found.ride.id == id else { return nil }
    return found
  }

  func begin() throws {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
    // (it’s where someone has been, and on its way to InFlite, so a backup has no use for it)
    var folder = folder, values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? folder.setResourceValues(values)
  }

  /// What was asked goes last, so that readings with nobody’s name on them are never left.
  func remove(_ id: String) {
    try? FileManager.default.removeItem(at: rows(id))
    try? FileManager.default.removeItem(at: record(id))
  }
}

/// One ride’s two files. Whatever can’t be written is held here and tried again with the next, and nothing already
/// written is written over.
final class RideBook {
  /// As much as goes to the page at once: under 1 MB once it’s text.
  static let most = 8000
  /// Readings that may be on their way to the disk and not on it.
  static let loose = 5

  let shelf: RideShelf
  private(set) var record: RideRecord
  /// readings that are in the file, and those that couldn’t be put there
  private(set) var kept = 0
  private(set) var held: [Data] = []
  private var file: FileHandle?
  private var sinceSure = 0
  private var owesRecord = false
  var count: Int { kept + held.count }

  /// A new one, on the disk before this returns.
  init(new ride: RideStart, at: Double, shelf: RideShelf) throws {
    self.shelf = shelf
    record = RideRecord(ride: ride, marks: [RideMark(at: at, what: .start)])
    try shelf.begin()
    // (somewhere to put its readings first: one that was found with nowhere could never keep any)
    do {
      guard FileManager.default.createFile(atPath: shelf.rows(ride.id).path, contents: nil, attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]), open() else { throw CocoaError(.fileWriteUnknown) }
      try save()
    } catch {
      shelf.remove(ride.id)
      throw error
    }
  }

  /// One that’s there already.
  init(_ record: RideRecord, shelf: RideShelf) {
    self.shelf = shelf
    self.record = record
    // (half a reading at the end is left out, and the next is written over it)
    kept = ((try? FileManager.default.attributesOfItem(atPath: shelf.rows(record.ride.id).path))?[.size] as? Int ?? 0) / RideReading.size
  }

  deinit { try? file?.close() }

  private func open() -> Bool {
    if file == nil { file = try? FileHandle(forUpdating: shelf.rows(record.ride.id)) }
    return file != nil
  }

  /// `sure`: on the disk by the time this returns, and not only on its way there.
  func add(_ reading: RideReading, sure: Bool = false) {
    held.append(reading.bytes)
    flush(sure: sure)
  }

  func flush(sure: Bool = false) {
    if owesRecord { try? save() }
    if !held.isEmpty {
      guard open(), let file else { return }
      do {
        // (from the last whole reading, so that half of one that wouldn’t fit is written over)
        try file.seek(toOffset: UInt64(kept * RideReading.size))
        try file.write(contentsOf: held.reduce(into: Data()) { $0.append($1) })
        kept += held.count
        sinceSure += held.count
        held = []
      } catch {
        try? file.close()
        self.file = nil
        return
      }
    }
    guard sinceSure >= (sure ? 1 : Self.loose), let file else { return }
    try? file.synchronize()
    sinceSure = 0
  }

  func mark(_ what: RideMark.What, at: Double) {
    record.marks.append(RideMark(at: at, what: what))
    flush(sure: true)
    do { try save() } catch { owesRecord = true }
  }

  /// How much of the session they’re riding it at now.
  func turn(_ percent: Double) {
    record.percent = percent
    do { try save() } catch { owesRecord = true }
  }

  private func save() throws {
    try JSONEncoder().encode(record).write(to: shelf.record(record.ride.id), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    owesRecord = false
  }

  /// Its readings from the `from`th, at most so many, whether they’ve been written or not.
  func bytes(from: Int, most: Int = .max) throws -> Data {
    guard from < count, most > 0 else { return Data() }
    var out = Data()
    let end = from + min(most, count - from)
    if from < kept {
      let reading = try FileHandle(forReadingFrom: shelf.rows(record.ride.id)), want = (min(end, kept) - from) * RideReading.size
      defer { try? reading.close() }
      try reading.seek(toOffset: UInt64(from * RideReading.size))
      guard let found = try reading.read(upToCount: want), found.count == want else { throw CocoaError(.fileReadCorruptFile) }
      out = found
    }
    if end > kept { held[(max(from, kept) - kept)..<(end - kept)].forEach { out.append($0) } }
    return out
  }

  func readings() -> [RideReading] { (try? bytes(from: 0)).map(RideReading.all) ?? [] }

  /// For the page, a piece at a time. The last has what happened when, and once it’s finished what every byte comes to, so
  /// that the page can be sure it has all of it before it says the phone may let go.
  func piece(from: Int) throws -> [String: Any] {
    let bytes = try bytes(from: from, most: Self.most), next = min(count, max(from, 0)) + bytes.count / RideReading.size, whole = next >= count
    var out: [String: Any] = ["rows": bytes.base64EncodedString(), "next": next, "whole": whole]
    if whole {
      out["marks"] = record.marks.map(\.words)
      if record.state == .finished { out["sha256"] = SHA256.hash(data: try self.bytes(from: 0)).map { String(format: "%02x", $0) }.joined() }
    }
    return out
  }

  func remove() {
    try? file?.close()
    file = nil
    held = []
    shelf.remove(record.ride.id)
  }
}
