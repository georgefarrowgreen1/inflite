import SwiftUI

/// Seven days side by side, each its own strip of the valley under its own forecast. Pressing one widens it and says what’s in it.
struct WeekPage: View {
  private let paper: Paper
  @State private var open: Int?
  @State private var began = false
  @EnvironmentObject private var native: Native
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.accessibilityVoiceOverEnabled) private var spoken
  @Environment(\.dynamicTypeSize) private var type

  init(_ paper: Paper) { self.paper = paper }

  /// How a strip widens: the valley’s own strips move with it.
  static let widens = Animation(Widening())

  private var daysPart: DaysPart? {
    for part in paper.parts { if case .days(let p) = part.what { return p } }
    return nil
  }
  private var others: [Part] {
    paper.parts.filter { part in
      switch part.what {
      case .days, .other: return false
      default: return true
      }
    }
  }
  private var words: [Part] { Array(others.prefix { part in if case .say = part.what { return true } else { return false } }) }

  var body: some View {
    // (strips are too narrow for the largest words: there, it’s a list of days)
    if let part = daysPart, !part.items.isEmpty, !type.isAccessibilitySize {
      page(part.items, part.on)
    } else {
      PaperPage(paper)
    }
  }

  private func page(_ days: [DaysPart.Day], _ on: String?) -> some View {
    let day: DaysPart.Day? = open.flatMap { $0 < days.count ? days[$0] : nil }
    let strips = AnyView(Strips(days: days, open: open) { press($0, days) })
    return TopScroll(paper: paper, behind: strips) {
      // (a press on the words is a press on the strip behind them)
      PaperHead(title: day?.name ?? paper.title, says: day?.says ?? paper.says)
        .padding(.top, 14)
        .contentTransition(.opacity)
        .allowsHitTesting(false)
      if day == nil { ForEach(words) { part in PartView(part) } }
      if let day { DayCard(day: day) { native.open(day.href) }.transition(.opacity) }
    } foot: {
      Color.clear.frame(height: 1)
    } rest: {
      PaperParts(paper: paper, parts: Array(others.dropFirst(words.count)))
    }
    .sensoryFeedback(.selection, trigger: open)
    .onChange(of: shows, initial: true) { _, now in
      if !began {
        began = true
        // (from all alike, as the valley’s own do)
        withAnimation(still ? nil : Self.widens) { open = days.firstIndex { $0.day == on } }
      }
      if now { stage.day = open }
    }
    .onChange(of: open) { _, now in if shows { stage.day = now } }
  }

  private func press(_ at: Int, _ days: [DaysPart.Day]) {
    // (with VoiceOver the whole day’s already been said, so it’s opened)
    if open == at || spoken {
      native.open(days[at].href)
    } else {
      withAnimation(still ? nil : Self.widens) { open = at }
    }
  }
}

/// Most of the way at once and the rest gently, by the same sum as the valley’s own edges (SceneMove, in SceneSums): the lines stay on them.
private struct Widening: CustomAnimation {
  func animate<V: VectorArithmetic>(value: V, time: TimeInterval, context: inout AnimationContext<V>) -> V? {
    time > 1.2 ? nil : value.scaled(by: 1 - exp(-time * 7))
  }
}

/// The seven buttons, laid over the valley’s own seven strips by the same sum: the open one four parts wide, the others one.
private struct Strips: View {
  let days: [DaysPart.Day]
  let open: Int?
  let press: (Int) -> Void

  private func wide(_ at: Int, _ across: CGFloat) -> CGFloat {
    let parts: CGFloat = open == nil ? CGFloat(days.count) : CGFloat(days.count + 3)
    return across / parts * (open == at ? 4 : 1)
  }

  var body: some View {
    GeometryReader { room in
      HStack(spacing: 0) {
        ForEach(Array(days.enumerated()), id: \.element.day) { at, day in
          Button { press(at) } label: { strip(at, day) }
            .buttonStyle(.plain)
            .frame(width: wide(at, room.size.width))
            .accessibilityLabel([day.name, day.says, day.high].compactMap { $0 }.joined(separator: ", "))
            .accessibilityValue(day.count == 0 ? "Nothing in it" : day.count == 1 ? "1 thing" : "\(day.count) things")
            .accessibilityAddTraits(open == at ? .isSelected : [])
        }
      }
    }
  }

  private func strip(_ at: Int, _ day: DaysPart.Day) -> some View {
    VStack(spacing: 6) {
      Spacer(minLength: 0)
      ForEach(0..<min(6, max(0, day.count)), id: \.self) { _ in Circle().fill(Color.white).frame(width: 8, height: 8) }
      Text(day.short)
        .font(.system(size: 17, weight: .semibold))
        .lineLimit(1)
        .fixedSize()
        .padding(.bottom, 8)
    }
    .foregroundStyle(Color.white)
    .shadow(color: Color(red: 0.04, green: 0.06, blue: 0.15).opacity(0.7), radius: 5, y: 1)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .overlay(alignment: .leading) {
      // (from the top of the screen to its foot, under the clock and the menu)
      if at > 0 { Rectangle().fill(Color.white.opacity(0.35)).frame(width: 1).padding(.vertical, -160).allowsHitTesting(false) }
    }
    .contentShape(Rectangle())
  }
}

/// The day that’s wide, to be opened.
private struct DayCard: View {
  let day: DaysPart.Day
  let opens: () -> Void

  private var heat: String? {
    let both = [day.high, day.low].compactMap { $0 }
    return both.isEmpty ? nil : both.joined(separator: " / ")
  }

  var body: some View {
    HStack {
      Button(action: opens) {
        HStack(spacing: 10) {
          if let glyph = day.glyph { Glyph(glyph, size: 20) }
          if let heat { Text(heat).monospacedDigit() }
          Text("Open")
          Glyph("next", size: 16)
        }
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(Ink.main)
        .padding(.horizontal, 15)
        .frame(minHeight: Look.tap)
        .glass(22)
      }
      .buttonStyle(Pressing())
      .accessibilityLabel("Open \(day.name)")
      Spacer(minLength: 0)
    }
    .padding(.leading, 6)
  }
}
