import Accessibility
import SwiftUI

/// A page that isn’t there: on its way, slow, with no connection to bring it by, or not to be had. Its own picture in grey, and what’s wrong over that, with the menu and Back as they
/// always are. It’s this that shows, and never the web page (Sums/LateSums.swift has when, and every word).
struct LatePage: View {
  let path: String
  /// What the web page says of it, where that’s only that it isn’t there.
  var paper: Paper?
  /// It’s over the lake, which is picture enough.
  var isFull = false
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.scenePhase) private var phase
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still
  /// How long it’s been, to the last moment there was something new to say.
  @State private var seconds: Double = 0
  @State private var isDrawn = false

  private struct Waits: Equatable {
    let tries: Int
    let isHere: Bool
    let isHeld: Bool
  }
  /// Something’s locked, and the web page hasn’t said that it knows: none of what it says is drawn till it does, so there’s nothing to count.
  private var isHeld: Bool { !Locks.shared.state.trusts }
  private var why: LateWhy {
    if let made = Self.made { return made }
    return LateSums.why(after: seconds, trouble: stage.trouble, isNone: native.isNone(path), isCut: stage.isCut, isHeld: isHeld, stands: paper?.standsAs)
  }
  /// (for its pictures, `-IFGallery stand-late` and the like: each as it is from the first)
  private static let made: LateWhy? = {
    #if DEBUG
      let name: String = UserDefaults.standard.string(forKey: "IFGallery") ?? ""
      if name.hasPrefix("stand-") { return LateWhy(rawValue: String(name.dropFirst(6))) }
    #endif
    return nil
  }()
  /// The web page’s own words, where it has some: it may know more of why.
  private var words: StandWords? {
    guard var its = LateSums.words(why) else { return nil }
    if paper?.standsAs != nil, let text = paper?.standsSaid {
      let said = LateSums.said(text)
      its.title = said.title
      its.more = said.more
    }
    return its
  }
  private var name: String? {
    if let title = paper?.title, !title.isEmpty { return title }
    return LateSums.name(path)
  }

  var body: some View {
    let words = words
    ZStack(alignment: .top) {
      if !isFull { Ghosts(kind: LateSums.ghost(path), hasWords: words != nil, isShort: type.isAccessibilitySize).opacity(isDrawn ? 1 : 0) }
      if let words {
        ScrollView {
          LateSaid(words: words, place: paper?.standsActs.first(where: { $0.href != nil }), path: path, isFull: isFull, again: again)
            .padding(.top, isFull ? 96 : Ghosts.words)
            .frame(maxWidth: .infinity)
        }
        .scrollBounceBehavior(.basedOnSize)
        .transition(.opacity)
      } else {
        Color.clear.contentShape(Rectangle()).accessibilityElement().accessibilityLabel("Opening").accessibilityAddTraits(.updatesFrequently)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .overlay(alignment: .top) { if !isFull, let name { LateName(name: name, isBeside: LateSums.isBeside(path)).offset(y: -PageTop.tall) } }
    .animation(.easeOut(duration: still ? 0.12 : 0.3), value: words)
    .task(id: Waits(tries: stage.tries, isHere: phase != .background, isHeld: isHeld)) { await waits() }
    .onChange(of: why) { _, now in if shows, now != .waits, now != .slow { FrameCounts.late(now, at: path) } }
    .onChange(of: words?.title) { _, now in if let now, shows { AccessibilityNotification.Announcement(now).post() } }
  }

  /// Counted from when they can see it, and the web page could bring it: a phone that’s been in a pocket hasn’t kept anybody waiting.
  private func waits() async {
    seconds = 0
    guard phase != .background else { return }
    if !isDrawn {
      // (most come at once: nothing flashes up for those)
      try? await Task.sleep(nanoseconds: 350_000_000)
      if Task.isCancelled { return }
      withAnimation(.easeOut(duration: 0.25)) { isDrawn = true }
    }
    if isHeld { return }
    var was: Double = 0.35
    for step in LateSums.steps {
      try? await Task.sleep(nanoseconds: UInt64(max(0, step - was) * 1_000_000_000))
      if Task.isCancelled { return }
      was = step
      seconds = step
    }
  }
  /// What the web page offers, where it’s said that it can’t be had; or all of it from the beginning.
  private func again() {
    if paper?.standsAs != nil, let its = paper?.standsActs.first(where: { $0.href == nil }) { native.press(its) } else { stage.again() }
  }
}

/// What the page is called, where the page’s own title would be, as it has none yet.
private struct LateName: View {
  let name: String
  let isBeside: Bool

  var body: some View {
    // (16, Back itself and the gap after it, as PageTop has them)
    if isBeside { DeepTitle(title: name, says: nil).padding(.leading, 72).padding(.trailing, 16).frame(height: PageTop.tall).dynamicTypeSize(...DynamicTypeSize.xxLarge) } else { middle }
  }
  private var middle: some View {
    Text(name)
      .font(.body.weight(.semibold))
      .lineLimit(1)
      .padding(.horizontal, 20)
      .frame(minHeight: 44)
      .glass(22)
      .padding(.horizontal, 76)
      .frame(height: PageTop.tall)
      .dynamicTypeSize(...DynamicTypeSize.xxLarge)
      .accessibilityAddTraits(.isHeader)
  }
}

/// What’s wrong, what to do, and the one thing to press. Over the lake it’s on glass, as it couldn’t always be read there.
private struct LateSaid: View {
  let words: StandWords
  /// The way back, as the web page has it.
  let place: Act?
  let path: String
  let isFull: Bool
  let again: () -> Void
  @Environment(Native.self) private var native
  @ScaledMetric(relativeTo: .title2) private var large: CGFloat = 26
  @ScaledMetric(relativeTo: .body) private var small: CGFloat = 18

  var body: some View {
    if isFull { inside.padding(24).frame(maxWidth: 400).glass(28).environment(\.onCard, true).padding(.horizontal, 20) } else { inside.padding(.horizontal, 32) }
  }
  private var inside: some View {
    VStack(spacing: 0) {
      Text(words.title)
        .font(.system(size: large, weight: .bold))
        .foregroundStyle(Ink.main)
        .accessibilityAddTraits(.isHeader)
        .accessibilityIdentifier("late")
      if !words.more.isEmpty {
        Text(words.more)
          .font(.system(size: small))
          .foregroundStyle(Ink.soft)
          .padding(.top, 3)
      }
      if words.again { LateButton(label: "Try again", does: again).padding(.top, 20) } else if words.place { LateButton(label: back.label, does: { native.open(back.href) }).padding(.top, 20) }
    }
    .multilineTextAlignment(.center)
    .fixedSize(horizontal: false, vertical: true)
  }
  private var back: (label: String, href: String) {
    if let place, let href = place.href { return (place.label, href) }
    let its = LateSums.place(path)
    return ("Go to \(its.label)", its.href)
  }
}

/// One of Fitness’s or Library’s own pages that couldn’t be read, in its place in the bar.
struct PieceLost: View {
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage

  var body: some View {
    LateSaid(words: LateSums.lost, place: nil, path: native.path, isFull: false, again: { stage.again() })
      .frame(maxWidth: .infinity)
      .padding(.top, 80)
  }
}

struct LateButton: View {
  let label: String
  let does: () -> Void
  @Environment(\.onCard) private var onCard

  var body: some View {
    Button(action: does) {
      let its = Text(label)
        .font(.body.weight(.semibold))
        .foregroundStyle(Ink.main)
        .padding(.horizontal, 26)
        .padding(.vertical, 10)
        .frame(minHeight: 46)
      // (glass never goes on glass)
      if onCard { its.background(Ink.fill, in: Capsule()).contentShape(Capsule()) } else { its.glass(23, live: true) }
    }
    .buttonStyle(Pressing())
  }
}

/// Over a page that was kept: what’s wrong, and when what they’re reading is from. It stays for as long as that’s so.
struct TroubleNote: View {
  let trouble: LateTrouble
  let from: Date?
  @Environment(Stage.self) private var stage

  var body: some View {
    let its = LateSums.note(trouble, from: from, now: Date())
    HStack(spacing: 8) {
      (Text(its.bold).fontWeight(.bold) + Text(its.rest.isEmpty ? "" : " \(its.rest)"))
        .font(.callout.weight(.medium))
        .foregroundStyle(Ink.main)
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityIdentifier("trouble")
      // (with no connection it tries again by itself, as one comes back)
      if trouble != .off {
        Button { stage.again() } label: {
          Text("Try again")
            .font(.callout.weight(.bold))
            .foregroundStyle(Ink.main)
            .padding(.horizontal, 10)
            .frame(minWidth: Look.tap, minHeight: Look.tap)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
      }
    }
    .padding(.leading, 20)
    .padding(.trailing, trouble == .off ? 20 : 8)
    .frame(minHeight: 46)
    .glass(23)
    .frame(maxWidth: 460)
    .padding(.horizontal, 20)
    .accessibilityElement(children: .contain)
  }
}
