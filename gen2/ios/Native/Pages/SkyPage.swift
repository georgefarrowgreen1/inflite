import SwiftUI

/// The weather, a day at a time. Any warning first, then how it is over the lake, the days side by side, and the hours of the one that’s
/// picked as one line to slide a finger along: the lake’s as it is then. Everything under them is about that day too.
struct SkyPage: View {
  private let paper: Paper
  private let sky: SkyPart
  private let alarms: [Act]
  private let words: [Part]
  private let rest: [Part]
  /// The day that’s been pressed, until the page has it.
  @State private var picked: String?
  /// The hour a finger’s been to. Nil: as it’s looked at first.
  @State private var hour: Double?
  @Environment(Native.self) private var native
  @Environment(Stage.self) private var stage
  @Environment(\.pageShows) private var shows
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.verticalSizeClass) private var tall
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ paper: Paper) {
    self.paper = paper
    var sky: SkyPart?, alarms: [Act] = [], words: [Part] = [], rest: [Part] = []
    for part in paper.parts {
      switch part.what {
      case .sky(let p) where sky == nil: sky = p
      case .acts(let p) where part.id == "warned": alarms = p.acts
      case .say where sky == nil: words.append(part)
      default: rest.append(part)
      }
    }
    self.sky = sky ?? SkyPart(big: paper.title, word: paper.says ?? "", on: "", days: [], name: "")
    self.alarms = alarms
    self.words = words
    self.rest = rest
  }

  private var on: String { picked ?? sky.on }
  private var isToday: Bool { sky.days.first.map { $0.day == on } ?? true }
  /// Where the lake is before anybody’s touched the line: now, or that day at its middle until its own hours come.
  private var first: Double? {
    if on == sky.on { return isToday ? nil : sky.at }
    guard !isToday, let at = sky.days.firstIndex(where: { $0.day == on }) else { return nil }
    let noon = Double(at) * 24 + 13
    return noon > (paper.scene?.hours?.last?.at ?? 0) ? nil : noon
  }

  var body: some View {
    TopScroll(paper: paper) {
      head
    } foot: {
      VStack(spacing: Room.between) {
        if sky.days.count > 1 { SkyWeek(days: sky.days, on: on) { pick($0) } }
        if sky.hours != nil || sky.waiting == true || sky.none != nil {
          SkyDayCard(sky: sky, now: isToday ? paper.scene?.now.at : nil, isComing: on != sky.on, hour: $hour)
        }
      }
    } rest: {
      PaperParts(paper: paper, parts: rest)
    }
    .environment(\.overSky, true)
    .onChange(of: sky.on) { _, now in
      if picked == now { picked = nil }
      look()
    }
    .onChange(of: sky.where) { _, _ in
      picked = nil
      hour = nil
    }
    .onChange(of: hour) { _, _ in look() }
    .onChange(of: sky.at) { _, _ in look() }
    .onChange(of: shows, initial: true) { _, _ in look() }
  }

  private var head: some View {
    VStack(alignment: .leading, spacing: Room.between) {
      ForEach(alarms) { act in AlarmPill(act: act) }
      ForEach(words) { part in PartView(part) }
      VStack(alignment: .leading, spacing: 0) {
        if let place = sky.where { Text(place).font(.title3.weight(.semibold)).foregroundStyle(.white).shadow(color: SkyInk.night.opacity(0.5), radius: 8, y: 1).padding(.horizontal, 4) }
        HeatHead(title: sky.big, says: sky.word, line: sky.line, now: nil)
      }
      .opacity(on == sky.on ? 1 : 0.55)
      .animation(still ? nil : Animation.small, value: on == sky.on)
    }
    .padding(.top, 8)
    .padding(.bottom, type.isAccessibilitySize || tall == .compact ? 16 : 14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
    .gesture(SidePull(right: beside(-1) != nil, left: beside(1) != nil, moved: { _ in }, ended: { turned($0) }))
  }

  /// The lake’s as it is at the hour that’s looked at.
  private func look() {
    guard shows else { return }
    let to = hour ?? first
    if stage.hour != to { stage.hour = to }
  }

  // MARK: - Another day

  private func pick(_ day: String) {
    guard day != on else { return }
    withAnimation(still ? nil : Animation.page) {
      picked = day == sky.on ? nil : day
      hour = nil
    }
    look()
    native.press("day", value: day)
  }
  private func beside(_ by: Int) -> String? {
    guard let at = sky.days.firstIndex(where: { $0.day == on }), sky.days.indices.contains(at + by) else { return nil }
    return sky.days[at + by].day
  }
  /// Pulled across the sky: the day after, or the day before.
  private func turned(_ by: CGFloat) {
    guard abs(by) > 60, let day = beside(by < 0 ? 1 : -1) else { return }
    pick(day)
  }
}

/// The colours of the weather’s own page, all of them out of the sky.
enum SkyInk {
  static let night = Color(red: 0.055, green: 0.078, blue: 0.16)
  static let card = Color(red: 0.13, green: 0.2, blue: 0.325).opacity(0.52)
  static let rain = Glow.hex(0x8fd2ff)
  static func heat(_ warm: Double) -> Color {
    let c = SkySums.heat(warm)
    return Color(red: c.0, green: c.1, blue: c.2)
  }
}

extension View {
  /// Glass the colour of the sky, over the lake where it isn’t blurred.
  func skyCard(_ corner: CGFloat = 26) -> some View { modifier(SkyCard(corner: corner)) }
}
private struct SkyCard: ViewModifier {
  let corner: CGFloat
  @Environment(\.accessibilityReduceTransparency) private var solid
  @Environment(\.colorSchemeContrast) private var contrast

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: corner, style: .continuous)
    let isSolid = solid || contrast == .increased
    content
      .environment(\.onCard, true)
      .background { if isSolid { shape.fill(Look.surface) } else { shape.fill(SkyInk.card.opacity(0.75)) } }
      .background { if !isSolid { shape.fill(.ultraThinMaterial) } }
      .overlay { shape.strokeBorder(Color.white.opacity(contrast == .increased ? 0.6 : 0.16), lineWidth: 0.7) }
      .contentShape(shape)
  }
}

/// A warning, once: which, and how bad. Pressed, it’s all of it.
private struct AlarmPill: View {
  let act: Act
  @Environment(Native.self) private var native

  var body: some View {
    let isRed = act.kind == .danger
    Button { native.press(act) } label: {
      HStack(spacing: 8) {
        Image(systemName: "exclamationmark.triangle.fill").font(.subheadline)
        Text(act.label).font(.subheadline.weight(.semibold)).multilineTextAlignment(.leading)
        Image(systemName: "chevron.right").font(.footnote.weight(.bold)).opacity(0.75)
      }
      .foregroundStyle(isRed ? Color.white : Glow.hex(0x3a1d00))
      .padding(.horizontal, 14)
      .padding(.vertical, 8)
      .frame(minHeight: 44)
      .background(isRed ? Glow.hex(0xc4333d) : Glow.accent, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
    .buttonStyle(Pressing())
    .accessibilityLabel("Warning: \(act.label)")
    .accessibilityHint("Opens all of it")
  }
}
