import SwiftUI

/// The times that were chosen, on one warm card. One that was moved has a line of the days, with where it was and where it is.
struct TrustChosenView: View {
  let part: TrustChosen

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      VStack(spacing: 0) {
        ForEach(Array(part.rows.enumerated()), id: \.element.id) { n, row in
          if n > 0 { RowLine(lead: 0) }
          TrustTimeRow(row: row)
        }
      }
      .modifier(TrustWarm())
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

private struct TrustTimeRow: View {
  let row: TrustChosen.One
  /// A finger has it at where it was, and not where it is.
  @State private var isFirst = false

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(spacing: 11) {
        GlyphTile(row.glyph)
        Text(row.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
      }
      VStack(alignment: .leading, spacing: 1) {
        Text(row.now).font(.title3.weight(.bold)).tracking(-0.3).foregroundStyle(Ink.main)
        if let more = row.more { Text(more).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .fixedSize(horizontal: false, vertical: true)
      .opacity(isFirst ? 0.6 : 1)
      if let from = row.from, let to = row.to { TrustMoved(from: from, to: to, marks: row.marks ?? [], now: row.now, had: row.had ?? "", isFirst: $isFirst) }
      if let had = row.had {
        Text(had)
          .font(.subheadline.weight(isFirst ? .semibold : .regular))
          .foregroundStyle(isFirst ? Ink.main : Ink.soft)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(18)
  }
}

/// The days between, with a ring where it was and a bead where it is. The bead’s slid back to see what there was first, and rests at whichever it’s nearer.
private struct TrustMoved: View {
  let from: Double
  let to: Double
  let marks: [TrustChosen.Mark]
  let now: String
  let had: String
  @Binding var isFirst: Bool
  @State private var held: Double?
  @State private var wide: CGFloat = 0
  @State private var isSeen = false
  @Environment(\.accessibilityReduceMotion) private var still

  private static let bead: CGFloat = 26
  private var rest: Double { isFirst ? from : to }
  private var at: Double { isSeen || still ? held ?? rest : from }

  private func x(_ part: Double) -> CGFloat { Self.bead / 2 + (wide - Self.bead) * CGFloat(part) }

  var body: some View {
    VStack(spacing: 4) {
      ZStack(alignment: .leading) {
        Capsule().fill(Ink.fill).frame(height: 5)
        let low: CGFloat = x(min(from, at)), high: CGFloat = x(max(from, at))
        Capsule().fill(Glow.accent).frame(width: max(5, high - low), height: 5).offset(x: low)
        Circle().fill(Room.paper).overlay { Circle().strokeBorder(Glow.words, lineWidth: 2.5) }.frame(width: 14, height: 14).offset(x: x(from) - 7)
        Circle().fill(Glow.go).overlay { Circle().strokeBorder(.white, lineWidth: 2.5) }.shadow(color: .black.opacity(0.18), radius: 4, y: 2).frame(width: Self.bead, height: Self.bead).offset(x: x(at) - Self.bead / 2)
      }
      .frame(height: 44)
      .frame(maxWidth: .infinity, alignment: .leading)
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
      .contentShape(Rectangle())
      .gesture(SidePull(right: true, left: true, moved: { slide($0) }, ended: { letGo($0) }))
      .onTapGesture { turn() }
      days
    }
    .sensoryFeedback(.selection, trigger: isFirst)
    .firstSeen { withAnimation(still ? nil : .spring(response: 0.6, dampingFraction: 0.82).delay(0.12)) { isSeen = true } }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("When it is, and what there was first")
    .accessibilityValue(isFirst ? had : now)
    .accessibilityAdjustableAction { _ in turn() }
  }

  private var days: some View {
    ZStack(alignment: .leading) {
      ForEach(Array(marks.enumerated()), id: \.offset) { _, mark in
        Text(mark.t).font(.caption).monospacedDigit().foregroundStyle(Ink.soft).fixedSize().frame(width: 60).offset(x: x(mark.at) - 30)
      }
    }
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func place(_ moved: CGFloat) -> Double {
    let room = Double(max(1, wide - Self.bead))
    return TrustSums.between(from, to, rest + Double(moved) / room)
  }
  private func slide(_ moved: CGFloat) { held = place(moved) }
  private func letGo(_ moved: CGFloat) {
    let first = moved == 0 ? isFirst : TrustSums.isFirst(from: from, to: to, at: place(moved))
    withAnimation(still ? nil : Animation.small) {
      isFirst = first
      held = nil
    }
  }
  private func turn() { withAnimation(still ? nil : Animation.small) { isFirst.toggle() } }
}

/// What was looked at, one after another down a line that draws itself, and beside each what it couldn’t be.
struct TrustLookedView: View {
  let part: TrustLooked
  @State private var isSeen = false
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      PartTitle(title: part.title)
      VStack(spacing: 0) {
        ForEach(Array(part.rows.enumerated()), id: \.element.id) { n, row in
          TrustStep(row: row, isLast: n == part.rows.count - 1, isDrawn: isSeen || still, wait: Double(n) * 0.07)
        }
      }
      .padding(.horizontal, 4)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .firstSeen { isSeen = true }
  }
}

private struct TrustStep: View {
  let row: TrustLooked.One
  let isLast: Bool
  let isDrawn: Bool
  let wait: Double
  @ScaledMetric(relativeTo: .body) private var size: CGFloat = 42
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    if let href = row.href {
      Button { native.open(href) } label: { words(true) }.buttonStyle(Pressing(small: 0.985)).grows(String(href.prefix { $0 != "?" && $0 != "#" }), corner: 18)
    } else { words(false).accessibilityElement(children: .combine) }
  }

  private func words(_ leads: Bool) -> some View {
    HStack(spacing: 15) {
      GlyphTile(row.glyph, size: 42)
      VStack(alignment: .leading, spacing: 1) {
        Text(row.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
        if let not = row.not { Text(not).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      if leads { Glyph("next", size: 15).foregroundStyle(Ink.soft).opacity(0.7) }
    }
    .padding(.vertical, 8)
    .frame(minHeight: 71)
    .background(alignment: .leading) { if !isLast { line } }
    .contentShape(Rectangle())
  }

  /// From the middle of this one to the middle of the next, behind both.
  private var line: some View {
    let across: CGFloat = min(size, 52)
    return GeometryReader { room in
      Rectangle()
        .fill(LinearGradient(colors: [Glow.hex(0xffcf9b), Glow.hex(0xef8f2e)], startPoint: .top, endPoint: .bottom))
        .frame(width: 3, height: room.size.height)
        .scaleEffect(y: isDrawn ? 1 : 0, anchor: .top)
        .animation(still ? nil : .easeOut(duration: 0.22).delay(wait), value: isDrawn)
        .offset(x: across / 2 - 1.5, y: room.size.height / 2)
    }
    .accessibilityHidden(true)
  }
}
