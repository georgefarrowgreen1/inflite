import SwiftUI

/// The day: what’s said of it, what matters next, and the sun to drag through its hours. The rest is under that.
struct TodayPage: View {
  private let paper: Paper
  @State private var hour: Double?
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows

  init(_ paper: Paper) { self.paper = paper }

  /// What’s first on the page stays over the valley; everything after it comes up by scrolling. Words at the start (a warning is
  /// always the first of them) are under the title.
  private var words: [Part] { Array(paper.parts.prefix { Self.isSaid($0) }) }
  private var next: [Part] {
    let rest = paper.parts.dropFirst(words.count)
    guard let first = rest.first else { return [] }
    guard case .list(let list) = first.what, list.fold == nil, list.rows.count <= 2 else { return Self.isActs(first) ? [first] : [] }
    if let then = rest.dropFirst().first, Self.isActs(then) { return [first, then] }
    return [first]
  }
  private var rest: [Part] { Array(paper.parts.dropFirst(words.count + next.count)) }

  private static func isSaid(_ part: Part) -> Bool { if case .say = part.what { return true } else { return false } }
  private static func isActs(_ part: Part) -> Bool { if case .acts = part.what { return true } else { return false } }

  var body: some View {
    TopScroll(paper: paper) {
      PaperHead(title: paper.title, says: paper.says).padding(.top, 14)
      ForEach(words) { part in PartView(part) }
    } foot: {
      ForEach(next) { part in PartView(part) }
      if let scene = paper.scene, let hours = scene.hours, hours.count > 1 {
        SunSlider(hours: hours, now: scene.now.at, hour: $hour)
      }
    } rest: {
      PaperParts(paper: paper, parts: rest)
    }
    .environment(\.nearHour, hour)
    .onChange(of: hour) { _, now in if shows, stage.hour != now { stage.hour = now } }
    // (an hour pressed in a strip of them moves the sun too)
    .onChange(of: stage.hour) { _, now in if shows, hour != now { hour = now } }
    .onChange(of: shows, initial: true) { _, now in if now { stage.hour = hour } }
  }
}

/// A page over the valley whose first screen has something at its head and something at its foot, with the rest under that.
struct TopScroll<Head: View, Foot: View, Rest: View>: View {
  private let paper: Paper
  private let head: Head
  private let foot: Foot
  private let rest: Rest
  /// Behind the first screen of it, as wide as the phone.
  private let behind: AnyView?

  init(paper: Paper, behind: AnyView? = nil, @ViewBuilder head: () -> Head, @ViewBuilder foot: () -> Foot, @ViewBuilder rest: () -> Rest) {
    self.paper = paper
    self.behind = behind
    self.head = head()
    self.foot = foot()
    self.rest = rest()
  }

  @State private var position = ScrollPosition(edge: .top)
  @State private var offset: Double = 0
  @State private var turned: Double = 0
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    GeometryReader { room in
      ScrollView {
        VStack(spacing: Room.between) {
          VStack(spacing: Room.between) {
            head
            Spacer(minLength: 20)
            foot
          }
          .frame(minHeight: room.size.height)
          .background { behind.frame(width: room.size.width + room.safeAreaInsets.leading + room.safeAreaInsets.trailing) }
          rest
        }
        .padding(.horizontal, Room.side)
        .padding(.bottom, 12)
        .frame(maxWidth: Room.widest)
        .frame(maxWidth: .infinity)
      }
      .scrollIndicators(.hidden)
      .scrollPosition($position)
      .onScrollGeometryChange(for: Double.self) { scroll in
        let end = max(0, scroll.contentSize.height + scroll.contentInsets.top + scroll.contentInsets.bottom - scroll.containerSize.height)
        return (min(end, max(0, Double(scroll.contentOffset.y + scroll.contentInsets.top))) / 12).rounded() * 12
      } action: { _, now in
        offset = now
        tell()
        if shows { turned = stage.reads(to: now, since: turned) }
      }
    }
    .environment(\.paperLook, paper.look)
    .onChange(of: shows, initial: true) { _, _ in tell() }
    .onChange(of: stage.toTop) { _, _ in
      if shows { withAnimation(still ? nil : Animation.page) { position.scrollTo(edge: .top) } }
    }
  }

  private func tell() {
    guard shows else { return }
    let step = (min(1, max(0, offset / 260)) * 10).rounded() / 10
    if stage.veil != step { stage.veil = step }
    if stage.sheetUp != (step > 0.55) { stage.sheetUp = step > 0.55 }
  }
}
