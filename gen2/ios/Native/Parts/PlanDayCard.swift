import SwiftUI

/// The day that’s chosen: what’s on it, one after the other, or that there’s nothing.
struct PlanDayCard: View {
  let day: SkylineBit.Day
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      Text(day.race.map { "\(day.name): \($0)" } ?? day.name)
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(Ink.soft)
        .contentTransition(.opacity)
      if day.cards.isEmpty {
        Text(day.none).font(.title2.weight(.bold)).tracking(-0.4).foregroundStyle(Ink.main)
        if let acts = day.acts { PlanActs(acts: acts) }
      }
      ForEach(Array(day.cards.enumerated()), id: \.element.id) { n, card in
        if n > 0 { Rectangle().fill(Ink.line).frame(height: 1) }
        PlanSession(card: card)
      }
    }
    .padding(18)
    .frame(maxWidth: .infinity, alignment: .leading)
    .environment(\.onCard, true)
    .card()
  }
}

/// One session: its name, how long, its shape, and what’s to be done with it.
private struct PlanSession: View {
  let card: SkylineBit.Card
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      HStack(alignment: .top, spacing: 8) {
        if let href = card.href {
          Button { native.open(href) } label: { words(true) }
            .buttonStyle(Pressing(small: 0.98))
            .grows(href, corner: 20)
        } else { words(false) }
        if let more = card.more, !more.isEmpty { PlanRound(act: Act(id: "more", label: "More for \(card.title)", glyph: "more", acts: more), size: Look.tap) }
      }
      if let acts = card.acts, !acts.isEmpty { PlanActs(acts: acts) }
    }
  }

  private func words(_ opens: Bool) -> some View {
    VStack(alignment: .leading, spacing: 14) {
      HStack(spacing: 8) {
        VStack(alignment: .leading, spacing: 3) {
          Text(card.title)
            .font(.title2.weight(.bold))
            .tracking(-0.4)
            .foregroundStyle(Ink.main)
            .contentTransition(still ? .identity : .numericText())
          if let says = card.says { Text(says).font(.subheadline).monospacedDigit().foregroundStyle(Ink.soft).contentTransition(still ? .identity : .numericText()) }
          if let note = card.note { Text(note).font(.subheadline).foregroundStyle(Ink.soft) }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        Spacer(minLength: 0)
        if opens, card.more?.isEmpty != false { Glyph("next", size: 16).foregroundStyle(Ink.soft) }
      }
      if card.bits.count > 1 { PlanShape(pieces: card.bits, gap: 2, round: 4).frame(height: 36).opacity(card.state == .missed || card.state == .skipped ? 0.5 : 1) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
  }
}
