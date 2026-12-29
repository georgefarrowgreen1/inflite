import SwiftUI

/// The sun, dragged through the hours there’s weather for. It changes the light and nothing else: the page still says what’s true now.
struct SunSlider: View {
  let from: Double
  let to: Double
  let now: Double
  @Binding var hour: Double?
  @State private var holds = false
  @Environment(\.accessibilityReduceMotion) private var still

  init(hours: [Sky], now: Double, hour: Binding<Double?>) {
    from = hours.first?.at ?? 0
    to = max((hours.last?.at ?? 24), (hours.first?.at ?? 0) + 1)
    self.now = now
    _hour = hour
  }

  private static let sun: CGFloat = 30
  private var at: Double { min(to, max(from, hour ?? now)) }
  private var share: CGFloat { CGFloat((at - from) / (to - from)) }

  /// The hour, as it’s said everywhere in InFlite.
  static func clock(_ hour: Double) -> String {
    let minutes = Int((hour * 60).rounded()) % 1440
    let m = minutes < 0 ? minutes + 1440 : minutes
    return String(format: "%02d:%02d", m / 60, m % 60)
  }

  var body: some View {
    HStack(spacing: 10) {
      track.frame(height: Look.tap)
      if hour != nil {
        Button { withAnimation(still ? nil : Animation.page) { hour = nil } } label: { Chip(label: "Now", isOn: false) }
          .buttonStyle(Pressing())
          .transition(.opacity)
          .accessibilityHint("Back to how it is now")
      }
    }
    .sensoryFeedback(.selection, trigger: Int(at)) { _, _ in holds }
  }

  private var track: some View {
    GeometryReader { room in
      let across = max(1, room.size.width - Self.sun)
      ZStack(alignment: .leading) {
        Capsule().fill(Color.white.opacity(0.36)).frame(height: 6)
        Capsule().fill(Color.white.opacity(0.7)).frame(width: across * share + Self.sun / 2, height: 6)
        SunOrb()
          .frame(width: Self.sun, height: Self.sun)
          .scaleEffect(holds && !still ? 1.16 : 1)
          .shadow(color: .black.opacity(0.35), radius: 5, y: 2)
          .overlay(alignment: .top) { if hour != nil { tag } }
          .offset(x: across * share)
      }
      .frame(maxHeight: .infinity)
      .contentShape(Rectangle())
      .gesture(
        DragGesture(minimumDistance: 0)
          .onChanged { drag in
            if !holds { withAnimation(still ? nil : Animation.small) { holds = true } }
            let k = Double(min(1, max(0, (drag.location.x - Self.sun / 2) / across)))
            hour = ((from + k * (to - from)) * 12).rounded() / 12
          }
          .onEnded { _ in withAnimation(still ? nil : Animation.small) { holds = false } }
      )
    }
    .accessibilityElement()
    .accessibilityLabel("Time of day")
    .accessibilityHint("Changes the light and the weather behind the page")
    .accessibilityValue(Self.clock(at))
    .accessibilityAdjustableAction { way in
      switch way {
      case .increment: hour = min(to, at.rounded(.down) + 1)
      case .decrement: hour = max(from, at.rounded(.up) - 1)
      @unknown default: break
      }
    }
  }

  private var tag: some View {
    Text(Self.clock(at))
      .font(.footnote.weight(.semibold))
      .monospacedDigit()
      .foregroundStyle(Ink.main)
      .fixedSize()
      .padding(.horizontal, 11)
      .padding(.vertical, 6)
      .glass(16)
      .offset(y: -42)
      .allowsHitTesting(false)
  }
}

/// InFlite’s sun: on Ask, and on the slider.
struct SunOrb: View {
  var body: some View {
    GeometryReader { room in
      Circle().fill(
        RadialGradient(
          stops: [
            .init(color: .white, location: 0),
            .init(color: Color(red: 1, green: 0.851, blue: 0.541), location: 0.3),
            .init(color: Color(red: 0.949, green: 0.647, blue: 0.235), location: 0.62),
            .init(color: Color(red: 0.788, green: 0.4, blue: 0.122), location: 1),
          ], center: UnitPoint(x: 0.32, y: 0.28), startRadius: 0, endRadius: room.size.width * 0.96))
    }
    .accessibilityHidden(true)
  }
}
