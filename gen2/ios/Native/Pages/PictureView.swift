import AVKit
import SwiftUI
import UIKit
import WebKit

/// What’s over a page: a sheet, or what’s over the whole screen. Pictures and maps are drawn over everything and not presented, so a picture can go back into where it came from, and a sheet can open over it (to share it) and leave it there.
struct WholeOver: ViewModifier {
  let native: Native
  let covers: Bool
  /// It stays under a sheet that’s opened from it.
  @State private var held: Paper?
  private var isOther: Bool { covers && native.over?.wholeScreen == nil }
  /// What it’s over is locked, and so is it: it isn’t there at all, or it’d be over what says so and opens it.
  private var isSeen: Bool { held != nil && covers && !Locks.shared.isShut(native.path) }
  private func waits() {
    Task { @MainActor in
      try? await Task.sleep(for: .milliseconds(700))
      if native.over == nil { held = nil }
    }
  }

  func body(content: Content) -> some View {
    content
      .accessibilityHidden(true, isEnabled: isSeen)
      .overlay {
        if let held, isSeen {
          ZStack { if native.stale.contains(NativePaths.over) { Color.black.ignoresSafeArea() } else { WholeScreen(paper: held) } }
            .transition(.opacity)
        }
      }
      .modifier(AskedOver(native: native, isOn: isOther))
      .onChange(of: native.over, initial: true) { was, now in
        if let now {
          if now.wholeScreen != nil { held = now }
        } else if held != nil {
          // (a sheet that was over it has been pulled away: the page says what’s under that in a moment, and it’s there all the while)
          if was != nil, was?.wholeScreen == nil, native.whose != nil { waits() } else { held = nil }
        }
      }
  }
}

private struct WholeScreen: View {
  let paper: Paper

  var body: some View {
    if let whole = paper.wholeScreen {
      switch whole.its {
      case .view(let p): PictureView(id: whole.id, part: p, acts: paper.acts ?? [])
      case .ground(let p): MapPage(title: paper.title, part: p)
      default: EmptyView()
      }
    }
  }
}

/// Every picture and film in InFlite, whatever it’s from: on black, edge to edge. Pinched or pressed twice to come closer, swept to the next, pressed for its buttons to go, and pulled down to put it away, back into where it came from.
struct PictureView: View {
  let id: String
  let part: ViewedPart
  let acts: [Act]
  @State private var on: String?
  @State private var pulled = CGSize.zero
  @State private var isBare = false
  @State private var isNear = false
  /// 0 where it came from, 1 over the whole screen.
  @State private var open = 0.0
  @State private var from: CGRect?
  @State private var began: String
  /// The one the page was last told of: it may be a moment behind.
  @State private var told: String
  @State private var isLeaving = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityVoiceOverEnabled) private var hears

  init(id: String, part: ViewedPart, acts: [Act]) {
    self.id = id
    self.part = part
    self.acts = acts
    _on = State(initialValue: part.at)
    _began = State(initialValue: part.at)
    _told = State(initialValue: part.at)
  }

  private var item: ViewedPart.Item { part.items.first { $0.id == on } ?? part.items[part.index] }
  /// What can be done is with the one that’s looked at, and not still with the last.
  private var isSaid: Bool { part.at == item.id }
  private var showsBits: Bool { (!isBare || hears) && pulled == .zero && open > 0.99 }

  var body: some View {
    GeometryReader { space in
      let size = space.size
      ZStack {
        Color.black.opacity(open * (1 - WholeSums.gone(Double(pulled.height), high: Double(size.height)))).ignoresSafeArea()
        leaves(size)
          .scaleEffect(scale(size))
          .offset(offset(size, top: space.frame(in: .global).origin))
          .opacity(from == nil || still ? open : min(1, open * 4))
      }
      .frame(width: size.width, height: size.height)
    }
    .ignoresSafeArea()
    // (put away they aren’t there at all: one that only can’t be seen is still found by what reads the page)
    .overlay(alignment: .top) { if showsBits { top.transition(.opacity) } }
    .overlay(alignment: .bottom) { if showsBits { foot.transition(.opacity) } }
    .animation(still ? nil : .easeOut(duration: 0.18), value: showsBits)
    .environment(\.colorScheme, .dark)
    .background { KeyWays(back: { close() }) }
    .accessibilityElement(children: .contain)
    .accessibilityAddTraits(.isModal)
    .accessibilityAction(.escape) { close() }
    .onAppear {
      StatusWords.shared.use(white: true, by: "whole")
      from = still ? nil : Stage.shared.from?.rect
      // (it’s taken once: what’s pressed on the page after isn’t this)
      Stage.shared.from = nil
      withAnimation(still ? .easeOut(duration: 0.12) : .spring(duration: 0.34, bounce: 0.06)) { open = 1 }
    }
    .onDisappear {
      StatusWords.shared.use(white: false, by: "whole")
      // (a film’s a large file, and what’s seen once isn’t to be found again)
      Wholes.shared.drop(part.items.compactMap(\.film) + (part.once == true ? part.items.compactMap(\.pic) : []))
    }
    .onChange(of: on) { _, now in
      if isNear { isNear = false }
      guard let now, now != told else { return }
      told = now
      native.press(id, value: now)
    }
    .onChange(of: part.items.map(\.id)) { _, now in
      guard let its = on, !now.contains(its) else { return }
      told = part.at
      on = part.at
    }
  }

  private func leaves(_ size: CGSize) -> some View {
    ScrollView(.horizontal) {
      LazyHStack(spacing: 0) {
        ForEach(part.items) { its in
          PictureLeaf(id: id, item: its, isOn: its.id == on, once: part.once == true, tapped: { isBare.toggle() }, near: { if its.id == on { isNear = $0 } })
            .frame(width: size.width, height: size.height)
            .accessibilityHidden(true, isEnabled: its.id != item.id)
        }
      }
      .scrollTargetLayout()
    }
    .scrollTargetBehavior(.paging)
    .scrollIndicators(.hidden)
    .scrollPosition(id: $on)
    .scrollDisabled(part.items.count < 2)
    .gesture(PullAway(isOn: !isNear && !isLeaving, moved: { pulled = $0 }, ended: { speed in
      if WholeSums.shuts(Double(pulled.height), speed: speed) { close() } else { withAnimation(still ? nil : .spring(duration: 0.3, bounce: 0.12)) { pulled = .zero } }
    }))
  }

  // MARK: Where it is, on its way

  /// How large the picture is as it’s first shown: all of it in view.
  private func fit(_ size: CGSize) -> CGSize {
    let shape = CGFloat(max(0.05, item.shape ?? (from.map { Double($0.width / max(1, $0.height)) } ?? 1)))
    let wide = min(size.width, size.height * shape)
    return CGSize(width: max(1, wide), height: max(1, wide / shape))
  }
  private func scale(_ size: CGSize) -> CGFloat {
    let hand = CGFloat(WholeSums.size(Double(pulled.height), high: Double(size.height)))
    guard open < 1 else { return hand }
    guard let from else { return hand * CGFloat(0.9 + 0.1 * open) }
    let its = fit(size)
    let small = max(from.width / its.width, from.height / its.height)
    return small + (hand - small) * CGFloat(open)
  }
  private func offset(_ size: CGSize, top: CGPoint) -> CGSize {
    guard let from, open < 1 else { return pulled }
    let x = from.midX - top.x - size.width / 2, y = from.midY - top.y - size.height / 2
    return CGSize(width: x + (pulled.width - x) * CGFloat(open), height: y + (pulled.height - y) * CGFloat(open))
  }
  private func close() {
    guard !isLeaving else { return }
    isLeaving = true
    // (another one than they opened goes as it is: where they came from is of the first)
    if on != began { from = nil }
    withAnimation(still ? .easeOut(duration: 0.12) : .spring(duration: 0.3, bounce: 0)) { open = 0 } completion: { native.shut() }
  }

  // MARK: What’s over it

  private var top: some View {
    HStack(spacing: 10) {
      if !acts.isEmpty {
        Menu {
          ForEach(acts) { act in Button(act.label, role: act.kind == .danger ? .destructive : nil) { if isSaid { native.press(act) } } }
        } label: { round("more") }
        .allowsHitTesting(isSaid)
        .accessibilityLabel("What to do with it")
      }
      Spacer()
      if part.items.count > 1 {
        Text("\((part.items.firstIndex { $0.id == on } ?? 0) + 1) of \(part.items.count)").font(.footnote.weight(.semibold).monospacedDigit()).foregroundStyle(Color.white)
          .padding(.horizontal, 12).frame(minHeight: 32).glass(16)
      }
      Spacer()
      Button { close() } label: { round("close") }.buttonStyle(Pressing(small: 0.9)).accessibilityLabel("Close")
    }
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    .padding(.horizontal, 16)
    .padding(.top, 6)
  }
  private func round(_ glyph: String) -> some View {
    Glyph(glyph, size: 18).foregroundStyle(Color.white).frame(width: 46, height: 46).glass(23, live: true).contentShape(Circle())
  }
  @ViewBuilder private var foot: some View {
    if item.film == nil, !item.title.isEmpty || item.text != nil {
      VStack(spacing: 2) {
        if !item.title.isEmpty { Text(item.title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.white) }
        if let text = item.text { Text(text).font(.footnote).foregroundStyle(Color.white.opacity(0.8)) }
      }
      .multilineTextAlignment(.center)
      .lineLimit(3)
      .padding(.horizontal, 18)
      .padding(.vertical, 10)
      .glass(22)
      .padding(.horizontal, 24)
      .padding(.bottom, 10)
      .allowsHitTesting(false)
      // (it’s the picture’s own name as well)
      .accessibilityHidden(true)
    }
  }
}

private struct PictureLeaf: View {
  let id: String
  let item: ViewedPart.Item
  let isOn: Bool
  let once: Bool
  let tapped: () -> Void
  let near: (Bool) -> Void
  @Environment(Native.self) private var native

  private func again() { native.press("\(id):again", value: item.id) }

  var body: some View {
    if let state = item.state { WholeMissing(text: state == .away ? "This needs a connection" : "This couldn’t be opened", again: again) } else if let film = item.film {
      FilmLeaf(film: film, item: item, isOn: isOn, once: once, again: again)
    } else if let pic = item.pic {
      PictureOne(pic: pic, item: item, isOn: isOn, once: once, tapped: tapped, near: near, again: again)
    } else { WholeWait(again: isOn ? again : nil) }
  }
}

private struct PictureOne: View {
  let pic: String
  let item: ViewedPart.Item
  let isOn: Bool
  let once: Bool
  let tapped: () -> Void
  let near: (Bool) -> Void
  let again: () -> Void
  @State private var words = ""

  var body: some View {
    let one = Wholes.shared.one(pic)
    ZStack {
      if let image = one.image {
        PicZoom(image: image, words: $words, reads: !once, tapped: tapped, near: near)
          .accessibilityElement()
          .accessibilityLabel([item.title, item.text].compactMap { $0 }.joined(separator: ", "))
          .accessibilityAddTraits(.isImage)
          .accessibilityActions { if !words.isEmpty { Button("Copy the words") { UIPasteboard.general.string = words } } }
      } else if one.isLost { WholeMissing(text: "This couldn’t be opened", again: again) } else { WholeWait(again: again) }
    }
    // (asked again as it’s come to, as well: one beside it may have been let go of for room)
    .task(id: "\(pic) \(isOn)") { if Wholes.shared.look(pic, isOn: isOn) { again() } }
  }
}

/// On its way: it says so once it’s late, and can be asked for again once it’s very late. What was let go of as something was locked is counted from when that’s opened, as it’s only then that the page can bring it.
struct WholeWait: View {
  let again: (() -> Void)?
  /// The room that’s kept for something to read: it’s grey lines there, as a page that’s on its way is, and not what turns.
  var room: CGFloat?
  @State private var late = 0
  @State private var tries = 0
  @Environment(\.dynamicTypeSize) private var type

  private struct From: Equatable {
    let opened: Int
    let tries: Int
  }

  var body: some View {
    VStack(spacing: room == nil ? 14 : 2) {
      if room == nil { ProgressView().controlSize(.large) }
      if late > 0 { Text("Still on its way").font(.subheadline).multilineTextAlignment(.center) }
      if late > 1, let again {
        Button("Try again") {
          tries += 1
          again()
        }
        .font(.body.weight(.semibold)).foregroundStyle(Glow.words).frame(minWidth: 44, minHeight: 44)
      }
    }
    .padding(.top, room == nil ? 0 : 20)
    .frame(maxWidth: .infinity, minHeight: room ?? 120, alignment: room == nil ? .center : .top)
    .background(alignment: .top) { if let room { WholeLines(room: room, hasWords: late > 0, isLarge: type.isAccessibilitySize) } }
    .task(id: From(opened: Locks.shared.opened.times, tries: tries)) {
      late = 0
      try? await Task.sleep(for: .seconds(LateSums.slow))
      if !Task.isCancelled { late = 1 }
      try? await Task.sleep(for: .seconds(LateSums.late - LateSums.slow))
      if !Task.isCancelled { late = 2 }
    }
  }
}
/// Something to read, in grey, as far down as there’s room kept for it. There’s none of it behind what’s said.
private struct WholeLines: View {
  let room: CGFloat
  let hasWords: Bool
  let isLarge: Bool
  private static let shares: [CGFloat] = [0.44, 0.94, 0.88, 0.96, 0.62]

  private var many: Int { max(1, min(18, Int((room - 12) / 27))) }

  var body: some View {
    GeometryReader { space in
      VStack(alignment: .leading, spacing: 17) {
        ForEach(0..<many, id: \.self) { i in
          RoundedRectangle(cornerRadius: 5, style: .continuous).fill(GhostInk()).frame(width: space.size.width * Self.shares[i % Self.shares.count], height: 10)
            .opacity(hasWords && (isLarge || i < 4) ? 0 : 1)
        }
      }
      .padding(.top, 12)
    }
    .frame(height: room)
    .accessibilityHidden(true)
  }
}
struct WholeMissing: View {
  let text: String
  let again: () -> Void

  var body: some View {
    VStack(spacing: 14) {
      Text(text).font(.body).multilineTextAlignment(.center)
      Button("Try again", action: again).font(.body.weight(.semibold)).foregroundStyle(Glow.words).frame(minWidth: 44, minHeight: 44)
    }
    .padding(24)
    .frame(maxWidth: .infinity, minHeight: 120)
  }
}

/// Down, following the finger: only a pull that’s more down than across begins it, so a sweep to the next is still that.
struct PullAway: UIGestureRecognizerRepresentable {
  let isOn: Bool
  let moved: (CGSize) -> Void
  /// How fast it was let go of, in points a second.
  let ended: (Double) -> Void

  final class Coordinator: NSObject, UIGestureRecognizerDelegate {
    func gestureRecognizerShouldBegin(_ gesture: UIGestureRecognizer) -> Bool {
      guard let pan = gesture as? UIPanGestureRecognizer else { return false }
      let v = pan.velocity(in: nil)
      return v.y > 0 && v.y > abs(v.x) * 1.3
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
      other is UIPanGestureRecognizer && other.view is UIScrollView
    }
  }
  func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }
  func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
    let pan = UIPanGestureRecognizer()
    pan.maximumNumberOfTouches = 1
    pan.delegate = context.coordinator
    pan.isEnabled = isOn
    return pan
  }
  func updateUIGestureRecognizer(_ recognizer: UIPanGestureRecognizer, context: Context) {
    if recognizer.isEnabled != isOn { recognizer.isEnabled = isOn }
  }
  func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
    let by = recognizer.translation(in: nil)
    switch recognizer.state {
    case .began, .changed: moved(CGSize(width: by.x, height: max(0, by.y)))
    case .ended: ended(Double(recognizer.velocity(in: nil).y))
    case .cancelled, .failed:
      moved(.zero)
      ended(0)
    default: break
    }
  }
}

// MARK: - Films

private struct FilmLeaf: View {
  let film: String
  let item: ViewedPart.Item
  let isOn: Bool
  let once: Bool
  let again: () -> Void
  /// One of InFlite’s own addresses, asked for as the page itself would.
  @State private var asked: AVURLAsset?
  @State private var isBroken = false
  @State private var tries = 0

  /// One that’s handed over is made again by the page; any other’s only asked for.
  private func retry() {
    isBroken = false
    asked = nil
    if BigPieces.address(film) == nil { again() } else { tries += 1 }
  }

  var body: some View {
    let address = BigPieces.address(film), one = address == nil ? Wholes.shared.one(film) : nil
    ZStack {
      if isBroken { WholeMissing(text: "This couldn’t be played", again: retry) } else if let asset = asked ?? one?.film.map({ AVURLAsset(url: $0) }) {
        FilmView(asset: asset, name: item.title, isQuiet: item.quiet == true, isOn: isOn, isOnce: once, failed: { isBroken = true })
      } else if one?.isLost == true { WholeMissing(text: "This couldn’t be opened", again: retry) } else { WholeWait(again: retry) }
    }
    .task(id: "\(film) \(isOn) \(tries)") {
      guard let address else {
        if Wholes.shared.look(film, isOn: isOn) { again() }
        return
      }
      guard asked == nil else { return }
      guard let url = URL(string: address, relativeTo: Settings.site)?.absoluteURL, url.host == Settings.site.host, url.scheme == "https" else { return isBroken = true }
      let cookies = await WKWebsiteDataStore.default().httpCookieStore.allCookies().filter { $0.domain.hasSuffix(url.host ?? "-") }
      if !Task.isCancelled { asked = AVURLAsset(url: url, options: [AVURLAssetHTTPCookiesKey: cookies]) }
    }
  }
}

/// Apple’s own player: its captions, its speeds and its ways of going on. It says nothing until it’s asked to where it’s quiet, and then its captions are on, if it has any.
struct FilmView: UIViewControllerRepresentable {
  let asset: AVURLAsset
  let name: String
  let isQuiet: Bool
  let isOn: Bool
  /// It can’t be taken elsewhere: not to a TV, nor to a small window over other apps.
  let isOnce: Bool
  /// It’s gone, or there’s no connection, or it isn’t a film the phone can play.
  let failed: () -> Void

  @MainActor final class Coordinator {
    var url: URL?
    var choosing: Task<Void, Never>?
    var watching: NSKeyValueObservation?
    var failed: (() -> Void)?
  }
  func makeCoordinator() -> Coordinator { Coordinator() }

  func makeUIViewController(context: Context) -> AVPlayerViewController {
    let its = AVPlayerViewController()
    its.view.backgroundColor = .clear
    // (nor one from somewhere that’s ever locked: in a small window it’d go on playing over other apps, once what it’s from was shut)
    its.allowsPictureInPicturePlayback = !isOnce && LockArea.of(path: Native.shared.path).isDisjoint(with: Locks.shared.state.on)
    its.updatesNowPlayingInfoCenter = false
    its.videoGravity = .resizeAspect
    return its
  }
  func updateUIViewController(_ its: AVPlayerViewController, context: Context) {
    let keeper = context.coordinator
    keeper.failed = failed
    if keeper.url != asset.url {
      keeper.url = asset.url
      let item = AVPlayerItem(asset: asset), player = AVPlayer(playerItem: item)
      player.isMuted = isQuiet
      player.allowsExternalPlayback = !isOnce
      player.preventsDisplaySleepDuringVideoPlayback = true
      keeper.watching = item.observe(\.status) { [weak keeper] item, _ in
        Task { @MainActor in if item.status == .failed { keeper?.failed?() } }
      }
      its.player = player
      its.view.accessibilityLabel = name
      if isQuiet { keeper.choosing = Task { await Self.captions(item) } }
    }
    if !isOn { its.player?.pause() } else if its.player?.rate == 0, !isQuiet { try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback) }
  }
  static func dismantleUIViewController(_ its: AVPlayerViewController, coordinator: Coordinator) {
    coordinator.choosing?.cancel()
    coordinator.watching = nil
    its.player?.pause()
    its.player = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }
  /// In their own language, if they’re there in it.
  private static func captions(_ item: AVPlayerItem) async {
    guard let group = try? await item.asset.loadMediaSelectionGroup(for: .legible), !Task.isCancelled else { return }
    let theirs = AVMediaSelectionGroup.mediaSelectionOptions(from: group.options, filteredAndSortedAccordingToPreferredLanguages: Locale.preferredLanguages)
    if let first = theirs.first ?? group.defaultOption { item.select(first, in: group) }
  }
}
