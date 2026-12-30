import SwiftUI

/// Step by step: its colour, what it is, how long, and what it asks. What’s done over and over is together, with how many times.
struct WorkoutSteps: View {
  let part: PlanStepsBit

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      ForEach(Array(part.groups.enumerated()), id: \.offset) { _, group in
        VStack(alignment: .leading, spacing: 2) {
          if let times = group.times { Text(times).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(Ink.soft).padding(.leading, 18) }
          ForEach(Array(group.rows.enumerated()), id: \.offset) { _, row in WorkoutStepRow(row: row) }
        }
        .padding(.vertical, group.times == nil ? 0 : 10)
        .background(alignment: .leading) { if group.times != nil { RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Ink.fill.opacity(0.6)).padding(.horizontal, -8) } }
      }
    }
    .padding(.horizontal, 8)
    .padding(.vertical, 6)
  }
}

private struct WorkoutStepRow: View {
  let row: PlanStepsBit.Row
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 10))
    HStack(alignment: .top, spacing: 12) {
      Capsule().fill(row.zone.map { AnyShapeStyle(Glow.zone($0)) } ?? AnyShapeStyle(Ink.line)).frame(width: 6, height: 24).padding(.top, 9)
      VStack(alignment: .leading, spacing: 1) {
        across {
          Text(row.name).font(.body.weight(.semibold)).foregroundStyle(Ink.main)
          Text(row.long).font(.body).monospacedDigit().foregroundStyle(Ink.soft)
          if !type.isAccessibilitySize { Spacer(minLength: 0) }
          if let end = row.end { Text(end).font(.body).monospacedDigit().foregroundStyle(Ink.main) }
        }
        if let detail = row.detail { Text(detail).font(.subheadline).foregroundStyle(Ink.soft) }
      }
      .fixedSize(horizontal: false, vertical: true)
      .padding(.vertical, 9)
    }
    .frame(maxWidth: .infinity, minHeight: 43, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
}
