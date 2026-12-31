import SwiftUI

/// What was understood of what’s been written, over the keyboard: one thing to do about it, or not now.
struct LetterSlip: View {
  let slip: LetterWritten.Slip
  @Environment(Native.self) private var native
  @Environment(\.colorScheme) private var scheme
  @Environment(\.dynamicTypeSize) private var type

  private var back: Color { scheme == .dark ? Glow.hex(0x33281b) : Glow.hex(0xfff6ea) }

  var body: some View {
    let ways = type.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 8)) : AnyLayout(HStackLayout(spacing: 8))
    VStack(alignment: .leading, spacing: 12) {
      HStack(spacing: 12) {
        GlyphTile(LetterSums.glyph(slip), size: 40)
        VStack(alignment: .leading, spacing: 1) {
          Text(slip.title).font(.body.weight(.semibold)).foregroundStyle(Ink.main)
          if let detail = slip.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityElement(children: .combine)
      }
      ways {
        Button { native.press(slip.act) } label: {
          Text(slip.act.label).foregroundStyle(Glow.onAccent).multilineTextAlignment(.center).padding(.horizontal, 12).padding(.vertical, 8).frame(maxWidth: .infinity, minHeight: 44).background(Glow.go, in: Capsule()).contentShape(Capsule())
        }
        .disabled(slip.act.off == true)
        .opacity(slip.act.off == true ? 0.5 : 1)
        Button { native.press(slip.no) } label: {
          Text("Not now").foregroundStyle(Ink.main).fixedSize().padding(.horizontal, 16).frame(minHeight: 44).background(Ink.fill, in: Capsule()).contentShape(Capsule())
        }
      }
      .font(.subheadline.weight(.semibold))
      .buttonStyle(Pressing())
    }
    .padding(14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(back, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
    .shadow(color: Color.black.opacity(0.13), radius: 15, y: 8)
    .dynamicTypeSize(...DynamicTypeSize.accessibility2)
  }
}

/// Something to come to, as it goes with the email, and whether they’re asked.
struct LetterPlan: View {
  let plan: LetterWritten.Plan
  @Environment(Native.self) private var native

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack(alignment: .top, spacing: 12) {
        GlyphTile("calendar", size: 40)
        VStack(alignment: .leading, spacing: 2) {
          Text(plan.title).font(.body.weight(.semibold)).foregroundStyle(Ink.main)
          ForEach(Array(plan.lines.enumerated()), id: \.offset) { _, line in Text(line).font(.subheadline).foregroundStyle(Ink.soft) }
          if let act = plan.change { Button { native.press(act) } label: { Text(act.label).font(.subheadline.weight(.semibold)).foregroundStyle(Glow.words).frame(minWidth: 44, minHeight: 44, alignment: .leading).contentShape(Rectangle()) }.buttonStyle(Pressing()) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        LetterOut(act: plan.out)
      }
      .padding(14)
      if let ask = plan.ask {
        Rectangle().fill(Ink.line).frame(height: 0.7)
        RowView(ask).padding(.horizontal, 2)
      }
    }
    .environment(\.onCard, true)
    .background(Ink.fill.opacity(0.75), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
  }
}

struct LetterFile: View {
  let file: LetterWritten.File

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 12) {
        GlyphTile("file", size: 40)
        VStack(alignment: .leading, spacing: 1) {
          Text(file.name).font(.body.weight(.medium)).foregroundStyle(Ink.main).lineLimit(2)
          if let detail = file.detail { Text(detail).font(.footnote).foregroundStyle(Ink.soft) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
        LetterOut(act: file.out)
      }
      if let going = file.going { PartView(going) }
    }
    .padding(.leading, 12)
    .padding(.vertical, 8)
    .padding(.trailing, 4)
    .environment(\.onCard, true)
    .background(Ink.fill.opacity(0.75), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
  }
}

private struct LetterOut: View {
  let act: Act
  @Environment(Native.self) private var native

  var body: some View {
    Button { native.press(act) } label: { Glyph("close", size: 15).foregroundStyle(Ink.soft).frame(width: 44, height: 44).contentShape(Rectangle()) }
      .buttonStyle(Pressing())
      .accessibilityLabel(act.label)
  }
}
