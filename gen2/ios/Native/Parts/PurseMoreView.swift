import SwiftUI

/// One of the parts Money’s own pages are made of.
struct PurseMoreView: View {
  let part: PurseMore
  let id: String

  var body: some View {
    switch part {
    case .top(let its): PurseTopView(part: its)
    case .months(let its): PurseMonthsView(part: its)
    case .went(let its): PurseWentView(part: its)
    case .bill(let its): PurseBillView(part: its)
    }
  }
}

/// What a page is about, straight on the ground.
struct PurseTopView: View {
  let part: PurseTopPart
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      VStack(alignment: .leading, spacing: 2) {
        if let before = part.before { Text(before).font(.title3.weight(.semibold)).foregroundStyle(Ink.soft).padding(.horizontal, FitsRoom.side) }
        ShelfBig(value: part.value, unit: part.unit)
        if let text = part.text { Text(text).font(.title3.weight(.semibold)).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).padding(.horizontal, FitsRoom.side) }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(part.said)
      .accessibilityAddTraits(.isHeader)
      if let side = part.side, !side.isEmpty {
        let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(alignment: .top, spacing: 28))
        across { ForEach(side) { one in beside(one) } }.padding(.horizontal, FitsRoom.side)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func beside(_ one: PurseTopPart.Side) -> some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(one.value).font(.title2.weight(.bold)).monospacedDigit().foregroundStyle(Ink.main)
      Text(one.label).font(.subheadline).foregroundStyle(Ink.soft)
    }
    .fixedSize(horizontal: false, vertical: true)
    .accessibilityElement(children: .combine)
  }
}

/// What it went on, as one bar in its colours. Each opens what’s in it.
struct PurseWentView: View {
  let part: PurseWentPart
  @Environment(Native.self) private var native

  private var all: [ShelfStrip.Part] { part.items.map { ShelfStrip.Part(id: $0.id, label: $0.label, value: $0.value, part: $0.part, ink: $0.ink) } }

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      FitsSay(title: part.title)
      ShelfStrip(all: all, pressed: opens)
    }
  }
  private func opens(_ id: String) {
    guard let href = part.items.first(where: { $0.id == id })?.href else { return }
    native.open(href)
  }
}
