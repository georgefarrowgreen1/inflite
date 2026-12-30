import SwiftUI

/// Any part of a page. One this app hasn’t got draws nothing: the page then says “See all of it”.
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
    case .month, .hills, .blocks, .beat, .dots, .track: PartOfWhole(part: part)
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
    case .track(let p): TrackPartView(p)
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
      .tracking(-0.2)
      .modifier(OnLake(quiet: false))
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, 6)
      .padding(.top, 14)
      .accessibilityAddTraits(.isHeader)
  }
}

/// Words with nothing behind them but the lake: white over the picture, as a page’s title is, and the page’s own ink once its frost is up.
private struct OnLake: ViewModifier {
  let quiet: Bool
  @EnvironmentObject private var stage: Stage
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
  @Environment(\.dynamicTypeSize) private var type

  init(_ part: FiguresPart) { self.part = part }

  private var columns: [GridItem] {
    let n = type.isAccessibilitySize ? 1 : part.items.count == 4 ? 2 : min(3, max(1, part.items.count))
    return Array(repeating: GridItem(.flexible(), spacing: 12, alignment: .topLeading), count: n)
  }

  var body: some View {
    if part.items.count == 1 && look != .full, let one = part.items.first {
      FigureView(item: one, isBig: true).padding(.horizontal, 4)
    } else {
      LazyVGrid(columns: columns, alignment: .leading, spacing: 14) {
        ForEach(Array(part.items.enumerated()), id: \.offset) { _, item in
          FigureView(item: item, isBig: part.items.count == 1)
        }
      }
      .padding(Room.card)
      .card()
    }
  }
}

/// A figure rolls from what it was to what it is.
private struct FigureView: View {
  let item: FiguresPart.Item
  let isBig: Bool
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      if isBig { label }
      Text(item.value)
        .font(isBig ? Font.largeTitle.weight(.bold) : Font.title2.weight(.bold))
        .monospacedDigit()
        .foregroundStyle(Ink.main)
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: item.value)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
      if !isBig { label }
      if let detail = item.detail { Text(detail).font(.footnote).foregroundStyle(Ink.soft) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(item.label)
    .accessibilityValue([item.value, item.detail].compactMap { $0 }.joined(separator: ", "))
  }

  private var label: some View { Text(item.label).font(.subheadline).foregroundStyle(Ink.soft) }
}

// MARK: - Something to choose

struct ChoosePartView: View {
  private let part: ChoosePart
  private let id: String
  @State private var mine: String?
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still

  init(_ part: ChoosePart, id: String) {
    self.part = part
    self.id = id
  }

  private var on: String { mine ?? part.on }

  var body: some View {
    if let title = part.title, !title.isEmpty {
      VStack(alignment: .leading, spacing: 8) {
        Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main).padding(.horizontal, 4).accessibilityHidden(true)
        row
      }
    } else {
      row
    }
  }

  private var row: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: 7) { chips(wide: true) }
      ScrollViewReader { reader in
        ScrollView(.horizontal) {
          HStack(spacing: 7) { chips(wide: false) }.padding(.horizontal, Room.side)
        }
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
        .padding(.horizontal, -Room.side)
        .onAppear { reader.scrollTo(on, anchor: .center) }
        .onChange(of: on) { _, now in withAnimation(still ? nil : Animation.small) { reader.scrollTo(now, anchor: .center) } }
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(part.label)
    .sensoryFeedback(.selection, trigger: on)
    .onChange(of: part.on) { _, _ in mine = nil }
    .task(id: mine) {
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
  }

  private func chips(wide: Bool) -> some View {
    ForEach(part.items) { item in
      Button {
        guard item.id != on else { return }
        withAnimation(still ? nil : Animation.small) { mine = item.id }
        native.press(id, value: item.id)
      } label: {
        Chip(label: item.label, isOn: item.id == on, isWide: wide, isWhole: true)
      }
      .buttonStyle(Pressing())
      .accessibilityAddTraits(item.id == on ? .isSelected : [])
      .id(item.id)
    }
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
