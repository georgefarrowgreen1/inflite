import SwiftUI

/// What was understood of what’s being said: its day as a leaf of a calendar, what and when, who with, and what’s known about then. Pressed, there’s all of it to say.
struct LetterAddCard: View {
  let card: LetterAdding.Card
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type
  @ScaledMetric(relativeTo: .largeTitle) private var number: CGFloat = 40

  var body: some View {
    VStack(spacing: 0) {
      Button { native.press(card.press) } label: { what.contentShape(Rectangle()) }
        .buttonStyle(Pressing(small: 0.985))
        .accessibilityHint("Say more about it")
      if card.foot != nil || !card.moves.isEmpty {
        Rectangle().fill(Ink.line).frame(height: 0.7)
        VStack(alignment: .leading, spacing: 10) {
          if let foot = card.foot { then(foot) }
          if !card.moves.isEmpty { LetterFlow { ForEach(card.moves) { act in Button { native.press(act) } label: { Chip(label: act.label, isOn: false) }.buttonStyle(Pressing()) } } }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
      }
    }
    .card(26)
  }

  private var what: some View {
    HStack(spacing: 15) {
      if let leaf = card.leaf { day(leaf) } else { GlyphTile(card.glyph, size: 44) }
      VStack(alignment: .leading, spacing: 2) {
        Text(card.title).font(.title3.weight(.bold)).tracking(-0.3).foregroundStyle(Ink.main)
        if let when = card.when { Text(when).font(.subheadline).foregroundStyle(Ink.soft).contentTransition(.numericText()) }
        if let more = card.more { Text(more).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .lineLimit(3)
      .frame(maxWidth: .infinity, alignment: .leading)
      if !card.who.isEmpty, !type.isAccessibilitySize { faces }
    }
    .padding(16)
    .accessibilityElement(children: .combine)
  }
  private func day(_ leaf: LetterAdding.Leaf) -> some View {
    VStack(spacing: 1) {
      Text(leaf.week).font(.footnote.weight(.bold)).foregroundStyle(LetterInk.leaf)
      Text(leaf.day).font(.system(size: number, weight: .bold)).monospacedDigit().foregroundStyle(Ink.main).contentTransition(.numericText())
      Text(leaf.month).font(.footnote).foregroundStyle(Ink.soft)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .frame(minWidth: 62)
    .fixedSize()
  }
  /// Three at most, over one another; the rest are a number.
  private var faces: some View {
    HStack(spacing: -12) {
      ForEach(card.who.prefix(card.who.count > 3 ? 2 : 3), id: \.id) { face in FaceView(face, size: 44).overlay { Circle().strokeBorder(Room.paper, lineWidth: card.who.count > 1 ? 2 : 0) } }
      if card.who.count > 3 { Text("+\(card.who.count - 2)").font(.footnote.weight(.bold)).foregroundStyle(Ink.main).frame(width: 44, height: 44).background(Ink.fill, in: Circle()).background(Room.paper, in: Circle()) }
    }
  }
  private func then(_ foot: LetterAdding.Foot) -> some View {
    HStack(spacing: 10) {
      Glyph(foot.glyph, size: 19)
      Text(foot.text).font(.subheadline).fixedSize(horizontal: false, vertical: true)
    }
    .foregroundStyle(foot.bad == true ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.soft))
    .accessibilityElement(children: .combine)
  }
}

enum LetterInk {
  static let leaf = Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 1, green: 0.55, blue: 0.49, alpha: 1) : UIColor(red: 0.796, green: 0.231, blue: 0.169, alpha: 1) })

  /// Each sort of thing has its own two colours, and the second’s its ring.
  static func pair(_ label: String) -> (Color, Color) {
    switch label {
    case "Plan": (Glow.hex(0xff9d7a), Glow.hex(0xdd4c3c))
    case "To-do": (Glow.hex(0x5fc79b), Glow.hex(0x1f8a5f))
    case "Note": (Glow.hex(0xf6bd4e), Glow.hex(0xcf860f))
    case "List": (Glow.hex(0x6fb4ee), Glow.hex(0x2f6fc4))
    case "Route": (Glow.hex(0xffb067), Glow.hex(0xe0701a))
    case "Trip": (Glow.hex(0xb9a2ff), Glow.hex(0x6c4fd0))
    case "Person": (Glow.hex(0xff8fc0), Glow.hex(0xc23a80))
    default: (Glow.hex(0xaab3c6), Glow.hex(0x5d6780))
    }
  }
}

/// The sorts of thing there are to add: four across, or one row that’s drawn along while there’s a keyboard under it.
struct LetterKinds: View {
  let kinds: [LetterAdding.Kind]
  let more: [LetterAdding.Kind]
  let isRow: Bool
  /// The one that’s just been pressed, until the page has it.
  @State private var mine: String?
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.accessibilityReduceMotion) private var still

  private var on: String? { mine ?? kinds.first { $0.on == true }?.id }

  var body: some View {
    VStack(spacing: 6) {
      if isRow || type.isAccessibilitySize {
        ScrollView(.horizontal) { HStack(alignment: .top, spacing: 14) { ForEach(kinds) { one in round(one).fixedSize() } }.padding(.horizontal, 16).padding(.top, 6) }
          .scrollIndicators(.hidden)
          .padding(.horizontal, -16)
      } else {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4, alignment: .top), count: 4), spacing: 14) { ForEach(kinds) { one in round(one) } }.padding(.top, 6)
      }
      if !more.isEmpty { LetterFlow(gap: 4) { ForEach(more) { one in quiet(one) } } }
    }
    .onChange(of: kinds) { _, _ in mine = nil }
    .animation(still ? nil : Animation.small, value: on)
    .sensoryFeedback(.selection, trigger: mine) { _, now in now != nil }
  }

  private func press(_ one: LetterAdding.Kind) {
    if one.value != nil { mine = one.id }
    native.press(one.press, value: one.value)
  }
  private func round(_ one: LetterAdding.Kind) -> some View {
    let two = LetterInk.pair(one.label), isOn = one.id == on
    return Button { press(one) } label: {
      VStack(spacing: 9) {
        Glyph(one.glyph, size: 26)
          .foregroundStyle(Color.white)
          .frame(width: 58, height: 58)
          .background(LinearGradient(colors: [two.0, two.1], startPoint: .topLeading, endPoint: .bottomTrailing), in: Circle())
          .overlay { Circle().strokeBorder(two.1, lineWidth: 3).padding(-6).opacity(isOn ? 1 : 0).scaleEffect(isOn ? 1 : 0.9) }
          .dynamicTypeSize(...DynamicTypeSize.large)
        Text(one.label).font(.subheadline.weight(isOn ? .bold : .medium)).foregroundStyle(Ink.main).lineLimit(1).minimumScaleFactor(0.8)
      }
      .frame(minWidth: 64, maxWidth: .infinity)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .accessibilityLabel(one.label)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
  private func quiet(_ one: LetterAdding.Kind) -> some View {
    Button { press(one) } label: { Text(one.label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft).padding(.horizontal, 12).frame(minHeight: 44).contentShape(Rectangle()) }
      .buttonStyle(Pressing())
  }
}
