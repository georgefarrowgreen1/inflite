import Foundation

/// Where each address the page asks for goes. Nothing here touches the web view, so all of it is tested without one.
enum WebRules {
  enum Frame { case main, inside, newWindow }

  enum Way: Equatable {
    case load
    /// A new window for our own site: the app has only the one.
    case loadHere
    /// Kept in a temporary folder, and shown over the page.
    case save
    /// In Safari, or the app it’s for.
    case outside
    case refuse
  }

  static func `where`(_ url: URL?, frame: Frame, download: Bool = false, tapped: Bool = false, site: String = Settings.host) -> Way {
    guard let url, let scheme = url.scheme?.lowercased() else { return .refuse }
    let ours = isOurs(url, site)
    // (before the rest: a file of our own is at our own address too)
    if download, ours || scheme == "blob" || scheme == "data" { return .save }
    switch frame {
    case .main:
      if ours { return isFile(url) ? .save : .load }
    case .inside:
      if scheme == "https" || scheme == "blob" { return .load }
      if ["about:blank", "about:srcdoc"].contains(url.absoluteString.lowercased()) { return .load }
    case .newWindow:
      if ours { return isFile(url) ? .save : .loadHere }
    }
    if frame != .inside, url.host?.isEmpty == false {
      if scheme == "https" { return .outside }
      // (older emails and notes are full of these. The app never loads one itself)
      if scheme == "http", tapped { return .outside }
    }
    if tapped, ["mailto", "tel", "sms", "maps"].contains(scheme) { return .outside }
    return .refuse
  }

  /// Files and what the service answers are at /v2/. None of it is a page, so in the page’s place it would fill the screen
  /// with no way back. Only the return from another service leads to one.
  static func isFile(_ url: URL) -> Bool {
    url.path.hasPrefix("/v2/") && url.path.range(of: "^/v2/connections/[a-z0-9-]{1,60}/back$", options: .regularExpression) == nil
  }

  /// Our own site at its usual port, with no name or password written into the address.
  static func isOurs(_ url: URL, _ site: String = Settings.host) -> Bool {
    url.scheme?.lowercased() == "https" && url.host?.lowercased() == site && (url.port == nil || url.port == 443) && url.user == nil
      && url.password == nil
  }

  /// What an answer that arrived is for.
  enum Answer: Equatable { case show, save, stop, trouble }

  /// - Parameter attached: the answer says it’s a file to keep, not a page.
  static func answer(_ url: URL?, main: Bool, status: Int, shows: Bool, attached: Bool, site: String = Settings.host) -> Answer {
    let ours = url.map { isOurs($0, site) || $0.scheme?.lowercased() == "blob" } ?? false
    if main, ours, status >= 500 { return .trouble }
    if !shows || (main && attached) { return ours && status < 400 ? .save : .stop }
    return .show
  }

  /// The same file, asked for again. (What the page made itself has an address of its own each time, and one written out whole says nothing of which it is)
  static func isSameFile(_ one: URL?, _ other: URL?) -> Bool {
    guard let one, let other, ["http", "https"].contains(one.scheme?.lowercased() ?? "") else { return false }
    return one == other
  }

  /// A name that’s safe to save a file under, whatever the page called it.
  static func fileName(_ suggested: String) -> String {
    // (the last few would show a name back to front, and hide what kind of file it is)
    let hidden = CharacterSet.controlCharacters.union(CharacterSet(charactersIn: "/\\:\u{200E}\u{200F}\u{202A}\u{202B}\u{202C}\u{202D}\u{202E}\u{2066}\u{2067}\u{2068}\u{2069}"))
    var plain = String.UnicodeScalarView()
    for one in suggested.unicodeScalars where !hidden.contains(one) { plain.append(one) }
    var name = String(plain).trimmingCharacters(in: .whitespaces)
    while name.hasPrefix(".") { name.removeFirst() }
    if name.isEmpty { return "File" }
    guard name.utf8.count > 200 else { return name }
    let ending = (name as NSString).pathExtension
    let kept = ending.isEmpty || ending.utf8.count > 20 ? "" : ".\(ending)"
    var short = String(name.dropLast(kept.count))
    while short.utf8.count + kept.utf8.count > 200 { short.removeLast() }
    return short + kept
  }
}
