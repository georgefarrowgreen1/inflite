import class Network.NWPathMonitor
import SwiftUI
import UIKit
import WebKit

/// InFlite itself: the page, filling the screen. It’s under the app’s own pages all but always (Native/Frame/NativeScreen.swift), which say what’s wrong when it isn’t there.
struct WebScreen: View {
  @ObservedObject var web: Web
  /// The app’s own page is over it. It stays where it is and goes on running, and isn’t touched or read out.
  var isCovered = false
  /// The lake’s behind it, and seen through it.
  var isClear = false
  /// It’s been covered for a moment, or hasn’t been seen at all.
  @State private var isUnder = true
  /// Something’s locked, and this page hasn’t said that it knows, or it’s on a page that is.
  private var isGrounded: Bool { Locks.shared.hidesPage || Locks.shared.isShut(Native.shared.path) }

  var body: some View {
    ZStack {
      if !isClear { Look.ground.ignoresSafeArea() }
      WebHold(web: web, isQuiet: web.state != .up || isCovered || isGrounded, isShut: isGrounded)
        .ignoresSafeArea()
        .allowsHitTesting(!isCovered && !isGrounded)
        .accessibilityHidden(true, isEnabled: web.state != .up || isCovered || isGrounded)
        // (it goes on running. Once what covers it has come up, there’s no need for the phone to put it together underneath as well. This is
        // where it lives and not the page itself, which may be on a TV)
        .opacity(isCovered && isUnder ? 0.01 : 1)
        .task(id: isCovered) {
          guard isCovered else {
            isUnder = false
            return
          }
          guard !isUnder else { return }
          try? await Task.sleep(nanoseconds: 700_000_000)
          if !Task.isCancelled { isUnder = true }
        }
      if isGrounded { LockGround().ignoresSafeArea().transition(.identity) }
    }
  }
}

private struct WebHold: UIViewRepresentable {
  let web: Web
  /// Nothing of it’s read out.
  let isQuiet: Bool
  /// It’s under what’s locked.
  let isShut: Bool

  /// Where the web view lives. While a ride’s on the TV it’s over there, and this says so (Native/Trainer/TVScreen.swift).
  func makeUIView(context: Context) -> WebHome {
    web.begin()
    return WebHome()
  }
  func updateUIView(_ view: WebHome, context: Context) {
    if view.accessibilityElementsHidden != isQuiet { view.accessibilityElementsHidden = isQuiet }
    web.hushes(isShut, unread: isQuiet)
  }
}

/// The web view, and what it may do. There’s one for as long as the app runs.
@MainActor final class Web: NSObject, ObservableObject {
  enum Trouble: Equatable { case offline, broken }
  enum State: Equatable {
    case opening
    case up
    case trouble(Trouble)
  }

  static let shared = Web()

  @Published private(set) var state: State = .opening
  private(set) lazy var view: WKWebView = make()
  private let bridge = Bridge()
  private let downloads = Downloads()
  /// The page has spoken since it was loaded, so it hears what it’s told.
  private(set) var listening = false
  /// iOS ended the page’s process while nobody was looking.
  private var gone = false
  private var ends: [Date] = []
  private var begun = false
  /// Where to go once there’s a page, or after trying again.
  private var next: URL?
  /// When the page was last told that something was pressed: what it asks for just after is what they wanted.
  private var pressed = Date.distantPast
  private var loads = 0
  /// While there’s no connection to open it with: what says that one’s come back, whether there was none since it began to look, and how often it’s tried by itself.
  private var line: NWPathMonitor?
  private var wasCut = false
  private var tries = 0
  private var nextTry: Task<Void, Never>?
  private var wherever: NSKeyValueObservation?

  // MARK: - Who chooses a file

  /// Something of the app’s own was pressed last, and not the page: a file it asks for is chosen where they pressed (App/Chooser.swift). Touched itself, WebKit’s own menu
  /// is where they touched.
  private nonisolated(unsafe) var isByApp = false
  private nonisolated static let panel = "webView:runOpenPanelWithParameters:initiatedByFrame:completionHandler:"
  /// (WebKit looks at what it may ask only as it’s given somebody to ask)
  private func isAsked(byApp now: Bool) {
    guard begun, now != isByApp else { return }
    isByApp = now
    view.uiDelegate = nil
    view.uiDelegate = self
  }
  func touched(in its: UIView) { if begun, its.isDescendant(of: view) { isAsked(byApp: false) } }
  nonisolated override func responds(to its: Selector!) -> Bool {
    if let its, !isByApp, NSStringFromSelector(its) == Self.panel { return false }
    return super.responds(to: its)
  }

  // MARK: - Opening

  func begin() {
    guard !begun else { return }
    begun = true
    Look.use(Look.chosen)
    load(next ?? Settings.site)
    keepHere()
  }

  /// Nothing’s been opened yet, and nobody’s said where to go: a link always wins over where they were.
  var canStart: Bool { !begun && next == nil }
  /// Where they were when they left, to open there (Native/Frame/KeptPages.swift).
  func start(at path: String) { if canStart { next = AppLink.page(for: AppLink.url(path)) } }

  /// What’s on the page belongs to another process, and was found to be readable however the view it’s in was hidden. So while something’s locked over it the page itself is told that nothing of it is there
  /// to be read or reached, whichever page it is: an older one knows nothing of locks. (Only then: under a page of the app’s it has to be able to put the keyboard somewhere)
  private var isHushed = false
  /// The app’s own pages are over it, so nobody’s listening to it either.
  private var isUnread = false
  func hushes(_ now: Bool, unread: Bool) {
    guard now != isHushed || unread != isUnread else { return }
    isHushed = now
    isUnread = unread
    hush()
  }
  private func hush() { view.evaluateJavaScript(QuietPage.script(shut: isHushed, unread: isUnread)) }
  func again() { load(next ?? view.url.flatMap(AppLink.page(for:)) ?? Settings.site) }

  /// A link, a widget or a notification. Anything that isn’t a page of InFlite’s is ignored.
  func open(_ url: URL) {
    if WebRules.isOurs(url), AppLink.isOlder(url.path(percentEncoded: true)) { return Screen.older(url) }
    guard let page = AppLink.page(for: url), let parts = URLComponents(url: page, resolvingAgainstBaseURL: true) else { return }
    Native.shared.sendWritten()
    // (as the page says where it is)
    Native.shared.leads(to: parts.percentEncodedPath)
    guard begun else {
      next = page
      return
    }
    guard listening, state == .up else { return load(page) }
    // (iOS may have ended the page while the app was away, and not said so yet. It’s opened there, then, as it is when there’s none)
    tell(.go(AppLink.rest(of: parts))) { [weak self] in
      guard let self else { return }
      self.listening = false
      self.bridge.pageGone()
      Native.shared.leads(to: parts.percentEncodedPath)
      self.load(page)
    }
  }

  /// The return from signing in to another service, which isn’t a page anyone else can open.
  func comeBack(_ url: URL) {
    guard WebRules.isOurs(url) else { return }
    load(url)
  }

  /// The app has come to the front.
  func front() {
    guard begun else { return }
    Look.use(Look.chosen)
    if gone || state == .trouble(.offline) { again() }
  }

  /// `quietly`: tried by itself, so what’s on the screen stays until there’s something to show.
  private func load(_ url: URL, quietly: Bool = false) {
    gone = false
    next = url
    stopWaiting()
    // (said again, it would be a change while SwiftUI is still drawing the first one)
    if !quietly, state != .up, state != .opening { state = .opening }
    #if DEBUG
      if Pretend.isOn { return pretends(url) }
    #endif
    view.load(URLRequest(url: url))
  }

  // MARK: - Waiting for a connection

  /// It opens by itself once it can. The phone’s asked as well as tried, since it may have said there’s a connection all along, as when nothing answers.
  private func waitForLine() {
    stopWaiting()
    let its = NWPathMonitor()
    its.pathUpdateHandler = { path in
      let isUp = path.status == .satisfied
      Task { @MainActor in Web.shared.hears(line: isUp) }
    }
    its.start(queue: .main)
    line = its
    let after: [UInt64] = [5, 10, 20, 60], wait = after[min(tries, after.count - 1)]
    tries += 1
    nextTry = Task { @MainActor [weak self] in
      try? await Task.sleep(nanoseconds: wait * 1_000_000_000)
      if !Task.isCancelled { self?.triesAgain() }
    }
  }
  private func hears(line isUp: Bool) {
    guard line != nil else { return }
    if !isUp { wasCut = true } else if wasCut { triesAgain() }
  }
  /// (away from the front there’s nobody to open it for: coming back tries again)
  private func triesAgain() {
    guard state == .trouble(.offline), UIApplication.shared.applicationState == .active else { return }
    load(next ?? view.url.flatMap(AppLink.page(for:)) ?? Settings.site, quietly: true)
  }
  private func stopWaiting() {
    line?.cancel()
    line = nil
    nextTry?.cancel()
    nextTry = nil
    wasCut = false
  }

  /// What the page keeps, and its sign-in, stay on this phone: they’re left out of what’s copied to iCloud or a computer, as the app’s own are.
  /// (WebKit makes both folders when it first needs them, so it’s said again as the app’s put away. It’s the folders that are marked and not the
  /// site’s own inside, as WebKit sets that one itself)
  func keepHere() {
    guard let library = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask).first else { return }
    for name in ["WebKit", "Cookies"] {
      var folder = library.appendingPathComponent(name, isDirectory: true), only = URLResourceValues()
      only.isExcludedFromBackup = true
      if FileManager.default.fileExists(atPath: folder.path) { try? folder.setResourceValues(only) }
    }
  }

  /// A file for a window the app hasn’t got: asked for by itself, as there’s nothing here for it to take the place of.
  private func save(_ request: URLRequest) {
    view.startDownload(using: request) { [downloads] download in downloads.take(download) }
  }

  // MARK: - Telling the page

  /// Only when the page showing is our own. What it’s told is handed over as a value, never written into code. `lost`: it wasn’t there to hear it, or it
  /// ended before it had, which iOS may only find out from this.
  func tell(_ what: FromApp, lost: (() -> Void)? = nil) {
    #if DEBUG
      Gallery.hears(what)
    #endif
    guard Gallery.paper == nil else { return }
    #if DEBUG
      if Pretend.isDeaf { return Pretend.missed(lost) }
    #endif
    guard listening, state == .up, let at = view.url, WebRules.isOurs(at) else {
      lost?()
      return
    }
    switch what {
    case .go: pressed = Date()
    case .press:
      pressed = Date()
      LastPress.pressed()
      isAsked(byApp: true)
      attend()
    default: break
    }
    view.callAsyncJavaScript(
      "window.dispatchEvent(new CustomEvent('inflite:native', { detail })); return true;", arguments: ["detail": what.words], in: nil, in: .page
    ) { answer in
      if case .failure = answer { lost?() }
    }
  }

  func heard() { listening = true }

  /// Whether something’s open there that the app was given no page for. (Asked in the app’s own part of it, where nothing of the page’s is changed)
  func hasSheet() async -> Bool {
    await withCheckedContinuation { next in
      view.callAsyncJavaScript("return !!document.querySelector('dialog[open]');", arguments: [:], in: nil, in: .defaultClient) { answer in
        if case .success(let its) = answer { next.resume(returning: its as? Bool == true) } else { next.resume(returning: false) }
      }
    }
  }

  /// The page may only ask for a passkey while it’s what the phone’s attending to: one that’s been touched, or that the keys go to. The app’s own pages are over it,
  /// so nobody touches it, and it’s given the keys instead: as those pages come up, and again as anything on them is pressed. Not while something’s being typed.
  func attend() {
    guard view.window != nil, !view.isFirstResponder, KeyWays.typing(in: view.window) == nil else { return }
    _ = view.becomeFirstResponder()
  }

  /// Whether what’s behind the web page is seen through it (Native/Frame/NativeScreen.swift), or it’s on the plain ground.
  func clear(_ on: Bool) {
    let back = on ? UIColor.clear : UIColor(Look.ground)
    view.backgroundColor = back
    view.scrollView.backgroundColor = back
    view.underPageBackgroundColor = back
  }

  // MARK: - Making it

  private func make() -> WKWebView {
    let c = WKWebViewConfiguration()
    c.websiteDataStore = .default()
    // (what lets a service worker run, so the page opens with no connection)
    c.limitsNavigationsToAppBoundDomains = true
    c.applicationNameForUserAgent = "InFliteApp/\(Settings.version)"
    c.allowsInlineMediaPlayback = true
    c.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "inflite")
    if Chooser.can { c.userContentController.addUserScript(WKUserScript(source: Chooser.watches, injectionTime: .atDocumentStart, forMainFrameOnly: false, in: Chooser.world)) }

    let v = WKWebView(frame: .zero, configuration: c)
    v.navigationDelegate = self
    v.uiDelegate = self
    v.allowsBackForwardNavigationGestures = true
    v.isInspectable = Settings.staging
    v.scrollView.contentInsetAdjustmentBehavior = .never
    v.isOpaque = false
    let ground = UIColor(Look.ground)
    v.backgroundColor = ground
    v.scrollView.backgroundColor = ground
    v.underPageBackgroundColor = ground
    // (the page’s own way of going somewhere is seen here too, for what’s locked where it’s the web page that’s seen)
    wherever = v.observe(\.url, options: [.initial, .new]) { its, _ in
      MainActor.assumeIsolated { Locks.shared.web(at: its.url.flatMap { $0.path(percentEncoded: true) } ?? "/") }
    }
    #if DEBUG
      checkHeard()
    #endif
    return v
  }

  #if DEBUG
    /// WebKit silently ignores a delegate’s method whose name it doesn’t know, and links and downloads would then do
    /// whatever they liked. The automatic checks open the app, so they’d find it.
    private func checkHeard() {
      for name in [
        "webView:decidePolicyForNavigationAction:decisionHandler:", "webView:decidePolicyForNavigationResponse:decisionHandler:",
        "webView:navigationAction:didBecomeDownload:", "webView:navigationResponse:didBecomeDownload:", "webView:didCommitNavigation:",
        "webView:didFailProvisionalNavigation:withError:", "webViewWebContentProcessDidTerminate:",
        "webView:createWebViewWithConfiguration:forNavigationAction:windowFeatures:",
        "webView:runJavaScriptAlertPanelWithMessage:initiatedByFrame:completionHandler:",
        "webView:runJavaScriptConfirmPanelWithMessage:initiatedByFrame:completionHandler:",
        "webView:runJavaScriptTextInputPanelWithPrompt:defaultText:initiatedByFrame:completionHandler:",
        "webView:requestMediaCapturePermissionForOrigin:initiatedByFrame:type:decisionHandler:",
      ] { precondition(responds(to: NSSelectorFromString(name)), "The web view won’t hear \(name)") }
      if #available(iOS 18.4, *) { precondition(Self.instancesRespond(to: NSSelectorFromString(Self.panel)), "The web view won’t hear \(Self.panel)") }
    }
  #endif
}

// MARK: - Where it goes

extension Web: WKNavigationDelegate {
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
    let frame: WebRules.Frame
    if let target = action.targetFrame { frame = target.isMainFrame ? .main : .inside } else { frame = .newWindow }
    let url = action.request.url
    switch WebRules.where(url, frame: frame, download: action.shouldPerformDownload, tapped: action.navigationType == .linkActivated) {
    case .load: return .allow
    case .save:
      if frame != .newWindow || action.shouldPerformDownload { return .download }
      save(action.request)
    case .loadHere:
      if let url { load(url) }
    case .outside:
      if let url { Screen.openOutside(url) }
    case .older:
      if let url { Screen.older(url) }
      // (it was where they were to begin)
      if state != .up { load(Settings.site) }
    case .refuse:
      if let url, WebRules.tells(url, frame: frame, tapped: action.navigationType == .linkActivated, since: Date().timeIntervalSince(pressed)) { Screen.refused(url) }
    }
    return .cancel
  }

  func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
    let http = response.response as? HTTPURLResponse
    let kind = http?.value(forHTTPHeaderField: "Content-Disposition")?.lowercased() ?? ""
    switch WebRules.answer(
      response.response.url, main: response.isForMainFrame, status: http?.statusCode ?? 200, shows: response.canShowMIMEType,
      attached: kind.hasPrefix("attachment"))
    {
    case .show: return .allow
    case .save:
      // (a page that was opened only to give a file has nothing to show behind it)
      if response.isForMainFrame, state != .up { failed(.broken) }
      return .download
    case .stop:
      if response.isForMainFrame { failed(.broken) }
    case .trouble: failed(.broken)
    }
    return .cancel
  }

  func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { downloads.take(download) }
  func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { downloads.take(download) }

  func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
    if isHushed || isUnread { hush() }
    listening = false
    gone = false
    next = nil
    stopWaiting()
    tries = 0
    state = .up
    bridge.pageGone()
    watch()
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
    let e = error as NSError
    // (stopped on purpose: another page was asked for, or it became a download)
    if e.domain == NSURLErrorDomain, e.code == NSURLErrorCancelled { return }
    if e.domain == "WebKitErrorDomain", e.code == 102 {
      // (and so where they are is where they stay)
      if state == .up { next = nil }
      return
    }
    failed(e.domain == NSURLErrorDomain && Self.noConnection.contains(e.code) ? .offline : .broken)
  }

  private static let noConnection: Set<Int> = [
    NSURLErrorNotConnectedToInternet, NSURLErrorNetworkConnectionLost, NSURLErrorTimedOut, NSURLErrorCannotFindHost, NSURLErrorCannotConnectToHost,
    NSURLErrorDNSLookupFailed, NSURLErrorDataNotAllowed, NSURLErrorInternationalRoamingOff, NSURLErrorCallIsActive,
  ]

  /// With a page already up, it stays, and the person is told. With none, there’s a screen that says so.
  private func failed(_ why: Trouble) {
    guard state == .up else {
      if state != .trouble(why) { state = .trouble(why) }
      if why == .offline { waitForLine() } else { stopWaiting() }
      return
    }
    next = nil
    Screen.say("That didn’t open", why == .offline ? "Check your connection and try again." : "Wait a moment, then try again.")
  }

  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    listening = false
    gone = true
    bridge.pageGone()
    ends = ends.filter { $0.timeIntervalSinceNow > -60 } + [Date()]
    // (somewhere they’ve asked for since is where it goes, and not back to where it was)
    next = (next ?? webView.url).flatMap(AppLink.page(for:))
    state = .opening
    // (over and over: stop, and let the person say when)
    if ends.count > 3 {
      state = .trouble(.broken)
    } else if UIApplication.shared.applicationState == .active {
      again()
    }
  }

  /// The page came but its own files didn’t, as when the connection goes halfway: it would stay blank. One that’s only
  /// slow is looked at again.
  private func watch() {
    loads += 1
    look(loads)
  }

  private func look(_ mine: Int) {
    Task { [weak self] in
      try? await Task.sleep(nanoseconds: 15_000_000_000)
      guard let self, self.loads == mine, self.state == .up, !self.listening else { return }
      self.view.callAsyncJavaScript(
        "const app = document.getElementById('app'); return !app || app.childElementCount ? 'full' : document.readyState === 'complete' ? 'empty' : 'slow';",
        arguments: [:], in: nil, in: .page
      ) { [weak self] answer in
        guard let self, self.loads == mine, self.state == .up, case .success(let found) = answer else { return }
        switch found as? String {
        case "empty": self.state = .trouble(.broken)
        case "slow": self.look(mine)
        default: break
        }
      }
    }
  }
}

// MARK: - What it shows

extension Web: WKUIDelegate {
  /// There’s only ever one window. (Where a new one was meant to go was decided above; this is for one that got past.)
  func webView(
    _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures
  ) -> WKWebView? { nil }

  func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async {
    _ = await Screen.ask(message, cancel: false)
  }

  func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
    await Screen.ask(message, cancel: true) != nil
  }

  func webView(
    _ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo
  ) async -> String? { await Screen.ask(prompt, cancel: true, field: defaultText ?? "") }

  /// A file, for something that was pressed on a page of the app’s own (`responds(to:)` above says when it’s asked). Before iOS 18.4 it never is, and WebKit’s menu comes up
  /// wherever it does.
  @available(iOS 18.4, *)
  @objc(webView:runOpenPanelWithParameters:initiatedByFrame:completionHandler:)
  func webView(
    _ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable ([URL]?) -> Void
  ) {
    let spot = LastPress.spot, many = parameters.allowsMultipleSelection, folders = parameters.allowsDirectories
    webView.callAsyncJavaScript(Chooser.reads, arguments: [:], in: frame, in: Chooser.world) { answer in
      Chooser.shared.choose(FileWant((try? answer.get()) as? [String: Any] ?? [:], many: many, folders: folders), by: spot, then: completionHandler)
    }
  }

  /// The camera and the microphone, for our own page only. iOS still asks the person.
  func webView(
    _ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin, initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType
  ) async -> WKPermissionDecision {
    BridgeOrigin.allows(mainFrame: true, scheme: origin.protocol, host: origin.host, port: origin.port, site: Settings.host) ? .grant : .deny
  }
}

// MARK: - The screen

/// Where the app shows anything of its own over the page.
@MainActor enum Screen {
  /// The phone’s own, never a TV’s.
  static var window: UIWindow? {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.filter { $0.session.role == .windowApplication }
    let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
    return scene?.keyWindow ?? scene?.windows.first
  }

  private static var top: UIViewController? {
    var at = window?.rootViewController
    while let over = at?.presentedViewController, !over.isBeingDismissed { at = over }
    return at
  }

  /// Something’s up over the page: a sheet, a photo, a file.
  static var isOver: Bool { window?.rootViewController?.presentedViewController.map { !$0.isBeingDismissed } ?? false }
  /// What’s of iOS’s own goes at once, as something’s locked: nothing’s written in those, and what they’re of can’t be told. SwiftUI’s stay, as somebody may be writing in one: the shield’s over them.
  static func dropOthers() {
    let waits = asked
    asked = []
    var at = window?.rootViewController
    while let over = at?.presentedViewController {
      if !NSStringFromClass(type(of: over)).contains("SwiftUI") {
        at?.dismiss(animated: false)
        break
      }
      at = over
    }
    waits.forEach { $0.give(.success(nil)) }
  }
  /// Whoever’s waiting for an answer to an alert gets one, whatever becomes of it.
  private static var asked: [Once<String?>] = []

  @discardableResult static func show(_ what: UIViewController) -> Bool {
    guard let top else { return false }
    top.present(what, animated: true)
    return true
  }

  static func openOutside(_ url: URL) { UIApplication.shared.open(url, options: [:], completionHandler: nil) }

  static func openSettings() {
    if let url = URL(string: UIApplication.openSettingsURLString) { openOutside(url) }
  }

  static func say(_ title: String, _ more: String) {
    let a = UIAlertController(title: title, message: more, preferredStyle: .alert)
    a.addAction(UIAlertAction(title: "OK", style: .default))
    show(a)
  }

  /// A link for something the app never opens. They can take it wherever it does.
  static func refused(_ url: URL) {
    let a = UIAlertController(title: "That link can’t be opened here", message: nil, preferredStyle: .alert)
    a.addAction(UIAlertAction(title: "Copy", style: .default) { _ in UIPasteboard.general.string = url.absoluteString })
    a.addAction(UIAlertAction(title: "OK", style: .cancel))
    show(a)
  }

  /// A link to the older InFlite, which isn’t shown here.
  static func older(_ url: URL) {
    let a = UIAlertController(title: "That’s in the older InFlite", message: "It opens in Safari.", preferredStyle: .alert)
    a.addAction(UIAlertAction(title: "Open in Safari", style: .default) { _ in openOutside(url) })
    a.addAction(UIAlertAction(title: "Cancel", style: .cancel))
    show(a)
  }

  /// Nil if they said no. With a field, what was typed; without one, nothing much.
  static func ask(_ message: String, cancel: Bool, field: String? = nil) async -> String? {
    try? await withCheckedThrowingContinuation { (next: CheckedContinuation<String?, Error>) in
      let one = Once(next), a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
      if let field { a.addTextField { $0.text = field } }
      if cancel { a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in one.give(.success(nil)) }) }
      a.addAction(UIAlertAction(title: "OK", style: .default) { [weak a] _ in one.give(.success(a?.textFields?.first?.text ?? "")) })
      // (the page waits for an answer, so it always gets one)
      asked = [one]
      if !show(a) { one.give(.success(nil)) }
    }
  }
}

extension Look {
  private static let kept = "look"

  /// What the page last said: light, dark, or as the phone is.
  static var chosen: PageLook { PageLook(rawValue: UserDefaults.standard.string(forKey: kept) ?? "") ?? .auto }

  /// Behind the page, the status bar, and what iOS draws for it, such as the keyboard.
  @MainActor static func use(_ look: PageLook) {
    UserDefaults.standard.set(look.rawValue, forKey: kept)
    let style: UIUserInterfaceStyle = look == .light ? .light : look == .dark ? .dark : .unspecified
    for scene in UIApplication.shared.connectedScenes where scene.session.role == .windowApplication {
      (scene as? UIWindowScene)?.windows.forEach { $0.overrideUserInterfaceStyle = style }
    }
  }
}

#if DEBUG
  // MARK: - A page that isn’t InFlite

  /// `-IFPretend 1`: Fixtures/pretend.html in the page’s place, at InFlite’s own address and with no connection used, for Touches/PretendTests.swift and LateTouches.swift to see what
  /// the app does when a page is slow, ends or never speaks. `-IFPretendHow late` has it speak once the test says to, `mute` never, and `after` at once the first
  /// time and late from then on. `lock`, `older` and `unsaid` are for Touches/LockTouches.swift. `-IFPretendOffline 1` begins with no connection, and `-IFPretendNew 1` with nothing kept from another time. The test says when the page has
  /// ended and the app doesn’t know it, when it does, when it speaks, when a link’s followed and when the connection’s back, as nothing on the screen could. A Debug build only.
  enum Pretend {
    static let isOn = UserDefaults.standard.bool(forKey: "IFPretend")
    /// Whoever the page says is signed in, as a build that isn’t signed can’t hold a pass.
    static let account = "acc_pretend"
    static let isNew = isOn && UserDefaults.standard.bool(forKey: "IFPretendNew")
    fileprivate static let how = UserDefaults.standard.string(forKey: "IFPretendHow") ?? ""
    /// The page speaks when it’s told to, which on a slow Mac may be long after the app would have shown it as it is.
    static let isAwaited = isOn && ["late", "after"].contains(how)
    private static let made: String = {
      guard let file = Bundle.main.url(forResource: "pretend", withExtension: "html"), let page = try? String(contentsOf: file, encoding: .utf8) else { fatalError("There’s no pretend.html") }
      return page
    }()
    @MainActor private static var isAfter = false
    @MainActor fileprivate static func page() -> String {
      let now = how != "after" ? how : isAfter ? "late" : ""
      isAfter = true
      return made.replacingOccurrences(of: "data-how=\"\"", with: "data-how=\"\(now)\"")
    }
    /// It’s ended, and iOS hasn’t said so yet: nothing it’s told gets there, until there’s another.
    @MainActor fileprivate static var isDeaf = false
    @MainActor fileprivate static func missed(_ lost: (() -> Void)?) { Task { @MainActor in lost?() } }
    @MainActor fileprivate static var isOffline = UserDefaults.standard.bool(forKey: "IFPretendOffline")
    @MainActor fileprivate static var hears = false
  }

  extension Web {
    /// (the site’s own address is one the app may open, which is what lets the page and the app speak to each other. Without that rule on they couldn’t)
    fileprivate func pretends(_ url: URL) {
      listens()
      Pretend.isDeaf = false
      guard Pretend.isOffline else {
        _ = view.loadSimulatedRequest(URLRequest(url: url), responseHTML: Pretend.page())
        return
      }
      // (as it’s found out in life, and not while SwiftUI’s still drawing)
      Task { @MainActor in failed(.offline) }
    }
    private func listens() {
      guard !Pretend.hears else { return }
      Pretend.hears = true
      let all = CFNotificationCenterGetDarwinNotifyCenter()
      CFNotificationCenterAddObserver(all, nil, { _, _, _, _, _ in Task { @MainActor in Web.shared.pretendEnds() } }, "ai.inflite.pretend.ends" as CFString, nil, .deliverImmediately)
      CFNotificationCenterAddObserver(all, nil, { _, _, _, _, _ in Task { @MainActor in Web.shared.pretendSpeaks() } }, "ai.inflite.pretend.speaks" as CFString, nil, .deliverImmediately)
      CFNotificationCenterAddObserver(all, nil, { _, _, _, _, _ in Task { @MainActor in Pretend.isDeaf = true } }, "ai.inflite.pretend.deafens" as CFString, nil, .deliverImmediately)
      CFNotificationCenterAddObserver(all, nil, { _, _, _, _, _ in Task { @MainActor in Web.shared.open(AppLink.url("/week")) } }, "ai.inflite.pretend.links" as CFString, nil, .deliverImmediately)
      CFNotificationCenterAddObserver(all, nil, { _, _, _, _, _ in Task { @MainActor in Web.shared.pretendReturns() } }, "ai.inflite.pretend.returns" as CFString, nil, .deliverImmediately)
    }
    /// (it may still be on its way in)
    fileprivate func pretendSpeaks(_ tries: Int = 80) {
      view.evaluateJavaScript("!!window.pretendSpeaks && window.pretendSpeaks()") { did, _ in
        guard did as? Bool != true, tries > 0 else { return }
        Task { @MainActor in
          try? await Task.sleep(nanoseconds: 500_000_000)
          Web.shared.pretendSpeaks(tries - 1)
        }
      }
    }
    fileprivate func pretendEnds() { webViewWebContentProcessDidTerminate(view) }
    fileprivate func pretendReturns() {
      Pretend.isOffline = false
      hears(line: false)
      hears(line: true)
    }
  }
#endif
