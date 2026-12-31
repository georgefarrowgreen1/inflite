import WebKit
import XCTest

/// Throwaway: whether a page that nobody has touched may ask for a passkey.
@MainActor
final class PassTryTests: XCTestCase {
  private var window: UIWindow?
  private func page(_ under: Bool) async throws -> WKWebView {
    let v = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 700), configuration: WKWebViewConfiguration())
    var scene: UIWindowScene?
    for _ in 0..<150 {
      scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
      if scene != nil { break }
      try await Task.sleep(nanoseconds: 200_000_000)
    }
    print("DIAG scene \(scene.map { "\($0.activationState.rawValue)" } ?? "none") app \(UIApplication.shared.applicationState.rawValue)")
    let w: UIWindow
    if let scene { w = UIWindow(windowScene: scene) } else { w = UIWindow(frame: UIScreen.main.bounds) }
    w.rootViewController = UIViewController()
    w.rootViewController?.view.addSubview(v)
    if under { v.alpha = 0.01 }
    w.makeKeyAndVisible()
    window = w
    v.loadHTMLString(
      """
      <!doctype html><button id=b>b</button><input id=i><script>
      window.log = [];
      window.get = (n) => { const t = performance.now(), f = document.hasFocus(), a = navigator.userActivation && navigator.userActivation.isActive, i = log.push(n + ': waiting, focus ' + f) - 1;
        navigator.credentials.get({ publicKey: { challenge: new Uint8Array(32), rpId: 'inflite.ai', allowCredentials: [], userVerification: 'required', timeout: 60000 } })
        .then(() => 'got', (e) => e.name + ' | ' + e.message).then((s) => { log[i] = n + ': ' + s + ' after ' + Math.round(performance.now() - t) + ' ms, focus ' + f + ', active ' + a; }); };
      addEventListener('press', (e) => get(e.detail));
      </script>
      """, baseURL: URL(string: "https://inflite.ai/signin"))
    for _ in 0..<80 {
      try await Task.sleep(nanoseconds: 100_000_000)
      if (try? await v.evaluateJavaScript("typeof window.get")) as? String == "function" { break }
    }
    return v
  }
  private func press(_ v: WKWebView, _ how: String) {
    v.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('press', { detail })); return true;", arguments: ["detail": how], in: nil, in: .page, completionHandler: nil)
  }
  private func focus(_ v: WKWebView) async -> String { "\((try? await v.evaluateJavaScript("String(document.hasFocus())")) ?? "?")" }

  func testWhetherItMustHaveFocus() async throws {
    for under in [false, true] {
      for how in ["untouched", "first responder, at once", "first responder, 300 ms before", "window.focus()", "a field focused by the page", "a button focused by the page"] {
        let v = try await page(under)
        print("DIAG under \(under) \(how): to begin with \(await focus(v)), responder \(v.isFirstResponder)")
        if how.hasPrefix("first") { print("DIAG became \(v.becomeFirstResponder())") }
        if how.hasSuffix("before") { try await Task.sleep(nanoseconds: 300_000_000) }
        if how == "window.focus()" { _ = try? await v.callAsyncJavaScript("window.focus(); return 1", arguments: [:], in: nil, contentWorld: .page) }
        if how.hasPrefix("a field") { _ = try? await v.callAsyncJavaScript("document.getElementById('i').focus(); return 1", arguments: [:], in: nil, contentWorld: .page) }
        if how.hasPrefix("a button") { _ = try? await v.callAsyncJavaScript("document.getElementById('b').focus(); return 1", arguments: [:], in: nil, contentWorld: .page) }
        press(v, "one")
        try await Task.sleep(nanoseconds: 2_500_000_000)
        press(v, "two")
        try await Task.sleep(nanoseconds: 2_500_000_000)
        let said = (try? await v.evaluateJavaScript("log.join('  ||  ')")) as? String ?? "?"
        print("DIAG under \(under) \(how) => \(said) ; focus now \(await focus(v))")
        window?.isHidden = true
        window = nil
      }
    }
  }
}
