import SwiftUI

/// Rides and races on other days: the day over its time, how hard it is as a colour, and what it is.
struct StudioMeets: View {
  let part: MeetsBit
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = part.title { StudioHead(title: title) }
      VStack(spacing: 0) {
        ForEach(part.rows) { row in
          StudioMeet(row: row)
          if row.id != part.rows.last?.id { Rectangle().fill(Ink.line).frame(height: 1).padding(.leading, type.isAccessibilitySize ? 31 : 82) }
        }
      }
      .padding(.vertical, 4)
      .card(26)
    }
  }
}

private struct StudioMeet: View {
  let row: MeetsBit.Row
  @Environment(Native.self) private var native
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    // (in the largest words the day goes over what it is, and all of it’s there)
    let on = row.on == true, isOver = type.isAccessibilitySize
    Button { if !on { native.open(row.href) } } label: {
      HStack(spacing: 12) {
        if !isOver { when.lineLimit(1).minimumScaleFactor(0.6).frame(width: 50, alignment: .leading) }
        Capsule().fill(StudioInk.of(row.pace)).frame(width: 5, height: 36)
        VStack(alignment: .leading, spacing: 2) {
          if isOver { when.padding(.bottom, 4) }
          Text(row.title).font(.body.weight(.semibold)).foregroundStyle(Ink.main)
          Text(row.detail).font(.subheadline).foregroundStyle(Ink.soft)
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
        if on { Glyph("check", size: 18).foregroundStyle(Glow.words) } else { Glyph("next", size: 14).foregroundStyle(Ink.soft) }
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 12)
      .frame(minHeight: 72)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.98))
    .grows(on ? nil : row.href, corner: 24)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(row.says)
    .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
  }

  private var when: some View {
    VStack(alignment: .leading, spacing: 1) {
      Text(row.day).font(.body.weight(.bold)).foregroundStyle(Ink.main)
      Text(row.time).font(.footnote).monospacedDigit().foregroundStyle(Ink.soft)
    }
  }
}

struct StudioHead: View {
  let title: String
  var body: some View {
    Text(title).font(.title3.weight(.semibold)).foregroundStyle(Ink.main).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4).padding(.top, 12).accessibilityAddTraits(.isHeader)
  }
}

/// How it stands, or how it came out. Whoever’s reading is the one that’s lit.
struct StudioBoard: View {
  let part: BoardBit
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = part.title { StudioHead(title: title) }
      VStack(spacing: 0) { ForEach(part.rows) { row in line(row) } }
        .padding(6)
        .card(26)
        // (someone who moves up is seen to)
        .animation(still ? nil : Animation.small, value: part.rows.map(\.id))
      if let note = part.note { Text(note).font(.footnote).foregroundStyle(Ink.soft).padding(.horizontal, 4) }
    }
  }

  private func line(_ row: BoardBit.Row) -> some View {
    let isMe = row.me == true
    return HStack(spacing: 12) {
      Text(row.place ?? "–").font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(isMe ? AnyShapeStyle(Glow.words) : AnyShapeStyle(Ink.soft)).frame(minWidth: 24)
      if let ink = row.ink { Capsule().fill(ink == .blue ? Glow.hex(0x4c9df0) : Glow.hex(0xf0842c)).frame(width: 5, height: 32) }
      if let face = row.face { FaceView(face, size: 36) }
      VStack(alignment: .leading, spacing: 1) {
        Text(row.name).font(.body.weight(isMe ? .semibold : .regular)).foregroundStyle(Ink.main)
        if let detail = row.detail { Text(detail).font(.footnote).foregroundStyle(Ink.soft) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      Text(row.end).font(.body.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.main).multilineTextAlignment(.trailing)
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 8)
    .frame(minHeight: 56)
    .background { if isMe { RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Glow.accent.opacity(0.18)) } }
    .accessibilityElement(children: .combine)
  }
}
