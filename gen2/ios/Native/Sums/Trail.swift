import Foundation

/// Where they’ve been since the app opened, to know which way a page comes in, and what’s behind it.
struct Trail: Equatable {
  enum Move: Equatable { case none, deeper, back, across }

  static let places = ["/", "/people", "/fitness", "/library", "/ask"]
  private static let most = 40

  private(set) var paths: [String]

  init(_ first: String) { paths = [first] }
  /// Taken up from where they’d been, with `now` the one that shows.
  init(_ been: [String], now: String) {
    paths = been.isEmpty ? [now] : Array(been.suffix(Self.most))
    _ = go(to: now)
  }

  var now: String { paths.last ?? "/" }
  /// The one before this, where there is one.
  var before: String? { paths.count > 1 ? paths[paths.count - 2] : nil }

  /// How far in a page is: the places in the menu are at the top.
  static func depth(_ path: String) -> Int {
    if places.contains(path) { return 0 }
    let bits = path.split(separator: "/").map { String($0) }
    // (/people/chat/:id is one step from People: nothing’s at /people/chat)
    return bits.first == "people" ? 1 : bits.count
  }
  /// The month, a week and a day are one place, seen from further away or nearer: 0, 1 and 2.
  static func near(_ path: String) -> Int? {
    if path == "/" || path.hasPrefix("/day/") { return 2 }
    if path == "/week" || path.hasPrefix("/week/") { return 1 }
    return path == "/month" || path.hasPrefix("/month/") ? 0 : nil
  }
  static func isPlace(_ path: String) -> Bool { places.contains(path) }

  mutating func go(to path: String) -> Move {
    let from = now
    guard path != from else { return .none }
    if let had = paths.lastIndex(of: path) {
      paths.removeSubrange((had + 1)...)
      return Self.depth(path) < Self.depth(from) || !Self.isPlace(path) ? .back : .across
    }
    paths.append(path)
    if paths.count > Self.most { paths.removeFirst(paths.count - Self.most) }
    let deep = Self.depth(path), was = Self.depth(from)
    return deep > was ? .deeper : deep < was && !Self.isPlace(path) ? .back : .across
  }
}
