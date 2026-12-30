import SwiftUI

/// What waits for a yes, answered where it is: every line of it with its own tick, what it runs into, and the two answers.
struct TrustTicksView: View {
  let part: TrustTicks

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      TrustTicksHead(part: part).padding(.horizontal, 18)
      ForEach(part.heeds ?? [], id: \.self) { TrustHeed(text: $0).padding(.horizontal, 18).padding(.top, 12) }
      VStack(spacing: 0) {
        ForEach(Array(part.rows.enumerated()), id: \.element.id) { n, row in
          if n > 0 { RowLine(lead: 32) }
          TrustTickRow(row: row)
        }
      }
      .padding(.top, 6)
      if let note = part.note {
        VStack(alignment: .leading, spacing: 2) {
          Text(note.title).font(.subheadline.weight(.semibold)).foregroundStyle(Ink.soft)
          Text(note.text).font(.callout).foregroundStyle(Ink.main)
        }
        .fixedSize(horizontal: false, vertical: true)
        .padding(.horizontal, 18)
        .padding(.top, 8)
        .accessibilityElement(children: .combine)
      }
      TrustAnswers(acts: part.acts).padding(.horizontal, 18).padding(.top, 14)
      if let foot = part.foot {
        Text(foot).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 18).padding(.top, 12)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.vertical, 18)
    .modifier(TrustWarm())
  }
}

/// Which job it’s from, and since when. Pressed, it’s all there by itself.
private struct TrustTicksHead: View {
  let part: TrustTicks
  @Environment(Native.self) private var native

  var body: some View {
    if let href = part.href {
      Button { native.open(href) } label: { words(true) }
        .buttonStyle(Pressing(small: 0.985))
        .grows(href, corner: 26)
    } else { words(false).accessibilityElement(children: .combine) }
  }

  private func words(_ leads: Bool) -> some View {
    HStack(spacing: 13) {
      if part.orb == true { AskOrb(size: 38).padding(2) }
      VStack(alignment: .leading, spacing: 1) {
        Text(part.title).font(.title3.weight(.bold)).tracking(-0.3).foregroundStyle(Ink.main)
        if let says = part.says { Text(says).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      if leads { Glyph("next", size: 15).foregroundStyle(Ink.soft).opacity(0.7) }
    }
    .frame(minHeight: 44)
    .contentShape(Rectangle())
  }
}

/// What to know before saying yes.
struct TrustHeed: View {
  let text: String

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 9) {
      Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Glow.words).accessibilityHidden(true)
      Text(text).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
    }
    .font(.subheadline)
    .padding(.horizontal, 13)
    .padding(.vertical, 11)
    .background(Glow.accent.opacity(0.22), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
  }
}

/// One line. All of it’s pressed to tick it or not, and none of what it says is ever cut short.
private struct TrustTickRow: View {
  let row: TrustTicks.One
  /// What’s just been pressed, shown until the page says so itself.
  @State private var mine: Bool?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var on: Bool { mine ?? row.on }

  var body: some View {
    Button {
      let next = !on
      withAnimation(still ? nil : Animation.small) { mine = next }
      native.press(row.id, value: next ? "on" : "off")
    } label: {
      HStack(spacing: 13) {
        if let glyph = row.glyph { GlyphTile(glyph).saturation(on ? 1 : 0).opacity(on ? 1 : 0.6) }
        VStack(alignment: .leading, spacing: 1) {
          Text(row.title).font(.body.weight(.semibold)).tracking(-0.2).foregroundStyle(Ink.main)
          if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .opacity(on ? 1 : 0.75)
        ChosenMark(on: on)
      }
      .padding(.horizontal, 18)
      .padding(.vertical, 10)
      .frame(minHeight: 60)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .disabled(row.off == true)
    .opacity(row.off == true ? 0.6 : 1)
    .sensoryFeedback(.selection, trigger: mine) { _, now in now != nil }
    .accessibilityElement(children: .combine)
    .accessibilityValue(on ? "Ticked" : "Not ticked")
    .accessibilityAddTraits(on ? .isSelected : [])
    .onChange(of: row) { _, _ in mine = nil }
    .task(id: mine) {
      // (if the page never says so, it goes back to how it is)
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 2_000_000_000)
      if !Task.isCancelled { mine = nil }
    }
  }
}
