import AuthenticationServices
import UIKit

/// Signing in to another service. Some won’t do it inside an app’s own web view, so it’s done in Safari’s sheet, where
/// the person may be signed in to them already. It comes back only to the exact address the page named, on our own site.
@MainActor final class ConnectSheet: NSObject, ASWebAuthenticationPresentationContextProviding {
  private var session: ASWebAuthenticationSession?

  func open(_ url: URL, back: String) async throws -> URL {
    guard session == nil else { throw BridgeCode.busy }
    defer { session = nil }
    let came: URL = try await withCheckedThrowingContinuation { next in
      let answer = Once(next)
      let sheet = ASWebAuthenticationSession(url: url, callback: .https(host: Settings.host, path: back)) { came, error in
        if let came { return answer.give(.success(came)) }
        let closed = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
        answer.give(.failure(closed ? BridgeCode.stopped : BridgeCode.failed))
      }
      sheet.presentationContextProvider = self
      session = sheet
      if !sheet.start() { answer.give(.failure(BridgeCode.failed)) }
    }
    guard WebRules.isOurs(came), came.path == back else { throw BridgeCode.failed }
    return came
  }

  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { Screen.window ?? ASPresentationAnchor() }
}

/// An answer that can only be given once, for calls that might say no in two ways.
final class Once<Value> {
  private var next: CheckedContinuation<Value, Error>?
  private let lock = NSLock()
  init(_ next: CheckedContinuation<Value, Error>) { self.next = next }

  func give(_ answer: Result<Value, Error>) {
    lock.lock()
    let waiting = next
    next = nil
    lock.unlock()
    waiting?.resume(with: answer)
  }
}
