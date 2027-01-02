import SwiftUI
import WebKit

/// An email as it was sent, in a web view of its own. What’s in one is somebody else’s: nothing in it runs, goes anywhere or is sent; nothing comes from outside but pictures they’ve asked for, with no cookie; nothing’s kept; and a link is only ever
/// told to the page, which opens it by the app’s own door. The rules are LetterRules’, and each is held here by WebKit itself as well as by what the letter’s put into.
struct LetterFrame: View {
  let id: String
  let part: FramedPart
  @State private var tall = 60.0
  /// It brings its own page down each time it’s put in, or couldn’t be made safe to show.
  @State private var isBroken = false
  @ScaledMetric(relativeTo: .body) private var size = 17.0
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme

  /// It’s on the page itself. Any other’s on a sheet of white paper: it was made for that, and has no colours for the dark.
  private var isOnPage: Bool { part.own == true || part.night == true }

  private func again() {
    isBroken = false
    native.press("\(id):again")
  }

  var body: some View {
    let one = Wholes.shared.one(part.key)
    ZStack {
      if let letter = one.letter, !isBroken {
        LetterWeb(its: LetterWeb.Its(key: part.key, own: part.own == true, night: part.night == true, dark: part.night == true && scheme == .dark, pictures: part.pictures == true, size: size, label: part.label), letter: letter, tall: $tall, failed: { isBroken = true }) { native.press(id, value: $0) }
          .frame(height: CGFloat(tall))
      } else if one.isLost || isBroken { WholeMissing(text: "This letter couldn’t be opened", again: again) } else { WholeWait(again: again) }
    }
    .frame(maxWidth: .infinity)
    .background { if !isOnPage, one.letter != nil, !isBroken { Color.white } }
    .clipShape(RoundedRectangle(cornerRadius: isOnPage ? 0 : 20, style: .continuous))
    // (as wide as the screen, with its words in line with the page’s own, and a wide one is moved about from edge to edge)
    .padding(.horizontal, part.night == true ? -Room.side : 0)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(part.label)
    .task(id: part.key) { if Wholes.shared.look(part.key) { again() } }
  }
}

private struct LetterWeb: UIViewRepresentable {
  struct Its: Equatable {
    var key: String
    var own: Bool
    var night: Bool
    var dark: Bool
    var pictures: Bool
    var size: Double
    var label: String
  }
  let its: Its
  let letter: String
  @Binding var tall: Double
  let failed: () -> Void
  let link: (String) -> Void

  func makeCoordinator() -> Keeper { Keeper() }

  func makeUIView(context: Context) -> WKWebView {
    let how = WKWebViewConfiguration()
    how.websiteDataStore = .nonPersistent()
    how.websiteDataStore.httpCookieStore.setCookiePolicy(.disallow) {}
    how.defaultWebpagePreferences.allowsContentJavaScript = false
    how.preferences.javaScriptCanOpenWindowsAutomatically = false
    how.preferences.isElementFullscreenEnabled = false
    how.dataDetectorTypes = []
    how.mediaTypesRequiringUserActionForPlayback = .all
    how.allowsAirPlayForMediaPlayback = false
    how.allowsPictureInPictureMediaPlayback = false
    how.suppressesIncrementalRendering = false
    let view = WKWebView(frame: .zero, configuration: how)
    view.navigationDelegate = context.coordinator
    view.uiDelegate = context.coordinator
    view.allowsLinkPreview = false
    view.allowsBackForwardNavigationGestures = false
    view.isOpaque = false
    view.backgroundColor = .clear
    view.clipsToBounds = true
    view.scrollView.backgroundColor = .clear
    view.scrollView.isScrollEnabled = false
    view.scrollView.showsVerticalScrollIndicator = false
    view.scrollView.contentInsetAdjustmentBehavior = .never
    context.coordinator.begin(view)
    return view
  }
  func updateUIView(_ view: WKWebView, context: Context) {
    context.coordinator.tell = { now in if abs(tall - now) >= 1 { tall = now } }
    context.coordinator.link = link
    context.coordinator.failed = failed
    context.coordinator.show(its, letter, on: view)
  }
  static func dismantleUIView(_ view: WKWebView, coordinator: Keeper) { coordinator.end(view) }

  @MainActor final class Keeper: NSObject, WKNavigationDelegate, WKUIDelegate, UIGestureRecognizerDelegate {
    var tell: ((Double) -> Void)?
    var link: ((String) -> Void)?
    var failed: (() -> Void)?
    private var shown: Its?
    private var letter = ""
    private var putting: Task<Void, Never>?
    /// One that this has put in the frame and that hasn’t begun: the only thing it ever goes to.
    private var ours = 0
    private var seen: [NSKeyValueObservation] = []
    private var was = 60.0
    private var times = 0
    private var wide: CGFloat = 0
    private var measuring = false
    private var falls = 0
    /// Taller than a frame ever is: the rest of it’s read by moving it about.
    private var isLong = false
    /// It changed while that was being asked.
    private var isOld = false

    func begin(_ view: WKWebView) {
      seen = [
        view.scrollView.observe(\.contentSize) { [weak self, weak view] _, _ in MainActor.assumeIsolated { if let self, let view { self.measure(view) } } },
        view.scrollView.observe(\.zoomScale) { [weak self] scroll, _ in MainActor.assumeIsolated { self?.moves(scroll) } },
      ]
      // (what it answers, unfolded and folded: it says nothing of that)
      let tap = UITapGestureRecognizer(target: self, action: #selector(tapped(_:)))
      tap.delegate = self
      tap.cancelsTouchesInView = false
      view.addGestureRecognizer(tap)
    }
    /// Come closer to, or very long, it’s moved about by itself; otherwise the page is.
    private func moves(_ scroll: UIScrollView) {
      let does = isLong || scroll.zoomScale > scroll.minimumZoomScale * 1.02
      if scroll.isScrollEnabled != does { scroll.isScrollEnabled = does }
    }
    func end(_ view: WKWebView) {
      putting?.cancel()
      seen = []
      view.stopLoading()
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }
    @objc func tapped(_ tap: UITapGestureRecognizer) {
      guard let view = tap.view as? WKWebView else { return }
      Task { @MainActor [weak self, weak view] in
        try? await Task.sleep(for: .milliseconds(120))
        if let self, let view { self.measure(view) }
      }
    }

    func show(_ its: Its, _ letter: String, on view: WKWebView) {
      guard shown != its else { return }
      shown = its
      self.letter = letter
      times = 0
      falls = 0
      // (it’s told it’s day, whatever the phone’s look: a letter that has a look of its own for the night would be half in that and half in the page’s)
      view.overrideUserInterfaceStyle = its.own ? .unspecified : .light
      putting?.cancel()
      putting = Task { @MainActor [weak self, weak view] in
        // (without its rules it isn’t shown at all)
        let rules = await Self.rules(its.pictures)
        guard let self, let view, !Task.isCancelled, self.shown == its else { return }
        guard let rules else {
          self.failed?()
          return
        }
        let to = view.configuration.userContentController
        to.removeAllContentRuleLists()
        to.add(rules)
        self.put(view)
      }
    }
    private func put(_ view: WKWebView) {
      guard let its = shown else { return }
      ours += 1
      view.loadHTMLString(LetterRules.document(letter, own: its.own, night: its.night, dark: its.dark, pictures: its.pictures, size: its.size, label: its.label), baseURL: nil)
    }
    private static func rules(_ pictures: Bool) async -> WKContentRuleList? {
      try? await WKContentRuleListStore.default().compileContentRuleList(forIdentifier: pictures ? "letter-pictures" : "letter", encodedContentRuleList: LetterRules.blocks(pictures: pictures))
    }

    /// The app’s own question, in a world the letter has no part of: nothing of the letter’s runs to answer it.
    private func measure(_ view: WKWebView) {
      if measuring { isOld = true }
      guard !measuring, view.scrollView.zoomScale <= view.scrollView.minimumZoomScale * 1.02 else { return }
      measuring = true
      Task { @MainActor [weak self, weak view] in
        let said = try? await view?.callAsyncJavaScript("return document.body ? document.body.getBoundingClientRect().height : 0", arguments: [:], in: nil, contentWorld: .defaultClient)
        guard let self, let view else { return }
        self.measuring = false
        defer {
          if self.isOld {
            self.isOld = false
            self.measure(view)
          }
        }
        let high = (said as? NSNumber)?.doubleValue ?? Double(view.scrollView.contentSize.height)
        guard high > 0 else { return }
        self.isLong = high > LetterRules.tallest
        self.moves(view.scrollView)
        if view.bounds.width != self.wide {
          self.wide = view.bounds.width
          self.times = 0
        }
        self.times += 1
        let now = LetterRules.tall(was: self.was, now: high * Double(max(0.1, view.scrollView.zoomScale)), times: self.times)
        self.was = now
        self.tell?(now)
      }
    }

    // MARK: It goes nowhere

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, preferences: WKWebpagePreferences) async -> (WKNavigationActionPolicy, WKWebpagePreferences) {
      preferences.allowsContentJavaScript = false
      let isPressed = action.navigationType == .linkActivated
      if LetterRules.goes(action.request.url, isOurs: ours > 0 && !action.shouldPerformDownload, isMain: action.targetFrame?.isMainFrame == true, isPressed: isPressed) {
        ours -= 1
        return (.allow, preferences)
      }
      if isPressed, let to = LetterRules.link(action.request.url) { link?(to) }
      return (.cancel, preferences)
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy { response.canShowMIMEType && response.isForMainFrame ? .allow : .cancel }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { measure(webView) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
      falls += 1
      measuring = false
      if falls > LetterRules.falls { failed?() } else { put(webView) }
    }
    /// No window, no question, no camera: nothing it could ask for.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
      if action.navigationType == .linkActivated, let to = LetterRules.link(action.request.url) { link?(to) }
      return nil
    }
    func webView(_ webView: WKWebView, decideMediaCapturePermissionsFor origin: WKSecurityOrigin, initiatedBy frame: WKFrameInfo, type: WKMediaCaptureType) async -> WKPermissionDecision { .deny }
    func webView(_ webView: WKWebView, respondTo challenge: URLAuthenticationChallenge) async -> (URLSession.AuthChallengeDisposition, URLCredential?) {
      challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust ? (.performDefaultHandling, nil) : (.cancelAuthenticationChallenge, nil)
    }
  }
}
