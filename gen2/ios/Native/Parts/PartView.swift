import SwiftUI

/// Any part of a page. One this app hasn’t got draws nothing: the page then says that InFlite’s to be updated (NewerLine).
struct PartView: View {
  private let part: Part

  init(_ part: Part) { self.part = part }

  var body: some View {
    switch part.what {
    case .list(let p): ListPartView(p)
    case .say(let p): SayPartView(p)
    case .figures(let p): FiguresPartView(p)
    case .line(let p): LinePartView(p)
    case .bars(let p): BarsPartView(p)
    case .acts(let p): ActsRow(acts: p.acts)
    case .choose(let p): ChoosePartView(p, id: part.id)
    case .hours(let p): HoursPartView(p)
    case .days(let p): DaysPartView(p)
    case .tiles(let p): TilesPartView(p)
    case .cards(let p): CardsPartView(p)
    case .faces(let p): FacesPartView(p)
    case .breathe: BreathePartView()
    default: PartOfPages(part: part)
    }
  }
}

/// (in two, as one switch over them all is slow for the compiler to make sense of)
private struct PartOfPages: View {
  let part: Part

  var body: some View {
    switch part.what {
    case .map(let p): MapPartView(p)
    case .peaks(let p): PeaksPartView(p)
    case .talk(let p): TalkPartView(p)
    case .field(let p): FieldPartView(p, id: part.id)
    case .month, .hills, .blocks, .beat, .dots, .track, .dials, .lakes: PartOfWhole(part: part)
    case .plan(let p): PlanMoreView(part: p, id: part.id)
    case .done(let p): DoneMoreView(part: p, id: part.id)
    case .kit(let p): KitMoreView(part: p, id: part.id)
    case .planner(let p): PlannerMoreView(part: p, id: part.id)
    default: PartOfRest(part: part)
    }
  }
}

/// (in two, as one switch over them all is slow for the compiler to make sense of)
private struct PartOfRest: View {
  let part: Part

  var body: some View {
    switch part.what {
    case .letter(let p): LetterMoreView(part: p, id: part.id)
    case .invest(let p): InvestMoreView(part: p, id: part.id)
    case .kept(let p): KeptMoreView(part: p, id: part.id)
    case .late(let p): LateMoreView(part: p, id: part.id)
    case .studio(let p): StudioMoreView(part: p, id: part.id)
    case .trust(let p): TrustMoreView(part: p, id: part.id)
    case .tune(let p): TuneMoreView(part: p, id: part.id)
    case .front(let p): FrontMoreView(part: p, id: part.id)
    case .room: RoomView(part: part, hand: nil)
    // (Fitness has each to itself. Among other things it’s only what it says)
    case .fits(let p): FitsSay(title: p.title, text: p.text)
    case .shelf(let p): FitsSay(title: p.title, text: p.text)
    case .whole(let p): WholePartView(part: p, id: part.id)
    case .deep(let p): DeepMoreView(part: p, id: part.id)
    // (signing in, and what’s open to anybody, on a page of theirs)
    case .way(let p): WayMoreView(part: p)
    case .near(let p): NearMoreView(part: p, id: part.id)
    case .purse(let p): PurseMoreView(part: p, id: part.id)
    case .mind(let p): VStack(alignment: .leading, spacing: 20) { ForEach(p.blocks) { MindBlockView(block: $0) } }.padding(.horizontal, -Room.side)
    default: ReadPartView(part: part)
    }
  }
}

private struct PartOfWhole: View {
  let part: Part

  var body: some View {
    switch part.what {
    case .month(let p): MonthPartView(p)
    case .hills(let p): HillsPartView(p)
    case .blocks(let p): BlocksPartView(p)
    case .beat(let p): BeatPartView(p)
    case .dots(let p): DotsPartView(p)
    case .track(let p): TrackPartView(p, id: part.id)
    case .dials(let p): DialsPartView(p)
    case .lakes(let p): LakesPartView(p)
    default: EmptyView()
    }
  }
}

/// What’s over a part that isn’t in its card.
struct PartTitle: View {
  let title: String

  var body: some View {
    Text(title)
      .font(.title3.weight(.bold))
      .tracking(-0.3)
      .modifier(OnLake(quiet: false))
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, 4)
      .padding(.top, 16)
      .accessibilityAddTraits(.isHeader)
  }
}

/// Words with nothing behind them but the lake: white over the picture, as a page’s title is, and the page’s own ink once its frost is up.
private struct OnLake: ViewModifier {
  let quiet: Bool
  @Environment(Stage.self) private var stage
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard
  @Environment(\.colorScheme) private var scheme

  func body(content: Content) -> some View {
    let over = look == .full && !onCard, isWhite = over && (scheme == .dark || !stage.sheetUp)
    content
      .foregroundStyle(isWhite ? AnyShapeStyle(Color.white.opacity(quiet ? 0.95 : 1)) : AnyShapeStyle(quiet ? Ink.soft : Ink.main))
      .shadow(color: Color(red: 0.04, green: 0.05, blue: 0.13).opacity(isWhite ? 0.55 : 0), radius: 7, y: 1)
      .animation(.easeInOut(duration: 0.2), value: isWhite)
  }
}

// MARK: - Words

struct SayPartView: View {
  private let part: SayPart
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard

  init(_ part: SayPart) { self.part = part }

  /// More than plain words: it’s a page that’s read off the web’s.
  private var isRead: Bool { part.runs != nil || part.strong != nil || part.tone != nil || part.size != nil || part.dot != nil || part.quote != nil || part.code != nil }

  var body: some View {
    if isRead { RunsText(part: part).padding(.horizontal, onCard ? 0 : 4) } else { plain }
  }

  @ViewBuilder private var plain: some View {
    let quiet = part.quiet == true
    let words = Text(part.text)
      .font(quiet ? Font.footnote : Font.body)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
    if look == .full && !quiet && !onCard {
      words.foregroundStyle(Ink.main).padding(.horizontal, Room.card).padding(.vertical, 13).card()
    } else {
      words
        .modifier(OnLake(quiet: quiet))
        .padding(.horizontal, 4)
    }
  }
}

// MARK: - Figures

struct FiguresPartView: View {
  private let part: FiguresPart
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard
  @Environment(\.dynamicTypeSize) private var type

  init(_ part: FiguresPart) { self.part = part }

  private var columns: [GridItem] {
    let n = type.isAccessibilitySize ? 1 : part.items.count == 4 ? 2 : min(3, max(1, part.items.count))
    return Array(repeating: GridItem(.flexible(), spacing: 14, alignment: .topLeading), count: n)
  }

  var body: some View {
    if part.items.count == 1 && look != .full, let one = part.items.first {
      FigureView(item: one, isBig: true).padding(.horizontal, onCard ? 0 : 4)
    } else {
      let all = LazyVGrid(columns: columns, alignment: .leading, spacing: 18) {
        ForEach(Array(part.items.enumerated()), id: \.offset) { _, item in
          FigureView(item: item, isBig: part.items.count == 1)
        }
      }
      if onCard { all } else { all.padding(.horizontal, 18).padding(.vertical, 17).card() }
    }
  }
}

/// A figure rolls from what it was to what it is. What it’s in is smaller than how many.
private struct FigureView: View {
  let item: FiguresPart.Item
  let isBig: Bool
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  /// “42.6 km” is 42.6 of something; “4 h 12 m” and “Not yet” are all one.
  private var split: (much: String, unit: String?) {
    let bits = item.value.split(separator: " ", omittingEmptySubsequences: false)
    guard bits.count == 2, bits[0].contains(where: \.isNumber), !bits[1].contains(where: \.isNumber), bits[1].count <= 5 else { return (item.value, nil) }
    return (String(bits[0]), String(bits[1]))
  }

  /// “180 to 238 W” in larger words: it goes on to a second line, and isn’t made smaller than the words round it.
  private var isLong: Bool { type > .large && split.unit == nil && item.value.contains(" ") }

  var body: some View {
    VStack(alignment: .leading, spacing: isBig ? 2 : 1) {
      if isBig { label }
      figure
        .monospacedDigit()
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: item.value)
        .lineLimit(isLong ? 2 : 1)
        .minimumScaleFactor(0.5)
      if !isBig { label }
      if let detail = item.detail { Text(detail).font(.footnote).foregroundStyle(Ink.soft) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(item.label)
    .accessibilityValue([item.value, item.detail].compactMap { $0 }.joined(separator: ", "))
  }

  private var figure: Text {
    let is2 = split, much = Text(is2.much).font(isBig ? Font.largeTitle.weight(.bold) : Font.title.weight(.bold)).tracking(-0.6).foregroundStyle(Ink.main)
    guard let unit = is2.unit else { return much }
    return much + Text("\u{2009}" + unit).font(isBig ? Font.title3.weight(.semibold) : Font.subheadline.weight(.semibold)).foregroundStyle(Ink.soft)
  }
  private var label: some View { Text(item.label).font(.subheadline).foregroundStyle(Ink.soft) }
}

// MARK: - Something to choose

/// One of some. Side by side where they fit, along a line that’s pushed where they’re short, under each other where there’s a few that aren’t, and Apple’s own menu
/// where there’s many.
struct ChoosePartView: View {
  private let part: ChoosePart
  private let id: String
  /// What’s just been chosen, until the page says so itself.
  @State private var mine: String?
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  init(_ part: ChoosePart, id: String) {
    self.part = part
    self.id = id
  }

  private var on: String { mine ?? part.on }
  private var isKinds: Bool { !part.items.isEmpty && part.items.allSatisfy { $0.glyph != nil } }
  private var isShort: Bool { part.items.count <= 8 && part.items.allSatisfy { $0.label.count <= 14 } }

  var body: some View {
    VStack(alignment: .leading, spacing: 7) {
      if let title = part.title, !title.isEmpty {
        Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft).padding(.horizontal, 4).accessibilityHidden(true)
      }
      laid
    }
    .onChange(of: part.on) { _, _ in mine = nil }
    .task(id: mine) {
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
  }

  @ViewBuilder private var laid: some View {
    if isKinds { KindChips(label: part.label, items: part.items, on: on) { chose($0) } } else if type.isAccessibilitySize { rows } else {
      ViewThatFits(in: .horizontal) {
        Segments(label: part.label, items: part.items, on: on) { chose($0) }
        rows
      }
    }
  }

  @ViewBuilder private var rows: some View {
    if isShort, !type.isAccessibilitySize { KindChips(label: part.label, items: part.items, on: on) { chose($0) } } else if part.items.count <= 5 { ChoiceRows(label: part.label, items: part.items, on: on) { chose($0) } } else {
      ChoiceMenu(label: part.label, items: part.items, on: on) { chose($0) } shown: { words in
        HStack(spacing: 10) {
          Text(words).font(.body.weight(.semibold)).foregroundStyle(Ink.main).multilineTextAlignment(.leading)
          Spacer(minLength: 8)
          Image(systemName: "chevron.up.chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft)
        }
        .modifier(Boxed())
      }
    }
  }

  private func chose(_ to: String) {
    mine = to
    native.press(id, value: to)
  }
}

struct Chip: View {
  let label: String
  let isOn: Bool
  var isWide = false
  /// All of its words are always there: in a row of the same widths, one with more to say takes the room it needs.
  var isWhole = false
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard

  var body: some View {
    let words = Text(label)
      .font(.subheadline.weight(.semibold))
      .lineLimit(1)
      .minimumScaleFactor(0.75)
      .fixedSize(horizontal: isWhole, vertical: false)
      .padding(.horizontal, 15)
      .frame(maxWidth: isWide ? .infinity : nil, minHeight: Look.tap)
    if isOn {
      words
        .foregroundStyle(Glow.onAccent)
        .background(Glow.accent, in: Capsule())
        .contentShape(Capsule())
    } else if look == .full && !onCard {
      words.foregroundStyle(Ink.main).glass(22, live: true)
    } else {
      words.foregroundStyle(Ink.main).background(Ink.fill, in: Capsule()).contentShape(Capsule())
    }
  }
}

// MARK: - Breathing

/// A ring to breathe with. Still for someone who asked for less motion.
struct BreathePartView: View {
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.pageShows) private var shows

  var body: some View {
    ring
      .frame(maxWidth: .infinity)
      .padding(.vertical, 30)
      .accessibilityElement()
      .accessibilityLabel("A ring to breathe with, about seven breaths a minute")
  }

  @ViewBuilder private var ring: some View {
    let circle = Circle().strokeBorder(Ink.main, lineWidth: 2).opacity(0.6).frame(width: 132, height: 132)
    if still || !shows {
      circle
    } else {
      circle.phaseAnimator([0.72, 1.0]) { ring, size in
        ring.scaleEffect(size)
      } animation: { _ in
        .easeInOut(duration: 4.4)
      }
    }
  }
}
