import SwiftUI

/// What’s wearing out: a ring for how far each has gone, and how far’s left. One that’s due has its button there; pressed, any of them opens in place.
struct KitWear: View {
  let part: WearBit
  @State private var open: String?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      VStack(spacing: 0) {
        ForEach(Array(part.rows.enumerated()), id: \.element.id) { n, row in
          if n > 0 { RowLine(lead: WearRow.lead) }
          WearRow(row: row, isOpen: open == row.id) { withAnimation(still ? .easeOut(duration: 0.2) : Animation.small) { open = open == row.id ? nil : row.id } }
        }
        if let end = part.end {
          if !part.rows.isEmpty { RowLine(lead: WearRow.lead) }
          Button { native.press(end) } label: {
            HStack(spacing: RowView.gap) {
              Glyph(end.glyph ?? "plus", size: 18).frame(width: WearRow.lead)
              Text(end.label).font(.body.weight(.medium)).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
              Spacer(minLength: 0)
            }
            .foregroundStyle(Glow.words)
            .padding(.horizontal, Room.card)
            .padding(.vertical, 8)
            .frame(minHeight: 56)
            .contentShape(Rectangle())
          }
          .buttonStyle(Pressing(small: 0.985))
          .disabled(end.off == true)
          .opacity(end.off == true ? 0.5 : 1)
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .card()
      .environment(\.onCard, true)
    }
    .sensoryFeedback(.selection, trigger: open)
  }
}

private struct WearRow: View {
  let row: WearBit.One
  let isOpen: Bool
  let does: () -> Void
  static let lead: CGFloat = 40
  @Environment(\.dynamicTypeSize) private var type

  private var isDue: Bool { row.due == true }
  private var isNear: Bool { isDue || row.part >= 0.85 }

  var body: some View {
    VStack(spacing: 0) {
      let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
      across {
        Button(action: does) { words }.buttonStyle(Pressing(small: 0.985))
        if isDue, !isOpen, let done = row.acts.first { WearDone(act: done) }
      }
      .padding(.horizontal, Room.card)
      .padding(.vertical, 11)
      if isOpen {
        VStack(alignment: .leading, spacing: 12) {
          if let more = row.more { Text(more).font(.subheadline).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
          if !row.acts.isEmpty { ActsRow(acts: row.acts) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Room.card)
        .padding(.bottom, 16)
        .transition(.opacity)
      }
    }
  }

  private var words: some View {
    HStack(spacing: RowView.gap) {
      WearRing(part: row.part, isNear: isNear)
      VStack(alignment: .leading, spacing: 1) {
        Text(row.name).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
        Text(row.says).font(.subheadline.weight(isNear ? .semibold : .regular)).foregroundStyle(isNear ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.soft))
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      if !isDue || isOpen { Glyph("down", size: 15).foregroundStyle(Ink.soft).opacity(0.7).rotationEffect(.degrees(isOpen ? 180 : 0)) }
    }
    .frame(minHeight: 44)
    .contentShape(Rectangle())
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(row.name)
    .accessibilityValue(row.says)
    .accessibilityHint(isOpen ? "Closes it" : "Opens it here")
    .accessibilityAddTraits(.isButton)
  }
}

private struct WearDone: View {
  let act: Act
  @State private var asks = false
  @Environment(Native.self) private var native

  var body: some View {
    Button { if act.sure != nil { asks = true } else { native.press(act) } } label: {
      Text(act.label)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(Ink.main)
        .fixedSize()
        .padding(.horizontal, 16)
        .frame(minHeight: 36)
        .background(Ink.fill, in: Capsule())
        .frame(minHeight: 44)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .modifier(Asking(act: act, asks: $asks))
  }
}

/// How far round the way to the next one it’s gone. It fills as it’s first seen.
struct WearRing: View {
  let part: Double
  let isNear: Bool
  @State private var isSeen = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let to: Double = min(1, max(0.02, part))
    ZStack {
      Circle().stroke(Ink.fill, lineWidth: 5)
      Circle()
        .trim(from: 0, to: isSeen || still ? to : 0)
        .stroke(isNear ? BikeInk.hot : BikeInk.quiet, style: StrokeStyle(lineWidth: 5, lineCap: .round))
        .rotationEffect(.degrees(-90))
    }
    .padding(2.5)
    .frame(width: 40, height: 40)
    .animation(still ? nil : .spring(response: 0.7, dampingFraction: 0.9), value: to)
    .firstSeen { withAnimation(still ? nil : .spring(response: 0.9, dampingFraction: 0.9)) { isSeen = true } }
    .accessibilityHidden(true)
  }
}

/// Shoes, and anything else that wears out as a whole: how worn each is along a bar.
struct KitPairs: View {
  let part: PairsBit

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      VStack(spacing: 0) {
        ForEach(Array(part.rows.enumerated()), id: \.element.id) { n, row in
          if n > 0 { RowLine(lead: PairRow.lead) }
          PairRow(row: row, glyph: part.title == "Shoes" ? "shoes" : "fitness")
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .card()
    }
  }
}

private struct PairRow: View {
  let row: PairsBit.One
  let glyph: String
  static let lead: CGFloat = 40
  @State private var isSeen = false
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Button { native.open(row.href) } label: {
      HStack(spacing: RowView.gap) {
        Glyph(glyph, size: 24).foregroundStyle(row.due == true ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.soft)).frame(width: Self.lead)
        VStack(alignment: .leading, spacing: 7) {
          ViewThatFits(in: .horizontal) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
              name.lineLimit(1)
              Spacer(minLength: 0)
              says.lineLimit(1)
            }
            VStack(alignment: .leading, spacing: 1) {
              name
              says
            }
            .fixedSize(horizontal: false, vertical: true)
          }
          if let part = row.part { bar(part) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        Glyph("next", size: 15).foregroundStyle(Ink.soft).opacity(0.7)
      }
      .padding(.horizontal, Room.card)
      .padding(.vertical, 13)
      .frame(minHeight: 64)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .grows(row.href)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(row.name)
    .accessibilityValue(row.says)
    .accessibilityAddTraits(.isButton)
    .accessibilityAction { native.open(row.href) }
  }

  private var name: some View { Text(row.name).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main).multilineTextAlignment(.leading) }
  private var says: some View {
    Text(row.says).font(.subheadline.weight(row.due == true ? .semibold : .regular)).monospacedDigit().foregroundStyle(row.due == true ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.soft)).multilineTextAlignment(.leading)
  }

  private func bar(_ part: Double) -> some View {
    let to: Double = isSeen || still ? min(1, max(0.02, part)) : 0
    return Capsule().fill(Ink.fill)
      .overlay {
        GeometryReader { room in Capsule().fill(row.due == true || part >= 0.85 ? BikeInk.hot : BikeInk.quiet).frame(width: max(0, room.size.width * CGFloat(to))) }
      }
      .frame(height: 7)
      .firstSeen { withAnimation(still ? nil : .spring(response: 0.9, dampingFraction: 0.9)) { isSeen = true } }
  }
}
