import SwiftUI

/// A session as the shape it is: one drawing, however many pieces it has, so that a shelf of them costs nothing to scroll.
struct PlanShape: View {
  let pieces: [PlanPiece]
  var gap: CGFloat = 1.2
  var round: CGFloat = 2.5
  /// One colour for all of it, where it’s on a colour of its own.
  var ink: Color?
  /// The colour of each zone, where it isn’t `Glow.zone`’s: 0, what nobody knows the hardness of, goes through it as well.
  var inks: ((Int) -> Color)?

  var body: some View {
    Canvas { context, size in
      let lay = PlanLay(pieces, wide: Double(size.width), tall: Double(size.height), gap: Double(gap))
      for box in lay.boxes {
        let tall = CGFloat(box.tall), wide = max(0.8, CGFloat(box.wide))
        let rect = CGRect(x: CGFloat(box.x), y: size.height - tall, width: wide, height: tall)
        let path = Path(roundedRect: rect, cornerRadius: min(round, wide / 2), style: .continuous)
        context.fill(path, with: .color(inks?(box.zone) ?? ink ?? Self.color(box.zone)))
      }
    }
    .accessibilityHidden(true)
  }

  /// (what nobody knows the hardness of is the colour of something done)
  static func color(_ zone: Int) -> Color { zone < 1 ? Glow.gold : Glow.zone(zone) }
}

/// A round one beside a wide one: only its glyph, with its label for whoever can’t see that. One that has others in it is a menu.
struct PlanRound: View {
  let act: Act
  var size: CGFloat = 54
  @State private var asks = false
  @State private var asked: Act?
  @Environment(Native.self) private var native

  var body: some View {
    if let acts = act.acts, !acts.isEmpty { menu(acts) } else {
      Button { ask(act) } label: { face }
        .buttonStyle(Pressing())
        .disabled(act.off == true)
        .opacity(act.off == true ? 0.5 : 1)
        .accessibilityLabel(act.label)
        .modifier(Asking(act: act, asks: $asks))
    }
  }

  private var face: some View {
    Glyph(act.glyph ?? "more", size: 21)
      .foregroundStyle(Ink.main)
      .frame(width: size, height: size)
      .background(Ink.fill, in: Circle())
      .contentShape(Circle())
  }

  private func ask(_ one: Act) {
    guard one.sure != nil else {
      native.press(one)
      return
    }
    asked = one
    asks = true
  }

  private func menu(_ acts: [Act]) -> some View {
    Menu {
      ForEach(acts) { one in
        Button(role: one.kind == .danger ? ButtonRole.destructive : nil) { ask(one) } label: {
          if let glyph = one.glyph { Label(one.label, systemImage: Glyph.symbol(glyph)) } else { Text(one.label) }
        }
        .disabled(one.off == true)
      }
    } label: { face }
      .menuOrder(.fixed)
      .accessibilityLabel(act.label)
      .modifier(Asking(act: asked ?? act, asks: $asks))
  }
}

/// The wide one, and the round ones beside it; under it where the words are very large.
struct PlanActs: View {
  let acts: [Act]
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let small = acts.filter { $0.small == true && $0.glyph != nil }, wide = acts.filter { act in !small.contains { $0.id == act.id } }
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
    across {
      ForEach(wide) { act in ActButton(act) }
      if !small.isEmpty { HStack(spacing: 10) { ForEach(small) { act in PlanRound(act: act) } } }
    }
  }
}
