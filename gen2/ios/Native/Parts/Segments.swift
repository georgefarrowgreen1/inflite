import SwiftUI

/// One of a few, side by side. What’s chosen has a thumb on it that slides to the next, or goes along with a finger.
struct Segments: View {
  let label: String
  let items: [ChoosePart.Item]
  let on: String
  let choose: (String) -> Void
  /// Where a finger has the thumb, from the start, and where it was when it was taken hold of.
  @State private var held: CGFloat?
  @State private var from: CGFloat?
  @State private var wide: CGFloat = 0
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard
  @Environment(\.colorScheme) private var scheme

  private var step: CGFloat { items.isEmpty ? 0 : wide / CGFloat(items.count) }
  private var at: Int? { items.firstIndex { $0.id == on } }
  /// The one under the thumb just now.
  private var under: Int? {
    guard let held, step > 0 else { return at }
    return min(items.count - 1, max(0, Int((held / step).rounded())))
  }

  var body: some View {
    Even {
      ForEach(Array(items.enumerated()), id: \.element.id) { n, item in one(item, isOn: n == under) }
    }
    .background(alignment: .leading) { thumb }
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .padding(3)
    .modifier(SegmentBack(isGlass: look == .full && !onCard))
    .contentShape(Capsule())
    .gesture(SidePull(right: items.count > 1, left: items.count > 1, moved: { slide($0) }, ended: { _ in letGo() }))
    .sensoryFeedback(.selection, trigger: under)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }

  private func one(_ item: ChoosePart.Item, isOn: Bool) -> some View {
    Button {
      guard item.id != on else { return }
      choose(item.id)
    } label: {
      Text(item.label)
        .font(.subheadline.weight(.semibold))
        .lineLimit(1)
        .fixedSize()
        .foregroundStyle(isOn ? Ink.main : Ink.soft)
        .padding(.horizontal, 10)
        .frame(maxWidth: .infinity, minHeight: 38)
        // (and the edge round it, so that it’s as tall to touch as anything else)
        .contentShape(Rectangle().inset(by: -3))
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(item.id == on ? .isSelected : [])
  }

  @ViewBuilder private var thumb: some View {
    if let at, step > 0 {
      Capsule()
        .fill(scheme == .dark ? Color.white.opacity(0.24) : Color.white)
        .shadow(color: .black.opacity(0.12), radius: 4, y: 2)
        .frame(width: step)
        .scaleEffect(held == nil || still ? 1 : 1.04)
        .offset(x: held ?? CGFloat(at) * step)
        .animation(still ? nil : .spring(response: 0.36, dampingFraction: 0.78), value: at)
        .animation(still ? nil : Animation.small, value: held == nil)
    }
  }

  private func slide(_ x: CGFloat) {
    guard step > 0 else { return }
    let start = from ?? CGFloat(at ?? 0) * step
    from = start
    held = min(max(0, start + x), wide - step)
  }
  private func letGo() {
    let to = under
    from = nil
    if let to, to != at { choose(items[to].id) }
    withAnimation(still ? nil : .spring(response: 0.36, dampingFraction: 0.78)) { held = nil }
  }
}

private struct SegmentBack: ViewModifier {
  let isGlass: Bool

  @ViewBuilder func body(content: Content) -> some View {
    if isGlass { content.glass(22, live: true) } else { content.background(Ink.fill, in: Capsule()) }
  }
}

/// All the same width, which is the widest’s where there’s no more room than that.
private struct Even: Layout {
  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let needs = subviews.map { $0.sizeThatFits(.unspecified) }, most = needs.map(\.width).max() ?? 0, tall = needs.map(\.height).max() ?? 0
    let least = most * CGFloat(subviews.count)
    guard let width = proposal.width, width.isFinite else { return CGSize(width: least, height: tall) }
    return CGSize(width: max(least, width), height: tall)
  }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    let each = bounds.width / CGFloat(max(1, subviews.count))
    for (n, view) in subviews.enumerated() { view.place(at: CGPoint(x: bounds.minX + CGFloat(n) * each, y: bounds.minY), proposal: .init(width: each, height: bounds.height)) }
  }
}

// MARK: - More of them than fit side by side

/// A few with a lot to say: under one another on a card, with a tick at the one that’s chosen.
struct ChoiceRows: View {
  let label: String
  let items: [ChoosePart.Item]
  let on: String
  let choose: (String) -> Void
  @Environment(\.onCard) private var onCard

  var body: some View {
    let all = VStack(spacing: 0) {
      ForEach(Array(items.enumerated()), id: \.element.id) { n, item in
        if n > 0 { RowLine(lead: 0) }
        Button { if item.id != on { choose(item.id) } } label: {
          HStack(spacing: 12) {
            Text(item.label).font(.body.weight(.medium)).foregroundStyle(Ink.main).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
            ChosenMark(on: item.id == on)
          }
          .padding(.horizontal, Room.card)
          .padding(.vertical, 9)
          .frame(minHeight: 52)
          .contentShape(Rectangle())
        }
        .buttonStyle(Pressing(small: 0.985))
        .accessibilityAddTraits(item.id == on ? .isSelected : [])
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
    if onCard { all.padding(.horizontal, -Room.card) } else { all.card() }
  }
}

/// Many: Apple’s own menu, out of what’s chosen now.
struct ChoiceMenu<Shown: View>: View {
  let label: String
  let items: [ChoosePart.Item]
  let on: String
  let choose: (String) -> Void
  @ViewBuilder let shown: (String) -> Shown

  private var now: String? { items.first { $0.id == on }?.label }

  var body: some View {
    Menu {
      Picker(label, selection: Binding(get: { on }, set: { choose($0) })) {
        ForEach(items) { item in Text(item.label).tag(item.id) }
      }
      .pickerStyle(.inline)
    } label: {
      shown(now ?? "Choose")
    }
    .menuOrder(.fixed)
    .accessibilityLabel(label)
    .accessibilityValue(now ?? "Nothing chosen")
  }
}

/// What’s chosen, and that there’s more: at the end of a row, or in a box of its own.
struct ChosenWords: View {
  let words: String

  var body: some View {
    HStack(spacing: 6) {
      Text(words).multilineTextAlignment(.trailing)
      Image(systemName: "chevron.up.chevron.down").font(.footnote.weight(.semibold)).accessibilityHidden(true)
    }
    .foregroundStyle(Ink.soft)
  }
}

/// Each with its glyph where it has one, along a line that’s pushed: what sort of thing it’s to be, or what’s shown.
struct KindChips: View {
  let label: String
  let items: [ChoosePart.Item]
  let on: String
  let choose: (String) -> Void
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.paperLook) private var look
  @Environment(\.onCard) private var onCard

  var body: some View {
    ScrollViewReader { reader in
      ScrollView(.horizontal) {
        HStack(spacing: 8) { ForEach(items) { item in chip(item) } }.padding(.horizontal, Room.side)
      }
      .scrollIndicators(.hidden)
      .scrollClipDisabled()
      .padding(.horizontal, -Room.side)
      .onAppear { reader.scrollTo(on, anchor: .center) }
      .onChange(of: on) { _, now in withAnimation(still ? nil : Animation.small) { reader.scrollTo(now, anchor: .center) } }
    }
    .sensoryFeedback(.selection, trigger: on)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(label)
  }

  private func chip(_ item: ChoosePart.Item) -> some View {
    let isOn = item.id == on
    return Button { if !isOn { choose(item.id) } } label: {
      HStack(spacing: 7) {
        if let glyph = item.glyph { Glyph(glyph, size: 19) }
        Text(item.label).font(.subheadline.weight(.semibold)).lineLimit(1).fixedSize()
      }
      .foregroundStyle(isOn ? AnyShapeStyle(Room.ground) : AnyShapeStyle(Ink.main))
      .padding(.horizontal, 16)
      .frame(minHeight: 46)
      .modifier(ChipBack(isOn: isOn, isGlass: look == .full && !onCard))
      .animation(still ? nil : Animation.small, value: isOn)
    }
    .buttonStyle(Pressing())
    .accessibilityAddTraits(isOn ? .isSelected : [])
    .id(item.id)
  }
}

private struct ChipBack: ViewModifier {
  let isOn: Bool
  let isGlass: Bool

  @ViewBuilder func body(content: Content) -> some View {
    if isOn { content.background(Ink.main, in: Capsule()).contentShape(Capsule()) } else if isGlass { content.glass(23, live: true) } else { content.background(Ink.fill, in: Capsule()).contentShape(Capsule()) }
  }
}
