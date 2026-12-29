import SwiftUI

/// One thing in a list: opened, ticked, switched, or pulled to a side for what’s behind it.
struct RowView: View {
  private let row: PaperRow
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.nearHour) private var near
  @Environment(\.arrows) private var arrows
  @State private var pulled: CGFloat = 0
  @State private var asks = false
  @State private var asking: Act?
  /// What’s just been pressed, shown until the page says so itself.
  @State private var mine: Bool?

  init(_ row: PaperRow) { self.row = row }

  /// As far as a pull has to go to do what’s behind it.
  private static let far: CGFloat = 84

  private var isPast: Bool { row.tone == .past }
  private var isLate: Bool { row.tone == .late }
  private var isUnread: Bool { row.tone == .unread }
  private var isReady: Bool { abs(pulled) >= Self.far }

  /// Only a glyph each: at its end. Any with words are under it.
  private var beside: [Act] { (row.acts ?? []).filter { $0.small == true } }
  private var under: [Act] { (row.acts ?? []).filter { $0.small != true } }

  /// It’s at about the hour the sun’s been dragged to. (Its time is only read here to light the row up.)
  private var isNear: Bool {
    guard let near, let end = row.end else { return false }
    let bits = end.split(separator: ":")
    guard bits.count == 2, bits[1].count == 2, let h = Double(bits[0]), let m = Double(bits[1]) else { return false }
    return abs(h + m / 60 - near) <= 0.75
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      line
      if !under.isEmpty { ActsRow(acts: under) }
    }
    .padding(.horizontal, Room.card)
    .padding(.vertical, 11)
    .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
    .background { if isNear || row.chosen == true { Rectangle().fill(Ink.fill).opacity(0.7) } }
    .opacity(isPast ? 0.62 : 1)
    .offset(x: pulled)
    .background { behind }
    .clipped()
    .contentShape(Rectangle())
    .gesture(SidePull(right: row.right != nil, left: row.left != nil, moved: { pull($0) }, ended: { letGo($0) }))
    .sensoryFeedback(.impact(weight: .light), trigger: isReady) { _, now in now }
    .modifier(Asking(act: asking ?? Act(id: row.id, label: ""), asks: $asks))
    .accessibilityActions {
      if let act = row.right { Button(act.label) { does(act) } }
      if let act = row.left { Button(act.label) { does(act) } }
    }
    .onChange(of: row.tick) { _, _ in mine = nil }
    .onChange(of: row.turn) { _, _ in mine = nil }
    .task(id: mine) {
      // (if the page never says so, it wasn’t done, and it goes back to how it is)
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 4_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
  }

  // MARK: - The row itself

  @ViewBuilder private var line: some View {
    HStack(spacing: 12) {
      if let tick = row.tick { TickButton(on: mine ?? tick.on, title: row.title) { press(tick) }.disabled(tick.off == true).opacity(tick.off == true ? 0.45 : 1) }
      if let turn = row.turn {
        Toggle(isOn: Binding(get: { mine ?? turn.on }, set: { _ in press(turn) })) { words }
          .tint(Glow.gold)
          .disabled(turn.off == true)
      } else if row.href != nil || row.press != nil {
        Button { if abs(pulled) < 4 { native.go(row.href, row.press) } } label: { words.contentShape(Rectangle()) }
          .buttonStyle(Pressing(small: 0.985))
          .disabled(row.off == true)
          .opacity(row.off == true ? 0.45 : 1)
      } else {
        words.accessibilityElement(children: .combine)
      }
      ForEach(beside) { act in SmallAct(act: act) }
    }
  }

  private var words: some View {
    HStack(spacing: 12) {
      lead
      if type.isAccessibilitySize {
        VStack(alignment: .leading, spacing: 3) {
          titles
          end
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        titles.frame(maxWidth: .infinity, alignment: .leading)
        end
      }
      if isUnread { Circle().fill(Glow.words).frame(width: 9, height: 9).accessibilityLabel("New") }
      if row.chosen == true { Glyph("check", size: 18).foregroundStyle(Glow.words) } else if row.chosen == false { Circle().strokeBorder(Ink.soft, lineWidth: 1.5).frame(width: 20, height: 20).accessibilityHidden(true) }
      if arrows, row.href != nil, row.chosen != true { Glyph("next", size: 15).foregroundStyle(Ink.soft).opacity(0.7) }
    }
    .accessibilityAddTraits(row.chosen == true ? .isSelected : [])
  }

  /// All as wide as each other, so that titles line up down the page.
  @ViewBuilder private var lead: some View {
    if row.face != nil || row.pic != nil || row.glyph != nil {
      Group {
        if let face = row.face {
          FaceView(face, size: Room.lead)
        } else if let pic = row.pic {
          Picture(pic)
            .frame(width: Room.lead, height: Room.lead)
            .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
        } else if let glyph = row.glyph {
          GlyphTile(glyph, isLate: isLate)
        }
      }
      .frame(minWidth: Room.lead)
    }
  }

  private var titles: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(row.title)
        .font(.body.weight(isUnread ? .bold : .semibold))
        .tracking(-0.2)
        .foregroundStyle(Ink.main)
        .strikethrough(row.tick != nil && (mine ?? row.tick?.on ?? false), color: nil)
      if let detail = row.detail {
        Text(detail)
          .font(.subheadline)
          .foregroundStyle(Ink.soft)
      }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
  }

  @ViewBuilder private var end: some View {
    if let end = row.end {
      Text(end)
        .font(.subheadline.weight(isUnread ? .semibold : .regular))
        .monospacedDigit()
        .foregroundStyle(isLate ? AnyShapeStyle(Look.bad) : isUnread ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.soft))
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: end)
    }
  }

  // MARK: - What’s behind it

  @ViewBuilder private var behind: some View {
    if pulled > 0, let act = row.right {
      side(act, .leading)
    } else if pulled < 0, let act = row.left {
      side(act, .trailing)
    }
  }

  private func side(_ act: Act, _ edge: Alignment) -> some View {
    let isBad = act.kind == .danger
    return ZStack(alignment: edge) {
      Rectangle().fill(isBad ? Glow.hex(0xc4333d) : Glow.accent).opacity(isReady ? 1 : 0.72)
      VStack(spacing: 2) {
        if let glyph = act.glyph { Glyph(glyph, size: 20) }
        Text(act.label).font(.caption.weight(.semibold)).lineLimit(1)
      }
      .foregroundStyle(isBad ? Color.white : Glow.onAccent)
      .scaleEffect(isReady ? 1.08 : 1)
      .animation(still ? nil : Animation.small, value: isReady)
      .padding(.horizontal, Room.card)
    }
    .accessibilityHidden(true)
  }

  private func pull(_ x: CGFloat) {
    let can = x > 0 ? row.right != nil : row.left != nil
    guard can else {
      pulled = 0
      return
    }
    // (past where it does it, it gives less and less)
    let far = Self.far, much = abs(x)
    pulled = (x < 0 ? -1 : 1) * (much <= far ? much : far + (much - far) * 0.45)
  }

  private func letGo(_ x: CGFloat) {
    let act = !isReady || x == 0 ? nil : pulled > 0 ? row.right : row.left
    withAnimation(still ? nil : Animation.small) { pulled = 0 }
    if let act { does(act) }
  }

  private func does(_ act: Act) {
    if act.off == true { return }
    if act.sure != nil {
      asking = act
      asks = true
    } else {
      native.press(act)
    }
  }

  private func press(_ flag: Flag) {
    let next = !(mine ?? flag.on)
    withAnimation(still ? nil : Animation.small) { mine = next }
    native.press(flag.id, value: next ? "on" : "off")
  }
}

/// The round tick at the start of something to do.
struct TickButton: View {
  let on: Bool
  let title: String
  let does: () -> Void
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    Button(action: does) {
      ZStack {
        Circle().strokeBorder(Ink.soft, lineWidth: 2).opacity(on ? 0 : 1)
        Circle().fill(Glow.accent).scaleEffect(on ? 1 : 0.2).opacity(on ? 1 : 0)
        Image(systemName: "checkmark")
          .font(.system(size: 13, weight: .bold))
          .foregroundStyle(Glow.onAccent)
          .scaleEffect(on ? 1 : 0.2)
          .opacity(on ? 1 : 0)
      }
      .frame(width: 26, height: 26)
      .animation(still ? nil : .spring(response: 0.34, dampingFraction: 0.55), value: on)
      .frame(width: Look.tap, height: Look.tap)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .padding(.horizontal, (Room.lead - Look.tap) / 2)
    .sensoryFeedback(.success, trigger: on) { _, now in now }
    .accessibilityLabel(title)
    .accessibilityValue(on ? "Done" : "Not done")
    .accessibilityAddTraits(on ? .isSelected : [])
  }
}
