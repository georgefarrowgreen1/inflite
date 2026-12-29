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
    let its = day.flatMap { list(of: $0) }
    let strips = AnyView(Strips(days: days, open: open, today: on) { press($0, days) })
    return TopScroll(paper: paper, behind: strips) {
      // (a press on the words is a press on the strip behind them)
      PaperHead(title: day?.name ?? paper.title, says: day?.says ?? paper.says)
        .padding(.top, 14)
        .contentTransition(.opacity)
        .allowsHitTesting(false)
      ForEach(words) { part in PartView(part) }
      if let day {
        VStack(spacing: Room.between) {
          DayPill(day: day)
          if let its { DayThings(list: its, day: day) }
        }
        .id(day.day)
        .transition(.opacity)
      }
    } foot: {
      // (what’s over the strips’ own feet is theirs)
      Color.clear.frame(height: Strips.feet).allowsHitTesting(false)
    } rest: {
      PaperParts(paper: paper, parts: under(its == nil ? nil : day))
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

  /// What’s on a day, as the page has it further down.
  private func list(of day: DaysPart.Day) -> ListPart? {
    for part in others where part.id == "day:\(day.day)" { if case .list(let list) = part.what, !list.rows.isEmpty { return list } }
    return nil
  }
  /// Everything under the strips. The day that’s open isn’t there again when all of it’s been seen.
  private func under(_ day: DaysPart.Day?) -> [Part] {
    others.dropFirst(words.count).filter { part in
      guard let day, part.id == "day:\(day.day)", case .list(let list) = part.what else { return true }
      return list.rows.count > DayThings.most
    }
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
  let today: String?
  let press: (Int) -> Void

  /// How much of the foot of the first screen their own words take.
  static let feet: CGFloat = 150

  private func wide(_ at: Int, _ across: CGFloat) -> CGFloat {
    let parts: CGFloat = open == nil ? CGFloat(days.count) : CGFloat(days.count + 3)
    return across / parts * (open == at ? 4 : 1)
  }

  var body: some View {
    GeometryReader { room in
      HStack(spacing: 0) {
        ForEach(Array(days.enumerated()), id: \.element.day) { at, day in
          Button { press(at) } label: { StripView(day: day, isFirst: at == 0, isOpen: open == at, isToday: day.day == today) }
            .buttonStyle(.plain)
            .frame(width: wide(at, room.size.width))
            .accessibilityLabel([day.name, day.says, day.high].compactMap { $0 }.joined(separator: ", "))
            .accessibilityValue(day.count == 0 ? "Nothing in it" : day.count == 1 ? "1 thing" : "\(day.count) things")
            .accessibilityHint(open == at ? "Opens the day" : "")
            .accessibilityAddTraits(open == at ? .isSelected : [])
        }
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
  }
}

/// One day, from the top of the screen to its foot: how much is in it, its weather, and its letter.
private struct StripView: View {
  let day: DaysPart.Day
  let isFirst: Bool
  let isOpen: Bool
  let isToday: Bool

  private static let line = LinearGradient(
    stops: [.init(color: .white.opacity(0), location: 0), .init(color: .white.opacity(0.34), location: 0.3), .init(color: .white.opacity(0.34), location: 0.8), .init(color: .white.opacity(0), location: 1)],
    startPoint: .top, endPoint: .bottom)

  var body: some View {
    VStack(spacing: 7) {
      Spacer(minLength: 0)
      VStack(spacing: 5) { ForEach(0..<min(6, max(0, day.count)), id: \.self) { _ in Circle().fill(Color.white).frame(width: 6, height: 6) } }
      // (an open one has these over it, larger)
      Group {
        if let glyph = day.glyph { Glyph(glyph, size: 20) }
        if let high = day.high { Text(high).font(.footnote.weight(.semibold)).monospacedDigit() }
      }
      .opacity(isOpen ? 0 : 1)
      letter.padding(.bottom, 8)
    }
    .lineLimit(1)
    .foregroundStyle(Color.white)
    .shadow(color: Color(red: 0.04, green: 0.06, blue: 0.15).opacity(0.6), radius: 5, y: 1)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .overlay(alignment: .leading) {
      // (from the top of the screen to its foot, under the clock and the menu)
      if !isFirst { Rectangle().fill(Self.line).frame(width: 1).padding(.vertical, -160).allowsHitTesting(false) }
    }
    .contentShape(Rectangle())
  }

  private var letter: some View {
    Text(day.short)
      .font(.body.weight(.semibold))
      .foregroundStyle(isToday ? Glow.onAccent : Color.white)
      .fixedSize()
      .frame(width: 32, height: 32)
      .background { Circle().fill(isToday ? Glow.accent : Color.white.opacity(isOpen ? 0.26 : 0)) }
  }
}

/// The weather of the day that’s wide, and the way into it, on glass.
private struct DayPill: View {
  let day: DaysPart.Day
  @EnvironmentObject private var native: Native

  var body: some View {
    HStack(spacing: 0) {
      Button { native.open(day.href) } label: {
        HStack(spacing: 12) {
          if let glyph = day.glyph { Glyph(glyph, size: 24) }
          if day.high != nil || day.low != nil { DayHeat(day: day, line: 72) }
          HStack(spacing: 4) {
            Text("Open")
            Glyph("next", size: 14)
          }
          .font(.subheadline.weight(.semibold))
        }
        .foregroundStyle(Ink.main)
        .padding(.horizontal, 18)
        .frame(minHeight: 48)
        .glass(24, live: true)
      }
      .buttonStyle(Pressing())
      .grows()
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("Open \(day.name)")
      .accessibilityAddTraits(.isButton)
      Spacer(minLength: 0)
    }
  }
}

/// The first few things on the day that’s wide, on a card. The rest are on the day itself.
private struct DayThings: View {
  let list: ListPart
  let day: DaysPart.Day
  @EnvironmentObject private var native: Native

  static let most = 3
  private var few: [PaperRow] { Array(list.rows.prefix(Self.most)) }
  private var more: Int { list.rows.count - few.count }

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Array(few.enumerated()), id: \.element.id) { at, row in
        VStack(spacing: 0) {
          if at > 0 { Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, Room.card + Room.lead + 12) }
          RowView(row)
        }
      }
      if more > 0 {
        Rectangle().fill(Ink.line).frame(height: 0.5).padding(.leading, Room.card)
        Button { native.open(day.href) } label: {
          Text("\(more) more")
            .font(.body.weight(.semibold))
            .foregroundStyle(Glow.words)
            .padding(.horizontal, Room.card)
            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.985))
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    .card()
  }
}
