import Foundation

/// Why the app didn’t do what the page asked. The page gets the word itself, as an Error’s message.
enum BridgeCode: String, Error { case refused, unknown, wrong, off, blocked, busy, stopped, failed }

/// Who the bridge hears: our own page, in the web view’s main frame, and nobody else.
enum BridgeOrigin {
  static func allows(mainFrame: Bool, scheme: String, host: String, port: Int, site: String) -> Bool {
    mainFrame && scheme == "https" && host.lowercased() == site.lowercased() && !site.isEmpty && (port == 0 || port == 443)
  }
}

enum PageLook: String { case light, dark, auto }

/// Everything the page may ask. Anything that isn’t exactly one of these is refused before the app does anything.
/// app/src/native.ts says the same, and Fixtures/bridge.json holds both to it.
enum PageAsk: Equatable {
  case hello(account: String?)
  case tokenSet(Pass)
  case out
  case healthAsk
  case healthOn(key: String)
  case healthOff
  case healthNow
  case modelRun(id: String, instructions: String, text: String)
  case modelStop(id: String)
  case noticesAsk
  case noticesOff
  case sharesTake
  case sharesDone([UUID])
  case connectOpen(url: URL, back: String)
  case look(PageLook)
  case settings

  static let most = 64 * 1024

  /// Throws a BridgeCode, and nothing else.
  static func read(_ body: Any) throws -> PageAsk {
    guard let m = body as? [String: Any], JSONSerialization.isValidJSONObject(m),
      let size = try? JSONSerialization.data(withJSONObject: m, options: [.withoutEscapingSlashes]).count, size < most
    else { throw BridgeCode.wrong }
    // (true counts as 1 to Swift, and isn’t)
    guard let v = m["v"] as? NSNumber, CFGetTypeID(v) != CFBooleanGetTypeID(), v.doubleValue == 1 else { throw BridgeCode.wrong }
    guard let what = m["do"] as? String else { throw BridgeCode.wrong }

    switch what {
    case "hello":
      if m["account"] is NSNull { return .hello(account: nil) }
      return .hello(account: try text(m, "account", id))
    case "token.set":
      guard let expires = Date(inflite: try text(m, "expires", ".{1,40}")) else { throw BridgeCode.wrong }
      return .tokenSet(
        Pass(account: try text(m, "account", id), id: try text(m, "id", id), token: try text(m, "token", "if2_[A-Za-z0-9_-]{16,396}"), expires: expires))
    case "out": return .out
    case "health.ask": return .healthAsk
    case "health.on": return .healthOn(key: try text(m, "key", "ifk_[A-Za-z0-9_-]{20,100}"))
    case "health.off": return .healthOff
    case "health.now": return .healthNow
    case "model.run":
      return .modelRun(id: try text(m, "id", id), instructions: try words(m, "instructions", 2000), text: try words(m, "text", 6000))
    case "model.stop": return .modelStop(id: try text(m, "id", id))
    case "notices.ask": return .noticesAsk
    case "notices.off": return .noticesOff
    case "shares.take": return .sharesTake
    case "shares.done":
      guard let given = m["ids"] as? [String], (1...20).contains(given.count) else { throw BridgeCode.wrong }
      let ids = given.compactMap { UUID(uuidString: $0) }
      guard ids.count == given.count else { throw BridgeCode.wrong }
      return .sharesDone(ids)
    case "connect.open":
      let back = try text(m, "back", "/v2/connections/[a-z0-9-]{1,60}/back")
      guard let url = URL(string: try words(m, "url", 4000)), url.scheme?.lowercased() == "https", url.host?.isEmpty == false, url.user == nil,
        url.password == nil
      else { throw BridgeCode.wrong }
      return .connectOpen(url: url, back: back)
    case "look":
      guard let theme = PageLook(rawValue: try words(m, "theme", 10)) else { throw BridgeCode.wrong }
      return .look(theme)
    case "settings": return .settings
    default: throw BridgeCode.unknown
    }
  }

  private static let id = "[A-Za-z0-9_.:-]{1,100}"

  /// Text of exactly one shape.
  private static func text(_ m: [String: Any], _ name: String, _ shape: String) throws -> String {
    guard let s = m[name] as? String, s.range(of: "\\A(?:\(shape))\\z", options: .regularExpression) != nil else { throw BridgeCode.wrong }
    return s
  }

  /// Any words, counted as the page counts them.
  private static func words(_ m: [String: Any], _ name: String, _ most: Int) throws -> String {
    guard let s = m[name] as? String, !s.isEmpty, s.utf16.count <= most else { throw BridgeCode.wrong }
    return s
  }
}

/// What this iPhone can do and what’s on. It says whose pass is held, and never what the pass is.
struct HelloAnswer: Codable, Equatable {
  struct Version: Codable, Equatable {
    let version: String
    let build: String
  }
  struct Can: Codable, Equatable {
    let health: Bool
    /// ready, getting, off or cannot
    let model: String
  }
  struct Holds: Codable, Equatable {
    let account: String
    let id: String
    let expires: Date
  }

  let v: Int
  let app: Version
  let ios: String
  let can: Can
  let pass: Holds?
  /// on or off
  let health: String
  /// on, off, ask or blocked
  let notices: String
  let waiting: Int

  init(app: Version, ios: String, can: Can, pass: Holds?, health: String, notices: String, waiting: Int) {
    v = 1
    self.app = app
    self.ios = ios
    self.can = can
    self.pass = pass
    self.health = health
    self.notices = notices
    self.waiting = waiting
  }

  enum CodingKeys: String, CodingKey { case v, app, ios, can, pass, health, notices, waiting }

  /// (written out, so that no pass is said as null and not left out)
  func encode(to encoder: Encoder) throws {
    var c = encoder.container(keyedBy: CodingKeys.self)
    try c.encode(v, forKey: .v)
    try c.encode(app, forKey: .app)
    try c.encode(ios, forKey: .ios)
    try c.encode(can, forKey: .can)
    try c.encode(pass, forKey: .pass)
    try c.encode(health, forKey: .health)
    try c.encode(notices, forKey: .notices)
    try c.encode(waiting, forKey: .waiting)
  }

  /// As the web view hands it to the page.
  var words: [String: Any] {
    guard let data = try? JSONEncoder.inflite.encode(self), let object = try? JSONSerialization.jsonObject(with: data) else { return [:] }
    return object as? [String: Any] ?? [:]
  }
}

extension ToSeal {
  /// As the page gets it.
  var words: [String: Any] {
    var out: [String: Any] = ["id": id.uuidString.lowercased(), "at": at.inflite, "title": title]
    if let text { out["text"] = text }
    if let link { out["link"] = link }
    return out
  }
}

/// What the app tells the page without being asked.
enum FromApp {
  /// Somewhere in InFlite: a path that starts with /
  case go(String)
  case shares
  case state(HelloAnswer)

  var words: [String: Any] {
    switch self {
    case .go(let path): return ["t": "go", "url": path]
    case .shares: return ["t": "shares"]
    case .state(let hello): return ["t": "state", "hello": hello.words]
    }
  }
}
