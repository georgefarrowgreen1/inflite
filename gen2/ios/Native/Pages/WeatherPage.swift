import SwiftUI

/// The weather: any warning first, then how warm it is over the lake, the hours, the days, and the rest. An hour that’s run to, or a day that’s pressed, is what the
/// lake and the words at the top show.
struct WeatherPage: View {
  private let paper: Paper
  /// What’s said first of all: a warning, or that there’s no connection.
  private let words: [Part]
  /// The line under what it’s doing.
  private let told: String?
  private let hours: HoursPart?
  private let days: DaysPart?
  private let daysMore: [Act]
  private let rest: [Part]
  @EnvironmentObject private var stage: Stage
  @Environment(\.pageShows) private var shows
  @Environment(\.dynamicTypeSize) private var type
  @Environment(\.verticalSizeClass) private var tall
  @Environment(\.accessibilityReduceMotion) private var still
  @State private var hour: Double?
  /// The day that’s open, by where it is among them.
  @State private var day: Int?
  /// Where a pull across the sky began.
  @State private var began: Double?

  init(_ paper: Paper) {
    self.paper = paper
    var words: [Part] = [], rest: [Part] = [], told: String?, hours: HoursPart?, days: DaysPart?, more: [Act] = []
    for part in paper.parts {
      switch part.what {
      case .say(let p) where part.id == "now": told = p.text
      case .say where hours == nil && days == nil && rest.isEmpty: words.append(part)
      case .hours(let p) where hours == nil: hours = p
      case .days(let p) where days == nil: days = p
      case .acts(let p) where part.id == "days:all": more = p.acts
      default: rest.append(part)
      }
    }
    self.words = words
    self.told = told
    self.hours = hours
    self.days = days
    daysMore = more
    self.rest = rest
  }

  /// The hour that’s been pulled to, as the page worded it.
  private var then: HoursPart.Hour? { day != nil ? nil : hour.flatMap { HoursPartView.near($0, hours?.items ?? []) } }

  private var its: DaysPart.Day? { day.flatMap { at in days.flatMap { at < $0.items.count ? $0.items[at] : nil } } }

  /// (the chance of rain is the page’s own, and there’s none where it’s dry)
  private var line: String? {
    if let its { return its.low.map { "Down to \($0)" } }
    guard let then else { return told }
    return then.rain.map { "At \(then.time), \($0) chance of rain" } ?? "At \(then.time)"
  }

  var body: some View {
    TopScroll(paper: paper) {
      VStack(spacing: Room.between) {
        if !words.isEmpty { VStack(spacing: Room.between) { ForEach(words) { part in PartView(part) } } }
        HeatHead(title: its?.high ?? then?.temp ?? paper.title, says: its?.name ?? then?.says ?? paper.says, line: line, now: hour == nil && day == nil ? nil : { back() })
      }
      .padding(.top, words.isEmpty ? 4 : 10)
      .padding(.bottom, type.isAccessibilitySize || tall == .compact ? 16 : 92)
      .contentShape(Rectangle())
      .gesture(SidePull(right: span != nil, left: span != nil, moved: { pull($0) }, ended: { _ in began = nil }))
      .sensoryFeedback(.selection, trigger: hour.map { Int($0) }) { _, _ in began != nil }
    } foot: {
      if let hours { HoursPartView(hours) }
      if let days { WeekHeat(part: days, more: daysMore, open: day) { press($0) } }
    } rest: {
      PaperParts(paper: paper, parts: rest)
    }
    .onChange(of: hour) { _, now in
      if let day, now != noon(day) { withAnimation(still ? nil : Animation.small) { self.day = nil } }
      if shows, stage.hour != now { stage.hour = now }
    }
    // (an hour pressed in the strip is the same hour)
    .onChange(of: stage.hour) { _, now in if shows, hour != now { hour = now } }
    .onChange(of: shows, initial: true) { _, now in if now { stage.hour = hour } }
  }

  // MARK: - Pulling the hours by

  /// The hours there’s both a picture and words for.
  private var span: ClosedRange<Double>? {
    guard let items = hours?.items, let first = items.first?.at, let last = items.last?.at, let skies = paper.scene?.hours, let from = skies.first?.at, let to = skies.last?.at else { return nil }
    let low = max(first, from), high = min(last, to)
    return high - low >= 1 ? low...high : nil
  }

  private func pull(_ x: CGFloat) {
    guard let span else { return }
    let start = began ?? min(span.upperBound, max(span.lowerBound, hour ?? paper.scene?.now.at ?? span.lowerBound))
    if began == nil { began = start }
    // (from one side of the phone to the other is about half a day)
    let to = start + Double(x) / 30
    hour = (min(span.upperBound, max(span.lowerBound, to)) * 12).rounded() / 12
  }

  private func back() {
    withAnimation(still ? nil : Animation.page) {
      day = nil
      hour = nil
    }
  }

  // MARK: - A day

  /// The middle of a day, for the lake: hours go on past midnight, a day after another. Today’s is now, and a day there’s no picture of leaves it as it is.
  private func noon(_ at: Int) -> Double? {
    let hour = Double(at) * 24 + 13
    return at == 0 || hour > (paper.scene?.hours?.last?.at ?? 0) ? nil : hour
  }
  private func press(_ at: Int) {
    let next = day == at ? nil : at
    withAnimation(still ? nil : Animation.page) {
      day = next
      hour = next.flatMap { noon($0) }
    }
  }
}

/// How warm it is, as large as it goes, with what it’s doing under it. A title that’s words and not a figure is a title.
private struct HeatHead: View {
  let title: String
  let says: String?
  let line: String?
  /// Back to how it is now, while another hour shows.
  let now: (() -> Void)?
  @ScaledMetric(relativeTo: .largeTitle) private var size: CGFloat = 92
  @Environment(\.accessibilityReduceMotion) private var still

  var body: some View {
    if title.count > 6 {
      PaperHead(title: title, says: says)
    } else {
      VStack(alignment: .leading, spacing: 4) {
        HStack(alignment: .center, spacing: 12) {
          figure
          Spacer(minLength: 0)
          if let now {
            Button(action: now) { Chip(label: "Now", isOn: false) }
              .buttonStyle(Pressing())
              .transition(.opacity)
              .accessibilityHint("Back to how it is now")
          }
        }
        if let says, !says.isEmpty { Text(says).font(.title2.weight(.bold)).tracking(-0.3) }
        if let line, !line.isEmpty { Text(line).font(.body).monospacedDigit().opacity(0.95) }
      }
      .foregroundStyle(Color.white)
      .shadow(color: Color(red: 0.04, green: 0.06, blue: 0.15).opacity(0.5), radius: 10, y: 1)
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, 4)
    }
  }

  private var figure: some View {
    Text(title)
      .font(.system(size: min(size, 150), weight: .semibold))
      .tracking(-4)
      .monospacedDigit()
      .lineLimit(1)
      .minimumScaleFactor(0.4)
      .contentTransition(still ? .identity : .numericText())
      .animation(still ? nil : Animation.small, value: title)
      // (so much of a figure this size is the room over and under it)
      .padding(.vertical, -12)
      .padding(.leading, -5)
      .accessibilityAddTraits(.isHeader)
  }
}
