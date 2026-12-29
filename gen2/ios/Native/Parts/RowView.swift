import SwiftUI

/// One thing in a list: opened, ticked, switched, or pulled to a side for what’s behind it.
struct RowView: View {
  private let row: PaperRow
  @EnvironmentObject private var native: Native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.nearHour) private var near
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
      if let acts = row.acts, !acts.isEmpty { ActsRow(acts: acts) }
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
      if let tick = row.tick { TickButton(on: mine ?? tick.on, title: row.title) { press(tick) } }
      if let turn = row.turn {
        Toggle(isOn: Binding(get: { mine ?? turn.on }, set: { _ in press(turn) })) { words }
          .tint(Look.lime)
      } else if let href = row.href {
        Button { if abs(pulled) < 4 { native.open(href) } } label: { words.contentShape(Rectangle()) }
          .buttonStyle(Pressing(small: 0.985))
      } else {
        words.accessibilityElement(children: .combine)
      }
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
      if row.chosen == true { Glyph("check", size: 18).foregroundStyle(Ink.main) }
    }
    .accessibilityAddTraits(row.chosen == true ? .isSelected : [])
  }

  @ViewBuilder private var lead: some View {
    if isUnread { Circle().fill(Look.link).frame(width: 9, height: 9).accessibilityLabel("New") }
    if let face = row.face {
      FaceView(face)
    } else if let pic = row.pic {
      Picture(pic)
        .frame(width: 48, height: 48)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    } else if let glyph = row.glyph {
      Glyph(glyph).foregroundStyle(isLate ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.main))
    }
  }

  private var titles: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(row.title)
        .font(.body.weight(isUnread ? .bold : .semibold))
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
        .font(.callout.weight(.semibold))
        .monospacedDigit()
        .foregroundStyle(isLate ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.main))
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
      Rectangle().fill(isBad ? Look.bad : Look.lime).opacity(isReady ? 1 : 0.72)
      VStack(spacing: 2) {
        if let glyph = act.glyph { Glyph(glyph, size: 20) }
        Text(act.label).font(.caption.weight(.semibold)).lineLimit(1)
      }
      .foregroundStyle(isBad ? Look.surface : Look.onLime)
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
        Circle().strokeBorder(Ink.main, lineWidth: 2).opacity(on ? 0 : 0.7)
        Circle().fill(Look.lime).scaleEffect(on ? 1 : 0.2).opacity(on ? 1 : 0)
        Image(systemName: "checkmark")
          .font(.system(size: 13, weight: .bold))
          .foregroundStyle(Look.onLime)
          .scaleEffect(on ? 1 : 0.2)
          .opacity(on ? 1 : 0)
      }
      .frame(width: 26, height: 26)
      .animation(still ? nil : .spring(response: 0.34, dampingFraction: 0.55), value: on)
      .frame(width: Look.tap, height: Look.tap)
      .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .padding(.horizontal, -9)
    .sensoryFeedback(.success, trigger: on) { _, now in now }
    .accessibilityLabel(title)
    .accessibilityValue(on ? "Done" : "Not done")
    .accessibilityAddTraits(on ? .isSelected : [])
  }
}
