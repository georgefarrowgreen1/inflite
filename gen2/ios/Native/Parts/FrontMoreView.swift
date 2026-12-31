import SwiftUI

/// A part of what Fitness begins with, drawn.
struct FrontMoreView: View {
  let part: FrontMore
  let id: String

  var body: some View {
    switch part {
    // (the page has it up behind the clock. Among other things it’s only what it says)
    case .land(let p): LandView(part: p, tall: 330, top: 26).frame(height: 330).clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    case .outs(let p): FrontOutings(part: p)
    case .next(let p): FrontNextView(part: p)
    case .balance(let p): FrontBalanceView(part: p)
    case .seven(let p): FrontWeek(part: p)
    case .vitals(let p): FrontBody(part: p)
    case .doors(let p): FrontDoorsView(part: p)
    }
  }
}

/// A title with a word beside it, which may be somewhere to go.
struct FrontTitle: View {
  let title: String
  var end: String?
  var act: Act?
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    across {
      PartTitle(title: title)
      if let act {
        Button { native.press(act) } label: {
          Text(act.label).font(.subheadline.weight(.semibold)).foregroundStyle(Glow.words).frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.vertical, -12)
      } else if let end { Text(end).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft).padding(.leading, 4) }
    }
    .padding(.trailing, 4)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

// MARK: - What they did

struct FrontOutings: View {
  let part: FrontOuts
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = part.title { FrontTitle(title: title, act: part.end) }
      if part.big == true, part.items.count == 1 { FrontOuting(it: part.items[0], isWide: true) } else if part.big == true, part.items.count == 2 { pair } else { row }
    }
  }

  private var pair: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
    return across { ForEach(part.items) { FrontOuting(it: $0, isWide: type.isAccessibilitySize) } }
  }

  private var row: some View {
    ScrollView(.horizontal) {
      HStack(alignment: .top, spacing: 9) {
        ForEach(part.items) { it in
          if part.big == true { FrontOuting(it: it, isWide: false).frame(width: 172) } else { FrontSmall(it: it) }
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, Room.side)
    }
    .scrollIndicators(.hidden)
    .padding(.horizontal, -Room.side)
  }
}

/// One of today’s, large.
private struct FrontOuting: View {
  let it: FrontOuts.One
  let isWide: Bool
  @State private var isDrawn = false
  @Environment(\.dynamicTypeSize) private var type
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @ScaledMetric(relativeTo: .title) private var large: CGFloat = 28

  var body: some View {
    Button { native.open(it.one.href) } label: {
      let laid = isWide && !type.isAccessibilitySize ? AnyLayout(HStackLayout(spacing: 18)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
      laid {
        OutingMark(one: it.one, thick: 3.4, isDrawn: still || isDrawn, glows: true)
          .frame(width: 104, height: 104)
          .frame(maxWidth: isWide ? nil : .infinity, alignment: .center)
        words
      }
      .padding(16)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .card()
      .contentShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
    }
    .buttonStyle(Pressing(small: 0.98))
    .grows(it.one.href, corner: 26)
    .firstSeen { withAnimation(.easeInOut(duration: 1.1)) { isDrawn = true } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(it.one.title), \(it.one.says)")
    .accessibilityAddTraits(.isButton)
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 3) {
      if isWide { Text(it.one.title).font(.headline).foregroundStyle(Ink.main).lineLimit(2) }
      let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 4))
      across {
        Text(type.isAccessibilitySize ? [it.one.value, it.one.unit].compactMap { $0 }.joined(separator: " ") : it.one.value).font(.system(size: large, weight: .bold)).tracking(-0.6).foregroundStyle(Ink.main)
        if let unit = it.one.unit {
          if !type.isAccessibilitySize { Text(unit).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft) }
          if !isWide { Spacer(minLength: 4) }
          Text(isWide ? "in \(it.time)" : it.time).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main)
        }
      }
      .monospacedDigit()
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      Text(it.detail).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
    }
    .multilineTextAlignment(.leading)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct FrontSmall: View {
  let it: FrontOuts.One
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.open(it.one.href) } label: {
      VStack(alignment: .leading, spacing: 4) {
        OutingMark(one: it.one, thick: 3, isDrawn: true).frame(width: 84, height: 84).frame(maxWidth: .infinity)
        HStack(alignment: .firstTextBaseline, spacing: 3) {
          Text(it.one.value).font(.title3.weight(.bold)).foregroundStyle(Ink.main)
          if let unit = it.one.unit { Text(unit).font(.footnote.weight(.semibold)).foregroundStyle(Ink.soft) }
        }
        .monospacedDigit()
        .fixedSize()
        Text(it.detail).font(.footnote).foregroundStyle(Ink.soft).fixedSize()
      }
      .padding(12)
      .frame(minWidth: 122, maxHeight: .infinity, alignment: .topLeading)
      .card(22)
      .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
    .buttonStyle(Pressing())
    .grows(it.one.href, corner: 22)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(it.one.title), \(it.one.says)")
    .accessibilityAddTraits(.isButton)
  }
}

// MARK: - How it felt

/// How hard it was, as five colours. The one that’s chosen is lit.
struct FrontFelt: View {
  let part: ChoosePart
  let id: String
  /// More than one was done today, so it says which.
  let isNamed: Bool
  /// Five of its own, from the easiest, where they aren’t these.
  var inks: [Color]?
  var glows = true
  @State private var mine: String?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private static let usual: [Color] = [0x6fb1ea, 0x55b98d, 0xf3b13e, 0xf0803c, 0xea5148].map { Glow.hex($0) }
  private var on: String { mine ?? part.on }

  var body: some View {
    VStack(alignment: .leading, spacing: 9) {
      Text(isNamed ? part.label : "How did it feel?").font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft).padding(.horizontal, 4).accessibilityHidden(true)
      HStack(spacing: 5) {
        ForEach(part.items.indices, id: \.self) { n in one(n) }
      }
    }
    .padding(.top, 10)
    .sensoryFeedback(.selection, trigger: mine) { _, now in now != nil }
    .onChange(of: part.on) { _, _ in mine = nil }
    .task(id: mine) {
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(part.label)
  }

  private func one(_ n: Int) -> some View {
    let item = part.items[n], isOn = item.id == on, all: [Color] = inks.flatMap { $0.isEmpty ? nil : $0 } ?? Self.usual, ink: Color = all[min(n, all.count - 1)]
    let first: CGFloat = n == 0 ? 22 : 9, last: CGFloat = n == part.items.count - 1 ? 22 : 9
    return Button {
      withAnimation(still ? nil : Animation.small) { mine = item.id }
      native.press(id, value: item.id)
    } label: {
      VStack(spacing: 8) {
        UnevenRoundedRectangle(topLeadingRadius: first, bottomLeadingRadius: first, bottomTrailingRadius: last, topTrailingRadius: last, style: .continuous)
          .fill(ink)
          .frame(height: 46)
          .shadow(color: ink.opacity(isOn && glows ? 0.75 : 0), radius: 11)
          .opacity(isOn ? 1 : 0.34)
        Text(item.label)
          .font(.footnote.weight(isOn ? .bold : .semibold))
          .foregroundStyle(isOn ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Ink.soft))
          .lineLimit(1)
          .minimumScaleFactor(0.6)
          .dynamicTypeSize(...DynamicTypeSize.xxLarge)
      }
      .frame(maxWidth: .infinity)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .accessibilityLabel(item.label)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

// MARK: - What’s next

struct FrontNextView: View {
  let part: FrontNext
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(spacing: 18) {
      if let href = part.href {
        Button { native.open(href) } label: { label.contentShape(Rectangle()) }
          .buttonStyle(Pressing(small: 0.985))
          .grows(href, corner: 26)
      } else { label }
      if let acts = part.acts, !acts.isEmpty { buttons(acts) }
    }
    .padding(18)
    .environment(\.onCard, true)
    .card()
  }

  @ViewBuilder private var label: some View {
    if part.over != nil, !type.isAccessibilitySize {
      HStack(spacing: 16) {
        words
        if !part.bits.isEmpty { PlanShape(pieces: part.bits, gap: 2, round: 4).frame(width: 112, height: 74) }
      }
      .accessibilityElement(children: .combine)
    } else {
      VStack(alignment: .leading, spacing: 18) {
        words
        if !part.bits.isEmpty { PlanShape(pieces: part.bits, gap: 2.4, round: 5).frame(height: 84) }
      }
      .accessibilityElement(children: .combine)
    }
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 3) {
      if let over = part.over { Text(over).font(.subheadline).foregroundStyle(Ink.soft) }
      let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
      across {
        Text(part.title).font(.title2.weight(.bold)).tracking(-0.4).foregroundStyle(Ink.main).frame(maxWidth: .infinity, alignment: .leading)
        if part.over == nil { Text(part.time).font(.title3.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main).fixedSize() }
      }
      let says = [part.over == nil ? nil : part.time, part.says].compactMap { $0 }.joined(separator: ". ")
      if !says.isEmpty { Text(says).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// The one that begins it is wide, with a short one beside it.
  @ViewBuilder private func buttons(_ acts: [Act]) -> some View {
    if acts.count == 2, acts[0].kind == .go, acts[1].label.count < 9, !type.isAccessibilitySize {
      HStack(spacing: 9) {
        ActButton(acts[0])
        ActButton(acts[1]).frame(width: 112)
      }
    } else { ActsRow(acts: acts) }
  }
}
