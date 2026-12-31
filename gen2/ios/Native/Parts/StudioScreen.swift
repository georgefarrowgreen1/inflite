import SwiftUI

/// The screen it’s ridden on, with Astra’s own world in it, and where to open that.
struct StudioTV: View {
  let part: BigScreenBit
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    VStack(spacing: 16) {
      VStack(spacing: 7) {
        screen
        Capsule().fill(Glow.hex(0x2c303c)).frame(width: 140, height: 7)
      }
      VStack(spacing: 6) {
        Text(part.title).font(.title2.weight(.bold)).foregroundStyle(Ink.main)
        Text(part.text).font(.body).foregroundStyle(Ink.soft)
      }
      .multilineTextAlignment(.center)
      .contentTransition(.opacity)
      .animation(.easeInOut(duration: still ? 0.15 : 0.3), value: part.title)
      .accessibilityElement(children: .combine)
      if let act = part.act { StudioAct(act: act, isRound: false) }
    }
    .frame(maxWidth: .infinity)
    .padding(.vertical, 12)
  }

  private var screen: some View {
    let shape = RoundedRectangle(cornerRadius: 14, style: .continuous)
    return ZStack {
      StudioInk.night
      if let image = native.picture("astra:world") {
        Color.clear.overlay { Image(uiImage: image).resizable().scaledToFill() }.clipped()
        Color.black.opacity(0.45)
      } else {
        LinearGradient(colors: [StudioInk.dusk, StudioInk.earth], startPoint: .top, endPoint: .bottom)
        StudioHills(heights: nil, high: nil, line: Glow.accent, fill: StudioInk.ridge)
      }
      VStack(spacing: 4) {
        Text(part.over).font(.subheadline).opacity(0.86)
        Text(part.big).font(.system(size: 32, weight: .bold)).tracking(-0.6).lineLimit(1).minimumScaleFactor(0.5)
      }
      .foregroundStyle(Color.white)
      .padding(.horizontal, 16)
      .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }
    .aspectRatio(1.72, contentMode: .fit)
    .frame(maxWidth: 340)
    .clipShape(shape)
    .overlay { shape.strokeBorder(Glow.hex(0x2c303c), lineWidth: 5) }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(part.over) \(part.big)")
  }
}

/// The gear, and one either side of it. Large, for a hand that’s come off the bars.
struct StudioGears: View {
  let part: GearsBit
  @ScaledMetric(relativeTo: .largeTitle) private var large: CGFloat = 44
  @Environment(Native.self) private var native
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var pressed = 0

  var body: some View {
    HStack(spacing: 14) {
      button(part.easier)
      VStack(spacing: -2) {
        Text(part.value).font(.system(size: large, weight: .bold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5).contentTransition(still ? .opacity : .numericText()).animation(Animation.small, value: part.value)
        Text(part.label).font(.subheadline).opacity(0.85)
      }
      .foregroundStyle(Color.white)
      .frame(maxWidth: .infinity)
      button(part.harder)
    }
    .padding(10)
    .background(Color.white.opacity(0.12), in: RoundedRectangle(cornerRadius: 34, style: .continuous))
    .sensoryFeedback(.impact(weight: .medium), trigger: pressed)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(part.label.capitalized)
    .accessibilityValue(part.value)
    .accessibilityAdjustableAction { way in press(way == .increment ? part.harder : part.easier) }
  }

  private func press(_ act: Act) {
    guard act.off != true else { return }
    pressed += 1
    native.press(act)
  }
  private func button(_ act: Act) -> some View {
    Button { press(act) } label: {
      Glyph(act.glyph ?? "plus", size: 30).foregroundStyle(Color.white).frame(width: 74, height: 64).background(Color.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 26, style: .continuous)).contentShape(Rectangle())
    }
    .buttonStyle(Pressing())
    // (VoiceOver has the two and the gear as one; this is for whoever presses by saying a name)
    .accessibilityLabel(act.label)
    .disabled(act.off == true)
    .opacity(act.off == true ? 0.4 : 1)
  }
}
