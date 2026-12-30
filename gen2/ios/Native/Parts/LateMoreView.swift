import SwiftUI

/// A part of the pages for the rain map, about a chat and the first time, drawn. `id` is the part’s, for what’s pressed.
struct LateMoreView: View {
  let part: LateMore
  let id: String

  var body: some View {
    switch part {
    case .rain(let p): LateRain(rain: p)
    case .crowd(let p): LateCrowd(part: p)
    case .quicks(let p): LateQuicks(part: p)
    case .shared(let p): LateShared(part: p)
    case .first(let p): LateFirst(part: p)
    }
  }
}

/// The next few hours of rain without their map, on a page that’s laid out as any other is.
private struct LateRain: View {
  let rain: RainBit
  @State private var clock = RainClock()

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if rain.steps.indices.contains(clock.near) {
        Text(rain.steps[clock.near].time).font(.title3.weight(.bold)).monospacedDigit()
        Text(rain.steps[clock.near].says).font(.subheadline).foregroundStyle(Ink.soft)
      }
      if rain.steps.count > 1 { RainBars(steps: rain.steps, clock: clock) }
      if let note = rain.note { Text(note).font(.footnote).foregroundStyle(Ink.soft) }
    }
    .foregroundStyle(Ink.main)
    .padding(16)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(RainInk.night, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
    .environment(\.colorScheme, .dark)
    .onChange(of: rain.steps.count, initial: true) { _, now in clock.many = now }
  }
}
