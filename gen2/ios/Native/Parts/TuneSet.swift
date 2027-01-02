import SwiftUI

/// Rows on one card under their heading, then anything to add, and what’s said about them all.
struct TuneSet: View {
  let part: SetBit
  @Environment(\.setsAreFlat) private var isFlat

  var body: some View {
    Group { if isFlat { flat } else { carded } }
      .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var carded: some View {
    VStack(alignment: .leading, spacing: 10) {
      if let title = part.title { PartTitle(title: title) }
      rows
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        .card()
      if let says = part.says { under(says).padding(.horizontal, Room.card) }
    }
  }

  /// Straight on the ground. Its words line up with the page’s, and its rows are pressed from one side to the other.
  private var flat: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let title = part.title { PartTitle(title: title) }
      rows.padding(.horizontal, SettledRoom.side - Room.card)
      if let says = part.says { under(says).padding(.horizontal, SettledRoom.side).padding(.top, 6) }
    }
  }

  private var rows: some View {
    VStack(spacing: 0) {
      ForEach(Array(part.rows.enumerated()), id: \.element.id) { at, row in
        if at > 0 { RowLine(lead: lead(row)) }
        TuneRowView(row: row)
      }
      if let ends = part.ends {
        ForEach(Array(ends.enumerated()), id: \.element.id) { at, act in
          if at > 0 || !part.rows.isEmpty { RowLine(lead: 0) }
          TuneEnd(act: act)
        }
      }
    }
  }

  private func under(_ says: String) -> some View {
    Text(says).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true)
  }

  private func lead(_ row: TuneRow) -> CGFloat { row.isDot ? 13 : row.tile == nil || isFlat ? 0 : Room.lead }
}

/// One of them: where it goes is pressed anywhere on it, and its small button by itself.
private struct TuneRowView: View {
  let row: TuneRow
  @Environment(Native.self) private var native
  @Environment(\.setsAreFlat) private var isFlat
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    if let turn = row.turn { TuneTurn(turn: turn) { words } } else { line }
  }

  private var line: some View {
    let laid = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 0)) : AnyLayout(HStackLayout(spacing: 0))
    return laid {
      if row.opens { opened } else { words.accessibilityElement(children: .combine) }
      if let act = row.act { TuneChip(act: act, of: row.title).padding(.trailing, Room.card).padding(.leading, type.isAccessibilitySize ? Room.card : 0).padding(.bottom, type.isAccessibilitySize ? 12 : 0) }
      if let pick = row.pick { TunePick(pick: pick, label: row.title).padding(.trailing, Room.card).padding(.leading, type.isAccessibilitySize ? Room.card : 0) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  @ViewBuilder private var opened: some View {
    let button = Button { native.go(row.href, row.press) } label: { words.contentShape(Rectangle()) }
      .buttonStyle(Pressing(small: 0.985))
      .disabled(row.off == true)
      .opacity(row.off == true ? 0.45 : 1)
    if let href = row.href { button.grows(href, corner: 18) } else { button }
  }

  private var words: some View {
    HStack(spacing: RowView.gap) {
      // (on the ground there are only words. A dot says which part of a picture it is, so that stays)
      if let tile = row.tile, row.isDot || !isFlat {
        if row.isDot { Circle().fill(tile.hue.flat).frame(width: 13, height: 13).accessibilityHidden(true) } else { TuneTile(tile: tile) }
      }
      titles.frame(maxWidth: .infinity, alignment: .leading)
      if !type.isAccessibilitySize { ending }
      if row.on == true { Image(systemName: "checkmark").font(.body.weight(.bold)).foregroundStyle(Glow.words).accessibilityLabel("Chosen") }
      if row.opens, row.act == nil { Glyph("next", size: 14).foregroundStyle(Ink.soft).opacity(0.65) }
    }
    .padding(.horizontal, Room.card)
    .padding(.vertical, 10)
    .frame(minHeight: 60)
    .accessibilityAddTraits(row.on == true ? .isSelected : [])
  }

  private var titles: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(row.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
      if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
      if type.isAccessibilitySize { ending }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
  }

  @ViewBuilder private var ending: some View {
    if let state = row.state { TuneState(state: state) }
    if let end = row.end { Text(end).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft).multilineTextAlignment(type.isAccessibilitySize ? .leading : .trailing) }
  }
}

/// On or off. It’s shown as turned at once, and goes back if the page never says so.
private struct TuneTurn<Words: View>: View {
  let turn: Flag
  @ViewBuilder let words: Words
  @State private var mine: Bool?
  @Environment(Native.self) private var native

  var body: some View {
    Toggle(isOn: Binding(get: { mine ?? turn.on }, set: { to in put(to) })) { words }
      .tint(Glow.turned)
      .padding(.trailing, Room.card)
      .disabled(turn.off == true)
      .opacity(turn.off == true ? 0.6 : 1)
      // (turned twice quickly, the page’s answer to the first isn’t what they want now)
      .onChange(of: turn) { _, now in if now.on == mine { mine = nil } }
      .task(id: mine) {
        guard mine != nil else { return }
        try? await Task.sleep(for: .seconds(4))
        if !Task.isCancelled { mine = nil }
      }
  }

  private func put(_ to: Bool) {
    mine = to
    native.press(turn.id, value: to ? "on" : "off")
  }
}

/// How it stands: a dot, and a word.
private struct TuneState: View {
  let state: TuneRow.State
  @Environment(\.colorScheme) private var scheme

  private var ink: Color {
    switch state.tone {
    case .on: scheme == .dark ? Glow.hex(0x4fd0a0) : Glow.hex(0x137a53)
    case .late: scheme == .dark ? Glow.hex(0xff9a8f) : Glow.hex(0xb3322b)
    case .quiet: scheme == .dark ? Glow.hex(0xc2c7d6) : Glow.hex(0x5b6178)
    }
  }

  var body: some View {
    HStack(spacing: 6) {
      Circle().fill(ink).frame(width: 8, height: 8)
      Text(state.text).font(.subheadline.weight(.semibold)).foregroundStyle(ink)
    }
    .fixedSize()
    .accessibilityElement(children: .combine)
  }
}

/// A small button at the end of a row. Its room to press is taller than it looks.
private struct TuneChip: View {
  let act: Act
  let of: String
  @State private var asks = false
  @Environment(Native.self) private var native

  var body: some View {
    Button {
      if act.sure != nil { asks = true } else { native.press(act) }
    } label: {
      Text(act.label)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(Ink.main)
        .padding(.horizontal, 14)
        .frame(minHeight: 36)
        .background(Ink.fill, in: Capsule())
        .frame(minHeight: Look.tap)
        .contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    .fixedSize()
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.45 : 1)
    .accessibilityLabel("\(act.label), \(of)")
    .modifier(Asking(act: act, asks: $asks))
  }
}

/// One of some, in Apple’s own menu. It’s shown as chosen at once, and goes back if the page never says so.
private struct TunePick: View {
  let pick: TuneRow.Pick
  let label: String
  @State private var mine: String?
  @Environment(Native.self) private var native

  var body: some View {
    ChoiceMenu(label: label, items: pick.items.map { .init(id: $0.id, label: $0.label) }, on: mine ?? pick.on) { to in
      // (when things lock again is for Face ID to say yes to first)
      if !pick.id.hasPrefix("lock:") { mine = to }
      native.press(pick.id, value: to)
    } shown: { words in
      ChosenWords(words: words).frame(minHeight: Look.tap).contentShape(Rectangle())
    }
    .disabled(pick.off == true)
    .opacity(pick.off == true ? 0.45 : 1)
    .onChange(of: pick.on) { _, now in if now == mine { mine = nil } }
    .task(id: mine) {
      guard mine != nil else { return }
      try? await Task.sleep(for: .seconds(4))
      if !Task.isCancelled { mine = nil }
    }
  }
}

/// A last line: something to add, or a way to more.
private struct TuneEnd: View {
  let act: Act
  @State private var asks = false
  @Environment(Native.self) private var native

  var body: some View {
    Button {
      if act.sure != nil { asks = true } else { native.press(act) }
    } label: {
      HStack(spacing: 10) {
        if let glyph = act.glyph { Glyph(glyph, size: 18) }
        Text(act.label).font(.body.weight(.semibold)).multilineTextAlignment(.leading)
        Spacer(minLength: 12)
        if act.href != nil { Glyph("next", size: 14).opacity(0.65) }
      }
      .foregroundStyle(act.kind == .danger ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Glow.words))
      .padding(.horizontal, Room.card)
      .padding(.vertical, 9)
      .frame(minHeight: 54)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.5 : 1)
    .modifier(Asking(act: act, asks: $asks))
  }
}
