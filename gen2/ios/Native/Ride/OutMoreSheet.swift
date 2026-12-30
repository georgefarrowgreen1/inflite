import SwiftUI

/// What’s seldom wanted: the switches, what they wear, and the laps so far.
struct OutMoreSheet: View {
  let more: OutPart.More?
  let note: OutPart.Note?
  @State private var tall: CGFloat = 0
  @Environment(Native.self) private var native
  @Environment(\.dismiss) private var dismiss
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        if let more {
          turns(more.turns).padding(.bottom, 14)
          ForEach(more.sensors) { sensor in
            line
            row(sensor)
          }
          if let add = more.add {
            line
            adding(add, isLooking: more.looking == true)
          }
          if let words = more.adding { Text(words).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).padding(.bottom, 12) }
          if let says = more.says { Text(says).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true).padding(.bottom, 12) }
          if let note, note.bad == true { Text(note.text).font(.footnote).foregroundStyle(OutInk.heart).fixedSize(horizontal: false, vertical: true).padding(.bottom, 12) }
          if !more.laps.isEmpty {
            line
            OutLaps(laps: more.laps).padding(.top, 14)
          }
        }
      }
      .padding(.horizontal, 22)
      .padding(.top, 30)
      .padding(.bottom, 20)
      .frame(maxWidth: Room.widest)
      .frame(maxWidth: .infinity)
      .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { tall = $0 }
    }
    .scrollBounceBehavior(.basedOnSize)
    .foregroundStyle(Ink.main)
    .presentationDetents(type.isAccessibilitySize ? [.large] : tall > 0 ? [.height(tall)] : [.medium])
    .presentationDragIndicator(.visible)
    .presentationCornerRadius(34)
    // (the figures go on changing under it: glass would leave them to be read through its words)
    .presentationBackground { Room.paper.opacity(0.96) }
    .accessibilityAction(.escape) { dismiss() }
  }

  private var line: some View { Rectangle().fill(Ink.line).frame(height: 1) }

  private func turns(_ all: [OutPart.Turn]) -> some View {
    HStack(alignment: .top, spacing: 6) {
      ForEach(all) { turn in
        Button { native.press(turn.id) } label: {
          VStack(spacing: 8) {
            Glyph(turn.glyph, size: 23)
              .foregroundStyle(turn.on ? AnyShapeStyle(Room.paper) : AnyShapeStyle(Ink.main))
              .frame(width: 60, height: 60)
              .background(turn.on ? AnyShapeStyle(Ink.main) : AnyShapeStyle(Ink.fill), in: Circle())
            Text(turn.label).font(.caption.weight(.medium)).foregroundStyle(Ink.main).lineLimit(2).multilineTextAlignment(.center)
          }
          .frame(maxWidth: .infinity)
          .contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
        .sensoryFeedback(.selection, trigger: turn.on)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(turn.label)
        .accessibilityValue(turn.on ? "On" : "Off")
        .accessibilityAddTraits(.isToggle)
        .accessibilityAction { native.press(turn.id) }
      }
    }
  }

  private func row(_ sensor: OutPart.Sensor) -> some View {
    HStack(spacing: 14) {
      Glyph(sensor.glyph, size: 21).foregroundStyle(OutInk.of(sensor.tone)).frame(width: 26)
      VStack(alignment: .leading, spacing: 1) {
        Text(sensor.title).font(.body.weight(.medium)).lineLimit(2)
        if let detail = sensor.detail { Text(detail).font(.footnote).foregroundStyle(Ink.soft).fixedSize(horizontal: false, vertical: true) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if let value = sensor.value { Text(value).font(.body.weight(.bold)).monospacedDigit() }
      if let act = sensor.act {
        if act.kind == .danger {
          Menu { Button(act.label, role: .destructive) { native.press(act) } } label: { Glyph("more", size: 19).foregroundStyle(Ink.soft).frame(width: 44, height: 44).contentShape(Rectangle()) }
            .disabled(act.off == true)
            .accessibilityLabel("More for \(sensor.title)")
        } else {
          Button { native.press(act) } label: { Text(act.label).font(.subheadline.weight(.semibold)).foregroundStyle(Glow.onAccent).padding(.horizontal, 16).frame(minHeight: 36).background(Glow.go, in: Capsule()).frame(minHeight: 44).contentShape(Rectangle()) }
            .buttonStyle(Pressing())
            .disabled(act.off == true)
            .opacity(act.off == true ? 0.55 : 1)
        }
      }
    }
    .frame(minHeight: 58)
    .accessibilityElement(children: .contain)
  }

  private func adding(_ act: Act, isLooking: Bool) -> some View {
    Button { native.press(act) } label: {
      HStack(spacing: 14) {
        if isLooking { ProgressView().frame(width: 26) } else { Glyph("plus", size: 21).foregroundStyle(Ink.soft).frame(width: 26) }
        Text(act.label).font(.body.weight(.medium)).foregroundStyle(isLooking ? AnyShapeStyle(Ink.soft) : AnyShapeStyle(Ink.main))
        Spacer(minLength: 0)
      }
      .frame(minHeight: 58)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.985))
    .disabled(act.off == true)
  }
}

/// Each lap as tall as it was fast.
private struct OutLaps: View {
  let laps: [OutPart.Lap]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack {
        Text("Laps").font(.body.weight(.semibold)).accessibilityAddTraits(.isHeader)
        Spacer()
        if laps.contains(where: { $0.best == true }) { Text("fastest in amber").font(.subheadline).foregroundStyle(Ink.soft) }
      }
      ScrollView(.horizontal) {
        HStack(alignment: .bottom, spacing: 8) {
          ForEach(Array(laps.enumerated()), id: \.offset) { _, lap in
            let isBest = lap.best == true
            VStack(spacing: 2) {
              Text(lap.value).font(.body.weight(.bold)).monospacedDigit()
              Text(lap.label).font(.caption).opacity(0.75)
              Spacer(minLength: 0)
            }
            .lineLimit(1)
            .padding(.top, 10)
            .foregroundStyle(isBest ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.main))
            .frame(width: 74, height: 62 + 58 * min(1, max(0, lap.part)))
            .background(isBest ? AnyShapeStyle(Glow.go) : AnyShapeStyle(Ink.fill), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .accessibilityElement(children: .combine)
            .accessibilityValue(isBest ? "The fastest" : "")
          }
        }
      }
      .scrollIndicators(.hidden)
      .defaultScrollAnchor(.trailing)
    }
  }
}
