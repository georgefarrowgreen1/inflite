import SwiftUI

/// Their plan: the week as a skyline, the day that’s chosen under it, and the weeks up to the race. A sideways swipe on the day’s card is the
/// week before or after, as the two buttons under it are.
struct FitPlanPage: View {
  private let paper: Paper
  private let turn: [Act]

  init(_ paper: Paper) {
    self.paper = paper
    var turn: [Act] = []
    for part in paper.parts where part.id == "turn" { if case .acts(let its) = part.what { turn = its.acts } }
    self.turn = turn
  }

  private var hasWeek: Bool { paper.parts.contains { if case .plan(.skyline) = $0.what { return true } else { return false } } }

  var body: some View {
    if hasWeek {
      PageScroll(paper) {
        ForEach(paper.parts) { part in one(part) }
        if paper.hasMore { NewerLine() }
      }
      .environment(\.arrows, true)
    } else { PaperPage(paper) }
  }

  @ViewBuilder private func one(_ part: Part) -> some View {
    if case .plan(.skyline(let week)) = part.what {
      PlanSkyline(part: week, id: part.id, before: turn.first { $0.id == "before" }, after: turn.first { $0.id == "after" })
    } else if part.id == "turn", turn.count > 1 { PlanTurn(acts: turn) } else { PartView(part) }
  }
}

/// The week before, back to this one, and the week after.
private struct PlanTurn: View {
  let acts: [Act]
  @Environment(Native.self) private var native

  var body: some View {
    HStack(spacing: 12) {
      if let first = acts.first { PlanRound(act: first, size: Look.tap) }
      Spacer(minLength: 0)
      ForEach(acts.dropFirst().dropLast()) { act in
        Button { native.press(act) } label: {
          Text(act.label).font(.subheadline.weight(.semibold)).foregroundStyle(Glow.words).padding(.horizontal, 14).frame(minHeight: Look.tap).contentShape(Rectangle())
        }
        .buttonStyle(Pressing())
      }
      Spacer(minLength: 0)
      if let last = acts.last { PlanRound(act: last, size: Look.tap) }
    }
  }
}
