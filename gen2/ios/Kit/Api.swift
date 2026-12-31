import Foundation

enum ApiFault: Error, Equatable {
  /// Nothing held to call with.
  case noPass
  /// The pass has ended: Here.passEnded() has already run.
  case signedOut
  /// It couldn’t be reached, so it may or may not have been done.
  case offline
  /// InFlite is busy, or it’s already being done.
  case later(seconds: Int)
  case refused(status: Int, code: String, message: String)
  /// It’s been changed since: this is its version now.
  case moved(to: Int)
}

/// The few calls native code makes, with the phone’s pass and never the page’s cookie. A path is a whole one,
/// “/v2/day”, with any part of it that isn’t plain already escaped.
struct Api {
  private let vault: Vault
  private let shelf: Shelf
  private let session: URLSession
  private let site: URL

  init(vault: Vault = Keychain(), shelf: Shelf = Shelf(), session: URLSession = Api.quiet, site: URL = Settings.site) {
    self.vault = vault
    self.shelf = shelf
    self.session = session
    self.site = site
  }

  /// Keeps nothing: no cookies, no cache. It never follows an answer to another address.
  static let quiet: URLSession = {
    let c = URLSessionConfiguration.ephemeral
    c.httpCookieStorage = nil
    c.httpShouldSetCookies = false
    c.urlCache = nil
    c.requestCachePolicy = .reloadIgnoringLocalCacheData
    c.timeoutIntervalForRequest = 30
    c.httpAdditionalHeaders = ["User-Agent": "InFliteApp/\(Settings.version)"]
    return URLSession(configuration: c, delegate: StayHere(), delegateQueue: nil)
  }()

  func get<Out: Decodable>(_ path: String, _ query: [String: String] = [:], as: Out.Type) async throws -> Out {
    try await withPass(try request("GET", path, query))
  }

  func post<In: Encodable, Out: Decodable>(_ path: String, _ body: In, key: String, as: Out.Type) async throws -> Out {
    var r = try request("POST", path)
    let data = try json(body, in: &r)
    r.setValue(key, forHTTPHeaderField: "Idempotency-Key")
    return try await withPass(r, sending: data)
  }

  /// A change to something that has versions.
  func patch<In: Encodable, Out: Decodable>(_ path: String, _ body: In, key: String, as: Out.Type) async throws -> Out {
    var r = try request("PATCH", path)
    let data = try json(body, in: &r)
    r.setValue(key, forHTTPHeaderField: "Idempotency-Key")
    return try await withPass(r, sending: data)
  }

  func put<Out: Decodable>(_ path: String, bytes: Data, key: String, as: Out.Type) async throws -> Out {
    var r = try request("PUT", path)
    r.setValue(key, forHTTPHeaderField: "Idempotency-Key")
    r.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
    r.timeoutInterval = 300
    return try await withPass(r, sending: bytes)
  }

  /// What comes to the same however often it’s sent, so it has no key of its own. That InFlite took it is all there is to know.
  func say<In: Encodable>(_ method: String, _ path: String, _ body: In) async throws {
    var r = try request(method, path)
    let data = try json(body, in: &r)
    let _: Taken = try await withPass(r, sending: data)
  }
  private struct Taken: Decodable {}

  /// To a connection, with its own key and not the pass. A 401 is .refused(401, …): the caller forgets the key.
  func give<In: Encodable>(_ body: In, to connection: String, key: String) async throws {
    var r = try request("POST", "/v2/in/\(connection)")
    let data = try json(body, in: &r)
    r.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
    _ = try await send(r, data)
  }

  // MARK: - How

  private func request(_ method: String, _ path: String, _ query: [String: String] = [:]) throws -> URLRequest {
    guard path.hasPrefix("/v2/"), let whole = URL(string: path, relativeTo: site)?.absoluteURL, whole.host == site.host,
      var parts = URLComponents(url: whole, resolvingAgainstBaseURL: false)
    else { throw ApiFault.refused(status: 0, code: "bad_request", message: "That address isn’t right.") }
    if !query.isEmpty {
      parts.queryItems = query.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
      // (a plus in a time or a title would be read as a space)
      parts.percentEncodedQuery = parts.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
    }
    var r = URLRequest(url: parts.url ?? whole)
    r.httpMethod = method
    r.setValue("application/json", forHTTPHeaderField: "Accept")
    return r
  }

  private func json<In: Encodable>(_ body: In, in r: inout URLRequest) throws -> Data {
    r.setValue("application/json", forHTTPHeaderField: "Content-Type")
    return try JSONEncoder.inflite.encode(body)
  }

  private func withPass<Out: Decodable>(_ request: URLRequest, sending body: Data? = nil) async throws -> Out {
    guard let pass = vault.pass else { throw ApiFault.noPass }
    var r = request
    r.setValue("Bearer \(pass.token)", forHTTPHeaderField: "Authorization")
    let data: Data
    do {
      data = try await send(r, body)
    } catch ApiFault.refused(status: 401, code: _, message: _) {
      // (one that was replaced while this was on its way says nothing about the new one)
      if let now = vault.pass, now != pass { throw ApiFault.later(seconds: 1) }
      Here.passEnded(vault: vault, shelf: shelf)
      throw ApiFault.signedOut
    }
    do {
      return try JSONDecoder.inflite.decode(Out.self, from: data)
    } catch {
      throw ApiFault.refused(status: 200, code: "unreadable", message: "InFlite’s answer couldn’t be read. Update the app and try again.")
    }
  }

  private func send(_ request: URLRequest, _ body: Data?) async throws -> Data {
    let data: Data
    let answer: URLResponse
    do {
      if let body {
        (data, answer) = try await session.upload(for: request, from: body)
      } else {
        (data, answer) = try await session.data(for: request)
      }
    } catch {
      throw ApiFault.offline
    }
    guard let http = answer as? HTTPURLResponse else { throw ApiFault.offline }
    let status = http.statusCode
    if (200..<300).contains(status) { return data }
    let said = (try? JSONDecoder.inflite.decode(Said.self, from: data))?.error
    if status == 429 || status >= 500 {
      let wait = said?.retry ?? Int(http.value(forHTTPHeaderField: "Retry-After") ?? "") ?? 60
      throw ApiFault.later(seconds: max(1, wait))
    }
    if said?.code == "changed_elsewhere", let current = said?.current { throw ApiFault.moved(to: current) }
    throw ApiFault.refused(status: status, code: said?.code ?? "", message: said?.message ?? "That can’t be done.")
  }

  /// How InFlite says no.
  private struct Said: Decodable {
    struct Why: Decodable {
      let code: String
      let message: String
      let retry: Int?
      let current: Int?
    }
    let error: Why
  }
}

/// Follows an answer only to the same site, so that the pass never goes anywhere else.
private final class StayHere: NSObject, URLSessionTaskDelegate {
  func urlSession(
    _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest
  ) async -> URLRequest? {
    request.url?.scheme == "https" && request.url?.host == task.originalRequest?.url?.host ? request : nil
  }
}

extension JSONDecoder {
  /// Times as InFlite writes them, with or without parts of a second.
  static let inflite: JSONDecoder = {
    let d = JSONDecoder()
    d.dateDecodingStrategy = .custom { from in
      let box = try from.singleValueContainer()
      let text = try box.decode(String.self)
      guard let date = Date(inflite: text) else { throw DecodingError.dataCorruptedError(in: box, debugDescription: "not a time") }
      return date
    }
    return d
  }()
}

extension JSONEncoder {
  /// Times in UTC, to the second. The same thing is always written the same way, so that sending it again is the same request.
  static let inflite: JSONEncoder = {
    let e = JSONEncoder()
    e.dateEncodingStrategy = .custom { date, to in
      var box = to.singleValueContainer()
      try box.encode(date.inflite)
    }
    e.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    return e
  }()
}

extension Date {
  private static let whole: ISO8601DateFormatter = {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime]
    return f
  }()
  private static let parted: ISO8601DateFormatter = {
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f
  }()

  private static let short: DateFormatter = {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd'T'HH:mmXXXXX"
    return f
  }()

  /// “2026-12-21T08:00:00Z”, with parts of a second, with no seconds, or with “+01:00” in place of the Z.
  init?(inflite text: String) {
    guard let date = Date.whole.date(from: text) ?? Date.parted.date(from: text) ?? Date.short.date(from: text) else { return nil }
    self = date
  }

  /// “2026-12-21T08:00:00Z”
  var inflite: String { Date.whole.string(from: self) }
}
