import Accessibility
import SwiftUI
import UIKit

/// The whole window. The web page is always in it and always running; the app’s own pages go over it where there are any.
struct NativeScreen: View {
  @ObservedObject private var web: Web
  private let native: Native
  private let locks = Locks.shared
  /// The page they asked to see all of.
  private var whole: String? { Stage.shared.whole }
  /// The page that was too long coming, so the web’s own shows for it: only till it comes.
  @State private var late: String?
  /// The app’s own pages have been shown since anyone signed in, so they’re kept ready.
  @State private var began = false
  /// Somebody’s signed in on this phone, as far as it knows before the page says.
  @State private var isKnown = KeptPages.account != nil
  @State private var isSlow = false
  /// The web page is there and hasn’t said a word in all this time, so what’s kept of Today can’t be used: its own can.
  @State private var isMute = false
  @Environment(\.scenePhase) private var phase
  @Environment(\.accessibilityReduceMotion) private var still

  init(web: Web, native: Native) {
    self.web = web
    self.native = native
  }

  private var isTroubled: Bool { if case .trouble = web.state { return true } else { return false } }
  /// The way in, over all of it.
  private var wayIn: Paper? { native.isOn && !isTroubled ? native.wayIn : nil }
  /// What’s open here is locked, so it’s the app’s own cover that shows, whatever the page is doing.
  private var isShut: Bool { locks.isShut(native.path) }
  private var covers: Bool { native.isOn && !isTroubled && (isShut && NativePaths.has(native.path) || whole != native.path && !isMute && (native.paper != nil || native.isComing && late != native.path)) }
  private enum Cover: Equatable { case none, all, page(Set<LockArea>) }
  /// The same cover, where the app’s own pages aren’t what shows: over all of it, if the web page can’t be trusted to know; or over one of its pages that’s locked. Never over what says there’s no connection.
  private var cover: Cover {
    if isTroubled || wayIn != nil { return .none }
    if locks.coversAll { return .all }
    let its = locks.shut(on: native.path).union(covers ? [] : locks.webAreas.intersection(locks.state.shut))
    return covers || its.isEmpty ? .none : .page(its)
  }
  /// The web page is see-through, so the lake and its frost are behind it as they are behind the app’s own.
  private var isUnder: Bool { native.isOn && native.isClear && !isTroubled }
  /// How long the page has to speak, in seconds.
  private static var patience: UInt64 {
    #if DEBUG
      if Pretend.isAwaited { return 300 }
    #endif
    return 12
  }
  private enum Word { case said, away, awaited }
  /// Whether the page has yet to speak, with somebody here to notice.
  private var word: Word { web.state != .up || native.hasSpoken ? .said : phase == .active ? .awaited : .away }
  /// Something’s locked, and the page is up and hasn’t said that it knows.
  private var awaits: Bool { !locks.state.trusts && web.state == .up && phase == .active }
  /// Just opened, and the page hasn’t said who’s here.
  private var opens: Bool {
    // (with nobody known here, that’s until it’s said where it is: it may be the way in, or a page of its own)
    native.isOn && !began && !isSlow && !isTroubled && native.whose == nil && (isKnown ? NativePaths.has(native.path) : !native.hasSpoken)
  }

  var body: some View {
    if let paper = Gallery.paper {
      GalleryScreen(paper: paper, native: native)
    } else {
      window
    }
  }

  private var window: some View {
    ZStack {
      if isUnder { Backdrop(scene: native.papers["/"]?.scene ?? native.lakeIn, look: native.whose == nil && native.lakeIn != nil ? .full : .plain, rests: covers || wayIn != nil) }
      WebScreen(web: web, isCovered: covers || opens || wayIn != nil, isClear: isUnder)
      // (with all of it covered none of them’s there at all: hidden, its menu could still be found by whatever reads for somebody)
      if (began || covers) && native.isOn && cover != .all {
        OwnPages(native: native, shows: covers && wayIn == nil)
          // (somebody else: nothing the last person had opened or typed stays)
          .id(native.whose ?? "")
          .opacity(covers ? 1 : 0)
          .allowsHitTesting(covers && wayIn == nil)
          .accessibilityHidden(true, isEnabled: !covers || wayIn != nil)
      } else if opens {
        OpeningSky().transition(.opacity)
      }
      if let wayIn { SignInPage(paper: wayIn) { native.enter($0) }.transition(.opacity) }
      switch cover {
      case .none: EmptyView()
      case .all: LockFace(areas: locks.state.shut, isAll: true).ignoresSafeArea().transition(LockFace.goes)
      case .page(let areas): LockFace(areas: areas, back: { native.open("/") }).ignoresSafeArea().transition(LockFace.goes)
      }
      if !covers, whole != nil || late != nil, let said = native.said {
        VStack {
          Spacer(minLength: 0)
          SaidView(said: said).padding(.bottom, 84)
        }
      }
    }
    .sheet(isPresented: Binding(get: { covers && native.over != nil }, set: { if !$0, covers { native.shut() } })) {
      if let over = native.over { OverSheet(paper: over).environment(native).environment(Stage.shared) }
    }
    .environment(native)
    .environment(Stage.shared)
    .onChange(of: isUnder, initial: true) { _, now in web.clear(now) }
    .sensoryFeedback(.impact(weight: .light), trigger: locks.opened.times)
    .onChange(of: locks.opened) { _, now in AccessibilityNotification.Announcement(now.said).post() }
    // (once, wherever it’s shown)
    .onChange(of: native.said) { _, now in if let now, covers || whole != nil || late != nil { AccessibilityNotification.Announcement(now.text).post() } }
    .animation(.easeInOut(duration: still ? 0.12 : 0.25), value: covers)
    .animation(.easeInOut(duration: 0.25), value: opens)
    .animation(.easeInOut(duration: still ? 0.15 : 0.5), value: wayIn == nil)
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
    .onChange(of: native.path) { _, now in if Stage.shared.whole != nil, Stage.shared.whole != now { Stage.shared.whole = nil } }
    .onChange(of: native.papers.isEmpty) { _, none in
      if none, native.whose == nil {
        began = false
        isKnown = false
        Stage.shared.clear()
      }
    }
    // (from when the page has said where it is. Until then it’s the web page that’s opening, which has nothing of its own to show yet and may take longer than this: opened
    // where they were or by a link, the page they came for was put aside before it could come, and stayed so. One that’s there and never speaks is `isMute`’s)
    // (nor while all of it’s under a lock the page hasn’t said it knows of: what it says is put aside then, so it’s never late. It was counted all the same, and the web’s own page
    // was what they opened it to)
    .task(id: native.isComing && native.hasSpoken && !locks.coversAll && locks.state.trusts ? native.path : "") {
      if late != nil { late = nil }
      guard native.isComing, native.hasSpoken, !locks.coversAll, locks.state.trusts else { return }
      let path = native.path
      try? await Task.sleep(nanoseconds: 6_000_000_000)
      if !Task.isCancelled, native.isComing, native.path == path, !isShut { late = path }
    }
    // (there, and told that something’s shut, and not a word that it knows: nothing of it can be shown, and they’re told why)
    .task(id: awaits) {
      guard awaits else { return }
      try? await Task.sleep(nanoseconds: Self.patience * 1_000_000_000)
      if !Task.isCancelled { locks.late() }
    }
    .task(id: word) {
      if word == .said, isMute { isMute = false }
      guard word == .awaited, !isMute else { return }
      try? await Task.sleep(nanoseconds: Self.patience * 1_000_000_000)
      if !Task.isCancelled { isMute = true }
    }
    .task(id: web.state == .up) {
      guard web.state == .up else { return }
      try? await Task.sleep(nanoseconds: 6_000_000_000)
      if !Task.isCancelled { isSlow = true }
    }
  }
}

/// The first thing seen: a sky, and never a white page.
private struct OpeningSky: View {
  var body: some View {
    ZStack {
      SkyPicture(sky: HourSky.at(Date())).ignoresSafeArea()
      ProgressView().controlSize(.large).tint(Color.white).accessibilityLabel("Opening InFlite")
    }
    .environment(\.colorScheme, .dark)
    .background { StatusSky() }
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

  var body: some View {
    ZStack {
      Look.ground.ignoresSafeArea()
      if paper.at == NativePaths.wayIn { SignInPage(paper: paper) { native.enter($0) } } else if isReady { OwnPages(native: native, shows: true) }
      #if DEBUG
        if !Gallery.others.isEmpty || UserDefaults.standard.bool(forKey: "IFHeard") || paper.at == NativePaths.wayIn || !NativePaths.isMade(paper.at) { HeardWords(heard: Gallery.heard) }
      #endif
    }
    .sheet(isPresented: Binding(get: { native.over != nil }, set: { if !$0 { native.shut() } })) {
      if let over = native.over { OverSheet(paper: over).environment(native).environment(Stage.shared) }
    }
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
