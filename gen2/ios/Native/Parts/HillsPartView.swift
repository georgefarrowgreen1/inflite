import SwiftUI

/// A season as a range of hills, among other things on a page.
struct HillsPartView: View {
  private let part: HillsPart

  init(_ part: HillsPart) { self.part = part }

  var body: some View {
    HillsView(part, tall: 336, top: 22)
      .frame(height: 336)
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
  }
}

/// The season at dusk: a week to each rise, what’s been a line of light along the top of it, and what’s to come only dotted. It’s slid along
/// by a finger, and what it says is of the week it’s at. All of the land is one drawing, so that it can keep up with the finger.
struct HillsView: View {
  private let part: HillsPart
  private let land: LandSums
  private let tall: CGFloat
  /// How far down its words begin.
  private let top: CGFloat
  @State private var slide: SlideSums
  /// It’s on its way somewhere by itself.
  @State private var moves = false
  /// Where the finger took hold: that week is kept under it.
  @State private var held: Double?
  @State private var week: Int
  @State private var hasCome = false
  @State private var isTheirs = false
  /// How tall its words are, about: two lines and one, as large as they’ve asked for.
  @ScaledMetric(relativeTo: .largeTitle) private var words: CGFloat = 108
  @EnvironmentObject private var native: Native
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: HillsPart, tall: CGFloat, top: CGFloat) {
    self.part = part
    self.tall = tall
    self.top = top
    land = LandSums(part.items.map(\.part))
    let on = min(max(0, part.on), max(0, part.items.count - 1))
    _slide = State(initialValue: SlideSums(at: Double(on), low: 0, high: Double(max(0, part.items.count - 1))))
    _week = State(initialValue: on)
  }

  /// The highest the land goes: clear of what’s said, with room between them for the pin over it.
  private func lie(_ size: CGSize) -> HillsLie { HillsLie(size: size, crest: min(size.height * 0.76, top + min(words, 150) + 70)) }

  private static var now: Double { Date().timeIntervalSinceReferenceDate }

  var body: some View {
    ZStack(alignment: .topLeading) {
      LinearGradient(
        stops: [.init(color: Glow.hex(0x2a1c4b), location: 0), .init(color: Glow.hex(0x6b3560), location: 0.34), .init(color: Glow.hex(0xd9705a), location: 0.62), .init(color: Glow.hex(0xffc07a), location: 0.88)],
        startPoint: .top, endPoint: .bottom)
      TimelineView(.animation(paused: !moves || !shows)) { time in scene(time.date.timeIntervalSinceReferenceDate) }
      HillsWords(part: part, week: week).padding(.top, top)
    }
    .contentShape(Rectangle())
    .gesture(SidePull(right: true, left: true, moved: { pull($0) }, ended: { _ in letGo() }))
    .onAppear { if shows { come() } }
    .onChange(of: shows) { _, now in if now { come() } else { settle() } }
    .onChange(of: part) { _, now in take(now) }
    .sensoryFeedback(.selection, trigger: week) { _, _ in isTheirs }
    .environment(\.colorScheme, .dark)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.says)
    .accessibilityValue(HillsWords.said(part, week))
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: step(1)
      case .decrement: step(-1)
      @unknown default: break
      }
    }
    .accessibilityAction { open() }
  }

  private func scene(_ now: Double) -> some View {
    let at = slide.at(now), near = min(part.items.count - 1, max(0, Int(at.rounded())))
    return GeometryReader { room in
      ZStack(alignment: .topLeading) {
        HillsLand(land: land, on: part.on, at: at, crest: lie(room.size).crest)
        HillsPins(part: part, land: land, at: at, lie: lie(room.size))
        HillsSpot().position(x: room.size.width / 2, y: lie(room.size).top(land.at(at)))
      }
      .onTapGesture { place in tap(at + Double(place.x - room.size.width / 2) / HillsDraw.week) }
    }
    .onChange(of: near) { _, to in if week != to, to >= 0 { week = to } }
    .onChange(of: slide.isDone(now)) { _, done in if done { settle() } }
  }

  // MARK: - Moving it

  /// Once, the first time it’s seen: along to this week from a few before it.
  private func come() {
    guard !hasCome else { return }
    hasCome = true
    guard !still, part.on > 0 else { return }
    let now = Self.now
    slide.hold(now)
    slide.put(Double(max(0, part.on - 4)), now)
    slide.go(to: Double(part.on), now, lasts: 1.1)
    moves = true
  }
  private func settle() {
    moves = false
    if slide.isMoving { slide.rest() }
  }
  private func pull(_ x: CGFloat) {
    let now = Self.now, far = Double(x) / HillsDraw.week
    if held == nil {
      slide.hold(now)
      moves = false
      isTheirs = true
      held = slide.at(now) + far
    }
    if let held { slide.put(held - far, now) }
    notice(slide.at(now))
  }
  private func letGo() {
    held = nil
    slide.letGo(Self.now)
    if still { settle(); notice(slide.at(Self.now)) } else { moves = true }
  }
  private func go(_ to: Int) {
    isTheirs = true
    slide.go(to: Double(to), Self.now)
    if still { settle(); notice(slide.at(Self.now)) } else { moves = true }
  }
  private func notice(_ at: Double) {
    let near = min(part.items.count - 1, max(0, Int(at.rounded())))
    if near >= 0, near != week { week = near }
  }
  private func step(_ by: Int) { go(min(part.items.count - 1, max(0, week + by))) }
  /// A week that’s pressed is gone to; the one it’s at opens, where there’s a page for it.
  private func tap(_ place: Double) {
    let to = min(part.items.count - 1, max(0, Int(place.rounded())))
    if to == week { open() } else { go(to) }
  }
  private func open() { if part.items.indices.contains(week), let href = part.items[week].href { native.open(href) } }
  /// The page has said something new. Where they’ve slid it to stays, if it’s the same season.
  private func take(_ now: HillsPart) {
    let last = max(0, now.items.count - 1), was = Int(slide.at(Self.now).rounded())
    let to = isTheirs && was <= last ? was : min(last, max(0, now.on))
    guard slide.high != Double(last) || !isTheirs else { return }
    slide = SlideSums(at: Double(to), low: 0, high: Double(last))
    moves = false
    week = to
  }
}

/// What’s said of the week it’s at. At this one it’s the page’s own words for now.
private struct HillsWords: View {
  let part: HillsPart
  let week: Int
  @Environment(\.accessibilityReduceMotion) private var still

  /// The large words, and those under them.
  static func words(_ part: HillsPart, _ week: Int) -> (String, String?) {
    guard part.items.indices.contains(week) else { return (part.title ?? "", part.detail) }
    let one = part.items[week]
    if week == part.on, let title = part.title { return (title, [part.value, part.detail].compactMap { $0 }.joined(separator: ". ")) }
    return (one.label, [one.value, one.detail].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: ". "))
  }
  static func said(_ part: HillsPart, _ week: Int) -> String {
    let words = Self.words(part, week)
    return [words.0, words.1].compactMap { $0 }.joined(separator: ". ")
  }

  var body: some View {
    let words = Self.words(part, week)
    VStack(alignment: .leading, spacing: 3) {
      Text(words.0).font(.largeTitle.weight(.bold)).tracking(-0.7).lineLimit(2).minimumScaleFactor(0.7)
      if let says = words.1, !says.isEmpty { Text(says).font(.body).monospacedDigit().lineLimit(3).opacity(0.95) }
    }
    .contentTransition(still ? .opacity : .numericText())
    .animation(Animation.small, value: week)
    .foregroundStyle(Color.white)
    .shadow(color: Color.black.opacity(0.35), radius: 8, y: 1)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 20)
    .allowsHitTesting(false)
    // (they’re words on a picture: at the very largest they’d cover it, and VoiceOver has them all)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }
}

private struct HillsSpot: View {
  var body: some View {
    Circle()
      .fill(Color.white)
      .frame(width: 18, height: 18)
      .shadow(color: Glow.hex(0xffc884).opacity(0.9), radius: 9)
      .background { Circle().fill(Glow.hex(0xffc884).opacity(0.3)).frame(width: 38, height: 38) }
      .allowsHitTesting(false)
  }
}

/// Them, and each race, over where they are.
private struct HillsPins: View {
  let part: HillsPart
  let land: LandSums
  let at: Double
  let lie: HillsLie

  private struct Pin: Identifiable {
    let id: Int
    let name: String
  }
  /// (only those near enough to be seen)
  private var pins: [Pin] {
    let far = Double(lie.size.width) / HillsDraw.week / 2 + 1.6
    return part.items.enumerated().compactMap { n, hill in
      guard abs(Double(n) - at) < far else { return nil }
      if let flag = hill.flag { return Pin(id: n, name: flag) }
      return n == part.on ? Pin(id: n, name: "You") : nil
    }
  }

  var body: some View {
    ForEach(pins) { pin in
      HStack(spacing: 5) {
        if part.items[pin.id].flag != nil { Glyph("flag", size: 13) }
        Text(pin.name).lineLimit(1)
      }
      .font(.subheadline.weight(.semibold))
      .foregroundStyle(Color.white)
      .padding(.horizontal, 13)
      .frame(height: 34)
      .frame(maxWidth: 210)
      .fixedSize()
      .glass(17)
      .dynamicTypeSize(...DynamicTypeSize.xLarge)
      .position(x: HillsDraw.across(Double(pin.id), at, lie.size), y: lie.top(land.at(Double(pin.id))) - 44)
    }
    .allowsHitTesting(false)
  }
}

/// The land itself, in one drawing.
private struct HillsLand: View {
  let land: LandSums
  let on: Int
  let at: Double
  let crest: CGFloat

  var body: some View {
    Canvas { scene, size in HillsDraw.draw(&scene, HillsLie(size: size, crest: crest), land: land, on: Double(on), at: at) }
      .accessibilityHidden(true)
  }
}

/// Where the land lies in its picture: its highest at the crest, and its lowest a little up from the foot.
private struct HillsLie {
  let size: CGSize
  let crest: CGFloat

  static let foot = 0.13
  /// How much of the picture’s height is between the two.
  var span: Double { max(0.06, 1 - Self.foot - Double(crest / max(1, size.height))) }
  func top(_ part: Double) -> CGFloat { size.height * CGFloat(1 - Self.foot - span * part) }
}

private enum HillsDraw {
  /// How wide a week is.
  static let week = 76.0

  static func across(_ n: Double, _ at: Double, _ size: CGSize) -> CGFloat { size.width / 2 + CGFloat((n - at) * week) }

  static func draw(_ scene: inout GraphicsContext, _ lie: HillsLie, land: LandSums, on: Double, at: Double) {
    let size = lie.size, foot = HillsLie.foot, span = lie.span
    // (two ranges behind it, further off, so they go by more slowly)
    let far = range(size, at: at, speed: 0.6) { n in foot + 0.13 + 0.045 * sin(n * 2.3) + 0.67 * span * land.at(n) }
    scene.fill(far, with: .color(Glow.hex(0xa84f6a).opacity(0.62)))
    let mid = range(size, at: at, speed: 0.8) { n in foot + 0.04 + 0.04 * sin(n * 1.7 + 1) + 0.75 * span * land.at(n) }
    scene.fill(mid, with: .color(Glow.hex(0x6c3263).opacity(0.8)))
    let near = range(size, at: at, speed: 1) { n in foot + span * land.at(n) }
    scene.fill(near, with: .linearGradient(Gradient(colors: [Glow.hex(0x432052), Glow.hex(0x1a0e2c)]), startPoint: CGPoint(x: 0, y: size.height * 0.4), endPoint: CGPoint(x: 0, y: size.height)))
    let last = Double(land.weeks.count - 1)
    guard last > 0 else { return }
    scene.stroke(line(lie, land, at, from: on, to: last), with: .color(Color.white.opacity(0.85)), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round, dash: [0.1, 9]))
    scene.stroke(line(lie, land, at, from: 0, to: min(on, last)), with: .color(Glow.hex(0xffc884)), style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
  }

  /// Only as much of it as is seen.
  private static func range(_ size: CGSize, at: Double, speed: Double, high: (Double) -> Double) -> Path {
    var path = Path()
    path.move(to: CGPoint(x: 0, y: size.height))
    var x: CGFloat = 0
    while x <= size.width + 5 {
      let n = at + Double(x - size.width / 2) / (week * speed)
      path.addLine(to: CGPoint(x: x, y: size.height * CGFloat(1 - high(n))))
      x += 5
    }
    path.addLine(to: CGPoint(x: size.width + 5, y: size.height))
    path.closeSubpath()
    return path
  }

  private static func line(_ lie: HillsLie, _ land: LandSums, _ at: Double, from: Double, to: Double) -> Path {
    let half = Double(lie.size.width) / 2 / week + 0.3
    // (from a whole step of its own, so that its dots stay where they are as it’s slid)
    let step = 0.0625, start = from + max(0, ((at - half - from) / step).rounded(.down)) * step, end = min(to, at + half)
    var path = Path()
    guard end > start else { return path }
    var n = start, first = true
    while n < end + step {
      let here = min(n, end), place = CGPoint(x: across(here, at, lie.size), y: lie.top(land.at(here)))
      if first { path.move(to: place) } else { path.addLine(to: place) }
      first = false
      n += step
    }
    return path
  }
}
