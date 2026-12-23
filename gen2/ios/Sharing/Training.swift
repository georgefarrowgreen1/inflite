// What a file from a watch or a bike computer is, told from its first few bytes: something they’ve done goes to Fitness, and a
// route or a workout to Library, where InFlite says what can be made of it. Reading it properly is the page’s.
import Foundation

enum Training: Equatable {
  case activity, route, workout

  /// The most Fitness takes in one file.
  static let most = 25 * 1024 * 1024

  /// Nil when it’s nothing to do with training, or can’t be told.
  static func of(_ file: URL) -> Training? {
    guard let data = try? Data(contentsOf: file, options: .mappedIfSafe) else { return nil }
    return of(data)
  }

  static func of(_ data: Data) -> Training? {
    if let kind = fit(data) { return kind }
    let start = data.prefix(4096)
    func has(_ words: String, in part: Data) -> Range<Data.Index>? { part.range(of: Data(words.utf8)) }
    if has("<TrainingCenterDatabase", in: start) != nil {
      return has("<Activit", in: data) != nil ? .activity : has("<Course", in: data) != nil ? .route : has("<Workout", in: data) != nil ? .workout : nil
    }
    guard ["<gpx", ":gpx"].contains(where: { has($0, in: start).map { $0.upperBound < start.endIndex && [0x20, 0x09, 0x0a, 0x0d, 0x3e].contains(start[$0.upperBound]) } ?? false }) else { return nil }
    // (the file has a time of its own before its first point, which says nothing. A point with one is somewhere they’ve been)
    guard let point = has("trkpt", in: data) else { return .route }
    return has("time>", in: data[point.upperBound...]) != nil ? .activity : .route
  }

  /// The first message in a FIT says what the file is for.
  private static func fit(_ data: Data) -> Training? {
    let b = [UInt8](data.prefix(1024))
    guard b.count > 14, b[0] >= 12, Array(b[8..<12]) == Array(".FIT".utf8) else { return nil }
    var at = Int(b[0]) + 6
    guard at <= b.count, b[at - 6] & 0xc0 == 0x40, b[at - 3] == 0, b[at - 2] == 0 else { return nil }
    let count = Int(b[at - 1])
    guard at + count * 3 + 1 < b.count else { return nil }
    let sizes = (0..<count).map { (field: b[at + $0 * 3], size: Int(b[at + $0 * 3 + 1])) }
    // (past what each field is, any an app added, and the byte that begins the message itself)
    let added = b[Int(b[0])] & 0x20 != 0 ? 1 + Int(b[at + count * 3]) * 3 : 0
    at += count * 3 + added + 1
    for (field, size) in sizes {
      guard at < b.count else { return nil }
      if field == 0 { return [4: .activity, 5: .workout, 6: .route][b[at]] }
      at += size
    }
    return nil
  }
}

/// A training file for the page to take: which of what was shared, and which file of it.
struct ToFitness: Equatable {
  let id: UUID
  let n: Int
  let name: String
  let size: Int
}

extension Sharing {
  /// As much as goes to the page at once: under 1 MB once it’s text.
  static let piece = 700_000

  /// What’s waiting for Fitness, oldest first: ten things at once, and always all the files of each, as they’re let go of together.
  static func toFitness(shelf: Shelf = Shelf()) -> [ToFitness] {
    things(shelf: shelf).filter { $0.place == .fitness }.prefix(10).flatMap { thing in
      thing.files.enumerated().map { ToFitness(id: thing.id, n: $0.offset, name: $0.element.name, size: $0.element.size) }
    }
  }

  /// A piece of one of them. Nil when it isn’t here any more.
  static func bytes(_ id: UUID, _ n: Int, from: Int, shelf: Shelf = Shelf()) -> (bytes: Data, whole: Bool)? {
    guard let thing = thing(id, shelf: shelf), thing.place == .fitness, thing.files.indices.contains(n), let folder = folder(of: id, shelf: shelf),
      let file = try? FileHandle(forReadingFrom: folder.appendingPathComponent(thing.files[n].stored))
    else { return nil }
    defer { try? file.close() }
    guard (try? file.seek(toOffset: UInt64(from))) != nil, let bytes = try? file.read(upToCount: piece) ?? Data() else { return nil }
    return (bytes, from + bytes.count >= thing.files[n].size || bytes.isEmpty)
  }

  /// The page has all of these.
  static func took(_ ids: [UUID], shelf: Shelf = Shelf()) {
    for id in ids where thing(id, shelf: shelf)?.place == .fitness { remove(id, shelf: shelf) }
  }
}
