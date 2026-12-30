import SwiftUI

/// The days a job’s for, each pressed on or off, and its time. Nothing’s kept until Save, which comes once anything’s different.
struct TrustRotaView: View {
  let part: TrustRota
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    VStack(alignment: .leading, spacing: 14) {
      let across = type.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 10))
      across {
        Text(part.says)
          .font(.title3.weight(.bold))
          .tracking(-0.3)
          .foregroundStyle(Ink.main)
          .contentTransition(still ? .identity : .opacity)
          .animation(still ? nil : Animation.small, value: part.says)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
        time
      }
      days
      if let acts = part.acts { TrustAnswers(acts: acts).transition(.opacity) }
    }
    .padding(.horizontal, 14)
    .padding(.vertical, 16)
    .animation(still ? nil : Animation.small, value: part.acts == nil)
    .card()
  }

  private var time: some View {
    Button { native.press(part.press) } label: {
      Text(part.at)
        .font(.title3.weight(.semibold))
        .monospacedDigit()
        .contentTransition(still ? .identity : .numericText())
        .animation(still ? nil : Animation.small, value: part.at)
        .foregroundStyle(Ink.main)
        .padding(.horizontal, 14)
        .frame(minHeight: 44)
        .background(Ink.fill, in: Capsule())
        .contentShape(Capsule())
    }
    .buttonStyle(Pressing())
    .disabled(part.off == true)
    .accessibilityLabel("Time")
    .accessibilityValue(part.at)
  }

  /// (a week’s always seven across: the letters stop growing before they’d fill their rounds)
  private var days: some View {
    HStack(spacing: 0) {
      ForEach(Array(part.days.enumerated()), id: \.element.id) { n, day in
        if n > 0 { Spacer(minLength: 0) }
        TrustDay(day: day)
      }
    }
    .disabled(part.off == true)
    .opacity(part.off == true ? 0.6 : 1)
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
  }
}

private struct TrustDay: View {
  let day: TrustRota.Day
  @State private var mine: Bool?
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  private var on: Bool { mine ?? day.on }

  var body: some View {
    Button {
      let next = !on
      withAnimation(still ? nil : .spring(response: 0.34, dampingFraction: 0.58)) { mine = next }
      native.press(day.id, value: next ? "on" : "off")
    } label: {
      ZStack {
        Circle().fill(Ink.fill)
        Circle().fill(Glow.go).scaleEffect(on ? 1 : 0.3).opacity(on ? 1 : 0)
        Text(day.short).font(.body.weight(.semibold)).foregroundStyle(on ? AnyShapeStyle(Glow.onAccent) : AnyShapeStyle(Ink.soft))
      }
      .frame(width: 40, height: 40)
      .frame(width: 44, height: 44)
      .contentShape(Rectangle())
    }
    .buttonStyle(Pressing(small: 0.9))
    .sensoryFeedback(.selection, trigger: mine) { _, now in now != nil }
    .accessibilityLabel(day.label)
    .accessibilityAddTraits(on ? .isSelected : [])
    .onChange(of: day.on) { _, _ in mine = nil }
    .task(id: mine) {
      guard mine != nil else { return }
      try? await Task.sleep(nanoseconds: 2_000_000_000)
      if !Task.isCancelled { withAnimation(still ? nil : Animation.small) { mine = nil } }
    }
  }
}
