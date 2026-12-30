import SwiftUI

/// What’s theirs: each figure on a card of its own, side by side.
struct InvestMine: View {
  let part: MineBit
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(alignment: .top, spacing: 10))
      laid {
        ForEach(Array(part.items.enumerated()), id: \.offset) { _, item in
          InvestFigureView(item: item)
            .padding(.horizontal, 13)
            .padding(.vertical, 14)
            .frame(maxWidth: .infinity, maxHeight: type.isAccessibilitySize ? nil : .infinity, alignment: .topLeading)
            .card(22)
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      if let says = part.says { Text(says).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 4) }
    }
  }
}

/// A figure, and under it what it is.
private struct InvestFigureView: View {
  let item: FigureBit
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(item.value)
        .font(.title2.weight(.bold))
        .tracking(-0.7)
        .monospacedDigit()
        .foregroundStyle(Ink.main)
        .lineLimit(1)
        .minimumScaleFactor(0.55)
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: item.value)
      Text(item.label).font(.subheadline).foregroundStyle(Ink.soft).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(item.label)
    .accessibilityValue(item.value)
  }
}

/// Where its price is between its lowest and its highest: the year’s, and quietly under that the day’s.
struct InvestSits: View {
  let part: SitsBit

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      PartTitle(title: part.title)
      VStack(alignment: .leading, spacing: 20) {
        ForEach(part.rows) { row in SitsRow(row: row, isMain: row.id == part.rows.first?.id) }
      }
      .padding(.horizontal, 18)
      .padding(.top, 20)
      .padding(.bottom, 16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .card()
    }
  }
}

private struct SitsRow: View {
  let row: SitsBit.Row
  let isMain: Bool
  @State private var wide: CGFloat = 0
  @State private var isSeen = false
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let thick: CGFloat = isMain ? 12 : 6, thumb: CGFloat = isMain ? 26 : 16
    let to: CGFloat = isSeen || still ? CGFloat(row.at ?? 0) : 0
    VStack(alignment: .leading, spacing: 13) {
      if let label = row.label { Text(label).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.main) }
      Capsule()
        .fill(LinearGradient(colors: [Glow.hex(0xb9c0f2), Glow.hex(0x4657c9)], startPoint: .leading, endPoint: .trailing))
        .frame(height: thick)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
        .overlay(alignment: .leading) {
          if row.at != nil {
            Circle()
              .fill(Color.white)
              .overlay { Circle().strokeBorder(Color.black.opacity(0.06), lineWidth: 0.5) }
              .shadow(color: .black.opacity(0.28), radius: 4, y: 2)
              .frame(width: thumb, height: thumb)
              .offset(x: max(0, wide - thumb) * to)
          }
        }
        .frame(height: thumb)
      let ends = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(spacing: 10))
      ends {
        Text(row.low)
        if !type.isAccessibilitySize { Spacer(minLength: 0) }
        Text(row.high)
      }
      .font(.subheadline)
      .monospacedDigit()
      .foregroundStyle(Ink.soft)
    }
    .firstSeen { withAnimation(still ? nil : .spring(response: 0.5, dampingFraction: 0.82)) { isSeen = true } }
    .animation(still ? nil : Animation.small, value: row.at)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(row.says)
  }
}

/// What sort of thing it is, where it’s sold, and what it pays.
struct InvestAbout: View {
  let part: AboutBit
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      PartTitle(title: part.title)
      VStack(alignment: .leading, spacing: 14) {
        let top = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
        top {
          Text(part.name).font(.body.weight(.semibold)).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true)
          if !type.isAccessibilitySize { Spacer(minLength: 0) }
          if let code = part.code { Text(code).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        if let text = part.text { Text(text).font(.body).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true) }
        if !part.items.isEmpty {
          let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12)) : AnyLayout(HStackLayout(alignment: .top, spacing: 34))
          laid { ForEach(Array(part.items.enumerated()), id: \.offset) { _, item in InvestFigureView(item: item) } }
        }
      }
      .padding(.horizontal, 18)
      .padding(.vertical, 16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .card()
    }
  }
}
