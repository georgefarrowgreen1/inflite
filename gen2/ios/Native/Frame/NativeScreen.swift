import Accessibility
import class Network.NWPathMonitor
import Observation
import SwiftUI
import UIKit

/// The whole window. The web page is always in it and always running, and it’s never seen: the app’s own pages are over it, whatever state they’re in. `FrameSums.shows` has the three
/// things it’s still seen for.
struct NativeScreen: View {
  @ObservedObject private var web: Web
  private let native: Native
  private let locks = Locks.shared
  private let ride = RideGlassState.shared
  private var stage: Stage { Stage.shared }
  /// The app’s own pages have been shown since anyone signed in, so they’re kept ready.
  @State private var began = false
  /// The web page is there and hasn’t said a word: for so long that there’s something to press, and so long that it isn’t going to.
  @State private var silence = Silence.none
  /// It’s the web page that’s to be seen with nobody here, and has been for a moment: the first page of the way in may only not have come yet.
  @State private var isBare = false
  /// It’s spoken, and for a good while there’s been nothing of what’s asked of somebody who isn’t in.
  @State private var isStuck = false
  private let line = LineWatch.shared
  @Environment(\.scenePhase) private var phase
  @Environment(\.accessibilityReduceMotion) private var still

  init(web: Web, native: Native) {
    self.web = web
    self.native = native
  }

  private enum Silence: Int { case none, late, silent }
  private var trouble: LateTrouble? {
    if case .trouble(let why) = web.state { return why == .offline ? .off : .broken }
    return silence == .silent ? .silent : nil
  }
  private var shows: FrameSums.Shows {
    let path: String = native.path
    let now = FrameSums.Now(
      path: path, isKnown: native.whose != nil, hasSpoken: native.isNobody && native.hasSpoken, hasAny: !native.papers.isEmpty, hasWayIn: native.wayIn != nil, hasPaper: native.papers[path] != nil, isNone: native.isNone(path),
      isAway: FrameSums.isAway(native.without), isTroubled: trouble != nil, isTouched: native.isTouched)
    return FrameSums.shows(now)
  }
  private var covers: Bool { shows == .pages }
  /// The world in a ride is what’s seen. What opens over it is still one of the app’s own sheets.
  private var isRideSeen: Bool { isWeb && native.path == FrameSums.world && cover == .none }
  private var wayIn: Paper? { shows == .wayIn ? native.wayIn : nil }
  /// (they’re in, and still where they signed in: most often only for the moment before Today’s there)
  private var isStep: Bool { native.whose != nil && FrameSums.isStep(native.path) }
  private var isWeb: Bool { shows == .web && (isBare || !isStep && (native.whose != nil || native.lakeIn != nil)) }
  private enum Cover: Equatable { case none, all, page(Set<LockArea>) }
  /// What’s locked, where the app’s own pages aren’t what shows: over all of it, if the web page can’t be trusted to know; or over the web page, where that’s what’s seen. Over the way in, and where
  /// there’s nothing of anybody’s to show, there’s nothing to cover.
  private var cover: Cover {
    if shows == .trouble || wayIn != nil { return .none }
    if locks.coversAll { return .all }
    guard shows == .web else { return .none }
    let its = locks.shut(on: native.path).union(locks.webAreas.intersection(locks.state.shut))
    return its.isEmpty ? .none : .page(its)
  }
  /// The web page is see-through, so the lake and its frost are behind it as they are behind the app’s own.
  private var isUnder: Bool { native.isClear && shows != .trouble }
  /// Whether the page has yet to speak, with somebody here to notice.
  private struct Word: Equatable {
    let isAwaited: Bool
    let tries: Int
  }
  private var word: Word { Word(isAwaited: !native.hasSpoken && !isHeld && phase == .active && web.state != .trouble(.offline) && web.state != .trouble(.broken), tries: stage.tries) }
  /// Something’s locked, and the page is up and hasn’t said that it knows. What it says is put aside till it does, so nothing’s counted as late, nor said to be: it’s all covered instead, once it’s had long enough (`locks.late`).
  private var isHeld: Bool { !locks.state.trusts && web.state == .up }
  private var awaits: Bool { isHeld && phase == .active }
  /// Nobody’s known to be here, and it’s the page that they’re waiting for.
  private var isOpening: Bool { shows == .opening && !isHeld }

  var body: some View {
    if let paper = Gallery.paper {
      GalleryScreen(paper: paper, native: native)
    } else {
      window
    }
  }

  private var window: some View {
    shown
      // (a sheet, or what’s over the whole screen: pictures and maps)
      .modifier(WholeOver(native: native, covers: covers || isRideSeen))
      .environment(native)
      .environment(Stage.shared)
      .onChange(of: isUnder, initial: true) { _, now in web.clear(now) }
      .onChange(of: trouble, initial: true) { _, now in
        if stage.trouble != now { stage.trouble = now }
        if let now, covers { AccessibilityNotification.Announcement(LateSums.note(now, from: nil, now: Date()).bold).post() }
      }
      .onChange(of: line.isCut, initial: true) { _, now in if stage.isCut != now { stage.isCut = now } }
      .sensoryFeedback(.impact(weight: .light), trigger: locks.opened.times)
      .onChange(of: locks.opened) { _, now in AccessibilityNotification.Announcement(now.said).post() }
      // (once, wherever it’s shown)
      .onChange(of: native.said) { _, now in if let now, covers { AccessibilityNotification.Announcement(now.text).post() } }
      .modifier(FrameMoves(shows: shows, still: still))
      .onChange(of: covers, initial: true) { _, now in
        if now {
          began = true
          Nimble.shared.opened()
        }
        Nimble.shared.watch(Screen.window)
        // (a field in the one that’s going keeps the keyboard up otherwise)
        Screen.window?.endEditing(true)
      }
      // (what’s pressed there first is what asks for a passkey, which it’s ready for by then)
      .onChange(of: wayIn != nil, initial: true) { _, now in if now { web.attend() } }
      .onChange(of: native.papers.isEmpty) { _, none in
        if none, native.whose == nil {
          began = false
          Stage.shared.clear()
        }
      }
      .onChange(of: isWeb) { _, now in if now { FrameCounts.web(native.whose == nil || isStep ? "signing in" : native.path == FrameSums.world ? "the world in a ride" : "put away") } }
      .task(id: shows == .web) { await bares() }
      .task(id: isOpening) {
        isStuck = false
        guard isOpening else { return }
        try? await Task.sleep(nanoseconds: Self.long(LateSums.late))
        if !Task.isCancelled { isStuck = true }
      }
      // (there, and told that something’s shut, and not a word that it knows: nothing of it can be shown, and they’re told why)
      .task(id: awaits) {
        guard awaits else { return }
        try? await Task.sleep(nanoseconds: Self.long(LateSums.late))
        if !Task.isCancelled { locks.late() }
      }
      .task(id: word) { await listens() }
  }

  private var shown: some View {
    ZStack {
      if isUnder { Backdrop(scene: native.papers["/"]?.scene ?? native.lakeIn, look: native.whose == nil && native.lakeIn != nil ? .full : .plain, rests: shows != .web) }
      WebScreen(web: web, isCovered: !isWeb, isClear: isUnder)
      // (the world’s the web page’s, and what’s over it is the app’s own. Once this isn’t there the page shows the engine’s)
      if let over = ride.over, RideOverSums.shows(over, isWeb: isWeb, path: native.path, world: FrameSums.world, isCovered: cover != .none) {
        RideGlass(over: over) { id, value in native.press(ride: id, value: value) }.transition(.opacity)
      }
      // (with all of it covered none of them’s there at all: hidden, its menu could still be found by whatever reads for somebody)
      if began || covers, cover != .all {
        OwnPages(native: native, shows: covers)
          // (somebody else: nothing the last person had opened or typed stays)
          .id(native.whose ?? "")
          .opacity(covers ? 1 : 0)
          .allowsHitTesting(covers)
          .accessibilityHidden(true, isEnabled: !covers)
      }
      if shows == .opening || shows == .web && !isWeb { OpeningSky(late: opening) { stage.again() }.transition(.opacity) }
      if shows == .trouble { OfflineScreen(why: whole, isSeen: true) { stage.again() }.transition(.opacity) }
      if let wayIn { WayFirst(paper: wayIn, native: native).transition(.opacity) }
      switch cover {
      case .none: EmptyView()
      case .all: LockFace(areas: locks.state.shut, isAll: true).ignoresSafeArea().transition(LockFace.goes)
      case .page(let areas): LockFace(areas: areas, back: { native.open("/") }).ignoresSafeArea().transition(LockFace.goes)
      }
    }
  }

  /// Nobody’s known to be here, and it’s been so long that there’s something to say.
  private var opening: LateWhy? { isOpening && (silence == .late || isStuck) ? .late : nil }
  private var whole: LateWhy {
    switch trouble {
    case .off: return .off
    case .silent: return .silent
    default: return .broken
    }
  }

  private func bares() async {
    guard shows == .web else {
      isBare = false
      return
    }
    try? await Task.sleep(nanoseconds: 600_000_000)
    if !Task.isCancelled { isBare = true }
  }
  /// How long the page has to speak. (A test says when it does, which on a slow Mac may be long after)
  private static func long(_ seconds: Double) -> UInt64 {
    #if DEBUG
      if Pretend.isAwaited { return 300_000_000_000 }
    #endif
    return UInt64(seconds * 1_000_000_000)
  }
  private func listens() async {
    if silence != .none { silence = .none }
    guard word.isAwaited else { return }
    try? await Task.sleep(nanoseconds: Self.long(LateSums.late))
    if Task.isCancelled { return }
    silence = .late
    try? await Task.sleep(nanoseconds: Self.long(LateSums.silent - LateSums.late))
    if !Task.isCancelled { silence = .silent }
  }
}

/// What’s over everything else until they’re in: its first page, and then a step at a time.
private struct WayFirst: View {
  let paper: Paper
  let native: Native

  var body: some View {
    ZStack {
      if paper.way == nil { SignInPage(paper: paper) { native.enter($0) }.transition(.opacity) } else {
        WayInPage(paper: paper, press: { native.enter($0) }, type: { native.enter($0, value: $1) }).transition(.opacity)
      }
    }
    .animation(.easeInOut(duration: 0.3), value: paper.way == nil)
  }
}

/// How one gives way to another.
private struct FrameMoves: ViewModifier {
  let shows: FrameSums.Shows
  let still: Bool

  func body(content: Content) -> some View {
    content
      .animation(.easeInOut(duration: still ? 0.12 : 0.25), value: shows == .pages)
      .animation(.easeInOut(duration: 0.25), value: shows == .opening)
      .animation(.easeInOut(duration: 0.25), value: shows == .trouble)
      .animation(.easeInOut(duration: still ? 0.15 : 0.5), value: shows == .wayIn)
  }
}

/// Whether the phone has a connection of any kind, as it knows itself.
@MainActor @Observable final class LineWatch {
  static let shared = LineWatch()

  private(set) var isCut = false
  @ObservationIgnored private let its = NWPathMonitor()

  private init() {
    its.pathUpdateHandler = { [weak self] path in
      let now: Bool = path.status == .unsatisfied
      Task { @MainActor in if let self, self.isCut != now { self.isCut = now } }
    }
    its.start(queue: .main)
  }
}

/// How often the web page has been seen, and what couldn’t be shown, since the app was opened: it goes with how fast it is here, where they’ve asked to send that. Never what was on a page, nor which of them it was.
@MainActor enum FrameCounts {
  private static var all: [String: Int] = [:]
  static func web(_ why: String) { all["the web page, \(why)", default: 0] += 1 }
  static func late(_ why: LateWhy, at path: String) { all["\(why.rawValue), \(PaceSums.shape(path))", default: 0] += 1 }
  static var says: [String] { all.isEmpty ? [] : ["Not there: " + all.sorted { $0.key < $1.key }.map { "\($0.key) \($0.value)" }.joined(separator: "; ")] }
}

/// The first thing seen: a sky, and never a white page.
private struct OpeningSky: View {
  /// It’s taken so long that there’s something to say, and to press.
  let late: LateWhy?
  let again: () -> Void

  var body: some View {
    if let late { OfflineScreen(why: late, isSeen: true, again: again) } else {
      ZStack {
        SkyPicture(sky: HourSky.at(Date())).ignoresSafeArea()
        ProgressView().controlSize(.large).tint(Color.white).accessibilityLabel("Opening InFlite")
      }
      .environment(\.colorScheme, .dark)
      .background { StatusSky() }
    }
  }
}

private struct StatusSky: View {
  var body: some View {
    Color.clear
      .onAppear { StatusWords.shared.use(white: true, by: "opening") }
      .onDisappear { StatusWords.shared.use(white: false, by: "opening") }
  }
}

/// One made-up page, by itself.
private struct GalleryScreen: View {
  let paper: Paper
  let native: Native
  @State private var isReady = false
  private var isOver: Bool {
    #if DEBUG
      return Gallery.over != nil
    #else
      return false
    #endif
  }

  var body: some View {
    ZStack {
      Look.ground.ignoresSafeArea()
      if paper.at == NativePaths.wayIn { WayFirst(paper: paper, native: native) } else if isReady, !isOver { OwnPages(native: native, shows: true) }
      #if DEBUG
        if isOver { GalleryRide() }
        if !Gallery.others.isEmpty || UserDefaults.standard.bool(forKey: "IFHeard") || paper.at == NativePaths.wayIn || !NativePaths.isMade(paper.at) { HeardWords(heard: Gallery.heard) }
      #endif
    }
    .modifier(WholeOver(native: native, covers: true))
    .environment(native)
    .environment(Stage.shared)
    // (what’s locked isn’t taken: it’s said again as it opens, as the web page would)
    .onChange(of: Locks.shared.opened.times) { _, _ in for its in [paper] + Gallery.others where native.papers[its.at] == nil { native.take(its) } }
    .onChange(of: native.stale) { _, now in for its in [paper] + Gallery.others where now.contains(its.at) { native.take(its) } }
    .onAppear {
      // (what’s over a page has one under it)
      if paper.at == NativePaths.over { native.at("/library") } else { native.at(paper.at) }
      native.take(paper)
      for other in Gallery.others { native.take(other) }
      #if DEBUG
        for paper in [paper] + Gallery.others { for its in Gallery.pictures(paper) { native.take(picture: its.data, its.key) } }
        for paper in [paper] + Gallery.others { Gallery.bigs(paper) }
        // (`kept-off`, and so on: what’s said over a page that’s as it was kept)
        let name: String = UserDefaults.standard.string(forKey: "IFGallery") ?? ""
        if name.hasPrefix("kept-") { Stage.shared.trouble = LateTrouble(rawValue: String(name.dropFirst(5))) }
      #endif
      isReady = true
    }
    #if DEBUG
      .task { if Strain.isOn { await Strain.run() } }
      // (what’s been said so far, open over its page for its picture)
      .task {
        guard UserDefaults.standard.string(forKey: "IFGallery") == "talk-6" else { return }
        try? await Task.sleep(nanoseconds: 1_200_000_000)
        if !Task.isCancelled { MindSoFar.shared.isOpen = true }
      }
      // (a message that’s held. A test holds it itself, as it does the next)
      .task {
        guard UserDefaults.standard.string(forKey: "IFGallery") == "chat-held", !UserDefaults.standard.bool(forKey: "IFHeard") else { return }
        try? await Task.sleep(nanoseconds: 1_200_000_000)
        let said = native.paper?.parts.compactMap { part -> TalkPart.Said? in if case .talk(let talk) = part.what { talk.items.first { $0.marks != nil } } else { nil } }.first
        if !Task.isCancelled, let said { TalkHolds.shared.hold(said, on: native.path) }
      }
      // (and where a figure’s from)
      .task {
        guard UserDefaults.standard.string(forKey: "IFGallery") == "mind-held", !UserDefaults.standard.bool(forKey: "IFHeard") else { return }
        try? await Task.sleep(nanoseconds: 1_200_000_000)
        if !Task.isCancelled, let mind = native.papers["/ask"]?.mind, let first = mind.holds.first { MindHolds.shared.hold(first, on: mind) }
      }
    #endif
  }
}

#if DEBUG
  /// What was pressed last, for a test to read.
  private struct HeardWords: View {
    @ObservedObject var heard: Gallery.Heard

    var body: some View {
      Text(heard.last).font(.system(size: 6)).foregroundStyle(Color.gray).accessibilityIdentifier("heard")
        .frame(maxHeight: .infinity, alignment: .top).allowsHitTesting(false).ignoresSafeArea()
    }
  }
#endif
