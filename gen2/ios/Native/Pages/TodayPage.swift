import SwiftUI

/// The day, today or any other: what’s said of it, its things along the sun’s way over the lake, and the one that’s next. The sun’s dragged through the hours, and
/// what’s said and what’s next go with it. The rest of the day is under that.
struct TodayPage: View {
  private let paper: Paper
  @State private var hour: Double?
  /// How high the screen is, and how much of its top isn’t the page’s.
  @State private var size = Size()
  /// How far down the words at the top go.
  @State private var head: CGFloat = 0
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  private struct Size: Equatable {
    var high: CGFloat = 844
    var top: CGFloat = 99
  }

  /// Any other day has the same page, and no “now” on it: the sun waits at the hour the page says.
  private var isToday: Bool { paper.at == "/" }

  init(_ paper: Paper) { self.paper = paper }

  var body: some View {
    let day = TodayParts(paper), then = hour.flatMap { day.bead(at: $0) }
    return TopScroll(paper: paper) {
      ZStack(alignment: .top) {
        words(day, then)
        arc(day, then).padding(.top, arcTop)
      }
    } foot: {
      foot(day, then)
    } rest: {
      PaperParts(paper: paper, parts: day.rest)
    }
    .onGeometryChange(for: Size.self) { Size(high: $0.size.height + $0.safeAreaInsets.top + $0.safeAreaInsets.bottom, top: $0.safeAreaInsets.top) } action: { size = $0 }
    .environment(\.nearHour, hour)
    .onChange(of: hour) { _, now in if shows, stage.hour != now { stage.hour = now } }
    // (an hour pressed in a strip of them moves the sun too)
    .onChange(of: stage.hour) { _, now in if shows, hour != now { withAnimation(still ? nil : Animation.page) { hour = now } } }
    // (it’s now again after they’ve been somewhere else)
    .onChange(of: shows) { _, now in if !now, hour != nil { hour = nil } }
  }

  // MARK: - The first screen

  /// The top of the sun’s way is just under a third of the way down the screen, or under the words where they go further.
  private var rise: CGFloat { min(150, max(64, size.high * 0.149)) }
  private var arcTop: CGFloat { max(size.high * 0.308 - SunArc.over - size.top, head + 8) }

  /// Any warning’s under the title, before anything else.
  private func words(_ day: TodayParts, _ then: ArcPart.Bead?) -> some View {
    VStack(spacing: Room.between) {
      TodayHead(title: then?.title ?? paper.title, says: then.map { [$0.time, $0.detail].compactMap { $0 }.joined(separator: ". ") } ?? paper.says)
        .padding(.top, 14)
      ForEach(day.words) { part in PartView(part) }
    }
    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { head = $0 }
  }

  private func arc(_ day: TodayParts, _ then: ArcPart.Bead?) -> some View {
    let scene = paper.scene, skies = scene?.hours ?? []
    return SunArc(
      items: day.beads, skies: skies, up: scene?.up, down: scene?.down, now: scene?.now.at ?? (isToday ? Self.clockNow : 12), celsius: ArcSums.isCelsius(day.warmths, skies),
      then: then.map { "then \($0.title)" }, rise: rise, isToday: isToday, hour: $hour)
  }

  /// With no weather there’s no hour in the page either, so the sun’s where the phone’s own clock has it.
  private static var clockNow: Double {
    let now = Calendar.current.dateComponents([.hour, .minute], from: Date())
    return Double(now.hour ?? 12) + Double(now.minute ?? 0) / 60
  }

  @ViewBuilder private func foot(_ day: TodayParts, _ then: ArcPart.Bead?) -> some View {
    let row = then.map { TodayParts.row($0) } ?? day.card, isAside = then != nil && then?.id != day.next?.id
    if hour != nil { nowButton }
    if let row { NextCard(row: row) }
    if !day.acts.isEmpty {
      // (they’re about what’s next now, so they step back while it’s some other hour)
      ActsRow(acts: day.acts)
        .opacity(isAside ? 0 : 1)
        .allowsHitTesting(!isAside)
        .accessibilityHidden(isAside)
        .animation(.easeInOut(duration: 0.2), value: isAside)
    }
  }

  private var nowButton: some View {
    HStack {
      Spacer(minLength: 0)
      Button { withAnimation(still ? nil : Animation.page) { hour = nil } } label: { Chip(label: isToday ? "Now" : "Whole day", isOn: false) }
        .buttonStyle(Pressing())
        .accessibilityHint(isToday ? "Back to how it is now" : "Back to all of the day")
    }
    .transition(.opacity)
  }
}

/// What a paper for Today has, by where on the page it goes.
private struct TodayParts {
  let words: [Part]
  let beads: [ArcPart.Bead]
  /// What’s next today.
  let next: PaperRow?
  /// What’s in the one card: that, or the day after when there’s nothing more today.
  let card: PaperRow?
  let acts: [Act]
  let rest: [Part]
  /// How warm the page has said it’ll be, by the hour.
  let warmths: [(at: Double, temp: String)]

  init(_ paper: Paper) {
    var left = paper.parts[...], words: [Part] = [], beads: [ArcPart.Bead] = [], next: PaperRow?, acts: [Act] = []
    while let part = left.first, case .say = part.what {
      words.append(part)
      left.removeFirst()
    }
    if let part = left.first, case .arc(let arc) = part.what {
      beads = arc.items
      left.removeFirst()
    }
    if let part = left.first, part.id == "next", case .list(let list) = part.what {
      next = list.rows.first
      left.removeFirst()
    }
    // (what’s to be done about it is under it, and then what can be done now)
    if let its = next?.acts {
      acts = its
      next?.acts = nil
    }
    if let part = left.first, case .acts(let more) = part.what {
      acts += more.acts
      left.removeFirst()
    }
    var rest = Array(left), card = next
    if next == nil, let at = rest.firstIndex(where: { $0.id == "coming" }), case .list(var list) = rest[at].what, !list.rows.isEmpty {
      card = list.rows.removeFirst()
      if list.rows.isEmpty, list.end == nil { rest.remove(at: at) } else { rest[at] = Part(id: "coming", .list(list)) }
    }
    self.words = words
    self.beads = beads
    self.next = next
    self.card = card
    self.acts = acts
    self.rest = rest
    warmths = paper.parts.flatMap { part -> [(at: Double, temp: String)] in
      if case .hours(let hours) = part.what { return hours.items.map { (at: $0.at, temp: $0.temp) } }
      return []
    }
  }

  /// Of the things along the sun’s way, the one that’s next at an hour.
  func bead(at hour: Double) -> ArcPart.Bead? { ArcSums.next(beads.map(\.at), at: hour).map { beads[$0] } }

  static func row(_ bead: ArcPart.Bead) -> PaperRow {
    PaperRow(id: bead.id, title: bead.title, detail: bead.detail, end: bead.time, glyph: bead.glyph, face: bead.face, href: bead.href)
  }
}

/// The title, giving way to another as the sun’s dragged past something.
private struct TodayHead: View {
  let title: String
  let says: String?
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack(alignment: .topLeading) {
      PaperHead(title: title, says: says)
        .id(title)
        .transition(still ? AnyTransition.opacity : AnyTransition.opacity.combined(with: .offset(y: 8)))
    }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: title)
  }
}

/// The one thing that’s next, on glass over the water.
private struct NextCard: View {
  let row: PaperRow
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type
  /// It’s been ticked, until the page says so itself.
  @State private var isDone: Bool?

  var body: some View {
    HStack(spacing: 14) {
      if let tick = row.tick {
        TickButton(on: isDone ?? tick.on, title: row.title) {
          let next = !(isDone ?? tick.on)
          withAnimation(still ? nil : Animation.small) { isDone = next }
          native.press(tick.id, value: next ? "on" : "off")
        }
      }
      if let href = row.href {
        Button { native.open(href) } label: { words.contentShape(Rectangle()) }.buttonStyle(Pressing(small: 0.98)).grows()
      } else {
        words.accessibilityElement(children: .combine)
      }
    }
    .padding(.horizontal, 18)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, minHeight: 78)
    .glass(30, live: row.href != nil)
    .onChange(of: row.tick) { _, _ in isDone = nil }
    .onChange(of: row.id) { _, _ in isDone = nil }
  }

  /// (the glass stays, and what’s on it gives way)
  private var words: some View {
    ZStack {
      inside
        .id(row.id)
        .transition(still ? AnyTransition.opacity : AnyTransition.opacity.combined(with: .offset(y: 8)))
    }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.menu, value: row.id)
  }

  private var inside: some View {
    HStack(spacing: 14) {
      if row.tick == nil {
        if let face = row.face { FaceView(face, size: Room.lead) } else if let glyph = row.glyph { GlyphTile(glyph, size: 38, isLate: row.tone == .late) }
      }
      if type.isAccessibilitySize {
        VStack(alignment: .leading, spacing: 4) {
          titles
          end
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        titles.frame(maxWidth: .infinity, alignment: .leading)
        end
      }
    }
  }

  private var titles: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(row.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main).lineLimit(type.isAccessibilitySize ? nil : 2)
      if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft).lineLimit(type.isAccessibilitySize ? nil : 2) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
  }

  @ViewBuilder private var end: some View {
    if let end = row.end { Text(end).font(.title2.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main).fixedSize() }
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
