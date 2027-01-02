import SwiftUI

extension EnvironmentValues {
  /// How wide what’s at the start of each row of a list is, so that all its titles line up. Nil: as wide as this one’s own.
  @Entry var rowLead: CGFloat? = nil
  /// What’s drawn at its start in place of its glyph (`RowMini`).
  @Entry var rowMini: String? = nil
}

extension PaperRow {
  /// A face or a picture is as large as it’s good to look at; a tile or a tick is small.
  var lead: CGFloat {
    if let faces, !faces.isEmpty { return RowFaces.wide(faces.count) }
    return face != nil || pic != nil ? 44 : glyph != nil || tick != nil ? 32 : 0
  }
}

/// Everyone something would be seen by, each over the edge of the one before.
struct RowFaces: View {
  let faces: [Face]
  private nonisolated static let size: CGFloat = 36, step: CGFloat = 24

  nonisolated static func wide(_ n: Int) -> CGFloat { size + CGFloat(max(0, min(n, 3) - 1)) * step }

  var body: some View {
    HStack(spacing: Self.step - Self.size) {
      ForEach(faces.prefix(3), id: \.id) { face in
        FaceView(face, size: Self.size).overlay { Circle().strokeBorder(Room.sheet, lineWidth: 2) }
      }
    }
    .accessibilityHidden(true)
  }
}

/// Between two rows, from where their titles start.
struct RowLine: View {
  let lead: CGFloat

  var body: some View {
    Rectangle().fill(Ink.line).frame(height: 0.5)
      .padding(.leading, lead == 0 ? Room.card : Room.card + lead + RowView.gap)
      .padding(.trailing, Room.card)
      .accessibilityHidden(true)
  }
}

extension Glow {
  /// A switch that’s on.
  static let turned = hex(0xeb8a2f)
}

/// One thing in a list: opened, ticked, switched, or pulled to a side for what’s behind it.
struct RowView: View {
  private let row: PaperRow
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.arrows) private var arrows
  @Environment(\.rowLead) private var given
  @Environment(\.rowMini) private var mini
  @Environment(\.colorSchemeContrast) private var contrast
  @State private var pulled: CGFloat = 0
  @State private var wide: CGFloat = 0
  /// Thrown off to a side: how many times, for it to come back if it’s still on the page.
  @State private var thrown = 0
  @State private var asks = false
  @State private var asking: Act?
  /// What’s just been pressed, shown until the page says so itself.
  @State private var mine: Bool?
  /// How often a lock’s been pressed, which has its switch put where the page says each time.
  @State private var tries = 0

  init(_ row: PaperRow) { self.row = row }

  static let gap: CGFloat = 13
  /// A row’s never less than this.
  static let tall: CGFloat = 62
  /// As far as a pull has to go to do what’s behind it.
  private static let far: CGFloat = 96

  private var isPast: Bool { row.tone == .past }
  private var isLate: Bool { row.tone == .late }
  private var isUnread: Bool { row.tone == .unread }
  private var isReady: Bool { abs(pulled) >= Self.far }
  private var lead: CGFloat { given ?? row.lead }

  /// Only a glyph each: at its end. Any with words are under it.
  private var beside: [Act] { (row.acts ?? []).filter { $0.small == true } }
  private var under: [Act] { (row.acts ?? []).filter { $0.small != true } }

  var body: some View {
    #if DEBUG
      let _ = Strain.row()
    #endif
    all
      // (quieter, and its words can still be read)
      .opacity(isPast && contrast != .increased ? 0.8 : 1)
      .offset(x: pulled)
      .background { behind }
      .clipped()
      .contentShape(Rectangle())
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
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
      .task(id: thrown) {
        // (it was done and it’s still here, or it couldn’t be)
        guard thrown > 0 else { return }
        try? await Task.sleep(nanoseconds: 1_100_000_000)
        if !Task.isCancelled { withAnimation(still ? nil : Animation.page) { pulled = 0 } }
      }
  }

  private var all: some View {
    VStack(alignment: .leading, spacing: 0) {
      line
      if !under.isEmpty { ActsRow(acts: under).padding(.horizontal, Room.card).padding(.top, 2).padding(.bottom, 14) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  // MARK: - The row itself

  private var line: some View {
    HStack(spacing: 0) {
      if let tick = row.tick {
        TickButton(on: mine ?? tick.on, title: row.title, isTodo: tick.todo == true) { press(tick) }
          .padding(.horizontal, (max(lead, 32) - Room.lead) / 2)
          .padding(.leading, Room.card)
          .disabled(tick.off == true)
          .opacity(tick.off == true ? 0.45 : 1)
      }
      main
      ForEach(beside) { act in SmallAct(act: act) }
      if !beside.isEmpty { Color.clear.frame(width: 10, height: 1) }
    }
  }

  /// All of it’s pressed, up to the edges of the card.
  @ViewBuilder private var main: some View {
    if let turn = row.turn {
      let _ = tries
      Toggle(isOn: Binding(get: { mine ?? turn.on }, set: { _ in press(turn) })) { words }
        .tint(Glow.turned)
        .disabled(turn.off == true)
        .modifier(RowRoom(isAfter: row.tick != nil, isBefore: !beside.isEmpty))
    } else if row.href != nil || row.press != nil {
      Button { if abs(pulled) < 4 { native.go(row.href, row.press) } } label: {
        words.modifier(RowRoom(isAfter: row.tick != nil, isBefore: !beside.isEmpty)).contentShape(Rectangle())
      }
      .buttonStyle(Pressing(small: 0.985))
      .disabled(row.off == true)
      .opacity(row.off == true ? 0.45 : 1)
      .modifier(Leads(href: row.href))
    } else {
      words.modifier(RowRoom(isAfter: row.tick != nil, isBefore: !beside.isEmpty)).accessibilityElement(children: .combine)
    }
  }

  private var words: some View {
    HStack(spacing: Self.gap) {
      if row.face != nil || row.faces?.isEmpty == false || row.pic != nil || row.glyph != nil { start }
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
      if let chosen = row.chosen { ChosenMark(on: chosen) }
      if arrows, row.href != nil || row.press != nil, row.face == nil, row.chosen == nil, row.turn == nil { Glyph("next", size: 14).foregroundStyle(Ink.soft).opacity(0.65) }
    }
    .accessibilityAddTraits(row.chosen == true ? .isSelected : [])
  }

  /// All as wide as each other, so that titles line up down the page.
  private var start: some View {
    Group {
      if let faces = row.faces, !faces.isEmpty {
        RowFaces(faces: faces)
      } else if let face = row.face {
        FaceView(face, size: 44)
      } else if let pic = row.pic {
        Picture(pic)
          .frame(width: 44, height: 44)
          .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
      } else if let mini {
        RowMini(kind: mini, id: row.id)
      } else if let glyph = row.glyph {
        GlyphTile(glyph, isLate: isLate)
      }
    }
    .frame(minWidth: lead)
  }

  private var titles: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(row.title)
        .font(.body.weight(isUnread ? .bold : .semibold))
        .tracking(-0.2)
        .foregroundStyle(Ink.main)
        .strikethrough(row.tick?.crosses(mine: mine) == true, color: nil)
      if let detail = row.detail { said(detail).font(.subheadline).foregroundStyle(Ink.soft) }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
  }

  /// What somebody said is only begun here: all of it’s where it leads. Where the page has set it out in lines, as a letter’s subject and that it’s
  /// flagged or has files, there’s one of each, so that a long subject never pushes the rest out.
  @ViewBuilder private func said(_ detail: String) -> some View {
    let lines: [String] = detail.split(separator: "\n").prefix(3).map(String.init)
    if row.face == nil || row.href == nil || type.isAccessibilitySize {
      Text(detail)
    } else if lines.count > 1 {
      VStack(alignment: .leading, spacing: 1) {
        ForEach(lines.indices, id: \.self) { i in Text(lines[i]).lineLimit(1) }
      }
    } else {
      Text(detail).lineLimit(row.end == nil ? 2 : 1)
    }
  }

  @ViewBuilder private var end: some View {
    if let end = row.end {
      Text(end)
        .font(.subheadline.weight(isUnread ? .semibold : .regular))
        .monospacedDigit()
        .multilineTextAlignment(type.isAccessibilitySize ? .leading : .trailing)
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

  /// Only as wide as the row’s been pulled. Its words wait at the edge, and go along with the finger once it’s far enough.
  private func side(_ act: Act, _ edge: Alignment) -> some View {
    let isBad = act.kind == .danger, over: Alignment = pulled > 0 ? .trailing : .leading
    return Rectangle()
      .fill(isBad ? Glow.hex(0xc4333d) : Glow.accent)
      .overlay(alignment: isReady ? over : edge) {
        VStack(spacing: 3) {
          if let glyph = act.glyph { Glyph(glyph, size: 21) }
          Text(act.label).font(.footnote.weight(.semibold)).lineLimit(1).fixedSize()
        }
        .foregroundStyle(isBad ? Color.white : Glow.onAccent)
        .scaleEffect(isReady ? 1.06 : 0.92)
        .frame(minWidth: Self.far - 8)
        .animation(still ? nil : Animation.small, value: isReady)
      }
      .clipped()
      .frame(width: abs(pulled))
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: edge)
      .accessibilityHidden(true)
  }

  private func pull(_ x: CGFloat) {
    let can = x > 0 ? row.right != nil : row.left != nil
    pulled = can ? x : x * 0.12
  }

  /// `x` is how far, and a little more if it was thrown.
  private func letGo(_ x: CGFloat) {
    let act = abs(x) < Self.far || x * pulled <= 0 ? nil : pulled > 0 ? row.right : row.left
    guard let act, act.off != true else {
      withAnimation(still ? nil : Animation.small) { pulled = 0 }
      return
    }
    if act.sure == nil, !still {
      withAnimation(Animation.small) { pulled = (pulled > 0 ? 1 : -1) * max(wide, 320) }
      thrown += 1
    } else {
      withAnimation(still ? nil : Animation.small) { pulled = 0 }
    }
    does(act)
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
    // (a lock is turned by Face ID and not by the finger: it moves once that’s said yes. Drawn again meanwhile, or Apple’s own switch stays where the finger left it)
    if flag.id.hasPrefix("lock:") { tries += 1 } else { withAnimation(still ? nil : Animation.small) { mine = next } }
    native.press(flag.id, value: next ? "on" : "off")
  }
}

/// Room round what’s written on a row, which is all pressed with it.
private struct RowRoom: ViewModifier {
  /// After its tick, or before what’s at its end.
  let isAfter: Bool
  let isBefore: Bool
  @Environment(\.rowIsTall) private var isTall

  func body(content: Content) -> some View {
    content
      .padding(.leading, isAfter ? RowView.gap : Room.card)
      .padding(.trailing, isBefore ? 8 : Room.card)
      .padding(.vertical, 9)
      .frame(maxWidth: .infinity, minHeight: isTall ? 78 : RowView.tall, alignment: .leading)
  }
}

/// A page opens out of the whole row.
private struct Leads: ViewModifier {
  let href: String?

  @ViewBuilder func body(content: Content) -> some View {
    if let href { content.grows(String(href.prefix { $0 != "?" && $0 != "#" }), corner: 18) } else { content }
  }
}

/// Which of a few it is: filled with a spring as it’s chosen.
struct ChosenMark: View {
  let on: Bool
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    ZStack {
      Circle().strokeBorder(Ink.soft, lineWidth: 1.5).opacity(on ? 0 : 0.7)
      Circle().fill(Glow.accent).scaleEffect(on ? 1 : 0.2).opacity(on ? 1 : 0)
      Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(Glow.onAccent).scaleEffect(on ? 1 : 0.2).opacity(on ? 1 : 0)
    }
    .frame(width: 22, height: 22)
    .animation(still ? nil : .spring(response: 0.34, dampingFraction: 0.58), value: on)
    .accessibilityHidden(true)
  }
}

/// The round tick at the start of something to do, or of one that can be picked out of a list.
struct TickButton: View {
  let on: Bool
  let title: String
  var isTodo = true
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
    .accessibilityValue(Flag.said(on: on, isTodo: isTodo))
    .accessibilityAddTraits(on ? .isSelected : [])
  }
}
