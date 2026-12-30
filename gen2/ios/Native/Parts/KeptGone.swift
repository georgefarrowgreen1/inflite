import SwiftUI

/// What’s in the bin, each with a ring for the days it has left. One pulled to the left is put back.
struct KeptGone: View {
  let part: GoneBit
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      VStack(spacing: 0) {
        ForEach(Array(part.rows.enumerated()), id: \.element.id) { n, row in
          VStack(spacing: 0) {
            if n > 0 { RowLine(lead: GoneRow.lead) }
            GoneRow(row: row)
          }
          .transition(.opacity)
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
      .card()
      .environment(\.onCard, true)
      .animation(still ? .easeOut(duration: 0.2) : Animation.small, value: part.rows.map(\.id))
    }
  }
}

private struct GoneRow: View {
  let row: GoneBit.One
  static let lead: CGFloat = 40
  /// How wide what’s behind it is, and as far as it’s pulled to stay open.
  private static let wide: CGFloat = 96
  private static let green = Glow.hex(0x1f9d74)
  @State private var pulled: CGFloat = 0
  /// Where it was when this pull began.
  @State private var from: CGFloat = 0
  @State private var across: CGFloat = 0
  @State private var thrown = 0
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var isChoosing: Bool { row.chosen != nil }
  /// Pulled so far that letting go does it.
  private var isFar: Bool { -pulled > max(Self.wide * 1.9, across * 0.5) }

  var body: some View {
    Button(action: pressed) { line }
      .buttonStyle(Pressing(small: 0.985))
      .offset(x: pulled)
      .background(alignment: .trailing) { if pulled < 0 { behind } }
      .clipped()
      .contentShape(Rectangle())
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { across = $0 }
      .gesture(SidePull(right: !isChoosing && pulled < 0, left: !isChoosing, moved: { pull($0) }, ended: { letGo($0) }))
      .sensoryFeedback(.impact(weight: .light), trigger: isFar) { _, now in now }
      .sensoryFeedback(.selection, trigger: row.chosen)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(row.title)
      .accessibilityValue(row.said)
      .accessibilityAddTraits(row.chosen == true ? [.isButton, .isSelected] : .isButton)
      .accessibilityAction { pressed() }
      .accessibilityActions { if !isChoosing { Button(row.back.label) { native.press(row.back) } } }
      .task(id: thrown) {
        // (it couldn’t be put back, and it’s still here)
        guard thrown > 0 else { return }
        try? await Task.sleep(nanoseconds: 3_000_000_000)
        if !Task.isCancelled { shut() }
      }
      .onChange(of: isChoosing) { _, _ in shut() }
  }

  private var line: some View {
    HStack(spacing: RowView.gap) {
      if let chosen = row.chosen { ChosenMark(on: chosen).frame(width: Self.lead) } else {
        GlyphTile(row.glyph, size: 40).opacity(KeptSums.seen(row.part, from: 0.35))
      }
      VStack(alignment: .leading, spacing: 1) {
        Text(row.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
        if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .opacity(KeptSums.seen(row.part, from: 0.6))
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      if let left = row.left { KeptRing(left: left, part: row.part ?? 0) }
    }
    .padding(.horizontal, Room.card)
    .padding(.vertical, 11)
    .frame(minHeight: 68)
    .contentShape(Rectangle())
  }

  private var behind: some View {
    Button(action: back) {
      Rectangle().fill(Self.green)
        .overlay {
          VStack(spacing: 4) {
            Glyph(row.back.glyph ?? "undo", size: 20)
            Text(row.back.label).font(.footnote.weight(.semibold)).lineLimit(1).fixedSize()
          }
          .foregroundStyle(Color.white)
          .scaleEffect(isFar ? 1.08 : 1)
          .animation(still ? nil : Animation.small, value: isFar)
        }
        .clipped()
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .frame(width: -pulled)
    .frame(maxHeight: .infinity)
    .accessibilityHidden(true)
  }

  private func pressed() { if pulled < 0 { shut() } else { native.press(row.id) } }
  private func pull(_ x: CGFloat) {
    let to = from + x
    pulled = to > 0 ? to * 0.12 : to
  }
  private func letGo(_ x: CGFloat) {
    let to = from + x
    if isFar, to < -Self.wide { back() } else if to < -Self.wide * 0.55 { settle(-Self.wide) } else { shut() }
  }
  private func settle(_ x: CGFloat) {
    from = x
    withAnimation(still ? nil : Animation.small) { pulled = x }
  }
  private func shut() { settle(0) }
  private func back() {
    if still { shut() } else { settle(-max(across, 320)) }
    thrown += 1
    native.press(row.back)
  }
}

/// The days it has left, and how much of all of them that is. It goes round to where it is as it’s first seen.
struct KeptRing: View {
  let left: Int
  let part: Double
  @State private var isSeen = false
  @ScaledMetric(relativeTo: .footnote) private var size: CGFloat = 38
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    let to: Double = isSeen || still ? min(1, max(0.02, part)) : 0, across = min(size, 56)
    ZStack {
      Circle().stroke(Ink.fill, lineWidth: 4)
      Circle()
        .trim(from: 0, to: to)
        .stroke(left <= KeptSums.few ? Glow.hex(0xdf4a3c) : Glow.hex(0xf0902c), style: StrokeStyle(lineWidth: 4, lineCap: .round))
        .rotationEffect(.degrees(-90))
      Text(String(left)).font(.system(size: across * 0.37, weight: .bold)).monospacedDigit().foregroundStyle(Ink.main)
    }
    .padding(2)
    .frame(width: across, height: across)
    .firstSeen { withAnimation(still ? nil : .spring(response: 0.9, dampingFraction: 0.9)) { isSeen = true } }
    .accessibilityHidden(true)
  }
}
