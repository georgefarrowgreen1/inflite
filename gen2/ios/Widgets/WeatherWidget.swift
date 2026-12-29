// The weather at home: now, today’s high and low, and a sentence where there’s room.
import SwiftUI
import WidgetKit

struct WeatherEntry: TimelineEntry {
  enum Shown { case plan(SkyPlan), note(String) }
  let date: Date
  let shown: Shown
  /// the hours and days to come
  let soon: SkySoon
  /// what’s behind it
  let sky: HourSky
}

struct WeatherProvider: TimelineProvider {
  /// Made up, for choosing a widget and while the first answer is on its way.
  static let example = SkyPlan(temp: "12°", label: "Bright spells", symbol: WidgetAnswers.symbol("part"), high: "14°", low: "6°", say: "Dry until this evening.", place: "Home", from: nil)

  static let soon = SkySoon(
    hours: [hour(13, "13°", "part"), hour(14, "14°", "part"), hour(15, "13°", "sun"), hour(16, "11°", "sun"), hour(17, "10°", "moon"), hour(18, "9°", "cloud")],
    days: [day("Tuesday", "sun", "13°", "5°"), day("Wednesday", "rain", "11°", "7°"), day("Thursday", "part", "12°", "6°"), day("Friday", "cloud", "10°", "4°")])
  private static func hour(_ n: Int, _ temp: String, _ sky: String) -> SkySoon.Hour {
    SkySoon.Hour(id: Date(timeIntervalSince1970: Double(n) * 3600), time: "\(n):00", temp: temp, label: "", symbol: WidgetAnswers.symbol(sky))
  }
  private static func day(_ name: String, _ sky: String, _ high: String, _ low: String) -> SkySoon.Day {
    SkySoon.Day(id: name, name: name, symbol: WidgetAnswers.symbol(sky), high: high, low: low)
  }
  static let none = SkySoon(hours: [], days: [])

  /// As the phone is set, for temperatures.
  private var fahrenheit: Bool { UnitTemperature(forLocale: .current, usage: .weather) == .fahrenheit }

  func placeholder(in context: Context) -> WeatherEntry {
    let now = Date()
    return WeatherEntry(date: now, shown: .plan(Self.example), soon: Self.soon, sky: HourSky.at(now, weather: "part"))
  }

  func getSnapshot(in context: Context, completion: @escaping (WeatherEntry) -> Void) {
    if context.isPreview { return completion(placeholder(in: context)) }
    let now = Date(), kept = Shelf().read(WidgetAnswers.weatherName, as: WeatherAnswer.self)
    guard let kept else { return completion(WeatherEntry(date: now, shown: .note(WidgetSays.setUp), soon: Self.none, sky: HourSky.at(now))) }
    completion(entry(kept, at: now, otherwise: WidgetSays.setUp))
  }

  private func entry(_ kept: Kept<WeatherAnswer>, at: Date, otherwise: String) -> WeatherEntry {
    let shown = WidgetAnswers.plan(kept, at: at, fahrenheit: fahrenheit).map(WeatherEntry.Shown.plan) ?? .note(otherwise)
    return WeatherEntry(date: at, shown: shown, soon: WidgetAnswers.soon(kept, at: at, fahrenheit: fahrenheit), sky: WidgetAnswers.sky(kept, for: kept.account, at: at))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<WeatherEntry>) -> Void) {
    let fahrenheit = self.fahrenheit
    Task {
      let answer = await WidgetAnswers.weather(fahrenheit: fahrenheit, api: Api(), shelf: Shelf(), vault: Keychain()), now = Date()
      let note: (String) -> [WeatherEntry] = { words in [WeatherEntry(date: now, shown: .note(words), soon: Self.none, sky: HourSky.at(now))] }
      let entries: [WeatherEntry]
      switch answer {
      case .noPass: entries = note(WidgetSays.setUp)
      case .refused: entries = note(WidgetSays.noPlace)
      case .nothing: entries = note(WidgetSays.away)
      case .kept(let kept):
        entries = WidgetAnswers.withSky(WidgetAnswers.turns(kept, after: now), kept, for: kept.account).map { at in entry(kept, at: at, otherwise: WidgetSays.away) }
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
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
  }
}

struct WeatherWidgetView: View {
  let entry: WeatherEntry
  @Environment(\.widgetFamily) private var family
  @Environment(\.widgetRenderingMode) private var mode
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    content
      .containerBackground(for: .widget) { SkyPicture(sky: entry.sky, shore: family == .systemLarge ? 0.86 : 0.8) }
      .widgetURL(AppLink.url("/weather"))
  }

  @ViewBuilder private var content: some View {
    switch (entry.shown, family) {
    case (.note(let words), .accessoryInline): Text(words)
    case (.note(let words), .accessoryCircular): Image(systemName: "cloud.fill").font(Look.text(5)).accessibilityLabel(words)
    case (.note(let words), .accessoryRectangular): Text(words).font(Look.text(1)).frame(maxWidth: .infinity, alignment: .leading)
    case (.note(let words), _): WidgetNote(words: words).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    case (.plan(let sky), .accessoryInline): Label("\(sky.temp) \(sky.label)", systemImage: sky.symbol)
    case (.plan(let sky), .accessoryCircular): round(sky)
    case (.plan(let sky), .accessoryRectangular): locked(sky)
    case (.plan(let sky), .systemMedium): medium(sky)
    case (.plan(let sky), .systemLarge): large(sky)
    case (.plan(let sky), _): small(sky)
    }
  }

  // MARK: The Home Screen

  /// The sentence goes first when there isn’t the room, then how it’s changing.
  private func small(_ sky: SkyPlan) -> some View {
    ViewThatFits(in: .vertical) {
      now(sky, say: 3, span: true)
      now(sky, say: 2, span: true)
      now(sky, say: 0, span: true)
      now(sky, say: 0, span: false)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private func medium(_ sky: SkyPlan) -> some View {
    ViewThatFits(in: .vertical) {
      VStack(alignment: .leading, spacing: Look.space2) {
        now(sky, say: 1, span: true, wide: true)
        Spacer(minLength: 0)
        hours
      }
      VStack(alignment: .leading, spacing: Look.space2) {
        now(sky, say: 0, span: true, wide: true)
        Spacer(minLength: 0)
        hours
      }
      VStack(alignment: .leading, spacing: Look.space2) {
        now(sky, say: 0, span: false, wide: true)
        Spacer(minLength: 0)
        hours
      }
      now(sky, say: 1, span: true, wide: true)
      now(sky, say: 0, span: false, wide: true)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private func large(_ sky: SkyPlan) -> some View {
    ViewThatFits(in: .vertical) {
      long(sky, days: 4)
      long(sky, days: 3)
      long(sky, days: 2)
      long(sky, days: 0)
      now(sky, say: 3, span: true, wide: true)
      now(sky, say: 0, span: true, wide: true)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private func long(_ sky: SkyPlan, days: Int) -> some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      now(sky, say: 2, span: true, wide: true)
      if !entry.soon.hours.isEmpty { hours }
      if days > 0, !entry.soon.days.isEmpty {
        VStack(spacing: Look.space2) {
          ForEach(entry.soon.days.prefix(days)) { day in line(day) }
        }
        .padding(.top, Look.space1)
      }
    }
  }

  private func now(_ sky: SkyPlan, say: Int, span: Bool, wide: Bool = false) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      WidgetHead(words: sky.place).privacySensitive()
      HStack(alignment: .center, spacing: Look.space2) {
        Text(sky.temp).font(.system(.largeTitle, design: .rounded).weight(.semibold)).foregroundStyle(OnSky.words).lineLimit(1).minimumScaleFactor(0.7)
        picture(sky.symbol).font(Look.text(5))
        if wide, !type.isAccessibilitySize { Text(sky.label).font(Look.text(3).weight(.medium)).foregroundStyle(OnSky.words).lineLimit(1) }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("\(sky.temp), \(sky.label)")
      if span, let words = range(sky) { WidgetNote(words: words).accessibilityLabel(spoken(sky) ?? words) }
      if say > 0, let words = sky.say { Text(words).font(Look.text(1)).foregroundStyle(OnSky.words).lineLimit(say) }
      if let from = sky.from { WidgetNote(words: from) }
    }
  }

  private var hours: some View {
    HStack(alignment: .top, spacing: 0) {
      ForEach(entry.soon.hours.prefix(type.isAccessibilitySize ? 3 : 6)) { hour in
        VStack(spacing: 3) {
          Text(hour.time).font(.caption2).foregroundStyle(OnSky.quiet).monospacedDigit()
          picture(hour.symbol).font(Look.text(3)).frame(minHeight: 20)
          Text(hour.temp).font(Look.text(1).weight(.semibold)).foregroundStyle(OnSky.words)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(["\(hour.time), \(hour.temp)", hour.label].filter { !$0.isEmpty }.joined(separator: ", "))
      }
    }
  }

  private func line(_ day: SkySoon.Day) -> some View {
    HStack(spacing: Look.space2) {
      Text(day.name).font(Look.text(2).weight(.medium)).foregroundStyle(OnSky.words)
      Spacer(minLength: Look.space2)
      if let symbol = day.symbol { picture(symbol).font(Look.text(2)) }
      Text("\(day.low) to \(day.high)").font(Look.text(2)).foregroundStyle(OnSky.quiet).monospacedDigit().frame(minWidth: 84, alignment: .trailing)
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel("\(day.name). Low \(day.low), high \(day.high)")
  }

  /// In its own colours over the sky, and in shades of one where the Home Screen’s tinted or clear.
  private func picture(_ symbol: String) -> some View {
    Image(systemName: symbol)
      .symbolRenderingMode(mode == .fullColor ? .multicolor : .hierarchical)
      .foregroundStyle(OnSky.words)
      .widgetAccentable()
      .accessibilityHidden(true)
  }

  // MARK: The Lock Screen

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
