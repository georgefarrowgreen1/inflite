import WebKit
import XCTest

/// Throwaway: when iOS lets a page ask for a passkey.
@MainActor
final class PassTryTests: XCTestCase, WKScriptMessageHandlerWithReply {
  func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
    try? await Task.sleep(nanoseconds: 60_000_000)
    return ("ok", nil)
  }
  private var window: UIWindow?

  private func page() async throws -> WKWebView {
    let c = WKWebViewConfiguration()
    c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "inflite")
    let v = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 700), configuration: c)
    var scene: UIWindowScene?
    for _ in 0..<100 {
      scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
      if scene != nil { break }
      try await Task.sleep(nanoseconds: 200_000_000)
    }
    print("DIAG scene \(scene.map { "\($0.activationState.rawValue)" } ?? "none")")
    let w: UIWindow
    if let scene { w = UIWindow(windowScene: scene) } else { w = UIWindow(frame: UIScreen.main.bounds) }
    w.rootViewController = UIViewController()
    w.rootViewController?.view.addSubview(v)
    w.makeKeyAndVisible()
    window = w
    v.loadHTMLString(
      """
      <!doctype html><button id=b>b</button><script>
      window.log = [];
      window.get = (n) => { const t = performance.now(), i = log.push(n + ': waiting') - 1, active = navigator.userActivation && navigator.userActivation.isActive;
        const p = navigator.credentials.get({ publicKey: { challenge: new Uint8Array(32), rpId: 'inflite.ai', allowCredentials: [], userVerification: 'required', timeout: 60000 } });
        return p.then(() => 'got', (e) => e.name + ' | ' + e.message).then((s) => { log[i] = n + ': ' + s + ' after ' + Math.round(performance.now() - t) + ' ms, active ' + active; }); };
      window.wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      window.slow = (ms) => fetch('data:text/plain,x').then((r) => r.text()).then(() => wait(ms));
      window.app = () => webkit.messageHandlers.inflite.postMessage({});
      addEventListener('press', (e) => { const how = e.detail;
        if (how === 'at once') get(how);
        if (how === 'after a fetch') fetch('data:text/plain,x').then((r) => r.text()).then(() => get(how));
        if (how === 'after 300 ms') wait(300).then(() => get(how));
        if (how === 'after 1500 ms') wait(1500).then(() => get(how));
        if (how === 'after 6000 ms') wait(6000).then(() => get(how));
        if (how === 'after the app answers') app().then(() => get(how));
        if (how === 'as InFlite does') fetch('data:text/plain,x').then((r) => r.text()).then(() => Promise.race([app(), wait(300)])).then(() => get(how));
      });
      </script>
      """, baseURL: URL(string: "https://inflite.ai/signin"))
    for _ in 0..<50 {
      try await Task.sleep(nanoseconds: 100_000_000)
      if (try? await v.evaluateJavaScript("typeof window.get")) as? String == "function" { break }
    }
    return v
  }

  func testWhenItLetsAPageAsk() async throws {
    for how in ["at once", "after a fetch", "after 300 ms", "after 1500 ms", "after 6000 ms", "after the app answers", "as InFlite does"] {
      for free in [true, false] {
        let v = try await page()
        if free {
          // the one a page has for nothing is used up first
          v.callAsyncJavaScript("setTimeout(() => get('the free one'), 0); return 1", arguments: [:], in: nil, in: .page, completionHandler: nil)
          try await Task.sleep(nanoseconds: 2_500_000_000)
        }
        v.callAsyncJavaScript(
          "window.dispatchEvent(new CustomEvent('press', { detail })); return true;", arguments: ["detail": how], in: nil, in: .page, completionHandler: nil)
        try await Task.sleep(nanoseconds: how == "after 6000 ms" ? 9_000_000_000 : 4_000_000_000)
        let said = (try? await v.evaluateJavaScript("log.join('  ||  ')")) as? String ?? "?"
        print("DIAG \(free ? "used up" : "fresh") \(how) => \(said)")
        window?.isHidden = true
        window = nil
      }
    }
  }
}
