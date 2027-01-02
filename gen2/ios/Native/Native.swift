import Observation
import SwiftUI
import UIKit

/// The app’s own pages: which one shows, what’s on each, and what’s pressed. The web page is always where they are, and says so:
/// this only draws it, and tells it what’s done. NATIVE.md has the rules.
///
/// A view is drawn again only when something it read here changes: a row that only presses reads nothing, and a face reads its own picture. So
/// anything that changes often and isn’t drawn is marked as not watched.
@MainActor @Observable final class Native {
  static let shared = Native()

  struct Said: Equatable {
    var text: String
    var act: Act?
  }

  /// Where the page is.
  private(set) var path = "/"
  /// What’s on each page they’ve been to since it was opened. Each is watched by itself, as a picture is: one page’s news isn’t another’s.
  @MainActor struct Papers {
    fileprivate let native: Native
    subscript(_ path: String) -> Paper? { native.box(path).paper }
    var isEmpty: Bool { native.isBare }
  }
  var papers: Papers { Papers(native: self) }
  @MainActor @Observable fileprivate final class Box { var paper: Paper? }
  @ObservationIgnored private var boxes: [String: Box] = [:]
  fileprivate private(set) var isBare = true
  /// Told in passing, over whatever shows, with a way to undo it.
  var said: Said?
  /// Each picture is watched by itself: one that comes is drawn where it’s shown, and nowhere else.
  @MainActor @Observable fileprivate final class Pic {
    var image: UIImage?
    /// The same, not unpacked: what’s left of it when the phone’s short of room.
    @ObservationIgnored var small: UIImage?
    /// When it was last wanted, counted up, and so which to let go of first.
    @ObservationIgnored var asked = 0
    var isOpen: Bool { image != nil && image !== small }
    var cost: Int { image.map { PicSums.cost(wide: Double($0.size.width * $0.scale), high: Double($0.size.height * $0.scale)) } ?? 0 }
  }
  @ObservationIgnored private var pics: [String: Pic] = [:]
  @ObservationIgnored private var asks = 0
  /// Those that were packed as the app left the front, the last wanted first: unpacked again as it comes back.
  @ObservationIgnored private var packed: [String] = []
  @ObservationIgnored private var rests = 0
  /// The web page that shows is see-through, for the lake and its frost to be behind that too.
  private(set) var isClear = false
  /// Back from here is still this page, less what was asked of it: the web page goes, and this has nowhere else to be.
  private(set) var stays = false
  /// The way in, for as long as nobody’s signed in and the page is there. It’s over everything else, whatever the path.
  private(set) var wayIn: Paper?
  /// The web page is to be seen just now, and touched: iOS won’t ask for a passkey otherwise.
  private(set) var isTouched = false
  /// What’s open over the page: a sheet, a question or a menu. While there’s one, it’s what’s pressed.
  private(set) var over: Paper?
  /// The page has said where it is since it was loaded, so what’s there is known.
  private(set) var hasSpoken = false
  /// The lake they came in by, for the steps after it.
  private(set) var lakeIn: Scene?
  /// Whose papers these are.
  private(set) var whose: String?
  /// The pages the web page has nothing for, or not now: it says so of one it can’t draw for the app, and of whichever it’s at while a passkey’s asked for.
  private(set) var without: Set<String> = []
  func isNone(_ path: String) -> Bool { without.contains(path) }
  /// It’s said that nobody’s here.
  private(set) var isNobody = false
  /// One it’s said it has none of just after something on it was pressed. What was there stays: the phone’s asking for a passkey over it, or something’s open there that the app can’t draw.
  @ObservationIgnored private var doubt: (path: String, since: Date)?
  /// When something was last pressed, and on which page.
  @ObservationIgnored private var lastPress: (path: String, at: Date)?
  @ObservationIgnored private var overGone = Date.distantPast
  /// The sheet that’s open is the app’s own, in place of one it can’t draw.
  @ObservationIgnored private var isLost = false
  /// Said before something was locked, so what’s on it may be of that: it’s covered until the page says it again. It isn’t let go of, or what’s half written on it would be too.
  private(set) var stale: Set<String> = []
  /// Where the web page is, and where it’s been asked to go and hasn’t yet: this goes there at once, and is told if it couldn’t.
  @ObservationIgnored private var web = "/"
  @ObservationIgnored private var heading: [String] = []
  @ObservationIgnored private var headed = 0
  /// What was pressed before the page was there to hear it. It’s told as soon as it is.
  @ObservationIgnored private var early = Untold()
  /// How many times the page has gone, and so whether it’s still the one that was told something.
  @ObservationIgnored private var pages = 0
  /// Which question it was that waited last.
  @ObservationIgnored private var waited = 0
  /// When what’s on each page was said, and which of them are as they were kept: the web page has said nothing of those since.
  @ObservationIgnored private var saidAt: [String: Date] = [:]
  private var keptFrom: Set<String> = []
  /// When what’s on Today was said.
  @ObservationIgnored private var todayAt: Date?
  /// Until when each of the other pages that were kept is true, for as long as the web page hasn’t said what’s on it.
  @ObservationIgnored private var keptTill: [String: Date] = [:]
  /// Where they’d been when they left, the last of them where they were, and when that was: OwnPages takes its way back from it.
  @ObservationIgnored private(set) var came: [String] = []
  @ObservationIgnored private var cameAt = Date.distantPast
  /// The way to where they are, as OwnPages has it.
  @ObservationIgnored var been: [String] = []
  var way: [String] { been.last == path ? been : [path] }

  private init() {
    // (these pages could be turned off once, and then it was the web’s own that showed. Nobody’s left there)
    UserDefaults.standard.removeObject(forKey: "native.off")
    NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak self] _ in
      MainActor.assumeIsolated { self?.pack() }
    }
    // (iOS closes the biggest of what’s in the background first, and coming back is then a whole new opening)
    NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
      MainActor.assumeIsolated { self?.rest() }
    }
    NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
      MainActor.assumeIsolated {
        // (first of all: what’s been open for too long is shut before anything’s drawn)
        Locks.shared.back()
        self?.freshen()
        self?.wake()
      }
    }
  }

  /// What’s on the page they’re at, once that’s known.
  var paper: Paper? { papers[path] }
  /// When what’s on this page was said, for where what’s there may be old.
  func from(_ path: String) -> Date? { saidAt[path] }
  /// It’s as it was kept from another time.
  func isKept(_ path: String) -> Bool { keptFrom.contains(path) }

  // MARK: - What the page says

  func at(_ path: String, clear: Bool? = nil, stays: Bool = false) {
    if stays != self.stays { self.stays = stays }
    if let clear, clear != isClear { isClear = clear }
    let isFirst = !hasSpoken
    if isFirst {
      hasSpoken = true
      came = []
      Nimble.shared.ready()
    }
    web = path
    if let its = doubt, its.path != path { doubt = nil }
    if isFirst, !early.isEmpty {
      let (waiting, isLate) = early.taken()
      for one in waiting { send(one) }
      if isLate { saysLost() }
      if !heading.isEmpty, heading.last != path { return waits() }
    }
    if let its = heading.firstIndex(of: path) {
      // (on its way through, if they’ve pressed something else since)
      heading.removeSubrange(...its)
      if !heading.isEmpty { return }
    }
    heading = []
    guard path != self.path else { return }
    self.path = path
  }
  /// Shown at once, before the web page gets there. If it never does, this comes back to where it is.
  private func head(_ to: String) {
    if stays { stays = false }
    heading.append(to)
    if path != to { path = to }
    // (while the web page is still opening it hasn’t been told, so there’s nothing to be late yet)
    if hasSpoken { waits() }
  }
  private func waits() {
    headed += 1
    let mine = headed
    Task { @MainActor [weak self] in
      try? await Task.sleep(nanoseconds: 2_500_000_000)
      guard let self, self.headed == mine, !self.heading.isEmpty else { return }
      self.heading = []
      if self.path != self.web { self.path = self.web }
    }
  }
  /// `careful`: it can’t be undone, or they were asked first.
  private func tell(_ what: FromApp, careful: Bool = false) {
    let one = Untold.One(what: what, careful: careful)
    if hasSpoken { return send(one) }
    early.wait(one)
    // (it is: it waits with the rest, and goes first as there’s a connection. Going somewhere says for itself what came of it)
    if Stage.shared.trouble == .off, case .press(let at, let id, nil) = what, at != NativePaths.over, id != "page" { said = Said(text: "That’ll be done when there’s a connection.") }
  }
  private func send(_ one: Untold.One) {
    let page = pages, by = whose
    Web.shared.tell(one.what) { [weak self] in self?.missed(one, by: by, page: page) }
  }
  /// The page ended just as it was being told this. What it can safely be told later is first in line for the next one, and they’re told of the rest.
  private func missed(_ one: Untold.One, by: String?, page: Int) {
    guard by == whose else { return }
    switch Untold.end(of: one) {
    case .drop: break
    case .say: saysLost()
    case .again:
      // (there’s another by now, and it’s spoken already)
      if hasSpoken, page != pages { return send(one.again) }
      early.back(one)
      switch one.what {
      case .asked: waitsForAsked()
      // (what shows is where it’s going. Nothing’s late until the next page has been told: `at`)
      case .go, .back: headed += 1
      default: break
      }
    }
  }
  private func saysLost() { said = Said(text: "That didn’t reach InFlite. Do it again.") }
  /// They held the orb and said this, on the page at `path`. Before the page is there it waits as what’s pressed does, but not for long: nobody wants
  /// an answer to something they said a while ago and have stopped waiting for.
  func asked(_ text: String, on path: String) {
    sendWritten()
    dropAsked()
    tell(.asked(text: text, on: path))
    if !hasSpoken { waitsForAsked() }
  }
  private func waitsForAsked() {
    waited += 1
    let mine = waited
    Task { @MainActor [weak self] in
      try? await Task.sleep(nanoseconds: 60_000_000_000)
      guard let self, self.waited == mine, self.dropAsked() else { return }
      self.said = Said(text: "That didn’t reach InFlite. Hold it and say it again.")
    }
  }
  @discardableResult private func dropAsked() -> Bool {
    early.drop { if case .asked = $0 { return true } else { return false } }
  }
  /// The app’s just been opened, and this is how Today was left.
  func open(on paper: Paper, whose account: String, said: Date) {
    guard whose == nil, papers.isEmpty else { return }
    whose = account
    put(paper, at: paper.at)
    keeps(paper.at, from: said)
    todayAt = said
  }
  /// One of the others that were kept, read a moment after it. The page may have been quicker.
  func open(also paper: Paper, till: Date, said: Date, whose account: String) {
    let isSaid = papers[paper.at] != nil || without.contains(paper.at)
    guard KeptPage.opens(account, whose: whose, hasSpoken: hasSpoken, isSaid: isSaid) else { return }
    if whose == nil { whose = account }
    put(paper, at: paper.at)
    keptTill[paper.at] = till
    keeps(paper.at, from: said)
  }
  private func keeps(_ path: String, from said: Date) {
    saidAt[path] = said
    keptFrom.insert(path)
  }
  /// They were here a few minutes ago, and somewhere else than Today.
  func open(at place: KeptPlace) {
    guard !hasSpoken, whose == nil || whose == place.account, let now = place.paths.last else { return }
    if whose == nil { whose = place.account }
    came = place.paths
    been = came
    cameAt = place.at
    path = now
  }
  /// iOS may have started the app long before they came to it, and by then where they were is too long ago.
  func isLongGone(now: Date = Date()) -> Bool { !hasSpoken && came.last == path && !KeptPlace.isSoon(cameAt, now: now) }

  /// Come back to, before the page has spoken: a Today that’s gone out of date goes, and the page’s own is waited for. So does any other page that was kept.
  func freshen(now: Date = Date()) {
    for (path, till) in keptTill where till <= now { put(nil, at: path) }
    guard !hasSpoken, let todayAt, papers["/"] != nil, !KeptPage.isFresh(todayAt, now: now) else { return }
    put(nil, at: "/")
  }
  /// Opened by a link, before the web page is there: it’s on its way to that, and not to Today.
  func leads(to path: String) {
    guard !hasSpoken else { return }
    // (it’s the last thing they asked for, so wherever they were going before it doesn’t matter now)
    early.drop {
      switch $0 {
      case .go, .back: return true
      default: return false
      }
    }
    heading = []
    guard whose != nil, NativePaths.has(path), path != self.path else { return }
    self.path = path
  }
  // MARK: - What’s locked (App/Locks.swift)

  /// Something’s just been shut. What was said before then is covered, and the page says all of it again without. A ride that’s being recorded, Fitness, Astra and the weather have nothing of it on them, but for what
  /// couldn’t be saved, which any page may say first: they stay as they are. Ask’s answer goes, whatever it was of, and so does all that its model held.
  func shutAway() {
    let plain = ["/fitness", "/astra", "/weather"]
    func isPlain(_ path: String, _ paper: Paper) -> Bool { plain.contains { path == $0 || path.hasPrefix($0 + "/") } && !paper.parts.contains { $0.id == "problems" } }
    var now = Set<String>()
    for (path, its) in boxes { if let paper = its.paper, !isPlain(path, paper) { now.insert(path) } }
    if over != nil { now.insert(NativePaths.over) }
    stale = now
    put(nil, at: "/ask")
    stale.remove("/ask")
    if said != nil { said = nil }
    Stage.shared.from = nil
    Stage.shared.spots = [:]
    Wholes.shared.forget()
    Mind.shared.forget()
    MindHolds.shared.shut()
    MindSoFar.shared.isOpen = false
    // (or the keyboard stays up, over what covers it)
    Screen.window?.endEditing(true)
    // (Today’s there at once as it was kept, which was always with everything shut. The others come from the page in a moment)
    if let today = KeptPages.clean() {
      put(today, at: "/")
      stale.remove("/")
    }
  }
  /// Something’s been opened: what was on its own pages is theirs to see again, as they left it. With nothing shut, so is everything.
  func opened() {
    guard !stale.isEmpty else { return }
    let locks = Locks.shared
    if locks.state.shut.isEmpty { stale = [] } else { stale = stale.filter { LockArea.of(path: $0 == NativePaths.over ? path : $0).isEmpty || locks.isShut($0 == NativePaths.over ? path : $0) } }
  }
  /// A sheet that the page hasn’t said again in all this time.
  func dropStaleOver() {
    guard stale.contains(NativePaths.over) else { return }
    stale.remove(NativePaths.over)
    over = nil
  }

  func take(_ paper: Paper) {
    guard Locks.shared.takes(paper.at) else { return }
    if stale.contains(paper.at) { stale.remove(paper.at) }
    defer { LockShield.shared.settle() }
    if paper.at == NativePaths.wayIn {
      if let scene = paper.scene { lakeIn = scene }
      if isTouched { isTouched = false }
      if wayIn != paper { wayIn = paper }
      return
    }
    if paper.at == NativePaths.over {
      isLost = false
      if over != paper { over = paper }
      return
    }
    if doubt?.path == paper.at { doubt = nil }
    if without.contains(paper.at) { without.remove(paper.at) }
    put(paper, at: paper.at)
  }
  func none(_ path: String) {
    guard Locks.shared.takes(path) else { return }
    if stale.contains(path) { stale.remove(path) }
    defer { LockShield.shared.settle() }
    if path == NativePaths.touch {
      if !isTouched { isTouched = true }
      return
    }
    if path == NativePaths.wayIn {
      if isTouched { isTouched = false }
      if wayIn != nil { wayIn = nil }
      return
    }
    if path == NativePaths.over {
      // (it’s said as the one that couldn’t be drawn is refused, and that there’s one is still to be seen)
      if over != nil, !isLost {
        over = nil
        overGone = Date()
      }
      return
    }
    if papers[path] != nil, FrameSums.stays(pressed: lastPress?.path == path ? lastPress?.at : nil, now: Date(), path: path) { return doubts(path) }
    drops(path)
  }
  private func drops(_ path: String) {
    if doubt?.path == path { doubt = nil }
    if !without.contains(path) { without.insert(path) }
    put(nil, at: path)
  }

  // MARK: - What the app can’t draw

  /// What was there stays, as far as anybody can see. If nothing of the phone’s own comes up over it, and something’s open on the web page, they’re told that it couldn’t be shown.
  private func doubts(_ path: String) {
    // (said again, it’s the same one)
    guard doubt?.path != path else { return }
    let since = Date(), isFromSheet = since.timeIntervalSince(overGone) < 1
    doubt = (path, since)
    // (a passkey that was asked for from a sheet: the web page puts that away first, and it’s still open there)
    guard !isFromSheet else { return }
    Task { @MainActor [weak self] in
      try? await Task.sleep(nanoseconds: 3_000_000_000)
      guard let self, self.doubt?.since == since, UIApplication.shared.applicationState == .active else { return }
      let isOpen: Bool = await Web.shared.hasSheet()
      if isOpen, self.doubt?.since == since, self.over == nil { self.showsLost() }
    }
  }
  /// The app couldn’t read what it was given for this.
  func refused(_ at: String) {
    if at == NativePaths.over { showsLost() } else if lastPress?.path == at { lastPress = nil }
  }
  /// A sheet the app can’t read, or can’t be given: it’s said so in one of its own, and putting that away puts the other away.
  func showsLost() {
    guard whose != nil, Locks.shared.takes(NativePaths.over) else { return }
    isLost = true
    over = Paper.lost
  }
  /// It’s been put away. The web page may still have what it was of open, and then it’s opened again from the beginning: nothing else there can be reached.
  private func leavesLost() {
    isLost = false
    guard let since = doubt?.since else { return }
    Task { @MainActor [weak self] in
      try? await Task.sleep(nanoseconds: 2_500_000_000)
      guard let self, self.doubt?.since == since else { return }
      Stage.shared.again()
    }
  }

  private func box(_ path: String) -> Box {
    if let its = boxes[path] { return its }
    let its = Box()
    boxes[path] = its
    return its
  }
  private func put(_ paper: Paper?, at path: String) {
    if path == "/" { todayAt = paper == nil ? nil : Date() }
    saidAt[path] = paper == nil ? nil : Date()
    if keptFrom.contains(path) { keptFrom.remove(path) }
    keptTill[path] = nil
    let its = box(path)
    if its.paper != paper { its.paper = paper }
    let none = !boxes.values.contains { $0.paper != nil }
    if none != isBare { isBare = none }
  }

  // MARK: - Pictures

  private func pic(_ key: String) -> Pic {
    if let its = pics[key] { return its }
    let its = Pic()
    pics[key] = its
    return its
  }
  func picture(_ key: String) -> UIImage? {
    let its = pic(key)
    asks += 1
    its.asked = asks
    return its.image
  }
  /// It’s unpacked here and not as it’s first drawn, which would hold up whatever’s moving.
  func take(picture: Data, _ key: String) {
    let its = pic(key)
    Task { @MainActor in
      let (small, image) = await Self.unpacked(picture)
      // (someone else, by now: what it was for has gone)
      guard let image, pics[key] === its else { return }
      its.small = small
      its.image = image
      asks += 1
      its.asked = asks
      trim()
    }
  }
  /// The phone’s short of room. The page sends each picture only once, so they’re kept, but as they came: one that shows is unpacked again as it’s drawn.
  private func pack() {
    for its in pics.values where its.isOpen { its.image = its.small }
  }
  /// Only so much is kept unpacked: what was wanted longest ago is packed again.
  private func trim() {
    let open = pics.filter { $0.value.isOpen }.map { PicSums.Held(key: $0.key, asked: $0.value.asked, cost: $0.value.cost) }
    for key in PicSums.over(open) { if let its = pics[key] { its.image = its.small } }
  }
  private func rest() {
    rests += 1
    packed = pics.filter { $0.value.isOpen }.sorted { $0.value.asked > $1.value.asked }.map(\.key)
    pack()
  }
  /// One after another, away from the screen’s own thread.
  private func wake() {
    let keys = packed, mine = rests
    packed = []
    guard !keys.isEmpty else { return }
    Task { @MainActor in
      for key in keys {
        // (put away again meanwhile)
        guard rests == mine else { return }
        guard let its = pics[key], let small = its.small, its.image === small else { continue }
        let image = await Self.opened(small)
        // (another has come for it since, or whose it was has gone)
        if rests == mine, pics[key] === its, its.small === small, its.image === small { its.image = image }
      }
    }
  }
  /// A very large one is left for the phone to unpack as it’s drawn, and to let go of when it’s short of room.
  private nonisolated static func unpacked(_ picture: Data) async -> (small: UIImage?, image: UIImage?) {
    guard let image = UIImage(data: picture) else { return (nil, nil) }
    if image.size.width * image.scale * image.size.height * image.scale > 3_000_000 { return (image, image) }
    return (image, await opened(image))
  }
  private nonisolated static func opened(_ image: UIImage) async -> UIImage { await image.byPreparingForDisplay() ?? image }

  /// The web page was loaded again. What was drawn stays until it says otherwise.
  func pageGone() {
    without = []
    doubt = nil
    isLost = false
    if isNobody { isNobody = false }
    if stays { stays = false }
    if isClear { isClear = false }
    if wayIn != nil { wayIn = nil }
    if isTouched { isTouched = false }
    if over != nil { over = nil }
    hasSpoken = false
    pages += 1
  }
  /// Someone else, or nobody: nothing of theirs stays.
  func forget(whose now: String? = nil) {
    // (emptied and not let go of: what shows is still watching them)
    for path in boxes.keys { put(nil, at: path) }
    stale = []
    doubt = nil
    lastPress = nil
    isLost = false
    for its in pics.values { its.image = nil }
    Wholes.shared.forget()
    pics = [:]
    packed = []
    early = Untold()
    came = []
    been = []
    unsent = nil
    // (pictures of what they pressed, for a page to open out of)
    Stage.shared.from = nil
    Stage.shared.spots = [:]
    Drafts.shared.clear()
    TalkHolds.shared.clear()
    KeptPages.match(now)
    said = nil
    over = nil
    heading = []
    // (they’ve gone: the next to come in may not come by the lake)
    if whose != nil, now == nil { lakeIn = nil }
    whose = now
    isNobody = now == nil
  }

  // MARK: - What they do

  /// Anything pressed on a page. One that goes somewhere goes there; anything else is the web page’s to do.
  func press(_ act: Act, value: String? = nil) {
    // (what’s in a sheet is the web page’s to follow, as it shuts the sheet as well)
    if over == nil, let href = act.href { open(href) } else { press(act.id, value: value, careful: Self.isCareful(act)) }
  }
  private static func isCareful(_ act: Act) -> Bool { act.sure != nil || act.kind == .danger }
  /// Pressed on the way in, which isn’t at the path the page is.
  func enter(_ act: Act) {
    // (whatever’s pressed there may be what asks for a passkey, and the web page can’t be given the keys while a field here has them)
    Screen.window?.endEditing(true)
    if let href = act.href { open(href) } else { tell(.press(at: NativePaths.wayIn, id: act.id, value: nil), careful: Self.isCareful(act)) }
  }
  /// Typed on the way in, or Return there. It’s said to the page that’s there and to no other, so with none there it isn’t said: nothing that opens an account waits about here.
  func enter(_ id: String, value: String?) {
    guard hasSpoken else { return }
    if id.hasSuffix(":enter") { Screen.window?.endEditing(true) }
    tell(.press(at: NativePaths.wayIn, id: id, value: value))
  }
  /// What’s been written and not said yet, which goes before anything else does, or the app’s left.
  @ObservationIgnored var unsent: (@MainActor () -> Void)?
  func sendWritten() {
    guard let first = unsent else { return }
    unsent = nil
    first()
  }
  /// Fitness’s seven, while they show: something pressed as `page:ready` goes to that page there and then, and the page they’re on says so itself. True: it was one of them.
  @ObservationIgnored var turns: (@MainActor (String) -> Bool)?
  func press(_ id: String, value: String? = nil, careful: Bool = false) {
    sendWritten()
    if over == nil, id.hasPrefix("page:"), let turns, turns(String(id.dropFirst(5))) { return }
    // (nothing of the phone’s is over it, then: what it was when they were last there has gone)
    if over == nil, let its = doubt, its.path == path, FrameSums.isOver(since: its.since, now: Date()) { drops(path) }
    lastPress = (path, Date())
    // (what they’ve typed in Ask’s line goes with a picture, wherever that’s asked for)
    let value = value ?? MindTalk.shared.words(for: id)
    tell(.press(at: over == nil ? path : NativePaths.over, id: id, value: value), careful: careful)
  }
  /// Pulled away. The web page shuts it too, or opens it again if it can’t be shut.
  func shut() {
    guard over != nil else { return }
    press("close")
    over = nil
    if isLost { leavesLost() }
  }
  func open(_ href: String) {
    guard href.hasPrefix("/"), !href.hasPrefix("//") else { return }
    sendWritten()
    // (its own page is shown at once, as it was if they’ve been there before; the web page follows)
    let to = String(href.prefix { $0 != "?" && $0 != "#" })
    if let till = keptTill[to], till <= Date() { put(nil, at: to) }
    // (the world of a ride is the web page’s, so that’s gone to as it gets there)
    if whose != nil || Gallery.paper != nil, NativePaths.has(to), to != FrameSums.world || papers[to] != nil, to == href || papers[to] == nil, to != path { head(to) }
    tell(.go(href))
  }
  /// Something that leads somewhere, or is only pressed. In a sheet it’s always the page’s to follow, where it can be pressed.
  func go(_ href: String?, _ id: String?) {
    if let id, over != nil || href == nil { press(id) } else if let href { open(href) }
  }
  /// On what’s over a ride in Astra, which is at no page of InFlite’s.
  func press(ride id: String, value: String?) { tell(.press(at: RideOverSums.at, id: id, value: value)) }
  func back() {
    sendWritten()
    tell(.back(to: nil))
  }
  /// Back to a page that’s known: it’s there at once.
  func back(to path: String) {
    sendWritten()
    head(path)
    tell(.back(to: path))
  }
}
