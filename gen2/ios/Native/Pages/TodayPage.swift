import SwiftUI

/// The day, today or any other: what’s said of it, the sun on its way over the lake, and a wheel of the day’s things under that. The wheel and the sun move each
/// other, and the light behind goes with them. What there’s to do, and the rest, is under the wheel.
struct TodayPage: View {
  private let paper: Paper
  private let day: TodayParts
  @State private var hour: Double?
  /// The screen, how much of its top isn’t the page’s, and whether it’s high enough for a wheel.
  @State private var size = Size()
  /// How far down the words at the top go, and all that stays over the wheel.
  @State private var words: CGFloat = 0
  @State private var head: CGFloat = 0
  @State private var position: ScrollPosition
  /// How far the page is scrolled, in steps, and where they last turned round.
  @State private var offset: Double = 0
  @State private var turned: Double = 0
  /// The sun’s in their hand, so the wheel follows it and not the other way about.
  @State private var holds = false
  /// They’ve turned the wheel, or the sun: until then it’s at rest, wherever that is.
  @State private var moved = false
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.verticalSizeClass) private var tall

  private struct Size: Equatable {
    var high: CGFloat = 844
    var top: CGFloat = 99
  }

  init(_ paper: Paper) {
    self.paper = paper
    let day = TodayParts(paper)
    self.day = day
    _position = State(initialValue: ScrollPosition(y: CGFloat(day.rest) * WheelRow.high))
  }

  /// Any other day has the same page, and no “now” on it: the sun waits at the hour the page says.
  private var isToday: Bool { paper.at == "/" }
  /// With the largest words, or on its side, there’s no room for one: it’s a list, and all of the page scrolls.
  private var isWheel: Bool { !day.rows.isEmpty && !type.isAccessibilitySize && tall != .compact && head < size.high * 0.66 }
  /// How far the page goes before the wheel’s at its end.
  private var end: CGFloat { isWheel ? CGFloat(day.rows.count - 1) * WheelRow.high : 0 }
  private var rest: CGFloat { isWheel ? CGFloat(day.rest) * WheelRow.high : 0 }
  /// The row that’s under the sun.
  private var on: Int { isWheel ? min(day.rows.count - 1, max(0, Int((offset / Double(WheelRow.high)).rounded()))) : day.rest }

  var body: some View {
    GeometryReader { room in
      ScrollView { laid(room.size.height) }
        .scrollIndicators(.hidden)
        .scrollPosition($position)
        .scrollTargetBehavior(WheelStops(rows: isWheel ? day.rows.count : 0))
        // (in steps, as the window’s told of each: fine ones along the wheel, for the light, and then coarse)
        .onScrollGeometryChange(for: Double.self) { [end] scroll in
          let far = max(0, scroll.contentSize.height + scroll.contentInsets.top + scroll.contentInsets.bottom - scroll.containerSize.height)
          let y = min(Double(far), max(0, Double(scroll.contentOffset.y + scroll.contentInsets.top))), step = y <= Double(end) ? 2.0 : 12.0
          return (y / step).rounded() * step
        } action: { was, now in
          offset = now
          tell()
          follow(was, now)
        }
        .onScrollPhaseChange { was, now in
          if now == .interacting { moved = true }
          // (it’s come to rest between two)
          if now == .idle, was == .decelerating || was == .interacting { settle() }
        }
    }
    .onGeometryChange(for: Size.self) { Size(high: $0.size.height + $0.safeAreaInsets.top + $0.safeAreaInsets.bottom, top: $0.safeAreaInsets.top) } action: { size = $0 }
    .environment(\.paperLook, paper.look)
    .sensoryFeedback(.selection, trigger: on) { _, _ in shows && moved && isWheel }
    .onChange(of: hour) { _, now in if shows, stage.hour != now { stage.hour = now } }
    // (an hour pressed in a strip of them moves the sun too. The wheel’s out of sight by then)
    .onChange(of: stage.hour) { _, now in if shows, hour != now { withAnimation(still ? nil : Animation.page) { hour = now } } }
    // (it’s now again after they’ve been somewhere else)
    .onChange(of: shows, initial: true) { _, now in
      // (it begins with the wheel turned to now: where there’s no wheel, that’s only part of the way down)
      if now, !moved, !isWheel { goBack(quietly: true) }
      if now { tell() } else if hour != nil { goBack(quietly: true) }
    }
    .onChange(of: stage.toTop) { _, _ in if shows { goBack(quietly: false) } }
    // (something’s begun, or been added, and they’re not looking at another hour)
    .onChange(of: day.rest) { _, _ in if hour == nil, offset <= Double(end) + 1 { goBack(quietly: !shows) } }
    .onChange(of: isWheel) { _, _ in goBack(quietly: true) }
  }

  // MARK: - What’s on it

  private func laid(_ high: CGFloat) -> some View {
    LazyVStack(spacing: 0, pinnedViews: isWheel ? .sectionHeaders : []) {
      Section { rows } header: { over }
      VStack(spacing: Room.between) { PaperParts(paper: paper, parts: day.under) }
        .padding(.top, day.rows.isEmpty ? Room.between : 6)
    }
    .padding(.horizontal, Room.side)
    .padding(.bottom, 12)
    .frame(maxWidth: Room.widest)
    .frame(maxWidth: .infinity)
    // (as long as it needs to be for the last of the wheel to come up to the sun)
    .frame(minHeight: high + end, alignment: .top)
  }

  /// What stays while the wheel turns: what’s said, and the sun on its way.
  private var over: some View {
    ZStack(alignment: .top) {
      VStack(spacing: Room.between) {
        PaperHead(title: paper.title, says: paper.says).padding(.top, 14)
        ForEach(day.words) { part in PartView(part) }
      }
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { words = $0 }
      VStack(spacing: 0) {
        arc
        if hour != nil, !isWheel { nowButton }
      }
      .padding(.top, arcTop)
    }
    .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { head = $0 }
  }

  private var rows: some View {
    ForEach(Array(day.rows.enumerated()), id: \.element.id) { _, row in
      WheelRow(row: row, isWheel: isWheel)
        .visualEffect { [isWheel, head, still] its, place in
          guard isWheel else { return its.scaleEffect(1, anchor: .center).opacity(1) }
          // (how far it is from right under the sun: smaller and fainter under that, and gone above it)
          let y = place.frame(in: .scrollView).minY - head, far = min(1, max(0, y / WheelRow.high))
          return its
            .scaleEffect(still ? 1 : 1 - 0.09 * far, anchor: .leading)
            .opacity(y < 0 ? max(0, 1 + Double(y) / 44) : 1 - 0.2 * Double(far))
        }
    }
  }

  /// The top of the sun’s way is just under a third of the way down the screen, or under the words where they go further.
  private var rise: CGFloat { min(150, max(64, size.high * 0.149)) }
  private var arcTop: CGFloat { max(size.high * 0.308 - SunArc.over - size.top, words + 8) }

  private var arc: some View {
    let scene = paper.scene, skies = scene?.hours ?? []
    let next = ArcSums.next(day.beads.map(\.at), at: hour ?? day.now).map { day.beads[$0].title }
    return SunArc(
      items: day.beads, skies: skies, up: scene?.up, down: scene?.down, now: day.now, celsius: ArcSums.isCelsius(day.warmths, skies),
      then: next.map { "then \($0)" }, rise: rise, isToday: isToday, held: { hold($0) }, hour: Binding(get: { hour }, set: { take($0) }))
  }

  private var nowButton: some View {
    HStack {
      Spacer(minLength: 0)
      Button { goBack(quietly: false) } label: { Chip(label: isToday ? "Now" : "Whole day", isOn: false) }
        .buttonStyle(Pressing())
        .accessibilityHint(isToday ? "Back to how it is now" : "Back to all of the day")
    }
    .transition(.opacity)
  }

  // MARK: - The wheel and the sun

  /// The wheel’s been turned: the sun goes to that hour. Where it rests it’s now.
  private func follow(_ was: Double, _ now: Double) {
    guard shows, moved, !holds, isWheel, was <= Double(end) || now <= Double(end) else { return }
    let to = min(now, Double(end)) / Double(WheelRow.high)
    // (it’s only come to where the sun already is)
    if let hour, abs(ArcSums.turned(hour, day.hours) - to) < 0.04 { return }
    let next = isToday && abs(to - Double(day.rest)) < 0.03 ? nil : ArcSums.hour(turned: to, day.hours).map { ($0 * 12).rounded() / 12 }
    if hour != next { hour = next }
  }

  /// The sun’s been moved: the wheel turns to what’s then.
  private func take(_ next: Double?) {
    moved = true
    hour = next
    guard isWheel else { return }
    let to = next.map { CGFloat(ArcSums.turned($0, day.hours)) * WheelRow.high } ?? rest
    position.scrollTo(y: to)
  }
  private func hold(_ now: Bool) {
    holds = now
    if !now { settle() }
  }

  /// To the nearest row, where it’s been left between two.
  private func settle() {
    guard isWheel, !holds, offset < Double(end) else { return }
    let to = (offset / Double(WheelRow.high)).rounded() * Double(WheelRow.high)
    if abs(to - offset) > 2 { withAnimation(still ? nil : Animation.small) { position.scrollTo(y: CGFloat(to)) } }
  }

  private func goBack(quietly: Bool) {
    if quietly || still {
      moved = false
      hour = nil
      position.scrollTo(y: rest)
    } else {
      withAnimation(Animation.page) {
        hour = nil
        position.scrollTo(y: rest)
      }
    }
  }

  private func tell() {
    guard shows else { return }
    // (turning the wheel isn’t reading down the page)
    let past = max(0, offset - Double(end)), step = (min(1, past / 260) * 10).rounded() / 10
    stage.isAtTop = offset < Double(rest) + 6
    if stage.veil != step { stage.veil = step }
    if stage.sheetUp != (step > 0.55) { stage.sheetUp = step > 0.55 }
    turned = stage.reads(to: past, since: turned)
  }
}

/// The wheel stops with one of its rows right under the sun, however it’s thrown. Past the last of them the page scrolls as any other.
private struct WheelStops: ScrollTargetBehavior {
  let rows: Int

  func updateTarget(_ target: inout ScrollTarget, context: TargetContext) {
    guard rows > 1 else { return }
    let end = CGFloat(rows - 1) * WheelRow.high, y = target.rect.minY
    if y < end { target.rect.origin.y = min(end, max(0, (y / WheelRow.high).rounded() * WheelRow.high)) }
  }
}

/// What a paper for a day has, by where on the page it goes.
private struct TodayParts {
  /// Any warning, under the title before anything else.
  let words: [Part]
  let beads: [ArcPart.Bead]
  /// The wheel: the day’s things, and the end of the day.
  let rows: [WheelRow.Row]
  /// The hour of each, and the one it rests at.
  let hours: [Double]
  let rest: Int
  let now: Double
  let under: [Part]
  /// How warm the page has said it’ll be, by the hour.
  let warmths: [(at: Double, temp: String)]

  init(_ paper: Paper) {
    var left = paper.parts[...], words: [Part] = [], beads: [ArcPart.Bead] = [], after: PaperRow?, said: Double?
    while let part = left.first, case .say = part.what {
      words.append(part)
      left.removeFirst()
    }
    if let part = left.first, case .arc(let arc) = part.what {
      beads = arc.items
      said = arc.now
      left.removeFirst()
    }
    if let part = left.first, part.id == "after", !beads.isEmpty, case .list(let list) = part.what {
      after = list.rows.first
      left.removeFirst()
    }
    let isToday = paper.at == "/", now = paper.scene?.now.at ?? (isToday ? said ?? Self.clockNow : 12)
    let wheel = ArcSums.wheel(beads.map(\.at), now: isToday ? now : nil, after: after != nil)
    self.words = words
    self.beads = beads
    rows = beads.map { WheelRow.Row($0) } + (after.map { [WheelRow.Row($0)] } ?? [])
    hours = wheel.hours
    rest = wheel.rest
    self.now = now
    under = Array(left)
    warmths = paper.parts.flatMap { part -> [(at: Double, temp: String)] in
      if case .hours(let hours) = part.what { return hours.items.map { (at: $0.at, temp: $0.temp) } }
      return []
    }
  }

  /// With no weather, and a page from before it said the hour by itself, the sun’s where the phone’s own clock has it.
  private static var clockNow: Double {
    let now = Calendar.current.dateComponents([.hour, .minute], from: Date())
    return Double(now.hour ?? 12) + Double(now.minute ?? 0) / 60
  }
}
