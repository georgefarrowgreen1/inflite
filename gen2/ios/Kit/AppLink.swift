import Foundation

/// Which addresses open in InFlite. Links, widgets and notifications all come through here.
enum AppLink {
  /// The service’s own addresses, the first generation’s, and files. None of them is a page to open.
  private static let closed: Set<String> = [
    "v2", "oauth", "mcp", "apps", "api", "gen1", "frame", "assets", "hive", ".well-known",
    // (the older InFlite’s, at the same address: tools/doors.mjs)
    "auth", "account", "identity-recovery",
  ]

  /// inflite://open/item/itm_1, for a widget to open. Anything that isn’t a page of ours opens the day.
  static func url(_ path: String) -> URL {
    let start = "\(Settings.scheme)://open"
    return URL(string: start + (self.path(path) ?? "/")) ?? URL(string: "\(start)/")!
  }

  /// https://<site>/item/itm_1, or nil if it isn’t InFlite’s to open.
  static func page(for url: URL) -> URL? {
    guard let c = URLComponents(url: url, resolvingAgainstBaseURL: true), c.user == nil, c.password == nil else { return nil }
    let ours: Bool
    switch c.scheme?.lowercased() ?? "" {
    case "https": ours = c.host?.lowercased() == Settings.host && (c.port == nil || c.port == 443)
    case Settings.scheme: ours = c.host?.lowercased() == "open" && c.port == nil
    default: ours = false
    }
    guard ours, let page = path(rest(of: c)) else { return nil }
    return URL(string: page, relativeTo: Settings.site)?.absoluteURL
  }

  /// “/item/itm_1” if it’s a page of ours, as it should be opened. Nil if it isn’t.
  static func path(_ s: String) -> String? {
    guard s.hasPrefix("/"), !s.hasPrefix("//"), s.utf16.count <= 2000, !s.contains("\\") else { return nil }
    guard !s.unicodeScalars.contains(where: { $0.value <= 0x20 || $0.value == 0x7f }) else { return nil }
    guard let c = URLComponents(string: s), c.scheme == nil, c.host == nil else { return nil }
    // (looked at with every %2e and %2f opened, so that nothing gets by in disguise)
    guard let plain = c.percentEncodedPath.removingPercentEncoding, !plain.contains("\\"), !plain.contains("//") else { return nil }
    let parts = plain.split(separator: "/", omittingEmptySubsequences: true).map(String.init)
    guard !parts.contains("."), !parts.contains("..") else { return nil }
    if let first = parts.first, closed.contains(first.lowercased()) { return nil }
    if let last = parts.last, last.range(of: "\\.[A-Za-z0-9_]{1,12}$", options: .regularExpression) != nil { return nil }
    return rest(of: c)
  }

  /// All that comes after the site’s name.
  static func rest(of c: URLComponents) -> String {
    var out = c.percentEncodedPath.isEmpty ? "/" : c.percentEncodedPath
    if let query = c.percentEncodedQuery { out += "?\(query)" }
    if let fragment = c.percentEncodedFragment { out += "#\(fragment)" }
    return out
  }
}
