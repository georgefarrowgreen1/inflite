import SwiftUI

/// Where the planner’s map is looked at from, for the buttons beside it.
@MainActor @Observable final class PlannerEye {
  /// They’ve moved it themselves.
  var isTheirs = false
  /// Each goes up when it’s asked for: all of it, and where they are.
  var whole = 0
  var me = 0
}

/// Over the panel, on the map: what’s been picked, or what’s to be said, with the map’s own few buttons beside it. The panel under it never moves for any of them.
struct PlannerOver: View {
  let plan: PlannerBit
  let eye: PlannerEye
  /// The panel’s up, so only what has to be said is.
  let isQuiet: Bool
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    HStack(alignment: .bottom, spacing: 10) {
      VStack(alignment: .leading, spacing: 8) {
        if let card = plan.card { PlannerCardView(card: card).transition(comes) }
        if let note = plan.note { PlannerNoteView(note: note).transition(comes) }
        if let busy = plan.busy { PlannerBusyView(busy: busy).transition(comes) }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      // (Apple’s own words are at the foot of the map, and are always to be seen)
      .padding(.bottom, 18)
      if !isQuiet { tools }
    }
    .animation(still ? .easeInOut(duration: 0.15) : Animation.small, value: plan.card)
    .animation(still ? .easeInOut(duration: 0.15) : Animation.small, value: plan.note)
    .animation(still ? .easeInOut(duration: 0.15) : Animation.small, value: plan.busy)
  }

  private var comes: AnyTransition { still ? .opacity : .opacity.combined(with: .move(edge: .bottom)) }

  private var tools: some View {
    VStack(spacing: 8) {
      ForEach(plan.tools ?? []) { act in CornerButton(act: act) }
      if eye.isTheirs, !plan.map.lines.isEmpty { tool("larger", "Show it all") { eye.whole += 1 } }
      PlannerLocate(has: plan.map.me != nil, eye: eye)
    }
  }
  private func tool(_ glyph: String, _ label: String, _ does: @escaping () -> Void) -> some View {
    Button(action: does) { CornerLabel(glyph: glyph) }.buttonStyle(Pressing()).accessibilityLabel(label)
  }
}

/// Where they are: asked for the first time, and gone back to after that.
private struct PlannerLocate: View {
  let has: Bool
  let eye: PlannerEye
  @Environment(Native.self) private var native

  var body: some View {
    Button { if has { eye.me += 1 } else { native.press("locate") } } label: { CornerLabel(glyph: "locate") }
      .buttonStyle(Pressing())
      .accessibilityLabel("Where I am")
  }
}

private struct PlannerCardView: View {
  let card: PlannerBit.Card
  @Environment(Native.self) private var native

  private var wide: [Act] { card.acts.filter { $0.small != true } }
  private var small: [Act] { card.acts.filter { $0.small == true } }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(alignment: .top, spacing: 6) {
        VStack(alignment: .leading, spacing: 2) {
          Text(card.title).font(.headline).foregroundStyle(Ink.main)
          if let detail = card.detail { Text(detail).font(.subheadline).foregroundStyle(card.bad == true ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.soft)) }
        }
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        ForEach(small) { act in SmallAct(act: act) }
        Button { native.press("card:shut") } label: { Glyph("close", size: 15).foregroundStyle(Ink.soft).frame(width: Look.tap, height: Look.tap).contentShape(Rectangle()) }
          .buttonStyle(Pressing())
          .accessibilityLabel("Close")
      }
      if !wide.isEmpty { ActsRow(acts: wide) }
    }
    .padding(.leading, 16)
    .padding([.trailing, .vertical], 10)
    .environment(\.onCard, true)
    .glass(24)
  }
}

private struct PlannerNoteView: View {
  let note: PlannerBit.Note

  var body: some View {
    HStack(alignment: .center, spacing: 6) {
      Text(note.text)
        .font(.subheadline.weight(.medium))
        .foregroundStyle(note.bad == true ? AnyShapeStyle(Look.bad) : AnyShapeStyle(Ink.main))
        .fixedSize(horizontal: false, vertical: true)
        .padding(.vertical, 11)
      ForEach(note.acts ?? []) { act in SmallAct(act: act) }
    }
    .padding(.leading, 16)
    .padding(.trailing, note.acts == nil ? 16 : 6)
    .glass(22)
  }
}

/// It’s being worked out: said quietly, and it can be stopped.
private struct PlannerBusyView: View {
  let busy: PlannerBit.Busy

  var body: some View {
    HStack(spacing: 10) {
      ProgressView().controlSize(.small)
      Text(busy.text).font(.subheadline.weight(.medium)).foregroundStyle(Ink.main).fixedSize(horizontal: false, vertical: true).padding(.vertical, 11)
      if let stop = busy.stop { SmallAct(act: stop) }
    }
    .padding(.leading, 14)
    .padding(.trailing, busy.stop == nil ? 16 : 6)
    .glass(22)
    .accessibilityElement(children: .contain)
  }
}
