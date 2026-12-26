// The weather at home: now, today's high and low, and a sentence where there's room.
import SwiftUI
import WidgetKit

struct WeatherEntry: TimelineEntry {
  enum Shown { case plan(SkyPlan), note(String) }
  let date: Date
  let shown: Shown
}

struct WeatherProvider: TimelineProvider {
  /// Made up, for choosing a widget and while the first answer is on its way.
  static let example = SkyPlan(temp: "12°", label: "Bright spells", symbol: WidgetAnswers.symbol("part"), high: "14°", low: "6°", say: "Dry until this evening.", place: "Home", from: nil)

  /// As the phone is set, for temperatures.
  private var fahrenheit: Bool { UnitTemperature(forLocale: .current, usage: .weather) == .fahrenheit }

  func placeholder(in context: Context) -> WeatherEntry { WeatherEntry(date: Date(), shown: .plan(Self.example)) }

  func getSnapshot(in context: Context, completion: @escaping (WeatherEntry) -> Void) {
    if context.isPreview { return completion(placeholder(in: context)) }
    let now = Date(), kept = Shelf().read(WidgetAnswers.weatherName, as: WeatherAnswer.self)
    completion(WeatherEntry(date: now, shown: kept.flatMap { WidgetAnswers.plan($0, at: now, fahrenheit: fahrenheit) }.map(WeatherEntry.Shown.plan) ?? .note(WidgetSays.setUp)))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<WeatherEntry>) -> Void) {
    let fahrenheit = self.fahrenheit
    Task {
      let answer = await WidgetAnswers.weather(fahrenheit: fahrenheit, api: Api(), shelf: Shelf(), vault: Keychain()), now = Date()
      let entries: [WeatherEntry]
      switch answer {
      case .noPass: entries = [WeatherEntry(date: now, shown: .note(WidgetSays.setUp))]
      case .refused: entries = [WeatherEntry(date: now, shown: .note(WidgetSays.noPlace))]
      case .nothing: entries = [WeatherEntry(date: now, shown: .note(WidgetSays.away))]
      case .kept(let kept): entries = WidgetAnswers.turns(kept, after: now).map { at in WeatherEntry(date: at, shown: WidgetAnswers.plan(kept, at: at, fahrenheit: fahrenheit).map(WeatherEntry.Shown.plan) ?? .note(WidgetSays.away)) }
      }
      completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(WidgetAnswers.again))))
    }
  }
}

struct WeatherWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "weather", provider: WeatherProvider()) { WeatherWidgetView(entry: $0) }
      .configurationDisplayName("Weather")
      .description("The weather at home.")
      .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
  }
}

struct WeatherWidgetView: View {
  let entry: WeatherEntry
  @Environment(\.widgetFamily) private var family

  var body: some View {
    content
      .containerBackground(for: .widget) { Look.surface }
      .widgetURL(AppLink.url("/weather"))
  }

  @ViewBuilder private var content: some View {
    switch (entry.shown, family) {
    case (.note(let words), .accessoryCircular): Image(systemName: "cloud.fill").font(Look.text(5)).accessibilityLabel(words)
    case (.note(let words), .accessoryRectangular): Text(words).font(Look.text(1)).frame(maxWidth: .infinity, alignment: .leading)
    case (.note(let words), _): WidgetNote(words: words).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    case (.plan(let sky), .accessoryCircular): round(sky)
    case (.plan(let sky), .accessoryRectangular): locked(sky)
    case (.plan(let sky), _): home(sky)
    }
  }

  private func home(_ sky: SkyPlan) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Text(sky.place).font(Look.text(1).bold()).foregroundStyle(Look.link).lineLimit(1).privacySensitive()
      HStack(spacing: Look.space2) {
        Text(sky.temp).font(Look.text(7)).foregroundStyle(Look.ink)
        Image(systemName: sky.symbol).font(Look.text(5)).foregroundStyle(Look.rain).accessibilityHidden(true)
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("\(sky.temp), \(sky.label)")
      if let span = range(sky) { WidgetNote(words: span).accessibilityLabel(spoken(sky) ?? span) }
      if let say = sky.say { Text(say).font(Look.text(1)).foregroundStyle(Look.ink).lineLimit(3) }
      if let from = sky.from { WidgetNote(words: from) }
      Spacer(minLength: 0)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private func round(_ sky: SkyPlan) -> some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: 0) {
        Image(systemName: sky.symbol).font(Look.text(2)).widgetAccentable()
        Text(sky.temp).font(Look.text(4).bold())
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(["\(sky.temp), \(sky.label)", sky.from].compactMap { $0 }.joined(separator: ". "))
  }

  private func locked(_ sky: SkyPlan) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      Label("\(sky.temp) \(sky.label)", systemImage: sky.symbol).font(Look.text(2).bold()).lineLimit(1).widgetAccentable()
      if let span = range(sky) { Text(span).font(Look.text(2)).accessibilityLabel(spoken(sky) ?? span) }
      if let last = sky.from ?? sky.say { Text(last).font(Look.text(1)).lineLimit(1) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }

  /// "6° to 14°"
  private func range(_ sky: SkyPlan) -> String? {
    guard let high = sky.high, let low = sky.low else { return nil }
    return "\(low) to \(high)"
  }
  private func spoken(_ sky: SkyPlan) -> String? {
    guard let high = sky.high, let low = sky.low else { return nil }
    return "Low \(low), high \(high)"
  }
}
