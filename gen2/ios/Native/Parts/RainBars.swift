import SwiftUI

/// The next few hours, a bar for each quarter: how much falls, and a knob for the time that shows. Slid anywhere along it.
struct RainBars: View {
  let steps: [RainBit.Step]
  let clock: RainClock
  @State private var wide: CGFloat = 358
  @Environment(\.accessibilityReduceMotion) private var still

  private static let tall: CGFloat = 66

  var body: some View {
    VStack(spacing: 6) {
      ZStack(alignment: .bottomLeading) {
        HStack(alignment: .bottom, spacing: 0) {
          ForEach(steps.indices, id: \.self) { n in RainBar(step: steps[n], tall: Self.tall).frame(maxWidth: .infinity) }
        }
        RainKnob(clock: clock, many: steps.count, wide: wide, tall: Self.tall)
      }
      .frame(height: Self.tall + 14, alignment: .bottom)
      marks
    }
    .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { wide = $0 }
    .contentShape(Rectangle())
    .gesture(DragGesture(minimumDistance: 0).onChanged { clock.slide(to: RainSums.at(Double($0.location.x), wide: Double(wide), many: steps.count)) }.onEnded { _ in clock.leave() })
    .sensoryFeedback(trigger: clock.near) { _, _ in clock.isHeld ? .selection : nil }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("The time on the map")
    .accessibilityValue(steps.indices.contains(clock.near) ? "\(steps[clock.near].time), \(steps[clock.near].says)" : "")
    .accessibilityAdjustableAction { way in clock.turn(way == .increment ? 1 : -1) }
  }

  private var marks: some View {
    ZStack(alignment: .topLeading) {
      ForEach(steps.indices.filter { steps[$0].mark != nil }, id: \.self) { n in
        let x: CGFloat = CGFloat(RainSums.x(Double(n), wide: Double(wide), many: steps.count))
        // (the first begins where the row does: half of it would be off the edge)
        Text(steps[n].mark ?? "").font(.caption.weight(.medium)).monospacedDigit().foregroundStyle(Ink.soft).fixedSize()
          .frame(width: 60, alignment: n == 0 ? .leading : .center)
          .offset(x: n == 0 ? 0 : x - 30)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .dynamicTypeSize(...DynamicTypeSize.xLarge)
  }
}

private struct RainBar: View {
  let step: RainBit.Step
  let tall: CGFloat

  /// Another layer’s own colour, or the rain’s.
  private var ink: Color {
    if let its = step.ink, let hex = UInt32(its, radix: 16) { return Glow.hex(hex) }
    return RainInk.bar(step.how, snow: step.snow == true)
  }

  var body: some View {
    let high: CGFloat = step.how == 0 ? 5 : max(8, CGFloat(step.high) * tall)
    Capsule().fill(ink).frame(height: high).frame(maxWidth: 11).padding(.horizontal, 1.5)
  }
}

private struct RainKnob: View {
  let clock: RainClock
  let many: Int
  let wide: CGFloat
  let tall: CGFloat

  var body: some View {
    let x: CGFloat = CGFloat(RainSums.x(clock.at, wide: Double(wide), many: many))
    VStack(spacing: 0) {
      Circle().fill(Color.white).frame(width: 14, height: 14).scaleEffect(clock.isHeld ? 1.35 : 1)
      Rectangle().fill(Color.white).frame(width: 2.5, height: tall)
    }
    .shadow(color: .black.opacity(0.35), radius: 4)
    .frame(width: 20)
    .offset(x: x - 10)
    .animation(.spring(response: 0.3, dampingFraction: 0.6), value: clock.isHeld)
    .allowsHitTesting(false)
  }
}
