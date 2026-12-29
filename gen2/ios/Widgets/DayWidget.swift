// Next up: what’s left of today, and tomorrow’s first once nothing is.
import SwiftUI
import WidgetKit

struct DayEntry: TimelineEntry {
  enum Shown { case plan(DayPlan), note(String) }
  let date: Date
  let shown: Shown
  /// what’s behind it
  let sky: HourSky
}

struct DayProvider: TimelineProvider {
  /// Made up, for choosing a widget and while the first answer is on its way.
  static let example = DayPlan(
    rows: [
      DayPlan.Row(id: "1", title: "Coffee with Ada", time: "10:30", path: "/"),
      DayPlan.Row(id: "2", title: "Dentist", time: "14:00", path: "/"),
      DayPlan.Row(id: "3", title: "Buy bread", time: nil, path: "/"),
    ],
    tomorrow: nil, from: nil)

  func placeholder(in context: Context) -> DayEntry {
    let now = Date()
    return DayEntry(date: now, shown: .plan(Self.example), sky: HourSky.at(now))
  }

  func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
    if context.isPreview { return completion(placeholder(in: context)) }
    // (wanted at once, so it’s from what’s kept)
    let now = Date(), kept = Shelf().read(WidgetAnswers.dayName, as: DayAnswer.self)
    completion(DayEntry(date: now, shown: kept.flatMap { WidgetAnswers.plan($0, at: now) }.map(DayEntry.Shown.plan) ?? .note(WidgetSays.setUp), sky: WidgetAnswers.sky(Self.forecast, for: kept?.account, at: now)))
  }

  /// The weather widget’s last answer, only for the colours of the sky. It isn’t asked for here.
  private static var forecast: Kept<WeatherAnswer>? { Shelf().read(WidgetAnswers.weatherName, as: WeatherAnswer.self) }

  func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
    Task {
      let vault = Keychain(), account = vault.pass?.account
      let answer = await WidgetAnswers.day(api: Api(), shelf: Shelf(), vault: vault), now = Date(), forecast = Self.forecast
      var times: [Date] = [now]
      var shown: (Date) -> DayEntry.Shown = { _ in .note(WidgetSays.away) }
      switch answer {
      case .noPass: shown = { _ in .note(WidgetSays.setUp) }
      case .refused, .nothing: break
      case .kept(let kept):
        times = WidgetAnswers.turns(kept, after: now)
        shown = { at in WidgetAnswers.plan(kept, at: at).map(DayEntry.Shown.plan) ?? .note(WidgetSays.away) }
      }
      let entries: [DayEntry] = WidgetAnswers.withSky(times, forecast, for: account).map { at in
        DayEntry(date: at, shown: shown(at), sky: WidgetAnswers.sky(forecast, for: account, at: at))
      }
      completion(Timeline(entries: entries, policy: .after(now.addingTimeInterval(WidgetAnswers.again))))
    }
  }
}

struct DayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "day", provider: DayProvider()) { DayWidgetView(entry: $0) }
      .configurationDisplayName("Next up")
      .description("What’s next in your day.")
      .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline])
  }
}

struct DayWidgetView: View {
  let entry: DayEntry
  @Environment(\.widgetFamily) private var family
  @Environment(\.dynamicTypeSize) private var type

  var body: some View {
    content
      .containerBackground(for: .widget) { SkyPicture(sky: entry.sky, shore: family == .systemLarge ? 0.86 : 0.8) }
      .widgetURL(AppLink.url(opens))
  }

  /// One tap for the whole widget. A wider one has a link for each line as well.
  private var opens: String {
    guard case .plan(let plan) = entry.shown, family != .systemMedium, family != .systemLarge else { return "/" }
    return plan.rows.first?.path ?? plan.tomorrow?.path ?? "/"
  }

  @ViewBuilder private var content: some View {
    switch (entry.shown, family) {
    case (.note(let words), .accessoryInline): Text(words)
    case (.note(let words), .accessoryRectangular): Text(words).font(Look.text(1)).frame(maxWidth: .infinity, alignment: .leading)
    case (.note(let words), _): home { WidgetNote(words: words) }
    case (.plan(let plan), .accessoryInline): inline(plan)
    case (.plan(let plan), .accessoryRectangular): locked(plan)
    case (.plan(let plan), .systemMedium) where !plan.rows.isEmpty: medium(plan)
    case (.plan(let plan), .systemLarge) where !plan.rows.isEmpty: home { large(plan) }
    case (.plan(let plan), _): home { lines(plan) }
    }
  }

  // MARK: The Home Screen

  private func home<Inside: View>(@ViewBuilder _ inside: () -> Inside) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      WidgetHead(words: "Next up")
      inside()
      Spacer(minLength: 0)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  /// The next thing, with as much of its name as there’s room for.
  @ViewBuilder private func lines(_ plan: DayPlan) -> some View {
    if plan.rows.isEmpty {
      ViewThatFits(in: .vertical) {
        free(plan, most: 2)
        free(plan, most: 1)
        Text("Nothing else today").font(Look.text(3).bold()).foregroundStyle(OnSky.words)
      }
    } else if let row = plan.rows.first {
      ViewThatFits(in: .vertical) {
        first(row, from: plan.from, most: 3)
        first(row, from: plan.from, most: 2)
        first(row, from: plan.from, most: 1)
        first(row, from: nil, most: 1)
      }
    }
  }

  private func first(_ row: DayPlan.Row, from: String?, most: Int) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(row.time ?? "Today").font(Look.text(6).bold()).fontDesign(.rounded).foregroundStyle(OnSky.words).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
      Text(row.title).font(Look.text(3).weight(.medium)).foregroundStyle(OnSky.words).lineLimit(most).privacySensitive()
      if let from { WidgetNote(words: from) }
    }
    .accessibilityElement(children: .combine)
  }

  private func free(_ plan: DayPlan, most: Int) -> some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      Text("Nothing else today").font(Look.text(3).bold()).foregroundStyle(OnSky.words)
      if let next = plan.tomorrow { tomorrow(next, most: most) }
      if let from = plan.from { WidgetNote(words: from) }
    }
  }

  private func tomorrow(_ next: DayPlan.Row, most: Int) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      WidgetNote(words: next.time.map { "Tomorrow, \($0)" } ?? "Tomorrow")
      Text(next.title).font(Look.text(3)).foregroundStyle(OnSky.words).lineLimit(most).privacySensitive()
    }
    .accessibilityElement(children: .combine)
  }

  /// Three lines and no heading, so that each is as tall as it can be to tap. Fewer with the largest text.
  private func medium(_ plan: DayPlan) -> some View {
    ViewThatFits(in: .vertical) {
      list(plan, 3, from: plan.from)
      list(plan, 2, from: plan.from)
      list(plan, 1, from: plan.from)
      list(plan, 1, from: nil)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private func list(_ plan: DayPlan, _ most: Int, from: String?) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(plan.rows.prefix(most)) { row in line(row, isFirst: row.id == plan.rows.first?.id).frame(maxHeight: .infinity) }
      if let from { WidgetNote(words: from) }
    }
  }

  /// The day as it’s left, and tomorrow’s first when there’s room.
  private func large(_ plan: DayPlan) -> some View {
    ViewThatFits(in: .vertical) {
      long(plan, 6, tomorrow: true)
      long(plan, 5, tomorrow: false)
      long(plan, 4, tomorrow: false)
      long(plan, 3, tomorrow: false)
      long(plan, 2, tomorrow: false)
      long(plan, 1, tomorrow: false)
    }
  }

  private func long(_ plan: DayPlan, _ most: Int, tomorrow shows: Bool) -> some View {
    let rows: [DayPlan.Row] = Array(plan.rows.prefix(most))
    return VStack(alignment: .leading, spacing: 0) {
      ForEach(rows) { row in
        line(row, isFirst: row.id == rows.first?.id).frame(minHeight: Look.tap)
        if row.id != rows.last?.id { Rectangle().fill(Color.white.opacity(0.18)).frame(height: 0.5) }
      }
      if shows, let next = plan.tomorrow { tomorrow(next, most: 1).padding(.top, Look.space3) }
      if let from = plan.from { WidgetNote(words: from).padding(.top, Look.space2) }
    }
  }

  private func line(_ row: DayPlan.Row, isFirst: Bool) -> some View {
    Link(destination: AppLink.url(row.path)) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        Text(row.time ?? "Today")
          .font(Look.text(2).weight(.semibold))
          .foregroundStyle(OnSky.quiet)
          .monospacedDigit()
          .lineLimit(1)
          .frame(minWidth: type.isAccessibilitySize ? nil : 46, alignment: .leading)
          .widgetAccentable()
        Text(row.title).font(Look.text(3).weight(isFirst ? .semibold : .regular)).foregroundStyle(OnSky.words).lineLimit(1).privacySensitive()
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .contentShape(Rectangle())
      .accessibilityElement(children: .combine)
    }
  }

  // MARK: The Lock Screen

  private func locked(_ plan: DayPlan) -> some View {
    let row = plan.rows.first
    return VStack(alignment: .leading, spacing: 0) {
      Text(row.map { $0.time ?? "Today" } ?? "Nothing else today").font(Look.text(2).bold()).widgetAccentable()
      if let row { Text(row.title).font(Look.text(2)).lineLimit(plan.from == nil ? 2 : 1).privacySensitive() }
      else if let next = plan.tomorrow { Text("Tomorrow: \(next.title)").font(Look.text(2)).lineLimit(2).privacySensitive() }
      if let from = plan.from { Text(from).font(Look.text(1)) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private func inline(_ plan: DayPlan) -> some View {
    if let row = plan.rows.first { Text([row.time, row.title].compactMap { $0 }.joined(separator: " ")).privacySensitive() } else { Text("Nothing else today") }
  }
}
