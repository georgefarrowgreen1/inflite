import SwiftUI

/// The weather: any warning first, then how warm it is, the sun to drag, the hours and the days.
struct WeatherPage: View {
  private let paper: Paper
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows
  @State private var hour: Double?

  init(_ paper: Paper) { self.paper = paper }

  private var hours: [HoursPart.Hour] {
    for part in paper.parts { if case .hours(let p) = part.what { return p.items } }
    return []
  }
  /// The hour the sun’s been dragged to, as the page worded it.
  private var then: HoursPart.Hour? { hour.flatMap { HoursPartView.near($0, hours) } }

  private var words: [Part] {
    Array(paper.parts.prefix { part in if case .say = part.what { return true } else { return false } })
  }
  private var strip: [Part] {
    let first = paper.parts.dropFirst(words.count).first
    if let first, case .hours = first.what { return [first] }
    return []
  }
  private var rest: [Part] { Array(paper.parts.dropFirst(words.count + strip.count)) }

  var body: some View {
    TopScroll(paper: paper) {
      if !words.isEmpty { VStack(spacing: Room.between) { ForEach(words) { part in PartView(part) } }.padding(.top, 14) }
      HeatHead(title: then?.temp ?? paper.title, says: then?.says ?? paper.says).padding(.top, words.isEmpty ? 14 : 4)
    } foot: {
      if let scene = paper.scene, let skies = scene.hours, skies.count > 1 {
        SunSlider(hours: skies, now: scene.now.at, hour: $hour)
          .padding(.horizontal, Room.card)
          .padding(.vertical, 4)
          .card()
      }
      ForEach(strip) { part in PartView(part) }
    } rest: {
      PaperParts(paper: paper, parts: rest)
    }
    .onChange(of: hour) { _, now in if shows, stage.hour != now { stage.hour = now } }
    // (an hour pressed in the strip moves the sun too)
    .onChange(of: stage.hour) { _, now in if shows, hour != now { hour = now } }
    .onChange(of: shows, initial: true) { _, now in if now { stage.hour = hour } }
  }
}

/// How warm it is, as large as it goes. A title that’s words and not a figure is a title.
private struct HeatHead: View {
  let title: String
  let says: String?
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 84
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    if title.count > 6 {
      PaperHead(title: title, says: says)
    } else {
      VStack(alignment: .leading, spacing: 2) {
        Text(title)
          .font(.system(size: size, weight: .light))
          .tracking(-4)
          .monospacedDigit()
          .contentTransition(still ? .identity : .numericText())
          .animation(still ? nil : Animation.small, value: title)
          .lineLimit(1)
          .minimumScaleFactor(0.4)
          .accessibilityAddTraits(.isHeader)
        if let says, !says.isEmpty { Text(says).font(.title3.weight(.medium)) }
      }
      .foregroundStyle(Color.white)
      .shadow(color: Color(red: 0.04, green: 0.06, blue: 0.15).opacity(0.55), radius: 9, y: 1)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, 8)
    }
  }
}
