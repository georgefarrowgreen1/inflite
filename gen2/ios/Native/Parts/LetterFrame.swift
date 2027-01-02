import SwiftUI
import WebKit

/// An email as it was sent, in a web view of its own. What’s in one is somebody else’s: nothing in it runs, goes anywhere or is sent; nothing comes from outside but pictures they’ve asked for, with no cookie; nothing’s kept; and a link is only ever
/// told to the page, which opens it by the app’s own door. The rules are LetterRules’, and each is held here by WebKit itself as well as by what the letter’s put into.
struct LetterFrame: View {
  let id: String
  let part: FramedPart
  /// Which letter it is that’s there to be read, and how tall it is. Until then it’s on its way, and says so as any part does.
  @State private var drawn: String?
  @State private var tall: Double?
  /// It brings its own page down each time it’s put in, or couldn’t be made safe to show.
  @State private var isBroken = false
  /// Each time it’s asked for again its frame is a new one.
  @State private var tries = 0
  @State private var wide = 393.0
  @ScaledMetric(relativeTo: .body) private var size = 17.0
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  /// It’s on the page itself. Any other’s on a sheet of white paper: it was made for that, and has no colours for the dark.
  private var isOnPage: Bool { part.own == true || part.night == true }
  /// How much of that its words have.
  private var inside: Double { wide - (part.night == true ? 40 : part.own == true ? 0 : 28) }
  private var isDrawn: Bool { drawn == part.key && !isBroken }

  private func again() {
    isBroken = false
    drawn = nil
    tries += 1
    LetterLocks.forget()
    // (one that’s here only has to be put in again, and the page has nothing to send)
    if Wholes.shared.one(part.key).letter == nil { native.press("\(id):again") }
  }
  private func hears(_ said: LetterWeb.Said, _ one: Wholes.One) {
    switch said {
    case .tall(let now):
      if tall.map({ abs($0 - now) >= 1 }) != false { tall = now }
      one.tall = now
      if drawn != part.key { drawn = part.key }
    case .gone: drawn = nil
    case .failed: isBroken = true
    }
  }

  var body: some View {
    let one = Wholes.shared.one(part.key)
    let isLost: Bool = one.isLost || isBroken
    // (as tall as it was, or the one that was here before it: what’s under it stays where it is as it comes, or near it)
    let room: CGFloat = CGFloat(one.tall ?? tall ?? one.room(size: size, wide: inside))
    ZStack(alignment: .top) {
      if let letter = one.letter, !isBroken {
        LetterWeb(its: LetterWeb.Its(key: part.key, own: part.own == true, night: part.night == true, pictures: part.pictures == true, size: size, label: part.label), letter: letter, said: { hears($0, one) }) { native.press(id, value: $0) }
          .id(tries)
          .frame(height: isDrawn ? CGFloat(tall ?? 60) : room)
          // (only how it’s seen, and never how tall it is: that would have it laid out again at each step)
          .animation(still ? nil : .easeOut(duration: 0.2)) { $0.opacity(isDrawn ? 1 : 0) }
          .allowsHitTesting(isDrawn)
          .accessibilityHidden(!isDrawn)
      }
      if isLost { WholeMissing(text: "This letter couldn’t be opened", again: again) } else if !isDrawn { WholeWait(again: again, room: room) }
    }
    .frame(maxWidth: .infinity)
    .onGeometryChange(for: Double.self) { Double($0.size.width) } action: { wide = $0 }
    .background { if !isOnPage, isDrawn { Color.white } }
    .clipShape(RoundedRectangle(cornerRadius: isOnPage ? 0 : 20, style: .continuous))
    // (as wide as the screen, with its words in line with the page’s own, and a wide one is moved about from edge to edge)
    .padding(.horizontal, part.night == true ? -Room.side : 0)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(part.label)
    .task(id: part.key) {
      LetterLocks.warm(part.pictures == true)
      if Wholes.shared.look(part.key) { again() }
    }
  }
}

/// WebKit’s own rules for a letter. Making them takes a while on a phone that’s busy, so it’s done once, and begun while the letter’s still on its way.
@MainActor private enum LetterLocks {
  private static var made: [Bool: Task<WKContentRuleList?, Never>] = [:]

  static func warm(_ pictures: Bool) { if made[pictures] == nil { made[pictures] = make(pictures) } }
  static func rules(_ pictures: Bool) async -> WKContentRuleList? {
    if let its = made[pictures], let rules = await its.value { return rules }
    // (they couldn’t be made: once more)
    let its = make(pictures)
    made[pictures] = its
    return await its.value
  }
  /// It’s been asked for again: nothing that never ends is waited for twice.
  static func forget() { made = [:] }
  private static func make(_ pictures: Bool) -> Task<WKContentRuleList?, Never> {
    Task { @MainActor in
      try? await WKContentRuleListStore.default().compileContentRuleList(forIdentifier: pictures ? "letter-pictures" : "letter", encodedContentRuleList: LetterRules.blocks(pictures: pictures))
    }
  }
}

private struct LetterWeb: UIViewRepresentable {
  struct Its: Equatable {
    var key: String
    var own: Bool
    var night: Bool
    var pictures: Bool
    var size: Double
    var label: String
  }
  let its: Its
  let letter: String
  /// It’s there, and that tall; it was there and isn’t; or it can’t be shown.
  enum Said { case tall(Double), gone, failed }
  let said: (Said) -> Void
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
    context.coordinator.say = said
    context.coordinator.link = link
    context.coordinator.show(its, letter, on: view)
  }
  static func dismantleUIView(_ view: WKWebView, coordinator: Keeper) { coordinator.end(view) }

  @MainActor final class Keeper: NSObject, WKNavigationDelegate, WKUIDelegate, UIGestureRecognizerDelegate {
    var say: ((Said) -> Void)?
    var link: ((String) -> Void)?
    private var shown: Its?
    private var letter = ""
    private var putting: Task<Void, Never>?
    /// What’s been put in the frame and asked about, and what to do where nothing comes of it.
    private var coming = LetterComing()
    /// The last that was put in.
    private var going: WKNavigation?
    private var watching: Task<Void, Never>?
    private var seen: [NSKeyValueObservation] = []
    private var was = 60.0
    private var times = 0
    private var wide: CGFloat = 0
    /// Taller than a frame ever is: the rest of it’s read by moving it about.
    private var isLong = false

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
      watching?.cancel()
      say = nil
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
      coming.anew()
      // (on white paper it’s day, whatever the phone’s look. On the page it turns with the phone by itself: put in again for that, it’d lose where they were in it, and iOS turns the app both ways each time it’s left, for its pictures of it)
      view.overrideUserInterfaceStyle = its.own || its.night ? .unspecified : .light
      putting?.cancel()
      putting = Task { @MainActor [weak self, weak view] in
        // (without its rules it isn’t shown at all)
        let rules = await LetterLocks.rules(its.pictures)
        guard let self, let view, !Task.isCancelled, self.shown == its else { return }
        guard let rules else {
          self.say?(.failed)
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
      coming.put()
      going = view.loadHTMLString(LetterRules.document(letter, own: its.own, night: its.night, pictures: its.pictures, size: its.size, label: its.label, turn: coming.turn), baseURL: nil)
      watch(view)
    }
    /// Looked at now and then until it’s in: it says nothing of having come before its pictures have, and a load or a question can be lost with nothing said of it at all.
    private func watch(_ view: WKWebView) {
      watching?.cancel()
      watching = Task { @MainActor [weak self, weak view] in
        for wait in LetterComing.looks {
          try? await Task.sleep(for: .seconds(wait))
          guard let self, let view, !Task.isCancelled, !self.coming.isIn else { return }
          self.look(view)
        }
      }
    }
    private func look(_ view: WKWebView) {
      switch coming.look(isLoading: view.isLoading) {
      case .rest: break
      case .ask: measure(view)
      case .put: put(view)
      case .lost: say?(.failed)
      }
    }

    /// The app’s own question, in a world the letter has no part of: nothing of the letter’s runs to answer it.
    private func measure(_ view: WKWebView) {
      // (with no width yet, each letter of it would be on a line of its own)
      guard view.bounds.width > 0, view.scrollView.zoomScale <= view.scrollView.minimumZoomScale * 1.02, let ask = coming.ask() else { return }
      let turn = String(coming.turn)
      Task { @MainActor [weak self, weak view] in
        let said = try? await view?.callAsyncJavaScript(LetterRules.asks, arguments: ["turn": turn], in: nil, contentWorld: .defaultClient)
        guard let self, let view, self.coming.answers(ask) else { return }
        if let high = (said as? NSNumber)?.doubleValue { self.stands(high, view) } else { self.guesses(view) }
        if self.coming.isStale() { self.measure(view) }
      }
      Task { @MainActor [weak self, weak view] in
        try? await Task.sleep(for: .seconds(LetterComing.patience))
        guard let self, let view, self.coming.isSilent(ask) else { return }
        self.guesses(view)
        self.measure(view)
      }
    }
    /// It can’t be asked: as far down as WebKit says it goes.
    private func guesses(_ view: WKWebView) { if let high = coming.falls(back: Double(view.scrollView.contentSize.height)) { stands(high, view) } }
    /// Less than nothing, and it isn’t there yet.
    private func stands(_ high: Double, _ view: WKWebView) {
      guard high >= 0 else { return }
      isLong = high > LetterRules.tallest
      moves(view.scrollView)
      if view.bounds.width != wide {
        wide = view.bounds.width
        times = 0
      }
      times += 1
      let now = LetterRules.tall(was: was, now: max(1, high) * Double(max(0.1, view.scrollView.zoomScale)), times: times)
      was = now
      coming.isHere()
      say?(.tall(now))
    }

    // MARK: It goes nowhere

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, preferences: WKWebpagePreferences) async -> (WKNavigationActionPolicy, WKWebpagePreferences) {
      preferences.allowsContentJavaScript = false
      let isPressed = action.navigationType == .linkActivated
      if LetterRules.goes(action.request.url, isOurs: coming.isOurs && !action.shouldPerformDownload, isMain: action.targetFrame?.isMainFrame == true, isPressed: isPressed) {
        coming.begins()
        return (.allow, preferences)
      }
      if isPressed, let to = LetterRules.link(action.request.url) { link?(to) }
      return (.cancel, preferences)
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy { response.canShowMIMEType && response.isForMainFrame ? .allow : .cancel }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
      coming.ended(isLast: navigation === going, isHere: true)
      measure(webView)
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) { fails(webView, navigation) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) { fails(webView, navigation) }
    /// (the next look puts it in again: at once, and it could go round and round)
    private func fails(_ view: WKWebView, _ navigation: WKNavigation?) { coming.ended(isLast: navigation === going, isHere: false) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
      let does = coming.fell()
      // (there’s nothing in the frame now, and it isn’t left empty)
      say?(.gone)
      if does { put(webView) } else { say?(.failed) }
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
