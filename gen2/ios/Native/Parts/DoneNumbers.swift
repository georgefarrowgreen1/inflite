import SwiftUI

/// The number that matters most. A finger along it goes back through what it was; pressed, it’s changed.
struct DoneHold: View {
  let part: HoldBit
  @State private var held: Int?
  @State private var isHeld = false
  @State private var wide: CGFloat = 340
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 96
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var last: Int { part.was.count - 1 }
  private var spot: HoldBit.Was? { held.flatMap { part.was.indices.contains($0) ? part.was[$0] : nil } }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Button { native.press(part.press) } label: { figure }
        .buttonStyle(Pressing(small: 0.98))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(part.label)
        .accessibilityValue(spot.map { "\($0.label): \($0.value) \(part.unit)" } ?? "\(part.value) \(part.unit). \(part.change?.text ?? "")")
        .accessibilityHint("Changes it")
        .accessibilityAddTraits(.isButton)
        .accessibilityAdjustableAction { way in if last > 0 { held = min(last, max(0, (held ?? last) + (way == .increment ? 1 : -1))) } }
      if last > 0 { dots }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .modifier(HoldSlid(isOn: last > 0) { x in
      if let x {
        if !isHeld { isHeld = true }
        let now = min(last, max(0, Int((x / max(1, wide) * CGFloat(last)).rounded())))
        if held != now { held = now }
      } else { isHeld = false }
    })
    .sensoryFeedback(.selection, trigger: held) { _, _ in isHeld }
    .task(id: isHeld) {
      guard !isHeld, held != nil else { return }
      try? await Task.sleep(nanoseconds: 1_200_000_000)
      if !Task.isCancelled { withAnimation(still ? .easeInOut(duration: 0.15) : Animation.page) { held = nil } }
    }
    .padding(.bottom, 10)
  }

  private var figure: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(part.label).font(.body).foregroundStyle(Ink.soft)
      HStack(alignment: .firstTextBaseline, spacing: 7) {
        Text(spot?.value ?? part.value)
          .font(.system(size: large, weight: .heavy))
          .tracking(-4)
          .monospacedDigit()
          .foregroundStyle(Ink.main)
          .contentTransition(still ? .identity : .numericText())
        Text(part.unit).font(.title3.weight(.bold)).foregroundStyle(Ink.soft)
      }
      .lineLimit(1)
      .minimumScaleFactor(0.35)
      under
    }
    .multilineTextAlignment(.leading)
    .animation(still ? nil : Animation.small, value: held)
    .padding(.horizontal, 4)
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
  }

  @ViewBuilder private var under: some View {
    if let spot { Text(spot.label).font(.body.weight(.semibold)).foregroundStyle(Ink.main) } else if let change = part.change {
      HStack(spacing: 5) {
        if let way = change.way { Glyph(way == .up ? "up" : "fell", size: 15) }
        Text(change.text).font(.body.weight(.semibold))
      }
      .foregroundStyle(change.way == .up ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.soft))
    }
  }

  private var dots: some View {
    let on = held ?? last
    return HStack(spacing: 0) {
      ForEach(part.was.indices, id: \.self) { n in
        if n > 0 { Rectangle().fill(Ink.line).frame(height: 2) }
        Circle().fill(n == on ? AnyShapeStyle(Glow.accent) : AnyShapeStyle(Ink.soft)).frame(width: n == on ? 14 : 7, height: n == on ? 14 : 7)
      }
    }
    .frame(height: 44)
    .padding(.horizontal, 4)
    .animation(still ? nil : Animation.small, value: on)
    .accessibilityHidden(true)
  }
}

private struct HoldSlid: ViewModifier {
  let isOn: Bool
  let moved: (CGFloat?) -> Void

  func body(content: Content) -> some View { if isOn { content.modifier(Slid(moved: moved)) } else { content } }
}

/// The rest of them, three to a line. Each is changed by pressing it.
struct DoneSmalls: View {
  let part: SmallsBit
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type
  @ScaledMetric(relativeTo: .title) private var large: CGFloat = 28

  private var across: Int { type.isAccessibilitySize ? 1 : part.items.count == 1 ? 1 : part.items.count == 2 || part.items.count == 4 ? 2 : 3 }

  var body: some View {
    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 9, alignment: .top), count: across), spacing: 9) {
      ForEach(part.items) { one in
        Button { native.press(one.press) } label: { card(one) }
          .buttonStyle(Pressing())
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(one.says)
          .accessibilityHint("Changes it")
          .accessibilityAddTraits(.isButton)
      }
    }
  }

  private func card(_ one: SmallsBit.One) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      HStack(alignment: .top, spacing: 4) {
        Text(one.value).font(.system(size: large, weight: .bold)).tracking(-0.8).monospacedDigit().foregroundStyle(Ink.main).lineLimit(1).minimumScaleFactor(0.5).contentTransition(.numericText())
        Spacer(minLength: 0)
        if one.waits == true { Image(systemName: "arrow.triangle.2.circlepath").font(.caption.weight(.semibold)).foregroundStyle(Glow.words) }
      }
      Text(one.label).font(.footnote).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
    }
    .padding(14)
    .frame(maxWidth: .infinity, minHeight: 88, maxHeight: .infinity, alignment: .topLeading)
    .card(22)
    .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
  }
}

/// Where each zone begins, as bars that are longer the harder it is.
struct DoneBands: View {
  let part: BandsBit
  let id: String
  @State private var drawn = false
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.colorScheme) private var scheme
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
      laid {
        PartTitle(title: part.title).frame(maxWidth: .infinity, alignment: .leading)
        if let detail = part.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft).padding(.horizontal, 4) }
      }
      if let choose = part.choose { ChoosePartView(ChoosePart(label: choose.label, title: nil, items: choose.items, on: choose.on), id: id) }
      VStack(spacing: 7) { ForEach(part.rows.indices, id: \.self) { band(part.rows[$0], $0) } }
        .firstSeen { drawn = true }
    }
    .padding(.top, 10)
  }

  private func band(_ one: BandsBit.Band, _ at: Int) -> some View {
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(spacing: 10))
    let full: CGFloat = drawn || still ? CGFloat(one.part) * 0.58 : 0
    return laid {
      Text(one.name).font(.body.weight(.semibold)).foregroundStyle(Ink.main).frame(maxWidth: .infinity, alignment: .leading)
      Text(one.value).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main)
      if part.rows.contains(where: { $0.heart != nil }) { heart(one.heart) }
    }
    .fixedSize(horizontal: false, vertical: true)
    .padding(.horizontal, 15)
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity, minHeight: 47)
    .background {
      // (paler than it might be, for the words on it to be read in the light and in the dark)
      ZStack(alignment: .leading) {
        Room.paper
        Glow.zone(one.zone).opacity(scheme == .dark ? 0.5 : 0.8).scaleEffect(x: full, anchor: .leading)
      }
    }
    .clipShape(RoundedRectangle(cornerRadius: 17, style: .continuous))
    .animation(still ? nil : Animation.page.delay(Double(at) * 0.04), value: drawn)
    .animation(still ? nil : Animation.page, value: part)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(one.name)
    .accessibilityValue(one.value + (one.heart.map { ", heart from \($0)" } ?? ""))
  }

  private func heart(_ from: String?) -> some View {
    HStack(spacing: 4) {
      if let from {
        Image(systemName: "heart.fill").font(.caption).foregroundStyle(Glow.coral)
        Text(from).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main)
      }
    }
    .frame(minWidth: 58, alignment: .trailing)
  }
}
